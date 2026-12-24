const { updateServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'log_sel_ignore',

  async execute(interaction) {
    const selectedIds = interaction.values || [];
    updateServerConfig(interaction.guildId, { logIgnoredChannels: selectedIds });

    return interaction.update({
      embeds: [
        BotEmbed.success(
          '🔕 Daftar Saluran Diabaikan Diperbarui',
          selectedIds.length > 0
            ? `**${selectedIds.length} saluran** kini diabaikan dari Log Pesan:\n${selectedIds.map((id) => `<#${id}>`).join(', ')}\n\n_Klik tombol **🔄 Segarkan** di panel utama untuk melihat jumlah terbaru._`
            : 'Tidak ada saluran yang diabaikan. Semua saluran kembali dicatat.'
        ),
      ],
      components: [],
    });
  },
};
