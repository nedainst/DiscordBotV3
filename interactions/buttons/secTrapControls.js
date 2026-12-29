const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildTrapChannelDashboard } = require('../../utils/securityDashboard.js');
const { getTrapActionMeta, buildTrapWarningEmbed } = require('../../utils/spamTrapManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'sec_btn_trap_cycle_action',
    'sec_btn_trap_toggle_dm',
    'sec_btn_trap_autosetup',
    'sec_btn_trap_history',
    'sec_btn_trap_undo',
  ],

  async execute(interaction) {
    const [baseId, p1, p2] = interaction.customId.split('|');
    const guildId = interaction.guildId;
    const cfg = getServerConfig(guildId);

    // 1. Cycle Punishment Mode (timeout -> kick -> softban -> ban)
    if (baseId === 'sec_btn_trap_cycle_action') {
      const nextAction = getTrapActionMeta(cfg.trapAction).next;
      updateServerConfig(guildId, { trapAction: nextAction });

      const updatedCfg = getServerConfig(guildId);
      // Auto-sync live warning embed if already deployed
      if (updatedCfg.trapChannel && updatedCfg.trapWarningMessageId) {
        const ch = interaction.guild.channels.cache.get(updatedCfg.trapChannel);
        const msg = ch ? await ch.messages.fetch(updatedCfg.trapWarningMessageId).catch(() => null) : null;
        if (msg) {
          await msg.edit({ embeds: [buildTrapWarningEmbed(interaction.guild, updatedCfg)] }).catch(() => {});
        }
      }

      const dash = buildTrapChannelDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    // 2. Toggle DM Notice to Caught User
    if (baseId === 'sec_btn_trap_toggle_dm') {
      updateServerConfig(guildId, { trapDmUser: cfg.trapDmUser === false });
      const dash = buildTrapChannelDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    // 3. 1-Click Auto-Setup (#anti-spam-trap + Warning Embed + Enable)
    if (baseId === 'sec_btn_trap_autosetup') {
      await interaction.deferUpdate();
      const guild = interaction.guild;

      try {
        let trapChan = cfg.trapChannel
          ? guild.channels.cache.get(cfg.trapChannel) || (await guild.channels.fetch(cfg.trapChannel).catch(() => null))
          : null;

        if (!trapChan) {
          trapChan =
            guild.channels.cache.find((c) => c.type === ChannelType.GuildText && c.name === 'anti-spam-trap') ||
            (await guild.channels.create({
              name: 'anti-spam-trap',
              type: ChannelType.GuildText,
              topic: 'Saluran jebakan keamanan otomatis. Jangan mengirim pesan di sini.',
              reason: 'Auto-Setup 1-Klik Spam Trap 2.0',
            }));
        }

        const nextCfg = updateServerConfig(guildId, {
          trapChannel: trapChan.id,
          trapChannelEnabled: true,
        });

        if (nextCfg.trapWarningMessageId) {
          const oldMsg = await trapChan.messages.fetch(nextCfg.trapWarningMessageId).catch(() => null);
          if (oldMsg) await oldMsg.delete().catch(() => {});
        }

        const sent = await trapChan.send({ embeds: [buildTrapWarningEmbed(guild, nextCfg)] });
        await sent.pin().catch(() => {});
        updateServerConfig(guildId, { trapWarningMessageId: sent.id });

        const dash = buildTrapChannelDashboard(guildId, guild);
        await interaction.editReply({ embeds: [dash.embed], components: dash.components });
        return interaction
          .followUp({
            embeds: [
              BotEmbed.success(
                'Auto-Setup Spam Trap Selesai',
                `Saluran jebakan ${trapChan} berhasil disiapkan, pesan peringatan terpasang, dan perlindungan otomatis kini **Aktif**.`
              ),
            ],
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => {});
      } catch (err) {
        return interaction
          .followUp({
            embeds: [
              BotEmbed.error(
                'Auto-Setup Gagal',
                `Pastikan bot memiliki izin **Manage Channels**, **Send Messages**, dan **Embed Links**.\nDetail: \`${err.message}\``
              ),
            ],
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => {});
      }
    }

    // 4. Recent Caught History
    if (baseId === 'sec_btn_trap_history') {
      const stats = cfg.trapStats || { caughtCount: 0, recent: [] };
      const recent = Array.isArray(stats.recent) ? stats.recent : [];

      const lines =
        recent.length > 0
          ? recent.slice(0, 10).map((r, i) => {
              const meta = getTrapActionMeta(r.action);
              const snippet = String(r.snippet || '').replace(/\s+/g, ' ').slice(0, 65);
              return `**${i + 1}.** <@${r.userId}> (\`${r.tag}\`) — \`${meta.label}\` • <t:${Math.floor(r.at / 1000)}:R>\n> ${snippet}`;
            })
          : ['*Belum ada pelanggar yang tertangkap oleh Spam Trap di server ini.*'];

      const embed = new EmbedBuilder()
        .setColor('#2B2D31')
        .setTitle(`Riwayat Deteksi Spam Trap (${stats.caughtCount || 0} Total)`)
        .setDescription(lines.join('\n\n'))
        .setFooter({ text: 'Menampilkan maksimal 10 deteksi terakhir.' });

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // 5. Staff 1-Click Undo from Audit Log (Unban / Untimeout false positives)
    if (baseId === 'sec_btn_trap_undo') {
      const isStaff =
        interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
        interaction.member?.permissions?.has(PermissionFlagsBits.BanMembers) ||
        interaction.member?.permissions?.has(PermissionFlagsBits.ModerateMembers);

      if (!isStaff) {
        return interaction.reply({
          content: 'Anda tidak memiliki izin moderasi untuk membatalkan sanksi ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const undoAction = p1;
      const targetId = p2;

      try {
        if (undoAction === 'unban') {
          await interaction.guild.members.unban(targetId, `Pembatalan Spam Trap oleh ${interaction.user.tag}`);
        } else if (undoAction === 'untimeout') {
          const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
          if (!targetMember) {
            return interaction.reply({ content: 'Member tidak ditemukan di server.', flags: MessageFlags.Ephemeral });
          }
          await targetMember.timeout(null, `Pembatalan Timeout Spam Trap oleh ${interaction.user.tag}`);
        }

        const doneRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`sec_btn_trap_undone|${targetId}`)
            .setLabel(`Dibatalkan oleh ${interaction.user.username}`.slice(0, 80))
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(true)
        );
        await interaction.message.edit({ components: [doneRow] }).catch(() => {});

        return interaction.reply({
          content: `Sanksi untuk <@${targetId}> berhasil dibatalkan.`,
          flags: MessageFlags.Ephemeral,
        });
      } catch (err) {
        return interaction.reply({
          content: `Gagal membatalkan sanksi: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
