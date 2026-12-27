import { useMemo } from 'react';
import {
  resolveObjectColor,
  type OverdueAlert,
  type WorkObject,
} from '../types';
import {
  formatCalmTiming,
  formatObjectSubtitle,
  groupObjectsByHorizon,
} from '../utils/grouping';
import { PulseDeskLogo } from './PulseDeskLogo';
import type { DashboardStatusTab } from './TodayListView';

interface TodayBoardViewProps {
  objects: WorkObject[];
  totalObjectCount: number;
  statusTab: DashboardStatusTab;
  alertMap: Map<string, OverdueAlert>;
  typeColors: Record<string, string>;
  selectedId: string | null;
  rightPaneOpen: boolean;
  nowMs: number;
  onSelectObject: (id: string) => void;
  onSnoozeAllOverdue: (minutes: number) => void;
  onNewItem: () => void;
}

export function TodayBoardView({
  objects,
  totalObjectCount,
  statusTab,
  alertMap,
  typeColors,
  selectedId,
  rightPaneOpen,
  nowMs,
  onSelectObject,
  onSnoozeAllOverdue,
  onNewItem,
}: TodayBoardViewProps) {
  const columns = useMemo(
    () => groupObjectsByHorizon(objects, alertMap, nowMs),
    [objects, alertMap, nowMs]
  );

  const closedSorted = useMemo(() => {
    if (statusTab !== 'Closed') return [];
    return [...objects].sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    );
  }, [objects, statusTab]);

  if (objects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--pd-border-strong)] bg-[var(--pd-surface)]/50 px-6 py-16 text-center">
        <PulseDeskLogo className="h-12 w-12 opacity-90" />
        <h2 className="font-heading mt-4 text-[16px] font-semibold text-[var(--pd-text)]">
          {totalObjectCount === 0
            ? 'Nothing tracked yet'
            : `No ${statusTab.toLowerCase()} items match this filter`}
        </h2>
        <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-[var(--pd-text-secondary)]">
          {totalObjectCount === 0
            ? 'Add a ticket, project, sales lead, job, or internal task to keep follow-ups on your radar.'
            : 'Try switching status tabs or clearing the type filter.'}
        </p>
        {totalObjectCount === 0 && (
          <button
            type="button"
            onClick={onNewItem}
            className="mt-5 rounded-md bg-[var(--pd-accent)] px-4 py-2 text-[13px] font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
          >
            Add your first item
          </button>
        )}
      </div>
    );
  }

  const renderCard = (obj: WorkObject) => {
    const isSelected = selectedId === obj.id;
    const typeColor = resolveObjectColor(obj.type, null, typeColors);
    const timing = formatCalmTiming(obj, alertMap.get(obj.id), nowMs);
    const subtitle = formatObjectSubtitle(obj);

    return (
      <button
        key={obj.id}
        type="button"
        onClick={() => onSelectObject(obj.id)}
        className={`flex w-full flex-col rounded-lg border px-4 py-3.5 text-left transition ${
          isSelected
            ? 'border-[var(--pd-accent-border)] bg-[var(--pd-accent-soft)]'
            : 'border-[var(--pd-border)] bg-[var(--pd-surface)] hover:border-[var(--pd-border-strong)] hover:bg-[var(--pd-surface-hover)]/45'
        }`}
      >
        {/* Top Row: Time / Status left, Relative / Target right */}
        <div className="font-mono-num flex items-baseline justify-between gap-2 text-[12.5px]">
          <span
            className={`font-semibold ${
              timing.isOverdue
                ? 'text-[var(--pd-overdue)]'
                : 'text-[var(--pd-text)]'
            }`}
          >
            {timing.primary}
          </span>
          {timing.secondary && (
            <span className="truncate text-[12px] text-[var(--pd-text-muted)]">
              {timing.secondary}
            </span>
          )}
        </div>

        {/* Middle: Title */}
        <div className="mt-2 line-clamp-2 text-[14px] font-semibold leading-snug text-[var(--pd-text)]">
          {obj.title}
        </div>

        {/* Bottom: Type colour square + Type for Client, status */}
        <div className="mt-2 flex items-center gap-2 text-[12.5px] text-[var(--pd-text-secondary)]">
          <span
            style={{ backgroundColor: typeColor }}
            className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
            aria-hidden="true"
          />
          <span className="truncate">{subtitle}</span>
        </div>
      </button>
    );
  };

  // Closed view renders a tidy grid of closed items
  if (statusTab === 'Closed') {
    return (
      <section aria-label="Closed items" className="pb-8">
        <div className="mb-3 border-b border-[var(--pd-border-strong)] pb-2.5">
          <h2 className="text-[13px] font-semibold text-[var(--pd-text-secondary)]">
            Closed ({closedSorted.length})
          </h2>
        </div>
        <div
          className={`grid grid-cols-1 gap-3 ${
            rightPaneOpen ? 'xl:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {closedSorted.map(renderCard)}
        </div>
      </section>
    );
  }

  // 4-Column Time-Horizon Board (matching Today, as a board@2x.png)
  return (
    <div
      className={`grid grid-cols-1 gap-4 pb-8 ${
        rightPaneOpen ? 'xl:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-4'
      }`}
    >
      {columns.map((col) => {
        const isOverdue = col.key === 'overdue';
        return (
          <section
            key={col.key}
            aria-label={col.label}
            className="flex min-w-0 flex-col"
          >
            {/* Column Header + Top Rule */}
            <div
              className={`mb-3 flex items-center justify-between gap-2 pb-2.5 ${
                isOverdue
                  ? 'border-b-2 border-[var(--pd-overdue)]'
                  : 'border-b border-[var(--pd-border-strong)]'
              }`}
            >
              <h2
                className={`text-[13px] font-semibold ${
                  isOverdue
                    ? 'text-[var(--pd-overdue)]'
                    : 'text-[var(--pd-text-secondary)]'
                }`}
              >
                {col.label} ({col.items.length})
              </h2>

              {isOverdue && col.items.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSnoozeAllOverdue(15)}
                  className="rounded px-1.5 py-0.5 text-[11.5px] font-medium text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
                >
                  Snooze all 15m
                </button>
              )}
            </div>

            {/* Cards Stack */}
            {col.items.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--pd-border)] px-3 py-6 text-center text-[12px] text-[var(--pd-text-muted)]/75">
                None
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {col.items.map(renderCard)}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
