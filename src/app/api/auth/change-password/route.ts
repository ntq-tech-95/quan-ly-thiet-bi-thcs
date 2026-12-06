import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = await request.json();
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");

    if (!currentPassword || newPassword.length < 4) {
      return NextResponse.json(
        { error: "Vui lòng nhập mật khẩu hiện tại và mật khẩu mới (tối thiểu 4 ký tự)" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const row = await db.queryOne<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = ?",
      [user.id]
    );

    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return NextResponse.json({ error: "Mật khẩu hiện tại không đúng" }, { status: 400 });
    }

    await db.execute("UPDATE users SET password_hash = ? WHERE id = ?", [
      hashPassword(newPassword),
      user.id,
    ]);

    return NextResponse.json({ ok: true, message: "Đổi mật khẩu thành công!" });
  } catch {
    return NextResponse.json({ error: "Không thể đổi mật khẩu lúc này" }, { status: 500 });
  }
}
