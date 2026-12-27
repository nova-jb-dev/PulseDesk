import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  CreateActionLogInput,
  CreateObjectInput,
  PulseDeskAPI,
  PulseDeskStatePayload,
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

  onFocusObject: (callback: (objectId: string) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      objectId: string
    ) => {
      callback(objectId);
    };
    ipcRenderer.on('pulsedesk:focusObject', listener);
    return () => {
      ipcRenderer.removeListener('pulsedesk:focusObject', listener);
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
