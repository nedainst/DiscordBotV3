const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, ChannelType } = require('discord.js');

module.exports = {
  customId: 'ann_sel_channel',

  async execute(interaction) {
    const selectedChannelId = interaction.values[0];

    const rowChannel = new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder()
        .setCustomId('ann_sel_channel')
        .setPlaceholder(`📍 Target Terpilih: #${interaction.guild.channels.cache.get(selectedChannelId)?.name || 'saluran'}`)
        .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setMaxValues(1)
    );

    const rowBtns = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_ann_open_create|${selectedChannelId}`)
        .setLabel('Buat Pengumuman')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('📢'),
      new ButtonBuilder()
        .setCustomId(`btn_ann_open_poll|${selectedChannelId}`)
        .setLabel('Buat Polling Interaktif')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📊')
    );

    await interaction.update({
      components: [rowChannel, rowBtns],
    });
  },
};
