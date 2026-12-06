"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Copy,
  Database,
  Download,
  GitBranch,
  Globe,
  KeyRound,
  Laptop,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Send,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wifi,
  X,
} from "lucide-react";
import type { User } from "@/lib/types";

export interface UpdateStatusInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  commitsBehind: number;
  changelog: string;
  source: string;
  statusNote: string;
  databaseEngine?: "postgresql" | "sqlite";
  canAutoPull: boolean;
  gitInfo?: {
    branch: string | null;
    commit: string | null;
    hasRemote: boolean;
    remoteUrl?: string;
  };
  settings: {
    schoolName: string;
    autoCheckUpdate: boolean;
    publicAutoApprove?: boolean;
    updateManifestUrl: string;
    teacherDirectory?: string;
    telegramBotToken?: string;
    telegramChatId?: string;
    cronRemindKey?: string;
  };
  checkedAt?: string;
}

interface UsersAndInstallTabProps {
  user: User;
  users: User[];
  updateInfo: UpdateStatusInfo | null;
  pwaUpdateReady: boolean;
  checkingUpdate: boolean;
  applyingUpdate: boolean;
  canInstallPwa: boolean;
  onCheckUpdate: () => void;
  onApplyUpdate: () => void;
  onInstallPwa: () => void;
  onRefresh: () => void;
  onToast: (msg: string, type?: "success" | "error") => void;
}

export default function UsersAndInstallTab({
  user,
  users,
  updateInfo,
  pwaUpdateReady,
  checkingUpdate,
  applyingUpdate,
  canInstallPwa,
  onCheckUpdate,
  onApplyUpdate,
  onInstallPwa,
  onRefresh,
  onToast,
}: UsersAndInstallTabProps) {
  const isAdmin = user.role === "ADMIN";
  const canManage =
    user.role === "ADMIN" || user.role === "PRINCIPAL" || user.role === "STAFF";

  const [showUserModal, setShowUserModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [userForm, setUserForm] = useState({
    username: "",
    full_name: "",
    password: "",
    role: "TEACHER" as "ADMIN" | "PRINCIPAL" | "STAFF" | "TEACHER",
    department: "Tổ Khoa học Tự nhiên (KHTN)",
    email: "",
    phone: "",
  });

  const [schoolName, setSchoolName] = useState(
    updateInfo?.settings.schoolName || "Trường THCS Nhơn Ninh - Phân Hiệu 2"
  );
  const [autoCheck, setAutoCheck] = useState(
    updateInfo?.settings.autoCheckUpdate ?? true
  );
  const [publicAutoApprove, setPublicAutoApprove] = useState(
    updateInfo?.settings.publicAutoApprove ?? true
  );
  const [manifestUrl, setManifestUrl] = useState(
    updateInfo?.settings.updateManifestUrl || ""
  );
  const [gitRemoteUrl, setGitRemoteUrl] = useState(
    updateInfo?.gitInfo?.remoteUrl || ""
  );
  const [teacherDirectory, setTeacherDirectory] = useState(
    updateInfo?.settings.teacherDirectory || ""
  );
  const [telegramBotToken, setTelegramBotToken] = useState(
    updateInfo?.settings.telegramBotToken || ""
  );
  const [telegramChatId, setTelegramChatId] = useState(
    updateInfo?.settings.telegramChatId || ""
  );
  const [sendingRemind, setSendingRemind] = useState(false);

  // Change password state
  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [pwSaving, setPwSaving] = useState(false);

  // Reset demo data modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetPassword, setResetPassword] = useState("");
  const [keepCategories, setKeepCategories] = useState(true);
  const [resetting, setResetting] = useState(false);

  // Restore JSON backup modal state
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restorePassword, setRestorePassword] = useState("");
  const [restoring, setRestoring] = useState(false);

  // Admin reset password / edit role for another user
  const [editUserTarget, setEditUserTarget] = useState<User | null>(null);
  const [editUserForm, setEditUserForm] = useState({
    role: "TEACHER" as "ADMIN" | "PRINCIPAL" | "STAFF" | "TEACHER",
    department: "",
    newPassword: "",
  });
  const [updatingUser, setUpdatingUser] = useState(false);

  // Network Wi-Fi & QR Poster state
  const [networkInfo, setNetworkInfo] = useState<{
    primaryUrl: string;
    addresses: Array<{ name: string; ip: string; url: string }>;
  } | null>(null);
  const [portalQrUrl, setPortalQrUrl] = useState("");
  const [customShareUrl, setCustomShareUrl] = useState("");

  useEffect(() => {
    const isPublicHost =
      typeof window !== "undefined" &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1";

    fetch("/api/system/network")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setNetworkInfo(data);
          setCustomShareUrl(isPublicHost ? window.location.origin : data.primaryUrl);
        } else if (isPublicHost) {
          setCustomShareUrl(window.location.origin);
        }
      })
      .catch(() => {
        if (isPublicHost) setCustomShareUrl(window.location.origin);
      });
  }, []);

  useEffect(() => {
    const target = customShareUrl.trim() || networkInfo?.primaryUrl;
    if (!target) return;
    let active = true;
    QRCode.toDataURL(target, {
      width: 260,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    }).then((url) => {
      if (active) setPortalQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [customShareUrl, networkInfo]);

  function handleCopyUrl(url: string) {
    navigator.clipboard?.writeText(url).then(() => {
      onToast(`Đã sao chép địa chỉ: ${url}`);
    });
  }

  function handlePrintPortalPoster() {
    const targetUrl = customShareUrl.trim() || networkInfo?.primaryUrl || "http://localhost:3000";
    if (!portalQrUrl) return;
    const win = window.open("", "_blank", "width=760,height=900");
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html lang="vi">
        <head>
          <meta charset="utf-8" />
          <title>Tờ dán QR Mượn Thiết bị - ${schoolName}</title>
          <style>
            @page { size: A4 portrait; margin: 18mm; }
            body { font-family: "Segoe UI", Arial, sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; background:#fff; }
            .poster { border: 4px solid #2563eb; border-radius: 24px; padding: 36px 32px; width: 520px; text-align: center; }
            .school { font-size: 16px; font-weight: 800; color: #1d4ed8; text-transform: uppercase; letter-spacing: 0.6px; }
            .title { font-size: 28px; font-weight: 900; color: #0f172a; margin: 12px 0 8px; }
            .subtitle { font-size: 15px; color: #475569; margin-bottom: 24px; }
            .qr-wrap { display: inline-block; padding: 14px; border: 2px dashed #94a3b8; border-radius: 20px; background: #f8fafc; }
            .qr-wrap img { width: 260px; height: 260px; display: block; }
            .url { font-family: monospace; font-size: 16px; font-weight: 700; color: #1e293b; background: #eff6ff; border: 1px solid #bfdbfe; padding: 10px 16px; border-radius: 12px; margin: 20px auto; display: inline-block; }
            .steps { text-align: left; background: #f8fafc; border-radius: 16px; padding: 16px 20px; font-size: 14px; color: #334155; line-height: 1.7; }
            .author { margin-top: 20px; font-size: 12px; color: #64748b; }
          </style>
        </head>
        <body>
          <div class="poster">
            <div class="school">${schoolName}</div>
            <div class="title">QUÉT MÃ QR MƯỢN THIẾT BỊ</div>
            <div class="subtitle">Giáo viên chỉ cần nhập Họ tên &amp; Chọn thiết bị — Không cần đăng nhập</div>
            <div class="qr-wrap">
              <img src="${portalQrUrl}" alt="QR Mượn thiết bị" />
            </div>
            <div><span class="url">${targetUrl}</span></div>
            <div class="steps">
              <strong>Hướng dẫn nhanh cho Giáo viên:</strong><br/>
              1. Kết nối Wi-Fi nhà trường trên điện thoại (hoặc mở liên kết trên).<br/>
              2. Mở Camera / Zalo quét mã QR phía trên.<br/>
              3. Chọn thiết bị cần mượn → nhập Họ và tên → bấm <strong>Xác nhận Mượn Ngay</strong>.
            </div>
            <div class="author">Hệ thống Quản lý Phòng Thiết bị EduEquip THCS • Tác giả: <strong>NTQ - TECH</strong></div>
          </div>
          <script>window.onload = () => { setTimeout(() => window.print(), 250); };</script>
        </body>
      </html>
    `);
    win.document.close();
  }

  async function handleSaveGitRemote(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/system/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_remote", gitRemoteUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể gắn kho GitHub", "error");
      } else {
        onToast(data.message || "Đã lưu kho GitHub!");
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      onToast("Mật khẩu mới nhập lại không khớp", "error");
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Đổi mật khẩu thất bại", "error");
      } else {
        onToast("Đổi mật khẩu thành công!");
        setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      }
    } finally {
      setPwSaving(false);
    }
  }

  async function handleRestoreBackup(e: React.FormEvent) {
    e.preventDefault();
    if (!restoreFile) {
      onToast("Vui lòng chọn tệp sao lưu .json", "error");
      return;
    }
    setRestoring(true);
    try {
      const fd = new FormData();
      fd.append("file", restoreFile);
      fd.append("password", restorePassword);
      const res = await fetch("/api/system/restore", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Khôi phục CSDL thất bại", "error");
      } else {
        onToast(data.message || "Khôi phục CSDL thành công!");
        setRestoreFile(null);
        setRestorePassword("");
        setShowRestoreModal(false);
        onRefresh();
      }
    } finally {
      setRestoring(false);
    }
  }

  function openEditUserModal(target: User) {
    setEditUserTarget(target);
    setEditUserForm({
      role: target.role,
      department: target.department || "",
      newPassword: "",
    });
  }

  async function handleUpdateOtherUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editUserTarget) return;
    setUpdatingUser(true);
    try {
      const res = await fetch(`/api/users/${editUserTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editUserForm),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Cập nhật tài khoản thất bại", "error");
      } else {
        onToast(data.message || "Đã cập nhật tài khoản!");
        setEditUserTarget(null);
        onRefresh();
      }
    } finally {
      setUpdatingUser(false);
    }
  }

  async function handleResetDemo(e: React.FormEvent) {
    e.preventDefault();
    setResetting(true);
    try {
      const res = await fetch("/api/system/reset-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: resetPassword, keepCategories }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể xóa dữ liệu mẫu", "error");
      } else {
        onToast(data.message || "Đã xóa sạch dữ liệu mẫu!");
        setResetPassword("");
        setShowResetModal(false);
        onRefresh();
      }
    } finally {
      setResetting(false);
    }
  }

  async function handleSaveDirectoryAndTelegram(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/system/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_settings",
          teacherDirectory,
          telegramBotToken,
          telegramChatId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể lưu cấu hình", "error");
      } else {
        onToast("Đã lưu danh bạ giáo viên & cấu hình Telegram nhắc quá hạn!");
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTelegramNow() {
    setSendingRemind(true);
    try {
      const res = await fetch("/api/system/remind", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Gửi thông báo Telegram thất bại", "error");
      } else {
        onToast(data.message || "Đã gửi thông báo nhắc trả qua Telegram!");
      }
    } catch {
      onToast("Không thể kết nối Telegram", "error");
    } finally {
      setSendingRemind(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/system/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_settings",
          schoolName,
          autoCheckUpdate: autoCheck,
          publicAutoApprove,
          updateManifestUrl: manifestUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể lưu cấu hình", "error");
      } else {
        onToast("Đã lưu cài đặt trường học & tự động cập nhật!");
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userForm),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || "Không thể tạo tài khoản", "error");
      } else {
        onToast(`Đã tạo tài khoản "${userForm.username}" thành công`);
        setShowUserModal(false);
        setUserForm({
          username: "",
          full_name: "",
          password: "",
          role: "TEACHER",
          department: "Tổ Khoa học Tự nhiên (KHTN)",
          email: "",
          phone: "",
        });
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteUser(target: User) {
    if (!confirm(`Xóa tài khoản "${target.full_name}" (${target.username})?`)) return;
    const res = await fetch(`/api/users/${target.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || "Không thể xóa tài khoản", "error");
    } else {
      onToast("Đã xóa tài khoản");
      onRefresh();
    }
  }

  const hasAnyUpdate = Boolean(updateInfo?.hasUpdate) || pwaUpdateReady;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Cài đặt Hệ thống, Tự động Cập nhật & Tài khoản
        </h2>
        <p className="text-sm text-slate-500">
          Quản lý phiên bản phần mềm, cài đặt đa nền tảng (Web / Điện thoại / Windows) và phân quyền
        </p>
      </div>

      {/* Auto-Update Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                hasAnyUpdate
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-blue-50 text-blue-600"
              }`}
            >
              {hasAnyUpdate ? (
                <Sparkles className="w-5 h-5" />
              ) : (
                <RefreshCw className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-slate-900">
                  Tự động cập nhật phiên bản mới
                </h3>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  v{updateInfo?.currentVersion || "1.0.0"}
                </span>
                {hasAnyUpdate ? (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                    Có bản mới!
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Bản mới nhất
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {pwaUpdateReady
                  ? "Phiên bản giao diện mới đã tải sẵn trong nền. Bấm Cập nhật ngay để áp dụng."
                  : updateInfo?.statusNote ||
                    "Hệ thống sẽ tự động kiểm tra bản mới mỗi khi mở ứng dụng."}
              </p>
              {updateInfo?.changelog && (
                <pre className="mt-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 whitespace-pre-wrap font-mono">
                  {updateInfo.changelog}
                </pre>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              onClick={onCheckUpdate}
              disabled={checkingUpdate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${checkingUpdate ? "animate-spin" : ""}`}
              />
              {checkingUpdate ? "Đang kiểm tra..." : "Kiểm tra bản mới"}
            </button>
            <button
              onClick={onApplyUpdate}
              disabled={applyingUpdate}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold disabled:opacity-60 cursor-pointer shadow-xs ${
                hasAnyUpdate
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              <Download className="w-4 h-4" />
              {applyingUpdate
                ? "Đang cập nhật..."
                : hasAnyUpdate
                ? "Cập nhật ngay"
                : "Đồng bộ & làm mới"}
            </button>
          </div>
        </div>

        {isAdmin && (
          <form
            onSubmit={handleSaveSettings}
            className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3.5"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tên trường THCS hiển thị
              </label>
              <input
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="VD: Trường THCS Nguyễn Trãi"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL kiểm tra phiên bản (tuỳ chọn — file JSON hoặc GitHub)
              </label>
              <input
                value={manifestUrl}
                onChange={(e) => setManifestUrl(e.target.value)}
                placeholder="VD: https://raw.githubusercontent.com/.../version.json"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCheck}
                    onChange={(e) => setAutoCheck(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Tự động kiểm tra và thông báo khi có phiên bản mới lúc mở phần mềm
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publicAutoApprove}
                    onChange={(e) => setPublicAutoApprove(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Cho phép giáo viên mượn trực tiếp (không cần đăng nhập) tự động ghi nhận & trừ kho ngay
                </label>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Lưu cấu hình
              </button>
            </div>
          </form>
        )}

        {isAdmin && (
          <form
            onSubmit={handleSaveGitRemote}
            className="pt-4 border-t border-slate-100 space-y-2"
          >
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <GitBranch className="w-3.5 h-3.5 text-blue-600" />
              Kết nối kho GitHub Tự động cập nhật từ xa (NTQ - TECH)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={gitRemoteUrl}
                onChange={(e) => setGitRemoteUrl(e.target.value)}
                placeholder="VD: https://github.com/ntq-tech/quan-ly-thiet-bi-thcs.git"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                Lưu link GitHub
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Trạng thái Git:{" "}
              {updateInfo?.gitInfo?.hasRemote ? (
                <span className="text-emerald-700 font-semibold">
                  Đã kết nối ({updateInfo.gitInfo.branch || "main"} @ {updateInfo.gitInfo.commit || "HEAD"})
                </span>
              ) : (
                <span>
                  Chưa gắn kho GitHub. Hãy tạo 1 repo trên GitHub, dán link vào ô trên và chạy{" "}
                  <code className="bg-slate-100 px-1 rounded">DAY-LEN-GITHUB.bat</code> để kích hoạt cập nhật tự động.
                </span>
              )}
            </p>
          </form>
        )}
      </div>

      {/* Password Change + Backup & Reset Demo Data */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Change Password */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Đổi mật khẩu tài khoản (@{user.username})
              </h3>
              <p className="text-xs text-slate-500">
                Nên đổi mật khẩu mặc định 123456 trước khi dùng chính thức
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-2.5">
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) =>
                setPwForm({ ...pwForm, currentPassword: e.target.value })
              }
              placeholder="Mật khẩu hiện tại..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                required
                minLength={4}
                value={pwForm.newPassword}
                onChange={(e) =>
                  setPwForm({ ...pwForm, newPassword: e.target.value })
                }
                placeholder="Mật khẩu mới (≥4 ký tự)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <input
                type="password"
                required
                minLength={4}
                value={pwForm.confirmPassword}
                onChange={(e) =>
                  setPwForm({ ...pwForm, confirmPassword: e.target.value })
                }
                placeholder="Nhập lại mật khẩu mới"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={pwSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {pwSaving ? "Đang cập nhật..." : "Lưu mật khẩu mới"}
            </button>
          </form>
        </div>

        {/* Backup & Clean Demo Data (Admin only) */}
        {isAdmin && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-slate-900 text-sm">
                      Sao lưu CSDL &amp; Làm sạch dữ liệu mẫu
                    </h3>
                    {updateInfo?.databaseEngine === "postgresql" ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        ☁️ PostgreSQL Cloud (Lưu vĩnh viễn)
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        💾 SQLite Cục bộ
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {updateInfo?.databaseEngine === "postgresql"
                      ? "Đang kết nối PostgreSQL đám mây (Neon/Supabase) — dữ liệu lưu an toàn vĩnh viễn."
                      : "Đang lưu cục bộ bằng SQLite. (Trên Render, gắn biến DATABASE_URL từ Neon/Supabase để lưu vĩnh viễn 24/7)."}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                Trước khi xóa dữ liệu mẫu, bạn nên bấm tải 1 bản sao lưu dự phòng. Thao tác xóa dữ liệu mẫu sẽ giữ nguyên tài khoản quản trị và danh mục bộ môn THCS.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <a
                href="/api/system/backup?format=json"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <Download className="w-4 h-4" />
                Tải sao lưu (.json)
              </a>
              <button
                type="button"
                onClick={() => setShowRestoreModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-800 text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Khôi phục (.json)
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowResetModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Xóa sạch dữ liệu mẫu
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Teacher Directory + Telegram Overdue Auto-Reminder (Admin) */}
      {isAdmin && (
        <form
          onSubmit={handleSaveDirectoryAndTelegram}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Danh bạ tên Giáo viên gợi ý nhanh
                </h3>
                <p className="text-xs text-slate-500">
                  Mỗi dòng 1 họ tên — giúp thầy cô chọn nhanh &amp; tránh sai chính tả khi thống kê
                </p>
              </div>
            </div>
            <textarea
              rows={5}
              value={teacherDirectory}
              onChange={(e) => setTeacherDirectory(e.target.value)}
              placeholder={"Nguyễn Văn A\nTrần Thị B\nLê Hoàng C"}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-sans"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Lưu danh bạ giáo viên
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Nhắc trả quá hạn qua Telegram (Miễn phí)
                </h3>
                <p className="text-xs text-slate-500">
                  Gửi danh sách phiếu quá hạn / đến hạn về điện thoại Cán bộ Thiết bị
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <input
                value={telegramBotToken}
                onChange={(e) => setTelegramBotToken(e.target.value)}
                placeholder="Telegram Bot Token (tạo miễn phí từ @BotFather)..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
              <input
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="Telegram Chat ID người nhận / nhóm phòng thiết bị..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
            </div>

            {updateInfo?.settings.cronRemindKey && (
              <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200/80 break-all">
                Link tự chạy 17h hằng ngày (gắn vào cron-job.org):{" "}
                <code className="text-slate-700">
                  {(customShareUrl || "https://thietbithcs.onrender.com").replace(/\/$/, "")}
                  /api/system/remind?key={updateInfo.settings.cronRemindKey}
                </code>
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Lưu cấu hình Telegram
              </button>
              <button
                type="button"
                onClick={handleSendTelegramNow}
                disabled={sendingRemind}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingRemind ? "Đang gửi..." : "Gửi nhắc quá hạn ngay"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Wi-Fi School Network Sharing + QR Poster + Internet Guide */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Wifi className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Chia sẻ Wi-Fi Trường &amp; Tờ dán QR Cổng Mượn Thiết bị
              </h3>
              <p className="text-xs text-slate-500">
                In tờ QR dán ngay cửa phòng thiết bị để giáo viên quét bằng điện thoại và mượn không cần đăng nhập
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handlePrintPortalPoster}
            disabled={!portalQrUrl}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            <Printer className="w-4 h-4" />
            In tờ dán QR cửa phòng TB
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center pt-2 border-t border-slate-100">
          <div className="md:col-span-4 flex flex-col items-center">
            {portalQrUrl ? (
              <img
                src={portalQrUrl}
                alt="QR Cổng Mượn Thiết bị"
                className="w-44 h-44 rounded-2xl border border-slate-200 p-2 bg-white shadow-xs"
              />
            ) : (
              <div className="w-44 h-44 rounded-2xl bg-slate-100 animate-pulse" />
            )}
            <span className="text-[11px] text-slate-500 mt-2 text-center">
              Quét bằng Camera hoặc Zalo
            </span>
          </div>

          <div className="md:col-span-8 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Địa chỉ truy cập trong mạng Wi-Fi trường (hoặc link Internet của bạn):
              </label>
              <div className="flex gap-2">
                <input
                  value={customShareUrl}
                  onChange={(e) => setCustomShareUrl(e.target.value)}
                  placeholder="http://192.168.1.x:3000"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => handleCopyUrl(customShareUrl)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Chép
                </button>
              </div>
              {networkInfo && networkInfo.addresses.length > 1 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {networkInfo.addresses.map((addr) => (
                    <button
                      key={addr.url}
                      type="button"
                      onClick={() => setCustomShareUrl(addr.url)}
                      className="text-[11px] font-mono px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 cursor-pointer"
                    >
                      {addr.name}: {addr.ip}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs text-slate-600">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-emerald-600" />
                Hướng dẫn mở cổng Wi-Fi trường &amp; đưa lên mạng miễn phí (HTTPS):
              </div>
              <p>
                <strong>1. Dùng trong Wi-Fi nội bộ trường:</strong> Chạy file{" "}
                <code className="bg-white px-1 py-0.5 rounded border border-slate-200">
                  MO-PHAN-MEM.bat
                </code>{" "}
                (nếu máy khác chưa vào được, mở PowerShell quyền Admin chạy:{" "}
                <code className="bg-white px-1 py-0.5 rounded border border-slate-200">
                  netsh advfirewall firewall add rule name=&quot;EduEquip3000&quot; dir=in action=allow protocol=TCP localport=3000
                </code>
                ).
              </p>
              <p>
                <strong>2. Đưa lên Internet miễn phí (dùng 4G + bật Camera quét QR mượt trên iPhone/Android):</strong>{" "}
                Chạy file{" "}
                <code className="bg-white px-1 py-0.5 rounded border border-slate-200">
                  CHIA-SE-INTERNET.bat
                </code>{" "}
                trong thư mục dự án (dùng Cloudflare Quick Tunnel miễn phí, tự sinh đường dẫn{" "}
                <code className="bg-white px-1 py-0.5 rounded border border-slate-200">
                  https://...trycloudflare.com
                </code>{" "}
                — dán link đó vào ô trên để tạo mã QR dùng toàn trường!).
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Platform Install Card (Mobile + Desktop) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Cài lên Điện thoại (Android / iOS)
              </h3>
              <p className="text-xs text-slate-500">
                Chạy toàn màn hình như App, hỗ trợ quét QR bằng camera
              </p>
            </div>
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
            <li>
              <strong>Android (Chrome / Edge):</strong> Bấm nút Cài đặt bên dưới hoặc chọn{" "}
              <em>Menu (⋮) → Cài đặt ứng dụng / Thêm vào màn hình chính</em>.
            </li>
            <li>
              <strong>iPhone / iPad (Safari):</strong> Bấm biểu tượng{" "}
              <em>Chia sẻ (↑) → Thêm vào MH chính</em>.
            </li>
          </ul>
          {canInstallPwa && (
            <button
              onClick={onInstallPwa}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Cài ứng dụng lên thiết bị này
            </button>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Laptop className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Chạy dạng Phần mềm Desktop (Windows)
              </h3>
              <p className="text-xs text-slate-500">
                Mở cửa sổ riêng trên máy tính Phòng Thiết bị
              </p>
            </div>
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
            <li>
              <strong>Cách nhanh nhất:</strong> Mở bằng Edge/Chrome → bấm biểu tượng{" "}
              <em>Cài đặt ứng dụng</em> trên thanh địa chỉ để ghim ra Desktop & Taskbar.
            </li>
            <li>
              <strong>Đóng gói file .exe độc lập:</strong> Có sẵn script hỗ trợ bọc bằng
              Electron ngay trong thư mục dự án tại{" "}
              <code className="bg-slate-100 px-1 rounded">E:\quan-ly-thiet-bi-truong-hoc</code>.
            </li>
          </ul>
        </div>
      </div>

      {/* User Management (Admin & Staff View) */}
      {canManage && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-blue-600" />
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Danh sách tài khoản trường THCS
                </h3>
                <p className="text-xs text-slate-500">
                  {users.length} tài khoản đang hoạt động
                </p>
              </div>
            </div>

            {isAdmin && (
              <button
                onClick={() => setShowUserModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Thêm tài khoản
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600 uppercase">
                  <th className="px-4 py-3">Họ tên / Tài khoản</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Tổ chuyên môn</th>
                  <th className="px-4 py-3">Liên hệ</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Thao tác</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{u.full_name}</div>
                      <div className="font-mono text-xs text-slate-500">@{u.username}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          u.role === "ADMIN"
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : u.role === "PRINCIPAL"
                            ? "bg-indigo-50 text-indigo-700"
                            : u.role === "STAFF"
                            ? "bg-blue-50 text-blue-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {u.role === "ADMIN"
                          ? "Admin"
                          : u.role === "PRINCIPAL"
                          ? "Ban Giám hiệu"
                          : u.role === "STAFF"
                          ? "Cán bộ Thiết bị"
                          : "Giáo viên"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.department || "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{u.phone || "—"}</div>
                      <div className="text-slate-400">{u.email}</div>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            title="Đặt lại mật khẩu / Đổi vai trò"
                            onClick={() => openEditUserModal(u)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-medium cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Sửa / MK
                          </button>
                          {u.id !== user.id && (
                            <button
                              title="Xóa tài khoản"
                              onClick={() => handleDeleteUser(u)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Restore JSON Backup Modal */}
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2 font-bold text-blue-700">
                <Upload className="w-5 h-5" />
                Khôi phục CSDL từ tệp sao lưu (.json)
              </div>
              <button
                onClick={() => setShowRestoreModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRestoreBackup} className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                Chọn tệp <code className="bg-slate-100 px-1 rounded">saoluu-thietbi-thcs-*.json</code> đã tải về trước đó. Dữ liệu kho thiết bị, phiếu mượn trả, bảo trì và lịch phòng thực hành sẽ được khôi phục nguyên vẹn (giữ nguyên tài khoản Admin hiện tại).
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chọn tệp sao lưu (.json) *
                </label>
                <input
                  type="file"
                  accept=".json,application/json"
                  required
                  onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 border border-slate-300 rounded-xl p-1.5 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nhập mật khẩu Admin (@{user.username}) để xác nhận *
                </label>
                <input
                  type="password"
                  required
                  value={restorePassword}
                  onChange={(e) => setRestorePassword(e.target.value)}
                  placeholder="Nhập mật khẩu Admin..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRestoreModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={restoring || !restoreFile}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {restoring ? "Đang khôi phục..." : "Bắt đầu khôi phục"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Edit User / Reset Password Modal */}
      {editUserTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">
                Cập nhật / Đặt lại mật khẩu (@{editUserTarget.username})
              </h3>
              <button
                onClick={() => setEditUserTarget(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateOtherUser} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vai trò tài khoản
                </label>
                <select
                  value={editUserForm.role}
                  disabled={editUserTarget.id === user.id}
                  onChange={(e) =>
                    setEditUserForm({
                      ...editUserForm,
                      role: e.target.value as
                        | "ADMIN"
                        | "PRINCIPAL"
                        | "STAFF"
                        | "TEACHER",
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white disabled:bg-slate-100"
                >
                  <option value="TEACHER">Giáo viên</option>
                  <option value="STAFF">Cán bộ Thiết bị</option>
                  <option value="PRINCIPAL">Ban Giám hiệu</option>
                  <option value="ADMIN">Admin (Quyền cao nhất)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tổ chuyên môn
                </label>
                <input
                  value={editUserForm.department}
                  onChange={(e) =>
                    setEditUserForm({ ...editUserForm, department: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Đặt mật khẩu mới (bỏ trống nếu giữ nguyên mật khẩu cũ)
                </label>
                <input
                  type="password"
                  minLength={4}
                  value={editUserForm.newPassword}
                  onChange={(e) =>
                    setEditUserForm({ ...editUserForm, newPassword: e.target.value })
                  }
                  placeholder="Nhập mật khẩu mới (≥4 ký tự)..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUserTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={updatingUser}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {updatingUser ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Demo Data Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2 font-bold text-rose-700">
                <AlertTriangle className="w-5 h-5" />
                Xác nhận xóa sạch dữ liệu mẫu
              </div>
              <button
                onClick={() => setShowResetModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetDemo} className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                Hành động này sẽ <strong>xóa toàn bộ thiết bị, phiếu mượn trả và nhật ký bảo trì hiện có</strong> để làm sạch kho trước khi nhập danh sách thiết bị thật của <strong>{schoolName}</strong>. Không thể hoàn tác!
              </p>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepCategories}
                  onChange={(e) => setKeepCategories(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Giữ lại 6 danh mục bộ môn THCS có sẵn (Khuyên dùng)
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nhập mật khẩu tài khoản Admin (@{user.username}) để xác nhận *
                </label>
                <input
                  type="password"
                  required
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="Nhập mật khẩu Admin..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {resetting ? "Đang xóa..." : "Xác nhận xóa sạch"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">Tạo tài khoản mới</h3>
              <button
                onClick={() => setShowUserModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên đăng nhập *
                  </label>
                  <input
                    required
                    value={userForm.username}
                    onChange={(e) =>
                      setUserForm({ ...userForm, username: e.target.value })
                    }
                    placeholder="VD: gvly01"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mật khẩu *
                  </label>
                  <input
                    required
                    type="password"
                    minLength={4}
                    value={userForm.password}
                    onChange={(e) =>
                      setUserForm({ ...userForm, password: e.target.value })
                    }
                    placeholder="Ít nhất 4 ký tự"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên *
                </label>
                <input
                  required
                  value={userForm.full_name}
                  onChange={(e) =>
                    setUserForm({ ...userForm, full_name: e.target.value })
                  }
                  placeholder="VD: Nguyễn Thị Hương"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vai trò
                  </label>
                  <select
                    value={userForm.role}
                    onChange={(e) =>
                      setUserForm({
                        ...userForm,
                        role: e.target.value as
                          | "ADMIN"
                          | "PRINCIPAL"
                          | "STAFF"
                          | "TEACHER",
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="TEACHER">Giáo viên</option>
                    <option value="STAFF">Cán bộ Thiết bị</option>
                    <option value="PRINCIPAL">Ban Giám hiệu</option>
                    <option value="ADMIN">Admin (Quyền cao nhất)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    value={userForm.phone}
                    onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tổ chuyên môn
                </label>
                <input
                  value={userForm.department}
                  onChange={(e) =>
                    setUserForm({ ...userForm, department: e.target.value })
                  }
                  placeholder="VD: Tổ Khoa học Tự nhiên (KHTN)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tạo tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
