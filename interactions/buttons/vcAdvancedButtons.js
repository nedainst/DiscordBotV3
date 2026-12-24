const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { buildVoicePublicBanner } = require('../../utils/tempVoicePanel.js');
const { setUserVoicePref } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: ['vc_btn_bitrate', 'vc_btn_invite', 'vc_btn_save_pref'],

  async execute(interaction) {
    const [baseId, channelId, ownerId] = interaction.customId.split('|');

    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Akses Ditolak',
            `Hanya pemilik room (<@${ownerId}>) yang dapat menggunakan kontrol ini!`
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

    // 1. SIKLUS BITRATE AUDIO (64k -> 96k -> 128k/256k/384k sesuai boost tier server)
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
          content: `🎚️ Kualitas audio diubah ke **${Math.round(nextBitrate / 1000)} kbps** *(Maksimal server: ${Math.round(maxBitrate / 1000)} kbps)*.`,
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {});
    }

    // 2. BUAT LINK UNDANGAN INSTAN KE VOICE ROOM (15 menit)
    if (baseId === 'vc_btn_invite') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const invite = await channel
        .createInvite({
          maxAge: 900, // 15 menit
          maxUses: 10,
          unique: true,
          reason: `Undangan Temp Voice oleh ${interaction.user.tag}`,
        })
        .catch(() => null);

      if (!invite) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Membuat Undangan', 'Bot tidak memiliki izin **Create Instant Invite** di channel ini.')],
        });
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            '🔗 Link Undangan Voice Room Siap!',
            `Bagikan tautan ini ke temanmu agar mereka bisa langsung masuk ke **${channel.name}**:\n\n` +
            `👉 **${invite.url}**\n\n` +
            `*⏳ Berlaku selama 15 menit (maksimal 10 kali pakai).*`
          ),
        ],
      });
    }

    // 3. SIMPAN TEMPLATE FAVORIT USER (Nama, Limit, Bitrate)
    if (baseId === 'vc_btn_save_pref') {
      setUserVoicePref(interaction.guildId, interaction.user.id, {
        name: channel.name,
        userLimit: channel.userLimit || 0,
        bitrate: channel.bitrate || 64000,
      });

      const limitStr = channel.userLimit ? `${channel.userLimit} orang` : 'Bebas (Tanpa Batas)';
      return interaction.reply({
        embeds: [
          BotEmbed.success(
            '💾 Template Voice Pribadi Tersimpan!',
            `Pengaturan room saat ini telah disimpan sebagai template favoritmu:\n` +
            `• **Nama Room:** \`${channel.name}\`\n` +
            `• **Batas User:** \`${limitStr}\`\n` +
            `• **Bitrate:** \`${Math.round((channel.bitrate || 64000) / 1000)} kbps\`\n\n` +
            `_Lain kali kamu masuk ke Hub Join-To-Create, room barumu otomatis memakai pengaturan ini!_`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
