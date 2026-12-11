const {
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require('discord.js');
const judgeManager = require('../../utils/judgeManager.js');
const economyManager = require('../../utils/economyManager.js');
const { addWarning } = require('../../config/database.js');
const levelManager = require('../../utils/levelManager.js');

module.exports = {
  customId: [
    'judge_vote_guilty',
    'judge_vote_innocent',
    'judge_defense',
    'judge_witness',
    'judge_jury_opinion',
    'judge_view_votes',
    'judge_close',
    'judge_cancel',
    'judge_menu_timeout',
    'judge_exec_fine',
    'judge_exec_warn',
    'judge_exec_xppenalty',
    'judge_exec_acquit',
    'judge_exec_restitution'
  ],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const action = parts[0];
    const sessionId = parts[1];
    const targetId = parts[2];

    // Ambil sesi sidang dari storage
    let session = judgeManager.getSession(sessionId);
    if (!session) {
      session = judgeManager.createSession(sessionId, {
        guildId: interaction.guildId,
        channelId: interaction.channelId,
        messageId: interaction.message?.id || null,
        judgeId: interaction.guild.ownerId || interaction.user.id,
        targetId: targetId,
        targetTag: 'Terdakwa',
        allegation: 'Perkara persidangan masyarakat'
      });
    }

    // Pastikan channelId dan messageId tercatat jika belum ada
    if (!session.messageId && interaction.message) {
      session.messageId = interaction.message.id;
      session.channelId = interaction.channelId;
      judgeManager.updateSession(sessionId, {
        messageId: interaction.message.id,
        channelId: interaction.channelId
      });
    }

    // ==========================================
    // 1. VOTE BERSALAH (🟥)
    // ==========================================
    if (action === 'judge_vote_guilty') {
      if (session.closed) {
        return interaction.reply({
          content: '⚖️ Sidang ini telah ditutup. Putusan dewan juri telah dibekukan.',
          flags: MessageFlags.Ephemeral
        });
      }

      if (interaction.user.id === targetId) {
        return interaction.reply({
          content: '❌ Terdakwa dilarang memberikan suara untuk menentukan nasib perkaranya sendiri!',
          flags: MessageFlags.Ephemeral
        });
      }

      if (session.guilty.has(interaction.user.id)) {
        return interaction.reply({
          content: '⚠️ Anda sudah memberikan suara **Bersalah** (🟥)! Gunakan tombol **Opini Suara** jika ingin menambahkan argumen pertimbangan.',
          flags: MessageFlags.Ephemeral
        });
      }

      session.innocent.delete(interaction.user.id);
      session.guilty.add(interaction.user.id);

      judgeManager.updateSession(sessionId, {
        guilty: session.guilty,
        innocent: session.innocent
      });

      await updateSessionMessage(interaction, session);

      return interaction.reply({
        content: '✅ Suara Anda dicatat: **Bersalah** (🟥). Terima kasih telah berpartisipasi menegakkan keadilan sebagai dewan juri.',
        flags: MessageFlags.Ephemeral
      });
    }

    // ==========================================
    // 2. VOTE TIDAK BERSALAH (🟦)
    // ==========================================
    if (action === 'judge_vote_innocent') {
      if (session.closed) {
        return interaction.reply({
          content: '⚖️ Sidang ini telah ditutup. Putusan dewan juri telah dibekukan.',
          flags: MessageFlags.Ephemeral
        });
      }

      if (interaction.user.id === targetId) {
        return interaction.reply({
          content: '❌ Terdakwa dilarang memberikan suara untuk menentukan nasib perkaranya sendiri!',
          flags: MessageFlags.Ephemeral
        });
      }

      if (session.innocent.has(interaction.user.id)) {
        return interaction.reply({
          content: '⚠️ Anda sudah memberikan suara **Tidak Bersalah** (🟦)! Gunakan tombol **Opini Suara** jika ingin menambahkan argumen pertimbangan.',
          flags: MessageFlags.Ephemeral
        });
      }

      session.guilty.delete(interaction.user.id);
      session.innocent.add(interaction.user.id);

      judgeManager.updateSession(sessionId, {
        guilty: session.guilty,
        innocent: session.innocent
      });

      await updateSessionMessage(interaction, session);

      return interaction.reply({
        content: '✅ Suara Anda dicatat: **Tidak Bersalah** (🟦). Terima kasih telah berpartisipasi menegakkan keadilan sebagai dewan juri.',
        flags: MessageFlags.Ephemeral
      });
    }

    // ==========================================
    // 3. SAMPAIKAN NOTA PEMBELAAN (PLEDOI)
    // ==========================================
    if (action === 'judge_defense') {
      if (session.closed) {
        return interaction.reply({
          content: '⚖️ Sidang telah selesai. Putusan sudah final dan berkekuatan hukum.',
          flags: MessageFlags.Ephemeral
        });
      }

      const isTarget = interaction.user.id === targetId;
      const isLawyer = session.lawyerId && interaction.user.id === session.lawyerId;

      if (!isTarget && !isLawyer) {
        return interaction.reply({
          content: `❌ Hak pembelaan (pledoi) ini khusus untuk Terdakwa (<@${targetId}>)${session.lawyerId ? ` atau Penasihat Hukum (<@${session.lawyerId}>)` : ''}!`,
          flags: MessageFlags.Ephemeral
        });
      }

      const modal = new ModalBuilder()
        .setCustomId(`judge_defense_modal|${sessionId}|${targetId}`)
        .setTitle('Nota Pembelaan (Pledoi) Resmi');

      const defenseInput = new TextInputBuilder()
        .setCustomId('defense_text')
        .setLabel('Alasan Pembelaan / Pledoi Resmi')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Tuliskan alibi, klarifikasi fakta, atau pembelaan di hadapan para juri...')
        .setValue(session.defense || '')
        .setMinLength(10)
        .setMaxLength(1000)
        .setRequired(true);

      const counterEvidenceInput = new TextInputBuilder()
        .setCustomId('counter_evidence')
        .setLabel('Link Bukti Tandingan (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://cdn.discordapp.com/... atau bukti pendukung pembelaan')
        .setValue(session.counterEvidence || '')
        .setRequired(false)
        .setMaxLength(300);

      modal.addComponents(
        new ActionRowBuilder().addComponents(defenseInput),
        new ActionRowBuilder().addComponents(counterEvidenceInput)
      );

      return interaction.showModal(modal);
    }

    // ==========================================
    // 4. KESAKSIAN SAKSI PERSIDANGAN
    // ==========================================
    if (action === 'judge_witness') {
      if (session.closed) {
        return interaction.reply({
          content: '⚖️ Sidang ini telah ditutup. Masa pemeriksaan saksi telah berakhir.',
          flags: MessageFlags.Ephemeral
        });
      }

      if (interaction.user.id === targetId) {
        return interaction.reply({
          content: '❌ Terdakwa tidak dapat bersaksi sebagai saksi. Silakan sampaikan pembelaan melalui tombol **📜 Sampaikan Pledoi**.',
          flags: MessageFlags.Ephemeral
        });
      }

      const modal = new ModalBuilder()
        .setCustomId(`judge_witness_modal|${sessionId}|${targetId}`)
        .setTitle('Kesaksian Saksi di Muka Sidang');

      const stanceInput = new TextInputBuilder()
        .setCustomId('witness_stance')
        .setLabel('Sikap (Memberatkan / Meringankan)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ketik: Memberatkan atau Meringankan')
        .setValue('Memberatkan')
        .setRequired(true)
        .setMaxLength(25);

      const testimonyInput = new TextInputBuilder()
        .setCustomId('witness_testimony')
        .setLabel('Keterangan Kesaksian Fakta')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Jelaskan kesaksian Anda yang Anda lihat, dengar, atau ketahui dengan jujur...')
        .setMinLength(10)
        .setMaxLength(600)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(stanceInput),
        new ActionRowBuilder().addComponents(testimonyInput)
      );

      return interaction.showModal(modal);
    }

    // ==========================================
    // 5. OPINI & ALASAN SUARA JURI
    // ==========================================
    if (action === 'judge_jury_opinion') {
      if (session.closed) {
        return interaction.reply({
          content: '⚖️ Sidang telah selesai. Musyawarah juri telah ditutup.',
          flags: MessageFlags.Ephemeral
        });
      }

      const hasVoted = session.guilty.has(interaction.user.id) || session.innocent.has(interaction.user.id);
      if (!hasVoted) {
        return interaction.reply({
          content: '⚠️ Anda harus memilih voting (🟥 Bersalah / 🟦 Tidak Bersalah) terlebih dahulu sebelum memberikan opini pertimbangan.',
          flags: MessageFlags.Ephemeral
        });
      }

      const existingOpinion = session.juryOpinions?.[interaction.user.id]?.opinion || '';

      const modal = new ModalBuilder()
        .setCustomId(`judge_opinion_modal|${sessionId}|${targetId}`)
        .setTitle('Opini Pertimbangan Suara Juri');

      const opinionInput = new TextInputBuilder()
        .setCustomId('jury_opinion_text')
        .setLabel('Argumen Pertimbangan Suara Juri')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Tuliskan alasan atau argumen Anda mengapa Anda memilih vonis tersebut...')
        .setValue(existingOpinion)
        .setMinLength(5)
        .setMaxLength(400)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(opinionInput));
      return interaction.showModal(modal);
    }

    // ==========================================
    // 6. DAFTAR SUARA JURI (TRANSPARANSI)
    // ==========================================
    if (action === 'judge_view_votes') {
      const guiltyArray = Array.from(session.guilty);
      const innocentArray = Array.from(session.innocent);

      const guiltyPreview = guiltyArray.slice(0, 15).map(id => `<@${id}>`).join(', ') || '*(Belum ada suara)*';
      const guiltyMore = guiltyArray.length > 15 ? ` *(dan ${guiltyArray.length - 15} juri lainnya)*` : '';

      const innocentPreview = innocentArray.slice(0, 15).map(id => `<@${id}>`).join(', ') || '*(Belum ada suara)*';
      const innocentMore = innocentArray.length > 15 ? ` *(dan ${innocentArray.length - 15} juri lainnya)*` : '';

      const infoEmbed = new EmbedBuilder()
        .setColor('#2b2d31')
        .setTitle('👥 Transparansi Suara & Musyawarah Dewan Juri')
        .setDescription(`Rincian hasil penimbangan suara masyarakat pada perkara nomor: \`${sessionId}\``)
        .addFields(
          {
            name: `🟥 Suara Bersalah (${guiltyArray.length} Juri)`,
            value: `${guiltyPreview}${guiltyMore}`,
            inline: false
          },
          {
            name: `🟦 Suara Bebas (${innocentArray.length} Juri)`,
            value: `${innocentPreview}${innocentMore}`,
            inline: false
          }
        );

      // Tampilkan opini juri jika ada
      const opinions = Object.entries(session.juryOpinions || {});
      if (opinions.length > 0) {
        const opinionSnippet = opinions.slice(0, 5).map(([uId, data]) => {
          const badge = data.vote === 'guilty' ? '🟥' : '🟦';
          return `${badge} <@${uId}>: *"${data.opinion}"*`;
        }).join('\n');
        const extraOpinions = opinions.length > 5 ? `\n*(dan ${opinions.length - 5} argumen lainnya)*` : '';

        infoEmbed.addFields({
          name: `💬 Cuplikan Opini Dewan Juri (${opinions.length})`,
          value: opinionSnippet + extraOpinions,
          inline: false
        });
      }

      // Tampilkan saksi jika ada
      if (session.witnesses && session.witnesses.length > 0) {
        const witnessSnippet = session.witnesses.slice(0, 4).map((w, i) => {
          const badge = w.stance === 'memberatkan' ? '🟥' : '🟦';
          return `**${i + 1}.** ${badge} <@${w.userId}>: *"${w.testimony}"*`;
        }).join('\n');

        infoEmbed.addFields({
          name: `🗣️ Catatan Saksi Terdaftar (${session.witnesses.length})`,
          value: witnessSnippet,
          inline: false
        });
      }

      infoEmbed.setFooter({ text: 'Sistem Tribunal Terbuka • Transparansi Penuh Pengadilan' }).setTimestamp();

      return interaction.reply({ embeds: [infoEmbed], flags: MessageFlags.Ephemeral });
    }

    // ==========================================
    // 7. KETOK PALU / TUTUP SIDANG (HAKIM)
    // ==========================================
    if (action === 'judge_close') {
      const isJudge = interaction.user.id === session.judgeId;
      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isJudge && !isModerator) {
        return interaction.reply({
          content: '❌ Hanya Hakim Pemimpin Sidang atau Moderator/Admin yang berhak mengetok palu dan menutup sidang.',
          flags: MessageFlags.Ephemeral
        });
      }

      const totalGuilty = session.guilty.size;
      const totalInnocent = session.innocent.size;

      let verdict = 'tie';
      if (totalGuilty > totalInnocent) verdict = 'guilty';
      else if (totalInnocent > totalGuilty) verdict = 'innocent';

      const closedSession = judgeManager.closeSession(sessionId, verdict, interaction.user.id);

      const targetUser = interaction.client.users.cache.get(targetId) ||
                         await interaction.client.users.fetch(targetId).catch(() => null);
      const judgeUser = interaction.client.users.cache.get(session.judgeId) ||
                        await interaction.client.users.fetch(session.judgeId).catch(() => null);

      const finalEmbed = judgeManager.buildJudgeEmbed(closedSession, interaction.guild, targetUser, judgeUser);

      // Disable semua tombol di pesan utama
      const disabledRows = interaction.message.components.map(row => {
        const newRow = new ActionRowBuilder();
        row.components.forEach(comp => {
          newRow.addComponents(ButtonBuilder.from(comp).setDisabled(true));
        });
        return newRow;
      });

      await interaction.update({ embeds: [finalEmbed], components: disabledRows });

      // Berikan menu tindakan eksekutif kepada Hakim
      if (verdict === 'guilty') {
        const punishRow1 = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`judge_menu_timeout|${sessionId}|${targetId}`)
            .setLabel('Eksekusi Timeout (Mute)')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('🔇'),
          new ButtonBuilder()
            .setCustomId(`judge_exec_warn|${sessionId}|${targetId}`)
            .setLabel('Catat Peringatan Resmi')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('⚠️'),
          new ButtonBuilder()
            .setCustomId(`judge_exec_xppenalty|${sessionId}|${targetId}`)
            .setLabel('Sanksi Penalti XP (-150)')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('📉')
        );

        const punishRow2 = new ActionRowBuilder();
        if (session.fineAmount > 0) {
          punishRow2.addComponents(
            new ButtonBuilder()
              .setCustomId(`judge_exec_fine|${sessionId}|${targetId}|${session.fineAmount}`)
              .setLabel(`Sita Denda (${session.fineAmount.toLocaleString('id-ID')} Koin)`)
              .setStyle(ButtonStyle.Primary)
              .setEmoji('💸')
          );
        }

        const components = punishRow2.components.length > 0 ? [punishRow1, punishRow2] : [punishRow1];

        await interaction.followUp({
          content: `🔨 **KETOK PALU HAKIM:** Terdakwa <@${targetId}> telah divonis **BERSALAH** oleh dewan juri.\nSilakan pilih opsi sanksi eksekutif di bawah ini:`,
          components,
          flags: MessageFlags.Ephemeral
        });
      } else {
        const acquitRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`judge_exec_acquit|${sessionId}|${targetId}`)
            .setLabel('Umumkan Pemulihan Nama Baik')
            .setStyle(ButtonStyle.Success)
            .setEmoji('🕊️')
        );

        if (session.fineAmount > 0 && session.prosecutorId && session.prosecutorId !== targetId) {
          acquitRow.addComponents(
            new ButtonBuilder()
              .setCustomId(`judge_exec_restitution|${sessionId}|${targetId}`)
              .setLabel('Ganti Rugi Pencemaran Nama Baik')
              .setStyle(ButtonStyle.Primary)
              .setEmoji('💰')
          );
        }

        await interaction.followUp({
          content: `🕊️ **VONIS BEBAS / TIDAK BERSALAH:** Dewan juri menyatakan terdakwa <@${targetId}> **TIDAK BERSALAH** atau perkara diselesaikan secara damai.\nSilakan umumkan pemulihan nama baik:`,
          components: [acquitRow],
          flags: MessageFlags.Ephemeral
        });
      }
      return;
    }

    // ==========================================
    // 8. BATALKAN PERSIDANGAN / SP3 (HAKIM)
    // ==========================================
    if (action === 'judge_cancel') {
      const isJudge = interaction.user.id === session.judgeId;
      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isJudge && !isModerator) {
        return interaction.reply({
          content: '❌ Hanya Hakim Pemimpin Sidang atau Moderator/Admin yang berhak membatalkan sidang / menerbitkan SP3.',
          flags: MessageFlags.Ephemeral
        });
      }

      const closedSession = judgeManager.closeSession(sessionId, 'cancelled', interaction.user.id);

      const targetUser = interaction.client.users.cache.get(targetId) ||
                         await interaction.client.users.fetch(targetId).catch(() => null);
      const judgeUser = interaction.client.users.cache.get(session.judgeId) ||
                        await interaction.client.users.fetch(session.judgeId).catch(() => null);

      const cancelEmbed = judgeManager.buildJudgeEmbed(closedSession, interaction.guild, targetUser, judgeUser);

      const disabledRows = interaction.message.components.map(row => {
        const newRow = new ActionRowBuilder();
        row.components.forEach(comp => {
          newRow.addComponents(ButtonBuilder.from(comp).setDisabled(true));
        });
        return newRow;
      });

      await interaction.update({ embeds: [cancelEmbed], components: disabledRows });

      if (interaction.channel) {
        const sp3Embed = new EmbedBuilder()
          .setColor('#64748B')
          .setTitle('🛑 SURAT PERINTAH PENGHENTIAN PENYIDIKAN (SP3)')
          .setDescription(
            `Majelis Hakim <@${interaction.user.id}> telah resmi **MENGHENTIKAN DAN MEMBATALKAN** jalannya persidangan perkara nomor: \`${sessionId}\`.\n\n` +
            `Tuduhan terhadap <@${targetId}> dinyatakan gugur dan dicabut dari agenda mahkamah.`
          )
          .setFooter({ text: 'Mahkamah Keadilan • SP3 Diterbitkan' })
          .setTimestamp();

        await interaction.channel.send({ embeds: [sp3Embed] }).catch(() => {});
      }

      return;
    }

    // ==========================================
    // 9. MENU TIMEOUT PERSIDANGAN (MODAL)
    // ==========================================
    if (action === 'judge_menu_timeout') {
      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isModerator) {
        return interaction.reply({
          content: '❌ Anda tidak memiliki izin moderasi untuk mengeksekusi timeout.',
          flags: MessageFlags.Ephemeral
        });
      }

      const modal = new ModalBuilder()
        .setCustomId(`judge_court_timeout_modal|${sessionId}|${targetId}`)
        .setTitle('Eksekusi Sanksi Timeout Vonis');

      const durationInput = new TextInputBuilder()
        .setCustomId('timeout_duration')
        .setLabel('Durasi Timeout (10m, 1h, 1d, 1w)')
        .setStyle(TextInputStyle.Short)
        .setValue('1h')
        .setRequired(true)
        .setMaxLength(15);

      const reasonInput = new TextInputBuilder()
        .setCustomId('timeout_reason')
        .setLabel('Alasan Vonis Hukuman Timeout')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(`Vonis bersalah sidang perkara #${sessionId}`)
        .setRequired(true)
        .setMinLength(5)
        .setMaxLength(300);

      modal.addComponents(
        new ActionRowBuilder().addComponents(durationInput),
        new ActionRowBuilder().addComponents(reasonInput)
      );

      return interaction.showModal(modal);
    }

    // ==========================================
    // 10. EKSEKUSI PENYITAAN DENDA EKONOMI
    // ==========================================
    if (action === 'judge_exec_fine') {
      const fineAmount = parseInt(parts[3], 10) || session.fineAmount || 0;
      const isJudge = interaction.user.id === session.judgeId;
      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isJudge && !isModerator) {
        return interaction.reply({
          content: '❌ Hanya Hakim atau Moderator yang dapat mengeksekusi penyitaan denda.',
          flags: MessageFlags.Ephemeral
        });
      }

      if (fineAmount <= 0) {
        return interaction.reply({
          content: '❌ Tidak ada tuntutan denda koin yang tercatat.',
          flags: MessageFlags.Ephemeral
        });
      }

      const targetData = economyManager.getUser(interaction.guildId, targetId);
      const deducted = economyManager.removeBalance(interaction.guildId, targetId, fineAmount);

      if (!deducted) {
        return interaction.reply({
          content: `⚠️ Saldo terdakwa tidak mencukupi untuk melunasi denda sebesar **${fineAmount.toLocaleString('id-ID')}** koin (Saldo saat ini: **${targetData.balance.toLocaleString('id-ID')}** koin).`,
          flags: MessageFlags.Ephemeral
        });
      }

      // Catat ke rekam jejak
      judgeManager.recordFinePaid(interaction.guildId, targetId, fineAmount);

      const executiveActions = session.executiveActions || [];
      executiveActions.push(`💸 Sita denda ${fineAmount.toLocaleString('id-ID')} koin`);
      judgeManager.updateSession(sessionId, { executiveActions });

      const fineEmbed = new EmbedBuilder()
        .setColor('#ED4245')
        .setTitle('💸 EKSEKUSI DENDA PUTUSAN PENGADILAN')
        .setDescription(
          `Majelis Hakim <@${interaction.user.id}> telah mengeksekusi penyitaan denda vonis pengadilan terhadap terpidana <@${targetId}>.\n\n` +
          `💰 **Nominal Denda:** **${fineAmount.toLocaleString('id-ID')}** Koin\n` +
          `🏛️ **Tujuan:** Disetor ke kas server & kompensasi komunitas`
        )
        .setFooter({ text: `Perkara ID: ${sessionId} • Mahkamah Keadilan` })
        .setTimestamp();

      if (interaction.channel) {
        await interaction.channel.send({ embeds: [fineEmbed] }).catch(() => {});
      }

      return interaction.reply({
        content: `✅ Denda sebesar **${fineAmount.toLocaleString('id-ID')}** koin telah berhasil disita dari akun terpidana!`,
        flags: MessageFlags.Ephemeral
      });
    }

    // ==========================================
    // 11. EKSEKUSI CATAT PERINGATAN RESMI (SERVER WARN)
    // ==========================================
    if (action === 'judge_exec_warn') {
      const isJudge = interaction.user.id === session.judgeId;
      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isJudge && !isModerator) {
        return interaction.reply({
          content: '❌ Hanya Hakim atau Moderator yang dapat mencatat peringatan resmi.',
          flags: MessageFlags.Ephemeral
        });
      }

      const warnReason = `Vonis bersalah putusan pengadilan #${sessionId}: ${session.allegation.substring(0, 150)}`;
      addWarning(interaction.guildId, targetId, {
        reason: warnReason,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag
      });

      const executiveActions = session.executiveActions || [];
      executiveActions.push(`⚠️ Peringatan resmi dicatat oleh <@${interaction.user.id}>`);
      judgeManager.updateSession(sessionId, { executiveActions });

      if (interaction.channel) {
        const warnEmbed = new EmbedBuilder()
          .setColor('#ED4245')
          .setTitle('⚠️ SANKSI PERINGATAN RESMI SERVER DIBERIKAN')
          .setDescription(
            `Berdasarkan ketok palu vonis bersalah sidang perkara \`${sessionId}\`:\n\n` +
            `Terpidana <@${targetId}> telah resmi dijatuhi **1 Peringatan Pelanggaran (Warn)**.\n` +
            `📝 **Alasan:** ${warnReason}`
          )
          .setFooter({ text: 'Sistem Disiplin & Tribunal Server' })
          .setTimestamp();

        await interaction.channel.send({ embeds: [warnEmbed] }).catch(() => {});
      }

      return interaction.reply({
        content: `✅ Peringatan resmi (warn) telah berhasil dicatat ke dalam database rekam jejak pelanggaran <@${targetId}>!`,
        flags: MessageFlags.Ephemeral
      });
    }

    // ==========================================
    // 12. EKSEKUSI SANKSI PENALTI XP KERJA SOSIAL
    // ==========================================
    if (action === 'judge_exec_xppenalty') {
      const isJudge = interaction.user.id === session.judgeId;
      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isJudge && !isModerator) {
        return interaction.reply({
          content: '❌ Hanya Hakim atau Moderator yang dapat menjatuhkan sanksi penalti XP.',
          flags: MessageFlags.Ephemeral
        });
      }

      const userData = levelManager.getUserData(interaction.guildId, targetId);
      const currentXp = userData.xp || 0;
      const penaltyAmount = 150;
      const newXp = Math.max(0, currentXp - penaltyAmount);

      levelManager.setXp(interaction.guildId, targetId, newXp);

      const executiveActions = session.executiveActions || [];
      executiveActions.push(`📉 Penalti kerja sosial -150 XP`);
      judgeManager.updateSession(sessionId, { executiveActions });

      if (interaction.channel) {
        const xpEmbed = new EmbedBuilder()
          .setColor('#F59E0B')
          .setTitle('📉 EKSEKUSI KERJA SOSIAL (PENALTI XP)')
          .setDescription(
            `Sebagai bentuk hukuman kerja sosial atas perkara \`${sessionId}\`:\n\n` +
            `Terpidana <@${targetId}> dijatuhi pengurangan **150 XP Komunitas**.\n` +
            `📊 **Sisa XP Saat Ini:** **${newXp}** XP`
          )
          .setFooter({ text: 'Mahkamah Disiplin Komunitas' })
          .setTimestamp();

        await interaction.channel.send({ embeds: [xpEmbed] }).catch(() => {});
      }

      return interaction.reply({
        content: `✅ Penalti sebesar **150 XP** berhasil diterapkan kepada terpidana!`,
        flags: MessageFlags.Ephemeral
      });
    }

    // ==========================================
    // 13. PEMULIHAN NAMA BAIK (REHABILITASI)
    // ==========================================
    if (action === 'judge_exec_acquit') {
      const isJudge = interaction.user.id === session.judgeId;
      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isJudge && !isModerator) {
        return interaction.reply({
          content: '❌ Hanya Hakim atau Moderator yang dapat mengumumkan pemulihan nama baik.',
          flags: MessageFlags.Ephemeral
        });
      }

      const acquitEmbed = new EmbedBuilder()
        .setColor('#57F287')
        .setTitle('🕊️ DEKLARASI PEMULIHAN NAMA BAIK (REHABILITASI)')
        .setDescription(
          `Berdasarkan keputusan dewan juri dan ketok palu Majelis Hakim <@${interaction.user.id}>:\n\n` +
          `Saudara <@${targetId}> secara resmi dinyatakan **BERSIH DAN TIDAK BERSALAH** atas segala tuduhan yang disidangkan.\n` +
          `Seluruh hak, reputasi, dan kehormatannya di dalam komunitas telah dipulihkan sepenuhnya.`
        )
        .setFooter({ text: `Perkara ID: ${sessionId} • Mahkamah Keadilan` })
        .setTimestamp();

      if (interaction.channel) {
        await interaction.channel.send({ embeds: [acquitEmbed] }).catch(() => {});
      }

      return interaction.reply({
        content: '✅ Deklarasi pemulihan nama baik telah diumumkan secara terbuka di hadapan publik!',
        flags: MessageFlags.Ephemeral
      });
    }

    // ==========================================
    // 14. GANTI RUGI PENCEMARAN NAMA BAIK (RESTITUSI)
    // ==========================================
    if (action === 'judge_exec_restitution') {
      const isJudge = interaction.user.id === session.judgeId;
      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isJudge && !isModerator) {
        return interaction.reply({
          content: '❌ Hanya Hakim atau Moderator yang dapat menetapkan ganti rugi restitusi.',
          flags: MessageFlags.Ephemeral
        });
      }

      const restitutionAmount = Math.max(50, Math.floor(session.fineAmount * 0.5) || 100);
      economyManager.addBalance(interaction.guildId, targetId, restitutionAmount);

      const restitusiEmbed = new EmbedBuilder()
        .setColor('#57F287')
        .setTitle('💰 KOMPENSASI GANTI RUGI PENCEMARAN NAMA BAIK')
        .setDescription(
          `Karena terbukti tidak bersalah di muka sidang umum perkara \`${sessionId}\`:\n\n` +
          `Saudara <@${targetId}> berhak menerima kompensasi ganti rugi sebesar **${restitutionAmount.toLocaleString('id-ID')}** Koin.\n` +
          `Koin kompensasi telah resmi dicairkan ke saldo akun terdakwa.`
        )
        .setFooter({ text: 'Mahkamah Keadilan Komunitas' })
        .setTimestamp();

      if (interaction.channel) {
        await interaction.channel.send({ embeds: [restitusiEmbed] }).catch(() => {});
      }

      return interaction.reply({
        content: `✅ Kompensasi sebesar **${restitutionAmount.toLocaleString('id-ID')}** koin telah disalurkan kepada <@${targetId}>!`,
        flags: MessageFlags.Ephemeral
      });
    }
  }
};

/**
 * Helper untuk mengedit pesan sidang saat terjadi interaksi voting atau pembelaan
 */
async function updateSessionMessage(interaction, session) {
  let targetMessage = interaction.message;
  if (!targetMessage && session.channelId && session.messageId) {
    const channel = interaction.guild.channels.cache.get(session.channelId) ||
                    await interaction.guild.channels.fetch(session.channelId).catch(() => null);
    if (channel) {
      targetMessage = await channel.messages.fetch(session.messageId).catch(() => null);
    }
  }

  const targetUser = interaction.client.users.cache.get(session.targetId) ||
                     await interaction.client.users.fetch(session.targetId).catch(() => null);
  const judgeUser = interaction.client.users.cache.get(session.judgeId) ||
                    await interaction.client.users.fetch(session.judgeId).catch(() => null);

  const newEmbed = judgeManager.buildJudgeEmbed(session, interaction.guild, targetUser, judgeUser);

  if (targetMessage) {
    await targetMessage.edit({ embeds: [newEmbed] }).catch(err => {
      console.error('[UPDATE JUDGE EMBED ERROR]', err);
    });
  }
}
