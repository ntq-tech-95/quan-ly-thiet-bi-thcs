import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { NextResponse } from "next/server";
import { getDb, isPostgres } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

function getAppVersion(): string {
  try {
    const pkgPath = path.join(process.cwd(), "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { version?: string };
    return pkg.version || "1.3.0";
  } catch {
    return "1.3.0";
  }
}

function runGit(cmd: string): string | null {
  try {
    return execSync(cmd, {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 8000,
    })
      .toString("utf8")
      .trim();
  } catch {
    return null;
  }
}

async function getSetting(key: string, fallback = ""): Promise<string> {
  const db = await getDb();
  const row = await db.queryOne<{ value: string }>(
    "SELECT value FROM system_settings WHERE key = ?",
    [key]
  );
  return row ? row.value : fallback;
}

async function setSetting(key: string, value: string) {
  const db = await getDb();
  await db.execute(
    "INSERT INTO system_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value]
  );
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/, "").split(".").map((n) => Number(n) || 0);
  const pb = b.replace(/^v/, "").split(".").map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const activeCheck = searchParams.get("check") === "1";

  const currentVersion = getAppVersion();
  const schoolName = await getSetting("school_name", "Trường THCS Nhơn Ninh - Phân Hiệu 2");
  const autoCheckUpdate = (await getSetting("auto_check_update", "true")) === "true";
  const publicAutoApprove = (await getSetting("public_auto_approve", "true")) === "true";
  const updateManifestUrl = await getSetting(
    "update_manifest_url",
    "https://ntq-tech-95.github.io/quan-ly-thiet-bi-thcs/version.json"
  );
  const teacherDirectory = await getSetting("teacher_directory", "");
  const telegramBotToken = await getSetting("telegram_bot_token", "");
  const telegramChatId = await getSetting("telegram_chat_id", "");
  let cronRemindKey = await getSetting("cron_remind_key", "");
  if (!cronRemindKey && user.role === "ADMIN") {
    cronRemindKey = `ntq${Date.now().toString(36)}`;
    await setSetting("cron_remind_key", cronRemindKey);
  }

  const gitBranch = runGit("git rev-parse --abbrev-ref HEAD");
  const gitCommit = runGit("git rev-parse --short HEAD");
  const gitRemote = runGit("git remote get-url origin");

  let hasUpdate = false;
  let latestVersion = currentVersion;
  let commitsBehind = 0;
  let changelog = "";
  let source: "git" | "manifest" | "pwa" = "pwa";
  let statusNote = "Đang sử dụng phiên bản mới nhất.";

  if (activeCheck && updateManifestUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(updateManifestUrl, {
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const remote = (await res.json()) as {
          version?: string;
          changelog?: string;
        };
        if (remote.version) {
          source = "manifest";
          latestVersion = remote.version;
          changelog = remote.changelog || "";
          if (compareSemver(remote.version, currentVersion) > 0) {
            hasUpdate = true;
            statusNote = `Phát hiện phiên bản mới v${remote.version}!`;
          } else {
            statusNote = `Bạn đang dùng bản mới nhất (v${currentVersion}).`;
          }
        }
      }
    } catch {
      statusNote = "Không kết nối được tới máy chủ kiểm tra phiên bản.";
    }
  }

  if (activeCheck && !hasUpdate && gitRemote && gitBranch) {
    const fetched = runGit("git fetch origin --quiet");
    if (fetched !== null) {
      const behindStr = runGit(`git rev-list --count HEAD..origin/${gitBranch}`);
      const behind = Number(behindStr || 0);
      if (behind > 0) {
        source = "git";
        hasUpdate = true;
        commitsBehind = behind;
        changelog = runGit(`git log --oneline -n 5 HEAD..origin/${gitBranch}`) || "";
        statusNote = `Có ${behind} bản cập nhật mới từ kho mã nguồn (${gitBranch}).`;
      } else {
        source = "git";
        statusNote = `Mã nguồn đã đồng bộ bản mới nhất (${gitBranch} @ ${gitCommit || "HEAD"}).`;
      }
    }
  }

  return NextResponse.json({
    currentVersion,
    latestVersion,
    hasUpdate,
    commitsBehind,
    changelog,
    source,
    statusNote,
    databaseEngine: isPostgres() ? "postgresql" : "sqlite",
    canAutoPull: Boolean(gitRemote) && user.role === "ADMIN",
    gitInfo: {
      branch: gitBranch,
      commit: gitCommit,
      hasRemote: Boolean(gitRemote),
      remoteUrl: gitRemote || "",
    },
    settings: {
      schoolName,
      autoCheckUpdate,
      publicAutoApprove,
      updateManifestUrl,
      teacherDirectory,
      telegramBotToken: user.role === "ADMIN" ? telegramBotToken : "",
      telegramChatId: user.role === "ADMIN" ? telegramChatId : "",
      cronRemindKey: user.role === "ADMIN" ? cronRemindKey : "",
    },
    checkedAt: new Date().toISOString(),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = await request.json();
    const action = String(body.action || "apply");

    if (action === "set_remote") {
      if (user.role !== "ADMIN") {
        return NextResponse.json({ error: "Chỉ Admin mới được gắn link GitHub" }, { status: 403 });
      }
      const remoteUrl = String(body.gitRemoteUrl || "").trim();
      if (!remoteUrl) {
        runGit("git remote remove origin");
        return NextResponse.json({ ok: true, message: "Đã gỡ liên kết kho GitHub." });
      }
      if (!/^(https:\/\/|git@)[^\s]+$/i.test(remoteUrl)) {
        return NextResponse.json(
          { error: "Link GitHub không hợp lệ (ví dụ: https://github.com/tenban/eduequip-thcs.git)" },
          { status: 400 }
        );
      }
      const existingRemote = runGit("git remote get-url origin");
      const safeUrl = remoteUrl.replace(/"/g, "");
      const out = existingRemote
        ? runGit(`git remote set-url origin "${safeUrl}"`)
        : runGit(`git remote add origin "${safeUrl}"`);
      if (out === null) {
        return NextResponse.json({ error: "Không thể cấu hình Git remote" }, { status: 500 });
      }
      return NextResponse.json({
        ok: true,
        message: "Đã kết nối kho GitHub thành công! Bấm Kiểm tra bản mới để đồng bộ.",
      });
    }

    if (action === "save_settings") {
      if (user.role !== "ADMIN") {
        return NextResponse.json(
          { error: "Chỉ Admin mới có quyền lưu cấu hình hệ thống" },
          { status: 403 }
        );
      }
      if (typeof body.schoolName === "string" && body.schoolName.trim()) {
        await setSetting("school_name", body.schoolName.trim());
      }
      if (typeof body.autoCheckUpdate === "boolean") {
        await setSetting("auto_check_update", body.autoCheckUpdate ? "true" : "false");
      }
      if (typeof body.publicAutoApprove === "boolean") {
        await setSetting("public_auto_approve", body.publicAutoApprove ? "true" : "false");
      }
      if (typeof body.updateManifestUrl === "string") {
        await setSetting("update_manifest_url", body.updateManifestUrl.trim());
      }
      if (typeof body.teacherDirectory === "string") {
        await setSetting("teacher_directory", body.teacherDirectory.trim());
      }
      if (typeof body.telegramBotToken === "string") {
        await setSetting("telegram_bot_token", body.telegramBotToken.trim());
      }
      if (typeof body.telegramChatId === "string") {
        await setSetting("telegram_chat_id", body.telegramChatId.trim());
      }
      return NextResponse.json({
        ok: true,
        message: "Đã lưu cấu hình hệ thống & cập nhật tự động.",
      });
    }

    if (action === "apply") {
      const gitRemote = runGit("git remote get-url origin");
      const gitBranch = runGit("git rev-parse --abbrev-ref HEAD");

      if (gitRemote && gitBranch && user.role === "ADMIN") {
        const pullOut = runGit(`git pull --ff-only origin ${gitBranch}`);
        if (pullOut === null) {
          return NextResponse.json(
            {
              error:
                "Không thể tự động kéo bản cập nhật (có thay đổi cục bộ chưa lưu hoặc mất kết nối mạng).",
            },
            { status: 409 }
          );
        }
        return NextResponse.json({
          ok: true,
          updatedVia: "git",
          newVersion: getAppVersion(),
          message: pullOut.includes("Already up to date")
            ? "Hệ thống đã ở phiên bản mới nhất! Đang làm mới bộ nhớ đệm..."
            : `Cập nhật mã nguồn thành công! (${pullOut.slice(0, 120)})`,
        });
      }

      return NextResponse.json({
        ok: true,
        updatedVia: "pwa",
        newVersion: getAppVersion(),
        message: "Đã đồng bộ phiên bản mới nhất cho ứng dụng. Đang tải lại...",
      });
    }

    return NextResponse.json({ error: "Hành động không hợp lệ" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Lỗi xử lý cập nhật" }, { status: 500 });
  }
}
