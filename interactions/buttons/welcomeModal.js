const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');

module.exports = {
  customId: [
    'welcome_btn_modal_text',
    'welcome_btn_modal', // alias backwards-compat
    'welcome_btn_modal_media',
    'welcome_btn_modal_style',
    'welcome_btn_toggle_thumb',
    'welcome_btn_toggle_dm',
    'welcome_btn_del_media',
    'welcome_btn_reset',
  ],

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    // 1. MODAL EDIT TEKS & JUDUL EMBED
    if (
      interaction.customId === 'welcome_btn_modal_text' ||
      interaction.customId === 'welcome_btn_modal'
    ) {
      const modal = new ModalBuilder()
        .setCustomId('welcome_modal_text')
        .setTitle('📝 Edit Teks & Pesan Sambutan');

      const titleInput = new TextInputBuilder()
        .setCustomId('txt_welcome_title')
        .setLabel('Judul Embed Sambutan')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: 🎉 SELAMAT DATANG DI {server}!')
        .setValue(serverConfig.welcomeTitle || '🎉 SELAMAT DATANG!')
        .setRequired(false)
        .setMaxLength(100);

      const msgInput = new TextInputBuilder()
        .setCustomId('txt_welcome_msg')
        .setLabel('Pesan Tag / Mention Luar')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: Selamat datang {user} di server **{server}**! 🎉')
        .setValue(serverConfig.welcomeMessage || 'Selamat datang {user} di server **{server}**! 🎉')
        .setRequired(true)
        .setMaxLength(250);

      const descInput = new TextInputBuilder()
        .setCustomId('txt_welcome_desc')
        .setLabel('Deskripsi Embed ({user}, {server}, dll)')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Hai {user}, selamat bergabung di {server}!\nKamu adalah member ke-#{memberCount}.')
        .setValue(
          serverConfig.welcomeDescription ||
            'Hai {user}, selamat bergabung di komunitas **{server}**! 🎉\n\n✨ Kamu adalah member ke-**#{memberCount}**\n📜 Silakan baca peraturan server & semoga betah di sini!'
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
    if (interaction.customId === 'welcome_btn_modal_media') {
      const modal = new ModalBuilder()
        .setCustomId('welcome_modal_media')
        .setTitle('🖼️ Pasang Banner Foto / GIF Sambutan');

      const mediaInput = new TextInputBuilder()
        .setCustomId('txt_welcome_media')
        .setLabel('Link GIF Tenor, Direct URL, atau Kata Kunci')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder(
          'Contoh:\nhttps://tenor.com/view/welcome-anime-gif-...\nAtau kata kunci pencarian Tenor: anime welcome'
        )
        .setValue(serverConfig.welcomeMediaUrl || '')
        .setRequired(false)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(mediaInput));

      return interaction.showModal(modal);
    }

    // 3. MODAL EDIT WARNA & FOOTER
    if (interaction.customId === 'welcome_btn_modal_style') {
      const modal = new ModalBuilder()
        .setCustomId('welcome_modal_style')
        .setTitle('🎨 Atur Warna Aksen & Footer Sambutan');

      const colorInput = new TextInputBuilder()
        .setCustomId('txt_welcome_color')
        .setLabel('Kode Warna Hex Aksen (Contoh: #5865F2)')
        .setStyle(TextInputStyle.Short)
        .setValue(serverConfig.welcomeColor || '#5865F2')
        .setRequired(false)
        .setMaxLength(7);

      const footerInput = new TextInputBuilder()
        .setCustomId('txt_welcome_footer')
        .setLabel('Teks Footer Embed')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: {server} • Member #{memberCount}')
        .setValue(serverConfig.welcomeFooter || '{server} • Selamat Datang!')
        .setRequired(false)
        .setMaxLength(100);

      const subtitleInput = new TextInputBuilder()
        .setCustomId('txt_welcome_subtitle')
        .setLabel('Subtitle Kartu Canvas (Jika Mode Canvas)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: Selamat bergabung di komunitas kami!')
        .setValue(serverConfig.welcomeSubtitle || '')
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
    if (interaction.customId === 'welcome_btn_toggle_thumb') {
      const current = serverConfig.welcomeThumbnail || 'member_avatar';
      let next = 'server_icon';
      if (current === 'server_icon') next = 'none';
      else if (current === 'none') next = 'member_avatar';

      updateServerConfig(interaction.guildId, { welcomeThumbnail: next });

      const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);
      const navRow = interaction.message?.components?.find(
        (row) => row.components[0]?.customId === 'setup_main_menu'
      );
      if (navRow && dashboard.components.length < 5) dashboard.components.unshift(navRow);

      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 5. TOGGLE DM
    if (interaction.customId === 'welcome_btn_toggle_dm') {
      const nextDm = !serverConfig.welcomeDmEnabled;
      updateServerConfig(interaction.guildId, { welcomeDmEnabled: nextDm });

      const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);
      const navRow = interaction.message?.components?.find(
        (row) => row.components[0]?.customId === 'setup_main_menu'
      );
      if (navRow && dashboard.components.length < 5) dashboard.components.unshift(navRow);

      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 6. HAPUS MEDIA BANNER
    if (interaction.customId === 'welcome_btn_del_media') {
      updateServerConfig(interaction.guildId, { welcomeMediaUrl: null });

      const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);
      const navRow = interaction.message?.components?.find(
        (row) => row.components[0]?.customId === 'setup_main_menu'
      );
      if (navRow && dashboard.components.length < 5) dashboard.components.unshift(navRow);

      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 7. RESET PENGATURAN SAMBUTAN
    if (interaction.customId === 'welcome_btn_reset') {
      updateServerConfig(interaction.guildId, {
        welcomeMode: 'embed',
        welcomeTitle: '🎉 SELAMAT DATANG!',
        welcomeMessage: 'Selamat datang {user} di server **{server}**! 🎉',
        welcomeDescription:
          'Hai {user}, selamat bergabung di komunitas **{server}**! 🎉\n\n✨ Kamu adalah member ke-**#{memberCount}**\n📜 Silakan baca peraturan server & semoga betah di sini!',
        welcomeColor: '#5865F2',
        welcomeMediaUrl: null,
        welcomeThumbnail: 'member_avatar',
        welcomeFooter: '{server} • Selamat Datang!',
      });

      const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);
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
