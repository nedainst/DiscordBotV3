const { isPanelMessage, getPanelByMessageId, assignOrRemoveRole } = require('../../utils/reactionRoleManager.js');
const { handleStarReaction } = require('../../utils/starboardManager.js');

module.exports = {
  name: 'messageReactionAdd',
  async execute(reaction, user, client) {
    if (user.bot) return;

    // Catat aktivitas reaksi untuk quest & prestasi member
    let guild = reaction.message?.guild;
    if (guild) {
      try {
        const { recordProgress: recordQuestProgress } = require('../../utils/questManager.js');
        recordQuestProgress(guild.id, user.id, 'reaction', 1);
      } catch (_) {}

      // Proses Starboard secara non-blocking
      handleStarReaction(reaction, user).catch((err) => {
        console.warn('[STARBOARD ADD ERROR]', err.message);
      });
    }

    // Fast-Exit Instan (0ms): Lewati jika pesan BUKAN panel reaction role!
    // Mencegah ribuan panggilan REST API & CPU rate limit Discord
    const messageId = reaction.message?.id;
    if (!messageId || !isPanelMessage(messageId)) return;

    // Handle partial reaction atau user hanya jika pesan terbukti panel reaction role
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

    guild = reaction.message?.guild || guild;
    if (!guild) return;

    // Dapatkan panel yang sudah terindeks di memori
    const panel = getPanelByMessageId(messageId);
    if (!panel) return;

    // Cari role yang cocok dengan emoji reaksi ini
    const roleItem = panel.roles.find((r) => {
      if (r.emoji === reaction.emoji.name) return true;
      if (reaction.emoji.id && (r.emoji?.includes?.(reaction.emoji.id) || r.emojiId === reaction.emoji.id)) return true;
      if (r.emojiName && r.emojiName.toLowerCase() === reaction.emoji.name?.toLowerCase?.()) return true;
      return false;
    });

    if (!roleItem) return;

    const member = guild.members.cache.get(user.id) || (await guild.members.fetch(user.id).catch(() => null));
    if (!member) return;

    // Berikan role dengan pengecekan aman
    await assignOrRemoveRole(member, roleItem.roleId, panel, null, client, 'Reaksi Emoji');
  },
};
