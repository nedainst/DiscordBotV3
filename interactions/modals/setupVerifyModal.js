const { MessageFlags, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  customId: 'setup_verify_modal', // Matches the base ID before the pipe

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // Parse ID
    // customId format: setup_verify_modal|channelId|roleId|logChannelId
    const parts = interaction.customId.split('|');
    const targetChannelId = parts[1];
    const verifyRoleId = parts[2];
    const logChannelId = parts[3] === 'none' ? null : parts[3];

    // Ambil input dari user
    const panelTitle = interaction.fields.getTextInputValue('panel_title');
    const panelDesc = interaction.fields.getTextInputValue('panel_desc');
    const buttonLabel = interaction.fields.getTextInputValue('button_label');

    const { getServerConfig } = require('../../config/database.js');
    const currentConfig = getServerConfig(interaction.guildId);

    // Ambil object channel tujuan
    const targetChannel = interaction.guild.channels.cache.get(targetChannelId);
    if (!targetChannel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Gagal', 'Channel yang dipilih sudah tidak ada atau bot tidak punya akses.')],
      });
    }

    // Jika sebelumnya sudah ada panel verifikasi, hapus pesan lama agar channel tetap rapi
    if (currentConfig.verifyMessageId && currentConfig.verifyChannel) {
      try {
        const oldChannel = interaction.guild.channels.cache.get(currentConfig.verifyChannel);
        if (oldChannel) {
          const oldMsg = await oldChannel.messages.fetch(currentConfig.verifyMessageId).catch(() => null);
          if (oldMsg) {
            await oldMsg.delete().catch(() => {});
          }
        }
      } catch (err) {
        // Abaikan jika pesan lama sudah dihapus manual
      }
    }

    // Desain Embed Panel Interaktif sesuai Kustomisasi
    const panelEmbed = new EmbedBuilder()
      .setColor(config.colors.primary)
      .setTitle(panelTitle)
      .setDescription(panelDesc)
      .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
      .setFooter({
        text: `${interaction.guild.name} • Sistem Keamanan Terpadu`,
        iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTimestamp();

    // Tombol Interaktif
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('verify_start_btn')
        .setLabel(buttonLabel)
        .setStyle(ButtonStyle.Success)
        .setEmoji('🛡️')
    );

    try {
      const sentMessage = await targetChannel.send({
        embeds: [panelEmbed],
        components: [row],
      });

      // Simpan ke konfigurasi (termasuk ID pesan panel)
      updateServerConfig(interaction.guildId, {
        verifyChannel: targetChannelId,
        verifyRole: verifyRoleId,
        verifyMessageId: sentMessage.id,
        ...(logChannelId ? { logVerifyChannel: logChannelId, logChannel: logChannelId } : {}),
      });

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Panel Verifikasi Berhasil Dipasang!',
            `Panel verifikasi telah berhasil dibuat dengan kustomisasi Anda dan dikirimkan ke channel <#${targetChannelId}>.\n\n` +
              `• **Role Verifikasi:** <@&${verifyRoleId}>\n` +
              `• **Channel Log:** ${logChannelId ? `<#${logChannelId}>` : '_Mengikuti setting log server_'}`
          ),
        ],
      });
    } catch (error) {
      console.error('[SETUP VERIFY ERROR]', error);
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Gagal Mengirim Panel',
            `Bot tidak dapat mengirim pesan ke channel <#${targetChannelId}>. Pastikan bot memiliki izin **Send Messages**, **Embed Links**, dan **View Channel**!`
          ),
        ],
      });
    }
  },
};
