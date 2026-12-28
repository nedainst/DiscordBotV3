const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const {
  postConfession,
  postConfessionReply,
  getDraft,
  clearDraft,
  CONFESSION_CATEGORIES,
} = require('../../utils/confessionManager.js');
const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: ['confess_modal_new', 'confess_modal_draft', 'confess_modal_reply', 'confess_modal_cooldown'],

  async execute(interaction) {
    const [baseId, param] = interaction.customId.split('|');

    // 1. Admin mengubah Cooldown Kirim & Cooldown Balas dari Dashboard Setup
    if (baseId === 'confess_modal_cooldown') {
      const rawPost = interaction.fields.getTextInputValue('cd_confess_sec').trim();
      const rawReply = interaction.fields.getTextInputValue('cd_reply_sec').trim();
      const parsedPost = parseInt(rawPost, 10);
      const parsedReply = parseInt(rawReply, 10);

      if (
        Number.isNaN(parsedPost) || parsedPost < 5 || parsedPost > 3600 ||
        Number.isNaN(parsedReply) || parsedReply < 3 || parsedReply > 3600
      ) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Cooldown Tidak Valid',
              '• **Cooldown Kirim:** angka antara **5 – 3600** detik (contoh: `60`).\n' +
              '• **Cooldown Balas:** angka antara **3 – 3600** detik (contoh: `15`).'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      updateServerConfig(interaction.guildId, {
        confessionCooldownSec: parsedPost,
        confessionReplyCooldownSec: parsedReply,
      });
      const dash = buildConfessionDashboard(interaction.guildId, interaction.guild);

      if (interaction.isFromMessage()) {
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }
      return interaction.reply({
        embeds: [dash.embed],
        components: dash.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // 2. Member mengirim Menfess baru (dari Studio Draft maupun Kirim Cepat)
    if (baseId === 'confess_modal_new' || baseId === 'confess_modal_draft') {
      const draft = baseId === 'confess_modal_draft' ? getDraft(interaction.guildId, interaction.user.id) : null;
      const categoryKey = CONFESSION_CATEGORIES[draft?.categoryKey || param] ? (draft?.categoryKey || param) : 'random';
      const recipient = interaction.fields.getTextInputValue('confess_recipient')?.trim() || null;
      const content = interaction.fields.getTextInputValue('confess_content');
      const imageUrl = interaction.fields.getTextInputValue('confess_image')?.trim() || null;

      const result = await postConfession({
        guild: interaction.guild,
        author: interaction.user,
        content,
        categoryKey,
        recipient,
        imageUrl,
        taggedUserIds: draft?.taggedUserIds || [],
        pingTagged: draft ? draft.pingTagged : true,
        anonymous: draft ? draft.anonymous : true,
        spoiler: draft ? draft.spoiler : false,
      });

      if (!result.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Mengirim Menfess', result.error)],
        });
      }

      if (baseId === 'confess_modal_draft') {
        clearDraft(interaction.guildId, interaction.user.id);
      }

      const extraNote =
        result.skippedOptOutIds?.length > 0
          ? `\n🔕 *Catatan: ${result.skippedOptOutIds.map((id) => `<@${id}>`).join(', ')} mengaktifkan Privasi Tag sehingga tidak ikut di-tag.*`
          : '';

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            `💌 Menfess #${result.number} Terkirim!`,
            `Pesan Anda telah dipublikasikan${draft?.anonymous === false ? '' : ' secara anonim'}.\n` +
            `🔗 [Lihat Menfess #${result.number}](${result.messageUrl})${extraNote}`
          ),
        ],
      });
    }

    // 3. Member membalas Menfess di Thread
    if (baseId === 'confess_modal_reply') {
      const content = interaction.fields.getTextInputValue('confess_reply_content');
      const result = await postConfessionReply({
        guild: interaction.guild,
        author: interaction.user,
        confessionNumber: parseInt(param, 10),
        content,
      });

      if (!result.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Mengirim Balasan', result.error)],
        });
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            '💬 Balasan Anonim Terkirim!',
            `Balasan Anda untuk **Menfess #${result.number}** berhasil dipublikasikan.\n🔗 [Lihat Balasan](${result.messageUrl})`
          ),
        ],
      });
    }
  },
};
