import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

function csvCell(val: unknown): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "equipments";
  const db = await getDb();

  let filename = "danh-sach-thiet-bi.csv";
  const lines: string[] = [];

  if (type === "report") {
    const from = searchParams.get("from") || `${new Date().getFullYear()}-01-01`;
    const to = searchParams.get("to") || `${new Date().getFullYear()}-12-31`;
    filename = `bao-cao-thi-dua-thiet-bi-${from}-den-${to}.csv`;
    lines.push(
      ["STT", "Họ và tên Giáo viên", "Tổ chuyên môn", "Số lượt mượn", "Tổng số lượng thiết bị mượn"]
        .map(csvCell)
        .join(",")
    );

    const rows = await db.queryAll<Record<string, unknown>>(
      `SELECT COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as teacher_name,
              MAX(COALESCE(NULLIF(br.borrower_department, ''), u.department)) as department,
              COUNT(DISTINCT br.id) as borrow_count,
              COALESCE(SUM(bi.quantity), 0) as total_items
       FROM borrow_requests br
       JOIN users u ON u.id = br.user_id
       LEFT JOIN borrow_items bi ON bi.request_id = br.id
       WHERE br.status != 'REJECTED' AND br.borrow_date >= ? AND br.borrow_date <= ?
       GROUP BY COALESCE(NULLIF(br.borrower_name, ''), u.full_name)
       ORDER BY borrow_count DESC, total_items DESC`,
      [from, to]
    );
    rows.forEach((r, idx) => {
      lines.push(
        [idx + 1, r.teacher_name, r.department, r.borrow_count, r.total_items]
          .map(csvCell)
          .join(",")
      );
    });
  } else if (type === "audit") {
    const year = new Date().getFullYear();
    const schoolYear = searchParams.get("school_year") || `${year}-${year + 1}`;
    filename = `bien-ban-kiem-ke-${schoolYear}.csv`;
    lines.push(
      [
        "Mã TB",
        "Tên thiết bị",
        "Bộ môn",
        "ĐVT",
        "SL sổ sách",
        "SL thực tế",
        "Chênh lệch",
        "Kết luận",
        "Người kiểm kê",
        "Thời gian kiểm",
        "Ghi chú",
      ]
        .map(csvCell)
        .join(",")
    );
    const rows = await db.queryAll<Record<string, unknown>>(
      `SELECT e.code, e.name, c.name as category_name, e.unit, e.total_qty,
              ia.actual_qty, ia.status, ia.audited_by, ia.audited_at, ia.note
       FROM equipments e
       JOIN categories c ON c.id = e.category_id
       LEFT JOIN inventory_audits ia ON ia.equipment_id = e.id AND ia.school_year = ?
       ORDER BY c.id ASC, e.code ASC`,
      [schoolYear]
    );
    const stMap: Record<string, string> = {
      MATCH: "Đủ / Tốt",
      MISSING: "Thiếu",
      DAMAGED: "Hư hỏng",
    };
    for (const r of rows) {
      const exp = Number(r.total_qty ?? 0);
      const act = r.actual_qty !== null && r.actual_qty !== undefined ? Number(r.actual_qty) : "";
      const diff = typeof act === "number" ? act - exp : "";
      lines.push(
        [
          r.code,
          r.name,
          r.category_name,
          r.unit,
          exp,
          act,
          diff,
          r.status ? stMap[String(r.status)] || r.status : "Chưa kiểm kê",
          r.audited_by || "",
          r.audited_at || "",
          r.note || "",
        ]
          .map(csvCell)
          .join(",")
      );
    }
  } else if (type === "borrows") {
    filename = "so-muon-tra-thiet-bi.csv";
    lines.push(
      [
        "Mã phiếu",
        "Giáo viên mượn",
        "Tổ bộ môn",
        "Lớp",
        "Môn học",
        "Tiết dạy",
        "Ngày mượn",
        "Hạn trả",
        "Ngày trả thực tế",
        "Trạng thái",
        "Chi tiết thiết bị",
        "Ghi chú",
      ]
        .map(csvCell)
        .join(",")
    );

    const rows = await db.queryAll<Record<string, unknown>>(
      `SELECT br.*,
              COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
              COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department
       FROM borrow_requests br
       JOIN users u ON u.id = br.user_id
       ORDER BY br.id DESC`
    );
    const list = await hydrateBorrowRequests(rows);

    const statusLabel: Record<string, string> = {
      PENDING: "Chờ duyệt",
      APPROVED: "Đang mượn",
      RETURNED: "Đã trả",
      REJECTED: "Từ chối",
    };

    for (const r of list) {
      const itemSummary = r.items
        .map((it) => `${it.equipment_name} (${it.quantity} ${it.equipment_unit})`)
        .join("; ");
      lines.push(
        [
          r.request_code,
          r.user_name,
          r.user_department,
          r.class_name,
          r.subject,
          r.lesson_period,
          r.borrow_date,
          r.due_date,
          r.return_date || "",
          r.is_overdue ? "Quá hạn" : statusLabel[r.status] || r.status,
          itemSummary,
          r.return_note || r.purpose,
        ]
          .map(csvCell)
          .join(",")
      );
    }
  } else if (type === "maintenance") {
    filename = "nhat-ky-bao-tri-thiet-bi.csv";
    lines.push(
      [
        "Mã thiết bị",
        "Tên thiết bị",
        "Người báo",
        "Mô tả sự cố",
        "SL ảnh hưởng",
        "Trạng thái",
        "Chi phí (VNĐ)",
        "Ngày báo",
        "Ngày xử lý xong",
        "Ghi chú xử lý",
      ]
        .map(csvCell)
        .join(",")
    );

    const rows = await db.queryAll<Record<string, unknown>>(
      `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
              u.full_name as reporter_name
       FROM maintenance_logs ml
       JOIN equipments e ON e.id = ml.equipment_id
       JOIN users u ON u.id = ml.reported_by
       ORDER BY ml.id DESC`
    );

    for (const r of rows) {
      lines.push(
        [
          r.equipment_code,
          r.equipment_name,
          r.reporter_name,
          r.issue,
          r.quantity_affected,
          r.status,
          r.cost,
          r.reported_at,
          r.resolved_at || "",
          r.resolution_note,
        ]
          .map(csvCell)
          .join(",")
      );
    }
  } else {
    lines.push(
      [
        "Mã thiết bị",
        "Tên thiết bị",
        "Bộ môn",
        "Loại",
        "ĐVT",
        "Tổng SL",
        "Sẵn sàng",
        "Đang mượn/Bảo trì",
        "Vị trí lưu trữ",
        "Tình trạng",
        "Năm nhập",
        "Đơn giá (VNĐ)",
        "Ghi chú",
      ]
        .map(csvCell)
        .join(",")
    );

    const rows = await db.queryAll<Record<string, unknown>>(
      `SELECT e.*, c.name as category_name
       FROM equipments e
       JOIN categories c ON c.id = e.category_id
       ORDER BY c.id ASC, e.code ASC`
    );

    const condLabel: Record<string, string> = {
      GOOD: "Tốt",
      MAINTENANCE: "Cần bảo trì",
      BROKEN: "Hỏng",
      DISPOSED: "Đã thanh lý",
    };

    for (const e of rows) {
      const total = Number(e.total_qty);
      const avail = Number(e.available_qty);
      lines.push(
        [
          e.code,
          e.name,
          e.category_name,
          e.type === "CONSUMABLE" ? "Tiêu hao" : "Tái sử dụng",
          e.unit,
          total,
          avail,
          Math.max(0, total - avail),
          e.location,
          condLabel[String(e.condition)] || e.condition,
          e.purchase_year,
          e.unit_price,
          e.notes,
        ]
          .map(csvCell)
          .join(",")
      );
    }
  }

  const csvContent = "\uFEFF" + lines.join("\r\n");

  return new NextResponse(csvContent, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
