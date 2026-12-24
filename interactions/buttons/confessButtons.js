const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const {
  CONFESSION_CATEGORIES,
  getGuildStats,
  getTopConfessions,
  buildConfessionEmbed,
  buildConfessionButtons,
  deployOrRefreshPanel,
  deleteConfessionMessage,
  toggleLike,
  reportConfession,
} = require('../../utils/confessionManager.js');
const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

function buildNewConfessionModal(categoryKey = 'random') {
  const cat = CONFESSION_CATEGORIES[categoryKey] || CONFESSION_CATEGORIES.random;
  const modal = new ModalBuilder()
    .setCustomId(`confess_modal_new|${cat.key}`)
    .setTitle(`${cat.emoji} Menfess: ${cat.label}`.substring(0, 45));

  const recipientInput = new TextInputBuilder()
    .setCustomId('confess_recipient')
    .setLabel('Untuk Siapa? (Opsional)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Contoh: Seseorang di voice chat, Admin, atau kosongkan...')
    .setRequired(false)
    .setMaxLength(80);

  const contentInput = new TextInputBuilder()
    .setCustomId('confess_content')
    .setLabel('Isi Pesan Menfess Anonim')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Tulis curhatan, salam manis, atau pesan rahasia Anda di sini...')
    .setRequired(true)
    .setMinLength(3)
    .setMaxLength(1800);

  const imageInput = new TextInputBuilder()
    .setCustomId('confess_image')
    .setLabel('Link Gambar / GIF Langsung (Opsional)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('https://... (atau gunakan /confess untuk upload gambar)')
    .setRequired(false)
    .setMaxLength(300);

  modal.addComponents(
    new ActionRowBuilder().addComponents(recipientInput),
    new ActionRowBuilder().addComponents(contentInput),
    new ActionRowBuilder().addComponents(imageInput)
  );

  return modal;
}

module.exports = {
  customId: [
    'confess_btn_new',
    'confess_btn_reply',
    'confess_btn_like',
    'confess_btn_report',
    'confess_btn_top',
    'confess_setup_toggle',
    'confess_setup_replies',
    'confess_setup_sticky',
    'confess_setup_cooldown',
    'confess_setup_panel',
    'confess_mod_delete',
    'confess_mod_ban',
  ],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const baseId = parts[0];
    const param1 = parts[1];
    const param2 = parts[2];
    const guildId = interaction.guildId;
    const cfg = getServerConfig(guildId);

    // ==========================================
    // ADMIN SETUP CONTROLS (confess_setup_*)
    // ==========================================
    if (baseId === 'confess_setup_toggle') {
      updateServerConfig(guildId, { confessionEnabled: !cfg.confessionEnabled });
      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'confess_setup_replies') {
      const nextAllow = cfg.confessionAllowReplies === false ? true : false;
      updateServerConfig(guildId, { confessionAllowReplies: nextAllow });
      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'confess_setup_sticky') {
      const nextSticky = cfg.confessionStickyPanel === false ? true : false;
      updateServerConfig(guildId, { confessionStickyPanel: nextSticky });
      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'confess_setup_cooldown') {
      const modal = new ModalBuilder()
        .setCustomId('confess_modal_cooldown')
        .setTitle('⏱️ Atur Cooldown Menfess');

      const cdPostInput = new TextInputBuilder()
        .setCustomId('cd_confess_sec')
        .setLabel('Cooldown Kirim Menfess Baru (detik, 5 - 3600)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(cfg.confessionCooldownSec || 60))
        .setPlaceholder('60')
        .setRequired(true)
        .setMaxLength(4);

      const cdReplyInput = new TextInputBuilder()
        .setCustomId('cd_reply_sec')
        .setLabel('Cooldown Balas Anonim (detik, 3 - 3600)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(cfg.confessionReplyCooldownSec || 15))
        .setPlaceholder('15')
        .setRequired(true)
        .setMaxLength(4);

      modal.addComponents(
        new ActionRowBuilder().addComponents(cdPostInput),
        new ActionRowBuilder().addComponents(cdReplyInput)
      );
      return interaction.showModal(modal);
    }

    if (baseId === 'confess_setup_panel') {
      const deployed = await deployOrRefreshPanel(interaction.guild);
      if (!deployed.ok) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Memasang Panel', deployed.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const isSeparated =
        cfg.confessionPanelChannel &&
        cfg.confessionChannel &&
        cfg.confessionPanelChannel !== cfg.confessionChannel;

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            '📮 Panel Menfess Terpasang!',
            `Panel interaktif Menfess berhasil dikirim ke <#${deployed.channel.id}>.\n` +
            (isSeparated
              ? `✨ Mode **Terpisah** aktif: semua kiriman akan masuk rapi ke <#${cfg.confessionChannel}>.\n`
              : `📌 Mode **1 Channel**: panel akan otomatis mengikuti di paling bawah jika Sticky aktif.\n`) +
            `🔗 [Lihat Panel](${deployed.message.url})`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // STAFF 1-CLICK MODERATION (confess_mod_*)
    // ==========================================
    if (baseId === 'confess_mod_delete') {
      const confessionNumber = parseInt(param1, 10);
      const res = await deleteConfessionMessage(interaction.guild, confessionNumber);
      if (!res.ok) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Menghapus', res.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      // Nonaktifkan tombol hapus di pesan log agar staf tahu sudah ditindak
      const disabledRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`confess_mod_deleted|${confessionNumber}`)
          .setLabel(`Dihapus oleh ${interaction.user.username}`.substring(0, 80))
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('✅')
          .setDisabled(true)
      );
      await interaction.message.edit({ components: [disabledRow] }).catch(() => {});

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            `🗑️ Menfess #${confessionNumber} Dihapus`,
            'Pesan Menfess publik (beserta thread diskusinya jika ada) berhasil dihapus.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'confess_mod_ban') {
      const targetUserId = param1;
      const confessionNumber = param2;
      const banned = new Set(cfg.confessionBannedUsers || []);
      if (banned.has(targetUserId)) {
        return interaction.reply({
          embeds: [BotEmbed.info('Sudah Diblokir', `Pengguna <@${targetUserId}> sudah berada di daftar blokir Menfess.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      banned.add(targetUserId);
      updateServerConfig(guildId, { confessionBannedUsers: Array.from(banned) });
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            '⛔ Pengirim Diblokir dari Menfess',
            `Pengirim **Menfess #${confessionNumber}** (<@${targetUserId}>) telah diblokir dari fitur Menfess.\n` +
            '_Gunakan `/setup confession aksi:unban` jika ingin membuka blokir._'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // PUBLIC MEMBER ACTIONS
    // ==========================================
    if (baseId === 'confess_btn_top') {
      const stats = getGuildStats(guildId);
      const topList = getTopConfessions(guildId, 5);

      const lines = topList.length > 0
        ? topList.map((e, i) => {
            const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
            const cat = CONFESSION_CATEGORIES[e.categoryKey] || CONFESSION_CATEGORIES.random;
            const snippet = String(e.content || '').replace(/\s+/g, ' ').substring(0, 65);
            const url = e.channelId && e.messageId
              ? `https://discord.com/channels/${guildId}/${e.channelId}/${e.messageId}`
              : null;
            const titleLink = url ? `[Menfess #${e.number}](${url})` : `Menfess #${e.number}`;
            return `${medal} ${cat.emoji} ${titleLink} — ❤️ **${e.likes?.length || 0}** • 💬 **${e.replyCount || 0}**\n> *${snippet}${e.content?.length > 65 ? '...' : ''}*`;
          }).join('\n\n')
        : '_Belum ada Menfess yang tercatat di server ini. Jadilah yang pertama mengirim!_';

      const embed = new EmbedBuilder()
        .setColor('#F59E0B')
        .setTitle(`🏆 Top Menfess Terpopuler • ${interaction.guild.name}`)
        .setDescription(lines)
        .addFields(
          { name: '📨 Total Menfess', value: `**${stats.totalConfessions}**`, inline: true },
          { name: '❤️ Total Suka', value: `**${stats.totalLikes}**`, inline: true },
          { name: '💬 Total Balasan', value: `**${stats.totalReplies}**`, inline: true }
        )
        .setFooter({ text: 'Diurutkan berdasarkan jumlah ❤️ Suka terbanyak' })
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (!cfg.confessionEnabled || !cfg.confessionChannel) {
      return interaction.reply({
        content: '⚠️ Fitur Menfess sedang tidak aktif di server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'confess_btn_new') {
      return interaction.showModal(buildNewConfessionModal('random'));
    }

    if (baseId === 'confess_btn_reply') {
      const confessionNumber = param1;
      if (cfg.confessionAllowReplies === false) {
        return interaction.reply({
          content: '⚠️ Fitur balasan anonim sedang dinonaktifkan di server ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const modal = new ModalBuilder()
        .setCustomId(`confess_modal_reply|${confessionNumber}`)
        .setTitle(`💬 Balas Anonim Menfess #${confessionNumber}`);

      const replyInput = new TextInputBuilder()
        .setCustomId('confess_reply_content')
        .setLabel('Isi Balasan Anonim Anda')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Tulis tanggapan atau balasan anonim Anda...')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(1500);

      modal.addComponents(new ActionRowBuilder().addComponents(replyInput));
      return interaction.showModal(modal);
    }

    if (baseId === 'confess_btn_like') {
      const confessionNumber = parseInt(param1, 10);
      const res = toggleLike(guildId, confessionNumber, interaction.user.id);
      if (!res) {
        return interaction.reply({
          content: `⚠️ Data Menfess #${confessionNumber} sudah terlalu lama atau tidak ditemukan.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const updatedEmbed = buildConfessionEmbed(res.entry);
      const updatedButtons = buildConfessionButtons(res.entry, cfg.confessionAllowReplies !== false, cfg);

      await interaction.update({
        embeds: [updatedEmbed],
        components: updatedButtons,
      });

      return interaction
        .followUp({
          content: res.liked
            ? `❤️ Kamu menyukai **Menfess #${confessionNumber}** (Total: **${res.likesCount}** suka).`
            : `💔 Kamu batal menyukai **Menfess #${confessionNumber}** (Total: **${res.likesCount}** suka).`,
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {});
    }

    if (baseId === 'confess_btn_report') {
      const confessionNumber = parseInt(param1, 10);
      const result = await reportConfession({
        guild: interaction.guild,
        confessionNumber,
        reporter: interaction.user,
      });

      if (!result.success) {
        return interaction.reply({
          embeds: [BotEmbed.error('Tidak Dapat Melaporkan', result.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            `🚩 Menfess #${confessionNumber} Dilaporkan`,
            'Laporan Anda beserta identitas asli pengirim telah diteruskan ke saluran log rahasia staf untuk ditindaklanjuti.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
