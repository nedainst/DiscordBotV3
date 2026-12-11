const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const {
  REACTION_MAP,
  searchTenor,
  getTrendingTenor,
  createGifSession,
  buildGifPayload,
  buildTenorPanel,
} = require('../../utils/tenorManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('gif')
    .setDescription('Fitur pencarian, trending, reaksi, dan panel interaktif Tenor GIF')
    // 1. Subcommand: Cari GIF
    .addSubcommand((sub) =>
      sub
        .setName('cari')
        .setDescription('Mencari animasi GIF dari Tenor berdasarkan kata kunci')
        .addStringOption((opt) =>
          opt
            .setName('query')
            .setDescription('Kata kunci pencarian (contoh: cat dance, spiderman, anime)')
            .setRequired(true)
        )
        .addUserOption((opt) =>
          opt
            .setName('mention')
            .setDescription('Mention user lain untuk berbagi GIF ini (opsional)')
            .setRequired(false)
        )
    )
    // 2. Subcommand: Trending
    .addSubcommand((sub) =>
      sub
        .setName('trending')
        .setDescription('Menampilkan animasi GIF yang sedang trending dan populer hari ini di Tenor')
    )
    // 3. Subcommand: Reaksi Sosial Interaktif
    .addSubcommand((sub) =>
      sub
        .setName('reaksi')
        .setDescription('Kirimkan GIF reaksi interaktif seru kepada teman atau anggota server')
        .addStringOption((opt) => {
          opt
            .setName('jenis')
            .setDescription('Pilih jenis ekspresi reaksi yang diinginkan')
            .setRequired(true);

          Object.entries(REACTION_MAP).forEach(([key, val]) => {
            opt.addChoices({ name: `${val.emoji} ${val.label}`, value: key });
          });
          return opt;
        })
        .addUserOption((opt) =>
          opt
            .setName('target')
            .setDescription('User yang ingin dituju dengan reaksi ini (opsional)')
            .setRequired(false)
        )
    )
    // 4. Subcommand: Panel Explorer
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('Membuka Tenor GIF Hub & Explorer Dashboard interaktif di channel')
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // 1. Subcommand: Panel Explorer
    if (subcommand === 'panel') {
      const panel = buildTenorPanel();
      return interaction.reply(panel);
    }

    // 2. Subcommand: Trending
    if (subcommand === 'trending') {
      await interaction.deferReply();
      const gifs = await getTrendingTenor(25);

      if (!gifs || gifs.length === 0) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Gagal Memuat Trending',
              'Tidak dapat mengambil GIF trending dari Tenor saat ini. Silakan coba kembali sesaat lagi.'
            ),
          ],
        });
      }

      const session = createGifSession(gifs, 'Trending Tenor Hari Ini', interaction.user);
      const payload = buildGifPayload(session);
      return interaction.editReply(payload);
    }

    // 3. Subcommand: Reaksi
    if (subcommand === 'reaksi') {
      await interaction.deferReply();
      const reactionKey = interaction.options.getString('jenis');
      const targetUser = interaction.options.getUser('target');
      const reactionConfig = REACTION_MAP[reactionKey];

      if (!reactionConfig) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Reaksi Tidak Valid', 'Jenis reaksi yang dipilih tidak ditemukan.')],
        });
      }

      const gifs = await searchTenor(reactionConfig.query, 25);
      if (!gifs || gifs.length === 0) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'GIF Reaksi Tidak Ditemukan',
              `Tidak dapat memuat animasi untuk reaksi **${reactionConfig.label}**. Silakan coba kembali.`
            ),
          ],
        });
      }

      const session = createGifSession(gifs, reactionConfig.label, interaction.user, {
        reactionKey,
        targetUser,
      });

      const payload = buildGifPayload(session);
      return interaction.editReply(payload);
    }

    // 4. Subcommand: Cari GIF
    if (subcommand === 'cari') {
      await interaction.deferReply();
      const query = interaction.options.getString('query');
      const mentionUser = interaction.options.getUser('mention');

      const gifs = await searchTenor(query, 25);
      if (!gifs || gifs.length === 0) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'GIF Tidak Ditemukan',
              `Tidak dapat menemukan GIF di Tenor yang cocok dengan kata kunci: \`${query}\`. Silakan coba kata kunci lain.`
            ),
          ],
        });
      }

      const session = createGifSession(gifs, query, interaction.user, {
        targetUser: mentionUser,
      });

      const payload = buildGifPayload(session);

      if (mentionUser) {
        payload.content = `👋 ${mentionUser}, <@${interaction.user.id}> membagikan GIF ini untukmu!`;
      }

      return interaction.editReply(payload);
    }
  },
};
