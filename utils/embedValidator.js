/**
 * Validasi payload Discord Embed sesuai batas teknis Discord API v10:
 * - Title: <= 256 karakter
 * - Description: <= 4096 karakter
 * - Fields: <= 25 field (name <= 256, value <= 1024)
 * - Footer Text: <= 2048 karakter
 * - Author Name: <= 256 karakter
 * - Total Karakter Gabungan: <= 6000 karakter
 * - Minimal ada salah satu: title, description, author, footer, image, thumbnail, atau fields
 */

function isValidHttpUrl(value) {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (_) {
    return false;
  }
}

function sanitizeButtonEmoji(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Custom Discord emoji format <:name:id> or <a:name:id>
  if (/^<a?:[a-zA-Z0-9_]{2,32}:\d{17,20}>$/.test(trimmed)) {
    return trimmed;
  }

  // Standard Unicode emoji (single grapheme / pictograph, reject plain ASCII words)
  if (/\p{Extended_Pictographic}/u.test(trimmed) && trimmed.length <= 16) {
    return trimmed;
  }

  return null;
}

function validateEmbedPayload(payload = {}) {
  const errors = [];
  let totalChars = 0;

  if (payload.title) {
    if (typeof payload.title !== 'string') {
      errors.push('Judul harus berupa teks.');
    } else if (payload.title.length > 256) {
      errors.push(`Judul melebihi 256 karakter (${payload.title.length}).`);
    } else {
      totalChars += payload.title.length;
    }
  }

  if (payload.titleUrl && !isValidHttpUrl(payload.titleUrl)) {
    errors.push('URL judul harus diawali http:// atau https://.');
  }

  if (payload.description) {
    if (typeof payload.description !== 'string') {
      errors.push('Deskripsi harus berupa teks.');
    } else if (payload.description.length > 4096) {
      errors.push(`Deskripsi melebihi 4096 karakter (${payload.description.length}).`);
    } else {
      totalChars += payload.description.length;
    }
  }

  const authorName =
    typeof payload.author === 'string'
      ? payload.author
      : payload.author?.name || payload.authorName || '';

  if (authorName) {
    if (typeof authorName !== 'string') {
      errors.push('Nama author harus berupa teks.');
    } else if (authorName.length > 256) {
      errors.push(`Nama author melebihi 256 karakter (${authorName.length}).`);
    } else {
      totalChars += authorName.length;
    }
  }

  if (payload.authorUrl && !isValidHttpUrl(payload.authorUrl)) {
    errors.push('URL author harus diawali http:// atau https://.');
  }

  const footerText =
    typeof payload.footer === 'string'
      ? payload.footer
      : payload.footer?.text || payload.footerText || '';

  if (footerText) {
    if (typeof footerText !== 'string') {
      errors.push('Teks footer harus berupa teks.');
    } else if (footerText.length > 2048) {
      errors.push(`Footer melebihi 2048 karakter (${footerText.length}).`);
    } else {
      totalChars += footerText.length;
    }
  }

  const fields = Array.isArray(payload.fields) ? payload.fields : [];
  if (fields.length > 25) {
    errors.push(`Jumlah field melebihi batas 25 (${fields.length}).`);
  } else {
    fields.forEach((field, idx) => {
      if (!field?.name || typeof field.name !== 'string') {
        errors.push(`Field #${idx + 1}: judul wajib diisi.`);
      } else if (field.name.length > 256) {
        errors.push(`Field #${idx + 1}: judul melebihi 256 karakter (${field.name.length}).`);
      } else {
        totalChars += field.name.length;
      }

      if (!field?.value || typeof field.value !== 'string') {
        errors.push(`Field #${idx + 1}: isi wajib diisi.`);
      } else if (field.value.length > 1024) {
        errors.push(`Field #${idx + 1}: isi melebihi 1024 karakter (${field.value.length}).`);
      } else {
        totalChars += field.value.length;
      }
    });
  }

  if (totalChars > 6000) {
    errors.push(`Total karakter embed melebihi batas 6000 (${totalChars}).`);
  }

  const hasVisualOrText = Boolean(
    payload.title ||
      payload.description ||
      authorName ||
      footerText ||
      payload.image ||
      payload.thumbnail ||
      fields.length > 0
  );

  if (!hasVisualOrText) {
    errors.push('Embed tidak boleh kosong sepenuhnya. Isi minimal judul, deskripsi, field, atau gambar.');
  }

  if (Array.isArray(payload.buttons) && payload.buttons.length > 5) {
    errors.push('Maksimal 5 tombol tautan per pesan.');
  }

  return {
    valid: errors.length === 0,
    errors,
    totalCharacters: totalChars,
  };
}

module.exports = {
  isValidHttpUrl,
  sanitizeButtonEmoji,
  validateEmbedPayload,
};
