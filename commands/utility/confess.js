const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { postConfession } = require('../../utils/confessionManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('confess')
    .setDescription('Kirim pesan menfess / confession secara anonim (bisa tag member & upload gambar)')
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
          { name: '💭 Curhat & Cerita', value: 'curhat' },
          { name: '💌 Crush / Pengagum Rahasia', value: 'crush' },
          { name: '🤫 Rahasia / Pengakuan', value: 'rahasia' },
          { name: '🌟 Apresiasi & Terima Kasih', value: 'apresiasi' },
          { name: '🎵 Titip Lagu / Rekomendasi', value: 'musik' },
          { name: '❓ Tanya Anonim (Q&A)', value: 'tanya' },
          { name: '😂 Receh & Humor', value: 'humor' },
          { name: '🎲 Random / Bebas', value: 'random' }
        )
        .setRequired(false)
    )
    .addUserOption((opt) =>
      opt
        .setName('tag')
        .setDescription('Pilih member server yang ingin di-tag (opsional)')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('untuk')
        .setDescription('Tujuan pesan / nama panggilan / inisial (opsional)')
        .setMaxLength(80)
        .setRequired(false)
    )
    .addAttachmentOption((opt) =>
      opt
        .setName('gambar')
        .setDescription('Lampirkan gambar opsional bersama menfess Anda')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('ping')
        .setDescription('Kirim notifikasi ping ke member yang di-tag? (default: Ya)')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('spoiler')
        .setDescription('Bungkus isi pesan dengan spoiler ||...||? (default: Tidak)')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('anonim')
        .setDescription('Sembunyikan identitas pengirim? (default: Ya / 100% Anonim)')
        .setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const pesan = interaction.options.getString('pesan');
    const kategori = interaction.options.getString('kategori') || 'random';
    const taggedUser = interaction.options.getUser('tag');
    const untuk = interaction.options.getString('untuk') || null;
    const gambar = interaction.options.getAttachment('gambar');
    const ping = interaction.options.getBoolean('ping');
    const spoiler = interaction.options.getBoolean('spoiler') || false;
    const anonim = interaction.options.getBoolean('anonim');

    const imageUrl = gambar && gambar.contentType?.startsWith('image/') ? gambar.url : null;
    const taggedUserIds = taggedUser && !taggedUser.bot ? [taggedUser.id] : [];

    const result = await postConfession({
      guild: interaction.guild,
      author: interaction.user,
      content: pesan,
      categoryKey: kategori,
      recipient: untuk,
      imageUrl,
      taggedUserIds,
      pingTagged: ping !== false,
      anonymous: anonim !== false,
      spoiler,
    });

    if (!result.success) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Gagal Mengirim Menfess', result.error)],
      });
    }

    const extraNote =
      result.skippedOptOutIds?.length > 0
        ? `\n🔕 *Catatan: <@${result.skippedOptOutIds[0]}> mengaktifkan Privasi Tag sehingga tidak ikut di-tag.*`
        : '';

    return interaction.editReply({
      embeds: [
        BotEmbed.success(
          `💌 Menfess #${result.number} Terkirim!`,
          `Pesan Anda telah dipublikasikan${anonim === false ? '' : ' secara anonim'}.\n` +
          `🔗 [Lihat Menfess #${result.number}](${result.messageUrl})${extraNote}`
        ),
      ],
    });
  },
};
