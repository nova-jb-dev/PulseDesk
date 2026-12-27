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

export type DashboardStatusTab = 'Open' | 'Waiting' | 'Snoozed' | 'Closed';

interface TodayListViewProps {
  objects: WorkObject[];
  totalObjectCount: number;
  statusTab: DashboardStatusTab;
  alertMap: Map<string, OverdueAlert>;
  typeColors: Record<string, string>;
  selectedId: string | null;
  nowMs: number;
  onSelectObject: (id: string) => void;
  onSnoozeAllOverdue: (minutes: number) => void;
  onNewItem: () => void;
}

export function TodayListView({
  objects,
  totalObjectCount,
  statusTab,
  alertMap,
  typeColors,
  selectedId,
  nowMs,
  onSelectObject,
  onSnoozeAllOverdue,
  onNewItem,
}: TodayListViewProps) {
  const groups = useMemo(() => {
    if (statusTab === 'Closed') {
      const sortedClosed = [...objects].sort(
        (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
      );
      return sortedClosed.length > 0
        ? [{ key: 'closed' as const, label: 'Closed', items: sortedClosed }]
        : [];
    }
    return groupObjectsByHorizon(objects, alertMap, nowMs).filter(
      (g) => g.items.length > 0
    );
  }, [objects, statusTab, alertMap, nowMs]);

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

  return (
    <div className="space-y-6 pb-8">
      {groups.map((group) => {
        const isOverdueGroup = group.key === 'overdue';
        return (
          <section key={group.key} aria-label={group.label}>
            {/* Group Header */}
            <div className="mb-2 flex items-center justify-between px-3">
              <h2
                className={`text-[13px] font-semibold ${
                  isOverdueGroup
                    ? 'text-[var(--pd-overdue)]'
                    : 'text-[var(--pd-text-secondary)]'
                }`}
              >
                {group.label} ({group.items.length})
              </h2>

              {isOverdueGroup && group.items.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSnoozeAllOverdue(15)}
                  className="rounded-md px-2 py-0.5 text-[12.5px] font-medium text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
                >
                  Snooze all 15 min
                </button>
              )}
            </div>

            {/* Group Rows */}
            <div className="space-y-1">
              {group.items.map((obj) => {
                const isSelected = selectedId === obj.id;
                const typeColor = resolveObjectColor(obj.type, null, typeColors);
                const timing = formatCalmTiming(obj, alertMap.get(obj.id), nowMs);
                const subtitle = formatObjectSubtitle(obj);

                return (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() => onSelectObject(obj.id)}
                    className={`group flex w-full items-center justify-between gap-4 rounded-lg border px-3.5 py-3 text-left transition ${
                      isSelected
                        ? 'border-[var(--pd-accent-border)] bg-[var(--pd-accent-soft)]'
                        : 'border-transparent hover:bg-[var(--pd-surface-hover)]/65'
                    }`}
                  >
                    {/* Left: Type Square + Title + Subtitle */}
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        style={{ backgroundColor: typeColor }}
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-semibold leading-snug text-[var(--pd-text)]">
                          {obj.title}
                        </div>
                        <div className="mt-0.5 truncate text-[12.5px] text-[var(--pd-text-secondary)]">
                          {subtitle}
                        </div>
                      </div>
                    </div>

                    {/* Right: Calm 2-line Timing */}
                    <div className="font-mono-num shrink-0 text-right">
                      <div
                        className={`text-[13px] font-semibold leading-snug ${
                          timing.isOverdue
                            ? 'text-[var(--pd-overdue)]'
                            : 'text-[var(--pd-text)]'
                        }`}
                      >
                        {timing.primary}
                      </div>
                      {timing.secondary && (
                        <div className="mt-0.5 text-[12px] text-[var(--pd-text-muted)]">
                          {timing.secondary}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
