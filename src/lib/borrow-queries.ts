import { getDb } from "./db";
import type { BorrowItem, BorrowRequest } from "./types";

export async function hydrateBorrowRequests(
  rows: Record<string, unknown>[]
): Promise<BorrowRequest[]> {
  if (rows.length === 0) return [];
  const db = await getDb();
  const today = new Date().toISOString().slice(0, 10);

  const ids = rows.map((r) => Number(r.id));
  const placeholders = ids.map(() => "?").join(",");
  const itemRows = await db.queryAll<BorrowItem>(
    `SELECT bi.*, e.code as equipment_code, e.name as equipment_name,
            e.unit as equipment_unit, e.type as equipment_type
     FROM borrow_items bi
     JOIN equipments e ON e.id = bi.equipment_id
     WHERE bi.request_id IN (${placeholders})
     ORDER BY bi.id ASC`,
    ids
  );

  const itemsByReq = new Map<number, BorrowItem[]>();
  for (const item of itemRows) {
    const reqId = Number(item.request_id);
    const list = itemsByReq.get(reqId) ?? [];
    list.push({
      ...item,
      id: Number(item.id),
      request_id: reqId,
      equipment_id: Number(item.equipment_id),
      quantity: Number(item.quantity),
      returned_qty: Number(item.returned_qty),
    });
    itemsByReq.set(reqId, list);
  }

  return rows.map((r) => {
    const req = r as unknown as BorrowRequest;
    const id = Number(req.id);
    const isOverdue = req.status === "APPROVED" && req.due_date < today;
    return {
      ...req,
      id,
      user_id: Number(req.user_id),
      approved_by: req.approved_by ? Number(req.approved_by) : null,
      is_overdue: isOverdue,
      items: itemsByReq.get(id) ?? [],
    };
  });
}
