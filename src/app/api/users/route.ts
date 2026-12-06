import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền xem danh sách tài khoản" }, { status: 403 });
  }

  const db = getDb();
  const users = db
    .prepare(
      `SELECT id, username, full_name, email, role, department, phone, created_at
       FROM users
       WHERE username != 'guest_teacher'
       ORDER BY id ASC`
    )
    .all();

  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Chỉ Admin mới được tạo tài khoản" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const username = String(body.username || "").trim().toLowerCase();
    const fullName = String(body.full_name || "").trim();
    const password = String(body.password || "").trim();
    const email = String(body.email || "").trim();
    const role = ["ADMIN", "PRINCIPAL", "STAFF", "TEACHER"].includes(body.role)
      ? body.role
      : "TEACHER";
    const department = String(body.department || "").trim();
    const phone = String(body.phone || "").trim();

    if (!username || !fullName || password.length < 4) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên đăng nhập, họ tên và mật khẩu (ít nhất 4 ký tự)" },
        { status: 400 }
      );
    }

    const db = getDb();
    const res = db
      .prepare(
        `INSERT INTO users (username, full_name, email, password_hash, role, department, phone)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(username, fullName, email, hashPassword(password), role, department, phone);

    const created = db
      .prepare(
        `SELECT id, username, full_name, email, role, department, phone, created_at
         FROM users WHERE id = ?`
      )
      .get(res.lastInsertRowid);

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json({ error: "Tên đăng nhập đã tồn tại" }, { status: 409 });
    }
    return NextResponse.json({ error: "Không thể tạo tài khoản" }, { status: 500 });
  }
}
