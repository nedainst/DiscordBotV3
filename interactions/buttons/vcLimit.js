const { MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'vc_btn_limit',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) || false;
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik voice room ini yang dapat mengatur batas user!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const modal = new ModalBuilder()
      .setCustomId(`vc_modal_limit|${channelId}|${ownerId}`)
      .setTitle('👥 Atur Batas Pengguna Room');

    const limitInput = new TextInputBuilder()
      .setCustomId('limit_input')
      .setLabel('Batas Pengguna (0 = tanpa batas, maks 99)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: 2, 4, 5, atau 0')
      .setRequired(true)
      .setMinLength(1)
      .setMaxLength(2);

    modal.addComponents(new ActionRowBuilder().addComponents(limitInput));

    await interaction.showModal(modal);
  },
};
