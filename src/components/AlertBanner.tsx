import { AlertTriangle, Clock, PlusCircle } from 'lucide-react';
import type { OverdueAlert } from '../types';
import { formatDurationMs } from '../utils/time';

interface AlertBannerProps {
  alerts: OverdueAlert[];
  nowMs: number;
  onSelectObject: (objectId: string) => void;
  onQuickLog: (objectId: string) => void;
  onSnooze: (objectId: string, minutes: number) => void;
  onCloseObject: (objectId: string) => void;
}

export function AlertBanner({
  alerts,
  nowMs,
  onSelectObject,
  onQuickLog,
  onSnooze,
  onCloseObject,
}: AlertBannerProps) {
  if (alerts.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Overdue alert queue"
      className="rounded-2xl border border-red-200 bg-red-50/90 p-3.5 shadow-[var(--pd-shadow-card)] dark:border-red-900/60 dark:bg-red-950/25"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
          </span>
          <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
          <h2 className="font-heading text-sm font-bold tracking-tight">
            {alerts.length} Overdue Follow-Up{alerts.length === 1 ? '' : 's'} Requiring Action
          </h2>
        </div>

        <span className="rounded-full border border-red-300 bg-white/80 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-red-600 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300">
          SLA BREACH ALERT
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
        {alerts.map((alert) => {
          const overdueSinceMs = Date.parse(alert.overdueSince);
          const dynamicElapsedMs = !Number.isNaN(overdueSinceMs)
            ? Math.max(0, nowMs - overdueSinceMs)
            : alert.elapsedMs;

          return (
            <div
              key={`${alert.objectId}-${alert.reason}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200/80 bg-[var(--pd-surface)] px-3.5 py-2.5 shadow-xs dark:border-red-900/50"
            >
              <button
                type="button"
                onClick={() => onSelectObject(alert.objectId)}
                className="min-w-0 flex-1 text-left transition hover:opacity-85"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-300">
                    {alert.type}
                  </span>
                  <span className="font-mono-num flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                    <Clock className="h-3 w-3 shrink-0" />
                    {alert.reason === 'due' ? 'Overdue ' : 'Idle '}
                    {formatDurationMs(dynamicElapsedMs)}
                  </span>
                </div>
                <p className="font-heading mt-1 truncate text-xs font-bold text-[var(--pd-text)]">
                  {alert.title}
                </p>
              </button>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onQuickLog(alert.objectId)}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--pd-accent)] px-3 py-1 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Log Action
                </button>
                <button
                  type="button"
                  onClick={() => onSnooze(alert.objectId, 15)}
                  className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]"
                >
                  +15m
                </button>
                <button
                  type="button"
                  onClick={() => onSnooze(alert.objectId, 60)}
                  className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]"
                >
                  +1h
                </button>
                <button
                  type="button"
                  onClick={() => onCloseObject(alert.objectId)}
                  title="Close object"
                  className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400"
                >
                  Close
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
