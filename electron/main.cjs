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
  screen,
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
let latestPetState = null;

function getEntryUrl(hash = "") {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    return hash ? `${devUrl}#${hash}` : devUrl;
  }
  const indexHtml = path.join(REPO_ROOT, "dist", "index.html");
  const fileUrl = pathToFileURL(indexHtml).href;
  return hash ? `${fileUrl}#${hash}` : fileUrl;
}

function broadcastHudStatus(open) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("pat:hudStatusChanged", { open });
  }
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

async function toggleHudWindow(forceOpen) {
  const isOpen = Boolean(hudWindow && !hudWindow.isDestroyed());
  if (isOpen && forceOpen !== true) {
    hudWindow.close();
    hudWindow = null;
    broadcastHudStatus(false);
    return { open: false };
  }
  if (isOpen && forceOpen === true) {
    hudWindow.showInactive();
    return { open: true };
  }

  const workArea = screen.getPrimaryDisplay().workArea;
  const hudWidth = 370;
  const hudHeight = 470;
  const x = Math.max(workArea.x + 12, workArea.x + workArea.width - hudWidth - 18);
  const y = Math.max(workArea.y + 12, workArea.y + workArea.height - hudHeight - 16);

  hudWindow = new BrowserWindow({
    width: hudWidth,
    height: hudHeight,
    x,
    y,
    resizable: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: "#00000000",
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  hudWindow.setAlwaysOnTop(true, "screen-saver");
  hudWindow.setIgnoreMouseEvents(true, { forward: true });

  hudWindow.on("closed", () => {
    hudWindow = null;
    broadcastHudStatus(false);
  });

  await hudWindow.loadURL(getEntryUrl("hud"));
  broadcastHudStatus(true);
  if (latestPetState && hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.webContents.send("pat:petStateChanged", {
      ...latestPetState,
      hudPoppedOut: true,
    });
  }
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
        label: "弹出 / 收回桌面置顶桌宠",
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
  ipcMain.handle("pat:getHudStatus", () => ({
    open: Boolean(hudWindow && !hudWindow.isDestroyed()),
  }));
  ipcMain.handle("pat:pushPetState", (_e, state) => {
    latestPetState = state;
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.webContents.send("pat:petStateChanged", state);
    }
    return { ok: true };
  });
  ipcMain.handle("pat:getPetState", () => latestPetState);
  ipcMain.handle("pat:sendPetCommand", (_e, cmd) => {
    if (cmd && cmd.type === "dock_back") {
      if (hudWindow && !hudWindow.isDestroyed()) {
        hudWindow.close();
        hudWindow = null;
        broadcastHudStatus(false);
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
      return { ok: true };
    }
    if (cmd && cmd.type === "focus_main") {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
      return { ok: true };
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("pat:petCommand", cmd);
    }
    return { ok: true };
  });
  ipcMain.on("pat:setHudIgnoreMouse", (_e, ignore) => {
    if (hudWindow && !hudWindow.isDestroyed()) {
      if (ignore) {
        hudWindow.setIgnoreMouseEvents(true, { forward: true });
      } else {
        hudWindow.setIgnoreMouseEvents(false);
      }
    }
  });
  ipcMain.on("pat:moveHudBy", (_e, delta) => {
    if (!hudWindow || hudWindow.isDestroyed() || !delta) return;
    const dx = Math.round(Number(delta.dx) || 0);
    const dy = Math.round(Number(delta.dy) || 0);
    if (dx === 0 && dy === 0) return;
    const [cx, cy] = hudWindow.getPosition();
    hudWindow.setPosition(cx + dx, cy + dy, false);
  });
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

  // Switch into Sandbox 1008 -> pet automatically pops up reading/analysis timer prompt!
  await mainWindow.webContents.executeJavaScript(
    `window.__patSwitchView && window.__patSwitchView("sandbox", "1008")`
  );
  await sleep(1500);

  const outSandbox = path.join(
    REPO_ROOT,
    "assets",
    "desktop_plan_preview_sandbox.png"
  );
  const img2 = await mainWindow.webContents.capturePage();
  fs.writeFileSync(outSandbox, img2.toPNG());

  // Click "开始阅读" inside pet bubble, wait 1.5s, then expand pet panel to verify separated Reading/Analysis/Coding view
  await mainWindow.webContents.executeJavaScript(`
    (async () => {
      const startRead = document.querySelector("[data-pat-start-reading='true']");
      if (startRead) startRead.click();
      await new Promise(r => setTimeout(r, 1500));
      const petBtn = document.querySelector("[data-pat-pet-avatar='true']");
      if (petBtn) petBtn.click();
    })();
  `);
  await sleep(600);
  const outPet = path.join(REPO_ROOT, "assets", "desktop_plan_preview_pet.png");
  const imgPet = await mainWindow.webContents.capturePage();
  fs.writeFileSync(outPet, imgPet.toPNG());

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
