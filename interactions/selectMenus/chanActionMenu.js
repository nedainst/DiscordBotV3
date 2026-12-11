const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  PermissionFlagsBits,
  ChannelType,
} = require('discord.js');
const {
  buildChannelDashboard,
  buildCategoryDashboard,
} = require('../../utils/channelDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: ['chan_action_menu', 'chan_slow_menu', 'chan_cat_menu', 'cat_action_menu', 'chan_flow_select_type'],

  async execute(interaction) {
    // 1. Validasi Keamanan Eksekutor
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: '⛔ **Akses Ditolak:** Anda tidak memiliki izin **Manage Channels** atau **Administrator** untuk mengelola menu ini!',
        ephemeral: true,
      });
    }

    const botMember = interaction.guild.members.me;
    if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({
        content: '🚫 **Bot Kekurangan Izin:** Bot membutuhkan izin Discord **Manage Channels**!',
        ephemeral: true,
      });
    }

    const [actionType, targetId] = interaction.customId.split('|');
    const targetChannel = interaction.guild.channels.cache.get(targetId);

    if (!targetChannel) {
      return interaction.reply({
        content: '⚠️ Saluran atau kategori tidak ditemukan atau telah dihapus.',
        ephemeral: true,
      });
    }

    const sendLog = (title, reason, fields = []) => {
      try {
        const dbConfig = getServerConfig(interaction.guildId);
        if (dbConfig.logChannel) {
          const logChan = interaction.guild.channels.cache.get(dbConfig.logChannel);
          if (logChan) {
            logChan.send({
              embeds: [
                BotEmbed.modLog(title, interaction.user, targetChannel, reason, fields, interaction.guild),
              ],
            }).catch(() => {});
          }
        }
      } catch (err) {
        console.error('[AUDIT LOG ERROR]', err);
      }
    };

    // ==========================================
    // 2. DROPDOWN AKSI KATEGORI (cat_action_menu)
    // ==========================================
    if (actionType === 'cat_action_menu') {
      const selected = interaction.values[0];
      const childChannels = interaction.guild.channels.cache.filter((c) => c.parentId === targetChannel.id);

      if (selected === 'bulk_lock') {
        try {
          await targetChannel.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { SendMessages: false, AddReactions: false },
            { reason: `Bulk Lock Kategori oleh ${interaction.user.tag}` }
          );

          let count = 0;
          for (const [, child] of childChannels) {
            if (child.isTextBased()) {
              await child.permissionOverwrites.edit(
                interaction.guild.roles.everyone,
                { SendMessages: false, AddReactions: false }
              ).catch(() => {});
              count++;
            }
          }

          sendLog('CATEGORY BULK LOCK', `Kunci massal kategori [${targetChannel.name}]`, [
            { name: 'Kategori', value: `📂 **${targetChannel.name}**`, inline: true },
            { name: 'Saluran Terdampak', value: `${count} saluran dikunci`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.reply({ content: `❌ Gagal mengunci kategori: ${err.message}`, ephemeral: true });
        }
      }

      if (selected === 'bulk_unlock') {
        try {
          await targetChannel.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { SendMessages: null, AddReactions: null },
            { reason: `Bulk Unlock Kategori oleh ${interaction.user.tag}` }
          );

          let count = 0;
          for (const [, child] of childChannels) {
            if (child.isTextBased()) {
              await child.permissionOverwrites.edit(
                interaction.guild.roles.everyone,
                { SendMessages: null, AddReactions: null }
              ).catch(() => {});
              count++;
            }
          }

          sendLog('CATEGORY BULK UNLOCK', `Buka kunci massal kategori [${targetChannel.name}]`, [
            { name: 'Kategori', value: `📂 **${targetChannel.name}**`, inline: true },
            { name: 'Saluran Terdampak', value: `${count} saluran dibuka`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.reply({ content: `❌ Gagal membuka kunci kategori: ${err.message}`, ephemeral: true });
        }
      }

      if (selected === 'bulk_hide') {
        try {
          await targetChannel.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { ViewChannel: false },
            { reason: `Bulk Hide Kategori oleh ${interaction.user.tag}` }
          );

          for (const [, child] of childChannels) {
            await child.permissionOverwrites.edit(
              interaction.guild.roles.everyone,
              { ViewChannel: false }
            ).catch(() => {});
          }

          sendLog('CATEGORY BULK HIDE', `Menyembunyikan kategori [${targetChannel.name}]`, [
            { name: 'Kategori', value: `📂 **${targetChannel.name}**`, inline: true },
            { name: 'Saluran Terdampak', value: `${childChannels.size} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.reply({ content: `❌ Gagal menyembunyikan kategori: ${err.message}`, ephemeral: true });
        }
      }

      if (selected === 'bulk_unhide') {
        try {
          await targetChannel.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { ViewChannel: null },
            { reason: `Bulk Unhide Kategori oleh ${interaction.user.tag}` }
          );

          for (const [, child] of childChannels) {
            await child.permissionOverwrites.edit(
              interaction.guild.roles.everyone,
              { ViewChannel: null }
            ).catch(() => {});
          }

          sendLog('CATEGORY BULK UNHIDE', `Memunculkan kategori [${targetChannel.name}]`, [
            { name: 'Kategori', value: `📂 **${targetChannel.name}**`, inline: true },
            { name: 'Saluran Terdampak', value: `${childChannels.size} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.reply({ content: `❌ Gagal memunculkan kategori: ${err.message}`, ephemeral: true });
        }
      }

      if (selected === 'bulk_sync') {
        try {
          let count = 0;
          for (const [, child] of childChannels) {
            await child.lockPermissions().catch(() => {});
            count++;
          }

          sendLog('CATEGORY BULK SYNC', `Sinkronisasi izin seluruh saluran pada kategori [${targetChannel.name}]`, [
            { name: 'Kategori', value: `📂 **${targetChannel.name}**`, inline: true },
            { name: 'Saluran Tersinkron', value: `${count} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.reply({ content: `❌ Gagal menyinkronkan saluran: ${err.message}`, ephemeral: true });
        }
      }

      if (selected === 'create_child_channel') {
        const typeSelect = new StringSelectMenuBuilder()
          .setCustomId(`chan_flow_select_type|${targetChannel.id}`)
          .setPlaceholder('Pilih Tipe Saluran Baru...')
          .addOptions(
            new StringSelectMenuOptionBuilder().setLabel('Text Channel').setValue('0').setEmoji('💬'),
            new StringSelectMenuOptionBuilder().setLabel('Voice Channel').setValue('2').setEmoji('🔊'),
            new StringSelectMenuOptionBuilder().setLabel('Announcement').setValue('5').setEmoji('📢'),
            new StringSelectMenuOptionBuilder().setLabel('Forum').setValue('15').setEmoji('📋')
          );

        return interaction.reply({
          embeds: [BotEmbed.info(`➕ Buat Saluran di [${targetChannel.name.substring(0, 20)}]`, 'Pilih tipe saluran yang ingin Anda buat.')],
          components: [new ActionRowBuilder().addComponents(typeSelect)],
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // ==========================================
    // 2.5 FLOW TIPE SALURAN BARU (chan_flow_select_type)
    // ==========================================
    if (actionType === 'chan_flow_select_type') {
      const selectedType = interaction.values[0];
      
      const modal = new ModalBuilder()
        .setCustomId(`chan_modal_create|${targetId}|${selectedType}`)
        .setTitle(`➕ Konfigurasi Saluran`);

      const nameInput = new TextInputBuilder()
        .setCustomId('chan_input_new_name')
        .setLabel('Nama Saluran Baru')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('contoh: obrolan-santai')
        .setMaxLength(100)
        .setRequired(true);

      const topicInput = new TextInputBuilder()
        .setCustomId('chan_input_new_topic')
        .setLabel('Topik Saluran (Opsional)')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(nameInput),
        new ActionRowBuilder().addComponents(topicInput)
      );

      return interaction.showModal(modal);
    }

    // ==========================================
    // 3. MENU AKSI SALURAN (chan_action_menu)
    // ==========================================
    if (actionType === 'chan_action_menu') {
      const selected = interaction.values[0];

      if (selected === 'open_slowmode') {
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'slowmode');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      }

      if (selected === 'open_category') {
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'category');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      }

      if (selected === 'open_nuke') {
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'nuke_confirm');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      }

      if (selected === 'archive_channel') {
        try {
          await targetChannel.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { SendMessages: false, AddReactions: false },
            { reason: `Diarsipkan oleh ${interaction.user.tag}` }
          );

          let newName = targetChannel.name;
          if (!newName.startsWith('archived-')) {
            newName = `archived-${newName}`;
            await targetChannel.setName(newName, `Arsip saluran oleh ${interaction.user.tag}`).catch(() => {});
          }

          sendLog('CHANNEL ARCHIVED', `Saluran diubah ke mode arsip Read-Only`, [
            { name: 'Saluran', value: `${targetChannel}`, inline: true },
          ]);

          const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.reply({ content: `❌ Gagal mengarsipkan saluran: ${err.message}`, ephemeral: true });
        }
      }

      if (selected === 'sync_permissions') {
        if (!targetChannel.parent) {
          return interaction.reply({ content: '⚠️ Saluran ini tidak memiliki kategori induk untuk disinkronkan.', ephemeral: true });
        }

        try {
          await targetChannel.lockPermissions();

          sendLog('SYNC CHANNEL PERMISSIONS', `Sinkronisasi izin saluran dengan kategori [${targetChannel.parent.name}]`, [
            { name: 'Saluran', value: `${targetChannel}`, inline: true },
          ]);

          const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.reply({ content: `❌ Gagal menyinkronkan izin saluran: ${err.message}`, ephemeral: true });
        }
      }

      if (selected === 'clone_channel') {
        try {
          const cloned = await targetChannel.clone({
            name: `${targetChannel.name}-copy`,
            reason: `Duplikasi saluran oleh ${interaction.user.tag} via Action Menu`,
          });

          sendLog('CLONE CHANNEL', `Menduplikasi saluran dari #${targetChannel.name}`, [
            { name: 'Saluran Asal', value: `#${targetChannel.name} (\`${targetChannel.id}\`)`, inline: true },
            { name: 'Saluran Baru', value: `${cloned} (\`${cloned.id}\`)`, inline: true },
          ]);

          const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, cloned, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.reply({ content: `❌ Gagal menduplikasi saluran: ${err.message}`, ephemeral: true });
        }
      }
    }

    // ==========================================
    // 4. PEMILIHAN SLOWMODE (chan_slow_menu)
    // ==========================================
    if (actionType === 'chan_slow_menu') {
      const seconds = parseInt(interaction.values[0], 10);
      try {
        await targetChannel.setRateLimitPerUser(
          seconds,
          `Diubah oleh ${interaction.user.tag} via Channel Panel`
        );

        sendLog('SET SLOWMODE', `Slowmode diatur ke ${seconds === 0 ? 'Nonaktif' : `${seconds} detik`}`, [
          { name: 'Saluran', value: `${targetChannel}`, inline: true },
          { name: 'Durasi Jeda', value: `${seconds === 0 ? 'Mati (0s)' : `${seconds}s per pesan`}`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal mengatur slowmode: ${err.message}`, ephemeral: true });
      }
    }

    // ==========================================
    // 5. PEMILIHAN KATEGORI INDUK (chan_cat_menu)
    // ==========================================
    if (actionType === 'chan_cat_menu') {
      const selectedCatId = interaction.values[0];

      try {
        if (selectedCatId === 'none') {
          await targetChannel.setParent(null, {
            lockPermissions: false,
            reason: `Dilepas dari kategori oleh ${interaction.user.tag}`,
          });

          sendLog('MOVE CHANNEL TO ROOT', 'Saluran dipindahkan ke tingkat Root (tanpa kategori)', [
            { name: 'Saluran', value: `${targetChannel}`, inline: true },
          ]);
        } else {
          const parentCat = interaction.guild.channels.cache.get(selectedCatId);
          await targetChannel.setParent(selectedCatId, {
            lockPermissions: false,
            reason: `Dipindahkan ke kategori [${parentCat ? parentCat.name : selectedCatId}] oleh ${interaction.user.tag}`,
          });

          sendLog('MOVE CHANNEL CATEGORY', `Saluran dipindahkan ke kategori [${parentCat ? parentCat.name : selectedCatId}]`, [
            { name: 'Saluran', value: `${targetChannel}`, inline: true },
            { name: 'Kategori Tujuan', value: `📁 **${parentCat ? parentCat.name : selectedCatId}**`, inline: true },
          ]);
        }

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal memindahkan kategori: ${err.message}`, ephemeral: true });
      }
    }
  },
};
