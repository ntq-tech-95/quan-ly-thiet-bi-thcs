import { NextResponse } from "next/server";
import { getDb, nowTimestamp, withTransaction } from "@/lib/db";
import { hashPassword } from "@/lib/crypto";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

async function getOrCreateGuestUserId(): Promise<number> {
  const db = await getDb();
  const existing = await db.queryOne<{ id: number }>(
    "SELECT id FROM users WHERE username = 'guest_teacher'"
  );
  if (existing) return Number(existing.id);

  return db.insertReturningId(
    `INSERT INTO users (username, full_name, email, password_hash, role, department, phone, created_at)
     VALUES ('guest_teacher', 'Giáo viên (Mượn nhanh)', '', ?, 'TEACHER', 'Mượn trực tiếp', '', ?)`,
    [hashPassword(`guest-${Date.now()}`), nowTimestamp()]
  );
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

    const db = await getDb();
    const autoApproveRow = await db.queryOne<{ value: string }>(
      "SELECT value FROM system_settings WHERE key = 'public_auto_approve'"
    );
    const autoApprove = (autoApproveRow?.value || "true") === "true";

    const guestUserId = await getOrCreateGuestUserId();
    const now = nowTimestamp();

    const reqId = await withTransaction(async (tx) => {
      for (const [eqId, qty] of merged.entries()) {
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
        if (Number(eq.available_qty) < qty) {
          throw new Error(
            `Thiết bị "${eq.name}" chỉ còn ${eq.available_qty} sẵn sàng (bạn chọn ${qty})`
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

      const insertedId = await tx.insertReturningId(
        `INSERT INTO borrow_requests (
          request_code, user_id, class_name, subject, lesson_period, purpose,
          borrow_date, due_date, status, approved_by, borrower_name, borrower_department, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
        [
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
          borrowerDept || "Giáo viên (Mượn nhanh)",
          now,
        ]
      );

      for (const [eqId, qty] of merged.entries()) {
        await tx.execute(
          "INSERT INTO borrow_items (request_id, equipment_id, quantity, note) VALUES (?, ?, ?, '')",
          [insertedId, eqId, qty]
        );
        if (autoApprove) {
          await tx.execute(
            "UPDATE equipments SET available_qty = available_qty - ?, updated_at = ? WHERE id = ?",
            [qty, now, eqId]
          );
        }
      }

      return insertedId;
    });

    const rows = await db.queryAll<Record<string, unknown>>(
      `SELECT br.*,
              COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
              COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department
       FROM borrow_requests br
       JOIN users u ON u.id = br.user_id
       WHERE br.id = ?`,
      [reqId]
    );

    const [created] = await hydrateBorrowRequests(rows);
    return NextResponse.json({ request: created, autoApproved: autoApprove }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Không thể tạo phiếu mượn";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
