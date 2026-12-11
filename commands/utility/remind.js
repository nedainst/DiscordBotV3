const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const {
  parseFlexibleDuration,
  createReminder,
  listUserReminders,
  listGuildScheduled,
  deleteReminder,
} = require('../../utils/reminderManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('remind')
    .setDescription('Buat pengingat pribadi atau pesan terjadwal rutin untuk server')
    .addSubcommand((sub) =>
      sub
        .setName('buat')
        .setDescription('Buat pengingat pribadi (contoh waktu: 15m, 2h, 1d)')
        .addStringOption((opt) =>
          opt.setName('waktu').setDescription('Kapan diingatkan? Contoh: 10m, 2h, 1d, 1h30m').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('pesan').setDescription('Isi pengingat Anda').setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('kirim_ke')
            .setDescription('Lokasi pengiriman pengingat (default: channel ini)')
            .addChoices(
              { name: 'Channel ini', value: 'channel' },
              { name: 'Direct Message (DM)', value: 'dm' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('daftar').setDescription('Lihat daftar pengingat aktif milik Anda')
    )
    .addSubcommand((sub) =>
      sub
        .setName('hapus')
        .setDescription('Batalkan pengingat atau jadwal berdasarkan ID')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('ID pengingat/jadwal (lihat di /remind daftar)').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('jadwal')
        .setDescription('[Admin] Buat pesan terjadwal berulang otomatis di sebuah channel')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Channel tujuan pesan terjadwal')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('interval').setDescription('Interval pengulangan (contoh: 6h, 1d, 7d)').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('pesan').setDescription('Isi pesan pengumuman rutin').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('judul').setDescription('Judul embed pengumuman (opsional)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('jadwal_daftar').setDescription('[Admin] Lihat semua pesan terjadwal aktif di server')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.ManageGuild);

    if (sub === 'buat') {
      const waktu = interaction.options.getString('waktu');
      const pesan = interaction.options.getString('pesan');
      const delivery = interaction.options.getString('kirim_ke') || 'channel';

      const parsed = parseFlexibleDuration(waktu);
      if (!parsed.valid) {
        return interaction.reply({
          embeds: [BotEmbed.error('Format Waktu Salah', parsed.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const existing = listUserReminders(interaction.user.id, interaction.guildId);
      if (existing.length >= 15) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Batas Tercapai', 'Anda sudah memiliki 15 pengingat aktif. Hapus beberapa terlebih dahulu.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const triggerAt = Date.now() + parsed.durationMs;
      const item = createReminder({
        guildId: interaction.guildId,
        channelId: interaction.channelId,
        userId: interaction.user.id,
        message: pesan,
        triggerAt,
        delivery,
        isScheduled: false,
      });

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            '⏰ Pengingat Berhasil Dibuat',
            `Saya akan mengingatkan Anda pada <t:${Math.floor(triggerAt / 1000)}:F> (<t:${Math.floor(triggerAt / 1000)}:R>).\n\n` +
            `• **Isi:** ${item.message}\n` +
            `• **Pengiriman:** ${delivery === 'dm' ? 'Direct Message (DM)' : `<#${interaction.channelId}>`}\n` +
            `• **ID:** \`${item.id}\``
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'daftar') {
      const list = listUserReminders(interaction.user.id, interaction.guildId);
      if (list.length === 0) {
        return interaction.reply({
          embeds: [BotEmbed.info('Daftar Pengingat Kosong', 'Anda belum memiliki pengingat aktif. Gunakan `/remind buat` untuk membuat satu.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const lines = list.map(
        (r) => `• **\`${r.id}\`** — <t:${Math.floor(r.triggerAt / 1000)}:R> (${r.delivery === 'dm' ? 'DM' : `<#${r.channelId}>`})\n  _${r.message.substring(0, 90)}_`
      );

      return interaction.reply({
        embeds: [BotEmbed.info(`⏰ Pengingat Aktif Anda (${list.length})`, lines.join('\n'))],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'hapus') {
      const id = interaction.options.getString('id').trim();
      const res = deleteReminder(id, interaction.user.id, isAdmin);
      if (!res.success) {
        const msg = res.reason === 'FORBIDDEN'
          ? 'Anda tidak memiliki izin untuk menghapus pengingat milik orang lain.'
          : `Pengingat dengan ID \`${id}\` tidak ditemukan.`;
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Menghapus', msg)],
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        embeds: [BotEmbed.success('Pengingat Dihapus', `Pengingat/jadwal dengan ID \`${id}\` berhasil dibatalkan.`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'jadwal') {
      if (!isAdmin) {
        return interaction.reply({
          embeds: [BotEmbed.error('Akses Ditolak', 'Hanya admin dengan izin **Manage Server** yang dapat membuat pesan terjadwal.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const channel = interaction.options.getChannel('channel');
      const intervalStr = interaction.options.getString('interval');
      const pesan = interaction.options.getString('pesan');
      const judul = interaction.options.getString('judul');

      const parsed = parseFlexibleDuration(intervalStr);
      if (!parsed.valid) {
        return interaction.reply({
          embeds: [BotEmbed.error('Format Interval Salah', parsed.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (parsed.durationMs < 5 * 60 * 1000) {
        return interaction.reply({
          embeds: [BotEmbed.error('Interval Terlalu Pendek', 'Interval pesan terjadwal minimal adalah **5 menit** (`5m`).')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const triggerAt = Date.now() + parsed.durationMs;
      const item = createReminder({
        guildId: interaction.guildId,
        channelId: channel.id,
        userId: interaction.user.id,
        title: judul || '📢 Pengumuman Terjadwal',
        message: pesan,
        triggerAt,
        intervalMs: parsed.durationMs,
        isScheduled: true,
        delivery: 'channel',
      });

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            '📅 Pesan Terjadwal Berhasil Dibuat',
            `Pesan rutin akan dikirim ke <#${channel.id}> setiap **${intervalStr}**.\n` +
            `• **Pengiriman Pertama:** <t:${Math.floor(triggerAt / 1000)}:F> (<t:${Math.floor(triggerAt / 1000)}:R>)\n` +
            `• **ID Jadwal:** \`${item.id}\` (gunakan \`/remind hapus id:${item.id}\` untuk menghentikan)`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'jadwal_daftar') {
      if (!isAdmin) {
        return interaction.reply({
          embeds: [BotEmbed.error('Akses Ditolak', 'Hanya admin dengan izin **Manage Server** yang dapat melihat daftar jadwal server.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const list = listGuildScheduled(interaction.guildId);
      if (list.length === 0) {
        return interaction.reply({
          embeds: [BotEmbed.info('Belum Ada Pesan Terjadwal', 'Gunakan `/remind jadwal` untuk membuat pesan otomatis berulang.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const lines = list.map(
        (r) => `• **\`${r.id}\`** — <#${r.channelId}> • Berikutnya: <t:${Math.floor(r.triggerAt / 1000)}:R>\n  **${r.title || 'Pengumuman'}**: _${r.message.substring(0, 80)}_`
      );

      return interaction.reply({
        embeds: [BotEmbed.info(`📅 Pesan Terjadwal Server (${list.length})`, lines.join('\n'))],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
