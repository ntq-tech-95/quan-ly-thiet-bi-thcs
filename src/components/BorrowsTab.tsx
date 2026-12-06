"use client";

import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type { BorrowRequest, Equipment, User } from "@/lib/types";
import { printBorrowSlip } from "@/lib/print-borrow-slip";

interface BorrowsTabProps {
  requests: BorrowRequest[];
  equipments: Equipment[];
  users: User[];
  user: User;
  schoolName: string;
  preselectedEquipment: Equipment | null;
  onClearPreselected: () => void;
  onRefresh: () => void;
  onToast: (msg: string, type?: "success" | "error") => void;
}

const STATUS_TABS = [
  { key: "", label: "Tất cả" },
  { key: "PENDING", label: "Chờ duyệt" },
  { key: "APPROVED", label: "Đang mượn" },
  { key: "OVERDUE", label: "Quá hạn" },
  { key: "RETURNED", label: "Đã trả" },
  { key: "REJECTED", label: "Từ chối" },
];

export default function BorrowsTab({
  requests,
  equipments,
  users,
  user,
  schoolName,
  preselectedEquipment,
  onClearPreselected,
  onRefresh,
  onToast,
}: BorrowsTabProps) {
  const canManage =
    user.role === "ADMIN" || user.role === "PRINCIPAL" || user.role === "STAFF";
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [returnTarget, setReturnTarget] = useState<BorrowRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    user_id: user.id,
    class_name: "",
    subject: "",
    lesson_period: "",
    purpose: "",
    borrow_date: today,
    due_date: tomorrow,
    auto_approve: canManage,
  });

  const [selectedItems, setSelectedItems] = useState<
    Array<{ equipment_id: number; quantity: number; note: string }>
  >([]);

  const [returnItemsState, setReturnItemsState] = useState<
    Record<number, { returned_qty: number; return_condition: "GOOD" | "DAMAGED" | "LOST" }>
  >({});
  const [returnNote, setReturnNote] = useState("");

  useEffect(() => {
    if (preselectedEquipment) {
      setSelectedItems([
        { equipment_id: preselectedEquipment.id, quantity: 1, note: "" },
      ]);
      setShowCreateModal(true);
      onClearPreselected();
    }
  }, [preselectedEquipment, onClearPreselected]);

  const availableEquipments = equipments.filter(
    (e) => e.available_qty > 0 && e.condition !== "BROKEN" && e.condition !== "DISPOSED"
  );

  const filtered = requests.filter((r) => {
    if (statusFilter === "OVERDUE") {
      if (!r.is_overdue) return false;
    } else if (statusFilter && r.status !== statusFilter) {
      return false;
    }
    const q = query.trim().toLowerCase();
    if (
      q &&
      !r.request_code.toLowerCase().includes(q) &&
      !(r.user_name || "").toLowerCase().includes(q) &&
      !r.class_name.toLowerCase().includes(q) &&
      !r.subject.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  function openCreateModal() {
    setForm({
      user_id: user.id,
      class_name: "",
      subject: "",
      lesson_period: "",
      purpose: "",
      borrow_date: today,
      due_date: tomorrow,
      auto_approve: canManage,
    });
    if (availableEquipments.length > 0) {
      setSelectedItems([
        { equipment_id: availableEquipments[0].id, quantity: 1, note: "" },
      ]);
    } else {
      setSelectedItems([]);
    }
    setShowCreateModal(true);
  }

  function addItemRow() {
    if (availableEquipments.length === 0) return;
    setSelectedItems((prev) => [
      ...prev,
      { equipment_id: availableEquipments[0].id, quantity: 1, note: "" },
    ]);
  }

  function removeItemRow(idx: number) {
    setSelectedItems((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleCreateBorrow(e: React.FormEvent) {
    e.preventDefault();
    if (selectedItems.length === 0) {
      onToast("Vui lòng chọn ít nhất 1 thiết bị", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/borrows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, items: selectedItems }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể tạo phiếu mượn", "error");
      } else {
        onToast(
          form.auto_approve && canManage
            ? "Đã tạo & xuất kho phiếu mượn thành công"
            : "Đã gửi phiếu đăng ký mượn (chờ duyệt)"
        );
        setShowCreateModal(false);
        onRefresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickAction(id: number, action: "approve" | "reject") {
    let return_note = "";
    if (action === "reject") {
      const reason = prompt("Nhập lý do từ chối phiếu mượn (không bắt buộc):");
      if (reason === null) return;
      return_note = reason;
    }
    const res = await fetch(`/api/borrows/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, return_note }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || "Thao tác thất bại", "error");
    } else {
      onToast(action === "approve" ? "Đã duyệt & xuất kho thiết bị" : "Đã từ chối phiếu mượn");
      onRefresh();
    }
  }

  function openReturnModal(req: BorrowRequest) {
    const map: Record<
      number,
      { returned_qty: number; return_condition: "GOOD" | "DAMAGED" | "LOST" }
    > = {};
    for (const item of req.items) {
      map[item.id] = { returned_qty: item.quantity, return_condition: "GOOD" };
    }
    setReturnItemsState(map);
    setReturnNote("");
    setReturnTarget(req);
  }

  async function handleConfirmReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTarget) return;
    setSubmitting(true);
    try {
      const payloadItems = returnTarget.items.map((item) => ({
        item_id: item.id,
        returned_qty: returnItemsState[item.id]?.returned_qty ?? item.quantity,
        return_condition: returnItemsState[item.id]?.return_condition ?? "GOOD",
      }));
      const res = await fetch(`/api/borrows/${returnTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "return",
          return_note: returnNote,
          items: payloadItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể xác nhận trả kho", "error");
      } else {
        onToast("Đã nhận trả thiết bị & cập nhật tồn kho!");
        setReturnTarget(null);
        onRefresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Sổ Mượn – Trả Thiết bị</h2>
          <p className="text-sm text-slate-500">
            {canManage
              ? "Duyệt phiếu đăng ký, xuất kho và theo dõi hạn trả của giáo viên"
              : "Đăng ký mượn thiết bị theo tiết học và theo dõi trạng thái duyệt"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/export?type=borrows"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <FileSpreadsheet className="w-4 h-4 text-blue-600" />
            Xuất Excel Sổ Mượn
          </a>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Tạo phiếu mượn
          </button>
        </div>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setStatusFilter(t.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                statusFilter === t.key
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm mã phiếu, GV, lớp..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Request Cards */}
      <div className="space-y-3">
        {filtered.map((req) => {
          const statusStyle = req.is_overdue
            ? { label: "Quá hạn trả", cls: "bg-rose-50 text-rose-700 border-rose-200", icon: Clock }
            : req.status === "PENDING"
            ? { label: "Chờ duyệt", cls: "bg-amber-50 text-amber-700 border-amber-200", icon: Clock }
            : req.status === "APPROVED"
            ? { label: "Đang mượn", cls: "bg-blue-50 text-blue-700 border-blue-200", icon: CheckCircle2 }
            : req.status === "RETURNED"
            ? { label: "Đã trả đủ", cls: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: CheckCircle2 }
            : { label: "Từ chối", cls: "bg-slate-100 text-slate-600 border-slate-200", icon: XCircle };

          const StatusIcon = statusStyle.icon;

          return (
            <div
              key={req.id}
              className={`bg-white rounded-2xl border p-4 shadow-xs ${
                req.is_overdue ? "border-rose-300" : "border-slate-200"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800">
                      {req.request_code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${statusStyle.cls}`}
                    >
                      <StatusIcon className="w-3.5 h-3.5" />
                      {statusStyle.label}
                    </span>
                    {req.class_name && (
                      <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                        Lớp {req.class_name}
                      </span>
                    )}
                    {req.lesson_period && (
                      <span className="text-xs text-slate-500">{req.lesson_period}</span>
                    )}
                  </div>

                  <p className="text-sm font-semibold text-slate-900 mt-1.5">
                    Giáo viên: {req.user_name}{" "}
                    <span className="font-normal text-slate-500">
                      ({req.user_department || "Giáo viên THCS"})
                    </span>
                  </p>
                  {(req.subject || req.purpose) && (
                    <p className="text-xs text-slate-600 mt-0.5">
                      {req.subject && <strong>{req.subject}: </strong>}
                      {req.purpose}
                    </p>
                  )}
                </div>

                <div className="text-xs text-slate-500 sm:text-right shrink-0 space-y-0.5">
                  <div>
                    Ngày mượn: <strong className="text-slate-700">{req.borrow_date}</strong>
                  </div>
                  <div>
                    Hạn trả:{" "}
                    <strong className={req.is_overdue ? "text-rose-600" : "text-slate-700"}>
                      {req.due_date}
                    </strong>
                  </div>
                  {req.return_date && (
                    <div>
                      Đã trả ngày: <strong className="text-emerald-700">{req.return_date}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Borrowed Items List */}
              <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                {req.items.map((it) => (
                  <div
                    key={it.id}
                    className="text-xs px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-1.5"
                  >
                    <span className="font-mono font-bold text-slate-600">
                      {it.equipment_code}
                    </span>
                    <span className="text-slate-800 font-medium">{it.equipment_name}</span>
                    <span className="font-bold text-blue-700">
                      ×{it.quantity} {it.equipment_unit}
                    </span>
                    {it.return_condition && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                        {it.return_condition === "GOOD"
                          ? "Trả tốt"
                          : it.return_condition === "CONSUMED"
                          ? "Đã tiêu hao"
                          : it.return_condition === "DAMAGED"
                          ? "Bị hỏng"
                          : "Bị mất"}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {req.return_note && (
                <p className="text-xs text-slate-500 mt-2 italic">
                  Ghi chú: {req.return_note}
                </p>
              )}

              {/* Actions Footer (Print + Staff/Admin Actions) */}
              <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  onClick={() => printBorrowSlip(req, schoolName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  In phiếu mượn
                </button>

                {canManage && (req.status === "PENDING" || req.status === "APPROVED") && (
                  <div className="flex flex-wrap gap-2">
                    {req.status === "PENDING" && (
                      <>
                        <button
                          onClick={() => handleQuickAction(req.id, "reject")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Từ chối
                        </button>
                        <button
                          onClick={() => handleQuickAction(req.id, "approve")}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Duyệt & Xuất kho
                        </button>
                      </>
                    )}
                    {req.status === "APPROVED" && (
                      <button
                        onClick={() => openReturnModal(req)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Xác nhận trả kho
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Chưa có phiếu mượn nào trong mục này.
          </div>
        )}
      </div>

      {/* Create Borrow Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl my-8 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">Tạo phiếu mượn thiết bị</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBorrow} className="p-5 space-y-4">
              {canManage && users.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Giáo viên mượn
                  </label>
                  <select
                    value={form.user_id}
                    onChange={(e) => setForm({ ...form, user_id: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} — {u.department || u.role}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lớp học (6-9) *
                  </label>
                  <input
                    required
                    value={form.class_name}
                    onChange={(e) => setForm({ ...form, class_name: e.target.value })}
                    placeholder="VD: 8A1, 9A2"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Môn học *
                  </label>
                  <input
                    required
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder="VD: KHTN 8 (Lý)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tiết dạy
                  </label>
                  <input
                    value={form.lesson_period}
                    onChange={(e) => setForm({ ...form, lesson_period: e.target.value })}
                    placeholder="VD: Tiết 2-3"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ngày mượn *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.borrow_date}
                    onChange={(e) => setForm({ ...form, borrow_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hạn trả *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.due_date}
                    min={form.borrow_date}
                    onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên bài thực hành / Mục đích sử dụng
                </label>
                <input
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                  placeholder="VD: Thực hành đo cường độ dòng điện..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {/* Equipment Picker */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Danh sách thiết bị mượn *
                  </label>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    + Thêm thiết bị
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {selectedItems.map((row, idx) => {
                    const eq = equipments.find((e) => e.id === row.equipment_id);
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <select
                          value={row.equipment_id}
                          onChange={(e) => {
                            const nextId = Number(e.target.value);
                            setSelectedItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, equipment_id: nextId } : it
                              )
                            );
                          }}
                          className="flex-1 px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                        >
                          {availableEquipments.map((e) => (
                            <option key={e.id} value={e.id}>
                              [{e.code}] {e.name} (còn {e.available_qty} {e.unit})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={eq?.available_qty || 99}
                          value={row.quantity}
                          onChange={(e) => {
                            const qty = Math.max(1, Number(e.target.value));
                            setSelectedItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, quantity: qty } : it
                              )
                            );
                          }}
                          className="w-16 px-2 py-2 rounded-xl border border-slate-300 text-xs text-center"
                        />
                        {selectedItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeItemRow(idx)}
                            className="p-2 rounded-lg hover:bg-rose-50 text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {canManage && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.auto_approve}
                    onChange={(e) =>
                      setForm({ ...form, auto_approve: e.target.checked })
                    }
                    className="rounded border-slate-300"
                  />
                  Duyệt và trừ kho ngay lập tức (dành cho Cán bộ thiết bị xuất trực tiếp)
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Đang gửi..." : "Lưu phiếu mượn"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Return Modal */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg my-8 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">
                Xác nhận trả kho — {returnTarget.request_code}
              </h3>
              <button
                onClick={() => setReturnTarget(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmReturn} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Kiểm tra tình trạng từng thiết bị giáo viên <strong>{returnTarget.user_name}</strong> bàn giao lại:
              </p>

              <div className="space-y-3">
                {returnTarget.items.map((item) => {
                  const st = returnItemsState[item.id] || {
                    returned_qty: item.quantity,
                    return_condition: "GOOD" as const,
                  };
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-800">
                          [{item.equipment_code}] {item.equipment_name}
                        </span>
                        <span className="text-xs font-bold text-slate-600">
                          Mượn: {item.quantity} {item.equipment_unit}
                        </span>
                      </div>

                      {item.equipment_type === "CONSUMABLE" ? (
                        <p className="text-xs text-purple-700 font-medium">
                          Vật tư / hóa chất tiêu hao — tự động ghi nhận đã sử dụng hết.
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">
                              Số lượng trả
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={item.quantity}
                              value={st.returned_qty}
                              onChange={(e) =>
                                setReturnItemsState((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...st,
                                    returned_qty: Math.min(
                                      item.quantity,
                                      Math.max(0, Number(e.target.value))
                                    ),
                                  },
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">
                              Tình trạng khi trả
                            </label>
                            <select
                              value={st.return_condition}
                              onChange={(e) =>
                                setReturnItemsState((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...st,
                                    return_condition: e.target.value as
                                      | "GOOD"
                                      | "DAMAGED"
                                      | "LOST",
                                  },
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                            >
                              <option value="GOOD">Nguyên vẹn (Tốt)</option>
                              <option value="DAMAGED">Bị hỏng (Chuyển bảo trì)</option>
                              <option value="LOST">Thất lạc / Mất</option>
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú nhận trả
                </label>
                <input
                  value={returnNote}
                  onChange={(e) => setReturnNote(e.target.value)}
                  placeholder="VD: Đủ số lượng, đã vệ sinh sạch sẽ..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReturnTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Đang xử lý..." : "Hoàn tất trả kho"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
