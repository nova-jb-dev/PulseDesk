import { useMemo } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { OverdueAlert, WorkObject } from '../types';
import { buildDayTimelineModel } from '../utils/timeline';

interface DayTimelineProps {
  objects: WorkObject[];
  alertMap: Map<string, OverdueAlert>;
  defaultWatchdogMinutes: number;
  nowMs: number;
  selectedId: string | null;
  minimized: boolean;
  startHour?: number;
  endHour?: number;
  onSelectObject: (id: string) => void;
  onToggleMinimized: () => void;
}

const LANE_TOP_PX = [14, 42, 70] as const;

export function DayTimeline({
  objects,
  alertMap,
  defaultWatchdogMinutes,
  nowMs,
  selectedId,
  minimized,
  startHour = 8,
  endHour = 18,
  onSelectObject,
  onToggleMinimized,
}: DayTimelineProps) {
  const model = useMemo(
    () =>
      buildDayTimelineModel(
        objects,
        alertMap,
        defaultWatchdogMinutes,
        nowMs,
        startHour,
        endHour
      ),
    [objects, alertMap, defaultWatchdogMinutes, nowMs, startHour, endHour]
  );

  // Minimised slim ruler mode (~32px height)
  if (minimized) {
    return (
      <section
        aria-label="Day timeline (minimised)"
        className="relative shrink-0 border-b border-[var(--pd-border)] bg-[var(--pd-timeline-past)] select-none"
      >
        <div className="relative flex h-8 items-center px-6 pr-11">
          {/* Past / Future split background */}
          <div className="pointer-events-none absolute inset-y-0 left-0 right-0 overflow-hidden">
            <div
              className="absolute inset-y-0 right-0 bg-[var(--pd-timeline-future)]"
              style={{ left: `${model.nowPercent}%` }}
            />
          </div>

          {/* Slim track inner container */}
          <div className="relative h-full w-full">
            {/* Hour tick marks */}
            {model.hours.map((h, i) => {
              const isFirst = i === 0;
              const isLast = i === model.hours.length - 1;
              const nearNow = Math.abs(h.percent - model.nowPercent) < 5;
              return (
                <div
                  key={h.hour}
                  className={`pointer-events-none absolute inset-y-0 flex items-center transition-opacity ${
                    nearNow ? 'opacity-15' : 'opacity-75'
                  }`}
                  style={{ left: `${h.percent}%` }}
                >
                  <span
                    className={`font-mono-num text-[10px] text-[var(--pd-text-muted)] ${
                      isFirst
                        ? 'translate-x-0'
                        : isLast
                          ? '-translate-x-full'
                          : '-translate-x-1/2'
                    }`}
                  >
                    {h.label}
                  </span>
                </div>
              );
            })}

            {/* Vertical "now" line & compact time pill */}
            <div
              className="pointer-events-none absolute inset-y-0 z-10"
              style={{ left: `${model.nowPercent}%` }}
            >
              <div className="h-full w-[1.5px] -translate-x-1/2 bg-[var(--pd-timeline-now)] opacity-85" />
              <span className="font-mono-num absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[4px] bg-[var(--pd-timeline-now)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--pd-timeline-now-fg)] shadow-xs">
                {model.nowLabel}
              </span>
            </div>

            {/* Compact clickable dots */}
            {model.entries.map((entry) => {
              const isSelected = selectedId === entry.id;
              const isOverdue = entry.side === 'overdue';
              return (
                <button
                  key={entry.id}
                  type="button"
                  title={entry.tooltip}
                  aria-label={entry.tooltip}
                  onClick={() => onSelectObject(entry.id)}
                  style={{ left: `${entry.percent}%` }}
                  className={`absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full p-1 transition hover:scale-125 focus:outline-none ${
                    isSelected ? 'scale-125 ring-2 ring-[var(--pd-accent)]' : ''
                  }`}
                >
                  <span
                    className={`block h-2.5 w-2.5 rounded-full ${
                      isOverdue
                        ? 'bg-[var(--pd-overdue-dot)]'
                        : entry.isSnoozed
                          ? 'border-2 border-[var(--pd-accent)] bg-[var(--pd-timeline-future)]'
                          : 'bg-[var(--pd-accent)]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Expand button */}
          <button
            type="button"
            onClick={onToggleMinimized}
            title="Expand timeline"
            aria-label="Expand timeline"
            className="absolute right-2 top-1/2 z-30 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--pd-text-muted)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    );
  }

  // Full Day Timeline (matching Today@2x.png & Today, light theme@2x.png)
  return (
    <section
      aria-label="Day timeline"
      className="relative shrink-0 border-b border-[var(--pd-border)] bg-[var(--pd-timeline-past)] select-none"
    >
      {/* Main plot area (3 lanes + bottom activity ticks) */}
      <div className="relative h-[96px] overflow-hidden px-6">
        {/* Future shading right of "now" */}
        <div
          className="pointer-events-none absolute inset-y-0 right-0 bg-[var(--pd-timeline-future)]"
          style={{ left: `calc(1.5rem + (100% - 3rem) * ${model.nowPercent / 100})` }}
        />

        {/* Plot inner track aligned with hour axis */}
        <div className="relative h-full w-full">
          {/* Vertical "now" line */}
          <div
            className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px] -translate-x-1/2 bg-[var(--pd-timeline-now)] opacity-85"
            style={{ left: `${model.nowPercent}%` }}
          />

          {/* Subtle activity tick marks along bottom edge left of "now" */}
          {model.activityTicks.map((pct, idx) => (
            <span
              key={`${pct.toFixed(2)}-${idx}`}
              className="pointer-events-none absolute bottom-0 h-2 w-[2px] -translate-x-1/2 bg-[var(--pd-timeline-tick)] opacity-65"
              style={{ left: `${pct}%` }}
            />
          ))}

          {/* Overdue & Upcoming item dots + labels */}
          {model.entries.map((entry) => {
            const isSelected = selectedId === entry.id;
            const isOverdue = entry.side === 'overdue';
            const topPx = LANE_TOP_PX[entry.lane];

            return (
              <button
                key={entry.id}
                type="button"
                title={entry.tooltip}
                aria-label={entry.tooltip}
                onClick={() => onSelectObject(entry.id)}
                style={{
                  left: `${entry.percent}%`,
                  top: `${topPx}px`,
                }}
                className={`group absolute z-20 flex -translate-y-1/2 items-center gap-2 rounded-sm py-0.5 text-[12px] leading-tight transition focus:outline-none ${
                  isOverdue ? '-translate-x-full flex-row-reverse pr-0' : 'pl-0'
                }`}
              >
                {/* Dot (anchored cleanly on the timestamp coordinate) */}
                <span
                  className={`relative h-3 w-3 shrink-0 rounded-full transition-transform group-hover:scale-115 ${
                    isOverdue
                      ? '-mr-1.5 bg-[var(--pd-overdue-dot)]'
                      : entry.isSnoozed
                        ? '-ml-1.5 border-2 border-[var(--pd-accent)] bg-[var(--pd-timeline-future)]'
                        : '-ml-1.5 bg-[var(--pd-accent)]'
                  } ${
                    isSelected
                      ? 'ring-2 ring-[var(--pd-text)] ring-offset-2 ring-offset-[var(--pd-timeline-past)]'
                      : ''
                  }`}
                />

                {/* Label (left of dot for overdue, right of dot for upcoming) */}
                {entry.showLabel && (
                  <span
                    className={`max-w-[220px] truncate transition-colors ${
                      isSelected
                        ? 'font-semibold text-[var(--pd-text)]'
                        : 'font-normal text-[var(--pd-text)] opacity-90 group-hover:opacity-100'
                    }`}
                  >
                    {entry.title}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Unobtrusive Minimise button in top-right corner */}
        <button
          type="button"
          onClick={onToggleMinimized}
          title="Minimise timeline"
          aria-label="Minimise timeline"
          className="absolute right-2 top-2 z-30 flex h-6 w-6 items-center justify-center rounded-md text-[var(--pd-text-muted)] opacity-75 transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)] hover:opacity-100"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom Time Ruler Strip (08:00 … 18:00 + centered live Now pill) */}
      <div className="relative h-7 border-t border-[var(--pd-border)] bg-[var(--pd-timeline-past)] px-6">
        <div
          className="pointer-events-none absolute inset-y-0 right-0 bg-[var(--pd-timeline-future)]"
          style={{ left: `calc(1.5rem + (100% - 3rem) * ${model.nowPercent / 100})` }}
        />
        <div className="relative h-full w-full">
          {model.hours.map((h, i) => {
            const isFirst = i === 0;
            const isLast = i === model.hours.length - 1;
            const nearNow = Math.abs(h.percent - model.nowPercent) < 4.5;
            return (
              <span
                key={h.hour}
                style={{ left: `${h.percent}%` }}
                className={`font-mono-num pointer-events-none absolute top-1/2 -translate-y-1/2 text-[11px] text-[var(--pd-text-muted)] transition-opacity ${
                  isFirst
                    ? 'translate-x-0'
                    : isLast
                      ? '-translate-x-full'
                      : '-translate-x-1/2'
                } ${nearNow ? 'opacity-20' : 'opacity-90'}`}
              >
                {h.label}
              </span>
            );
          })}

          {/* High-contrast Now Time Pill */}
          <span
            style={{ left: `${model.nowPercent}%` }}
            className="font-mono-num pointer-events-none absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-[4px] bg-[var(--pd-timeline-now)] px-2 py-0.5 text-[11px] font-bold leading-none text-[var(--pd-timeline-now-fg)] shadow-xs"
          >
            {model.nowLabel}
          </span>
        </div>
      </div>
    </section>
  );
}
