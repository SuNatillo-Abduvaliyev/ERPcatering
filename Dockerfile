# ==============================================================================
# 24/7 DEPLOY UCHUN DOCKERFILE (Render, Railway, Google Cloud Run, VPS)
# ==============================================================================
# Node.js 20 LTS bazaviy obrazi
FROM node:20-slim

# Telegram video reklama (ffmpeg) va tizim kutubxonalari uchun kerakli paketlar
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Ishchi papkani belgilash
WORKDIR /app

# Avval package.json fayllarini nusxalash (Docker cache tez ishlashi uchun)
COPY package*.json ./

# Barcha bog'liqliklarni o'rnatish (tsx ishga tushirish uchun devDependencies ham kerak)
RUN npm install

# Qolgan barcha loyiha fayllarini nusxalash
COPY . .

# Vite frontend (dist/) ni ishlab chiqarish (production) holatiga yig'ish
RUN npm run build

# Render / Cloud Run PORT muhit o'zgaruvchisini avtomatik beradi
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

# Sog'liq tekshiruvi (/api/health) — server tirikligini doimiy tekshirib turadi
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Server va Telegram botni 24/7 ishga tushirish
CMD ["npm", "start"]
