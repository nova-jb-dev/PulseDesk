import path from 'node:path';
import fs from 'node:fs';
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  shell,
  Tray,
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
  UpdateObjectInput,
} from '../src/types';

// Ensure %APPDATA%\PulseDesk on Windows and consistent AppUserModelID for Windows Toast Notifications
app.setName('PulseDesk');
if (process.platform === 'win32') {
  app.setAppUserModelId(app.isPackaged ? 'com.pulsedesk.app' : process.execPath);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let db: PulseDeskDB | null = null;
let scheduler: PulseScheduler | null = null;
let notifier: NotificationDispatcher | null = null;
let isQuitting = false;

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
      // Clear any taskbar overlay so the single live window icon (with amber pulse dot) stays crisp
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
}

function showAndFocusWindow(objectId?: string): void {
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
    mainWindow.webContents.send('pulsedesk:focusObject', objectId);
  }
}

function createTray(): void {
  if (tray) return;
  const icon = loadNativeImage('tray-normal.png');
  tray = new Tray(icon);
  tray.setToolTip('PulseDesk — Work Object & Follow-Up Tracker');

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
  tray.on('click', () => showAndFocusWindow());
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

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    const indexPath = path.join(__dirname, '..', '..', 'dist', 'index.html');
    mainWindow.loadFile(indexPath);
  }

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
      onSelectObject: (objectId) => showAndFocusWindow(objectId),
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
          notifier?.sendOverdueAlert(alert, settings);
        },
        onNotifyBatch: (batchAlerts, settings) => {
          notifier?.sendBatchDigest(batchAlerts, settings);
        },
        onSync: (alerts) => {
          updateTrayAndTaskbar(alerts);
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send(
              'pulsedesk:stateChanged',
              buildStatePayload()
            );
          }
        },
      },
      5_000
    );

    registerIpcHandlers();
    createTray();
    createMainWindow();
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
