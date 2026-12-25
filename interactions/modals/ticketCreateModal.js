const {
  MessageFlags,
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { getNextTicketNumber, createTicket, getTicketsByGuild } = require('../../utils/ticketManager.js');
const eventBus = require('../../utils/integrations/eventBus.js');
const analyticsService = require('../../utils/analyticsService.js');
const config = require('../../config.json');

module.exports = {
  customId: 'ticket_create_modal',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const parts = interaction.customId.split('|');
    const category = parts[1] || 'general';
    const targetUserId = parts[2] || null;

    const subject = interaction.fields.getTextInputValue('ticket_subject').trim();
    const description = interaction.fields.getTextInputValue('ticket_description').trim();

    const serverConfig = getServerConfig(interaction.guildId);
    const guild = interaction.guild;

    // Cek batas tiket aktif langsung di memori agar selalu akurat meski Prisma offline.
    const maxAllowed = Math.max(1, parseInt(serverConfig.ticketLimitPerMember || 1, 10));
    const openTickets = getTicketsByGuild(interaction.guildId).filter(
      (t) => t.userId === interaction.user.id && t.status !== 'closed'
    );
    if (openTickets.length >= maxAllowed) {
      const existingMention = openTickets[0]?.channelId ? `<#${openTickets[0].channelId}>` : 'tiket aktif Anda';
      return interaction.editReply({
        content: `⚠️ Anda sudah memiliki tiket terbuka (${openTickets.length}/${maxAllowed}) di ${existingMention}. Selesaikan atau tutup tiket sebelumnya terlebih dahulu.`,
      });
    }

    const categoryLabels = {
      general: 'Bantuan Umum',
      report: 'Laporan Pelanggaran',
      partner: 'Kerjasama / Partnership',
      appeal: 'Banding Sanksi',
      bug: 'Lapor Bug / Teknis',
    };
    const catLabel = categoryLabels[category] || 'Bantuan';

    const ticketNum = getNextTicketNumber(interaction.guildId);
    const channelName = `tiket-${category.substring(0, 4)}-${ticketNum}`;

    try {
      // Siapkan izin channel privat
      const permissionOverwrites = [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: interaction.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks,
          ],
        },
        {
          id: interaction.client.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.ManageMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.EmbedLinks,
            PermissionFlagsBits.AttachFiles,
          ],
        },
      ];

      // Berikan akses ke Role Staff jika dikonfigurasi
      if (serverConfig.ticketStaffRole) {
        permissionOverwrites.push({
          id: serverConfig.ticketStaffRole,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks,
          ],
        });
      }

      // Buat channel tiket
      const channelOptions = {
        name: channelName,
        type: ChannelType.GuildText,
        topic: `Tiket #${ticketNum} dibuat oleh ${interaction.user.tag} (${interaction.user.id}) | Subjek: ${subject}`,
        permissionOverwrites,
      };

      if (serverConfig.ticketCategory) {
        const catChannel = guild.channels.cache.get(serverConfig.ticketCategory);
        if (catChannel && catChannel.type === ChannelType.GuildCategory) {
          channelOptions.parent = serverConfig.ticketCategory;
        }
      }

      const ticketChannel = await guild.channels.create(channelOptions);

      // Simpan data tiket ke database
      createTicket(ticketChannel.id, {
        guildId: guild.id,
        ticketNumber: ticketNum,
        userId: interaction.user.id,
        userTag: interaction.user.tag,
        category,
        catLabel,
        subject,
        description,
        targetUserId,
      });

      // Buat Embed Control Panel di dalam saluran tiket baru
      const rawTitle = serverConfig.ticketInsideTitle || '🎟️ Tiket Bantuan #{ticketNum} - {category}';
      const ticketTitle = rawTitle
        .replace(/{ticketNum}/g, ticketNum)
        .replace(/{category}/g, catLabel)
        .replace(/{user}/g, interaction.user.username);

      let customDesc = serverConfig.ticketInsideDesc;
      if (customDesc) {
        customDesc = customDesc
          .replace(/{user}/g, interaction.user.toString())
          .replace(/{username}/g, interaction.user.username)
          .replace(/{category}/g, catLabel)
          .replace(/{ticketNum}/g, ticketNum);
      }

      const embedDesc = customDesc || (category === 'report' && targetUserId
        ? `Halo ${interaction.user}, terima kasih telah menghubungi tim layanan kami!\nAnda sedang melaporkan pengguna <@${targetUserId}> (\`${targetUserId}\`).\nStaff dan Moderator kami akan segera meninjau laporan Anda di sini.\n\n> 💡 *Silakan berikan informasi tambahan, tangkapan layar, atau tautan bukti jika diperlukan.*`
        : `Halo ${interaction.user}, terima kasih telah menghubungi tim layanan kami!\nStaff dan Moderator kami telah diberitahu dan akan segera merespons pertanyaan atau laporan Anda di sini.\n\n> 💡 *Silakan berikan informasi tambahan, tangkapan layar, atau tautan bukti jika diperlukan.*`);

      const footerText = (serverConfig.ticketInsideFooter || 'Gunakan tombol kontrol di bawah untuk mengelola tiket ini.')
        .replace(/{ticketNum}/g, ticketNum)
        .replace(/{guild}/g, guild.name);

      const ticketColor = serverConfig.ticketColor || (category === 'report' ? config.colors.danger : config.colors.primary);

      const ticketEmbed = new EmbedBuilder()
        .setColor(ticketColor)
        .setTitle(ticketTitle)
        .setDescription(embedDesc)
        .addFields(
          { name: '👤 Pembuat Tiket', value: `${interaction.user} (\`${interaction.user.tag}\`)`, inline: true },
          { name: '🏷️ Kategori', value: `\`${catLabel}\``, inline: true },
          { name: '📌 Subjek', value: `**${subject}**`, inline: false },
          { name: '📝 Detail Keterangan', value: description, inline: false },
          { name: '⏳ Status Penanganan', value: '🟡 *Menunggu Respon Staff*', inline: true }
        )
        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
        .setFooter({ text: footerText })
        .setTimestamp();

      const controlRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('btn_ticket_claim')
          .setLabel('Klaim')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('📋'),
        new ButtonBuilder()
          .setCustomId('btn_ticket_add_member')
          .setLabel('Tambah User')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('👥'),
        new ButtonBuilder()
          .setCustomId('btn_ticket_priority')
          .setLabel('Prioritas')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🏷️'),
        new ButtonBuilder()
          .setCustomId('btn_ticket_transcript')
          .setLabel('Transkrip')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('💾'),
        new ButtonBuilder()
          .setCustomId('btn_ticket_close')
          .setLabel('Tutup Tiket')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🔒')
      );

      const staffMention = serverConfig.ticketStaffRole ? `<@&${serverConfig.ticketStaffRole}>` : '';
      let renderedOpening = null;
      try {
        const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
        renderedOpening = await messageRenderer.render(interaction.guildId, 'TICKET_CREATED_MSG', {
          user: interaction.user,
          member: interaction.member,
          guild,
          ticketId: ticketNum,
          ticketCategory: catLabel,
          channel: ticketChannel,
        });
      } catch (_) {}

      if (renderedOpening && (renderedOpening.embeds?.length > 0 || renderedOpening.content)) {
        await ticketChannel.send({
          content: renderedOpening.content ? `${renderedOpening.content} ${staffMention}` : `👋 ${interaction.user} ${staffMention}`,
          embeds: renderedOpening.embeds || [ticketEmbed],
          components: [controlRow],
        });
      } else {
        await ticketChannel.send({
          content: `👋 ${interaction.user} ${staffMention}`,
          embeds: [ticketEmbed],
          components: [controlRow],
        });
      }

      try {
        const { prisma } = require('../../utils/db/prismaClient.js');
        const dbTicket = await prisma.ticket.create({
          data: {
            ticketNumber: parseInt(ticketNum, 10),
            guildId: interaction.guildId,
            channelId: ticketChannel.id,
            creatorId: interaction.user.id,
            category: catLabel,
            status: 'OPEN'
          }
        });

        // Catat metrik pembuatan tiket ke analitik guild
        analyticsService.recordMetric(interaction.guildId, 'TICKET').catch(() => {});

        await prisma.ticketEvent.create({
          data: {
            ticketId: dbTicket.id,
            action: 'CREATED',
            actorId: interaction.user.id,
            details: `Tiket #${ticketNum} dibuat oleh ${interaction.user.tag}`
          }
        });
      } catch (dbErr) {
        console.warn('[CREATE TICKET DB WARN]', dbErr.message);
      }

      // Emit domain event untuk integrasi webhook
      try {
        eventBus.emitDomainEvent('TICKET_OPENED', {
          guildId: guild.id,
          ticketNumber: parseInt(ticketNum, 10),
          channelId: ticketChannel.id,
          creatorId: interaction.user.id,
          creatorTag: interaction.user.tag,
          category: catLabel,
          subject,
          description,
          targetUserId
        });
      } catch (_) {}

      // Log ke Audit Log
      const logChanId = serverConfig.logChannel;
      if (logChanId) {
        const logChan = guild.channels.cache.get(logChanId);
        if (logChan) {
          const logEmbed = new EmbedBuilder()
            .setColor(config.colors.primary)
            .setTitle('📩 Tiket Bantuan Baru Dibuka')
            .addFields(
              { name: 'Tiket', value: `${ticketChannel} (\`#${ticketNum}\`)`, inline: true },
              { name: 'Pembuat', value: `${interaction.user} (\`${interaction.user.tag}\`)`, inline: true },
              { name: 'Kategori', value: catLabel, inline: true },
              { name: 'Subjek', value: subject, inline: false }
            )
            .setTimestamp();
          logChan.send({ embeds: [logEmbed] }).catch(() => {});
        }
      }

      return interaction.editReply({
        content: `✅ Tiket Anda berhasil dibuat! Silakan kunjungi saluran khusus Anda di sini: ${ticketChannel}`,
      });
    } catch (err) {
      console.error('[CREATE TICKET CHANNEL ERROR]', err);
      return interaction.editReply({
        content: `❌ Gagal membuat saluran tiket: ${err.message}. Pastikan bot memiliki izin **Manage Channels** (Kelola Saluran).`,
      });
    }
  },
};
