const { MessageFlags, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getGiveaway, addParticipant } = require('../../utils/giveawayManager.js');

module.exports = {
  customId: 'btn_giveaway_enter',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const messageId = parts[1] || interaction.message.id;

    const giveaway = getGiveaway(messageId);
    if (!giveaway) {
      return interaction.reply({
        content: '⚠️ Data giveaway tidak ditemukan atau sudah dihapus.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (giveaway.ended) {
      return interaction.reply({
        content: '🔒 Giveaway ini sudah berakhir!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (giveaway.requiredRoleId) {
      const member = interaction.member || await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
      if (!member || !member.roles.cache.has(giveaway.requiredRoleId)) {
        return interaction.reply({
          content: `⚠️ Anda tidak memenuhi syarat! Giveaway ini hanya untuk member dengan role <@&${giveaway.requiredRoleId}>.`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    const res = addParticipant(messageId, interaction.user.id);
    if (!res.success) {
      return interaction.reply({
        content: '⚠️ Giveaway sudah selesai.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Perbarui jumlah peserta pada embed pesan secara langsung
    try {
      const msg = interaction.message;
      const oldEmbed = msg.embeds[0];
      if (oldEmbed) {
        const embed = EmbedBuilder.from(oldEmbed);
        const endsTimestamp = Math.floor(giveaway.endsAt / 1000);

        embed.setDescription(
          `Klik tombol **🎉 Ikuti Giveaway** di bawah untuk berpartisipasi!\n\n` +
          `• **Diselenggarakan oleh:** <@${giveaway.hostId}>\n` +
          `• **Berakhir:** <t:${endsTimestamp}:R> (<t:${endsTimestamp}:f>)\n` +
          `• **Pemenang:** **${giveaway.winnersCount} Pemenang**\n` +
          `• **Peserta:** **${res.count} Peserta**` +
          (giveaway.requiredRoleId ? `\n• **Syarat Role:** <@&${giveaway.requiredRoleId}> (Wajib punya role ini)` : '') +
          (giveaway.notes ? `\n\n> 📋 **Catatan / Syarat:**\n> ${giveaway.notes}` : '')
        );

        const updatedRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`btn_giveaway_enter|${messageId}`)
            .setLabel('Ikuti Giveaway')
            .setStyle(ButtonStyle.Success)
            .setEmoji('🎉'),
          new ButtonBuilder()
            .setCustomId(`btn_giveaway_list|${messageId}`)
            .setLabel(`Daftar Peserta (${res.count})`)
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('👥')
        );

        return interaction.update({ embeds: [embed], components: [updatedRow] });
      } else {
        return interaction.deferUpdate();
      }
    } catch (err) {
      console.warn('[UPDATE GIVEAWAY MSG WARN]', err.message);
      return interaction.deferUpdate().catch(() => {});
    }
  },
};
