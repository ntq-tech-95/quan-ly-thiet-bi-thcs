# EduEquip THCS — Docker Image chạy Web 24/7 (Node 24 + SQLite tích hợp)
# Tác giả: NTQ - TECH — Trường THCS Nhơn Ninh - Phân Hiệu 2

FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=optional --ignore-scripts

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && node scripts/prepare-standalone.js

FROM node:24-alpine AS runner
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
