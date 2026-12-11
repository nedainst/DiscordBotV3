const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');

module.exports = {
  customId: 'sug_select_category',

  async execute(interaction) {
    const selectedCategory = interaction.values[0];
    const isKritik = selectedCategory === 'Kritik & Keluhan';

    const modal = new ModalBuilder()
      .setCustomId(`sug_create_modal|${selectedCategory}`)
      .setTitle(isKritik ? '⚠️ Formulir Kritik & Keluhan' : '💡 Formulir Saran & Ide Baru');

    const titleInput = new TextInputBuilder()
      .setCustomId('sug_title')
      .setLabel(isKritik ? '📌 Hal yang Dikeluhkan / Diperbaiki' : '📌 Judul Ide Singkat Anda')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder(
        isKritik
          ? 'Cth: Penataan voice channel, lag bot, aturan server...'
          : 'Cth: Tambahkan Saluran Mabar Valorant & Role Notifikasi'
      )
      .setRequired(true)
      .setMaxLength(100);

    const descInput = new TextInputBuilder()
      .setCustomId('sug_description')
      .setLabel(isKritik ? '📝 Penjelasan Detail Kendala & Usulan Solusi' : '📝 Deskripsi Detail & Manfaatnya')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder(
        isKritik
          ? 'Jelaskan kendala yang Anda rasakan serta harapan perbaikannya...'
          : 'Ceritakan detail ide ini dan bagaimana manfaatnya bagi server...'
      )
      .setRequired(true)
      .setMaxLength(1500);

    const imageInput = new TextInputBuilder()
      .setCustomId('sug_image')
      .setLabel('🖼️ Link Gambar / Bukti (Opsional)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('https://cdn.discordapp.com/... atau https://i.imgur.com/...')
      .setRequired(false)
      .setMaxLength(300);

    const anonInput = new TextInputBuilder()
      .setCustomId('sug_anon')
      .setLabel('🕵️ Kirim Secara Anonim? (Ketik: Ya / Tidak)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder(isKritik ? 'Ketik "Ya" jika ingin nama Anda disamarkan di publik' : 'Ketik: Ya atau Tidak (Default: Tidak)')
      .setValue(isKritik ? 'Ya' : 'Tidak')
      .setRequired(false)
      .setMaxLength(10);

    modal.addComponents(
      new ActionRowBuilder().addComponents(titleInput),
      new ActionRowBuilder().addComponents(descInput),
      new ActionRowBuilder().addComponents(imageInput),
      new ActionRowBuilder().addComponents(anonInput)
    );

    return interaction.showModal(modal);
  },
};
