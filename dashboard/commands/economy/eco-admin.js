const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const economyService = require('../../utils/economyService.js');
const { buildEcoNavigation } = require('../../utils/featureNavigation.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('eco-admin')
    .setDescription('Manajemen Sistem Ekonomi, Saldo Member, Toko Server & Ledger (Khusus Admin)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    // 0. MENU ADMIN
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Dashboard Manajemen Ekonomi Server')
    )
    // 1. TAMBAH-KOIN
    .addSubcommand((sub) =>
      sub
        .setName('tambah-koin')
        .setDescription('Tambahkan koin ke saldo kas member dengan audit trail')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addIntegerOption((opt) => opt.setName('jumlah').setDescription('Jumlah koin yang ditambahkan').setRequired(true).setMinValue(1))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan penambahan saldo').setRequired(false))
    )
    // 2. KURANGI-KOIN
    .addSubcommand((sub) =>
      sub
        .setName('kurangi-koin')
        .setDescription('Kurangi koin dari saldo member dengan audit trail')
        .addUserOption((opt) => opt.setName('user').setDescription('Target member').setRequired(true))
        .addIntegerOption((opt) => opt.setName('jumlah').setDescription('Jumlah koin yang dikurangi').setRequired(true).setMinValue(1))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan pengurangan saldo').setRequired(false))
    )
    // 3. TAMBAH-BARANG
    .addSubcommand((sub) =>
      sub
        .setName('tambah-barang')
        .setDescription('Tambahkan barang atau role baru ke toko server')
        .addStringOption((opt) => opt.setName('nama').setDescription('Nama barang yang dijual').setRequired(true))
        .addIntegerOption((opt) => opt.setName('harga').setDescription('Harga barang dalam koin').setRequired(true).setMinValue(1))
        .addStringOption((opt) => opt.setName('deskripsi').setDescription('Keterangan singkat tentang barang ini').setRequired(true))
        .addRoleOption((opt) => opt.setName('role').setDescription('Role yang akan diberikan saat dibeli (opsional)').setRequired(false))
        .addIntegerOption((opt) => opt.setName('stok').setDescription('Jumlah stok (-1 untuk tak terbatas, default: -1)').setRequired(false))
    )
    // 4. HAPUS-BARANG
    .addSubcommand((sub) =>
      sub
        .setName('hapus-barang')
        .setDescription('Hapus barang dari katalog toko server')
        .addStringOption((opt) => opt.setName('nama').setDescription('Nama barang yang ingin dihapus').setRequired(true))
    )
    // 5. RIWAYAT-LEDGER
    .addSubcommand((sub) =>
      sub
        .setName('riwayat-ledger')
        .setDescription('Audit log riwayat mutasi transaksi seluruh server atau pengguna')
        .addUserOption((opt) => opt.setName('user').setDescription('Filter berdasarkan member tertentu (opsional)').setRequired(false))
        .addIntegerOption((opt) => opt.setName('limit').setDescription('Jumlah transaksi yang ditampilkan (1-25, default: 15)').setMinValue(1).setMaxValue(25).setRequired(false))
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // 0. MENU ADMIN
    if (subcommand === 'menu') {
      const nav = buildEcoNavigation(interaction.guild, interaction.member, 'admin');
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. TAMBAH-KOIN
    if (subcommand === 'tambah-koin') {
      const targetUser = interaction.options.getUser('user');
      const amount = interaction.options.getInteger('jumlah');
      const reason = interaction.options.getString('alasan') || 'Penyesuaian saldo admin via /eco-admin';

      const res = await economyService.adminAdjust({
        guildId: interaction.guildId,
        targetId: targetUser.id,
        adminId: interaction.user.id,
        type: 'add',
        amount,
        reason
      });

      const embed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('✅ Koin Berhasil Ditambahkan (Ledger Audited)')
        .setDescription(
          `Berhasil menambahkan **${amount.toLocaleString('id-ID')} Koin** kepada ${targetUser}.\n\n` +
          `💰 **Saldo Dompet Baru:** ${res.account.wallet.toLocaleString('id-ID')} Koin\n` +
          `📝 **Alasan:** ${reason}\n` +
          `🔑 **Idempotency Key:** \`${res.transaction.idempotencyKey}\``
        )
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // 2. KURANGI-KOIN
    if (subcommand === 'kurangi-koin') {
      const targetUser = interaction.options.getUser('user');
      const amount = interaction.options.getInteger('jumlah');
      const reason = interaction.options.getString('alasan') || 'Pengurangan saldo admin via /eco-admin';

      try {
        const res = await economyService.adminAdjust({
          guildId: interaction.guildId,
          targetId: targetUser.id,
          adminId: interaction.user.id,
          type: 'remove',
          amount,
          reason
        });

        const embed = new EmbedBuilder()
          .setColor(config.colors.danger)
          .setTitle('✅ Koin Berhasil Dikurangi (Ledger Audited)')
          .setDescription(
            `Berhasil menarik **${amount.toLocaleString('id-ID')} Koin** dari ${targetUser}.\n\n` +
            `💰 **Sisa Saldo Dompet:** ${res.account.wallet.toLocaleString('id-ID')} Koin\n` +
            `📝 **Alasan:** ${reason}\n` +
            `🔑 **Idempotency Key:** \`${res.transaction.idempotencyKey}\``
          )
          .setTimestamp();

        return interaction.reply({ embeds: [embed] });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal mengurangi koin: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    // 3. TAMBAH-BARANG
    if (subcommand === 'tambah-barang') {
      const name = interaction.options.getString('nama');
      const price = interaction.options.getInteger('harga');
      const desc = interaction.options.getString('deskripsi');
      const role = interaction.options.getRole('role');
      const stock = interaction.options.getInteger('stok') ?? -1;

      const type = role ? 'role' : 'item';
      const roleId = role ? role.id : null;

      await economyService.addShopItem(interaction.guildId, {
        name,
        description: desc,
        price,
        roleRewardId: roleId,
        stock
      });

      const embed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('✅ Barang Ditambahkan ke Toko!')
        .setDescription(`Barang **${name}** telah berhasil didaftarkan ke katalog toko server.`)
        .addFields(
          { name: '💰 Harga', value: `${price.toLocaleString('id-ID')} Koin`, inline: true },
          { name: '📦 Tipe', value: type === 'role' ? `Role (<@&${roleId}>)` : 'Barang / Konsumsi', inline: true },
          { name: '📊 Stok', value: stock === -1 ? 'Tak Terbatas' : `${stock} buah`, inline: true },
          { name: '📝 Keterangan', value: desc, inline: false }
        )
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // 4. HAPUS-BARANG
    if (subcommand === 'hapus-barang') {
      const name = interaction.options.getString('nama');
      const result = await economyService.removeShopItem(interaction.guildId, name);

      if (result.count === 0) {
        return interaction.reply({ content: `❌ Barang **${name}** tidak ditemukan di toko server.`, flags: MessageFlags.Ephemeral });
      }

      const embed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('🗑️ Barang Dihapus dari Toko')
        .setDescription(`Barang **${name}** telah dihapus dari katalog toko server.`)
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // 5. RIWAYAT-LEDGER
    if (subcommand === 'riwayat-ledger') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const targetUser = interaction.options.getUser('user');
      const limit = interaction.options.getInteger('limit') || 15;

      const history = await economyService.getTransactionHistory(
        interaction.guildId,
        targetUser ? targetUser.id : null,
        limit
      );

      if (history.length === 0) {
        return interaction.editReply({
          content: '📜 Belum ada riwayat transaksi pada ledger yang tercatat.'
        });
      }

      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle('🏛️ Audit Trail: Ledger Mutasi Transaksi Ekonomi')
        .setDescription(
          `Menampilkan **${history.length}** entitas transaksi terakhir di server` +
          (targetUser ? ` untuk pengguna ${targetUser}:` : ':')
        )
        .setTimestamp();

      const lines = history.map((tx, idx) => {
        const timeStr = `<t:${Math.floor(new Date(tx.createdAt).getTime() / 1000)}:R>`;
        const senderStr = tx.senderId ? `<@${tx.senderId}>` : '`SISTEM/TREASURY`';
        const receiverStr = tx.receiverId ? `<@${tx.receiverId}>` : '`SISTEM/TREASURY`';
        return `**#${idx + 1}. [${tx.type}]** \`${tx.amount.toLocaleString('id-ID')} Koin\` • ${timeStr}\n> 📤 Dari: ${senderStr} ➔ 📥 Ke: ${receiverStr}\n> 📝 ${tx.description || '-'}\n> 🔑 \`${tx.idempotencyKey.substring(0, 26)}...\``;
      });

      embed.addFields({ name: 'Transaksi Terakhir:', value: lines.join('\n\n') });
      return interaction.editReply({ embeds: [embed] });
    }
  },
};
