const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { buildMainSetupDashboard, buildNavigationRow } = require('../../utils/mainSetupDashboard.js');
const { buildQuickSetupDashboard } = require('../../utils/quickSetupManager.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');
const { buildVerifyDashboard } = require('../../utils/verifyDashboard.js');
const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');
const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');
const { buildChatDropDashboard } = require('../../utils/chatDropDashboard.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');
const { buildTicketDashboard } = require('../../utils/ticketDashboard.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');
const { buildLevelDashboard } = require('../../utils/levelDashboard.js');
const { buildSuggestionDashboard } = require('../../utils/suggestionDashboard.js');
const { buildReportSetupDashboard } = require('../../utils/reportDashboard.js');
const { buildGameDashboard } = require('../../utils/gameDashboard.js');
const { buildChannelDashboard } = require('../../utils/channelDashboard.js');
const { buildPermissionDashboard } = require('../../utils/permissionDashboard.js');
const { createPanel, buildStudioDashboard } = require('../../utils/reactionRoleManager.js');
const { getOrCreateDraft, buildStudioView } = require('../../utils/embedBuilderStudio.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('⚙️ Pusat Setup Bot Per Modul (Buka Panel Pengaturan Interaktif)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('modul')
        .setDescription('Pilih modul yang ingin diatur (kosongkan untuk Dashboard Utama)')
        .setRequired(false)
        .addChoices(
          { name: '🏠 Dashboard Utama (Semua Modul)', value: 'main' },
          { name: '⚡ Quick Setup 1-Klik (Wizard)', value: 'quick' },
          { name: '🛡️ Keamanan & Anti-Raid', value: 'security' },
          { name: '✅ Verifikasi Member', value: 'verify' },
          { name: '📋 Activity Log 2.0', value: 'logs' },
          { name: '💌 Menfess & Confession 3.0', value: 'confession' },
          { name: '🎁 Random Chat Drop 2.0', value: 'chatdrop' },
          { name: '🎙️ Temp Voice Room 2.0', value: 'voice' },
          { name: '🎫 Sistem Tiket Bantuan', value: 'ticket' },
          { name: '👋 Welcome (Sambutan)', value: 'welcome' },
          { name: '🚪 Leave (Perpisahan)', value: 'leave' },
          { name: '🏆 Leveling & XP 2.0', value: 'level' },
          { name: '💡 Kritik & Saran', value: 'suggestion' },
          { name: '🚨 Laporan Pengaduan', value: 'report' },
          { name: '🎭 Reaction Roles Studio', value: 'reactionrole' },
          { name: '📐 Embed Builder Studio', value: 'embed' },
          { name: '🎮 Mini-Game & Arcade', value: 'games' },
          { name: '📁 Saluran & Kategori', value: 'channels' },
          { name: '🔑 Izin & Hak Akses Role', value: 'permissions' }
        )
    ),

  async execute(interaction, client) {
    const modul = interaction.options.getString('modul') || 'main';
    const guildId = interaction.guildId;
    const guild = interaction.guild;

    let dashboard = null;

    switch (modul) {
      case 'main':
        dashboard = buildMainSetupDashboard(guildId, guild, client);
        break;
      case 'quick':
        dashboard = buildQuickSetupDashboard(guild);
        break;
      case 'security':
        dashboard = buildSecurityDashboard(guildId, guild);
        break;
      case 'verify':
        dashboard = buildVerifyDashboard(guildId, guild);
        break;
      case 'logs':
        dashboard = buildLogSetupDashboard(guildId, guild);
        break;
      case 'confession':
        dashboard = buildConfessionDashboard(guildId, guild);
        break;
      case 'chatdrop':
        dashboard = buildChatDropDashboard(guildId, guild, null, interaction.channelId);
        break;
      case 'voice':
        dashboard = buildVoiceDashboard(guildId, guild);
        break;
      case 'ticket':
        dashboard = buildTicketDashboard(guildId, guild);
        break;
      case 'welcome':
        dashboard = buildWelcomeDashboard(guildId, guild);
        break;
      case 'leave':
        dashboard = buildLeaveDashboard(guildId, guild);
        break;
      case 'level':
        dashboard = buildLevelDashboard(guildId, guild);
        break;
      case 'suggestion':
        dashboard = buildSuggestionDashboard(guildId, guild);
        break;
      case 'report':
        dashboard = buildReportSetupDashboard(guildId, guild);
        break;
      case 'games':
        dashboard = buildGameDashboard(guildId, guild);
        break;
      case 'channels':
        dashboard = buildChannelDashboard(guildId, guild, null);
        break;
      case 'permissions':
        dashboard = buildPermissionDashboard(guildId, guild, null);
        break;
      case 'embed': {
        const draft = getOrCreateDraft(guildId, interaction.user.id, interaction.channelId);
        const studioView = buildStudioView(draft);
        return interaction.reply({
          ...studioView,
          flags: MessageFlags.Ephemeral,
        });
      }
      case 'reactionrole': {
        const panel = createPanel(guildId, {
          channelId: interaction.channelId,
          title: '🎭 Pilih Role Kamu',
          description: 'Klik tombol di bawah untuk mengambil atau melepas role pilihanmu.',
          mode: 'button',
        });
        dashboard = buildStudioDashboard(panel, guild);
        break;
      }
      default:
        dashboard = buildMainSetupDashboard(guildId, guild, client);
        break;
    }

    const components = Array.isArray(dashboard.components) ? [...dashboard.components] : [];

    // Sisipkan dropdown navigasi antar modul di baris atas jika belum ada dan slot masih < 5
    const navEligible = !['main', 'quick', 'reactionrole'].includes(modul);
    if (navEligible && components.length < 5) {
      components.unshift(buildNavigationRow(modul));
    }

    const embeds = dashboard.embeds || (dashboard.embed ? [dashboard.embed] : []);
    return interaction.reply({
      embeds,
      components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
