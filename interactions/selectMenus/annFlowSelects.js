const {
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
  customId: [
    'ann_flow_select_ping',
    'ann_flow_select_color'
  ],

  async execute(interaction) {
    const isPing = interaction.customId === 'ann_flow_select_ping';
    const value = interaction.values.length > 0 ? interaction.values[0] : 'none';
    
    const currentEmbed = interaction.message.embeds[0];
    const updatedEmbed = EmbedBuilder.from(currentEmbed);

    // Extract current state from the next button's customId
    const nextBtn = interaction.message.components[2]?.components?.[0];
    // customId format: ann_flow_btn_next|<targetChannelId>|<ping>|<color>
    const btnParts = nextBtn?.customId?.split('|') || ['ann_flow_btn_next', interaction.channelId, 'none', '#5865F2'];
    const targetChannelId = btnParts[1];
    let currentPing = btnParts[2];
    let currentColor = btnParts[3];

    if (isPing) {
      currentPing = value;
      let displayPing = value === 'none' ? '`Tanpa Notifikasi (none)`' : `<@${value}>`;
      if (interaction.mentions?.roles?.size > 0 || !interaction.users) { // It's a role if value is in roles
        displayPing = `<@&${value}>`;
      }
      updatedEmbed.spliceFields(1, 1, {
        name: '🔔 Notifikasi / Ping',
        value: displayPing,
        inline: true
      });
    } else {
      currentColor = value;
      let displayColor = value === '#5865F2' ? '`Default (Blurple)`' : 
                         value === '#ED4245' ? '`Merah (Penting)`' :
                         value === '#57F287' ? '`Hijau (Sukses)`' :
                         value === '#FEE75C' ? '`Kuning (Peringatan)`' :
                         value === '#000000' ? '`Hitam (Gelap)`' : `\`${value}\``;
      
      updatedEmbed.spliceFields(2, 1, {
        name: '🎨 Warna Embed',
        value: displayColor,
        inline: true
      });
    }

    const pingSelect = new MentionableSelectMenuBuilder()
      .setCustomId('ann_flow_select_ping')
      .setPlaceholder('🔔 Pilih Role/Member untuk di-mention (opsional)...')
      .setMinValues(0)
      .setMaxValues(1);

    const colorSelect = new StringSelectMenuBuilder()
      .setCustomId('ann_flow_select_color')
      .setPlaceholder('🎨 Pilih Warna Embed...')
      .addOptions(
        new StringSelectMenuOptionBuilder().setLabel('Default (Blurple)').setValue('#5865F2').setEmoji('🟣').setDefault(currentColor === '#5865F2'),
        new StringSelectMenuOptionBuilder().setLabel('Merah (Penting)').setValue('#ED4245').setEmoji('🔴').setDefault(currentColor === '#ED4245'),
        new StringSelectMenuOptionBuilder().setLabel('Hijau (Sukses)').setValue('#57F287').setEmoji('🟢').setDefault(currentColor === '#57F287'),
        new StringSelectMenuOptionBuilder().setLabel('Kuning (Peringatan)').setValue('#FEE75C').setEmoji('🟡').setDefault(currentColor === '#FEE75C'),
        new StringSelectMenuOptionBuilder().setLabel('Hitam (Gelap)').setValue('#000000').setEmoji('⚫').setDefault(currentColor === '#000000')
      );

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`ann_flow_btn_next|${targetChannelId}|${currentPing}|${currentColor}`)
        .setLabel('Lanjut ke Isi Teks')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📝'),
      new ButtonBuilder()
        .setCustomId('btn_ann_cancel_flow')
        .setLabel('Batalkan')
        .setStyle(ButtonStyle.Danger)
    );

    return interaction.update({
      embeds: [updatedEmbed],
      components: [
        new ActionRowBuilder().addComponents(pingSelect),
        new ActionRowBuilder().addComponents(colorSelect),
        actionRow
      ]
    });
  }
};
