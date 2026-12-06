"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, FlaskConical, Lock, User as UserIcon, ShieldCheck, Wrench, GraduationCap } from "lucide-react";
import type { User } from "@/lib/types";

interface LoginViewProps {
  onLoginSuccess: (user: User) => void;
  onBackToQuickBorrow?: () => void;
}

const DEMO_ACCOUNTS = [
  {
    username: "admin",
    label: "Admin (Quyền cao nhất)",
    desc: "Toàn quyền hệ thống + Quản lý tài khoản",
    icon: ShieldCheck,
    color: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100",
  },
  {
    username: "thietbi",
    label: "Cán bộ Thiết bị",
    desc: "Quản lý kho, duyệt mượn trả, bảo trì",
    icon: Wrench,
    color: "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100",
  },
  {
    username: "giaovien",
    label: "Giáo viên",
    desc: "Tra cứu kho & đăng ký mượn thiết bị",
    icon: GraduationCap,
    color: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
  },
];

export default function LoginView({ onLoginSuccess, onBackToQuickBorrow }: LoginViewProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [availableDemos, setAvailableDemos] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/public/equipments")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.demoUsernames)) {
          setAvailableDemos(d.demoUsernames);
        }
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng nhập thất bại");
      } else {
        onLoginSuccess(data.user);
      }
    } catch {
      setError("Không thể kết nối tới máy chủ");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(user: string) {
    setUsername(user);
    setPassword("123456");
    setError("");
  }

  return (
    <div className="min-h-screen flex flex-col items-center bg-gradient-to-br from-blue-50 via-slate-50 to-indigo-50 px-4 py-8 overflow-y-auto">
      <div className="w-full max-w-md my-auto">
        {onBackToQuickBorrow && (
          <button
            type="button"
            onClick={onBackToQuickBorrow}
            className="mb-3 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Mượn thiết bị nhanh (Giáo viên không cần đăng nhập)
          </button>
        )}
        <div className="text-center mb-4">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-200 mb-2">
            <FlaskConical className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">EduEquip THCS</h1>
          <p className="text-sm font-semibold text-blue-700 mt-0.5">
            Trường THCS Nhơn Ninh - Phân Hiệu 2
          </p>
          <p className="text-xs text-slate-500">
            Đăng nhập dành cho Cán bộ Thiết bị &amp; Ban Giám hiệu
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Tên đăng nhập
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Nhập tên đăng nhập..."
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Nhập mật khẩu..."
                  required
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition disabled:opacity-60 cursor-pointer"
            >
              {loading ? "Đang đăng nhập..." : "Đăng nhập"}
            </button>
          </form>

          {availableDemos.length > 0 && (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-3">
                Chọn nhanh tài khoản dùng thử (mật khẩu: 123456)
              </p>
              <div className="space-y-2">
                {DEMO_ACCOUNTS.filter((acc) => availableDemos.includes(acc.username)).map((acc) => {
                  const Icon = acc.icon;
                  return (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => fillDemo(acc.username)}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition cursor-pointer ${acc.color}`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold leading-tight">
                          {acc.label}{" "}
                          <span className="font-mono text-xs opacity-75">
                            ({acc.username})
                          </span>
                        </div>
                        <div className="text-xs opacity-80 truncate">{acc.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-500 mt-4">
          Phát triển bởi <strong className="text-slate-700">NTQ - TECH</strong>
        </p>
      </div>
    </div>
  );
}
