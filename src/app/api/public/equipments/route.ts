import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const borrower = (searchParams.get("borrower") || "").trim();

  const db = getDb();

  const schoolRow = db
    .prepare("SELECT value FROM system_settings WHERE key = 'school_name'")
    .get() as { value: string } | undefined;

  const autoApproveRow = db
    .prepare("SELECT value FROM system_settings WHERE key = 'public_auto_approve'")
    .get() as { value: string } | undefined;

  const categories = db
    .prepare("SELECT id, name, code, color FROM categories ORDER BY id ASC")
    .all();

  const equipments = db
    .prepare(
      `SELECT e.id, e.code, e.name, e.category_id, c.name as category_name, c.color as category_color,
              e.type, e.unit, e.total_qty, e.available_qty, e.location, e.condition, e.notes
       FROM equipments e
       JOIN categories c ON c.id = e.category_id
       WHERE e.condition NOT IN ('BROKEN', 'DISPOSED')
       ORDER BY c.id ASC, e.name ASC`
    )
    .all();

  let myRequests: unknown[] = [];
  if (borrower) {
    const rows = db
      .prepare(
        `SELECT br.*,
                COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
                COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department
         FROM borrow_requests br
         JOIN users u ON u.id = br.user_id
         WHERE lower(COALESCE(NULLIF(br.borrower_name, ''), u.full_name)) LIKE lower(?)
         ORDER BY br.id DESC
         LIMIT 20`
      )
      .all(`%${borrower}%`);
    myRequests = hydrateBorrowRequests(rows);
  }

  const demoRows = db
    .prepare(
      "SELECT username FROM users WHERE username IN ('admin', 'thietbi', 'giaovien')"
    )
    .all() as Array<{ username: string }>;

  return NextResponse.json({
    schoolName: schoolRow?.value || "Trường THCS Nhơn Ninh - Phân Hiệu 2",
    publicAutoApprove: (autoApproveRow?.value || "true") === "true",
    demoUsernames: demoRows.map((r) => r.username),
    categories,
    equipments,
    myRequests,
  });
}
