import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  CreateActionLogInput,
  CreateObjectInput,
  PulseDeskAPI,
  PulseDeskStatePayload,
  ToastNotificationPayload,
  UpdateObjectInput,
} from '../src/types';

const api: PulseDeskAPI = {
  getState: () => ipcRenderer.invoke('pulsedesk:getState'),
  createObject: (input: CreateObjectInput) =>
    ipcRenderer.invoke('pulsedesk:createObject', input),
  updateObject: (input: UpdateObjectInput) =>
    ipcRenderer.invoke('pulsedesk:updateObject', input),
  deleteObject: (id: string) =>
    ipcRenderer.invoke('pulsedesk:deleteObject', id),
  snoozeObject: (id: string, minutes: number) =>
    ipcRenderer.invoke('pulsedesk:snoozeObject', id, minutes),
  snoozeBatch: (ids: string[], minutes: number) =>
    ipcRenderer.invoke('pulsedesk:snoozeBatch', ids, minutes),
  closeObject: (id: string) =>
    ipcRenderer.invoke('pulsedesk:closeObject', id),
  getActionLogs: (objectId: string) =>
    ipcRenderer.invoke('pulsedesk:getActionLogs', objectId),
  addActionLog: (input: CreateActionLogInput) =>
    ipcRenderer.invoke('pulsedesk:addActionLog', input),
  updateSettings: (partial: Partial<AppSettings>) =>
    ipcRenderer.invoke('pulsedesk:updateSettings', partial),
  testNotification: () => ipcRenderer.invoke('pulsedesk:testNotification'),
  openDataFolder: () => ipcRenderer.invoke('pulsedesk:openDataFolder'),
  openMainWindow: (objectId?: string, focusLog?: boolean) =>
    ipcRenderer.invoke('pulsedesk:openMainWindow', objectId, focusLog),
  hideTrayWindow: () => ipcRenderer.invoke('pulsedesk:hideTrayWindow'),
  dismissToast: () => ipcRenderer.invoke('pulsedesk:dismissToast'),
  getPendingToast: () => ipcRenderer.invoke('pulsedesk:getPendingToast'),

  onStateChanged: (callback: (payload: PulseDeskStatePayload) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: PulseDeskStatePayload
    ) => {
      callback(payload);
    };
    ipcRenderer.on('pulsedesk:stateChanged', listener);
    return () => {
      ipcRenderer.removeListener('pulsedesk:stateChanged', listener);
    };
  },

  onFocusObject: (
    callback: (objectId: string, focusLog?: boolean) => void
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: string | { objectId: string; focusLog?: boolean }
    ) => {
      if (typeof payload === 'string') {
        callback(payload, false);
      } else if (payload && typeof payload.objectId === 'string') {
        callback(payload.objectId, Boolean(payload.focusLog));
      }
    };
    ipcRenderer.on('pulsedesk:focusObject', listener);
    return () => {
      ipcRenderer.removeListener('pulsedesk:focusObject', listener);
    };
  },

  onToastPayload: (callback: (payload: ToastNotificationPayload) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: ToastNotificationPayload
    ) => {
      callback(payload);
    };
    ipcRenderer.on('pulsedesk:toastPayload', listener);
    return () => {
      ipcRenderer.removeListener('pulsedesk:toastPayload', listener);
    };
  },

  platform: process.platform,
  windowMinimize: () => ipcRenderer.invoke('pulsedesk:windowMinimize'),
  windowToggleMaximize: () => ipcRenderer.invoke('pulsedesk:windowToggleMaximize'),
  windowClose: () => ipcRenderer.invoke('pulsedesk:windowClose'),
  windowIsMaximized: () => ipcRenderer.invoke('pulsedesk:windowIsMaximized'),

  onWindowMaximizedChanged: (callback: (maximized: boolean) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      maximized: boolean
    ) => {
      callback(maximized);
    };
    ipcRenderer.on('pulsedesk:windowMaximizedChanged', listener);
    return () => {
      ipcRenderer.removeListener('pulsedesk:windowMaximizedChanged', listener);
    };
  },
};

contextBridge.exposeInMainWorld('pulsedesk', api);
