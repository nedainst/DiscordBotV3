const {
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const config = require('../../config.json');

/**
 * Handler untuk UserSelectMenu pada report flow
 * Menyimpan user target di embed state dan mengupdate UI
 */
module.exports = {
  customId: 'report_flow_select_user',

  async execute(interaction) {
    const selectedUserId = interaction.values[0];
    const selectedUser = await interaction.client.users.fetch(selectedUserId).catch(() => null);

    if (!selectedUser) {
      return interaction.reply({
        content: '⚠️ Pengguna yang dipilih tidak valid. Silakan pilih ulang.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (selectedUserId === interaction.user.id) {
      return interaction.reply({
        content: '⚠️ Anda tidak dapat melaporkan diri Anda sendiri!',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Ambil embed saat ini dan update field target
    const currentEmbed = interaction.message.embeds[0];
    const fields = currentEmbed?.fields || [];

    // Cek apakah kategori sudah dipilih (dari field ke-2)
    const categoryField = fields[1]?.value || '';
    const isCategorySelected = !categoryField.includes('Belum dipilih');

    const updatedEmbed = EmbedBuilder.from(currentEmbed)
      .spliceFields(0, 1, {
        name: '👤 Target Terlapor',
        value: `<@${selectedUserId}> (\`${selectedUser.tag}\`)`,
        inline: true,
      });

    // Rebuild components - ambil semua rows dari message asli
    const components = interaction.message.components.map((row, idx) => {
      if (idx === 2) {
        // Row 3: Action buttons - enable "Lanjut" jika user & category sudah dipilih
        return new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`report_flow_btn_next|${selectedUserId}|${isCategorySelected ? fields[1].value.replace(/`/g, '').toLowerCase() : '_'}`)
            .setLabel('Lanjut ke Detail & Bukti')
            .setStyle(ButtonStyle.Success)
            .setEmoji('📝')
            .setDisabled(!isCategorySelected),
          new ButtonBuilder()
            .setCustomId('btn_report_cancel_flow')
            .setLabel('Batalkan')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('❌')
        );
      }
      return ActionRowBuilder.from(row);
    });

    return interaction.update({
      embeds: [updatedEmbed],
      components,
    });
  },
};
