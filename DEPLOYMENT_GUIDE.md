# 🚀 Panduan Lengkap Deploy Bot Discord ke Hosting

Panduan ini dirancang untuk memandu Anda mengunggah dan menjalankan bot secara online 24/7 di berbagai jenis layanan hosting (VPS PM2, Docker, Pterodactyl Panel, atau Cloud PaaS).

---

## 📋 Checklist Pra-Deploy (Wajib Dicek)

1. **File `.env`:**
   Pastikan variabel penting berikut sudah terisi dengan benar di server hosting Anda:
   ```env
   DISCORD_TOKEN=your_bot_token_here
   CLIENT_ID=your_bot_client_id
   GUILD_ID=your_test_guild_id_optional
   PORT=3000
   ENABLE_DASHBOARD=true
   SESSION_SECRET=buat_string_acak_panjang_untuk_keamanan_web
   ```
2. **File yang TIDAK Boleh Ditimpa saat Update:**
   - ⚠️ Folder `node_modules/` (Install langsung di server hosting via `npm install`).
   - ⚠️ Folder `data/` (Berisi database server `serverConfig.json`, `warnings.json`, `tickets.json`, dll. Jangan hapus folder ini agar data server tidak hilang).
   - ⚠️ File `.env` (Berisi token rahasia bot).

---

## 🛠️ Pilihan Metode Deployment

### Opsi 1: VPS / Server Linux dengan PM2 (Rekomendasi Terbaik)
PM2 adalah process manager yang menjaga bot tetap hidup 24/7 dan otomatis menyala kembali jika crash atau server reboot.

1. **Clone atau Upload file proyek ke server:**
   ```bash
   cd /var/www/botdiscord
   ```
2. **Install dependensi produksi:**
   ```bash
   npm install --production
   ```
3. **Install PM2 secara global (jika belum ada):**
   ```bash
   npm install -g pm2
   ```
4. **Jalankan bot menggunakan konfigurasi yang sudah disiapkan:**
   ```bash
   npm run pm2
   ```
5. **Simpan agar otomatis menyala saat VPS restart:**
   ```bash
   pm2 save
   pm2 startup
   ```
6. **Perintah Berguna:**
   - Cek log realtime: `npm run pm2:logs` (atau `pm2 logs silhouette-bot`)
   - Restart bot: `npm run pm2:restart`
   - Monitor status & RAM: `pm2 status`

---

### Opsi 2: Docker & Docker Compose (Paling Rapi & Terisolasi)
Proyek ini sudah dilengkapi `Dockerfile` dengan dukungan font grafis Alpine serta `docker-compose.yml` dengan persistent storage mount.

1. **Pastikan Docker & Docker Compose sudah terpasang:**
   ```bash
   docker --version
   docker compose version
   ```
2. **Jalankan container di latar belakang:**
   ```bash
   docker compose up -d --build
   ```
3. **Cek status & log:**
   ```bash
   docker compose logs -f
   ```
4. **Menghentikan container:**
   ```bash
   docker compose down
   ```

---

### Opsi 3: Pterodactyl Panel / Hosting Bot Murah (Node.js)
Banyak hosting bot Discord lokal (seperti BotHosting, PebbleHost, dsb.) menggunakan Pterodactyl:

1. **Pilih Node.js Versi:** Minimum Node.js **18** (Disarankan Node.js **20** atau **22**).
2. **Upload Berkas:** Upload semua folder proyek (`commands`, `events`, `utils`, `config`, `dashboard`, `package.json`, `.env`).
   *(Jangan upload folder `node_modules` lokal Anda!)*
3. **Main File:** Atur ke `index.js`.
4. **Console Panel:** Klik tombol **"Start"** atau jalankan `npm install` pertama kali via Console/Terminal panel.

---

### Opsi 4: Cloud Platform (Railway / Render / Koyeb)
1. Sambungkan repositori GitHub Anda ke platform.
2. Tambahkan **Environment Variables** (`DISCORD_TOKEN`, `CLIENT_ID`, `PORT=3000`).
3. **Health Check URL:** Masukkan `/health` (Sudah dibuatkan endpoint HTTP 200 otomatis).
4. **PENTING (Persistent Volume):** Pada platform seperti Railway/Render, pasang Persistent Volume pada path `/usr/src/app/data` agar database tidak ter-reset saat deployment baru.

---

## 🛡️ Fitur Pendukung Hosting yang Baru Ditambahkan

1. **`/backup export` (Perintah Discord):**
   - Sebelum mengupdate atau memindahkan hosting, jalankan `/backup export` di Discord.
   - Bot akan langsung mengirimkan file cadangan `bot-backup.json` lengkap dengan seluruh data konfigurasi & riwayat moderasi server Anda.
2. **`/restart` (Perintah Discord):**
   - Ingin merestart bot tanpa harus membuka terminal SSH atau panel hosting? Cukup ketik `/restart` di Discord (Khusus Administrator).
   - Bot akan menyimpan semua data cache ke disk lalu merestart secara aman via PM2 / Docker.
3. **Endpoint Healthcheck `/health`:**
   - Dapat digunakan untuk integrasi **UptimeRobot** atau health check container agar bot selalu dipantau 24/7.
