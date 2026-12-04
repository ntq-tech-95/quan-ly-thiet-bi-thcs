import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const categoryId = searchParams.get("categoryId") || "";
  const condition = searchParams.get("condition") || "";
  const type = searchParams.get("type") || "";
  const code = (searchParams.get("code") || "").trim();

  const where: string[] = [];
  const params: unknown[] = [];

  if (code) {
    where.push("lower(e.code) = lower(?)");
    params.push(code);
  }
  if (q) {
    where.push("(lower(e.name) LIKE lower(?) OR lower(e.code) LIKE lower(?) OR lower(e.location) LIKE lower(?))");
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (categoryId) {
    where.push("e.category_id = ?");
    params.push(Number(categoryId));
  }
  if (condition) {
    where.push("e.condition = ?");
    params.push(condition);
  }
  if (type) {
    where.push("e.type = ?");
    params.push(type);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const db = getDb();
  const equipments = db
    .prepare(
      `SELECT e.*, c.name as category_name, c.color as category_color
       FROM equipments e
       JOIN categories c ON c.id = e.category_id
       ${whereSql}
       ORDER BY e.id DESC`
    )
    .all(...params);

  return NextResponse.json({ equipments });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Chỉ Cán bộ thiết bị hoặc Ban giám hiệu mới được thêm thiết bị" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const code = String(body.code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    const categoryId = Number(body.category_id);
    const type = body.type === "CONSUMABLE" ? "CONSUMABLE" : "REUSABLE";
    const unit = String(body.unit || "Bộ").trim();
    const totalQty = Math.max(0, Number(body.total_qty ?? 1));
    const availableQty = Math.min(totalQty, Math.max(0, Number(body.available_qty ?? totalQty)));
    const location = String(body.location || "").trim();
    const condition = ["GOOD", "MAINTENANCE", "BROKEN", "DISPOSED"].includes(body.condition)
      ? body.condition
      : "GOOD";
    const purchaseYear = Number(body.purchase_year || new Date().getFullYear());
    const unitPrice = Math.max(0, Number(body.unit_price || 0));
    const notes = String(body.notes || "").trim();

    if (!code || !name || !categoryId) {
      return NextResponse.json({ error: "Vui lòng nhập đầy đủ mã, tên thiết bị và bộ môn" }, { status: 400 });
    }

    const db = getDb();
    const res = db
      .prepare(
        `INSERT INTO equipments (
          code, name, category_id, type, unit, total_qty, available_qty,
          location, condition, purchase_year, unit_price, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        name,
        categoryId,
        type,
        unit,
        totalQty,
        availableQty,
        location,
        condition,
        purchaseYear,
        unitPrice,
        notes
      );

    const created = db
      .prepare(
        `SELECT e.*, c.name as category_name, c.color as category_color
         FROM equipments e
         JOIN categories c ON c.id = e.category_id
         WHERE e.id = ?`
      )
      .get(res.lastInsertRowid);

    return NextResponse.json({ equipment: created }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json({ error: "Mã thiết bị này đã tồn tại trong kho" }, { status: 409 });
    }
    console.error("Create equipment error:", err);
    return NextResponse.json({ error: "Không thể thêm thiết bị" }, { status: 500 });
  }
}
