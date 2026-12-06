import type { Equipment } from "./types";

export interface AuditRecord {
  id: number;
  school_year: string;
  equipment_id: number;
  expected_qty: number;
  actual_qty: number;
  status: "MATCH" | "MISSING" | "DAMAGED";
  note: string;
  audited_by: string;
  audited_at: string;
}

function esc(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function printAuditReport(
  schoolYear: string,
  equipments: Equipment[],
  audits: AuditRecord[],
  schoolName = "Trường THCS Nhơn Ninh - Phân Hiệu 2"
) {
  const win = window.open("", "_blank", "width=960,height=920");
  if (!win) {
    alert("Trình duyệt đang chặn popup. Hãy cho phép popup để in Biên bản Kiểm kê.");
    return;
  }

  const auditMap = new Map(audits.map((a) => [a.equipment_id, a]));
  const today = new Date();
  const dateLine = `Ngày ${String(today.getDate()).padStart(2, "0")} tháng ${String(
    today.getMonth() + 1
  ).padStart(2, "0")} năm ${today.getFullYear()}`;

  const statusLabel: Record<string, string> = {
    MATCH: "Đủ / Tốt",
    MISSING: "Thiếu",
    DAMAGED: "Hư hỏng",
  };

  let totalExpected = 0;
  let totalActual = 0;
  let countAudited = 0;

  const rowsHtml = equipments
    .map((eq, idx) => {
      const a = auditMap.get(eq.id);
      totalExpected += eq.total_qty;
      if (a) {
        countAudited++;
        totalActual += a.actual_qty;
      }
      const diff = a ? a.actual_qty - eq.total_qty : null;
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td style="text-align:center;font-family:monospace;font-weight:700;">${esc(eq.code)}</td>
          <td>${esc(eq.name)}</td>
          <td>${esc(eq.category_name || "")}</td>
          <td style="text-align:center;">${esc(eq.unit)}</td>
          <td style="text-align:center;font-weight:700;">${eq.total_qty}</td>
          <td style="text-align:center;font-weight:700;">${a ? a.actual_qty : "—"}</td>
          <td style="text-align:center;${diff && diff < 0 ? "color:#be123c;font-weight:700;" : ""}">${
            diff === null ? "—" : diff > 0 ? `+${diff}` : String(diff)
          }</td>
          <td style="text-align:center;">${a ? statusLabel[a.status] || a.status : "Chưa kiểm"}</td>
          <td>${esc(a?.note || "")}</td>
        </tr>
      `;
    })
    .join("");

  win.document.write(`
    <!doctype html>
    <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <title>Biên bản Kiểm kê Năm học ${esc(schoolYear)} - ${esc(schoolName)}</title>
        <style>
          @page { size: A4 landscape; margin: 14mm; }
          body { font-family: "Times New Roman", Times, serif; color: #0f172a; margin: 0; padding: 18px; font-size: 13px; line-height: 1.4; }
          .toolbar { text-align: center; margin-bottom: 14px; font-family: "Segoe UI", Arial, sans-serif; }
          .btn { background: #2563eb; color: #fff; border: none; padding: 8px 18px; border-radius: 8px; font-weight: 700; cursor: pointer; }
          .header { display: flex; justify-content: space-between; margin-bottom: 14px; }
          .h-col { width: 46%; text-align: center; }
          .upper { text-transform: uppercase; font-weight: 700; font-size: 13px; }
          .sub { font-weight: 700; font-size: 13px; }
          .line { width: 130px; height: 1px; background: #0f172a; margin: 4px auto 0; }
          .title { text-align: center; font-size: 17px; font-weight: 700; text-transform: uppercase; margin: 12px 0 4px; }
          .subtitle { text-align: center; font-style: italic; margin-bottom: 12px; }
          .summary { margin-bottom: 10px; font-size: 13px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12.5px; }
          th, td { border: 1px solid #334155; padding: 5px 7px; }
          th { background: #f1f5f9; font-weight: 700; text-align: center; }
          .date-right { text-align: right; font-style: italic; margin-bottom: 10px; }
          .signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; text-align: center; }
          .sign-title { font-weight: 700; text-transform: uppercase; font-size: 12.5px; }
          .sign-sub { font-style: italic; font-size: 11.5px; color: #475569; }
          .sign-space { height: 68px; }
          .footer { margin-top: 20px; padding-top: 6px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; font-family: "Segoe UI", Arial, sans-serif; }
          @media print {
            body { padding: 0; }
            .toolbar { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="toolbar">
          <button class="btn" onclick="window.print()">In Biên bản Kiểm kê / Lưu PDF</button>
        </div>
        <div class="header">
          <div class="h-col">
            <div class="upper">${esc(schoolName)}</div>
            <div class="sub">BAN KIỂM KÊ THIẾT BỊ DẠY HỌC</div>
            <div class="line"></div>
          </div>
          <div class="h-col">
            <div class="upper">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div class="sub">Độc lập - Tự do - Hạnh phúc</div>
            <div class="line" style="width:150px;"></div>
          </div>
        </div>

        <div class="title">Biên Bản Kiểm Kê Thiết Bị Dạy Học Cuối Năm Học ${esc(schoolYear)}</div>
        <div class="subtitle">Thời điểm lập biên bản: ${dateLine}</div>

        <div class="summary">
          <strong>Tổng hợp:</strong> Đã kiểm kê <strong>${countAudited}/${equipments.length}</strong> đầu mục thiết bị
          &nbsp;|&nbsp; Tổng SL sổ sách: <strong>${totalExpected}</strong>
          &nbsp;|&nbsp; Tổng SL kiểm đếm thực tế (các mục đã kiểm): <strong>${totalActual}</strong>.
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:32px;">STT</th>
              <th style="width:72px;">Mã TB</th>
              <th>Tên thiết bị / Vật tư</th>
              <th style="width:130px;">Bộ môn</th>
              <th style="width:48px;">ĐVT</th>
              <th style="width:60px;">Sổ sách</th>
              <th style="width:60px;">Thực tế</th>
              <th style="width:65px;">Chênh lệch</th>
              <th style="width:85px;">Kết luận</th>
              <th style="width:130px;">Ghi chú</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="date-right">${dateLine}</div>
        <div class="signs">
          <div>
            <div class="sign-title">Cán bộ Phòng Thiết bị</div>
            <div class="sign-sub">(Ký và ghi rõ họ tên)</div>
            <div class="sign-space"></div>
          </div>
          <div>
            <div class="sign-title">Kế toán / Thư ký kiểm kê</div>
            <div class="sign-sub">(Ký và ghi rõ họ tên)</div>
            <div class="sign-space"></div>
          </div>
          <div>
            <div class="sign-title">Hiệu trưởng / Trưởng ban</div>
            <div class="sign-sub">(Ký tên, đóng dấu)</div>
            <div class="sign-space"></div>
          </div>
        </div>

        <div class="footer">
          <span>EduEquip THCS — ${esc(schoolName)}</span>
          <span>Phát triển bởi NTQ - TECH</span>
        </div>
        <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
      </body>
    </html>
  `);
  win.document.close();
}
