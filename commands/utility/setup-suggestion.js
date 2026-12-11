const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-suggestion')
    .setDescription('Konfigurasi sistem kritik, saran, voting publik, review staf, dan auto-thread')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('form_channel')
        .setDescription('Saluran tempat panel formulir kritik & saran dipasang')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('vote_channel')
        .setDescription('Saluran tempat pemungutan suara (voting) publik')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('staff_channel')
        .setDescription('Saluran khusus tinjauan staf (Review queue)')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName('role_staf')
        .setDescription('Role khusus pengelola / moderator saran server')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('auto_thread')
        .setDescription('Otomatis buat thread diskusi di bawah saran voting publik')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('langsung_voting')
        .setDescription('Langsung terbitkan ke voting publik tanpa harus menunggu review staf')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('izinkan_anonim')
        .setDescription('Izinkan member mengirim saran/kritik secara anonim')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('notifikasi_dm')
        .setDescription('Kirim notifikasi DM otomatis ke pengusul saat status saran diperbarui')
        .setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('threshold_bintang')
        .setDescription('Batas jumlah upvote untuk mendapatkan bintang ide populer (Default: 5)')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('cooldown_detik')
        .setDescription('Waktu tunggu anti-spam antar usulan per member dalam detik (Default: 30)')
        .setMinValue(0)
        .setMaxValue(600)
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('cegah_vote_sendiri')
        .setDescription('Cegah pengusul memberikan suara / vote pada ide miliknya sendiri')
        .setRequired(false)
    ),

  async execute(interaction) {
    const formChannel = interaction.options.getChannel('form_channel');
    const voteChannel = interaction.options.getChannel('vote_channel');
    const staffChannel = interaction.options.getChannel('staff_channel');
    const staffRole = interaction.options.getRole('role_staf');
    const autoThread = interaction.options.getBoolean('auto_thread');
    const directVote = interaction.options.getBoolean('langsung_voting');
    const allowAnon = interaction.options.getBoolean('izinkan_anonim');
    const notifyAuthor = interaction.options.getBoolean('notifikasi_dm');
    const threshold = interaction.options.getInteger('threshold_bintang');
    const cooldownSec = interaction.options.getInteger('cooldown_detik');
    const preventSelfVote = interaction.options.getBoolean('cegah_vote_sendiri');

    const { buildSuggestionDashboard } = require('../../utils/suggestionDashboard.js');

    const updates = {};
    if (formChannel) updates.suggestionFormChannel = formChannel.id;
    if (voteChannel) updates.suggestionChannel = voteChannel.id;
    if (staffChannel) updates.suggestionStaffChannel = staffChannel.id;
    if (staffRole) updates.suggestionStaffRole = staffRole.id;
    if (autoThread !== null) updates.suggestionAutoThread = autoThread;
    if (directVote !== null) updates.suggestionDirectVote = directVote;
    if (allowAnon !== null) updates.suggestionAllowAnonymous = allowAnon;
    if (notifyAuthor !== null) updates.suggestionNotifyAuthor = notifyAuthor;
    if (threshold !== null) updates.suggestionUpvoteThreshold = threshold;
    if (cooldownSec !== null) updates.suggestionCooldownSec = cooldownSec;
    if (preventSelfVote !== null) updates.suggestionPreventSelfVote = preventSelfVote;

    if (Object.keys(updates).length > 0) {
      updateServerConfig(interaction.guildId, updates);
    }

    const dashboard = buildSuggestionDashboard(interaction.guildId, interaction.guild);

    await interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
