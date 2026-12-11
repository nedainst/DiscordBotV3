const { MessageFlags } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { updateVoiceControlPanel } = require('../../utils/tempVoicePanel.js');
const { tempVoiceChannels } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: 'vc_modal_kick',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const [, channelId, ownerId] = interaction.customId.split('|');

    // Ambil user ID yang dipilih dari UserSelectMenu di dalam Modal
    let targetUserId = null;
    try {
      const selectedUsers = interaction.fields.getSelectedUsers('user_select');
      if (selectedUsers && selectedUsers.size > 0) {
        targetUserId = selectedUsers.first().id;
      }
    } catch (e) {
      // Fallback pembacaan manual jika ada perbedaan versi
    }

    if (!targetUserId) {
      try {
        const fieldData = interaction.fields.getField('user_select');
        if (fieldData && fieldData.values && fieldData.values.length > 0) {
          targetUserId = fieldData.values[0];
        }
      } catch (e) {}
    }

    const reason = interaction.fields.getTextInputValue('reason_input')?.trim() || 'Dikeluarkan oleh pemilik room.';

    if (!targetUserId) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Member Tidak Dipilih', 'Silakan pilih salah satu member dari dropdown user.')],
      });
    }

    // Validasi: tidak boleh mengeluarkan diri sendiri
    if (targetUserId === interaction.user.id) {
      return interaction.editReply({
        embeds: [BotEmbed.warning('Aksi Tidak Valid', 'Anda tidak dapat mengeluarkan diri Anda sendiri dari voice room!')],
      });
    }

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));
    if (!channel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada atau telah dihapus.')],
      });
    }

    // Ambil member dari channel voice
    const targetMember = channel.members.get(targetUserId);

    if (!targetMember) {
      const targetUserObj = await interaction.client.users.fetch(targetUserId).catch(() => null);
      const nameStr = targetUserObj ? `@${targetUserObj.tag}` : `<@${targetUserId}>`;

      return interaction.editReply({
        embeds: [
          BotEmbed.warning(
            'Member Tidak Ada di Room',
            `Member ${nameStr} sedang tidak berada di dalam voice room ini.`
          ),
        ],
      });
    }

    try {
      // Putuskan koneksi voice member yang dipilih
      await targetMember.voice.disconnect(reason);

      // Perbarui panel kontrol secara visual di chat voice
      const vcData = tempVoiceChannels.get(channelId);
      await updateVoiceControlPanel(channel, ownerId, vcData?.panelMessageId);

      // Kirim notifikasi pengumuman di chat voice
      await channel.send({
        embeds: [
          BotEmbed.warning(
            '🚫 Member Dikeluarkan',
            `Member ${targetMember} (\`${targetMember.user.tag}\`) telah dikeluarkan dari voice room oleh pemilik room.\n` +
            `**Alasan:** ${reason}`
          ),
        ],
      }).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Member Berhasil Dikeluarkan',
            `Berhasil memutuskan koneksi **${targetMember.displayName}** (\`${targetMember.user.tag}\`) dari voice room Anda.\n` +
            `**Alasan:** ${reason}`
          ),
        ],
      });
    } catch (err) {
      console.error('[VC KICK MODAL ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Gagal Mengeluarkan Member',
            'Bot tidak memiliki izin yang cukup (Move Members) untuk memutuskan koneksi member tersebut.'
          ),
        ],
      });
    }
  },
};
