const { ChannelType, PermissionFlagsBits, MessageFlags } = require('discord.js');
const {
  buildChannelDashboard,
  buildCategoryDashboard,
  getChannelTypeName,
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
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: 'Anda membutuhkan izin **Manage Channels** atau **Administrator** untuk melakukan tindakan ini.',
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

    const parts = interaction.customId.split('|');
    const modalType = parts[0];
    const targetId = parts[1];

    const sendLog = (title, targetChan, reason, fields = []) => {
      try {
        const dbConfig = getServerConfig(interaction.guildId);
        const logChannelId = dbConfig.logChannel || dbConfig.logModChannel;
        if (!logChannelId) return;
        const logChan = interaction.guild.channels.cache.get(logChannelId);
        if (logChan) {
          logChan
            .send({
              embeds: [BotEmbed.modLog(title, interaction.user, targetChan, reason, fields, interaction.guild)],
            })
            .catch(() => {});
        }
      } catch (_) {}
    };

    if (modalType === 'chan_modal_name') {
      const targetChannel = interaction.guild.channels.cache.get(targetId);
      if (!targetChannel) {
        return interaction.reply({ content: 'Saluran tidak ditemukan atau sudah dihapus.', flags: MessageFlags.Ephemeral });
      }

      const newName = interaction.fields.getTextInputValue('chan_input_name').trim();
      const oldName = targetChannel.name;

      try {
        await targetChannel.setName(newName, `Diubah oleh ${interaction.user.tag}`);
        sendLog('RENAME CHANNEL', targetChannel, `Nama diubah dari ${oldName} ke ${newName}`);
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', `Nama saluran diubah menjadi "${newName}".`);
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (_) {
        return interaction.reply({
          content: 'Gagal mengubah nama saluran. Discord membatasi perubahan nama maksimal 2 kali per 10 menit.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    if (modalType === 'chan_modal_topic') {
      const targetChannel = interaction.guild.channels.cache.get(targetId);
      if (!targetChannel) {
        return interaction.reply({ content: 'Saluran tidak ditemukan atau sudah dihapus.', flags: MessageFlags.Ephemeral });
      }

      const newTopic = interaction.fields.getTextInputValue('chan_input_topic') || '';
      try {
        await targetChannel.setTopic(newTopic, `Diubah oleh ${interaction.user.tag}`);
        sendLog('EDIT CHANNEL TOPIC', targetChannel, `Topik #${targetChannel.name} diperbarui`);
        const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main', 'Topik saluran berhasil diperbarui.');
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal mengubah topik: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (modalType === 'chan_modal_voice') {
      const targetChannel = interaction.guild.channels.cache.get(targetId);
      if (!targetChannel) {
        return interaction.reply({ content: 'Saluran tidak ditemukan atau sudah dihapus.', flags: MessageFlags.Ephemeral });
      }

      const maxBps = interaction.guild.maximumBitrate || 96000;
      const rawBitrate = parseInt(interaction.fields.getTextInputValue('chan_input_bitrate'), 10) || 64;
      const rawLimit = parseInt(interaction.fields.getTextInputValue('chan_input_userlimit'), 10);

      const bitrateBps = Math.min(maxBps, Math.max(8000, rawBitrate * 1000));
      const userLimit = Number.isNaN(rawLimit) ? 0 : Math.min(99, Math.max(0, rawLimit));

      try {
        await targetChannel.edit({
          bitrate: bitrateBps,
          userLimit,
          reason: `Konfigurasi voice oleh ${interaction.user.tag}`,
        });

        sendLog('EDIT VOICE SETTINGS', targetChannel, `Bitrate ${Math.round(bitrateBps / 1000)}kbps, limit ${userLimit}`);
        const dashboard = buildChannelDashboard(
          interaction.guildId,
          interaction.guild,
          targetChannel,
          'main',
          `Bitrate diatur ke ${Math.round(bitrateBps / 1000)} kbps dan batas anggota ${userLimit === 0 ? 'bebas' : `${userLimit} orang`}.`
        );
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal menyimpan pengaturan voice: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (modalType === 'chan_modal_create') {
      const parentCategoryId = targetId && targetId !== 'root' ? targetId : null;
      const chanName = interaction.fields.getTextInputValue('chan_input_new_name').trim();
      const rawType = parseInt(parts[2], 10);
      const type = Number.isNaN(rawType) ? ChannelType.GuildText : rawType;

      let topic = '';
      try {
        topic = interaction.fields.getTextInputValue('chan_input_new_topic') || '';
      } catch (_) {}

      try {
        const createOptions = {
          name: chanName,
          type,
          reason: `Dibuat oleh ${interaction.user.tag}`,
        };
        if (parentCategoryId) createOptions.parent = parentCategoryId;
        if (topic && (type === ChannelType.GuildText || type === ChannelType.GuildAnnouncement || type === ChannelType.GuildForum)) {
          createOptions.topic = topic;
        }

        const newChannel = await interaction.guild.channels.create(createOptions);
        sendLog('CREATE CHANNEL', newChannel, `Saluran baru (${getChannelTypeName(type)}) dibuat`);

        const dashboard = buildChannelDashboard(
          interaction.guildId,
          interaction.guild,
          newChannel,
          'main',
          `Saluran ${getChannelTypeName(type)} "${newChannel.name}" berhasil dibuat.`
        );
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal membuat saluran: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (modalType === 'cat_modal_create') {
      const catName = interaction.fields.getTextInputValue('cat_input_new_name').trim();
      try {
        const newCategory = await interaction.guild.channels.create({
          name: catName,
          type: ChannelType.GuildCategory,
          reason: `Dibuat oleh ${interaction.user.tag}`,
        });
        sendLog('CREATE CATEGORY', newCategory.name, `Kategori baru [${newCategory.name}] dibuat`);
        const dashboard = buildCategoryDashboard(
          interaction.guildId,
          interaction.guild,
          newCategory,
          'main',
          `Kategori "${newCategory.name}" berhasil dibuat.`
        );
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal membuat kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    if (modalType === 'cat_modal_name') {
      const category = interaction.guild.channels.cache.get(targetId);
      if (!category || category.type !== ChannelType.GuildCategory) {
        return interaction.reply({ content: 'Kategori tidak ditemukan atau sudah dihapus.', flags: MessageFlags.Ephemeral });
      }
      const newName = interaction.fields.getTextInputValue('cat_input_name').trim();
      const oldName = category.name;
      try {
        await category.setName(newName, `Diubah oleh ${interaction.user.tag}`);
        sendLog('RENAME CATEGORY', category.name, `Nama diubah dari ${oldName} ke ${newName}`);
        const dashboard = buildCategoryDashboard(
          interaction.guildId,
          interaction.guild,
          category,
          'main',
          `Nama kategori diubah menjadi "${newName}".`
        );
        return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
      } catch (err) {
        return interaction.reply({ content: `Gagal mengubah nama kategori: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }
  },
};
