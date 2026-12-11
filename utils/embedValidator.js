/**
 * Embed Validator
 * Memvalidasi batas karakter dan batasan teknis Discord Embed sesuai standar Discord API v10:
 * - Title: <= 256 karakter
 * - Description: <= 4096 karakter
 * - Fields: <= 25 fields
 * - Field Name: <= 256 karakter
 * - Field Value: <= 1024 karakter
 * - Footer Text: <= 2048 karakter
 * - Author Name: <= 256 karakter
 * - Total Karakter Gabungan: <= 6000 karakter
 */

function validateEmbedPayload(payload = {}) {
  const errors = [];
  let totalChars = 0;

  // Title
  if (payload.title) {
    if (typeof payload.title !== 'string') {
      errors.push('Judul (title) harus berupa string.');
    } else if (payload.title.length > 256) {
      errors.push(`Judul embed melebihi batas 256 karakter (panjang: ${payload.title.length}).`);
    } else {
      totalChars += payload.title.length;
    }
  }

  // Description
  if (payload.description) {
    if (typeof payload.description !== 'string') {
      errors.push('Deskripsi (description) harus berupa string.');
    } else if (payload.description.length > 4096) {
      errors.push(`Deskripsi embed melebihi batas 4096 karakter (panjang: ${payload.description.length}).`);
    } else {
      totalChars += payload.description.length;
    }
  }

  // Author Name (string atau object { name })
  const authorName = typeof payload.author === 'string'
    ? payload.author
    : (payload.author?.name || payload.authorName);

  if (authorName) {
    if (typeof authorName !== 'string') {
      errors.push('Nama pembuat (author name) harus berupa string.');
    } else if (authorName.length > 256) {
      errors.push(`Nama author melebihi batas 256 karakter (panjang: ${authorName.length}).`);
    } else {
      totalChars += authorName.length;
    }
  }

  // Footer Text (string atau object { text })
  const footerText = typeof payload.footer === 'string'
    ? payload.footer
    : payload.footer?.text;

  if (footerText) {
    if (typeof footerText !== 'string') {
      errors.push('Footer harus berupa string.');
    } else if (footerText.length > 2048) {
      errors.push(`Footer melebihi batas 2048 karakter (panjang: ${footerText.length}).`);
    } else {
      totalChars += footerText.length;
    }
  }

  // Fields
  if (payload.fields) {
    if (!Array.isArray(payload.fields)) {
      errors.push('Fields harus berupa array.');
    } else if (payload.fields.length > 25) {
      errors.push(`Jumlah field melebihi batas maksimal 25 field (ditemukan: ${payload.fields.length}).`);
    } else {
      payload.fields.forEach((field, idx) => {
        if (!field.name || typeof field.name !== 'string') {
          errors.push(`Field #${idx + 1}: Nama field (name) wajib diisi.`);
        } else if (field.name.length > 256) {
          errors.push(`Field #${idx + 1}: Nama melebihi batas 256 karakter (panjang: ${field.name.length}).`);
        } else {
          totalChars += field.name.length;
        }

        if (!field.value || typeof field.value !== 'string') {
          errors.push(`Field #${idx + 1}: Nilai field (value) wajib diisi.`);
        } else if (field.value.length > 1024) {
          errors.push(`Field #${idx + 1}: Nilai melebihi batas 1024 karakter (panjang: ${field.value.length}).`);
        } else {
          totalChars += field.value.length;
        }
      });
    }
  }

  // Total Characters Boundary
  if (totalChars > 6000) {
    errors.push(`Total karakter gabungan embed melebihi batas maksimal Discord 6000 karakter (total: ${totalChars}).`);
  }

  return {
    valid: errors.length === 0,
    errors,
    totalCharacters: totalChars,
  };
}

module.exports = {
  validateEmbedPayload,
};
