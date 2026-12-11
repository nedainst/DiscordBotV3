const {
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const {
  getGifSession,
  buildGifPayload,
  getTrendingTenor,
  createGifSession,
} = require('../../utils/tenorManager.js');

module.exports = {
  customId: [
    'tenor_prev',
    'tenor_next',
    'tenor_random',
    'tenor_delete',
    'tenor_open_search',
    'tenor_panel_trending',
  ],

  async execute(interaction) {
    const [action, sessionId] = interaction.customId.split('|');

    // 1. Buka Modal Pencarian GIF Kustom
    if (action === 'tenor_open_search') {
      const modal = new ModalBuilder()
        .setCustomId('tenor_search_modal')
        .setTitle('🔍 Cari Animasi Tenor GIF');

      const queryInput = new TextInputBuilder()
        .setCustomId('tenor_query_input')
        .setLabel('Kata Kunci GIF')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: cat dance, spiderman, anime hug, etc.')
        .setMinLength(1)
        .setMaxLength(150)
        .setRequired(true);

      const targetInput = new TextInputBuilder()
        .setCustomId('tenor_target_input')
        .setLabel('Pesan atau Sapaan (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: Untuk temanku / Selamat pagi!')
        .setMaxLength(100)
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(queryInput),
        new ActionRowBuilder().addComponents(targetInput)
      );

      return interaction.showModal(modal);
    }

    // 2. Tombol Trending Cepat dari Panel
    if (action === 'tenor_panel_trending') {
      await interaction.deferReply();
      const gifs = await getTrendingTenor(25);

      if (!gifs || gifs.length === 0) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Gagal Memuat Trending',
              'Tidak dapat mengambil GIF trending Tenor saat ini. Silakan coba kembali.'
            ),
          ],
        });
      }

      const session = createGifSession(gifs, 'Trending Tenor', interaction.user);
      const payload = buildGifPayload(session);
      return interaction.editReply(payload);
    }

    // Cek keberadaan sesi untuk navigasi pagination
    const session = getGifSession(sessionId);
    if (!session || !session.gifs || session.gifs.length === 0) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Sesi Kedaluwarsa',
            'Sesi penelusuran GIF ini telah kedaluwarsa atau bot telah dimuat ulang. Silakan cari kembali menggunakan `/gif cari`.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Tombol Hapus GIF
    if (action === 'tenor_delete') {
      const isOwner = interaction.user.id === session.userId;
      const isAdmin = interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages);

      if (!isOwner && !isAdmin) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Akses Ditolak',
              'Hanya pengguna yang meminta pencarian ini atau admin server yang dapat menghapus GIF ini.'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.message.delete().catch(() => {});
    }

    // 4. Navigasi Sebelumnya (Prev)
    if (action === 'tenor_prev') {
      if (session.currentIndex > 0) {
        session.currentIndex--;
      }
      const payload = buildGifPayload(session);
      return interaction.update(payload);
    }

    // 5. Navigasi Selanjutnya (Next)
    if (action === 'tenor_next') {
      if (session.currentIndex < session.gifs.length - 1) {
        session.currentIndex++;
      }
      const payload = buildGifPayload(session);
      return interaction.update(payload);
    }

    // 6. Navigasi Acak (Random)
    if (action === 'tenor_random') {
      const total = session.gifs.length;
      if (total > 1) {
        let newIdx = session.currentIndex;
        while (newIdx === session.currentIndex) {
          newIdx = Math.floor(Math.random() * total);
        }
        session.currentIndex = newIdx;
      }
      const payload = buildGifPayload(session);
      return interaction.update(payload);
    }
  },
};
