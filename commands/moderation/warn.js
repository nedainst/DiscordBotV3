const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getWarnings, addWarning, removeWarning, getServerConfig } = require('../../config/database.js');
const { LogManager } = require('../../utils/logManager.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Sistem peringatan (warning) untuk anggota server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Berikan peringatan baru kepada member')
        .addUserOption((opt) => opt.setName('target').setDescription('Member yang diperingatkan').setRequired(true))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan peringatan').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Lihat riwayat catatan peringatan seorang member')
        .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin dicek').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Hapus peringatan berdasarkan ID')
        .addUserOption((opt) => opt.setName('target').setDescription('Member terkait').setRequired(true))
        .addStringOption((opt) => opt.setName('warn_id').setDescription('ID Peringatan').setRequired(true))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const targetUser = interaction.options.getUser('target');
    const serverConf = getServerConfig(interaction.guildId);

    if (sub === 'add') {
      const reason = interaction.options.getString('alasan');

      if (targetUser.id === interaction.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.error('Operasi Dibatalkan', 'Anda tidak dapat memperingatkan diri sendiri!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const newWarn = addWarning(interaction.guildId, targetUser.id, {
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        reason,
      });

      const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));
      if (member) {
        member
          .send({
            embeds: [
              BotEmbed.warning(
                'Peringatan Resmi Diterima',
                `Anda menerima peringatan resmi di **${interaction.guild.name}**.\n**Alasan:** ${reason}\n**ID:** \`${newWarn.id}\``
              ),
            ],
          })
          .catch(() => {});
      }

      await interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Peringatan Berhasil Diberikan',
            `**Target:** ${targetUser} (\`${targetUser.id}\`)\n**Alasan:** ${reason}\n**ID Peringatan:** \`${newWarn.id}\``
          ),
        ],
      });

      // Kirim Log Moderasi Terpadu
      await LogManager.logModeration(interaction.guild, {
        action: 'WARN',
        moderator: interaction.user,
        target: targetUser,
        reason,
        fields: [{ name: 'Warn ID', value: `\`${newWarn.id}\``, inline: true }],
      });
    } else if (sub === 'list') {
      const warnings = getWarnings(interaction.guildId, targetUser.id);

      if (!warnings || warnings.length === 0) {
        return interaction.reply({
          embeds: [
            BotEmbed.info(
              'Riwayat Peringatan Bersih',
              `${targetUser} (\`${targetUser.id}\`) tidak memiliki catatan peringatan di server ini.`
            ),
          ],
        });
      }

      const listEmbed = new EmbedBuilder()
        .setColor(config.colors.warning)
        .setTitle(`📋 Riwayat Peringatan: ${targetUser.tag}`)
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
        .setDescription(`Total Peringatan: **${warnings.length}**`)
        .setTimestamp();

      warnings.forEach((w, index) => {
        listEmbed.addFields({
          name: `#${index + 1} • ID: ${w.id}`,
          value: `**Alasan:** ${w.reason}\n**Moderator:** <@${w.moderatorId}>\n**Waktu:** <t:${Math.floor(new Date(w.timestamp).getTime() / 1000)}:R>`,
          inline: false,
        });
      });

      return interaction.reply({ embeds: [listEmbed] });
    } else if (sub === 'remove') {
      const warnId = interaction.options.getString('warn_id');
      const removed = removeWarning(interaction.guildId, targetUser.id, warnId);

      if (!removed) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Peringatan Tidak Ditemukan',
              `Tidak ada catatan peringatan dengan ID \`${warnId}\` untuk ${targetUser}.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Peringatan Dihapus',
            `Peringatan dengan ID \`${warnId}\` untuk ${targetUser} telah berhasil dihapus oleh ${interaction.user}.`
          ),
        ],
      });
    }
  },
};

