import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  OverdueAlert,
  PulseDeskStatePayload,
  ThemeMode,
  WorkObject,
} from '../types';
import { formatCalmTiming, groupObjectsByHorizon } from '../utils/grouping';
import { addMinutesIso } from '../utils/time';

function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): 'dark' | 'light' {
  if (mode === 'system') return systemPrefersDark ? 'dark' : 'light';
  return mode;
}

export function TrayPopoverApp() {
  const [objects, setObjects] = useState<WorkObject[]>([]);
  const [alerts, setAlerts] = useState<OverdueAlert[]>([]);
  const [themeMode, setThemeMode] = useState<ThemeMode>('dark');
  const [trayDefaultType, setTrayDefaultType] = useState<string>('Ticket');
  const [quickTitle, setQuickTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const applyPayload = useCallback((payload: PulseDeskStatePayload) => {
    setObjects(payload.objects);
    setAlerts(payload.alerts);
    setThemeMode(payload.settings.themeMode);
    setTrayDefaultType(payload.settings.trayDefaultType || 'Ticket');
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const resolved = resolveTheme(themeMode, systemPrefersDark);
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }, [themeMode, systemPrefersDark]);

  useEffect(() => {
    if (!window.pulsedesk) return;
    void window.pulsedesk.getState().then(applyPayload);
    const unsub = window.pulsedesk.onStateChanged(applyPayload);
    const ticker = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => {
      unsub();
      clearInterval(ticker);
    };
  }, [applyPayload]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void window.pulsedesk?.hideTrayWindow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const alertMap = useMemo(() => {
    const map = new Map<string, OverdueAlert>();
    for (const a of alerts) {
      if (!map.has(a.objectId)) map.set(a.objectId, a);
    }
    return map;
  }, [alerts]);

  const openItems = useMemo(() => {
    const open = objects.filter((o) => o.status !== 'Closed');
    return groupObjectsByHorizon(open, alertMap, nowMs).flatMap((g) => g.items);
  }, [objects, alertMap, nowMs]);

  const displayedItems = useMemo(() => openItems.slice(0, 5), [openItems]);
  const hiddenCount = Math.max(0, openItems.length - displayedItems.length);
  const overdueCount = alertMap.size;

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickTitle.trim();
    if (!cleaned || adding || !window.pulsedesk) return;
    setAdding(true);
    try {
      await window.pulsedesk.createObject({
        type: trayDefaultType || 'Ticket',
        title: cleaned,
        status: 'Active',
        nextActionDue: addMinutesIso(60),
      });
      setQuickTitle('');
      const fresh = await window.pulsedesk.getState();
      applyPayload(fresh);
    } finally {
      setAdding(false);
    }
  };

  const handleSnooze15 = async (id: string) => {
    if (!window.pulsedesk) return;
    await window.pulsedesk.snoozeObject(id, 15);
    const fresh = await window.pulsedesk.getState();
    applyPayload(fresh);
  };

  return (
    <div className="h-screen w-screen bg-transparent p-2 select-none">
      <div className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] text-[var(--pd-text)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5">
          <span className="font-heading text-[15px] font-semibold text-[var(--pd-text)]">
            {overdueCount > 0 ? `${overdueCount} overdue` : 'All clear'}
          </span>
          <button
            type="button"
            onClick={() => void window.pulsedesk?.openMainWindow()}
            className="rounded-md px-2 py-1 text-[13px] font-medium text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
          >
            Open PulseDesk
          </button>
        </div>

        {/* Top Items List */}
        <div className="flex-1 overflow-y-auto px-2 pb-1">
          {displayedItems.length === 0 ? (
            <div className="flex h-full items-center justify-center px-4 text-center text-[13px] text-[var(--pd-text-muted)]">
              Nothing open right now. Add an item below to set a 1-hour reminder.
            </div>
          ) : (
            <div className="space-y-0.5">
              {displayedItems.map((obj) => {
                const alert = alertMap.get(obj.id);
                const timing = formatCalmTiming(obj, alert, nowMs);
                const upcomingLine = timing.secondary
                  ? `${timing.primary}, ${timing.secondary}`
                  : timing.primary;

                return (
                  <div
                    key={obj.id}
                    className="flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 transition hover:bg-[var(--pd-surface-hover)]/75"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        void window.pulsedesk?.openMainWindow(obj.id, false)
                      }
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-[13.5px] font-semibold leading-snug text-[var(--pd-text)]">
                        {obj.title}
                      </div>
                      <div
                        className={`font-mono-num mt-0.5 truncate text-[12px] ${
                          timing.isOverdue
                            ? 'font-medium text-[var(--pd-overdue)]'
                            : 'text-[var(--pd-text-muted)]'
                        }`}
                      >
                        {timing.isOverdue ? timing.detailSummary : upcomingLine}
                      </div>
                    </button>

                    {timing.isOverdue && (
                      <button
                        type="button"
                        onClick={() => void handleSnooze15(obj.id)}
                        title="Snooze 15 minutes"
                        className="shrink-0 rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
                      >
                        15 min
                      </button>
                    )}
                  </div>
                );
              })}

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => void window.pulsedesk?.openMainWindow()}
                  className="mt-1 block w-full rounded-md px-2.5 py-1 text-left text-[12px] text-[var(--pd-text-muted)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
                >
                  +{hiddenCount} more in PulseDesk
                </button>
              )}
            </div>
          )}
        </div>

        {/* Bottom Quick-Capture Bar */}
        <form
          onSubmit={handleQuickAdd}
          className="flex items-center gap-2 border-t border-[var(--pd-border)] px-3.5 py-3"
        >
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={`New ${trayDefaultType.toLowerCase()}, due in 1 hour`}
            className="min-w-0 flex-1 rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] px-3 py-1.5 text-[13px] text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={adding || !quickTitle.trim()}
            className="shrink-0 rounded-md bg-[var(--pd-accent)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)] disabled:opacity-45"
          >
            Add
          </button>
        </form>
      </div>
    </div>
  );
}
