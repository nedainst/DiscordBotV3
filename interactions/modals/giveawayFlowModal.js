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

/**
 * Modal Submit untuk Giveaway Flow (Langkah 2)
 * Custom ID format: giveaway_flow_modal_submit|<channelId>|<roleId>|<winnersCount>
 */
module.exports = {
  customId: 'giveaway_flow_modal_submit',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const targetChannelId = parts[1] || interaction.channelId;
    const requiredRoleId = parts[2] !== '_' ? parts[2] : null;
    const winnersCount = Math.max(1, Math.min(20, parseInt(parts[3], 10) || 1));

    const prize = interaction.fields.getTextInputValue('giveaway_flow_prize').trim();
    const durationRaw = interaction.fields.getTextInputValue('giveaway_flow_duration').trim();
    const notes = interaction.fields.getTextInputValue('giveaway_flow_notes')?.trim() || '';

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

    // Cari channel tujuan
    const targetChannel = interaction.guild.channels.cache.get(targetChannelId);
    if (!targetChannel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Channel yang dipilih tidak ditemukan atau bot tidak memiliki akses.')],
      });
    }

    const endsAt = Date.now() + durationMs;
    const endsTimestamp = Math.floor(endsAt / 1000);

    // Build giveaway description
    let descLines = [
      `Klik tombol **🎉 Ikuti Giveaway** di bawah untuk berpartisipasi!\n`,
      `• **Diselenggarakan oleh:** ${interaction.user}`,
      `• **Berakhir:** <t:${endsTimestamp}:R> (<t:${endsTimestamp}:f>)`,
      `• **Pemenang:** **${winnersCount} Pemenang**`,
      `• **Peserta:** **0 Peserta**`,
    ];

    if (requiredRoleId) {
      descLines.push(`• **Syarat Role:** <@&${requiredRoleId}> (Wajib punya role ini)`);
    }

    if (notes) {
      descLines.push(`\n> 📋 **Catatan / Syarat:**\n> ${notes}`);
    }

    const embed = new EmbedBuilder()
      .setColor(config.colors.primary || '#5865F2')
      .setTitle(`🎉 GIVEAWAY: ${prize}`)
      .setDescription(descLines.join('\n'))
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

    const msg = await targetChannel.send({
      content: '🎉 **GIVEAWAY BARU TELAH DIMULAI!** @everyone',
      embeds: [embed],
      components: [row],
    });

    // Update button dengan real message ID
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

    // Simpan ke storage (dengan role requirement)
    createGiveaway(msg.id, {
      guildId: interaction.guildId,
      channelId: targetChannelId,
      prize,
      endsAt,
      winnersCount,
      hostId: interaction.user.id,
      notes,
      requiredRoleId: requiredRoleId || null,
    });

    // Jadwalkan auto-end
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
          `Giveaway untuk **${prize}** telah berhasil dipublikasikan di ${targetChannel}!` +
          (requiredRoleId ? `\n🛡️ Hanya member dengan role <@&${requiredRoleId}> yang dapat berpartisipasi.` : '') +
          `\n🏆 **${winnersCount} pemenang** akan dipilih secara acak.`
        ),
      ],
    });
  },
};
