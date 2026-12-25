const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const {
  getSuggestionsByUser,
  getSuggestionStats,
  getCategoryEmoji,
} = require('../../utils/suggestionManager.js');

module.exports = {
  customId: ['btn_sug_quick_create', 'btn_sug_my_history', 'btn_sug_public_stats'],

  async execute(interaction) {
    // ==========================================
    // 1. TOMBOL BUAT USULAN CEPAT (MODAL)
    // ==========================================
    if (interaction.customId === 'btn_sug_quick_create') {
      const modal = new ModalBuilder()
        .setCustomId('sug_create_modal|Umum')
        .setTitle('💡 Kirim Saran & Ide Baru');

      const titleInput = new TextInputBuilder()
        .setCustomId('sug_title')
        .setLabel('Judul Usulan Singkat')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Cth: Tambah Saluran Seni, Event Turnamen, Perbaikan Role...')
        .setRequired(true)
        .setMaxLength(100);

      const categoryInput = new TextInputBuilder()
        .setCustomId('sug_category')
        .setLabel('Kategori (Bot/Event/Server/Kritik/Umum)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ketik: Fitur Bot / Event / Server / Kritik & Keluhan / Umum')
        .setValue('Umum')
        .setRequired(true)
        .setMaxLength(50);

      const descInput = new TextInputBuilder()
        .setCustomId('sug_description')
        .setLabel('Detail Usulan & Manfaatnya Bagi Server')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Jelaskan ide Anda, mengapa ini bermanfaat, dan bagaimana cara kerjanya...')
        .setRequired(true)
        .setMaxLength(1500);

      const imageInput = new TextInputBuilder()
        .setCustomId('sug_image')
        .setLabel('Link Gambar / Bukti Pendukung (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://cdn.discordapp.com/... atau https://i.imgur.com/...')
        .setRequired(false)
        .setMaxLength(300);

      const anonInput = new TextInputBuilder()
        .setCustomId('sug_anon')
        .setLabel('Kirim Anonim? (Ketik: Ya / Tidak)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ketik "Ya" jika ingin nama Anda disamarkan dari publik')
        .setValue('Tidak')
        .setRequired(false)
        .setMaxLength(10);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(categoryInput),
        new ActionRowBuilder().addComponents(descInput),
        new ActionRowBuilder().addComponents(imageInput),
        new ActionRowBuilder().addComponents(anonInput)
      );

      return interaction.showModal(modal);
    }

    // ==========================================
    // 2. TOMBOL RIWAYAT USULAN SAYA
    // ==========================================
    if (interaction.customId === 'btn_sug_my_history') {
      const myList = getSuggestionsByUser(interaction.guildId, interaction.user.id);

      if (myList.length === 0) {
        return interaction.reply({
          content: '📭 Anda belum pernah mengirimkan ide atau kritik di server ini. Klik tombol **Buat Usulan** di panel untuk mulai berkontribusi!',
          flags: MessageFlags.Ephemeral,
        });
      }

      const statusLabels = {
        review: '⏳ Menunggu Review Staf',
        voting: '🗳️ Sedang Voting Publik',
        considered: '🟡 Sedang Dipertimbangkan',
        accepted: '🟢 Diterima & Disetujui',
        implemented: '🚀 Selesai Diimplementasikan',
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
        const link = s.channelId && s.messageId ? ` • [Lihat Pesan](https://discord.com/channels/${s.guildId}/${s.channelId}/${s.messageId})` : '';
        return `• **#${s.id}: ${s.title}** (${catEmoji} \`${s.category}\`)\n  └ Status: **${status}** • Dukungan: 👍 ${up} | 👎 ${down}${link}${note}`;
      });

      const embed = new EmbedBuilder()
        .setColor('#38BDF8')
        .setTitle(`📝 Riwayat Usulan Anda (${myList.length} Total)`)
        .setDescription(lines.join('\n\n'))
        .setFooter({ text: 'Silhouette Suggestions • Terima kasih telah membantu memajukan komunitas kami!' })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 3. TOMBOL TOP IDE & STATISTIK PUBLIK
    // ==========================================
    if (interaction.customId === 'btn_sug_public_stats') {
      const stats = getSuggestionStats(interaction.guildId);

      const topLines = stats.topUpvoted.length > 0
        ? stats.topUpvoted.map((s, idx) => {
            const up = s.upvotes?.length || 0;
            const down = s.downvotes?.length || 0;
            const net = up - down;
            const scoreStr = net > 0 ? `+${net}` : `${net}`;
            const link = s.channelId && s.messageId ? ` • [Pesan](https://discord.com/channels/${s.guildId}/${s.channelId}/${s.messageId})` : '';
            return `**${idx + 1}.** #${s.id} **${s.title}** (👍 ${up} • 👎 ${down} | \`${scoreStr}\`)${link}`;
          }).join('\n')
        : '*Belum ada usulan yang masuk.*';

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle(`📊 Statistik Saran Server & 5 Ide Terpopuler`)
        .setDescription(`Ringkasan aktivitas aspirasi komunitas di **${interaction.guild.name}**:`)
        .addFields(
          {
            name: '📈 Ringkasan Aspirasi',
            value:
              `• Total Seluruh Ide: **${stats.total}**\n` +
              `• 🗳️ Voting Aktif: **${stats.votingCount}** | ⏳ Menunggu Review: **${stats.reviewCount}**\n` +
              `• 🟢 Disetujui: **${stats.acceptedCount}** | 🚀 Selesai Rilis: **${stats.implementedCount}**\n` +
              `• 🟡 Dipertimbangkan: **${stats.consideredCount}** | 🔴 Ditolak: **${stats.rejectedCount}**`,
            inline: false,
          },
          {
            name: '🌟 5 Usulan Paling Populer (Dukungan Komunitas Tertinggi)',
            value: topLines,
            inline: false,
          }
        )
        .setFooter({ text: 'Silhouette Transparency • Data diperbarui real-time' })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
