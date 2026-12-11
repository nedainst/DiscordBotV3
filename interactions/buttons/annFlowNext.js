const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  customId: 'ann_flow_btn_next',

  async execute(interaction) {
    // customId format: ann_flow_btn_next|<targetChannelId>|<ping>|<color>
    const parts = interaction.customId.split('|');
    const targetChannelId = parts[1];
    const ping = parts[2];
    const color = parts[3];

    // The modal's custom ID needs to pass these along to the final submission
    const modal = new ModalBuilder()
      .setCustomId(`ann_flow_modal_submit|${targetChannelId}|${ping}|${color}`)
      .setTitle('📢 Isi Teks Pengumuman');

    const titleInput = new TextInputBuilder()
      .setCustomId('ann_title')
      .setLabel('Judul Pengumuman')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: 🚀 PEMBARUAN SERVER & FITUR BARU!')
      .setRequired(true)
      .setMinLength(3)
      .setMaxLength(100);

    const contentInput = new TextInputBuilder()
      .setCustomId('ann_content')
      .setLabel('Isi Teks Pengumuman (Mendukung Markdown)')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Tuliskan detail pengumuman Anda di sini...')
      .setRequired(true)
      .setMinLength(10)
      .setMaxLength(2000);

    const imageInput = new TextInputBuilder()
      .setCustomId('ann_image')
      .setLabel('URL Gambar Banner (Opsional)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('https://example.com/banner.png')
      .setRequired(false)
      .setMaxLength(300);

    modal.addComponents(
      new ActionRowBuilder().addComponents(titleInput),
      new ActionRowBuilder().addComponents(contentInput),
      new ActionRowBuilder().addComponents(imageInput)
    );

    return interaction.showModal(modal);
  },
};
