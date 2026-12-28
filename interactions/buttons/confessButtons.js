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
  getOrCreateDraft,
  updateDraft,
  buildConfessionComposer,
  buildConfessionModal,
  getGuildStats,
  getTopConfessions,
  buildConfessionEmbed,
  buildConfessionButtons,
  deployOrRefreshPanel,
  deleteConfessionMessage,
  toggleReaction,
  toggleTagOptOut,
  reportConfession,
} = require('../../utils/confessionManager.js');
const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'confess_btn_compose',
    'confess_btn_new',
    'confess_btn_reply',
    'confess_btn_like',
    'confess_btn_relate',
    'confess_btn_report',
    'confess_btn_top',
    'confess_btn_privacy',
    'confess_draft_write',
    'confess_draft_ping',
    'confess_draft_anon',
    'confess_draft_spoiler',
    'confess_draft_clear',
    'confess_setup_toggle',
    'confess_setup_replies',
    'confess_setup_sticky',
    'confess_setup_ping',
    'confess_setup_dm',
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
      updateServerConfig(guildId, { confessionAllowReplies: cfg.confessionAllowReplies === false });
      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'confess_setup_sticky') {
      updateServerConfig(guildId, { confessionStickyPanel: cfg.confessionStickyPanel === false });
      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'confess_setup_ping') {
      updateServerConfig(guildId, { confessionAllowPing: cfg.confessionAllowPing === false });
      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'confess_setup_dm') {
      updateServerConfig(guildId, { confessionDmNotify: !cfg.confessionDmNotify });
      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'confess_setup_cooldown') {
      const modal = new ModalBuilder()
        .setCustomId('confess_modal_cooldown')
        .setTitle('⏱️ Atur Cooldown Menfess');

      const cdPostInput = new TextInputBuilder()
        .setCustomId('cd_confess_sec')
        .setLabel('Cooldown Kirim Menfess Baru (detik, 5-3600)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(cfg.confessionCooldownSec || 60))
        .setPlaceholder('60')
        .setRequired(true)
        .setMaxLength(4);

      const cdReplyInput = new TextInputBuilder()
        .setCustomId('cd_reply_sec')
        .setLabel('Cooldown Balas Anonim (detik, 3-3600)')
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
            '📮 Panel Menfess 4.0 Terpasang!',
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
            '_Gunakan `/setup confession` jika ingin mengelola blokir._'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // DRAFT COMPOSER CONTROLS (confess_draft_*)
    // ==========================================
    if (baseId === 'confess_draft_write') {
      const draft = getOrCreateDraft(guildId, interaction.user.id);
      return interaction.showModal(buildConfessionModal(draft.categoryKey, true));
    }

    if (baseId === 'confess_draft_ping') {
      const current = getOrCreateDraft(guildId, interaction.user.id);
      const draft = updateDraft(guildId, interaction.user.id, { pingTagged: !current.pingTagged });
      const composer = buildConfessionComposer(guildId, interaction.user.id, draft);
      return interaction.update({ embeds: [composer.embed], components: composer.components });
    }

    if (baseId === 'confess_draft_anon') {
      const current = getOrCreateDraft(guildId, interaction.user.id);
      const draft = updateDraft(guildId, interaction.user.id, { anonymous: !current.anonymous });
      const composer = buildConfessionComposer(guildId, interaction.user.id, draft);
      return interaction.update({ embeds: [composer.embed], components: composer.components });
    }

    if (baseId === 'confess_draft_spoiler') {
      const current = getOrCreateDraft(guildId, interaction.user.id);
      const draft = updateDraft(guildId, interaction.user.id, { spoiler: !current.spoiler });
      const composer = buildConfessionComposer(guildId, interaction.user.id, draft);
      return interaction.update({ embeds: [composer.embed], components: composer.components });
    }

    if (baseId === 'confess_draft_clear') {
      const draft = updateDraft(guildId, interaction.user.id, { taggedUserIds: [] });
      const composer = buildConfessionComposer(guildId, interaction.user.id, draft);
      return interaction.update({ embeds: [composer.embed], components: composer.components });
    }

    // ==========================================
    // PUBLIC MEMBER ACTIONS
    // ==========================================
    if (baseId === 'confess_btn_privacy') {
      const res = toggleTagOptOut(guildId, interaction.user.id);
      return interaction.reply({
        embeds: [
          res.optedOut
            ? BotEmbed.warning(
                '🔕 Privasi Tag Diaktifkan',
                'Sekarang member lain **tidak dapat men-tag atau men-ping** akunmu di Menfess server ini.\n_Klik tombol **Privasi Tag** lagi kapan saja untuk mengizinkan kembali._'
              )
            : BotEmbed.success(
                '🔔 Privasi Tag Dinonaktifkan',
                'Kamu kembali **mengizinkan** member lain untuk men-tag akunmu di Menfess server ini.'
              ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'confess_btn_top') {
      const stats = getGuildStats(guildId);
      const topList = getTopConfessions(guildId, 5);

      const lines =
        topList.length > 0
          ? topList
              .map((e, i) => {
                const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
                const cat = CONFESSION_CATEGORIES[e.categoryKey] || CONFESSION_CATEGORIES.random;
                const snippet = String(e.content || '').replace(/\s+/g, ' ').substring(0, 65);
                const url =
                  e.channelId && e.messageId
                    ? `https://discord.com/channels/${guildId}/${e.channelId}/${e.messageId}`
                    : null;
                const titleLink = url ? `[Menfess #${e.number}](${url})` : `Menfess #${e.number}`;
                return `${medal} ${cat.emoji} ${titleLink} — ❤️ **${e.likes?.length || 0}** • 🔥 **${e.relates?.length || 0}** • 💬 **${e.replyCount || 0}**\n> *${snippet}${e.content?.length > 65 ? '...' : ''}*`;
              })
              .join('\n\n')
          : '_Belum ada Menfess yang tercatat di server ini. Jadilah yang pertama mengirim!_';

      const embed = new EmbedBuilder()
        .setColor('#F59E0B')
        .setTitle(`🏆 Top Menfess Terpopuler • ${interaction.guild.name}`)
        .setDescription(lines)
        .addFields(
          { name: '📨 Total Menfess', value: `**${stats.totalConfessions}**`, inline: true },
          { name: '❤️ & 🔥 Reaksi', value: `**${stats.totalLikes + stats.totalRelates}**`, inline: true },
          { name: '💬 Total Balasan', value: `**${stats.totalReplies}**`, inline: true }
        )
        .setFooter({ text: 'Diurutkan berdasarkan total reaksi (❤️ Suka + 🔥 Relate) terbanyak' })
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (!cfg.confessionEnabled || !cfg.confessionChannel) {
      return interaction.reply({
        content: '⚠️ Fitur Menfess sedang tidak aktif di server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'confess_btn_compose') {
      const draft = getOrCreateDraft(guildId, interaction.user.id);
      const composer = buildConfessionComposer(guildId, interaction.user.id, draft);
      return interaction.reply({
        embeds: [composer.embed],
        components: composer.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'confess_btn_new') {
      return interaction.showModal(buildConfessionModal('random', false));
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

    if (baseId === 'confess_btn_like' || baseId === 'confess_btn_relate') {
      const confessionNumber = parseInt(param1, 10);
      const reactionType = baseId === 'confess_btn_relate' ? 'relate' : 'like';
      const res = toggleReaction(guildId, confessionNumber, interaction.user.id, reactionType);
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

      const feedback =
        reactionType === 'relate'
          ? res.active
            ? `🔥 Kamu merasa relate dengan **Menfess #${confessionNumber}** (Total: **${res.count}**).`
            : `💨 Kamu membatalkan reaksi Relate pada **Menfess #${confessionNumber}**.`
          : res.active
            ? `❤️ Kamu menyukai **Menfess #${confessionNumber}** (Total: **${res.count}** suka).`
            : `💔 Kamu batal menyukai **Menfess #${confessionNumber}** (Total: **${res.count}** suka).`;

      return interaction
        .followUp({ content: feedback, flags: MessageFlags.Ephemeral })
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
