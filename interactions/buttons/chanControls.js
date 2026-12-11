const {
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
    // 1. Validasi Keamanan Eksekutor: Wajib memiliki ManageChannels atau Administrator
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: '⛔ **Akses Ditolak:** Anda tidak memiliki izin **Manage Channels** atau **Administrator** untuk mengelola saluran ini!',
        ephemeral: true,
      });
    }

    // 2. Cek Izin Bot
    const botMember = interaction.guild.members.me;
    if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({
        content: '🚫 **Bot Kekurangan Izin:** Bot membutuhkan izin Discord **Manage Channels** untuk mengubah saluran atau kategori!',
        ephemeral: true,
      });
    }

    const parts = interaction.customId.split('|');
    const action = parts[0];
    const targetId = parts[1];

    // Helper untuk audit log
    const sendLog = (title, reason, fields = []) => {
      try {
        const dbConfig = getServerConfig(interaction.guildId);
        if (dbConfig.logChannel) {
          const logChan = interaction.guild.channels.cache.get(dbConfig.logChannel);
          if (logChan) {
            logChan.send({
              embeds: [
                BotEmbed.modLog(title, interaction.user, `#${title}`, reason, fields, interaction.guild),
              ],
            }).catch(() => {});
          }
        }
      } catch (err) {
        console.error('[AUDIT LOG ERROR]', err);
      }
    };

    // 3. Tombol Kembali ke Main Setup
    if (action === 'chan_back_main') {
      const mainDashboard = buildMainSetupDashboard(
        interaction.guildId,
        interaction.guild,
        interaction.client
      );
      return interaction.update({
        embeds: [mainDashboard.embed],
        components: mainDashboard.components,
      });
    }

    // 4. Tombol Buat Saluran Baru (Interactive Flow)
    if (action === 'chan_create_btn') {
      const typeSelect = new StringSelectMenuBuilder()
        .setCustomId('chan_flow_select_type|root')
        .setPlaceholder('Pilih Tipe Saluran Baru...')
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel('Text Channel').setValue('0').setEmoji('💬'),
          new StringSelectMenuOptionBuilder().setLabel('Voice Channel').setValue('2').setEmoji('🔊'),
          new StringSelectMenuOptionBuilder().setLabel('Announcement').setValue('5').setEmoji('📢'),
          new StringSelectMenuOptionBuilder().setLabel('Forum').setValue('15').setEmoji('📋')
        );

      return interaction.reply({
        embeds: [BotEmbed.info('➕ Buat Saluran Baru (Langkah 1)', 'Pilih tipe saluran yang ingin Anda buat di kategori Root.')],
        components: [new ActionRowBuilder().addComponents(typeSelect)],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 5. Tombol Buat Kategori Baru (Modal)
    if (action === 'cat_create_btn') {
      const modal = new ModalBuilder()
        .setCustomId('cat_modal_create')
        .setTitle('📁 Buat Kategori Baru');

      const nameInput = new TextInputBuilder()
        .setCustomId('cat_input_new_name')
        .setLabel('Nama Kategori')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('contoh: COMMUNITY ZONE / VOICE CHANNELS')
        .setMinLength(1)
        .setMaxLength(100)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
      return interaction.showModal(modal);
    }

    // 6. Tombol Segarkan Overview
    if (action === 'chan_refresh' && targetId === 'overview') {
      const dashboard = buildChannelOverviewDashboard(interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // ==========================================
    // OPERASI KHUSUS KATEGORI
    // ==========================================
    if (action.startsWith('cat_')) {
      const category = interaction.guild.channels.cache.get(targetId);
      if (!category || category.type !== ChannelType.GuildCategory) {
        return interaction.reply({
          content: '⚠️ Kategori tidak ditemukan atau sudah dihapus.',
          ephemeral: true,
        });
      }

      const childChannels = interaction.guild.channels.cache.filter((c) => c.parentId === category.id);

      // A. Bulk Lock Category & Seluruh Saluran Teks
      if (action === 'cat_bulk_lock') {
        try {
          await category.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { SendMessages: false, AddReactions: false },
            { reason: `Bulk Lock Kategori oleh ${interaction.user.tag}` }
          );

          let lockedChildren = 0;
          for (const [, child] of childChannels) {
            if (child.isTextBased()) {
              await child.permissionOverwrites.edit(
                interaction.guild.roles.everyone,
                { SendMessages: false, AddReactions: false },
                { reason: `Bulk Lock Kategori oleh ${interaction.user.tag}` }
              ).catch(() => {});
              lockedChildren++;
            }
          }

          sendLog('CATEGORY BULK LOCK', `Kunci massal kategori [${category.name}]`, [
            { name: 'Kategori', value: `📂 **${category.name}**`, inline: true },
            { name: 'Saluran Terdampak', value: `${lockedChildren} saluran teks dikunci`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          console.error('[CAT BULK LOCK ERROR]', err);
          return interaction.reply({ content: `❌ Gagal mengunci kategori: ${err.message}`, ephemeral: true });
        }
      }

      // B. Bulk Unlock Category & Seluruh Saluran Teks
      if (action === 'cat_bulk_unlock') {
        try {
          await category.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { SendMessages: null, AddReactions: null },
            { reason: `Bulk Unlock Kategori oleh ${interaction.user.tag}` }
          );

          let unlockedChildren = 0;
          for (const [, child] of childChannels) {
            if (child.isTextBased()) {
              await child.permissionOverwrites.edit(
                interaction.guild.roles.everyone,
                { SendMessages: null, AddReactions: null },
                { reason: `Bulk Unlock Kategori oleh ${interaction.user.tag}` }
              ).catch(() => {});
              unlockedChildren++;
            }
          }

          sendLog('CATEGORY BULK UNLOCK', `Buka kunci massal kategori [${category.name}]`, [
            { name: 'Kategori', value: `📂 **${category.name}**`, inline: true },
            { name: 'Saluran Terdampak', value: `${unlockedChildren} saluran dibuka`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          console.error('[CAT BULK UNLOCK ERROR]', err);
          return interaction.reply({ content: `❌ Gagal membuka kunci kategori: ${err.message}`, ephemeral: true });
        }
      }

      // C. Bulk Hide Category
      if (action === 'cat_bulk_hide') {
        try {
          await category.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { ViewChannel: false },
            { reason: `Bulk Hide Kategori oleh ${interaction.user.tag}` }
          );

          for (const [, child] of childChannels) {
            await child.permissionOverwrites.edit(
              interaction.guild.roles.everyone,
              { ViewChannel: false },
              { reason: `Bulk Hide Kategori oleh ${interaction.user.tag}` }
            ).catch(() => {});
          }

          sendLog('CATEGORY BULK HIDE', `Menyembunyikan kategori [${category.name}] dari @everyone`, [
            { name: 'Kategori', value: `📂 **${category.name}**`, inline: true },
            { name: 'Saluran Terdampak', value: `${childChannels.size} saluran disembunyikan`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          console.error('[CAT BULK HIDE ERROR]', err);
          return interaction.reply({ content: `❌ Gagal menyembunyikan kategori: ${err.message}`, ephemeral: true });
        }
      }

      // D. Bulk Unhide Category
      if (action === 'cat_bulk_unhide') {
        try {
          await category.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { ViewChannel: null },
            { reason: `Bulk Unhide Kategori oleh ${interaction.user.tag}` }
          );

          for (const [, child] of childChannels) {
            await child.permissionOverwrites.edit(
              interaction.guild.roles.everyone,
              { ViewChannel: null },
              { reason: `Bulk Unhide Kategori oleh ${interaction.user.tag}` }
            ).catch(() => {});
          }

          sendLog('CATEGORY BULK UNHIDE', `Memunculkan kembali kategori [${category.name}] untuk @everyone`, [
            { name: 'Kategori', value: `📂 **${category.name}**`, inline: true },
            { name: 'Saluran Terdampak', value: `${childChannels.size} saluran dimunculkan`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          console.error('[CAT BULK UNHIDE ERROR]', err);
          return interaction.reply({ content: `❌ Gagal memunculkan kategori: ${err.message}`, ephemeral: true });
        }
      }

      // E. Bulk Sync All Channels in Category
      if (action === 'cat_bulk_sync') {
        try {
          let syncedCount = 0;
          for (const [, child] of childChannels) {
            await child.lockPermissions().catch(() => {});
            syncedCount++;
          }

          sendLog('CATEGORY BULK SYNC', `Sinkronisasi massal seluruh saluran pada kategori [${category.name}]`, [
            { name: 'Kategori', value: `📂 **${category.name}**`, inline: true },
            { name: 'Saluran Tersinkron', value: `${syncedCount} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          console.error('[CAT BULK SYNC ERROR]', err);
          return interaction.reply({ content: `❌ Gagal menyinkronkan saluran: ${err.message}`, ephemeral: true });
        }
      }

      // F. Rename Category (Modal)
      if (action === 'cat_edit_name') {
        const modal = new ModalBuilder()
          .setCustomId(`cat_modal_name|${category.id}`)
          .setTitle('✏️ Ubah Nama Kategori');

        const nameInput = new TextInputBuilder()
          .setCustomId('cat_input_name')
          .setLabel('Nama Baru Kategori')
          .setStyle(TextInputStyle.Short)
          .setValue(category.name)
          .setMaxLength(100)
          .setRequired(true);

        modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
        return interaction.showModal(modal);
      }

      // G. Tambah Saluran Langsung di Bawah Kategori Ini (Interactive Flow)
      if (action === 'cat_add_child') {
        const typeSelect = new StringSelectMenuBuilder()
          .setCustomId(`chan_flow_select_type|${category.id}`)
          .setPlaceholder('Pilih Tipe Saluran Baru...')
          .addOptions(
            new StringSelectMenuOptionBuilder().setLabel('Text Channel').setValue('0').setEmoji('💬'),
            new StringSelectMenuOptionBuilder().setLabel('Voice Channel').setValue('2').setEmoji('🔊'),
            new StringSelectMenuOptionBuilder().setLabel('Announcement').setValue('5').setEmoji('📢'),
            new StringSelectMenuOptionBuilder().setLabel('Forum').setValue('15').setEmoji('📋')
          );

        return interaction.reply({
          embeds: [BotEmbed.info(`➕ Buat Saluran di [${category.name.substring(0, 20)}]`, 'Pilih tipe saluran yang ingin Anda buat.')],
          components: [new ActionRowBuilder().addComponents(typeSelect)],
          flags: MessageFlags.Ephemeral,
        });
      }

      // H. Dialog Pilihan Kloning Kategori
      if (action === 'cat_clone') {
        const cloneView = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'clone_confirm');
        return interaction.update({ embeds: [cloneView.embed], components: cloneView.components });
      }

      // I. Eksekusi Kloning Kategori Kosong
      if (action === 'cat_clone_empty') {
        try {
          const clonedCat = await interaction.guild.channels.create({
            name: `${category.name}-copy`,
            type: ChannelType.GuildCategory,
            permissionOverwrites: category.permissionOverwrites.cache.map((o) => ({
              id: o.id,
              allow: o.allow,
              deny: o.deny,
              type: o.type,
            })),
            reason: `Kloning kategori kosong oleh ${interaction.user.tag}`,
          });

          sendLog('CLONE CATEGORY EMPTY', `Kloning kategori [${category.name}] (Kategori Kosong)`, [
            { name: 'Kategori Asal', value: `${category.name}`, inline: true },
            { name: 'Kategori Baru', value: `${clonedCat.name} (\`${clonedCat.id}\`)`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, clonedCat, 'main');
          return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          console.error('[CLONE CAT EMPTY ERROR]', err);
          return interaction.reply({ content: `❌ Gagal menduplikasi kategori: ${err.message}`, ephemeral: true });
        }
      }

      // J. Eksekusi Kloning Kategori Lengkap Bersama Seluruh Salurannya
      if (action === 'cat_clone_full') {
        await interaction.deferUpdate();
        try {
          const clonedCat = await interaction.guild.channels.create({
            name: `${category.name}-copy`,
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
            await child.clone({
              name: child.name,
              parent: clonedCat.id,
              reason: `Kloning anak saluran ke kategori baru [${clonedCat.name}]`,
            }).catch(() => {});
            clonedChildrenCount++;
          }

          sendLog('CLONE CATEGORY FULL', `Kloning kategori [${category.name}] beserta ${clonedChildrenCount} saluran`, [
            { name: 'Kategori Asal', value: `${category.name}`, inline: true },
            { name: 'Kategori Baru', value: `${clonedCat.name} (\`${clonedCat.id}\`)`, inline: true },
            { name: 'Saluran Digandakan', value: `${clonedChildrenCount} saluran`, inline: true },
          ]);

          const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, clonedCat, 'main');
          return interaction.editReply({ embeds: [dashboard.embed], components: dashboard.components });
        } catch (err) {
          console.error('[CLONE CAT FULL ERROR]', err);
          return interaction.followUp({ content: `❌ Gagal menduplikasi kategori lengkap: ${err.message}`, ephemeral: true });
        }
      }

      // K. Dialog Hapus Kategori
      if (action === 'cat_delete') {
        const deleteView = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'delete_confirm');
        return interaction.update({ embeds: [deleteView.embed], components: deleteView.components });
      }

      // L. Eksekusi Hapus Kategori Saja (Pindahkan anak ke Root)
      if (action === 'cat_del_keep_children') {
        const catName = category.name;
        try {
          for (const [, child] of childChannels) {
            await child.setParent(null).catch(() => {});
          }
          await category.delete(`Dihapus oleh ${interaction.user.tag} (Saluran anak dipertahankan)`);

          sendLog('DELETE CATEGORY (KEPT CHILDREN)', `Kategori [${catName}] dihapus, saluran anak dipindahkan ke Root`, [
            { name: 'Kategori Dihapus', value: `${catName}`, inline: true },
            { name: 'Saluran Diselamatkan', value: `${childChannels.size} saluran`, inline: true },
          ]);

          const overview = buildChannelOverviewDashboard(interaction.guild);
          return interaction.update({
            embeds: [
              BotEmbed.success(
                'Kategori Berhasil Dihapus',
                `Kategori \`${catName}\` telah dihapus. Seluruh **${childChannels.size} saluran** di dalamnya berhasil diselamatkan ke Root server.`
              ),
              overview.embed,
            ],
            components: overview.components,
          });
        } catch (err) {
          console.error('[DEL CAT KEEP ERROR]', err);
          return interaction.reply({ content: `❌ Gagal menghapus kategori: ${err.message}`, ephemeral: true });
        }
      }

      // M. Eksekusi Hapus Kategori & Seluruh Salurannya Sekaligus
      if (action === 'cat_del_all_children') {
        const catName = category.name;
        await interaction.deferUpdate();
        try {
          let deletedCount = 0;
          for (const [, child] of childChannels) {
            await child.delete(`Pembersihan massal kategori [${catName}] oleh ${interaction.user.tag}`).catch(() => {});
            deletedCount++;
          }
          await category.delete(`Dihapus oleh ${interaction.user.tag}`);

          sendLog('DELETE CATEGORY & CHANNELS', `Kategori [${catName}] beserta seluruh ${deletedCount} salurannya dihapus tuntas`, [
            { name: 'Kategori Dihapus', value: `${catName}`, inline: true },
            { name: 'Saluran Dihapus', value: `${deletedCount} saluran`, inline: true },
          ]);

          const overview = buildChannelOverviewDashboard(interaction.guild);
          return interaction.editReply({
            embeds: [
              BotEmbed.success(
                'Kategori & Saluran Dihapus',
                `Kategori \`${catName}\` dan seluruh **${deletedCount} salurannya** telah berhasil dihapus tuntas dari Discord.`
              ),
              overview.embed,
            ],
            components: overview.components,
          });
        } catch (err) {
          console.error('[DEL CAT ALL ERROR]', err);
          return interaction.followUp({ content: `❌ Gagal menghapus kategori & saluran: ${err.message}`, ephemeral: true });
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
      const overview = buildChannelOverviewDashboard(interaction.guild);
      return interaction.update({ embeds: [overview.embed], components: overview.components });
    }

    // 7. Segarkan Panel Channel
    if (action === 'chan_refresh') {
      const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
      return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
    }

    // 8. Kunci Saluran (Lock)
    if (action === 'chan_lock') {
      try {
        const isVoice = targetChannel.isVoiceBased();
        const perms = isVoice
          ? { Connect: false }
          : { SendMessages: false, AddReactions: false, CreatePublicThreads: false, CreatePrivateThreads: false };

        await targetChannel.permissionOverwrites.edit(
          interaction.guild.roles.everyone,
          perms,
          { reason: `Dikunci oleh ${interaction.user.tag} via Channel Panel` }
        );

        sendLog('CHANNEL LOCK', `Penguncian saluran ${targetChannel.name}`, [
          { name: 'Saluran', value: `${targetChannel}`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[CHAN LOCK ERROR]', err);
        return interaction.reply({ content: `❌ Gagal mengunci saluran: ${err.message}`, ephemeral: true });
      }
    }

    // 9. Buka Kunci Saluran (Unlock)
    if (action === 'chan_unlock') {
      try {
        const isVoice = targetChannel.isVoiceBased();
        const perms = isVoice
          ? { Connect: null }
          : { SendMessages: null, AddReactions: null, CreatePublicThreads: null, CreatePrivateThreads: null };

        await targetChannel.permissionOverwrites.edit(
          interaction.guild.roles.everyone,
          perms,
          { reason: `Dibuka kuncinya oleh ${interaction.user.tag} via Channel Panel` }
        );

        sendLog('CHANNEL UNLOCK', `Membuka kunci saluran ${targetChannel.name}`, [
          { name: 'Saluran', value: `${targetChannel}`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[CHAN UNLOCK ERROR]', err);
        return interaction.reply({ content: `❌ Gagal membuka kunci saluran: ${err.message}`, ephemeral: true });
      }
    }

    // 10. Sembunyikan Saluran (Hide)
    if (action === 'chan_hide') {
      try {
        await targetChannel.permissionOverwrites.edit(
          interaction.guild.roles.everyone,
          { ViewChannel: false },
          { reason: `Disembunyikan oleh ${interaction.user.tag} via Channel Panel` }
        );

        sendLog('CHANNEL HIDE', `Menyembunyikan saluran dari @everyone`, [
          { name: 'Saluran', value: `${targetChannel}`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[CHAN HIDE ERROR]', err);
        return interaction.reply({ content: `❌ Gagal menyembunyikan saluran: ${err.message}`, ephemeral: true });
      }
    }

    // 11. Munculkan Saluran (Unhide)
    if (action === 'chan_unhide') {
      try {
        await targetChannel.permissionOverwrites.edit(
          interaction.guild.roles.everyone,
          { ViewChannel: null },
          { reason: `Dimunculkan oleh ${interaction.user.tag} via Channel Panel` }
        );

        sendLog('CHANNEL UNHIDE', `Memunculkan kembali saluran untuk @everyone`, [
          { name: 'Saluran', value: `${targetChannel}`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[CHAN UNHIDE ERROR]', err);
        return interaction.reply({ content: `❌ Gagal memunculkan saluran: ${err.message}`, ephemeral: true });
      }
    }

    // 12. Toggle NSFW
    if (action === 'chan_nsfw') {
      try {
        const newNsfw = !targetChannel.nsfw;
        await targetChannel.setNSFW(newNsfw, `Diubah oleh ${interaction.user.tag} via Channel Panel`);

        sendLog('CHANNEL NSFW TOGGLE', `Status NSFW diubah menjadi ${newNsfw ? 'AKTIF (18+)' : 'NONAKTIF'}`, [
          { name: 'Saluran', value: `${targetChannel}`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[CHAN NSFW ERROR]', err);
        return interaction.reply({ content: `❌ Gagal mengubah status NSFW: ${err.message}`, ephemeral: true });
      }
    }

    // 13. Dialog Nuke Saluran
    if (action === 'chan_nuke') {
      const nukeView = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'nuke_confirm');
      return interaction.update({ embeds: [nukeView.embed], components: nukeView.components });
    }

    // 14. Eksekusi Nuke Saluran
    if (action === 'chan_nuke_confirm') {
      await interaction.deferUpdate();
      try {
        const position = targetChannel.rawPosition;
        const parent = targetChannel.parentId;
        const topic = targetChannel.topic;
        const name = targetChannel.name;

        // Clone channel di posisi yang sama
        const cloned = await targetChannel.clone({
          name: targetChannel.name,
          reason: `Nuke / Reset Bersih Saluran oleh ${interaction.user.tag}`,
        });

        if (parent) await cloned.setParent(parent).catch(() => {});
        await cloned.setPosition(position).catch(() => {});
        if (topic) await cloned.setTopic(topic).catch(() => {});

        // Hapus channel lama
        await targetChannel.delete(`Nuke Channel - Digantikan oleh ${cloned.id}`);

        // Kirim pengumuman ledakan di channel baru
        const nukeEmbed = new EmbedBuilder()
          .setColor('#8B5CF6')
          .setTitle('💥 Saluran Berhasil Di-Nuke!')
          .setDescription(
            `Saluran ini telah dibersihkan secara tuntas oleh **${interaction.user.tag}**.\n` +
            `Seluruh hak akses, kategori, dan pengaturan saluran tetap dipertahankan.`
          )
          .setImage('https://media.giphy.com/media/oe33xf3B50fsc/giphy.gif')
          .setFooter({ text: `${interaction.guild.name} • Clean Reset`, iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined })
          .setTimestamp();

        await cloned.send({ embeds: [nukeEmbed] }).catch(() => {});

        sendLog('CHANNEL NUKE', `Reset bersih saluran #${name}`, [
          { name: 'Saluran Lama', value: `#${name} (\`${targetId}\`)`, inline: true },
          { name: 'Saluran Baru', value: `${cloned} (\`${cloned.id}\`)`, inline: true },
        ]);
      } catch (err) {
        console.error('[NUKE EXECUTE ERROR]', err);
        return interaction.followUp({ content: `❌ Gagal mengeksekusi Nuke saluran: ${err.message}`, ephemeral: true });
      }
      return;
    }

    // 15. Arsipkan Saluran (Archive)
    if (action === 'chan_archive') {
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
        console.error('[ARCHIVE ERROR]', err);
        return interaction.reply({ content: `❌ Gagal mengarsipkan saluran: ${err.message}`, ephemeral: true });
      }
    }

    // 16. Edit Nama Saluran (Modal)
    if (action === 'chan_edit_name') {
      const modal = new ModalBuilder()
        .setCustomId(`chan_modal_name|${targetChannel.id}`)
        .setTitle('✏️ Ubah Nama Saluran');

      const nameInput = new TextInputBuilder()
        .setCustomId('chan_input_name')
        .setLabel('Nama Baru Saluran')
        .setStyle(TextInputStyle.Short)
        .setValue(targetChannel.name)
        .setMaxLength(100)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
      return interaction.showModal(modal);
    }

    // 17. Edit Topik Saluran (Modal)
    if (action === 'chan_edit_topic') {
      const modal = new ModalBuilder()
        .setCustomId(`chan_modal_topic|${targetChannel.id}`)
        .setTitle('📝 Ubah Topik Saluran');

      const topicInput = new TextInputBuilder()
        .setCustomId('chan_input_topic')
        .setLabel('Topik / Deskripsi Saluran')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(targetChannel.topic || '')
        .setMaxLength(1000)
        .setRequired(false);

      modal.addComponents(new ActionRowBuilder().addComponents(topicInput));
      return interaction.showModal(modal);
    }

    // 18. Edit Voice Saluran (Modal)
    if (action === 'chan_edit_voice') {
      const modal = new ModalBuilder()
        .setCustomId(`chan_modal_voice|${targetChannel.id}`)
        .setTitle('🎙️ Pengaturan Voice Saluran');

      const bitrateKbps = targetChannel.bitrate ? Math.round(targetChannel.bitrate / 1000) : 64;
      const bitrateInput = new TextInputBuilder()
        .setCustomId('chan_input_bitrate')
        .setLabel('Kualitas Bitrate (kbps, default: 64)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(bitrateKbps))
        .setPlaceholder('Rentang: 8 - 384')
        .setRequired(true);

      const limitInput = new TextInputBuilder()
        .setCustomId('chan_input_userlimit')
        .setLabel('Batas Anggota (0 = Bebas)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(targetChannel.userLimit || 0))
        .setPlaceholder('Ketik 0 untuk tanpa batas, atau 1 - 99')
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(bitrateInput),
        new ActionRowBuilder().addComponents(limitInput)
      );
      return interaction.showModal(modal);
    }

    // 19. Duplikasi Saluran (Clone)
    if (action === 'chan_clone') {
      try {
        const cloned = await targetChannel.clone({
          name: `${targetChannel.name}-copy`,
          reason: `Duplikasi saluran oleh ${interaction.user.tag} via Channel Panel`,
        });

        sendLog('CLONE CHANNEL', `Menduplikasi saluran dari #${targetChannel.name}`, [
          { name: 'Saluran Asal', value: `#${targetChannel.name} (\`${targetChannel.id}\`)`, inline: true },
          { name: 'Saluran Baru', value: `${cloned} (\`${cloned.id}\`)`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, cloned, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[CLONE ERROR]', err);
        return interaction.reply({ content: `❌ Gagal menduplikasi saluran: ${err.message}`, ephemeral: true });
      }
    }

    // 20. Sinkronkan Izin Kategori (Sync)
    if (action === 'chan_sync') {
      if (!targetChannel.parent) {
        return interaction.reply({ content: '⚠️ Saluran ini tidak berada di bawah kategori apa pun.', ephemeral: true });
      }

      try {
        await targetChannel.lockPermissions();

        sendLog('SYNC CHANNEL PERMISSIONS', `Sinkronisasi izin saluran dengan kategori [${targetChannel.parent.name}]`, [
          { name: 'Saluran', value: `${targetChannel}`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[SYNC ERROR]', err);
        return interaction.reply({ content: `❌ Gagal menyinkronkan izin: ${err.message}`, ephemeral: true });
      }
    }

    // 21. Dialog Hapus Saluran
    if (action === 'chan_delete') {
      const confirmView = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'delete_confirm');
      return interaction.update({ embeds: [confirmView.embed], components: confirmView.components });
    }

    // 22. Batal Hapus
    if (action === 'chan_del_cancel') {
      const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
      return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
    }

    // 23. Eksekusi Hapus Permanen Saluran
    if (action === 'chan_del_confirm') {
      const chanName = targetChannel.name;
      const chanId = targetChannel.id;

      try {
        await targetChannel.delete(`Dihapus oleh ${interaction.user.tag} via Channel Panel`);

        sendLog('DELETE CHANNEL', `Penghapusan permanen saluran #${chanName}`, [
          { name: 'Saluran Terhapus', value: `#${chanName} (\`${chanId}\`)`, inline: true },
        ]);

        const overview = buildChannelOverviewDashboard(interaction.guild);
        return interaction.update({
          embeds: [
            BotEmbed.success('Saluran Dihapus', `Saluran \`#${chanName}\` (\`${chanId}\`) telah berhasil dihapus permanen.`),
            overview.embed,
          ],
          components: overview.components,
        });
      } catch (err) {
        console.error('[DELETE CHANNEL ERROR]', err);
        return interaction.reply({ content: `❌ Gagal menghapus saluran: ${err.message}`, ephemeral: true });
      }
    }
  },
};
