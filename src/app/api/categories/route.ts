import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const db = await getDb();
  const rows = await db.queryAll<Record<string, unknown>>(
    `SELECT c.id, c.name, c.code, c.description, c.color, COUNT(e.id) as equipment_count
     FROM categories c
     LEFT JOIN equipments e ON e.category_id = c.id
     GROUP BY c.id, c.name, c.code, c.description, c.color
     ORDER BY c.id ASC`
  );

  const categories = rows.map((r) => ({
    ...r,
    id: Number(r.id),
    equipment_count: Number(r.equipment_count),
  }));

  return NextResponse.json({ categories });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền thực hiện" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const code = String(body.code || "").trim().toUpperCase();
    const description = String(body.description || "").trim();
    const color = String(body.color || "#2563eb").trim();

    if (!name || !code) {
      return NextResponse.json({ error: "Thiếu tên hoặc mã bộ môn" }, { status: 400 });
    }

    const db = await getDb();
    const newId = await db.insertReturningId(
      "INSERT INTO categories (name, code, description, color) VALUES (?, ?, ?, ?)",
      [name, code, description, color]
    );

    const created = await db.queryOne("SELECT * FROM categories WHERE id = ?", [newId]);
    return NextResponse.json({ category: created }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE") || msg.includes("duplicate key")) {
      return NextResponse.json({ error: "Mã bộ môn đã tồn tại" }, { status: 409 });
    }
    return NextResponse.json({ error: "Không thể tạo bộ môn" }, { status: 500 });
  }
}
