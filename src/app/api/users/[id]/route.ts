import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Chỉ Admin mới được xóa tài khoản" }, { status: 403 });
  }

  const { id } = await context.params;
  const targetId = Number(id);
  if (targetId === user.id) {
    return NextResponse.json(
      { error: "Không thể tự xóa tài khoản đang đăng nhập" },
      { status: 400 }
    );
  }

  const db = getDb();
  const target = db
    .prepare("SELECT id, full_name, department FROM users WHERE id = ?")
    .get(targetId) as { id: number; full_name: string; department: string } | undefined;

  if (!target) {
    return NextResponse.json({ error: "Tài khoản không tồn tại" }, { status: 404 });
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    // Preserve borrower name on any historical borrow requests before reassigning FK
    db.prepare(
      `UPDATE borrow_requests
       SET borrower_name = CASE WHEN borrower_name IS NULL OR borrower_name = '' THEN ? ELSE borrower_name END,
           borrower_department = CASE WHEN borrower_department IS NULL OR borrower_department = '' THEN ? ELSE borrower_department END,
           user_id = ?
       WHERE user_id = ?`
    ).run(target.full_name, target.department || "", user.id, targetId);

    db.prepare(
      "UPDATE borrow_requests SET approved_by = NULL WHERE approved_by = ?"
    ).run(targetId);

    db.prepare(
      "UPDATE maintenance_logs SET reported_by = ? WHERE reported_by = ?"
    ).run(user.id, targetId);

    db.prepare("DELETE FROM users WHERE id = ?").run(targetId);

    db.exec("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (err) {
    db.exec("ROLLBACK");
    console.error("Delete user error:", err);
    return NextResponse.json({ error: "Không thể xóa tài khoản này" }, { status: 500 });
  }
}
