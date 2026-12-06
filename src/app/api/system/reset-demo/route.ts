import { NextResponse } from "next/server";
import { getDb, withTransaction } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Chỉ Admin mới được phép xóa dữ liệu mẫu" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const password = String(body.password || "");
    const keepCategories = body.keepCategories !== false;

    const db = await getDb();
    const row = await db.queryOne<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = ?",
      [Number(user.id)]
    );

    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json(
        { error: "Mật khẩu xác nhận không đúng" },
        { status: 400 }
      );
    }

    await withTransaction(async (tx) => {
      await tx.execute("DELETE FROM borrow_items");
      await tx.execute("DELETE FROM borrow_requests");
      await tx.execute("DELETE FROM maintenance_logs");
      await tx.execute("DELETE FROM equipments");
      await tx.execute("DELETE FROM room_bookings");
      if (!keepCategories) {
        await tx.execute("DELETE FROM categories");
      }
      await tx.execute(
        "DELETE FROM users WHERE username IN ('admin', 'thietbi', 'giaovien', 'gvtoantin') AND id != ?",
        [Number(user.id)]
      );
    });

    return NextResponse.json({
      ok: true,
      message:
        "Đã xóa sạch toàn bộ thiết bị mẫu, phiếu mượn mẫu, nhật ký bảo trì và tài khoản test. Kho đã sẵn sàng nhập dữ liệu thật của trường!",
    });
  } catch {
    return NextResponse.json(
      { error: "Không thể xóa dữ liệu mẫu" },
      { status: 500 }
    );
  }
}
