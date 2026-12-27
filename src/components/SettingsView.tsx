import { useState } from 'react';
import {
  Bell,
  Check,
  Database,
  Palette,
  Plus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import appIcon from '../assets/icon.png';
import {
  resolveObjectColor,
  type AppSettings,
  type OverdueAlert,
  type ThemeMode,
} from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  knownTypes: string[];
  alerts: OverdueAlert[];
  objectCount: number;
  dbPath: string;
  testNotifyStatus: string | null;
  hasElectronBridge: boolean;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onSetTypeColor: (typeName: string, hex: string) => Promise<void>;
  onTestNotification: () => Promise<void>;
  onClose: () => void;
}

const THEME_TILES: {
  key: ThemeMode;
  title: string;
  subtitle: string;
}[] = [
  {
    key: 'dark',
    title: 'Dark · Carbon Teal',
    subtitle: 'Deep neutral carbon',
  },
  {
    key: 'light',
    title: 'Light · Daylight Desk',
    subtitle: 'High-contrast alabaster',
  },
  {
    key: 'system',
    title: 'System · Match Windows',
    subtitle: 'Follows OS setting',
  },
];

export function SettingsView({
  settings,
  knownTypes,
  alerts,
  objectCount,
  dbPath,
  testNotifyStatus,
  hasElectronBridge,
  onUpdateSettings,
  onSetTypeColor,
  onTestNotification,
  onClose,
}: SettingsViewProps) {
  const [addingType, setAddingType] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeColor, setNewTypeColor] = useState('#14B8A6');

  const handleAddCustomType = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTypeName.trim();
    if (!cleaned) return;
    await onSetTypeColor(cleaned, newTypeColor);
    setNewTypeName('');
    setAddingType(false);
  };

  const sampleAlert = alerts[0];
  const toastTitle =
    sampleAlert?.title ?? 'Ticket #1042 — SSL certificate renewal check';
  const toastBody = sampleAlert
    ? `${sampleAlert.type} · ${sampleAlert.reason === 'due' ? 'Follow-Up Due' : 'Idle Watchdog'} — ${sampleAlert.message}`
    : 'Ticket · Follow-Up Due — Overdue 14m 22s';

  const trayAlertCount = alerts.length > 0 ? alerts.length : 2;

  return (
    <div className="space-y-5 pb-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-bold tracking-tight text-[var(--pd-text)]">
            Watchdog & Desktop Settings
          </h2>
          <p className="mt-0.5 text-xs text-[var(--pd-text-secondary)]">
            Local-first preferences stored in SQLite
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-[var(--pd-accent)] px-5 py-2 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
        >
          Done
        </button>
      </div>

      {/* 2-Column Settings Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-4 xl:col-span-7">
          {/* Appearance & Colour Scheme */}
          <section className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-4 shadow-[var(--pd-shadow-card)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-sm font-semibold text-[var(--pd-text)]">
                Theme & Colour Scheme
              </h3>
              <span className="text-[11px] text-[var(--pd-text-muted)]">
                Instant preview
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {THEME_TILES.map((tile) => {
                const selected = settings.themeMode === tile.key;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={() => void onUpdateSettings({ themeMode: tile.key })}
                    className={`relative flex flex-col rounded-2xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-[var(--pd-accent)] bg-[var(--pd-accent-soft)] ring-1 ring-[var(--pd-accent-border)]'
                        : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] hover:border-[var(--pd-border-strong)]'
                    }`}
                  >
                    {selected && (
                      <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--pd-accent)] text-[var(--pd-accent-fg)]">
                        <Check className="h-3 w-3" />
                      </span>
                    )}

                    {/* Mini UI Wireframe Preview */}
                    <div className="mb-2.5 h-14 w-full overflow-hidden rounded-xl border border-[var(--pd-border)]">
                      {tile.key === 'dark' ? (
                        <div className="flex h-full w-full flex-col justify-between bg-[#09090B] p-2">
                          <div className="h-2 w-10 rounded-full bg-[#14B8A6]" />
                          <div className="space-y-1">
                            <div className="h-2 w-full rounded bg-[#18181B]" />
                            <div className="h-2 w-3/4 rounded bg-[#18181B]" />
                          </div>
                        </div>
                      ) : tile.key === 'light' ? (
                        <div className="flex h-full w-full flex-col justify-between bg-[#F4F6FA] p-2">
                          <div className="h-2 w-10 rounded-full bg-[#0284C7]" />
                          <div className="space-y-1">
                            <div className="h-2 w-full rounded bg-white shadow-xs" />
                            <div className="h-2 w-3/4 rounded bg-white shadow-xs" />
                          </div>
                        </div>
                      ) : (
                        <div className="grid h-full w-full grid-cols-2">
                          <div className="flex flex-col justify-between bg-[#09090B] p-2">
                            <div className="h-2 w-6 rounded-full bg-[#14B8A6]" />
                            <div className="h-2 w-full rounded bg-[#18181B]" />
                          </div>
                          <div className="flex flex-col justify-between bg-[#F4F6FA] p-2">
                            <div className="h-2 w-6 rounded-full bg-[#0284C7]" />
                            <div className="h-2 w-full rounded bg-white" />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="text-xs font-semibold text-[var(--pd-text)]">
                      {tile.title}
                    </div>
                    <div className="text-[11px] text-[var(--pd-text-muted)]">
                      {selected ? 'Active theme' : tile.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--pd-text)]">
                  Show my day across the top
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--pd-text-muted)]">
                  Turn this off to fit more items on a small screen.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.showTimeline}
                aria-label="Show my day across the top"
                onClick={() =>
                  void onUpdateSettings({ showTimeline: !settings.showTimeline })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
                  settings.showTimeline
                    ? 'bg-[var(--pd-accent)]'
                    : 'bg-[var(--pd-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                    settings.showTimeline ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* Default Idle Alert Threshold */}
          <section className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-4 shadow-[var(--pd-shadow-card)]">
            <h3 className="font-heading text-sm font-semibold text-[var(--pd-text)]">
              Default Idle Alert Threshold
            </h3>
            <p className="mt-0.5 text-xs text-[var(--pd-text-secondary)]">
              Trigger a Watchdog reminder when an active object has no logged activity
            </p>
            <div className="mt-3 inline-flex flex-wrap gap-1.5 rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-1">
              {[30, 60, 120, 240, 0].map((mins) => {
                const active = settings.defaultWatchdogMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() =>
                      void onUpdateSettings({ defaultWatchdogMinutes: mins })
                    }
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'bg-[var(--pd-accent)] text-[var(--pd-accent-fg)]'
                        : 'text-[var(--pd-text-secondary)] hover:text-[var(--pd-text)]'
                    }`}
                  >
                    {mins === 0 ? 'Off' : mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Object Type Colours */}
          <section className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-4 shadow-[var(--pd-shadow-card)]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-[var(--pd-accent)]" />
                <h3 className="font-heading text-sm font-semibold text-[var(--pd-text)]">
                  Object Type Colours
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddingType((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]"
              >
                <Plus className="h-3.5 w-3.5" />
                {addingType ? 'Cancel' : 'Add Custom Type'}
              </button>
            </div>

            {addingType && (
              <form
                onSubmit={handleAddCustomType}
                className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--pd-accent-border)] bg-[var(--pd-surface-subtle)] p-2.5"
              >
                <input
                  type="text"
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder="e.g. Incident, Onboarding..."
                  className="min-w-0 flex-1 rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3 py-1.5 text-xs text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
                />
                <input
                  type="color"
                  aria-label="New type colour"
                  value={newTypeColor}
                  onChange={(e) => setNewTypeColor(e.target.value)}
                  className="h-7 w-8 cursor-pointer rounded-lg border border-[var(--pd-border)] bg-transparent p-0"
                />
                <button
                  type="submit"
                  className="rounded-full bg-[var(--pd-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
                >
                  Save Type
                </button>
              </form>
            )}

            <div className="divide-y divide-[var(--pd-border)]">
              {knownTypes.map((typeName) => {
                const color = resolveObjectColor(
                  typeName,
                  null,
                  settings.typeColors
                );
                return (
                  <div
                    key={typeName}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        style={{ backgroundColor: color }}
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                      />
                      <span className="truncate text-xs font-medium text-[var(--pd-text)]">
                        {typeName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num text-[11px] text-[var(--pd-text-muted)]">
                        {color.toUpperCase()}
                      </span>
                      <input
                        type="color"
                        aria-label={`${typeName} colour`}
                        value={color}
                        onChange={(e) =>
                          void onSetTypeColor(typeName, e.target.value)
                        }
                        className="h-6 w-7 cursor-pointer rounded-lg border border-[var(--pd-border)] bg-transparent p-0"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Windows Behavior Toggles */}
          <section className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-4 shadow-[var(--pd-shadow-card)]">
            <h3 className="font-heading mb-3 text-sm font-semibold text-[var(--pd-text)]">
              Windows Behavior
            </h3>
            <div className="space-y-3">
              {[
                {
                  key: 'soundEnabled' as const,
                  label: 'Notification sound',
                  hint: 'Play subtle chime on overdue follow-up alerts',
                  checked: settings.soundEnabled,
                  icon: settings.soundEnabled ? Volume2 : VolumeX,
                },
                {
                  key: 'minimizeToTrayOnClose' as const,
                  label: 'Keep running in system tray on close',
                  hint: 'Watchdog continues monitoring timers in the background',
                  checked: settings.minimizeToTrayOnClose,
                },
                {
                  key: 'launchAtStartup' as const,
                  label: 'Launch at Windows startup',
                  hint: 'Start PulseDesk automatically when you sign in',
                  checked: settings.launchAtStartup,
                },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <div
                    key={row.key}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--pd-text)]">
                        {Icon && (
                          <Icon className="h-3.5 w-3.5 text-[var(--pd-accent)]" />
                        )}
                        {row.label}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--pd-text-muted)]">
                        {row.hint}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={row.checked}
                      aria-label={row.label}
                      onClick={() =>
                        void onUpdateSettings({ [row.key]: !row.checked })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
                        row.checked
                          ? 'bg-[var(--pd-accent)]'
                          : 'bg-[var(--pd-border-strong)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                          row.checked ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Local SQLite Database Card */}
          <section className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-4 shadow-[var(--pd-shadow-card)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                  <Database className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h3 className="font-heading text-sm font-semibold text-[var(--pd-text)]">
                    Local SQLite Database
                  </h3>
                  <p className="text-[11px] text-[var(--pd-text-secondary)]">
                    {objectCount} tracked object{objectCount === 1 ? '' : 's'} · 100% local
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wider ${
                  hasElectronBridge
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {hasElectronBridge ? 'CONNECTED' : 'BROWSER PREVIEW'}
              </span>
            </div>
            <div className="font-mono-num mt-3 rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3 py-2 text-[11px] text-[var(--pd-text-secondary)] break-all">
              {dbPath || '%APPDATA%\\PulseDesk\\pulsedesk.db (Electron runtime)'}
            </div>
          </section>
        </div>

        {/* Right Column: Notification & System Tray Previews */}
        <div className="space-y-4 xl:col-span-5">
          {/* Test Action Strip */}
          <section className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-4 shadow-[var(--pd-shadow-card)]">
            <button
              type="button"
              onClick={() => void onTestNotification()}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--pd-accent)] px-4 py-2 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
            >
              <Bell className="h-3.5 w-3.5" />
              Send Test Notification
            </button>
            {testNotifyStatus ? (
              <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {testNotifyStatus}
              </span>
            ) : (
              <span className="text-[11px] text-[var(--pd-text-muted)]">
                Tests native Windows Toast / Tray
              </span>
            )}
          </section>

          {/* Windows 11 Native Toast Preview */}
          <section className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-4 shadow-[var(--pd-shadow-card)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[var(--pd-text-secondary)]">
                Windows 11 Native Toast Preview
              </h3>
              <span className="text-[11px] text-[var(--pd-text-muted)]">
                WinRT Toast
              </span>
            </div>
            <div className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-3.5 shadow-sm">
              <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--pd-text-muted)]">
                <img
                  src={appIcon}
                  alt="PulseDesk"
                  className="h-5 w-5 shrink-0 object-contain"
                />
                PulseDesk
              </div>
              <p className="font-heading mt-2 text-xs font-semibold text-[var(--pd-text)]">
                {toastTitle}
              </p>
              <p className="mt-1 text-xs text-[var(--pd-text-secondary)]">
                {toastBody}
              </p>
              <p className="mt-2.5 border-t border-[var(--pd-border)] pt-2 text-[10px] text-[var(--pd-text-muted)]">
                Click notification to jump directly to object
              </p>
            </div>
          </section>

          {/* Windows System Tray Preview */}
          <section className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-4 shadow-[var(--pd-shadow-card)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[var(--pd-text-secondary)]">
                Windows System Tray Preview
              </h3>
              <span className="text-[11px] text-[var(--pd-text-muted)]">
                Taskbar
              </span>
            </div>

            <div className="flex flex-col items-end gap-2">
              <div className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3 py-1 text-[11px] font-medium text-[var(--pd-text)] shadow-xs">
                PulseDesk — {trayAlertCount} overdue follow-up
                {trayAlertCount === 1 ? '' : 's'}
              </div>

              <div className="flex w-full items-center justify-between rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2.5">
                <span className="text-xs text-[var(--pd-text-muted)]">
                  System Tray
                </span>
                <div className="flex items-center gap-3">
                  <span
                    title="Normal tray icon"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--pd-border)] bg-[var(--pd-surface)]"
                  >
                    <img
                      src={appIcon}
                      alt="PulseDesk"
                      className="h-5 w-5 shrink-0 object-contain"
                    />
                  </span>
                  <span
                    title="Overdue alert tray icon"
                    className="relative flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--pd-accent-border)] bg-[var(--pd-surface)]"
                  >
                    <img
                      src={appIcon}
                      alt="PulseDesk Alert"
                      className="h-5 w-5 shrink-0 object-contain"
                    />
                    <span className="font-mono-num absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                      {trayAlertCount}
                    </span>
                  </span>
                  <span className="font-mono-num text-[10px] leading-tight text-[var(--pd-text-muted)] text-right">
                    14:20
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
