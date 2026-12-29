const { MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { generateLivePanel } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_settings_modal',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const panelTitle = interaction.fields.getTextInputValue('panel_title')?.trim();
    const panelDesc = interaction.fields.getTextInputValue('panel_desc')?.trim();
    const buttonLabel = interaction.fields.getTextInputValue('button_label')?.trim();
    const panelFooter = interaction.fields.getTextInputValue('panel_footer')?.trim();
    let panelColor = interaction.fields.getTextInputValue('panel_color')?.trim();

    if (panelColor && !panelColor.startsWith('#') && /^[0-9A-Fa-f]{6}$/.test(panelColor)) {
      panelColor = `#${panelColor}`;
    }

    const updates = {};
    if (panelTitle) updates.verifyTitle = panelTitle;
    if (panelDesc) updates.verifyDesc = panelDesc;
    if (buttonLabel) updates.verifyButtonText = buttonLabel;
    if (panelFooter) updates.verifyFooter = panelFooter;
    if (panelColor) updates.verifyColor = panelColor;

    // Simpan ke database
    updateServerConfig(interaction.guildId, updates);

    const serverConfig = getServerConfig(interaction.guildId);

    // Jika ada panel aktif di channel, otomatis sinkronkan perubahannya
    let autoSyncNote = '';
    if (serverConfig.verifyChannel && serverConfig.verifyMessageId) {
      try {
        const channel = interaction.guild.channels.cache.get(serverConfig.verifyChannel);
        if (channel) {
          const liveMsg = await channel.messages.fetch(serverConfig.verifyMessageId).catch(() => null);
          if (liveMsg) {
            const { embed, components, files } = generateLivePanel(interaction.guildId, interaction.guild);
            await liveMsg.edit({ embeds: [embed], components, files, attachments: [] });
            autoSyncNote = `\n\n🔄 **Pesan di channel <#${serverConfig.verifyChannel}> sudah otomatis diperbarui secara live!**`;
          }
        }
      } catch (err) {
        console.error('[AUTO-SYNC ERROR]', err);
      }
    }

    return interaction.editReply({
      embeds: [
        BotEmbed.success(
          'Kustomisasi Berhasil Disimpan',
          `Pengaturan teks panel verifikasi telah diperbarui:\n\n` +
            `• **Judul:** \`${panelTitle}\`\n` +
            `• **Teks Tombol:** \`${buttonLabel}\`${autoSyncNote}`
        ),
      ],
    });
  },
};
