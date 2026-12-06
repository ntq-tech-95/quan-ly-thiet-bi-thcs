import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { nowTimestamp, withTransaction } from "@/lib/db";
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
      { error: "Chỉ Cán bộ thiết bị hoặc Quản trị mới được nhập Excel" },
      { status: 403 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Vui lòng chọn tệp Excel (.xlsx, .xls) hoặc .csv" },
        { status: 400 }
      );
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
      return NextResponse.json(
        { error: "Không tìm thấy dòng thiết bị nào trong tệp" },
        { status: 400 }
      );
    }

    const now = nowTimestamp();
    const result = await withTransaction(async (tx) => {
      const categories = await tx.queryAll<{ id: number; name: string; code: string }>(
        "SELECT id, name, code FROM categories"
      );

      const findOrCreateCategory = async (rawCat: string): Promise<number> => {
        const label = rawCat.trim() || "Thiết bị dùng chung";
        const norm = normalizeKey(label);
        const found = categories.find(
          (c) => normalizeKey(c.name) === norm || normalizeKey(c.code) === norm
        );
        if (found) return Number(found.id);

        const shortCode =
          (norm.slice(0, 5).toUpperCase() || "BM") + "-" + String(categories.length + 1);
        const id = await tx.insertReturningId(
          "INSERT INTO categories (name, code, description, color) VALUES (?, ?, '', '#2563eb')",
          [label, shortCode]
        );
        categories.push({ id, name: label, code: shortCode });
        return id;
      };

      let inserted = 0;
      let updated = 0;
      let skipped = 0;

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
        const categoryId = await findOrCreateCategory(catRaw);
        const type = parseType(pickField(r, ["loai", "phanloai", "type"]));
        const unit = pickField(r, ["dvt", "donvitinh", "donvi", "unit"]) || "Bộ";
        const totalQty = Math.max(
          0,
          Number(pickField(r, ["tongsl", "soluong", "tongsoluong", "totalqty", "sl"]) || 1)
        );
        const availRaw = pickField(r, ["sansang", "conlai", "availableqty", "khadung"]);
        const availableQty =
          availRaw !== "" ? Math.min(totalQty, Math.max(0, Number(availRaw))) : totalQty;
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

        const existing = await tx.queryOne<{ id: number }>(
          "SELECT id FROM equipments WHERE lower(code) = lower(?)",
          [code]
        );

        if (existing) {
          await tx.execute(
            `UPDATE equipments
             SET name = ?, category_id = ?, type = ?, unit = ?,
                 total_qty = ?, available_qty = ?, location = ?,
                 condition = ?, purchase_year = ?, unit_price = ?, notes = ?, updated_at = ?
             WHERE id = ?`,
            [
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
              now,
              Number(existing.id),
            ]
          );
          updated++;
        } else {
          await tx.execute(
            `INSERT INTO equipments (
              code, name, category_id, type, unit, total_qty, available_qty,
              location, condition, purchase_year, unit_price, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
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
              notes,
              now,
              now,
            ]
          );
          inserted++;
        }
      }

      return { inserted, updated, skipped };
    });

    return NextResponse.json({
      ok: true,
      ...result,
      message: `Nhập Excel thành công: thêm mới ${result.inserted} thiết bị, cập nhật ${result.updated} thiết bị${
        result.skipped > 0 ? `, bỏ qua ${result.skipped} dòng trống` : ""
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
