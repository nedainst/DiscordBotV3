const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { addBalance, removeBalance } = require('../../utils/economyManager.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('admin-eco')
    .setDescription('Kelola saldo ekonomi member (Hanya Admin)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sub =>
      sub.setName('add')
         .setDescription('Tambahkan koin ke saldo member')
         .addUserOption(opt => opt.setName('user').setDescription('Target member').setRequired(true))
         .addIntegerOption(opt => opt.setName('jumlah').setDescription('Jumlah koin yang ditambahkan').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
         .setDescription('Kurangi koin dari saldo member')
         .addUserOption(opt => opt.setName('user').setDescription('Target member').setRequired(true))
         .addIntegerOption(opt => opt.setName('jumlah').setDescription('Jumlah koin yang dikurangi').setRequired(true).setMinValue(1))
    ),

  async execute(interaction) {
    const subCommand = interaction.options.getSubcommand();
    const targetUser = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('jumlah');
    
    let resultBalance = 0;
    
    if (subCommand === 'add') {
      resultBalance = addBalance(interaction.guildId, targetUser.id, amount);
      
      const embed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('✅ Koin Berhasil Ditambahkan')
        .setDescription(`Berhasil menambahkan **${amount.toLocaleString()} Koin** kepada ${targetUser}.\nSaldo baru: **${resultBalance.toLocaleString()} Koin**.`)
        .setTimestamp();
        
      return interaction.reply({ embeds: [embed] });
      
    } else if (subCommand === 'remove') {
      const success = removeBalance(interaction.guildId, targetUser.id, amount);
      if (!success) {
        return interaction.reply({ content: `❌ ${targetUser} tidak memiliki koin sebanyak itu.`, ephemeral: true });
      }
      
      const embed = new EmbedBuilder()
        .setColor(config.colors.danger)
        .setTitle('✅ Koin Berhasil Dikurangi')
        .setDescription(`Berhasil menarik **${amount.toLocaleString()} Koin** dari ${targetUser}.`)
        .setTimestamp();
        
      return interaction.reply({ embeds: [embed] });
    }
  }
};
