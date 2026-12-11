const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildConfessionPanel } = require('../../utils/confessionManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-confession')
    .setDescription('Atur sistem Menfess / Confession Anonim dengan log moderasi aman')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Aktifkan & atur channel Menfess beserta channel log rahasia staf')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Channel publik tempat menfess anonim dikirim')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addChannelOption((opt) =>
          opt
            .setName('log_channel')
            .setDescription('Channel privat khusus staf untuk mencatat pengirim asli (anti-abuse)')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('cooldown')
            .setDescription('Jeda cooldown antar kiriman per user dalam detik (default: 60)')
            .setMinValue(5)
            .setMaxValue(3600)
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('izinkan_balas')
            .setDescription('Aktifkan tombol Balas Anonim di Thread? (default: true)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('panel').setDescription('Kirim panel tombol "Kirim Menfess Anonim" ke channel Menfess')
    )
    .addSubcommand((sub) =>
      sub.setName('off').setDescription('Nonaktifkan fitur Menfess di server ini')
    )
    .addSubcommand((sub) =>
      sub
        .setName('ban')
        .setDescription('Blokir member tertentu agar tidak bisa mengirim menfess')
        .addUserOption((opt) => opt.setName('user').setDescription('Member yang ingin diblokir').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('unban')
        .setDescription('Buka blokir menfess untuk member tertentu')
        .addUserOption((opt) => opt.setName('user').setDescription('Member yang ingin dibuka blokirnya').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('Lihat konfigurasi sistem Menfess saat ini')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'set') {
      const channel = interaction.options.getChannel('channel');
      const logChannel = interaction.options.getChannel('log_channel');
      const cooldown = interaction.options.getInteger('cooldown') || 60;
      const allowReplies = interaction.options.getBoolean('izinkan_balas') ?? true;

      updateServerConfig(guildId, {
        confessionEnabled: true,
        confessionChannel: channel.id,
        confessionLogChannel: logChannel ? logChannel.id : null,
        confessionCooldownSec: cooldown,
        confessionAllowReplies: allowReplies,
      });

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            '💌 Sistem Menfess Berhasil Diaktifkan!',
            `• **Channel Menfess:** <#${channel.id}>\n` +
            `• **Log Rahasia Staf:** ${logChannel ? `<#${logChannel.id}>` : '`Tidak diatur (disarankan pakai channel privat staf)`'}\n` +
            `• **Cooldown:** \`${cooldown} detik\`\n` +
            `• **Balas Anonim (Thread):** ${allowReplies ? '🟢 Aktif' : '🔴 Nonaktif'}\n\n` +
            `_Tips: Jalankan \`/setup-confession panel\` untuk memasang tombol Kirim Menfess di <#${channel.id}>._`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'panel') {
      const cfg = getServerConfig(guildId);
      const targetChan = cfg.confessionChannel
        ? interaction.guild.channels.cache.get(cfg.confessionChannel) || interaction.channel
        : interaction.channel;

      const panel = buildConfessionPanel();
      await targetChan.send({ embeds: [panel.embed], components: panel.components });

      return interaction.reply({
        embeds: [BotEmbed.success('Panel Menfess Terpasang', `Panel tombol Menfess berhasil dikirim ke <#${targetChan.id}>!`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'off') {
      updateServerConfig(guildId, { confessionEnabled: false });
      return interaction.reply({
        embeds: [BotEmbed.info('Menfess Dinonaktifkan', 'Sistem Menfess anonim telah dimatikan untuk server ini.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'ban') {
      const target = interaction.options.getUser('user');
      const cfg = getServerConfig(guildId);
      const banned = new Set(cfg.confessionBannedUsers || []);
      banned.add(target.id);
      updateServerConfig(guildId, { confessionBannedUsers: Array.from(banned) });

      return interaction.reply({
        embeds: [BotEmbed.warning('Member Diblokir dari Menfess', `${target} (\`${target.tag}\`) kini tidak dapat mengirim menfess atau balasan anonim.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'unban') {
      const target = interaction.options.getUser('user');
      const cfg = getServerConfig(guildId);
      const banned = (cfg.confessionBannedUsers || []).filter((id) => id !== target.id);
      updateServerConfig(guildId, { confessionBannedUsers: banned });

      return interaction.reply({
        embeds: [BotEmbed.success('Blokir Menfess Dibuka', `${target} (\`${target.tag}\`) kini dapat mengirim menfess kembali.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    const cfg = getServerConfig(guildId);
    return interaction.reply({
      embeds: [
        BotEmbed.info(
          '💌 Status Sistem Menfess / Confession',
          `• **Status:** ${cfg.confessionEnabled ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Channel Menfess:** ${cfg.confessionChannel ? `<#${cfg.confessionChannel}>` : '`Belum diatur`'}\n` +
          `• **Log Rahasia Staf:** ${cfg.confessionLogChannel ? `<#${cfg.confessionLogChannel}>` : '`Belum diatur`'}\n` +
          `• **Cooldown:** \`${cfg.confessionCooldownSec || 60} detik\`\n` +
          `• **Balas Anonim:** ${cfg.confessionAllowReplies !== false ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **User Diblokir:** \`${(cfg.confessionBannedUsers || []).length} akun\``
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
