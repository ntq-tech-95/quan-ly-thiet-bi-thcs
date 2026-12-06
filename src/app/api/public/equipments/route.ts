import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyPassword } from "@/lib/crypto";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const borrower = (searchParams.get("borrower") || "").trim();

  const db = await getDb();

  const schoolRow = await db.queryOne<{ value: string }>(
    "SELECT value FROM system_settings WHERE key = 'school_name'"
  );

  const autoApproveRow = await db.queryOne<{ value: string }>(
    "SELECT value FROM system_settings WHERE key = 'public_auto_approve'"
  );

  const categories = await db.queryAll<Record<string, unknown>>(
    "SELECT id, name, code, color FROM categories ORDER BY id ASC"
  );

  const eqRows = await db.queryAll<Record<string, unknown>>(
    `SELECT e.id, e.code, e.name, e.category_id, c.name as category_name, c.color as category_color,
            e.type, e.unit, e.total_qty, e.available_qty, e.location, e.condition, e.notes
     FROM equipments e
     JOIN categories c ON c.id = e.category_id
     WHERE e.condition NOT IN ('BROKEN', 'DISPOSED')
     ORDER BY c.id ASC, e.name ASC`
  );

  let myRequests: unknown[] = [];
  if (borrower) {
    const rows = await db.queryAll<Record<string, unknown>>(
      `SELECT br.*,
              COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
              COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department
       FROM borrow_requests br
       JOIN users u ON u.id = br.user_id
       WHERE lower(COALESCE(NULLIF(br.borrower_name, ''), u.full_name)) LIKE lower(?)
       ORDER BY br.id DESC
       LIMIT 20`,
      [`%${borrower}%`]
    );
    myRequests = await hydrateBorrowRequests(rows);
  }

  const demoRows = await db.queryAll<{ username: string; password_hash: string }>(
    "SELECT username, password_hash FROM users WHERE username IN ('admin', 'thietbi', 'giaovien')"
  );
  const demoUsernames = demoRows
    .filter((r) => verifyPassword("123456", r.password_hash))
    .map((r) => r.username);

  // Build standardized teacher name suggestions (admin roster + users + past borrows + room bookings)
  const rosterRow = await db.queryOne<{ value: string }>(
    "SELECT value FROM system_settings WHERE key = 'teacher_directory'"
  );
  const rosterNames = (rosterRow?.value || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const [userNames, borrowNames, roomNames] = await Promise.all([
    db.queryAll<{ name: string }>(
      "SELECT full_name as name FROM users WHERE username != 'guest_teacher' AND role != 'ADMIN'"
    ),
    db.queryAll<{ name: string }>(
      "SELECT DISTINCT borrower_name as name FROM borrow_requests WHERE borrower_name IS NOT NULL AND borrower_name != ''"
    ),
    db.queryAll<{ name: string }>(
      "SELECT DISTINCT teacher_name as name FROM room_bookings WHERE teacher_name IS NOT NULL AND teacher_name != ''"
    ),
  ]);

  const suggestionSet = new Set<string>([
    ...rosterNames,
    ...userNames.map((r) => String(r.name || "").trim()),
    ...borrowNames.map((r) => String(r.name || "").trim()),
    ...roomNames.map((r) => String(r.name || "").trim()),
  ]);
  suggestionSet.delete("");
  const teacherSuggestions = Array.from(suggestionSet).sort((a, b) =>
    a.localeCompare(b, "vi")
  );

  return NextResponse.json({
    schoolName: schoolRow?.value || "Trường THCS Nhơn Ninh - Phân Hiệu 2",
    publicAutoApprove: (autoApproveRow?.value || "true") === "true",
    demoUsernames,
    teacherSuggestions,
    categories: categories.map((c) => ({ ...c, id: Number(c.id) })),
    equipments: eqRows.map((e) => ({
      ...e,
      id: Number(e.id),
      category_id: Number(e.category_id),
      total_qty: Number(e.total_qty),
      available_qty: Number(e.available_qty),
    })),
    myRequests,
  });
}
