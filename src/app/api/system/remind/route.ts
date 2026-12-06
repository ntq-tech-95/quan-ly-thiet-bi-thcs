import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";
import { hydrateBorrowRequests } from "@/lib/borrow-queries";

async function getSetting(key: string, fallback = ""): Promise<string> {
  const db = await getDb();
  const row = await db.queryOne<{ value: string }>(
    "SELECT value FROM system_settings WHERE key = ?",
    [key]
  );
  return row ? row.value : fallback;
}

async function sendOverdueTelegramReport(forceEvenIfEmpty = false) {
  const botToken = await getSetting("telegram_bot_token", "");
  const chatId = await getSetting("telegram_chat_id", "");
  const schoolName = await getSetting("school_name", "Trường THCS Nhơn Ninh - Phân Hiệu 2");

  if (!botToken || !chatId) {
    return {
      ok: false,
      error: "Chưa cấu hình Telegram Bot Token hoặc Chat ID trong mục Cài đặt.",
    };
  }

  const db = await getDb();
  const today = new Date().toISOString().slice(0, 10);

  const overdueRows = await db.queryAll<Record<string, unknown>>(
    `SELECT br.*,
            COALESCE(NULLIF(br.borrower_name, ''), u.full_name) as user_name,
            COALESCE(NULLIF(br.borrower_department, ''), u.department) as user_department
     FROM borrow_requests br
     JOIN users u ON u.id = br.user_id
     WHERE br.status = 'APPROVED' AND br.due_date <= ?
     ORDER BY br.due_date ASC`,
    [today]
  );

  const list = await hydrateBorrowRequests(overdueRows);
  const overdueOnly = list.filter((r) => r.due_date < today);
  const dueTodayOnly = list.filter((r) => r.due_date === today);

  if (list.length === 0 && !forceEvenIfEmpty) {
    return {
      ok: true,
      sent: false,
      message: "Hôm nay không có phiếu mượn nào đến hạn hoặc quá hạn.",
    };
  }

  const lines: string[] = [
    `📢 *NHẮC TRẢ THIẾT BỊ DẠY HỌC*`,
    `🏫 ${schoolName}`,
    `📅 Ngày: ${today}`,
    "",
  ];

  if (overdueOnly.length > 0) {
    lines.push(`🔴 *QUÁ HẠN TRẢ (${overdueOnly.length} phiếu):*`);
    for (const r of overdueOnly) {
      const itemsText = r.items.map((i) => `${i.equipment_name} (×${i.quantity})`).join(", ");
      lines.push(
        `• \`${r.request_code}\` — *${r.user_name}*${r.class_name ? ` (Lớp ${r.class_name})` : ""} | Hạn: ${r.due_date}\n  ↳ ${itemsText}`
      );
    }
    lines.push("");
  }

  if (dueTodayOnly.length > 0) {
    lines.push(`🟡 *ĐẾN HẠN TRẢ HÔM NAY (${dueTodayOnly.length} phiếu):*`);
    for (const r of dueTodayOnly) {
      const itemsText = r.items.map((i) => `${i.equipment_name} (×${i.quantity})`).join(", ");
      lines.push(
        `• \`${r.request_code}\` — *${r.user_name}*${r.class_name ? ` (Lớp ${r.class_name})` : ""}\n  ↳ ${itemsText}`
      );
    }
    lines.push("");
  }

  if (list.length === 0) {
    lines.push("✅ Hiện tại không có phiếu mượn nào quá hạn hoặc đến hạn trả hôm nay.");
  }

  lines.push("_Hệ thống EduEquip THCS • NTQ - TECH_");

  const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: lines.join("\n"),
      parse_mode: "Markdown",
    }),
  });

  if (!tgRes.ok) {
    const errText = await tgRes.text();
    return {
      ok: false,
      error: `Telegram từ chối gửi tin (${tgRes.status}). Kiểm tra lại Bot Token và Chat ID. ${errText.slice(0, 120)}`,
    };
  }

  return {
    ok: true,
    sent: true,
    count: list.length,
    message: `Đã gửi thông báo Telegram thành công (${overdueOnly.length} quá hạn, ${dueTodayOnly.length} đến hạn hôm nay)!`,
  };
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json({ error: "Không có quyền gửi thông báo" }, { status: 403 });
  }

  const result = await sendOverdueTelegramReport(true);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json(result);
}

// Optional cron webhook endpoint (e.g. called daily by cron-job.org)
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get("key") || "";
  const savedKey = await getSetting("cron_remind_key", "");
  if (!savedKey || key !== savedKey) {
    return NextResponse.json({ error: "Unauthorized cron key" }, { status: 401 });
  }
  const result = await sendOverdueTelegramReport(false);
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
