"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Plus, Wrench, X } from "lucide-react";
import type { Equipment, MaintenanceLog, User } from "@/lib/types";

interface MaintenanceTabProps {
  logs: MaintenanceLog[];
  equipments: Equipment[];
  user: User;
  preselectedEquipment: Equipment | null;
  onClearPreselected: () => void;
  onRefresh: () => void;
  onToast: (msg: string, type?: "success" | "error") => void;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  OPEN: { label: "Mới báo hỏng", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  IN_PROGRESS: { label: "Đang sửa chữa", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  FIXED: { label: "Đã sửa xong", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  DISPOSED: { label: "Đề nghị thanh lý", cls: "bg-slate-100 text-slate-600 border-slate-200" },
};

export default function MaintenanceTab({
  logs,
  equipments,
  user,
  preselectedEquipment,
  onClearPreselected,
  onRefresh,
  onToast,
}: MaintenanceTabProps) {
  const canManage =
    user.role === "ADMIN" || user.role === "PRINCIPAL" || user.role === "STAFF";
  const [showReportModal, setShowReportModal] = useState(false);
  const [editLog, setEditLog] = useState<MaintenanceLog | null>(null);
  const [saving, setSaving] = useState(false);

  const [reportForm, setReportForm] = useState({
    equipment_id: equipments[0]?.id || 1,
    quantity_affected: 1,
    issue: "",
  });

  const [updateForm, setUpdateForm] = useState({
    status: "IN_PROGRESS" as "OPEN" | "IN_PROGRESS" | "FIXED" | "DISPOSED",
    cost: 0,
    resolution_note: "",
  });

  useEffect(() => {
    if (preselectedEquipment) {
      setReportForm({
        equipment_id: preselectedEquipment.id,
        quantity_affected: 1,
        issue: "",
      });
      setShowReportModal(true);
      onClearPreselected();
    }
  }, [preselectedEquipment, onClearPreselected]);

  async function handleCreateReport(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reportForm),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể gửi báo hỏng", "error");
      } else {
        onToast("Đã ghi nhận phiếu báo hỏng thiết bị");
        setShowReportModal(false);
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  function openEditModal(log: MaintenanceLog) {
    setEditLog(log);
    setUpdateForm({
      status: log.status,
      cost: log.cost,
      resolution_note: log.resolution_note,
    });
  }

  async function handleUpdateLog(e: React.FormEvent) {
    e.preventDefault();
    if (!editLog) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/maintenance/${editLog.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updateForm),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể cập nhật bảo trì", "error");
      } else {
        onToast(
          updateForm.status === "FIXED"
            ? "Đã đánh dấu sửa xong và cộng lại vào tồn kho sẵn sàng!"
            : "Đã cập nhật trạng thái bảo trì"
        );
        setEditLog(null);
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Bảo trì & Báo hỏng Thiết bị</h2>
          <p className="text-sm text-slate-500">
            Theo dõi hỏng hóc, tiến độ sửa chữa, chi phí và thanh lý cuối năm học
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/export?type=maintenance"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <FileSpreadsheet className="w-4 h-4 text-amber-600" />
            Xuất Excel Bảo trì
          </a>
          <button
            onClick={() => {
              setReportForm({
                equipment_id: equipments[0]?.id || 1,
                quantity_affected: 1,
                issue: "",
              });
              setShowReportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Báo hỏng thiết bị
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {logs.map((log) => {
          const badge = STATUS_BADGE[log.status] || STATUS_BADGE.OPEN;
          return (
            <div
              key={log.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {log.equipment_code}
                  </span>
                  <span className="font-semibold text-slate-900 text-sm">
                    {log.equipment_name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${badge.cls}`}
                  >
                    {log.status === "FIXED" && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {badge.label}
                  </span>
                </div>

                <p className="text-sm text-slate-700">{log.issue}</p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>Người báo: {log.reporter_name}</span>
                  <span>Số lượng hỏng: {log.quantity_affected}</span>
                  <span>Ngày báo: {log.reported_at.slice(0, 10)}</span>
                  {log.cost > 0 && (
                    <span className="font-semibold text-slate-700">
                      Chi phí: {log.cost.toLocaleString("vi-VN")} đ
                    </span>
                  )}
                </div>

                {log.resolution_note && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 px-3 py-1.5 rounded-lg inline-block">
                    Kết quả xử lý: {log.resolution_note}
                  </p>
                )}
              </div>

              {canManage && log.status !== "FIXED" && log.status !== "DISPOSED" && (
                <button
                  onClick={() => openEditModal(log)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Cập nhật xử lý
                </button>
              )}
            </div>
          );
        })}

        {logs.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Tuyệt vời! Hiện chưa có thiết bị nào bị báo hỏng.
          </div>
        )}
      </div>

      {/* Report Issue Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">Báo hỏng / Đề nghị bảo trì</h3>
              <button
                onClick={() => setShowReportModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateReport} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chọn thiết bị *
                </label>
                <select
                  value={reportForm.equipment_id}
                  onChange={(e) =>
                    setReportForm({ ...reportForm, equipment_id: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {equipments.map((e) => (
                    <option key={e.id} value={e.id}>
                      [{e.code}] {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Số lượng bị hỏng
                </label>
                <input
                  type="number"
                  min={1}
                  value={reportForm.quantity_affected}
                  onChange={(e) =>
                    setReportForm({
                      ...reportForm,
                      quantity_affected: Math.max(1, Number(e.target.value)),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mô tả chi tiết tình trạng hư hỏng *
                </label>
                <textarea
                  required
                  rows={3}
                  value={reportForm.issue}
                  onChange={(e) => setReportForm({ ...reportForm, issue: e.target.value })}
                  placeholder="VD: Vỡ thấu kính, không lên nguồn, hỏng công tắc..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? "Đang gửi..." : "Gửi báo hỏng"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Maintenance Modal */}
      {editLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">
                Cập nhật sửa chữa — {editLog.equipment_code}
              </h3>
              <button
                onClick={() => setEditLog(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateLog} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Trạng thái xử lý
                </label>
                <select
                  value={updateForm.status}
                  onChange={(e) =>
                    setUpdateForm({
                      ...updateForm,
                      status: e.target.value as "OPEN" | "IN_PROGRESS" | "FIXED" | "DISPOSED",
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="OPEN">Mới báo hỏng</option>
                  <option value="IN_PROGRESS">Đang sửa chữa</option>
                  <option value="FIXED">Đã sửa xong (trả lại tồn kho tốt)</option>
                  <option value="DISPOSED">Hỏng nặng — Thanh lý (giảm tổng kho)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chi phí sửa chữa (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={updateForm.cost}
                  onChange={(e) =>
                    setUpdateForm({ ...updateForm, cost: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú kết quả sửa chữa
                </label>
                <textarea
                  rows={2}
                  value={updateForm.resolution_note}
                  onChange={(e) =>
                    setUpdateForm({ ...updateForm, resolution_note: e.target.value })
                  }
                  placeholder="VD: Đã thay pin mới, kiểm tra hoạt động ổn định..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditLog(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? "Đang lưu..." : "Cập nhật"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
