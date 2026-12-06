import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền cập nhật lịch phòng" }, { status: 403 });
  }

  const { id } = await context.params;
  const bookingId = Number(id);
  const body = await request.json();
  const status = ["BOOKED", "COMPLETED", "CANCELLED"].includes(body.status)
    ? String(body.status)
    : "COMPLETED";

  const db = await getDb();
  await db.execute("UPDATE room_bookings SET status = ? WHERE id = ?", [status, bookingId]);
  const updated = await db.queryOne("SELECT * FROM room_bookings WHERE id = ?", [bookingId]);
  return NextResponse.json({ booking: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền xóa lịch phòng" }, { status: 403 });
  }

  const { id } = await context.params;
  const db = await getDb();
  await db.execute("DELETE FROM room_bookings WHERE id = ?", [Number(id)]);
  return NextResponse.json({ ok: true });
}
