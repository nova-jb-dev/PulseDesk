import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  List,
  Moon,
  Plus,
  Search,
  Sun,
} from 'lucide-react';
import appIcon from './assets/icon.png';
import { AlertBanner } from './components/AlertBanner';
import { CommandPalette } from './components/CommandPalette';
import { DayTimeline } from './components/DayTimeline';
import { NewObjectModal } from './components/NewObjectModal';
import { ObjectCard } from './components/ObjectCard';
import { ObjectDrawer } from './components/ObjectDrawer';
import { ObjectListRow } from './components/ObjectListRow';
import { QuickLogModal } from './components/QuickLogModal';
import { SettingsView } from './components/SettingsView';
import { Sidebar, type FilterTab } from './components/Sidebar';
import { TopBar, type ActiveSubpage } from './components/TopBar';
import {
  DEFAULT_TYPE_COLORS,
  OBJECT_TYPES,
  type ActionLog,
  type AppSettings,
  type CreateActionLogInput,
  type CreateObjectInput,
  type OverdueAlert,
  type PulseDeskAPI,
  type PulseDeskStatePayload,
  type ThemeMode,
  type UpdateObjectInput,
  type ViewMode,
  type WorkObject,
} from './types';
import { computeObjectUrgency } from './utils/urgency';

declare global {
  interface Window {
    pulsedesk?: PulseDeskAPI;
  }
}

const THEME_STORAGE_KEY = 'pulsedesk-theme-mode';

function readCachedThemeMode(): ThemeMode {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'dark' || val === 'light' || val === 'system') {
      return val;
    }
  } catch {
    // Ignore storage access issues
  }
  return 'dark';
}

const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultWatchdogMinutes: 60,
  soundEnabled: true,
  minimizeToTrayOnClose: true,
  launchAtStartup: true,
  typeColors: { ...DEFAULT_TYPE_COLORS },
  themeMode: readCachedThemeMode(),
  viewMode: 'list',
  showTimeline: true,
  timelineMinimized: false,
};

export default function App() {
  const [objects, setObjects] = useState<WorkObject[]>([]);
  const [alerts, setAlerts] = useState<OverdueAlert[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [dbPath, setDbPath] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [activeTab, setActiveTab] = useState<FilterTab>('Open');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerObjectId, setDrawerObjectId] = useState<string | null>(null);
  const [drawerLogs, setDrawerLogs] = useState<ActionLog[]>([]);
  const [quickLogObjectId, setQuickLogObjectId] = useState<string | null>(null);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [subpage, setSubpage] = useState<ActiveSubpage>('today');
  const [isMaximized, setIsMaximized] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [testNotifyStatus, setTestNotifyStatus] = useState<string | null>(null);

  const settingsOpen = subpage === 'settings';
  const guideOpen = subpage === 'guide';

  const searchInputRef = useRef<HTMLInputElement>(null);

  const resolvedTheme: 'dark' | 'light' = useMemo(() => {
    if (settings.themeMode === 'system') {
      return systemPrefersDark ? 'dark' : 'light';
    }
    return settings.themeMode;
  }, [settings.themeMode, systemPrefersDark]);

  // Listen to OS dark/light preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // Apply root class and cache theme mode
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, settings.themeMode);
    } catch {
      // Ignore storage access issues
    }
  }, [resolvedTheme, settings.themeMode]);

  const applyPayload = useCallback((payload: PulseDeskStatePayload) => {
    setObjects(payload.objects);
    setAlerts(payload.alerts);
    setSettings((prev) => ({
      ...prev,
      ...payload.settings,
    }));
    setDbPath(payload.dbPath);
  }, []);

  const refreshState = useCallback(async () => {
    if (!window.pulsedesk) return;
    const payload = await window.pulsedesk.getState();
    applyPayload(payload);
  }, [applyPayload]);

  // 1-second live countdown ticker
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1_000);
    return () => clearInterval(interval);
  }, []);

  // Initial load & main-process IPC subscriptions
  useEffect(() => {
    void refreshState();
    if (!window.pulsedesk) return;

    const unsubState = window.pulsedesk.onStateChanged((payload) => {
      applyPayload(payload);
    });
    const unsubFocus = window.pulsedesk.onFocusObject((objectId) => {
      setSubpage('today');
      setCommandPaletteOpen(false);
      setSelectedId(objectId);
      setDrawerObjectId(objectId);
    });
    const unsubMaximized = window.pulsedesk.onWindowMaximizedChanged((max) => {
      setIsMaximized(max);
    });
    void window.pulsedesk.windowIsMaximized().then((max) => {
      setIsMaximized(max);
    });

    return () => {
      unsubState();
      unsubFocus();
      unsubMaximized();
    };
  }, [applyPayload, refreshState]);

  // Load action logs whenever drawer opens or objects update
  useEffect(() => {
    if (!drawerObjectId || !window.pulsedesk) {
      setDrawerLogs([]);
      return;
    }
    let cancelled = false;
    void window.pulsedesk.getActionLogs(drawerObjectId).then((logs) => {
      if (!cancelled) setDrawerLogs(logs);
    });
    return () => {
      cancelled = true;
    };
  }, [drawerObjectId, objects]);

  const knownTypes = useMemo(() => {
    const types = new Set<string>([
      ...OBJECT_TYPES,
      ...Object.keys(settings.typeColors ?? {}),
      ...objects.map((o) => o.type),
    ]);
    return Array.from(types);
  }, [objects, settings.typeColors]);

  const knownClients = useMemo(() => {
    const clients = new Set<string>();
    for (const o of objects) {
      if (o.client.trim()) clients.add(o.client.trim());
    }
    return Array.from(clients).sort((a, b) => a.localeCompare(b));
  }, [objects]);

  const alertMap = useMemo(() => {
    const map = new Map<string, OverdueAlert>();
    for (const alert of alerts) {
      if (!map.has(alert.objectId)) {
        map.set(alert.objectId, alert);
      }
    }
    return map;
  }, [alerts]);

  const overdueIdSet = useMemo(
    () => new Set(alerts.map((a) => a.objectId)),
    [alerts]
  );

  const filteredObjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matches = objects.filter((obj) => {
      if (activeTab === 'Overdue') {
        if (!overdueIdSet.has(obj.id)) return false;
      } else if (activeTab === 'Open') {
        if (obj.status === 'Closed') return false;
      } else if (activeTab !== 'All' && obj.status !== activeTab) {
        return false;
      }

      if (typeFilter !== 'All' && obj.type !== typeFilter) {
        return false;
      }

      if (!q) return true;
      return (
        obj.title.toLowerCase().includes(q) ||
        obj.client.toLowerCase().includes(q) ||
        obj.type.toLowerCase().includes(q) ||
        obj.description.toLowerCase().includes(q)
      );
    });

    return matches.sort((a, b) => {
      const aAlert = alertMap.get(a.id);
      const bAlert = alertMap.get(b.id);
      if (aAlert && !bAlert) return -1;
      if (!aAlert && bAlert) return 1;
      if (aAlert && bAlert) return bAlert.elapsedMs - aAlert.elapsedMs;

      if (a.status === 'Closed' && b.status !== 'Closed') return 1;
      if (a.status !== 'Closed' && b.status === 'Closed') return -1;

      const aDue = a.nextActionDue ? Date.parse(a.nextActionDue) : Infinity;
      const bDue = b.nextActionDue ? Date.parse(b.nextActionDue) : Infinity;
      if (aDue !== bDue) return aDue - bDue;

      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });
  }, [objects, activeTab, typeFilter, searchQuery, alertMap, overdueIdSet]);

  const counts = useMemo(() => {
    return {
      Overdue: overdueIdSet.size,
      Open: objects.filter((o) => o.status !== 'Closed').length,
      Active: objects.filter((o) => o.status === 'Active').length,
      Waiting: objects.filter((o) => o.status === 'Waiting').length,
      Snoozed: objects.filter((o) => o.status === 'Snoozed').length,
      Closed: objects.filter((o) => o.status === 'Closed').length,
      All: objects.length,
    };
  }, [objects, overdueIdSet]);

  const typeCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const obj of objects) {
      if (obj.status !== 'Closed') {
        map[obj.type] = (map[obj.type] ?? 0) + 1;
      }
    }
    return map;
  }, [objects]);

  const kpiSummary = useMemo(() => {
    let dueSoon = 0;
    let onTrack = 0;
    for (const obj of objects) {
      if (obj.status === 'Closed') continue;
      const urgency = computeObjectUrgency(
        obj,
        alertMap.get(obj.id),
        settings.defaultWatchdogMinutes,
        nowMs
      );
      if (urgency.trafficLight === 'amber') dueSoon += 1;
      else if (urgency.trafficLight === 'green') onTrack += 1;
    }
    return {
      overdue: overdueIdSet.size,
      dueSoon,
      onTrack,
    };
  }, [objects, alertMap, settings.defaultWatchdogMinutes, nowMs, overdueIdSet]);

  const drawerObject = useMemo(
    () => objects.find((o) => o.id === drawerObjectId) ?? null,
    [objects, drawerObjectId]
  );

  const quickLogObject = useMemo(
    () => objects.find((o) => o.id === quickLogObjectId) ?? null,
    [objects, quickLogObjectId]
  );

  // Global keyboard-first shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (commandPaletteOpen) {
          e.preventDefault();
          setCommandPaletteOpen(false);
          return;
        }
        if (drawerObjectId && !quickLogObjectId && !newModalOpen) {
          e.preventDefault();
          setDrawerObjectId(null);
          return;
        }
        if ((settingsOpen || guideOpen) && !quickLogObjectId && !newModalOpen) {
          e.preventDefault();
          setSubpage('today');
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (
        isTyping ||
        quickLogObjectId ||
        newModalOpen ||
        commandPaletteOpen ||
        settingsOpen ||
        guideOpen
      ) {
        return;
      }

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setNewModalOpen(true);
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if ((e.key === 'l' || e.key === 'L') && (drawerObjectId || selectedId)) {
        e.preventDefault();
        setQuickLogObjectId(drawerObjectId ?? selectedId);
        return;
      }

      if (e.key === 'j' || e.key === 'ArrowDown') {
        if (filteredObjects.length === 0) return;
        e.preventDefault();
        const idx = filteredObjects.findIndex((o) => o.id === selectedId);
        const nextIdx =
          idx < 0 ? 0 : Math.min(filteredObjects.length - 1, idx + 1);
        setSelectedId(filteredObjects[nextIdx].id);
        return;
      }

      if (e.key === 'k' || e.key === 'ArrowUp') {
        if (filteredObjects.length === 0) return;
        e.preventDefault();
        const idx = filteredObjects.findIndex((o) => o.id === selectedId);
        const prevIdx = idx <= 0 ? 0 : idx - 1;
        setSelectedId(filteredObjects[prevIdx].id);
        return;
      }

      if (e.key === 'Enter' && selectedId && !drawerObjectId) {
        e.preventDefault();
        setDrawerObjectId(selectedId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    commandPaletteOpen,
    drawerObjectId,
    filteredObjects,
    guideOpen,
    newModalOpen,
    quickLogObjectId,
    selectedId,
    settingsOpen,
  ]);

  const handleCreateObject = async (input: CreateObjectInput) => {
    if (!window.pulsedesk) return;
    const created = await window.pulsedesk.createObject(input);
    setSelectedId(created.id);
    await refreshState();
  };

  const handleUpdateObject = async (input: UpdateObjectInput) => {
    if (!window.pulsedesk) return;
    await window.pulsedesk.updateObject(input);
    await refreshState();
  };

  const handleQuickLogSubmit = async (input: CreateActionLogInput) => {
    if (!window.pulsedesk) return;
    await window.pulsedesk.addActionLog(input);
    await refreshState();
  };

  const handleSnooze = async (id: string, minutes: number) => {
    if (!window.pulsedesk) return;
    await window.pulsedesk.snoozeObject(id, minutes);
    await refreshState();
  };

  const handleSnoozeAllOverdue = async (minutes: number) => {
    if (!window.pulsedesk || alerts.length === 0) return;
    const uniqueIds = Array.from(new Set(alerts.map((a) => a.objectId)));
    for (const id of uniqueIds) {
      await window.pulsedesk.snoozeObject(id, minutes);
    }
    await refreshState();
  };

  const handleCloseObject = async (id: string) => {
    if (!window.pulsedesk) return;
    await window.pulsedesk.closeObject(id);
    await refreshState();
  };

  const handleDeleteObject = async (id: string) => {
    if (!window.pulsedesk) return;
    await window.pulsedesk.deleteObject(id);
    if (drawerObjectId === id) setDrawerObjectId(null);
    if (selectedId === id) setSelectedId(null);
    await refreshState();
  };

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    if (!window.pulsedesk) {
      setSettings((prev) => ({
        ...prev,
        ...partial,
        typeColors: partial.typeColors
          ? { ...prev.typeColors, ...partial.typeColors }
          : prev.typeColors,
      }));
      return;
    }
    const updated = await window.pulsedesk.updateSettings(partial);
    setSettings(updated);
    await refreshState();
  };

  const handleSetTypeColor = async (typeName: string, hex: string) => {
    await handleUpdateSettings({
      typeColors: {
        ...settings.typeColors,
        [typeName]: hex,
      },
    });
  };

  const handleTestNotification = async () => {
    if (!window.pulsedesk) {
      setTestNotifyStatus('Preview mode (requires Electron)');
      return;
    }
    const res = await window.pulsedesk.testNotification();
    setTestNotifyStatus(
      res.ok ? `Sent via ${res.method}` : `Failed: ${res.error ?? 'unknown'}`
    );
  };

  const handleToggleTheme = () => {
    const nextMode: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    void handleUpdateSettings({ themeMode: nextMode });
  };

  const handleSetViewMode = (mode: ViewMode) => {
    void handleUpdateSettings({ viewMode: mode });
  };

  const filterBarTabs: { key: FilterTab; label: string; count: number }[] = [
    { key: 'Open', label: 'Open', count: counts.Open },
    { key: 'Active', label: 'Active', count: counts.Active },
    { key: 'Waiting', label: 'Waiting', count: counts.Waiting },
    { key: 'Snoozed', label: 'Snoozed', count: counts.Snoozed },
    { key: 'Closed', label: 'Closed', count: counts.Closed },
  ];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--pd-canvas)] text-[var(--pd-text)]">
      {/* Stage 1 Custom Top Bar */}
      <TopBar
        subpage={subpage}
        isMaximized={isMaximized}
        hasOverdue={kpiSummary.overdue > 0}
        searchQuery={searchQuery}
        hasElectronWindow={Boolean(window.pulsedesk)}
        usesNativeTitleBarOverlay={window.pulsedesk?.platform === 'win32'}
        onNavigateToday={() => setSubpage('today')}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onNewItem={() => {
          setSubpage('today');
          setNewModalOpen(true);
        }}
        onToggleGuide={() =>
          setSubpage((cur) => (cur === 'guide' ? 'today' : 'guide'))
        }
        onToggleSettings={() =>
          setSubpage((cur) => (cur === 'settings' ? 'today' : 'settings'))
        }
        onWindowMinimize={() => void window.pulsedesk?.windowMinimize()}
        onWindowToggleMaximize={() =>
          void window.pulsedesk?.windowToggleMaximize().then(setIsMaximized)
        }
        onWindowClose={() => void window.pulsedesk?.windowClose()}
      />

      {/* Stage 1 Day Timeline Strip (Dashboard only, collapsible & hideable) */}
      {subpage === 'today' && settings.showTimeline && (
        <DayTimeline
          objects={objects}
          alertMap={alertMap}
          defaultWatchdogMinutes={settings.defaultWatchdogMinutes}
          nowMs={nowMs}
          selectedId={drawerObjectId ?? selectedId}
          minimized={settings.timelineMinimized}
          onSelectObject={(id) => {
            setSelectedId(id);
            setDrawerObjectId(id);
          }}
          onToggleMinimized={() =>
            void handleUpdateSettings({
              timelineMinimized: !settings.timelineMinimized,
            })
          }
        />
      )}

      {/* Scrollable Workspace Body */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        {guideOpen ? (
          <div className="mx-auto max-w-3xl rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-6 shadow-[var(--pd-shadow-card)]">
            <h1 className="font-heading text-xl font-bold text-[var(--pd-text)]">
              User guide
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--pd-text-secondary)]">
              The full interactive User guide (with sticky Table of Contents and live scroll-spy highlighting) will be completed in Stage 4, once all redesigned screens and settings are in place.
            </p>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { key: 'Ctrl+K', desc: 'Find an item or run a command' },
                { key: 'N', desc: 'Create a new item' },
                { key: 'L', desc: 'Log an update on the selected item' },
                { key: 'J / K', desc: 'Move selection down or up' },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2.5 text-xs"
                >
                  <span className="text-[var(--pd-text-secondary)]">{row.desc}</span>
                  <kbd className="font-mono-num rounded-md border border-[var(--pd-border)] bg-[var(--pd-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--pd-accent)]">
                    {row.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        ) : (
      <div className="mx-auto flex min-h-full max-w-[1440px] gap-4">
        {/* Option B Left Sidebar Navigation Card (replaced in Stage 2) */}
        <Sidebar
          activeTab={activeTab}
          typeFilter={typeFilter}
          knownTypes={knownTypes}
          typeColors={settings.typeColors}
          counts={counts}
          typeCounts={typeCounts}
          overdueCount={kpiSummary.overdue}
          defaultWatchdogMinutes={settings.defaultWatchdogMinutes}
          settingsOpen={settingsOpen}
          onSelectTab={(tab) => {
            setSubpage('today');
            setActiveTab(tab);
          }}
          onSelectType={(type) => {
            setSubpage('today');
            setTypeFilter(type);
          }}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenSettings={() =>
            setSubpage((cur) => (cur === 'settings' ? 'today' : 'settings'))
          }
        />

        {/* Right Main Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {/* Compact Workspace Strip (replaced by Split Header in Stage 2) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] px-4 py-2.5 shadow-[var(--pd-shadow-card)]">
            {/* Live KPI Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {counts.Open === 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  All Clear · 0 Overdue
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setSubpage('today');
                      setActiveTab('Overdue');
                    }}
                    className={`font-mono-num inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      kpiSummary.overdue > 0
                        ? 'border-amber-500/35 bg-[var(--pd-overdue-soft)] text-[var(--pd-overdue)] hover:opacity-90'
                        : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-muted)]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        kpiSummary.overdue > 0 ? 'bg-[var(--pd-overdue-dot)]' : 'bg-zinc-400'
                      }`}
                    />
                    {kpiSummary.overdue} Overdue
                  </button>

                  <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    {kpiSummary.dueSoon} Due Soon
                  </span>

                  <span className="font-mono-num hidden items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 sm:inline-flex dark:text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {kpiSummary.onTrack} On Track
                  </span>
                </>
              )}
            </div>

            {/* Inline Filter Search + Quick Theme Switch */}
            <div className="flex flex-1 items-center justify-end gap-2 sm:max-w-md">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--pd-text-muted)]" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    if (settingsOpen) setSubpage('today');
                    setSearchQuery(e.target.value);
                  }}
                  placeholder="Filter title, client, type, description..."
                  className="w-full rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] py-1.5 pl-9 pr-8 text-xs text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
                />
                <kbd className="font-mono-num pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface)] px-1.5 py-0.2 text-[10px] text-[var(--pd-text-muted)]">
                  /
                </kbd>
              </div>

              {/* Light / Dark Quick Switcher */}
              <div
                role="group"
                aria-label="Theme switcher"
                className="flex items-center rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => void handleUpdateSettings({ themeMode: 'light' })}
                  title="Light Mode"
                  aria-label="Light Mode"
                  className={`rounded-full p-1.5 transition ${
                    resolvedTheme === 'light'
                      ? 'bg-[var(--pd-surface)] text-[var(--pd-accent)] shadow-xs'
                      : 'text-[var(--pd-text-muted)] hover:text-[var(--pd-text)]'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpdateSettings({ themeMode: 'dark' })}
                  title="Dark Mode"
                  aria-label="Dark Mode"
                  className={`rounded-full p-1.5 transition ${
                    resolvedTheme === 'dark'
                      ? 'bg-[var(--pd-surface)] text-[var(--pd-accent)] shadow-xs'
                      : 'text-[var(--pd-text-muted)] hover:text-[var(--pd-text)]'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {!window.pulsedesk && (
            <div className="rounded-2xl border border-[var(--pd-accent-border)] bg-[var(--pd-accent-soft)] px-4 py-2.5 text-xs text-[var(--pd-text)]">
              Running in browser preview mode without Electron IPC bridge. Launch with{' '}
              <code className="font-mono-num rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface)] px-2 py-0.5 text-[11px]">
                npm run dev
              </code>{' '}
              for SQLite persistence, tray badge, and native Windows Toast notifications.
            </div>
          )}

          {settingsOpen ? (
            <SettingsView
              settings={settings}
              knownTypes={knownTypes}
              alerts={alerts}
              objectCount={objects.length}
              dbPath={dbPath}
              testNotifyStatus={testNotifyStatus}
              hasElectronBridge={Boolean(window.pulsedesk)}
              onUpdateSettings={handleUpdateSettings}
              onSetTypeColor={handleSetTypeColor}
              onTestNotification={handleTestNotification}
              onClose={() => setSubpage('today')}
            />
          ) : (
            <main className="flex flex-1 flex-col gap-4">
              <AlertBanner
                alerts={alerts}
                nowMs={nowMs}
                onSelectObject={(id) => {
                  setSelectedId(id);
                  setDrawerObjectId(id);
                }}
                onQuickLog={(id) => setQuickLogObjectId(id)}
                onSnooze={(id, minutes) => void handleSnooze(id, minutes)}
                onCloseObject={(id) => void handleCloseObject(id)}
              />

              {/* Filter Bar: Segmented Status Pills + Type Filter Chips + Grid/List Switch */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface)] p-1 shadow-[var(--pd-shadow-card)]">
                    {filterBarTabs.map((tab) => {
                      const active = activeTab === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setActiveTab(tab.key)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                            active
                              ? 'bg-[var(--pd-accent)] text-[var(--pd-accent-fg)]'
                              : 'text-[var(--pd-text-secondary)] hover:text-[var(--pd-text)]'
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className="font-mono-num text-[11px] opacity-85">
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Type Filter Chips */}
                  <div className="hidden flex-wrap items-center gap-1.5 md:flex">
                    <button
                      type="button"
                      onClick={() => setTypeFilter('All')}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        typeFilter === 'All'
                          ? 'border-[var(--pd-text)] bg-[var(--pd-text)] text-[var(--pd-surface)]'
                          : 'border-[var(--pd-border)] bg-[var(--pd-surface)] text-[var(--pd-text-secondary)] hover:text-[var(--pd-text)]'
                      }`}
                    >
                      All
                    </button>
                    {knownTypes.map((typeName) => {
                      const active = typeFilter === typeName;
                      return (
                        <button
                          key={typeName}
                          type="button"
                          onClick={() =>
                            setTypeFilter(active ? 'All' : typeName)
                          }
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                            active
                              ? 'border-[var(--pd-accent)] bg-[var(--pd-accent-soft)] font-semibold text-[var(--pd-accent)]'
                              : 'border-[var(--pd-border)] bg-[var(--pd-surface)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-border-strong)] hover:text-[var(--pd-text)]'
                          }`}
                        >
                          {typeName}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Grid / List View Switcher */}
                <div
                  role="group"
                  aria-label="Layout view mode"
                  className="inline-flex items-center rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface)] p-1 shadow-[var(--pd-shadow-card)]"
                >
                  <button
                    type="button"
                    onClick={() => handleSetViewMode('grid')}
                    title="Bento Grid View"
                    aria-label="Bento Grid View"
                    className={`rounded-full p-1.5 transition ${
                      settings.viewMode === 'grid'
                        ? 'bg-[var(--pd-accent)] text-[var(--pd-accent-fg)]'
                        : 'text-[var(--pd-text-muted)] hover:text-[var(--pd-text)]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetViewMode('list')}
                    title="Compact List View"
                    aria-label="Compact List View"
                    className={`rounded-full p-1.5 transition ${
                      settings.viewMode === 'list'
                        ? 'bg-[var(--pd-accent)] text-[var(--pd-accent-fg)]'
                        : 'text-[var(--pd-text-muted)] hover:text-[var(--pd-text)]'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Work Object Grid, Compact List, or Empty Onboarding State */}
              {filteredObjects.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-6 py-14 text-center shadow-[var(--pd-shadow-card)]">
                  <img
                    src={appIcon}
                    alt="PulseDesk"
                    className="h-16 w-16 object-contain"
                  />

                  <h2 className="font-heading mt-4 text-lg font-bold text-[var(--pd-text)]">
                    {objects.length === 0
                      ? 'No work objects tracked yet'
                      : 'No objects match your current filter'}
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--pd-text-secondary)]">
                    {objects.length === 0
                      ? 'Create a Ticket, Project, Sales Lead, Job, Internal Task, or custom object to start logging timestamped follow-ups and live watchdog timers.'
                      : 'Try clearing the search query or switching status and type filters.'}
                  </p>

                  {objects.length === 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setNewModalOpen(true)}
                        className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--pd-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
                      >
                        <Plus className="h-4 w-4" />
                        Create First Work Object (N)
                      </button>

                      {/* 4-Card Keyboard-First Quick Guide */}
                      <div className="mt-8 grid w-full max-w-2xl grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {[
                          { keys: 'N', label: 'New Object' },
                          { keys: 'L', label: 'Quick Action Log' },
                          { keys: 'J / K · Enter', label: 'Navigate & Inspect' },
                          { keys: 'Ctrl+K', label: 'Command Jump' },
                        ].map((item) => (
                          <div
                            key={item.keys}
                            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-3"
                          >
                            <kbd className="font-mono-num rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--pd-accent)]">
                              {item.keys}
                            </kbd>
                            <span className="text-[11px] font-medium text-[var(--pd-text-secondary)]">
                              {item.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : settings.viewMode === 'list' ? (
                <div className="flex flex-col gap-2.5">
                  {filteredObjects.map((obj) => (
                    <ObjectListRow
                      key={obj.id}
                      object={obj}
                      alert={alertMap.get(obj.id)}
                      typeColors={settings.typeColors}
                      defaultWatchdogMinutes={settings.defaultWatchdogMinutes}
                      isSelected={selectedId === obj.id}
                      nowMs={nowMs}
                      onSelect={(id) => {
                        setSelectedId(id);
                        setDrawerObjectId(id);
                      }}
                      onQuickLog={(id) => {
                        setSelectedId(id);
                        setQuickLogObjectId(id);
                      }}
                      onSnooze={(id, minutes) => void handleSnooze(id, minutes)}
                      onCloseObject={(id) => void handleCloseObject(id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                  {filteredObjects.map((obj) => (
                    <ObjectCard
                      key={obj.id}
                      object={obj}
                      alert={alertMap.get(obj.id)}
                      typeColors={settings.typeColors}
                      defaultWatchdogMinutes={settings.defaultWatchdogMinutes}
                      isSelected={selectedId === obj.id}
                      nowMs={nowMs}
                      onSelect={(id) => {
                        setSelectedId(id);
                        setDrawerObjectId(id);
                      }}
                      onQuickLog={(id) => {
                        setSelectedId(id);
                        setQuickLogObjectId(id);
                      }}
                      onSnooze={(id, minutes) => void handleSnooze(id, minutes)}
                      onCloseObject={(id) => void handleCloseObject(id)}
                    />
                  ))}
                </div>
              )}
            </main>
          )}
        </div>
      </div>
        )}
      </div>

      <ObjectDrawer
        object={drawerObject}
        logs={drawerLogs}
        alert={drawerObject ? alertMap.get(drawerObject.id) : undefined}
        knownTypes={knownTypes}
        knownClients={knownClients}
        typeColors={settings.typeColors}
        nowMs={nowMs}
        defaultWatchdogMinutes={settings.defaultWatchdogMinutes}
        onClose={() => setDrawerObjectId(null)}
        onQuickLog={(id) => setQuickLogObjectId(id)}
        onUpdate={handleUpdateObject}
        onSnooze={handleSnooze}
        onCloseObject={handleCloseObject}
        onDelete={handleDeleteObject}
      />

      <QuickLogModal
        object={quickLogObject}
        onClose={() => setQuickLogObjectId(null)}
        onSubmit={handleQuickLogSubmit}
      />

      <NewObjectModal
        open={newModalOpen}
        knownTypes={knownTypes}
        knownClients={knownClients}
        typeColors={settings.typeColors}
        onClose={() => setNewModalOpen(false)}
        onCreate={handleCreateObject}
      />

      <CommandPalette
        open={commandPaletteOpen}
        objects={objects}
        alertMap={alertMap}
        typeColors={settings.typeColors}
        defaultWatchdogMinutes={settings.defaultWatchdogMinutes}
        nowMs={nowMs}
        resolvedTheme={resolvedTheme}
        viewMode={settings.viewMode}
        selectedObjectId={selectedId}
        overdueCount={kpiSummary.overdue}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectObject={(id) => {
          setSubpage('today');
          setSelectedId(id);
          setDrawerObjectId(id);
        }}
        onQuickLog={(id) => {
          setSelectedId(id);
          setQuickLogObjectId(id);
        }}
        onNewObject={() => {
          setSubpage('today');
          setNewModalOpen(true);
        }}
        onSnoozeAllOverdue={(minutes) => void handleSnoozeAllOverdue(minutes)}
        onToggleTheme={handleToggleTheme}
        onToggleViewMode={() =>
          handleSetViewMode(settings.viewMode === 'grid' ? 'list' : 'grid')
        }
        onOpenSettings={() => setSubpage('settings')}
      />
    </div>
  );
}
