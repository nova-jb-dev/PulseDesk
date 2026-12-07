import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  LayoutGrid,
  List,
  Moon,
  Plus,
  PlusCircle,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import {
  resolveObjectColor,
  type OverdueAlert,
  type ViewMode,
  type WorkObject,
} from '../types';
import { formatDurationMs } from '../utils/time';
import { computeObjectUrgency } from '../utils/urgency';

interface CommandPaletteProps {
  open: boolean;
  objects: WorkObject[];
  alertMap: Map<string, OverdueAlert>;
  typeColors: Record<string, string>;
  defaultWatchdogMinutes: number;
  nowMs: number;
  resolvedTheme: 'dark' | 'light';
  viewMode: ViewMode;
  selectedObjectId: string | null;
  overdueCount: number;
  onClose: () => void;
  onSelectObject: (id: string) => void;
  onQuickLog: (id: string) => void;
  onNewObject: () => void;
  onSnoozeAllOverdue: (minutes: number) => void;
  onToggleTheme: () => void;
  onToggleViewMode: () => void;
  onOpenSettings: () => void;
}

type PaletteEntry =
  | { kind: 'object'; object: WorkObject }
  | {
      kind: 'action';
      id: string;
      label: string;
      shortcut?: string;
      icon: typeof Plus;
      run: () => void;
    };

export function CommandPalette({
  open,
  objects,
  alertMap,
  typeColors,
  defaultWatchdogMinutes,
  nowMs,
  resolvedTheme,
  viewMode,
  selectedObjectId,
  overdueCount,
  onClose,
  onSelectObject,
  onQuickLog,
  onNewObject,
  onSnoozeAllOverdue,
  onToggleTheme,
  onToggleViewMode,
  onOpenSettings,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
    return () => clearTimeout(timer);
  }, [open]);

  const matchingObjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = objects.filter((obj) => {
      if (!q) return obj.status !== 'Closed';
      return (
        obj.title.toLowerCase().includes(q) ||
        obj.client.toLowerCase().includes(q) ||
        obj.type.toLowerCase().includes(q) ||
        obj.description.toLowerCase().includes(q)
      );
    });
    return list.slice(0, 6);
  }, [objects, query]);

  const quickActions = useMemo(() => {
    const targetId = selectedObjectId ?? matchingObjects[0]?.id ?? null;
    const actions: Extract<PaletteEntry, { kind: 'action' }>[] = [
      {
        kind: 'action',
        id: 'new-object',
        label: 'Create New Work Object',
        shortcut: 'N',
        icon: Plus,
        run: () => {
          onClose();
          onNewObject();
        },
      },
    ];

    if (targetId) {
      actions.push({
        kind: 'action',
        id: 'quick-log',
        label: 'Quick Action Log on Selected Object',
        shortcut: 'L',
        icon: PlusCircle,
        run: () => {
          onClose();
          onQuickLog(targetId);
        },
      });
    }

    if (overdueCount > 0) {
      actions.push({
        kind: 'action',
        id: 'snooze-overdue',
        label: `Snooze ${overdueCount} Overdue Alert${overdueCount === 1 ? '' : 's'} by +15m`,
        icon: AlarmClock,
        run: () => {
          onClose();
          onSnoozeAllOverdue(15);
        },
      });
    }

    actions.push(
      {
        kind: 'action',
        id: 'toggle-theme',
        label:
          resolvedTheme === 'dark'
            ? 'Switch to Light Mode (Daylight Desk)'
            : 'Switch to Dark Mode (Carbon Teal)',
        icon: resolvedTheme === 'dark' ? Sun : Moon,
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        kind: 'action',
        id: 'toggle-view',
        label:
          viewMode === 'grid'
            ? 'Switch to Compact List View'
            : 'Switch to Bento Grid View',
        icon: viewMode === 'grid' ? List : LayoutGrid,
        run: () => {
          onToggleViewMode();
          onClose();
        },
      },
      {
        kind: 'action',
        id: 'open-settings',
        label: 'Open Watchdog & Desktop Settings',
        icon: Settings,
        run: () => {
          onClose();
          onOpenSettings();
        },
      }
    );

    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => a.label.toLowerCase().includes(q));
  }, [
    matchingObjects,
    onClose,
    onNewObject,
    onOpenSettings,
    onQuickLog,
    onSnoozeAllOverdue,
    onToggleTheme,
    onToggleViewMode,
    overdueCount,
    query,
    resolvedTheme,
    selectedObjectId,
    viewMode,
  ]);

  const entries = useMemo<PaletteEntry[]>(() => {
    return [
      ...matchingObjects.map((object) => ({ kind: 'object' as const, object })),
      ...quickActions,
    ];
  }, [matchingObjects, quickActions]);

  useEffect(() => {
    if (activeIndex >= entries.length) {
      setActiveIndex(Math.max(0, entries.length - 1));
    }
  }, [activeIndex, entries.length]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) =>
          entries.length === 0 ? 0 : Math.min(entries.length - 1, prev + 1)
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => Math.max(0, prev - 1));
        return;
      }
      if (e.key === 'Enter' && entries[activeIndex]) {
        e.preventDefault();
        const item = entries[activeIndex];
        if (item.kind === 'object') {
          onClose();
          onSelectObject(item.object.id);
        } else {
          item.run();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, entries, onClose, onSelectObject, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-20 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-[var(--pd-border)] bg-[var(--pd-surface)] shadow-[var(--pd-shadow-float)]"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-[var(--pd-border)] px-5 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--pd-accent)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to work object or run a command..."
            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="font-mono-num rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--pd-text-muted)] transition hover:text-[var(--pd-text)]"
          >
            ESC
          </button>
        </div>

        {/* Results & Actions */}
        <div className="max-h-[420px] overflow-y-auto p-3">
          {matchingObjects.length > 0 && (
            <div className="mb-3">
              <div className="mb-1.5 flex items-center justify-between px-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--pd-text-muted)]">
                <span>Matching Work Objects</span>
                <span className="font-mono-num">
                  {matchingObjects.length} shown
                </span>
              </div>
              <div className="space-y-1">
                {matchingObjects.map((obj, idx) => {
                  const active = activeIndex === idx;
                  const accent = resolveObjectColor(obj.type, obj.customColor, typeColors);
                  const urgency = computeObjectUrgency(
                    obj,
                    alertMap.get(obj.id),
                    defaultWatchdogMinutes,
                    nowMs
                  );
                  const urgencyPill =
                    urgency.trafficLight === 'red'
                      ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                      : urgency.trafficLight === 'amber'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : urgency.trafficLight === 'green'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-[var(--pd-surface-subtle)] text-[var(--pd-text-muted)]';

                  return (
                    <button
                      key={obj.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onClose();
                        onSelectObject(obj.id);
                      }}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-2xl px-3 py-2 text-left transition ${
                        active
                          ? 'bg-[var(--pd-accent-soft)] ring-1 ring-[var(--pd-accent-border)]'
                          : 'hover:bg-[var(--pd-surface-subtle)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          style={{
                            backgroundColor: `${accent}1A`,
                            color: accent,
                          }}
                          className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        >
                          {obj.type}
                        </span>
                        <span className="truncate text-xs font-semibold text-[var(--pd-text)]">
                          {obj.title}
                        </span>
                        {obj.client && (
                          <span className="shrink-0 rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--pd-text-secondary)]">
                            {obj.client}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`font-mono-num rounded-full px-2 py-0.5 text-[10px] font-semibold ${urgencyPill}`}>
                          {urgency.trafficLabel}
                          {urgency.hasDue &&
                            ` ${formatDurationMs(Math.abs(urgency.remainingMs))}`}
                        </span>
                        {active && (
                          <span className="font-mono-num rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface)] px-2 py-0.5 text-[10px] text-[var(--pd-text-muted)]">
                            Enter
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {quickActions.length > 0 && (
            <div>
              <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--pd-text-muted)]">
                Quick Actions
              </div>
              <div className="space-y-1">
                {quickActions.map((action, actionIdx) => {
                  const globalIdx = matchingObjects.length + actionIdx;
                  const active = activeIndex === globalIdx;
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(globalIdx)}
                      onClick={action.run}
                      className={`flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left transition ${
                        active
                          ? 'bg-[var(--pd-accent-soft)] ring-1 ring-[var(--pd-accent-border)]'
                          : 'hover:bg-[var(--pd-surface-subtle)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 text-xs font-medium text-[var(--pd-text)]">
                        <Icon className="h-3.5 w-3.5 text-[var(--pd-accent)]" />
                        {action.label}
                      </span>
                      {action.shortcut && (
                        <kbd className="font-mono-num rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--pd-text-muted)]">
                          {action.shortcut}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {entries.length === 0 && (
            <div className="py-8 text-center text-xs text-[var(--pd-text-muted)]">
              No matching objects or commands found.
            </div>
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-5 py-2.5 text-[11px] text-[var(--pd-text-muted)]">
          <span>↑↓ Navigate · ↵ Open · Esc Close</span>
          <span className="font-semibold text-[var(--pd-accent)]">
            PulseDesk Command
          </span>
        </div>
      </div>
    </div>
  );
}
