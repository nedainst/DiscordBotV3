const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Simpan ke DM')
    .setType(ApplicationCommandType.Message),

  async execute(interaction) {
    try {
      const msg = interaction.targetMessage;

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setAuthor({
          name: `${msg.author.tag} (${msg.author.id})`,
          iconURL: msg.author.displayAvatarURL({ dynamic: true }),
        })
        .setTitle(`🔖 Catatan Pesan Tersimpan dari #${interaction.channel.name}`)
        .setDescription(msg.content || '*[Pesan ini tidak memiliki teks, hanya lampiran atau embed]*')
        .addFields(
          {
            name: '📍 Sumber Saluran',
            value: `<#${interaction.channelId}> (${interaction.guild.name})`,
            inline: true,
          },
          {
            name: '🕒 Waktu Pengiriman',
            value: `<t:${Math.floor(msg.createdTimestamp / 1000)}:R>`,
            inline: true,
          }
        )
        .setFooter({
          text: `Disimpan oleh ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL({ dynamic: true }),
        })
        .setTimestamp(msg.createdAt);

      // Tangani lampiran gambar/file jika ada
      const firstImage = msg.attachments.find((att) =>
        att.contentType?.startsWith('image/')
      );
      if (firstImage) {
        embed.setImage(firstImage.url);
      }

      if (msg.attachments.size > (firstImage ? 1 : 0)) {
        const fileList = msg.attachments
          .map((att, idx) => `[${idx + 1}. ${att.name || 'File'}](${att.url})`)
          .join('\n');
        embed.addFields({
          name: `📎 Lampiran File (${msg.attachments.size})`,
          value: fileList.length > 1024 ? `${fileList.substring(0, 1020)}...` : fileList,
        });
      }

      const buttonRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('Loncat ke Pesan Asli')
          .setStyle(ButtonStyle.Link)
          .setURL(msg.url)
          .setEmoji('🔗')
      );

      // Coba kirimkan ke DM pengguna
      try {
        await interaction.user.send({
          embeds: [embed],
          components: [buttonRow],
        });

        await interaction.reply({
          embeds: [
            BotEmbed.success(
              'Pesan Tersimpan',
              `Pesan dari **${msg.author.tag}** berhasil disimpan dan dikirimkan ke pesan langsung (DM) Anda! 📬`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      } catch (dmErr) {
        console.warn('[BOOKMARK DM BLOCKED]', dmErr.message);
        await interaction.reply({
          embeds: [
            BotEmbed.warning(
              'Gagal Mengirim ke DM',
              'Tidak dapat mengirimkan salinan pesan ke DM Anda. Silakan buka pengaturan privasi server Anda lalu aktifkan **"Direct Messages"** dari member server.'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }
    } catch (error) {
      console.error('[BOOKMARK CONTEXT MENU ERROR]', error);
      await interaction.reply({
        content: '❌ Terjadi kesalahan saat memproses bookmark pesan.',
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
