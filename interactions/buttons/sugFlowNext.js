const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');

module.exports = {
  customId: 'sug_flow_btn_next',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const category = parts[1];
    const isAnon = parts[2];

    if (!category || category === '_') {
      return interaction.reply({
        content: '⚠️ Harap pilih Kategori terlebih dahulu!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const isKritik = category === 'Kritik & Keluhan';

    const modal = new ModalBuilder()
      .setCustomId(`sug_flow_modal_submit|${category}|${isAnon}`)
      .setTitle(isKritik ? '⚠️ Detail Kritik & Keluhan' : '💡 Detail Saran & Ide Baru');

    const titleInput = new TextInputBuilder()
      .setCustomId('sug_flow_title')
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
      .setCustomId('sug_flow_description')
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
      .setCustomId('sug_flow_image')
      .setLabel('🖼️ Link Gambar / Bukti (Opsional)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('https://cdn.discordapp.com/... atau https://i.imgur.com/...')
      .setRequired(false)
      .setMaxLength(300);

    modal.addComponents(
      new ActionRowBuilder().addComponents(titleInput),
      new ActionRowBuilder().addComponents(descInput),
      new ActionRowBuilder().addComponents(imageInput)
    );

    return interaction.showModal(modal);
  },
};
