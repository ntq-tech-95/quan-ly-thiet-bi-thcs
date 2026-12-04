import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/crypto";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

function getOrCreateGuestUserId(): number {
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM users WHERE username = 'guest_teacher'")
    .get() as { id: number } | undefined;
  if (existing) return Number(existing.id);

  const res = db
    .prepare(
      `INSERT INTO users (username, full_name, email, password_hash, role, department, phone)
       VALUES ('guest_teacher', 'Giáo viên (Mượn nhanh)', '', ?, 'TEACHER', 'Mượn trực tiếp', '')`
    )
    .run(hashPassword(`guest-${Date.now()}`));
  return Number(res.lastInsertRowid);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const borrowerName = String(body.borrower_name || "").trim();
    const borrowerDept = String(body.borrower_department || "").trim();
    const className = String(body.class_name || "").trim();
    const subject = String(body.subject || "").trim();
    const lessonPeriod = String(body.lesson_period || "").trim();
    const purpose = String(body.purpose || "").trim();

    const today = new Date().toISOString().slice(0, 10);
    const borrowDate = String(body.borrow_date || today);
    const dueDate = String(body.due_date || borrowDate);
    const items = Array.isArray(body.items) ? body.items : [];

    if (!borrowerName || borrowerName.length < 2) {
      return NextResponse.json(
        { error: "Vui lòng nhập họ và tên giáo viên mượn" },
        { status: 400 }
      );
    }

    if (items.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất 1 thiết bị cần mượn" },
        { status: 400 }
      );
    }

    if (dueDate < borrowDate) {
      return NextResponse.json(
        { error: "Hạn trả phải lớn hơn hoặc bằng ngày mượn" },
        { status: 400 }
      );
    }

    const merged = new Map<number, number>();
    for (const raw of items) {
      const eqId = Number(raw.equipment_id);
      const qty = Math.max(1, Number(raw.quantity || 1));
      if (!eqId) continue;
      merged.set(eqId, (merged.get(eqId) || 0) + qty);
    }

    if (merged.size === 0) {
      return NextResponse.json({ error: "Danh sách thiết bị không hợp lệ" }, { status: 400 });
    }

    const db = getDb();
    const autoApproveRow = db
      .prepare("SELECT value FROM system_settings WHERE key = 'public_auto_approve'")
      .get() as { value: string } | undefined;
    const autoApprove = (autoApproveRow?.value || "true") === "true";

    const guestUserId = getOrCreateGuestUserId();

    db.exec("BEGIN IMMEDIATE");
    try {
      for (const [eqId, qty] of merged.entries()) {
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
        if (eq.available_qty < qty) {
          throw new Error(
            `Thiết bị "${eq.name}" chỉ còn ${eq.available_qty} sẵn sàng (bạn chọn ${qty})`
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

      const reqRes = db
        .prepare(
          `INSERT INTO borrow_requests (
            request_code, user_id, class_name, subject, lesson_period, purpose,
            borrow_date, due_date, status, approved_by, borrower_name, borrower_department
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
        )
        .run(
          requestCode,
          guestUserId,
          className,
          subject,
          lessonPeriod,
          purpose || "Mượn trực tiếp không cần đăng nhập",
          borrowDate,
          dueDate,
          status,
          borrowerName,
          borrowerDept || "Giáo viên (Mượn nhanh)"
        );

      const reqId = Number(reqRes.lastInsertRowid);
      const insertItem = db.prepare(
        "INSERT INTO borrow_items (request_id, equipment_id, quantity, note) VALUES (?, ?, ?, '')"
      );
      const deductQty = db.prepare(
        "UPDATE equipments SET available_qty = available_qty - ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
      );

      for (const [eqId, qty] of merged.entries()) {
        insertItem.run(reqId, eqId, qty);
        if (autoApprove) {
          deductQty.run(qty, eqId);
        }
      }

      db.exec("COMMIT");

      const rows = db
        .prepare(
          `SELECT br.*,
                  COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
                  COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department
           FROM borrow_requests br
           JOIN users u ON u.id = br.user_id
           WHERE br.id = ?`
        )
        .all(reqId);

      const [created] = hydrateBorrowRequests(rows);
      return NextResponse.json({ request: created, autoApproved: autoApprove }, { status: 201 });
    } catch (innerErr) {
      db.exec("ROLLBACK");
      throw innerErr;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể tạo phiếu mượn";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
