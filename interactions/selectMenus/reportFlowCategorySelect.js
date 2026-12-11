const {
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  UserSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const config = require('../../config.json');

const CATEGORY_OPTIONS = {
  spam: { label: 'Spam / Promosi Ilegal', emoji: '📢' },
  harassment: { label: 'Pelecehan / Toxic / Bullying', emoji: '🤬' },
  scam: { label: 'Penipuan / Phishing / Scam', emoji: '🚨' },
  nsfw: { label: 'Konten NSFW / SARA', emoji: '🔞' },
  rules: { label: 'Pelanggaran Aturan Server', emoji: '📜' },
  other: { label: 'Pelanggaran Lainnya', emoji: '❓' },
};

/**
 * Handler untuk StringSelectMenu kategori pada report flow
 * Menyimpan kategori di embed state dan mengupdate UI
 */
module.exports = {
  customId: 'report_flow_select_category',

  async execute(interaction) {
    const selectedCategory = interaction.values[0];
    const catInfo = CATEGORY_OPTIONS[selectedCategory] || CATEGORY_OPTIONS.other;

    // Ambil embed saat ini dan update field kategori
    const currentEmbed = interaction.message.embeds[0];
    const fields = currentEmbed?.fields || [];

    // Cek apakah user target sudah dipilih (dari field ke-1)
    const userField = fields[0]?.value || '';
    const isUserSelected = !userField.includes('Belum dipilih');

    // Ekstrak userId dari field jika ada
    let targetUserId = '_';
    if (isUserSelected) {
      const idMatch = userField.match(/<@(\d{17,20})>/);
      if (idMatch) targetUserId = idMatch[1];
    }

    const updatedEmbed = EmbedBuilder.from(currentEmbed)
      .spliceFields(1, 1, {
        name: '⚖️ Kategori Pelanggaran',
        value: `${catInfo.emoji} **${catInfo.label}**`,
        inline: true,
      });

    // Rebuild components
    const userSelect = new UserSelectMenuBuilder()
      .setCustomId('report_flow_select_user')
      .setPlaceholder('👤 Pilih member yang ingin dilaporkan...')
      .setMinValues(1)
      .setMaxValues(1);

    const categorySelect = new StringSelectMenuBuilder()
      .setCustomId('report_flow_select_category')
      .setPlaceholder('⚖️ Pilih kategori pelanggaran...')
      .addOptions(
        Object.entries(CATEGORY_OPTIONS).map(([value, info]) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(info.label)
            .setValue(value)
            .setEmoji(info.emoji)
            .setDefault(value === selectedCategory)
        )
      );

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`report_flow_btn_next|${targetUserId}|${selectedCategory}`)
        .setLabel('Lanjut ke Detail & Bukti')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📝')
        .setDisabled(!isUserSelected),
      new ButtonBuilder()
        .setCustomId('btn_report_cancel_flow')
        .setLabel('Batalkan')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('❌')
    );

    return interaction.update({
      embeds: [updatedEmbed],
      components: [
        new ActionRowBuilder().addComponents(userSelect),
        new ActionRowBuilder().addComponents(categorySelect),
        actionRow,
      ],
    });
  },
};
