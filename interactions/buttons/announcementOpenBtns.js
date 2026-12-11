const {
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  MentionableSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const config = require('../../config.json');

module.exports = {
  customId: 'btn_ann_open_create',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const targetChannelId = parts[1] || interaction.channelId;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const embed = new EmbedBuilder()
      .setColor(config.colors.primary)
      .setTitle('📢 Pengaturan Siaran Pengumuman')
      .setDescription('Silakan atur notifikasi (mention) dan warna embed untuk pengumuman ini.\n\nSetelah selesai, klik **Lanjut ke Isi Teks**.')
      .addFields(
        { name: '📍 Target Channel', value: `<#${targetChannelId}>`, inline: true },
        { name: '🔔 Notifikasi / Ping', value: '`Tanpa Notifikasi (none)`', inline: true },
        { name: '🎨 Warna Embed', value: '`Default (Blurple)`', inline: true }
      );

    const pingSelect = new MentionableSelectMenuBuilder()
      .setCustomId('ann_flow_select_ping')
      .setPlaceholder('🔔 Pilih Role/Member untuk di-mention (opsional)...')
      .setMinValues(0)
      .setMaxValues(1);

    const colorSelect = new StringSelectMenuBuilder()
      .setCustomId('ann_flow_select_color')
      .setPlaceholder('🎨 Pilih Warna Embed...')
      .addOptions(
        new StringSelectMenuOptionBuilder().setLabel('Default (Blurple)').setValue('#5865F2').setEmoji('🟣'),
        new StringSelectMenuOptionBuilder().setLabel('Merah (Penting)').setValue('#ED4245').setEmoji('🔴'),
        new StringSelectMenuOptionBuilder().setLabel('Hijau (Sukses)').setValue('#57F287').setEmoji('🟢'),
        new StringSelectMenuOptionBuilder().setLabel('Kuning (Peringatan)').setValue('#FEE75C').setEmoji('🟡'),
        new StringSelectMenuOptionBuilder().setLabel('Hitam (Gelap)').setValue('#000000').setEmoji('⚫')
      );

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`ann_flow_btn_next|${targetChannelId}|none|#5865F2`)
        .setLabel('Lanjut ke Isi Teks')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📝'),
      new ButtonBuilder()
        .setCustomId('btn_ann_cancel_flow')
        .setLabel('Batalkan')
        .setStyle(ButtonStyle.Danger)
    );

    return interaction.editReply({
      embeds: [embed],
      components: [
        new ActionRowBuilder().addComponents(pingSelect),
        new ActionRowBuilder().addComponents(colorSelect),
        actionRow
      ]
    });
  },
};
