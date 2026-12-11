const {
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
  EmbedBuilder,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  createReport,
  updateReport,
  buildReportStaffEmbed,
  buildReportStaffComponents,
  REPORT_CATEGORIES,
} = require('../../utils/reportManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('report')
    .setDescription('Laporkan pelanggaran member atau pesan secara rahasia kepada tim moderator')
    .addSubcommand((sub) =>
      sub
        .setName('user')
        .setDescription('Laporkan anggota yang melakukan pelanggaran aturan')
        .addUserOption((opt) =>
          opt
            .setName('target')
            .setDescription('Member yang ingin dilaporkan')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Jenis kategori pelanggaran')
            .setRequired(true)
            .addChoices(
              { name: '📢 Spam / Promosi Ilegal / DM Promo', value: 'spam' },
              { name: '🤬 Pelecehan / Kata Kasar / Toxic / Bullying', value: 'harassment' },
              { name: '🚨 Penipuan / Phishing / Akun Palsu', value: 'scam' },
              { name: '🔞 Konten Tidak Senonoh (NSFW) / SARA', value: 'nsfw' },
              { name: '📜 Pelanggaran Aturan Server', value: 'rules' },
              { name: '❓ Pelanggaran Lainnya', value: 'other' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('alasan')
            .setDescription('Kronologi dan detail lengkap kejadian')
            .setRequired(true)
            .setMinLength(5)
            .setMaxLength(1000)
        )
        .addAttachmentOption((opt) =>
          opt
            .setName('bukti_gambar')
            .setDescription('Unggah tangkapan layar (screenshot) sebagai bukti langsung')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('bukti_tautan')
            .setDescription('Tautan pesan Discord atau tautan gambar eksternal')
            .setRequired(false)
            .setMaxLength(300)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('pesan')
        .setDescription('Laporkan pesan yang melanggar aturan via ID atau tautan pesan')
        .addStringOption((opt) =>
          opt
            .setName('tautan_atau_id')
            .setDescription('Tautan pesan Discord (https://discord.com/channels/...) atau ID Pesan')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Jenis kategori pelanggaran pesan')
            .setRequired(true)
            .addChoices(
              { name: '📢 Spam / Promosi Ilegal', value: 'spam' },
              { name: '🤬 Pelecehan / Toxic / SARA', value: 'harassment' },
              { name: '🚨 Phishing / Link Berbahaya / Penipuan', value: 'scam' },
              { name: '🔞 Konten NSFW / Gambar Tak Pantas', value: 'nsfw' },
              { name: '📜 Pelanggaran Aturan Server', value: 'rules' },
              { name: '❓ Lainnya', value: 'other' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('alasan')
            .setDescription('Penjelasan mengapa pesan ini dilaporkan')
            .setRequired(true)
            .setMinLength(5)
            .setMaxLength(1000)
        )
        .addAttachmentOption((opt) =>
          opt
            .setName('bukti_gambar')
            .setDescription('Unggah screenshot tambahan')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('form')
        .setDescription('Buka formulir popup modal interaktif untuk membuat laporan')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    // 1. Subcommand Form: Menampilkan Multi-Step Flow Interaktif
    if (sub === 'form') {
      const { UserSelectMenuBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

      const embed = new EmbedBuilder()
        .setColor(config.colors.danger || '#ED4245')
        .setTitle('🚨 Formulir Laporan Pelanggaran — Langkah 1')
        .setDescription(
          `Silakan pilih **member yang ingin dilaporkan** dan **kategori pelanggaran** dari menu dropdown di bawah.\n\n` +
          `> 🔒 *Laporan Anda bersifat rahasia dan hanya dapat dilihat oleh tim staff/moderator.*\n` +
          `> 💡 *Setelah memilih, klik tombol **Lanjut ke Detail** untuk mengisi keterangan.*`
        )
        .addFields(
          { name: '👤 Target Terlapor', value: '`Belum dipilih — Pilih dari dropdown di bawah`', inline: true },
          { name: '⚖️ Kategori Pelanggaran', value: '`Belum dipilih — Pilih dari dropdown di bawah`', inline: true }
        )
        .setFooter({ text: 'Formulir Laporan Interaktif • Langkah 1 dari 2' })
        .setTimestamp();

      const userSelect = new UserSelectMenuBuilder()
        .setCustomId('report_flow_select_user')
        .setPlaceholder('👤 Pilih member yang ingin dilaporkan...')
        .setMinValues(1)
        .setMaxValues(1);

      const categorySelect = new StringSelectMenuBuilder()
        .setCustomId('report_flow_select_category')
        .setPlaceholder('⚖️ Pilih kategori pelanggaran...')
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel('Spam / Promosi Ilegal / DM Promo').setValue('spam').setDescription('Penyebaran spam, iklan, atau promosi tanpa izin').setEmoji('📢'),
          new StringSelectMenuOptionBuilder().setLabel('Pelecehan / Toxic / Bullying').setValue('harassment').setDescription('Kata kasar, intimidasi, atau pelecehan verbal').setEmoji('🤬'),
          new StringSelectMenuOptionBuilder().setLabel('Penipuan / Phishing / Scam').setValue('scam').setDescription('Percobaan penipuan, link phishing, atau akun palsu').setEmoji('🚨'),
          new StringSelectMenuOptionBuilder().setLabel('Konten NSFW / SARA').setValue('nsfw').setDescription('Konten tidak senonoh, pornografi, atau SARA').setEmoji('🔞'),
          new StringSelectMenuOptionBuilder().setLabel('Pelanggaran Aturan Server').setValue('rules').setDescription('Melanggar peraturan atau ketentuan server').setEmoji('📜'),
          new StringSelectMenuOptionBuilder().setLabel('Pelanggaran Lainnya').setValue('other').setDescription('Jenis pelanggaran di luar kategori di atas').setEmoji('❓')
        );

      const actionRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('report_flow_btn_next')
          .setLabel('Lanjut ke Detail & Bukti')
          .setStyle(ButtonStyle.Success)
          .setEmoji('📝')
          .setDisabled(true), // Disabled sampai user & category terpilih
        new ButtonBuilder()
          .setCustomId('btn_report_cancel_flow')
          .setLabel('Batalkan')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('❌')
      );

      return interaction.reply({
        embeds: [embed],
        components: [
          new ActionRowBuilder().addComponents(userSelect),
          new ActionRowBuilder().addComponents(categorySelect),
          actionRow,
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Subcommand User & Pesan
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const serverConfig = getServerConfig(interaction.guildId);
    const targetChannelId =
      serverConfig.reportChannel || serverConfig.logModChannel || serverConfig.logChannel;

    if (!targetChannelId) {
      return interaction.editReply({
        embeds: [
          BotEmbed.warning(
            'Saluran Laporan Belum Dikonfigurasi',
            'Administrator server belum mengatur saluran pengaduan laporan.\nSilakan hubungi administrator atau minta mereka menjalankan `/setup-report`.'
          ),
        ],
      });
    }

    const reportChan = interaction.guild.channels.cache.get(targetChannelId);
    if (!reportChan) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Saluran Laporan Tidak Ditemukan',
            'Saluran log laporan yang dikonfigurasi tidak dapat ditemukan atau bot tidak memiliki izin mengaksesnya.'
          ),
        ],
      });
    }

    let reportData = null;

    if (sub === 'user') {
      const targetUser = interaction.options.getUser('target');
      const category = interaction.options.getString('kategori');
      const reason = interaction.options.getString('alasan');
      const proofImage = interaction.options.getAttachment('bukti_gambar');
      const proofUrl = interaction.options.getString('bukti_tautan');

      // Validasi target
      if (targetUser.id === interaction.user.id) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Target Tidak Valid',
              'Anda tidak dapat melaporkan diri Anda sendiri!'
            ),
          ],
        });
      }

      if (targetUser.id === interaction.client.user.id) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Target Tidak Valid',
              'Anda tidak dapat melaporkan bot sistem ini!'
            ),
          ],
        });
      }

      const targetMember = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));

      reportData = {
        guildId: interaction.guildId,
        type: 'user',
        reporterId: interaction.user.id,
        reporterTag: interaction.user.tag,
        reporterAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
        targetId: targetUser.id,
        targetTag: targetUser.tag,
        targetAvatar: targetUser.displayAvatarURL({ dynamic: true }),
        category,
        reason,
        proofUrl: proofUrl || null,
        proofAttachment: proofImage?.url || null,
        targetMember,
      };
    } else if (sub === 'pesan') {
      const messageInput = interaction.options.getString('tautan_atau_id').trim();
      const category = interaction.options.getString('kategori');
      const reason = interaction.options.getString('alasan');
      const proofImage = interaction.options.getAttachment('bukti_gambar');

      // Ekstrak channelId dan messageId jika format URL
      let targetMessage = null;
      let targetMessageUrl = null;

      const urlMatch = messageInput.match(/channels\/(\d+)\/(\d+)\/(\d+)/);
      if (urlMatch) {
        const [, , cId, mId] = urlMatch;
        const msgChannel = interaction.guild.channels.cache.get(cId);
        if (msgChannel) {
          targetMessage = await msgChannel.messages.fetch(mId).catch(() => null);
          targetMessageUrl = messageInput;
        }
      } else if (/^\d{17,20}$/.test(messageInput)) {
        // Cari di channel saat ini terlebih dahulu
        targetMessage = await interaction.channel.messages.fetch(messageInput).catch(() => null);
        if (targetMessage) {
          targetMessageUrl = targetMessage.url;
        }
      }

      const targetAuthor = targetMessage?.author || null;

      if (targetAuthor && targetAuthor.id === interaction.user.id) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Target Tidak Valid',
              'Anda tidak dapat melaporkan pesan Anda sendiri!'
            ),
          ],
        });
      }

      const targetMember = targetAuthor
        ? (interaction.guild.members.cache.get(targetAuthor.id) || (await interaction.guild.members.fetch(targetAuthor.id).catch(() => null)))
        : null;

      reportData = {
        guildId: interaction.guildId,
        type: 'message',
        reporterId: interaction.user.id,
        reporterTag: interaction.user.tag,
        reporterAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
        targetId: targetAuthor ? targetAuthor.id : 'unknown',
        targetTag: targetAuthor ? targetAuthor.tag : 'Pengirim Tidak Dikenal',
        targetAvatar: targetAuthor ? targetAuthor.displayAvatarURL({ dynamic: true }) : null,
        category,
        reason,
        proofUrl: targetMessageUrl || messageInput,
        proofAttachment: proofImage?.url || targetMessage?.attachments?.first()?.url || null,
        messageId: targetMessage?.id || (urlMatch ? urlMatch[3] : null),
        channelId: targetMessage?.channelId || (urlMatch ? urlMatch[2] : null),
        messageContent: targetMessage?.content || null,
        messageUrl: targetMessageUrl || null,
        targetMember,
      };
    }

    try {
      // Simpan laporan ke database terkelola
      const createdReport = createReport(reportData);

      // Siapkan embed dan komponen staf
      const staffEmbed = buildReportStaffEmbed(
        createdReport,
        reportData.targetMember,
        interaction.guild
      );
      const staffComponents = buildReportStaffComponents(createdReport);

      let contentPing = null;
      if (serverConfig.reportStaffRole && serverConfig.reportPingStaff !== false) {
        contentPing = `🚨 <@&${serverConfig.reportStaffRole}> **Laporan Baru Masuk [${createdReport.id}]**`;
      }

      const sentMsg = await reportChan.send({
        content: contentPing,
        embeds: [staffEmbed],
        components: staffComponents,
      });

      // Update referensi ID pesan di log
      updateReport(createdReport.id, {
        logChannelId: reportChan.id,
        logMessageId: sentMsg.id,
      });

      // Jika auto-thread aktif, buat thread investigasi khusus staf
      if (serverConfig.reportAutoThread) {
        try {
          const thread = await sentMsg.startThread({
            name: `🧵 Investigasi #${createdReport.id} - ${createdReport.targetTag}`,
            autoArchiveDuration: 1440,
          });

          await thread.send({
            embeds: [
              new EmbedBuilder()
                .setColor(config.colors.primary)
                .setTitle(`🛡️ Ruang Diskusi Investigasi #${createdReport.id}`)
                .setDescription(
                  `Thread khusus tim staf untuk membahas laporan kasus ini secara internal.\n\n` +
                    `• **Pelapor:** <@${createdReport.reporterId}>\n` +
                    `• **Terlapor:** <@${createdReport.targetId}>\n` +
                    `• **Kategori:** \`${REPORT_CATEGORIES[createdReport.category]?.label || createdReport.category}\``
                )
                .setFooter({ text: 'Semua tindakan dapat dieksekusi langsung melalui panel tombol di atas.' }),
            ],
          });

          updateReport(createdReport.id, { threadId: thread.id });
        } catch (thErr) {
          console.warn('[REPORT AUTO-THREAD WARN]', thErr.message);
        }
      }

      // Berikan konfirmasi aman kepada pelapor
      const successEmbed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('✅ Laporan Berhasil Dikirimkan')
        .setDescription(
          `Terima kasih! Pengaduan Anda telah terdaftar dengan ID Kasus **\`#${createdReport.id}\`** dan diteruskan secara rahasia kepada tim staf moderator.\n\n` +
            `🔒 **Privasi & Kerahasiaan Terjamin:**\n` +
            `Identitas Anda tidak akan pernah dibocorkan kepada pihak terlapor. Tim staf akan segera meninjau bukti dan mengambil tindakan yang diperlukan.`
        )
        .addFields(
          { name: '🎯 Terlapor', value: `<@${createdReport.targetId}>`, inline: true },
          {
            name: '⚖️ Kategori',
            value: REPORT_CATEGORIES[createdReport.category]?.label || createdReport.category,
            inline: true,
          },
          { name: '📋 ID Kasus', value: `\`#${createdReport.id}\``, inline: true }
        )
        .setFooter({ text: 'Anda akan menerima notifikasi otomatis ketika laporan telah selesai diproses.' })
        .setTimestamp();

      return interaction.editReply({ embeds: [successEmbed] });
    } catch (err) {
      console.error('[REPORT SUBMIT ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error('Gagal Mengirim Laporan', `Terjadi kendala sistem: ${err.message}`),
        ],
      });
    }
  },
};
