import { NextResponse } from "next/server";
import { getDb, nowTimestamp, withTransaction } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "";
  const q = (searchParams.get("q") || "").trim();
  const today = new Date().toISOString().slice(0, 10);

  const where: string[] = [];
  const params: unknown[] = [];

  if (!canManageInventory(user.role)) {
    where.push("br.user_id = ?");
    params.push(user.id);
  }

  if (status === "OVERDUE") {
    where.push("br.status = 'APPROVED' AND br.due_date < ?");
    params.push(today);
  } else if (status) {
    where.push("br.status = ?");
    params.push(status);
  }

  if (q) {
    where.push(
      "(lower(br.request_code) LIKE lower(?) OR lower(COALESCE(NULLIF(br.borrower_name, ''), u.full_name)) LIKE lower(?) OR lower(br.class_name) LIKE lower(?) OR lower(br.subject) LIKE lower(?))"
    );
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const db = await getDb();
  const rows = await db.queryAll<Record<string, unknown>>(
    `SELECT br.*,
            COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
            COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department,
            ap.full_name as approver_name
     FROM borrow_requests br
     JOIN users u ON u.id = br.user_id
     LEFT JOIN users ap ON ap.id = br.approved_by
     ${whereSql}
     ORDER BY br.id DESC`,
    params
  );

  const requests = await hydrateBorrowRequests(rows);
  return NextResponse.json({ requests });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = await request.json();
    const className = String(body.class_name || "").trim();
    const subject = String(body.subject || "").trim();
    const lessonPeriod = String(body.lesson_period || "").trim();
    const purpose = String(body.purpose || "").trim();
    const borrowDate = String(body.borrow_date || new Date().toISOString().slice(0, 10));
    const dueDate = String(body.due_date || borrowDate);
    const targetUserId =
      canManageInventory(user.role) && body.user_id ? Number(body.user_id) : Number(user.id);
    const autoApprove = canManageInventory(user.role) && Boolean(body.auto_approve);
    const items = Array.isArray(body.items) ? body.items : [];

    if (items.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất 1 thiết bị để mượn" },
        { status: 400 }
      );
    }

    if (dueDate < borrowDate) {
      return NextResponse.json(
        { error: "Hạn trả phải lớn hơn hoặc bằng ngày mượn" },
        { status: 400 }
      );
    }

    const merged = new Map<number, { quantity: number; note: string }>();
    for (const raw of items) {
      const eqId = Number(raw.equipment_id);
      const qty = Math.max(1, Number(raw.quantity || 1));
      const note = String(raw.note || "").trim();
      if (!eqId) continue;
      const existing = merged.get(eqId);
      if (existing) {
        existing.quantity += qty;
      } else {
        merged.set(eqId, { quantity: qty, note });
      }
    }

    if (merged.size === 0) {
      return NextResponse.json({ error: "Danh sách thiết bị không hợp lệ" }, { status: 400 });
    }

    const now = nowTimestamp();
    const reqId = await withTransaction(async (tx) => {
      for (const [eqId, info] of merged.entries()) {
        const eq = await tx.queryOne<{
          id: number;
          name: string;
          available_qty: number;
          condition: string;
        }>("SELECT id, name, available_qty, condition FROM equipments WHERE id = ?", [eqId]);
        if (!eq) {
          throw new Error("Thiết bị không tồn tại trong kho");
        }
        if (eq.condition === "BROKEN" || eq.condition === "DISPOSED") {
          throw new Error(`Thiết bị "${eq.name}" hiện đang hỏng hoặc đã thanh lý`);
        }
        if (Number(eq.available_qty) < info.quantity) {
          throw new Error(
            `Thiết bị "${eq.name}" chỉ còn ${eq.available_qty} sẵn sàng (yêu cầu ${info.quantity})`
          );
        }
      }

      const year = new Date().getFullYear();
      const countRow = await tx.queryOne<{ cnt: string | number }>(
        "SELECT COUNT(*) as cnt FROM borrow_requests"
      );
      const seq = String(Number(countRow?.cnt || 0) + 1).padStart(3, "0");
      const requestCode = `PM-${year}-${seq}-${Date.now().toString().slice(-2)}`;

      const status = autoApprove ? "APPROVED" : "PENDING";
      const approvedBy = autoApprove ? Number(user.id) : null;

      const insertedId = await tx.insertReturningId(
        `INSERT INTO borrow_requests (
          request_code, user_id, class_name, subject, lesson_period, purpose,
          borrow_date, due_date, status, approved_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          requestCode,
          targetUserId,
          className,
          subject,
          lessonPeriod,
          purpose,
          borrowDate,
          dueDate,
          status,
          approvedBy,
          now,
        ]
      );

      for (const [eqId, info] of merged.entries()) {
        await tx.execute(
          "INSERT INTO borrow_items (request_id, equipment_id, quantity, note) VALUES (?, ?, ?, ?)",
          [insertedId, eqId, info.quantity, info.note]
        );
        if (autoApprove) {
          await tx.execute(
            "UPDATE equipments SET available_qty = available_qty - ?, updated_at = ? WHERE id = ?",
            [info.quantity, now, eqId]
          );
        }
      }

      return insertedId;
    });

    const db = await getDb();
    const rows = await db.queryAll<Record<string, unknown>>(
      `SELECT br.*,
              COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
              COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department,
              ap.full_name as approver_name
       FROM borrow_requests br
       JOIN users u ON u.id = br.user_id
       LEFT JOIN users ap ON ap.id = br.approved_by
       WHERE br.id = ?`,
      [reqId]
    );

    const [created] = await hydrateBorrowRequests(rows);
    return NextResponse.json({ request: created }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể tạo phiếu mượn";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
