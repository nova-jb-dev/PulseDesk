import {
  AlertTriangle,
  Archive,
  Clock,
  Database,
  Hourglass,
  Layers,
  PauseCircle,
  Settings,
  Zap,
} from 'lucide-react';
import appIcon from '../assets/icon.png';
import { resolveObjectColor, type ObjectStatus } from '../types';

export type FilterTab = 'Overdue' | 'Open' | ObjectStatus | 'All';

interface SidebarProps {
  activeTab: FilterTab;
  typeFilter: string;
  knownTypes: string[];
  typeColors: Record<string, string>;
  counts: {
    Overdue: number;
    Open: number;
    Active: number;
    Waiting: number;
    Snoozed: number;
    Closed: number;
    All: number;
  };
  typeCounts: Record<string, number>;
  overdueCount: number;
  defaultWatchdogMinutes: number;
  settingsOpen: boolean;
  onSelectTab: (tab: FilterTab) => void;
  onSelectType: (type: string) => void;
  onOpenCommandPalette: () => void;
  onOpenSettings: () => void;
}

export function Sidebar({
  activeTab,
  typeFilter,
  knownTypes,
  typeColors,
  counts,
  typeCounts,
  overdueCount,
  defaultWatchdogMinutes,
  settingsOpen,
  onSelectTab,
  onSelectType,
  onOpenCommandPalette,
  onOpenSettings,
}: SidebarProps) {
  const healthPct =
    counts.Open === 0
      ? 100
      : Math.max(0, Math.round(((counts.Open - overdueCount) / counts.Open) * 100));

  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (healthPct / 100) * circumference;

  const ringStroke =
    overdueCount === 0
      ? '#10B981'
      : healthPct >= 70
        ? '#F59E0B'
        : '#EF4444';

  const navItems: {
    key: FilterTab;
    label: string;
    count: number;
    icon: typeof Layers;
    isAlert?: boolean;
  }[] = [
    {
      key: 'Overdue',
      label: 'Overdue Alerts',
      count: counts.Overdue,
      icon: AlertTriangle,
      isAlert: true,
    },
    { key: 'Open', label: 'All Open', count: counts.Open, icon: Layers },
    { key: 'Active', label: 'Active', count: counts.Active, icon: Zap },
    { key: 'Waiting', label: 'Waiting', count: counts.Waiting, icon: Hourglass },
    { key: 'Snoozed', label: 'Snoozed', count: counts.Snoozed, icon: PauseCircle },
    { key: 'Closed', label: 'Closed', count: counts.Closed, icon: Archive },
    { key: 'All', label: 'All Objects', count: counts.All, icon: Clock },
  ];

  return (
    <aside
      aria-label="Workspace navigation"
      className="hidden w-[235px] shrink-0 flex-col justify-between rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-3.5 shadow-[var(--pd-shadow-card)] lg:flex"
    >
      <div className="space-y-4">
        {/* Brand Header + Ctrl+K trigger */}
        <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
          <button
            type="button"
            onClick={() => {
              onSelectTab('Open');
              onSelectType('All');
            }}
            className="flex items-center gap-2.5 text-left transition hover:opacity-90"
          >
            <img
              src={appIcon}
              alt="PulseDesk"
              className="h-9 w-9 shrink-0 object-contain"
            />
            <span className="font-heading text-[15px] font-bold tracking-tight text-[var(--pd-text)]">
              PulseDesk
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Open Command Palette (Ctrl+K)"
            className="font-mono-num rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--pd-text-muted)] transition hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]"
          >
            Ctrl+K
          </button>
        </div>

        {/* Watchdog Health Ring Card */}
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-3">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
            <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44">
              <circle
                cx="22"
                cy="22"
                r={radius}
                fill="none"
                stroke="var(--pd-border)"
                strokeWidth="3.5"
              />
              <circle
                cx="22"
                cy="22"
                r={radius}
                fill="none"
                stroke={ringStroke}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-300"
              />
            </svg>
            <span className="font-mono-num absolute text-[10px] font-bold text-[var(--pd-text)]">
              {healthPct}%
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--pd-text-muted)]">
              {counts.Open === 0 ? 'Watchdog Ready' : 'Watchdog Health'}
            </div>
            <div className="font-mono-num mt-0.5 truncate text-xs font-semibold text-[var(--pd-text)]">
              {overdueCount} Overdue · {counts.Open} Open
            </div>
          </div>
        </div>

        {/* Status Navigation */}
        <nav aria-label="Status views" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = !settingsOpen && activeTab === item.key;
            const hasAlerts = item.isAlert && item.count > 0;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={`flex w-full items-center justify-between gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-[var(--pd-accent-soft)] text-[var(--pd-accent)] ring-1 ring-[var(--pd-accent-border)]'
                    : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-subtle)] hover:text-[var(--pd-text)]'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      hasAlerts
                        ? 'text-red-500'
                        : isActive
                          ? 'text-[var(--pd-accent)]'
                          : 'text-[var(--pd-text-muted)]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`font-mono-num rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    hasAlerts
                      ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                      : isActive
                        ? 'bg-[var(--pd-accent)] text-[var(--pd-accent-fg)]'
                        : 'text-[var(--pd-text-muted)]'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Object Types Filter */}
        <div className="border-t border-[var(--pd-border)] pt-3">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--pd-text-muted)]">
              Types
            </span>
            {typeFilter !== 'All' && (
              <button
                type="button"
                onClick={() => onSelectType('All')}
                className="text-[10px] font-semibold text-[var(--pd-accent)] hover:underline"
              >
                Reset
              </button>
            )}
          </div>
          <div className="space-y-0.5">
            {knownTypes.map((typeName) => {
              const color = resolveObjectColor(typeName, null, typeColors);
              const isSelectedType = !settingsOpen && typeFilter === typeName;
              const typeCount = typeCounts[typeName] ?? 0;
              return (
                <button
                  key={typeName}
                  type="button"
                  onClick={() =>
                    onSelectType(typeFilter === typeName ? 'All' : typeName)
                  }
                  className={`flex w-full items-center justify-between gap-2 rounded-full px-2.5 py-1.5 text-xs transition ${
                    isSelectedType
                      ? 'bg-[var(--pd-accent-soft)] font-semibold text-[var(--pd-text)] ring-1 ring-[var(--pd-accent-border)]'
                      : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-subtle)] hover:text-[var(--pd-text)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <span
                      style={{ backgroundColor: color }}
                      className="h-2 w-2 shrink-0 rounded-full"
                    />
                    <span className="truncate">{typeName}</span>
                  </span>
                  <span className="font-mono-num text-[10px] text-[var(--pd-text-muted)]">
                    {typeCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom SQLite + Settings Footer */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--pd-border)] pt-3">
        <div className="flex min-w-0 items-center gap-2 text-[11px] text-[var(--pd-text-muted)]">
          <Database className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <span className="truncate">
            SQLite Local ·{' '}
            {defaultWatchdogMinutes > 0
              ? `Watchdog ${defaultWatchdogMinutes}m`
              : 'Watchdog Off'}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          title="Watchdog, Theme & Desktop Settings"
          className={`rounded-full p-1.5 transition ${
            settingsOpen
              ? 'bg-[var(--pd-accent-soft)] text-[var(--pd-accent)] ring-1 ring-[var(--pd-accent-border)]'
              : 'text-[var(--pd-text-muted)] hover:bg-[var(--pd-surface-subtle)] hover:text-[var(--pd-text)]'
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
}
