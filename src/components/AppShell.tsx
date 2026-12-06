"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Boxes,
  CalendarDays,
  ClipboardList,
  Download,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  ScanLine,
  Settings,
  Sparkles,
  Wrench,
} from "lucide-react";
import type {
  BorrowRequest,
  Category,
  DashboardData,
  Equipment,
  MaintenanceLog,
  User,
} from "@/lib/types";
import LoginView from "./LoginView";
import PublicBorrowView from "./PublicBorrowView";
import DashboardTab from "./DashboardTab";
import EquipmentsTab from "./EquipmentsTab";
import BorrowsTab from "./BorrowsTab";
import MaintenanceTab from "./MaintenanceTab";
import RoomsTab from "./RoomsTab";
import UsersAndInstallTab, { type UpdateStatusInfo } from "./UsersAndInstallTab";
import QrScannerModal from "./QrScannerModal";

type TabKey = "dashboard" | "equipments" | "borrows" | "rooms" | "maintenance" | "settings";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function AppShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("dashboard");

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [borrows, setBorrows] = useState<BorrowRequest[]>([]);
  const [maintenanceLogs, setMaintenanceLogs] = useState<MaintenanceLog[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  const [eqSearch, setEqSearch] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [preselectedBorrowEq, setPreselectedBorrowEq] = useState<Equipment | null>(null);
  const [preselectedMaintEq, setPreselectedMaintEq] = useState<Equipment | null>(null);

  // Auto-update & PWA state
  const [updateInfo, setUpdateInfo] = useState<UpdateStatusInfo | null>(null);
  const [pwaUpdateReady, setPwaUpdateReady] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const installPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [canInstallPwa, setCanInstallPwa] = useState(false);

  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);

  const showToast = useCallback((msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3800);
  }, []);

  // Register Service Worker & detect PWA updates + install prompt
  useEffect(() => {
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      installPromptRef.current = e as BeforeInstallPromptEvent;
      setCanInstallPwa(true);
    };
    window.addEventListener("beforeinstallprompt", onInstallPrompt);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          swRegRef.current = reg;
          if (reg.waiting) setPwaUpdateReady(true);
          reg.addEventListener("updatefound", () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (installing.state === "installed" && navigator.serviceWorker.controller) {
                setPwaUpdateReady(true);
              }
            });
          });
        })
        .catch(() => {});

      navigator.serviceWorker.addEventListener("controllerchange", () => {
        window.location.reload();
      });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
    };
  }, []);

  // Check current session
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user) setUser(d.user);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  const loadAllData = useCallback(async (currentUser: User) => {
    const reqs: Promise<Response>[] = [
      fetch("/api/dashboard"),
      fetch("/api/categories"),
      fetch("/api/equipments"),
      fetch("/api/borrows"),
      fetch("/api/maintenance"),
      fetch("/api/system/update"),
    ];
    const canManage =
      currentUser.role === "ADMIN" ||
      currentUser.role === "PRINCIPAL" ||
      currentUser.role === "STAFF";
    if (canManage) {
      reqs.push(fetch("/api/users"));
    }

    const resList = await Promise.all(reqs);
    const jsonList = await Promise.all(resList.map((r) => r.json()));

    if (resList[0].ok) setDashboard(jsonList[0]);
    if (resList[1].ok) setCategories(jsonList[1].categories || []);
    if (resList[2].ok) setEquipments(jsonList[2].equipments || []);
    if (resList[3].ok) setBorrows(jsonList[3].requests || []);
    if (resList[4].ok) setMaintenanceLogs(jsonList[4].logs || []);
    if (resList[5].ok) setUpdateInfo(jsonList[5]);
    if (canManage && resList[6]?.ok) setUsers(jsonList[6].users || []);
  }, []);

  useEffect(() => {
    if (user) {
      loadAllData(user);
    }
  }, [user, loadAllData]);

  // Automatic background update check on startup when enabled
  useEffect(() => {
    if (!user || !updateInfo?.settings.autoCheckUpdate) return;
    const timer = setTimeout(() => {
      fetch("/api/system/update?check=1")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) setUpdateInfo(data);
        })
        .catch(() => {});
      swRegRef.current?.update().catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
    // Only run once after initial settings load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, updateInfo?.settings.autoCheckUpdate]);

  async function handleCheckUpdate() {
    setCheckingUpdate(true);
    try {
      await swRegRef.current?.update().catch(() => {});
      const res = await fetch("/api/system/update?check=1");
      const data = await res.json();
      if (res.ok) {
        setUpdateInfo(data);
        if (data.hasUpdate || swRegRef.current?.waiting) {
          if (swRegRef.current?.waiting) setPwaUpdateReady(true);
          showToast(data.statusNote || "Phát hiện có phiên bản mới!");
        } else {
          showToast(`Bạn đang dùng phiên bản mới nhất (v${data.currentVersion})`);
        }
      }
    } catch {
      showToast("Không thể kiểm tra cập nhật lúc này", "error");
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function handleApplyUpdate() {
    setApplyingUpdate(true);
    try {
      const res = await fetch("/api/system/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "apply" }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Cập nhật không thành công", "error");
        setApplyingUpdate(false);
        return;
      }

      showToast(data.message || "Cập nhật thành công! Đang tải lại...");

      // Activate waiting PWA service worker or clear caches and reload
      if (swRegRef.current?.waiting) {
        swRegRef.current.waiting.postMessage({ type: "SKIP_WAITING" });
      } else {
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        setTimeout(() => window.location.reload(), 900);
      }
    } catch {
      showToast("Có lỗi khi cập nhật ứng dụng", "error");
      setApplyingUpdate(false);
    }
  }

  async function handleInstallPwa() {
    const evt = installPromptRef.current;
    if (!evt) return;
    await evt.prompt();
    const choice = await evt.userChoice;
    if (choice.outcome === "accepted") {
      setCanInstallPwa(false);
      showToast("Đang cài đặt EduEquip lên thiết bị của bạn!");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setShowLogin(false);
    setActiveTab("dashboard");
  }

  function handleQrDetected(code: string) {
    setEqSearch(code);
    setActiveTab("equipments");
    const found = equipments.find((e) => e.code.toLowerCase() === code.toLowerCase());
    if (found) {
      showToast(`Đã tìm thấy thiết bị [${found.code}] ${found.name}`);
    } else {
      showToast(`Đang lọc kho với mã "${code}"`);
    }
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center animate-pulse">
            <FlaskConical className="w-5 h-5" />
          </div>
          <span className="text-sm font-medium">Đang tải EduEquip THCS...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    if (showLogin) {
      return (
        <LoginView
          onLoginSuccess={(u) => {
            setUser(u);
            setShowLogin(false);
          }}
          onBackToQuickBorrow={() => setShowLogin(false)}
        />
      );
    }
    return <PublicBorrowView onOpenLogin={() => setShowLogin(true)} />;
  }

  const hasAnyUpdate = Boolean(updateInfo?.hasUpdate) || pwaUpdateReady;
  const schoolName = updateInfo?.settings.schoolName || "Trường THCS Nhơn Ninh - Phân Hiệu 2";

  const navItems: Array<{
    key: TabKey;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { key: "dashboard", label: "Tổng quan", shortLabel: "Tổng quan", icon: LayoutDashboard },
    { key: "equipments", label: "Kho thiết bị", shortLabel: "Kho TB", icon: Boxes },
    {
      key: "borrows",
      label: "Mượn – Trả",
      shortLabel: "Mượn trả",
      icon: ClipboardList,
      badge:
        (dashboard?.summary.pendingRequests || 0) + (dashboard?.summary.overdueBorrows || 0),
    },
    {
      key: "rooms",
      label: "Phòng Thực hành",
      shortLabel: "Phòng TH",
      icon: CalendarDays,
    },
    {
      key: "maintenance",
      label: "Bảo trì & Hỏng",
      shortLabel: "Bảo trì",
      icon: Wrench,
      badge: dashboard?.summary.openMaintenance || 0,
    },
    {
      key: "settings",
      label: "Cài đặt & Cập nhật",
      shortLabel: "Cài đặt",
      icon: Settings,
      badge: hasAnyUpdate ? 1 : 0,
    },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-slate-200 fixed inset-y-0 left-0 z-30">
        <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-slate-900 leading-tight truncate">
              EduEquip THCS
            </div>
            <div className="text-[11px] text-slate-500 truncate">{schoolName}</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? "bg-blue-50 text-blue-700 font-semibold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.badge ? (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      item.key === "settings"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {item.key === "settings" ? "Mới" : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Auto-Update Box */}
        <div className="p-3 border-t border-slate-100 space-y-2.5">
          <button
            onClick={hasAnyUpdate ? handleApplyUpdate : handleCheckUpdate}
            disabled={checkingUpdate || applyingUpdate}
            className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              hasAnyUpdate
                ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                : "bg-slate-100 hover:bg-slate-200/80 text-slate-700"
            }`}
          >
            {hasAnyUpdate ? (
              <Download className="w-3.5 h-3.5" />
            ) : (
              <RefreshCw
                className={`w-3.5 h-3.5 ${checkingUpdate ? "animate-spin" : ""}`}
              />
            )}
            {applyingUpdate
              ? "Đang cập nhật..."
              : checkingUpdate
              ? "Đang kiểm tra..."
              : hasAnyUpdate
              ? "Cập nhật phiên bản mới"
              : `Cập nhật (v${updateInfo?.currentVersion || "1.0.0"})`}
          </button>

          <div className="flex items-center justify-between px-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-800 truncate">
                {user.full_name}
              </div>
              <div className="text-[11px] text-slate-500">
                {user.role === "ADMIN"
                  ? "Admin (Quyền cao nhất)"
                  : user.role === "PRINCIPAL"
                  ? "Ban Giám hiệu"
                  : user.role === "STAFF"
                  ? "Cán bộ Thiết bị"
                  : "Giáo viên"}
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Đăng xuất"
              className="p-2 rounded-xl hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <div className="text-[10px] text-slate-400 text-center pt-1 border-t border-slate-100">
            Phát triển bởi <strong className="text-slate-600">NTQ - TECH</strong>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-8">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-slate-200 px-4 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <FlaskConical className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm text-slate-900 leading-none">
                EduEquip THCS
              </div>
              <div className="text-[10px] text-slate-500 truncate max-w-[140px]">
                {schoolName}
              </div>
            </div>
          </div>

          <div className="hidden lg:block text-sm font-semibold text-slate-700">
            {schoolName} • Hệ thống Quản lý Phòng Thiết bị
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Auto-Update Button on Top Bar */}
            <button
              onClick={hasAnyUpdate ? handleApplyUpdate : handleCheckUpdate}
              disabled={checkingUpdate || applyingUpdate}
              title="Kiểm tra & tự động cập nhật phiên bản mới"
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                hasAnyUpdate
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700"
              }`}
            >
              {hasAnyUpdate ? (
                <Sparkles className="w-3.5 h-3.5" />
              ) : (
                <RefreshCw
                  className={`w-3.5 h-3.5 ${checkingUpdate ? "animate-spin" : ""}`}
                />
              )}
              <span className="hidden sm:inline">
                {hasAnyUpdate ? "Cập nhật ngay" : "Cập nhật"}
              </span>
            </button>

            <button
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
            >
              <ScanLine className="w-4 h-4" />
              <span className="hidden sm:inline">Quét QR</span>
            </button>

            <button
              onClick={handleLogout}
              title="Đăng xuất"
              className="lg:hidden p-1.5 rounded-xl hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Automatic New Version Banner */}
        {hasAnyUpdate && (
          <div className="bg-emerald-600 text-white px-4 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-medium">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                Phát hiện phiên bản mới{" "}
                {updateInfo?.latestVersion ? `(v${updateInfo.latestVersion})` : ""}! Bấm để tự
                động cập nhật ngay.
              </span>
            </div>
            <button
              onClick={handleApplyUpdate}
              disabled={applyingUpdate}
              className="self-start sm:self-auto px-3 py-1 rounded-lg bg-white text-emerald-700 font-bold hover:bg-emerald-50 cursor-pointer"
            >
              {applyingUpdate ? "Đang cập nhật..." : "Cập nhật ngay"}
            </button>
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === "dashboard" && (
            <DashboardTab
              data={dashboard}
              user={user}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === "equipments" && (
            <EquipmentsTab
              equipments={equipments}
              categories={categories}
              user={user}
              schoolName={schoolName}
              searchQuery={eqSearch}
              onSearchChange={setEqSearch}
              onRefresh={() => loadAllData(user)}
              onOpenScanner={() => setScannerOpen(true)}
              onQuickBorrow={(eq) => {
                setPreselectedBorrowEq(eq);
                setActiveTab("borrows");
              }}
              onQuickReportIssue={(eq) => {
                setPreselectedMaintEq(eq);
                setActiveTab("maintenance");
              }}
              onToast={showToast}
            />
          )}

          {activeTab === "borrows" && (
            <BorrowsTab
              requests={borrows}
              equipments={equipments}
              users={users}
              user={user}
              schoolName={schoolName}
              preselectedEquipment={preselectedBorrowEq}
              onClearPreselected={() => setPreselectedBorrowEq(null)}
              onRefresh={() => loadAllData(user)}
              onToast={showToast}
            />
          )}

          {activeTab === "rooms" && <RoomsTab user={user} onToast={showToast} />}

          {activeTab === "maintenance" && (
            <MaintenanceTab
              logs={maintenanceLogs}
              equipments={equipments}
              user={user}
              preselectedEquipment={preselectedMaintEq}
              onClearPreselected={() => setPreselectedMaintEq(null)}
              onRefresh={() => loadAllData(user)}
              onToast={showToast}
            />
          )}

          {activeTab === "settings" && (
            <UsersAndInstallTab
              user={user}
              users={users}
              updateInfo={updateInfo}
              pwaUpdateReady={pwaUpdateReady}
              checkingUpdate={checkingUpdate}
              applyingUpdate={applyingUpdate}
              canInstallPwa={canInstallPwa}
              onCheckUpdate={handleCheckUpdate}
              onApplyUpdate={handleApplyUpdate}
              onInstallPwa={handleInstallPwa}
              onRefresh={() => loadAllData(user)}
              onToast={showToast}
            />
          )}
        </main>

        <footer className="hidden lg:block px-8 py-3 text-center text-xs text-slate-400 border-t border-slate-200/70">
          {schoolName} • EduEquip THCS v{updateInfo?.currentVersion || "1.2.0"} — Tác giả:{" "}
          <strong className="text-slate-600">NTQ - TECH</strong>
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-6 px-1 py-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setActiveTab(item.key)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-medium cursor-pointer ${
                active ? "text-blue-600 font-bold" : "text-slate-500"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.shortLabel}</span>
              {item.badge ? (
                <span className="absolute top-0.5 right-2.5 w-2 h-2 rounded-full bg-rose-500" />
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* QR Scanner Modal */}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white ${
              toast.type === "error" ? "bg-rose-600" : "bg-slate-900"
            }`}
          >
            {toast.msg}
          </div>
        </div>
      )}
    </div>
  );
}
