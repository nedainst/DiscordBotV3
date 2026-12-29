const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildSuggestionDashboard, generateSuggestionPanel } = require('../../utils/suggestionDashboard.js');
const { getGuildChannel, fetchChannelMessage } = require('../../utils/suggestionManager.js');

function preserveNavRow(interaction, dash) {
  const navRow = interaction.message?.components?.find(
    (row) => row.components[0]?.customId === 'setup_main_menu'
  );
  if (navRow && dash.components.length < 5) {
    dash.components.unshift(navRow);
  }
  return dash;
}

module.exports = {
  customId: [
    'sug_cfg_toggle_thread',
    'sug_cfg_toggle_flow',
    'sug_cfg_toggle_anon',
    'sug_cfg_toggle_dm',
    'sug_cfg_toggle_sticky',
    'sug_cfg_autosetup',
    'sug_cfg_edit_modal',
    'sug_cfg_features_modal',
    'sug_cfg_deploy',
    'sug_cfg_delete',
  ],

  async execute(interaction) {
    const config = getServerConfig(interaction.guildId);
    const id = interaction.customId;

    // 1-Click Instant Toggles (zero typing!)
    if (id === 'sug_cfg_toggle_thread') {
      updateServerConfig(interaction.guildId, { suggestionAutoThread: config.suggestionAutoThread === false });
      const dash = preserveNavRow(interaction, buildSuggestionDashboard(interaction.guildId, interaction.guild));
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (id === 'sug_cfg_toggle_flow') {
      updateServerConfig(interaction.guildId, { suggestionDirectVote: !config.suggestionDirectVote });
      const dash = preserveNavRow(interaction, buildSuggestionDashboard(interaction.guildId, interaction.guild));
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (id === 'sug_cfg_toggle_anon') {
      updateServerConfig(interaction.guildId, { suggestionAllowAnonymous: config.suggestionAllowAnonymous === false });
      const dash = preserveNavRow(interaction, buildSuggestionDashboard(interaction.guildId, interaction.guild));
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (id === 'sug_cfg_toggle_dm') {
      updateServerConfig(interaction.guildId, { suggestionNotifyAuthor: config.suggestionNotifyAuthor === false });
      const dash = preserveNavRow(interaction, buildSuggestionDashboard(interaction.guildId, interaction.guild));
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (id === 'sug_cfg_toggle_sticky') {
      updateServerConfig(interaction.guildId, { suggestionStickyPanel: config.suggestionStickyPanel === false });
      const dash = preserveNavRow(interaction, buildSuggestionDashboard(interaction.guildId, interaction.guild));
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    // 1-Click Auto-Setup (Creates #kotak-saran, #voting-saran & private #review-saran-staf + deploys Panel 3.0)
    if (id === 'sug_cfg_autosetup') {
      await interaction.deferUpdate();
      const guild = interaction.guild;

      try {
        const findOrCreate = async (existingId, name, isPrivate = false) => {
          if (existingId) {
            const found = await getGuildChannel(guild, existingId);
            if (found) return found;
          }
          const byName = guild.channels.cache.find((c) => c.type === ChannelType.GuildText && c.name === name);
          if (byName) return byName;

          const overwrites = isPrivate
            ? [
                { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
                { id: guild.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks] },
              ]
            : [
                { id: guild.id, allow: [PermissionFlagsBits.ViewChannel], deny: [PermissionFlagsBits.SendMessages] },
                { id: guild.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.CreatePublicThreads] },
              ];

          return guild.channels.create({
            name,
            type: ChannelType.GuildText,
            permissionOverwrites: overwrites,
            reason: 'Auto-Setup 1-Klik Kritik & Saran 3.0',
          });
        };

        const formChan = await findOrCreate(config.suggestionFormChannel, 'kotak-saran', false);
        const voteChan = await findOrCreate(config.suggestionChannel, 'voting-saran', false);
        const staffChan = await findOrCreate(config.suggestionStaffChannel, 'review-saran-staf', true);

        updateServerConfig(guild.id, {
          suggestionFormChannel: formChan.id,
          suggestionChannel: voteChan.id,
          suggestionStaffChannel: staffChan.id,
          suggestionAutoThread: true,
          suggestionAllowAnonymous: true,
          suggestionNotifyAuthor: true,
          suggestionStickyPanel: true,
        });

        // Deploy panel into #kotak-saran
        const oldMsgId = config.suggestionFormMessageId || config.suggestionMessageId;
        if (oldMsgId) {
          const oldMsg = await fetchChannelMessage(formChan, oldMsgId);
          if (oldMsg) await oldMsg.delete().catch(() => {});
        }
        const { embed, components } = generateSuggestionPanel(guild.id, guild);
        const sent = await formChan.send({ embeds: [embed], components });
        updateServerConfig(guild.id, {
          suggestionFormMessageId: sent.id,
          suggestionMessageId: sent.id,
        });

        const dash = preserveNavRow(interaction, buildSuggestionDashboard(guild.id, guild));
        await interaction.editReply({ embeds: [dash.embed], components: dash.components });
        return interaction
          .followUp({
            content:
              `✅ **Auto-Setup Kritik & Saran 3.0 Selesai!**\n` +
              `• Panel Form: <#${formChan.id}>\n` +
              `• Saluran Voting: <#${voteChan.id}>\n` +
              `• Saluran Review Staf (Privat): <#${staffChan.id}>`,
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => {});
      } catch (err) {
        return interaction
          .followUp({
            content: `❌ Auto-Setup gagal (pastikan bot memiliki izin **Manage Channels**): ${err.message}`,
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => {});
      }
    }

    // Batas Populer & Cooldown Modal (2 numeric fields only!)
    if (id === 'sug_cfg_features_modal') {
      const modal = new ModalBuilder()
        .setCustomId('sug_features_modal')
        .setTitle('⏱️ Batas Populer & Cooldown Saran');

      const thresholdInput = new TextInputBuilder()
        .setCustomId('txt_sug_threshold')
        .setLabel('Batas Upvote Ide Populer (1-500)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(config.suggestionUpvoteThreshold || 5))
        .setRequired(true)
        .setMaxLength(3);

      const cooldownInput = new TextInputBuilder()
        .setCustomId('txt_sug_cooldown')
        .setLabel('Cooldown Kirim Saran (detik, 5-3600)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(config.suggestionCooldownSec || 30))
        .setRequired(true)
        .setMaxLength(4);

      modal.addComponents(
        new ActionRowBuilder().addComponents(thresholdInput),
        new ActionRowBuilder().addComponents(cooldownInput)
      );

      return interaction.showModal(modal);
    }

    if (id === 'sug_cfg_edit_modal') {
      const modal = new ModalBuilder()
        .setCustomId('sug_setup_modal')
        .setTitle('🎨 Edit Tampilan Kotak Saran');

      const titleInput = new TextInputBuilder()
        .setCustomId('txt_sug_title')
        .setLabel('Judul Panel')
        .setStyle(TextInputStyle.Short)
        .setValue(config.suggestionTitle || '💡 Kotak Kritik, Saran & Roadmap Server 3.0')
        .setRequired(false);

      const descInput = new TextInputBuilder()
        .setCustomId('txt_sug_desc')
        .setLabel('Deskripsi Panel')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(config.suggestionDesc || 'Punya ide menarik? Pilih kategori di bawah untuk membuka Studio Saran!')
        .setRequired(false);

      const footerInput = new TextInputBuilder()
        .setCustomId('txt_sug_footer')
        .setLabel('Teks Footer')
        .setStyle(TextInputStyle.Short)
        .setValue(config.suggestionFooter || 'Suara Anda sangat berharga bagi kemajuan komunitas.')
        .setRequired(false);

      const colorInput = new TextInputBuilder()
        .setCustomId('txt_sug_color')
        .setLabel('Warna Aksen (HEX)')
        .setStyle(TextInputStyle.Short)
        .setValue(config.suggestionColor || '#6366F1')
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(descInput),
        new ActionRowBuilder().addComponents(footerInput),
        new ActionRowBuilder().addComponents(colorInput)
      );

      return interaction.showModal(modal);
    }

    if (id === 'sug_cfg_deploy') {
      const targetChannelId = config.suggestionFormChannel || config.suggestionChannel;
      if (!targetChannelId) {
        return interaction.reply({
          content: '❌ Saluran Panel Formulir belum diatur! Pilih saluran di dropdown atau klik **Auto-Setup 1-Klik**.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();
      const channel = await getGuildChannel(interaction.guild, targetChannelId);
      if (!channel) {
        return interaction.followUp({
          content: '❌ Saluran tidak ditemukan atau bot tidak memiliki akses!',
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

      const dash = preserveNavRow(interaction, buildSuggestionDashboard(interaction.guildId, interaction.guild));
      return interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }

    if (id === 'sug_cfg_delete') {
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

      const dash = preserveNavRow(interaction, buildSuggestionDashboard(interaction.guildId, interaction.guild));
      return interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }
  },
};
