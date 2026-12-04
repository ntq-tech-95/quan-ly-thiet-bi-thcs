import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  const eqStats = db
    .prepare(
      `SELECT COUNT(*) as totalEquipmentTypes,
              COALESCE(SUM(total_qty), 0) as totalUnits,
              COALESCE(SUM(available_qty), 0) as availableUnits
       FROM equipments
       WHERE condition != 'DISPOSED'`
    )
    .get() as {
    totalEquipmentTypes: number;
    totalUnits: number;
    availableUnits: number;
  };

  const pendingRow = db
    .prepare("SELECT COUNT(*) as cnt FROM borrow_requests WHERE status = 'PENDING'")
    .get() as { cnt: number };

  const activeRow = db
    .prepare("SELECT COUNT(*) as cnt FROM borrow_requests WHERE status = 'APPROVED'")
    .get() as { cnt: number };

  const overdueRow = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM borrow_requests WHERE status = 'APPROVED' AND due_date < ?"
    )
    .get(today) as { cnt: number };

  const maintRow = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM maintenance_logs WHERE status IN ('OPEN', 'IN_PROGRESS')"
    )
    .get() as { cnt: number };

  const byCategory = db
    .prepare(
      `SELECT c.id, c.name, c.code, c.color,
              COUNT(e.id) as itemCount,
              COALESCE(SUM(e.total_qty), 0) as totalQty,
              COALESCE(SUM(e.available_qty), 0) as availableQty
       FROM categories c
       LEFT JOIN equipments e ON e.category_id = c.id AND e.condition != 'DISPOSED'
       GROUP BY c.id
       ORDER BY c.id ASC`
    )
    .all();

  const userScope = canManageInventory(user.role) ? "" : "AND br.user_id = ?";
  const userParams = canManageInventory(user.role) ? [] : [user.id];

  const overdueRows = db
    .prepare(
      `SELECT br.*,
              COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
              COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department,
              ap.full_name as approver_name
       FROM borrow_requests br
       JOIN users u ON u.id = br.user_id
       LEFT JOIN users ap ON ap.id = br.approved_by
       WHERE br.status = 'APPROVED' AND br.due_date < ? ${userScope}
       ORDER BY br.due_date ASC
       LIMIT 6`
    )
    .all(today, ...userParams);

  const recentBorrowRows = db
    .prepare(
      `SELECT br.*,
              COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
              COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department,
              ap.full_name as approver_name
       FROM borrow_requests br
       JOIN users u ON u.id = br.user_id
       LEFT JOIN users ap ON ap.id = br.approved_by
       WHERE 1=1 ${userScope}
       ORDER BY br.id DESC
       LIMIT 6`
    )
    .all(...userParams);

  const recentMaintenance = db
    .prepare(
      `SELECT ml.*, e.code as equipment_code, e.name as equipment_name,
              u.full_name as reporter_name
       FROM maintenance_logs ml
       JOIN equipments e ON e.id = ml.equipment_id
       JOIN users u ON u.id = ml.reported_by
       ORDER BY ml.id DESC
       LIMIT 5`
    )
    .all();

  const totalUnits = Number(eqStats.totalUnits);
  const availableUnits = Number(eqStats.availableUnits);

  return NextResponse.json({
    summary: {
      totalEquipmentTypes: Number(eqStats.totalEquipmentTypes),
      totalUnits,
      availableUnits,
      borrowedUnits: Math.max(0, totalUnits - availableUnits),
      pendingRequests: Number(pendingRow.cnt),
      activeBorrows: Number(activeRow.cnt),
      overdueBorrows: Number(overdueRow.cnt),
      openMaintenance: Number(maintRow.cnt),
    },
    byCategory,
    overdueList: hydrateBorrowRequests(overdueRows),
    recentBorrows: hydrateBorrowRequests(recentBorrowRows),
    recentMaintenance,
  });
}
