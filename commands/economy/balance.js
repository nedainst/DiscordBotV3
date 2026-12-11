const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getUser } = require('../../utils/economyManager.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('balance')
    .setDescription('Cek saldo koin (balance) Anda atau member lain')
    .addUserOption(opt => 
      opt.setName('user')
         .setDescription('Member yang ingin dicek (opsional)')
         .setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    const userData = getUser(interaction.guildId, targetUser.id);

    const embed = new EmbedBuilder()
      .setColor(config.colors.primary)
      .setTitle(`💳 Saldo Koin - ${targetUser.username}`)
      .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
      .addFields(
        { name: '💰 Uang Tunai', value: `**${userData.balance.toLocaleString()}** Koin`, inline: true },
        { name: '🏦 Tabungan Bank', value: `**${userData.bank.toLocaleString()}** Koin`, inline: true }
      )
      .setFooter({ text: 'Economy System • Bot Discord', iconURL: interaction.guild.iconURL() })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};
