"use client";

import { useState } from "react";
import {
  ClipboardCheck,
  Download,
  Edit3,
  FileSpreadsheet,
  FolderPlus,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
  Trash2,
  Upload,
  Wrench,
  X,
  ClipboardPlus,
} from "lucide-react";
import type { Category, Equipment, User } from "@/lib/types";
import { printBatchQrSheet } from "@/lib/print-batch-qr";
import QrLabelModal from "./QrLabelModal";
import AuditModal from "./AuditModal";

interface EquipmentsTabProps {
  equipments: Equipment[];
  categories: Category[];
  user: User;
  schoolName: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onRefresh: () => void;
  onOpenScanner: () => void;
  onQuickBorrow: (equipment: Equipment) => void;
  onQuickReportIssue: (equipment: Equipment) => void;
  onToast: (msg: string, type?: "success" | "error") => void;
}

const CONDITION_MAP: Record<string, { label: string; cls: string }> = {
  GOOD: { label: "Tốt", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  MAINTENANCE: { label: "Cần bảo trì", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  BROKEN: { label: "Hỏng", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  DISPOSED: { label: "Đã thanh lý", cls: "bg-slate-100 text-slate-600 border-slate-200" },
};

export default function EquipmentsTab({
  equipments,
  categories,
  user,
  schoolName,
  searchQuery,
  onSearchChange,
  onRefresh,
  onOpenScanner,
  onQuickBorrow,
  onQuickReportIssue,
  onToast,
}: EquipmentsTabProps) {
  const canManage =
    user.role === "ADMIN" || user.role === "PRINCIPAL" || user.role === "STAFF";
  const [catFilter, setCatFilter] = useState("");
  const [condFilter, setCondFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [qrEquipment, setQrEquipment] = useState<Equipment | null>(null);
  const [editingEq, setEditingEq] = useState<Equipment | null>(null);
  const [showEqModal, setShowEqModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Equipment form state
  const [form, setForm] = useState({
    code: "",
    name: "",
    category_id: categories[0]?.id || 1,
    type: "REUSABLE" as "REUSABLE" | "CONSUMABLE",
    unit: "Bộ",
    total_qty: 1,
    available_qty: 1,
    location: "",
    condition: "GOOD" as "GOOD" | "MAINTENANCE" | "BROKEN" | "DISPOSED",
    purchase_year: new Date().getFullYear(),
    unit_price: 0,
    notes: "",
  });

  // Category form state
  const [catForm, setCatForm] = useState({
    name: "",
    code: "",
    description: "",
    color: "#2563eb",
  });

  const filtered = equipments.filter((eq) => {
    const q = searchQuery.trim().toLowerCase();
    if (
      q &&
      !eq.name.toLowerCase().includes(q) &&
      !eq.code.toLowerCase().includes(q) &&
      !eq.location.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (catFilter && String(eq.category_id) !== catFilter) return false;
    if (condFilter && eq.condition !== condFilter) return false;
    if (typeFilter && eq.type !== typeFilter) return false;
    return true;
  });

  function openAddModal() {
    setEditingEq(null);
    setForm({
      code: "",
      name: "",
      category_id: categories[0]?.id || 1,
      type: "REUSABLE",
      unit: "Bộ",
      total_qty: 1,
      available_qty: 1,
      location: "",
      condition: "GOOD",
      purchase_year: new Date().getFullYear(),
      unit_price: 0,
      notes: "",
    });
    setShowEqModal(true);
  }

  function openEditModal(eq: Equipment) {
    setEditingEq(eq);
    setForm({
      code: eq.code,
      name: eq.name,
      category_id: eq.category_id,
      type: eq.type,
      unit: eq.unit,
      total_qty: eq.total_qty,
      available_qty: eq.available_qty,
      location: eq.location,
      condition: eq.condition,
      purchase_year: eq.purchase_year,
      unit_price: eq.unit_price,
      notes: eq.notes,
    });
    setShowEqModal(true);
  }

  async function handleSaveEquipment(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingEq ? `/api/equipments/${editingEq.id}` : "/api/equipments";
      const method = editingEq ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể lưu thiết bị", "error");
      } else {
        onToast(editingEq ? "Đã cập nhật thiết bị" : "Đã thêm thiết bị mới vào kho");
        setShowEqModal(false);
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(eq: Equipment) {
    if (!confirm(`Bạn có chắc muốn xóa thiết bị "${eq.name}" (${eq.code})?`)) return;
    const res = await fetch(`/api/equipments/${eq.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || "Không thể xóa thiết bị", "error");
    } else {
      onToast("Đã xóa thiết bị khỏi kho");
      onRefresh();
    }
  }

  async function handleImportExcel(e: React.FormEvent) {
    e.preventDefault();
    if (!importFile) {
      onToast("Vui lòng chọn tệp Excel (.xlsx, .xls hoặc .csv)", "error");
      return;
    }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", importFile);
      const res = await fetch("/api/equipments/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Nhập Excel thất bại", "error");
      } else {
        onToast(data.message || "Nhập danh sách thiết bị thành công!");
        setImportFile(null);
        setShowImportModal(false);
        onRefresh();
      }
    } catch {
      onToast("Lỗi kết nối khi tải tệp Excel", "error");
    } finally {
      setImporting(false);
    }
  }

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(catForm),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể thêm bộ môn", "error");
      } else {
        onToast("Đã thêm danh mục bộ môn mới");
        setCatForm({ name: "", code: "", description: "", color: "#2563eb" });
        setShowCatModal(false);
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Kho Thiết bị THCS</h2>
          <p className="text-sm text-slate-500">
            Hiển thị {filtered.length} / {equipments.length} đầu mục thiết bị
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={onOpenScanner}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <ScanLine className="w-4 h-4 text-blue-600" />
            Quét QR
          </button>
          <button
            onClick={() => {
              const targetList =
                selectedIds.length > 0
                  ? filtered.filter((e) => selectedIds.includes(e.id))
                  : filtered;
              if (targetList.length === 0) {
                onToast("Không có thiết bị nào để in mã QR", "error");
                return;
              }
              printBatchQrSheet(targetList, schoolName);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4 text-indigo-600" />
            In hàng loạt QR ({selectedIds.length > 0 ? selectedIds.length : filtered.length})
          </button>
          {canManage && (
            <button
              onClick={() => setShowAuditModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4 text-indigo-600" />
              Kiểm kê cuối năm (QR)
            </button>
          )}
          <a
            href="/api/export?type=equipments"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Xuất Excel
          </a>
          {canManage && (
            <>
              <button
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-4 h-4 text-emerald-600" />
                Nhập từ Excel
              </button>
              <button
                onClick={() => setShowCatModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <FolderPlus className="w-4 h-4 text-indigo-600" />
                Thêm bộ môn
              </button>
              <button
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                Thêm thiết bị
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm theo tên, mã TB, vị trí tủ..."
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

        <select
          value={condFilter}
          onChange={(e) => setCondFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Tất cả tình trạng</option>
          <option value="GOOD">Tốt</option>
          <option value="MAINTENANCE">Cần bảo trì</option>
          <option value="BROKEN">Hỏng</option>
          <option value="DISPOSED">Đã thanh lý</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Tất cả phân loại</option>
          <option value="REUSABLE">Thiết bị tái sử dụng</option>
          <option value="CONSUMABLE">Hóa chất / Vật tư tiêu hao</option>
        </select>
      </div>

      {/* Responsive Table (Desktop) + Cards (Mobile) */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600 uppercase">
                <th className="pl-4 pr-1 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={
                      filtered.length > 0 &&
                      filtered.every((e) => selectedIds.includes(e.id))
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(filtered.map((x) => x.id));
                      } else {
                        setSelectedIds([]);
                      }
                    }}
                    className="rounded border-slate-300 cursor-pointer"
                  />
                </th>
                <th className="px-4 py-3">Mã / Tên thiết bị</th>
                <th className="px-4 py-3">Bộ môn</th>
                <th className="px-4 py-3 text-center">Tồn kho</th>
                <th className="px-4 py-3">Vị trí lưu trữ</th>
                <th className="px-4 py-3">Tình trạng</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((eq) => {
                const cond = CONDITION_MAP[eq.condition] || CONDITION_MAP.GOOD;
                return (
                  <tr key={eq.id} className="hover:bg-slate-50/70 transition">
                    <td className="pl-4 pr-1 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(eq.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIds((prev) => [...prev, eq.id]);
                          } else {
                            setSelectedIds((prev) => prev.filter((id) => id !== eq.id));
                          }
                        }}
                        className="rounded border-slate-300 cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                          {eq.code}
                        </span>
                        {eq.type === "CONSUMABLE" && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">
                            Tiêu hao
                          </span>
                        )}
                      </div>
                      <div className="font-medium text-slate-900 mt-1">{eq.name}</div>
                      {eq.notes && (
                        <div className="text-xs text-slate-500 truncate max-w-xs">
                          {eq.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: eq.category_color || "#2563eb" }}
                        />
                        {eq.category_name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`font-bold ${
                          eq.available_qty === 0 ? "text-rose-600" : "text-emerald-600"
                        }`}
                      >
                        {eq.available_qty}
                      </span>
                      <span className="text-slate-400"> / {eq.total_qty}</span>
                      <div className="text-[11px] text-slate-500">{eq.unit}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {eq.location || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border ${cond.cls}`}
                      >
                        {cond.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          title="Xem & In mã QR"
                          onClick={() => setQrEquipment(eq)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        {eq.available_qty > 0 && eq.condition !== "BROKEN" && eq.condition !== "DISPOSED" && (
                          <button
                            title="Đăng ký mượn nhanh"
                            onClick={() => onQuickBorrow(eq)}
                            className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 cursor-pointer"
                          >
                            <ClipboardPlus className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          title="Báo hỏng / bảo trì"
                          onClick={() => onQuickReportIssue(eq)}
                          className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600 cursor-pointer"
                        >
                          <Wrench className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              title="Chỉnh sửa"
                              onClick={() => openEditModal(eq)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              title="Xóa thiết bị"
                              onClick={() => handleDelete(eq)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    Không tìm thấy thiết bị phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {filtered.map((eq) => {
            const cond = CONDITION_MAP[eq.condition] || CONDITION_MAP.GOOD;
            return (
              <div key={eq.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {eq.code}
                      </span>
                      <span className="text-xs text-slate-500">{eq.category_name}</span>
                    </div>
                    <h4 className="font-semibold text-slate-900 text-sm mt-1">{eq.name}</h4>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${cond.cls}`}
                  >
                    {cond.label}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>📍 {eq.location || "Chưa rõ vị trí"}</span>
                  <span>
                    Sẵn:{" "}
                    <strong className="text-emerald-600">
                      {eq.available_qty}/{eq.total_qty}
                    </strong>{" "}
                    {eq.unit}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    onClick={() => setQrEquipment(eq)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" /> Mã QR
                  </button>
                  {eq.available_qty > 0 && eq.condition !== "BROKEN" && (
                    <button
                      onClick={() => onQuickBorrow(eq)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-medium cursor-pointer"
                    >
                      <ClipboardPlus className="w-3.5 h-3.5" /> Mượn
                    </button>
                  )}
                  <button
                    onClick={() => onQuickReportIssue(eq)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-700 text-xs font-medium cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" /> Báo hỏng
                  </button>
                  {canManage && (
                    <button
                      onClick={() => openEditModal(eq)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Sửa
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <p className="p-8 text-center text-sm text-slate-500">
              Không tìm thấy thiết bị phù hợp.
            </p>
          )}
        </div>
      </div>

      {/* QR Code Label Modal */}
      <QrLabelModal equipment={qrEquipment} onClose={() => setQrEquipment(null)} />

      {/* Year-End QR Audit Modal */}
      <AuditModal
        open={showAuditModal}
        onClose={() => setShowAuditModal(false)}
        equipments={equipments}
        schoolName={schoolName}
        user={user}
        onToast={onToast}
      />

      {/* Add/Edit Equipment Modal */}
      {showEqModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg my-8 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">
                {editingEq ? "Chỉnh sửa thiết bị" : "Thêm thiết bị mới"}
              </h3>
              <button
                onClick={() => setShowEqModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEquipment} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mã thiết bị *
                  </label>
                  <input
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="VD: VL-005"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên thiết bị *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="VD: Kính hiển vi quang học..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Bộ môn *
                  </label>
                  <select
                    value={form.category_id}
                    onChange={(e) =>
                      setForm({ ...form, category_id: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phân loại
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        type: e.target.value as "REUSABLE" | "CONSUMABLE",
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="REUSABLE">Thiết bị tái sử dụng</option>
                    <option value="CONSUMABLE">Hóa chất / Vật tư tiêu hao</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đơn vị tính
                  </label>
                  <input
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tổng số lượng
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.total_qty}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value));
                      setForm({
                        ...form,
                        total_qty: val,
                        available_qty: editingEq ? Math.min(val, form.available_qty) : val,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sẵn sàng
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={form.total_qty}
                    value={form.available_qty}
                    onChange={(e) =>
                      setForm({ ...form, available_qty: Math.max(0, Number(e.target.value)) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vị trí lưu trữ (Tủ / Phòng)
                  </label>
                  <input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="VD: Tủ A1 - Phòng KHTN"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tình trạng
                  </label>
                  <select
                    value={form.condition}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        condition: e.target.value as
                          | "GOOD"
                          | "MAINTENANCE"
                          | "BROKEN"
                          | "DISPOSED",
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="GOOD">Tốt</option>
                    <option value="MAINTENANCE">Cần bảo trì</option>
                    <option value="BROKEN">Hỏng</option>
                    <option value="DISPOSED">Đã thanh lý</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Năm nhập kho
                  </label>
                  <input
                    type="number"
                    value={form.purchase_year}
                    onChange={(e) =>
                      setForm({ ...form, purchase_year: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Đơn giá (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={form.unit_price}
                    onChange={(e) =>
                      setForm({ ...form, unit_price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú kỹ thuật
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Phụ kiện đi kèm, hướng dẫn bảo quản..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEqModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "Đang lưu..." : editingEq ? "Lưu thay đổi" : "Thêm thiết bị"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Excel Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                Nhập hàng loạt thiết bị từ Excel
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleImportExcel} className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 space-y-2">
                <p className="text-xs text-blue-900 font-medium">
                  Bước 1: Tải file Excel mẫu chuẩn THCS để điền danh sách thiết bị của trường (nếu trùng Mã thiết bị hệ thống sẽ tự cập nhật).
                </p>
                <a
                  href="/api/equipments/template"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-300 text-blue-700 hover:bg-blue-100 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải file Excel mẫu (.xlsx)
                </a>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Bước 2: Chọn tệp Excel (.xlsx, .xls) hoặc .csv *
                </label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  required
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 border border-slate-300 rounded-xl p-1.5 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Hỗ trợ các cột: <em>Mã thiết bị, Tên thiết bị, Bộ môn, Loại, ĐVT, Tổng SL, Vị trí, Tình trạng, Năm nhập, Đơn giá, Ghi chú</em>.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={importing || !importFile}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  {importing ? "Đang nhập..." : "Bắt đầu nhập"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Category Modal */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">Thêm danh mục bộ môn</h3>
              <button
                onClick={() => setShowCatModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên bộ môn *
                </label>
                <input
                  required
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  placeholder="VD: Âm nhạc & Mỹ thuật"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mã viết tắt *
                  </label>
                  <input
                    required
                    value={catForm.code}
                    onChange={(e) => setCatForm({ ...catForm, code: e.target.value })}
                    placeholder="VD: AN-MT"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Màu nhận diện
                  </label>
                  <input
                    type="color"
                    value={catForm.color}
                    onChange={(e) => setCatForm({ ...catForm, color: e.target.value })}
                    className="w-full h-10 p-1 rounded-xl border border-slate-300 cursor-pointer"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mô tả
                </label>
                <input
                  value={catForm.description}
                  onChange={(e) =>
                    setCatForm({ ...catForm, description: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCatModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Lưu bộ môn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
