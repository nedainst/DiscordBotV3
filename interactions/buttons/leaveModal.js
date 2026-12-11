const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');

module.exports = {
  customId: [
    'leave_btn_modal_text',
    'leave_btn_modal', // alias backwards-compat
    'leave_btn_modal_media',
    'leave_btn_modal_style',
    'leave_btn_toggle_thumb',
    'leave_btn_del_media',
    'leave_btn_reset',
  ],

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    // 1. MODAL EDIT TEKS & JUDUL EMBED
    if (
      interaction.customId === 'leave_btn_modal_text' ||
      interaction.customId === 'leave_btn_modal'
    ) {
      const modal = new ModalBuilder()
        .setCustomId('leave_modal_text')
        .setTitle('📝 Edit Teks & Pesan Perpisahan');

      const titleInput = new TextInputBuilder()
        .setCustomId('txt_leave_title')
        .setLabel('Judul Embed Perpisahan')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: 👋 SAMPAI JUMPA!')
        .setValue(serverConfig.leaveTitle || '👋 SAMPAI JUMPA!')
        .setRequired(false)
        .setMaxLength(100);

      const msgInput = new TextInputBuilder()
        .setCustomId('txt_leave_msg')
        .setLabel('Pesan Tag / Mention Luar')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: Selamat tinggal **{username}**, semoga harimu menyenangkan! 👋')
        .setValue(serverConfig.leaveMessage || 'Selamat tinggal **{username}**, semoga harimu menyenangkan! 👋')
        .setRequired(true)
        .setMaxLength(250);

      const descInput = new TextInputBuilder()
        .setCustomId('txt_leave_desc')
        .setLabel('Deskripsi Embed ({username}, {server}, dll)')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('**{username}** telah meninggalkan {server}.\nSisa anggota: {memberCount}.')
        .setValue(
          serverConfig.leaveDescription ||
            '**{username}** baru saja meninggalkan **{server}**.\n\nSisa anggota server saat ini: **{memberCount}** member.\nTerima kasih atas kebersamaannya! 👋'
        )
        .setRequired(false)
        .setMaxLength(1500);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(msgInput),
        new ActionRowBuilder().addComponents(descInput)
      );

      return interaction.showModal(modal);
    }

    // 2. MODAL PASANG FOTO / GIF (TENOR LINK ATAU DIRECT URL)
    if (interaction.customId === 'leave_btn_modal_media') {
      const modal = new ModalBuilder()
        .setCustomId('leave_modal_media')
        .setTitle('🖼️ Pasang Banner Foto / GIF Perpisahan');

      const mediaInput = new TextInputBuilder()
        .setCustomId('txt_leave_media')
        .setLabel('Link GIF Tenor, Direct URL, atau Kata Kunci')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder(
          'Contoh:\nhttps://tenor.com/view/bye-wave-gif-...\nAtau kata kunci pencarian Tenor: wave goodbye'
        )
        .setValue(serverConfig.leaveMediaUrl || '')
        .setRequired(false)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(mediaInput));

      return interaction.showModal(modal);
    }

    // 3. MODAL EDIT WARNA & FOOTER
    if (interaction.customId === 'leave_btn_modal_style') {
      const modal = new ModalBuilder()
        .setCustomId('leave_modal_style')
        .setTitle('🎨 Atur Warna Aksen & Footer Perpisahan');

      const colorInput = new TextInputBuilder()
        .setCustomId('txt_leave_color')
        .setLabel('Kode Warna Hex Aksen (Contoh: #F43F5E)')
        .setStyle(TextInputStyle.Short)
        .setValue(serverConfig.leaveColor || '#F43F5E')
        .setRequired(false)
        .setMaxLength(7);

      const footerInput = new TextInputBuilder()
        .setCustomId('txt_leave_footer')
        .setLabel('Teks Footer Embed')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: {server} • Sampai Jumpa!')
        .setValue(serverConfig.leaveFooter || '{server} • Sampai Jumpa!')
        .setRequired(false)
        .setMaxLength(100);

      const subtitleInput = new TextInputBuilder()
        .setCustomId('txt_leave_subtitle')
        .setLabel('Subtitle Kartu Canvas (Jika Mode Canvas)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: Terima kasih telah menjadi bagian dari kami!')
        .setValue(serverConfig.leaveSubtitle || '')
        .setRequired(false)
        .setMaxLength(60);

      modal.addComponents(
        new ActionRowBuilder().addComponents(colorInput),
        new ActionRowBuilder().addComponents(footerInput),
        new ActionRowBuilder().addComponents(subtitleInput)
      );

      return interaction.showModal(modal);
    }

    // 4. TOGGLE THUMBNAIL (Avatar -> Server Icon -> None)
    if (interaction.customId === 'leave_btn_toggle_thumb') {
      const current = serverConfig.leaveThumbnail || 'member_avatar';
      let next = 'server_icon';
      if (current === 'server_icon') next = 'none';
      else if (current === 'none') next = 'member_avatar';

      updateServerConfig(interaction.guildId, { leaveThumbnail: next });

      const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);
      const navRow = interaction.message?.components?.find(
        (row) => row.components[0]?.customId === 'setup_main_menu'
      );
      if (navRow && dashboard.components.length < 5) dashboard.components.unshift(navRow);

      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 5. HAPUS MEDIA BANNER
    if (interaction.customId === 'leave_btn_del_media') {
      updateServerConfig(interaction.guildId, { leaveMediaUrl: null });

      const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);
      const navRow = interaction.message?.components?.find(
        (row) => row.components[0]?.customId === 'setup_main_menu'
      );
      if (navRow && dashboard.components.length < 5) dashboard.components.unshift(navRow);

      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 6. RESET PENGATURAN PERPISAHAN
    if (interaction.customId === 'leave_btn_reset') {
      updateServerConfig(interaction.guildId, {
        leaveMode: 'embed',
        leaveTitle: '👋 SAMPAI JUMPA!',
        leaveMessage: 'Selamat tinggal **{username}**, semoga harimu menyenangkan! 👋',
        leaveDescription:
          '**{username}** baru saja meninggalkan **{server}**.\n\nSisa anggota server saat ini: **{memberCount}** member.\nTerima kasih atas kebersamaannya! 👋',
        leaveColor: '#F43F5E',
        leaveMediaUrl: null,
        leaveThumbnail: 'member_avatar',
        leaveFooter: '{server} • Sampai Jumpa!',
      });

      const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);
      const navRow = interaction.message?.components?.find(
        (row) => row.components[0]?.customId === 'setup_main_menu'
      );
      if (navRow && dashboard.components.length < 5) dashboard.components.unshift(navRow);

      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }
  },
};
