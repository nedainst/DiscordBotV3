const {
  ActionRowBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  ChannelType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
  EmbedBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const {
  getPanel,
  updatePanel,
  deletePanel,
  buildPanelPayload,
  buildStudioDashboard,
  syncLivePanelMessage,
  parseAndResolveEmoji,
} = require('../../utils/reactionRoleManager.js');

module.exports = {
  customId: ['rr_setup_menu', 'rr_setup_chan_select'],

  async execute(interaction, client) {
    const parts = interaction.customId.split('|');
    const baseCustomId = parts[0];
    const panelId = parts[1];

    const panel = getPanel(panelId);
    if (!panel) {
      return interaction.reply({
        content: '⚠️ Draf panel ini sudah kedaluwarsa atau telah dihapus.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 0. UBAH SALURAN TUJUAN (DARI CHANNEL SELECT)
    // ==========================================
    if (baseCustomId === 'rr_setup_chan_select') {
      const selectedChannelId = interaction.values[0];
      updatePanel(panel.id, { channelId: selectedChannelId });

      if (panel.status === 'active' && panel.messageId) {
        await syncLivePanelMessage(panel.id, interaction.guild, client).catch(() => {});
      }

      const updatedPanel = getPanel(panel.id);
      const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
        updatedPanel,
        interaction.guild
      );

      return interaction.update({
        content: `✅ Saluran tujuan berhasil diubah ke <#${selectedChannelId}>! Silakan periksa pratinjau terbaru di bawah:`,
        embeds: [studioEmbed, previewEmbed],
        components,
      });
    }

    // ==========================================
    // 1. MENU UTAMA SETUP STUDIO DROPDOWN
    // ==========================================
    const action = interaction.values[0];

    // 1a. TAMBAH ROLE (PILIH ROLE DENGAN NATIVE ROLE SELECT)
    if (action === 'add_role') {
      if (panel.roles.length >= 25) {
        return interaction.reply({
          content: '⚠️ Maksimum 25 role per panel telah tercapai.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const roleSelect = new RoleSelectMenuBuilder()
        .setCustomId(`rr_setup_role_select|${panel.id}`)
        .setPlaceholder('🎯 Pilih role yang ingin ditambahkan ke panel ini...')
        .setMinValues(1)
        .setMaxValues(1);

      const row = new ActionRowBuilder().addComponents(roleSelect);

      return interaction.reply({
        content:
          '🔽 **Langkah 1/2:** Silakan pilih role yang ingin Anda tawarkan kepada member dari daftar di bawah:',
        components: [row],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1b. EDIT ROLE (PILIH ROLE YANG INGIN DIEDIT)
    if (action === 'edit_role') {
      if (panel.roles.length === 0) {
        return interaction.reply({
          content: '⚠️ Belum ada role di panel ini untuk diedit. Pilih opsi **➕ Tambah Role Baru** terlebih dahulu.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const options = panel.roles.map((r) => {
        const opt = {
          label: r.roleName.substring(0, 100),
          value: r.roleId,
          description: (r.description || `Edit emoji, nama & gaya @${r.roleName}`).substring(0, 100),
        };
        const emojiInfo = parseAndResolveEmoji(r.emoji, interaction.guild, client);
        if (emojiInfo.component) {
          opt.emoji = emojiInfo.component;
        }
        return opt;
      });

      const editSelect = new StringSelectMenuBuilder()
        .setCustomId(`rr_setup_edit_select|${panel.id}`)
        .setPlaceholder('✏️ Pilih role yang ingin Anda edit...')
        .addOptions(options);

      const row = new ActionRowBuilder().addComponents(editSelect);

      return interaction.reply({
        content:
          '📝 **Pilih role** dari menu dropdown di bawah yang ingin Anda ubah emoji, nama tampilan, warna tombol, atau keterangannya:',
        components: [row],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1c. HAPUS ROLE DARI DRAF
    if (action === 'rem_role') {
      if (panel.roles.length === 0) {
        return interaction.reply({
          content: '⚠️ Belum ada role di panel ini untuk dihapus.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const options = panel.roles.map((r) => ({
        label: r.roleName.substring(0, 100),
        value: r.roleId,
        description: `Hapus role @${r.roleName}`,
        emoji: r.emoji || undefined,
      }));

      const remSelect = new StringSelectMenuBuilder()
        .setCustomId(`rr_setup_rem_select|${panel.id}`)
        .setPlaceholder('🗑️ Pilih role yang ingin dihapus dari panel...')
        .addOptions(options);

      const row = new ActionRowBuilder().addComponents(remSelect);

      return interaction.reply({
        content: 'Pilih role yang ingin Anda buang dari draf panel ini:',
        components: [row],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1d. UBAH SALURAN TUJUAN
    if (action === 'channel') {
      const chanSelect = new ChannelSelectMenuBuilder()
        .setCustomId(`rr_setup_chan_select|${panel.id}`)
        .setPlaceholder('📢 Pilih saluran tempat panel akan dipasang...')
        .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setMinValues(1)
        .setMaxValues(1);

      const row = new ActionRowBuilder().addComponents(chanSelect);

      return interaction.reply({
        content: '📢 **Pilih Saluran Tujuan:** Silakan pilih saluran teks atau pengumuman tempat panel ini akan dipublikasikan:',
        components: [row],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1e. EDIT JUDUL, DESKRIPSI & WARNA (MODAL)
    if (action === 'cfg') {
      const modal = new ModalBuilder()
        .setCustomId(`rr_modal_cfg|${panel.id}`)
        .setTitle('⚙️ Pengaturan Tampilan Panel');

      const titleInput = new TextInputBuilder()
        .setCustomId('title')
        .setLabel('Judul Panel Embed')
        .setStyle(TextInputStyle.Short)
        .setValue(panel.title || '🎭 Ambil Role Server')
        .setMaxLength(256)
        .setRequired(true);

      const descInput = new TextInputBuilder()
        .setCustomId('desc')
        .setLabel('Deskripsi & Petunjuk')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(panel.description || '')
        .setMaxLength(2000)
        .setRequired(false);

      const colorInput = new TextInputBuilder()
        .setCustomId('color')
        .setLabel('Kode Warna Hex (contoh: #5865F2)')
        .setStyle(TextInputStyle.Short)
        .setValue(panel.color || '#5865F2')
        .setMaxLength(7)
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(descInput),
        new ActionRowBuilder().addComponents(colorInput)
      );

      return interaction.showModal(modal);
    }

    // 1f. GANTI MODE TAMPILAN KOMPONEN (BUTTON -> MENU -> REACTION)
    if (action === 'mode') {
      await interaction.deferUpdate();

      const modes = ['button', 'menu', 'reaction'];
      const nextModeIdx = (modes.indexOf(panel.mode) + 1) % modes.length;
      const nextMode = modes[nextModeIdx];

      updatePanel(panel.id, { mode: nextMode });

      if (panel.status === 'active' && panel.messageId) {
        await syncLivePanelMessage(panel.id, interaction.guild, client);
      }

      const updatedPanel = getPanel(panel.id);
      const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
        updatedPanel,
        interaction.guild
      );

      return interaction.editReply({
        embeds: [studioEmbed, previewEmbed],
        components,
      });
    }

    // 1g. GANTI ATURAN PERAN (TOGGLE -> UNIQUE -> VERIFY -> REMOVE_ONLY)
    if (action === 'type') {
      await interaction.deferUpdate();

      const types = ['toggle', 'unique', 'verify', 'remove_only'];
      const nextTypeIdx = (types.indexOf(panel.type) + 1) % types.length;
      const nextType = types[nextTypeIdx];
      updatePanel(panel.id, { type: nextType });

      if (panel.status === 'active' && panel.messageId) {
        await syncLivePanelMessage(panel.id, interaction.guild, client);
      }

      const updatedPanel = getPanel(panel.id);
      const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
        updatedPanel,
        interaction.guild
      );

      return interaction.editReply({
        embeds: [studioEmbed, previewEmbed],
        components,
      });
    }

    // 1h. BANNER & MEDIA VISUAL (MODAL)
    if (action === 'visual') {
      const modal = new ModalBuilder()
        .setCustomId(`rr_modal_visual|${panel.id}`)
        .setTitle('🖼️ Pengaturan Banner & Thumbnail');

      const imageInput = new TextInputBuilder()
        .setCustomId('imageUrl')
        .setLabel('URL Gambar Banner Embed (Besar)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://contoh.com/banner.png (atau kosongkan)')
        .setValue(panel.imageUrl || '')
        .setRequired(false);

      const thumbInput = new TextInputBuilder()
        .setCustomId('thumbnailUrl')
        .setLabel('URL Thumbnail Kustom (Kecil di Pojok)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://contoh.com/icon.png (atau kosongkan)')
        .setValue(panel.thumbnailUrl || '')
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(imageInput),
        new ActionRowBuilder().addComponents(thumbInput)
      );

      return interaction.showModal(modal);
    }

    // 1i. OPSI EKSTRA (NOTIF DM, LIMIT MAKSIMAL, COUNTER ANGGOTA, FOOTER)
    if (action === 'extras') {
      const modal = new ModalBuilder()
        .setCustomId(`rr_modal_extras|${panel.id}`)
        .setTitle('🔔 Opsi Notifikasi & Batasan Peran');

      const maxSelectInput = new TextInputBuilder()
        .setCustomId('maxSelect')
        .setLabel('Maksimal Peran Dipilih (0 = Tanpa Batas)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Misal: 2 atau 3 (0 untuk bebas)')
        .setValue(panel.maxSelect ? String(panel.maxSelect) : '0')
        .setMaxLength(2)
        .setRequired(false);

      const dmInput = new TextInputBuilder()
        .setCustomId('dmNotify')
        .setLabel('Kirim Notifikasi DM ke Member? (ya / tidak)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('ya / tidak')
        .setValue(panel.dmNotify ? 'ya' : 'tidak')
        .setMaxLength(10)
        .setRequired(false);

      const counterInput = new TextInputBuilder()
        .setCustomId('showCounter')
        .setLabel('Tampilkan Jumlah Anggota Live? (ya / tidak)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('ya / tidak')
        .setValue(panel.showMemberCount ? 'ya' : 'tidak')
        .setMaxLength(10)
        .setRequired(false);

      const footerInput = new TextInputBuilder()
        .setCustomId('customFooter')
        .setLabel('Teks Footer Kustom Embed (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Teks footer di bagian bawah embed...')
        .setValue(panel.customFooter || '')
        .setMaxLength(200)
        .setRequired(false);

      const resetBtnInput = new TextInputBuilder()
        .setCustomId('allowReset')
        .setLabel('Tombol Lepas Semua Peran? (ya / tidak)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('ya / tidak (Default: ya)')
        .setValue(panel.allowResetButton !== false ? 'ya' : 'tidak')
        .setMaxLength(10)
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(maxSelectInput),
        new ActionRowBuilder().addComponents(dmInput),
        new ActionRowBuilder().addComponents(counterInput),
        new ActionRowBuilder().addComponents(footerInput),
        new ActionRowBuilder().addComponents(resetBtnInput)
      );

      return interaction.showModal(modal);
    }

    // 1j. SYARAT & LARANGAN ROLE
    if (action === 'req') {
      const reqMenu = new StringSelectMenuBuilder()
        .setCustomId(`rr_req_action|${panel.id}`)
        .setPlaceholder('🛡️ Pilih jenis pengaturan syarat peran...')
        .addOptions(
          {
            label: 'Atur Role Prasyarat (Wajib Memiliki)',
            value: 'set_required',
            description: 'Member harus memiliki minimal 1 dari role ini untuk bisa memilih',
            emoji: '🛡️',
          },
          {
            label: 'Atur Role Terlarang (Blacklist)',
            value: 'set_black',
            description: 'Member dengan role ini dilarang mengambil role dari panel',
            emoji: '🚫',
          },
          {
            label: 'Hapus Seluruh Syarat & Pembatasan',
            value: 'clear_all',
            description: 'Menjadikan panel terbuka bagi seluruh anggota tanpa syarat',
            emoji: '🔄',
          }
        );

      const row = new ActionRowBuilder().addComponents(reqMenu);

      return interaction.reply({
        content: '🛡️ **Pusat Pengaturan Syarat & Pembatasan Akses Panel:**\nPilih tindakan yang ingin Anda lakukan:',
        components: [row],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1k. PASANG KE SALURAN / SINKRONKAN KE DISCORD
    if (action === 'deploy') {
      if (!panel.channelId) {
        return interaction.reply({
          content: '⚠️ Saluran tujuan belum ditentukan. Pilih menu **📢 Ubah Saluran Tujuan** di dropdown terlebih dahulu.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (panel.roles.length === 0) {
        return interaction.reply({
          content: '⚠️ Harap tambahkan minimal 1 role sebelum memasang panel ke saluran.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();

      // Jika panel sudah aktif dan memiliki pesan live, cukup sinkronkan
      if (panel.status === 'active' && panel.messageId) {
        const syncRes = await syncLivePanelMessage(panel.id, interaction.guild, client);
        if (syncRes.success) {
          const syncEmbed = new EmbedBuilder()
            .setTitle('🔄 Panel Reaction Role Berhasil Disinkronkan!')
            .setDescription(
              `Seluruh pembaruan telah langsung diterapkan ke pesan aktif di saluran <#${panel.channelId}>!\n\n` +
                `🔗 **Tautan Pesan:** [Buka Pesan di Saluran](${syncRes.message.url})\n` +
                `🆔 **ID Panel:** \`${panel.id}\``
            )
            .setColor('#57F287')
            .setTimestamp();

          return interaction.editReply({
            embeds: [syncEmbed],
            components: [],
          });
        }
      }

      const channel =
        interaction.guild.channels.cache.get(panel.channelId) ||
        (await interaction.guild.channels.fetch(panel.channelId).catch(() => null));

      if (!channel) {
        return interaction.followUp({
          content: `❌ Saluran <#${panel.channelId}> tidak ditemukan atau bot tidak memiliki akses untuk melihat saluran tersebut.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!channel.isTextBased() || typeof channel.send !== 'function') {
        return interaction.followUp({
          content: `❌ Saluran <#${channel.id}> bukan saluran teks biasa dan tidak dapat menerima pesan panel secara langsung. Pilih text channel biasa atau announcement channel.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const botMember =
        interaction.guild.members.me ||
        (await interaction.guild.members.fetchMe().catch(() => null));

      if (botMember) {
        const perms = channel.permissionsFor(botMember);
        const missing = [];
        if (!perms?.has(PermissionFlagsBits.ViewChannel)) missing.push('View Channel (Lihat Saluran)');
        if (!perms?.has(PermissionFlagsBits.SendMessages)) missing.push('Send Messages (Kirim Pesan)');
        if (!perms?.has(PermissionFlagsBits.EmbedLinks)) missing.push('Embed Links (Sematkan Link/Embed)');
        if (panel.mode === 'reaction' && !perms?.has(PermissionFlagsBits.AddReactions)) {
          missing.push('Add Reactions (Tambah Reaksi)');
        }

        if (missing.length > 0) {
          const hasAdmin = botMember.permissions.has(PermissionFlagsBits.Administrator);
          let helpText = '';
          if (!hasAdmin) {
            helpText =
              `\n\n⚠️ **Penyebab:** Akun bot belum memiliki izin **Administrator** atau role bot tidak memiliki izin yang cukup di saluran ini.` +
              `\n💡 **Solusi:** Buka **Server Settings ➔ Roles**, pastikan role bot diberi izin Administrator, atau buka **Edit Channel <#${channel.id}> ➔ Permissions**, tambahkan role bot dan centang hijau izin di atas.`;
          } else {
            helpText =
              `\n\nℹ️ **Penyebab:** Bot memiliki status Administrator global, namun saluran <#${channel.id}> memiliki pembatasan khusus (Channel Overwrite / Channel Type).` +
              `\n💡 **Solusi:** Periksa **Edit Channel ➔ Permissions** pada saluran tersebut dan pastikan role bot diizinkan mengirim pesan.`;
          }

          return interaction.followUp({
            content: `❌ **Bot tidak dapat mengirim panel ke saluran <#${channel.id}>!**\n\nIzin yang kurang:\n${missing.map((m) => `• ❌ \`${m}\``).join('\n')}${helpText}`,
            flags: MessageFlags.Ephemeral,
          });
        }
      }

      try {
        const { embed, components } = buildPanelPayload(panel, interaction.guild);
        const sentMessage = await channel.send({ embeds: [embed], components });

        // Jika mode reaksi emoji klasik, bot otomatis me-react seluruh emoji
        if (panel.mode === 'reaction') {
          for (const r of panel.roles) {
            try {
              await sentMessage.react(r.emojiId || r.emoji);
            } catch (err) {
              console.warn('[REACTION DEPLOY REACT ERROR]', err);
            }
          }
        }

        updatePanel(panel.id, {
          messageId: sentMessage.id,
          status: 'active',
        });

        const successEmbed = new EmbedBuilder()
          .setTitle('🎉 Panel Reaction Role Berhasil Dipasang!')
          .setDescription(
            `Panel Anda kini telah resmi aktif di saluran <#${channel.id}>!\n\n` +
              `🔗 **Tautan Pesan:** [Buka Pesan di Saluran](${sentMessage.url})\n` +
              `🆔 **ID Panel:** \`${panel.id}\`\n\n` +
              `💡 *Tips: Anda dapat mengedit panel ini kapan saja dengan perintah:* \`/reactionrole edit panel_id:${panel.id}\``
          )
          .setColor('#57F287')
          .setTimestamp();

        return interaction.editReply({
          embeds: [successEmbed],
          components: [],
        });
      } catch (err) {
        console.error('[DEPLOY RR PANEL ERROR]', err);

        let customTip = '';
        if (err.code === 50013) {
          customTip =
            '\n\n💡 **Solusi Izin:** Discord API menolak aksi ini (Missing Permissions). Pastikan role bot berada di atas role member, dan bot diizinkan "Send Messages" serta "Embed Links" di saluran tersebut.';
        } else if (err.code === 50035) {
          customTip =
            '\n\n💡 **Solusi Format:** Format form/komponen tidak valid (Invalid Form Body). Biasanya terjadi jika emoji role adalah emoji kustom dari server luar yang tidak diikutsertakan bot.';
        } else if (err.code === 10014) {
          customTip =
            '\n\n💡 **Solusi Emoji:** Emoji tidak ditemukan atau bot tidak memiliki akses.';
        }

        return interaction.followUp({
          content: `❌ **Gagal mengirim panel ke saluran <#${channel.id}>!**\n**Detail Error:** \`${err.message || 'Kesalahan teknis Discord'}\` (Kode: \`${err.code || 'N/A'}\`)${customTip}`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // 1l. HAPUS DRAF / PANEL
    if (action === 'cancel') {
      if (panel.status === 'active' && panel.channelId && panel.messageId) {
        const channel = interaction.guild.channels.cache.get(panel.channelId);
        if (channel) {
          try {
            const msg = await channel.messages.fetch(panel.messageId).catch(() => null);
            if (msg) await msg.delete().catch(() => {});
          } catch (_) {}
        }
      }

      deletePanel(panel.id);
      return interaction.update({
        content: '🗑️ Panel reaction role telah dibatalkan dan dihapus.',
        embeds: [],
        components: [],
      });
    }
  },
};
