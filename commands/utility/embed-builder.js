const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const {
  getOrCreateDraft,
  loadMessageIntoDraft,
  buildStudioView,
} = require('../../utils/embedBuilderStudio.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('embed-builder')
    .setDescription('Buka Live Interactive Studio untuk mendesain embed pesan secara visual dan real-time')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((opt) =>
      opt
        .setName('pesan_diedit')
        .setDescription('Tautan pesan atau ID pesan bot yang ingin dimuat & diedit live (Opsional)')
        .setRequired(false)
    ),

  async execute(interaction) {
    const draft = getOrCreateDraft(interaction.guildId, interaction.user.id);
    const editMsgInput = interaction.options.getString('pesan_diedit');

    if (editMsgInput) {
      const clean = editMsgInput.trim();
      const urlMatch = clean.match(/channels\/(\d+)\/(\d+)\/(\d+)/);
      let targetMsg = null;

      if (urlMatch) {
        const [, , cId, mId] = urlMatch;
        const chan = interaction.guild.channels.cache.get(cId);
        if (chan) {
          targetMsg = await chan.messages.fetch(mId).catch(() => null);
        }
      } else if (/^\d{17,20}$/.test(clean)) {
        targetMsg = await interaction.channel.messages.fetch(clean).catch(() => null);
      }

      if (!targetMsg) {
        return interaction.reply({
          embeds: [BotEmbed.error('Pesan Tidak Ditemukan', 'Pesan target tidak ditemukan atau format ID/link tidak sesuai.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (targetMsg.author.id !== interaction.client.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.error('Aksi Ditolak', 'Hanya pesan yang dikirimkan oleh bot ini yang dapat diedit.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      loadMessageIntoDraft(targetMsg, draft);
    }

    const studioView = buildStudioView(draft);
    return interaction.reply({
      ...studioView,
      flags: MessageFlags.Ephemeral,
    });
  },
};
