/**
 * GitHub Webhook Integration Service
 * Menerima, memvalidasi tanda tangan kriptografis timing-safe (HMAC-SHA256),
 * mem-parsing payload resmi GitHub (Push, Issues, Pull Request, Release, Ping),
 * menghasilkan Discord Embed, dan menerbitkan event ke internal EventBus.
 */

const crypto = require('crypto');
const { EmbedBuilder } = require('discord.js');
const eventBus = require('./eventBus');

class GitHubIntegration {
  /**
   * Memverifikasi keaslian webhook GitHub menggunakan HMAC-SHA256 timing-safe
   * @param {string|Buffer} rawBody - Raw HTTP body payload
   * @param {string} signatureHeader - Nilai header 'x-hub-signature-256'
   * @param {string} secretKey - Secret key yang disetel di webhook GitHub
   * @returns {boolean}
   */
  verifySignature(rawBody, signatureHeader, secretKey) {
    if (!signatureHeader || !secretKey) return false;

    const [algorithm, signature] = signatureHeader.split('=');
    if (algorithm !== 'sha256' || !signature) return false;

    const hmac = crypto.createHmac('sha256', secretKey);
    const digest = hmac.update(rawBody).digest('hex');

    const expectedBuffer = Buffer.from(digest, 'hex');
    const actualBuffer = Buffer.from(signature, 'hex');

    if (expectedBuffer.length !== actualBuffer.length) return false;

    return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
  }

  /**
   * Mem-parsing payload event GitHub menjadi struktur data terstandar
   * @param {string} eventType - e.g. 'push', 'issues', 'pull_request', 'release', 'ping'
   * @param {Object} payload - Parsed JSON payload GitHub
   * @returns {Object}
   */
  parseEvent(eventType, payload) {
    const repository = payload.repository?.full_name || 'Unknown Repository';
    const repoUrl = payload.repository?.html_url || '';
    const sender = payload.sender?.login || 'Ghost';
    const senderAvatar = payload.sender?.avatar_url || '';

    switch (eventType) {
      case 'push': {
        const ref = payload.ref || '';
        const branch = ref.replace('refs/heads/', '');
        const commits = (payload.commits || []).map((c) => ({
          id: c.id.substring(0, 7),
          message: c.message.split('\n')[0],
          author: c.author?.name || c.author?.username || 'Unknown',
          url: c.url
        }));
        const compareUrl = payload.compare || '';

        return {
          type: 'push',
          repository,
          repoUrl,
          sender,
          senderAvatar,
          branch,
          commits,
          commitCount: commits.length,
          compareUrl,
          forced: !!payload.forced
        };
      }

      case 'issues': {
        const issue = payload.issue || {};
        return {
          type: 'issues',
          action: payload.action,
          repository,
          repoUrl,
          sender,
          senderAvatar,
          number: issue.number,
          title: issue.title,
          body: (issue.body || '').substring(0, 300),
          url: issue.html_url,
          labels: (issue.labels || []).map((l) => l.name)
        };
      }

      case 'pull_request': {
        const pr = payload.pull_request || {};
        return {
          type: 'pull_request',
          action: payload.action,
          repository,
          repoUrl,
          sender,
          senderAvatar,
          number: pr.number,
          title: pr.title,
          body: (pr.body || '').substring(0, 300),
          url: pr.html_url,
          headBranch: pr.head?.ref || '',
          baseBranch: pr.base?.ref || '',
          merged: !!pr.merged
        };
      }

      case 'release': {
        const release = payload.release || {};
        return {
          type: 'release',
          action: payload.action,
          repository,
          repoUrl,
          sender,
          senderAvatar,
          tagName: release.tag_name,
          name: release.name || release.tag_name,
          body: (release.body || '').substring(0, 400),
          url: release.html_url,
          isPrerelease: !!release.prerelease
        };
      }

      case 'ping': {
        return {
          type: 'ping',
          repository,
          repoUrl,
          zen: payload.zen || 'Keep it logically awesome.',
          hookId: payload.hook_id
        };
      }

      default: {
        return {
          type: eventType,
          repository,
          repoUrl,
          sender,
          senderAvatar,
          rawAction: payload.action || 'dispatched'
        };
      }
    }
  }

  /**
   * Membuat Discord Embed resmi bergaya GitHub
   * @param {Object} parsedEvent
   * @returns {EmbedBuilder}
   */
  createDiscordEmbed(parsedEvent) {
    const embed = new EmbedBuilder()
      .setColor('#24292F') // GitHub Dark Brand Color
      .setAuthor({
        name: `GitHub • ${parsedEvent.repository}`,
        url: parsedEvent.repoUrl,
        iconURL: 'https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png'
      })
      .setTimestamp();

    if (parsedEvent.senderAvatar) {
      embed.setThumbnail(parsedEvent.senderAvatar);
    }

    if (parsedEvent.type === 'push') {
      const commitLines = parsedEvent.commits
        .slice(0, 5)
        .map((c) => `[\`${c.id}\`](${c.url}) ${c.message} — *${c.author}*`)
        .join('\n');

      embed
        .setTitle(`🔨 [${parsedEvent.branch}] ${parsedEvent.commitCount} Commit Baru`)
        .setURL(parsedEvent.compareUrl || parsedEvent.repoUrl)
        .setDescription(
          `**${parsedEvent.sender}** mendorong commit ke cabang \`${parsedEvent.branch}\`:\n\n` +
          (commitLines || '*Tidak ada ringkasan commit.*') +
          (parsedEvent.commits.length > 5 ? `\n*...dan ${parsedEvent.commits.length - 5} commit lainnya.*` : '')
        );
    } else if (parsedEvent.type === 'issues') {
      const actionCapitalized = parsedEvent.action.toUpperCase();
      embed
        .setTitle(`🐛 Issue #${parsedEvent.number} ${actionCapitalized}: ${parsedEvent.title}`)
        .setURL(parsedEvent.url)
        .setDescription(parsedEvent.body || '*Tidak ada deskripsi issue.*')
        .addFields({ name: 'Pelapor / Aktor', value: `\`${parsedEvent.sender}\``, inline: true });
    } else if (parsedEvent.type === 'pull_request') {
      const actionText = parsedEvent.merged ? 'MERGED' : parsedEvent.action.toUpperCase();
      embed
        .setTitle(`🔀 Pull Request #${parsedEvent.number} [${actionText}]: ${parsedEvent.title}`)
        .setURL(parsedEvent.url)
        .setDescription(
          `Cabang: \`${parsedEvent.headBranch}\` ➔ \`${parsedEvent.baseBranch}\`\n\n` +
          (parsedEvent.body || '*Tidak ada deskripsi PR.*')
        )
        .addFields({ name: 'Pengaju', value: `\`${parsedEvent.sender}\``, inline: true });
    } else if (parsedEvent.type === 'release') {
      embed
        .setTitle(`🚀 Rilis Baru: ${parsedEvent.name} (${parsedEvent.tagName})`)
        .setURL(parsedEvent.url)
        .setDescription(parsedEvent.body || '*Tidak ada catatan rilis.*')
        .addFields({ name: 'Tipe', value: parsedEvent.isPrerelease ? 'Pre-release' : 'Production Release', inline: true });
    } else if (parsedEvent.type === 'ping') {
      embed
        .setTitle('🏓 GitHub Webhook Ping Diterima')
        .setDescription(`Zen: *"${parsedEvent.zen}"*\nHook ID: \`${parsedEvent.hookId}\``);
    }

    return embed;
  }

  /**
   * Memproses Webhook GitHub yang masuk, memvalidasi tanda tangan, dan memancarkan ke eventBus
   * @param {Object} params
   * @param {string} params.guildId
   * @param {string} params.eventType - Header 'x-github-event'
   * @param {string|Buffer} params.rawBody
   * @param {string} [params.signatureHeader]
   * @param {string} [params.secretKey]
   * @returns {Object}
   */
  processIncomingWebhook({ guildId, eventType, rawBody, signatureHeader, secretKey }) {
    if (secretKey) {
      const isValid = this.verifySignature(rawBody, signatureHeader, secretKey);
      if (!isValid) {
        throw new Error('Tanda tangan GitHub HMAC-SHA256 tidak valid.');
      }
    }

    const payload = typeof rawBody === 'string' ? JSON.parse(rawBody) : JSON.parse(rawBody.toString('utf8'));
    const parsed = this.parseEvent(eventType, payload);

    // Pancarkan ke Bot EventBus
    eventBus.emitDomainEvent('GITHUB_EVENT', {
      guildId,
      githubEventType: eventType,
      parsed,
      repository: parsed.repository
    });

    return {
      success: true,
      parsed,
      embed: this.createDiscordEmbed(parsed)
    };
  }
}

const githubIntegration = new GitHubIntegration();
module.exports = githubIntegration;
