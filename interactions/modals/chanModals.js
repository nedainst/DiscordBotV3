const { ChannelType, PermissionFlagsBits } = require('discord.js');
const {
  buildChannelDashboard,
  buildCategoryDashboard,
  buildChannelOverviewDashboard,
} = require('../../utils/channelDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: [
    'chan_modal_name',
    'chan_modal_topic',
    'chan_modal_voice',
    'chan_modal_create',
    'cat_modal_create',
    'cat_modal_name',
  ],

  async execute(interaction) {
    // 1. Validasi Keamanan Eksekutor
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: '⛔ **Akses Ditolak:** Anda tidak memiliki izin **Manage Channels** atau **Administrator** untuk melakukan tindakan ini!',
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

    const parts = interaction.customId.split('|');
    const modalType = parts[0];
    const targetId = parts[1];

    const sendLog = (title, targetChan, reason, fields = []) => {
      try {
        const dbConfig = getServerConfig(interaction.guildId);
        if (dbConfig.logChannel) {
          const logChan = interaction.guild.channels.cache.get(dbConfig.logChannel);
          if (logChan) {
            logChan.send({
              embeds: [
                BotEmbed.modLog(title, interaction.user, targetChan, reason, fields, interaction.guild),
              ],
            }).catch(() => {});
          }
        }
      } catch (err) {
        console.error('[AUDIT LOG ERROR]', err);
      }
    };

    // 2. Modal Ubah Nama Saluran
    if (modalType === 'chan_modal_name') {
      const targetChannel = interaction.guild.channels.cache.get(targetId);
      if (!targetChannel) {
        return interaction.reply({ content: '⚠️ Saluran tidak ditemukan atau sudah dihapus.', ephemeral: true });
      }

      const newName = interaction.fields.getTextInputValue('chan_input_name').trim();
      const oldName = targetChannel.name;

      try {
        await targetChannel.setName(newName, `Diubah oleh ${interaction.user.tag} via Channel Panel`);

        sendLog('RENAME CHANNEL', targetChannel, `Nama saluran diubah dari #${oldName} ke #${newName}`, [
          { name: 'Nama Lama', value: `\`#${oldName}\``, inline: true },
          { name: 'Nama Baru', value: `\`#${newName}\``, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[RENAME ERROR]', err);
        return interaction.reply({
          content: '❌ Gagal mengubah nama saluran. Discord membatasi perubahan nama saluran maksimal 2 kali per 10 menit (Rate Limit). Silakan coba lagi nanti.',
          ephemeral: true,
        });
      }
    }

    // 3. Modal Ubah Topik Saluran
    if (modalType === 'chan_modal_topic') {
      const targetChannel = interaction.guild.channels.cache.get(targetId);
      if (!targetChannel) {
        return interaction.reply({ content: '⚠️ Saluran tidak ditemukan atau sudah dihapus.', ephemeral: true });
      }

      const newTopic = interaction.fields.getTextInputValue('chan_input_topic') || '';

      try {
        await targetChannel.setTopic(newTopic, `Diubah oleh ${interaction.user.tag} via Channel Panel`);

        sendLog('EDIT CHANNEL TOPIC', targetChannel, `Topik saluran #${targetChannel.name} diperbarui`, [
          { name: 'Topik Baru', value: newTopic ? `>>> ${newTopic}` : '*(Dikosongkan)*', inline: false },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal mengubah topik saluran: ${err.message}`, ephemeral: true });
      }
    }

    // 4. Modal Konfigurasi Suara (Bitrate & User Limit)
    if (modalType === 'chan_modal_voice') {
      const targetChannel = interaction.guild.channels.cache.get(targetId);
      if (!targetChannel) {
        return interaction.reply({ content: '⚠️ Saluran tidak ditemukan atau sudah dihapus.', ephemeral: true });
      }

      const rawBitrate = parseInt(interaction.fields.getTextInputValue('chan_input_bitrate'), 10) || 64;
      const rawLimit = parseInt(interaction.fields.getTextInputValue('chan_input_userlimit'), 10) || 0;

      const bitrateBps = Math.min(384000, Math.max(8000, rawBitrate * 1000));
      const userLimit = Math.min(99, Math.max(0, rawLimit));

      try {
        await targetChannel.edit({
          bitrate: bitrateBps,
          userLimit: userLimit,
          reason: `Konfigurasi voice oleh ${interaction.user.tag} via Channel Panel`,
        });

        sendLog('EDIT VOICE SETTINGS', targetChannel, `Pengaturan saluran suara diubah`, [
          { name: 'Bitrate', value: `\`${Math.round(bitrateBps / 1000)} kbps\``, inline: true },
          { name: 'Batas Anggota', value: userLimit === 0 ? 'Tanpa Batas' : `${userLimit} Anggota`, inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal menyimpan pengaturan suara: ${err.message}`, ephemeral: true });
      }
    }

    // 5. Modal Buat Saluran Baru (Mendukung Parent Category)
    if (modalType === 'chan_modal_create') {
      const parentCategoryId = targetId && targetId !== 'root' ? targetId : null;
      const chanName = interaction.fields.getTextInputValue('chan_input_new_name').trim();
      
      // Mengambil type dari customId parts[2]
      const rawType = parseInt(parts[2], 10);
      const topic = (() => {
        try {
          return interaction.fields.getTextInputValue('chan_input_new_topic') || '';
        } catch {
          return '';
        }
      })();

      let type = ChannelType.GuildText;
      if (!isNaN(rawType)) {
        type = rawType;
      }

      try {
        const createOptions = {
          name: chanName,
          type,
          reason: `Dibuat oleh ${interaction.user.tag} via Channel Panel`,
        };

        if (parentCategoryId) {
          createOptions.parent = parentCategoryId;
        }

        if (topic && type === ChannelType.GuildText) {
          createOptions.topic = topic;
        }

        const newChannel = await interaction.guild.channels.create(createOptions);

        sendLog('CREATE CHANNEL', newChannel, `Saluran baru dibuat (#${newChannel.name})`, [
          { name: 'Nama', value: `${newChannel}`, inline: true },
          { name: 'Tipe', value: `\`${rawType}\``, inline: true },
          { name: 'Kategori', value: parentCategoryId ? `<#${parentCategoryId}>` : 'Root', inline: true },
        ]);

        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, newChannel, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[CREATE CHANNEL ERROR]', err);
        return interaction.reply({ content: `❌ Gagal membuat saluran: ${err.message}`, ephemeral: true });
      }
    }

    // 6. Modal Buat Kategori Baru
    if (modalType === 'cat_modal_create') {
      const catName = interaction.fields.getTextInputValue('cat_input_new_name').trim();

      try {
        const newCategory = await interaction.guild.channels.create({
          name: catName,
          type: ChannelType.GuildCategory,
          reason: `Dibuat oleh ${interaction.user.tag} via Category Panel`,
        });

        sendLog('CREATE CATEGORY', newCategory.name, `Kategori baru dibuat: [${newCategory.name}]`, [
          { name: 'Kategori', value: `📂 **${newCategory.name}** (\`${newCategory.id}\`)`, inline: true },
        ]);

        const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, newCategory, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        console.error('[CREATE CATEGORY ERROR]', err);
        return interaction.reply({ content: `❌ Gagal membuat kategori: ${err.message}`, ephemeral: true });
      }
    }

    // 7. Modal Ubah Nama Kategori
    if (modalType === 'cat_modal_name') {
      const category = interaction.guild.channels.cache.get(targetId);
      if (!category || category.type !== ChannelType.GuildCategory) {
        return interaction.reply({ content: '⚠️ Kategori tidak ditemukan atau sudah dihapus.', ephemeral: true });
      }

      const newName = interaction.fields.getTextInputValue('cat_input_name').trim();
      const oldName = category.name;

      try {
        await category.setName(newName, `Diubah oleh ${interaction.user.tag} via Category Panel`);

        sendLog('RENAME CATEGORY', category.name, `Nama kategori diubah dari [${oldName}] ke [${newName}]`, [
          { name: 'Nama Lama', value: `\`${oldName}\``, inline: true },
          { name: 'Nama Baru', value: `\`${newName}\``, inline: true },
        ]);

        const dashboard = buildCategoryDashboard(interaction.guildId, interaction.guild, category, 'main');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal mengubah nama kategori: ${err.message}`, ephemeral: true });
      }
    }
  },
};
