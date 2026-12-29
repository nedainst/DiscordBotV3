const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  SUG_PRIORITIES,
  getOrCreateSugDraft,
  updateSugDraft,
  buildSuggestionComposer,
  buildSuggestionComposeModal,
  getSuggestion,
  deleteSuggestion,
  getSuggestionsByGuild,
  getSuggestionsByUser,
  getSuggestionStats,
  getCategoryEmoji,
  getGuildChannel,
  fetchChannelMessage,
} = require('../../utils/suggestionManager.js');

function buildExplorerPayload(guild, filterKey = 'voting') {
  const guildId = guild.id;
  const serverConfig = getServerConfig(guildId);
  const threshold = serverConfig.suggestionUpvoteThreshold || 5;
  const all = getSuggestionsByGuild(guildId);

  let filtered = [];
  let heading = '🗳️ Usulan Voting Aktif';
  let color = '#38BDF8';

  if (filterKey === 'popular') {
    filtered = all
      .filter((s) => (s.upvotes?.length || 0) >= threshold)
      .sort((a, b) => (b.upvotes?.length || 0) - (a.upvotes?.length || 0));
    heading = `🌟 Ide Populer (≥ ${threshold} Upvote)`;
    color = '#F59E0B';
  } else if (filterKey === 'implemented') {
    filtered = all.filter((s) => s.status === 'implemented' || s.status === 'accepted');
    heading = '🚀 Ide Disetujui & Sudah Dirilis';
    color = '#10B981';
  } else if (filterKey === 'considered') {
    filtered = all.filter((s) => s.status === 'considered');
    heading = '🟡 Sedang Dipertimbangkan Staf';
    color = '#F59E0B';
  } else {
    filtered = all.filter((s) => s.status === 'voting');
    heading = '🗳️ Usulan Voting Aktif';
    color = '#38BDF8';
  }

  const lines =
    filtered.length > 0
      ? filtered.slice(0, 8).map((s) => {
          const up = s.upvotes?.length || 0;
          const down = s.downvotes?.length || 0;
          const catEmoji = getCategoryEmoji(s.category);
          const link =
            s.channelId && s.messageId
              ? `[Lihat & Vote](https://discord.com/channels/${guildId}/${s.channelId}/${s.messageId})`
              : '_Menunggu saluran publik_';
          return `• **#${s.id}** ${catEmoji} **${s.title}**\n  └ 👍 \`${up}\` • 👎 \`${down}\` • ${link}`;
        })
      : ['_Belum ada usulan pada kategori filter ini._'];

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(`🔍 Jelajahi Ide Server — ${heading}`)
    .setDescription(lines.join('\n\n'))
    .setFooter({ text: `Menampilkan ${Math.min(8, filtered.length)} dari ${filtered.length} ide cocok • Gunakan tombol filter di bawah` })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_sug_explore_filter|voting')
      .setLabel('Voting Aktif')
      .setStyle(filterKey === 'voting' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🗳️'),
    new ButtonBuilder()
      .setCustomId('btn_sug_explore_filter|popular')
      .setLabel('Populer')
      .setStyle(filterKey === 'popular' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🌟'),
    new ButtonBuilder()
      .setCustomId('btn_sug_explore_filter|implemented')
      .setLabel('Disetujui / Rilis')
      .setStyle(filterKey === 'implemented' ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🚀'),
    new ButtonBuilder()
      .setCustomId('btn_sug_explore_filter|considered')
      .setLabel('Dipertimbangkan')
      .setStyle(filterKey === 'considered' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🟡')
  );

  return { embeds: [embed], components: [row], files: [], attachments: [] };
}

module.exports = {
  customId: [
    'btn_sug_compose',
    'btn_sug_quick_create',
    'btn_sug_my_history',
    'btn_sug_my_edit',
    'btn_sug_my_withdraw',
    'btn_sug_explorer',
    'btn_sug_explore_filter',
    'btn_sug_public_stats',
    'sug_draft_write',
    'sug_draft_priority',
    'sug_draft_anon',
  ],

  async execute(interaction) {
    const [baseId, param1] = interaction.customId.split('|');
    const serverConfig = getServerConfig(interaction.guildId);

    // ==========================================
    // 1. STUDIO SARAN (COMPOSER & TOGGLES)
    // ==========================================
    if (baseId === 'btn_sug_compose' || baseId === 'btn_sug_quick_create') {
      const draft = getOrCreateSugDraft(interaction.guildId, interaction.user.id, 'Umum');
      const composer = buildSuggestionComposer(interaction.guildId, interaction.user.id, serverConfig, draft);
      return interaction.reply({
        embeds: [composer.embed],
        components: composer.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'sug_draft_write') {
      const draft = getOrCreateSugDraft(interaction.guildId, interaction.user.id);
      return interaction.showModal(buildSuggestionComposeModal(draft));
    }

    if (baseId === 'sug_draft_priority') {
      const current = getOrCreateSugDraft(interaction.guildId, interaction.user.id);
      const nextPrio = (SUG_PRIORITIES[current.priority] || SUG_PRIORITIES.normal).next;
      const draft = updateSugDraft(interaction.guildId, interaction.user.id, { priority: nextPrio });
      const composer = buildSuggestionComposer(interaction.guildId, interaction.user.id, serverConfig, draft);
      return interaction.update({ embeds: [composer.embed], components: composer.components });
    }

    if (baseId === 'sug_draft_anon') {
      const current = getOrCreateSugDraft(interaction.guildId, interaction.user.id);
      const draft = updateSugDraft(interaction.guildId, interaction.user.id, { isAnonymous: !current.isAnonymous });
      const composer = buildSuggestionComposer(interaction.guildId, interaction.user.id, serverConfig, draft);
      return interaction.update({ embeds: [composer.embed], components: composer.components });
    }

    // ==========================================
    // 2. RIWAYAT USULAN SAYA + EDIT / TARIK SENDIRI
    // ==========================================
    if (baseId === 'btn_sug_my_history') {
      const myList = getSuggestionsByUser(interaction.guildId, interaction.user.id);

      if (myList.length === 0) {
        return interaction.reply({
          content: '📭 Anda belum pernah mengirimkan ide atau kritik di server ini. Klik tombol **Studio Saran** untuk mulai berkontribusi!',
          flags: MessageFlags.Ephemeral,
        });
      }

      const statusLabels = {
        review: '⏳ Menunggu Review Staf',
        voting: '🗳️ Voting Publik',
        considered: '🟡 Dipertimbangkan',
        accepted: '🟢 Disetujui',
        implemented: '🚀 Dirilis',
        rejected: '🔴 Ditolak',
        duplicate: '📑 Duplikat',
      };

      const top10 = myList.slice(0, 10);
      const lines = top10.map((s) => {
        const up = s.upvotes?.length || 0;
        const down = s.downvotes?.length || 0;
        const status = statusLabels[s.status] || s.status;
        const catEmoji = getCategoryEmoji(s.category);
        const note = s.moderatorNote ? `\n  └ 📝 Catatan Staf: *"${s.moderatorNote}"*` : '';
        const link =
          s.channelId && s.messageId
            ? ` • [Lihat](https://discord.com/channels/${s.guildId}/${s.channelId}/${s.messageId})`
            : '';
        return `• **#${s.id}: ${s.title}** (${catEmoji} \`${s.category}\`)\n  └ **${status}** • 👍 ${up} | 👎 ${down}${link}${note}`;
      });

      const embed = new EmbedBuilder()
        .setColor('#38BDF8')
        .setTitle(`📜 Riwayat Usulan Anda (${myList.length} Total)`)
        .setDescription(lines.join('\n\n'))
        .setFooter({ text: 'Pilih usulan aktif di dropdown bawah jika ingin mengedit typo atau menarik usulan.' })
        .setTimestamp();

      const editable = myList.filter((s) => ['review', 'voting', 'considered'].includes(s.status)).slice(0, 15);
      const components = [];
      if (editable.length > 0) {
        const manageSelect = new StringSelectMenuBuilder()
          .setCustomId('sug_my_manage')
          .setPlaceholder('✏️ Pilih usulan aktif untuk di-Edit atau Tarik kembali...')
          .addOptions(
            editable.map((s) =>
              new StringSelectMenuOptionBuilder()
                .setLabel(`#${s.id} — ${String(s.title).slice(0, 80)}`)
                .setValue(String(s.id))
                .setDescription(`Status: ${s.status.toUpperCase()} • Kategori: ${s.category}`)
                .setEmoji(getCategoryEmoji(s.category))
            )
          );
        components.push(new ActionRowBuilder().addComponents(manageSelect));
      }

      return interaction.reply({ embeds: [embed], components, flags: MessageFlags.Ephemeral });
    }

    if (baseId === 'btn_sug_my_edit') {
      const sug = getSuggestion(param1);
      if (!sug || sug.authorId !== interaction.user.id) {
        return interaction.reply({ content: '⚠️ Usulan tidak ditemukan atau bukan milik Anda.', flags: MessageFlags.Ephemeral });
      }

      const modal = new ModalBuilder()
        .setCustomId(`sug_edit_own_modal|${sug.id}`)
        .setTitle(`✏️ Edit Usulan #${sug.id}`);

      const titleInput = new TextInputBuilder()
        .setCustomId('sug_title')
        .setLabel('Judul Usulan')
        .setStyle(TextInputStyle.Short)
        .setValue(sug.title.slice(0, 100))
        .setRequired(true)
        .setMaxLength(100);

      const descInput = new TextInputBuilder()
        .setCustomId('sug_description')
        .setLabel('Detail Usulan & Manfaatnya')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(sug.description.slice(0, 1500))
        .setRequired(true)
        .setMaxLength(1500);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(descInput)
      );
      return interaction.showModal(modal);
    }

    if (baseId === 'btn_sug_my_withdraw') {
      const sug = getSuggestion(param1);
      if (!sug || sug.authorId !== interaction.user.id) {
        return interaction.reply({ content: '⚠️ Usulan tidak ditemukan atau bukan milik Anda.', flags: MessageFlags.Ephemeral });
      }
      if (!['review', 'voting', 'considered'].includes(sug.status)) {
        return interaction.reply({ content: '🔒 Usulan yang sudah diputuskan final tidak bisa ditarik.', flags: MessageFlags.Ephemeral });
      }

      await interaction.deferUpdate();

      if (sug.channelId && sug.messageId) {
        const ch = await getGuildChannel(interaction.guild, sug.channelId);
        const m = ch ? await fetchChannelMessage(ch, sug.messageId) : null;
        if (m) await m.delete().catch(() => {});
      }
      if (sug.threadId) {
        const th = await getGuildChannel(interaction.guild, sug.threadId);
        if (th) await th.delete().catch(() => {});
      }
      if (sug.staffChannelId && sug.staffMessageId) {
        const sch = await getGuildChannel(interaction.guild, sug.staffChannelId);
        const sm = sch ? await fetchChannelMessage(sch, sug.staffMessageId) : null;
        if (sm) await sm.delete().catch(() => {});
      }

      deleteSuggestion(sug.id);

      return interaction.editReply({
        content: `🗑️ Usulan **#${sug.id} (${sug.title})** berhasil Anda tarik & hapus dari server.`,
        embeds: [],
        components: [],
      });
    }

    // ==========================================
    // 3. JELAJAHI IDE (INTERACTIVE EXPLORER)
    // ==========================================
    if (baseId === 'btn_sug_explorer') {
      const payload = buildExplorerPayload(interaction.guild, 'voting');
      return interaction.reply({ ...payload, flags: MessageFlags.Ephemeral });
    }

    if (baseId === 'btn_sug_explore_filter') {
      const payload = buildExplorerPayload(interaction.guild, param1 || 'voting');
      return interaction.update(payload);
    }

    // ==========================================
    // 4. STATISTIK & RINGKASAN ASPIRASI (PURE EMBED)
    // ==========================================
    if (baseId === 'btn_sug_public_stats') {
      const stats = getSuggestionStats(interaction.guildId);
      const decided = (stats.acceptedCount || 0) + (stats.implementedCount || 0) + (stats.rejectedCount || 0);
      const positive = (stats.acceptedCount || 0) + (stats.implementedCount || 0);
      const acceptPct = decided > 0 ? Math.round((positive / decided) * 100) : 0;

      const topLines =
        stats.topUpvoted.length > 0
          ? stats.topUpvoted
              .map((s, idx) => {
                const up = s.upvotes?.length || 0;
                const down = s.downvotes?.length || 0;
                const net = up - down;
                const scoreStr = net > 0 ? `+${net}` : `${net}`;
                const link =
                  s.channelId && s.messageId
                    ? ` • [Buka](https://discord.com/channels/${s.guildId}/${s.channelId}/${s.messageId})`
                    : '';
                return `**${idx + 1}.** #${s.id} **${s.title}** (\`${scoreStr}\` • ${up} setuju)${link}`;
              })
              .join('\n')
          : '*Belum ada usulan yang masuk.*';

      const embed = new EmbedBuilder()
        .setColor('#2B2D31')
        .setTitle(`Statistik & Top Usulan — ${interaction.guild.name}`)
        .addFields(
          { name: 'Total Ide', value: `\`${stats.total}\``, inline: true },
          { name: 'Voting Aktif', value: `\`${stats.votingCount}\``, inline: true },
          { name: 'Tingkat Disetujui', value: `\`${acceptPct}%\` (${positive} diterima/rilis)`, inline: true },
          { name: 'Usulan Terpopuler', value: topLines, inline: false }
        )
        .setFooter({ text: 'Gunakan tombol filter di bawah untuk menjelajahi usulan.' });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_sug_explore_filter|voting').setLabel('Voting Aktif').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('btn_sug_explore_filter|popular').setLabel('Populer').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('btn_sug_explore_filter|implemented').setLabel('Disetujui / Rilis').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('btn_sug_explore_filter|considered').setLabel('Dipertimbangkan').setStyle(ButtonStyle.Secondary)
      );

      return interaction.reply({
        embeds: [embed],
        components: [row],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
