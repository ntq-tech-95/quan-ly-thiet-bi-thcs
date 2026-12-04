import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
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
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT br.*,
              COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
              COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department,
              ap.full_name as approver_name
       FROM borrow_requests br
       JOIN users u ON u.id = br.user_id
       LEFT JOIN users ap ON ap.id = br.approved_by
       ${whereSql}
       ORDER BY br.id DESC`
    )
    .all(...params);

  const requests = hydrateBorrowRequests(rows);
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
      canManageInventory(user.role) && body.user_id ? Number(body.user_id) : user.id;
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

    const db = getDb();

    // Validate stock and merge duplicate equipment IDs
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

    db.exec("BEGIN IMMEDIATE");
    try {
      for (const [eqId, info] of merged.entries()) {
        const eq = db
          .prepare("SELECT id, name, available_qty, condition FROM equipments WHERE id = ?")
          .get(eqId) as
          | { id: number; name: string; available_qty: number; condition: string }
          | undefined;
        if (!eq) {
          throw new Error("Thiết bị không tồn tại trong kho");
        }
        if (eq.condition === "BROKEN" || eq.condition === "DISPOSED") {
          throw new Error(`Thiết bị "${eq.name}" hiện đang hỏng hoặc đã thanh lý`);
        }
        if (eq.available_qty < info.quantity) {
          throw new Error(
            `Thiết bị "${eq.name}" chỉ còn ${eq.available_qty} sẵn sàng (yêu cầu ${info.quantity})`
          );
        }
      }

      const year = new Date().getFullYear();
      const countRow = db
        .prepare("SELECT COUNT(*) as cnt FROM borrow_requests")
        .get() as { cnt: number };
      const seq = String(Number(countRow.cnt) + 1).padStart(3, "0");
      const requestCode = `PM-${year}-${seq}-${Date.now().toString().slice(-2)}`;

      const status = autoApprove ? "APPROVED" : "PENDING";
      const approvedBy = autoApprove ? user.id : null;

      const reqRes = db
        .prepare(
          `INSERT INTO borrow_requests (
            request_code, user_id, class_name, subject, lesson_period, purpose,
            borrow_date, due_date, status, approved_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          requestCode,
          targetUserId,
          className,
          subject,
          lessonPeriod,
          purpose,
          borrowDate,
          dueDate,
          status,
          approvedBy
        );

      const reqId = Number(reqRes.lastInsertRowid);
      const insertItem = db.prepare(
        "INSERT INTO borrow_items (request_id, equipment_id, quantity, note) VALUES (?, ?, ?, ?)"
      );
      const deductQty = db.prepare(
        "UPDATE equipments SET available_qty = available_qty - ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
      );

      for (const [eqId, info] of merged.entries()) {
        insertItem.run(reqId, eqId, info.quantity, info.note);
        if (autoApprove) {
          deductQty.run(info.quantity, eqId);
        }
      }

      db.exec("COMMIT");

      const rows = db
        .prepare(
          `SELECT br.*, u.full_name as user_name, u.department as user_department,
                  ap.full_name as approver_name
           FROM borrow_requests br
           JOIN users u ON u.id = br.user_id
           LEFT JOIN users ap ON ap.id = br.approved_by
           WHERE br.id = ?`
        )
        .all(reqId);

      const [created] = hydrateBorrowRequests(rows);
      return NextResponse.json({ request: created }, { status: 201 });
    } catch (innerErr) {
      db.exec("ROLLBACK");
      throw innerErr;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể tạo phiếu mượn";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
