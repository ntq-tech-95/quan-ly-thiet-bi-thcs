import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { id } = await context.params;
  const db = getDb();
  const equipment = db
    .prepare(
      `SELECT e.*, c.name as category_name, c.color as category_color
       FROM equipments e
       JOIN categories c ON c.id = e.category_id
       WHERE e.id = ?`
    )
    .get(Number(id));

  if (!equipment) {
    return NextResponse.json({ error: "Không tìm thấy thiết bị" }, { status: 404 });
  }
  return NextResponse.json({ equipment });
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền chỉnh sửa thiết bị" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const eqId = Number(id);
    const body = await request.json();

    const db = getDb();
    const existing = db.prepare("SELECT * FROM equipments WHERE id = ?").get(eqId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy thiết bị" }, { status: 404 });
    }

    const code = String(body.code ?? existing.code).trim().toUpperCase();
    const name = String(body.name ?? existing.name).trim();
    const categoryId = Number(body.category_id ?? existing.category_id);
    const type = body.type === "CONSUMABLE" ? "CONSUMABLE" : "REUSABLE";
    const unit = String(body.unit ?? existing.unit).trim();
    const totalQty = Math.max(0, Number(body.total_qty ?? existing.total_qty));
    const availableQty = Math.min(
      totalQty,
      Math.max(0, Number(body.available_qty ?? existing.available_qty))
    );
    const location = String(body.location ?? existing.location).trim();
    const condition = ["GOOD", "MAINTENANCE", "BROKEN", "DISPOSED"].includes(body.condition)
      ? body.condition
      : String(existing.condition);
    const purchaseYear = Number(body.purchase_year ?? existing.purchase_year);
    const unitPrice = Math.max(0, Number(body.unit_price ?? existing.unit_price));
    const notes = String(body.notes ?? existing.notes).trim();

    db.prepare(
      `UPDATE equipments
       SET code = ?, name = ?, category_id = ?, type = ?, unit = ?,
           total_qty = ?, available_qty = ?, location = ?, condition = ?,
           purchase_year = ?, unit_price = ?, notes = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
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
      notes,
      eqId
    );

    const updated = db
      .prepare(
        `SELECT e.*, c.name as category_name, c.color as category_color
         FROM equipments e
         JOIN categories c ON c.id = e.category_id
         WHERE e.id = ?`
      )
      .get(eqId);

    return NextResponse.json({ equipment: updated });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json({ error: "Mã thiết bị đã tồn tại" }, { status: 409 });
    }
    return NextResponse.json({ error: "Không thể cập nhật thiết bị" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền xóa thiết bị" }, { status: 403 });
  }

  const { id } = await context.params;
  const eqId = Number(id);
  const db = getDb();

  const activeBorrow = db
    .prepare(
      `SELECT COUNT(*) as cnt
       FROM borrow_items bi
       JOIN borrow_requests br ON br.id = bi.request_id
       WHERE bi.equipment_id = ? AND br.status IN ('PENDING', 'APPROVED')`
    )
    .get(eqId) as { cnt: number };

  if (activeBorrow && Number(activeBorrow.cnt) > 0) {
    return NextResponse.json(
      { error: "Thiết bị đang có phiếu mượn chờ duyệt hoặc chưa trả, không thể xóa" },
      { status: 400 }
    );
  }

  try {
    db.prepare("DELETE FROM maintenance_logs WHERE equipment_id = ?").run(eqId);
    db.prepare("DELETE FROM borrow_items WHERE equipment_id = ?").run(eqId);
    db.prepare("DELETE FROM equipments WHERE id = ?").run(eqId);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Không thể xóa thiết bị này" }, { status: 500 });
  }
}
