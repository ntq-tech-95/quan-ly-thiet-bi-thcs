"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Printer,
  ScanLine,
  Trash2,
  X,
} from "lucide-react";
import type { Equipment, User } from "@/lib/types";
import { printAuditReport, type AuditRecord } from "@/lib/print-audit-report";
import QrScannerModal from "./QrScannerModal";

interface AuditModalProps {
  open: boolean;
  onClose: () => void;
  equipments: Equipment[];
  schoolName: string;
  user: User;
  onToast: (msg: string, type?: "success" | "error") => void;
}

export default function AuditModal({
  open,
  onClose,
  equipments,
  schoolName,
  user,
  onToast,
}: AuditModalProps) {
  const curYear = new Date().getFullYear();
  const [schoolYear, setSchoolYear] = useState(`${curYear}-${curYear + 1}`);
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [activeEq, setActiveEq] = useState<Equipment | null>(null);
  const [actualQty, setActualQty] = useState(0);
  const [status, setStatus] = useState<"MATCH" | "MISSING" | "DAMAGED">("MATCH");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const loadAudits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/audit?school_year=${encodeURIComponent(schoolYear)}`);
      if (res.ok) {
        const data = await res.json();
        setAudits(data.audits || []);
      }
    } finally {
      setLoading(false);
    }
  }, [schoolYear]);

  useEffect(() => {
    if (open) loadAudits();
  }, [open, loadAudits]);

  if (!open) return null;

  const auditMap = new Map(audits.map((a) => [a.equipment_id, a]));
  const pct =
    equipments.length > 0 ? Math.round((audits.length / equipments.length) * 100) : 0;

  function openQuickCheck(eq: Equipment) {
    const existing = auditMap.get(eq.id);
    setActiveEq(eq);
    setActualQty(existing ? existing.actual_qty : eq.total_qty);
    setStatus(existing ? existing.status : "MATCH");
    setNote(existing ? existing.note : "");
  }

  function handleQrDetected(code: string) {
    const found = equipments.find((e) => e.code.toLowerCase() === code.toLowerCase());
    if (!found) {
      onToast(`Không tìm thấy thiết bị có mã "${code}" trong kho`, "error");
      return;
    }
    openQuickCheck(found);
  }

  async function handleSaveAudit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeEq) return;
    setSaving(true);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          school_year: schoolYear,
          equipment_id: activeEq.id,
          actual_qty: actualQty,
          status,
          note,
        }),
      });
      if (res.ok) {
        onToast(`Đã ghi nhận kiểm kê [${activeEq.code}] ${activeEq.name}`);
        setActiveEq(null);
        loadAudits();
      } else {
        onToast("Không thể lưu kiểm kê", "error");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickMatch(eq: Equipment) {
    const res = await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        school_year: schoolYear,
        equipment_id: eq.id,
        actual_qty: eq.total_qty,
        status: "MATCH",
        note: "",
      }),
    });
    if (res.ok) {
      onToast(`✓ Đủ ${eq.total_qty} ${eq.unit} — [${eq.code}] ${eq.name}`);
      loadAudits();
    }
  }

  async function handleResetAudit() {
    if (!confirm(`Xóa toàn bộ kết quả kiểm kê năm học ${schoolYear} để kiểm lại từ đầu?`)) return;
    const res = await fetch(`/api/audit?school_year=${encodeURIComponent(schoolYear)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onToast(`Đã làm mới kỳ kiểm kê ${schoolYear}`);
      loadAudits();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Kiểm kê Thiết bị Cuối Năm học (Quét mã QR)
              </h3>
              <p className="text-xs text-slate-500">
                Đã kiểm kê <strong>{audits.length} / {equipments.length}</strong> đầu mục ({pct}%)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={schoolYear}
              onChange={(e) => setSchoolYear(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
            >
              <option value={`${curYear - 1}-${curYear}`}>Năm học {curYear - 1}-{curYear}</option>
              <option value={`${curYear}-${curYear + 1}`}>Năm học {curYear}-{curYear + 1}</option>
              <option value={`${curYear + 1}-${curYear + 2}`}>Năm học {curYear + 1}-{curYear + 2}</option>
            </select>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Progress + Actions */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5">
          <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              <ScanLine className="w-4 h-4" />
              Quét mã QR để kiểm kê
            </button>

            <div className="flex flex-wrap gap-2">
              <a
                href={`/api/export?type=audit&school_year=${encodeURIComponent(schoolYear)}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Xuất Excel Kiểm kê
              </a>
              <button
                onClick={() => printAuditReport(schoolYear, equipments, audits, schoolName)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-4 h-4 text-blue-600" />
                In Biên bản A4
              </button>
              {user.role === "ADMIN" && audits.length > 0 && (
                <button
                  onClick={handleResetAudit}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Làm mới kỳ này
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Active Scanned Equipment Quick Form */}
        {activeEq && (
          <form
            onSubmit={handleSaveAudit}
            className="mx-5 mt-4 p-4 rounded-2xl bg-blue-50 border border-blue-200 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-blue-950">
                Kiểm đếm: [{activeEq.code}] {activeEq.name} (Sổ sách: {activeEq.total_qty} {activeEq.unit})
              </div>
              <button
                type="button"
                onClick={() => setActiveEq(null)}
                className="text-xs text-blue-700 hover:underline cursor-pointer"
              >
                Đóng
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-blue-900 mb-1">
                  Số lượng thực tế đếm được
                </label>
                <input
                  type="number"
                  min={0}
                  value={actualQty}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value));
                    setActualQty(val);
                    if (val < activeEq.total_qty && status === "MATCH") {
                      setStatus("MISSING");
                    } else if (val === activeEq.total_qty && status === "MISSING") {
                      setStatus("MATCH");
                    }
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-blue-300 bg-white text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-blue-900 mb-1">
                  Kết luận kiểm kê
                </label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as "MATCH" | "MISSING" | "DAMAGED")
                  }
                  className="w-full px-3 py-1.5 rounded-xl border border-blue-300 bg-white text-sm"
                >
                  <option value="MATCH">Đủ số lượng / Tốt</option>
                  <option value="MISSING">Thiếu số lượng</option>
                  <option value="DAMAGED">Có hư hỏng</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-blue-900 mb-1">
                  Ghi chú kiểm kê
                </label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="VD: Đề nghị thanh lý 1 bộ..."
                  className="w-full px-3 py-1.5 rounded-xl border border-blue-300 bg-white text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                {saving ? "Đang lưu..." : "Lưu kết quả kiểm kê"}
              </button>
            </div>
          </form>
        )}

        {/* Audit List */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <p className="text-center text-sm text-slate-500 py-8">Đang tải dữ liệu kiểm kê...</p>
          ) : equipments.length === 0 ? (
            <p className="text-center text-sm text-slate-500 py-8">
              Kho chưa có thiết bị nào để kiểm kê.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
              {equipments.map((eq) => {
                const rec = auditMap.get(eq.id);
                return (
                  <div
                    key={eq.id}
                    className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      rec ? "bg-emerald-50/30" : "bg-white"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {eq.code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">{eq.name}</span>
                        {rec && (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              rec.status === "MATCH"
                                ? "bg-emerald-100 text-emerald-700"
                                : rec.status === "MISSING"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {rec.status === "MATCH"
                              ? `Đủ (${rec.actual_qty}/${eq.total_qty})`
                              : rec.status === "MISSING"
                              ? `Thiếu (${rec.actual_qty}/${eq.total_qty})`
                              : `Hư hỏng (${rec.actual_qty}/${eq.total_qty})`}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {eq.category_name} • Sổ sách: <strong>{eq.total_qty}</strong> {eq.unit}
                        {eq.location ? ` • ${eq.location}` : ""}
                        {rec?.note ? ` • Ghi chú: ${rec.note}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!rec && (
                        <button
                          onClick={() => handleQuickMatch(eq)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          ✓ Đủ ({eq.total_qty})
                        </button>
                      )}
                      <button
                        onClick={() => openQuickCheck(eq)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        {rec ? "Sửa kiểm kê" : "Nhập SL / Báo thiếu"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
}
