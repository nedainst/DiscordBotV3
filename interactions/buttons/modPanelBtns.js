const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { buildModPanel } = require('../../utils/modPanel.js');
const { validateModerator, validateHierarchy } = require('../../utils/security/modSecurity.js');
const { LogManager } = require('../../utils/logManager.js');
const moderationCaseManager = require('../../utils/moderationCaseManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'mod_act_warn',
    'mod_act_timeout',
    'mod_act_kick',
    'mod_act_ban',
    'mod_act_history',
    'mod_act_clear',
    'mod_act_slowmode',
    'mod_act_lock',
    'mod_act_unban',
    'mod_act_refresh',
  ],

  async execute(interaction) {
    const [baseId, targetId] = interaction.customId.split('|');
    const guild = interaction.guild;
    const channel = interaction.channel;

    const resolveTarget = async () => {
      if (!targetId || targetId === 'none') return null;
      return guild.members.cache.get(targetId) || (await guild.members.fetch(targetId).catch(() => null));
    };

    // 1. Segarkan Panel
    if (baseId === 'mod_act_refresh') {
      const target = await resolveTarget();
      const panel = await buildModPanel(guild, channel, target);
      return interaction.update({ embeds: [panel.embed], components: panel.components });
    }

    // 2. Toggle Kunci / Buka Channel Saat Ini
    if (baseId === 'mod_act_lock') {
      const check = validateModerator(interaction.member, PermissionFlagsBits.ManageChannels);
      if (!check.allowed) {
        return interaction.reply({ embeds: [BotEmbed.error('Izin Kurang', check.reason)], flags: MessageFlags.Ephemeral });
      }

      const everyone = guild.roles.everyone;
      const cur = channel.permissionOverwrites.cache.get(everyone.id);
      const isLocked = cur ? cur.deny.has(PermissionFlagsBits.SendMessages) : false;

      await channel.permissionOverwrites.edit(everyone, { SendMessages: isLocked ? null : false }).catch(() => {});
      LogManager.logModeration(guild, {
        action: isLocked ? 'UNLOCK CHANNEL' : 'LOCK CHANNEL',
        moderator: interaction.user,
        target: channel,
        reason: isLocked ? 'Saluran dibuka kembali via Panel Moderasi' : 'Saluran dikunci sementara via Panel Moderasi',
        color: isLocked ? '#10B981' : '#EF4444',
      }).catch(() => {});

      const target = await resolveTarget();
      const panel = await buildModPanel(guild, channel, target);
      return interaction.update({ embeds: [panel.embed], components: panel.components });
    }

    // 3. Modal Bersihkan Pesan
    if (baseId === 'mod_act_clear') {
      const check = validateModerator(interaction.member, PermissionFlagsBits.ManageMessages);
      if (!check.allowed) {
        return interaction.reply({ embeds: [BotEmbed.error('Izin Kurang', check.reason)], flags: MessageFlags.Ephemeral });
      }
      const modal = new ModalBuilder()
        .setCustomId('mod_modal_clear')
        .setTitle('🧹 Bersihkan Pesan Channel');
      const countInput = new TextInputBuilder()
        .setCustomId('clear_amount')
        .setLabel('Jumlah pesan yang dihapus (1 - 100)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('10')
        .setRequired(true)
        .setMaxLength(3);
      modal.addComponents(new ActionRowBuilder().addComponents(countInput));
      return interaction.showModal(modal);
    }

    // 4. Modal Slowmode
    if (baseId === 'mod_act_slowmode') {
      const check = validateModerator(interaction.member, PermissionFlagsBits.ManageChannels);
      if (!check.allowed) {
        return interaction.reply({ embeds: [BotEmbed.error('Izin Kurang', check.reason)], flags: MessageFlags.Ephemeral });
      }
      const modal = new ModalBuilder()
        .setCustomId('mod_modal_slowmode')
        .setTitle('🐢 Atur Slowmode Channel');
      const secInput = new TextInputBuilder()
        .setCustomId('slowmode_sec')
        .setLabel('Durasi slowmode dalam detik (0 = Matikan)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(channel.rateLimitPerUser || 0))
        .setPlaceholder('5')
        .setRequired(true)
        .setMaxLength(5);
      modal.addComponents(new ActionRowBuilder().addComponents(secInput));
      return interaction.showModal(modal);
    }

    // 5. Modal Unban User ID
    if (baseId === 'mod_act_unban') {
      const check = validateModerator(interaction.member, PermissionFlagsBits.BanMembers);
      if (!check.allowed) {
        return interaction.reply({ embeds: [BotEmbed.error('Izin Kurang', check.reason)], flags: MessageFlags.Ephemeral });
      }
      const modal = new ModalBuilder()
        .setCustomId('mod_modal_unban')
        .setTitle('🔓 Buka Ban (Unban) Member');
      const idInput = new TextInputBuilder()
        .setCustomId('unban_user_id')
        .setLabel('User ID Discord yang ingin di-unban')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: 123456789012345678')
        .setRequired(true)
        .setMaxLength(25);
      const reasonInput = new TextInputBuilder()
        .setCustomId('unban_reason')
        .setLabel('Alasan Unban (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Banding diterima')
        .setRequired(false)
        .setMaxLength(200);
      modal.addComponents(
        new ActionRowBuilder().addComponents(idInput),
        new ActionRowBuilder().addComponents(reasonInput)
      );
      return interaction.showModal(modal);
    }

    // Aksi yang membutuhkan target member
    const target = await resolveTarget();
    if (!target) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Target Tidak Ditemukan', 'Pilih target member terlebih dahulu pada dropdown di panel.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 6. Riwayat Kasus Member
    if (baseId === 'mod_act_history') {
      let cases = [];
      try {
        cases = (await moderationCaseManager.getUserCases(guild.id, target.id, 10)) || [];
      } catch (_) {}

      const lines = cases.length > 0
        ? cases.map((c) => `• **#${c.caseNumber || c.id}** \`${c.action}\` — ${c.reason || 'Tanpa alasan'} (<t:${Math.floor(new Date(c.createdAt || Date.now()).getTime() / 1000)}:R>)`).join('\n')
        : '_Member ini bersih dan belum memiliki catatan pelanggaran._';

      const embed = new EmbedBuilder()
        .setColor('#38BDF8')
        .setTitle(`📋 Riwayat Moderasi • ${target.user.tag}`)
        .setThumbnail(target.user.displayAvatarURL({ dynamic: true }))
        .setDescription(lines.substring(0, 3800))
        .setFooter({ text: `User ID: ${target.id} • Total ${cases.length} catatan terbaru` })
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // Validasi hierarki role sebelum Warn / Timeout / Kick / Ban
    const hier = validateHierarchy(guild, interaction.member, target);
    if (!hier.allowed) {
      return interaction.reply({ embeds: [BotEmbed.error('Hierarki Ditolak', hier.reason)], flags: MessageFlags.Ephemeral });
    }

    // 7. Timeout / Cabut Timeout
    if (baseId === 'mod_act_timeout') {
      const check = validateModerator(interaction.member, PermissionFlagsBits.ModerateMembers);
      if (!check.allowed) {
        return interaction.reply({ embeds: [BotEmbed.error('Izin Kurang', check.reason)], flags: MessageFlags.Ephemeral });
      }

      if (target.isCommunicationDisabled()) {
        await target.timeout(null, `Timeout dicabut oleh ${interaction.user.tag}`).catch(() => {});
        LogManager.logModeration(guild, {
          action: 'UNTIMEOUT',
          moderator: interaction.user,
          target: target.user,
          reason: 'Timeout dicabut via Panel Moderasi',
          color: '#10B981',
        }).catch(() => {});

        const panel = await buildModPanel(guild, channel, target);
        await interaction.update({ embeds: [panel.embed], components: panel.components });
        return interaction.followUp({
          content: `🔊 Timeout untuk **${target.user.tag}** berhasil dicabut.`,
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }

      const modal = new ModalBuilder()
        .setCustomId(`mod_modal_timeout|${target.id}`)
        .setTitle(`⏳ Timeout: ${target.displayName}`.substring(0, 45));
      const durInput = new TextInputBuilder()
        .setCustomId('mod_duration')
        .setLabel('Durasi Timeout (contoh: 10m, 1h, 1d)')
        .setStyle(TextInputStyle.Short)
        .setValue('10m')
        .setRequired(true)
        .setMaxLength(15);
      const reasonInput = new TextInputBuilder()
        .setCustomId('mod_reason')
        .setLabel('Alasan Timeout')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Melanggar aturan server...')
        .setRequired(false)
        .setMaxLength(400);
      modal.addComponents(
        new ActionRowBuilder().addComponents(durInput),
        new ActionRowBuilder().addComponents(reasonInput)
      );
      return interaction.showModal(modal);
    }

    // 8. Warn / Kick / Ban Modal
    const permMap = {
      mod_act_warn: { perm: PermissionFlagsBits.ModerateMembers, title: `⚠️ Warn: ${target.displayName}`, id: `mod_modal_warn|${target.id}` },
      mod_act_kick: { perm: PermissionFlagsBits.KickMembers, title: `👢 Kick: ${target.displayName}`, id: `mod_modal_kick|${target.id}` },
      mod_act_ban: { perm: PermissionFlagsBits.BanMembers, title: `🔨 Ban: ${target.displayName}`, id: `mod_modal_ban|${target.id}` },
    };
    const meta = permMap[baseId];
    if (meta) {
      const check = validateModerator(interaction.member, meta.perm);
      if (!check.allowed) {
        return interaction.reply({ embeds: [BotEmbed.error('Izin Kurang', check.reason)], flags: MessageFlags.Ephemeral });
      }
      const modal = new ModalBuilder()
        .setCustomId(meta.id)
        .setTitle(meta.title.substring(0, 45));
      const reasonInput = new TextInputBuilder()
        .setCustomId('mod_reason')
        .setLabel('Alasan Tindakan')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Jelaskan pelanggaran yang dilakukan...')
        .setRequired(true)
        .setMaxLength(400);
      modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
      return interaction.showModal(modal);
    }
  },
};
