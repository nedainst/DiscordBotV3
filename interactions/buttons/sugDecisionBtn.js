const {
  MessageFlags,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { getSuggestion, getCategoryEmoji } = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'btn_sug_decision',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);
    const isStaff =
      interaction.member?.permissions?.has(PermissionFlagsBits.ManageGuild) ||
      interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
      (serverConfig?.suggestionStaffRole && interaction.member?.roles?.cache?.has(serverConfig.suggestionStaffRole)) ||
      (serverConfig?.ticketStaffRole && interaction.member?.roles?.cache?.has(serverConfig.ticketStaffRole));

    if (!isStaff) {
      return interaction.reply({
        content: '⛔ Anda tidak memiliki izin untuk menentukan keputusan staf pada usulan ini!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const parts = interaction.customId.split('|');
    const sugId = parts[1];
    const sug = getSuggestion(sugId);

    if (!sug) {
      return interaction.reply({
        content: '⚠️ Data saran ini tidak ditemukan atau sudah dihapus.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const upCount = (sug.upvotes || []).length;
    const downCount = (sug.downvotes || []).length;
    const catEmoji = getCategoryEmoji(sug.category);

    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle(`⚖️ Menu Keputusan Staf: Ide #${sug.id}`)
      .setDescription(
        `**${sug.title}**\n\n` +
        `• Kategori: ${catEmoji} \`${sug.category || 'Umum'}\`\n` +
        `• Status Saat Ini: **${sug.status.toUpperCase()}**\n` +
        `• Dukungan Suara: 👍 **${upCount}** | 👎 **${downCount}** (Skor: \`${upCount - downCount}\`)\n\n` +
        `Pilih tindakan di bawah ini untuk memperbarui status usulan. Anda akan diberikan formulir singkat untuk mengisi catatan/alasan keputusan.`
      )
      .setFooter({ text: 'Keputusan akan otomatis disinkronkan ke pesan publik, thread diskusi, dan DM pengusul.' });

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_sug_staff_action|${sugId}|accept`)
        .setLabel('Terima & Setujui')
        .setStyle(ButtonStyle.Success)
        .setEmoji('✅'),
      new ButtonBuilder()
        .setCustomId(`btn_sug_staff_action|${sugId}|reject`)
        .setLabel('Tolak')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('❌'),
      new ButtonBuilder()
        .setCustomId(`btn_sug_staff_action|${sugId}|consider`)
        .setLabel('Pertimbangkan')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('🟡')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_sug_staff_action|${sugId}|implement`)
        .setLabel('Selesai / Rilis')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🚀'),
      new ButtonBuilder()
        .setCustomId(`btn_sug_staff_action|${sugId}|duplicate`)
        .setLabel('Duplikat')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('📑'),
      new ButtonBuilder()
        .setCustomId(`btn_sug_staff_action|${sugId}|delete`)
        .setLabel('Hapus Usulan')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🗑️')
    );

    return interaction.reply({
      embeds: [embed],
      components: [row1, row2],
      flags: MessageFlags.Ephemeral,
    });
  },
};
