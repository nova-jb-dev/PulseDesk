import path from 'node:path';
import fs from 'node:fs';
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  screen,
  shell,
  Tray,
  type Rectangle,
} from 'electron';
import { PulseDeskDB } from './db';
import { NotificationDispatcher } from './notifications';
import { evaluateOverdueAlerts, PulseScheduler } from './scheduler';
import type {
  AppSettings,
  CreateActionLogInput,
  CreateObjectInput,
  OverdueAlert,
  PulseDeskStatePayload,
  ToastNotificationPayload,
  UpdateObjectInput,
} from '../src/types';

// Ensure %APPDATA%\PulseDesk on Windows and consistent AppUserModelID for Windows Notifications
app.setName('PulseDesk');
if (process.platform === 'win32') {
  app.setAppUserModelId(app.isPackaged ? 'com.pulsedesk.app' : process.execPath);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let trayWindow: BrowserWindow | null = null;
let toastWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let db: PulseDeskDB | null = null;
let scheduler: PulseScheduler | null = null;
let notifier: NotificationDispatcher | null = null;
let isQuitting = false;
let lastTrayBlurAt = 0;
let pendingToast: ToastNotificationPayload | null = null;

const TRAY_POPOVER_WIDTH = 376;
const TRAY_POPOVER_HEIGHT = 420;
const TOAST_WIDTH = 396;
const TOAST_HEIGHT = 176;

function resolveAssetPath(filename: string): string {
  const candidates = [
    path.join(process.resourcesPath ?? '', 'assets', filename),
    path.join(__dirname, '..', '..', 'assets', filename),
    path.join(app.getAppPath(), 'assets', filename),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[1];
}

function loadRendererRoute(win: BrowserWindow, hash?: string): void {
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    const url = hash ? `${devServerUrl}#${hash}` : devServerUrl;
    void win.loadURL(url);
  } else {
    const indexPath = path.join(__dirname, '..', '..', 'dist', 'index.html');
    void win.loadFile(indexPath, hash ? { hash } : undefined);
  }
}

function applyStartupSetting(enabled: boolean): void {
  if (process.platform !== 'win32' && process.platform !== 'darwin') {
    return;
  }
  try {
    if (!app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath,
        args: [app.getAppPath()],
      });
      return;
    }
    const executablePath =
      process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: executablePath,
    });
  } catch (err) {
    console.error('[PulseDesk] Failed to update Windows startup item:', err);
  }
}

function isLightTheme(mode: AppSettings['themeMode']): boolean {
  return (
    mode === 'light' ||
    (mode === 'system' && !nativeTheme.shouldUseDarkColors)
  );
}

function resolveWindowBackgroundColor(mode: AppSettings['themeMode']): string {
  return isLightTheme(mode) ? '#F7F9FC' : '#0B101B';
}

function resolveTitleBarOverlay(mode: AppSettings['themeMode']): {
  color: string;
  symbolColor: string;
  height: number;
} {
  return isLightTheme(mode)
    ? { color: '#FFFFFF', symbolColor: '#475569', height: 47 }
    : { color: '#090E18', symbolColor: '#94A3B8', height: 47 };
}

function syncWindowTheme(mode: AppSettings['themeMode']): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setBackgroundColor(resolveWindowBackgroundColor(mode));
  if (process.platform === 'win32') {
    mainWindow.setTitleBarOverlay(resolveTitleBarOverlay(mode));
  }
}

function loadNativeImage(filename: string): Electron.NativeImage {
  const assetPath = resolveAssetPath(filename);
  if (!fs.existsSync(assetPath)) {
    return nativeImage.createEmpty();
  }
  return nativeImage.createFromPath(assetPath);
}

function buildStatePayload(): PulseDeskStatePayload {
  if (!db) {
    throw new Error('Database not initialized');
  }
  const objects = db.listObjects();
  const settings = db.getSettings();
  const alerts = evaluateOverdueAlerts(objects, settings, new Date());
  return {
    objects,
    alerts,
    settings,
    dbPath: db.getDbPath(),
  };
}

function updateTrayAndTaskbar(alerts: OverdueAlert[]): void {
  const count = alerts.length;
  const trayIconName = count > 0 ? 'tray-alert.png' : 'tray-normal.png';
  const trayImage = loadNativeImage(trayIconName);

  if (tray) {
    if (!trayImage.isEmpty()) {
      tray.setImage(trayImage);
    }
    tray.setToolTip(
      count > 0
        ? `PulseDesk — ${count} overdue follow-up${count === 1 ? '' : 's'}`
        : 'PulseDesk — All follow-ups on track'
    );
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    const windowIcon = loadNativeImage(count > 0 ? 'icon-alert.png' : 'icon.png');
    if (!windowIcon.isEmpty()) {
      mainWindow.setIcon(windowIcon);
    }
    if (process.platform === 'win32') {
      mainWindow.setOverlayIcon(null, '');
    }
    mainWindow.setTitle(
      count > 0 ? `(${count} Overdue) PulseDesk` : 'PulseDesk'
    );
  }
}

function broadcastState(): void {
  const payload = buildStatePayload();
  updateTrayAndTaskbar(payload.alerts);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('pulsedesk:stateChanged', payload);
  }
  if (trayWindow && !trayWindow.isDestroyed()) {
    trayWindow.webContents.send('pulsedesk:stateChanged', payload);
  }
}

function showAndFocusWindow(objectId?: string, focusLog = false): void {
  if (trayWindow && !trayWindow.isDestroyed() && trayWindow.isVisible()) {
    trayWindow.hide();
  }
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  }
  if (!mainWindow) return;

  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();

  if (objectId) {
    mainWindow.webContents.send('pulsedesk:focusObject', {
      objectId,
      focusLog,
    });
  }
}

function ensureTrayWindow(): BrowserWindow {
  if (trayWindow && !trayWindow.isDestroyed()) {
    return trayWindow;
  }

  trayWindow = new BrowserWindow({
    width: TRAY_POPOVER_WIDTH,
    height: TRAY_POPOVER_HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  loadRendererRoute(trayWindow, 'tray');

  trayWindow.on('blur', () => {
    lastTrayBlurAt = Date.now();
    if (trayWindow && !trayWindow.isDestroyed() && trayWindow.isVisible()) {
      trayWindow.hide();
    }
  });

  trayWindow.on('closed', () => {
    trayWindow = null;
  });

  return trayWindow;
}

function positionAndShowTrayWindow(trayBounds?: Rectangle): void {
  const win = ensureTrayWindow();
  const cursorPoint = screen.getCursorScreenPoint();
  const anchorPoint =
    trayBounds && trayBounds.width > 0
      ? {
          x: Math.round(trayBounds.x + trayBounds.width / 2),
          y: Math.round(trayBounds.y),
        }
      : cursorPoint;

  const display = screen.getDisplayNearestPoint(anchorPoint);
  const { workArea } = display;

  const desiredX = Math.round(anchorPoint.x - TRAY_POPOVER_WIDTH / 2);
  const clampedX = Math.max(
    workArea.x + 8,
    Math.min(desiredX, workArea.x + workArea.width - TRAY_POPOVER_WIDTH - 8)
  );

  // Place above bottom taskbar (or below top taskbar)
  const isTopTaskbar = anchorPoint.y < workArea.y + workArea.height / 2;
  const desiredY = isTopTaskbar
    ? workArea.y + 8
    : workArea.y + workArea.height - TRAY_POPOVER_HEIGHT - 8;

  win.setBounds({
    x: clampedX,
    y: Math.max(workArea.y + 8, desiredY),
    width: TRAY_POPOVER_WIDTH,
    height: TRAY_POPOVER_HEIGHT,
  });

  const payload = buildStatePayload();
  if (!win.webContents.isLoading()) {
    win.webContents.send('pulsedesk:stateChanged', payload);
  } else {
    win.webContents.once('did-finish-load', () => {
      if (!win.isDestroyed()) {
        win.webContents.send('pulsedesk:stateChanged', buildStatePayload());
      }
    });
  }

  win.show();
  win.focus();
}

function toggleTrayPopover(trayBounds?: Rectangle): void {
  if (trayWindow && !trayWindow.isDestroyed() && trayWindow.isVisible()) {
    trayWindow.hide();
    return;
  }
  // Avoid immediately reopening if the user clicked the tray icon to dismiss it
  if (Date.now() - lastTrayBlurAt < 250) {
    return;
  }
  positionAndShowTrayWindow(trayBounds);
}

function ensureToastWindow(): BrowserWindow {
  if (toastWindow && !toastWindow.isDestroyed()) {
    return toastWindow;
  }

  toastWindow = new BrowserWindow({
    width: TOAST_WIDTH,
    height: TOAST_HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  toastWindow.setAlwaysOnTop(true, 'screen-saver');
  loadRendererRoute(toastWindow, 'toast');

  toastWindow.on('closed', () => {
    toastWindow = null;
  });

  return toastWindow;
}

function showCustomToast(payload: ToastNotificationPayload): boolean {
  try {
    pendingToast = payload;
    const win = ensureToastWindow();
    const display = screen.getPrimaryDisplay();
    const { workArea } = display;

    const x = workArea.x + workArea.width - TOAST_WIDTH - 12;
    const y = workArea.y + workArea.height - TOAST_HEIGHT - 12;

    win.setBounds({
      x,
      y,
      width: TOAST_WIDTH,
      height: TOAST_HEIGHT,
    });

    const deliver = () => {
      if (win.isDestroyed()) return;
      win.webContents.send('pulsedesk:toastPayload', payload);
      win.showInactive();
    };

    if (win.webContents.isLoading()) {
      win.webContents.once('did-finish-load', deliver);
    } else {
      deliver();
    }

    return true;
  } catch (err) {
    console.error('[PulseDesk] Failed to show custom toast window:', err);
    return false;
  }
}

function dismissToastWindow(): void {
  pendingToast = null;
  if (toastWindow && !toastWindow.isDestroyed() && toastWindow.isVisible()) {
    toastWindow.hide();
  }
}

function createTray(): void {
  if (tray) return;
  const icon = loadNativeImage('tray-normal.png');
  tray = new Tray(icon);
  tray.setToolTip('PulseDesk — Follow-up tracker');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open PulseDesk',
      click: () => showAndFocusWindow(),
    },
    {
      label: 'Check Timers Now',
      click: () => {
        scheduler?.tick();
        broadcastState();
      },
    },
    { type: 'separator' },
    {
      label: 'Quit PulseDesk',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', (_event, bounds) => toggleTrayPopover(bounds));
  tray.on('double-click', () => showAndFocusWindow());
}

function createMainWindow(): void {
  const icon = loadNativeImage('icon.png');
  const initialTheme = db?.getSettings().themeMode ?? 'dark';

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: 'PulseDesk',
    titleBarStyle: 'hidden',
    ...(process.platform === 'win32'
      ? { titleBarOverlay: resolveTitleBarOverlay(initialTheme) }
      : {}),
    backgroundColor: resolveWindowBackgroundColor(initialTheme),
    icon: icon.isEmpty() ? undefined : icon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('pulsedesk:windowMaximizedChanged', true);
    }
  });

  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('pulsedesk:windowMaximizedChanged', false);
    }
  });

  loadRendererRoute(mainWindow);

  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    const settings = db?.getSettings();
    if (settings?.minimizeToTrayOnClose) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('pulsedesk:getState', () => {
    return buildStatePayload();
  });

  ipcMain.handle('pulsedesk:createObject', (_event, input: CreateObjectInput) => {
    if (!db) throw new Error('DB unavailable');
    const obj = db.createObject(input);
    broadcastState();
    return obj;
  });

  ipcMain.handle('pulsedesk:updateObject', (_event, input: UpdateObjectInput) => {
    if (!db) throw new Error('DB unavailable');
    const obj = db.updateObject(input);
    broadcastState();
    return obj;
  });

  ipcMain.handle('pulsedesk:deleteObject', (_event, id: string) => {
    if (!db) throw new Error('DB unavailable');
    db.deleteObject(id);
    broadcastState();
  });

  ipcMain.handle(
    'pulsedesk:snoozeObject',
    (_event, id: string, minutes: number) => {
      if (!db) throw new Error('DB unavailable');
      const obj = db.snoozeObject(id, minutes);
      broadcastState();
      return obj;
    }
  );

  ipcMain.handle(
    'pulsedesk:snoozeBatch',
    (_event, ids: string[], minutes: number) => {
      if (!db) throw new Error('DB unavailable');
      const uniqueIds = Array.from(new Set(ids));
      for (const id of uniqueIds) {
        if (db.getObject(id)) {
          db.snoozeObject(id, minutes);
        }
      }
      broadcastState();
    }
  );

  ipcMain.handle('pulsedesk:closeObject', (_event, id: string) => {
    if (!db) throw new Error('DB unavailable');
    const obj = db.closeObject(id);
    broadcastState();
    return obj;
  });

  ipcMain.handle('pulsedesk:getActionLogs', (_event, objectId: string) => {
    if (!db) throw new Error('DB unavailable');
    return db.getActionLogs(objectId);
  });

  ipcMain.handle(
    'pulsedesk:addActionLog',
    (_event, input: CreateActionLogInput) => {
      if (!db) throw new Error('DB unavailable');
      const result = db.addActionLog(input);
      broadcastState();
      return result;
    }
  );

  ipcMain.handle(
    'pulsedesk:updateSettings',
    (_event, partial: Partial<AppSettings>) => {
      if (!db) throw new Error('DB unavailable');
      const updated = db.updateSettings(partial);
      if (partial.launchAtStartup !== undefined) {
        applyStartupSetting(updated.launchAtStartup);
      }
      if (partial.themeMode !== undefined) {
        syncWindowTheme(updated.themeMode);
      }
      scheduler?.tick();
      broadcastState();
      return updated;
    }
  );

  ipcMain.handle('pulsedesk:testNotification', () => {
    if (!db || !notifier) {
      return { ok: false, method: 'none', error: 'App not initialized' };
    }
    return notifier.sendTest(db.getSettings());
  });

  ipcMain.handle('pulsedesk:openDataFolder', () => {
    if (!db) return;
    const dbFile = db.getDbPath();
    if (fs.existsSync(dbFile)) {
      shell.showItemInFolder(dbFile);
    } else {
      void shell.openPath(path.dirname(dbFile));
    }
  });

  ipcMain.handle(
    'pulsedesk:openMainWindow',
    (_event, objectId?: string, focusLog?: boolean) => {
      showAndFocusWindow(objectId, Boolean(focusLog));
    }
  );

  ipcMain.handle('pulsedesk:hideTrayWindow', () => {
    if (trayWindow && !trayWindow.isDestroyed() && trayWindow.isVisible()) {
      trayWindow.hide();
    }
  });

  ipcMain.handle('pulsedesk:dismissToast', () => {
    dismissToastWindow();
  });

  ipcMain.handle('pulsedesk:getPendingToast', () => {
    return pendingToast;
  });

  ipcMain.handle('pulsedesk:windowMinimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize();
    }
  });

  ipcMain.handle('pulsedesk:windowToggleMaximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle('pulsedesk:windowClose', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close();
    }
  });

  ipcMain.handle('pulsedesk:windowIsMaximized', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    return mainWindow.isMaximized();
  });
}

app.on('second-instance', () => {
  showAndFocusWindow();
});

app.on('before-quit', () => {
  isQuitting = true;
  scheduler?.stop();
  if (trayWindow && !trayWindow.isDestroyed()) {
    trayWindow.destroy();
    trayWindow = null;
  }
  if (toastWindow && !toastWindow.isDestroyed()) {
    toastWindow.destroy();
    toastWindow = null;
  }
  db?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});

if (gotSingleInstanceLock) {
  app.whenReady().then(async () => {
    const dbPath = path.join(app.getPath('userData'), 'pulsedesk.db');
    db = new PulseDeskDB({ dbPath });
    await db.init();
    applyStartupSetting(db.getSettings().launchAtStartup);

    notifier = new NotificationDispatcher({
      iconPath: resolveAssetPath('icon.png'),
      onSelectObject: (objectId, focusLog) =>
        showAndFocusWindow(objectId, Boolean(focusLog)),
      onShowCustomToast: (payload) => showCustomToast(payload),
      onFallbackBalloon: (title, content) => {
        if (tray && process.platform === 'win32') {
          tray.displayBalloon({
            icon: loadNativeImage('icon.png'),
            title,
            content,
            noSound: !(db?.getSettings().soundEnabled ?? true),
          });
        }
      },
    });

    scheduler = new PulseScheduler(
      db,
      {
        onNotify: (alert, settings) => {
          const obj = db?.getObject(alert.objectId) ?? null;
          const latestLog = db?.getLatestActionLog(alert.objectId) ?? null;
          notifier?.sendOverdueAlert(alert, settings, {
            object: obj,
            latestLog,
          });
        },
        onNotifyBatch: (batchAlerts, settings) => {
          notifier?.sendBatchDigest(batchAlerts, settings);
        },
        onSync: (alerts) => {
          updateTrayAndTaskbar(alerts);
          const payload = buildStatePayload();
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('pulsedesk:stateChanged', payload);
          }
          if (trayWindow && !trayWindow.isDestroyed()) {
            trayWindow.webContents.send('pulsedesk:stateChanged', payload);
          }
        },
      },
      5_000
    );

    registerIpcHandlers();
    createTray();
    createMainWindow();
    // Pre-warm hidden tray & toast windows so first click/alert is instant
    ensureTrayWindow();
    ensureToastWindow();

    nativeTheme.on('updated', () => {
      const mode = db?.getSettings().themeMode ?? 'dark';
      if (mode === 'system') {
        syncWindowTheme(mode);
      }
    });
    scheduler.start();
    broadcastState();
  });
}
