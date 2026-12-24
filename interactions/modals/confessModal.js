const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const {
  postConfession,
  postConfessionReply,
  CONFESSION_CATEGORIES,
} = require('../../utils/confessionManager.js');
const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: ['confess_modal_new', 'confess_modal_reply', 'confess_modal_cooldown'],

  async execute(interaction) {
    const [baseId, param] = interaction.customId.split('|');

    // 1. Admin mengubah Cooldown dari Dashboard Setup
    if (baseId === 'confess_modal_cooldown') {
      const rawSec = interaction.fields.getTextInputValue('cd_confess_sec').trim();
      const parsed = parseInt(rawSec, 10);

      if (Number.isNaN(parsed) || parsed < 5 || parsed > 3600) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Cooldown Tidak Valid',
              'Masukkan angka antara **5** hingga **3600** detik (contoh: `60`).'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      updateServerConfig(interaction.guildId, { confessionCooldownSec: parsed });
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

    // 2. Member mengirim Menfess baru
    if (baseId === 'confess_modal_new') {
      const categoryKey = CONFESSION_CATEGORIES[param] ? param : 'random';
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
      });

      if (!result.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Mengirim Menfess', result.error)],
        });
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            `💌 Menfess #${result.number} Terkirim!`,
            `Pesan Anda telah dipublikasikan secara anonim.\n🔗 [Lihat Menfess #${result.number}](${result.messageUrl})`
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
