import { NextResponse } from "next/server";
import { getDb, withTransaction } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền đặt lại mật khẩu hoặc đổi vai trò" },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const targetId = Number(id);
    const body = await request.json();

    const db = await getDb();
    const existing = await db.queryOne<{
      id: number;
      role: string;
      full_name: string;
      department: string;
    }>("SELECT id, role, full_name, department FROM users WHERE id = ?", [targetId]);

    if (!existing) {
      return NextResponse.json({ error: "Tài khoản không tồn tại" }, { status: 404 });
    }

    const newPassword = String(body.newPassword || "").trim();
    const nextRole = ["ADMIN", "PRINCIPAL", "STAFF", "TEACHER"].includes(body.role)
      ? String(body.role)
      : existing.role;
    const nextDepartment =
      typeof body.department === "string" ? body.department.trim() : existing.department;

    if (targetId === Number(user.id) && nextRole !== "ADMIN") {
      return NextResponse.json(
        { error: "Không thể tự hạ quyền Admin của chính mình" },
        { status: 400 }
      );
    }

    if (newPassword) {
      if (newPassword.length < 4) {
        return NextResponse.json(
          { error: "Mật khẩu mới phải có ít nhất 4 ký tự" },
          { status: 400 }
        );
      }
      await db.execute(
        "UPDATE users SET password_hash = ?, role = ?, department = ? WHERE id = ?",
        [hashPassword(newPassword), nextRole, nextDepartment, targetId]
      );
    } else {
      await db.execute("UPDATE users SET role = ?, department = ? WHERE id = ?", [
        nextRole,
        nextDepartment,
        targetId,
      ]);
    }

    return NextResponse.json({
      ok: true,
      message: newPassword
        ? `Đã đặt lại mật khẩu & cập nhật tài khoản "${existing.full_name}" thành công!`
        : `Đã cập nhật vai trò tài khoản "${existing.full_name}" thành công!`,
    });
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật tài khoản" }, { status: 500 });
  }
}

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
  if (targetId === Number(user.id)) {
    return NextResponse.json(
      { error: "Không thể tự xóa tài khoản đang đăng nhập" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const target = await db.queryOne<{ id: number; full_name: string; department: string }>(
    "SELECT id, full_name, department FROM users WHERE id = ?",
    [targetId]
  );

  if (!target) {
    return NextResponse.json({ error: "Tài khoản không tồn tại" }, { status: 404 });
  }

  try {
    await withTransaction(async (tx) => {
      await tx.execute(
        `UPDATE borrow_requests
         SET borrower_name = CASE WHEN borrower_name IS NULL OR borrower_name = '' THEN ? ELSE borrower_name END,
             borrower_department = CASE WHEN borrower_department IS NULL OR borrower_department = '' THEN ? ELSE borrower_department END,
             user_id = ?
         WHERE user_id = ?`,
        [target.full_name, target.department || "", Number(user.id), targetId]
      );

      await tx.execute("UPDATE borrow_requests SET approved_by = NULL WHERE approved_by = ?", [
        targetId,
      ]);

      await tx.execute("UPDATE maintenance_logs SET reported_by = ? WHERE reported_by = ?", [
        Number(user.id),
        targetId,
      ]);

      await tx.execute("DELETE FROM users WHERE id = ?", [targetId]);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete user error:", err);
    return NextResponse.json({ error: "Không thể xóa tài khoản này" }, { status: 500 });
  }
}
