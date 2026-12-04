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
  const db = getDb();

  let filename = "danh-sach-thiet-bi.csv";
  const lines: string[] = [];

  if (type === "borrows") {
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

    const rows = db
      .prepare(
        `SELECT br.*,
                COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
                COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department
         FROM borrow_requests br
         JOIN users u ON u.id = br.user_id
         ORDER BY br.id DESC`
      )
      .all();
    const list = hydrateBorrowRequests(rows);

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

    const rows = db
      .prepare(
        `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
                u.full_name as reporter_name
         FROM maintenance_logs ml
         JOIN equipments e ON e.id = ml.equipment_id
         JOIN users u ON u.id = ml.reported_by
         ORDER BY ml.id DESC`
      )
      .all() as Array<Record<string, unknown>>;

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

    const rows = db
      .prepare(
        `SELECT e.*, c.name as category_name
         FROM equipments e
         JOIN categories c ON c.id = e.category_id
         ORDER BY c.id ASC, e.code ASC`
      )
      .all() as Array<Record<string, unknown>>;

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

  // UTF-8 BOM so Microsoft Excel renders Vietnamese diacritics accurately
  const csvContent = "\uFEFF" + lines.join("\r\n");

  return new NextResponse(csvContent, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
