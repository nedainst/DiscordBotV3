const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  customId: 'btn_sug_open_modal',

  async execute(interaction) {
    const { StringSelectMenuBuilder, StringSelectMenuOptionBuilder, MessageFlags, EmbedBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
    const config = require('../../config.json');

    const embed = new EmbedBuilder()
      .setColor(config.colors.primary || '#5865F2')
      .setTitle('💡 Formulir Kritik & Saran — Langkah 1')
      .setDescription(
        `Silakan pilih **Kategori** dan preferensi **Anonimitas** Anda dari menu dropdown di bawah.\n\n` +
        `> 💡 *Setelah memilih, klik tombol **Lanjut ke Detail** untuk mengisi judul dan penjelasan.*`
      )
      .addFields(
        { name: '⚖️ Kategori', value: '`Belum dipilih`', inline: true },
        { name: '🕵️ Kirim Anonim?', value: '`Tidak (Publik)`', inline: true }
      )
      .setFooter({ text: 'Formulir Saran Interaktif • Langkah 1 dari 2' })
      .setTimestamp();

    const categorySelect = new StringSelectMenuBuilder()
      .setCustomId('sug_flow_select_category')
      .setPlaceholder('🏷️ Pilih Kategori Saran...')
      .addOptions(
        new StringSelectMenuOptionBuilder().setLabel('Fitur Bot').setValue('Fitur Bot').setEmoji('🤖'),
        new StringSelectMenuOptionBuilder().setLabel('Event & Kegiatan').setValue('Event').setEmoji('🎉'),
        new StringSelectMenuOptionBuilder().setLabel('Saluran & Peran (Role)').setValue('Server').setEmoji('📁'),
        new StringSelectMenuOptionBuilder().setLabel('Kritik & Keluhan').setValue('Kritik & Keluhan').setEmoji('⚠️'),
        new StringSelectMenuOptionBuilder().setLabel('Lainnya').setValue('Umum').setEmoji('💡')
      );

    const anonSelect = new StringSelectMenuBuilder()
      .setCustomId('sug_flow_select_anon')
      .setPlaceholder('🕵️ Ingin dikirim secara anonim?')
      .addOptions(
        new StringSelectMenuOptionBuilder().setLabel('Tidak (Publik)').setValue('false').setEmoji('👁️').setDefault(true),
        new StringSelectMenuOptionBuilder().setLabel('Ya (Anonim)').setValue('true').setEmoji('🕵️')
      );

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('sug_flow_btn_next|_|false')
        .setLabel('Lanjut ke Penjelasan')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📝')
        .setDisabled(true), // Disabled sampai kategori dipilih
      new ButtonBuilder()
        .setCustomId('btn_sug_cancel_flow')
        .setLabel('Batalkan')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('❌')
    );

    return interaction.reply({
      embeds: [embed],
      components: [
        new ActionRowBuilder().addComponents(categorySelect),
        new ActionRowBuilder().addComponents(anonSelect),
        actionRow,
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
