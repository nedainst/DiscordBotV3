const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const { buildServerInfoPayload } = require('../../utils/serverInfoBuilder.js');
const { buildUserInfoPayload } = require('../../utils/userInfoBuilder.js');
const { buildBotInfoPayload } = require('../../utils/botInfoBuilder.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const botConfig = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('info')
    .setDescription('Pusat Informasi Server, Member, Profil Avatar, Bot & Latensi')
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Informasi & Profil Server (Mode Member & Admin)')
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
    )
    // 1. SERVER
    .addSubcommand((sub) =>
      sub
        .setName('server')
        .setDescription('Menampilkan informasi lengkap server, statistik anggota, saluran, dan keamanan')
        .addBooleanOption((opt) => opt.setName('rahasia').setDescription('Kirimkan pesan hanya kepada Anda (Ephemeral)').setRequired(false))
    )
    // 2. USER
    .addSubcommand((sub) =>
      sub
        .setName('user')
        .setDescription('Menampilkan informasi profil, lencana, peran, dan riwayat pengguna')
        .addUserOption((opt) => opt.setName('target').setDescription('Pilih pengguna yang ingin diperiksa (opsional)').setRequired(false))
        .addBooleanOption((opt) => opt.setName('rahasia').setDescription('Kirimkan pesan hanya kepada Anda (Ephemeral)').setRequired(false))
    )
    // 3. BOT
    .addSubcommand((sub) =>
      sub
        .setName('bot')
        .setDescription('Menampilkan statistik performa, spesifikasi host, latensi, dan status bot')
        .addBooleanOption((opt) => opt.setName('rahasia').setDescription('Kirimkan statistik hanya kepada Anda (Ephemeral)').setRequired(false))
    )
    // 4. AVATAR
    .addSubcommand((sub) =>
      sub
        .setName('avatar')
        .setDescription('Melihat dan mengunduh foto profil avatar atau banner pengguna')
        .addUserOption((opt) => opt.setName('target').setDescription('Pengguna yang ingin dilihat avatarnya (default: diri sendiri)').setRequired(false))
    )
    // 5. PING
    .addSubcommand((sub) =>
      sub
        .setName('ping')
        .setDescription('Cek latensi roundtrip dan websocket Discord API')
    ),

  async execute(interaction, client) {
    const subcommand = interaction.options.getSubcommand();

    // ==========================================
    // 0. SUBCOMMAND: MENU (NAVIGASI TERPADU)
    // ==========================================
    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const { buildInfoNavigation } = require('../../utils/featureNavigation.js');
      const nav = buildInfoNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 1. SUBCOMMAND: SERVER
    // ==========================================
    if (subcommand === 'server') {
      if (!interaction.guild) {
        return interaction.reply({
          content: '❌ Perintah ini hanya dapat dijalankan di dalam server.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const isEphemeral = interaction.options.getBoolean('rahasia') || false;
      await interaction.deferReply({
        flags: isEphemeral ? MessageFlags.Ephemeral : undefined,
      });

      try {
        const payload = await buildServerInfoPayload(interaction.guild, interaction.user);
        await interaction.editReply(payload);
      } catch (error) {
        console.error('[SERVERINFO ERROR]', error);
        await interaction.editReply({
          content: '❌ Terjadi kesalahan saat memuat data server. Silakan coba sesaat lagi.',
        });
      }
      return;
    }

    // ==========================================
    // 2. SUBCOMMAND: USER
    // ==========================================
    if (subcommand === 'user') {
      const isEphemeral = interaction.options.getBoolean('rahasia') || false;
      await interaction.deferReply({
        flags: isEphemeral ? MessageFlags.Ephemeral : undefined,
      });

      try {
        const targetUser = interaction.options.getUser('target') || interaction.user;
        const payload = await buildUserInfoPayload(interaction.guild, targetUser, interaction.user);
        await interaction.editReply(payload);
      } catch (error) {
        console.error('[USERINFO ERROR]', error);
        await interaction.editReply({
          content: '❌ Terjadi kesalahan saat mengumpulkan data profil pengguna. Silakan coba sesaat lagi.',
        });
      }
      return;
    }

    // ==========================================
    // 3. SUBCOMMAND: BOT
    // ==========================================
    if (subcommand === 'bot') {
      const isEphemeral = interaction.options.getBoolean('rahasia') || false;
      await interaction.deferReply({
        flags: isEphemeral ? MessageFlags.Ephemeral : undefined,
      });

      try {
        const payload = await buildBotInfoPayload(client, interaction);
        await interaction.editReply(payload);
      } catch (error) {
        console.error('[BOTINFO ERROR]', error);
        await interaction.editReply({
          content: '❌ Terjadi kesalahan saat memuat metrik bot. Silakan coba sesaat lagi.',
        });
      }
      return;
    }

    // ==========================================
    // 4. SUBCOMMAND: AVATAR
    // ==========================================
    if (subcommand === 'avatar') {
      await interaction.deferReply();

      const targetUser = interaction.options.getUser('target') || interaction.user;
      const member = interaction.guild ? (interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null))) : null;

      const fetchedUser = await targetUser.fetch().catch(() => targetUser);
      const userAvatarUrl = fetchedUser.displayAvatarURL({ dynamic: true, size: 4096 });
      const memberAvatarUrl = member?.avatarURL({ dynamic: true, size: 4096 });
      const bannerUrl = fetchedUser.bannerURL({ dynamic: true, size: 4096 });

      const embed = new EmbedBuilder()
        .setColor(member?.displayHexColor || botConfig.colors.primary)
        .setTitle(`🖼️ Avatar Pengguna: ${fetchedUser.displayName || fetchedUser.username}`)
        .setDescription(
          `• **Username:** \`${fetchedUser.tag}\`\n` +
          `• **ID:** \`${fetchedUser.id}\`\n` +
          (memberAvatarUrl ? `• *Pengguna ini memiliki avatar khusus di server ini.*\n` : '') +
          (bannerUrl ? `• *Banner profil ditemukan!*\n` : '')
        )
        .setImage(memberAvatarUrl || userAvatarUrl)
        .setFooter({
          text: `Diminta oleh ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL({ dynamic: true }),
        })
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('Unduh PNG')
          .setStyle(ButtonStyle.Link)
          .setURL(fetchedUser.displayAvatarURL({ extension: 'png', size: 4096 })),
        new ButtonBuilder()
          .setLabel('Unduh JPG')
          .setStyle(ButtonStyle.Link)
          .setURL(fetchedUser.displayAvatarURL({ extension: 'jpg', size: 4096 })),
        new ButtonBuilder()
          .setLabel('Unduh WEBP')
          .setStyle(ButtonStyle.Link)
          .setURL(fetchedUser.displayAvatarURL({ extension: 'webp', size: 4096 }))
      );

      if (bannerUrl) {
        row.addComponents(
          new ButtonBuilder()
            .setLabel('Lihat Banner')
            .setStyle(ButtonStyle.Link)
            .setURL(bannerUrl)
        );
      }

      return interaction.editReply({
        embeds: [embed],
        components: [row],
      });
    }

    // ==========================================
    // 5. SUBCOMMAND: PING
    // ==========================================
    if (subcommand === 'ping') {
      await interaction.reply({
        embeds: [BotEmbed.info('🏓 Pong!', 'Mengukur latensi bot...')],
      });
      const sent = await interaction.fetchReply();

      const roundtripLatency = sent.createdTimestamp - interaction.createdTimestamp;
      const websocketLatency = client.ws.ping;

      return interaction.editReply({
        embeds: [
          BotEmbed.info(
            '🏓 Pong! Status Latensi',
            `📡 **WebSocket Latency:** \`${websocketLatency}ms\`\n⚡ **Roundtrip Latency:** \`${roundtripLatency}ms\``
          ),
        ],
      });
    }
  },
};
