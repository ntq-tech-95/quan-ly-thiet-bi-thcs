import { NextResponse } from "next/server";
import { getDb, isPostgres, withTransaction } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Chỉ Admin mới có quyền khôi phục CSDL" },
      { status: 403 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const password = String(formData.get("password") || "");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Vui lòng chọn tệp sao lưu .json" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const row = await db.queryOne<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = ?",
      [Number(user.id)]
    );
    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json(
        { error: "Mật khẩu xác nhận Admin không đúng" },
        { status: 400 }
      );
    }

    const rawText = await file.text();
    const parsed = JSON.parse(rawText) as {
      data?: {
        categories?: Array<Record<string, unknown>>;
        equipments?: Array<Record<string, unknown>>;
        borrow_requests?: Array<Record<string, unknown>>;
        borrow_items?: Array<Record<string, unknown>>;
        maintenance_logs?: Array<Record<string, unknown>>;
        room_bookings?: Array<Record<string, unknown>>;
        system_settings?: Array<Record<string, unknown>>;
      };
    };

    if (!parsed || !parsed.data || !Array.isArray(parsed.data.categories)) {
      return NextResponse.json(
        { error: "Tệp JSON không đúng định dạng sao lưu của EduEquip THCS" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const adminId = Number(user.id);

    await withTransaction(async (tx) => {
      await tx.execute("DELETE FROM borrow_items");
      await tx.execute("DELETE FROM borrow_requests");
      await tx.execute("DELETE FROM maintenance_logs");
      await tx.execute("DELETE FROM equipments");
      await tx.execute("DELETE FROM categories");
      await tx.execute("DELETE FROM room_bookings");

      const catIdMap = new Map<number, number>();
      for (const c of data.categories || []) {
        const newId = await tx.insertReturningId(
          "INSERT INTO categories (name, code, description, color) VALUES (?, ?, ?, ?)",
          [
            String(c.name || ""),
            String(c.code || `BM-${Date.now()}`),
            String(c.description || ""),
            String(c.color || "#2563eb"),
          ]
        );
        catIdMap.set(Number(c.id), newId);
      }

      const eqIdMap = new Map<number, number>();
      for (const e of data.equipments || []) {
        const mappedCat = catIdMap.get(Number(e.category_id));
        if (!mappedCat) continue;
        const newId = await tx.insertReturningId(
          `INSERT INTO equipments (
            code, name, category_id, type, unit, total_qty, available_qty,
            location, condition, purchase_year, unit_price, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(e.code || ""),
            String(e.name || ""),
            mappedCat,
            e.type === "CONSUMABLE" ? "CONSUMABLE" : "REUSABLE",
            String(e.unit || "Bộ"),
            Number(e.total_qty ?? 0),
            Number(e.available_qty ?? 0),
            String(e.location || ""),
            String(e.condition || "GOOD"),
            Number(e.purchase_year || 2025),
            Number(e.unit_price || 0),
            String(e.notes || ""),
            String(e.created_at || ""),
            String(e.updated_at || ""),
          ]
        );
        eqIdMap.set(Number(e.id), newId);
      }

      const reqIdMap = new Map<number, number>();
      for (const r of data.borrow_requests || []) {
        const newId = await tx.insertReturningId(
          `INSERT INTO borrow_requests (
            request_code, user_id, class_name, subject, lesson_period, purpose,
            borrow_date, due_date, return_date, status, approved_by, return_note,
            borrower_name, borrower_department, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(r.request_code || `PM-RESTORE-${Date.now()}`),
            adminId,
            String(r.class_name || ""),
            String(r.subject || ""),
            String(r.lesson_period || ""),
            String(r.purpose || ""),
            String(r.borrow_date || ""),
            String(r.due_date || ""),
            r.return_date ? String(r.return_date) : null,
            String(r.status || "RETURNED"),
            r.approved_by ? adminId : null,
            String(r.return_note || ""),
            String(r.borrower_name || ""),
            String(r.borrower_department || ""),
            String(r.created_at || ""),
          ]
        );
        reqIdMap.set(Number(r.id), newId);
      }

      for (const it of data.borrow_items || []) {
        const mappedReq = reqIdMap.get(Number(it.request_id));
        const mappedEq = eqIdMap.get(Number(it.equipment_id));
        if (!mappedReq || !mappedEq) continue;
        await tx.execute(
          `INSERT INTO borrow_items (request_id, equipment_id, quantity, returned_qty, return_condition, note)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            mappedReq,
            mappedEq,
            Number(it.quantity || 1),
            Number(it.returned_qty || 0),
            it.return_condition ? String(it.return_condition) : null,
            String(it.note || ""),
          ]
        );
      }

      for (const m of data.maintenance_logs || []) {
        const mappedEq = eqIdMap.get(Number(m.equipment_id));
        if (!mappedEq) continue;
        await tx.execute(
          `INSERT INTO maintenance_logs (
            equipment_id, reported_by, issue, quantity_affected, status, cost, resolution_note, reported_at, resolved_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            mappedEq,
            adminId,
            String(m.issue || ""),
            Number(m.quantity_affected || 1),
            String(m.status || "OPEN"),
            Number(m.cost || 0),
            String(m.resolution_note || ""),
            String(m.reported_at || ""),
            m.resolved_at ? String(m.resolved_at) : null,
          ]
        );
      }

      for (const b of data.room_bookings || []) {
        await tx.execute(
          `INSERT INTO room_bookings (
            room_name, teacher_name, class_name, subject, booking_date, session, lesson_period, purpose, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(b.room_name || ""),
            String(b.teacher_name || ""),
            String(b.class_name || ""),
            String(b.subject || ""),
            String(b.booking_date || ""),
            b.session === "CHIEU" ? "CHIEU" : "SANG",
            String(b.lesson_period || ""),
            String(b.purpose || ""),
            String(b.status || "BOOKED"),
            String(b.created_at || ""),
          ]
        );
      }

      for (const s of data.system_settings || []) {
        if (!s.key) continue;
        await tx.execute(
          "INSERT INTO system_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
          [String(s.key), String(s.value ?? "")]
        );
      }
    });

    return NextResponse.json({
      ok: true,
      engine: isPostgres() ? "postgresql" : "sqlite",
      message: `Khôi phục thành công ${(data.equipments || []).length} thiết bị, ${(data.borrow_requests || []).length} phiếu mượn và ${(data.room_bookings || []).length} lịch phòng thực hành!`,
    });
  } catch (err) {
    console.error("Restore error:", err);
    return NextResponse.json(
      { error: "Không thể khôi phục từ tệp sao lưu này. Hãy kiểm tra tệp .json hợp lệ." },
      { status: 400 }
    );
  }
}
