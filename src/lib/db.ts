import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import type { DatabaseSync } from "node:sqlite";
import { Pool, type PoolClient } from "pg";
import { hashPassword } from "./crypto";

export interface DbClient {
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T | undefined>;
  execute(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  insertReturningId(sql: string, params?: unknown[]): Promise<number>;
}

declare global {
  var __eduequipSqlite: DatabaseSync | undefined;
  var __eduequipPgPool: Pool | undefined;
  var __eduequipInitPromise: Promise<void> | undefined;
}

export function isPostgres(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function nowTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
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

function toPgSql(sql: string): string {
  let idx = 0;
  let inSingle = false;
  let out = "";
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      inSingle = !inSingle;
      out += ch;
    } else if (ch === "?" && !inSingle) {
      idx++;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function wrapSqlite(db: DatabaseSync): DbClient {
  return {
    async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      return db.prepare(sql).all(...params) as unknown as T[];
    },
    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      return db.prepare(sql).get(...params) as unknown as T | undefined;
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const res = db.prepare(sql).run(...params);
      return { changes: Number(res.changes) };
    },
    async insertReturningId(sql: string, params: unknown[] = []): Promise<number> {
      const res = db.prepare(sql).run(...params);
      return Number(res.lastInsertRowid);
    },
  };
}

function wrapPg(runner: Pool | PoolClient): DbClient {
  return {
    async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await runner.query(toPgSql(sql), params);
      return res.rows as T[];
    },
    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const res = await runner.query(toPgSql(sql), params);
      return (res.rows[0] as T | undefined) ?? undefined;
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const res = await runner.query(toPgSql(sql), params);
      return { changes: res.rowCount ?? 0 };
    },
    async insertReturningId(sql: string, params: unknown[] = []): Promise<number> {
      const clean = sql.trim().replace(/;$/, "");
      const pgSql = toPgSql(
        /returning\s+id/i.test(clean) ? clean : `${clean} RETURNING id`
      );
      const res = await runner.query(pgSql, params);
      return Number(res.rows[0]?.id ?? 0);
    },
  };
}

function getSqliteInstance(): DatabaseSync {
  if (!globalThis.__eduequipSqlite) {
    const req = createRequire(import.meta.url);
    const mod = req("node:sqlite") as { DatabaseSync: new (loc: string) => DatabaseSync };
    globalThis.__eduequipSqlite = new mod.DatabaseSync(getDbPath());
  }
  return globalThis.__eduequipSqlite;
}

function getPgPool(): Pool {
  if (!globalThis.__eduequipPgPool) {
    const connStr = process.env.DATABASE_URL!.trim();
    const isLocal =
      connStr.includes("localhost") || connStr.includes("127.0.0.1");
    globalThis.__eduequipPgPool = new Pool({
      connectionString: connStr,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: process.env.VERCEL ? 5 : 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }
  return globalThis.__eduequipPgPool;
}

function initSqliteSchema(db: DatabaseSync) {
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

    CREATE TABLE IF NOT EXISTS room_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_name TEXT NOT NULL,
      teacher_name TEXT NOT NULL,
      class_name TEXT DEFAULT '',
      subject TEXT DEFAULT '',
      booking_date TEXT NOT NULL,
      session TEXT NOT NULL DEFAULT 'SANG' CHECK(session IN ('SANG', 'CHIEU')),
      lesson_period TEXT NOT NULL,
      purpose TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'BOOKED' CHECK(status IN ('BOOKED', 'COMPLETED', 'CANCELLED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS inventory_audits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      school_year TEXT NOT NULL,
      equipment_id INTEGER NOT NULL REFERENCES equipments(id) ON DELETE CASCADE,
      expected_qty INTEGER NOT NULL DEFAULT 0,
      actual_qty INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'MATCH' CHECK(status IN ('MATCH', 'MISSING', 'DAMAGED')),
      note TEXT DEFAULT '',
      audited_by TEXT DEFAULT '',
      audited_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(school_year, equipment_id)
    );
  `);

  // Safe migration for older SQLite DBs missing PRINCIPAL role or borrower_name columns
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
      db.exec("ROLLBACK");
      throw err;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  }

  const cols = db.prepare("PRAGMA table_info(borrow_requests)").all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has("borrower_name")) {
    db.exec("ALTER TABLE borrow_requests ADD COLUMN borrower_name TEXT DEFAULT ''");
  }
  if (!colNames.has("borrower_department")) {
    db.exec("ALTER TABLE borrow_requests ADD COLUMN borrower_department TEXT DEFAULT ''");
  }
}

async function initPgSchema(pool: Pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'PRINCIPAL', 'STAFF', 'TEACHER')),
      department TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#2563eb'
    );

    CREATE TABLE IF NOT EXISTS equipments (
      id SERIAL PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      type TEXT NOT NULL DEFAULT 'REUSABLE' CHECK(type IN ('REUSABLE', 'CONSUMABLE')),
      unit TEXT NOT NULL DEFAULT 'Bộ',
      total_qty INTEGER NOT NULL DEFAULT 1,
      available_qty INTEGER NOT NULL DEFAULT 1,
      location TEXT NOT NULL DEFAULT '',
      condition TEXT NOT NULL DEFAULT 'GOOD' CHECK(condition IN ('GOOD', 'MAINTENANCE', 'BROKEN', 'DISPOSED')),
      purchase_year INTEGER NOT NULL DEFAULT 2025,
      unit_price INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS borrow_requests (
      id SERIAL PRIMARY KEY,
      request_code TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id),
      class_name TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      lesson_period TEXT NOT NULL DEFAULT '',
      purpose TEXT NOT NULL DEFAULT '',
      borrow_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      return_date TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'APPROVED', 'RETURNED', 'REJECTED')),
      approved_by INTEGER REFERENCES users(id),
      return_note TEXT NOT NULL DEFAULT '',
      borrower_name TEXT NOT NULL DEFAULT '',
      borrower_department TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS borrow_items (
      id SERIAL PRIMARY KEY,
      request_id INTEGER NOT NULL REFERENCES borrow_requests(id) ON DELETE CASCADE,
      equipment_id INTEGER NOT NULL REFERENCES equipments(id),
      quantity INTEGER NOT NULL,
      returned_qty INTEGER NOT NULL DEFAULT 0,
      return_condition TEXT CHECK(return_condition IN ('GOOD', 'DAMAGED', 'LOST', 'CONSUMED') OR return_condition IS NULL),
      note TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS maintenance_logs (
      id SERIAL PRIMARY KEY,
      equipment_id INTEGER NOT NULL REFERENCES equipments(id),
      reported_by INTEGER NOT NULL REFERENCES users(id),
      issue TEXT NOT NULL,
      quantity_affected INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'IN_PROGRESS', 'FIXED', 'DISPOSED')),
      cost INTEGER NOT NULL DEFAULT 0,
      resolution_note TEXT NOT NULL DEFAULT '',
      reported_at TEXT NOT NULL DEFAULT '',
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS room_bookings (
      id SERIAL PRIMARY KEY,
      room_name TEXT NOT NULL,
      teacher_name TEXT NOT NULL,
      class_name TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      booking_date TEXT NOT NULL,
      session TEXT NOT NULL DEFAULT 'SANG' CHECK(session IN ('SANG', 'CHIEU')),
      lesson_period TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'BOOKED' CHECK(status IN ('BOOKED', 'COMPLETED', 'CANCELLED')),
      created_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS inventory_audits (
      id SERIAL PRIMARY KEY,
      school_year TEXT NOT NULL,
      equipment_id INTEGER NOT NULL REFERENCES equipments(id) ON DELETE CASCADE,
      expected_qty INTEGER NOT NULL DEFAULT 0,
      actual_qty INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'MATCH' CHECK(status IN ('MATCH', 'MISSING', 'DAMAGED')),
      note TEXT NOT NULL DEFAULT '',
      audited_by TEXT NOT NULL DEFAULT '',
      audited_at TEXT NOT NULL DEFAULT '',
      UNIQUE(school_year, equipment_id)
    );
  `);
}

async function seedIfEmpty(client: DbClient) {
  const countRow = await client.queryOne<{ count: string | number }>(
    "SELECT COUNT(*) as count FROM users"
  );
  if (countRow && Number(countRow.count) > 0) return;

  const now = nowTimestamp();
  const defaultPass = hashPassword("123456");

  const defaultSettings: Array<[string, string]> = [
    ["school_name", "Trường THCS Nhơn Ninh - Phân Hiệu 2"],
    ["auto_check_update", "true"],
    ["public_auto_approve", "true"],
    ["update_manifest_url", "https://ntq-tech-95.github.io/quan-ly-thiet-bi-thcs/version.json"],
  ];
  for (const [k, v] of defaultSettings) {
    await client.execute(
      "INSERT INTO system_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING",
      [k, v]
    );
  }

  const adminId = await client.insertReturningId(
    `INSERT INTO users (username, full_name, email, password_hash, role, department, phone, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "admin",
      "Quản trị viên hệ thống",
      "admin@thcs-nhonninh.edu.vn",
      defaultPass,
      "ADMIN",
      "Quản trị hệ thống (NTQ - TECH)",
      "",
      now,
    ]
  );

  const staffId = await client.insertReturningId(
    `INSERT INTO users (username, full_name, email, password_hash, role, department, phone, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "thietbi",
      "Trần Thị Lan",
      "lan.tt@thcs.edu.vn",
      defaultPass,
      "STAFF",
      "Phòng Thiết bị THCS",
      "0987654321",
      now,
    ]
  );

  const teacher1Id = await client.insertReturningId(
    `INSERT INTO users (username, full_name, email, password_hash, role, department, phone, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "giaovien",
      "Lê Hoàng Nam",
      "nam.lh@thcs.edu.vn",
      defaultPass,
      "TEACHER",
      "Tổ Khoa học Tự nhiên (KHTN)",
      "0934567890",
      now,
    ]
  );

  const teacher2Id = await client.insertReturningId(
    `INSERT INTO users (username, full_name, email, password_hash, role, department, phone, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "gvtoantin",
      "Phạm Thu Hà",
      "ha.pt@thcs.edu.vn",
      defaultPass,
      "TEACHER",
      "Tổ Toán - Tin - Công nghệ",
      "0945678901",
      now,
    ]
  );

  const catSeed: Array<[string, string, string, string]> = [
    ["KHTN - Vật lý", "KHTN-VL", "Cơ học, quang học, điện từ THCS (lớp 6-9)", "#2563eb"],
    ["KHTN - Hóa học", "KHTN-HH", "Dụng cụ thủy tinh & hóa chất thí nghiệm lớp 8-9", "#059669"],
    ["KHTN - Sinh học", "KHTN-SH", "Kính hiển vi, tiêu bản, mô hình cơ thể người", "#16a34a"],
    ["Toán - Tin & Nghe nhìn", "TOAN-TIN", "Máy chiếu, loa, micro, bộ thước hình học", "#7c3aed"],
    ["Lịch sử - Địa lý & Công nghệ", "XH-CN", "Bản đồ treo tường, quả địa cầu, bộ lắp mạch điện", "#0891b2"],
    ["Giáo dục Thể chất & Nghệ thuật", "GDTC", "Bóng, dây nhảy, cầu đá, nhạc cụ thanh nhạc", "#ea580c"],
  ];

  const catIds: number[] = [];
  for (const c of catSeed) {
    const cid = await client.insertReturningId(
      "INSERT INTO categories (name, code, description, color) VALUES (?, ?, ?, ?)",
      c
    );
    catIds.push(cid);
  }

  const eqSeed: Array<unknown[]> = [
    ["VL-001", "Bộ thí nghiệm quang học KHTN 9", catIds[0], "REUSABLE", "Bộ", 12, 10, "Tủ A1 - Phòng KHTN", "GOOD", 2024, 1650000, "Gồm thấu kính hội tụ, phân kỳ, nguồn sáng, màn hứng ảnh"],
    ["VL-002", "Bộ lắp mạch điện & Ampe kế - Vôn kế KHTN 8", catIds[0], "REUSABLE", "Bộ", 18, 16, "Tủ A2 - Phòng KHTN", "GOOD", 2024, 480000, "Dùng cho thực hành cường độ dòng điện & hiệu điện thế"],
    ["VL-003", "Lực kế lò xo 5N & bộ quả nặng KHTN 6", catIds[0], "REUSABLE", "Bộ", 15, 14, "Tủ A2 - Phòng KHTN", "MAINTENANCE", 2023, 210000, "1 lực kế bị kẹt thanh trượt cần tra dầu"],
    ["HH-001", "Bộ ống nghiệm thủy tinh chịu nhiệt & giá gỗ", catIds[1], "REUSABLE", "Bộ", 24, 20, "Tủ B1 - Phòng KHTN", "GOOD", 2024, 240000, "Mỗi bộ 10 ống nghiệm + kẹp gỗ + đèn cồn"],
    ["HH-002", "Dung dịch Axit HCl loãng 1M (Chai 500ml)", catIds[1], "CONSUMABLE", "Chai", 16, 14, "Tủ Hóa chất khóa riêng", "GOOD", 2026, 75000, "Vật tư tiêu hao KHTN 8-9, có cảnh báo an toàn"],
    ["HH-003", "Giấy quỳ tím & chỉ thị pH (Hộp 100 lá)", catIds[1], "CONSUMABLE", "Hộp", 30, 28, "Tủ B2 - Phòng KHTN", "GOOD", 2026, 35000, "Dùng nhận biết dung dịch axit - bazơ"],
    ["SH-001", "Kính hiển vi quang học 2 mắt học sinh", catIds[2], "REUSABLE", "Chiếc", 15, 13, "Tủ C1 - Phòng KHTN", "GOOD", 2024, 3800000, "Phục vụ bài quan sát tế bào thực vật KHTN 6"],
    ["SH-002", "Mô hình cấu tạo cơ thể người tháo lắp KHTN 8", catIds[2], "REUSABLE", "Mô hình", 4, 4, "Kệ C2 - Phòng KHTN", "GOOD", 2023, 1950000, "Có đầy đủ các cơ quan nội tạng tháo rời"],
    ["TT-001", "Máy chiếu di động Epson EB-E01", catIds[3], "REUSABLE", "Chiếc", 6, 5, "Tủ khóa Kho trung tâm", "GOOD", 2025, 11500000, "Kèm dây HDMI, điều khiển và túi chống sốc"],
    ["TT-002", "Bộ thước kẻ, ê-ke, thước đo góc, compa gỗ", catIds[3], "REUSABLE", "Bộ", 20, 20, "Kệ D1 - Kho trung tâm", "GOOD", 2024, 180000, "Dùng dạy Hình học các lớp 6, 7, 8, 9"],
    ["TT-003", "Loa kéo di động & 2 micro không dây", catIds[3], "REUSABLE", "Bộ", 4, 3, "Kho trung tâm - Kệ D2", "MAINTENANCE", 2023, 3900000, "1 micro nhanh hết pin cần thay pin sạc"],
    ["XH-001", "Quả địa cầu hành chính & tự nhiên Ø30cm", catIds[4], "REUSABLE", "Quả", 8, 8, "Kệ E1 - Kho Xã hội", "GOOD", 2024, 320000, "Phục vụ môn Địa lý lớp 6-9"],
    ["XH-002", "Bản đồ Địa lý tự nhiên Việt Nam treo tường", catIds[4], "REUSABLE", "Tấm", 10, 10, "Giá treo E2 - Kho Xã hội", "GOOD", 2024, 190000, "Khổ lớn có thanh nẹp và móc treo"],
    ["TD-001", "Quả bóng chuyền hơi & bóng đá học sinh THCS", catIds[5], "REUSABLE", "Quả", 24, 24, "Kho Thể dục", "GOOD", 2025, 250000, "Kiểm tra hơi định kỳ thứ Hai hằng tuần"],
  ];

  const eqIds: number[] = [];
  for (const e of eqSeed) {
    const eid = await client.insertReturningId(
      `INSERT INTO equipments (
        code, name, category_id, type, unit, total_qty, available_qty,
        location, condition, purchase_year, unit_price, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...e, now, now]
    );
    eqIds.push(eid);
  }

  const today = new Date();
  const fmt = (offsetDays: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };

  const r1 = await client.insertReturningId(
    `INSERT INTO borrow_requests (
      request_code, user_id, class_name, subject, lesson_period, purpose,
      borrow_date, due_date, return_date, status, approved_by, return_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "PM-2026-001",
      teacher1Id,
      "9A1",
      "KHTN 9 (Vật lý)",
      "Tiết 2-3",
      "Thực hành đo tiêu cự thấu kính hội tụ",
      fmt(0),
      fmt(2),
      null,
      "APPROVED",
      staffId,
      "",
      now,
    ]
  );
  await client.execute(
    "INSERT INTO borrow_items (request_id, equipment_id, quantity, returned_qty, return_condition, note) VALUES (?, ?, ?, ?, ?, ?)",
    [r1, eqIds[0], 2, 0, null, "Kiểm tra đủ thấu kính trước khi giao"]
  );
  await client.execute(
    "INSERT INTO borrow_items (request_id, equipment_id, quantity, returned_qty, return_condition, note) VALUES (?, ?, ?, ?, ?, ?)",
    [r1, eqIds[8], 1, 0, null, "Kèm cáp HDMI"]
  );

  const r2 = await client.insertReturningId(
    `INSERT INTO borrow_requests (
      request_code, user_id, class_name, subject, lesson_period, purpose,
      borrow_date, due_date, return_date, status, approved_by, return_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "PM-2026-002",
      teacher1Id,
      "6A2",
      "KHTN 6 (Sinh học)",
      "Tiết 4",
      "Quan sát tế bào biểu bì vảy hành bằng kính hiển vi",
      fmt(-5),
      fmt(-2),
      null,
      "APPROVED",
      staffId,
      "",
      now,
    ]
  );
  await client.execute(
    "INSERT INTO borrow_items (request_id, equipment_id, quantity, returned_qty, return_condition, note) VALUES (?, ?, ?, ?, ?, ?)",
    [r2, eqIds[6], 2, 0, null, ""]
  );
  await client.execute(
    "INSERT INTO borrow_items (request_id, equipment_id, quantity, returned_qty, return_condition, note) VALUES (?, ?, ?, ?, ?, ?)",
    [r2, eqIds[3], 4, 0, null, ""]
  );

  const r3 = await client.insertReturningId(
    `INSERT INTO borrow_requests (
      request_code, user_id, class_name, subject, lesson_period, purpose,
      borrow_date, due_date, return_date, status, approved_by, return_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "PM-2026-003",
      teacher1Id,
      "8A3",
      "KHTN 8 (Hóa học)",
      "Tiết 1-2",
      "Thực hành tính chất hóa học của axit và thử pH",
      fmt(1),
      fmt(2),
      null,
      "PENDING",
      null,
      "",
      now,
    ]
  );
  await client.execute(
    "INSERT INTO borrow_items (request_id, equipment_id, quantity, returned_qty, return_condition, note) VALUES (?, ?, ?, ?, ?, ?)",
    [r3, eqIds[4], 2, 0, null, "Hóa chất tiêu hao"]
  );
  await client.execute(
    "INSERT INTO borrow_items (request_id, equipment_id, quantity, returned_qty, return_condition, note) VALUES (?, ?, ?, ?, ?, ?)",
    [r3, eqIds[5], 2, 0, null, ""]
  );

  const r4 = await client.insertReturningId(
    `INSERT INTO borrow_requests (
      request_code, user_id, class_name, subject, lesson_period, purpose,
      borrow_date, due_date, return_date, status, approved_by, return_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      "PM-2026-004",
      teacher2Id,
      "7A1",
      "Toán 7",
      "Tiết 3",
      "Vẽ hình tam giác và đường trung trực trên bảng",
      fmt(-7),
      fmt(-6),
      fmt(-6),
      "RETURNED",
      staffId,
      "Trả đầy đủ, dụng cụ nguyên vẹn",
      now,
    ]
  );
  await client.execute(
    "INSERT INTO borrow_items (request_id, equipment_id, quantity, returned_qty, return_condition, note) VALUES (?, ?, ?, ?, ?, ?)",
    [r4, eqIds[9], 2, 2, "GOOD", ""]
  );

  await client.execute(
    `INSERT INTO maintenance_logs (
      equipment_id, reported_by, issue, quantity_affected, status, cost, resolution_note, reported_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      eqIds[2],
      teacher1Id,
      "Lực kế 5N số 04 bị kẹt thanh chia độ, không hồi về vạch 0",
      1,
      "IN_PROGRESS",
      45000,
      "Đang vệ sinh lò xo và hiệu chỉnh lại",
      now,
    ]
  );
  await client.execute(
    `INSERT INTO maintenance_logs (
      equipment_id, reported_by, issue, quantity_affected, status, cost, resolution_note, reported_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      eqIds[10],
      staffId || adminId,
      "Micro không dây số 1 nhanh tụt pin, cần thay pin sạc mới",
      1,
      "OPEN",
      0,
      "",
      now,
    ]
  );
}

async function ensureInitialized(): Promise<void> {
  if (!globalThis.__eduequipInitPromise) {
    globalThis.__eduequipInitPromise = (async () => {
      if (isPostgres()) {
        const pool = getPgPool();
        await initPgSchema(pool);
        await seedIfEmpty(wrapPg(pool));
      } else {
        const sqlite = getSqliteInstance();
        initSqliteSchema(sqlite);
        await seedIfEmpty(wrapSqlite(sqlite));
      }
    })().catch((err) => {
      globalThis.__eduequipInitPromise = undefined;
      throw err;
    });
  }
  await globalThis.__eduequipInitPromise;
}

export async function getDb(): Promise<DbClient> {
  await ensureInitialized();
  if (isPostgres()) {
    return wrapPg(getPgPool());
  }
  return wrapSqlite(getSqliteInstance());
}

export async function withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
  await ensureInitialized();
  if (isPostgres()) {
    const client = await getPgPool().connect();
    try {
      await client.query("BEGIN");
      const result = await fn(wrapPg(client));
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } else {
    const sqlite = getSqliteInstance();
    sqlite.exec("BEGIN IMMEDIATE");
    try {
      const result = await fn(wrapSqlite(sqlite));
      sqlite.exec("COMMIT");
      return result;
    } catch (err) {
      sqlite.exec("ROLLBACK");
      throw err;
    }
  }
}

export async function flushSqliteWal(): Promise<void> {
  if (!isPostgres()) {
    await ensureInitialized();
    getSqliteInstance().exec("PRAGMA wal_checkpoint(TRUNCATE);");
  }
}
