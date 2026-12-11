# Dockerfile untuk SentinelBot Discord
FROM node:20-alpine

# Install library pendukung untuk grafik skia-canvas di Alpine Linux
RUN apk add --no-cache \
    fontconfig \
    freetype \
    ttf-dejavu \
    ttf-droid \
    ttf-freefont \
    ttf-liberation

WORKDIR /usr/src/app

# Salin manifest dependensi terlebih dahulu untuk efisiensi layer cache
COPY package*.json ./

# Install dependensi produksi
RUN npm ci --omit=dev || npm install --production

# Salin seluruh kode proyek
COPY . .

# Buat folder data & uploads jika belum ada
RUN mkdir -p data dashboard/public/uploads

# Port Web Dashboard
EXPOSE 3000

# Variabel Lingkungan Bawaan
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

# Healthcheck untuk monitoring uptime container otomatis
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/health || exit 1

# Perintah menjalankan bot
CMD ["npm", "start"]
