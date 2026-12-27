import { useState } from 'react';
import {
  COLOR_SWATCHES,
  resolveObjectColor,
  type AppSettings,
  type ThemeMode,
  type ViewMode,
} from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  knownTypes: string[];
  typeItemCounts: Record<string, number>;
  dbPath: string;
  testNotifyStatus: string | null;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onSetTypeColor: (typeName: string, hex: string) => Promise<void>;
  onTestNotification: () => Promise<void>;
  onOpenDataFolder: () => Promise<void>;
}

const QUIET_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 120, label: '2 hours' },
  { minutes: 240, label: '4 hours' },
  { minutes: 0, label: 'Never' },
];

const WEEKDAYS: { day: number; label: string }[] = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
];

const THEME_OPTIONS: { key: ThemeMode; label: string }[] = [
  { key: 'system', label: 'Match Windows' },
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
];

const LAYOUT_OPTIONS: { key: ViewMode; label: string }[] = [
  { key: 'list', label: 'List' },
  { key: 'board', label: 'Board' },
];

function ToggleSwitch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
        checked ? 'bg-[var(--pd-accent)]' : 'bg-[var(--pd-border-strong)]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SettingsView({
  settings,
  knownTypes,
  typeItemCounts,
  dbPath,
  testNotifyStatus,
  onUpdateSettings,
  onSetTypeColor,
  onTestNotification,
  onOpenDataFolder,
}: SettingsViewProps) {
  const [newTypeName, setNewTypeName] = useState('');

  const handleToggleWorkingDay = (day: number) => {
    const exists = settings.workingDays.includes(day);
    const next = exists
      ? settings.workingDays.filter((d) => d !== day)
      : [...settings.workingDays, day];
    void onUpdateSettings({ workingDays: next });
  };

  const handleAddType = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTypeName.trim();
    if (!cleaned) return;
    const used = new Set(
      Object.values(settings.typeColors).map((c) => c.toLowerCase())
    );
    const nextColor =
      COLOR_SWATCHES.find((s) => !used.has(s.hex.toLowerCase()))?.hex ??
      COLOR_SWATCHES[knownTypes.length % COLOR_SWATCHES.length].hex;
    await onSetTypeColor(cleaned, nextColor);
    setNewTypeName('');
  };

  return (
    <div className="mx-auto max-w-[820px] px-6 py-8 pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-baseline gap-3 pb-6">
        <h1 className="font-heading text-[24px] font-semibold tracking-tight text-[var(--pd-text)]">
          Settings
        </h1>
        <span className="text-[13px] text-[var(--pd-text-muted)]">
          Changes save straight away.
        </span>
      </div>

      <div className="divide-y divide-[var(--pd-border)] border-t border-[var(--pd-border)]">
        {/* Reminders */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-[170px_1fr]">
          <h2 className="text-[13.5px] font-semibold text-[var(--pd-text)]">
            Reminders
          </h2>

          <div className="space-y-6">
            {/* Quiet items */}
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                  Remind me about quiet items after
                </div>
                <p className="mt-0.5 text-[12.5px] text-[var(--pd-text-muted)]">
                  Only for items with no follow-up set. A follow-up time always wins.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1">
                {QUIET_OPTIONS.map((opt) => {
                  const active = settings.defaultWatchdogMinutes === opt.minutes;
                  return (
                    <button
                      key={opt.minutes}
                      type="button"
                      onClick={() =>
                        void onUpdateSettings({
                          defaultWatchdogMinutes: opt.minutes,
                        })
                      }
                      className={`rounded-md px-2.5 py-1.5 text-[13px] transition ${
                        active
                          ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                          : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Working hours */}
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                    Only remind me in working hours
                  </div>
                  <p className="mt-0.5 text-[12.5px] text-[var(--pd-text-muted)]">
                    Anything due overnight waits, then arrives as one notification.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.workingHoursEnabled}
                  label="Only remind me in working hours"
                  onChange={() =>
                    void onUpdateSettings({
                      workingHoursEnabled: !settings.workingHoursEnabled,
                    })
                  }
                />
              </div>

              {/* Days + Time Range */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 pt-0.5 transition-opacity ${
                  settings.workingHoursEnabled
                    ? 'opacity-100'
                    : 'pointer-events-none opacity-45'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1">
                  {WEEKDAYS.map((d) => {
                    const active = settings.workingDays.includes(d.day);
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => handleToggleWorkingDay(d.day)}
                        className={`rounded-md px-2.5 py-1.5 text-[12.5px] transition ${
                          active
                            ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                            : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    aria-label="Working hours start"
                    value={settings.workingHoursStart}
                    onChange={(e) =>
                      void onUpdateSettings({ workingHoursStart: e.target.value })
                    }
                    className="font-mono-num rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-2.5 py-1.5 text-[13px] text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
                  />
                  <span className="text-[13px] text-[var(--pd-text-muted)]">
                    to
                  </span>
                  <input
                    type="time"
                    aria-label="Working hours end"
                    value={settings.workingHoursEnd}
                    onChange={(e) =>
                      void onUpdateSettings({ workingHoursEnd: e.target.value })
                    }
                    className="font-mono-num rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-2.5 py-1.5 text-[13px] text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Play a sound */}
            <div className="flex items-center justify-between gap-4">
              <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                Play a sound
              </div>
              <ToggleSwitch
                checked={settings.soundEnabled}
                label="Play a sound"
                onChange={() =>
                  void onUpdateSettings({ soundEnabled: !settings.soundEnabled })
                }
              />
            </div>

            {/* Send a test */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                  Check that Windows is showing notifications
                </div>
                {testNotifyStatus && (
                  <p className="mt-0.5 text-[12px] text-[var(--pd-accent)]">
                    {testNotifyStatus}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void onTestNotification()}
                className="rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
              >
                Send a test
              </button>
            </div>
          </div>
        </section>

        {/* Types */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-[170px_1fr]">
          <h2 className="text-[13.5px] font-semibold text-[var(--pd-text)]">
            Types
          </h2>

          <div className="space-y-3">
            {knownTypes.map((typeName) => {
              const color = resolveObjectColor(typeName, null, settings.typeColors);
              const count = typeItemCounts[typeName] ?? 0;
              return (
                <div
                  key={typeName}
                  className="flex items-center justify-between gap-3 py-0.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <label
                      title={`Change colour for ${typeName}`}
                      style={{ backgroundColor: color }}
                      className="relative h-6 w-6 shrink-0 cursor-pointer rounded-md border border-black/10 transition hover:scale-105"
                    >
                      <input
                        type="color"
                        aria-label={`${typeName} colour`}
                        value={color}
                        onChange={(e) =>
                          void onSetTypeColor(typeName, e.target.value)
                        }
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>
                    <span className="truncate text-[13.5px] font-medium text-[var(--pd-text)]">
                      {typeName}
                    </span>
                  </div>
                  <span className="font-mono-num shrink-0 text-[12.5px] text-[var(--pd-text-muted)]">
                    {count} {count === 1 ? 'item' : 'items'}
                  </span>
                </div>
              );
            })}

            <form
              onSubmit={handleAddType}
              className="flex items-center gap-2.5 pt-2"
            >
              <input
                type="text"
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                placeholder="New type, such as Change request"
                className="min-w-0 flex-1 rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3 py-2 text-[13px] text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newTypeName.trim()}
                className="shrink-0 rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)] disabled:opacity-45"
              >
                Add type
              </button>
            </form>

            {/* Default type for quick-add from system tray */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                  Default type when adding from system tray
                </div>
                <p className="mt-0.5 text-[12.5px] text-[var(--pd-text-muted)]">
                  Used by the quick-add box at the bottom of the tray window.
                </p>
              </div>
              <select
                aria-label="Default type when adding from system tray"
                value={
                  knownTypes.includes(settings.trayDefaultType)
                    ? settings.trayDefaultType
                    : knownTypes[0] ?? 'Ticket'
                }
                onChange={(e) =>
                  void onUpdateSettings({ trayDefaultType: e.target.value })
                }
                className="rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3 py-1.5 text-[13px] text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
              >
                {knownTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Appearance */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-[170px_1fr]">
          <h2 className="text-[13.5px] font-semibold text-[var(--pd-text)]">
            Appearance
          </h2>

          <div className="space-y-5">
            {/* Theme */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                Theme
              </div>
              <div className="flex items-center gap-1">
                {THEME_OPTIONS.map((opt) => {
                  const active = settings.themeMode === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => void onUpdateSettings({ themeMode: opt.key })}
                      className={`rounded-md px-3 py-1.5 text-[13px] transition ${
                        active
                          ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                          : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layout */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                Layout
              </div>
              <div className="flex items-center gap-1">
                {LAYOUT_OPTIONS.map((opt) => {
                  const active = settings.viewMode === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => void onUpdateSettings({ viewMode: opt.key })}
                      className={`rounded-md px-3 py-1.5 text-[13px] transition ${
                        active
                          ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                          : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Show my day across the top */}
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                  Show my day across the top
                </div>
                <p className="mt-0.5 text-[12.5px] text-[var(--pd-text-muted)]">
                  Turn this off to fit more items on a small screen.
                </p>
              </div>
              <ToggleSwitch
                checked={settings.showTimeline}
                label="Show my day across the top"
                onChange={() =>
                  void onUpdateSettings({ showTimeline: !settings.showTimeline })
                }
              />
            </div>
          </div>
        </section>

        {/* Starting up */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-[170px_1fr]">
          <h2 className="text-[13.5px] font-semibold text-[var(--pd-text)]">
            Starting up
          </h2>

          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                Start with Windows
              </div>
              <ToggleSwitch
                checked={settings.launchAtStartup}
                label="Start with Windows"
                onChange={() =>
                  void onUpdateSettings({
                    launchAtStartup: !settings.launchAtStartup,
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                  Keep reminding me after I close the window
                </div>
                <p className="mt-0.5 text-[12.5px] text-[var(--pd-text-muted)]">
                  PulseDesk stays in the system tray. Right-click its icon to quit.
                </p>
              </div>
              <ToggleSwitch
                checked={settings.minimizeToTrayOnClose}
                label="Keep reminding me after I close the window"
                onChange={() =>
                  void onUpdateSettings({
                    minimizeToTrayOnClose: !settings.minimizeToTrayOnClose,
                  })
                }
              />
            </div>
          </div>
        </section>

        {/* Your data */}
        <section className="grid grid-cols-1 gap-6 py-7 md:grid-cols-[170px_1fr]">
          <h2 className="text-[13.5px] font-semibold text-[var(--pd-text)]">
            Your data
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium text-[var(--pd-text)]">
                Everything stays on this PC
              </div>
              <p className="font-mono-num mt-0.5 break-all text-[12.5px] text-[var(--pd-text-muted)]">
                {dbPath || '%APPDATA%\\PulseDesk\\pulsedesk.db'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onOpenDataFolder()}
              className="shrink-0 rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
            >
              Open folder
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
