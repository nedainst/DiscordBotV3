const { MessageFlags } = require('discord.js');
const world = require('../../utils/entertainment/worldEngine.js');

module.exports = {
  customId: 'world_pet_rename_modal',

  async execute(interaction) {
    const newName = interaction.fields.getTextInputValue('pet_new_name');
    const res = world.renamePet(interaction.guildId, interaction.user.id, newName);
    if (!res.ok) {
      return interaction.reply({ content: `❌ ${res.error}`, flags: MessageFlags.Ephemeral });
    }

    const payload = world.buildPetPayload(
      interaction.guildId,
      interaction.user,
      `✏️ Nama Companion Pet berhasil diubah menjadi **${res.pet.name}**!`
    );

    if (interaction.isFromMessage()) {
      return interaction.update(payload);
    }
    return interaction.reply(payload);
  },
};
