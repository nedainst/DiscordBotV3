const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-starboard')
    .setDescription('Atur papan sorotan pesan populer (Starboard) di server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Aktifkan & atur channel Starboard')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Channel tujuan papan Starboard')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('threshold')
            .setDescription('Minimal jumlah reaksi bintang agar masuk Starboard (default: 3)')
            .setMinValue(1)
            .setMaxValue(50)
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('emoji')
            .setDescription('Emoji reaksi Starboard (default: ⭐)')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('selfstar')
            .setDescription('Izinkan penulis memberi bintang ke pesannya sendiri? (default: false)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('off').setDescription('Nonaktifkan fitur Starboard di server ini')
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('Lihat konfigurasi Starboard saat ini')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'set') {
      const channel = interaction.options.getChannel('channel');
      const threshold = interaction.options.getInteger('threshold') || 3;
      const emoji = (interaction.options.getString('emoji') || '⭐').trim();
      const selfStar = interaction.options.getBoolean('selfstar') ?? false;

      updateServerConfig(guildId, {
        starboardEnabled: true,
        starboardChannel: channel.id,
        starboardThreshold: threshold,
        starboardEmoji: emoji,
        starboardSelfStar: selfStar,
      });

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            '⭐ Starboard Berhasil Diaktifkan',
            `Pesan yang mendapatkan minimal **${threshold}x ${emoji}** akan otomatis ditampilkan di <#${channel.id}>.\n` +
            `• **Self-Star:** ${selfStar ? 'Diizinkan' : 'Tidak diizinkan'}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'off') {
      updateServerConfig(guildId, { starboardEnabled: false });
      return interaction.reply({
        embeds: [BotEmbed.info('Starboard Dinonaktifkan', 'Sistem Starboard telah dimatikan untuk server ini.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const cfg = getServerConfig(guildId);
    return interaction.reply({
      embeds: [
        BotEmbed.info(
          '⭐ Status Konfigurasi Starboard',
          `• **Status:** ${cfg.starboardEnabled ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Channel:** ${cfg.starboardChannel ? `<#${cfg.starboardChannel}>` : '`Belum diatur`'}\n` +
          `• **Ambang Batas:** \`${cfg.starboardThreshold || 3}x\` ${cfg.starboardEmoji || '⭐'}\n` +
          `• **Self-Star:** ${cfg.starboardSelfStar ? 'Diizinkan' : 'Tidak diizinkan'}`
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
