const {
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ChannelType,
} = require('discord.js');
const {
  buildChannelDashboard,
  buildCategoryDashboard,
  buildChannelOverviewDashboard,
  buildCreateChannelView,
} = require('../../utils/channelDashboard.js');
const { buildMainSetupDashboard } = require('../../utils/mainSetupDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: [
    'chan_lock',
    'chan_unlock',
    'chan_hide',
    'chan_unhide',
    'chan_nsfw',
    'chan_clone',
    'chan_sync',
    'chan_nuke',
    'chan_nuke_confirm',
    'chan_archive',
    'chan_delete',
    'chan_del_confirm',
    'chan_del_cancel',
    'chan_edit_name',
    'chan_edit_topic',
    'chan_edit_voice',
    'chan_vc_disconnect_all',
    'chan_create_btn',
    'cat_create_btn',
    'chan_refresh',
    'chan_back_main',
    'cat_bulk_lock',
    'cat_bulk_unlock',
    'cat_bulk_hide',
    'cat_bulk_unhide',
    'cat_bulk_sync',
    'cat_edit_name',
    'cat_add_child',
    'cat_clone',
    'cat_clone_empty',
    'cat_clone_full',
    'cat_delete',
    'cat_del_keep_children',
    'cat_del_all_children',
    'cat_refresh',
  ],

  async execute(interaction) {
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: 'Anda membutuhkan izin **Manage Channels** atau **Administrator** untuk mengelola saluran.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const botMember = interaction.guild.members.me;
    if (!botMember?.permissions?.has(PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({
        content: 'Bot membutuhkan izin **Manage Channels** untuk menjalankan tindakan ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const [action, targetId] = interaction.customId.split('|');

    const sendLog = (title, reason, fields = []) => {
      try {
        const dbConfig = getServerConfig(interaction.guildId);
        const logChannelId = dbConfig.logChannel || dbConfig.logModChannel;
        if (!logChannelId) return;
        const logChan = interaction.guild.channels.cache.get(logChannelId);
        if (logChan) {
          logChan
            .send({
              embeds: [BotEmbed.modLog(title, interaction.user, `#${title}`, reason, fields, interaction.guild)],
            })
            .catch(() => {});
        }
      } catch (_) {}
    };

    if (action === 'chan_back_main') {
      const mainDashboard = buildMainSetupDashboard(interaction.guildId, interaction.guild, interaction.client);
      return interaction.update({ embeds: [mainDashboard.embed], components: mainDashboard.components });
    }

    if (action === 'chan_create_btn') {
      const view = buildCreateChannelView(interaction.guild, null);
      return interaction.update({ embeds: [view.embed], components: view.components });
    }

    if (action === 'cat_create_btn') {
      const modal = new ModalBuilder()
        .setCustomId('cat_modal_create')
        .setTitle('Buat Kategori Baru');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('cat_input_new_name')
            .setLabel('Nama Kategori')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Contoh: COMMUNITY ZONE')
            .setMinLength(1)
            .setMaxLength(100)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    if (action === 'chan_refresh' && targetId === 'overview') {
      const dashboard = buildChannelOverviewDashboard(interaction.guild);
      return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
    }

    // ==========================================
    // OPERASI KHUSUS KATEGORI
    // ==========================================
    if (action.startsWith('cat_')) {
      const category = interaction.guild.channels.cache.get(targetId);
      if (!category || category.type !== ChannelType.GuildCategory) {
        const overview = buildChannelOverviewDashboard(interaction.guild, 'Kategori tidak ditemukan atau sudah dihapus.');
        return interaction.update({ embeds: [overview.embed], components: overview.components });
      }

      const childChannels = interaction.guild.channels.cache.filter((c) => c.parentId === category.id);

      // A. Bulk Lock Kategori (Teks & Voice)
      if (action === 'cat_bulk_lock') {
        await interaction.deferUpdate();
        try {
          await category.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { SendMessages: false, AddReactions: false, Connect: false },
            { reason: `Bulk Lock Kategori oleh ${interaction.user.tag}` }
          );

          let lockedCount = 0;
          for (const [, child] of childChannels) {
            const perms = child.isVoiceBased()
              ? { Connect: false }
              : { SendMessages: false, AddReactions: false, CreatePublicThreads: false, CreatePrivateThreads: false };
            await child.permissionOverwrites
              .edit(interaction.guild.roles.everyone, perms, { reason: `Bulk Lock Kategori oleh ${interaction.user.tag}` })
              .catch(() => {});
            lockedCount++;
          }

          sendLog('CATEGORY BULK LOCK', `Kunci massal kategori [${category.name}]`, [
            { name: 'Kategori', value: category.name, inline: true },
            { name: 'Saluran Terdampak', value: `${lockedCount} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(
            interaction.guildId,
            interaction.guild,
            category,
            'main',
            `Kategori dan ${lockedCount} saluran di dalamnya berhasil dikunci.`
          );
          return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal mengunci kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      // B. Bulk Unlock Kategori (Teks & Voice)
      if (action === 'cat_bulk_unlock') {
        await interaction.deferUpdate();
        try {
          await category.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { SendMessages: null, AddReactions: null, Connect: null },
            { reason: `Bulk Unlock Kategori oleh ${interaction.user.tag}` }
          );

          let unlockedCount = 0;
          for (const [, child] of childChannels) {
            const perms = child.isVoiceBased()
              ? { Connect: null }
              : { SendMessages: null, AddReactions: null, CreatePublicThreads: null, CreatePrivateThreads: null };
            await child.permissionOverwrites
              .edit(interaction.guild.roles.everyone, perms, { reason: `Bulk Unlock Kategori oleh ${interaction.user.tag}` })
              .catch(() => {});
            unlockedCount++;
          }

          sendLog('CATEGORY BULK UNLOCK', `Buka kunci massal kategori [${category.name}]`, [
            { name: 'Kategori', value: category.name, inline: true },
            { name: 'Saluran Terdampak', value: `${unlockedCount} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(
            interaction.guildId,
            interaction.guild,
            category,
            'main',
            `Kategori dan ${unlockedCount} saluran di dalamnya berhasil dibuka.`
          );
          return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal membuka kunci kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      // C. Bulk Hide Kategori
      if (action === 'cat_bulk_hide') {
        await interaction.deferUpdate();
        try {
          await category.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { ViewChannel: false },
            { reason: `Bulk Hide Kategori oleh ${interaction.user.tag}` }
          );

          for (const [, child] of childChannels) {
            await child.permissionOverwrites
              .edit(interaction.guild.roles.everyone, { ViewChannel: false }, { reason: `Bulk Hide Kategori oleh ${interaction.user.tag}` })
              .catch(() => {});
          }

          sendLog('CATEGORY BULK HIDE', `Menyembunyikan kategori [${category.name}]`, [
            { name: 'Kategori', value: category.name, inline: true },
            { name: 'Saluran', value: `${childChannels.size} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(
            interaction.guildId,
            interaction.guild,
            category,
            'main',
            `Kategori dan ${childChannels.size} saluran disembunyikan dari @everyone.`
          );
          return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal menyembunyikan kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      // D. Bulk Unhide Kategori
      if (action === 'cat_bulk_unhide') {
        await interaction.deferUpdate();
        try {
          await category.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { ViewChannel: null },
            { reason: `Bulk Unhide Kategori oleh ${interaction.user.tag}` }
          );

          for (const [, child] of childChannels) {
            await child.permissionOverwrites
              .edit(interaction.guild.roles.everyone, { ViewChannel: null }, { reason: `Bulk Unhide Kategori oleh ${interaction.user.tag}` })
              .catch(() => {});
          }

          sendLog('CATEGORY BULK UNHIDE', `Memunculkan kategori [${category.name}]`, [
            { name: 'Kategori', value: category.name, inline: true },
            { name: 'Saluran', value: `${childChannels.size} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(
            interaction.guildId,
            interaction.guild,
            category,
            'main',
            `Kategori dan ${childChannels.size} saluran ditampilkan kembali.`
          );
          return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal menampilkan kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      // E. Bulk Sync Izin Saluran Anak
      if (action === 'cat_bulk_sync') {
        await interaction.deferUpdate();
        try {
          let syncedCount = 0;
          for (const [, child] of childChannels) {
            await child.lockPermissions().catch(() => {});
            syncedCount++;
          }

          sendLog('CATEGORY BULK SYNC', `Sinkronisasi izin kategori [${category.name}]`, [
            { name: 'Kategori', value: category.name, inline: true },
            { name: 'Saluran Tersinkron', value: `${syncedCount} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(
            interaction.guildId,
            interaction.guild,
            category,
            'main',
            `${syncedCount} saluran berhasil disinkronkan dengan izin kategori.`
          );
          return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal menyinkronkan saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      // F. Rename Kategori
      if (action === 'cat_edit_name') {
        const modal = new ModalBuilder()
          .setCustomId(`cat_modal_name|${category.id}`)
          .setTitle('Ubah Nama Kategori');

        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('cat_input_name')
              .setLabel('Nama Baru Kategori')
              .setStyle(TextInputStyle.Short)
              .setValue(category.name.slice(0, 100))
              .setMaxLength(100)
              .setRequired(true)
          )
        );
        return interaction.showModal(modal);
      }

      // G. Tambah Saluran di Bawah Kategori Ini (In-Place)
      if (action === 'cat_add_child') {
        const view = buildCreateChannelView(interaction.guild, category);
        return interaction.update({ embeds: [view.embed], components: view.components });
      }

      // H. Dialog Kloning Kategori
      if (action === 'cat_clone') {
        const cloneView = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'clone_confirm');
        return interaction.update({ embeds: [cloneView.embed], components: cloneView.components });
      }

      // I. Kloning Kategori Kosong
      if (action === 'cat_clone_empty') {
        await interaction.deferUpdate();
        try {
          const clonedCat = await interaction.guild.channels.create({
            name: `${category.name}-copy`.slice(0, 100),
            type: ChannelType.GuildCategory,
            permissionOverwrites: category.permissionOverwrites.cache.map((o) => ({
              id: o.id,
              allow: o.allow,
              deny: o.deny,
              type: o.type,
            })),
            reason: `Kloning kategori kosong oleh ${interaction.user.tag}`,
          });

          sendLog('CLONE CATEGORY', `Kloning kategori kosong [${category.name}]`, [
            { name: 'Asal', value: category.name, inline: true },
            { name: 'Baru', value: clonedCat.name, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(
            interaction.guildId,
            interaction.guild,
            clonedCat,
            'main',
            `Kategori baru "${clonedCat.name}" berhasil diduplikasi.`
          );
          return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal menduplikasi kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      // J. Kloning Kategori Lengkap
      if (action === 'cat_clone_full') {
        await interaction.deferUpdate();
        try {
          const clonedCat = await interaction.guild.channels.create({
            name: `${category.name}-copy`.slice(0, 100),
            type: ChannelType.GuildCategory,
            permissionOverwrites: category.permissionOverwrites.cache.map((o) => ({
              id: o.id,
              allow: o.allow,
              deny: o.deny,
              type: o.type,
            })),
            reason: `Kloning kategori lengkap oleh ${interaction.user.tag}`,
          });

          let clonedChildrenCount = 0;
          for (const [, child] of childChannels) {
            await child
              .clone({
                name: child.name,
                parent: clonedCat.id,
                reason: `Kloning saluran ke kategori [${clonedCat.name}]`,
              })
              .catch(() => {});
            clonedChildrenCount++;
          }

          sendLog('CLONE CATEGORY FULL', `Kloning kategori [${category.name}] beserta ${clonedChildrenCount} saluran`, [
            { name: 'Asal', value: category.name, inline: true },
            { name: 'Baru', value: clonedCat.name, inline: true },
            { name: 'Saluran', value: `${clonedChildrenCount}`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(
            interaction.guildId,
            interaction.guild,
            clonedCat,
            'main',
            `Kategori dan ${clonedChildrenCount} saluran berhasil diduplikasi.`
          );
          return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal menduplikasi kategori lengkap: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      // K. Dialog Hapus Kategori
      if (action === 'cat_delete') {
        const deleteView = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'delete_confirm');
        return interaction.update({ embeds: [deleteView.embed], components: deleteView.components });
      }

      // L. Hapus Kategori Saja (Simpan Saluran ke Root)
      if (action === 'cat_del_keep_children') {
        const catName = category.name;
        await interaction.deferUpdate();
        try {
          for (const [, child] of childChannels) {
            await child.setParent(null, { lockPermissions: false }).catch(() => {});
          }
          await category.delete(`Dihapus oleh ${interaction.user.tag} (saluran dipertahankan)`);

          sendLog('DELETE CATEGORY', `Kategori [${catName}] dihapus, ${childChannels.size} saluran dipindah ke Root`);

          const overview = buildChannelOverviewDashboard(
            interaction.guild,
            `Kategori "${catName}" dihapus. ${childChannels.size} saluran dipindahkan aman ke Root.`
          );
          return interaction.editReply({ embeds: [overview.embed], components: overview.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal menghapus kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      // M. Hapus Kategori + Semua Saluran
      if (action === 'cat_del_all_children') {
        const catName = category.name;
        await interaction.deferUpdate();
        try {
          let deletedCount = 0;
          for (const [, child] of childChannels) {
            await child.delete(`Pembersihan kategori [${catName}] oleh ${interaction.user.tag}`).catch(() => {});
            deletedCount++;
          }
          await category.delete(`Dihapus oleh ${interaction.user.tag}`);

          sendLog('DELETE CATEGORY ALL', `Kategori [${catName}] beserta ${deletedCount} saluran dihapus`);

          const overview = buildChannelOverviewDashboard(
            interaction.guild,
            `Kategori "${catName}" beserta ${deletedCount} saluran berhasil dihapus.`
          );
          return interaction.editReply({ embeds: [overview.embed], components: overview.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal menghapus kategori & saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      // N. Refresh Kategori
      if (action === 'cat_refresh') {
        const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      }
    }

    // ==========================================
    // OPERASI SALURAN STANDAR (TEXT / VOICE)
    // ==========================================
    const targetChannel = interaction.guild.channels.cache.get(targetId);
    if (!targetChannel) {
      const overview = buildChannelOverviewDashboard(interaction.guild, 'Saluran tidak ditemukan atau sudah dihapus.');
      return interaction.update({ embeds: [overview.embed], components: overview.components });
    }

    if (action === 'chan_del_cancel' || action === 'chan_refresh') {
      const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
      return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
    }

    if (action === 'chan_lock') {
      try {
        const isVoice = targetChannel.isVoiceBased();
        const perms = isVoice
          ? { Connect: false }
          : { SendMessages: false, AddReactions: false, CreatePublicThreads: false, CreatePrivateThreads: false };

        await targetChannel.permissionOverwrites.edit(interaction.guild.roles.everyone, perms, {
          reason: `Dikunci oleh ${interaction.user.tag}`,
        });

        sendLog('CHANNEL LOCK', `Saluran ${targetChannel.name} dikunci`);
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Saluran berhasil dikunci.');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal mengunci saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (action === 'chan_unlock') {
      try {
        const isVoice = targetChannel.isVoiceBased();
        const perms = isVoice
          ? { Connect: null }
          : { SendMessages: null, AddReactions: null, CreatePublicThreads: null, CreatePrivateThreads: null };

        await targetChannel.permissionOverwrites.edit(interaction.guild.roles.everyone, perms, {
          reason: `Dibuka oleh ${interaction.user.tag}`,
        });

        sendLog('CHANNEL UNLOCK', `Saluran ${targetChannel.name} dibuka kembali`);
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Kunci saluran berhasil dibuka.');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal membuka kunci saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (action === 'chan_hide') {
      try {
        await targetChannel.permissionOverwrites.edit(
          interaction.guild.roles.everyone,
          { ViewChannel: false },
          { reason: `Disembunyikan oleh ${interaction.user.tag}` }
        );
        sendLog('CHANNEL HIDE', `Saluran ${targetChannel.name} disembunyikan`);
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Saluran disembunyikan dari @everyone.');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal menyembunyikan saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (action === 'chan_unhide') {
      try {
        await targetChannel.permissionOverwrites.edit(
          interaction.guild.roles.everyone,
          { ViewChannel: null },
          { reason: `Dimunculkan oleh ${interaction.user.tag}` }
        );
        sendLog('CHANNEL UNHIDE', `Saluran ${targetChannel.name} dimunculkan kembali`);
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Saluran ditampilkan kembali untuk @everyone.');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal menampilkan saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (action === 'chan_nsfw') {
      try {
        const newNsfw = !targetChannel.nsfw;
        await targetChannel.setNSFW(newNsfw, `Diubah oleh ${interaction.user.tag}`);
        sendLog('CHANNEL NSFW', `Status NSFW ${targetChannel.name}: ${newNsfw ? 'ON' : 'OFF'}`);
        const dashboard = buildChannelDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          `Mode NSFW diubah menjadi ${newNsfw ? 'Aktif' : 'Nonaktif'}.`
        );
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal mengubah status NSFW: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (action === 'chan_vc_disconnect_all') {
      if (!targetChannel.isVoiceBased()) {
        return interaction.reply({ content: 'Tindakan ini khusus untuk saluran suara.', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      let disconnected = 0;
      for (const [, member] of targetChannel.members) {
        await member.voice.disconnect(`Dikosongkan oleh ${interaction.user.tag}`).catch(() => {});
        disconnected++;
      }
      sendLog('VOICE DISCONNECT ALL', `${disconnected} anggota dikeluarkan dari ${targetChannel.name}`);
      const dashboard = buildChannelDashboard(
        interaction.guildId,
        interaction.guild,
        targetChannel,
        'main',
        `${disconnected} anggota berhasil dikeluarkan dari saluran suara.`
      );
      return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components });
    }

    if (action === 'chan_nuke') {
      const nukeView = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'nuke_confirm');
      return interaction.update({ embeds: [nukeView.embed], components: nukeView.components });
    }

    if (action === 'chan_nuke_confirm') {
      await interaction.deferUpdate();
      try {
        const position = targetChannel.rawPosition;
        const parent = targetChannel.parentId;
        const topic = targetChannel.topic;
        const name = targetChannel.name;

        const cloned = await targetChannel.clone({
          name: targetChannel.name,
          reason: `Reset bersih saluran oleh ${interaction.user.tag}`,
        });

        if (parent) await cloned.setParent(parent, { lockPermissions: false }).catch(() => {});
        await cloned.setPosition(position).catch(() => {});
        if (topic && !cloned.isVoiceBased()) await cloned.setTopic(topic).catch(() => {});

        await targetChannel.delete(`Reset bersih — digantikan oleh ${cloned.id}`);

        const nukeEmbed = new EmbedBuilder()
          .setColor('#2B2D31')
          .setTitle('Saluran Berhasil Direset')
          .setDescription(
            `Riwayat pesan saluran ini telah dibersihkan oleh **${interaction.user.tag}**.\n` +
            'Seluruh izin, posisi, dan kategori saluran tetap dipertahankan.'
          )
          .setTimestamp();

        await cloned.send({ embeds: [nukeEmbed] }).catch(() => {});

        sendLog('CHANNEL NUKE', `Reset bersih saluran #${name}`, [
          { name: 'Saluran Baru', value: `${cloned} (\`${cloned.id}\`)`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(
          interaction.guildId,
          interaction.guild,
          cloned,
          'main',
          `Saluran #${cloned.name} berhasil direset bersih.`
        );
        return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components }).catch(() => {});
      } catch (err) {
        return interaction.followUp({ content: `Gagal mereset saluran: ${err.message}`, flags: MessageFlags.Ephemeral }).catch(() => {});
      }
    }

    if (action === 'chan_archive') {
      try {
        await targetChannel.permissionOverwrites.edit(
          interaction.guild.roles.everyone,
          { SendMessages: false, AddReactions: false },
          { reason: `Diarsipkan oleh ${interaction.user.tag}` }
        );
        if (!targetChannel.name.startsWith('archived-')) {
          await targetChannel.setName(`archived-${targetChannel.name}`.slice(0, 100)).catch(() => {});
        }
        sendLog('CHANNEL ARCHIVED', `Saluran ${targetChannel.name} diarsipkan`);
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Saluran diubah ke mode arsip (Read-Only).');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal mengarsipkan saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (action === 'chan_edit_name') {
      const modal = new ModalBuilder()
        .setCustomId(`chan_modal_name|${targetChannel.id}`)
        .setTitle('Ubah Nama Saluran');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('chan_input_name')
            .setLabel('Nama Baru Saluran')
            .setStyle(TextInputStyle.Short)
            .setValue(targetChannel.name.slice(0, 100))
            .setMaxLength(100)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    if (action === 'chan_edit_topic') {
      const modal = new ModalBuilder()
        .setCustomId(`chan_modal_topic|${targetChannel.id}`)
        .setTitle('Ubah Topik Saluran');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('chan_input_topic')
            .setLabel('Topik / Deskripsi Saluran')
            .setStyle(TextInputStyle.Paragraph)
            .setValue((targetChannel.topic || '').slice(0, 1000))
            .setMaxLength(1000)
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    if (action === 'chan_edit_voice') {
      const modal = new ModalBuilder()
        .setCustomId(`chan_modal_voice|${targetChannel.id}`)
        .setTitle('Pengaturan Voice Saluran');

      const bitrateKbps = targetChannel.bitrate ? Math.round(targetChannel.bitrate / 1000) : 64;
      const maxKbps = Math.round((interaction.guild.maximumBitrate || 96000) / 1000);

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('chan_input_bitrate')
            .setLabel(`Bitrate (8 - ${maxKbps} kbps)`)
            .setStyle(TextInputStyle.Short)
            .setValue(String(bitrateKbps))
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('chan_input_userlimit')
            .setLabel('Batas Anggota (0 = bebas, maks 99)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(targetChannel.userLimit || 0))
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    if (action === 'chan_clone') {
      try {
        const cloned = await targetChannel.clone({
          name: `${targetChannel.name}-copy`.slice(0, 100),
          reason: `Duplikasi saluran oleh ${interaction.user.tag}`,
        });
        sendLog('CLONE CHANNEL', `Duplikasi saluran #${targetChannel.name} -> #${cloned.name}`);
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, cloned, 'main', `Saluran "${cloned.name}" berhasil diduplikasi.`);
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal menduplikasi saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (action === 'chan_delete') {
      const delView = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'delete_confirm');
      return interaction.update({ embeds: [delView.embed], components: delView.components });
    }

    if (action === 'chan_del_confirm') {
      const chanName = targetChannel.name;
      await interaction.deferUpdate();
      try {
        await targetChannel.delete(`Dihapus oleh ${interaction.user.tag}`);
        sendLog('DELETE CHANNEL', `Saluran #${chanName} dihapus permanen`);
        const overview = buildChannelOverviewDashboard(interaction.guild, `Saluran "${chanName}" berhasil dihapus permanen.`);
        return interaction.editReply({ embeds: [overview.embed], components: overview.components }).catch(() => {});
      } catch (err) {
        return interaction.followUp({ content: `Gagal menghapus saluran: ${err.message}`, flags: MessageFlags.Ephemeral }).catch(() => {});
      }
    }
  },
};
