import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const db = await getDb();
  const today = new Date().toISOString().slice(0, 10);

  const eqStats = await db.queryOne<{
    totalequipmenttypes?: string | number;
    totalEquipmentTypes?: string | number;
    totalunits?: string | number;
    totalUnits?: string | number;
    availableunits?: string | number;
    availableUnits?: string | number;
  }>(
    `SELECT COUNT(*) as total_types,
            COALESCE(SUM(total_qty), 0) as total_units,
            COALESCE(SUM(available_qty), 0) as available_units
     FROM equipments
     WHERE condition != 'DISPOSED'`
  );

  const statsRow = eqStats as Record<string, string | number> | undefined;
  const totalEquipmentTypes = Number(statsRow?.total_types ?? 0);
  const totalUnits = Number(statsRow?.total_units ?? 0);
  const availableUnits = Number(statsRow?.available_units ?? 0);

  const pendingRow = await db.queryOne<{ cnt: string | number }>(
    "SELECT COUNT(*) as cnt FROM borrow_requests WHERE status = 'PENDING'"
  );
  const activeRow = await db.queryOne<{ cnt: string | number }>(
    "SELECT COUNT(*) as cnt FROM borrow_requests WHERE status = 'APPROVED'"
  );
  const overdueRow = await db.queryOne<{ cnt: string | number }>(
    "SELECT COUNT(*) as cnt FROM borrow_requests WHERE status = 'APPROVED' AND due_date < ?",
    [today]
  );
  const maintRow = await db.queryOne<{ cnt: string | number }>(
    "SELECT COUNT(*) as cnt FROM maintenance_logs WHERE status IN ('OPEN', 'IN_PROGRESS')"
  );

  const catRows = await db.queryAll<Record<string, unknown>>(
    `SELECT c.id, c.name, c.code, c.color,
            COUNT(e.id) as item_count,
            COALESCE(SUM(e.total_qty), 0) as total_qty,
            COALESCE(SUM(e.available_qty), 0) as available_qty
     FROM categories c
     LEFT JOIN equipments e ON e.category_id = c.id AND e.condition != 'DISPOSED'
     GROUP BY c.id, c.name, c.code, c.color
     ORDER BY c.id ASC`
  );

  const byCategory = catRows.map((c) => ({
    id: Number(c.id),
    name: String(c.name),
    code: String(c.code),
    color: String(c.color),
    itemCount: Number(c.item_count ?? 0),
    totalQty: Number(c.total_qty ?? 0),
    availableQty: Number(c.available_qty ?? 0),
  }));

  const userScope = canManageInventory(user.role) ? "" : "AND br.user_id = ?";
  const userParams = canManageInventory(user.role) ? [] : [Number(user.id)];

  const overdueRows = await db.queryAll<Record<string, unknown>>(
    `SELECT br.*,
            COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
            COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department,
            ap.full_name as approver_name
     FROM borrow_requests br
     JOIN users u ON u.id = br.user_id
     LEFT JOIN users ap ON ap.id = br.approved_by
     WHERE br.status = 'APPROVED' AND br.due_date < ? ${userScope}
     ORDER BY br.due_date ASC
     LIMIT 6`,
    [today, ...userParams]
  );

  const recentBorrowRows = await db.queryAll<Record<string, unknown>>(
    `SELECT br.*,
            COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
            COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department,
            ap.full_name as approver_name
     FROM borrow_requests br
     JOIN users u ON u.id = br.user_id
     LEFT JOIN users ap ON ap.id = br.approved_by
     WHERE 1=1 ${userScope}
     ORDER BY br.id DESC
     LIMIT 6`,
    userParams
  );

  const maintRows = await db.queryAll<Record<string, unknown>>(
    `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
            u.full_name as reporter_name
     FROM maintenance_logs ml
     JOIN equipments e ON e.id = ml.equipment_id
     JOIN users u ON u.id = ml.reported_by
     ORDER BY ml.id DESC
     LIMIT 5`
  );

  return NextResponse.json({
    summary: {
      totalEquipmentTypes,
      totalUnits,
      availableUnits,
      borrowedUnits: Math.max(0, totalUnits - availableUnits),
      pendingRequests: Number(pendingRow?.cnt ?? 0),
      activeBorrows: Number(activeRow?.cnt ?? 0),
      overdueBorrows: Number(overdueRow?.cnt ?? 0),
      openMaintenance: Number(maintRow?.cnt ?? 0),
    },
    byCategory,
    overdueList: await hydrateBorrowRequests(overdueRows),
    recentBorrows: await hydrateBorrowRequests(recentBorrowRows),
    recentMaintenance: maintRows.map((r) => ({
      ...r,
      id: Number(r.id),
      equipment_id: Number(r.equipment_id),
      reported_by: Number(r.reported_by),
      quantity_affected: Number(r.quantity_affected),
      cost: Number(r.cost),
    })),
  });
}
