const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags, EmbedBuilder } = require('discord.js');
const { buildQuickSetupDashboard, executeQuickSetup } = require('../../utils/quickSetupManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('quick-setup')
    .setDescription('Wizard 1-Klik untuk setup server baru maupun konfigurasi cepat bot!')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((opt) =>
      opt
        .setName('preset')
        .setDescription('Langsung jalankan preset tertentu (opsional — kosongkan untuk buka menu wizard)')
        .addChoices(
          { name: '🏘️ Komunitas & Hangout (Buat Channel + Semua Fitur)', value: 'community' },
          { name: '🎮 Gaming & Party Server (Arcade + Voice Hub)', value: 'gaming' },
          { name: '🛡️ Keamanan & Anti-Raid Maksimal', value: 'security' },
          { name: '⚡ Setup Bot Saja (Tanpa Buat Channel Baru)', value: 'bot_only' }
        )
        .setRequired(false)
    ),

  async execute(interaction) {
    const presetKey = interaction.options.getString('preset');

    if (!presetKey) {
      const dash = buildQuickSetupDashboard(interaction.guild);
      return interaction.reply({
        embeds: [dash.embed],
        components: dash.components,
        flags: MessageFlags.Ephemeral,
      });
    }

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
  },
};
