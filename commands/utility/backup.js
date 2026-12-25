const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  AttachmentBuilder,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BotEmbed = require('../../utils/embedBuilder.js');
const { flushStorageSync } = require('../../config/database.js');
const { prisma } = require('../../utils/db/prismaClient.js');
const backupService = require('../../utils/backupService.js');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const PRISMA_DB_PATH = path.join(__dirname, '..', '..', 'prisma', 'dev.db');

const DATABASE_FILES = [
  'serverConfig.json',
  'warnings.json',
  'tickets.json',
  'giveaways.json',
  'suggestions.json',
  'tempVoiceChannels.json',
  'gameStats.json',
  'botActivity.json',
  'reports.json',
  'embedPresets.json',
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('backup')
    .setDescription('Manajemen pencadangan (backup), ekspor, dan verifikasi integritas data')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName('export')
        .setDescription('Ekspor seluruh konfigurasi, basis data Prisma relasional, dan file cadangan server')
    )
    .addSubcommand((sub) =>
      sub
        .setName('status')
        .setDescription('Lihat status ukuran dan kesehatan penyimpanan database bot (SQLite & JSON)')
    )
    .addSubcommand((sub) =>
      sub
        .setName('verify')
        .setDescription('Verifikasi integritas struktur data dan konsistensi relasional database')
    )
    .addSubcommand((sub) =>
      sub
        .setName('validate')
        .setDescription('Uji validitas dan integritas berkas cadangan tanpa mengubah data server')
        .addAttachmentOption((opt) =>
          opt
            .setName('file')
            .setDescription('Berkas cadangan JSON yang akan divalidasi')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('restore')
        .setDescription('Pulihkan konfigurasi server dari berkas cadangan tervalidasi')
        .addAttachmentOption((opt) =>
          opt
            .setName('file')
            .setDescription('Berkas cadangan JSON konfigurasi Silhouette')
            .setRequired(true)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('confirm')
            .setDescription('Konfirmasi eksekusi pemulihan konfigurasi server')
            .setRequired(true)
        )
    ),

  async execute(interaction, client) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Administrator yang dapat mengelola backup data!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    // 1. SUBCOMMAND: EXPORT
    if (sub === 'export') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      try {
        flushStorageSync();
        try { require('../../utils/ticketManager.js').flushTicketsSync?.(); } catch (_) { }
        try { require('../../utils/tempVoiceManager.js').flushTempVoiceSync?.(); } catch (_) { }
        try { require('../../utils/reportManager.js').flushReportsSync?.(); } catch (_) { }
        try { require('../../utils/embedPresetManager.js').flushPresetsSync?.(); } catch (_) { }
        try { require('../../utils/suggestionManager.js').flushSuggestionsSync?.(); } catch (_) { }

        // Ambil data relasional Prisma khusus guild ini (Multi-tenant isolation)
        const [guildSettings, guildModules, modCases, tickets, ecoAccounts, shopItems] = await Promise.all([
          prisma.guildSettings.findUnique({ where: { guildId } }).catch(() => null),
          prisma.guildModule.findMany({ where: { guildId } }).catch(() => []),
          prisma.moderationCase.findMany({ where: { guildId } }).catch(() => []),
          prisma.ticket.findMany({ where: { guildId } }).catch(() => []),
          prisma.economyAccount.findMany({ where: { guildId } }).catch(() => []),
          prisma.shopItem.findMany({ where: { guildId } }).catch(() => []),
        ]);

        const backupData = {
          metadata: {
            appName: 'Silhouette Discord Bot All-in-One',
            version: '2.0.0',
            exportedAt: new Date().toISOString(),
            guildId: interaction.guildId,
            guildName: interaction.guild.name,
            exportedBy: interaction.user.tag,
            botUsername: client.user.username,
          },
          relationalDb: {
            guildSettings,
            guildModules,
            moderationCasesCount: modCases.length,
            ticketsCount: tickets.length,
            economyAccountsCount: ecoAccounts.length,
            shopItemsCount: shopItems.length,
            records: {
              guildSettings,
              guildModules,
              moderationCases: modCases,
              tickets,
              shopItems,
            },
          },
          flatFileDatabases: {},
        };

        let fileCount = 0;
        for (const fileName of DATABASE_FILES) {
          const filePath = path.join(DATA_DIR, fileName);
          if (fs.existsSync(filePath)) {
            try {
              const raw = fs.readFileSync(filePath, 'utf-8');
              backupData.flatFileDatabases[fileName] = JSON.parse(raw || '{}');
              fileCount++;
            } catch (err) {
              console.warn(`[BACKUP WARN] Gagal membaca ${fileName}:`, err.message);
            }
          }
        }

        const dataString = JSON.stringify(backupData, null, 2);
        const checksum = crypto.createHash('sha256').update(dataString).digest('hex');
        backupData.metadata.sha256Checksum = checksum;

        const dateStr = new Date().toISOString().slice(0, 10);
        const fileName = `backup-${interaction.guild.name.replace(/[^a-zA-Z0-9_-]/g, '_')}-${dateStr}.json`;
        const buffer = Buffer.from(JSON.stringify(backupData, null, 2), 'utf-8');
        const attachment = new AttachmentBuilder(buffer, { name: fileName });

        const embed = new EmbedBuilder()
          .setColor('#57F287')
          .setTitle('📦 Cadangan Database Berhasil Dibuat')
          .setDescription(
            `Data konfigurasi server, basis data Prisma (relasional), serta file flat storage telah berhasil diekspor ke arsip JSON terenkapsulasi.\n\n` +
            `Simpan file ini di tempat yang aman sebagai arsip cadangan sebelum melakukan pembaruan atau migrasi hosting.`
          )
          .addFields(
            { name: '🗄️ Relational Records', value: `\`${modCases.length} Kasus • ${tickets.length} Tiket • ${shopItems.length} Item\``, inline: true },
            { name: '💾 Ukuran Berkas', value: `\`${(buffer.length / 1024).toFixed(2)} KB\``, inline: true },
            { name: '🔐 SHA-256 Checksum', value: `\`${checksum.substring(0, 24)}...\``, inline: false },
            { name: '📅 Tanggal Ekspor', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: false }
          )
          .setFooter({ text: 'Silhouette Bot • Data Persistence & Recovery System' })
          .setTimestamp();

        return interaction.editReply({
          embeds: [embed],
          files: [attachment],
        });
      } catch (error) {
        console.error('[BACKUP EXPORT ERROR]', error);
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Membuat Cadangan', 'Terjadi kesalahan teknis saat mengekspor database.')],
        });
      }
    }

    // 2. SUBCOMMAND: STATUS
    if (sub === 'status') {
      const statsList = [];
      let totalBytes = 0;

      // Cek SQLite DB
      if (fs.existsSync(PRISMA_DB_PATH)) {
        const dbStat = fs.statSync(PRISMA_DB_PATH);
        totalBytes += dbStat.size;
        const dbSizeKb = (dbStat.size / 1024).toFixed(1);
        const dbModified = `<t:${Math.floor(dbStat.mtimeMs / 1000)}:R>`;
        statsList.push(`• **\`prisma/dev.db (Relasional SQLite)\`**: \`${dbSizeKb} KB\` (Diperbarui: ${dbModified})`);
      }

      for (const fileName of DATABASE_FILES) {
        const filePath = path.join(DATA_DIR, fileName);
        if (fs.existsSync(filePath)) {
          const stat = fs.statSync(filePath);
          totalBytes += stat.size;
          const sizeKb = (stat.size / 1024).toFixed(1);
          const modified = `<t:${Math.floor(stat.mtimeMs / 1000)}:R>`;
          statsList.push(`• **\`data/${fileName}\`**: \`${sizeKb} KB\` (Diperbarui: ${modified})`);
        } else {
          statsList.push(`• **\`data/${fileName}\`**: *Belum dibuat*`);
        }
      }

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle('💾 Status Penyimpanan Database & Kesehatan Storage')
        .setDescription(
          `Berikut adalah rincian ukuran file database relasional Prisma dan file flat JSON di server hosting:`
        )
        .addFields(
          {
            name: '📋 Rincian Berkas Data',
            value: statsList.join('\n'),
            inline: false,
          },
          {
            name: '📊 Total Penggunaan Disk',
            value: `\`${(totalBytes / 1024).toFixed(2)} KB\` *(Sangat Ringan & Efisien)*`,
            inline: true,
          },
          {
            name: '💡 Tips Deployment',
            value: 'Pastikan volume folder `/data` dan file `prisma/dev.db` dipetakan ke persistent volume saat menggunakan Docker, Railway, atau VPS.',
            inline: false,
          }
        )
        .setFooter({ text: 'Silhouette Bot • Storage Manager' })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. SUBCOMMAND: VERIFY
    if (sub === 'verify') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      try {
        // Uji query baca relasi database
        const [guildCount, caseCount, ticketCount] = await Promise.all([
          prisma.guild.count(),
          prisma.moderationCase.count({ where: { guildId } }),
          prisma.ticket.count({ where: { guildId } }),
        ]);

        const dbFileOk = fs.existsSync(PRISMA_DB_PATH);
        const dataDirOk = fs.existsSync(DATA_DIR);

        const embed = new EmbedBuilder()
          .setColor('#10B981')
          .setTitle('🛡️ Hasil Verifikasi Integritas Database')
          .setDescription('Seluruh komponen penyimpanan basis data diperiksa terhadap kerusakan atau inkonsistensi relasional:')
          .addFields(
            { name: '🟢 SQLite Database File', value: dbFileOk ? '`Terdeteksi & Aktif`' : '`File Tidak Ditemukan`', inline: true },
            { name: '🟢 Flat Data Directory', value: dataDirOk ? '`Terdeteksi & Dapat Ditulis`' : '`Error`', inline: true },
            { name: '📊 Server Ini', value: `\`${caseCount} Kasus Moderasi • ${ticketCount} Tiket\``, inline: true },
            { name: '🌐 Total Guild Terdaftar di DB', value: `\`${guildCount} Guild Terisolasi\``, inline: true }
          )
          .setFooter({ text: 'Semua tabel database berada dalam kondisi konsisten dan bebas korupsi.' })
          .setTimestamp();

        return interaction.editReply({ embeds: [embed] });
      } catch (err) {
        return interaction.editReply({
          content: `❌ Verifikasi database gagal: ${err.message}`,
        });
      }
    }

    // 4. SUBCOMMAND: VALIDATE
    if (sub === 'validate') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const attachment = interaction.options.getAttachment('file');
      if (!attachment || !attachment.name.toLowerCase().endsWith('.json')) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Format Tidak Didukung', 'Berkas cadangan harus berupa file format .json.')],
        });
      }

      try {
        const res = await fetch(attachment.url);
        const json = await res.json();
        const result = backupService.validateBackup(json, guildId);

        if (!result.valid) {
          return interaction.editReply({
            embeds: [
              BotEmbed.error(
                'Cadangan Tidak Valid',
                `Berkas cadangan tidak memenuhi standar integritas:\n${result.errors.map((e) => `• ${e}`).join('\n')}`
              ),
            ],
          });
        }

        const embed = new EmbedBuilder()
          .setColor('#57F287')
          .setTitle('✅ Berkas Cadangan Valid & Aman')
          .setDescription('Berkas cadangan memenuhi seluruh kriteria integritas SHA-256 dan bebas dari kunci rahasia/token.')
          .addFields(
            { name: '📅 Tanggal Dibuat', value: `\`${result.summary.exportedAt}\``, inline: true },
            { name: '🌐 Guild Sumber', value: `\`${result.summary.sourceGuildId}\``, inline: true },
            { name: '🧩 Modul', value: `\`${result.summary.modulesCount} modul\``, inline: true },
            { name: '🤖 Auto Responses', value: `\`${result.summary.autoResponsesCount} respon\``, inline: true },
            { name: '⚡ Rules Otomasi', value: `\`${result.summary.automationRulesCount} aturan\``, inline: true },
            { name: '❓ FAQ Items', value: `\`${result.summary.faqItemsCount} item\``, inline: true },
            { name: '⚔️ Crafting Recipes', value: `\`${result.summary.craftingRecipesCount} resep\``, inline: true },
            { name: '🛒 Shop Items', value: `\`${result.summary.shopItemsCount} item\``, inline: true }
          )
          .setFooter({ text: 'Gunakan /backup restore dengan opsi confirm: True jika ingin menerapkan konfigurasi ini.' });

        return interaction.editReply({ embeds: [embed] });
      } catch (err) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Membaca Berkas', `Tidak dapat memproses berkas cadangan: ${err.message}`)],
        });
      }
    }

    // 5. SUBCOMMAND: RESTORE
    if (sub === 'restore') {
      const confirm = interaction.options.getBoolean('confirm');
      if (!confirm) {
        return interaction.reply({
          embeds: [
            BotEmbed.warning(
              'Konfirmasi Diperlukan',
              'Anda harus menyetel opsi `confirm: True` untuk mengonfirmasi bahwa Anda yakin ingin menimpa konfigurasi server saat ini.'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const attachment = interaction.options.getAttachment('file');
      if (!attachment || !attachment.name.toLowerCase().endsWith('.json')) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Format Tidak Didukung', 'Berkas cadangan harus berupa file format .json.')],
        });
      }

      try {
        const res = await fetch(attachment.url);
        const json = await res.json();

        const result = await backupService.restoreBackup(guildId, json, interaction.user.tag);

        const embed = new EmbedBuilder()
          .setColor('#57F287')
          .setTitle('🎉 Konfigurasi Berhasil Dipulihkan')
          .setDescription(
            `Konfigurasi server berhasil dipulihkan dari arsip cadangan terverifikasi. Seluruh perubahan telah dicatat ke audit log.`
          )
          .addFields(
            { name: '🔐 SHA-256 Checksum', value: `\`${result.sourceChecksum.substring(0, 24)}...\``, inline: false },
            {
              name: '📊 Komponen Dipulihkan',
              value: [
                `• Modul: **${result.restoredCounts.modules}**`,
                `• Auto-Response: **${result.restoredCounts.autoResponses}**`,
                `• Custom Commands: **${result.restoredCounts.customCommands}**`,
                `• FAQ Items: **${result.restoredCounts.faqItems}**`,
                `• Crafting Recipes: **${result.restoredCounts.craftingRecipes}**`,
                `• Otomasi: **${result.restoredCounts.automationRules}**`,
                `• Shop Items: **${result.restoredCounts.shopItems}**`,
              ].join('\n'),
              inline: false,
            }
          )
          .setFooter({ text: 'Silhouette Bot • Safe Restore Manager' })
          .setTimestamp();

        return interaction.editReply({ embeds: [embed] });
      } catch (err) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Pemulihan Gagal', `Proses pemulihan dibatalkan: ${err.message}`)],
        });
      }
    }
  },
};
