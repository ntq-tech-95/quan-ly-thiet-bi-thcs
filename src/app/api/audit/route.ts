import { NextResponse } from "next/server";
import { getDb, nowTimestamp } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const year = new Date().getFullYear();
  const schoolYear = (searchParams.get("school_year") || `${year}-${year + 1}`).trim();

  const db = await getDb();
  const rows = await db.queryAll<Record<string, unknown>>(
    `SELECT ia.*, e.code as equipment_code, e.name as equipment_name,
            e.unit as equipment_unit, e.location as equipment_location,
            c.name as category_name
     FROM inventory_audits ia
     JOIN equipments e ON e.id = ia.equipment_id
     JOIN categories c ON c.id = e.category_id
     WHERE ia.school_year = ?
     ORDER BY ia.audited_at DESC`,
    [schoolYear]
  );

  const audits = rows.map((r) => ({
    ...r,
    id: Number(r.id),
    equipment_id: Number(r.equipment_id),
    expected_qty: Number(r.expected_qty),
    actual_qty: Number(r.actual_qty),
  }));

  return NextResponse.json({ schoolYear, audits });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền ghi nhận kiểm kê" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const year = new Date().getFullYear();
    const schoolYear = String(body.school_year || `${year}-${year + 1}`).trim();
    const equipmentId = Number(body.equipment_id);
    const actualQty = Math.max(0, Number(body.actual_qty ?? 0));
    const status = ["MATCH", "MISSING", "DAMAGED"].includes(body.status)
      ? String(body.status)
      : "MATCH";
    const note = String(body.note || "").trim();

    if (!equipmentId) {
      return NextResponse.json({ error: "Thiếu thiết bị kiểm kê" }, { status: 400 });
    }

    const db = await getDb();
    const eq = await db.queryOne<{ total_qty: number }>(
      "SELECT total_qty FROM equipments WHERE id = ?",
      [equipmentId]
    );
    if (!eq) {
      return NextResponse.json({ error: "Không tìm thấy thiết bị" }, { status: 404 });
    }

    const expectedQty = Number(eq.total_qty);
    const now = nowTimestamp();

    await db.execute(
      `INSERT INTO inventory_audits (
        school_year, equipment_id, expected_qty, actual_qty, status, note, audited_by, audited_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(school_year, equipment_id) DO UPDATE SET
        expected_qty = excluded.expected_qty,
        actual_qty = excluded.actual_qty,
        status = excluded.status,
        note = excluded.note,
        audited_by = excluded.audited_by,
        audited_at = excluded.audited_at`,
      [schoolYear, equipmentId, expectedQty, actualQty, status, note, user.full_name, now]
    );

    const saved = await db.queryOne(
      `SELECT ia.*, e.code as equipment_code, e.name as equipment_name
       FROM inventory_audits ia
       JOIN equipments e ON e.id = ia.equipment_id
       WHERE ia.school_year = ? AND ia.equipment_id = ?`,
      [schoolYear, equipmentId]
    );

    return NextResponse.json({ audit: saved });
  } catch {
    return NextResponse.json({ error: "Không thể lưu kết quả kiểm kê" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Chỉ Admin mới được xóa kỳ kiểm kê" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const schoolYear = (searchParams.get("school_year") || "").trim();
  if (!schoolYear) {
    return NextResponse.json({ error: "Thiếu năm học cần xóa" }, { status: 400 });
  }

  const db = await getDb();
  await db.execute("DELETE FROM inventory_audits WHERE school_year = ?", [schoolYear]);
  return NextResponse.json({ ok: true });
}
