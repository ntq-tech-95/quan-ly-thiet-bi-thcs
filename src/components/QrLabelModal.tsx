"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer, X } from "lucide-react";
import type { Equipment } from "@/lib/types";

interface QrLabelModalProps {
  equipment: Equipment | null;
  onClose: () => void;
}

export default function QrLabelModal({ equipment, onClose }: QrLabelModalProps) {
  const [dataUrl, setDataUrl] = useState("");

  useEffect(() => {
    if (!equipment) return;
    let active = true;
    QRCode.toDataURL(`EDUEQUIP:${equipment.code}`, {
      width: 280,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    }).then((url) => {
      if (active) setDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [equipment]);

  if (!equipment) return null;

  function handleDownload() {
    if (!dataUrl || !equipment) return;
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `QR-${equipment.code}.png`;
    link.click();
  }

  function handlePrint() {
    if (!dataUrl || !equipment) return;
    const win = window.open("", "_blank", "width=420,height=520");
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html lang="vi">
        <head>
          <meta charset="utf-8" />
          <title>Tem QR - ${equipment.code}</title>
          <style>
            body { font-family: "Segoe UI", Arial, sans-serif; display:flex; justify-content:center; align-items:center; min-height:100vh; margin:0; }
            .label { border:2px dashed #334155; border-radius:12px; padding:18px; width:280px; text-align:center; }
            .school { font-size:11px; font-weight:700; color:#2563eb; letter-spacing:0.5px; text-transform:uppercase; }
            .code { font-size:20px; font-weight:800; margin:6px 0 4px; color:#0f172a; }
            .name { font-size:13px; color:#334155; margin-bottom:10px; line-height:1.35; }
            img { width:190px; height:190px; display:block; margin:0 auto; }
            .meta { font-size:11px; color:#64748b; margin-top:8px; }
          </style>
        </head>
        <body>
          <div class="label">
            <div class="school">Trường THCS Nhơn Ninh - Phân Hiệu 2</div>
            <div class="code">${equipment.code}</div>
            <div class="name">${equipment.name}</div>
            <img src="${dataUrl}" alt="QR ${equipment.code}" />
            <div class="meta">${equipment.category_name || ""} • ${equipment.location || "Kho thiết bị"}</div>
            <div style="font-size:10px;color:#94a3b8;margin-top:6px;">EduEquip THCS • NTQ - TECH</div>
          </div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-900">Tem mã QR Thiết bị</h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 text-center">
          <div className="inline-block border-2 border-dashed border-slate-300 rounded-2xl p-4 bg-slate-50/50">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
              Trường THCS Nhơn Ninh - Phân Hiệu 2
            </p>
            <p className="text-xl font-bold text-slate-900 mt-1 font-mono">
              {equipment.code}
            </p>
            <p className="text-xs text-slate-600 mt-0.5 max-w-[220px] mx-auto">
              {equipment.name}
            </p>
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={`QR ${equipment.code}`}
                className="w-48 h-48 mx-auto my-3 rounded-lg bg-white p-1 border border-slate-200"
              />
            ) : (
              <div className="w-48 h-48 mx-auto my-3 rounded-lg bg-slate-100 animate-pulse" />
            )}
            <p className="text-xs text-slate-500">
              {equipment.category_name} • {equipment.location || "Chưa rõ vị trí"}
            </p>
            <p className="text-[10px] text-slate-400 mt-1">NTQ - TECH</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mt-5">
            <button
              onClick={handleDownload}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-medium cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Tải PNG
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              In tem dán
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
