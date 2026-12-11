const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  customId: 'btn_ann_open_poll',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const targetChannelId = parts[1] || interaction.channelId;

    const modal = new ModalBuilder()
      .setCustomId(`poll_modal_create|${targetChannelId}`)
      .setTitle('📊 Formulir Polling Komunitas');

    const questionInput = new TextInputBuilder()
      .setCustomId('poll_question')
      .setLabel('Pertanyaan Polling')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: Kapan waktu terbaik untuk Turnamen Game?')
      .setRequired(true)
      .setMinLength(5)
      .setMaxLength(150);

    const optAInput = new TextInputBuilder()
      .setCustomId('poll_opt_a')
      .setLabel('Opsi A')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: Sabtu Malam (20:00 WIB)')
      .setRequired(true)
      .setMinLength(1)
      .setMaxLength(80);

    const optBInput = new TextInputBuilder()
      .setCustomId('poll_opt_b')
      .setLabel('Opsi B')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: Minggu Sore (16:00 WIB)')
      .setRequired(true)
      .setMinLength(1)
      .setMaxLength(80);

    const optCInput = new TextInputBuilder()
      .setCustomId('poll_opt_c')
      .setLabel('Opsi C (Opsional)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: Hari Libur Nasional')
      .setRequired(false)
      .setMaxLength(80);

    const optDInput = new TextInputBuilder()
      .setCustomId('poll_opt_d')
      .setLabel('Opsi D (Opsional)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: Bebas / Ikut Mayoritas')
      .setRequired(false)
      .setMaxLength(80);

    modal.addComponents(
      new ActionRowBuilder().addComponents(questionInput),
      new ActionRowBuilder().addComponents(optAInput),
      new ActionRowBuilder().addComponents(optBInput),
      new ActionRowBuilder().addComponents(optCInput),
      new ActionRowBuilder().addComponents(optDInput)
    );

    return interaction.showModal(modal);
  },
};
