import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "";

  const db = getDb();
  const where = status ? "WHERE ml.status = ?" : "";
  const params = status ? [status] : [];

  const logs = db
    .prepare(
      `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
              u.full_name as reporter_name
       FROM maintenance_logs ml
       JOIN equipments e ON e.id = ml.equipment_id
       JOIN users u ON u.id = ml.reported_by
       ${where}
       ORDER BY ml.id DESC`
    )
    .all(...params);

  return NextResponse.json({ logs });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = await request.json();
    const equipmentId = Number(body.equipment_id);
    const issue = String(body.issue || "").trim();
    const quantityAffected = Math.max(1, Number(body.quantity_affected || 1));

    if (!equipmentId || !issue) {
      return NextResponse.json(
        { error: "Vui lòng chọn thiết bị và mô tả tình trạng hỏng" },
        { status: 400 }
      );
    }

    const db = getDb();
    const eq = db.prepare("SELECT id, available_qty FROM equipments WHERE id = ?").get(equipmentId) as
      | { id: number; available_qty: number }
      | undefined;
    if (!eq) {
      return NextResponse.json({ error: "Thiết bị không tồn tại" }, { status: 404 });
    }

    db.exec("BEGIN IMMEDIATE");
    try {
      const res = db
        .prepare(
          `INSERT INTO maintenance_logs (equipment_id, reported_by, issue, quantity_affected, status)
           VALUES (?, ?, ?, ?, 'OPEN')`
        )
        .run(equipmentId, user.id, issue, quantityAffected);

      db.prepare(
        `UPDATE equipments
         SET condition = 'MAINTENANCE',
             available_qty = MAX(0, available_qty - ?),
             updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(Math.min(eq.available_qty, quantityAffected), equipmentId);

      db.exec("COMMIT");

      const created = db
        .prepare(
          `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
                  u.full_name as reporter_name
           FROM maintenance_logs ml
           JOIN equipments e ON e.id = ml.equipment_id
           JOIN users u ON u.id = ml.reported_by
           WHERE ml.id = ?`
        )
        .get(res.lastInsertRowid);

      return NextResponse.json({ log: created }, { status: 201 });
    } catch (innerErr) {
      db.exec("ROLLBACK");
      throw innerErr;
    }
  } catch {
    return NextResponse.json({ error: "Không thể tạo phiếu báo hỏng" }, { status: 500 });
  }
}
