import {
  AlarmClock,
  Building2,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlusCircle,
} from 'lucide-react';
import {
  resolveObjectColor,
  type OverdueAlert,
  type WorkObject,
} from '../types';
import { formatDurationMs } from '../utils/time';
import { computeObjectUrgency } from '../utils/urgency';

interface ObjectCardProps {
  object: WorkObject;
  alert?: OverdueAlert;
  typeColors: Record<string, string>;
  defaultWatchdogMinutes: number;
  isSelected: boolean;
  nowMs: number;
  onSelect: (id: string) => void;
  onQuickLog: (id: string) => void;
  onSnooze: (id: string, minutes: number) => void;
  onCloseObject: (id: string) => void;
}

const STATUS_BADGES: Record<WorkObject['status'], string> = {
  Active:
    'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  Waiting:
    'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  Snoozed:
    'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)]',
  Closed:
    'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-muted)]',
};

export function ObjectCard({
  object,
  alert,
  typeColors,
  defaultWatchdogMinutes,
  isSelected,
  nowMs,
  onSelect,
  onQuickLog,
  onSnooze,
  onCloseObject,
}: ObjectCardProps) {
  const accentColor = resolveObjectColor(
    object.type,
    object.customColor,
    typeColors
  );

  const {
    trafficLight,
    trafficLabel,
    isOverdue,
    hasDue,
    remainingMs,
    elapsedSinceActionMs,
    effectiveWatchdog,
    progressPercent,
  } = computeObjectUrgency(object, alert, defaultWatchdogMinutes, nowMs);

  const urgencyBadgeClass =
    trafficLight === 'red'
      ? 'border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400'
      : trafficLight === 'amber'
        ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : trafficLight === 'green'
          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
          : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-muted)]';

  const progressBarColor =
    trafficLight === 'red'
      ? 'bg-red-500'
      : trafficLight === 'amber'
        ? 'bg-amber-500'
        : trafficLight === 'green'
          ? 'bg-emerald-500'
          : 'bg-zinc-400 dark:bg-zinc-600';

  const timerTextClass =
    trafficLight === 'red'
      ? 'text-red-600 dark:text-red-400'
      : trafficLight === 'amber'
        ? 'text-amber-700 dark:text-amber-300'
        : trafficLight === 'green'
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-[var(--pd-text-secondary)]';

  const cardSurface = isSelected
    ? 'border-[var(--pd-accent)] ring-1 ring-[var(--pd-accent-border)]'
    : isOverdue
      ? 'border-red-500/45'
      : 'border-[var(--pd-border)] hover:border-[var(--pd-border-strong)]';

  return (
    <article
      onClick={() => onSelect(object.id)}
      className={`group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border bg-[var(--pd-surface)] shadow-[var(--pd-shadow-card)] transition ${cardSurface}`}
    >
      {/* 3px Colored Top Accent Strip */}
      <div
        style={{ backgroundColor: accentColor }}
        className="h-[3px] w-full shrink-0"
      />

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          {/* Top Badge Row */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                style={{
                  backgroundColor: `${accentColor}1A`,
                  borderColor: `${accentColor}4D`,
                  color: accentColor,
                }}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
              >
                <span
                  style={{ backgroundColor: accentColor }}
                  className="h-1.5 w-1.5 rounded-full"
                />
                {object.type}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGES[object.status]}`}
              >
                {object.status}
              </span>
              {object.client && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--pd-text-secondary)]">
                  <Building2 className="h-3 w-3 text-[var(--pd-text-muted)]" />
                  {object.client}
                </span>
              )}
            </div>

            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${urgencyBadgeClass}`}
            >
              {trafficLabel}
            </span>
          </div>

          <h3 className="font-heading mt-3 text-[15px] font-bold leading-snug text-[var(--pd-text)]">
            {object.title}
          </h3>

          {object.description && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--pd-text-secondary)]">
              {object.description}
            </p>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {/* Horizontal Countdown Progress Bar + Timer Readout */}
          <div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--pd-border)]">
              <div
                style={{ width: `${progressPercent}%` }}
                className={`h-full rounded-full transition-all duration-300 ${progressBarColor}`}
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              {object.status === 'Closed' ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--pd-text-muted)]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Closed
                </span>
              ) : hasDue ? (
                <span
                  className={`font-mono-num inline-flex items-center gap-1.5 font-semibold ${timerTextClass}`}
                >
                  {object.status === 'Snoozed' ? (
                    <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlarmClock className="h-3.5 w-3.5 shrink-0" />
                  )}
                  {remainingMs <= 0 ? (
                    <span>Due {formatDurationMs(Math.abs(remainingMs))} ago</span>
                  ) : (
                    <span>
                      {object.status === 'Snoozed' ? 'Snoozed ' : 'Due in '}
                      {formatDurationMs(remainingMs)}
                    </span>
                  )}
                </span>
              ) : (
                <span
                  className={`font-mono-num inline-flex items-center gap-1.5 font-semibold ${timerTextClass}`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  {effectiveWatchdog > 0
                    ? `Watchdog (${effectiveWatchdog}m)`
                    : 'No timer'}
                </span>
              )}

              <span className="font-mono-num text-[11px] text-[var(--pd-text-muted)]">
                Updated {formatDurationMs(elapsedSinceActionMs)} ago
              </span>
            </div>
          </div>

          {/* Rounded Pill Action Footer */}
          {object.status !== 'Closed' && (
            <div
              className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--pd-border)] pt-3"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => onQuickLog(object.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--pd-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Log Action
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSnooze(object.id, 15)}
                  title="Snooze 15 minutes"
                  className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]"
                >
                  +15m
                </button>
                <button
                  type="button"
                  onClick={() => onSnooze(object.id, 60)}
                  title="Snooze 1 hour"
                  className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]"
                >
                  +1h
                </button>
                <button
                  type="button"
                  onClick={() => onCloseObject(object.id)}
                  title="Close object"
                  className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
