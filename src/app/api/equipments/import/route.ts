import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getDb } from "@/lib/db";
import { canManageInventory, getCurrentUser } from "@/lib/auth";

function normalizeKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function pickField(row: Record<string, unknown>, aliases: string[]): string {
  for (const [k, v] of Object.entries(row)) {
    const nk = normalizeKey(k);
    if (aliases.includes(nk) && v !== undefined && v !== null) {
      return String(v).trim();
    }
  }
  return "";
}

function parseCondition(raw: string): "GOOD" | "MAINTENANCE" | "BROKEN" | "DISPOSED" {
  const n = normalizeKey(raw);
  if (n.includes("baotri") || n.includes("maintenance") || n.includes("sua")) return "MAINTENANCE";
  if (n.includes("hong") || n.includes("broken")) return "BROKEN";
  if (n.includes("thanhly") || n.includes("disposed")) return "DISPOSED";
  return "GOOD";
}

function parseType(raw: string): "REUSABLE" | "CONSUMABLE" {
  const n = normalizeKey(raw);
  if (n.includes("tieuhao") || n.includes("consumable") || n.includes("hoachat")) {
    return "CONSUMABLE";
  }
  return "REUSABLE";
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!canManageInventory(user.role)) {
    return NextResponse.json(
      { error: "Chỉ Cán bộ thiết bị hoặc Ban giám hiệu mới được nhập Excel" },
      { status: 403 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Vui lòng chọn tệp Excel (.xlsx, .xls) hoặc .csv" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(Buffer.from(arrayBuffer), { type: "buffer" });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      return NextResponse.json({ error: "Tệp Excel không có dữ liệu" }, { status: 400 });
    }

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      workbook.Sheets[firstSheet],
      { defval: "" }
    );

    if (rows.length === 0) {
      return NextResponse.json({ error: "Không tìm thấy dòng thiết bị nào trong tệp" }, { status: 400 });
    }

    const db = getDb();
    const categories = db.prepare("SELECT id, name, code FROM categories").all() as Array<{
      id: number;
      name: string;
      code: string;
    }>;

    const findOrCreateCategory = (rawCat: string): number => {
      const label = rawCat.trim() || "Thiết bị dùng chung";
      const norm = normalizeKey(label);
      const found = categories.find(
        (c) => normalizeKey(c.name) === norm || normalizeKey(c.code) === norm
      );
      if (found) return found.id;

      const shortCode =
        (norm.slice(0, 5).toUpperCase() || "BM") + "-" + String(categories.length + 1);
      const res = db
        .prepare("INSERT INTO categories (name, code, description, color) VALUES (?, ?, '', '#2563eb')")
        .run(label, shortCode);
      const id = Number(res.lastInsertRowid);
      categories.push({ id, name: label, code: shortCode });
      return id;
    };

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const errors: string[] = [];

    db.exec("BEGIN IMMEDIATE");
    try {
      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const lineNo = idx + 2;

        const name = pickField(r, ["tenthietbi", "ten", "name", "thietbi", "tenvattu"]);
        let code = pickField(r, ["mathietbi", "matb", "ma", "code"]).toUpperCase();

        if (!name) {
          skipped++;
          continue;
        }
        if (!code) {
          code = `TB-${Date.now().toString().slice(-4)}-${lineNo}`;
        }

        const catRaw = pickField(r, ["bomon", "danhmuc", "monhoc", "category", "nhom"]);
        const categoryId = findOrCreateCategory(catRaw);
        const type = parseType(pickField(r, ["loai", "phanloai", "type"]));
        const unit = pickField(r, ["dvt", "donvitinh", "donvi", "unit"]) || "Bộ";
        const totalQty = Math.max(
          0,
          Number(pickField(r, ["tongsl", "soluong", "tongsoluong", "totalqty", "sl"]) || 1)
        );
        const availRaw = pickField(r, ["sansang", "conlai", "availableqty", "khaDung", "khadung"]);
        const availableQty =
          availRaw !== ""
            ? Math.min(totalQty, Math.max(0, Number(availRaw)))
            : totalQty;
        const location = pickField(r, ["vitri", "vitriluutru", "tukho", "location", "phong"]);
        const condition = parseCondition(pickField(r, ["tinhtrang", "trangthai", "condition"]));
        const purchaseYear =
          Number(pickField(r, ["namnhap", "nam", "purchaseyear"])) || new Date().getFullYear();
        const unitPrice = Math.max(
          0,
          Number(
            pickField(r, ["dongia", "gia", "dongiavnd", "unitprice"]).replace(/[^0-9]/g, "")
          ) || 0
        );
        const notes = pickField(r, ["ghichu", "mota", "notes", "note"]);

        const existing = db
          .prepare("SELECT id FROM equipments WHERE lower(code) = lower(?)")
          .get(code) as { id: number } | undefined;

        if (existing) {
          db.prepare(
            `UPDATE equipments
             SET name = ?, category_id = ?, type = ?, unit = ?,
                 total_qty = ?, available_qty = ?, location = ?,
                 condition = ?, purchase_year = ?, unit_price = ?, notes = ?,
                 updated_at = datetime('now', 'localtime')
             WHERE id = ?`
          ).run(
            name,
            categoryId,
            type,
            unit,
            totalQty,
            availableQty,
            location,
            condition,
            purchaseYear,
            unitPrice,
            notes,
            existing.id
          );
          updated++;
        } else {
          db.prepare(
            `INSERT INTO equipments (
              code, name, category_id, type, unit, total_qty, available_qty,
              location, condition, purchase_year, unit_price, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            code,
            name,
            categoryId,
            type,
            unit,
            totalQty,
            availableQty,
            location,
            condition,
            purchaseYear,
            unitPrice,
            notes
          );
          inserted++;
        }
      }

      db.exec("COMMIT");
    } catch (innerErr) {
      db.exec("ROLLBACK");
      errors.push(innerErr instanceof Error ? innerErr.message : "Lỗi nhập dữ liệu");
      return NextResponse.json({ error: errors[0] }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      inserted,
      updated,
      skipped,
      message: `Nhập Excel thành công: thêm mới ${inserted} thiết bị, cập nhật ${updated} thiết bị${
        skipped > 0 ? `, bỏ qua ${skipped} dòng trống` : ""
      }.`,
    });
  } catch (err) {
    console.error("Import Excel error:", err);
    return NextResponse.json(
      { error: "Không đọc được tệp Excel. Hãy kiểm tra định dạng .xlsx / .xls / .csv" },
      { status: 400 }
    );
  }
}
