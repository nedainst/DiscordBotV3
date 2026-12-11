const {
  EmbedBuilder,
  ActionRowBuilder,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
} = require('discord.js');
const config = require('../../config.json');

/**
 * Shared function to rebuild giveaway flow components
 */
function rebuildGiveawayFlowComponents(channelId, roleId, winnersCount) {
  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('giveaway_flow_select_channel')
    .setPlaceholder('📍 Pilih channel untuk mengirim giveaway...')
    .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    .setMinValues(1)
    .setMaxValues(1);

  if (channelId && channelId !== '_') {
    channelSelect.setDefaultChannels(channelId);
  }

  const roleSelect = new RoleSelectMenuBuilder()
    .setCustomId('giveaway_flow_select_role')
    .setPlaceholder('🛡️ Role syarat untuk ikut giveaway (opsional)...')
    .setMinValues(0)
    .setMaxValues(1);

  if (roleId && roleId !== '_') {
    roleSelect.setDefaultRoles(roleId);
  }

  const winnersSelect = new StringSelectMenuBuilder()
    .setCustomId('giveaway_flow_select_winners')
    .setPlaceholder('🏆 Pilih jumlah pemenang...')
    .addOptions(
      ...Array.from({ length: 10 }, (_, i) => {
        const num = i + 1;
        return new StringSelectMenuOptionBuilder()
          .setLabel(`${num} Pemenang`)
          .setValue(String(num))
          .setEmoji(num === 1 ? '🥇' : num === 2 ? '🥈' : num === 3 ? '🥉' : '🏆')
          .setDefault(num === Number(winnersCount));
      })
    );

  const actionRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`giveaway_flow_btn_next|${channelId}|${roleId}|${winnersCount}`)
      .setLabel('Lanjut ke Detail Hadiah')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🎁'),
    new ButtonBuilder()
      .setCustomId('btn_giveaway_cancel_flow')
      .setLabel('Batalkan')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('❌')
  );

  return [
    new ActionRowBuilder().addComponents(channelSelect),
    new ActionRowBuilder().addComponents(roleSelect),
    new ActionRowBuilder().addComponents(winnersSelect),
    actionRow,
  ];
}

module.exports = {
  customId: [
    'giveaway_flow_select_channel',
    'giveaway_flow_select_role',
    'giveaway_flow_select_winners',
  ],

  async execute(interaction) {
    const currentEmbed = interaction.message.embeds[0];
    const fields = currentEmbed?.fields || [];

    // Parse current state from the next button's customId
    const nextBtn = interaction.message.components[3]?.components?.[0];
    const btnParts = nextBtn?.customId?.split('|') || ['giveaway_flow_btn_next', interaction.channelId, '_', '1'];
    let channelId = btnParts[1] || interaction.channelId;
    let roleId = btnParts[2] || '_';
    let winnersCount = btnParts[3] || '1';

    const updatedEmbed = EmbedBuilder.from(currentEmbed);

    if (interaction.customId === 'giveaway_flow_select_channel') {
      channelId = interaction.values[0];
      updatedEmbed.spliceFields(0, 1, {
        name: '📍 Channel Tujuan',
        value: `<#${channelId}>`,
        inline: true,
      });
    } else if (interaction.customId === 'giveaway_flow_select_role') {
      if (interaction.values.length === 0) {
        roleId = '_';
        updatedEmbed.spliceFields(1, 1, {
          name: '🛡️ Role Syarat',
          value: '`Tidak ada (semua boleh ikut)`',
          inline: true,
        });
      } else {
        roleId = interaction.values[0];
        updatedEmbed.spliceFields(1, 1, {
          name: '🛡️ Role Syarat',
          value: `<@&${roleId}>`,
          inline: true,
        });
      }
    } else if (interaction.customId === 'giveaway_flow_select_winners') {
      winnersCount = interaction.values[0];
      updatedEmbed.spliceFields(2, 1, {
        name: '🏆 Jumlah Pemenang',
        value: `\`${winnersCount} Pemenang\``,
        inline: true,
      });
    }

    const components = rebuildGiveawayFlowComponents(channelId, roleId, winnersCount);

    return interaction.update({
      embeds: [updatedEmbed],
      components,
    });
  },
};
