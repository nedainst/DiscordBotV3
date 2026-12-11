const BotEmbed = require('../../utils/embedBuilder.js');
const {
  searchTenor,
  getTrendingTenor,
  createGifSession,
  buildGifPayload,
  PANEL_CATEGORIES,
} = require('../../utils/tenorManager.js');

const CATEGORY_QUERY_MAP = {
  cat_trending: 'trending',
  cat_cats: 'cute cat funny kitten',
  cat_dogs: 'cute puppy dog funny',
  cat_memes: 'funny meme reaction',
  cat_anime: 'anime aesthetic',
  cat_dance: 'funny dance party vibing',
  cat_gaming: 'gaming gamer victory',
  cat_popcorn: 'eating popcorn drama watching',
  cat_shocked: 'shocked surprised what reaction',
  cat_congrats: 'congratulations applause cheer celebration',
};

module.exports = {
  customId: 'tenor_category_select',

  async execute(interaction) {
    await interaction.deferReply();
    const selected = interaction.values?.[0];

    const categoryMeta = PANEL_CATEGORIES.find((c) => c.value === selected);
    const categoryName = categoryMeta ? `${categoryMeta.emoji} ${categoryMeta.label}` : 'Kategori Tenor';

    let gifs = [];
    if (selected === 'cat_trending') {
      gifs = await getTrendingTenor(25);
    } else {
      const query = CATEGORY_QUERY_MAP[selected] || 'funny gif';
      gifs = await searchTenor(query, 25);
    }

    if (!gifs || gifs.length === 0) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Kategori Kosong',
            `Tidak dapat memuat GIF untuk kategori **${categoryName}** saat ini. Silakan coba kembali sesaat lagi.`
          ),
        ],
      });
    }

    const session = createGifSession(gifs, categoryName, interaction.user);
    const payload = buildGifPayload(session);
    return interaction.editReply(payload);
  },
};
