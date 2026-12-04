import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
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
      { error: "Chỉ Cán bộ thiết bị hoặc Ban giám hiệu mới được duyệt / nhận trả phiếu" },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const reqId = Number(id);
    const body = await request.json();
    const action = String(body.action || "");
    const note = String(body.return_note || "").trim();

    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM borrow_requests WHERE id = ?")
      .get(reqId) as Record<string, unknown> | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy phiếu mượn" }, { status: 404 });
    }

    const items = db
      .prepare(
        `SELECT bi.*, e.name as equipment_name, e.available_qty, e.total_qty, e.type as equipment_type
         FROM borrow_items bi
         JOIN equipments e ON e.id = bi.equipment_id
         WHERE bi.request_id = ?`
      )
      .all(reqId) as Array<{
      id: number;
      equipment_id: number;
      quantity: number;
      equipment_name: string;
      available_qty: number;
      total_qty: number;
      equipment_type: string;
    }>;

    db.exec("BEGIN IMMEDIATE");
    try {
      if (action === "approve") {
        if (existing.status !== "PENDING") {
          throw new Error("Chỉ có thể duyệt phiếu đang ở trạng thái Chờ duyệt");
        }
        for (const item of items) {
          if (item.available_qty < item.quantity) {
            throw new Error(
              `Không đủ tồn kho cho "${item.equipment_name}" (còn ${item.available_qty}, cần ${item.quantity})`
            );
          }
        }
        const deduct = db.prepare(
          "UPDATE equipments SET available_qty = available_qty - ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
        );
        for (const item of items) {
          deduct.run(item.quantity, item.equipment_id);
        }
        db.prepare(
          "UPDATE borrow_requests SET status = 'APPROVED', approved_by = ? WHERE id = ?"
        ).run(user.id, reqId);
      } else if (action === "reject") {
        if (existing.status !== "PENDING") {
          throw new Error("Chỉ có thể từ chối phiếu đang Chờ duyệt");
        }
        db.prepare(
          "UPDATE borrow_requests SET status = 'REJECTED', approved_by = ?, return_note = ? WHERE id = ?"
        ).run(user.id, note || "Không được phê duyệt", reqId);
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
        const updateItem = db.prepare(
          "UPDATE borrow_items SET returned_qty = ?, return_condition = ? WHERE id = ?"
        );

        for (const item of items) {
          if (item.equipment_type === "CONSUMABLE") {
            // Consumables are used up; available_qty was already deducted on approval, now reduce total_qty too
            updateItem.run(0, "CONSUMED", item.id);
            db.prepare(
              `UPDATE equipments
               SET total_qty = MAX(0, total_qty - ?),
                   updated_at = datetime('now', 'localtime')
               WHERE id = ?`
            ).run(item.quantity, item.equipment_id);
          } else {
            const payload = returnMap.get(item.id);
            const cond =
              payload && ["GOOD", "DAMAGED", "LOST"].includes(payload.return_condition)
                ? payload.return_condition
                : "GOOD";
            const returnedQty =
              cond === "LOST"
                ? 0
                : Math.min(
                    item.quantity,
                    Math.max(0, Number(payload?.returned_qty ?? item.quantity))
                  );

            updateItem.run(returnedQty, cond, item.id);

            const lostQty = Math.max(0, item.quantity - returnedQty);
            if (cond === "GOOD") {
              db.prepare(
                `UPDATE equipments
                 SET available_qty = MIN(total_qty - ?, available_qty + ?),
                     total_qty = MAX(0, total_qty - ?),
                     updated_at = datetime('now', 'localtime')
                 WHERE id = ?`
              ).run(lostQty, returnedQty, lostQty, item.equipment_id);
            } else if (cond === "DAMAGED") {
              // Returned but damaged: put into maintenance log and do not mark available until fixed
              db.prepare(
                `UPDATE equipments
                 SET condition = 'MAINTENANCE',
                     total_qty = MAX(0, total_qty - ?),
                     updated_at = datetime('now', 'localtime')
                 WHERE id = ?`
              ).run(lostQty, item.equipment_id);
              db.prepare(
                `INSERT INTO maintenance_logs (equipment_id, reported_by, issue, quantity_affected, status)
                 VALUES (?, ?, ?, ?, 'OPEN')`
              ).run(
                item.equipment_id,
                user.id,
                `Ghi nhận hỏng khi trả phiếu ${String(existing.request_code)}${note ? `: ${note}` : ""}`,
                Math.max(1, returnedQty)
              );
            } else if (cond === "LOST") {
              db.prepare(
                `UPDATE equipments
                 SET total_qty = MAX(0, total_qty - ?),
                     updated_at = datetime('now', 'localtime')
                 WHERE id = ?`
              ).run(item.quantity, item.equipment_id);
            }
          }
        }

        db.prepare(
          "UPDATE borrow_requests SET status = 'RETURNED', return_date = ?, return_note = ? WHERE id = ?"
        ).run(today, note, reqId);
      } else {
        throw new Error("Hành động không hợp lệ");
      }

      db.exec("COMMIT");

      const rows = db
        .prepare(
          `SELECT br.*,
                  COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
                  COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department,
                  ap.full_name as approver_name
           FROM borrow_requests br
           JOIN users u ON u.id = br.user_id
           LEFT JOIN users ap ON ap.id = br.approved_by
           WHERE br.id = ?`
        )
        .all(reqId);

      const [updated] = hydrateBorrowRequests(rows);
      return NextResponse.json({ request: updated });
    } catch (innerErr) {
      db.exec("ROLLBACK");
      throw innerErr;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể xử lý phiếu mượn";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
