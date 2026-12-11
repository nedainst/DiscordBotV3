const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { spawnChatDrop } = require('../../utils/chatDropManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-chatdrop')
    .setDescription('Atur event Random Chat Drop (Peti Harta Karun Acak) di channel aktif')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('on')
        .setDescription('Aktifkan Random Chat Drop di server')
        .addIntegerOption((opt) =>
          opt
            .setName('interval')
            .setDescription('Jumlah pesan sebelum peti muncul (default: 35)')
            .setMinValue(10)
            .setMaxValue(500)
            .setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('cooldown')
            .setDescription('Jeda minimal antar drop dalam detik (default: 600 = 10 menit)')
            .setMinValue(60)
            .setMaxValue(7200)
            .setRequired(false)
        )
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Batasi hanya di 1 channel tertentu (kosongkan untuk semua channel aktif)')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('off').setDescription('Nonaktifkan Random Chat Drop')
    )
    .addSubcommand((sub) =>
      sub.setName('spawn').setDescription('Jatuhkan 1 peti harta karun sekarang juga di channel ini')
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('Lihat pengaturan Random Chat Drop saat ini')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'on') {
      const interval = interaction.options.getInteger('interval') || 35;
      const cooldown = interaction.options.getInteger('cooldown') || 600;
      const channel = interaction.options.getChannel('channel');

      updateServerConfig(guildId, {
        chatDropEnabled: true,
        chatDropInterval: interval,
        chatDropCooldownSec: cooldown,
        chatDropChannels: channel ? [channel.id] : [],
      });

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            '🎁 Random Chat Drop Diaktifkan!',
            `Peti harta karun acak akan muncul setiap **${interval} pesan** (cooldown **${Math.floor(cooldown / 60)} menit**).\n` +
            `• **Target Saluran:** ${channel ? `<#${channel.id}>` : 'Semua channel teks aktif'}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'off') {
      updateServerConfig(guildId, { chatDropEnabled: false });
      return interaction.reply({
        embeds: [BotEmbed.info('Random Chat Drop Dimatikan', 'Event peti harta karun acak telah dinonaktifkan.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'spawn') {
      await interaction.reply({
        content: '🎁 Menjatuhkan peti harta karun di channel ini...',
        flags: MessageFlags.Ephemeral,
      });
      await spawnChatDrop(interaction.channel, guildId, 60);
      return;
    }

    const cfg = getServerConfig(guildId);
    const chanText = cfg.chatDropChannels?.length > 0
      ? cfg.chatDropChannels.map((id) => `<#${id}>`).join(', ')
      : 'Semua channel teks aktif';

    return interaction.reply({
      embeds: [
        BotEmbed.info(
          '🎁 Status Random Chat Drop',
          `• **Status:** ${cfg.chatDropEnabled ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Interval Pesan:** \`${cfg.chatDropInterval || 35} pesan\`\n` +
          `• **Cooldown:** \`${cfg.chatDropCooldownSec || 600} detik\`\n` +
          `• **Target Saluran:** ${chanText}`
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
