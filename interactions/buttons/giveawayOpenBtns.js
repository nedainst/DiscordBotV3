const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  customId: 'btn_giveaway_open_create',

  async execute(interaction) {
    const modal = new ModalBuilder()
      .setCustomId('giveaway_modal_create')
      .setTitle('🎉 Buat Giveaway Baru');

    const prizeInput = new TextInputBuilder()
      .setCustomId('giveaway_prize')
      .setLabel('Hadiah yang Diperebutkan')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: Discord Nitro 1 Bulan / Steam Wallet 50k')
      .setRequired(true)
      .setMaxLength(100);

    const durationInput = new TextInputBuilder()
      .setCustomId('giveaway_duration')
      .setLabel('Durasi (misal: 10m, 1h, 1d, 30s)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('10m = 10 menit | 1h = 1 jam | 1d = 1 hari')
      .setRequired(true)
      .setMaxLength(20);

    const winnersInput = new TextInputBuilder()
      .setCustomId('giveaway_winners')
      .setLabel('Jumlah Pemenang (Default: 1)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('1')
      .setValue('1')
      .setRequired(true)
      .setMaxLength(3);

    const notesInput = new TextInputBuilder()
      .setCustomId('giveaway_notes')
      .setLabel('Syarat / Catatan Tambahan (Opsional)')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Contoh: Harus aktif di server, tidak boleh akun tuyul/alt...')
      .setRequired(false)
      .setMaxLength(400);

    modal.addComponents(
      new ActionRowBuilder().addComponents(prizeInput),
      new ActionRowBuilder().addComponents(durationInput),
      new ActionRowBuilder().addComponents(winnersInput),
      new ActionRowBuilder().addComponents(notesInput)
    );

    return interaction.showModal(modal);
  },
};
