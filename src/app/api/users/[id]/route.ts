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
    return NextResponse.json({ error: "Không thể tự xóa tài khoản đang đăng nhập" }, { status: 400 });
  }

  const db = getDb();
  const hasBorrows = db
    .prepare("SELECT COUNT(*) as cnt FROM borrow_requests WHERE user_id = ?")
    .get(targetId) as { cnt: number };
  if (hasBorrows && Number(hasBorrows.cnt) > 0) {
    return NextResponse.json(
      { error: "Tài khoản này đã có lịch sử mượn thiết bị nên không thể xóa" },
      { status: 400 }
    );
  }

  db.prepare("DELETE FROM users WHERE id = ?").run(targetId);
  return NextResponse.json({ ok: true });
}
