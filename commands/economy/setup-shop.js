const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { addShopItem } = require('../../utils/economyManager.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-shop')
    .setDescription('Tambahkan barang ke toko server (Hanya Admin)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(opt =>
      opt.setName('nama')
         .setDescription('Nama barang yang dijual')
         .setRequired(true)
    )
    .addIntegerOption(opt =>
      opt.setName('harga')
         .setDescription('Harga barang dalam koin')
         .setRequired(true)
         .setMinValue(1)
    )
    .addStringOption(opt =>
      opt.setName('deskripsi')
         .setDescription('Keterangan singkat tentang barang ini')
         .setRequired(true)
    )
    .addRoleOption(opt =>
      opt.setName('role')
         .setDescription('Jika ini adalah pembelian role, pilih role yang akan diberikan')
         .setRequired(false)
    ),

  async execute(interaction) {
    const name = interaction.options.getString('nama');
    const price = interaction.options.getInteger('harga');
    const desc = interaction.options.getString('deskripsi');
    const role = interaction.options.getRole('role');
    
    let type = 'item';
    let roleId = null;
    
    if (role) {
      type = 'role';
      roleId = role.id;
    }
    
    addShopItem(interaction.guildId, name, desc, price, type, roleId);
    
    const embed = new EmbedBuilder()
      .setColor(config.colors.success)
      .setTitle('✅ Barang Ditambahkan ke Toko!')
      .setDescription(`Barang **${name}** telah berhasil ditambahkan ke toko server.`)
      .addFields(
        { name: '💰 Harga', value: `${price.toLocaleString()} Koin`, inline: true },
        { name: '📦 Tipe', value: type === 'role' ? `Role (<@&${roleId}>)` : 'Barang Biasa', inline: true },
        { name: '📝 Keterangan', value: desc, inline: false }
      )
      .setTimestamp();
      
    return interaction.reply({ embeds: [embed] });
  }
};
