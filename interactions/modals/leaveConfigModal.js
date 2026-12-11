const { updateServerConfig } = require('../../config/database.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');
const { resolveDirectMediaUrl } = require('../../utils/mediaResolver.js');

module.exports = {
  customId: [
    'leave_modal_text',
    'leave_modal_media',
    'leave_modal_style',
    'leave_cfg_modal', // alias backwards-compat
  ],

  async execute(interaction) {
    const customId = interaction.customId;

    // 1. SUBMIT TEKS & JUDUL EMBED
    if (customId === 'leave_modal_text') {
      const title = interaction.fields.getTextInputValue('txt_leave_title')?.trim();
      const msg = interaction.fields.getTextInputValue('txt_leave_msg')?.trim();
      const desc = interaction.fields.getTextInputValue('txt_leave_desc')?.trim();

      const updates = {};
      if (title !== undefined) updates.leaveTitle = title || '👋 SAMPAI JUMPA!';
      if (msg !== undefined) updates.leaveMessage = msg || 'Selamat tinggal **{username}**, semoga harimu menyenangkan! 👋';
      if (desc !== undefined) updates.leaveDescription = desc;

      updateServerConfig(interaction.guildId, updates);
    }

    // 2. SUBMIT BANNER FOTO / GIF (Pre-resolve URL langsung agar instan 0ms saat pengiriman)
    else if (customId === 'leave_modal_media') {
      let mediaInput = interaction.fields.getTextInputValue('txt_leave_media')?.trim() || null;
      if (mediaInput) {
        const direct = await resolveDirectMediaUrl(mediaInput);
        if (direct) mediaInput = direct;
      }
      updateServerConfig(interaction.guildId, {
        leaveMediaUrl: mediaInput,
      });
    }

    // 3. SUBMIT WARNA & GAYA
    else if (customId === 'leave_modal_style') {
      let color = interaction.fields.getTextInputValue('txt_leave_color')?.trim();
      const footer = interaction.fields.getTextInputValue('txt_leave_footer')?.trim();
      const subtitle = interaction.fields.getTextInputValue('txt_leave_subtitle')?.trim();

      if (color && !color.startsWith('#')) {
        color = '#' + color;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
        color = '#F43F5E';
      }

      updateServerConfig(interaction.guildId, {
        leaveColor: color,
        leaveFooter: footer || '{server} • Sampai Jumpa!',
        leaveSubtitle: subtitle || '',
      });
    }

    // 4. BACKWARDS-COMPATIBILITY: MODAL LAMA
    else if (customId === 'leave_cfg_modal') {
      const title = interaction.fields.getTextInputValue('txt_leave_title')?.trim();
      const subtitle = interaction.fields.getTextInputValue('txt_leave_subtitle')?.trim() || '';
      const message = interaction.fields.getTextInputValue('txt_leave_message')?.trim();
      let color = interaction.fields.getTextInputValue('txt_leave_color')?.trim();
      const customBg = interaction.fields.getTextInputValue('txt_leave_bg')?.trim();

      if (color && !color.startsWith('#')) color = '#' + color;
      if (!/^#[0-9A-Fa-f]{6}$/.test(color)) color = '#F43F5E';

      updateServerConfig(interaction.guildId, {
        leaveTitle: title || '👋 SAMPAI JUMPA!',
        leaveSubtitle: subtitle,
        leaveMessage: message || 'Selamat tinggal **{username}**, semoga harimu menyenangkan! 👋',
        leaveColor: color,
        leaveCustomBg: customBg || null,
        leaveMediaUrl: customBg || null,
      });
    }

    const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);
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
