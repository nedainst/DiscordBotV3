const BotEmbed = require('../../utils/embedBuilder.js');
const {
  searchTenor,
  createGifSession,
  buildGifPayload,
} = require('../../utils/tenorManager.js');

module.exports = {
  customId: 'tenor_search_modal',

  async execute(interaction) {
    await interaction.deferReply();

    const query = interaction.fields.getTextInputValue('tenor_query_input')?.trim();
    let note = '';
    try {
      note = interaction.fields.getTextInputValue('tenor_target_input')?.trim() || '';
    } catch {}

    if (!query) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Input Kosong', 'Silakan masukkan kata kunci pencarian GIF.')],
      });
    }

    const gifs = await searchTenor(query, 25);
    if (!gifs || gifs.length === 0) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'GIF Tidak Ditemukan',
            `Tidak dapat menemukan animasi GIF Tenor untuk: \`${query}\`. Silakan coba kata kunci lain.`
          ),
        ],
      });
    }

    const session = createGifSession(gifs, query, interaction.user);
    const payload = buildGifPayload(session);

    if (note) {
      payload.content = `💬 **Pesan:** *"${note}"*`;
    }

    return interaction.editReply(payload);
  },
};
