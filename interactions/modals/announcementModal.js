const { MessageFlags, EmbedBuilder } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { resolveDirectMediaUrl } = require('../../utils/mediaResolver.js');

module.exports = {
  customId: 'ann_flow_modal_submit',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // customId format: ann_flow_modal_submit|<targetChannelId>|<ping>|<color>
    const parts = interaction.customId.split('|');
    const targetChannelId = parts[1] || interaction.channelId;
    let pingRaw = parts[2] || 'none';
    const colorHex = parts[3] || '#5865F2';
    
    const targetChannel = interaction.guild.channels.cache.get(targetChannelId);

    if (!targetChannel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Saluran Tidak Ditemukan', 'Saluran target pengumuman tidak ditemukan atau bot tidak memiliki akses.')],
      });
    }

    const title = interaction.fields.getTextInputValue('ann_title').trim();
    const content = interaction.fields.getTextInputValue('ann_content').trim();
    const imageUrl = interaction.fields.getTextInputValue('ann_image')?.trim() || null;

    let pingContent = '';
    if (pingRaw !== 'none') {
        pingContent = `<@${pingRaw}>`;
        if (interaction.guild.roles.cache.has(pingRaw)) {
            pingContent = `<@&${pingRaw}>`;
        }
    }

    const embed = new EmbedBuilder()
      .setColor(colorHex)
      .setTitle(`📢 ${title}`)
      .setDescription(content)
      .setAuthor({
        name: interaction.guild.name,
        iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined,
      })
      .setFooter({
        text: `Diumumkan oleh ${interaction.user.tag}`,
        iconURL: interaction.user.displayAvatarURL({ dynamic: true }),
      })
      .setTimestamp();

    if (imageUrl) {
      const resolved = await resolveDirectMediaUrl(imageUrl);
      if (resolved) {
        embed.setImage(resolved);
      }
    }

    try {
      const sendOptions = { embeds: [embed] };
      if (pingContent) sendOptions.content = pingContent;

      await targetChannel.send(sendOptions);

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Pengumuman Berhasil Disiarkan!',
            `Pesan pengumuman telah berhasil dipublikasikan di saluran ${targetChannel}.`
          ),
        ],
      });
    } catch (err) {
      console.error('[ANNOUNCEMENT SEND ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error('Gagal Menyiarkan Pengumuman', `Terjadi kesalahan teknis: ${err.message}`),
        ],
      });
    }
  },
};
