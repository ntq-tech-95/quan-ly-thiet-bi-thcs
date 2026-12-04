import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const sampleRows = [
    {
      "Mã thiết bị": "VL-101",
      "Tên thiết bị": "Bộ thí nghiệm lực đẩy Ác-si-mét KHTN 8",
      "Bộ môn": "KHTN - Vật lý",
      "Loại": "Tái sử dụng",
      "ĐVT": "Bộ",
      "Tổng SL": 10,
      "Sẵn sàng": 10,
      "Vị trí": "Tủ A1 - Phòng KHTN",
      "Tình trạng": "Tốt",
      "Năm nhập": 2025,
      "Đơn giá": 450000,
      "Ghi chú": "Nhập mẫu - bạn có thể xóa các dòng mẫu này và điền thiết bị của trường",
    },
    {
      "Mã thiết bị": "HH-102",
      "Tên thiết bị": "Dung dịch NaOH 1M (Chai 500ml)",
      "Bộ môn": "KHTN - Hóa học",
      "Loại": "Tiêu hao",
      "ĐVT": "Chai",
      "Tổng SL": 12,
      "Sẵn sàng": 12,
      "Vị trí": "Tủ Hóa chất khóa riêng",
      "Tình trạng": "Tốt",
      "Năm nhập": 2026,
      "Đơn giá": 65000,
      "Ghi chú": "Hóa chất tiêu hao thực hành KHTN 8-9",
    },
    {
      "Mã thiết bị": "TT-103",
      "Tên thiết bị": "Tivi thông minh 65 inch treo tường",
      "Bộ môn": "Toán - Tin & Nghe nhìn",
      "Loại": "Tái sử dụng",
      "ĐVT": "Chiếc",
      "Tổng SL": 2,
      "Sẵn sàng": 2,
      "Vị trí": "Phòng máy tính",
      "Tình trạng": "Tốt",
      "Năm nhập": 2025,
      "Đơn giá": 13500000,
      "Ghi chú": "Kèm điều khiển từ xa và cáp HDMI",
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws["!cols"] = [
    { wch: 14 },
    { wch: 38 },
    { wch: 24 },
    { wch: 14 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 24 },
    { wch: 14 },
    { wch: 11 },
    { wch: 14 },
    { wch: 36 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "DanhSachThietBi");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="mau-nhap-thiet-bi-THCS.xlsx"',
    },
  });
}
