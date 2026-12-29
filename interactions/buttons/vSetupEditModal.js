const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');
const { tempVoiceChannels, saveTempVoiceChannels } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: ['v_cfg_edit_modal', 'v_cfg_defaults_modal', 'v_cfg_cleanup'],

  async execute(interaction) {
    const cfg = getServerConfig(interaction.guildId);

    // 1. Modal Tampilan Panel Control Deck
    if (interaction.customId === 'v_cfg_edit_modal') {
      const modal = new ModalBuilder()
        .setCustomId('v_setup_modal')
        .setTitle('Tampilan Panel Temp Voice');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('txt_v_title')
            .setLabel('Judul Panel (Opsional, kosong = otomatis)')
            .setStyle(TextInputStyle.Short)
            .setValue(cfg.voicePanelTitle || '')
            .setPlaceholder('Kosongkan untuk: Control Deck • Nama Room')
            .setRequired(false)
            .setMaxLength(150)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('txt_v_desc')
            .setLabel('Deskripsi Panel (Opsional)')
            .setStyle(TextInputStyle.Paragraph)
            .setValue(cfg.voicePanelDesc || '')
            .setPlaceholder('Kosongkan untuk memakai deskripsi standar yang ringkas')
            .setRequired(false)
            .setMaxLength(1000)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('txt_v_footer')
            .setLabel('Teks Footer')
            .setStyle(TextInputStyle.Short)
            .setValue(cfg.voicePanelFooter || '')
            .setRequired(false)
            .setMaxLength(150)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('txt_v_color')
            .setLabel('Warna Aksen Hex (contoh: #2B2D31)')
            .setStyle(TextInputStyle.Short)
            .setValue(cfg.voicePanelColor || '#2B2D31')
            .setRequired(false)
            .setMaxLength(7)
        )
      );

      return interaction.showModal(modal);
    }

    // 2. Modal Pengaturan Default Room Baru
    if (interaction.customId === 'v_cfg_defaults_modal') {
      const maxKbps = Math.round((interaction.guild.maximumBitrate || 96000) / 1000);
      const currentKbps = Math.round((cfg.voiceDefaultBitrate || 64000) / 1000);

      const modal = new ModalBuilder()
        .setCustomId('v_defaults_modal')
        .setTitle('Pengaturan Default Room Voice');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('txt_v_def_name')
            .setLabel('Format Nama Room ({user} = nama member)')
            .setStyle(TextInputStyle.Short)
            .setValue(cfg.voiceDefaultName || 'Room {user}')
            .setPlaceholder('Contoh: Room {user} atau Lounge {user}')
            .setMaxLength(80)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('txt_v_def_limit')
            .setLabel('Batas Anggota Default (0 = bebas, 1-99)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(cfg.voiceDefaultLimit || 0))
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('txt_v_def_bitrate')
            .setLabel(`Bitrate Default (8 - ${maxKbps} kbps)`)
            .setStyle(TextInputStyle.Short)
            .setValue(String(currentKbps))
            .setRequired(true)
        )
      );

      return interaction.showModal(modal);
    }

    // 3. Bersihkan Room Sementara yang Kosong (Ghost Cleanup)
    if (interaction.customId === 'v_cfg_cleanup') {
      await interaction.deferUpdate();
      const guild = interaction.guild;
      let removed = 0;

      for (const [chanId, data] of tempVoiceChannels.entries()) {
        if (data.guildId !== guild.id) continue;
        const ch = guild.channels.cache.get(chanId);
        if (!ch) {
          tempVoiceChannels.delete(chanId);
          removed++;
        } else if (ch.members.filter((m) => !m.user.bot).size === 0) {
          tempVoiceChannels.delete(chanId);
          await ch.delete('Pembersihan room voice kosong via panel admin').catch(() => {});
          removed++;
        }
      }

      if (cfg.tempVoiceCategory) {
        const orphans = guild.channels.cache.filter(
          (c) =>
            c.parentId === cfg.tempVoiceCategory &&
            c.type === ChannelType.GuildVoice &&
            c.id !== cfg.tempVoiceMasterChannel &&
            c.members.filter((m) => !m.user.bot).size === 0
        );
        for (const [, ch] of orphans) {
          tempVoiceChannels.delete(ch.id);
          await ch.delete('Pembersihan room voice kosong via panel admin').catch(() => {});
          removed++;
        }
      }

      saveTempVoiceChannels();

      const dash = buildVoiceDashboard(
        interaction.guildId,
        guild,
        removed > 0
          ? `${removed} room sementara yang kosong berhasil dibersihkan.`
          : 'Tidak ditemukan room kosong — semua saluran sudah bersih.'
      );
      return interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }
  },
};
