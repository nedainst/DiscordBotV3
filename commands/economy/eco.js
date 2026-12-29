const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  MessageFlags,
} = require('discord.js');
const economyService = require('../../utils/economyService.js');
const { buildEcoNavigation } = require('../../utils/featureNavigation.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('eco')
    .setDescription('Sistem Ekonomi, Dompet Saldo, Hadiah Harian & Toko Server')
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Navigasi Ekonomi & Toko Server (Mode Member & Admin)')
        .addStringOption((opt) =>
          opt
            .setName('tampilan')
            .setDescription('Pilih mode tampilan panel (Otomatis menyesuaikan izin Anda)')
            .setRequired(false)
            .addChoices(
              { name: '👥 Mode Member', value: 'member' },
              { name: '👑 Mode Admin', value: 'admin' }
            )
        )
    )
    // 1. BALANCE
    .addSubcommand((sub) =>
      sub
        .setName('balance')
        .setDescription('Cek saldo koin (balance) Anda atau member lain')
        .addUserOption((opt) => opt.setName('user').setDescription('Member yang ingin dicek (opsional)').setRequired(false))
    )
    // 2. DAILY
    .addSubcommand((sub) =>
      sub
        .setName('daily')
        .setDescription('Ambil hadiah koin harian Anda (Gratis setiap 24 jam)')
    )
    // 3. WEEKLY
    .addSubcommand((sub) =>
      sub
        .setName('weekly')
        .setDescription('Ambil hadiah koin mingguan Anda (Gratis setiap 7 hari)')
    )
    // 4. WORK
    .addSubcommand((sub) =>
      sub
        .setName('work')
        .setDescription('Bekerja untuk mendapatkan koin tambahan (Cooldown: 1 jam)')
    )
    // 5. TRANSFER
    .addSubcommand((sub) =>
      sub
        .setName('transfer')
        .setDescription('Kirim koin dompet Anda ke member lain secara aman')
        .addUserOption((opt) => opt.setName('target').setDescription('Member penerima koin').setRequired(true))
        .addIntegerOption((opt) => opt.setName('jumlah').setDescription('Jumlah koin yang dikirim').setMinValue(1).setRequired(true))
    )
    // 6. DEPOSIT
    .addSubcommand((sub) =>
      sub
        .setName('deposit')
        .setDescription('Setor koin dari dompet ke tabungan bank')
        .addIntegerOption((opt) => opt.setName('jumlah').setDescription('Jumlah koin yang disetor').setMinValue(1).setRequired(true))
    )
    // 7. WITHDRAW
    .addSubcommand((sub) =>
      sub
        .setName('withdraw')
        .setDescription('Tarik koin dari tabungan bank ke dompet tunai')
        .addIntegerOption((opt) => opt.setName('jumlah').setDescription('Jumlah koin yang ditarik').setMinValue(1).setRequired(true))
    )
    // 8. SHOP
    .addSubcommand((sub) =>
      sub
        .setName('shop')
        .setDescription('Buka toko server dan lihat barang atau peran yang dijual')
    )
    // 9. BUY
    .addSubcommand((sub) =>
      sub
        .setName('buy')
        .setDescription('Beli barang langsung dari toko server')
        .addStringOption((opt) => opt.setName('nama_barang').setDescription('Nama barang yang ingin dibeli').setRequired(true))
    )
    // 10. INVENTORY
    .addSubcommand((sub) =>
      sub
        .setName('inventory')
        .setDescription('Lihat tas inventaris barang yang Anda miliki')
        .addUserOption((opt) => opt.setName('user').setDescription('Member yang ingin dicek (opsional)').setRequired(false))
    )
    // 11. USE
    .addSubcommand((sub) =>
      sub
        .setName('use')
        .setDescription('Gunakan barang dari tas inventaris RPG Anda')
        .addStringOption((opt) => opt.setName('nama_barang').setDescription('Nama barang yang ingin digunakan').setRequired(true))
    )
    // 12. LEADERBOARD
    .addSubcommand((sub) =>
      sub
        .setName('leaderboard')
        .setDescription('Papan peringkat orang terkaya di server')
        .addStringOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Kategori peringkat kekayaan (Default: Total)')
            .setRequired(false)
            .addChoices(
              { name: '💎 Total Kekayaan (Wallet + Bank)', value: 'total' },
              { name: '💰 Uang Tunai (Wallet)', value: 'wallet' },
              { name: '🏦 Tabungan Bank', value: 'bank' }
            )
        )
    )
    // 13. HISTORY
    .addSubcommand((sub) =>
      sub
        .setName('history')
        .setDescription('Lihat riwayat mutasi transaksi koin dari ledger audit')
        .addUserOption((opt) => opt.setName('user').setDescription('Pilih member yang ingin dicek mutasinya (opsional)').setRequired(false))
        .addIntegerOption((opt) => opt.setName('limit').setDescription('Jumlah transaksi yang ditampilkan (1-20, default 10)').setMinValue(1).setMaxValue(20).setRequired(false))
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // ==========================================
    // 0. SUBCOMMAND: MENU (NAVIGASI TERPADU)
    // ==========================================
    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const nav = buildEcoNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 1. BALANCE
    // ==========================================
    if (subcommand === 'balance') {
      const targetUser = interaction.options.getUser('user') || interaction.user;
      const account = await economyService.getAccount(interaction.guildId, targetUser.id);

      try {
        const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
        const rendered = await messageRenderer.render(interaction.guildId, 'ECONOMY_BALANCE', {
          guild: interaction.guild,
          user: targetUser,
          username: targetUser.username,
          wallet: account.wallet.toLocaleString('id-ID'),
          balance: account.wallet.toLocaleString('id-ID'),
          bank: account.bank.toLocaleString('id-ID'),
          totalWealth: account.total.toLocaleString('id-ID'),
        });
        if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
          return interaction.reply(rendered);
        }
      } catch (_) {}

      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle(`💳 Saldo Koin - ${targetUser.username}`)
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: '💰 Uang Tunai (Wallet)', value: `**${account.wallet.toLocaleString('id-ID')}** Koin`, inline: true },
          { name: '🏦 Tabungan Bank', value: `**${account.bank.toLocaleString('id-ID')}** Koin`, inline: true },
          { name: '💎 Total Kekayaan', value: `**${account.total.toLocaleString('id-ID')}** Koin`, inline: false }
        )
        .setFooter({ text: 'Sistem Ekonomi Terpadu', iconURL: interaction.guild.iconURL() })
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 2. DAILY
    // ==========================================
    if (subcommand === 'daily') {
      const reward = 500;
      const result = await economyService.claimDaily(interaction.guildId, interaction.user.id, reward);

      if (!result.success) {
        const hours = Math.floor(result.remaining / (1000 * 60 * 60));
        const minutes = Math.floor((result.remaining % (1000 * 60 * 60)) / (1000 * 60));

        const errEmbed = new EmbedBuilder()
          .setColor(config.colors.danger)
          .setTitle('⏳ Waktu Belum Tiba!')
          .setDescription(`Anda sudah mengambil hadiah harian hari ini.\nSilakan kembali lagi dalam **${hours} jam ${minutes} menit**.`)
          .setTimestamp();

        return interaction.reply({ embeds: [errEmbed], flags: MessageFlags.Ephemeral });
      }

      try {
        const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
        const rendered = await messageRenderer.render(interaction.guildId, 'ECONOMY_DAILY_CLAIM', {
          guild: interaction.guild,
          user: interaction.user,
          username: interaction.user.username,
          amount: reward.toLocaleString('id-ID'),
          balance: result.newBalance.toLocaleString('id-ID'),
        });
        if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
          return interaction.reply(rendered);
        }
      } catch (_) {}

      const embed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('🎁 Hadiah Harian Berhasil Diambil!')
        .setDescription(`Selamat! Anda mendapatkan **${reward} Koin** hari ini.\nTotal Saldo Dompet Anda sekarang: **${result.newBalance.toLocaleString('id-ID')} Koin**.`)
        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 3. WEEKLY
    // ==========================================
    if (subcommand === 'weekly') {
      const reward = 3000;
      const result = await economyService.claimWeekly(interaction.guildId, interaction.user.id, reward);

      if (!result.success) {
        const days = Math.floor(result.remaining / (1000 * 60 * 60 * 24));
        const hours = Math.floor((result.remaining % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

        const errEmbed = new EmbedBuilder()
          .setColor(config.colors.danger)
          .setTitle('⏳ Hadiah Mingguan Belum Tersedia!')
          .setDescription(`Anda sudah mengklaim hadiah mingguan.\nSilakan kembali lagi dalam **${days} hari ${hours} jam**.`)
          .setTimestamp();

        return interaction.reply({ embeds: [errEmbed], flags: MessageFlags.Ephemeral });
      }

      const embed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('💎 Hadiah Mingguan Berhasil Diambil!')
        .setDescription(`Luar biasa! Anda mendapatkan bonus mingguan **${reward.toLocaleString('id-ID')} Koin**.\nSaldo Dompet sekarang: **${result.newBalance.toLocaleString('id-ID')} Koin**.`)
        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 4. WORK
    // ==========================================
    if (subcommand === 'work') {
      const result = await economyService.work(interaction.guildId, interaction.user.id);

      if (!result.success) {
        const minutes = Math.floor(result.remaining / (1000 * 60));
        const seconds = Math.floor((result.remaining % (1000 * 60)) / 1000);

        const errEmbed = new EmbedBuilder()
          .setColor(config.colors.danger)
          .setTitle('⏳ Masih Lelah!')
          .setDescription(`Anda baru saja selesai bekerja. Istirahatlah sejenak dan coba lagi dalam **${minutes} menit ${seconds} detik**.`)
          .setTimestamp();

        return interaction.reply({ embeds: [errEmbed], flags: MessageFlags.Ephemeral });
      }

      const jobs = [
        'menjadi kasir minimarket',
        'mengembangkan bot Discord',
        'menulis kode aplikasi web',
        'merapikan rak perpustakaan server',
        'menjual minuman dingin di kafe komunitas'
      ];
      const randomJob = jobs[Math.floor(Math.random() * jobs.length)];

      try {
        const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
        const rendered = await messageRenderer.render(interaction.guildId, 'ECONOMY_WORK', {
          guild: interaction.guild,
          user: interaction.user,
          username: interaction.user.username,
          job: randomJob,
          amount: result.earned.toLocaleString('id-ID'),
          balance: result.newBalance.toLocaleString('id-ID'),
        });
        if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
          return interaction.reply(rendered);
        }
      } catch (_) {}

      const embed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('💼 Gaji Kerja Diterima!')
        .setDescription(`Setelah giat **${randomJob}**, Anda menerima upah sebesar **${result.earned} Koin**.\nSaldo Dompet sekarang: **${result.newBalance.toLocaleString('id-ID')} Koin**.`)
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 5. TRANSFER
    // ==========================================
    if (subcommand === 'transfer') {
      const targetUser = interaction.options.getUser('target');
      const amount = interaction.options.getInteger('jumlah');

      if (targetUser.bot) {
        return interaction.reply({ content: '❌ Anda tidak dapat mengirim koin kepada akun bot!', flags: MessageFlags.Ephemeral });
      }

      try {
        const res = await economyService.transfer({
          guildId: interaction.guildId,
          senderId: interaction.user.id,
          receiverId: targetUser.id,
          amount
        });

        try {
          const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
          const rendered = await messageRenderer.render(interaction.guildId, 'ECONOMY_TRANSFER_SUCCESS', {
            guild: interaction.guild,
            user: targetUser,
            sender: interaction.user,
            amount: amount.toLocaleString('id-ID'),
            balance: res.senderWallet.toLocaleString('id-ID'),
          });
          if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
            return interaction.reply(rendered);
          }
        } catch (_) {}

        const embed = new EmbedBuilder()
          .setColor(config.colors.success)
          .setTitle('💸 Transfer Koin Berhasil!')
          .setDescription(
            `Anda berhasil mengirim **${amount.toLocaleString('id-ID')} Koin** kepada ${targetUser}.\n\n` +
            `💰 **Sisa Dompet Anda:** ${res.senderWallet.toLocaleString('id-ID')} Koin\n` +
            `📥 **Saldo Dompet Penerima:** ${res.receiverWallet.toLocaleString('id-ID')} Koin`
          )
          .setTimestamp();

        return interaction.reply({ embeds: [embed] });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal transfer: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    // ==========================================
    // 6. DEPOSIT
    // ==========================================
    if (subcommand === 'deposit') {
      const amount = interaction.options.getInteger('jumlah');

      try {
        const res = await economyService.deposit(interaction.guildId, interaction.user.id, amount);

        const embed = new EmbedBuilder()
          .setColor(config.colors.success)
          .setTitle('🏦 Setor Tunai ke Bank Berhasil')
          .setDescription(
            `Berhasil menyetorkan **${amount.toLocaleString('id-ID')} Koin** ke rekening bank Anda.\n\n` +
            `💰 **Sisa Dompet:** ${res.wallet.toLocaleString('id-ID')} Koin\n` +
            `🏦 **Total di Bank:** ${res.bank.toLocaleString('id-ID')} Koin`
          )
          .setTimestamp();

        return interaction.reply({ embeds: [embed] });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal setor tunai: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    // ==========================================
    // 7. WITHDRAW
    // ==========================================
    if (subcommand === 'withdraw') {
      const amount = interaction.options.getInteger('jumlah');

      try {
        const res = await economyService.withdraw(interaction.guildId, interaction.user.id, amount);

        const embed = new EmbedBuilder()
          .setColor(config.colors.success)
          .setTitle('🏧 Penarikan Koin Berhasil')
          .setDescription(
            `Berhasil menarik **${amount.toLocaleString('id-ID')} Koin** dari bank ke dompet tunai Anda.\n\n` +
            `💰 **Total Dompet:** ${res.wallet.toLocaleString('id-ID')} Koin\n` +
            `🏦 **Sisa di Bank:** ${res.bank.toLocaleString('id-ID')} Koin`
          )
          .setTimestamp();

        return interaction.reply({ embeds: [embed] });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal menarik koin: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    // ==========================================
    // 8. SHOP
    // ==========================================
    if (subcommand === 'shop') {
      const items = await economyService.getShopItems(interaction.guildId);

      if (items.length === 0) {
        return interaction.reply({
          content: '🛒 Saat ini belum ada barang yang dijual di toko server ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle('🛒 Toko Server (Economy Shop)')
        .setDescription('Gunakan `/eco buy <nama_barang>` untuk membeli barang pilihan Anda.')
        .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
        .setTimestamp();

      let itemList = '';
      items.forEach((item, index) => {
        const stockStr = item.stock === -1 ? 'Tak Terbatas' : `${item.stock} buah`;
        itemList += `**${index + 1}. ${item.name}**\n> 💰 Harga: **${item.price.toLocaleString('id-ID')} Koin** | Stok: **${stockStr}**\n> 📝 ${item.description || 'Tidak ada deskripsi'}\n\n`;
      });

      embed.addFields({ name: '🎁 Barang Tersedia:', value: itemList });

      try {
        const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
        const rendered = await messageRenderer.render(interaction.guildId, 'ECONOMY_SHOP_LIST', {
          guild: interaction.guild,
          server: interaction.guild.name,
        });
        if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
          if (rendered.embeds?.[0]) {
            rendered.embeds[0].addFields({ name: '🎁 Barang Tersedia:', value: itemList });
          }
          return interaction.reply(rendered);
        }
      } catch (_) {}

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 9. BUY
    // ==========================================
    if (subcommand === 'buy') {
      const itemName = interaction.options.getString('nama_barang');

      try {
        const result = await economyService.buyItem(interaction.guildId, interaction.user.id, itemName);

        // Jika item memiliki role reward, berikan role ke member
        if (result.item.roleRewardId) {
          const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
          if (member) {
            await member.roles.add(result.item.roleRewardId).catch(() => {});
          }
        }

        try {
          const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
          const rendered = await messageRenderer.render(interaction.guildId, 'ECONOMY_BUY_SUCCESS', {
            guild: interaction.guild,
            user: interaction.user,
            username: interaction.user.username,
            item: result.item.name,
            price: result.item.price.toLocaleString('id-ID'),
            balance: result.remainingWallet.toLocaleString('id-ID'),
          });
          if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
            return interaction.reply(rendered);
          }
        } catch (_) {}

        const embed = new EmbedBuilder()
          .setColor(config.colors.success)
          .setTitle('🛍️ Pembelian Berhasil!')
          .setDescription(
            `Selamat! Anda telah membeli **${result.item.name}** seharga **${result.item.price.toLocaleString('id-ID')} Koin**.\n` +
            `💰 **Sisa Saldo Dompet:** ${result.remainingWallet.toLocaleString('id-ID')} Koin.`
          )
          .setTimestamp();

        return interaction.reply({ embeds: [embed] });
      } catch (err) {
        return interaction.reply({ content: `❌ Pembelian gagal: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    // ==========================================
    // 10. INVENTORY
    // ==========================================
    if (subcommand === 'inventory') {
      const targetUser = interaction.options.getUser('user') || interaction.user;
      const inv = await economyService.getUserInventory(interaction.guildId, targetUser.id);
      const itemKeys = Object.keys(inv);

      if (itemKeys.length === 0) {
        return interaction.reply({
          content: `🎒 Tas inventaris ${targetUser} masih kosong.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle(`🎒 Inventaris Barang - ${targetUser.username}`)
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
        .setTimestamp();

      let invText = '';
      itemKeys.forEach((itemName) => {
        invText += `• **${itemName}** — \`${inv[itemName]}x\`\n`;
      });

      embed.setDescription(invText);
      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 11. USE (RPG CONSUMABLE / ITEM)
    // ==========================================
    if (subcommand === 'use') {
      const itemName = interaction.options.getString('nama_barang');

      try {
        const result = await economyService.useItem(interaction.guildId, interaction.user.id, itemName);

        const embed = new EmbedBuilder()
          .setColor(config.colors.success)
          .setTitle('✨ Penggunaan Item Berhasil!')
          .setDescription(
            `Anda telah menggunakan **1x ${result.itemName}**.\n\n` +
            `📝 **Efek:** ${result.effect}\n` +
            `🎒 **Sisa di Inventaris:** \`${result.remainingQty}x\`\n` +
            (result.bonusCoins > 0 ? `💰 **Saldo Dompet Sekarang:** **${result.newWallet.toLocaleString('id-ID')} Koin**` : '')
          )
          .setTimestamp();

        return interaction.reply({ embeds: [embed] });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal menggunakan item: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    // ==========================================
    // 12. LEADERBOARD
    // ==========================================
    if (subcommand === 'leaderboard') {
      await interaction.deferReply();
      const kategori = interaction.options.getString('kategori') || 'total';
      const lb = await economyService.getLeaderboard(interaction.guildId, 10, kategori);

      if (lb.length === 0) {
        return interaction.editReply({ content: '📊 Belum ada data kekayaan anggota di server ini.' });
      }

      const kategoriLabel =
        kategori === 'wallet'
          ? '💰 Uang Tunai (Wallet)'
          : kategori === 'bank'
          ? '🏦 Tabungan Bank'
          : '💎 Total Kekayaan (Wallet + Bank)';

      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle(`🏆 Papan Peringkat Ekonomi Server`)
        .setDescription(`Kategori: **${kategoriLabel}**\nMenampilkan 10 anggota terkaya di server saat ini:`)
        .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
        .setTimestamp();

      const medals = ['🥇', '🥈', '🥉'];
      const lines = lb.map((item, idx) => {
        const medal = medals[idx] || `\`#${item.rank}\``;
        const targetStr = `<@${item.userId}>`;
        const val = kategori === 'wallet' ? item.wallet : kategori === 'bank' ? item.bank : item.total;
        return `${medal} ${targetStr} — **${val.toLocaleString('id-ID')} Koin**\n> 💰 Dompet: \`${item.wallet.toLocaleString('id-ID')}\` | 🏦 Bank: \`${item.bank.toLocaleString('id-ID')}\``;
      });

      embed.addFields({ name: 'Peringkat Teratas:', value: lines.join('\n\n') });
      return interaction.editReply({ embeds: [embed] });
    }

    // ==========================================
    // 13. HISTORY (LEDGER AUDIT TRAIL)
    // ==========================================
    if (subcommand === 'history') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const targetUser = interaction.options.getUser('user') || interaction.user;
      const limit = interaction.options.getInteger('limit') || 10;

      const history = await economyService.getTransactionHistory(interaction.guildId, targetUser.id, limit);

      if (history.length === 0) {
        return interaction.editReply({
          content: `📜 Belum ada catatan transaksi pada ledger untuk ${targetUser}.`
        });
      }

      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle(`📜 Riwayat Transaksi Ledger - ${targetUser.username}`)
        .setDescription(`Menampilkan **${history.length}** mutasi transaksi terakhir yang diaudit secara atomik:`)
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
        .setTimestamp();

      const typeEmojis = {
        DAILY: '🎁',
        WEEKLY: '💎',
        WORK: '💼',
        TRANSFER: '💸',
        DEPOSIT: '🏦',
        WITHDRAW: '🏧',
        SHOP_BUY: '🛍️',
        RPG_USE: '✨',
        GAME_WIN: '🎮',
        GAME_BET: '🎲',
        PET: '🐾',
        FISHING: '🎣',
        BOSS_RAID: '🐉',
        QUEST: '📜',
        CHAT_DROP: '📦',
        SUGGESTION_POPULAR: '🌟',
        SUGGESTION_REWARD: '💡',
        REWARD: '🌟',
        SPEND: '🛒',
        ADMIN_ADJUST: '⚖️',
        ADMIN_ADD: '➕',
        ADMIN_REMOVE: '➖'
      };

      const lines = history.map((tx, idx) => {
        const emoji = typeEmojis[tx.type] || '🪙';
        const isSender = tx.senderId === targetUser.id;
        const isReceiver = tx.receiverId === targetUser.id;
        let flowPrefix = '';
        if (isSender && !isReceiver) flowPrefix = '-';
        else if (!isSender && isReceiver) flowPrefix = '+';

        const timeStr = `<t:${Math.floor(new Date(tx.createdAt).getTime() / 1000)}:R>`;
        return `**${idx + 1}. ${emoji} [${tx.type}]** \`${flowPrefix}${tx.amount.toLocaleString('id-ID')} Koin\` • ${timeStr}\n> 📝 ${tx.description || 'Tidak ada keterangan'}\n> 🔑 \`${tx.idempotencyKey.substring(0, 24)}...\``;
      });

      embed.addFields({ name: 'Daftar Mutasi:', value: lines.join('\n\n') });
      return interaction.editReply({ embeds: [embed] });
    }
  },
};
