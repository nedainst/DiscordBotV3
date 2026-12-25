const { EmbedBuilder } = require('discord.js');
const config = require('../config.json');

class BotEmbed {
  static base(guild = null) {
    const embed = new EmbedBuilder()
      .setTimestamp()
      .setFooter({
        text: guild ? `${guild.name} • Security Guard` : 'Silhouette Security & Moderation Bot',
        iconURL: guild?.iconURL({ dynamic: true }) || undefined,
      });
    return embed;
  }

  static success(title, description, guild = null) {
    return this.base(guild)
      .setColor(config.colors.success || '#57F287')
      .setTitle(`${config.emojis.success || '✅'} ${title}`)
      .setDescription(description);
  }

  static error(title, description, guild = null) {
    return this.base(guild)
      .setColor(config.colors.danger || '#ED4245')
      .setTitle(`${config.emojis.error || '❌'} ${title}`)
      .setDescription(description);
  }

  static warning(title, description, guild = null) {
    return this.base(guild)
      .setColor(config.colors.warning || '#FEE75C')
      .setTitle(`${config.emojis.warning || '⚠️'} ${title}`)
      .setDescription(description);
  }

  static info(title, description, guild = null) {
    return this.base(guild)
      .setColor(config.colors.info || '#00B0F4')
      .setTitle(title)
      .setDescription(description);
  }

  static premium(title, description, guild = null) {
    return this.base(guild)
      .setColor('#8B5CF6')
      .setTitle(`✨ ${title}`)
      .setDescription(description);
  }

  /**
   * Helper pembuatan embed kartu serbaguna (Multi-purpose Card)
   */
  static card(options = {}, guild = null) {
    const embed = this.base(guild);

    if (options.color) embed.setColor(options.color);
    else embed.setColor(config.colors.primary || '#5865F2');

    if (options.title) embed.setTitle(options.title);
    if (options.url) embed.setURL(options.url);
    if (options.description) embed.setDescription(options.description);

    if (options.author) {
      embed.setAuthor({
        name: typeof options.author === 'string' ? options.author : options.author.name,
        iconURL: options.author.iconURL || undefined,
        url: options.author.url || undefined,
      });
    }

    if (options.thumbnail) embed.setThumbnail(options.thumbnail);
    if (options.image) embed.setImage(options.image);

    if (options.footer) {
      embed.setFooter({
        text: typeof options.footer === 'string' ? options.footer : options.footer.text,
        iconURL: options.footer.iconURL || undefined,
      });
    }

    if (Array.isArray(options.fields) && options.fields.length > 0) {
      embed.addFields(options.fields);
    }

    return embed;
  }

  // Khusus Log Moderasi
  static modLog(action, moderator, target, reason, fields = [], guild = null) {
    return this.base(guild)
      .setColor(config.colors.danger || '#ED4245')
      .setTitle(`${config.emojis.mod || '🔨'} Tindakan Moderasi: ${action}`)
      .addFields(
        { name: 'Target', value: `${target} (\`${target.id || target}\`)`, inline: true },
        { name: 'Moderator', value: `${moderator} (\`${moderator.id || moderator}\`)`, inline: true },
        { name: 'Alasan', value: reason || 'Tidak ada alasan yang dicantumkan', inline: false },
        ...fields
      );
  }

  // Khusus Log Keamanan Otomatis (Anti-Spam / Anti-Invite / Anti-Raid)
  static securityLog(threatType, user, channel, detail, guild = null) {
    return this.base(guild)
      .setColor(config.colors.danger || '#ED4245')
      .setTitle(`${config.emojis.shield || '🛡️'} Keamanan Terpicu: ${threatType}`)
      .setThumbnail(user.displayAvatarURL ? user.displayAvatarURL({ dynamic: true }) : null)
      .addFields(
        { name: 'Pelanggar', value: `${user} (\`${user.id || user}\`)`, inline: true },
        { name: 'Channel', value: `${channel}`, inline: true },
        { name: 'Tindakan Bot', value: 'Pesan dihapus & pembatasan diterapkan', inline: true },
        { name: 'Detail Pelanggaran', value: detail, inline: false }
      );
  }
}

module.exports = BotEmbed;
