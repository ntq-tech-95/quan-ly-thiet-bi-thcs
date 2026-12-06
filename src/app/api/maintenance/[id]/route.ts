import { NextResponse } from "next/server";
import { getDb, nowTimestamp, withTransaction } from "@/lib/db";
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
    const now = nowTimestamp();

    await withTransaction(async (tx) => {
      const existing = await tx.queryOne<{
        id: number;
        equipment_id: number;
        quantity_affected: number;
        status: string;
        cost: number;
        resolution_note: string;
      }>("SELECT * FROM maintenance_logs WHERE id = ?", [logId]);

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      const nextStatus = ["OPEN", "IN_PROGRESS", "FIXED", "DISPOSED"].includes(body.status)
        ? String(body.status)
        : existing.status;
      const cost = Math.max(0, Number(body.cost ?? existing.cost));
      const resolutionNote = String(body.resolution_note ?? existing.resolution_note).trim();
      const resolvedAt =
        nextStatus === "FIXED" || nextStatus === "DISPOSED" ? now : null;
      const isResolving =
        (nextStatus === "FIXED" || nextStatus === "DISPOSED") &&
        existing.status !== "FIXED" &&
        existing.status !== "DISPOSED";

      await tx.execute(
        `UPDATE maintenance_logs
         SET status = ?, cost = ?, resolution_note = ?, resolved_at = ?
         WHERE id = ?`,
        [nextStatus, cost, resolutionNote, resolvedAt, logId]
      );

      if (isResolving) {
        const eq = await tx.queryOne<{ total_qty: number; available_qty: number }>(
          "SELECT total_qty, available_qty FROM equipments WHERE id = ?",
          [Number(existing.equipment_id)]
        );
        if (eq) {
          const curTotal = Number(eq.total_qty);
          const curAvail = Number(eq.available_qty);
          const qtyAffected = Number(existing.quantity_affected);

          if (nextStatus === "FIXED") {
            const nextAvail = Math.min(curTotal, curAvail + qtyAffected);
            await tx.execute(
              "UPDATE equipments SET available_qty = ?, condition = 'GOOD', updated_at = ? WHERE id = ?",
              [nextAvail, now, Number(existing.equipment_id)]
            );
          } else if (nextStatus === "DISPOSED") {
            const nextTotal = Math.max(0, curTotal - qtyAffected);
            const nextAvail = Math.min(nextTotal, curAvail);
            const nextCond = nextTotal <= 0 ? "DISPOSED" : "GOOD";
            await tx.execute(
              "UPDATE equipments SET total_qty = ?, available_qty = ?, condition = ?, updated_at = ? WHERE id = ?",
              [nextTotal, nextAvail, nextCond, now, Number(existing.equipment_id)]
            );
          }
        }
      }
    });

    const db = await getDb();
    const updated = await db.queryOne(
      `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
              u.full_name as reporter_name
       FROM maintenance_logs ml
       JOIN equipments e ON e.id = ml.equipment_id
       JOIN users u ON u.id = ml.reported_by
       WHERE ml.id = ?`,
      [logId]
    );

    return NextResponse.json({ log: updated });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Không tìm thấy phiếu bảo trì" }, { status: 404 });
    }
    return NextResponse.json({ error: "Không thể cập nhật bảo trì" }, { status: 500 });
  }
}
