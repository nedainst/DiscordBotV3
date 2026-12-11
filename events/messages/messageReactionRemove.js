const { PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { isPanelMessage, getPanelByMessageId } = require('../../utils/reactionRoleManager.js');
const { LogManager } = require('../../utils/logManager.js');
const { handleStarReaction } = require('../../utils/starboardManager.js');

module.exports = {
  name: 'messageReactionRemove',
  async execute(reaction, user, client) {
    if (user.bot) return;

    // Perbarui hitungan Starboard jika reaksi dilepas (non-blocking)
    if (reaction.message?.guild) {
      handleStarReaction(reaction, user).catch((err) => {
        console.warn('[STARBOARD REMOVE ERROR]', err.message);
      });
    }

    // Fast-Exit Instan (0ms): Lewati jika pesan BUKAN panel reaction role!
    const messageId = reaction.message?.id;
    if (!messageId || !isPanelMessage(messageId)) return;

    if (reaction.partial) {
      try {
        await reaction.fetch();
      } catch (err) {
        return;
      }
    }

    if (user.partial) {
      try {
        await user.fetch();
      } catch (err) {
        return;
      }
    }

    const guild = reaction.message.guild;
    if (!guild) return;

    const panel = getPanelByMessageId(messageId);
    if (!panel) return;

    // Jika mode verify/give_only atau remove_only, melepas reaksi tidak mencabut peran
    if (panel.type === 'verify' || panel.type === 'give_only' || panel.type === 'remove_only') {
      return;
    }

    const roleItem = panel.roles.find((r) => {
      if (r.emoji === reaction.emoji.name) return true;
      if (reaction.emoji.id && (r.emoji?.includes?.(reaction.emoji.id) || r.emojiId === reaction.emoji.id)) return true;
      if (r.emojiName && r.emojiName.toLowerCase() === reaction.emoji.name?.toLowerCase?.()) return true;
      return false;
    });

    if (!roleItem) return;

    const botMember = guild.members.me;
    if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ManageRoles)) return;

    const role = guild.roles.cache.get(roleItem.roleId);
    if (!role || role.position >= botMember.roles.highest.position || role.managed) return;

    const member = guild.members.cache.get(user.id) || (await guild.members.fetch(user.id).catch(() => null));
    if (!member) return;

    // Lepas role secara aman
    if (member.roles.cache.has(role.id)) {
      try {
        await member.roles.remove(role.id);

        // Catat ke Audit Log Server
        LogManager.logReactionRole(guild, member, role, 'removed', panel, 'Reaksi Emoji').catch(() => {});

        // Notifikasi DM jika diaktifkan
        if (panel.dmNotify && user) {
          try {
            const dmEmbed = new EmbedBuilder()
              .setColor('#EF4444')
              .setTitle(`🎭 Pembaruan Peran • ${guild.name}`)
              .setDescription(`Peran **@${role.name}** telah dilepaskan dari akun Anda di server **${guild.name}** karena Anda melepas reaksi emoji.`)
              .addFields(
                { name: '📋 Dari Panel', value: panel.title || 'Reaction Roles', inline: true },
                { name: '🎯 Status', value: '❌ Dicabut', inline: true }
              )
              .setFooter({ text: `${guild.name} • Pusat Notifikasi Peran Otomatis`, iconURL: guild.iconURL?.({ dynamic: true }) || undefined })
              .setTimestamp();
            await user.send({ embeds: [dmEmbed] }).catch(() => {});
          } catch (_) {}
        }
      } catch (err) {
        console.error(`[REACTION REMOVE ROLE ERROR] Role: ${role.name}, User: ${user.tag}:`, err);
      }
    }
  },
};
