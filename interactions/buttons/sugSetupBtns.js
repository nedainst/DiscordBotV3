const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, MessageFlags } = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildSuggestionDashboard, generateSuggestionPanel } = require('../../utils/suggestionDashboard.js');
const { getGuildChannel, fetchChannelMessage } = require('../../utils/suggestionManager.js');

module.exports = {
  customId: ['sug_cfg_edit_modal', 'sug_cfg_features_modal', 'sug_cfg_deploy', 'sug_cfg_delete'],
  async execute(interaction) {
    const config = getServerConfig(interaction.guildId);

    if (interaction.customId === 'sug_cfg_features_modal') {
      const modal = new ModalBuilder()
        .setCustomId('sug_features_modal')
        .setTitle('⚙️ Pengaturan Fitur Kritik & Saran');

      const threadInput = new TextInputBuilder()
        .setCustomId('txt_sug_auto_thread')
        .setLabel('Auto-Thread Diskusi? (Ya / Tidak)')
        .setStyle(TextInputStyle.Short)
        .setValue(config.suggestionAutoThread !== false ? 'Ya' : 'Tidak')
        .setRequired(true);

      const directInput = new TextInputBuilder()
        .setCustomId('txt_sug_direct_vote')
        .setLabel('Langsung Voting? (Ya=Publik/Tidak=Review)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ya = Lewati Staf | Tidak = Review Staf')
        .setValue(config.suggestionDirectVote ? 'Ya' : 'Tidak')
        .setRequired(true);

      const anonInput = new TextInputBuilder()
        .setCustomId('txt_sug_allow_anon')
        .setLabel('Izinkan Pengusul Anonim? (Ya / Tidak)')
        .setStyle(TextInputStyle.Short)
        .setValue(config.suggestionAllowAnonymous !== false ? 'Ya' : 'Tidak')
        .setRequired(true);

      const notifyInput = new TextInputBuilder()
        .setCustomId('txt_sug_notify_dm')
        .setLabel('Notifikasi DM ke Pengusul? (Ya / Tidak)')
        .setStyle(TextInputStyle.Short)
        .setValue(config.suggestionNotifyAuthor !== false ? 'Ya' : 'Tidak')
        .setRequired(true);

      const thresholdInput = new TextInputBuilder()
        .setCustomId('txt_sug_threshold')
        .setLabel('Batas Upvote Ide Populer (Angka)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(config.suggestionUpvoteThreshold || 5))
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(threadInput),
        new ActionRowBuilder().addComponents(directInput),
        new ActionRowBuilder().addComponents(anonInput),
        new ActionRowBuilder().addComponents(notifyInput),
        new ActionRowBuilder().addComponents(thresholdInput)
      );

      return interaction.showModal(modal);
    }

    if (interaction.customId === 'sug_cfg_edit_modal') {
      const modal = new ModalBuilder()
        .setCustomId('sug_setup_modal')
        .setTitle('Edit Tampilan Kotak Saran');

      const titleInput = new TextInputBuilder()
        .setCustomId('txt_sug_title')
        .setLabel('Judul Panel')
        .setStyle(TextInputStyle.Short)
        .setValue(config.suggestionTitle || '💡 Kotak Saran & Umpan Balik Server')
        .setRequired(false);

      const descInput = new TextInputBuilder()
        .setCustomId('txt_sug_desc')
        .setLabel('Deskripsi Panel')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(config.suggestionDesc || 'Punya ide menarik?\nKlik tombol di bawah untuk mengirim saran!')
        .setRequired(false);

      const footerInput = new TextInputBuilder()
        .setCustomId('txt_sug_footer')
        .setLabel('Teks Footer')
        .setStyle(TextInputStyle.Short)
        .setValue(config.suggestionFooter || 'Suara Anda sangat berharga.')
        .setRequired(false);

      const colorInput = new TextInputBuilder()
        .setCustomId('txt_sug_color')
        .setLabel('Warna Aksen (HEX)')
        .setStyle(TextInputStyle.Short)
        .setValue(config.suggestionColor || '#00FFFF')
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(descInput),
        new ActionRowBuilder().addComponents(footerInput),
        new ActionRowBuilder().addComponents(colorInput)
      );

      return interaction.showModal(modal);
    }

    if (interaction.customId === 'sug_cfg_deploy') {
      const targetChannelId = config.suggestionFormChannel || config.suggestionChannel;
      if (!targetChannelId) {
        return interaction.reply({
          content: '❌ Saluran Panel Formulir belum diatur! Silakan pilih saluran pada menu dropdown di atas.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();
      const channel = await getGuildChannel(interaction.guild, targetChannelId);
      if (!channel) {
        return interaction.followUp({
          content: '❌ Saluran tidak dapat ditemukan atau bot tidak memiliki akses!',
          flags: MessageFlags.Ephemeral,
        });
      }

      const oldMsgId = config.suggestionFormMessageId || config.suggestionMessageId;
      if (oldMsgId) {
        const oldMsg = await fetchChannelMessage(channel, oldMsgId);
        if (oldMsg) await oldMsg.delete().catch(() => {});
      }

      const { embed, components } = generateSuggestionPanel(interaction.guildId, interaction.guild);
      const sent = await channel.send({ embeds: [embed], components });

      updateServerConfig(interaction.guildId, {
        suggestionFormChannel: targetChannelId,
        suggestionFormMessageId: sent.id,
        suggestionMessageId: sent.id,
      });

      const dash = buildSuggestionDashboard(interaction.guildId, interaction.guild);
      const navRow = interaction.message.components.find(
        (row) => row.components[0]?.customId === 'setup_main_menu'
      );
      if (navRow && dash.components.length < 5) {
        dash.components.unshift(navRow);
      }

      await interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }

    if (interaction.customId === 'sug_cfg_delete') {
      await interaction.deferUpdate();
      const targetChannelId = config.suggestionFormChannel || config.suggestionChannel;
      const oldMsgId = config.suggestionFormMessageId || config.suggestionMessageId;

      if (targetChannelId && oldMsgId) {
        const channel = await getGuildChannel(interaction.guild, targetChannelId);
        if (channel) {
          const oldMsg = await fetchChannelMessage(channel, oldMsgId);
          if (oldMsg) await oldMsg.delete().catch(() => {});
        }
      }

      updateServerConfig(interaction.guildId, {
        suggestionFormMessageId: null,
        suggestionMessageId: null,
      });

      const dash = buildSuggestionDashboard(interaction.guildId, interaction.guild);
      const navRow = interaction.message.components.find(
        (row) => row.components[0]?.customId === 'setup_main_menu'
      );
      if (navRow && dash.components.length < 5) {
        dash.components.unshift(navRow);
      }

      await interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }
  },
};
