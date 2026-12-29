const { MessageFlags, PermissionFlagsBits, OverwriteType } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { buildVoicePublicBanner } = require('../../utils/tempVoicePanel.js');
const { setUserVoicePref } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: ['vc_btn_bitrate', 'vc_btn_invite', 'vc_btn_save_pref', 'vc_btn_unblock_all'],

  async execute(interaction) {
    const [baseId, channelId, ownerId] = interaction.customId.split('|');

    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Akses Ditolak',
            `Hanya pemilik room (<@${ownerId}>) yang dapat menggunakan kontrol ini.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel =
      interaction.guild?.channels?.cache?.get(channelId) ||
      (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.reply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice room ini sudah tidak ada atau telah dihapus.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. Siklus Bitrate Audio
    if (baseId === 'vc_btn_bitrate') {
      await interaction.deferUpdate().catch(() => {});

      const maxBitrate = interaction.guild.maximumBitrate || 96000;
      const steps = [64000, 96000, 128000, 256000, 384000].filter((b) => b <= maxBitrate);
      if (steps.length === 0) steps.push(64000);

      const current = channel.bitrate || 64000;
      const currentIdx = steps.findIndex((b) => b >= current);
      const nextBitrate = steps[(currentIdx + 1) % steps.length];

      await channel.setBitrate(nextBitrate).catch(() => {});
      const updated = buildVoicePublicBanner(channel, ownerId);
      await interaction.editReply(updated).catch(() => {});

      return interaction
        .followUp({
          content: `Kualitas audio diubah ke **${Math.round(nextBitrate / 1000)} kbps** (maksimal server: ${Math.round(maxBitrate / 1000)} kbps).`,
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {});
    }

    // 2. Buat Link Undangan Instan (15 menit)
    if (baseId === 'vc_btn_invite') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const invite = await channel
        .createInvite({
          maxAge: 900,
          maxUses: 10,
          unique: true,
          reason: `Undangan Temp Voice oleh ${interaction.user.tag}`,
        })
        .catch(() => null);

      if (!invite) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Membuat Undangan', 'Bot membutuhkan izin **Create Instant Invite** di saluran ini.')],
        });
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Tautan Undangan Siap',
            `Bagikan tautan berikut agar teman Anda langsung masuk ke **${channel.name}**:\n\n` +
            `${invite.url}\n\n` +
            `*Berlaku 15 menit (maksimal 10 penggunaan).*`
          ),
        ],
      });
    }

    // 3. Simpan Template Favorit User
    if (baseId === 'vc_btn_save_pref') {
      setUserVoicePref(interaction.guildId, interaction.user.id, {
        name: channel.name,
        userLimit: channel.userLimit || 0,
        bitrate: channel.bitrate || 64000,
      });

      const limitStr = channel.userLimit ? `${channel.userLimit} orang` : 'Tanpa batas';
      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Template Voice Tersimpan',
            `Pengaturan berikut akan otomatis diterapkan saat Anda membuat room baru:\n` +
            `**Nama:** \`${channel.name}\`\n` +
            `**Batas User:** \`${limitStr}\`\n` +
            `**Bitrate:** \`${Math.round((channel.bitrate || 64000) / 1000)} kbps\``
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 4. Buka Semua Blokir Anggota di Room Ini
    if (baseId === 'vc_btn_unblock_all') {
      await interaction.deferUpdate().catch(() => {});

      let unblocked = 0;
      for (const ow of channel.permissionOverwrites.cache.values()) {
        if (ow.type !== OverwriteType.Member) continue;
        if (ow.id === ownerId || ow.id === interaction.guild.members.me?.id) continue;
        if (ow.deny.has(PermissionFlagsBits.Connect)) {
          await channel.permissionOverwrites.delete(ow.id, `Buka blokir massal oleh ${interaction.user.tag}`).catch(() => {});
          unblocked++;
        }
      }

      const updated = buildVoicePublicBanner(channel, ownerId);
      await interaction.editReply(updated).catch(() => {});

      return interaction
        .followUp({
          content: unblocked > 0 ? `${unblocked} anggota yang diblokir telah dibuka kembali aksesnya.` : 'Tidak ada anggota yang diblokir di room ini.',
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {});
    }
  },
};
