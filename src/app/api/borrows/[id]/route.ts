import { NextResponse } from "next/server";
import { getDb, nowTimestamp, withTransaction } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json(
      { error: "Chỉ Cán bộ thiết bị hoặc Quản trị mới được duyệt / nhận trả phiếu" },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const reqId = Number(id);
    const body = await request.json();
    const action = String(body.action || "");
    const note = String(body.return_note || "").trim();
    const now = nowTimestamp();

    await withTransaction(async (tx) => {
      const existing = await tx.queryOne<Record<string, unknown>>(
        "SELECT * FROM borrow_requests WHERE id = ?",
        [reqId]
      );
      if (!existing) {
        throw new Error("Không tìm thấy phiếu mượn");
      }

      const items = await tx.queryAll<{
        id: number;
        equipment_id: number;
        quantity: number;
        equipment_name: string;
        available_qty: number;
        total_qty: number;
        equipment_type: string;
      }>(
        `SELECT bi.*, e.name as equipment_name, e.available_qty, e.total_qty, e.type as equipment_type
         FROM borrow_items bi
         JOIN equipments e ON e.id = bi.equipment_id
         WHERE bi.request_id = ?`,
        [reqId]
      );

      if (action === "approve") {
        if (existing.status !== "PENDING") {
          throw new Error("Chỉ có thể duyệt phiếu đang ở trạng thái Chờ duyệt");
        }
        for (const item of items) {
          if (Number(item.available_qty) < Number(item.quantity)) {
            throw new Error(
              `Không đủ tồn kho cho "${item.equipment_name}" (còn ${item.available_qty}, cần ${item.quantity})`
            );
          }
        }
        for (const item of items) {
          await tx.execute(
            "UPDATE equipments SET available_qty = available_qty - ?, updated_at = ? WHERE id = ?",
            [Number(item.quantity), now, Number(item.equipment_id)]
          );
        }
        await tx.execute(
          "UPDATE borrow_requests SET status = 'APPROVED', approved_by = ? WHERE id = ?",
          [Number(user.id), reqId]
        );
      } else if (action === "reject") {
        if (existing.status !== "PENDING") {
          throw new Error("Chỉ có thể từ chối phiếu đang Chờ duyệt");
        }
        await tx.execute(
          "UPDATE borrow_requests SET status = 'REJECTED', approved_by = ?, return_note = ? WHERE id = ?",
          [Number(user.id), note || "Không được phê duyệt", reqId]
        );
      } else if (action === "return") {
        if (existing.status !== "APPROVED") {
          throw new Error("Chỉ có thể nhận trả phiếu đang ở trạng thái Đang mượn");
        }
        const returnItems: Array<{
          item_id: number;
          returned_qty: number;
          return_condition: string;
        }> = Array.isArray(body.items) ? body.items : [];
        const returnMap = new Map(returnItems.map((ri) => [Number(ri.item_id), ri]));
        const today = new Date().toISOString().slice(0, 10);

        for (const item of items) {
          const itemId = Number(item.id);
          const eqId = Number(item.equipment_id);
          const qty = Number(item.quantity);
          const curTotal = Number(item.total_qty);
          const curAvail = Number(item.available_qty);

          if (item.equipment_type === "CONSUMABLE") {
            await tx.execute(
              "UPDATE borrow_items SET returned_qty = 0, return_condition = 'CONSUMED' WHERE id = ?",
              [itemId]
            );
            const nextTotal = Math.max(0, curTotal - qty);
            await tx.execute(
              "UPDATE equipments SET total_qty = ?, updated_at = ? WHERE id = ?",
              [nextTotal, now, eqId]
            );
          } else {
            const payload = returnMap.get(itemId);
            const cond =
              payload && ["GOOD", "DAMAGED", "LOST"].includes(payload.return_condition)
                ? payload.return_condition
                : "GOOD";
            const returnedQty =
              cond === "LOST"
                ? 0
                : Math.min(qty, Math.max(0, Number(payload?.returned_qty ?? qty)));

            await tx.execute(
              "UPDATE borrow_items SET returned_qty = ?, return_condition = ? WHERE id = ?",
              [returnedQty, cond, itemId]
            );

            const lostQty = Math.max(0, qty - returnedQty);
            if (cond === "GOOD") {
              const nextTotal = Math.max(0, curTotal - lostQty);
              const nextAvail = Math.min(nextTotal, curAvail + returnedQty);
              await tx.execute(
                "UPDATE equipments SET total_qty = ?, available_qty = ?, updated_at = ? WHERE id = ?",
                [nextTotal, nextAvail, now, eqId]
              );
            } else if (cond === "DAMAGED") {
              const nextTotal = Math.max(0, curTotal - lostQty);
              await tx.execute(
                "UPDATE equipments SET condition = 'MAINTENANCE', total_qty = ?, updated_at = ? WHERE id = ?",
                [nextTotal, now, eqId]
              );
              await tx.execute(
                `INSERT INTO maintenance_logs (equipment_id, reported_by, issue, quantity_affected, status, reported_at)
                 VALUES (?, ?, ?, ?, 'OPEN', ?)`,
                [
                  eqId,
                  Number(user.id),
                  `Ghi nhận hỏng khi trả phiếu ${String(existing.request_code)}${
                    note ? `: ${note}` : ""
                  }`,
                  Math.max(1, returnedQty),
                  now,
                ]
              );
            } else if (cond === "LOST") {
              const nextTotal = Math.max(0, curTotal - qty);
              await tx.execute(
                "UPDATE equipments SET total_qty = ?, updated_at = ? WHERE id = ?",
                [nextTotal, now, eqId]
              );
            }
          }
        }

        await tx.execute(
          "UPDATE borrow_requests SET status = 'RETURNED', return_date = ?, return_note = ? WHERE id = ?",
          [today, note, reqId]
        );
      } else {
        throw new Error("Hành động không hợp lệ");
      }
    });

    const db = await getDb();
    const rows = await db.queryAll<Record<string, unknown>>(
      `SELECT br.*,
              COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
              COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department,
              ap.full_name as approver_name
       FROM borrow_requests br
       JOIN users u ON u.id = br.user_id
       LEFT JOIN users ap ON ap.id = br.approved_by
       WHERE br.id = ?`,
      [reqId]
    );

    const [updated] = await hydrateBorrowRequests(rows);
    return NextResponse.json({ request: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể xử lý phiếu mượn";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
