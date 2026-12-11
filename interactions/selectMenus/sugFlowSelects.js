const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');

module.exports = {
  customId: [
    'sug_flow_select_category',
    'sug_flow_select_anon',
  ],

  async execute(interaction) {
    const currentEmbed = interaction.message.embeds[0];
    const fields = currentEmbed?.fields || [];

    // Parse current state from the next button's customId
    const nextBtn = interaction.message.components[2]?.components?.[0];
    const btnParts = nextBtn?.customId?.split('|') || ['sug_flow_btn_next', '_', 'false'];
    let category = btnParts[1] || '_';
    let isAnon = btnParts[2] || 'false';

    const updatedEmbed = EmbedBuilder.from(currentEmbed);

    if (interaction.customId === 'sug_flow_select_category') {
      category = interaction.values[0];
      const selectedOptionText = interaction.component.options.find(opt => opt.value === category)?.label || category;
      const emoji = interaction.component.options.find(opt => opt.value === category)?.emoji?.name || '';
      
      updatedEmbed.spliceFields(0, 1, {
        name: '⚖️ Kategori',
        value: `${emoji ? emoji + ' ' : ''}**${selectedOptionText}**`,
        inline: true,
      });
    } else if (interaction.customId === 'sug_flow_select_anon') {
      isAnon = interaction.values[0];
      updatedEmbed.spliceFields(1, 1, {
        name: '🕵️ Kirim Anonim?',
        value: isAnon === 'true' ? '🕵️ **Ya (Anonim)**' : '👁️ **Tidak (Publik)**',
        inline: true,
      });
    }

    const categorySelect = new StringSelectMenuBuilder()
      .setCustomId('sug_flow_select_category')
      .setPlaceholder('🏷️ Pilih Kategori Saran...')
      .addOptions(
        new StringSelectMenuOptionBuilder().setLabel('Fitur Bot').setValue('Fitur Bot').setEmoji('🤖').setDefault(category === 'Fitur Bot'),
        new StringSelectMenuOptionBuilder().setLabel('Event & Kegiatan').setValue('Event').setEmoji('🎉').setDefault(category === 'Event'),
        new StringSelectMenuOptionBuilder().setLabel('Saluran & Peran (Role)').setValue('Server').setEmoji('📁').setDefault(category === 'Server'),
        new StringSelectMenuOptionBuilder().setLabel('Kritik & Keluhan').setValue('Kritik & Keluhan').setEmoji('⚠️').setDefault(category === 'Kritik & Keluhan'),
        new StringSelectMenuOptionBuilder().setLabel('Lainnya').setValue('Umum').setEmoji('💡').setDefault(category === 'Umum')
      );

    const anonSelect = new StringSelectMenuBuilder()
      .setCustomId('sug_flow_select_anon')
      .setPlaceholder('🕵️ Ingin dikirim secara anonim?')
      .addOptions(
        new StringSelectMenuOptionBuilder().setLabel('Tidak (Publik)').setValue('false').setEmoji('👁️').setDefault(isAnon === 'false'),
        new StringSelectMenuOptionBuilder().setLabel('Ya (Anonim)').setValue('true').setEmoji('🕵️').setDefault(isAnon === 'true')
      );

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`sug_flow_btn_next|${category}|${isAnon}`)
        .setLabel('Lanjut ke Penjelasan')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📝')
        .setDisabled(category === '_'),
      new ButtonBuilder()
        .setCustomId('btn_sug_cancel_flow')
        .setLabel('Batalkan')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('❌')
    );

    return interaction.update({
      embeds: [updatedEmbed],
      components: [
        new ActionRowBuilder().addComponents(categorySelect),
        new ActionRowBuilder().addComponents(anonSelect),
        actionRow,
      ],
    });
  },
};
