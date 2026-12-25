# 🛡️ Silhouette Bot: Bot Keamanan & Moderasi Server Discord Serbaguna

Bot Discord modern berbasis **Node.js (discord.js v14)** yang dirancang untuk menjaga keamanan server secara menyeluruh. Dilengkapi dengan **Sistem Verifikasi Modal Captcha Acak**, **Proteksi Otomatis Anti-Spam & Anti-Invite**, **Auto-Deploy Slash Commands**, serta **Sistem Audit Logging Komprehensif**.

---

## 🌟 Fitur Utama

### 1. 🛡️ Sistem Verifikasi Captcha Modal Interaktif

- **Tampilan Embed Menarik**: Panel instruksi verifikasi dengan tombol interaktif `[ 🛡️ Mulai Verifikasi ]`.
- **Kode Captcha Dinamis Acak**: Setiap member yang mengklik tombol akan mendapatkan kode unik (misal: `7X9K2P`) yang dibuat khusus secara real-time.
- **Formulir Modal Pop-up**: Member mengetik kode captcha ke dalam formulir modal Discord.
- **Pemberian Role Otomatis**: Jika kode benar, bot langsung memberikan role verified dan mengirimkan pesan sukses privat (_ephemeral_).
- **Log Verifikasi Masuk**: Mencatat tanggal join, usia akun Discord, dan jawaban survei ke channel audit log.

### 2. ⚡ Auto-Deploy Slash Commands

- **Tanpa Perlu Deploy Manual**: Saat bot dijalankan (`npm start`), bot secara otomatis mendaftarkan semua slash command ke Discord API.

### 3. 🚨 Proteksi Otomatis Server

- **Anti-Link Invite**: Otomatis mendeteksi dan menghapus link invite server Discord lain dari member biasa.
- **Anti-Spam Cepat**: Mendeteksi member yang mengirim pesan beruntun (>5 pesan dalam 4 detik), menghapus pesannya, dan otomatis menerapkan timeout (mute) selama 1 menit.
- **Toggle On/Off**: Dapat diaktifkan atau dinonaktifkan kapan saja melalui perintah `/setup-security`.

### 4. 📜 Sistem Audit Logging Lengkap

- 🛡️ **Log Verifikasi**: Mencatat member yang berhasil atau gagal verifikasi.
- 🗑️ **Log Pesan Dihapus**: Mencatat pesan yang terhapus beserta pengirim, channel, dan lampiran file.
- ✏️ **Log Pesan Diedit**: Menampilkan teks sebelum dan sesudah diedit beserta tautan ke pesan.
- 📥 **Log Member Join**: Informasi akun baru yang bergabung dan usia akun Discord-nya.
- 📤 **Log Member Leave**: Informasi member yang keluar/dikeluarkan dari server.
- 🔨 **Log Moderasi**: Pencatatan resmi setiap tindakan kick, ban, timeout, dan warning.

### 5. 🔨 Daftar Perintah Slash Commands (41 Commands)

| Perintah          | Hak Akses        | Deskripsi                                                           |
| :---------------- | :--------------- | :------------------------------------------------------------------ |
| `/help`           | Semua Member     | Menu bantuan interaktif dengan navigasi kategori perintah           |
| `/botinfo`        | Semua Member     | Statistik performa, RAM, uptime, dan link dashboard bot             |
| `/avatar`         | Semua Member     | Melihat foto profil server, global, dan banner akun dengan tombol HD |
| `/afk`            | Semua Member     | Menyalakan status AFK; bot memberi tahu jika ada yang me-mention    |
| `/ping`           | Semua Member     | Mengukur latensi bot dan WebSocket Discord API                      |
| `/serverinfo`     | Semua Member     | Menampilkan informasi dan statistik lengkap server                  |
| `/userinfo`       | Semua Member     | Menampilkan detail profil dan roles pengguna                        |
| `/suggest`        | Semua Member     | Mengirimkan saran perbaikan server ke sistem voting komunitas       |
| `/report`         | Semua Member     | Melaporkan pelanggaran member secara rahasia ke Staff               |
| `/game`           | Semua Member     | Hub arcade utama mini-games interaktif                              |
| `/ban`            | Ban Members      | Memblokir member permanen dengan opsi hapus riwayat chat (0-7 hari) |
| `/unban`          | Ban Members      | Membatalkan pemblokiran member berdasarkan ID Pengguna              |
| `/kick`           | Kick Members     | Mengeluarkan member dengan notifikasi DM ke akunnya                 |
| `/timeout`        | Moderate Members | Mute sementara member (60 detik hingga 1 minggu)                    |
| `/untimeout`      | Moderate Members | Mencabut status timeout member lebih awal                           |
| `/lockdown`       | Manage Channels  | Mengunci saluran darurat dari pengiriman pesan dan reaksi           |
| `/unlock`         | Manage Channels  | Membuka kembali saluran yang terkunci                               |
| `/role`           | Manage Roles     | Memberikan (`add`) atau mencabut (`remove`) role member langsung    |
| `/clear`          | Manage Messages  | Menghapus 1-100 pesan sekaligus dengan filter target opsional       |
| `/slowmode`       | Manage Channels  | Mengatur jeda pengiriman pesan (slowmode) di channel                |
| `/warn add`       | Moderate Members | Memberikan peringatan resmi kepada member                           |
| `/warn list`      | Moderate Members | Melihat seluruh riwayat teguran member                              |
| `/warn remove`    | Moderate Members | Menghapus teguran member berdasarkan ID                             |
| `/setup`          | Administrator    | Dashboard kontrol bot utama di Discord                              |
| `/setup-verify`   | Administrator    | Pasang panel verifikasi modal captcha di channel tertentu           |
| `/setup-logs`     | Administrator    | Atur channel pencatatan seluruh log audit & keamanan                |
| `/setup-security` | Administrator    | Aktifkan/nonaktifkan Anti-Spam, Anti-Invite, dan Honeypot Trap      |
| `/setup-ticket`   | Administrator    | Pasang sistem tiket bantuan dengan transkrip chat                   |
| `/setup-welcome`  | Administrator    | Pasang kartu grafis sambutan & auto-role member baru                |
| `/setup-leave`    | Administrator    | Pasang kartu grafis perpisahan member keluar                        |
| `/setup-voice`    | Administrator    | Pasang voice room sementara (Join-To-Create)                        |
| `/setup-games`    | Administrator    | Batasi mini-game ke saluran tertentu                                |
| `/setup-permissions` | Administrator | Panel interaktif untuk menentukan & mengubah izin (permissions) role |
| `/manage-channel`    | Manage Channels | Panel kontrol manajemen saluran (lock, slowmode, hide, clone, edit) |
| `/play`              | Semua Member    | Memutar musik dari YouTube, Spotify, SoundCloud, atau kata kunci    |
| `/music-panel`       | Semua Member    | Membuka panel kontrol Music Hub interaktif (Pause, Skip, Vol, Loop) |
| `/skip`              | Semua Member    | Melewati lagu yang sedang diputar ke lagu berikutnya                |
| `/stop`              | Semua Member    | Menghentikan musik dan mengeluarkan bot dari voice channel          |
| `/queue`             | Semua Member    | Melihat daftar antrean musik yang sedang aktif                      |
| `/pause` & `/resume` | Semua Member    | Menjeda sementara atau melanjutkan pemutaran musik                  |
| `/loop`              | Semua Member    | Mengatur mode loop (Off, Lagu, Antrean)                             |
| `/giveaway`       | Administrator    | Mengadakan undian giveaway berhadiah otomatis                       |
| `/announcement`   | Administrator    | Membuat siaran pengumuman atau polling interaktif                   |

---

## 🛠️ Panduan Menjalankan Bot

### 1. Dapatkan Token & Client ID dari Discord Developer Portal

1. Buka [Discord Developer Portal](https://discord.com/developers/applications).
2. Buat aplikasi baru (**New Application**).
3. Masuk ke tab **Bot**:
   - Salin **Token** bot Anda.
   - Pada bagian **Privileged Gateway Intents**, aktifkan:
     - **Server Members Intent** _(Wajib)_
     - **Message Content Intent** _(Wajib)_
4. Masuk ke tab **OAuth2** -> **URL Generator**:
   - Scopes: `bot`, `applications.commands`
   - Bot Permissions: `Administrator`
   - Buka link URL yang dihasilkan untuk mengundang bot ke server Discord Anda.

> [!IMPORTANT]
> **Hierarki Posisi Role di Server:**
> Buka `Server Settings -> Roles` di server Discord Anda. Pastikan role bot berada **di atas** role yang akan diberikan ke member saat verifikasi.

---

### 2. Isi Konfigurasi di [.env](file:///c:/Users/PLN%20kontol/Documents/botdiscord/.env)

Buka file [.env](file:///c:/Users/PLN%20kontol/Documents/botdiscord/.env) di folder proyek ini:

```env
DISCORD_TOKEN=masukkan_token_bot_anda
CLIENT_ID=masukkan_application_id_bot_anda
GUILD_ID=masukkan_server_id_anda
```

---

### 3. Install Dependensi & Start Bot

Buka terminal (PowerShell atau Command Prompt) di folder proyek ini:

```bash
# 1. Install library
npm install

# 2. Jalankan bot (Slash command otomatis terpasang saat bot online!)
npm start
```

---

### 4. Setup di Server Discord

1. Siapkan channel `#verifikasi` dan `#mod-logs`.
2. Pasang channel log:
   ```
   /setup-logs channel:#mod-logs
   ```
3. Pasang panel verifikasi modal:
   ```
   /setup-verify channel:#verifikasi role:@Member log_channel:#mod-logs
   ```
4. Panel interaktif dengan captcha dinamis langsung aktif dan siap mengamankan server Anda!

---

## 🚀 Panduan Masuk ke Hosting (Deploy 24/7)

Bot ini sudah **100% matang, dioptimalkan untuk hemat memori RAM (30-60 MB)**, dan dilengkapi sistem **Crash-Proof & Graceful Shutdown**.

### Opsi A: Panel Pterodactyl / Bot Hosting (Bot-Hosting, PebbleHost, dll.)
1. Buka File Manager di panel hosting Anda.
2. Upload seluruh isi folder proyek ini (kecuali `node_modules` jika kuota upload terbatas, jalankan `npm install` di panel).
3. Buat file `.env` di panel dan isi:
   ```env
   DISCORD_TOKEN=token_bot_anda
   CLIENT_ID=client_id_bot_anda
   GUILD_ID=server_id_anda
   PORT=3000
   ```
4. Di menu **Startup**:
   - Startup Command: `node index.js` atau `npm start`
5. Tekan **Start/Restart** pada console bot Anda.

---

### Opsi B: VPS (Ubuntu / Debian) dengan PM2 (Rekomendasi Terbaik)
1. Clone / Upload folder bot ke VPS.
2. Buka terminal VPS dan masuk ke folder bot:
   ```bash
   cd botdiscord
   npm install --production
   ```
3. Salin konfigurasi environment:
   ```bash
   cp .env.example .env
   nano .env # Isi token dan client ID Anda
   ```
4. Jalankan bot 24/7 di latar belakang dengan **PM2**:
   ```bash
   npm install -g pm2
   pm2 start ecosystem.config.js
   pm2 save
   pm2 startup
   ```

---

### Opsi C: Docker / Docker Compose
Jalankan bot hanya dengan 1 perintah:
```bash
docker compose up -d --build
```
Log bot dapat dicek dengan:
```bash
docker compose logs -f
```

---

### Opsi D: Cloud PaaS (Railway / Render / Koyeb)
1. Push repository ke GitHub.
2. Hubungkan repository ke dashboard Railway / Render.
3. Tambahkan Environment Variables di dashboard:
   - `DISCORD_TOKEN`
   - `CLIENT_ID`
   - `GUILD_ID`
4. Build Command: `npm install`
5. Start Command: `npm start`
6. Bot akan otomatis aktif 24 jam nonstop!

