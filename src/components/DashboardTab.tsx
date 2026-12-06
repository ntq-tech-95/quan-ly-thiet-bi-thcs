"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  Wrench,
} from "lucide-react";
import type { DashboardData, User } from "@/lib/types";

interface ReportData {
  from: string;
  to: string;
  totalBorrows: number;
  byTeacher: Array<{
    teacher_name: string;
    department: string;
    borrow_count: number;
    total_items: number;
  }>;
  byCategory: Array<{
    id: number;
    name: string;
    color: string;
    borrow_count: number;
    total_items: number;
  }>;
  topEquipments: Array<{
    id: number;
    code: string;
    name: string;
    unit: string;
    borrow_count: number;
    total_borrowed: number;
  }>;
  roomStats: Array<{ room_name: string; booking_count: number }>;
}

interface DashboardTabProps {
  data: DashboardData | null;
  user: User;
  onNavigate: (
    tab: "dashboard" | "equipments" | "borrows" | "rooms" | "maintenance" | "settings"
  ) => void;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Chờ duyệt", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  APPROVED: { label: "Đang mượn", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  RETURNED: { label: "Đã trả", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  REJECTED: { label: "Từ chối", cls: "bg-slate-100 text-slate-600 border-slate-200" },
};

export default function DashboardTab({ data, user, onNavigate }: DashboardTabProps) {
  const nowYear = new Date().getFullYear();
  const [fromDate, setFromDate] = useState(`${nowYear}-01-01`);
  const [toDate, setToDate] = useState(`${nowYear}-12-31`);
  const [report, setReport] = useState<ReportData | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/reports?from=${fromDate}&to=${toDate}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setReport(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fromDate, toDate]);

  function applyPreset(preset: "hk1" | "hk2" | "year" | "month") {
    const d = new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    if (preset === "hk1") {
      // HK1: 01/09 -> 15/01
      const startY = m >= 9 ? y : y - 1;
      setFromDate(`${startY}-09-01`);
      setToDate(`${startY + 1}-01-15`);
    } else if (preset === "hk2") {
      // HK2: 16/01 -> 31/05
      const targetY = m >= 9 ? y + 1 : y;
      setFromDate(`${targetY}-01-16`);
      setToDate(`${targetY}-05-31`);
    } else if (preset === "month") {
      const lastDay = new Date(y, m, 0).getDate();
      const mm = String(m).padStart(2, "0");
      setFromDate(`${y}-${mm}-01`);
      setToDate(`${y}-${mm}-${String(lastDay).padStart(2, "0")}`);
    } else {
      setFromDate(`${y}-01-01`);
      setToDate(`${y}-12-31`);
    }
  }

  if (!data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        ))}
      </div>
    );
  }

  const { summary, byCategory, overdueList, recentBorrows, recentMaintenance } = data;

  return (
    <div className="space-y-6">
      {/* Welcome & Export Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Xin chào, {user.full_name}
          </h2>
          <p className="text-sm text-slate-500">
            {user.department || "Phòng Thiết bị THCS"} • Tổng quan tình hình thiết bị hôm nay
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/export?type=equipments"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Xuất Excel Kho TB
          </a>
          <a
            href="/api/export?type=borrows"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-blue-600" />
            Xuất Sổ Mượn Trả
          </a>
        </div>
      </div>

      {/* Overdue Warning */}
      {overdueList.length > 0 && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-rose-900">
                Có {overdueList.length} phiếu mượn đã quá hạn trả!
              </p>
              <p className="text-xs text-rose-700 mt-0.5">
                {overdueList
                  .map((r) => `${r.request_code} (${r.user_name} - Lớp ${r.class_name}, hạn ${r.due_date})`)
                  .join(" • ")}
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate("borrows")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            Xử lý ngay
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => onNavigate("equipments")}
          className="text-left bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-blue-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tổng thiết bị trong kho</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Boxes className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {summary.totalUnits}
            <span className="text-xs font-normal text-slate-500 ml-1.5">đơn vị</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {summary.totalEquipmentTypes} đầu mục • Sẵn sàng:{" "}
            <span className="font-semibold text-emerald-600">{summary.availableUnits}</span>
          </p>
        </button>

        <button
          onClick={() => onNavigate("borrows")}
          className="text-left bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-indigo-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Đang cho mượn</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <ClipboardList className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {summary.activeBorrows}
            <span className="text-xs font-normal text-slate-500 ml-1.5">phiếu</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Chờ duyệt:{" "}
            <span className="font-semibold text-amber-600">{summary.pendingRequests}</span> phiếu
          </p>
        </button>

        <button
          onClick={() => onNavigate("borrows")}
          className="text-left bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-rose-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Quá hạn trả</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-rose-600">
            {summary.overdueBorrows}
            <span className="text-xs font-normal text-slate-500 ml-1.5">phiếu</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {summary.overdueBorrows === 0 ? "Không có phiếu trễ hạn" : "Cần nhắc giáo viên trả"}
          </p>
        </button>

        <button
          onClick={() => onNavigate("maintenance")}
          className="text-left bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-amber-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Cần bảo trì / hỏng</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Wrench className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-amber-600">
            {summary.openMaintenance}
            <span className="text-xs font-normal text-slate-500 ml-1.5">sự cố</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Đang chờ hoặc đang sửa chữa</p>
        </button>
      </div>

      {/* Category Distribution + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Breakdown */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-900 text-sm">
              Phân bổ thiết bị theo Bộ môn THCS
            </h3>
            <button
              onClick={() => onNavigate("equipments")}
              className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
            >
              Xem kho →
            </button>
          </div>
          <div className="space-y-3.5">
            {byCategory.map((cat) => {
              const pct =
                cat.totalQty > 0 ? Math.round((cat.availableQty / cat.totalQty) * 100) : 100;
              return (
                <div key={cat.id}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </span>
                    <span className="text-slate-500">
                      <strong className="text-slate-800">{cat.availableQty}</strong>/{cat.totalQty}{" "}
                      sẵn ({cat.itemCount} loại)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Borrows */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-900 text-sm">Phiếu mượn gần đây</h3>
            <button
              onClick={() => onNavigate("borrows")}
              className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
            >
              Xem tất cả →
            </button>
          </div>
          {recentBorrows.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">Chưa có phiếu mượn nào.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentBorrows.map((req) => {
                const badge = req.is_overdue
                  ? { label: "Quá hạn", cls: "bg-rose-50 text-rose-700 border-rose-200" }
                  : STATUS_BADGE[req.status] || STATUS_BADGE.PENDING;
                return (
                  <div key={req.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-slate-800">
                          {req.request_code}
                        </span>
                        <span className="text-sm font-medium text-slate-900">
                          {req.user_name}
                        </span>
                        {req.class_name && (
                          <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            Lớp {req.class_name}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {req.subject ? `${req.subject} • ` : ""}
                        {req.items
                          .map((it) => `${it.equipment_name} (x${it.quantity})`)
                          .join(", ")}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <div className="text-[11px] text-slate-400 mt-1">
                        Hạn: {req.due_date}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Semester / School-Year Usage Report */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Thống kê Thi đua Sử dụng Thiết bị theo Học kỳ / Năm học
              </h3>
              <p className="text-xs text-slate-500">
                Tổng cộng <strong>{report?.totalBorrows ?? 0}</strong> lượt mượn từ{" "}
                <strong>{fromDate}</strong> đến <strong>{toDate}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => applyPreset("month")}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Tháng này
            </button>
            <button
              onClick={() => applyPreset("hk1")}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Học kỳ I
            </button>
            <button
              onClick={() => applyPreset("hk2")}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Học kỳ II
            </button>
            <button
              onClick={() => applyPreset("year")}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cả năm
            </button>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2 py-1 rounded-lg border border-slate-200 text-xs"
            />
            <span className="text-xs text-slate-400">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2 py-1 rounded-lg border border-slate-200 text-xs"
            />
            <a
              href={`/api/export?type=report&from=${fromDate}&to=${toDate}`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Xuất Excel Thi đua
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-slate-100">
          {/* Teacher Leaderboard */}
          <div className="lg:col-span-7">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-500" />
              Lượt mượn theo Giáo viên
            </h4>
            {!report || report.byTeacher.length === 0 ? (
              <p className="text-xs text-slate-500 py-5 text-center bg-slate-50 rounded-xl">
                Chưa có lượt mượn nào trong khoảng thời gian này.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Giáo viên</th>
                      <th className="px-3 py-2 text-center">Số phiếu mượn</th>
                      <th className="px-3 py-2 text-center">Tổng SL thiết bị</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.byTeacher.map((t, idx) => (
                      <tr key={t.teacher_name}>
                        <td className="px-3 py-2 font-bold text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900">{t.teacher_name}</div>
                          <div className="text-[11px] text-slate-400">{t.department}</div>
                        </td>
                        <td className="px-3 py-2 text-center font-bold text-blue-700">
                          {t.borrow_count}
                        </td>
                        <td className="px-3 py-2 text-center font-semibold text-slate-700">
                          {t.total_items}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Usage by Subject / Category */}
          <div className="lg:col-span-5 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Tần suất mượn theo Bộ môn
            </h4>
            <div className="space-y-2.5">
              {(report?.byCategory || []).map((c) => {
                const maxItems = Math.max(
                  1,
                  ...(report?.byCategory || []).map((x) => x.total_items)
                );
                const pct = Math.round((c.total_items / maxItems) * 100);
                return (
                  <div key={c.id}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">{c.name}</span>
                      <span className="text-slate-500">
                        <strong className="text-slate-800">{c.borrow_count}</strong> lượt ({c.total_items} món)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: c.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {report && report.roomStats.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Lượt đặt Phòng Thực hành
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {report.roomStats.map((r) => (
                    <span
                      key={r.room_name}
                      className="text-xs px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 font-medium"
                    >
                      {r.room_name}: <strong>{r.booking_count}</strong> buổi
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Maintenance */}
      {recentMaintenance.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-900 text-sm">
              Nhật ký bảo trì / báo hỏng mới nhất
            </h3>
            <button
              onClick={() => onNavigate("maintenance")}
              className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
            >
              Quản lý bảo trì →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentMaintenance.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">
                    [{log.equipment_code}] {log.equipment_name}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{log.issue}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Người báo: {log.reporter_name} • SL: {log.quantity_affected}
                  </p>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                    log.status === "FIXED"
                      ? "bg-emerald-100 text-emerald-700"
                      : log.status === "IN_PROGRESS"
                      ? "bg-blue-100 text-blue-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {log.status === "FIXED" && <CheckCircle2 className="w-3 h-3" />}
                  {log.status === "OPEN"
                    ? "Mới báo"
                    : log.status === "IN_PROGRESS"
                    ? "Đang sửa"
                    : log.status === "FIXED"
                    ? "Đã xong"
                    : "Thanh lý"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
