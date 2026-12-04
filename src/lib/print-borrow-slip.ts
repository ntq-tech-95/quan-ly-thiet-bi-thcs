import type { BorrowRequest } from "./types";

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function printBorrowSlip(
  req: BorrowRequest,
  schoolName = "Trường THCS Nhơn Ninh - Phân Hiệu 2"
) {
  const win = window.open("", "_blank", "width=860,height=920");
  if (!win) {
    alert("Trình duyệt đang chặn cửa sổ bật lên (popup). Vui lòng cho phép popup để in phiếu.");
    return;
  }

  const today = new Date();
  const dateLine = `Ngày ${String(today.getDate()).padStart(2, "0")} tháng ${String(
    today.getMonth() + 1
  ).padStart(2, "0")} năm ${today.getFullYear()}`;

  const statusText: Record<string, string> = {
    PENDING: "Chờ duyệt",
    APPROVED: req.is_overdue ? "Đang mượn (Quá hạn)" : "Đang mượn",
    RETURNED: "Đã hoàn trả",
    REJECTED: "Từ chối",
  };

  const condText: Record<string, string> = {
    GOOD: "Tốt / Nguyên vẹn",
    DAMAGED: "Hư hỏng",
    LOST: "Thất lạc",
    CONSUMED: "Đã tiêu hao",
  };

  const rowsHtml = req.items
    .map(
      (it, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td style="text-align:center;font-family:monospace;font-weight:700;">${escapeHtml(it.equipment_code || "")}</td>
        <td>${escapeHtml(it.equipment_name || "")}</td>
        <td style="text-align:center;">${escapeHtml(it.equipment_unit || "")}</td>
        <td style="text-align:center;font-weight:700;">${it.quantity}</td>
        <td style="text-align:center;">${req.status === "RETURNED" ? it.returned_qty : ""}</td>
        <td style="text-align:center;">${
          it.return_condition ? escapeHtml(condText[it.return_condition] || it.return_condition) : ""
        }</td>
        <td>${escapeHtml(it.note || "")}</td>
      </tr>
    `
    )
    .join("");

  win.document.write(`
    <!doctype html>
    <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <title>Phiếu mượn ${escapeHtml(req.request_code)} - ${escapeHtml(schoolName)}</title>
        <style>
          @page { size: A4 portrait; margin: 16mm; }
          body {
            font-family: "Times New Roman", Times, serif;
            color: #0f172a;
            margin: 0;
            padding: 20px;
            line-height: 1.45;
            font-size: 14px;
          }
          .sheet { max-width: 760px; margin: 0 auto; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 18px; }
          .h-left, .h-right { text-align: center; }
          .h-left { width: 46%; }
          .h-right { width: 52%; }
          .upper { text-transform: uppercase; font-weight: 700; font-size: 13px; }
          .sub { font-weight: 700; font-size: 13px; }
          .line { width: 120px; height: 1px; background: #0f172a; margin: 4px auto 0; }
          .title { text-align: center; margin: 14px 0 6px; font-size: 18px; font-weight: 700; text-transform: uppercase; }
          .code { text-align: center; font-size: 13px; margin-bottom: 16px; }
          .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; margin-bottom: 14px; }
          .meta div span { font-weight: 700; }
          table { width: 100%; border-collapse: collapse; margin: 12px 0 14px; font-size: 13px; }
          th, td { border: 1px solid #334155; padding: 6px 8px; }
          th { background: #f1f5f9; font-weight: 700; text-align: center; }
          .note-box { margin-bottom: 20px; font-style: italic; font-size: 13px; }
          .date-right { text-align: right; font-style: italic; margin-bottom: 12px; }
          .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; text-align: center; margin-top: 8px; }
          .sign-title { font-weight: 700; text-transform: uppercase; font-size: 13px; }
          .sign-sub { font-style: italic; font-size: 12px; color: #475569; }
          .sign-space { height: 76px; }
          .sign-name { font-weight: 700; }
          .footer { margin-top: 28px; padding-top: 8px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; font-family: "Segoe UI", Arial, sans-serif; }
          .print-actions { text-align: center; margin-bottom: 16px; font-family: "Segoe UI", Arial, sans-serif; }
          .btn { background: #2563eb; color: #fff; border: none; padding: 8px 18px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 13px; }
          @media print {
            body { padding: 0; }
            .print-actions { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="print-actions">
          <button class="btn" onclick="window.print()">In phiếu mượn / Lưu PDF</button>
        </div>
        <div class="sheet">
          <div class="header">
            <div class="h-left">
              <div class="upper">${escapeHtml(schoolName)}</div>
              <div class="sub">PHÒNG THIẾT BỊ DẠY HỌC</div>
              <div class="line"></div>
            </div>
            <div class="h-right">
              <div class="upper">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
              <div class="sub">Độc lập - Tự do - Hạnh phúc</div>
              <div class="line" style="width: 150px;"></div>
            </div>
          </div>

          <div class="title">Phiếu Mượn &amp; Bàn Giao Thiết Bị Dạy Học</div>
          <div class="code">
            Số phiếu: <strong>${escapeHtml(req.request_code)}</strong> &nbsp;|&nbsp;
            Trạng thái: <strong>${escapeHtml(statusText[req.status] || req.status)}</strong>
          </div>

          <div class="meta">
            <div><span>Họ và tên giáo viên:</span> ${escapeHtml(req.user_name || "")}</div>
            <div><span>Tổ chuyên môn:</span> ${escapeHtml(req.user_department || "Giáo viên")}</div>
            <div><span>Lớp giảng dạy:</span> ${escapeHtml(req.class_name || "....................")}</div>
            <div><span>Môn học / Tiết dạy:</span> ${escapeHtml([req.subject, req.lesson_period].filter(Boolean).join(" - ") || "....................")}</div>
            <div><span>Ngày mượn:</span> ${escapeHtml(req.borrow_date)}</div>
            <div><span>Hạn trả thiết bị:</span> ${escapeHtml(req.due_date)}</div>
            ${req.return_date ? `<div><span>Ngày trả thực tế:</span> ${escapeHtml(req.return_date)}</div>` : ""}
            ${req.purpose ? `<div style="grid-column: 1 / -1;"><span>Nội dung / Bài thực hành:</span> ${escapeHtml(req.purpose)}</div>` : ""}
          </div>

          <table>
            <thead>
              <tr>
                <th style="width:36px;">STT</th>
                <th style="width:76px;">Mã TB</th>
                <th>Tên thiết bị / Vật tư</th>
                <th style="width:52px;">ĐVT</th>
                <th style="width:58px;">SL mượn</th>
                <th style="width:58px;">SL trả</th>
                <th style="width:105px;">Tình trạng trả</th>
                <th style="width:95px;">Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="note-box">
            <strong>Cam kết:</strong> Giáo viên mượn có trách nhiệm bảo quản, sử dụng đúng mục đích và bàn giao lại đầy đủ thiết bị đúng thời hạn quy định.
            ${req.return_note ? `<br/><strong>Ghi chú bàn giao / nhận trả:</strong> ${escapeHtml(req.return_note)}` : ""}
          </div>

          <div class="date-right">${dateLine}</div>

          <div class="signs">
            <div>
              <div class="sign-title">Giáo viên mượn thiết bị</div>
              <div class="sign-sub">(Ký và ghi rõ họ tên)</div>
              <div class="sign-space"></div>
              <div class="sign-name">${escapeHtml(req.user_name || "")}</div>
            </div>
            <div>
              <div class="sign-title">Cán bộ Phòng Thiết bị</div>
              <div class="sign-sub">(Ký và ghi rõ họ tên)</div>
              <div class="sign-space"></div>
              <div class="sign-name">${escapeHtml(req.approver_name || "")}</div>
            </div>
          </div>

          <div class="footer">
            <span>EduEquip THCS — ${escapeHtml(schoolName)}</span>
            <span>Tác giả: NTQ - TECH</span>
          </div>
        </div>
        <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
      </body>
    </html>
  `);
  win.document.close();
}
