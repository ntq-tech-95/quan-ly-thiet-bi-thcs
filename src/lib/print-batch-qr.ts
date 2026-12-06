import QRCode from "qrcode";
import type { Equipment } from "./types";

function esc(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function printBatchQrSheet(
  equipments: Equipment[],
  schoolName = "Trường THCS Nhơn Ninh - Phân Hiệu 2"
) {
  if (equipments.length === 0) return;

  const qrPairs = await Promise.all(
    equipments.map(async (eq) => ({
      eq,
      dataUrl: await QRCode.toDataURL(`EDUEQUIP:${eq.code}`, {
        width: 220,
        margin: 1,
        color: { dark: "#0f172a", light: "#ffffff" },
      }),
    }))
  );

  const win = window.open("", "_blank", "width=960,height=920");
  if (!win) {
    alert("Trình duyệt đang chặn cửa sổ bật lên (popup). Hãy cho phép popup để in hàng loạt tem QR.");
    return;
  }

  const cardsHtml = qrPairs
    .map(
      ({ eq, dataUrl }) => `
      <div class="sticker">
        <div class="school">${esc(schoolName)}</div>
        <div class="code">${esc(eq.code)}</div>
        <img src="${dataUrl}" alt="QR ${esc(eq.code)}" />
        <div class="name">${esc(eq.name)}</div>
        <div class="meta">${esc(eq.category_name || "")}${eq.location ? ` • ${esc(eq.location)}` : ""}</div>
        <div class="brand">EduEquip THCS • NTQ - TECH</div>
      </div>
    `
    )
    .join("");

  win.document.write(`
    <!doctype html>
    <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <title>In hàng loạt ${equipments.length} tem QR - ${esc(schoolName)}</title>
        <style>
          @page { size: A4 portrait; margin: 10mm; }
          * { box-sizing: border-box; }
          body { font-family: "Segoe UI", Arial, sans-serif; margin: 0; padding: 14px; background: #fff; color: #0f172a; }
          .toolbar { display: flex; justify-content: space-between; align-items: center; max-width: 780px; margin: 0 auto 14px; padding: 10px 14px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; }
          .toolbar span { font-size: 13px; font-weight: 600; color: #1e3a8a; }
          .btn { background: #2563eb; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 13px; }
          .grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 8px;
            max-width: 780px;
            margin: 0 auto;
          }
          .sticker {
            border: 1.5px dashed #475569;
            border-radius: 10px;
            padding: 8px 6px;
            text-align: center;
            page-break-inside: avoid;
            break-inside: avoid;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: space-between;
            min-height: 222px;
          }
          .school { font-size: 8.5px; font-weight: 800; color: #1d4ed8; text-transform: uppercase; line-height: 1.2; }
          .code { font-family: monospace; font-size: 14px; font-weight: 800; color: #0f172a; margin-top: 3px; }
          .sticker img { width: 118px; height: 118px; margin: 4px auto; display: block; }
          .name { font-size: 10.5px; font-weight: 600; color: #1e293b; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
          .meta { font-size: 9px; color: #64748b; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
          .brand { font-size: 8px; color: #94a3b8; margin-top: 2px; }
          @media print {
            body { padding: 0; }
            .toolbar { display: none; }
            .grid { max-width: none; }
          }
        </style>
      </head>
      <body>
        <div class="toolbar">
          <span>Sẵn sàng in ${equipments.length} tem mã QR (12 tem / trang A4)</span>
          <button class="btn" onclick="window.print()">In ngay / Lưu PDF</button>
        </div>
        <div class="grid">${cardsHtml}</div>
        <script>window.onload = () => { setTimeout(() => window.print(), 300); };</script>
      </body>
    </html>
  `);
  win.document.close();
}
