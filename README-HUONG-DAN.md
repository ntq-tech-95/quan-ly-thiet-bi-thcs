# EduEquip THCS — Phần mềm Quản lý Phòng Thiết bị Trường THCS Nhơn Ninh - Phân Hiệu 2

* **Đơn vị sử dụng:** Trường THCS Nhơn Ninh - Phân Hiệu 2
* **Tác giả:** **NTQ - TECH**
* **Phiên bản:** `1.2.0`
* **Thư mục dự án:** `E:\quan-ly-thiet-bi-truong-hoc`
* **Cơ sở dữ liệu SQLite:** `E:\quan-ly-thiet-bi-truong-hoc\data\school.db`

---

## 1. Mượn nhanh cho Giáo viên (Không cần đăng nhập)
Khi mở phần mềm, màn hình mặc định là **Cổng Mượn Thiết bị Nhanh**:
1. Giáo viên bấm **+ Chọn** thiết bị cần mượn (hoặc quét mã QR trên thiết bị).
2. Nhập **Họ và tên giáo viên** (lớp/tiết là tùy chọn) → bấm **Xác nhận Mượn Thiết bị Ngay**.
3. Có thể bấm **In phiếu** ngay hoặc chuyển sang tab **Tra cứu phiếu đã mượn** để xem lại theo họ tên.

## 2. Tài khoản Quản trị (Mật khẩu mặc định: `123456`)
Bấm nút **Đăng nhập Quản trị** ở góc trên bên phải:
* **Ban Giám hiệu (Admin):** `admin`
* **Cán bộ Thiết bị:** `thietbi`
* **Giáo viên mẫu:** `giaovien`, `gvtoantin`

## 3. Tính năng nổi bật (v1.2.0)
* **Nhập hàng loạt từ Excel:** Trong mục *Kho thiết bị* → bấm **Nhập từ Excel** → tải file mẫu `.xlsx` → điền danh sách thiết bị của trường rồi tải lên (hỗ trợ `.xlsx`, `.xls`, `.csv`).
* **In phiếu mượn chuẩn trường học:** Mọi phiếu mượn đều có nút **In phiếu mượn** theo mẫu hành chính trường THCS kèm phần ký nhận của Giáo viên & Cán bộ Thiết bị.
* **In tem mã QR & Quét QR bằng camera:** Sinh và in tem mã QR cho từng thiết bị.
* **Nút Tự động cập nhật phiên bản mới:** Luôn có sẵn trên thanh tiêu đề, thanh menu và mục *Cài đặt & Cập nhật*.

## 4. Chia sẻ qua Wi-Fi trường & Đưa lên Internet miễn phí
### A. Chạy trong mạng Wi-Fi / LAN của trường
1. Nháy đúp [MO-PHAN-MEM.bat](file:///E:/quan-ly-thiet-bi-truong-hoc/MO-PHAN-MEM.bat) trên máy tính Phòng Thiết bị.
2. Vào mục **Cài đặt & Cập nhật → Chia sẻ Wi-Fi Trường & Tờ dán QR** → hệ thống tự hiện địa chỉ IP LAN (ví dụ `http://192.168.1.x:3000`) và nút **In tờ dán QR cửa phòng TB**.
3. Nếu điện thoại cùng Wi-Fi chưa truy cập được do Tường lửa Windows, mở **PowerShell (Run as Administrator)** và chạy 1 dòng lệnh:
   ```powershell
   netsh advfirewall firewall add rule name="EduEquip3000" dir=in action=allow protocol=TCP localport=3000
   ```

### B. Đưa lên Internet miễn phí (dùng 4G + bật Camera quét QR mượt trên iPhone/Android)
1. Đảm bảo `MO-PHAN-MEM.bat` đang chạy.
2. Nháy đúp [CHIA-SE-INTERNET.bat](file:///E:/quan-ly-thiet-bi-truong-hoc/CHIA-SE-INTERNET.bat) — công cụ sẽ mở đường hầm Cloudflare HTTPS miễn phí và cấp ngay 1 đường dẫn dạng `https://xxxx.trycloudflare.com`.
3. Dán đường dẫn đó vào mục **Cài đặt & Cập nhật → Chia sẻ Wi-Fi** rồi bấm **In tờ dán QR cửa phòng TB** để thầy cô dùng cả Wi-Fi lẫn 4G!

---
*Phát triển bởi **NTQ - TECH**.*
