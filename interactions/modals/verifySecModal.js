const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_sec_modal',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const rawMinAge = interaction.fields.getTextInputValue('min_age_input');
    const rawMaxAttempts = interaction.fields.getTextInputValue('max_attempts_input');
    const rawDmWelcome = interaction.fields.getTextInputValue('dm_welcome_input');
    const rawDmMsg = interaction.fields.getTextInputValue('dm_msg_input');

    const minAge = Math.max(0, parseInt(rawMinAge, 10) || 0);
    const maxAttempts = Math.min(5, Math.max(1, parseInt(rawMaxAttempts, 10) || 3));
    const isDmWelcome = ['YA', 'Y', 'YES', 'TRUE', '1', 'AKTIF'].includes(rawDmWelcome.trim().toUpperCase());

    const updates = {
      verifyMinAccountAgeDays: minAge,
      verifyMaxAttempts: maxAttempts,
      verifyDmWelcome: isDmWelcome,
    };

    if (rawDmMsg && rawDmMsg.trim()) {
      updates.verifyDmMessage = rawDmMsg.trim();
    }

    updateServerConfig(interaction.guildId, updates);

    return interaction.editReply({
      embeds: [
        BotEmbed.success(
          'Proteksi Verifikasi Diperbarui',
          `Pengaturan filter keamanan & DM sambutan telah berhasil disimpan:\n\n` +
            `• **Usia Akun Minimal:** ${minAge > 0 ? `\`${minAge} hari\` (Anti-Alt)` : '`Nonaktif (0 hari)`'}\n` +
            `• **Maksimal Percobaan Salah:** \`${maxAttempts} kali\` (Lockout 5 menit)\n` +
            `• **Kirim DM Sambutan:** \`${isDmWelcome ? 'Aktif' : 'Nonaktif'}\`\n\n` +
            `_Perubahan langsung aktif dan diterapkan ke setiap proses verifikasi mendatang._`
        ),
      ],
    });
  },
};
