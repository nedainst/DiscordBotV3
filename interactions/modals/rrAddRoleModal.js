const { MessageFlags } = require('discord.js');
const {
  getPanel,
  addRoleToPanel,
  buildStudioDashboard,
  parseAndResolveEmoji,
  syncLivePanelMessage,
} = require('../../utils/reactionRoleManager.js');

module.exports = {
  customId: 'rr_modal_add',
  async execute(interaction, client) {
    const parts = interaction.customId.split('|');
    const panelId = parts[1];
    const roleId = parts[2];

    const panel = getPanel(panelId);
    if (!panel) {
      return interaction.reply({
        content: '⚠️ Draf panel ini tidak ditemukan atau telah kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const role = interaction.guild.roles.cache.get(roleId);
    if (!role) {
      return interaction.reply({
        content: '❌ Role yang dipilih sudah tidak ada di server.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const rawEmoji = interaction.fields.getTextInputValue('emoji')?.trim() || '✨';
    const label = interaction.fields.getTextInputValue('label')?.trim() || role.name;
    const styleInput = interaction.fields.getTextInputValue('style')?.trim().toLowerCase() || 'primary';
    const desc = interaction.fields.getTextInputValue('desc')?.trim() || `Dapatkan role @${role.name}`;

    // Respons instan dalam hitungan milidetik agar tidak terkena timeout Discord 3 detik
    await interaction.deferReply({ flags: 64 });

    // Pastikan cache emoji server terisi jika belum ada
    if (interaction.guild?.emojis && interaction.guild.emojis.cache.size === 0) {
      await interaction.guild.emojis.fetch().catch(() => {});
    }

    // Selesaikan emoji (Unicode, Custom Discord <:name:id>, atau nama emoji server)
    const emojiInfo = parseAndResolveEmoji(rawEmoji, interaction.guild, client);

    // Jika admin memasukkan nama custom emoji tapi tidak ditemukan sama sekali di server
    if (emojiInfo.notFound && rawEmoji !== '✨') {
      const serverEmojis = interaction.guild?.emojis?.cache;
      let hint = '';
      if (serverEmojis && serverEmojis.size > 0) {
        const samples = serverEmojis
          .map((e) => `<${e.animated ? 'a' : ''}:${e.name}:${e.id}> \`:${e.name}:\``)
          .slice(0, 8)
          .join(', ');
        hint = `\n\n📌 **Contoh emoji yang terdeteksi di server ini:**\n${samples}`;
      } else {
        hint = `\n\n💡 *Server ini belum memiliki custom emoji yang diunggah di Server Settings ➔ Emoji.*`;
      }

      return interaction.editReply({
        content:
          `⚠️ **Emoji kustom \`${rawEmoji}\` tidak ditemukan di server ini!**${hint}\n\n` +
          `👉 **Cara mudah memasukkan emoji kustom:**\n` +
          `1. Ketik nama emoji yang persis di server (contoh di atas: \`:${emojiInfo.inputName}:\`)\n` +
          `2. Atau di chat Discord, ketik backslash sebelum emoji: \\\`:nama_emoji:\` lalu salin kodenya (misal: \`<:its:123456789>\`)\n` +
          `3. Atau gunakan emoji unicode keyboard biasa (misal: 🎮, 💎, 👑, 🦹‍♂️)`,
      });
    }

    let style = 'Primary';
    if (['green', 'success'].includes(styleInput)) style = 'Success';
    else if (['red', 'danger'].includes(styleInput)) style = 'Danger';
    else if (['gray', 'grey', 'secondary'].includes(styleInput)) style = 'Secondary';

    addRoleToPanel(panelId, {
      roleId: role.id,
      roleName: label,
      emoji: emojiInfo.formatted,
      emojiId: emojiInfo.id,
      emojiName: emojiInfo.name,
      style,
      description: desc,
    });

    if (panel.status === 'active' && panel.messageId) {
      await syncLivePanelMessage(panelId, interaction.guild, client);
    }

    const updatedPanel = getPanel(panelId);
    const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
      updatedPanel,
      interaction.guild
    );

    const syncNote = panel.status === 'active' ? ' dan disinkronkan ke pesan Discord' : ' ke draf';
    return interaction.editReply({
      content: `✅ Role **${label}** (${emojiInfo.display}) berhasil ditambahkan${syncNote}! Lihat pratinjau live di bawah:`,
      embeds: [studioEmbed, previewEmbed],
      components,
    });
  },
};
