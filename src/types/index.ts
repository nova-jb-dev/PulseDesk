export const OBJECT_TYPES = [
  'Ticket',
  'Project',
  'Sales Lead',
  'Job',
  'Internal Task',
] as const;

export type ObjectType = (typeof OBJECT_TYPES)[number] | (string & {});

export const OBJECT_STATUSES = [
  'Active',
  'Waiting',
  'Snoozed',
  'Closed',
] as const;

export type ObjectStatus = (typeof OBJECT_STATUSES)[number];

export const ACTION_TYPES = [
  'Worked on',
  'Emailed',
  'Called',
  'Chased',
  'Private note',
] as const;

export type ActionType = (typeof ACTION_TYPES)[number] | (string & {});

export type TimerPresetKey = '15m' | '30m' | '1h' | '4h' | '1d' | 'custom' | 'none';

export type ThemeMode = 'dark' | 'light' | 'system';

export type ViewMode = 'list' | 'board';

export interface Preset {
  key: TimerPresetKey;
  label: string;
  shortLabel: string;
  minutes?: number;
}

export const TIMER_PRESETS: Preset[] = [
  { key: '15m', label: '15 min', shortLabel: '15 min', minutes: 15 },
  { key: '30m', label: '30 min', shortLabel: '30 min', minutes: 30 },
  { key: '1h', label: '1 hour', shortLabel: '1 hour', minutes: 60 },
  { key: '4h', label: '4 hours', shortLabel: '4 hours', minutes: 240 },
  { key: '1d', label: '1 day', shortLabel: '1 day', minutes: 1440 },
];

export const COLOR_SWATCHES = [
  { name: 'Electric Cyan', hex: '#06B6D4' },
  { name: 'Sky Blue', hex: '#38BDF8' },
  { name: 'Indigo', hex: '#6366F1' },
  { name: 'Violet', hex: '#8B5CF6' },
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Rose', hex: '#F43F5E' },
  { name: 'Orange', hex: '#F97316' },
  { name: 'Teal', hex: '#14B8A6' },
  { name: 'Slate', hex: '#64748B' },
] as const;

export const DEFAULT_TYPE_COLORS: Record<string, string> = {
  Ticket: '#06B6D4',
  Project: '#6366F1',
  'Sales Lead': '#10B981',
  Job: '#8B5CF6',
  'Internal Task': '#64748B',
};

export function resolveObjectColor(
  type: string,
  customColor: string | null | undefined,
  typeColors: Record<string, string>
): string {
  if (customColor && /^#[0-9A-Fa-f]{6}$/.test(customColor)) {
    return customColor;
  }
  const mapped = typeColors[type] ?? DEFAULT_TYPE_COLORS[type];
  if (mapped && /^#[0-9A-Fa-f]{6}$/.test(mapped)) {
    return mapped;
  }
  // Deterministic fallback colour for custom types without an explicit mapping
  let hash = 0;
  for (let i = 0; i < type.length; i++) {
    hash = (hash * 31 + type.charCodeAt(i)) >>> 0;
  }
  return COLOR_SWATCHES[hash % COLOR_SWATCHES.length].hex;
}

export interface WorkObject {
  id: string;
  type: ObjectType;
  title: string;
  client: string;
  description: string;
  status: ObjectStatus;
  customColor: string | null;
  lastActionAt: string;
  nextActionDue: string | null;
  snoozedUntil: string | null;
  watchdogMinutes: number | null;
  dueNotifiedFor: string | null;
  untouchedNotifiedFor: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActionLog {
  id: string;
  objectId: string;
  actionType: ActionType;
  summary: string;
  timestamp: string;
  nextActionDue: string | null;
}

export type AlertReason = 'due' | 'untouched';

export interface OverdueAlert {
  objectId: string;
  title: string;
  type: ObjectType;
  status: ObjectStatus;
  reason: AlertReason;
  overdueSince: string;
  elapsedMs: number;
  message: string;
}

export interface AppSettings {
  defaultWatchdogMinutes: number;
  soundEnabled: boolean;
  minimizeToTrayOnClose: boolean;
  launchAtStartup: boolean;
  typeColors: Record<string, string>;
  themeMode: ThemeMode;
  viewMode: ViewMode;
  showTimeline: boolean;
  timelineMinimized: boolean;
  workingHoursEnabled: boolean;
  workingDays: number[];
  workingHoursStart: string;
  workingHoursEnd: string;
  trayDefaultType: string;
}

export interface CreateObjectInput {
  type: ObjectType;
  title: string;
  client?: string;
  description?: string;
  status?: ObjectStatus;
  customColor?: string | null;
  nextActionDue?: string | null;
  watchdogMinutes?: number | null;
  initialNote?: string;
}

export interface UpdateObjectInput {
  id: string;
  type?: ObjectType;
  title?: string;
  client?: string;
  description?: string;
  status?: ObjectStatus;
  customColor?: string | null;
  nextActionDue?: string | null;
  snoozedUntil?: string | null;
  watchdogMinutes?: number | null;
}

export interface CreateActionLogInput {
  objectId: string;
  actionType: ActionType;
  summary: string;
  nextActionDue: string | null;
  newStatus?: ObjectStatus;
}

export interface PulseDeskStatePayload {
  objects: WorkObject[];
  alerts: OverdueAlert[];
  settings: AppSettings;
  dbPath: string;
}

export interface ToastNotificationPayload {
  id: string;
  kind: 'single' | 'batch' | 'test';
  objectId?: string;
  objectIds?: string[];
  title: string;
  body: string;
  soundEnabled: boolean;
  themeMode: ThemeMode;
}

export interface PulseDeskAPI {
  getState: () => Promise<PulseDeskStatePayload>;
  createObject: (input: CreateObjectInput) => Promise<WorkObject>;
  updateObject: (input: UpdateObjectInput) => Promise<WorkObject>;
  deleteObject: (id: string) => Promise<void>;
  snoozeObject: (id: string, minutes: number) => Promise<WorkObject>;
  snoozeBatch: (ids: string[], minutes: number) => Promise<void>;
  closeObject: (id: string) => Promise<WorkObject>;
  getActionLogs: (objectId: string) => Promise<ActionLog[]>;
  addActionLog: (input: CreateActionLogInput) => Promise<{ object: WorkObject; log: ActionLog }>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  testNotification: () => Promise<{ ok: boolean; method: string; error?: string }>;
  openDataFolder: () => Promise<void>;
  openMainWindow: (objectId?: string, focusLog?: boolean) => Promise<void>;
  hideTrayWindow: () => Promise<void>;
  dismissToast: () => Promise<void>;
  getPendingToast: () => Promise<ToastNotificationPayload | null>;
  onStateChanged: (callback: (payload: PulseDeskStatePayload) => void) => () => void;
  onFocusObject: (callback: (objectId: string, focusLog?: boolean) => void) => () => void;
  onToastPayload: (callback: (payload: ToastNotificationPayload) => void) => () => void;
  platform: string;
  windowMinimize: () => Promise<void>;
  windowToggleMaximize: () => Promise<boolean>;
  windowClose: () => Promise<void>;
  windowIsMaximized: () => Promise<boolean>;
  onWindowMaximizedChanged: (callback: (maximized: boolean) => void) => () => void;
}
