import { NextResponse } from "next/server";
import { getDb, nowTimestamp, withTransaction } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "";

  const db = await getDb();
  const where = status ? "WHERE ml.status = ?" : "";
  const params = status ? [status] : [];

  const rows = await db.queryAll<Record<string, unknown>>(
    `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
            u.full_name as reporter_name
     FROM maintenance_logs ml
     JOIN equipments e ON e.id = ml.equipment_id
     JOIN users u ON u.id = ml.reported_by
     ${where}
     ORDER BY ml.id DESC`,
    params
  );

  const logs = rows.map((r) => ({
    ...r,
    id: Number(r.id),
    equipment_id: Number(r.equipment_id),
    reported_by: Number(r.reported_by),
    quantity_affected: Number(r.quantity_affected),
    cost: Number(r.cost),
  }));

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

    const now = nowTimestamp();
    const logId = await withTransaction(async (tx) => {
      const eq = await tx.queryOne<{ id: number; available_qty: number }>(
        "SELECT id, available_qty FROM equipments WHERE id = ?",
        [equipmentId]
      );
      if (!eq) {
        throw new Error("NOT_FOUND");
      }

      const id = await tx.insertReturningId(
        `INSERT INTO maintenance_logs (equipment_id, reported_by, issue, quantity_affected, status, reported_at)
         VALUES (?, ?, ?, ?, 'OPEN', ?)`,
        [equipmentId, Number(user.id), issue, quantityAffected, now]
      );

      const nextAvail = Math.max(0, Number(eq.available_qty) - quantityAffected);
      await tx.execute(
        "UPDATE equipments SET condition = 'MAINTENANCE', available_qty = ?, updated_at = ? WHERE id = ?",
        [nextAvail, now, equipmentId]
      );

      return id;
    });

    const db = await getDb();
    const created = await db.queryOne(
      `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
              u.full_name as reporter_name
       FROM maintenance_logs ml
       JOIN equipments e ON e.id = ml.equipment_id
       JOIN users u ON u.id = ml.reported_by
       WHERE ml.id = ?`,
      [logId]
    );

    return NextResponse.json({ log: created }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Thiết bị không tồn tại" }, { status: 404 });
    }
    return NextResponse.json({ error: "Không thể tạo phiếu báo hỏng" }, { status: 500 });
  }
}
