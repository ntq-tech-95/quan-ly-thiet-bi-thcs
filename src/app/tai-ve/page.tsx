import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FlaskConical,
  Laptop,
  QrCode,
  ShieldCheck,
  Smartphone,
  FileSpreadsheet,
  Printer,
} from "lucide-react";

const REPO = "ntq-tech-95/quan-ly-thiet-bi-thcs";
const VERSION = "1.4.0";
const SETUP_URL = `https://github.com/${REPO}/releases/latest/download/EduEquip-THCS-Setup-${VERSION}.exe`;
const PORTABLE_URL = `https://github.com/${REPO}/releases/latest/download/EduEquip-THCS-Portable-${VERSION}.exe`;
const RELEASES_URL = `https://github.com/${REPO}/releases`;

export default function DownloadPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50/70 via-slate-50 to-indigo-50/50 flex flex-col">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-sm">
                EduEquip THCS — Tải Phần mềm
              </div>
              <div className="text-[11px] text-slate-500">
                Trường THCS Nhơn Ninh - Phân Hiệu 2 • NTQ - TECH
              </div>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Dùng trực tiếp trên Web
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 space-y-6">
        <section className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 sm:p-8 text-center">
          <span className="inline-block px-3.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold uppercase tracking-wider">
            Phiên bản chính thức v{VERSION} • Windows 64-bit
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-3">
            Tải Phần mềm Quản lý Phòng Thiết bị
          </h1>
          <p className="text-sm sm:text-base font-semibold text-blue-700 mt-1">
            Trường THCS Nhơn Ninh - Phân Hiệu 2
          </p>
          <p className="text-sm text-slate-600 max-w-2xl mx-auto mt-2">
            Chạy độc lập hoàn toàn trên máy tính Windows (không cần cài thêm Node.js, không hiện cửa sổ lệnh đen),
            đồng thời phát cổng Wi-Fi nội bộ cho điện thoại giáo viên quét mã QR mượn thiết bị không cần đăng nhập.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-7 text-left">
            <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 text-base">
                    <Laptop className="w-5 h-5 text-blue-600" />
                    Bản Cài đặt Windows (Setup)
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                    Khuyên dùng
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  Tự động cài đặt vào máy tính Phòng Thiết bị, tạo sẵn biểu tượng ngoài màn hình Desktop và Start Menu.
                  Dung lượng khoảng 188 MB.
                </p>
              </div>
              <a
                href={SETUP_URL}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-xs transition"
              >
                <Download className="w-4 h-4" />
                Tải EduEquip-THCS-Setup-{VERSION}.exe
              </a>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 text-base">
                    <Smartphone className="w-5 h-5 text-emerald-600" />
                    Bản Chạy thẳng (Portable)
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    Không cần cài
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  Chỉ 1 tệp duy nhất, tải về nháy đúp là chạy ngay — rất tiện chép vào USB hoặc mang sang máy tính khác.
                  Dung lượng khoảng 153 MB.
                </p>
              </div>
              <a
                href={PORTABLE_URL}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs transition"
              >
                <Download className="w-4 h-4" />
                Tải EduEquip-THCS-Portable-{VERSION}.exe
              </a>
            </div>
          </div>

          <div className="mt-4 text-xs text-slate-500">
            Xem tất cả phiên bản &amp; lịch sử cập nhật tại{" "}
            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="text-blue-600 font-semibold hover:underline"
            >
              GitHub Releases (NTQ - TECH)
            </a>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              icon: CheckCircle2,
              title: "Mượn nhanh không cần đăng nhập",
              desc: "Giáo viên chỉ cần nhập Họ tên và chọn thiết bị là mượn được ngay.",
            },
            {
              icon: FileSpreadsheet,
              title: "Nhập / Xuất Excel THCS",
              desc: "Nhập hàng loạt kho thiết bị từ file .xlsx/.csv và xuất sổ mượn trả.",
            },
            {
              icon: Printer,
              title: "In Phiếu mượn & Tem QR",
              desc: "In phiếu bàn giao khổ A4 chuẩn hành chính và tem QR dán thiết bị.",
            },
            {
              icon: QrCode,
              title: "Quét QR trên Điện thoại",
              desc: "Cài PWA lên Android/iOS và dùng camera quét mã thiết bị tức thì.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs"
              >
                <Icon className="w-5 h-5 text-blue-600 mb-2" />
                <h2 className="font-bold text-slate-900 text-sm">{item.title}</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </section>

        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 space-y-1 leading-relaxed">
            <p className="font-bold">Lưu ý khi mở file .exe lần đầu trên Windows:</p>
            <p>
              Do bộ cài nội bộ chưa đăng ký chứng chỉ ký số thương mại, Windows Defender SmartScreen có thể hiện
              bảng xanh <em>&ldquo;Windows protected your PC&rdquo;</em> → bấm{" "}
              <strong>More info (Thông tin thêm) → Run anyway (Vẫn chạy)</strong> để mở phần mềm bình thường.
            </p>
            <p>
              <strong>Tài khoản quản trị mặc định:</strong>{" "}
              <code className="bg-white px-1.5 py-0.5 rounded border border-amber-200">admin</code> /{" "}
              <code className="bg-white px-1.5 py-0.5 rounded border border-amber-200">123456</code>{" "}
              (hãy đổi mật khẩu trong mục Cài đặt &amp; Cập nhật).
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white/80 py-3.5 px-4 text-center text-xs text-slate-500">
        EduEquip THCS v{VERSION} • Trường THCS Nhơn Ninh - Phân Hiệu 2 — Phát triển bởi{" "}
        <strong className="text-slate-700">NTQ - TECH</strong>
      </footer>
    </div>
  );
}
