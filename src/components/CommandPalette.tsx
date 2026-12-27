import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Moon,
  PenLine,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  resolveObjectColor,
  type OverdueAlert,
  type ViewMode,
  type WorkObject,
} from '../types';
import {
  formatCalmTiming,
  formatObjectSubtitle,
  groupObjectsByHorizon,
} from '../utils/grouping';

interface CommandPaletteProps {
  open: boolean;
  objects: WorkObject[];
  alertMap: Map<string, OverdueAlert>;
  typeColors: Record<string, string>;
  nowMs: number;
  resolvedTheme: 'dark' | 'light';
  viewMode: ViewMode;
  showTimeline: boolean;
  timelineMinimized: boolean;
  selectedObjectId: string | null;
  overdueCount: number;
  onClose: () => void;
  onSelectObject: (id: string) => void;
  onFocusLog: (id: string) => void;
  onNewItem: () => void;
  onSnoozeAllOverdue: (minutes: number) => void;
  onToggleTheme: () => void;
  onToggleViewMode: () => void;
  onToggleTimelineMinimized: () => void;
  onToggleTimelineVisible: () => void;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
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
  nowMs,
  resolvedTheme,
  viewMode,
  showTimeline,
  timelineMinimized,
  selectedObjectId,
  overdueCount,
  onClose,
  onSelectObject,
  onFocusLog,
  onNewItem,
  onSnoozeAllOverdue,
  onToggleTheme,
  onToggleViewMode,
  onToggleTimelineMinimized,
  onToggleTimelineVisible,
  onOpenSettings,
  onOpenGuide,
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

    if (!q) {
      const openOnly = objects.filter((o) => o.status !== 'Closed');
      return groupObjectsByHorizon(openOnly, alertMap, nowMs)
        .flatMap((g) => g.items)
        .slice(0, 6);
    }

    // Search across ALL items (including Closed) so nothing is ever hidden
    const matched = objects.filter(
      (obj) =>
        obj.title.toLowerCase().includes(q) ||
        obj.client.toLowerCase().includes(q) ||
        obj.type.toLowerCase().includes(q) ||
        obj.description.toLowerCase().includes(q) ||
        obj.status.toLowerCase().includes(q)
    );

    const openMatches = groupObjectsByHorizon(
      matched.filter((o) => o.status !== 'Closed'),
      alertMap,
      nowMs
    ).flatMap((g) => g.items);

    const closedMatches = matched
      .filter((o) => o.status === 'Closed')
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    return [...openMatches, ...closedMatches].slice(0, 8);
  }, [objects, alertMap, nowMs, query]);

  const quickActions = useMemo(() => {
    const targetId = selectedObjectId ?? matchingObjects[0]?.id ?? null;
    const actions: Extract<PaletteEntry, { kind: 'action' }>[] = [
      {
        kind: 'action',
        id: 'new-item',
        label: 'New item',
        shortcut: 'N',
        icon: Plus,
        run: () => {
          onClose();
          onNewItem();
        },
      },
    ];

    if (targetId) {
      actions.push({
        kind: 'action',
        id: 'log-update',
        label: 'Log update on selected item',
        shortcut: 'L',
        icon: PenLine,
        run: () => {
          onClose();
          onFocusLog(targetId);
        },
      });
    }

    if (overdueCount > 0) {
      actions.push({
        kind: 'action',
        id: 'snooze-overdue',
        label: `Snooze all ${overdueCount} overdue by 15 min`,
        icon: AlarmClock,
        run: () => {
          onClose();
          onSnoozeAllOverdue(15);
        },
      });
    }

    actions.push({
      kind: 'action',
      id: 'toggle-view',
      label:
        viewMode === 'board'
          ? 'Switch to List view'
          : 'Switch to Board view',
      icon: viewMode === 'board' ? List : LayoutGrid,
      run: () => {
        onToggleViewMode();
        onClose();
      },
    });

    if (showTimeline) {
      actions.push({
        kind: 'action',
        id: 'toggle-timeline-min',
        label: timelineMinimized
          ? 'Expand day timeline'
          : 'Minimise day timeline',
        icon: timelineMinimized ? ChevronDown : ChevronUp,
        run: () => {
          onToggleTimelineMinimized();
          onClose();
        },
      });
    }

    actions.push(
      {
        kind: 'action',
        id: 'toggle-timeline-vis',
        label: showTimeline ? 'Hide day timeline' : 'Show day timeline',
        icon: showTimeline ? EyeOff : Eye,
        run: () => {
          onToggleTimelineVisible();
          onClose();
        },
      },
      {
        kind: 'action',
        id: 'toggle-theme',
        label:
          resolvedTheme === 'dark'
            ? 'Switch to Light theme'
            : 'Switch to Dark theme',
        icon: resolvedTheme === 'dark' ? Sun : Moon,
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        kind: 'action',
        id: 'open-settings',
        label: 'Open Settings',
        icon: SlidersHorizontal,
        run: () => {
          onClose();
          onOpenSettings();
        },
      },
      {
        kind: 'action',
        id: 'open-guide',
        label: 'Open User guide',
        icon: BookOpen,
        run: () => {
          onClose();
          onOpenGuide();
        },
      }
    );

    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => a.label.toLowerCase().includes(q));
  }, [
    matchingObjects,
    onClose,
    onFocusLog,
    onNewItem,
    onOpenGuide,
    onOpenSettings,
    onSnoozeAllOverdue,
    onToggleTheme,
    onToggleTimelineMinimized,
    onToggleTimelineVisible,
    onToggleViewMode,
    overdueCount,
    query,
    resolvedTheme,
    selectedObjectId,
    showTimeline,
    timelineMinimized,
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
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Find an item or run a command"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] overflow-hidden rounded-xl border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] shadow-[var(--pd-shadow-float)]"
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 border-b border-[var(--pd-border)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--pd-text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Find an item or run a command"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--pd-text-muted)] transition hover:text-[var(--pd-text)]"
          >
            Esc
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[440px] overflow-y-auto p-2">
          {matchingObjects.length > 0 && (
            <div className="mb-2">
              <div className="flex items-center justify-between px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--pd-text-muted)]">
                <span>{query.trim() ? 'Items (open & closed)' : 'Items'}</span>
                <span className="font-mono-num">{matchingObjects.length}</span>
              </div>
              <div className="space-y-0.5">
                {matchingObjects.map((obj, idx) => {
                  const active = activeIndex === idx;
                  const typeColor = resolveObjectColor(obj.type, null, typeColors);
                  const timing = formatCalmTiming(obj, alertMap.get(obj.id), nowMs);
                  const subtitle = formatObjectSubtitle(obj);

                  return (
                    <button
                      key={obj.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onClose();
                        onSelectObject(obj.id);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition ${
                        active
                          ? 'bg-[var(--pd-accent-soft)] ring-1 ring-[var(--pd-accent-border)]'
                          : 'hover:bg-[var(--pd-surface-hover)]/70'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          style={{ backgroundColor: typeColor }}
                          className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-semibold text-[var(--pd-text)]">
                            {obj.title}
                          </div>
                          <div className="truncate text-[12px] text-[var(--pd-text-secondary)]">
                            {subtitle}
                          </div>
                        </div>
                      </div>

                      <div className="font-mono-num shrink-0 text-right">
                        <span
                          className={`text-[12px] font-semibold ${
                            timing.isOverdue
                              ? 'text-[var(--pd-overdue)]'
                              : obj.status === 'Closed'
                                ? 'text-[var(--pd-text-muted)]'
                                : 'text-[var(--pd-text)]'
                          }`}
                        >
                          {timing.primary}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {quickActions.length > 0 && (
            <div>
              <div className="px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--pd-text-muted)]">
                Commands
              </div>
              <div className="space-y-0.5">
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
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                        active
                          ? 'bg-[var(--pd-accent-soft)] ring-1 ring-[var(--pd-accent-border)]'
                          : 'hover:bg-[var(--pd-surface-hover)]/70'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 text-[13px] font-medium text-[var(--pd-text)]">
                        <Icon className="h-4 w-4 shrink-0 text-[var(--pd-text-secondary)]" />
                        {action.label}
                      </span>
                      {action.shortcut && (
                        <kbd className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--pd-text-muted)]">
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
            <div className="py-8 text-center text-[13px] text-[var(--pd-text-muted)]">
              No matching items or commands.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-4 py-2 text-[11.5px] text-[var(--pd-text-muted)]">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span>Searches open &amp; closed items</span>
        </div>
      </div>
    </div>
  );
}
