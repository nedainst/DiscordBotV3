const {
  MessageFlags,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  EmbedBuilder,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { VerifyManager } = require('../../utils/verifyManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const botConfig = require('../../config.json');

module.exports = {
  customId: [
    'v_rules_agree',
    'v_rules_decline',
    'v_manual_approve',
    'v_manual_reject',
  ],

  async execute(interaction) {
    const rawId = interaction.customId || '';
    const parts = rawId.split('|');
    const action = parts[0];
    const targetUserId = parts[1];

    const config = getServerConfig(interaction.guildId);

    // ========================================================
    // 1. Tombol: Persetujuan Peraturan (v_rules_agree)
    // ========================================================
    if (action === 'v_rules_agree') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const result = await VerifyManager.applyVerification(interaction, config, { method: 'rules' });
        let roleNotice = `Role <@&${config.verifyRole}> telah berhasil diberikan ke akun Anda.`;
        if (result.roleRemoved) {
          roleNotice += `\nRole unverified <@&${result.roleRemoved.id}> telah dicabut.`;
        }

        const replyPayload = {
          embeds: [
            BotEmbed.success(
              'Peraturan Disetujui & Terverifikasi!',
              `Terima kasih telah membaca dan menyetujui peraturan **${interaction.guild.name}**!\n\n${roleNotice}\nSelamat bergabung dan selamat berinteraksi bersama komunitas.`
            ),
          ],
        };

        if (result.starterRolesRow) {
          replyPayload.components = [result.starterRolesRow];
        }

        return interaction.editReply(replyPayload);
      } catch (err) {
        console.error('[RULES VERIFY ERROR]', err);
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Memberikan Role', 'Bot kekurangan izin hierarki untuk memberikan role verifikasi!')],
        });
      }
    }

    // ========================================================
    // 2. Tombol: Pembatalan Peraturan (v_rules_decline)
    // ========================================================
    if (action === 'v_rules_decline') {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Verifikasi Dibatalkan',
            'Anda menolak persetujuan peraturan. Anda dapat memulai verifikasi kembali kapan saja melalui panel verifikasi utama.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ========================================================
    // 3. Tombol Staf: Setujui Pendaftaran Manual (v_manual_approve)
    // ========================================================
    if (action === 'v_manual_approve') {
      const isOwner = interaction.guild?.ownerId === interaction.user.id;
      const isModOrAdmin =
        interaction.member.permissions.has(PermissionFlagsBits.ManageRoles) ||
        interaction.member.permissions.has(PermissionFlagsBits.Administrator) ||
        (config.adminRole && interaction.member.roles.cache.has(config.adminRole)) ||
        (config.modRole && interaction.member.roles.cache.has(config.modRole));

      if (!isOwner && !isModOrAdmin) {
        return interaction.reply({
          embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Staf atau Moderator yang dapat menyetujui pendaftaran verifikasi!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();

      try {
        const targetMember = await interaction.guild.members.fetch(targetUserId).catch(() => null);
        if (!targetMember) {
          return interaction.followUp({
            embeds: [BotEmbed.error('Member Tidak Ditemukan', 'Pengguna yang bersangkutan telah meninggalkan server.')],
            flags: MessageFlags.Ephemeral,
          });
        }

        const verifyRole = interaction.guild.roles.cache.get(config.verifyRole);
        if (verifyRole) {
          await targetMember.roles.add(verifyRole);
        }

        if (config.verifyRemoveRole && targetMember.roles.cache.has(config.verifyRemoveRole)) {
          const unverifiedRole = interaction.guild.roles.cache.get(config.verifyRemoveRole);
          if (unverifiedRole) {
            await targetMember.roles.remove(unverifiedRole).catch(() => {});
          }
        }

        // Kirim DM Sambutan ke Member
        const dmEmbed = BotEmbed.card(
          {
            title: `🎉 Pendaftaran Anda Disetujui • ${interaction.guild.name}`,
            description:
              `Selamat! Formulir pendaftaran verifikasi Anda telah disetujui oleh moderator **${interaction.user.tag}**.\n\n` +
              `Role <@&${config.verifyRole}> telah diberikan. Selamat bergabung di komunitas!`,
            color: '#10B981',
          },
          interaction.guild
        );
        await targetMember.send({ embeds: [dmEmbed] }).catch(() => {});

        // Perbarui tampilan kartu review staf
        const oldEmbed = EmbedBuilder.from(interaction.message.embeds[0])
          .setColor('#10B981')
          .setTitle('✅ Pendaftaran Diterima (Approved)')
          .addFields({
            name: '👑 Disetujui Oleh',
            value: `${interaction.user} (\`${interaction.user.tag}\`) pada <t:${Math.floor(Date.now() / 1000)}:R>`,
            inline: false,
          });

        return interaction.editReply({
          embeds: [oldEmbed],
          components: [], // Hapus tombol aksi
        });
      } catch (err) {
        console.error('[MANUAL APPROVE ERROR]', err);
        return interaction.followUp({
          embeds: [BotEmbed.error('Kesalahan', 'Gagal memproses persetujuan role. Cek hierarki role bot!')],
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // ========================================================
    // 4. Tombol Staf: Tolak Pendaftaran Manual (v_manual_reject)
    // ========================================================
    if (action === 'v_manual_reject') {
      const isOwner = interaction.guild?.ownerId === interaction.user.id;
      const isModOrAdmin =
        interaction.member.permissions.has(PermissionFlagsBits.ManageRoles) ||
        interaction.member.permissions.has(PermissionFlagsBits.Administrator) ||
        (config.adminRole && interaction.member.roles.cache.has(config.adminRole)) ||
        (config.modRole && interaction.member.roles.cache.has(config.modRole));

      if (!isOwner && !isModOrAdmin) {
        return interaction.reply({
          embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Staf atau Moderator yang dapat menolak pendaftaran verifikasi!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      // Tampilkan Modal Penolakan agar Staf Dapat Menuliskan Alasan
      const modal = new ModalBuilder()
        .setCustomId(`v_manual_reject_modal|${targetUserId}|${interaction.message.id}`)
        .setTitle('❌ Alasan Penolakan Pendaftaran');

      const inputReason = new TextInputBuilder()
        .setCustomId('reject_reason')
        .setLabel('Alasan Penolakan untuk Member:')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Contoh: Data tidak lengkap / tidak memenuhi syarat kriteria komunitas...')
        .setRequired(true)
        .setMaxLength(400);

      modal.addComponents(new ActionRowBuilder().addComponents(inputReason));

      return interaction.showModal(modal);
    }
  },
};
