import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { DayTimeline } from './components/DayTimeline';
import { ItemDetailPane } from './components/ItemDetailPane';
import { NewItemPane } from './components/NewItemPane';
import { SettingsView } from './components/SettingsView';
import { TodayBoardView } from './components/TodayBoardView';
import {
  TodayListView,
  type DashboardStatusTab,
} from './components/TodayListView';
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
import {
  buildDashboardHeadline,
  groupObjectsByHorizon,
} from './utils/grouping';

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

type RightPaneMode = 'detail' | 'new';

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

  const [statusTab, setStatusTab] = useState<DashboardStatusTab>('Open');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rightPaneMode, setRightPaneMode] = useState<RightPaneMode>('detail');
  const [boardPaneOpen, setBoardPaneOpen] = useState(false);
  const [selectedLogs, setSelectedLogs] = useState<ActionLog[]>([]);
  const [subpage, setSubpage] = useState<ActiveSubpage>('today');
  const [isMaximized, setIsMaximized] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [testNotifyStatus, setTestNotifyStatus] = useState<string | null>(null);

  const logInputRef = useRef<HTMLTextAreaElement>(null);

  const settingsOpen = subpage === 'settings';
  const guideOpen = subpage === 'guide';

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

  // Calm 15-second ticker (no ticking-second churn)
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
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
      setRightPaneMode('detail');
      setBoardPaneOpen(true);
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

  // Load action logs whenever selected item or objects change
  useEffect(() => {
    if (!selectedId || !window.pulsedesk) {
      setSelectedLogs([]);
      return;
    }
    let cancelled = false;
    void window.pulsedesk.getActionLogs(selectedId).then((logs) => {
      if (!cancelled) setSelectedLogs(logs);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedId, objects]);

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

  const counts = useMemo(() => {
    return {
      Open: objects.filter((o) => o.status !== 'Closed').length,
      Waiting: objects.filter((o) => o.status === 'Waiting').length,
      Snoozed: objects.filter((o) => o.status === 'Snoozed').length,
      Closed: objects.filter((o) => o.status === 'Closed').length,
    };
  }, [objects]);

  const filteredObjects = useMemo(() => {
    return objects.filter((obj) => {
      if (statusTab === 'Open') {
        if (obj.status === 'Closed') return false;
      } else if (obj.status !== statusTab) {
        return false;
      }

      if (typeFilter !== 'All' && obj.type !== typeFilter) {
        return false;
      }

      return true;
    });
  }, [objects, statusTab, typeFilter]);

  // Flat ordered list matching visual group order (for J/K keyboard nav & auto-selection)
  const orderedVisibleObjects = useMemo(() => {
    if (statusTab === 'Closed') {
      return [...filteredObjects].sort(
        (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
      );
    }
    return groupObjectsByHorizon(filteredObjects, alertMap, nowMs).flatMap(
      (g) => g.items
    );
  }, [filteredObjects, statusTab, alertMap, nowMs]);

  // Keep a valid item selected in List view when items exist and we're not creating a new item
  useEffect(() => {
    if (rightPaneMode === 'new') return;
    if (selectedId && objects.some((o) => o.id === selectedId)) {
      return;
    }
    if (orderedVisibleObjects.length > 0) {
      setSelectedId(orderedVisibleObjects[0].id);
    } else {
      setSelectedId(null);
    }
  }, [objects, orderedVisibleObjects, rightPaneMode, selectedId]);

  const selectedObject = useMemo(
    () => objects.find((o) => o.id === selectedId) ?? null,
    [objects, selectedId]
  );

  const headline = useMemo(
    () => buildDashboardHeadline(objects, alertMap, nowMs),
    [objects, alertMap, nowMs]
  );

  const overdueCount = alertMap.size;

  const focusLogBox = useCallback(() => {
    setTimeout(() => {
      logInputRef.current?.focus();
    }, 20);
  }, []);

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
        if (subpage !== 'today') {
          e.preventDefault();
          setSubpage('today');
          return;
        }
        if (rightPaneMode === 'new') {
          e.preventDefault();
          setRightPaneMode('detail');
          if (settings.viewMode === 'board') {
            setBoardPaneOpen(false);
          }
          return;
        }
        if (settings.viewMode === 'board' && boardPaneOpen) {
          e.preventDefault();
          setBoardPaneOpen(false);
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

      if (isTyping || commandPaletteOpen || subpage !== 'today') {
        return;
      }

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setRightPaneMode('new');
        setBoardPaneOpen(true);
        return;
      }

      if ((e.key === 'l' || e.key === 'L') && selectedObject) {
        e.preventDefault();
        setRightPaneMode('detail');
        setBoardPaneOpen(true);
        focusLogBox();
        return;
      }

      if (e.key === 'j' || e.key === 'ArrowDown') {
        if (orderedVisibleObjects.length === 0) return;
        e.preventDefault();
        const idx = orderedVisibleObjects.findIndex((o) => o.id === selectedId);
        const nextIdx =
          idx < 0 ? 0 : Math.min(orderedVisibleObjects.length - 1, idx + 1);
        setSelectedId(orderedVisibleObjects[nextIdx].id);
        setRightPaneMode('detail');
        return;
      }

      if (e.key === 'k' || e.key === 'ArrowUp') {
        if (orderedVisibleObjects.length === 0) return;
        e.preventDefault();
        const idx = orderedVisibleObjects.findIndex((o) => o.id === selectedId);
        const prevIdx = idx <= 0 ? 0 : idx - 1;
        setSelectedId(orderedVisibleObjects[prevIdx].id);
        setRightPaneMode('detail');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    boardPaneOpen,
    commandPaletteOpen,
    focusLogBox,
    orderedVisibleObjects,
    rightPaneMode,
    selectedId,
    selectedObject,
    settings.viewMode,
    subpage,
  ]);

  const handleCreateObject = async (input: CreateObjectInput) => {
    if (!window.pulsedesk) return;
    const created = await window.pulsedesk.createObject(input);
    setStatusTab('Open');
    setSelectedId(created.id);
    setRightPaneMode('detail');
    await refreshState();
  };

  const handleUpdateObject = async (input: UpdateObjectInput) => {
    if (!window.pulsedesk) return;
    await window.pulsedesk.updateObject(input);
    await refreshState();
  };

  const handleAddActionLog = async (input: CreateActionLogInput) => {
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

  const handleReopenObject = async (id: string) => {
    if (!window.pulsedesk) return;
    await window.pulsedesk.updateObject({ id, status: 'Active' });
    await refreshState();
  };

  const handleDeleteObject = async (id: string) => {
    if (!window.pulsedesk) return;
    await window.pulsedesk.deleteObject(id);
    if (selectedId === id) {
      setSelectedId(null);
    }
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
    if (mode === 'board' && rightPaneMode !== 'new') {
      setBoardPaneOpen(false);
    }
    void handleUpdateSettings({ viewMode: mode });
  };

  const statusTabs: { key: DashboardStatusTab; label: string; count: number }[] = [
    { key: 'Open', label: 'Open', count: counts.Open },
    { key: 'Waiting', label: 'Waiting', count: counts.Waiting },
    { key: 'Snoozed', label: 'Snoozed', count: counts.Snoozed },
    { key: 'Closed', label: 'Closed', count: counts.Closed },
  ];

  const handleSelectItemFromAnywhere = (id: string) => {
    const target = objects.find((o) => o.id === id);
    if (target?.status === 'Closed' && statusTab !== 'Closed') {
      setStatusTab('Closed');
    } else if (target && target.status !== 'Closed' && statusTab === 'Closed') {
      setStatusTab('Open');
    }
    setSubpage('today');
    setSelectedId(id);
    setRightPaneMode('detail');
    setBoardPaneOpen(true);
  };

  const showRightPane =
    settings.viewMode === 'list' || boardPaneOpen || rightPaneMode === 'new';

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--pd-canvas)] text-[var(--pd-text)]">
      {/* Custom Top Bar */}
      <TopBar
        subpage={subpage}
        isMaximized={isMaximized}
        hasOverdue={overdueCount > 0}
        searchQuery=""
        hasElectronWindow={Boolean(window.pulsedesk)}
        usesNativeTitleBarOverlay={window.pulsedesk?.platform === 'win32'}
        onNavigateToday={() => setSubpage('today')}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onNewItem={() => {
          setSubpage('today');
          setRightPaneMode('new');
          setBoardPaneOpen(true);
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

      {/* Collapsible Day Timeline (Dashboard only) */}
      {subpage === 'today' && settings.showTimeline && (
        <DayTimeline
          objects={objects}
          alertMap={alertMap}
          defaultWatchdogMinutes={settings.defaultWatchdogMinutes}
          nowMs={nowMs}
          selectedId={rightPaneMode === 'detail' ? selectedId : null}
          minimized={settings.timelineMinimized}
          onSelectObject={handleSelectItemFromAnywhere}
          onToggleMinimized={() =>
            void handleUpdateSettings({
              timelineMinimized: !settings.timelineMinimized,
            })
          }
        />
      )}

      {/* Main Content Area */}
      {guideOpen ? (
        <div className="flex-1 overflow-y-auto px-6 py-8">
          <div className="mx-auto max-w-3xl rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-6">
            <h1 className="font-heading text-xl font-semibold text-[var(--pd-text)]">
              User guide
            </h1>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--pd-text-secondary)]">
              The full interactive User guide (with sticky Table of Contents and live scroll-spy highlighting) arrives in Stage 4.
            </p>
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                { key: 'Ctrl+K', desc: 'Find an item or run a command' },
                { key: 'N', desc: 'Open New item pane' },
                { key: 'L', desc: 'Jump straight into What happened?' },
                { key: 'J / K', desc: 'Move selection down or up' },
                { key: 'Ctrl+Enter', desc: 'Submit action log or new item' },
                { key: 'Esc', desc: 'Cancel or return to today' },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between rounded-lg border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2 text-[12.5px]"
                >
                  <span className="text-[var(--pd-text-secondary)]">{row.desc}</span>
                  <kbd className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--pd-accent)]">
                    {row.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : settingsOpen ? (
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="mx-auto max-w-5xl">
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
          </div>
        </div>
      ) : (
        /* Stage 2 Split Master-Detail Workspace */
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Pane: Headline, Filter Bar, Grouped List (or temporary Board preview until Stage 3) */}
          <main className="flex min-w-0 flex-1 flex-col overflow-y-auto px-6 pt-5">
            {!window.pulsedesk && (
              <div className="mb-4 rounded-lg border border-[var(--pd-accent-border)] bg-[var(--pd-accent-soft)] px-3.5 py-2 text-[12.5px] text-[var(--pd-text)]">
                Browser preview mode — run{' '}
                <code className="font-mono-num font-semibold">npm run dev</code>{' '}
                for SQLite storage and Windows desktop integration.
              </div>
            )}

            {/* Headline + List/Board Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-heading text-[21px] font-semibold tracking-tight text-[var(--pd-text)]">
                {headline}
              </h1>

              <div
                role="group"
                aria-label="Layout view"
                className="inline-flex items-center rounded-md border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => handleSetViewMode('list')}
                  className={`rounded-[5px] px-3 py-1 text-[13px] transition ${
                    settings.viewMode === 'list'
                      ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                      : 'text-[var(--pd-text-secondary)] hover:text-[var(--pd-text)]'
                  }`}
                >
                  List
                </button>
                <button
                  type="button"
                  onClick={() => handleSetViewMode('board')}
                  className={`rounded-[5px] px-3 py-1 text-[13px] transition ${
                    settings.viewMode === 'board'
                      ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                      : 'text-[var(--pd-text-secondary)] hover:text-[var(--pd-text)]'
                  }`}
                >
                  Board
                </button>
              </div>
            </div>

            {/* Filter Bar: Open / Waiting / Snoozed / Closed + All types dropdown */}
            <div className="mt-4 mb-6 flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {statusTabs.map((tab) => {
                  const active = statusTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] transition ${
                        active
                          ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                          : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`font-mono-num text-[12px] ${
                          active ? 'opacity-80' : 'opacity-65'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <select
                aria-label="Filter by type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="ml-1 rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3 py-1.5 text-[13px] text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
              >
                <option value="All">All types</option>
                {knownTypes.map((typeName) => (
                  <option key={typeName} value={typeName}>
                    {typeName}
                  </option>
                ))}
              </select>
            </div>

            {/* List View vs 4-Column Board View */}
            {settings.viewMode === 'list' ? (
              <TodayListView
                objects={filteredObjects}
                totalObjectCount={objects.length}
                statusTab={statusTab}
                alertMap={alertMap}
                typeColors={settings.typeColors}
                selectedId={rightPaneMode === 'detail' ? selectedId : null}
                nowMs={nowMs}
                onSelectObject={(id) => {
                  setSelectedId(id);
                  setRightPaneMode('detail');
                }}
                onSnoozeAllOverdue={(mins) => void handleSnoozeAllOverdue(mins)}
                onNewItem={() => {
                  setRightPaneMode('new');
                  setBoardPaneOpen(true);
                }}
              />
            ) : (
              <TodayBoardView
                objects={filteredObjects}
                totalObjectCount={objects.length}
                statusTab={statusTab}
                alertMap={alertMap}
                typeColors={settings.typeColors}
                selectedId={
                  boardPaneOpen && rightPaneMode === 'detail' ? selectedId : null
                }
                rightPaneOpen={showRightPane}
                nowMs={nowMs}
                onSelectObject={(id) => {
                  setSelectedId(id);
                  setRightPaneMode('detail');
                  setBoardPaneOpen(true);
                }}
                onSnoozeAllOverdue={(mins) => void handleSnoozeAllOverdue(mins)}
                onNewItem={() => {
                  setRightPaneMode('new');
                  setBoardPaneOpen(true);
                }}
              />
            )}
          </main>

          {/* Right Docked Split Pane (always open in List view; slides open on demand in Board view) */}
          {showRightPane && (
            <aside
              aria-label={rightPaneMode === 'new' ? 'New item' : 'Item details'}
              className="w-[410px] shrink-0 overflow-y-auto border-l border-[var(--pd-border)] bg-[var(--pd-surface-subtle)]/55 px-6 pt-5 xl:w-[460px] dark:bg-[var(--pd-topbar)]/50"
            >
              {settings.viewMode === 'board' && (
                <div className="mb-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setBoardPaneOpen(false);
                      setRightPaneMode('detail');
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-[var(--pd-text-muted)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Close panel</span>
                  </button>
                </div>
              )}

              {rightPaneMode === 'new' ? (
                <NewItemPane
                  knownTypes={knownTypes}
                  knownClients={knownClients}
                  typeColors={settings.typeColors}
                  nowMs={nowMs}
                  onCancel={() => {
                    setRightPaneMode('detail');
                    if (settings.viewMode === 'board') {
                      setBoardPaneOpen(false);
                    }
                  }}
                  onCreate={handleCreateObject}
                />
              ) : selectedObject ? (
                <ItemDetailPane
                  object={selectedObject}
                  logs={selectedLogs}
                  alert={alertMap.get(selectedObject.id)}
                  knownTypes={knownTypes}
                  knownClients={knownClients}
                  typeColors={settings.typeColors}
                  defaultWatchdogMinutes={settings.defaultWatchdogMinutes}
                  nowMs={nowMs}
                  logInputRef={logInputRef}
                  onAddActionLog={handleAddActionLog}
                  onUpdate={handleUpdateObject}
                  onSnooze={handleSnooze}
                  onCloseObject={handleCloseObject}
                  onReopenObject={handleReopenObject}
                  onDelete={handleDeleteObject}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <p className="text-[13.5px] font-medium text-[var(--pd-text-secondary)]">
                    Select an item to view details and log updates
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setRightPaneMode('new');
                      setBoardPaneOpen(true);
                    }}
                    className="mt-3 rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
                  >
                    New item (N)
                  </button>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      <CommandPalette
        open={commandPaletteOpen}
        objects={objects}
        alertMap={alertMap}
        typeColors={settings.typeColors}
        nowMs={nowMs}
        resolvedTheme={resolvedTheme}
        viewMode={settings.viewMode}
        showTimeline={settings.showTimeline}
        timelineMinimized={settings.timelineMinimized}
        selectedObjectId={selectedId}
        overdueCount={overdueCount}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectObject={handleSelectItemFromAnywhere}
        onFocusLog={(id) => {
          handleSelectItemFromAnywhere(id);
          focusLogBox();
        }}
        onNewItem={() => {
          setSubpage('today');
          setRightPaneMode('new');
          setBoardPaneOpen(true);
        }}
        onSnoozeAllOverdue={(minutes) => void handleSnoozeAllOverdue(minutes)}
        onToggleTheme={handleToggleTheme}
        onToggleViewMode={() =>
          handleSetViewMode(settings.viewMode === 'list' ? 'board' : 'list')
        }
        onToggleTimelineMinimized={() =>
          void handleUpdateSettings({
            timelineMinimized: !settings.timelineMinimized,
          })
        }
        onToggleTimelineVisible={() =>
          void handleUpdateSettings({
            showTimeline: !settings.showTimeline,
          })
        }
        onOpenSettings={() => setSubpage('settings')}
        onOpenGuide={() => setSubpage('guide')}
      />
    </div>
  );
}
