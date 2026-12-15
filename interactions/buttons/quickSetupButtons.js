const { EmbedBuilder, MessageFlags } = require('discord.js');
const { buildQuickSetupDashboard, executeQuickSetup } = require('../../utils/quickSetupManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: ['qsetup_run', 'qsetup_refresh'],

  async execute(interaction) {
    const [baseId, presetKey] = interaction.customId.split('|');

    if (baseId === 'qsetup_refresh') {
      const dash = buildQuickSetupDashboard(interaction.guild);
      return interaction.update({
        embeds: [dash.embed],
        components: dash.components,
      });
    }

    if (baseId === 'qsetup_run') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const result = await executeQuickSetup(interaction.guild, presetKey);
      if (!result.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Quick Setup Gagal', result.error)],
        });
      }

      const reportEmbed = new EmbedBuilder()
        .setColor('#10B981')
        .setTitle(`✅ Quick Setup Selesai • ${result.preset.name}`)
        .setDescription(`Konfigurasi cepat untuk **${interaction.guild.name}** berhasil diterapkan!`)
        .addFields(
          {
            name: '🚀 Fitur yang Diaktifkan',
            value: result.enabledFeatures.join('\n').substring(0, 1000) || '-',
            inline: false,
          },
          ...(result.createdItems.length > 0
            ? [{ name: `✨ Dibuat Baru (${result.createdItems.length})`, value: result.createdItems.join(', ').substring(0, 1000), inline: false }]
            : []),
          ...(result.reusedItems.length > 0
            ? [{ name: `♻️ Menggunakan yang Sudah Ada (${result.reusedItems.length})`, value: result.reusedItems.join(', ').substring(0, 1000), inline: false }]
            : []),
          {
            name: '📌 Langkah Berikutnya',
            value: result.nextSteps,
            inline: false,
          }
        )
        .setFooter({ text: 'Quick Setup Wizard • Aman & Anti-Duplikasi' })
        .setTimestamp();

      return interaction.editReply({ embeds: [reportEmbed] });
    }
  },
};
