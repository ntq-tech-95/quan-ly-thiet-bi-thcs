import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền cập nhật bảo trì" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const logId = Number(id);
    const body = await request.json();

    const db = getDb();
    const existing = db.prepare("SELECT * FROM maintenance_logs WHERE id = ?").get(logId) as
      | {
          id: number;
          equipment_id: number;
          quantity_affected: number;
          status: string;
          cost: number;
          resolution_note: string;
        }
      | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy phiếu bảo trì" }, { status: 404 });
    }

    const nextStatus = ["OPEN", "IN_PROGRESS", "FIXED", "DISPOSED"].includes(body.status)
      ? String(body.status)
      : existing.status;
    const cost = Math.max(0, Number(body.cost ?? existing.cost));
    const resolutionNote = String(body.resolution_note ?? existing.resolution_note).trim();
    const isResolving =
      (nextStatus === "FIXED" || nextStatus === "DISPOSED") &&
      existing.status !== "FIXED" &&
      existing.status !== "DISPOSED";

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        `UPDATE maintenance_logs
         SET status = ?, cost = ?, resolution_note = ?,
             resolved_at = CASE WHEN ? IN ('FIXED', 'DISPOSED') THEN datetime('now', 'localtime') ELSE NULL END
         WHERE id = ?`
      ).run(nextStatus, cost, resolutionNote, nextStatus, logId);

      if (isResolving) {
        if (nextStatus === "FIXED") {
          db.prepare(
            `UPDATE equipments
             SET available_qty = MIN(total_qty, available_qty + ?),
                 condition = 'GOOD',
                 updated_at = datetime('now', 'localtime')
             WHERE id = ?`
          ).run(existing.quantity_affected, existing.equipment_id);
        } else if (nextStatus === "DISPOSED") {
          db.prepare(
            `UPDATE equipments
             SET total_qty = MAX(0, total_qty - ?),
                 condition = CASE WHEN total_qty - ? <= 0 THEN 'DISPOSED' ELSE 'GOOD' END,
                 updated_at = datetime('now', 'localtime')
             WHERE id = ?`
          ).run(existing.quantity_affected, existing.quantity_affected, existing.equipment_id);
        }
      }

      db.exec("COMMIT");

      const updated = db
        .prepare(
          `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
                  u.full_name as reporter_name
           FROM maintenance_logs ml
           JOIN equipments e ON e.id = ml.equipment_id
           JOIN users u ON u.id = ml.reported_by
           WHERE ml.id = ?`
        )
        .get(logId);

      return NextResponse.json({ log: updated });
    } catch (innerErr) {
      db.exec("ROLLBACK");
      throw innerErr;
    }
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật bảo trì" }, { status: 500 });
  }
}
