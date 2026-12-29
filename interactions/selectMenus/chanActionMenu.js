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
  getChannelTypeName,
} = require('../../utils/channelDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: [
    'chan_action_menu',
    'chan_slow_menu',
    'chan_cat_menu',
    'cat_action_menu',
    'chan_flow_select_type',
    'chan_vc_move_target',
  ],

  async execute(interaction) {
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: 'Anda membutuhkan izin **Manage Channels** atau **Administrator** untuk menggunakan menu ini.',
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

    const [actionType, targetId] = interaction.customId.split('|');

    // ==========================================
    // 1. FLOW PILIH TIPE SALURAN BARU (Bekerja untuk Root maupun Kategori!)
    // ==========================================
    if (actionType === 'chan_flow_select_type') {
      const selectedType = interaction.values[0];
      const numericType = parseInt(selectedType, 10);
      const typeName = getChannelTypeName(numericType);

      const modal = new ModalBuilder()
        .setCustomId(`chan_modal_create|${targetId || 'root'}|${selectedType}`)
        .setTitle(`Buat ${typeName}`.slice(0, 45));

      const rows = [
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('chan_input_new_name')
            .setLabel('Nama Saluran Baru')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder(numericType === ChannelType.GuildVoice ? 'Contoh: Ruang Diskusi' : 'Contoh: obrolan-santai')
            .setMaxLength(100)
            .setRequired(true)
        ),
      ];

      if (numericType !== ChannelType.GuildVoice && numericType !== ChannelType.GuildStageVoice) {
        rows.push(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('chan_input_new_topic')
              .setLabel('Topik Saluran (Opsional)')
              .setStyle(TextInputStyle.Paragraph)
              .setMaxLength(500)
              .setRequired(false)
          )
        );
      }

      modal.addComponents(...rows);
      return interaction.showModal(modal);
    }

    const targetChannel = interaction.guild.channels.cache.get(targetId);
    if (!targetChannel) {
      const overview = buildChannelOverviewDashboard(interaction.guild, 'Saluran atau kategori tidak ditemukan.');
      return interaction.update({ embeds: [overview.embed], components: overview.components });
    }

    const sendLog = (title, reason, fields = []) => {
      try {
        const dbConfig = getServerConfig(interaction.guildId);
        const logChannelId = dbConfig.logChannel || dbConfig.logModChannel;
        if (!logChannelId) return;
        const logChan = interaction.guild.channels.cache.get(logChannelId);
        if (logChan) {
          logChan
            .send({
              embeds: [BotEmbed.modLog(title, interaction.user, targetChannel, reason, fields, interaction.guild)],
            })
            .catch(() => {});
        }
      } catch (_) {}
    };

    // ==========================================
    // 2. PINDAHKAN SEMUA ANGGOTA VOICE KE SALURAN TUJUAN
    // ==========================================
    if (actionType === 'chan_vc_move_target') {
      const destId = interaction.values[0];
      const destChannel = interaction.guild.channels.cache.get(destId);
      if (!destChannel || !destChannel.isVoiceBased()) {
        return interaction.reply({ content: 'Saluran tujuan tidak valid.', flags: MessageFlags.Ephemeral });
      }
      if (destChannel.id === targetChannel.id) {
        const dash = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Saluran tujuan sama dengan saluran saat ini.');
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }

      await interaction.deferUpdate();
      let moved = 0;
      for (const [, member] of targetChannel.members) {
        await member.voice.setChannel(destChannel, `Dipindahkan massal oleh ${interaction.user.tag}`).catch(() => {});
        moved++;
      }

      sendLog('VOICE MOVE ALL', `${moved} anggota dipindahkan ke ${destChannel.name}`);
      const dash = buildChannelDashboard(
        interaction.guildId,
        interaction.guild,
        targetChannel,
        'main',
        `${moved} anggota berhasil dipindahkan ke ${destChannel.name}.`
      );
      return interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }

    // ==========================================
    // 3. DROPDOWN AKSI KATEGORI (cat_action_menu)
    // ==========================================
    if (actionType === 'cat_action_menu') {
      const selected = interaction.values[0];
      const childChannels = interaction.guild.channels.cache.filter((c) => c.parentId === targetChannel.id);

      if (selected === 'bulk_lock' || selected === 'bulk_unlock') {
        const isLock = selected === 'bulk_lock';
        await interaction.deferUpdate();
        try {
          await targetChannel.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { SendMessages: isLock ? false : null, AddReactions: isLock ? false : null, Connect: isLock ? false : null },
            { reason: `Bulk ${isLock ? 'Lock' : 'Unlock'} oleh ${interaction.user.tag}` }
          );

          let count = 0;
          for (const [, child] of childChannels) {
            const perms = child.isVoiceBased()
              ? { Connect: isLock ? false : null }
              : {
                  SendMessages: isLock ? false : null,
                  AddReactions: isLock ? false : null,
                  CreatePublicThreads: isLock ? false : null,
                  CreatePrivateThreads: isLock ? false : null,
                };
            await child.permissionOverwrites.edit(interaction.guild.roles.everyone, perms).catch(() => {});
            count++;
          }

          sendLog(isLock ? 'CATEGORY BULK LOCK' : 'CATEGORY BULK UNLOCK', `${count} saluran diperbarui`);
          const dash = buildCategoryDashboard(
            interaction.guildId,
            interaction.guild,
            targetChannel,
            'main',
            `Kategori & ${count} saluran berhasil ${isLock ? 'dikunci' : 'dibuka'}.`
          );
          return interaction.editReply({ embeds: [dash.embed], components: dash.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal memproses kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      if (selected === 'bulk_hide' || selected === 'bulk_unhide') {
        const isHide = selected === 'bulk_hide';
        await interaction.deferUpdate();
        try {
          await targetChannel.permissionOverwrites.edit(
            interaction.guild.roles.everyone,
            { ViewChannel: isHide ? false : null },
            { reason: `Bulk ${isHide ? 'Hide' : 'Unhide'} oleh ${interaction.user.tag}` }
          );

          for (const [, child] of childChannels) {
            await child.permissionOverwrites
              .edit(interaction.guild.roles.everyone, { ViewChannel: isHide ? false : null })
              .catch(() => {});
          }

          sendLog(isHide ? 'CATEGORY BULK HIDE' : 'CATEGORY BULK UNHIDE', `${childChannels.size} saluran diperbarui`);
          const dash = buildCategoryDashboard(
            interaction.guildId,
            interaction.guild,
            targetChannel,
            'main',
            `Kategori & ${childChannels.size} saluran berhasil ${isHide ? 'disembunyikan' : 'ditampilkan'}.`
          );
          return interaction.editReply({ embeds: [dash.embed], components: dash.components });
        } catch (err) {
          return interaction.followUp({ content: `Gagal mengubah visibilitas kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      if (selected === 'bulk_sync') {
        await interaction.deferUpdate();
        let count = 0;
        for (const [, child] of childChannels) {
          await child.lockPermissions().catch(() => {});
          count++;
        }
        sendLog('CATEGORY BULK SYNC', `${count} saluran disinkronkan`);
        const dash = buildCategoryDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          `${count} saluran berhasil disinkronkan dengan izin kategori.`
        );
        return interaction.editReply({ embeds: [dash.embed], components: dash.components });
      }

      if (selected === 'sort_az') {
        await interaction.deferUpdate();
        const textSorted = childChannels
          .filter((c) => !c.isVoiceBased())
          .sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));
        const voiceSorted = childChannels
          .filter((c) => c.isVoiceBased())
          .sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));

        const positions = [];
        let idx = 0;
        for (const [, ch] of textSorted) positions.push({ channel: ch.id, position: idx++ });
        idx = 0;
        for (const [, ch] of voiceSorted) positions.push({ channel: ch.id, position: idx++ });

        if (positions.length > 0) {
          await interaction.guild.channels.setPositions(positions).catch(() => {});
        }

        const dash = buildCategoryDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          `Urutan ${positions.length} saluran di dalam kategori dirapikan secara alfabetis (A–Z).`
        );
        return interaction.editReply({ embeds: [dash.embed], components: dash.components });
      }

      if (selected === 'cat_move_up' || selected === 'cat_move_down') {
        await interaction.deferUpdate();
        const delta = selected === 'cat_move_up' ? -1 : 1;
        const nextPos = Math.max(0, targetChannel.rawPosition + delta);
        await targetChannel.setPosition(nextPos).catch(() => {});
        const dash = buildCategoryDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          `Posisi kategori digeser ke ${selected === 'cat_move_up' ? 'atas' : 'bawah'}.`
        );
        return interaction.editReply({ embeds: [dash.embed], components: dash.components });
      }
    }

    // ==========================================
    // 4. DROPDOWN AKSI SALURAN (chan_action_menu)
    // ==========================================
    if (actionType === 'chan_action_menu') {
      const selected = interaction.values[0];

      if (selected === 'open_slowmode') {
        const dash = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'slowmode');
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }

      if (selected === 'open_category') {
        const dash = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'category');
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }

      if (selected === 'open_nuke') {
        const dash = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'nuke_confirm');
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }

      if (selected === 'vc_open_move') {
        const dash = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'voice_move');
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }

      if (selected === 'vc_mute_all' || selected === 'vc_unmute_all') {
        const mute = selected === 'vc_mute_all';
        await interaction.deferUpdate();
        let affected = 0;
        for (const [, member] of targetChannel.members) {
          if (member.user.bot) continue;
          await member.voice.setMute(mute, `Voice ${mute ? 'Mute' : 'Unmute'} massal oleh ${interaction.user.tag}`).catch(() => {});
          affected++;
        }
        const dash = buildChannelDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          `${affected} anggota di saluran suara berhasil di-${mute ? 'mute' : 'unmute'}.`
        );
        return interaction.editReply({ embeds: [dash.embed], components: dash.components });
      }

      if (selected === 'vc_disconnect_all') {
        await interaction.deferUpdate();
        let disconnected = 0;
        for (const [, member] of targetChannel.members) {
          await member.voice.disconnect(`Dikosongkan oleh ${interaction.user.tag}`).catch(() => {});
          disconnected++;
        }
        const dash = buildChannelDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          `${disconnected} anggota dikeluarkan dari saluran suara.`
        );
        return interaction.editReply({ embeds: [dash.embed], components: dash.components });
      }

      if (selected === 'move_up' || selected === 'move_down') {
        await interaction.deferUpdate();
        const delta = selected === 'move_up' ? -1 : 1;
        const nextPos = Math.max(0, targetChannel.rawPosition + delta);
        await targetChannel.setPosition(nextPos).catch(() => {});
        const dash = buildChannelDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          `Posisi saluran digeser ke ${selected === 'move_up' ? 'atas' : 'bawah'}.`
        );
        return interaction.editReply({ embeds: [dash.embed], components: dash.components });
      }

      if (selected === 'archive_channel') {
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
          const dash = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Saluran diubah ke mode arsip (Read-Only).');
          return interaction.update({ embeds: [dash.embed], components: dash.components });
        } catch (err) {
          return interaction.reply({ content: `Gagal mengarsipkan saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      if (selected === 'sync_permissions') {
        if (!targetChannel.parent) {
          const dash = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Saluran ini tidak memiliki kategori induk.');
          return interaction.update({ embeds: [dash.embed], components: dash.components });
        }
        try {
          await targetChannel.lockPermissions();
          sendLog('SYNC CHANNEL PERMISSIONS', `Sinkronisasi izin #${targetChannel.name}`);
          const dash = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Izin saluran disinkronkan dengan kategori induk.');
          return interaction.update({ embeds: [dash.embed], components: dash.components });
        } catch (err) {
          return interaction.reply({ content: `Gagal menyinkronkan izin: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      if (selected === 'clone_channel') {
        try {
          const cloned = await targetChannel.clone({
            name: `${targetChannel.name}-copy`.slice(0, 100),
            reason: `Duplikasi saluran oleh ${interaction.user.tag}`,
          });
          sendLog('CLONE CHANNEL', `Duplikasi saluran #${targetChannel.name} -> #${cloned.name}`);
          const dash = buildChannelDashboard(interaction.guildId, interaction.guild, cloned, 'main', `Saluran "${cloned.name}" berhasil diduplikasi.`);
          return interaction.update({ embeds: [dash.embed], components: dash.components });
        } catch (err) {
          return interaction.reply({ content: `Gagal menduplikasi saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }
    }

    // ==========================================
    // 5. SLOWMODE SELECT (chan_slow_menu)
    // ==========================================
    if (actionType === 'chan_slow_menu') {
      const seconds = parseInt(interaction.values[0], 10);
      try {
        await targetChannel.setRateLimitPerUser(seconds, `Slowmode oleh ${interaction.user.tag}`);
        sendLog('SET SLOWMODE', `Slowmode #${targetChannel.name}: ${seconds}s`);
        const dash = buildChannelDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          seconds === 0 ? 'Slowmode dimatikan.' : `Slowmode diatur ke ${seconds} detik.`
        );
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal mengatur slowmode: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    // ==========================================
    // 6. PINDAH KATEGORI SELECT (chan_cat_menu)
    // ==========================================
    if (actionType === 'chan_cat_menu') {
      const selectedCatId = interaction.values[0];
      try {
        if (selectedCatId === 'none') {
          await targetChannel.setParent(null, { lockPermissions: false });
          const dash = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Saluran dipindahkan ke Root (tanpa kategori).');
          return interaction.update({ embeds: [dash.embed], components: dash.components });
        }

        const parentCat = interaction.guild.channels.cache.get(selectedCatId);
        await targetChannel.setParent(selectedCatId, { lockPermissions: false });
        const dash = buildChannelDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          `Saluran dipindahkan ke kategori "${parentCat?.name || selectedCatId}".`
        );
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal memindahkan kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }
  },
};
