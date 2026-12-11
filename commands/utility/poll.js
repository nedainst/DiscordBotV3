const {
  SlashCommandBuilder,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const {
  registerPoll,
  buildPollEmbed,
  buildPollButtons,
} = require('../../utils/pollManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Buat polling (jajak pendapat) interaktif dengan tombol voting real-time')
    .addStringOption((opt) =>
      opt
        .setName('question')
        .setDescription('Pertanyaan atau topik polling')
        .setRequired(true)
        .setMaxLength(250)
    )
    .addStringOption((opt) =>
      opt
        .setName('option_a')
        .setDescription('Pilihan A')
        .setRequired(true)
        .setMaxLength(80)
    )
    .addStringOption((opt) =>
      opt
        .setName('option_b')
        .setDescription('Pilihan B')
        .setRequired(true)
        .setMaxLength(80)
    )
    .addStringOption((opt) =>
      opt
        .setName('option_c')
        .setDescription('Pilihan C (Opsional)')
        .setRequired(false)
        .setMaxLength(80)
    )
    .addStringOption((opt) =>
      opt
        .setName('option_d')
        .setDescription('Pilihan D (Opsional)')
        .setRequired(false)
        .setMaxLength(80)
    )
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Saluran tempat polling dikirim (default: saluran ini)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const question = interaction.options.getString('question').trim();
    const optA = interaction.options.getString('option_a').trim();
    const optB = interaction.options.getString('option_b').trim();
    const optC = interaction.options.getString('option_c')?.trim() || null;
    const optD = interaction.options.getString('option_d')?.trim() || null;
    const targetChannel = interaction.options.getChannel('channel') || interaction.channel;

    if (!targetChannel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Saluran Tidak Ditemukan', 'Saluran target polling tidak valid.')],
      });
    }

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
            `Polling telah berhasil dimulai di saluran <#${targetChannel.id}>.`
          ),
        ],
      });
    } catch (err) {
      console.error('[POLL COMMAND ERROR]', err);
      return interaction.editReply({
        embeds: [BotEmbed.error('Gagal Memasang Polling', `Terjadi kesalahan teknis: ${err.message}`)],
      });
    }
  },
};
