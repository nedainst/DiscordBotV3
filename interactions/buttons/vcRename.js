const { MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'vc_btn_rename',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) || false;
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik voice room ini yang dapat mengubah nama room!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const modal = new ModalBuilder()
      .setCustomId(`vc_modal_rename|${channelId}|${ownerId}`)
      .setTitle('✏️ Ubah Nama Voice Room');

    const nameInput = new TextInputBuilder()
      .setCustomId('name_input')
      .setLabel('Nama Voice Room Baru')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: 🎮・Gaming Room, ☕・Nongkrong')
      .setRequired(true)
      .setMinLength(1)
      .setMaxLength(32);

    modal.addComponents(new ActionRowBuilder().addComponents(nameInput));

    await interaction.showModal(modal);
  },
};
