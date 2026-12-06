import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Chỉ Ban Giám hiệu (Admin) mới được phép xóa dữ liệu mẫu" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const password = String(body.password || "");
    const keepCategories = body.keepCategories !== false;

    const db = getDb();
    const row = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(user.id) as { password_hash: string } | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json(
        { error: "Mật khẩu xác nhận không đúng" },
        { status: 400 }
      );
    }

    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec("DELETE FROM borrow_items;");
      db.exec("DELETE FROM borrow_requests;");
      db.exec("DELETE FROM maintenance_logs;");
      db.exec("DELETE FROM equipments;");
      if (!keepCategories) {
        db.exec("DELETE FROM categories;");
      }
      // Also remove default demo accounts except the currently signed-in admin
      db.prepare(
        "DELETE FROM users WHERE username IN ('admin', 'thietbi', 'giaovien', 'gvtoantin') AND id != ?"
      ).run(user.id);
      db.exec("COMMIT");
    } catch (innerErr) {
      db.exec("ROLLBACK");
      throw innerErr;
    }

    return NextResponse.json({
      ok: true,
      message:
        "Đã xóa sạch toàn bộ thiết bị mẫu, phiếu mượn mẫu và nhật ký bảo trì. Kho đã sẵn sàng nhập dữ liệu thật của trường!",
    });
  } catch {
    return NextResponse.json(
      { error: "Không thể xóa dữ liệu mẫu" },
      { status: 500 }
    );
  }
}
