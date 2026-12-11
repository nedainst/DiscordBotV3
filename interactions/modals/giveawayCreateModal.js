const {
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { createGiveaway, endGiveaway } = require('../../utils/giveawayManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

// Helper parsing durasi (contoh: 30s, 10m, 2h, 1d)
function parseDuration(str) {
  const match = str.toLowerCase().match(/^(\d+)\s*(s|m|h|d)$/);
  if (!match) return null;
  const val = parseInt(match[1], 10);
  const unit = match[2];
  if (unit === 's') return val * 1000;
  if (unit === 'm') return val * 60 * 1000;
  if (unit === 'h') return val * 3600 * 1000;
  if (unit === 'd') return val * 86400 * 1000;
  return null;
}

module.exports = {
  customId: 'giveaway_modal_create',

  async execute(interaction) {
    const prize = interaction.fields.getTextInputValue('giveaway_prize').trim();
    const durationRaw = interaction.fields.getTextInputValue('giveaway_duration').trim();
    const winnersRaw = interaction.fields.getTextInputValue('giveaway_winners').trim();
    const notes = interaction.fields.getTextInputValue('giveaway_notes')?.trim() || '';

    const durationMs = parseDuration(durationRaw);
    if (!durationMs || durationMs < 10000 || durationMs > 14 * 86400 * 1000) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Format Durasi Tidak Valid',
            'Gunakan format seperti `30s` (30 detik), `10m` (10 menit), `2h` (2 jam), atau `1d` (1 hari).\nMinimal 10 detik dan maksimal 14 hari.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const winnersCount = Math.max(1, Math.min(20, parseInt(winnersRaw, 10) || 1));
    const endsAt = Date.now() + durationMs;
    const endsTimestamp = Math.floor(endsAt / 1000);

    const embed = new EmbedBuilder()
      .setColor(config.colors.primary || '#5865F2')
      .setTitle(`🎉 GIVEAWAY: ${prize}`)
      .setDescription(
        `Klik tombol **🎉 Ikuti Giveaway** di bawah untuk berpartisipasi!\n\n` +
        `• **Diselenggarakan oleh:** ${interaction.user}\n` +
        `• **Berakhir:** <t:${endsTimestamp}:R> (<t:${endsTimestamp}:f>)\n` +
        `• **Pemenang:** **${winnersCount} Pemenang**\n` +
        `• **Peserta:** **0 Peserta**` +
        (notes ? `\n\n> 📋 **Catatan / Syarat:**\n> ${notes}` : '')
      )
      .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
      .setFooter({ text: 'Semoga beruntung! • Klik tombol untuk bergabung/keluar' })
      .setTimestamp(new Date(endsAt));

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('btn_giveaway_enter|placeholder')
        .setLabel('Ikuti Giveaway')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🎉'),
      new ButtonBuilder()
        .setCustomId('btn_giveaway_list|placeholder')
        .setLabel('Daftar Peserta (0)')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('👥')
    );

    const msg = await interaction.channel.send({
      content: '🎉 **GIVEAWAY BARU TELAH DIMULAI!** @everyone',
      embeds: [embed],
      components: [row],
    });

    // Perbarui button dengan ID pesan sebenarnya
    const updatedRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_giveaway_enter|${msg.id}`)
        .setLabel('Ikuti Giveaway')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🎉'),
      new ButtonBuilder()
        .setCustomId(`btn_giveaway_list|${msg.id}`)
        .setLabel('Daftar Peserta (0)')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('👥')
    );
    await msg.edit({ components: [updatedRow] });

    // Simpan ke storage
    createGiveaway(msg.id, {
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      prize,
      endsAt,
      winnersCount,
      hostId: interaction.user.id,
      notes,
    });

    // Jadwalkan pengundian pemenang otomatis (fallback ke initGiveawayScheduler jika bot restart)
    if (durationMs < 2147483647) {
      setTimeout(async () => {
        try {
          await endGiveaway(interaction.client, msg.id);
        } catch (err) {
          console.error('[GIVEAWAY END TIMER ERROR]', err);
        }
      }, durationMs);
    }

    return interaction.editReply({
      embeds: [
        BotEmbed.success(
          'Giveaway Berhasil Dimulai!',
          `Giveaway untuk **${prize}** telah berhasil dipublikasikan di saluran ini!`
        ),
      ],
    });
  },
};
