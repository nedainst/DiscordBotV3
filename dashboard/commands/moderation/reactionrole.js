const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
  EmbedBuilder,
} = require('discord.js');
const {
  createPanel,
  getPanel,
  getPanelsByGuild,
  updatePanel,
  deletePanel,
  addRoleToPanel,
  editRoleInPanel,
  removeRoleFromPanel,
  syncLivePanelMessage,
  buildPanelPayload,
  buildStudioDashboard,
  parseAndResolveEmoji,
  safeColor,
  auditPanels,
  cleanInvalidRoles,
  attachPanelToMessage,
} = require('../../utils/reactionRoleManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reactionrole')
    .setDescription('Kelola sistem Reaction Roles (Tombol, Menu Dropdown & Emoji)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((sub) =>
      sub
        .setName('setup')
        .setDescription('Buka Studio Desain Interaktif untuk merancang panel reaction role')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Saluran tempat panel akan dipasang')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('judul')
            .setDescription('Judul utama panel embed')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('deskripsi')
            .setDescription('Deskripsi instruksi bagi member')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Tampilan komponen role')
            .addChoices(
              { name: '🔘 Tombol Interaktif (Button Roles - Rekomendasi)', value: 'button' },
              { name: '🔽 Menu Dropdown (Select Menu Roles)', value: 'menu' },
              { name: '✨ Reaksi Emoji Klasik (Emoji Reactions)', value: 'reaction' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('tipe')
            .setDescription('Aturan pemilihan role')
            .addChoices(
              { name: '🔁 Bebas Ambil / Lepas (Multi-Role)', value: 'toggle' },
              { name: '🔒 Eksklusif (Single-Role / Hanya 1 role)', value: 'unique' },
              { name: '✅ Verifikasi / Sekali Ambil (Give-Only)', value: 'verify' },
              { name: '🚫 Pencabutan Saja (Remove-Only)', value: 'remove_only' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('warna')
            .setDescription('Warna aksen embed (contoh: #5865F2, #10B981, #F43F5E)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('banner')
            .setDescription('URL gambar banner embed (besar di bawah)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('thumbnail')
            .setDescription('URL thumbnail kustom embed')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('dm_notif')
            .setDescription('Kirim notifikasi pesan DM ke member saat peran berubah')
            .setRequired(false)
        )
        .addRoleOption((opt) =>
          opt
            .setName('syarat_role')
            .setDescription('Role prasyarat yang wajib dimiliki member')
            .setRequired(false)
        )
        .addRoleOption((opt) =>
          opt
            .setName('larang_role')
            .setDescription('Role yang dilarang mengambil role dari panel ini')
            .setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('maksimal_pilihan')
            .setDescription('Batas maksimal role yang boleh dipilih member (1-25)')
            .setMinValue(1)
            .setMaxValue(25)
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('tampilkan_counter')
            .setDescription('Tampilkan jumlah anggota yang memegang role di embed')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('tampilkan_daftar_role')
            .setDescription('Tampilkan daftar role di teks embed (Default: False / Ringkas & Rapi)')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('tombol_reset')
            .setDescription('Tampilkan tombol Lepas Semua Peran pada panel (Default: True)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('quick')
        .setDescription('Pasang Reaction Role langsung dalam 1 langkah cepat')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Saluran tempat panel dipasang')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
        .addRoleOption((opt) =>
          opt.setName('role_1').setDescription('Role pertama').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('emoji_1').setDescription('Emoji untuk role 1 (misal: 🎮)').setRequired(true)
        )
        .addRoleOption((opt) =>
          opt.setName('role_2').setDescription('Role kedua (opsional)').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('emoji_2').setDescription('Emoji untuk role 2').setRequired(false)
        )
        .addRoleOption((opt) =>
          opt.setName('role_3').setDescription('Role ketiga (opsional)').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('emoji_3').setDescription('Emoji untuk role 3').setRequired(false)
        )
        .addRoleOption((opt) =>
          opt.setName('role_4').setDescription('Role keempat (opsional)').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('emoji_4').setDescription('Emoji untuk role 4').setRequired(false)
        )
        .addRoleOption((opt) =>
          opt.setName('role_5').setDescription('Role kelima (opsional)').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('emoji_5').setDescription('Emoji untuk role 5').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('judul').setDescription('Judul panel embed').setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Tampilan komponen role')
            .addChoices(
              { name: '🔘 Tombol Interaktif (Button)', value: 'button' },
              { name: '🔽 Menu Dropdown (Select Menu)', value: 'menu' },
              { name: '✨ Reaksi Emoji Klasik (Reaction)', value: 'reaction' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('tipe')
            .setDescription('Aturan pemilihan role (Single-Role / Multi-Role)')
            .addChoices(
              { name: '🔒 Single-Role (Hanya 1 role per member)', value: 'unique' },
              { name: '🔁 Multi-Role (Bebas pilih banyak role)', value: 'toggle' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Tampilkan daftar seluruh panel Reaction Role di server ini')
    )
    .addSubcommand((sub) =>
      sub
        .setName('edit')
        .setDescription('Edit panel reaction role (buka Studio Desain atau perbarui properti langsung)')
        .addStringOption((opt) =>
          opt
            .setName('panel_id')
            .setDescription('ID panel yang ingin diedit (lihat di /reactionrole list)')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('judul').setDescription('Judul baru untuk panel embed').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('deskripsi').setDescription('Deskripsi instruksi baru').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('warna').setDescription('Warna aksen embed hex (contoh: #10B981)').setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Tampilan komponen')
            .addChoices(
              { name: '🔘 Tombol Interaktif (Button)', value: 'button' },
              { name: '🔽 Menu Dropdown (Select Menu)', value: 'menu' },
              { name: '✨ Reaksi Emoji Klasik (Reaction)', value: 'reaction' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('tipe')
            .setDescription('Aturan pemilihan role')
            .addChoices(
              { name: '🔁 Multi-Role (Bebas ambil/lepas)', value: 'toggle' },
              { name: '🔒 Single-Role (Hanya 1 role per member)', value: 'unique' },
              { name: '✅ Verifikasi / Sekali Ambil (Give-Only)', value: 'verify' },
              { name: '🚫 Pencabutan Saja (Remove-Only)', value: 'remove_only' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('banner').setDescription('URL gambar banner baru').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('thumbnail').setDescription('URL thumbnail kustom baru').setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt.setName('dm_notif').setDescription('Kirim notifikasi DM ke member saat peran berubah').setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('maksimal_pilihan').setDescription('Batas maksimal role yang boleh dipilih (1-25)').setMinValue(1).setMaxValue(25).setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt.setName('tampilkan_counter').setDescription('Tampilkan live member counter per role').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('footer').setDescription('Teks footer kustom baru').setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('tampilkan_daftar_role')
            .setDescription('Tampilkan daftar role di teks embed (True/False)')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('tombol_reset')
            .setDescription('Tampilkan tombol Lepas Semua Peran pada panel (True/False)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('edit-role')
        .setDescription('Edit rincian role dalam panel (emoji, label tampilan, warna tombol, keterangan)')
        .addStringOption((opt) =>
          opt.setName('panel_id').setDescription('ID panel reaction role').setRequired(true)
        )
        .addRoleOption((opt) =>
          opt.setName('role').setDescription('Role yang ingin diubah').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('emoji').setDescription('Emoji baru (Unicode, custom <:tag:id>, atau nama)').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('label').setDescription('Nama tombol / label kustom baru').setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('style')
            .setDescription('Warna tombol (khusus mode Button)')
            .addChoices(
              { name: 'Blurple (Biru)', value: 'Primary' },
              { name: 'Hijau (Success)', value: 'Success' },
              { name: 'Merah (Danger)', value: 'Danger' },
              { name: 'Abu-abu (Secondary)', value: 'Secondary' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('deskripsi').setDescription('Keterangan role (untuk menu dropdown)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Tambah role baru ke panel reaction role yang sudah terpasang')
        .addStringOption((opt) =>
          opt.setName('panel_id').setDescription('ID panel (gunakan /reactionrole list)').setRequired(true)
        )
        .addRoleOption((opt) =>
          opt.setName('role').setDescription('Role yang ingin ditambahkan').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('emoji').setDescription('Emoji untuk role ini (misal: 🔔)').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('label').setDescription('Nama tombol kustom (opsional)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Hapus role tertentu dari panel reaction role yang sudah terpasang')
        .addStringOption((opt) =>
          opt.setName('panel_id').setDescription('ID panel (gunakan /reactionrole list)').setRequired(true)
        )
        .addRoleOption((opt) =>
          opt.setName('role').setDescription('Role yang ingin dihapus').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('delete')
        .setDescription('Hapus panel reaction role dan pesannya dari Discord')
        .addStringOption((opt) =>
          opt.setName('panel_id').setDescription('ID panel yang ingin dihapus').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('attach')
        .setDescription('Tautkan reaction role ke pesan Discord yang sudah ada di saluran')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Saluran tempat pesan berada')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('message_id')
            .setDescription('ID pesan Discord yang ingin dipasangi reaction role')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('panel_id')
            .setDescription('ID panel yang ingin ditautkan (opsional, kosongkan untuk buat baru)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('audit')
        .setDescription('Audit kesehatan seluruh panel reaction roles (cek role terhapus, izin, hierarki bot)')
    )
    .addSubcommand((sub) =>
      sub
        .setName('clean')
        .setDescription('Bersihkan otomatis role yang telah terhapus dari server dari seluruh panel')
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    // ==========================================
    // 1. SUBCOMMAND: SETUP (STUDIO INTERAKTIF)
    // ==========================================
    if (sub === 'setup') {
      const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
      const title = interaction.options.getString('judul');
      const desc = interaction.options.getString('deskripsi');
      const mode = interaction.options.getString('mode') || 'button';
      const type = interaction.options.getString('tipe') || 'toggle';
      const color = interaction.options.getString('warna') || '#5865F2';
      const banner = interaction.options.getString('banner');
      const thumbnail = interaction.options.getString('thumbnail');
      const dmNotif = interaction.options.getBoolean('dm_notif');
      const reqRole = interaction.options.getRole('syarat_role');
      const blackRole = interaction.options.getRole('larang_role');
      const maxSelect = interaction.options.getInteger('maksimal_pilihan');
      const showCounter = interaction.options.getBoolean('tampilkan_counter');
      const showRoleList = interaction.options.getBoolean('tampilkan_daftar_role');
      const allowReset = interaction.options.getBoolean('tombol_reset');

      const panel = createPanel(interaction.guildId, {
        channelId: targetChannel.id,
        title: title || '🎭 Ambil Role Server',
        description:
          desc ||
          'Pilih role yang Anda inginkan di bawah ini untuk mendapatkan notifikasi dan akses saluran khusus.',
        mode,
        type,
        color,
        imageUrl: banner || null,
        thumbnailUrl: thumbnail || null,
        dmNotify: dmNotif !== null ? dmNotif : false,
        requiredRoles: reqRole ? [reqRole.id] : [],
        blacklistedRoles: blackRole ? [blackRole.id] : [],
        maxSelect: maxSelect || null,
        showMemberCount: showCounter !== null ? showCounter : false,
        showRoleList: showRoleList !== null ? showRoleList : false,
        allowResetButton: allowReset !== null ? allowReset : true,
      });

      const { studioEmbed, previewEmbed, components } = buildStudioDashboard(panel, interaction.guild);

      return interaction.reply({
        embeds: [studioEmbed, previewEmbed],
        components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 2. SUBCOMMAND: QUICK (PASANG INSTAN)
    // ==========================================
    if (sub === 'quick') {
      const channel = interaction.options.getChannel('channel');
      const title = interaction.options.getString('judul') || '🎭 Ambil Role Server';
      const mode = interaction.options.getString('mode') || 'button';
      const type = interaction.options.getString('tipe') || 'toggle';

      // Kumpulkan roles yang diisi
      const roles = [];
      const botMember = interaction.guild.members.me;

      if (interaction.guild?.emojis && interaction.guild.emojis.cache.size === 0) {
        await interaction.guild.emojis.fetch().catch(() => {});
      }

      for (let i = 1; i <= 5; i++) {
        const role = interaction.options.getRole(`role_${i}`);
        const emoji = interaction.options.getString(`emoji_${i}`);

        if (role && emoji) {
          // Proteksi hierarki role
          if (role.position >= botMember.roles.highest.position) {
            return interaction.reply({
              embeds: [
                BotEmbed.error(
                  'Hierarki Role Tidak Memadai',
                  `Role **${role.name}** berada di atas atau sejajar dengan posisi role bot! Pindahkan posisi role bot ke tingkat yang lebih tinggi di server settings.`
                ),
              ],
              flags: MessageFlags.Ephemeral,
            });
          }

          if (role.managed) {
            return interaction.reply({
              embeds: [
                BotEmbed.error(
                  'Role Terkelola',
                  `Role **${role.name}** adalah role integrasi otomatis dan tidak dapat dibagikan.`
                ),
              ],
              flags: MessageFlags.Ephemeral,
            });
          }

          const emojiInfo = parseAndResolveEmoji(emoji.trim(), interaction.guild);
          roles.push({
            roleId: role.id,
            roleName: role.name,
            emoji: emojiInfo.formatted,
            emojiId: emojiInfo.id,
            emojiName: emojiInfo.name,
            style: 'Primary',
          });
        }
      }

      if (roles.length === 0) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Role Belum Ditentukan',
              'Harap masukkan minimal 1 pasang role dan emoji pada opsi perintah.'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!channel.isTextBased() || typeof channel.send !== 'function') {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Tipe Saluran Tidak Didukung',
              `Saluran <#${channel.id}> bukan saluran teks biasa dan tidak dapat menerima pesan panel secara langsung.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const perms = channel.permissionsFor(botMember);
      const missing = [];
      if (!perms?.has(PermissionFlagsBits.ViewChannel)) missing.push('View Channel (Lihat Saluran)');
      if (!perms?.has(PermissionFlagsBits.SendMessages)) missing.push('Send Messages (Kirim Pesan)');
      if (!perms?.has(PermissionFlagsBits.EmbedLinks)) missing.push('Embed Links (Sematkan Link/Embed)');
      if (mode === 'reaction' && !perms?.has(PermissionFlagsBits.AddReactions)) {
        missing.push('Add Reactions (Tambah Reaksi)');
      }

      if (missing.length > 0) {
        const hasAdmin = botMember.permissions.has(PermissionFlagsBits.Administrator);
        let helpNote = hasAdmin
          ? `\n\nℹ️ *Catatan: Bot memiliki status Administrator global, namun saluran <#${channel.id}> memiliki pembatasan khusus (Channel Overwrite).*`
          : `\n\n💡 *Solusi: Berikan izin di atas pada Channel Settings <#${channel.id}> ➔ Permissions atau berikan izin Administrator ke role bot.*`;

        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Izin Saluran Tidak Cukup',
              `Bot tidak memiliki izin yang diperlukan di saluran <#${channel.id}>:\n${missing.map((m) => `• ❌ \`${m}\``).join('\n')}${helpNote}`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      // Buat panel di database
      const panel = createPanel(interaction.guildId, {
        channelId: channel.id,
        title,
        description: 'Klik tombol atau pilih dari menu di bawah ini untuk mengambil atau melepas role Anda.',
        mode,
        type,
        roles,
      });

      // Siapkan payload Discord
      const { embed, components } = buildPanelPayload(panel, interaction.guild);

      try {
        const sentMessage = await channel.send({ embeds: [embed], components });

        // Jika mode reaksi klasik, bot otomatis me-react emoji ke pesan
        if (mode === 'reaction') {
          for (const r of roles) {
            try {
              await sentMessage.react(r.emoji);
            } catch (err) {
              console.warn('[REACTION ADD WARN]', err);
            }
          }
        }

        // Simpan status aktif & messageId
        updatePanel(panel.id, {
          messageId: sentMessage.id,
          status: 'active',
        });

        return interaction.editReply({
          embeds: [
            BotEmbed.success(
              'Panel Reaction Role Berhasil Dipasang!',
              `Panel berhasil dikirim ke saluran <#${channel.id}>!\n\n` +
                `🔗 **Tautan Pesan:** [Klik di sini untuk melihat](${sentMessage.url})\n` +
                `🆔 **ID Panel:** \`${panel.id}\` *(Simpan ID ini jika ingin menambah/menghapus role nantinya).*`
            ),
          ],
        });
      } catch (err) {
        console.error('[QUICK REACTION ROLE DEPLOY ERROR]', err);
        deletePanel(panel.id);
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Gagal Memasang Panel',
              `Gagal mengirim pesan ke saluran <#${channel.id}>: **${err.message || 'Kesalahan API Discord'}** (Kode: \`${err.code || 'N/A'}\`).`
            ),
          ],
        });
      }
    }

    // ==========================================
    // 3. SUBCOMMAND: LIST (DAFTAR PANEL)
    // ==========================================
    if (sub === 'list') {
      const panels = getPanelsByGuild(interaction.guildId);

      if (panels.length === 0) {
        return interaction.reply({
          embeds: [
            BotEmbed.info(
              'Daftar Reaction Roles',
              'Belum ada panel reaction role yang dibuat di server ini.\n\nGunakan perintah `/reactionrole setup` atau `/reactionrole quick` untuk membuatnya sekarang!'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const embed = new EmbedBuilder()
        .setTitle('🎭 Daftar Panel Reaction Roles Server')
        .setDescription(`Ditemukan total **${panels.length}** panel di server **${interaction.guild.name}**:`)
        .setColor('#5865F2')
        .setTimestamp();

      panels.forEach((p, idx) => {
        const channelMention = p.channelId ? `<#${p.channelId}>` : '*(Tidak ada saluran)*';
        const msgLink =
          p.channelId && p.messageId
            ? `[Buka Pesan](https://discord.com/channels/${interaction.guildId}/${p.channelId}/${p.messageId})`
            : '*(Belum dipasang)*';

        const roleSummaries = p.roles
          .map((r) => `${r.emoji || '•'} <@&${r.roleId}>`)
          .join(', ') || '*(Tidak ada role)*';

        embed.addFields({
          name: `${idx + 1}. ${p.title} (\`${p.id}\`)`,
          value:
            `📢 Saluran: ${channelMention} | 🔗 Tautan: ${msgLink}\n` +
            `🎨 Tampilan: \`${p.mode}\` | 🎯 Aturan: \`${p.type}\`\n` +
            `👥 Role (${p.roles.length}): ${roleSummaries}`,
          inline: false,
        });
      });

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // ==========================================
    // 4. SUBCOMMAND: ADD (TAMBAH ROLE KE PANEL LIVE)
    // ==========================================
    if (sub === 'add') {
      const panelId = interaction.options.getString('panel_id');
      const role = interaction.options.getRole('role');
      const emoji = interaction.options.getString('emoji');
      const customLabel = interaction.options.getString('label');

      const panel = getPanel(panelId);
      if (!panel || panel.guildId !== interaction.guildId) {
        return interaction.reply({
          embeds: [BotEmbed.error('Panel Tidak Ditemukan', `Tidak ada panel reaction role dengan ID \`${panelId}\`. Gunakan \`/reactionrole list\` untuk melihat daftar.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const botMember = interaction.guild.members.me;
      if (role.position >= botMember.roles.highest.position) {
        return interaction.reply({
          embeds: [BotEmbed.error('Hierarki Tidak Memadai', `Role **${role.name}** berada di atas atau sejajar dengan posisi role bot! Pindahkan posisi role bot lebih tinggi di server settings.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (role.managed) {
        return interaction.reply({
          embeds: [BotEmbed.error('Role Terkelola', `Role **${role.name}** adalah role integrasi otomatis dan tidak dapat dibagikan.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      // Respons instan dalam hitungan milidetik agar terbebas dari batas timeout 3 detik
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      if (interaction.guild?.emojis && interaction.guild.emojis.cache.size === 0) {
        await interaction.guild.emojis.fetch().catch(() => {});
      }

      const emojiInfo = parseAndResolveEmoji(emoji.trim(), interaction.guild, client);
      addRoleToPanel(panelId, {
        roleId: role.id,
        roleName: customLabel || role.name,
        emoji: emojiInfo.formatted,
        emojiId: emojiInfo.id,
        emojiName: emojiInfo.name,
        style: 'Primary',
      });

      // Update pesan live di Discord jika sudah terpasang
      if (panel.status === 'active' && panel.channelId && panel.messageId) {
        const channel = interaction.guild.channels.cache.get(panel.channelId);
        if (channel) {
          try {
            const msg = await channel.messages.fetch(panel.messageId).catch(() => null);
            if (msg) {
              const updatedPanel = getPanel(panelId);
              const { embed, components } = buildPanelPayload(updatedPanel, interaction.guild);
              await msg.edit({ embeds: [embed], components });

              if (panel.mode === 'reaction') {
                await msg.react(emoji.trim()).catch(() => {});
              }
            }
          } catch (err) {
            console.error('[UPDATE LIVE RR MESSAGE ERROR]', err);
          }
        }
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Role Berhasil Ditambahkan',
            `Role <@&${role.id}> (${emoji}) berhasil ditambahkan ke panel **${panel.title}**!\nPesan di saluran publik telah diperbarui secara otomatis.`
          ),
        ],
      });
    }

    // ==========================================
    // 5. SUBCOMMAND: REMOVE (HAPUS ROLE DARI PANEL)
    // ==========================================
    if (sub === 'remove') {
      const panelId = interaction.options.getString('panel_id');
      const role = interaction.options.getRole('role');

      const panel = getPanel(panelId);
      if (!panel || panel.guildId !== interaction.guildId) {
        return interaction.reply({
          embeds: [BotEmbed.error('Panel Tidak Ditemukan', `Tidak ada panel reaction role dengan ID \`${panelId}\`.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      // Respons instan
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      removeRoleFromPanel(panelId, role.id);

      // Update pesan live di Discord
      if (panel.status === 'active' && panel.channelId && panel.messageId) {
        const channel = interaction.guild.channels.cache.get(panel.channelId);
        if (channel) {
          try {
            const msg = await channel.messages.fetch(panel.messageId).catch(() => null);
            if (msg) {
              const updatedPanel = getPanel(panelId);
              const { embed, components } = buildPanelPayload(updatedPanel, interaction.guild);
              await msg.edit({ embeds: [embed], components });
            }
          } catch (err) {
            console.error('[REMOVE ROLE LIVE UPDATE ERROR]', err);
          }
        }
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Role Berhasil Dihapus',
            `Role <@&${role.id}> berhasil dihapus dari panel **${panel.title}**!\nPesan di saluran publik telah diperbarui secara otomatis.`
          ),
        ],
      });
    }

    // ==========================================
    // 6. SUBCOMMAND: DELETE (HAPUS PANEL TOTAL)
    // ==========================================
    if (sub === 'delete') {
      const panelId = interaction.options.getString('panel_id');
      const panel = getPanel(panelId);

      if (!panel || panel.guildId !== interaction.guildId) {
        return interaction.reply({
          embeds: [BotEmbed.error('Panel Tidak Ditemukan', `Tidak ada panel reaction role dengan ID \`${panelId}\`.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      // Hapus pesan dari Discord jika ada
      if (panel.channelId && panel.messageId) {
        const channel = interaction.guild.channels.cache.get(panel.channelId);
        if (channel) {
          try {
            const msg = await channel.messages.fetch(panel.messageId).catch(() => null);
            if (msg) await msg.delete().catch(() => {});
          } catch (_) {}
        }
      }

      deletePanel(panelId);

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Panel Berhasil Dihapus',
            `Panel **${panel.title}** (\`${panelId}\`) beserta pesannya di Discord telah dihapus secara bersih.`
          ),
        ],
      });
    }

    // ==========================================
    // 7. SUBCOMMAND: EDIT (EDIT PANEL / BUKA STUDIO)
    // ==========================================
    if (sub === 'edit') {
      const panelId = interaction.options.getString('panel_id');
      const panel = getPanel(panelId);

      if (!panel || panel.guildId !== interaction.guildId) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Panel Tidak Ditemukan',
              `Tidak ada panel reaction role dengan ID \`${panelId}\`. Gunakan \`/reactionrole list\` untuk melihat daftar panel.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const newTitle = interaction.options.getString('judul');
      const newDesc = interaction.options.getString('deskripsi');
      const newColor = interaction.options.getString('warna');
      const newMode = interaction.options.getString('mode');
      const newType = interaction.options.getString('tipe');
      const newBanner = interaction.options.getString('banner');
      const newThumbnail = interaction.options.getString('thumbnail');
      const newDmNotif = interaction.options.getBoolean('dm_notif');
      const newMaxSelect = interaction.options.getInteger('maksimal_pilihan');
      const newShowCounter = interaction.options.getBoolean('tampilkan_counter');
      const newShowRoleList = interaction.options.getBoolean('tampilkan_daftar_role');
      const newAllowReset = interaction.options.getBoolean('tombol_reset');
      const newFooter = interaction.options.getString('footer');

      const updates = {};
      if (newTitle) updates.title = newTitle;
      if (newDesc) updates.description = newDesc;
      if (newColor) updates.color = safeColor(newColor, panel.color);
      if (newMode) updates.mode = newMode;
      if (newType) updates.type = newType;
      if (newBanner !== null) updates.imageUrl = newBanner || null;
      if (newThumbnail !== null) updates.thumbnailUrl = newThumbnail || null;
      if (newDmNotif !== null) updates.dmNotify = newDmNotif;
      if (newMaxSelect !== null) updates.maxSelect = newMaxSelect;
      if (newShowCounter !== null) updates.showMemberCount = newShowCounter;
      if (newShowRoleList !== null) updates.showRoleList = newShowRoleList;
      if (newAllowReset !== null) updates.allowResetButton = newAllowReset;
      if (newFooter !== null) updates.customFooter = newFooter || null;

      if (Object.keys(updates).length > 0) {
        updatePanel(panelId, updates);
        if (panel.status === 'active' && panel.messageId) {
          await syncLivePanelMessage(panelId, interaction.guild, client);
        }
      }

      const updatedPanel = getPanel(panelId);
      const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
        updatedPanel,
        interaction.guild
      );

      const statusMsg =
        Object.keys(updates).length > 0
          ? `✅ Pengaturan panel **${updatedPanel.title}** berhasil diperbarui dan disinkronkan ke pesan Discord!`
          : `🛠️ **Studio Desain Interaktif** untuk panel **${updatedPanel.title}** (\`${panelId}\`):`;

      return interaction.editReply({
        content: statusMsg,
        embeds: [studioEmbed, previewEmbed],
        components,
      });
    }

    // ==========================================
    // 8. SUBCOMMAND: EDIT-ROLE (EDIT RINCIAN ROLE)
    // ==========================================
    if (sub === 'edit-role') {
      const panelId = interaction.options.getString('panel_id');
      const role = interaction.options.getRole('role');
      const newEmoji = interaction.options.getString('emoji');
      const newLabel = interaction.options.getString('label');
      const newStyle = interaction.options.getString('style');
      const newDesc = interaction.options.getString('deskripsi');

      const panel = getPanel(panelId);
      if (!panel || panel.guildId !== interaction.guildId) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Panel Tidak Ditemukan',
              `Tidak ada panel reaction role dengan ID \`${panelId}\`. Gunakan \`/reactionrole list\` untuk melihat daftar panel.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const targetRole = panel.roles.find((r) => r.roleId === role.id);
      if (!targetRole) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Role Tidak Terdaftar',
              `Role <@&${role.id}> belum terdaftar di panel **${panel.title}**. Gunakan \`/reactionrole add\` untuk menambahkannya terlebih dahulu.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      if (interaction.guild?.emojis && interaction.guild.emojis.cache.size === 0) {
        await interaction.guild.emojis.fetch().catch(() => {});
      }

      const roleUpdates = {};
      if (newLabel) roleUpdates.roleName = newLabel;
      if (newStyle) roleUpdates.style = newStyle;
      if (newDesc !== null && newDesc !== undefined) roleUpdates.description = newDesc;

      if (newEmoji) {
        const emojiInfo = parseAndResolveEmoji(newEmoji.trim(), interaction.guild, client);
        if (emojiInfo.notFound && newEmoji.trim() !== '✨') {
          return interaction.editReply({
            embeds: [
              BotEmbed.error(
                'Emoji Tidak Ditemukan',
                `Emoji \`${newEmoji}\` tidak ditemukan di server ini. Pastikan nama emoji sesuai atau gunakan format \`<:name:id>\`.`
              ),
            ],
          });
        }
        roleUpdates.emoji = emojiInfo.formatted;
        roleUpdates.emojiId = emojiInfo.id;
        roleUpdates.emojiName = emojiInfo.name;
      }

      if (Object.keys(roleUpdates).length === 0) {
        return interaction.editReply({
          embeds: [
            BotEmbed.info(
              'Tidak Ada Perubahan',
              'Harap masukkan minimal salah satu opsi untuk diubah (`emoji`, `label`, `style`, atau `deskripsi`).'
            ),
          ],
        });
      }

      editRoleInPanel(panelId, role.id, roleUpdates);

      if (panel.status === 'active' && panel.messageId) {
        await syncLivePanelMessage(panelId, interaction.guild, client);
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Role Berhasil Diperbarui',
            `Rincian role <@&${role.id}> pada panel **${panel.title}** berhasil diperbarui dan disinkronkan ke pesan publik!`
          ),
        ],
      });
    }

    // ==========================================
    // 9. SUBCOMMAND: ATTACH (TAUTKAN KE PESAN LAMA)
    // ==========================================
    if (sub === 'attach') {
      const channel = interaction.options.getChannel('channel');
      const messageId = interaction.options.getString('message_id');
      const panelId = interaction.options.getString('panel_id');

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      let targetMessage = null;
      try {
        targetMessage = await channel.messages.fetch(messageId);
      } catch (err) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Pesan Tidak Ditemukan',
              `Tidak dapat menemukan pesan dengan ID \`${messageId}\` di saluran <#${channel.id}>. Pastikan ID pesan valid dan bot memiliki akses ke saluran tersebut.`
            ),
          ],
        });
      }

      let panel = null;
      if (panelId) {
        panel = getPanel(panelId);
        if (!panel || panel.guildId !== interaction.guildId) {
          return interaction.editReply({
            embeds: [
              BotEmbed.error('Panel Tidak Ditemukan', `Panel dengan ID \`${panelId}\` tidak ditemukan. Gunakan \`/reactionrole list\` untuk melihat ID panel.`),
            ],
          });
        }
      } else {
        panel = createPanel(interaction.guildId, {
          channelId: channel.id,
          title: `🎭 Reaction Role • #${channel.name}`,
          description: 'Pilih peran yang Anda inginkan di bawah ini.',
          boundMessage: true,
        });
      }

      if (panel.roles.length === 0) {
        panel.channelId = channel.id;
        panel.messageId = messageId;
        panel.boundMessage = true;
        updatePanel(panel.id, {
          channelId: channel.id,
          messageId: messageId,
          boundMessage: true,
        });

        const { studioEmbed, previewEmbed, components } = buildStudioDashboard(panel, interaction.guild);
        return interaction.editReply({
          content: `🔗 **Pesan Discord Berhasil Ditautkan!**\nPanel ini belum memiliki role. Silakan tambahkan role di Studio di bawah, lalu klik **Pasang / Sinkronkan ke Saluran**:`,
          embeds: [studioEmbed, previewEmbed],
          components,
        });
      }

      const attachRes = await attachPanelToMessage(panel.id, channel, targetMessage, interaction.guild);
      if (!attachRes.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Menautkan', 'Terjadi kesalahan teknis saat memasang komponen/reaksi ke pesan.')],
        });
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Pesan Berhasil Ditautkan!',
            `Reaction Role panel **${panel.title}** (\`${panel.id}\`) berhasil dipasang pada pesan [Buka Pesan](${targetMessage.url}) di saluran <#${channel.id}>!`
          ),
        ],
      });
    }

    // ==========================================
    // 10. SUBCOMMAND: AUDIT (PEMERIKSAAN KESEHATAN)
    // ==========================================
    if (sub === 'audit') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const auditData = await auditPanels(interaction.guild);
      const isHealthy = auditData.issues.length === 0;

      const embed = new EmbedBuilder()
        .setTitle(`🩺 Laporan Audit Reaction Roles • ${interaction.guild.name}`)
        .setColor(isHealthy ? '#10B981' : '#F59E0B')
        .setDescription(
          isHealthy
            ? '🟢 **Seluruh Panel Beroperasi Normal!** Semua role, saluran, dan hierarki bot dalam kondisi sehat.'
            : `⚠️ **Ditemukan ${auditData.issues.length} potensi kendala pada panel server.** Periksa rincian di bawah:`
        )
        .addFields(
          { name: '📊 Total Panel', value: `\`${auditData.totalPanels}\` panel`, inline: true },
          { name: '🟢 Panel Aktif', value: `\`${auditData.activePanels}\` panel`, inline: true },
          { name: '🟡 Draf / Pratinjau', value: `\`${auditData.draftPanels}\` draf`, inline: true },
          { name: '🔗 Pesan Tertaut', value: `\`${auditData.boundPanels}\` pesan`, inline: true },
          { name: '🩺 Status Kesehatan', value: isHealthy ? '🟢 Prima (100% Bebas Kendala)' : `⚠️ Butuh Tindakan (${auditData.issues.length})`, inline: true }
        )
        .setFooter({ text: `${interaction.guild.name} • Audit Diagnostik`, iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      if (auditData.issues.length > 0) {
        const issueLines = auditData.issues.slice(0, 10).map((issue, idx) => {
          return `**${idx + 1}.** [Panel: \`${issue.panelId}\`] ${issue.message}`;
        });

        if (auditData.issues.length > 10) {
          issueLines.push(`*...dan ${auditData.issues.length - 10} kendala lainnya.*`);
        }

        embed.addFields({
          name: '⚠️ Rincian Masalah Terdeteksi:',
          value: issueLines.join('\n'),
          inline: false,
        });

        embed.addFields({
          name: '💡 Solusi Cepat:',
          value:
            '• Jalankan `/reactionrole clean` untuk membersihkan role mati secara otomatis.\n' +
            '• Pastikan posisi role bot dinaikkan ke urutan teratas di Server Settings ➔ Roles.',
          inline: false,
        });
      }

      return interaction.editReply({ embeds: [embed] });
    }

    // ==========================================
    // 11. SUBCOMMAND: CLEAN (PEMBERSIHAN ROLE MATI)
    // ==========================================
    if (sub === 'clean') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const cleanRes = await cleanInvalidRoles(interaction.guild, client);

      const embed = new EmbedBuilder()
        .setTitle('🧹 Pembersihan Role Mati Selesai')
        .setColor('#10B981')
        .setDescription(
          cleanRes.cleanedCount > 0
            ? `Berhasil membersihkan **${cleanRes.cleanedCount}** role yang telah terhapus dari Discord pada **${cleanRes.panelsUpdated}** panel. Seluruh pesan panel live telah disinkronkan kembali!`
            : '✨ **Semua panel bersih!** Tidak ditemukan role yang terhapus dari Discord pada panel manapun.'
        )
        .addFields(
          { name: 'Role Dihapus', value: `\`${cleanRes.cleanedCount}\` item`, inline: true },
          { name: 'Panel Diperbarui', value: `\`${cleanRes.panelsUpdated}\` panel`, inline: true }
        )
        .setFooter({ text: `${interaction.guild.name} • Pemeliharaan Sistem`, iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }
  },
};
