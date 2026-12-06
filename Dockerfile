# EduEquip THCS — Docker Image chạy Web 24/7 trên Render (Node 24 Debian + SQLite tích hợp)
# Tác giả: NTQ - TECH — Trường THCS Nhơn Ninh - Phân Hiệu 2

FROM node:24-slim AS builder
WORKDIR /app

COPY package.json ./
# Loại bỏ electron và electron-builder khỏi quá trình build web trên Linux
RUN node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));if(p.devDependencies){delete p.devDependencies.electron;delete p.devDependencies['electron-builder'];}fs.writeFileSync('package.json',JSON.stringify(p,null,2));"
RUN npm install --legacy-peer-deps --no-audit --no-fund

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && node scripts/prepare-standalone.js

FROM node:24-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV EDUEQUIP_DATA_DIR=/app/data

RUN mkdir -p /app/data

COPY --from=builder /app/.next/standalone ./

EXPOSE 3000

CMD ["node", "server.js"]
