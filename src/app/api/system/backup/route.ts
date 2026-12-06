import fs from "node:fs";
import { NextResponse } from "next/server";
import { flushSqliteWal, getDb, getDbPath, isPostgres } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền tải bản sao lưu CSDL" },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const forceJson = searchParams.get("format") === "json";
    const stamp = new Date().toISOString().slice(0, 10);

    if (isPostgres() || forceJson) {
      const db = await getDb();
      const [
        users,
        categories,
        equipments,
        borrow_requests,
        borrow_items,
        maintenance_logs,
        room_bookings,
        system_settings,
      ] = await Promise.all([
        db.queryAll("SELECT id, username, full_name, email, role, department, phone, created_at FROM users ORDER BY id ASC"),
        db.queryAll("SELECT * FROM categories ORDER BY id ASC"),
        db.queryAll("SELECT * FROM equipments ORDER BY id ASC"),
        db.queryAll("SELECT * FROM borrow_requests ORDER BY id ASC"),
        db.queryAll("SELECT * FROM borrow_items ORDER BY id ASC"),
        db.queryAll("SELECT * FROM maintenance_logs ORDER BY id ASC"),
        db.queryAll("SELECT * FROM room_bookings ORDER BY id ASC"),
        db.queryAll("SELECT * FROM system_settings ORDER BY key ASC"),
      ]);

      const payload = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          engine: isPostgres() ? "postgresql" : "sqlite",
          school: "Trường THCS Nhơn Ninh - Phân Hiệu 2",
          author: "NTQ - TECH",
          data: {
            users,
            categories,
            equipments,
            borrow_requests,
            borrow_items,
            maintenance_logs,
            room_bookings,
            system_settings,
          },
        },
        null,
        2
      );

      return new NextResponse(payload, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="saoluu-thietbi-thcs-${stamp}.json"`,
        },
      });
    }

    await flushSqliteWal();
    const dbPath = getDbPath();
    const buffer = fs.readFileSync(dbPath);

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="saoluu-thietbi-thcs-${stamp}.db"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "Không thể xuất tệp sao lưu CSDL" }, { status: 500 });
  }
}
