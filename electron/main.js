const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { app, BrowserWindow, Menu, shell, dialog } = require("electron");

let mainWindow = null;
let serverProcess = null;
let activePort = 3000;

function findFreePort(startPort) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", () => resolve(findFreePort(startPort + 1)));
    srv.listen(startPort, "0.0.0.0", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function waitForServer(url, timeoutMs = 25000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", () => {
        if (Date.now() - started > timeoutMs) {
          reject(new Error("Quá thời gian khởi động máy chủ nội bộ."));
        } else {
          setTimeout(check, 250);
        }
      });
      req.setTimeout(2000, () => req.destroy());
    };
    check();
  });
}

function getStandaloneDir() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "standalone");
  }
  return path.join(__dirname, "..", ".next", "standalone");
}

function getDataDir() {
  if (app.isPackaged) {
    const dir = path.join(app.getPath("userData"), "data");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
  }
  const dir = path.join(__dirname, "..", "data");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function startNextServer() {
  const standaloneDir = getStandaloneDir();
  const serverScript = path.join(standaloneDir, "server.js");
  if (!fs.existsSync(serverScript)) {
    throw new Error(`Không tìm thấy máy chủ ứng dụng tại: ${serverScript}`);
  }

  activePort = await findFreePort(3000);
  const dataDir = getDataDir();

  serverProcess = spawn(process.execPath, [serverScript], {
    cwd: standaloneDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      NODE_PATH: path.join(standaloneDir, "node_modules"),
      PORT: String(activePort),
      HOSTNAME: "0.0.0.0",
      EDUEQUIP_DATA_DIR: dataDir,
    },
    windowsHide: true,
    stdio: "pipe",
  });

  let stderrLog = "";
  serverProcess.stderr?.on("data", (chunk) => {
    const text = chunk.toString();
    stderrLog = (stderrLog + text).slice(-1200);
    console.error("[NextServer]", text);
  });

  try {
    await waitForServer(`http://127.0.0.1:${activePort}`, 35000);
  } catch (err) {
    throw new Error(
      `${err instanceof Error ? err.message : String(err)}${
        stderrLog ? `\n\nChi tiết kỹ thuật:\n${stderrLog}` : ""
      }`
    );
  }
}

function buildAppMenu() {
  const template = [
    {
      label: "Tệp",
      submenu: [
        {
          label: "Mở trên trình duyệt web",
          click: () => shell.openExternal(`http://localhost:${activePort}`),
        },
        {
          label: "Mở thư mục lưu dữ liệu (school.db)",
          click: () => shell.openPath(getDataDir()),
        },
        { type: "separator" },
        {
          label: "In trang hiện tại",
          accelerator: "Ctrl+P",
          click: () => mainWindow?.webContents.print(),
        },
        { type: "separator" },
        { label: "Thoát", role: "quit" },
      ],
    },
    {
      label: "Hiển thị",
      submenu: [
        { label: "Tải lại", role: "reload" },
        { label: "Tải lại (xóa cache)", role: "forceReload" },
        { type: "separator" },
        { label: "Phóng to", role: "zoomIn" },
        { label: "Thu nhỏ", role: "zoomOut" },
        { label: "Kích thước mặc định", role: "resetZoom" },
        { type: "separator" },
        { label: "Toàn màn hình", role: "togglefullscreen" },
      ],
    },
    {
      label: "Giới thiệu",
      submenu: [
        {
          label: "Thông tin phần mềm (NTQ - TECH)",
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: "info",
              title: "Giới thiệu EduEquip THCS",
              message: "EduEquip THCS — Quản lý Phòng Thiết bị Trường học",
              detail:
                "Đơn vị: Trường THCS Nhơn Ninh - Phân Hiệu 2\n" +
                `Phiên bản: v${app.getVersion()}\n` +
                "Tác giả: NTQ - TECH\n\n" +
                `Máy chủ nội bộ đang chạy tại cổng ${activePort}\n` +
                `Thư mục CSDL: ${getDataDir()}`,
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: "EduEquip THCS — Trường THCS Nhơn Ninh - Phân Hiệu 2 (NTQ - TECH)",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  buildAppMenu();

  // Allow print popups (Phiếu mượn & Tem mã QR) to open cleanly in new Electron windows
  mainWindow.webContents.setWindowOpenHandler(() => ({
    action: "allow",
    overrideBrowserWindowOptions: {
      width: 860,
      height: 860,
      autoHideMenuBar: true,
      icon: path.join(__dirname, "icon.png"),
    },
  }));

  await mainWindow.loadURL(`http://127.0.0.1:${activePort}`);
  mainWindow.maximize();

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      await startNextServer();
      await createWindow();
    } catch (err) {
      dialog.showErrorBox(
        "Lỗi khởi động EduEquip THCS",
        err instanceof Error ? err.message : String(err)
      );
      app.quit();
    }
  });

  app.on("window-all-closed", () => {
    if (serverProcess) {
      serverProcess.kill();
      serverProcess = null;
    }
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

  app.on("before-quit", () => {
    if (serverProcess) {
      serverProcess.kill();
      serverProcess = null;
    }
  });
}
