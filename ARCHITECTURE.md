# Architecture & Maintenance Guide — Silhouette Bot

Panduan ringkas struktur proyek, pola kode standar, dan cara menambah atau merawat fitur tanpa menimbulkan duplikasi.

## 1. Struktur Direktori

| Direktori | Tanggung Jawab |
| --- | --- |
| `index.js` | Entry point ringan: inisialisasi client, loader, dashboard, dan login Discord. |
| `core/` | Fondasi runtime: `clientFactory.js` (intents & cache limits), `loader.js` (auto-discovery command/event/component), `lifecycle.js` (process guards & graceful shutdown), `moduleManager.js`. |
| `config/` | Konfigurasi per-server (`database.js` dengan cache LRU + normalisasi schema default). |
| `commands/` | Slash commands & context menu commands (auto-loaded oleh `core/loader.js`). |
| `events/` | Listener Discord Gateway (`client/`, `guild/`, `messages/`, `voice/`). |
| `interactions/` | Handler komponen terpisah berdasarkan tipe: `buttons/`, `modals/`, `selectMenus/`. |
| `utils/shared/` | Primitif bersama yang wajib dipakai ulang oleh seluruh modul baru (`jsonStore.js`, `interactionGuards.js`). |
| `utils/` | Engine bisnis & builder dashboard per fitur (leveling, economy, security, channels, voice, embed studio, games, dll.). |
| `dashboard/` | Web dashboard Express + API sinkronisasi konfigurasi server. |
| `data/` | Penyimpanan JSON lokal (di-ignore Git; backup `.bak` otomatis). |

## 2. Shared Primitives (Gunakan Ulang, Jangan Copy-Paste)

### Penyimpanan JSON (`utils/shared/jsonStore.js`)
Gunakan `createJsonStore(fileName, options)` untuk setiap data persisten berbasis file JSON:
- Otomatis membuat folder `data/` & file awal jika belum ada.
- Mendukung pemulihan otomatis dari file `.bak` bila file utama rusak.
- Debounced async write agar tidak memblokir event loop.
- Otomatis terdaftar ke `flushAllJsonStoresSync()` yang dipanggil oleh `core/lifecycle.js` saat `SIGINT`/`SIGTERM`.

```js
const { createJsonStore } = require('./shared/jsonStore.js');

const store = createJsonStore('myFeature.json', {
  defaultData: () => ({}),
  debounceMs: 400,
  backup: true,
});
```

### Guard Izin & Audit Log (`utils/shared/interactionGuards.js`)
Gunakan helper standar agar validasi izin dan pencatatan audit log konsisten di seluruh handler:
- `hasGuildPermission(interaction, requiredPerm)`
- `requireGuildPermission(interaction, requiredPerm, label)`
- `requireBotPermission(interaction, requiredPerm, label)`
- `sendModAuditLog(interaction, title, target, reason, fields)`

## 3. Ekosistem Terpadu

1. **Unified Economy (`utils/economyManager.js`):**
   Satu dompet & buku transaksi untuk `/eco`, `/game`, `/fun`, Quest, Chat Drop, dan Bonus Level-Up. Modul lain cukup memanggil `economyManager.modifyBalance(...)`.
2. **Unified Leveling & XP (`utils/levelManager.js`):**
   Satu sumber XP, level, streak, dan 10 achievement lintas modul (`chat`, `voice`, `games`, `quests`, `drops`, `economy`, `community`). Modul lain cukup memanggil `awardEcosystemXp(...)`.
3. **Server Security & Anti-Nuke (`utils/securityDashboard.js`, `utils/antinukeManager.js`, `utils/spamTrapManager.js`):**
   Pusat kendali keamanan di `/setup modul:security` mencakup Anti-Nuke 2.0 (termasuk blokir bot ilegal, anti-webhook, anti-eskalasi role, dan snapshot Panic Lockdown), AutoMod, Anti-Raid, dan Spam Trap 2.0.

## 4. Konvensi Routing & UI

- **Dynamic Custom IDs:** Gunakan pemisah pipa `|` (`baseId|param1|param2`). `events/client/interactionCreate.js` otomatis mencocokkan `baseId` sebelum `|` ke handler yang mengekspor `customId: 'baseId'` atau `customId: ['id1', 'id2']`.
- **Ephemeral Replies:** Selalu gunakan `flags: MessageFlags.Ephemeral` (jangan gunakan `ephemeral: true` yang sudah deprecated di Discord.js v14).
- **Batas Layout Setup:** Dashboard yang dibuka melalui `/setup` maksimal menggunakan **4 ActionRow**, karena `/setup` menyisipkan 1 baris dropdown navigasi modul di baris paling atas (total maksimal Discord = 5 baris).
- **Gaya Visual:**
  - Modul admin, keamanan, utilitas, dan informasi menggunakan **Discord Embed minimalis** (`#2B2D31` / aksen semantik lembut, tanpa emoji berlebihan).
  - Visual gambar PNG (`PixelCanvas`) khusus digunakan pada modul `/game` dan `/fun` (serta Image Captcha fungsional).
- **Batas Modal Discord:** Judul modal dan setiap label input wajib `<= 45` karakter.

## 5. Menambah Fitur Baru (Checklist)

1. Simpan state persisten dengan `createJsonStore(...)` di `utils/<fitur>Manager.js`.
2. Pisahkan builder embed/komponen di `utils/<fitur>Dashboard.js` (maks 4 row jika masuk `/setup`).
3. Tambahkan handler interaksi di `interactions/buttons/`, `interactions/modals/`, atau `interactions/selectMenus/` (auto-loaded, tidak perlu registrasi manual).
4. Verifikasi dengan `node --check` dan uji serialisasi `.toJSON()` seluruh embed/component/modal sebelum commit.
