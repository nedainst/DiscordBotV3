const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { getShopItems } = require('../../utils/economyManager.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shop')
    .setDescription('Buka toko server dan beli barang atau peran dengan koin Anda!'),

  async execute(interaction) {
    const items = getShopItems(interaction.guildId);

    if (items.length === 0) {
      return interaction.reply({
        content: '🛒 Saat ini belum ada barang yang dijual di toko server ini.',
        ephemeral: true
      });
    }

    const embed = new EmbedBuilder()
      .setColor(config.colors.primary)
      .setTitle('🛒 Toko Server (Economy Shop)')
      .setDescription('Selamat datang di toko! Pilih barang yang ingin Anda beli dari menu di bawah.')
      .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
      .setTimestamp();

    let itemList = '';
    const options = [];

    items.forEach((item, index) => {
      itemList += `**${index + 1}. ${item.name}**\n> 💰 Harga: **${item.price.toLocaleString()} Koin**\n> 📝 Keterangan: ${item.description}\n\n`;
      
      options.push({
        label: item.name.substring(0, 50),
        description: `Harga: ${item.price} Koin`,
        value: item.id,
        emoji: '🛒'
      });
    });

    embed.addFields({ name: '🎁 Barang Tersedia:', value: itemList });

    // Maksimal 25 opsi di menu
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('eco_shop_buy')
      .setPlaceholder('🔽 Pilih barang yang ingin dibeli...')
      .addOptions(options.slice(0, 25));

    const row = new ActionRowBuilder().addComponents(selectMenu);

    return interaction.reply({
      embeds: [embed],
      components: [row]
    });
  },
};
