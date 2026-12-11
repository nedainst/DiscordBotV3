const { prisma } = require('./db/prismaClient.js');

class TempVoiceBridge {
  /**
   * Mendaftarkan channel voice sementara baru ke Prisma
   */
  async registerRoom({ guildId, channelId, ownerId, userLimit = 0 }) {
    return prisma.tempVoiceRoom.upsert({
      where: { channelId },
      update: {
        ownerId,
        userLimit: Number(userLimit) || 0,
        isLocked: false,
      },
      create: {
        guildId,
        channelId,
        ownerId,
        userLimit: Number(userLimit) || 0,
        isLocked: false,
      },
    });
  }

  /**
   * Menghapus catatan room dari Prisma saat channel voice terhapus
   */
  async unregisterRoom(channelId) {
    try {
      await prisma.tempVoiceRoom.delete({
        where: { channelId },
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Mengubah status lock atau user limit room
   */
  async updateRoom(channelId, { isLocked, userLimit }) {
    const data = {};
    if (typeof isLocked === 'boolean') data.isLocked = isLocked;
    if (typeof userLimit === 'number') data.userLimit = userLimit;

    try {
      return await prisma.tempVoiceRoom.update({
        where: { channelId },
        data,
      });
    } catch (_) {
      return null;
    }
  }

  /**
   * Mengambil daftar voice room aktif di server
   */
  async getActiveRooms(guildId) {
    return prisma.tempVoiceRoom.findMany({
      where: { guildId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Sinkronisasi & pembersihan ghost channel saat startup bot
   * @param {import('discord.js').Client} client
   */
  async syncStartupRooms(client) {
    const allRooms = await prisma.tempVoiceRoom.findMany();
    let cleanedCount = 0;

    for (const room of allRooms) {
      try {
        const guild = client.guilds?.cache.get(room.guildId);
        if (!guild) {
          // Bot sudah tidak ada di server ini, bersihkan dari database
          await prisma.tempVoiceRoom.delete({ where: { id: room.id } }).catch(() => {});
          cleanedCount++;
          continue;
        }

        const channel = guild.channels?.cache.get(room.channelId);
        if (!channel) {
          // Channel sudah tidak ada di Discord, hapus dari database
          await prisma.tempVoiceRoom.delete({ where: { id: room.id } }).catch(() => {});
          cleanedCount++;
          continue;
        }

        // Cek anggota manusia dalam channel
        const humanMembers = channel.members?.filter((m) => !m.user.bot);
        if (!humanMembers || humanMembers.size === 0) {
          // Channel kosong saat bot restart, hapus channel dari Discord dan DB
          await channel.delete('Membersihkan voice chat sementara kosong saat startup.').catch(() => {});
          await prisma.tempVoiceRoom.delete({ where: { id: room.id } }).catch(() => {});
          cleanedCount++;
        }
      } catch (err) {
        console.error(`[TEMP VOICE SYNC ERROR] Room ${room.channelId}:`, err.message);
      }
    }

    return { totalRooms: allRooms.length, cleanedCount };
  }
}

const tempVoiceBridge = new TempVoiceBridge();

module.exports = {
  tempVoiceBridge,
};
