const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  EmbedBuilder
} = require('discord.js');
const judgeManager = require('../../utils/judgeManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('judge')
    .setDescription('Sistem tribunal dan persidangan terbuka pengadilan komunitas')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    // 1. SUBCOMMAND: MULAI / BUKA SIDANG
    .addSubcommand(sub =>
      sub
        .setName('open')
        .setDescription('Buka sidang pengadilan terbuka untuk mengadili seseorang')
        .addUserOption(opt =>
          opt.setName('terdakwa')
            .setDescription('Member yang akan diadili di muka persidangan')
            .setRequired(true)
        )
        .addStringOption(opt =>
          opt.setName('tuduhan')
            .setDescription('Rincian pelanggaran, fakta tuduhan, atau perkara kasus')
            .setRequired(true)
        )
        .addStringOption(opt =>
          opt.setName('kategori')
            .setDescription('Kategori perkara persidangan')
            .setRequired(false)
            .addChoices(
              { name: '📜 Pelanggaran Aturan Server', value: 'rules' },
              { name: '🚨 Kejahatan & Pelanggaran Berat', value: 'criminal' },
              { name: '💰 Sengketa Perdata & Ekonomi Koin', value: 'civil' },
              { name: '🎭 Sidang Rakyat & Humor Santai', value: 'drama' }
            )
        )
        .addStringOption(opt =>
          opt.setName('bukti')
            .setDescription('Tautan URL bukti perkara (screenshot, link pesan, gambar)')
            .setRequired(false)
        )
        .addIntegerOption(opt =>
          opt.setName('denda')
            .setDescription('Tuntutan denda koin ekonomi jika terbukti bersalah')
            .setMinValue(1)
            .setMaxValue(10000000)
            .setRequired(false)
        )
        .addIntegerOption(opt =>
          opt.setName('durasi')
            .setDescription('Batas durasi waktu musyawarah juri (Menit)')
            .setRequired(false)
            .addChoices(
              { name: '⏱️ 5 Menit', value: 5 },
              { name: '⏱️ 10 Menit', value: 10 },
              { name: '⏱️ 15 Menit', value: 15 },
              { name: '⏱️ 30 Menit', value: 30 },
              { name: '⏱️ 60 Menit (1 Jam)', value: 60 }
            )
        )
        .addUserOption(opt =>
          opt.setName('pengacara')
            .setDescription('Penasihat hukum / pembela yang ditunjuk terdakwa')
            .setRequired(false)
        )
        .addUserOption(opt =>
          opt.setName('jaksa')
            .setDescription('Penuntut umum perkara (default: pembuat sidang)')
            .setRequired(false)
        )
    )
    // 2. SUBCOMMAND: LIHAT SIDANG AKTIF
    .addSubcommand(sub =>
      sub
        .setName('list')
        .setDescription('Lihat daftar seluruh sesi sidang yang sedang aktif di server')
    )
    // 3. SUBCOMMAND: BUKU REKAM JEJAK KRIMINAL
    .addSubcommand(sub =>
      sub
        .setName('record')
        .setDescription('Lihat buku rekam jejak kriminal & riwayat vonis seorang member')
        .addUserOption(opt =>
          opt.setName('member')
            .setDescription('Member yang ingin diperiksa rekam jejaknya')
            .setRequired(true)
        )
    )
    // 4. SUBCOMMAND: SP3 / BATALKAN SIDANG
    .addSubcommand(sub =>
      sub
        .setName('cancel')
        .setDescription('Terbitkan SP3 dan batalkan perkara persidangan yang sedang berjalan')
        .addStringOption(opt =>
          opt.setName('id_sidang')
            .setDescription('ID perkara persidangan yang ingin dibatalkan')
            .setRequired(true)
        )
        .addStringOption(opt =>
          opt.setName('alasan')
            .setDescription('Alasan penerbitan pembatalan perkara / SP3')
            .setRequired(false)
        )
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // ==========================================
    // 1. SUBCOMMAND: OPEN (BUKA SIDANG BARU)
    // ==========================================
    if (subcommand === 'open') {
      const terdakwa = interaction.options.getUser('terdakwa');
      const tuduhan = interaction.options.getString('tuduhan');
      const kategori = interaction.options.getString('kategori') || 'rules';
      const bukti = interaction.options.getString('bukti');
      const denda = interaction.options.getInteger('denda') || 0;
      const durasi = interaction.options.getInteger('durasi') || 0;
      const pengacara = interaction.options.getUser('pengacara');
      const jaksa = interaction.options.getUser('jaksa') || interaction.user;

      if (terdakwa.bot) {
        return interaction.reply({
          content: '❌ Anda tidak dapat menyeret Bot ke kursi pesakitan!',
          flags: MessageFlags.Ephemeral
        });
      }

      if (terdakwa.id === interaction.user.id) {
        return interaction.reply({
          content: '❌ Anda tidak dapat menggelar sidang untuk mengadili diri Anda sendiri.',
          flags: MessageFlags.Ephemeral
        });
      }

      if (pengacara && pengacara.id === terdakwa.id) {
        return interaction.reply({
          content: '❌ Terdakwa tidak dapat bertindak sebagai pengacaranya sendiri.',
          flags: MessageFlags.Ephemeral
        });
      }

      // Generate Session ID yang rapi & unik
      const sessionId = `CF-${Date.now().toString(36).toUpperCase().slice(-5)}`;

      const session = judgeManager.createSession(sessionId, {
        guildId: interaction.guildId,
        channelId: interaction.channelId,
        judgeId: interaction.user.id,
        targetId: terdakwa.id,
        targetTag: terdakwa.tag,
        prosecutorId: jaksa.id,
        lawyerId: pengacara ? pengacara.id : null,
        allegation: tuduhan,
        category: kategori,
        evidence: bukti,
        fineAmount: denda,
        durationMinutes: durasi
      });

      const embed = judgeManager.buildJudgeEmbed(session, interaction.guild, terdakwa, interaction.user);
      const components = judgeManager.buildJudgeComponents(session);

      const replyMsg = await interaction.reply({
        content: `🔔 **PANGGILAN SIDANG UMUM:** Perhatian seluruh warga **${interaction.guild.name}**, sidang terbuka perkara nomor \`${sessionId}\` terhadap terdakwa ${terdakwa} resmi dibuka!`,
        embeds: [embed],
        components,
        fetchReply: true
      });

      // Simpan ID pesan agar interaksi selalu bisa mengedit pesan ini secara presisi
      judgeManager.updateSession(sessionId, {
        messageId: replyMsg.id,
        channelId: interaction.channelId
      });

      // Auto-reminder jika menggunakan batas waktu (durasi)
      if (durasi > 0) {
        setTimeout(async () => {
          try {
            const currentSession = judgeManager.getSession(sessionId);
            if (currentSession && !currentSession.closed) {
              const reminderEmbed = new EmbedBuilder()
                .setColor('#F59E0B')
                .setTitle('⏳ WAKTU MUSYAWARAH DEWAN JURI TELAH HABIS')
                .setDescription(
                  `Waktu batas penimbangan sidang perkara \`${sessionId}\` terhadap terdakwa <@${terdakwa.id}> telah berakhir!\n\n` +
                  `Kepada Hakim Pemimpin <@${interaction.user.id}>, silakan tinjau hasil rekapitulasi suara dan segera **Ketok Palu**.`
                )
                .setFooter({ text: 'Tribunal Pengadilan Komunitas' });

              await interaction.channel.send({ embeds: [reminderEmbed] }).catch(() => {});
            }
          } catch (_) {}
        }, durasi * 60 * 1000);
      }

      return;
    }

    // ==========================================
    // 2. SUBCOMMAND: LIST (DAFTAR SIDANG AKTIF)
    // ==========================================
    if (subcommand === 'list') {
      const activeSessions = judgeManager.getActiveSessions(interaction.guildId);

      if (activeSessions.length === 0) {
        return interaction.reply({
          content: '⚖️ **Tidak ada sidang aktif saat ini.** Seluruh perkara telah selesai atau belum ada kasus baru yang disidangkan.',
          flags: MessageFlags.Ephemeral
        });
      }

      const listEmbed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle(`⚖️ DAFTAR PERSIDANGAN AKTIF • ${interaction.guild.name}`)
        .setDescription(`Terdapat **${activeSessions.length} perkara** yang sedang disidangkan di hadapan dewan juri:\n`)
        .setFooter({ text: 'Gunakan nomor perkara untuk memantau atau mengelola sidang' })
        .setTimestamp();

      activeSessions.slice(0, 10).forEach((s, idx) => {
        const cat = judgeManager.JUDGE_CATEGORIES[s.category] || judgeManager.JUDGE_CATEGORIES.rules;
        const totalVotes = s.guilty.size + s.innocent.size;
        const msgLink = s.channelId && s.messageId
          ? `https://discord.com/channels/${s.guildId}/${s.channelId}/${s.messageId}`
          : null;

        let fieldVal = `🎯 **Terdakwa:** <@${s.targetId}>\n` +
          `👨‍⚖️ **Hakim:** <@${s.judgeId}>\n` +
          `🏷️ **Kategori:** ${cat.emoji} ${cat.label}\n` +
          `📊 **Suara:** 🟥 ${s.guilty.size} vs 🟦 ${s.innocent.size} (${totalVotes} Juri)\n` +
          `📌 **Tuduhan:** *${s.allegation.substring(0, 80)}${s.allegation.length > 80 ? '...' : ''}*`;

        if (msgLink) {
          fieldVal += `\n🔗 **[Buka Ruang Sidang](${msgLink})**`;
        }

        listEmbed.addFields({
          name: `${idx + 1}. Perkara Nomor: \`${s.sessionId}\``,
          value: fieldVal,
          inline: false
        });
      });

      return interaction.reply({ embeds: [listEmbed], flags: MessageFlags.Ephemeral });
    }

    // ==========================================
    // 3. SUBCOMMAND: RECORD (REKAM JEJAK KRIMINAL)
    // ==========================================
    if (subcommand === 'record') {
      const targetUser = interaction.options.getUser('member');
      const record = judgeManager.getUserRecord(interaction.guildId, targetUser.id);

      const targetMember = interaction.guild.members.cache.get(targetUser.id) ||
                           await interaction.guild.members.fetch(targetUser.id).catch(() => null);

      const winRate = record.totalTrials > 0
        ? Math.round((record.innocentCount / record.totalTrials) * 100)
        : 100;

      const recordEmbed = new EmbedBuilder()
        .setColor(record.guiltyCount > 0 ? '#ED4245' : '#57F287')
        .setAuthor({
          name: `REKAM JEJAK TRIBUNAL PENGADILAN • ${interaction.guild.name}`,
          iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined
        })
        .setTitle(`📖 Buku Catatan Kasus: ${targetUser.username}`)
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
        .setDescription(
          `Berikut adalah rekam jejak hukum dan catatan perkara persidangan untuk member <@${targetUser.id}>:\n\n` +
          `🎖️ **Predikat Status:** **${record.statusLabel}**\n` +
          `⚖️ **Tingkat Keberhasilan Bebas:** **${winRate}%**`
        )
        .addFields(
          {
            name: '📊 Statistik Perkara',
            value:
              `📁 Total Disidangkan: **${record.totalTrials}x**\n` +
              `🚨 Divonis Bersalah: **${record.guiltyCount}x**\n` +
              `🕊️ Vonis Bebas: **${record.innocentCount}x**\n` +
              `💸 Total Denda Terbayar: **${record.totalFinesPaid.toLocaleString('id-ID')}** Koin`,
            inline: false
          }
        );

      if (record.history && record.history.length > 0) {
        const historyText = record.history.slice(0, 5).map((h, i) => {
          const verdictEmoji = h.verdict === 'guilty' ? '🚨 Bersalah' : (h.verdict === 'innocent' ? '🕊️ Bebas' : '⚪ SP3');
          return `**${i + 1}.** [${verdictEmoji}] Perkara \`${h.sessionId}\` (<t:${Math.floor(h.date / 1000)}:R>)\n` +
                 `>>> *"${h.allegation.substring(0, 90)}${h.allegation.length > 90 ? '...' : ''}"*`;
        }).join('\n\n');

        recordEmbed.addFields({
          name: `📜 Riwayat Perkara Terakhir (${record.history.length})`,
          value: historyText,
          inline: false
        });
      } else {
        recordEmbed.addFields({
          name: '📜 Riwayat Perkara Terakhir',
          value: '*Belum pernah terlibat dalam perkara persidangan apa pun.*',
          inline: false
        });
      }

      recordEmbed.setFooter({ text: 'Arsip Mahkamah Keadilan Komunitas' }).setTimestamp();

      return interaction.reply({ embeds: [recordEmbed] });
    }

    // ==========================================
    // 4. SUBCOMMAND: CANCEL (SP3 / BATALKAN SIDANG)
    // ==========================================
    if (subcommand === 'cancel') {
      const sessionId = interaction.options.getString('id_sidang').trim();
      const alasan = interaction.options.getString('alasan') || 'Perkara dihentikan atas perintah pimpinan sidang (SP3)';

      const session = judgeManager.getSession(sessionId);
      if (!session) {
        return interaction.reply({
          content: `❌ Perkara sidang dengan nomor \`${sessionId}\` tidak ditemukan.`,
          flags: MessageFlags.Ephemeral
        });
      }

      if (session.closed) {
        return interaction.reply({
          content: '❌ Perkara sidang ini sudah ditutup sebelumnya dan tidak dapat dibatalkan lagi.',
          flags: MessageFlags.Ephemeral
        });
      }

      const isJudge = interaction.user.id === session.judgeId;
      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isJudge && !isModerator) {
        return interaction.reply({
          content: '❌ Hanya Hakim Pemimpin Sidang atau Moderator/Admin yang berhak menerbitkan SP3 pembatalan sidang.',
          flags: MessageFlags.Ephemeral
        });
      }

      const closedSession = judgeManager.closeSession(sessionId, 'cancelled', interaction.user.id);

      // Cari pesan asli sidang jika ada untuk update embed
      if (session.channelId && session.messageId) {
        const channel = interaction.guild.channels.cache.get(session.channelId) ||
                        await interaction.guild.channels.fetch(session.channelId).catch(() => null);
        if (channel) {
          const originalMsg = await channel.messages.fetch(session.messageId).catch(() => null);
          if (originalMsg) {
            const targetUser = interaction.client.users.cache.get(session.targetId) ||
                               await interaction.client.users.fetch(session.targetId).catch(() => null);
            const judgeUser = interaction.client.users.cache.get(session.judgeId) ||
                              await interaction.client.users.fetch(session.judgeId).catch(() => null);

            const cancelEmbed = judgeManager.buildJudgeEmbed(closedSession, interaction.guild, targetUser, judgeUser);

            const disabledRows = originalMsg.components.map(row => {
              const newRow = new ActionRowBuilder();
              row.components.forEach(comp => {
                newRow.addComponents(ButtonBuilder.from(comp).setDisabled(true));
              });
              return newRow;
            });

            await originalMsg.edit({ embeds: [cancelEmbed], components: disabledRows }).catch(() => {});
          }
        }
      }

      const sp3Embed = new EmbedBuilder()
        .setColor('#64748B')
        .setTitle('🛑 SURAT PERINTAH PENGHENTIAN PENYIDIKAN (SP3)')
        .setDescription(
          `Majelis Hakim <@${interaction.user.id}> secara resmi **MENGHENTIKAN / MEMBATALKAN** jalannya persidangan perkara nomor: \`${sessionId}\`.\n\n` +
          `🎯 **Terdakwa:** <@${session.targetId}>\n` +
          `📝 **Alasan SP3:** ${alasan}\n\n` +
          `Segala tuntutan terhadap terdakwa dinyatakan gugur dan dicabut.`
        )
        .setFooter({ text: 'Tribunal Mahkamah Keadilan • SP3 Diterbitkan' })
        .setTimestamp();

      await interaction.reply({ embeds: [sp3Embed] });
    }
  }
};
