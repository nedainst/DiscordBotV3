/**
 * Social Media Embed Manager
 * Pusat orkestrasi untuk deteksi otomatis link, rate limiting (cooldown),
 * validasi channel (allowlist/denylist), penanganan slash command /embed,
 * dan pembangunan payload pesan Discord.
 */

const { getServerConfig } = require('../../config/database.js');
const { extractSocialUrls, validateSocialUrl } = require('./urlDetector.js');
const { resolverRegistry } = require('./resolverRegistry.js');
const { buildSocialEmbed } = require('./embedBuilder.js');
const SafeLRUCache = require('../safeLRUCache.js');

class SocialEmbedManager {
  constructor() {
    // Cooldown per user: 'userId_guildId' -> timestamp
    this.userCooldowns = new SafeLRUCache({ maxSize: 1000, ttlMs: 60000 });
    // Cooldown per channel: 'channelId' -> timestamp
    this.channelCooldowns = new SafeLRUCache({ maxSize: 500, ttlMs: 60000 });
  }

  /**
   * Cek apakah channel diizinkan berdasarkan allowlist dan denylist guild
   * @param {string} channelId
   * @param {Object} config
   * @returns {boolean}
   */
  isChannelAllowed(channelId, config) {
    if (!channelId) return true;

    const allowed = Array.isArray(config.socialEmbedAllowedChannels) ? config.socialEmbedAllowedChannels : [];
    const denied = Array.isArray(config.socialEmbedDeniedChannels) ? config.socialEmbedDeniedChannels : [];

    // Jika channel ada di denylist, tolak
    if (denied.includes(channelId)) return false;

    // Jika allowlist diatur dan tidak kosong, channel wajib ada di allowlist
    if (allowed.length > 0 && !allowed.includes(channelId)) return false;

    return true;
  }

  /**
   * Cek apakah user atau channel sedang terkena cooldown
   * @param {string} userId
   * @param {string} channelId
   * @param {string} guildId
   * @param {number} cooldownSec
   * @returns {{ onCooldown: boolean, remainingSec: number }}
   */
  checkCooldown(userId, channelId, guildId, cooldownSec = 5) {
    const now = Date.now();
    const cooldownMs = Math.max(1, cooldownSec) * 1000;

    const userKey = `${guildId}_${userId}`;
    const lastUserTime = this.userCooldowns.get(userKey);
    if (lastUserTime && now - lastUserTime < cooldownMs) {
      const remainingSec = Math.ceil((cooldownMs - (now - lastUserTime)) / 1000);
      return { onCooldown: true, remainingSec };
    }

    const lastChannelTime = this.channelCooldowns.get(channelId);
    if (lastChannelTime && now - lastChannelTime < 1000) { // Throttle 1s antar pesan di channel yang sama
      return { onCooldown: true, remainingSec: 1 };
    }

    return { onCooldown: false, remainingSec: 0 };
  }

  /**
   * Menerapkan timestamp cooldown setelah proses berhasil
   * @param {string} userId
   * @param {string} channelId
   * @param {string} guildId
   */
  applyCooldown(userId, channelId, guildId) {
    const now = Date.now();
    this.userCooldowns.set(`${guildId}_${userId}`, now);
    this.channelCooldowns.set(channelId, now);
  }

  /**
   * Memproses pesan teks biasa secara otomatis (Auto Link Detection)
   * @param {import('discord.js').Message} message
   * @returns {Promise<boolean>} True jika embed berhasil dikirim
   */
  async handleMessage(message) {
    // 1. Abaikan bot, webhook, atau DM
    if (!message || message.author?.bot || message.webhookId || !message.guild || !message.content) {
      return false;
    }

    // 2. Muat konfigurasi server
    const serverConfig = getServerConfig(message.guild.id);
    if (serverConfig.socialEmbedEnabled === false) {
      return false;
    }

    // 3. Validasi batasan channel
    if (!this.isChannelAllowed(message.channel.id, serverConfig)) {
      return false;
    }

    // 4. Ekstrak tautan media sosial dari pesan
    const urls = extractSocialUrls(message.content, {
      maxUrls: serverConfig.socialEmbedMaxUrls || 3,
      enabledPlatforms: serverConfig.socialEmbedPlatforms || {
        youtube: true,
        twitter: true,
        tiktok: true,
        reddit: true,
        instagram: true,
      },
    });

    if (urls.length === 0) return false;

    // 5. Cek Cooldown untuk mencegah spam banjir tautan
    const cooldownSec = serverConfig.socialEmbedCooldownSec !== undefined ? Number(serverConfig.socialEmbedCooldownSec) : 5;
    const cooldownCheck = this.checkCooldown(message.author.id, message.channel.id, message.guild.id, cooldownSec);
    if (cooldownCheck.onCooldown) {
      return false; // Abaikan diam-diam agar chat tidak berisik
    }

    // Ekstrak teks obrolan/komentar tambahan pengguna di luar tautan
    let extraComment = message.content || '';
    for (const urlItem of urls) {
      extraComment = extraComment.replace(urlItem.rawUrl, '');
    }
    extraComment = extraComment.replace(/\s+/g, ' ').trim();

    const deleteOriginal = serverConfig.socialEmbedDeleteOriginal !== false;
    let processedCount = 0;

    // 6. Selesaikan setiap URL dan kirim embed
    for (const urlItem of urls) {
      try {
        const resolved = await resolverRegistry.resolve(urlItem.canonicalUrl, {
          timeoutMs: serverConfig.socialEmbedTimeoutMs || 5000,
        });

        if (resolved) {
          const payload = buildSocialEmbed(resolved, {
            requesterTag: message.author.tag || message.author.username,
          });

          if (deleteOriginal) {
            // Konten teks yang memperjelas siapa pengirim dan teks obrolannya
            const contentText = extraComment.length > 0
              ? `💬 **${message.author}**: ${extraComment}`
              : `👤 **${message.author}** membagikan:`;

            await message.channel.send({
              content: contentText,
              ...payload,
            }).catch(async () => {
              await message.channel.send(payload).catch(() => {});
            });

            // Hapus pesan asli pengguna agar chat tetap rapi
            if (processedCount === 0) {
              if (message.deletable !== false && typeof message.delete === 'function') {
                await message.delete().catch(() => {});
              } else if (typeof message.suppressEmbeds === 'function') {
                await message.suppressEmbeds(true).catch(() => {});
              }
            }
          } else {
            // Mode balas/reply tanpa hapus pesan asli
            await message.channel.send({
              ...payload,
              reply: {
                messageReference: message.id,
                failIfNotExists: false,
              },
            }).catch(async () => {
              await message.channel.send(payload).catch(() => {});
            });

            // Hilangkan preview bawaan Discord agar tidak dobel
            if (typeof message.suppressEmbeds === 'function') {
              await message.suppressEmbeds(true).catch(() => {});
            }
          }

          processedCount++;
        }
      } catch (err) {
        // Jangan crash runtime bot jika salah satu URL eksternal bermasalah
      }
    }

    if (processedCount > 0) {
      this.applyCooldown(message.author.id, message.channel.id, message.guild.id);
      return true;
    }

    return false;
  }

  /**
   * Menjalankan manual command /embed
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async handleSlashCommand(interaction) {
    const urlInput = interaction.options.getString('url');
    const isPrivate = interaction.options.getBoolean('private') || false;

    // 1. Validasi URL
    const validation = validateSocialUrl(urlInput);
    if (!validation.valid) {
      return interaction.reply({
        content: `❌ **URL Tidak Valid**: ${validation.error}`,
        ephemeral: true,
      });
    }

    // 2. Periksa konfigurasi guild (jika di dalam guild)
    if (interaction.guildId) {
      const serverConfig = getServerConfig(interaction.guildId);
      if (serverConfig.socialEmbedEnabled === false) {
        return interaction.reply({
          content: '⚠️ Fitur Social Media Embedder dinonaktifkan oleh Administrator di server ini.',
          ephemeral: true,
        });
      }

      if (serverConfig.socialEmbedPlatforms && serverConfig.socialEmbedPlatforms[validation.platform] === false) {
        return interaction.reply({
          content: `⚠️ Platform **${validation.platform.toUpperCase()}** dinonaktifkan oleh Administrator di server ini.`,
          ephemeral: true,
        });
      }

      if (!this.isChannelAllowed(interaction.channelId, serverConfig)) {
        return interaction.reply({
          content: '⚠️ Saluran ini dikecualikan dari fitur Social Media Embedder.',
          ephemeral: true,
        });
      }
    }

    // 3. Defer reply untuk memberi waktu network fetch
    await interaction.deferReply({ ephemeral: isPrivate });

    try {
      const resolved = await resolverRegistry.resolve(validation.canonicalUrl);
      const payload = buildSocialEmbed(resolved, {
        requesterTag: interaction.user.tag || interaction.user.username,
      });

      return await interaction.editReply(payload);
    } catch (err) {
      return await interaction.editReply({
        content: `❌ Gagal memuat metadata untuk postingan tersebut: ${err.message || 'Kesalahan jaringan atau timeout.'}`,
      });
    }
  }
}

// Singleton
const socialEmbedManager = new SocialEmbedManager();

module.exports = {
  SocialEmbedManager,
  socialEmbedManager,
};
