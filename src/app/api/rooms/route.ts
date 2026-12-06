import { NextResponse } from "next/server";
import { getDb, nowTimestamp } from "@/lib/db";

export const DEFAULT_ROOMS = [
  "Phòng Thực hành KHTN (Lý - Hóa - Sinh)",
  "Phòng Tin học",
  "Phòng Nghe nhìn / Đa năng",
  "Sân tập / Kho Thể chất",
];

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const date = (searchParams.get("date") || "").trim();
  const room = (searchParams.get("room") || "").trim();

  const where: string[] = [];
  const params: unknown[] = [];

  if (date) {
    where.push("booking_date = ?");
    params.push(date);
  }
  if (room) {
    where.push("room_name = ?");
    params.push(room);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const db = await getDb();
  const rows = await db.queryAll<Record<string, unknown>>(
    `SELECT * FROM room_bookings
     ${whereSql}
     ORDER BY booking_date DESC, session ASC, id DESC
     LIMIT 100`,
    params
  );

  const bookings = rows.map((r) => ({ ...r, id: Number(r.id) }));
  return NextResponse.json({ bookings, rooms: DEFAULT_ROOMS });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const roomName = String(body.room_name || "").trim();
    const teacherName = String(body.teacher_name || "").trim();
    const className = String(body.class_name || "").trim();
    const subject = String(body.subject || "").trim();
    const bookingDate = String(body.booking_date || new Date().toISOString().slice(0, 10));
    const session = body.session === "CHIEU" ? "CHIEU" : "SANG";
    const lessonPeriod = String(body.lesson_period || "").trim();
    const purpose = String(body.purpose || "").trim();

    if (!roomName || teacherName.length < 2 || !lessonPeriod) {
      return NextResponse.json(
        { error: "Vui lòng chọn phòng, nhập họ tên giáo viên và tiết dạy" },
        { status: 400 }
      );
    }

    const db = await getDb();
    // Conflict check: same room + date + session + exact period
    const conflict = await db.queryOne<{ teacher_name: string; class_name: string }>(
      `SELECT teacher_name, class_name FROM room_bookings
       WHERE room_name = ? AND booking_date = ? AND session = ?
         AND lower(lesson_period) = lower(?) AND status = 'BOOKED'`,
      [roomName, bookingDate, session, lessonPeriod]
    );

    if (conflict) {
      return NextResponse.json(
        {
          error: `Trùng lịch! "${roomName}" ngày ${bookingDate} (${
            session === "SANG" ? "Buổi Sáng" : "Buổi Chiều"
          }, ${lessonPeriod}) đã được GV ${conflict.teacher_name}${
            conflict.class_name ? ` (Lớp ${conflict.class_name})` : ""
          } đăng ký.`,
        },
        { status: 409 }
      );
    }

    const newId = await db.insertReturningId(
      `INSERT INTO room_bookings (
        room_name, teacher_name, class_name, subject, booking_date, session, lesson_period, purpose, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'BOOKED', ?)`,
      [
        roomName,
        teacherName,
        className,
        subject,
        bookingDate,
        session,
        lessonPeriod,
        purpose,
        nowTimestamp(),
      ]
    );

    const created = await db.queryOne("SELECT * FROM room_bookings WHERE id = ?", [newId]);
    return NextResponse.json({ booking: created }, { status: 201 });
  } catch (err) {
    console.error("Create room booking error:", err);
    return NextResponse.json({ error: "Không thể đặt lịch phòng thực hành" }, { status: 500 });
  }
}
