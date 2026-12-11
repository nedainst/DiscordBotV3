const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const {
  buildAntiNukeDashboard,
  triggerEmergencyPanicLockdown,
  disableEmergencyPanicLockdown,
} = require('../../utils/antinukeManager.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('antinuke')
    .setDescription('Pusat Pertahanan Siber Anti-Nuke, Karantina Otomatis & Emergency Panic Shield')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('Tampilkan Dashboard Kontrol Pertahanan Anti-Nuke & Emergency Panic Shield')
    )
    .addSubcommand((sub) =>
      sub
        .setName('panic')
        .setDescription('Kunci seluruh channel darurat seketika atau pulihkan keadaan normal')
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Pilih tindakan darurat')
            .setRequired(true)
            .addChoices(
              { name: '🚨 Kunci Server Sekarang (Lockdown)', value: 'on' },
              { name: '🟢 Buka Kembali & Normalkan Server (Unlock)', value: 'off' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('whitelist')
        .setDescription('Kelola akun/bot tepercaya yang kebal dari deteksi anti-nuke')
        .addStringOption((opt) =>
          opt
            .setName('tindakan')
            .setDescription('Tambah, hapus, atau lihat daftar whitelist')
            .setRequired(true)
            .addChoices(
              { name: '➕ Tambah ke Whitelist', value: 'add' },
              { name: '➖ Hapus dari Whitelist', value: 'remove' },
              { name: '📋 Lihat Daftar Whitelist', value: 'list' }
            )
        )
        .addUserOption((opt) =>
          opt.setName('target').setDescription('Pengguna atau bot yang ingin dikelola').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('settings')
        .setDescription('Konfigurasi jenis hukuman, auto-panic, dan notifikasi DM owner')
        .addStringOption((opt) =>
          opt
            .setName('hukuman')
            .setDescription('Tindakan otomatis terhadap pelaku nuking')
            .setRequired(false)
            .addChoices(
              { name: '🛡️ Karantina Role + Timeout 24 Jam (Default)', value: 'quarantine' },
              { name: '🔨 Ban Permanen Langsung', value: 'ban' },
              { name: '👢 Kick Langsung dari Server', value: 'kick' }
            )
        )
        .addBooleanOption((opt) =>
          opt
            .setName('auto_panic')
            .setDescription('Otomatis bekukan server saat serangan nuking terdeteksi')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('dm_owner')
            .setDescription('Kirim pesan peringatan darurat langsung ke DM Server Owner')
            .setRequired(false)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand() || 'panel';

    // 1. Subcommand: PANEL UTAMA
    if (sub === 'panel') {
      const dashboard = buildAntiNukeDashboard(interaction.guildId, interaction.guild);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Subcommand: PANIC MODE
    if (sub === 'panic') {
      const mode = interaction.options.getString('mode');

      if (mode === 'on') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const result = await triggerEmergencyPanicLockdown(
          interaction.guild,
          interaction.user,
          `Pemicu Manual oleh ${interaction.user.tag}`
        );

        return interaction.editReply({
          embeds: [
            BotEmbed.card(
              {
                title: '🚨 EMERGENCY PANIC LOCKDOWN DIAKTIFKAN!',
                description:
                  `Seluruh saluran obrolan teks dan voice di server **${interaction.guild.name}** telah **DIBEKUKAN** secara massal.\n\n` +
                  `• **Total Saluran Terkunci:** \`${result.lockedCount} Saluran\`\n` +
                  `• **Izin Dicabut:** Izin \`SendMessages\` & \`Connect\` milik \`@everyone\` dinonaktifkan.\n` +
                  `• **Pemicu:** ${interaction.user} (\`${interaction.user.tag}\`)\n\n` +
                  `👉 *Untuk memulihkan keadaan setelah situasi kondusif, jalankan \`/antinuke panic mode:off\` atau klik tombol hijau pada dashboard.*`,
                color: '#DC2626',
                footer: 'Sistem Pertahanan Darurat Siber Server',
              },
              interaction.guild
            ),
          ],
        });
      } else {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const result = await disableEmergencyPanicLockdown(interaction.guild, interaction.user);

        return interaction.editReply({
          embeds: [
            BotEmbed.card(
              {
                title: '🟢 EMERGENCY PANIC LOCKDOWN DINONAKTIFKAN',
                description:
                  `Mode panik telah dinonaktifkan oleh ${interaction.user}. Seluruh izin saluran obrolan telah dipulihkan ke kondisi normal.\n\n` +
                  `• **Total Saluran Dipulihkan:** \`${result.restoredCount} Saluran\`\n` +
                  `• **Status Server:** \`Normal / Tidak Terkunci\` ✅`,
                color: '#10B981',
                footer: 'Sistem Pertahanan Darurat Siber Server',
              },
              interaction.guild
            ),
          ],
        });
      }
    }

    // 3. Subcommand: WHITELIST
    if (sub === 'whitelist') {
      const action = interaction.options.getString('tindakan');
      const targetUser = interaction.options.getUser('target');
      const currentConfig = getServerConfig(interaction.guildId);
      const whitelist = [...(currentConfig.antiNukeWhitelist || [])];

      if (action === 'list') {
        const listText = whitelist.length > 0
          ? whitelist.map((id, index) => `${index + 1}. <@${id}> (\`${id}\`)`).join('\n')
          : '_Belum ada akun/bot yang ditambahkan ke whitelist._';

        return interaction.reply({
          embeds: [
            BotEmbed.card(
              {
                title: '🛡️ Daftar Whitelist Kebal Anti-Nuke',
                description:
                  `Akun-akun di bawah ini memiliki hak kekebalan penuh dari sistem pencegahan Anti-Nuke otomatis:\n\n` +
                  `👑 **Server Owner:** <@${interaction.guild.ownerId}> (Kebal Mutlak)\n` +
                  `🤖 **Sentinel Bot:** <@${interaction.client.user.id}> (Kebal Mutlak)\n\n` +
                  `**Daftar Pengguna / Bot Tambahan:**\n${listText}`,
                color: '#38BDF8',
              },
              interaction.guild
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!targetUser) {
        return interaction.reply({
          embeds: [BotEmbed.error('Target Diperlukan', 'Harap sebutkan target pengguna atau bot yang ingin dikelola!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'add') {
        if (whitelist.includes(targetUser.id)) {
          return interaction.reply({
            embeds: [BotEmbed.warning('Sudah Terdaftar', `${targetUser} sudah ada di dalam daftar whitelist kebal Anti-Nuke!`)],
            flags: MessageFlags.Ephemeral,
          });
        }

        whitelist.push(targetUser.id);
        updateServerConfig(interaction.guildId, { antiNukeWhitelist: whitelist });

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              'Whitelist Berhasil Ditambahkan',
              `${targetUser} (\`${targetUser.tag}\`) sekarang kebal dari sistem pencegahan Anti-Nuke.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      } else if (action === 'remove') {
        if (!whitelist.includes(targetUser.id)) {
          return interaction.reply({
            embeds: [BotEmbed.error('Tidak Ditemukan', `${targetUser} tidak terdaftar di daftar whitelist.`)],
            flags: MessageFlags.Ephemeral,
          });
        }

        const filtered = whitelist.filter((id) => id !== targetUser.id);
        updateServerConfig(interaction.guildId, { antiNukeWhitelist: filtered });

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              'Whitelist Dihapus',
              `${targetUser} telah dicabut dari status kebal Anti-Nuke.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // 4. Subcommand: SETTINGS
    if (sub === 'settings') {
      const punishment = interaction.options.getString('hukuman');
      const autoPanic = interaction.options.getBoolean('auto_panic');
      const dmOwner = interaction.options.getBoolean('dm_owner');

      const updates = {};
      if (punishment) updates.antiNukePunishment = punishment;
      if (autoPanic !== null) updates.antiNukeAutoPanic = autoPanic;
      if (dmOwner !== null) updates.antiNukeDmOwner = dmOwner;

      let cfg = getServerConfig(interaction.guildId);
      if (Object.keys(updates).length > 0) {
        cfg = updateServerConfig(interaction.guildId, updates);
      }

      return interaction.reply({
        embeds: [
          BotEmbed.card(
            {
              title: '⚙️ Konfigurasi Anti-Nuke Diperbarui',
              description: 'Pengaturan operasional pertahanan siber bot berhasil disesuaikan:',
              color: '#10B981',
              fields: [
                {
                  name: '⚡ Tindakan Hukuman',
                  value: `\`${(cfg.antiNukePunishment || 'quarantine').toUpperCase()}\``,
                  inline: true,
                },
                {
                  name: '🚨 Auto-Panic Lockdown',
                  value: cfg.antiNukeAutoPanic !== false ? '🟢 Aktif' : '🔴 Nonaktif',
                  inline: true,
                },
                {
                  name: '📩 Notifikasi DM Owner',
                  value: cfg.antiNukeDmOwner !== false ? '🟢 Aktif' : '🔴 Nonaktif',
                  inline: true,
                },
              ],
            },
            interaction.guild
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
