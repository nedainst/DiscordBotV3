const { MessageFlags } = require('discord.js');
const { buildTicketDashboard } = require('../../utils/ticketDashboard.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');
const { buildVerifyDashboard } = require('../../utils/verifyDashboard.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');
const { buildSuggestionDashboard } = require('../../utils/suggestionDashboard.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');
const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');
const { buildGameDashboard } = require('../../utils/gameDashboard.js');
const { buildPermissionDashboard } = require('../../utils/permissionDashboard.js');
const { buildChannelDashboard } = require('../../utils/channelDashboard.js');
const { buildMainSetupDashboard, buildNavigationRow } = require('../../utils/mainSetupDashboard.js');

module.exports = {
  customId: 'setup_main_menu',

  async execute(interaction) {
    const selected = interaction.values[0];
    let dashboard = null;

    switch (selected) {
      case 'main':
        dashboard = buildMainSetupDashboard(interaction.guildId, interaction.guild, interaction.client);
        break;
      case 'ticket':
        dashboard = buildTicketDashboard(interaction.guildId, interaction.guild);
        break;
      case 'welcome':
        dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);
        break;
      case 'leave':
        dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);
        break;
      case 'verify':
        dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);
        break;
      case 'voice':
        dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild);
        break;
      case 'suggestion':
        dashboard = buildSuggestionDashboard(interaction.guildId, interaction.guild);
        break;
      case 'games':
        dashboard = buildGameDashboard(interaction.guildId, interaction.guild);
        break;
      case 'security':
        dashboard = buildSecurityDashboard(interaction.guildId, interaction.guild);
        break;
      case 'logs':
        dashboard = buildLogSetupDashboard(interaction.guildId, interaction.guild);
        break;
      case 'permissions':
        dashboard = buildPermissionDashboard(interaction.guildId, interaction.guild, null);
        break;
      case 'channels':
        dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, null);
        break;
      case 'confession': {
        const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');
        dashboard = buildConfessionDashboard(interaction.guildId, interaction.guild);
        break;
      }
      case 'chatdrop': {
        const { buildChatDropDashboard } = require('../../utils/chatDropDashboard.js');
        dashboard = buildChatDropDashboard(interaction.guildId, interaction.guild, null, interaction.channelId);
        break;
      }
      case 'report': {
        const { buildReportSetupDashboard } = require('../../utils/reportDashboard.js');
        dashboard = buildReportSetupDashboard(interaction.guildId, interaction.guild);
        break;
      }
      case 'level': {
        const { buildLevelDashboard } = require('../../utils/levelDashboard.js');
        dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
        break;
      }
      case 'embed': {
        const { getOrCreateDraft, buildStudioView } = require('../../utils/embedBuilderStudio.js');
        const draft = getOrCreateDraft(interaction.guildId, interaction.user.id, interaction.channelId);
        return interaction.update(buildStudioView(draft));
      }
      default:
        return interaction.reply({
          content: 'Modul pengaturan tidak valid.',
          flags: MessageFlags.Ephemeral,
        });
    }

    // Jika masuk ke sub-modul (bukan main), pasang Menu Navigasi di baris pertama
    if (selected !== 'main') {
      const navRow = buildNavigationRow(selected);
      if (dashboard.components.length < 5) {
        dashboard.components.unshift(navRow);
      }
    }

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
