const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Timeout Member')
    .setType(ApplicationCommandType.User)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async execute(interaction) {
    try {
      const targetUser = interaction.targetUser;
      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);

      if (!member) {
        return interaction.reply({
          embeds: [BotEmbed.error('Target Tidak Ditemukan', 'Member tidak ditemukan di server!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (member.id === interaction.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.error('Aksi Ditolak', 'Anda tidak dapat menerapkan timeout ke diri sendiri!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (targetUser.bot) {
        return interaction.reply({
          embeds: [BotEmbed.error('Aksi Ditolak', 'Anda tidak dapat menerapkan timeout pada bot!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!member.moderatable) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Hierarki Role Tidak Cukup',
              'Bot tidak memiliki izin hierarki yang cukup untuk melakukan timeout pada member ini!'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const modal = new ModalBuilder()
        .setCustomId(`timeout_user_modal|${targetUser.id}`)
        .setTitle(`⏱️ Timeout: ${targetUser.username.substring(0, 30)}`);

      const durationInput = new TextInputBuilder()
        .setCustomId('timeout_duration')
        .setLabel('Durasi (1m, 5m, 10m, 1h, 1d, 1w)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: 10m (10 menit) atau 1h (1 jam)')
        .setValue('10m')
        .setRequired(true)
        .setMinLength(2)
        .setMaxLength(10);

      const reasonInput = new TextInputBuilder()
        .setCustomId('timeout_reason')
        .setLabel('Alasan Timeout (Opsional)')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Contoh: Melanggar aturan obrolan santai')
        .setRequired(false)
        .setMaxLength(500);

      modal.addComponents(
        new ActionRowBuilder().addComponents(durationInput),
        new ActionRowBuilder().addComponents(reasonInput)
      );

      await interaction.showModal(modal);
    } catch (error) {
      console.error('[TIMEOUT CONTEXT MENU ERROR]', error);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: '❌ Terjadi kesalahan saat membuka formulir timeout.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
