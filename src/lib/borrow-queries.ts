import { getDb } from "./db";
import type { BorrowItem, BorrowRequest } from "./types";

export function hydrateBorrowRequests(rows: Record<string, unknown>[]): BorrowRequest[] {
  if (rows.length === 0) return [];
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  const ids = rows.map((r) => Number(r.id));
  const placeholders = ids.map(() => "?").join(",");
  const itemRows = db
    .prepare(
      `SELECT bi.*, e.code as equipment_code, e.name as equipment_name,
              e.unit as equipment_unit, e.type as equipment_type
       FROM borrow_items bi
       JOIN equipments e ON e.id = bi.equipment_id
       WHERE bi.request_id IN (${placeholders})
       ORDER BY bi.id ASC`
    )
    .all(...ids) as unknown as BorrowItem[];

  const itemsByReq = new Map<number, BorrowItem[]>();
  for (const item of itemRows) {
    const list = itemsByReq.get(item.request_id) ?? [];
    list.push(item);
    itemsByReq.set(item.request_id, list);
  }

  return rows.map((r) => {
    const req = r as unknown as BorrowRequest;
    const isOverdue = req.status === "APPROVED" && req.due_date < today;
    return {
      ...req,
      is_overdue: isOverdue,
      items: itemsByReq.get(req.id) ?? [],
    };
  });
}
