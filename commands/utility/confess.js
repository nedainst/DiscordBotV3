const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { postConfession } = require('../../utils/confessionManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('confess')
    .setDescription('Kirim pesan menfess / confession secara 100% anonim')
    .addStringOption((opt) =>
      opt
        .setName('pesan')
        .setDescription('Isi pesan rahasia / menfess yang ingin dikirim')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(1800)
    )
    .addStringOption((opt) =>
      opt
        .setName('kategori')
        .setDescription('Pilih kategori menfess (opsional)')
        .addChoices(
          { name: '💭 Curhat', value: 'curhat' },
          { name: '🤫 Rahasia', value: 'rahasia' },
          { name: '💌 Crush / Romansa', value: 'crush' },
          { name: '🌟 Apresiasi', value: 'apresiasi' },
          { name: '🎲 Random / Santai', value: 'random' }
        )
        .setRequired(false)
    )
    .addAttachmentOption((opt) =>
      opt
        .setName('gambar')
        .setDescription('Lampirkan gambar opsional bersama menfess Anda')
        .setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const pesan = interaction.options.getString('pesan');
    const kategori = interaction.options.getString('kategori') || 'random';
    const gambar = interaction.options.getAttachment('gambar');

    const imageUrl = gambar && gambar.contentType?.startsWith('image/') ? gambar.url : null;

    const result = await postConfession({
      guild: interaction.guild,
      author: interaction.user,
      content: pesan,
      categoryKey: kategori,
      imageUrl,
    });

    if (!result.success) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Gagal Mengirim Menfess', result.error)],
      });
    }

    return interaction.editReply({
      embeds: [
        BotEmbed.success(
          `💌 Menfess #${result.number} Terkirim!`,
          `Pesan Anda telah dipublikasikan secara anonim.\n🔗 [Lihat Menfess #${result.number}](${result.messageUrl})`
        ),
      ],
    });
  },
};
