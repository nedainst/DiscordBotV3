/**
 * Discord Ticket HTML Transcript Generator
 * Menghasilkan transkrip percakapan saluran tiket dalam format HTML mandiri (self-contained),
 * modern, dark-mode, responsif, dan mirip antarmuka Discord asli.
 */

const fs = require('fs');
const path = require('path');

const TRANSCRIPTS_DIR = path.join(__dirname, '..', 'dashboard', 'public', 'transcripts');
if (!fs.existsSync(TRANSCRIPTS_DIR)) {
  fs.mkdirSync(TRANSCRIPTS_DIR, { recursive: true });
}

/**
 * Escape teks ke HTML entities untuk mencegah XSS
 */
function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Format markdown sederhana ke HTML
 */
function formatMarkdown(content) {
  if (!content) return '';
  let html = escapeHtml(content);

  // Code blocks: ```text```
  html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
  // Inline code: `text`
  html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  // Bold: **text**
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Italic: *text* or _text_
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // Newlines
  html = html.replace(/\n/g, '<br>');

  return html;
}

/**
 * Menghasilkan berkas HTML transkrip dari daftar pesan Discord
 * @param {import('discord.js').TextChannel} channel
 * @param {Object} ticketMeta
 * @returns {Promise<{ html: string, filePath: string, filename: string, webUrl: string }>}
 */
async function generateHtmlTranscript(channel, ticketMeta = {}) {
  const fetched = await channel.messages.fetch({ limit: 100 }).catch(() => new Map());
  const messages = Array.from(fetched.values()).reverse();

  const guild = channel.guild;
  const ticketNumber = ticketMeta.ticketNumber || channel.name.replace(/\D/g, '') || '0001';
  const creatorTag = ticketMeta.userTag || 'Member';
  const subject = ticketMeta.subject || 'Tiket Bantuan';
  const category = ticketMeta.catLabel || ticketMeta.category || 'Umum';
  const exportTime = new Date().toLocaleString('id-ID', { timeZoneName: 'short' });

  let messagesHtml = '';

  for (const msg of messages) {
    const isBot = msg.author.bot;
    const authorAvatar = msg.author.displayAvatarURL({ dynamic: false, size: 64 });
    const authorName = escapeHtml(msg.author.tag || msg.author.username);
    const timestampStr = new Date(msg.createdTimestamp).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    });

    let embedsHtml = '';
    if (msg.embeds && msg.embeds.length > 0) {
      for (const emb of msg.embeds) {
        const hexColor = emb.hexColor || '#5865F2';
        let embFields = '';
        if (emb.fields && emb.fields.length > 0) {
          embFields = emb.fields
            .map(
              (f) => `
            <div class="embed-field ${f.inline ? 'inline' : ''}">
              <div class="field-name">${escapeHtml(f.name)}</div>
              <div class="field-value">${formatMarkdown(f.value)}</div>
            </div>`
            )
            .join('');
        }

        embedsHtml += `
          <div class="discord-embed" style="border-left-color: ${hexColor};">
            ${emb.title ? `<div class="embed-title">${escapeHtml(emb.title)}</div>` : ''}
            ${emb.description ? `<div class="embed-description">${formatMarkdown(emb.description)}</div>` : ''}
            ${embFields ? `<div class="embed-fields">${embFields}</div>` : ''}
            ${emb.footer ? `<div class="embed-footer">${escapeHtml(emb.footer.text)}</div>` : ''}
          </div>
        `;
      }
    }

    let attachmentsHtml = '';
    if (msg.attachments && msg.attachments.size > 0) {
      for (const att of msg.attachments.values()) {
        const isImg = att.contentType?.startsWith('image/');
        if (isImg) {
          attachmentsHtml += `
            <div class="attachment-image">
              <a href="${att.url}" target="_blank" rel="noreferrer">
                <img src="${att.url}" alt="Lampiran Gambar" loading="lazy" />
              </a>
            </div>
          `;
        } else {
          attachmentsHtml += `
            <div class="attachment-file">
              📎 <a href="${att.url}" target="_blank" rel="noreferrer">${escapeHtml(att.name)}</a>
            </div>
          `;
        }
      }
    }

    const contentHtml = formatMarkdown(msg.cleanContent || msg.content || '');

    messagesHtml += `
      <div class="chat-message">
        <img class="avatar" src="${authorAvatar}" alt="${authorName}" />
        <div class="message-body">
          <div class="message-header">
            <span class="author-name">${authorName}</span>
            ${isBot ? '<span class="bot-badge">BOT</span>' : ''}
            <span class="timestamp">${timestampStr}</span>
          </div>
          ${contentHtml ? `<div class="message-content">${contentHtml}</div>` : ''}
          ${embedsHtml}
          ${attachmentsHtml}
        </div>
      </div>
    `;
  }

  const fullHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Transkrip Tiket #${ticketNumber} • ${escapeHtml(guild.name)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-dark: #1e1f22;
      --bg-secondary: #2b2d31;
      --bg-tertiary: #111214;
      --text-normal: #dbdee1;
      --text-muted: #949ba4;
      --text-header: #f2f3f5;
      --brand: #5865f2;
      --brand-hover: #4752c4;
      --danger: #f23f43;
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background-color: var(--bg-dark);
      color: var(--text-normal);
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 14.5px;
      line-height: 1.5;
      padding: 30px 20px;
    }
    .container { max-width: 950px; margin: 0 auto; }
    .ticket-header {
      background: var(--bg-secondary);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 25px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.25);
    }
    .header-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .ticket-badge {
      background: var(--brand);
      color: #fff;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 13px;
    }
    .server-name { font-size: 1.3rem; font-weight: 700; color: var(--text-header); }
    .ticket-meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-top: 15px;
      padding-top: 15px;
      border-top: 1px solid rgba(255, 255, 255, 0.05);
    }
    .meta-item { font-size: 13px; }
    .meta-label { color: var(--text-muted); font-weight: 500; }
    .meta-value { color: var(--text-header); font-weight: 600; margin-top: 2px; }
    .chat-messages { display: flex; flex-direction: column; gap: 16px; }
    .chat-message { display: flex; gap: 14px; padding: 6px 10px; border-radius: 6px; transition: background 0.15s; }
    .chat-message:hover { background: rgba(255, 255, 255, 0.02); }
    .avatar { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
    .message-body { flex: 1; min-width: 0; }
    .message-header { display: flex; align-items: baseline; gap: 8px; margin-bottom: 3px; }
    .author-name { font-weight: 600; color: var(--text-header); }
    .bot-badge {
      background: var(--brand);
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 5px;
      border-radius: 4px;
    }
    .timestamp { font-size: 11.5px; color: var(--text-muted); }
    .message-content { color: var(--text-normal); word-break: break-word; }
    .inline-code {
      font-family: 'JetBrains Mono', monospace;
      background: var(--bg-tertiary);
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 12.5px;
    }
    pre code {
      display: block;
      background: var(--bg-tertiary);
      border: 1px solid rgba(255, 255, 255, 0.05);
      padding: 10px;
      border-radius: 6px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12.5px;
      overflow-x: auto;
      margin: 6px 0;
    }
    .discord-embed {
      background: var(--bg-secondary);
      border-left: 4px solid var(--brand);
      border-radius: 4px;
      padding: 12px 16px;
      margin-top: 8px;
      max-width: 600px;
    }
    .embed-title { font-weight: 700; color: var(--text-header); margin-bottom: 6px; }
    .embed-description { color: var(--text-normal); font-size: 13.5px; margin-bottom: 8px; }
    .embed-fields { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 8px; }
    .embed-field { width: 100%; }
    .embed-field.inline { width: calc(50% - 6px); }
    .field-name { font-size: 12.5px; font-weight: 600; color: var(--text-muted); }
    .field-value { font-size: 13px; color: var(--text-normal); margin-top: 2px; }
    .embed-footer { font-size: 11.5px; color: var(--text-muted); margin-top: 10px; }
    .attachment-image img { max-width: 100%; max-height: 350px; border-radius: 8px; margin-top: 8px; border: 1px solid rgba(255, 255, 255, 0.05); }
    .attachment-file { margin-top: 6px; font-size: 13px; }
    .attachment-file a { color: #00a8fc; text-decoration: none; }
    .attachment-file a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="container">
    <div class="ticket-header">
      <div class="header-top">
        <h1 class="server-name">🏛️ ${escapeHtml(guild.name)}</h1>
        <span class="ticket-badge">TIKET #${ticketNumber}</span>
      </div>
      <div class="ticket-meta-grid">
        <div class="meta-item">
          <div class="meta-label">Saluran Tiket</div>
          <div class="meta-value">#${escapeHtml(channel.name)}</div>
        </div>
        <div class="meta-item">
          <div class="meta-label">Pembuat Tiket</div>
          <div class="meta-value">${escapeHtml(creatorTag)}</div>
        </div>
        <div class="meta-item">
          <div class="meta-label">Kategori Layanan</div>
          <div class="meta-value">${escapeHtml(category)}</div>
        </div>
        <div class="meta-item">
          <div class="meta-label">Subjek / Topik</div>
          <div class="meta-value">${escapeHtml(subject)}</div>
        </div>
        <div class="meta-item">
          <div class="meta-label">Waktu Ekspor</div>
          <div class="meta-value">${exportTime}</div>
        </div>
        <div class="meta-item">
          <div class="meta-label">Total Pesan</div>
          <div class="meta-value">${messages.length} Pesan</div>
        </div>
      </div>
    </div>

    <div class="chat-messages">
      ${messagesHtml}
    </div>
  </div>
</body>
</html>`;

  const filename = `transcript-${channel.name}-${Date.now()}.html`;
  const filePath = path.join(TRANSCRIPTS_DIR, filename);

  await fs.promises.writeFile(filePath, fullHtml, 'utf-8');

  const port = process.env.PORT || 3000;
  const baseUrl = process.env.DASHBOARD_URL || `http://localhost:${port}`;
  const webUrl = `${baseUrl}/transcripts/${filename}`;

  return {
    html: fullHtml,
    filePath,
    filename,
    webUrl
  };
}

module.exports = {
  generateHtmlTranscript
};
