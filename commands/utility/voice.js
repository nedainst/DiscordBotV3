const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
  ChannelType,
} = require('discord.js');
const {
  tempVoiceChannels,
  saveTempVoiceChannels,
} = require('../../utils/tempVoiceManager.js');
const {
  renderVoiceControlPayload,
  updateVoiceControlBanner,
  syncOwnerDmPanel,
  deleteOldOwnerDmPanel,
} = require('../../utils/tempVoicePanel.js');
const { tempVoiceBridge } = require('../../utils/tempVoiceBridge.js');
const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  moduleName: 'voice',
  data: new SlashCommandBuilder()
    .setName('voice')
    .setDescription('Kelola pengaturan voice chat pribadi (kunci, batasi, rename, klaim, permit, transfer)')
    // 1. LOCK
    .addSubcommand((sub) =>
      sub
        .setName('lock')
        .setDescription('Kunci voice room agar tidak dapat dimasuki oleh member lain')
    )
    // 2. UNLOCK
    .addSubcommand((sub) =>
      sub
        .setName('unlock')
        .setDescription('Buka kunci voice room agar dapat dimasuki oleh seluruh member')
    )
    // 3. LIMIT
    .addSubcommand((sub) =>
      sub
        .setName('limit')
        .setDescription('Atur batas maksimal member di dalam voice room')
        .addIntegerOption((opt) =>
          opt
            .setName('jumlah')
            .setDescription('Jumlah kapasitas (0 untuk tanpa batas, maks 99)')
            .setRequired(true)
            .setMinValue(0)
            .setMaxValue(99)
        )
    )
    // 4. RENAME
    .addSubcommand((sub) =>
      sub
        .setName('rename')
        .setDescription('Ubah nama voice room Anda')
        .addStringOption((opt) =>
          opt
            .setName('nama')
            .setDescription('Nama baru voice room')
            .setRequired(true)
            .setMaxLength(100)
        )
    )
    // 5. CLAIM
    .addSubcommand((sub) =>
      sub
        .setName('claim')
        .setDescription('Klaim kepemilikan voice room jika pemilik lama telah keluar')
    )
    // 6. PERMIT
    .addSubcommand((sub) =>
      sub
        .setName('permit')
        .setDescription('Izinkan member tertentu masuk meskipun room terkunci')
        .addUserOption((opt) =>
          opt
            .setName('target')
            .setDescription('Member yang ingin diizinkan masuk')
            .setRequired(true)
        )
    )
    // 7. REJECT
    .addSubcommand((sub) =>
      sub
        .setName('reject')
        .setDescription('Keluarkan dan larang member tertentu masuk ke voice room')
        .addUserOption((opt) =>
          opt
            .setName('target')
            .setDescription('Member yang ingin ditolak/dikeluarkan')
            .setRequired(true)
        )
    )
    // 8. TRANSFER
    .addSubcommand((sub) =>
      sub
        .setName('transfer')
        .setDescription('Pindahkan kepemilikan voice room ke member lain di dalam room')
        .addUserOption((opt) =>
          opt
            .setName('target')
            .setDescription('Member di dalam room yang akan dijadikan pemilik baru')
            .setRequired(true)
        )
    )
    // 9. INFO
    .addSubcommand((sub) =>
      sub
        .setName('info')
        .setDescription('Lihat status dan pengaturan voice room Anda saat ini')
    )
    // 10. PANEL
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('Tampilkan panel Control Deck interaktif untuk voice room Anda')
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();
    const voiceChannel = interaction.member?.voice?.channel;

    if (!voiceChannel) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Tidak Terhubung ke Voice',
            'Anda harus berada di dalam saluran voice chat untuk menggunakan perintah ini!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const channelId = voiceChannel.id;
    const roomData = tempVoiceChannels.get(channelId);
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);

    // Verifikasi kepemilikan room untuk aksi yang membutuhkan hak owner
    const isOwner = roomData?.ownerId === interaction.user.id || isAdmin;

    // --- 1. LOCK ---
    if (subcommand === 'lock') {
      if (!isOwner) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik room atau Administrator yang dapat mengunci room!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const everyoneRole = interaction.guild.roles.everyone;
      await voiceChannel.permissionOverwrites.edit(everyoneRole, {
        Connect: false,
      });
      await tempVoiceBridge.updateRoom(channelId, { isLocked: true }).catch(() => {});
      updateVoiceControlBanner(voiceChannel, roomData?.ownerId || interaction.user.id, roomData?.bannerMessageId).catch(() => {});

      const rendered = await messageRenderer.render(interaction.guildId, 'VOICE_ROOM_LOCKED', {
        guild: interaction.guild,
        channel: voiceChannel,
        voiceChannel: voiceChannel.name,
        user: interaction.user,
        userId: interaction.user.id,
      });

      return interaction.editReply(rendered);
    }

    // --- 2. UNLOCK ---
    if (subcommand === 'unlock') {
      if (!isOwner) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik room atau Administrator yang dapat membuka room!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const everyoneRole = interaction.guild.roles.everyone;
      await voiceChannel.permissionOverwrites.edit(everyoneRole, {
        Connect: null,
      });
      await tempVoiceBridge.updateRoom(channelId, { isLocked: false }).catch(() => {});
      updateVoiceControlBanner(voiceChannel, roomData?.ownerId || interaction.user.id, roomData?.bannerMessageId).catch(() => {});

      const rendered = await messageRenderer.render(interaction.guildId, 'VOICE_ROOM_UNLOCKED', {
        guild: interaction.guild,
        channel: voiceChannel,
        voiceChannel: voiceChannel.name,
        user: interaction.user,
        userId: interaction.user.id,
      });

      return interaction.editReply(rendered);
    }

    // --- 3. LIMIT ---
    if (subcommand === 'limit') {
      if (!isOwner) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik room atau Administrator yang dapat mengubah batas user!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const limit = interaction.options.getInteger('jumlah');
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await voiceChannel.setUserLimit(limit);
      await tempVoiceBridge.updateRoom(channelId, { userLimit: limit }).catch(() => {});
      updateVoiceControlBanner(voiceChannel, roomData?.ownerId || interaction.user.id, roomData?.bannerMessageId).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Batas User Diperbarui',
            `Kapasitas voice room telah diatur menjadi: **${limit === 0 ? 'Tanpa Batas (Bebas)' : `${limit} Pengguna`}**.`
          ),
        ],
      });
    }

    // --- 4. RENAME ---
    if (subcommand === 'rename') {
      if (!isOwner) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik room atau Administrator yang dapat mengganti nama room!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const newName = interaction.options.getString('nama').trim();
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await voiceChannel.setName(newName);
      updateVoiceControlBanner(voiceChannel, roomData?.ownerId || interaction.user.id, roomData?.bannerMessageId).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Nama Room Diperbarui',
            `Nama voice room berhasil diubah menjadi: \`${newName}\`.`
          ),
        ],
      });
    }

    // --- 5. CLAIM ---
    if (subcommand === 'claim') {
      const currentOwnerId = roomData?.ownerId;

      if (interaction.user.id === currentOwnerId) {
        return interaction.reply({
          embeds: [BotEmbed.info('Sudah Menjadi Pemilik', 'Anda sudah merupakan pemilik sah dari voice room ini.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const isCurrentOwnerInRoom = currentOwnerId && voiceChannel.members.has(currentOwnerId);
      if (isCurrentOwnerInRoom) {
        return interaction.reply({
          embeds: [
            BotEmbed.warning(
              'Klaim Ditolak',
              `Pemilik room saat ini (<@${currentOwnerId}>) masih berada di dalam voice room. Klaim hanya dapat dilakukan jika pemilik lama telah keluar.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      // Berikan hak penuh ke pemilik baru & hapus izin khusus pemilik lama
      await Promise.all([
        voiceChannel.permissionOverwrites.edit(interaction.member, {
          ManageChannels: true,
          MoveMembers: true,
          PrioritySpeaker: true,
          Connect: true,
          Speak: true,
        }),
        currentOwnerId ? voiceChannel.permissionOverwrites.delete(currentOwnerId).catch(() => {}) : Promise.resolve(),
      ]);

      if (roomData?.dmMessageId) {
        deleteOldOwnerDmPanel(interaction.client, currentOwnerId, roomData.dmMessageId).catch(() => {});
      }

      const newDmMessageId = await syncOwnerDmPanel(interaction.client, interaction.user.id, voiceChannel);

      tempVoiceChannels.set(channelId, {
        ...(roomData || { guildId: interaction.guildId, createdAt: Date.now() }),
        ownerId: interaction.user.id,
        dmMessageId: newDmMessageId,
      });
      saveTempVoiceChannels();
      await tempVoiceBridge.registerRoom({
        guildId: interaction.guildId,
        channelId,
        ownerId: interaction.user.id,
      }).catch(() => {});

      const renderedClaim = await messageRenderer.render(interaction.guildId, 'VOICE_ROOM_CLAIMED', {
        guild: interaction.guild,
        channel: voiceChannel,
        voiceChannel: voiceChannel.name,
        newOwner: interaction.user,
        oldOwner: currentOwnerId ? `<@${currentOwnerId}>` : 'None',
      });

      // Siarkan ke chat room & segarkan Control Deck
      updateVoiceControlBanner(voiceChannel, interaction.user.id, roomData?.bannerMessageId).catch(() => {});
      voiceChannel.send(renderedClaim).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Klaim Berhasil',
            'Anda kini menjadi pemilik voice room ini. Control Deck di chat voice sudah diperbarui.'
          ),
        ],
      });
    }

    // --- 6. PERMIT ---
    if (subcommand === 'permit') {
      if (!isOwner) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik room atau Administrator yang dapat memberikan izin!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const target = interaction.options.getUser('target');
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await voiceChannel.permissionOverwrites.edit(target.id, {
        Connect: true,
        ViewChannel: true,
      });
      updateVoiceControlBanner(voiceChannel, roomData?.ownerId || interaction.user.id, roomData?.bannerMessageId).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Izin Diberikan',
            `Member <@${target.id}> kini diizinkan masuk ke voice room ini meskipun room dalam keadaan terkunci.`
          ),
        ],
      });
    }

    // --- 7. REJECT ---
    if (subcommand === 'reject') {
      if (!isOwner) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik room atau Administrator yang dapat mengeluarkan member!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const target = interaction.options.getUser('target');
      if (target.id === interaction.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Operasi Tidak Valid', 'Anda tidak dapat memblokir diri Anda sendiri!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await voiceChannel.permissionOverwrites.edit(target.id, {
        Connect: false,
      });

      // Putuskan koneksi target jika saat ini sedang ada di dalam room
      const targetMember = voiceChannel.members.get(target.id);
      if (targetMember?.voice) {
        await targetMember.voice.disconnect('Dikeluarkan oleh pemilik voice room.').catch(() => {});
      }
      updateVoiceControlBanner(voiceChannel, roomData?.ownerId || interaction.user.id, roomData?.bannerMessageId).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Akses Ditolak',
            `Member <@${target.id}> telah dikeluarkan dan diblokir dari voice room ini.`
          ),
        ],
      });
    }

    // --- 8. TRANSFER ---
    if (subcommand === 'transfer') {
      if (!isOwner) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik room yang dapat mentransfer kepemilikan!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const target = interaction.options.getUser('target');
      if (target.id === interaction.user.id || target.bot) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Target Tidak Valid', 'Pilih member manusia lain yang berada di dalam room!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const targetMember = voiceChannel.members.get(target.id);
      if (!targetMember) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Member Tidak Ditemukan', 'Target transfer harus sedang aktif berada di dalam voice room ini!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      // Berikan hak owner ke target dan cabut hak khusus owner lama
      await Promise.all([
        voiceChannel.permissionOverwrites.edit(target.id, {
          ManageChannels: true,
          MoveMembers: true,
          PrioritySpeaker: true,
          Connect: true,
          Speak: true,
        }),
        voiceChannel.permissionOverwrites.delete(interaction.user.id).catch(() => {}),
      ]);

      if (roomData?.dmMessageId) {
        deleteOldOwnerDmPanel(interaction.client, interaction.user.id, roomData.dmMessageId).catch(() => {});
      }

      const newDmMsgId = await syncOwnerDmPanel(interaction.client, target.id, voiceChannel);

      tempVoiceChannels.set(channelId, {
        ...(roomData || { guildId: interaction.guildId, createdAt: Date.now() }),
        ownerId: target.id,
        dmMessageId: newDmMsgId,
      });
      saveTempVoiceChannels();
      await tempVoiceBridge.registerRoom({
        guildId: interaction.guildId,
        channelId,
        ownerId: target.id,
      }).catch(() => {});

      const renderedClaim = await messageRenderer.render(interaction.guildId, 'VOICE_ROOM_CLAIMED', {
        guild: interaction.guild,
        channel: voiceChannel,
        voiceChannel: voiceChannel.name,
        newOwner: target,
        oldOwner: interaction.user,
      });

      updateVoiceControlBanner(voiceChannel, target.id, roomData?.bannerMessageId).catch(() => {});
      voiceChannel.send(renderedClaim).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Transfer Kepemilikan Sukses',
            `Kepemilikan voice room ini telah berhasil dialihkan kepada <@${target.id}>.`
          ),
        ],
      });
    }

    // --- 9. INFO ---
    if (subcommand === 'info') {
      const everyoneRole = interaction.guild.roles.everyone;
      const everyoneOverwrite = voiceChannel.permissionOverwrites.cache.get(everyoneRole.id);
      const isLocked = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.Connect) : false;
      const isHidden = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.ViewChannel) : false;
      const userLimit = voiceChannel.userLimit || 0;
      const limitText = userLimit === 0 ? 'Bebas (Tanpa Batas)' : `${userLimit} Pengguna`;
      const bitrateKbps = Math.round((voiceChannel.bitrate || 64000) / 1000);
      const activeMembers = voiceChannel.members.filter((m) => !m.user.bot).size;
      const currentOwnerId = roomData?.ownerId || 'Tidak Diketahui';

      const embed = new EmbedBuilder()
        .setColor(config.colors?.primary || '#5865F2')
        .setTitle(`🎙️ Informasi Voice Room: ${voiceChannel.name}`)
        .setDescription(
          `Berikut adalah rincian konfigurasi dan status terkini saluran voice chat Anda:\n\n` +
          `• 👑 **Pemilik:** <@${currentOwnerId}>\n` +
          `• 🔊 **Nama Channel:** \`${voiceChannel.name}\` (\`${voiceChannel.id}\`)\n` +
          `• 🔒 **Status Akses:** ${isLocked ? '🔴 **Terkunci**' : '🟢 **Terbuka**'}\n` +
          `• 👁️ **Visibilitas:** ${isHidden ? '🕶️ **Tersembunyi**' : '👁️ **Terlihat**'}\n` +
          `• 👥 **Kapasitas:** \`${limitText}\` *(Aktif: ${activeMembers})*\n` +
          `• ⚡ **Bitrate:** \`${bitrateKbps} kbps\`\n` +
          `• 📂 **Kategori:** ${voiceChannel.parent ? `\`${voiceChannel.parent.name}\`` : 'Tidak Ada'}`
        )
        .setFooter({ text: `${interaction.guild.name} • Voice Utilities` })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // --- 10. PANEL ---
    if (subcommand === 'panel') {
      const ownerId = roomData?.ownerId || interaction.user.id;
      const payload = await renderVoiceControlPayload(voiceChannel, ownerId);
      return interaction.reply({
        ...payload,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
