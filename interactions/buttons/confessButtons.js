const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const {
  CONFESSION_CATEGORIES,
  buildConfessionEmbed,
  buildConfessionButtons,
  buildConfessionPanel,
  toggleLike,
  reportConfession,
} = require('../../utils/confessionManager.js');
const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

function buildNewConfessionModal(categoryKey = 'random') {
  const cat = CONFESSION_CATEGORIES[categoryKey] || CONFESSION_CATEGORIES.random;
  const modal = new ModalBuilder()
    .setCustomId(`confess_modal_new|${cat.key}`)
    .setTitle(`${cat.emoji} Menfess: ${cat.label}`.substring(0, 45));

  const recipientInput = new TextInputBuilder()
    .setCustomId('confess_recipient')
    .setLabel('Untuk Siapa? (Opsional)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Contoh: Seseorang di voice chat, Admin, atau kosongkan...')
    .setRequired(false)
    .setMaxLength(80);

  const contentInput = new TextInputBuilder()
    .setCustomId('confess_content')
    .setLabel('Isi Pesan Menfess Anonim')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Tulis curhatan, salam manis, atau pesan rahasia Anda di sini...')
    .setRequired(true)
    .setMinLength(3)
    .setMaxLength(1800);

  const imageInput = new TextInputBuilder()
    .setCustomId('confess_image')
    .setLabel('Link Gambar / GIF (Opsional)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('https://... (kosongkan jika tidak ada)')
    .setRequired(false)
    .setMaxLength(300);

  modal.addComponents(
    new ActionRowBuilder().addComponents(recipientInput),
    new ActionRowBuilder().addComponents(contentInput),
    new ActionRowBuilder().addComponents(imageInput)
  );

  return modal;
}

module.exports = {
  customId: [
    'confess_btn_new',
    'confess_btn_reply',
    'confess_btn_like',
    'confess_btn_report',
    'confess_setup_toggle',
    'confess_setup_replies',
    'confess_setup_cooldown',
    'confess_setup_panel',
  ],

  async execute(interaction) {
    const [baseId, param] = interaction.customId.split('|');
    const guildId = interaction.guildId;
    const cfg = getServerConfig(guildId);

    // ==========================================
    // ADMIN SETUP CONTROLS (confess_setup_*)
    // ==========================================
    if (baseId === 'confess_setup_toggle') {
      updateServerConfig(guildId, { confessionEnabled: !cfg.confessionEnabled });
      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'confess_setup_replies') {
      const nextAllow = cfg.confessionAllowReplies === false ? true : false;
      updateServerConfig(guildId, { confessionAllowReplies: nextAllow });
      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'confess_setup_cooldown') {
      const modal = new ModalBuilder()
        .setCustomId('confess_modal_cooldown')
        .setTitle('⏱️ Atur Cooldown Menfess');

      const cdInput = new TextInputBuilder()
        .setCustomId('cd_confess_sec')
        .setLabel('Cooldown antar kiriman (detik, 5 - 3600)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(cfg.confessionCooldownSec || 60))
        .setPlaceholder('60')
        .setRequired(true)
        .setMaxLength(4);

      modal.addComponents(new ActionRowBuilder().addComponents(cdInput));
      return interaction.showModal(modal);
    }

    if (baseId === 'confess_setup_panel') {
      const targetChan = cfg.confessionChannel
        ? interaction.guild.channels.cache.get(cfg.confessionChannel) ||
          (await interaction.guild.channels.fetch(cfg.confessionChannel).catch(() => null))
        : null;

      if (!targetChan) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Channel Belum Dipilih',
              'Pilih **Channel Publik Menfess** terlebih dahulu pada dropdown di atas sebelum memasang panel.'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const panel = buildConfessionPanel();
      const sent = await targetChan
        .send({ embeds: [panel.embed], components: panel.components })
        .catch(() => null);

      if (!sent) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Gagal Memasang Panel',
              `Bot tidak memiliki izin mengirim pesan ke <#${targetChan.id}>.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            '📌 Panel Menfess Terpasang!',
            `Panel interaktif Menfess berhasil dikirim ke <#${targetChan.id}>.\n🔗 [Lihat Panel](${sent.url})`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // PUBLIC MEMBER ACTIONS
    // ==========================================
    if (!cfg.confessionEnabled || !cfg.confessionChannel) {
      return interaction.reply({
        content: '⚠️ Fitur Menfess sedang tidak aktif di server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'confess_btn_new') {
      return interaction.showModal(buildNewConfessionModal('random'));
    }

    if (baseId === 'confess_btn_reply') {
      const confessionNumber = param;
      if (cfg.confessionAllowReplies === false) {
        return interaction.reply({
          content: '⚠️ Fitur balasan anonim sedang dinonaktifkan di server ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const modal = new ModalBuilder()
        .setCustomId(`confess_modal_reply|${confessionNumber}`)
        .setTitle(`💬 Balas Anonim Menfess #${confessionNumber}`);

      const replyInput = new TextInputBuilder()
        .setCustomId('confess_reply_content')
        .setLabel('Isi Balasan Anonim Anda')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Tulis tanggapan atau balasan anonim Anda...')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(1500);

      modal.addComponents(new ActionRowBuilder().addComponents(replyInput));
      return interaction.showModal(modal);
    }

    if (baseId === 'confess_btn_like') {
      const confessionNumber = parseInt(param, 10);
      const res = toggleLike(guildId, confessionNumber, interaction.user.id);
      if (!res) {
        return interaction.reply({
          content: `⚠️ Data Menfess #${confessionNumber} sudah terlalu lama atau tidak ditemukan.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const updatedEmbed = buildConfessionEmbed(res.entry);
      const updatedButtons = buildConfessionButtons(res.entry, cfg.confessionAllowReplies !== false);

      await interaction.update({
        embeds: [updatedEmbed],
        components: updatedButtons,
      });

      return interaction
        .followUp({
          content: res.liked
            ? `❤️ Kamu menyukai **Menfess #${confessionNumber}** (Total: **${res.likesCount}** suka).`
            : `💔 Kamu batal menyukai **Menfess #${confessionNumber}** (Total: **${res.likesCount}** suka).`,
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {});
    }

    if (baseId === 'confess_btn_report') {
      const confessionNumber = parseInt(param, 10);
      const result = await reportConfession({
        guild: interaction.guild,
        confessionNumber,
        reporter: interaction.user,
      });

      if (!result.success) {
        return interaction.reply({
          embeds: [BotEmbed.error('Tidak Dapat Melaporkan', result.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            `🚩 Menfess #${confessionNumber} Dilaporkan`,
            'Laporan Anda beserta identitas asli pengirim telah diteruskan ke saluran log rahasia staf untuk ditindaklanjuti.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
