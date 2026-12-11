const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { setSticky, removeSticky, getSticky } = require('../../utils/stickyMessageManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('sticky')
    .setDescription('Pasang pesan tempel (Sticky Message) yang selalu berada di paling bawah channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Pasang atau perbarui Sticky Message di channel ini')
        .addStringOption((opt) =>
          opt.setName('isi').setDescription('Isi pesan sticky (aturan channel, panduan, dll.)').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('judul').setDescription('Judul embed sticky (opsional)').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('warna').setDescription('Kode warna hex opsional (contoh: #F59E0B)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('off').setDescription('Hapus Sticky Message dari channel ini')
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('Cek status Sticky Message di channel ini')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'set') {
      const isi = interaction.options.getString('isi');
      const judul = interaction.options.getString('judul');
      const warna = interaction.options.getString('warna');

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await setSticky(interaction.guildId, interaction.channel, {
        title: judul,
        content: isi,
        color: warna,
      });

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            '📌 Sticky Message Terpasang',
            `Pesan sticky kini aktif di <#${interaction.channelId}> dan akan otomatis berpindah ke paling bawah setiap ada obrolan baru.`
          ),
        ],
      });
    }

    if (sub === 'off') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const removed = await removeSticky(interaction.channel);
      if (!removed) {
        return interaction.editReply({
          embeds: [BotEmbed.info('Tidak Ada Sticky', 'Channel ini tidak memiliki Sticky Message yang aktif.')],
        });
      }
      return interaction.editReply({
        embeds: [BotEmbed.success('Sticky Message Dihapus', `Sticky Message di <#${interaction.channelId}> telah dimatikan.`)],
      });
    }

    const existing = getSticky(interaction.channelId);
    if (!existing) {
      return interaction.reply({
        embeds: [BotEmbed.info('Status Sticky Message', `Channel <#${interaction.channelId}> belum memiliki Sticky Message aktif.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    return interaction.reply({
      embeds: [
        BotEmbed.info(
          '📌 Status Sticky Message Aktif',
          `• **Judul:** ${existing.title}\n• **Warna:** \`${existing.color}\`\n• **Isi:**\n${existing.content.substring(0, 500)}`
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
