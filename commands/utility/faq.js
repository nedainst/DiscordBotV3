const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { communityManager } = require('../../utils/communityManager.js');

module.exports = {
  moduleName: 'community',
  data: new SlashCommandBuilder()
    .setName('faq')
    .setDescription('Basis Pengetahuan & Tanya Jawab Komunitas Server')
    // 1. SEARCH
    .addSubcommand((sub) =>
      sub
        .setName('search')
        .setDescription('Cari jawaban pertanyaan atau panduan server berdasarkan kata kunci')
        .addStringOption((opt) =>
          opt
            .setName('query')
            .setDescription('Kata kunci pertanyaan (misal: "cara verifikasi", "role", "tiket")')
            .setRequired(true)
        )
    )
    // 2. LIST
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Melihat seluruh daftar topik tanya jawab di server')
        .addStringOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Filter berdasarkan nama kategori')
            .setRequired(false)
        )
    )
    // 3. ADD (Admin)
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Menambahkan entri FAQ baru ke basis pengetahuan server (Admin only)')
        .addStringOption((opt) =>
          opt
            .setName('pertanyaan')
            .setDescription('Teks pertanyaan FAQ')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('jawaban')
            .setDescription('Teks penjelasan jawaban')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Kategori FAQ (misal: "Umum", "Role", "Tiket", "Donasi")')
            .setRequired(false)
        )
    )
    // 4. DELETE (Admin)
    .addSubcommand((sub) =>
      sub
        .setName('delete')
        .setDescription('Menghapus entri FAQ dari basis pengetahuan (Admin only)')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('ID entri FAQ yang ingin dihapus')
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (!guildId) {
      return interaction.reply({
        content: '❌ Perintah ini hanya dapat digunakan di dalam server Discord.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // -------------------------------------------------------------
    // SUBCOMMAND: SEARCH
    // -------------------------------------------------------------
    if (sub === 'search') {
      const query = interaction.options.getString('query');
      await interaction.deferReply();

      const matches = await communityManager.searchFaq(guildId, query);

      if (!matches || matches.length === 0) {
        return interaction.editReply({
          content: `🔍 Tidak ditemukan topik FAQ yang cocok dengan kata kunci **"${query}"**.\nSilakan hubungi staf atau buat tiket bantuan jika Anda memerlukan informasi lebih lanjut.`,
        });
      }

      // Jika hanya ada 1 hasil yang sangat cocok (skor >= 50), tampilkan langsung jawabannya
      if (matches.length === 1 || matches[0].score >= 80) {
        const rendered = await communityManager.renderFaqAnswer(guildId, matches[0]);
        return interaction.editReply({
          content: rendered.content || undefined,
          embeds: rendered.embeds || [],
          allowedMentions: rendered.allowedMentions || { parse: [] },
        });
      }

      // Jika ada beberapa hasil, tampilkan ringkasan hasil pencarian
      const rendered = await communityManager.renderFaqSearchResults(guildId, query, matches);
      return interaction.editReply({
        content: rendered.content || undefined,
        embeds: rendered.embeds || [],
        allowedMentions: rendered.allowedMentions || { parse: [] },
      });
    }

    // -------------------------------------------------------------
    // SUBCOMMAND: LIST
    // -------------------------------------------------------------
    if (sub === 'list') {
      const cat = interaction.options.getString('kategori');
      await interaction.deferReply();

      const faqs = await communityManager.getFaqs(guildId, cat);
      if (!faqs || faqs.length === 0) {
        return interaction.editReply({
          content: cat
            ? `📁 Belum ada entri FAQ dalam kategori **"${cat}"**.`
            : '📚 Server ini belum memiliki daftar FAQ yang tersimpan.',
        });
      }

      const embed = new EmbedBuilder()
        .setTitle(`📚 Basis Pengetahuan Server ${cat ? `[${cat}]` : ''}`)
        .setDescription(
          faqs.slice(0, 10).map((f, i) =>
            `**${i + 1}. ${f.question}** [_${f.category}_]\n> ${f.answer.length > 100 ? f.answer.slice(0, 97) + '...' : f.answer}\n_ID: \`${f.id}\`_`
          ).join('\n\n')
        )
        .setColor('#5865F2')
        .setFooter({ text: `${interaction.guild.name} • Total ${faqs.length} entri FAQ` })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // -------------------------------------------------------------
    // SUBCOMMAND: ADD (Admin Only)
    // -------------------------------------------------------------
    if (sub === 'add') {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({
          content: '❌ Anda memerlukan izin **Kelola Server (Manage Server)** untuk menambahkan FAQ.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const question = interaction.options.getString('pertanyaan');
      const answer = interaction.options.getString('jawaban');
      const category = interaction.options.getString('kategori') || 'Umum';

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      try {
        const created = await communityManager.createFaq(guildId, {
          question,
          answer,
          category,
        });

        return interaction.editReply({
          content: `✅ FAQ baru berhasil ditambahkan!\n**Pertanyaan:** ${created.question}\n**Kategori:** ${created.category}\n**ID:** \`${created.id}\``,
        });
      } catch (err) {
        return interaction.editReply({
          content: `❌ Gagal menambahkan FAQ: ${err.message}`,
        });
      }
    }

    // -------------------------------------------------------------
    // SUBCOMMAND: DELETE (Admin Only)
    // -------------------------------------------------------------
    if (sub === 'delete') {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({
          content: '❌ Anda memerlukan izin **Kelola Server (Manage Server)** untuk menghapus FAQ.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const id = interaction.options.getString('id');
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      try {
        await communityManager.deleteFaq(guildId, id);
        return interaction.editReply({
          content: `✅ Entri FAQ dengan ID \`${id}\` berhasil dihapus.`,
        });
      } catch (err) {
        return interaction.editReply({
          content: `❌ Gagal menghapus FAQ: ${err.message}`,
        });
      }
    }
  },
};
