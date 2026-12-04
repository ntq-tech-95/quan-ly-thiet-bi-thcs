import fs from "node:fs";
import { NextResponse } from "next/server";
import { getDb, getDbPath } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền tải bản sao lưu CSDL" }, { status: 403 });
  }

  try {
    const db = getDb();
    // Flush WAL into main school.db file so backup is complete and standalone
    db.exec("PRAGMA wal_checkpoint(TRUNCATE);");

    const dbPath = getDbPath();
    const buffer = fs.readFileSync(dbPath);
    const stamp = new Date().toISOString().slice(0, 10);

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
