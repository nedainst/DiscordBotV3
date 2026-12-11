const { MessageFlags } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const {
  registerPoll,
  buildPollEmbed,
  buildPollButtons,
} = require('../../utils/pollManager.js');

module.exports = {
  customId: 'poll_modal_create',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const parts = interaction.customId.split('|');
    const targetChannelId = parts[1] || interaction.channelId;
    const targetChannel =
      interaction.guild.channels.cache.get(targetChannelId) ||
      (await interaction.guild.channels.fetch(targetChannelId).catch(() => null));

    if (!targetChannel) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Saluran Tidak Ditemukan',
            'Saluran target polling tidak ditemukan atau bot tidak memiliki akses.'
          ),
        ],
      });
    }

    const question = interaction.fields.getTextInputValue('poll_question').trim();
    const optA = interaction.fields.getTextInputValue('poll_opt_a').trim();
    const optB = interaction.fields.getTextInputValue('poll_opt_b').trim();
    const optC = interaction.fields.getTextInputValue('poll_opt_c')?.trim() || null;
    const optD = interaction.fields.getTextInputValue('poll_opt_d')?.trim() || null;

    const pollData = {
      guildId: interaction.guildId,
      channelId: targetChannel.id,
      creatorId: interaction.user.id,
      creatorTag: interaction.user.tag,
      creatorAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
      question,
      options: {
        A: optA,
        B: optB,
        ...(optC ? { C: optC } : {}),
        ...(optD ? { D: optD } : {}),
      },
      votes: {},
      closed: false,
      createdAt: Date.now(),
    };

    const embed = buildPollEmbed(pollData);
    const components = buildPollButtons(pollData);

    try {
      const msg = await targetChannel.send({
        embeds: [embed],
        components,
      });

      registerPoll(msg.id, { ...pollData, id: msg.id });

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Polling Berhasil Dipasang!',
            `Polling pertanyaan telah berhasil dimulai di saluran ${targetChannel}.`
          ),
        ],
      });
    } catch (err) {
      console.error('[POLL SEND ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error('Gagal Memasang Polling', `Terjadi kesalahan teknis: ${err.message}`),
        ],
      });
    }
  },
};

