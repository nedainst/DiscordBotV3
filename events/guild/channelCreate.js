const { PermissionFlagsBits } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { LogManager } = require('../../utils/logManager.js');
const { handleChannelCreate } = require('../../utils/antinukeManager.js');

module.exports = {
  name: 'channelCreate',

  async execute(channel) {
    if (!channel?.guild || channel.isThread?.()) return;

    // 1. Audit Log Saluran Dibuat & Proteksi Anti-Nuke
    await LogManager.logChannelCreate(channel);
    await handleChannelCreate(channel).catch(() => {});

    // 2. Proteksi Auto-Lock: Jika fitur sembunyikan channel aktif dan role verifikasi ada
    if (channel.permissionOverwrites) {
      const serverConfig = getServerConfig(channel.guild.id);
      if (serverConfig.hideChannelsEnabled && serverConfig.verifyRole) {
        try {
          const botMember = channel.guild.members.me;
          if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) return;

          const everyoneRole = channel.guild.roles.everyone;
          const verifyRole = channel.guild.roles.cache.get(serverConfig.verifyRole);

          // Cek jika channel yang baru dibuat adalah channel yang dikecualikan
          const exemptIds = new Set(serverConfig.exemptChannels || []);
          if (serverConfig.verifyChannel) exemptIds.add(serverConfig.verifyChannel);

          if (!exemptIds.has(channel.id)) {
            // Otomatis sembunyikan channel baru dari @everyone
            await channel.permissionOverwrites.edit(everyoneRole, {
              ViewChannel: false,
            }).catch(() => {});

            if (verifyRole) {
              await channel.permissionOverwrites.edit(verifyRole, {
                ViewChannel: true,
              }).catch(() => {});
            }
          }
        } catch (err) {
          console.error('[AUTO-LOCK NEW CHANNEL ERROR]', err);
        }
      }
    }
  },
};
