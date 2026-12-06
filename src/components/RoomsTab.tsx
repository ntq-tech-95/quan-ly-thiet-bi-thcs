"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  DoorOpen,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import type { RoomBooking, User } from "@/lib/types";

interface RoomsTabProps {
  user?: User | null;
  teacherSuggestions?: string[];
  onToast?: (msg: string, type?: "success" | "error") => void;
}

const DEFAULT_ROOMS = [
  "Phòng Thực hành KHTN (Lý - Hóa - Sinh)",
  "Phòng Tin học",
  "Phòng Nghe nhìn / Đa năng",
  "Sân tập / Kho Thể chất",
];

const PERIOD_PRESETS = ["Tiết 1", "Tiết 2", "Tiết 3", "Tiết 4", "Tiết 5", "Tiết 1-2", "Tiết 3-4"];

export default function RoomsTab({
  user,
  teacherSuggestions = [],
  onToast,
}: RoomsTabProps) {
  const canManage =
    user && (user.role === "ADMIN" || user.role === "PRINCIPAL" || user.role === "STAFF");
  const today = new Date().toISOString().slice(0, 10);

  const [bookings, setBookings] = useState<RoomBooking[]>([]);
  const [rooms, setRooms] = useState<string[]>(DEFAULT_ROOMS);
  const [loading, setLoading] = useState(true);
  const [filterRoom, setFilterRoom] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [localMsg, setLocalMsg] = useState<{ text: string; type: "success" | "error" } | null>(
    null
  );

  const [form, setForm] = useState({
    room_name: DEFAULT_ROOMS[0],
    teacher_name: user?.full_name || "",
    class_name: "",
    subject: "",
    booking_date: today,
    session: "SANG" as "SANG" | "CHIEU",
    lesson_period: "Tiết 1",
    purpose: "",
  });

  const notify = useCallback(
    (text: string, type: "success" | "error" = "success") => {
      if (onToast) {
        onToast(text, type);
      } else {
        setLocalMsg({ text, type });
        setTimeout(() => setLocalMsg(null), 4000);
      }
    },
    [onToast]
  );

  const loadBookings = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (filterRoom) qs.set("room", filterRoom);
      if (filterDate) qs.set("date", filterDate);
      const res = await fetch(`/api/rooms?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setBookings(data.bookings || []);
        if (Array.isArray(data.rooms) && data.rooms.length > 0) {
          setRooms(data.rooms);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [filterRoom, filterDate]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Không thể đặt lịch phòng", "error");
      } else {
        notify("Đã đặt lịch phòng thực hành thành công!");
        setForm((prev) => ({ ...prev, class_name: "", subject: "", purpose: "" }));
        loadBookings();
      }
    } catch {
      notify("Lỗi kết nối máy chủ", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatus(id: number, status: "COMPLETED" | "CANCELLED") {
    const res = await fetch(`/api/rooms/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify(status === "COMPLETED" ? "Đã đánh dấu hoàn thành buổi thực hành" : "Đã hủy lịch đặt phòng");
      loadBookings();
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Xóa lịch đặt phòng này?")) return;
    const res = await fetch(`/api/rooms/${id}`, { method: "DELETE" });
    if (res.ok) {
      notify("Đã xóa lịch phòng");
      loadBookings();
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-blue-600" />
          Đặt lịch Phòng Thực hành &amp; Phòng Bộ môn
        </h2>
        <p className="text-sm text-slate-500">
          Đăng ký trước lịch sử dụng phòng KHTN, Tin học, Đa năng — hệ thống tự kiểm tra trùng lịch theo ngày, buổi và tiết dạy
        </p>
      </div>

      {localMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold ${
            localMsg.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-700"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {localMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Booking Form */}
        <form
          onSubmit={handleBook}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5"
        >
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <DoorOpen className="w-4 h-4 text-blue-600" />
            Đăng ký lịch phòng mới
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Chọn phòng thực hành *
            </label>
            <select
              value={form.room_name}
              onChange={(e) => setForm({ ...form, room_name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {rooms.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Họ và tên giáo viên *
            </label>
            <input
              required
              list="rooms-teacher-suggestions"
              value={form.teacher_name}
              onChange={(e) => setForm({ ...form, teacher_name: e.target.value })}
              placeholder="Gõ để chọn nhanh hoặc nhập họ tên..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <datalist id="rooms-teacher-suggestions">
              {teacherSuggestions.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ngày sử dụng *
              </label>
              <input
                type="date"
                required
                value={form.booking_date}
                onChange={(e) => setForm({ ...form, booking_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Buổi học *
              </label>
              <select
                value={form.session}
                onChange={(e) =>
                  setForm({ ...form, session: e.target.value as "SANG" | "CHIEU" })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="SANG">Buổi Sáng</option>
                <option value="CHIEU">Buổi Chiều</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tiết dạy *
              </label>
              <select
                value={form.lesson_period}
                onChange={(e) => setForm({ ...form, lesson_period: e.target.value })}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                {PERIOD_PRESETS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lớp
              </label>
              <input
                value={form.class_name}
                onChange={(e) => setForm({ ...form, class_name: e.target.value })}
                placeholder="VD: 8A1"
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Môn học
              </label>
              <input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="KHTN / Tin"
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nội dung bài thực hành
            </label>
            <input
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
              placeholder="VD: Thực hành thí nghiệm quang học..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {submitting ? "Đang đăng ký..." : "Xác nhận Đặt lịch phòng"}
          </button>
        </form>

        {/* Booking Schedule List */}
        <div className="lg:col-span-7 space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col sm:flex-row gap-2.5 shadow-xs">
            <select
              value={filterRoom}
              onChange={(e) => setFilterRoom(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Tất cả phòng thực hành</option>
              {rooms.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            />
            {(filterRoom || filterDate) && (
              <button
                type="button"
                onClick={() => {
                  setFilterRoom("");
                  setFilterDate("");
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Xóa lọc
              </button>
            )}
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Đang tải lịch phòng...
            </div>
          ) : bookings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              Chưa có lịch đặt phòng thực hành nào.
            </div>
          ) : (
            <div className="space-y-2.5">
              {bookings.map((b) => (
                <div
                  key={b.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                        {b.room_name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          b.status === "BOOKED"
                            ? "bg-amber-50 text-amber-700"
                            : b.status === "COMPLETED"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {b.status === "BOOKED" ? (
                          <Clock className="w-3 h-3" />
                        ) : b.status === "COMPLETED" ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {b.status === "BOOKED"
                          ? "Đã đặt lịch"
                          : b.status === "COMPLETED"
                          ? "Đã hoàn thành"
                          : "Đã hủy"}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-slate-900">
                      GV: {b.teacher_name}
                      {b.class_name && (
                        <span className="ml-2 text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                          Lớp {b.class_name}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-600">
                      📅 <strong>{b.booking_date}</strong> •{" "}
                      <strong>{b.session === "SANG" ? "Buổi Sáng" : "Buổi Chiều"}</strong> •{" "}
                      <strong>{b.lesson_period}</strong>
                      {b.subject ? ` • Môn ${b.subject}` : ""}
                    </div>

                    {b.purpose && (
                      <p className="text-xs text-slate-500 italic">{b.purpose}</p>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {b.status === "BOOKED" && (
                        <>
                          <button
                            onClick={() => handleStatus(b.id, "COMPLETED")}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold cursor-pointer"
                          >
                            Xong
                          </button>
                          <button
                            onClick={() => handleStatus(b.id, "CANCELLED")}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            Hủy
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => handleDelete(b.id)}
                        title="Xóa lịch"
                        className="p-1.5 rounded-xl hover:bg-rose-50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
