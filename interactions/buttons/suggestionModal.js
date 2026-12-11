const {
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { createSuggestion, updateSuggestion, generateSuggestionEmbed } = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'sug_create_modal',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const title = interaction.fields.getTextInputValue('sug_title').trim();
    const description = interaction.fields.getTextInputValue('sug_description').trim();

    // Dapatkan kategori dari customId modal atau text input jika ada
    let category = 'Umum';
    try {
      const catInput = interaction.fields.getTextInputValue('sug_category');
      if (catInput) category = catInput.trim();
    } catch (_) {}

    if (category === 'Umum') {
      const parts = interaction.customId.split('|');
      if (parts[1]) category = parts[1];
    }

    const serverConfig = getServerConfig(interaction.guildId);
    const staffChannelId = serverConfig.suggestionStaffChannel;
    const staffChannel = staffChannelId ? interaction.guild.channels.cache.get(staffChannelId) : null;
    const publicVoteChannelId = serverConfig.suggestionChannel;
    const publicVoteChannel = publicVoteChannelId ? interaction.guild.channels.cache.get(publicVoteChannelId) : null;

    // Skenario 1: Saluran Review Staff Dikonfigurasi (Alur Review Staff Terpadu)
    if (staffChannel) {
      const { generateStaffReviewEmbed, generateStaffReviewButtons } = require('../../utils/suggestionManager.js');

      const sug = createSuggestion({
        guildId: interaction.guildId,
        channelId: publicVoteChannelId || null,
        staffChannelId: staffChannel.id,
        authorId: interaction.user.id,
        authorTag: interaction.user.tag,
        authorAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
        title,
        category,
        description,
        status: 'review',
      });

      const staffEmbed = generateStaffReviewEmbed(sug);
      const staffButtons = generateStaffReviewButtons(sug.id, 'review');

      try {
        const staffMsg = await staffChannel.send({
          embeds: [staffEmbed],
          components: staffButtons,
        });

        updateSuggestion(sug.id, {
          staffMessageId: staffMsg.id,
        });

        return interaction.editReply({
          content: '✅ **Kritik / Saran Berhasil Dikirim!**\nTerima kasih atas masukan Anda. Usulan Anda telah diteruskan ke tim Staff untuk ditinjau.',
        });
      } catch (err) {
        console.error('[SUGGESTION STAFF SEND ERROR]', err);
        return interaction.editReply({
          content: `❌ Gagal mengirimkan usulan ke saluran review staff: ${err.message}`,
        });
      }
    }

    // Skenario 2: Tidak ada Staff Channel (Fallback langsung ke Saluran Voting Publik jika ada)
    const targetChannel = publicVoteChannel || interaction.guild.channels.cache.get(interaction.channelId);
    if (!targetChannel) {
      return interaction.editReply({
        content: '❌ Saluran saran tidak ditemukan atau bot tidak memiliki akses ke saluran tersebut.',
      });
    }

    const sug = createSuggestion({
      guildId: interaction.guildId,
      channelId: targetChannel.id,
      authorId: interaction.user.id,
      authorTag: interaction.user.tag,
      authorAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
      title,
      category,
      description,
      status: 'voting',
    });

    const embed = generateSuggestionEmbed(sug);
    const { generateSuggestionButtons } = require('../../utils/suggestionManager.js');
    const components = generateSuggestionButtons(sug.id, 'voting', 0, 0);

    try {
      const msg = await targetChannel.send({
        embeds: [embed],
        components,
      });

      updateSuggestion(sug.id, { messageId: msg.id });

      return interaction.editReply({
        content: `✅ Ide / Saran Anda berhasil dikirimkan ke saluran ${targetChannel}! Terima kasih atas kontribusinya.`,
      });
    } catch (err) {
      console.error('[SUGGESTION SEND ERROR]', err);
      return interaction.editReply({
        content: `❌ Gagal mengirimkan saran: ${err.message}`,
      });
    }
  },
};
