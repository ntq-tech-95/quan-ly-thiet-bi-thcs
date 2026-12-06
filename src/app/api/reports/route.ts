import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const now = new Date();
  const defaultFrom = `${now.getFullYear()}-01-01`;
  const defaultTo = `${now.getFullYear()}-12-31`;
  const from = (searchParams.get("from") || defaultFrom).trim();
  const to = (searchParams.get("to") || defaultTo).trim();

  const db = await getDb();

  const byTeacherRows = await db.queryAll<Record<string, unknown>>(
    `SELECT COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as teacher_name,
            MAX(COALESCE(NULLIF(br.borrower_department, ''), u.department)) as department,
            COUNT(DISTINCT br.id) as borrow_count,
            COALESCE(SUM(bi.quantity), 0) as total_items,
            SUM(CASE WHEN br.status = 'RETURNED' THEN 1 ELSE 0 END) as returned_items_rows
     FROM borrow_requests br
     JOIN users u ON u.id = br.user_id
     LEFT JOIN borrow_items bi ON bi.request_id = br.id
     WHERE br.status != 'REJECTED' AND br.borrow_date >= ? AND br.borrow_date <= ?
     GROUP BY COALESCE(NULLIF(br.borrower_name, ''), u.full_name)
     ORDER BY borrow_count DESC, total_items DESC`,
    [from, to]
  );

  const byCategoryRows = await db.queryAll<Record<string, unknown>>(
    `SELECT c.id, c.name, c.color,
            COUNT(DISTINCT br.id) as borrow_count,
            COALESCE(SUM(bi.quantity), 0) as total_items
     FROM categories c
     LEFT JOIN equipments e ON e.category_id = c.id
     LEFT JOIN borrow_items bi ON bi.equipment_id = e.id
     LEFT JOIN borrow_requests br ON br.id = bi.request_id
          AND br.status != 'REJECTED' AND br.borrow_date >= ? AND br.borrow_date <= ?
     GROUP BY c.id, c.name, c.color
     ORDER BY total_items DESC, c.id ASC`,
    [from, to]
  );

  const topEquipmentsRows = await db.queryAll<Record<string, unknown>>(
    `SELECT e.id, e.code, e.name, e.unit,
            COUNT(DISTINCT br.id) as borrow_count,
            COALESCE(SUM(bi.quantity), 0) as total_borrowed
     FROM borrow_items bi
     JOIN borrow_requests br ON br.id = bi.request_id
     JOIN equipments e ON e.id = bi.equipment_id
     WHERE br.status != 'REJECTED' AND br.borrow_date >= ? AND br.borrow_date <= ?
     GROUP BY e.id, e.code, e.name, e.unit
     ORDER BY total_borrowed DESC, borrow_count DESC
     LIMIT 10`,
    [from, to]
  );

  const roomStatsRows = await db.queryAll<Record<string, unknown>>(
    `SELECT room_name, COUNT(*) as booking_count
     FROM room_bookings
     WHERE status != 'CANCELLED' AND booking_date >= ? AND booking_date <= ?
     GROUP BY room_name
     ORDER BY booking_count DESC`,
    [from, to]
  );

  const totalBorrowsRow = await db.queryOne<{ cnt: string | number }>(
    `SELECT COUNT(*) as cnt FROM borrow_requests
     WHERE status != 'REJECTED' AND borrow_date >= ? AND borrow_date <= ?`,
    [from, to]
  );

  return NextResponse.json({
    from,
    to,
    totalBorrows: Number(totalBorrowsRow?.cnt ?? 0),
    byTeacher: byTeacherRows.map((r) => ({
      teacher_name: String(r.teacher_name || ""),
      department: String(r.department || ""),
      borrow_count: Number(r.borrow_count ?? 0),
      total_items: Number(r.total_items ?? 0),
    })),
    byCategory: byCategoryRows.map((r) => ({
      id: Number(r.id),
      name: String(r.name || ""),
      color: String(r.color || "#2563eb"),
      borrow_count: Number(r.borrow_count ?? 0),
      total_items: Number(r.total_items ?? 0),
    })),
    topEquipments: topEquipmentsRows.map((r) => ({
      id: Number(r.id),
      code: String(r.code || ""),
      name: String(r.name || ""),
      unit: String(r.unit || ""),
      borrow_count: Number(r.borrow_count ?? 0),
      total_borrowed: Number(r.total_borrowed ?? 0),
    })),
    roomStats: roomStatsRows.map((r) => ({
      room_name: String(r.room_name || ""),
      booking_count: Number(r.booking_count ?? 0),
    })),
  });
}
