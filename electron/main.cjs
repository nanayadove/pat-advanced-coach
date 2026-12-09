const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const {
  app,
  BrowserWindow,
  ipcMain,
  Tray,
  Menu,
  shell,
  session,
  nativeImage,
} = require("electron");
const { PatCoachEngine } = require("./engine.cjs");

const REPO_ROOT = path.resolve(__dirname, "..");
const ICON_PATH = path.join(REPO_ROOT, "assets", "app.ico");
const IS_CAPTURE = process.argv.includes("--capture-preview");
const IS_TEST_AUDIO = process.argv.includes("--test-audio");

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.setAppUserModelId("com.nanayadove.pat-advanced-coach");

let engine = null;
let mainWindow = null;
let hudWindow = null;
let tray = null;

function getEntryUrl(hash = "") {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    return hash ? `${devUrl}#${hash}` : devUrl;
  }
  const indexHtml = path.join(REPO_ROOT, "dist", "index.html");
  const fileUrl = pathToFileURL(indexHtml).href;
  return hash ? `${fileUrl}#${hash}` : fileUrl;
}

async function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 720,
    show: !IS_CAPTURE,
    backgroundColor: "#020617",
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: "#0f172a",
      symbolColor: "#cbd5e1",
      height: 38,
    },
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.close();
      hudWindow = null;
    }
    app.quit();
  });

  await mainWindow.loadURL(getEntryUrl());
}

async function toggleHudWindow() {
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.close();
    hudWindow = null;
    return { open: false };
  }
  hudWindow = new BrowserWindow({
    width: 340,
    height: 235,
    resizable: false,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: "#020617",
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  hudWindow.on("closed", () => {
    hudWindow = null;
  });
  await hudWindow.loadURL(getEntryUrl("hud"));
  return { open: true };
}

function createSystemTray() {
  if (IS_CAPTURE || !fs.existsSync(ICON_PATH)) return;
  try {
    const img = nativeImage.createFromPath(ICON_PATH);
    tray = new Tray(img);
    tray.setToolTip("PAT 甲级冲刺教练 · Electron Studio");
    const menu = Menu.buildFromTemplate([
      {
        label: "显示主工作台",
        click: () => {
          if (!mainWindow) createMainWindow();
          else {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      {
        label: "切换置顶计时 & 闪卡浮窗",
        click: () => toggleHudWindow(),
      },
      { type: "separator" },
      {
        label: "退出 PAT 甲级冲刺教练",
        click: () => app.quit(),
      },
    ]);
    tray.setContextMenu(menu);
    tray.on("double-click", () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch {
    // ignore tray failure on headless environments
  }
}

function registerIpc() {
  ipcMain.handle("pat:bootstrap", () => engine.getBootstrap());
  ipcMain.handle("pat:getProblem", (_e, pid) => engine.getProblemDetail(pid));
  ipcMain.handle("pat:updateProgress", (_e, payload) =>
    engine.updateProgress(payload)
  );
  ipcMain.handle("pat:confirmTemplate", () => engine.confirmTodayTemplate());
  ipcMain.handle("pat:completeMission", (_e, payload) =>
    engine.completeMissionAndAdvance(payload)
  );
  ipcMain.handle("pat:submitDiagnostic", (_e, answers) =>
    engine.submitDiagnostic(answers)
  );
  ipcMain.handle("pat:runPython", (_e, payload) => engine.runPython(payload));
  ipcMain.handle("pat:lookupWord", (_e, query) => engine.lookupWord(query));
  ipcMain.handle("pat:searchDictionary", (_e, query, mode) =>
    engine.searchDictionary(query, mode)
  );
  ipcMain.handle("pat:synthesizeSpeech", (_e, payload) =>
    engine.synthesizeSpeech(payload || {})
  );
  ipcMain.handle("pat:getCacheStats", () => engine.getCacheStats());
  ipcMain.handle("pat:clearCacheNow", async () => {
    const res = engine.cleanTempCaches();
    try {
      await session.defaultSession.clearCache();
    } catch {
      // ignore
    }
    return res;
  });
  ipcMain.handle("pat:toggleHud", () => toggleHudWindow());
  ipcMain.handle("pat:openExternal", async (_e, url) => {
    if (typeof url === "string" && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
      return { ok: true };
    }
    return { ok: false };
  });
}

async function runCapturePreview() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  mainWindow.showInactive();
  await sleep(1600);

  const outHome = path.join(REPO_ROOT, "assets", "desktop_plan_preview.png");
  const img1 = await mainWindow.webContents.capturePage();
  fs.writeFileSync(outHome, img1.toPNG());

  await mainWindow.webContents.executeJavaScript(
    `window.__patSwitchView && window.__patSwitchView("sandbox", "1001")`
  );
  await sleep(1400);

  const outSandbox = path.join(
    REPO_ROOT,
    "assets",
    "desktop_plan_preview_sandbox.png"
  );
  const img2 = await mainWindow.webContents.capturePage();
  fs.writeFileSync(outSandbox, img2.toPNG());

  // Capture English Companion Reader + Smart Dictionary & Neural TTS Drawer
  await mainWindow.webContents.executeJavaScript(`
    (async () => {
      if (window.__patSwitchView) window.__patSwitchView("sandbox", "1007");
      await new Promise(r => setTimeout(r, 500));
      const buttons = Array.from(document.querySelectorAll("button"));
      const enTab = buttons.find(b => b.textContent && b.textContent.includes("2. 官方英文原题"));
      if (enTab) enTab.click();
      if (window.__patOpenDictionary) window.__patOpenDictionary("contiguous");
    })();
  `);
  await sleep(1600);
  const outDict = path.join(
    REPO_ROOT,
    "assets",
    "desktop_plan_preview_dict.png"
  );
  const img3 = await mainWindow.webContents.capturePage();
  fs.writeFileSync(outDict, img3.toPNG());

  app.quit();
}

app.whenReady().then(async () => {
  try {
    engine = new PatCoachEngine(REPO_ROOT);
    registerIpc();
    await createMainWindow();
    createSystemTray();

    if (IS_CAPTURE) {
      await runCapturePreview();
    } else if (IS_TEST_AUDIO) {
      const probe = await mainWindow.webContents.executeJavaScript(`
        (async () => {
          const res = await window.patCoach.synthesizeSpeech({ text: "contiguous subsequence", voice: "en-US-JennyNeural", rate: "+0%" });
          if (!res.ok || !res.audioDataUrl) return { ok: false, step: "synth", error: res.error };
          const b64 = res.audioDataUrl.split(",")[1];
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const ctx = new AudioContext();
          await ctx.resume();
          const buf = await ctx.decodeAudioData(bytes.buffer.slice(0));
          const blobUrl = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
          const a = new Audio(blobUrl);
          await a.play();
          a.pause();
          URL.revokeObjectURL(blobUrl);
          return {
            ok: true,
            ctxState: ctx.state,
            durationSec: Number(buf.duration.toFixed(3)),
            sampleRate: buf.sampleRate,
            channels: buf.numberOfChannels
          };
        })()
      `);
      fs.writeFileSync(
        path.join(REPO_ROOT, ".audio_probe.json"),
        JSON.stringify(probe, null, 2),
        "utf8"
      );
      app.quit();
    }
  } catch (err) {
    fs.writeFileSync(
      path.join(REPO_ROOT, ".electron_boot_error.log"),
      String(err && err.stack ? err.stack : err),
      "utf8"
    );
    app.exit(1);
  }
});

let cleanedUpOnExit = false;
app.on("before-quit", () => {
  if (cleanedUpOnExit) return;
  cleanedUpOnExit = true;
  const shouldAutoClean =
    engine?.userState?.ttsSettings?.autoCleanCacheOnExit !== false;
  if (engine) {
    engine.dispose();
  }
  if (shouldAutoClean && session?.defaultSession) {
    session.defaultSession.clearCache().catch(() => {});
  }
  if (tray) {
    try {
      tray.destroy();
    } catch {
      // ignore
    }
    tray = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
