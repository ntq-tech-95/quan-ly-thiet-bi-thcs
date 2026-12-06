"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FlaskConical,
  LogIn,
  Minus,
  Plus,
  Printer,
  ScanLine,
  Search,
  ShoppingBag,
  Trash2,
  User as UserIcon,
  History,
} from "lucide-react";
import type { BorrowRequest, Category, Equipment } from "@/lib/types";
import { printBorrowSlip } from "@/lib/print-borrow-slip";
import QrScannerModal from "./QrScannerModal";
import RoomsTab from "./RoomsTab";

interface PublicBorrowViewProps {
  onOpenLogin: () => void;
}

export default function PublicBorrowView({ onOpenLogin }: PublicBorrowViewProps) {
  const [schoolName, setSchoolName] = useState("Trường THCS Nhơn Ninh - Phân Hiệu 2");
  const [publicAutoApprove, setPublicAutoApprove] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [teacherSuggestions, setTeacherSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<"borrow" | "rooms" | "lookup">("borrow");
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);

  // Teacher borrow form (only full name + selected equipment required!)
  const today = new Date().toISOString().slice(0, 10);
  const [borrowerName, setBorrowerName] = useState("");
  const [className, setClassName] = useState("");
  const [lessonPeriod, setLessonPeriod] = useState("");
  const [dueDate, setDueDate] = useState(today);
  const [cart, setCart] = useState<Array<{ equipment: Equipment; quantity: number }>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{
    request: BorrowRequest;
    autoApproved: boolean;
  } | null>(null);

  // Lookup state
  const [lookupName, setLookupName] = useState("");
  const [lookupResults, setLookupResults] = useState<BorrowRequest[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [hasSearchedLookup, setHasSearchedLookup] = useState(false);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await fetch("/api/public/equipments");
      if (res.ok) {
        const data = await res.json();
        setSchoolName(data.schoolName || "Trường THCS Nhơn Ninh - Phân Hiệu 2");
        setPublicAutoApprove(Boolean(data.publicAutoApprove));
        setCategories(data.categories || []);
        setEquipments(data.equipments || []);
        setTeacherSuggestions(data.teacherSuggestions || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const filteredEquipments = equipments.filter((eq) => {
    if (catFilter && String(eq.category_id) !== catFilter) return false;
    const q = search.trim().toLowerCase();
    if (
      q &&
      !eq.name.toLowerCase().includes(q) &&
      !eq.code.toLowerCase().includes(q) &&
      !(eq.location || "").toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  function addToCart(eq: Equipment) {
    if (eq.available_qty <= 0) return;
    setError("");
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.equipment.id === eq.id);
      if (idx >= 0) {
        const current = prev[idx];
        if (current.quantity >= eq.available_qty) return prev;
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { equipment: eq, quantity: 1 }];
    });
  }

  function updateCartQty(eqId: number, delta: number) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.equipment.id !== eqId) return item;
          const next = item.quantity + delta;
          if (next <= 0) return null;
          return {
            ...item,
            quantity: Math.min(item.equipment.available_qty, next),
          };
        })
        .filter(Boolean) as Array<{ equipment: Equipment; quantity: number }>
    );
  }

  function removeFromCart(eqId: number) {
    setCart((prev) => prev.filter((item) => item.equipment.id !== eqId));
  }

  function handleQrDetected(code: string) {
    const found = equipments.find((e) => e.code.toLowerCase() === code.toLowerCase());
    if (found && found.available_qty > 0) {
      addToCart(found);
      setSearch("");
    } else {
      setSearch(code);
    }
  }

  async function handleSubmitBorrow(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (borrowerName.trim().length < 2) {
      setError("Vui lòng nhập họ và tên giáo viên.");
      return;
    }
    if (cart.length === 0) {
      setError("Vui lòng chọn ít nhất 1 thiết bị cần mượn từ danh sách.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/public/borrow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          borrower_name: borrowerName.trim(),
          class_name: className.trim(),
          lesson_period: lessonPeriod.trim(),
          borrow_date: today,
          due_date: dueDate || today,
          items: cart.map((c) => ({
            equipment_id: c.equipment.id,
            quantity: c.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể ghi nhận phiếu mượn.");
      } else {
        setReceipt({ request: data.request, autoApproved: Boolean(data.autoApproved) });
        setCart([]);
        setClassName("");
        setLessonPeriod("");
        loadCatalog();
      }
    } catch {
      setError("Không kết nối được tới máy chủ phòng thiết bị.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!lookupName.trim()) return;
    setLookupLoading(true);
    setHasSearchedLookup(true);
    try {
      const res = await fetch(
        `/api/public/equipments?borrower=${encodeURIComponent(lookupName.trim())}`
      );
      if (res.ok) {
        const data = await res.json();
        setLookupResults(data.myRequests || []);
      }
    } finally {
      setLookupLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50/70 via-slate-50 to-slate-100/60 flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                {schoolName}
              </h1>
              <p className="text-xs text-slate-500 truncate">
                Mượn thiết bị dạy học nhanh — Không cần đăng nhập
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/tai-ve"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Tải bản Windows (.exe)</span>
            </Link>
            <button
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-blue-600" />
              <span>Đăng nhập Quản trị</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-5">
        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <button
              onClick={() => setMode("borrow")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mode === "borrow"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ClipboardCheck className="w-4 h-4" />
              Mượn thiết bị nhanh
            </button>
            <button
              onClick={() => setMode("rooms")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mode === "rooms"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              Đặt lịch phòng TH
            </button>
            <button
              onClick={() => setMode("lookup")}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mode === "lookup"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <History className="w-4 h-4" />
              Tra cứu phiếu đã mượn
            </button>
          </div>

          {mode === "borrow" && (
            <button
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
            >
              <ScanLine className="w-4 h-4" />
              Quét mã QR thiết bị
            </button>
          )}
        </div>

        {/* Success Receipt Banner */}
        {receipt && mode === "borrow" && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-bold text-emerald-900 text-base">
                    {receipt.autoApproved
                      ? "Đã ghi nhận mượn thiết bị thành công!"
                      : "Đã gửi yêu cầu mượn thiết bị (chờ Cán bộ TB duyệt)!"}
                  </h3>
                  <p className="text-xs text-emerald-800 mt-1">
                    Mã phiếu:{" "}
                    <strong className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-200">
                      {receipt.request.request_code}
                    </strong>{" "}
                    • Giáo viên: <strong>{receipt.request.user_name}</strong>
                    {receipt.request.class_name
                      ? ` • Lớp ${receipt.request.class_name}`
                      : ""}{" "}
                    • Hạn trả: <strong>{receipt.request.due_date}</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => printBorrowSlip(receipt.request, schoolName)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  In phiếu
                </button>
                <button
                  onClick={() => setReceipt(null)}
                  className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer px-1"
                >
                  Đóng
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pl-9">
              {receipt.request.items.map((it) => (
                <span
                  key={it.id}
                  className="text-xs bg-white border border-emerald-200 text-emerald-900 px-2.5 py-1 rounded-lg font-medium"
                >
                  [{it.equipment_code}] {it.equipment_name} ×{it.quantity} {it.equipment_unit}
                </span>
              ))}
            </div>
          </div>
        )}

        {mode === "rooms" ? (
          <RoomsTab teacherSuggestions={teacherSuggestions} />
        ) : mode === "borrow" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Equipment Catalog Picker */}
            <div className="lg:col-span-7 space-y-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm nhanh thiết bị theo tên hoặc mã..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <select
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Tất cả bộ môn</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Bước 1: Chọn thiết bị cần mượn ({filteredEquipments.length})
                  </span>
                  <span className="text-xs text-slate-400">Bấm + để thêm vào phiếu</span>
                </div>

                {loading ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Đang tải danh sách thiết bị...
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                    {filteredEquipments.map((eq) => {
                      const inCart = cart.find((c) => c.equipment.id === eq.id);
                      const disabled = eq.available_qty <= 0;
                      return (
                        <div
                          key={eq.id}
                          className={`p-3.5 flex items-center justify-between gap-3 transition ${
                            inCart ? "bg-blue-50/50" : "hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                {eq.code}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {eq.category_name}
                              </span>
                              {eq.type === "CONSUMABLE" && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">
                                  Tiêu hao
                                </span>
                              )}
                            </div>
                            <div className="font-semibold text-sm text-slate-900 mt-0.5">
                              {eq.name}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              Còn sẵn:{" "}
                              <strong
                                className={
                                  disabled ? "text-rose-600" : "text-emerald-600"
                                }
                              >
                                {eq.available_qty}
                              </strong>{" "}
                              {eq.unit}
                              {eq.location ? ` • ${eq.location}` : ""}
                            </div>
                          </div>

                          <div className="shrink-0">
                            {inCart ? (
                              <div className="inline-flex items-center gap-1 bg-white border border-blue-200 rounded-xl p-1">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(eq.id, -1)}
                                  className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-7 text-center text-xs font-bold text-blue-700">
                                  {inCart.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={inCart.quantity >= eq.available_qty}
                                  onClick={() => updateCartQty(eq.id, 1)}
                                  className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 disabled:opacity-40 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => addToCart(eq)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                {disabled ? "Hết" : "Chọn"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {filteredEquipments.length === 0 && (
                      <div className="p-8 text-center text-sm text-slate-500">
                        Không tìm thấy thiết bị phù hợp.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Simple Teacher Borrow Form */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sticky top-20">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-blue-600" />
                  <h2 className="font-bold text-slate-900 text-base">
                    Bước 2: Nhập họ tên & Mượn ngay
                  </h2>
                </div>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                  {cart.length} món
                </span>
              </div>

              <form onSubmit={handleSubmitBorrow} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Họ và tên giáo viên *
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      list="public-teacher-suggestions"
                      value={borrowerName}
                      onChange={(e) => setBorrowerName(e.target.value)}
                      placeholder="Gõ 2-3 chữ để chọn nhanh hoặc nhập họ tên..."
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <datalist id="public-teacher-suggestions">
                      {teacherSuggestions.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Selected Items Summary */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Thiết bị đã chọn *
                  </label>
                  {cart.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center text-xs text-slate-500">
                      Chưa chọn thiết bị nào. Hãy bấm nút <strong>+ Chọn</strong> ở danh sách bên cạnh (hoặc quét mã QR).
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {cart.map((item) => (
                        <div
                          key={item.equipment.id}
                          className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              [{item.equipment.code}] {item.equipment.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              SL: <strong>{item.quantity}</strong> {item.equipment.unit}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.equipment.id)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Optional quick details */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Lớp (tuỳ chọn)
                    </label>
                    <input
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder="VD: 8A1"
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Tiết (tuỳ chọn)
                    </label>
                    <input
                      value={lessonPeriod}
                      onChange={(e) => setLessonPeriod(e.target.value)}
                      placeholder="VD: Tiết 3"
                      className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Hạn trả
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      min={today}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || cart.length === 0}
                  className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? "Đang ghi nhận..."
                    : publicAutoApprove
                    ? "Xác nhận Mượn Thiết bị Ngay"
                    : "Gửi Phiếu Đăng ký Mượn"}
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* Lookup Teacher's Own Borrow History */
          <div className="max-w-2xl mx-auto space-y-4">
            <form
              onSubmit={handleLookup}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={lookupName}
                  onChange={(e) => setLookupName(e.target.value)}
                  placeholder="Nhập họ tên giáo viên để xem các phiếu đã mượn..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                type="submit"
                disabled={lookupLoading}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
              >
                {lookupLoading ? "Đang tìm..." : "Tra cứu"}
              </button>
            </form>

            {hasSearchedLookup && (
              <div className="space-y-3">
                {lookupResults.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                          {req.request_code}
                        </span>
                        <span className="font-semibold text-sm text-slate-900">
                          {req.user_name}
                        </span>
                        {req.class_name && (
                          <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                            Lớp {req.class_name}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          req.is_overdue
                            ? "bg-rose-100 text-rose-700"
                            : req.status === "APPROVED"
                            ? "bg-blue-100 text-blue-700"
                            : req.status === "RETURNED"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {req.is_overdue
                          ? "Quá hạn trả"
                          : req.status === "APPROVED"
                          ? "Đang mượn"
                          : req.status === "RETURNED"
                          ? "Đã trả"
                          : req.status === "PENDING"
                          ? "Chờ duyệt"
                          : "Từ chối"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {req.items.map((it) => (
                        <span
                          key={it.id}
                          className="text-xs px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700"
                        >
                          [{it.equipment_code}] {it.equipment_name} ×{it.quantity}{" "}
                          {it.equipment_unit}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 pt-1">
                      <span>
                        Ngày mượn: {req.borrow_date} • Hạn trả:{" "}
                        <strong className={req.is_overdue ? "text-rose-600" : "text-slate-700"}>
                          {req.due_date}
                        </strong>
                        {req.return_date ? ` • Đã trả: ${req.return_date}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => printBorrowSlip(req, schoolName)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        In phiếu
                      </button>
                    </div>
                  </div>
                ))}
                {lookupResults.length === 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    Không tìm thấy phiếu mượn nào với tên &ldquo;{lookupName}&rdquo;.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white/80 py-3 px-4 text-center text-xs text-slate-500">
        {schoolName} • Phần mềm Quản lý Phòng Thiết bị EduEquip THCS — Phát triển bởi{" "}
        <strong className="text-slate-700">NTQ - TECH</strong>
      </footer>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
}
