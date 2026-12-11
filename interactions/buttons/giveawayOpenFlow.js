const {
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
} = require('discord.js');
const config = require('../../config.json');

/**
 * Giveaway Multi-Step Interactive Flow
 * Step 1: Pilih channel tujuan (ChannelSelectMenu) + Role requirement (RoleSelectMenu) + Jumlah pemenang (StringSelect)
 * Step 2: Modal untuk hadiah, durasi, catatan (teks murni)
 */
module.exports = {
  customId: [
    'btn_giveaway_open_flow',
    'btn_giveaway_cancel_flow',
  ],

  async execute(interaction) {
    if (interaction.customId === 'btn_giveaway_cancel_flow') {
      return interaction.update({
        content: '❌ Pembuatan giveaway dibatalkan.',
        embeds: [],
        components: [],
      });
    }

    const embed = new EmbedBuilder()
      .setColor(config.colors.accent || config.colors.primary || '#5865F2')
      .setTitle('🎉 Buat Giveaway Baru — Langkah 1: Konfigurasi')
      .setDescription(
        `Konfigurasikan giveaway Anda dengan dropdown interaktif di bawah.\n\n` +
        `> 📍 **Channel:** Pilih dimana giveaway akan diposting\n` +
        `> 🛡️ **Role Syarat:** Opsional — hanya member dengan role ini yang boleh ikut\n` +
        `> 🏆 **Pemenang:** Jumlah pemenang yang akan dipilih\n\n` +
        `💡 *Setelah selesai konfigurasi, klik **Lanjut** untuk mengisi detail hadiah & durasi.*`
      )
      .addFields(
        { name: '📍 Channel Tujuan', value: '`Channel saat ini`', inline: true },
        { name: '🛡️ Role Syarat', value: '`Tidak ada (semua boleh ikut)`', inline: true },
        { name: '🏆 Jumlah Pemenang', value: '`1 Pemenang`', inline: true }
      )
      .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
      .setFooter({ text: 'Giveaway Interaktif • Langkah 1 dari 2' })
      .setTimestamp();

    // Row 1: Channel Select
    const channelSelect = new ChannelSelectMenuBuilder()
      .setCustomId('giveaway_flow_select_channel')
      .setPlaceholder('📍 Pilih channel untuk mengirim giveaway...')
      .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setMinValues(1)
      .setMaxValues(1);

    // Row 2: Role Requirement Select (opsional)
    const roleSelect = new RoleSelectMenuBuilder()
      .setCustomId('giveaway_flow_select_role')
      .setPlaceholder('🛡️ Role syarat untuk ikut giveaway (opsional)...')
      .setMinValues(0)
      .setMaxValues(1);

    // Row 3: Winners Count Select
    const winnersSelect = new StringSelectMenuBuilder()
      .setCustomId('giveaway_flow_select_winners')
      .setPlaceholder('🏆 Pilih jumlah pemenang...')
      .addOptions(
        ...Array.from({ length: 10 }, (_, i) => {
          const num = i + 1;
          return new StringSelectMenuOptionBuilder()
            .setLabel(`${num} Pemenang`)
            .setValue(String(num))
            .setEmoji(num === 1 ? '🥇' : num === 2 ? '🥈' : num === 3 ? '🥉' : '🏆')
            .setDefault(num === 1);
        })
      );

    // Row 4: Action buttons
    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`giveaway_flow_btn_next|${interaction.channelId}|_|1`)
        .setLabel('Lanjut ke Detail Hadiah')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🎁'),
      new ButtonBuilder()
        .setCustomId('btn_giveaway_cancel_flow')
        .setLabel('Batalkan')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('❌')
    );

    return interaction.reply({
      embeds: [embed],
      components: [
        new ActionRowBuilder().addComponents(channelSelect),
        new ActionRowBuilder().addComponents(roleSelect),
        new ActionRowBuilder().addComponents(winnersSelect),
        actionRow,
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
