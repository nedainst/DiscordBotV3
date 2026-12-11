const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { prisma } = require('../../utils/db/prismaClient.js');
const { validateSafeUrl } = require('../../utils/security/ssrfGuard.js');
const webhookDispatcher = require('../../utils/integrations/webhookDispatcher.js');
const rssIntegration = require('../../utils/integrations/rssIntegration.js');
const botConfig = require('../../config.json');

module.exports = {
  moduleName: 'webhook',
  data: new SlashCommandBuilder()
    .setName('webhook')
    .setDescription('Manajemen Outbound Webhook, Integrasi GitHub & RSS Server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageWebhooks)
    // 1. ADD
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Daftarkan endpoint webhook baru untuk menerima event bot')
        .addStringOption((opt) =>
          opt
            .setName('nama')
            .setDescription('Nama pengenal integrasi webhook (misal: "Server Logger", "Site Webhook")')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('target_url')
            .setDescription('Alamat URL tujuan HTTP POST (harus valid & bukan IP privat/loopback)')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('event')
            .setDescription('Pilih event yang ingin dilanggan')
            .setRequired(true)
            .addChoices(
              { name: '🌐 Semua Domain Events (*)', value: '*' },
              { name: '🛡️ Tindakan Moderasi (MODERATION_ACTION)', value: 'MODERATION_ACTION' },
              { name: '📩 Tiket Baru Dibuka (TICKET_OPENED)', value: 'TICKET_OPENED' },
              { name: '🔒 Tiket Ditutup (TICKET_CLOSED)', value: 'TICKET_CLOSED' },
              { name: '💰 Transaksi Ekonomi (ECONOMY_TRANSACTION)', value: 'ECONOMY_TRANSACTION' },
              { name: '🐙 Event GitHub (GITHUB_EVENT)', value: 'GITHUB_EVENT' },
              { name: '📰 Pakan Berita RSS (RSS_FEED)', value: 'RSS_FEED' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('secret')
            .setDescription('Secret Key opsional untuk verifikasi tanda tangan HMAC-SHA256')
            .setRequired(false)
        )
    )
    // 2. LIST
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Melihat semua endpoint webhook eksternal yang terdaftar di server ini')
    )
    // 3. REMOVE
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Menghapus pendaftaran endpoint webhook')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('ID Webhook yang ingin dihapus (dapat dilihat lewat /webhook list)')
            .setRequired(true)
        )
    )
    // 4. TEST
    .addSubcommand((sub) =>
      sub
        .setName('test')
        .setDescription('Mengirimkan payload uji coba ke webhook untuk memverifikasi koneksi')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('ID Webhook yang ingin diuji')
            .setRequired(true)
        )
    )
    // 5. HISTORY
    .addSubcommand((sub) =>
      sub
        .setName('history')
        .setDescription('Lihat log riwayat pengiriman (delivery history) dari endpoint webhook')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('ID Webhook yang ingin dicek riwayatnya')
            .setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('limit')
            .setDescription('Jumlah log yang ditampilkan (1-20, default 10)')
            .setMinValue(1)
            .setMaxValue(20)
            .setRequired(false)
        )
    )
    // 6. GITHUB
    .addSubcommand((sub) =>
      sub
        .setName('github')
        .setDescription('Panduan konfigurasi integrasi resmi GitHub Webhook ke bot')
    )
    // 7. RSS
    .addSubcommand((sub) =>
      sub
        .setName('rss')
        .setDescription('Uji coba dan pratinjau tautan RSS/Atom Feed (dengan validasi SSRF)')
        .addStringOption((opt) =>
          opt
            .setName('url')
            .setDescription('URL Feed RSS / Atom / YouTube yang ingin diuji')
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({
        content: '⚠️ Perintah ini hanya dapat dijalankan di dalam server Discord.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const member = interaction.member;
    const hasPermission =
      member.permissions.has(PermissionFlagsBits.ManageWebhooks) ||
      member.permissions.has(PermissionFlagsBits.ManageGuild) ||
      member.permissions.has(PermissionFlagsBits.Administrator);

    if (!hasPermission) {
      return interaction.reply({
        content: '⛔ Anda memerlukan izin **Manage Webhooks** atau **Manage Server** untuk menggunakan perintah ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    // ==========================================
    // 1. SUBCOMMAND: ADD
    // ==========================================
    if (sub === 'add') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const name = interaction.options.getString('nama').trim();
      const targetUrl = interaction.options.getString('target_url').trim();
      const eventChoice = interaction.options.getString('event');
      const secret = interaction.options.getString('secret')?.trim() || null;

      // Proteksi Keamanan SSRF: Validasi URL terhadap loopback, IP privat, dan metadata endpoint
      const ssrfCheck = await validateSafeUrl(targetUrl);
      if (!ssrfCheck.safe) {
        return interaction.editReply({
          content: `❌ **Target URL Ditolak:** ${ssrfCheck.reason}\nSistem mencegah pengiriman webhook ke alamat internal, IP privat, atau loopback demi keamanan.`,
        });
      }

      await prisma.guild.upsert({
        where: { id: guildId },
        update: {},
        create: { id: guildId },
      });

      const subscriptions = JSON.stringify([eventChoice]);
      const endpoint = await prisma.webhookEndpoint.create({
        data: {
          guildId,
          name,
          targetUrl,
          secretKey: secret,
          eventSubscriptions: subscriptions,
          active: true,
        },
      });

      let maskedUrl = targetUrl;
      try {
        const parsed = new URL(targetUrl);
        maskedUrl = `${parsed.protocol}//${parsed.hostname}${parsed.pathname.length > 20 ? parsed.pathname.substring(0, 20) + '...' : parsed.pathname}`;
      } catch (_) {}

      const embed = new EmbedBuilder()
        .setColor(botConfig.colors.success || '#00FF7F')
        .setTitle('✅ Endpoint Webhook Berhasil Didaftarkan')
        .setDescription('Bot akan mulai mengirimkan notifikasi event secara asinkron ke URL tujuan Anda.')
        .addFields(
          { name: '🆔 ID Webhook', value: `\`${endpoint.id}\``, inline: true },
          { name: '🏷️ Nama Integrasi', value: `**${endpoint.name}**`, inline: true },
          { name: '📡 Langganan Event', value: `\`${eventChoice}\``, inline: true },
          { name: '🌐 Target URL (Masked)', value: `\`${maskedUrl}\``, inline: false },
          {
            name: '🔐 HMAC-SHA256 Signature',
            value: secret
              ? `🟢 **Aktif** (\`${webhookDispatcher.maskSecret(secret)}\`)`
              : '⚪ **Tidak Digunakan** (Disarankan gunakan secret untuk verifikasi)',
            inline: false,
          }
        )
        .setFooter({ text: 'Gunakan /webhook test <id> untuk memeriksa koneksi webhook Anda.' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // ==========================================
    // 2. SUBCOMMAND: LIST
    // ==========================================
    if (sub === 'list') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const endpoints = await prisma.webhookEndpoint.findMany({
        where: { guildId },
        include: {
          deliveries: {
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (endpoints.length === 0) {
        return interaction.editReply({
          content: 'ℹ️ Belum ada endpoint webhook eksternal yang didaftarkan di server ini.\nGunakan `/webhook add` untuk mendaftarkan endpoint baru.',
        });
      }

      const embed = new EmbedBuilder()
        .setColor(botConfig.colors.primary || '#5865F2')
        .setTitle(`📡 Daftar Webhook Integrasi • ${interaction.guild.name}`)
        .setDescription(`Ditemukan **${endpoints.length}** endpoint webhook terdaftar di server ini.`)
        .setTimestamp();

      endpoints.forEach((ep, idx) => {
        let subs = [];
        try {
          subs = JSON.parse(ep.eventSubscriptions || '[]');
        } catch (_) {
          subs = [];
        }

        let masked = ep.targetUrl;
        try {
          const parsed = new URL(ep.targetUrl);
          masked = `${parsed.protocol}//${parsed.hostname}${parsed.pathname.substring(0, 10)}...`;
        } catch (_) {}

        const lastDelivery = ep.deliveries[0];
        const lastStatus = lastDelivery
          ? (lastDelivery.success ? '🟢 200 OK' : `🔴 HTTP ${lastDelivery.statusCode || 'Err'}`)
          : '⚪ Belum ada pengiriman';

        embed.addFields({
          name: `${idx + 1}. ${ep.name} ${ep.active ? '🟢' : '🔴'}`,
          value:
            `• **ID:** \`${ep.id}\`\n` +
            `• **Target:** \`${masked}\`\n` +
            `• **Events:** \`${subs.join(', ') || '*'}\`\n` +
            `• **HMAC:** ${ep.secretKey ? `\`${webhookDispatcher.maskSecret(ep.secretKey)}\`` : 'Nonaktif'} | **Status Terakhir:** ${lastStatus}`,
          inline: false,
        });
      });

      return interaction.editReply({ embeds: [embed] });
    }

    // ==========================================
    // 3. SUBCOMMAND: REMOVE
    // ==========================================
    if (sub === 'remove') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const id = interaction.options.getString('id').trim();

      const existing = await prisma.webhookEndpoint.findFirst({
        where: { id, guildId },
      });

      if (!existing) {
        return interaction.editReply({
          content: `❌ Endpoint webhook dengan ID \`${id}\` tidak ditemukan di server ini.`,
        });
      }

      await prisma.webhookDelivery.deleteMany({
        where: { endpointId: id },
      });

      await prisma.webhookEndpoint.delete({
        where: { id },
      });

      return interaction.editReply({
        content: `✅ Endpoint webhook **${existing.name}** (\`${id}\`) beserta seluruh riwayat pengirimannya berhasil dihapus permanen.`,
      });
    }

    // ==========================================
    // 4. SUBCOMMAND: TEST
    // ==========================================
    if (sub === 'test') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const id = interaction.options.getString('id').trim();

      const endpoint = await prisma.webhookEndpoint.findFirst({
        where: { id, guildId },
      });

      if (!endpoint) {
        return interaction.editReply({
          content: `❌ Endpoint webhook dengan ID \`${id}\` tidak ditemukan di server ini.`,
        });
      }

      const testPayload = {
        guildId,
        guildName: interaction.guild.name,
        triggeredBy: interaction.user.tag,
        message: 'Pengujian koneksi webhook dari Discord Bot All-in-One.',
        timestamp: new Date().toISOString(),
      };

      try {
        await webhookDispatcher.sendWithRetry(endpoint, 'TEST_PING', testPayload, { maxRetries: 1 });

        const latestDelivery = await prisma.webhookDelivery.findFirst({
          where: { endpointId: endpoint.id },
          orderBy: { createdAt: 'desc' },
        });

        if (latestDelivery && latestDelivery.success) {
          return interaction.editReply({
            content: `🎉 **Uji Coba Berhasil!** Endpoint **${endpoint.name}** merespons dengan status \`HTTP ${latestDelivery.statusCode}\`. Koneksi aktif dan siap menerima domain events.`,
          });
        } else {
          return interaction.editReply({
            content: `⚠️ **Uji Coba Gagal:** Endpoint merespons dengan status \`HTTP ${latestDelivery?.statusCode || 'Timeout/Error'}\`.\nDetail respons: \`${latestDelivery?.responseBody || 'Tidak ada respons'}\``,
          });
        }
      } catch (testErr) {
        return interaction.editReply({
          content: `❌ Terjadi kesalahan teknis saat mengirim data uji coba: ${testErr.message}`,
        });
      }
    }

    // ==========================================
    // 5. SUBCOMMAND: HISTORY
    // ==========================================
    if (sub === 'history') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const id = interaction.options.getString('id').trim();
      const limit = interaction.options.getInteger('limit') || 10;

      const endpoint = await prisma.webhookEndpoint.findFirst({
        where: { id, guildId },
      });

      if (!endpoint) {
        return interaction.editReply({
          content: `❌ Endpoint webhook dengan ID \`${id}\` tidak ditemukan di server ini.`,
        });
      }

      const deliveries = await webhookDispatcher.getDeliveryHistory(endpoint.id, limit);

      if (deliveries.length === 0) {
        return interaction.editReply({
          content: `📜 Belum ada riwayat pengiriman untuk webhook **${endpoint.name}**.`,
        });
      }

      const embed = new EmbedBuilder()
        .setColor(botConfig.colors.primary || '#5865F2')
        .setTitle(`📜 Delivery History: ${endpoint.name}`)
        .setDescription(`Menampilkan **${deliveries.length}** pengiriman terakhir ke \`${endpoint.targetUrl}\`:`)
        .setTimestamp();

      deliveries.forEach((d, idx) => {
        const timeStr = `<t:${Math.floor(new Date(d.createdAt).getTime() / 1000)}:R>`;
        const statusBadge = d.success ? '🟢 200 OK' : `🔴 HTTP ${d.statusCode || 'ERR'}`;
        const retryBadge = d.retryCount > 0 ? ` (🔁 ${d.retryCount}x retry)` : '';

        embed.addFields({
          name: `#${idx + 1}. [${d.eventType}] ${statusBadge}${retryBadge}`,
          value:
            `• **Waktu:** ${timeStr}\n` +
            `• **Respons:** \`${(d.responseBody || 'Kosong').substring(0, 100)}\`\n` +
            `• **ID Pengiriman:** \`${d.id}\``,
          inline: false,
        });
      });

      return interaction.editReply({ embeds: [embed] });
    }

    // ==========================================
    // 6. SUBCOMMAND: GITHUB
    // ==========================================
    if (sub === 'github') {
      const embed = new EmbedBuilder()
        .setColor('#24292F')
        .setTitle('🐙 Panduan Integrasi GitHub Webhook')
        .setDescription(
          'Anda dapat menghubungkan repositori GitHub Anda untuk mengirimkan notifikasi commit, PR, issues, dan release langsung ke Discord.'
        )
        .addFields(
          {
            name: '1. Payload URL',
            value: '`https://domain-bot-anda.com/api/webhooks/github` (atau URL bot Anda)',
          },
          {
            name: '2. Content type',
            value: '`application/json`',
          },
          {
            name: '3. Secret',
            value: 'Gunakan secret key acak dan masukkan juga di `/webhook add` dengan nama GitHub Webhook.',
          },
          {
            name: '4. Events yang Didukung',
            value: '• `Pushes` (Commit baru & branch)\n• `Issues` (Buka, tutup, assign)\n• `Pull requests` (PR baru & merge)\n• `Releases` (Rilis baru)',
          }
        )
        .setFooter({ text: 'Sistem menggunakan verifikasi timing-safe HMAC-SHA256 untuk memastikan keaslian paket GitHub.' })
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // ==========================================
    // 7. SUBCOMMAND: RSS
    // ==========================================
    if (sub === 'rss') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const url = interaction.options.getString('url').trim();

      const result = await rssIntegration.fetchFeed(url);
      if (!result.success) {
        return interaction.editReply({
          content: `❌ Gagal mengambil feed: ${result.error}`,
        });
      }

      const embed = new EmbedBuilder()
        .setColor('#FF6600')
        .setTitle(`📰 Pratinjau Feed: ${result.feedTitle}`)
        .setURL(result.feedLink || url)
        .setDescription(`Ditemukan **${result.items.length}** artikel/konten dalam feed XML ini.\n\n### 📌 Artikel Terbaru:`)
        .setTimestamp();

      result.items.slice(0, 3).forEach((item, idx) => {
        embed.addFields({
          name: `${idx + 1}. ${item.title}`,
          value: `• **Link:** [Buka Artikel](${item.link})\n• **Waktu:** ${item.pubDate ? `<t:${Math.floor(new Date(item.pubDate).getTime() / 1000)}:R>` : 'Baru'}\n• **Penulis:** \`${item.author || 'Redaksi'}\``,
          inline: false,
        });
      });

      return interaction.editReply({ embeds: [embed] });
    }
  },
};
