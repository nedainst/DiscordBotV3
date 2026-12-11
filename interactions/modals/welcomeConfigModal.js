const { updateServerConfig } = require('../../config/database.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');
const { resolveDirectMediaUrl } = require('../../utils/mediaResolver.js');

module.exports = {
  customId: [
    'welcome_modal_text',
    'welcome_modal_media',
    'welcome_modal_style',
    'welcome_cfg_modal', // alias backwards-compat
  ],

  async execute(interaction) {
    const customId = interaction.customId;

    // 1. SUBMIT TEKS & JUDUL EMBED
    if (customId === 'welcome_modal_text') {
      const title = interaction.fields.getTextInputValue('txt_welcome_title')?.trim();
      const msg = interaction.fields.getTextInputValue('txt_welcome_msg')?.trim();
      const desc = interaction.fields.getTextInputValue('txt_welcome_desc')?.trim();

      const updates = {};
      if (title !== undefined) updates.welcomeTitle = title || '🎉 SELAMAT DATANG!';
      if (msg !== undefined) updates.welcomeMessage = msg || 'Selamat datang {user} di server **{server}**! 🎉';
      if (desc !== undefined) updates.welcomeDescription = desc;

      updateServerConfig(interaction.guildId, updates);
    }

    // 2. SUBMIT BANNER FOTO / GIF (Pre-resolve URL langsung agar instan 0ms saat pengiriman)
    else if (customId === 'welcome_modal_media') {
      let mediaInput = interaction.fields.getTextInputValue('txt_welcome_media')?.trim() || null;
      if (mediaInput) {
        const direct = await resolveDirectMediaUrl(mediaInput);
        if (direct) mediaInput = direct;
      }
      updateServerConfig(interaction.guildId, {
        welcomeMediaUrl: mediaInput,
      });
    }

    // 3. SUBMIT WARNA & GAYA
    else if (customId === 'welcome_modal_style') {
      let color = interaction.fields.getTextInputValue('txt_welcome_color')?.trim();
      const footer = interaction.fields.getTextInputValue('txt_welcome_footer')?.trim();
      const subtitle = interaction.fields.getTextInputValue('txt_welcome_subtitle')?.trim();

      if (color && !color.startsWith('#')) {
        color = '#' + color;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
        color = '#5865F2';
      }

      updateServerConfig(interaction.guildId, {
        welcomeColor: color,
        welcomeFooter: footer || '{server} • Selamat Datang!',
        welcomeSubtitle: subtitle || '',
      });
    }

    // 4. BACKWARDS-COMPATIBILITY: MODAL LAMA
    else if (customId === 'welcome_cfg_modal') {
      const title = interaction.fields.getTextInputValue('txt_welcome_title')?.trim();
      const subtitle = interaction.fields.getTextInputValue('txt_welcome_subtitle')?.trim() || '';
      const message = interaction.fields.getTextInputValue('txt_welcome_message')?.trim();
      let color = interaction.fields.getTextInputValue('txt_welcome_color')?.trim();
      const customBg = interaction.fields.getTextInputValue('txt_welcome_bg')?.trim();

      if (color && !color.startsWith('#')) color = '#' + color;
      if (!/^#[0-9A-Fa-f]{6}$/.test(color)) color = '#5865F2';

      updateServerConfig(interaction.guildId, {
        welcomeTitle: title || '🎉 SELAMAT DATANG!',
        welcomeSubtitle: subtitle,
        welcomeMessage: message || 'Selamat datang {user} di server **{server}**! 🎉',
        welcomeColor: color,
        welcomeCustomBg: customBg || null,
        welcomeMediaUrl: customBg || null,
      });
    }

    const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);
    const navRow = interaction.message?.components?.find(
      (row) => row.components[0]?.customId === 'setup_main_menu'
    );
    if (navRow && dashboard.components.length < 5) {
      dashboard.components.unshift(navRow);
    }

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
