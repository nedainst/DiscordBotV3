const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');

/**
 * Button handler: Lanjut ke modal detail giveaway setelah channel + role + winners terpilih
 * Custom ID format: giveaway_flow_btn_next|<channelId>|<roleId>|<winnersCount>
 */
module.exports = {
  customId: 'giveaway_flow_btn_next',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const channelId = parts[1] || interaction.channelId;
    const roleId = parts[2] || '_';
    const winnersCount = parts[3] || '1';

    // Buka modal untuk detail hadiah & durasi (hanya TextInput)
    const modal = new ModalBuilder()
      .setCustomId(`giveaway_flow_modal_submit|${channelId}|${roleId}|${winnersCount}`)
      .setTitle('🎁 Detail Hadiah & Durasi — Langkah 2');

    const prizeInput = new TextInputBuilder()
      .setCustomId('giveaway_flow_prize')
      .setLabel('Hadiah yang Diperebutkan')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: Discord Nitro 1 Bulan / Steam Wallet 50K')
      .setRequired(true)
      .setMinLength(3)
      .setMaxLength(100);

    const durationInput = new TextInputBuilder()
      .setCustomId('giveaway_flow_duration')
      .setLabel('Durasi Giveaway (misal: 10m, 1h, 1d, 30s)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('10m = 10 menit | 1h = 1 jam | 1d = 1 hari')
      .setRequired(true)
      .setMaxLength(20);

    const notesInput = new TextInputBuilder()
      .setCustomId('giveaway_flow_notes')
      .setLabel('Syarat / Catatan Tambahan (Opsional)')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Contoh: Harus aktif minimal 7 hari, tidak boleh akun alt/tuyul...')
      .setRequired(false)
      .setMaxLength(500);

    modal.addComponents(
      new ActionRowBuilder().addComponents(prizeInput),
      new ActionRowBuilder().addComponents(durationInput),
      new ActionRowBuilder().addComponents(notesInput)
    );

    return interaction.showModal(modal);
  },
};
