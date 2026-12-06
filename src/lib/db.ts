import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./crypto";

declare global {
  var __eduequipDb: DatabaseSync | undefined;
}

export function getDbPath(): string {
  const dataDir = process.env.EDUEQUIP_DATA_DIR
    ? path.resolve(process.env.EDUEQUIP_DATA_DIR)
    : path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, "school.db");
}

function initializeSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'PRINCIPAL', 'STAFF', 'TEACHER')),
      department TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      description TEXT DEFAULT '',
      color TEXT NOT NULL DEFAULT '#2563eb'
    );

    CREATE TABLE IF NOT EXISTS equipments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      type TEXT NOT NULL DEFAULT 'REUSABLE' CHECK(type IN ('REUSABLE', 'CONSUMABLE')),
      unit TEXT NOT NULL DEFAULT 'Bộ',
      total_qty INTEGER NOT NULL DEFAULT 1,
      available_qty INTEGER NOT NULL DEFAULT 1,
      location TEXT DEFAULT '',
      condition TEXT NOT NULL DEFAULT 'GOOD' CHECK(condition IN ('GOOD', 'MAINTENANCE', 'BROKEN', 'DISPOSED')),
      purchase_year INTEGER NOT NULL DEFAULT 2025,
      unit_price INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS borrow_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_code TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id),
      class_name TEXT DEFAULT '',
      subject TEXT DEFAULT '',
      lesson_period TEXT DEFAULT '',
      purpose TEXT DEFAULT '',
      borrow_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      return_date TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'APPROVED', 'RETURNED', 'REJECTED')),
      approved_by INTEGER REFERENCES users(id),
      return_note TEXT DEFAULT '',
      borrower_name TEXT DEFAULT '',
      borrower_department TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS borrow_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL REFERENCES borrow_requests(id) ON DELETE CASCADE,
      equipment_id INTEGER NOT NULL REFERENCES equipments(id),
      quantity INTEGER NOT NULL,
      returned_qty INTEGER NOT NULL DEFAULT 0,
      return_condition TEXT CHECK(return_condition IN ('GOOD', 'DAMAGED', 'LOST', 'CONSUMED') OR return_condition IS NULL),
      note TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS maintenance_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      equipment_id INTEGER NOT NULL REFERENCES equipments(id),
      reported_by INTEGER NOT NULL REFERENCES users(id),
      issue TEXT NOT NULL,
      quantity_affected INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'IN_PROGRESS', 'FIXED', 'DISPOSED')),
      cost INTEGER NOT NULL DEFAULT 0,
      resolution_note TEXT DEFAULT '',
      reported_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Safe migration: upgrade users table CHECK constraint to include PRINCIPAL role
  const userTableMeta = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get() as { sql?: string } | undefined;
  if (userTableMeta?.sql && !userTableMeta.sql.includes("PRINCIPAL")) {
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          full_name TEXT NOT NULL,
          email TEXT DEFAULT '',
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('ADMIN', 'PRINCIPAL', 'STAFF', 'TEACHER')),
          department TEXT DEFAULT '',
          phone TEXT DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        INSERT INTO users_new (id, username, full_name, email, password_hash, role, department, phone, created_at)
        SELECT id, username, full_name, email, password_hash, role, department, phone, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  }

  // Safe migrations for existing databases
  const cols = db.prepare("PRAGMA table_info(borrow_requests)").all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has("borrower_name")) {
    db.exec("ALTER TABLE borrow_requests ADD COLUMN borrower_name TEXT DEFAULT ''");
  }
  if (!colNames.has("borrower_department")) {
    db.exec("ALTER TABLE borrow_requests ADD COLUMN borrower_department TEXT DEFAULT ''");
  }

  db.prepare(
    "INSERT OR IGNORE INTO system_settings (key, value) VALUES ('public_auto_approve', 'true')"
  ).run();
}

function seedIfEmpty(db: DatabaseSync) {
  const userCount = db.prepare("SELECT COUNT(*) as count FROM users").get() as {
    count: number;
  };
  if (userCount && Number(userCount.count) > 0) return;

  const defaultPass = hashPassword("123456");

  // Default system settings
  const insertSetting = db.prepare(
    "INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)"
  );
  insertSetting.run("school_name", "Trường THCS Nhơn Ninh - Phân Hiệu 2");
  insertSetting.run("auto_check_update", "true");
  insertSetting.run(
    "update_manifest_url",
    "https://ntq-tech-95.github.io/quan-ly-thiet-bi-thcs/version.json"
  );

  const insertUser = db.prepare(`
    INSERT INTO users (username, full_name, email, password_hash, role, department, phone)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertUser.run(
    "admin",
    "Quản trị viên hệ thống",
    "admin@thcs-nhonninh.edu.vn",
    defaultPass,
    "ADMIN",
    "Quản trị hệ thống (NTQ - TECH)",
    ""
  );
  insertUser.run(
    "thietbi",
    "Trần Thị Lan",
    "lan.tt@thcs.edu.vn",
    defaultPass,
    "STAFF",
    "Phòng Thiết bị THCS",
    "0987654321"
  );
  insertUser.run(
    "giaovien",
    "Lê Hoàng Nam",
    "nam.lh@thcs.edu.vn",
    defaultPass,
    "TEACHER",
    "Tổ Khoa học Tự nhiên (KHTN)",
    "0934567890"
  );
  insertUser.run(
    "gvtoantin",
    "Phạm Thu Hà",
    "ha.pt@thcs.edu.vn",
    defaultPass,
    "TEACHER",
    "Tổ Toán - Tin - Công nghệ",
    "0945678901"
  );

  // Danh mục chuẩn Chương trình GDPT 2018 bậc THCS (cấp 2)
  const insertCat = db.prepare(`
    INSERT INTO categories (name, code, description, color)
    VALUES (?, ?, ?, ?)
  `);
  insertCat.run("KHTN - Vật lý", "KHTN-VL", "Cơ học, quang học, điện từ THCS (lớp 6-9)", "#2563eb");
  insertCat.run("KHTN - Hóa học", "KHTN-HH", "Dụng cụ thủy tinh & hóa chất thí nghiệm lớp 8-9", "#059669");
  insertCat.run("KHTN - Sinh học", "KHTN-SH", "Kính hiển vi, tiêu bản, mô hình cơ thể người", "#16a34a");
  insertCat.run("Toán - Tin & Nghe nhìn", "TOAN-TIN", "Máy chiếu, loa, micro, bộ thước hình học", "#7c3aed");
  insertCat.run("Lịch sử - Địa lý & Công nghệ", "XH-CN", "Bản đồ treo tường, quả địa cầu, bộ lắp mạch điện", "#0891b2");
  insertCat.run("Giáo dục Thể chất & Nghệ thuật", "GDTC", "Bóng, dây nhảy, cầu đá, nhạc cụ thanh nhạc", "#ea580c");

  const insertEq = db.prepare(`
    INSERT INTO equipments (
      code, name, category_id, type, unit, total_qty, available_qty,
      location, condition, purchase_year, unit_price, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertEq.run("VL-001", "Bộ thí nghiệm quang học KHTN 9", 1, "REUSABLE", "Bộ", 12, 10, "Tủ A1 - Phòng KHTN", "GOOD", 2024, 1650000, "Gồm thấu kính hội tụ, phân kỳ, nguồn sáng, màn hứng ảnh");
  insertEq.run("VL-002", "Bộ lắp mạch điện & Ampe kế - Vôn kế KHTN 8", 1, "REUSABLE", "Bộ", 18, 16, "Tủ A2 - Phòng KHTN", "GOOD", 2024, 480000, "Dùng cho thực hành cường độ dòng điện & hiệu điện thế");
  insertEq.run("VL-003", "Lực kế lò xo 5N & bộ quả nặng KHTN 6", 1, "REUSABLE", "Bộ", 15, 14, "Tủ A2 - Phòng KHTN", "MAINTENANCE", 2023, 210000, "1 lực kế bị kẹt thanh trượt cần tra dầu");
  insertEq.run("HH-001", "Bộ ống nghiệm thủy tinh chịu nhiệt & giá gỗ", 2, "REUSABLE", "Bộ", 24, 20, "Tủ B1 - Phòng KHTN", "GOOD", 2024, 240000, "Mỗi bộ 10 ống nghiệm + kẹp gỗ + đèn cồn");
  insertEq.run("HH-002", "Dung dịch Axit HCl loãng 1M (Chai 500ml)", 2, "CONSUMABLE", "Chai", 16, 14, "Tủ Hóa chất khóa riêng", "GOOD", 2026, 75000, "Vật tư tiêu hao KHTN 8-9, có cảnh báo an toàn");
  insertEq.run("HH-003", "Giấy quỳ tím & chỉ thị pH (Hộp 100 lá)", 2, "CONSUMABLE", "Hộp", 30, 28, "Tủ B2 - Phòng KHTN", "GOOD", 2026, 35000, "Dùng nhận biết dung dịch axit - bazơ");
  insertEq.run("SH-001", "Kính hiển vi quang học 2 mắt học sinh", 3, "REUSABLE", "Chiếc", 15, 13, "Tủ C1 - Phòng KHTN", "GOOD", 2024, 3800000, "Phục vụ bài quan sát tế bào thực vật KHTN 6");
  insertEq.run("SH-002", "Mô hình cấu tạo cơ thể người tháo lắp KHTN 8", 3, "REUSABLE", "Mô hình", 4, 4, "Kệ C2 - Phòng KHTN", "GOOD", 2023, 1950000, "Có đầy đủ các cơ quan nội tạng tháo rời");
  insertEq.run("TT-001", "Máy chiếu di động Epson EB-E01", 4, "REUSABLE", "Chiếc", 6, 5, "Tủ khóa Kho trung tâm", "GOOD", 2025, 11500000, "Kèm dây HDMI, điều khiển và túi chống sốc");
  insertEq.run("TT-002", "Bộ thước kẻ, ê-ke, thước đo góc, compa gỗ", 4, "REUSABLE", "Bộ", 20, 20, "Kệ D1 - Kho trung tâm", "GOOD", 2024, 180000, "Dùng dạy Hình học các lớp 6, 7, 8, 9");
  insertEq.run("TT-003", "Loa kéo di động & 2 micro không dây", 4, "REUSABLE", "Bộ", 4, 3, "Kho trung tâm - Kệ D2", "MAINTENANCE", 2023, 3900000, "1 micro nhanh hết pin cần thay pin sạc");
  insertEq.run("XH-001", "Quả địa cầu hành chính & tự nhiên Ø30cm", 5, "REUSABLE", "Quả", 8, 8, "Kệ E1 - Kho Xã hội", "GOOD", 2024, 320000, "Phục vụ môn Địa lý lớp 6-9");
  insertEq.run("XH-002", "Bản đồ Địa lý tự nhiên Việt Nam treo tường", 5, "REUSABLE", "Tấm", 10, 10, "Giá treo E2 - Kho Xã hội", "GOOD", 2024, 190000, "Khổ lớn có thanh nẹp và móc treo");
  insertEq.run("TD-001", "Quả bóng chuyền hơi & bóng đá học sinh THCS", 6, "REUSABLE", "Quả", 24, 24, "Kho Thể dục", "GOOD", 2025, 250000, "Kiểm tra hơi định kỳ thứ Hai hằng tuần");

  const today = new Date();
  const fmt = (offsetDays: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };

  const insertReq = db.prepare(`
    INSERT INTO borrow_requests (
      request_code, user_id, class_name, subject, lesson_period, purpose,
      borrow_date, due_date, return_date, status, approved_by, return_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertItem = db.prepare(`
    INSERT INTO borrow_items (request_id, equipment_id, quantity, returned_qty, return_condition, note)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  // 1. Đang mượn (đúng hạn) - lớp 9A1
  const r1 = insertReq.run(
    "PM-2026-001", 3, "9A1", "KHTN 9 (Vật lý)", "Tiết 2-3",
    "Thực hành đo tiêu cự thấu kính hội tụ",
    fmt(0), fmt(2), null, "APPROVED", 2, ""
  );
  insertItem.run(r1.lastInsertRowid, 1, 2, 0, null, "Kiểm tra đủ thấu kính trước khi giao");
  insertItem.run(r1.lastInsertRowid, 9, 1, 0, null, "Kèm cáp HDMI");

  // 2. Quá hạn - lớp 6A2
  const r2 = insertReq.run(
    "PM-2026-002", 3, "6A2", "KHTN 6 (Sinh học)", "Tiết 4",
    "Quan sát tế bào biểu bì vảy hành bằng kính hiển vi",
    fmt(-5), fmt(-2), null, "APPROVED", 2, ""
  );
  insertItem.run(r2.lastInsertRowid, 7, 2, 0, null, "");
  insertItem.run(r2.lastInsertRowid, 4, 4, 0, null, "");

  // 3. Chờ duyệt - lớp 8A3
  const r3 = insertReq.run(
    "PM-2026-003", 3, "8A3", "KHTN 8 (Hóa học)", "Tiết 1-2",
    "Thực hành tính chất hóa học của axit và thử pH",
    fmt(1), fmt(2), null, "PENDING", null, ""
  );
  insertItem.run(r3.lastInsertRowid, 5, 2, 0, null, "Hóa chất tiêu hao");
  insertItem.run(r3.lastInsertRowid, 6, 2, 0, null, "");

  // 4. Đã trả - lớp 7A1
  const r4 = insertReq.run(
    "PM-2026-004", 4, "7A1", "Toán 7", "Tiết 3",
    "Vẽ hình tam giác và đường trung trực trên bảng",
    fmt(-7), fmt(-6), fmt(-6), "RETURNED", 2, "Trả đầy đủ, dụng cụ nguyên vẹn"
  );
  insertItem.run(r4.lastInsertRowid, 10, 2, 2, "GOOD", "");

  // Maintenance logs
  const insertMaint = db.prepare(`
    INSERT INTO maintenance_logs (
      equipment_id, reported_by, issue, quantity_affected, status, cost, resolution_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertMaint.run(
    3, 3, "Lực kế 5N số 04 bị kẹt thanh chia độ, không hồi về vạch 0",
    1, "IN_PROGRESS", 45000, "Đang vệ sinh lò xo và hiệu chỉnh lại"
  );
  insertMaint.run(
    11, 2, "Micro không dây số 1 nhanh tụt pin, cần thay pin sạc mới",
    1, "OPEN", 0, ""
  );
}

export function getDb(): DatabaseSync {
  if (!globalThis.__eduequipDb) {
    const db = new DatabaseSync(getDbPath());
    initializeSchema(db);
    seedIfEmpty(db);
    globalThis.__eduequipDb = db;
  }
  return globalThis.__eduequipDb;
}
