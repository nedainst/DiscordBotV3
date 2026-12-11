const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { buildProtectNavigation } = require('../../utils/featureNavigation.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('protect')
    .setDescription('Pusat Proteksi Server, Isolasi Hak Akses & Restricted Guard (Mode Member & Admin)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Navigasi Proteksi Server (Mode Member & Admin)')
        .addStringOption((opt) =>
          opt
            .setName('tampilan')
            .setDescription('Pilih mode tampilan panel (Otomatis menyesuaikan izin Anda)')
            .setRequired(false)
            .addChoices(
              { name: '👥 Mode Member', value: 'member' },
              { name: '👑 Mode Admin', value: 'admin' }
            )
        )
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand(false) || 'menu';

    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const nav = buildProtectNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
