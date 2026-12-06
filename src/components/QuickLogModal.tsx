import { useEffect, useMemo, useRef, useState } from 'react';
import { AlarmClock, X } from 'lucide-react';
import {
  ACTION_TYPES,
  TIMER_PRESETS,
  type ActionType,
  type ObjectStatus,
  type TimerPresetKey,
  type WorkObject,
} from '../types';
import {
  addMinutesIso,
  formatClockTime,
  toLocalDateTimeInputValue,
} from '../utils/time';

interface QuickLogModalProps {
  object: WorkObject | null;
  onClose: () => void;
  onSubmit: (payload: {
    objectId: string;
    actionType: ActionType;
    summary: string;
    nextActionDue: string | null;
    newStatus: ObjectStatus;
  }) => Promise<void>;
}

export function QuickLogModal({ object, onClose, onSubmit }: QuickLogModalProps) {
  const [actionType, setActionType] = useState<ActionType>('Worked On');
  const [summary, setSummary] = useState('');
  const [presetKey, setPresetKey] = useState<TimerPresetKey>('1h');
  const [customDateTime, setCustomDateTime] = useState(() =>
    toLocalDateTimeInputValue(null)
  );
  const [newStatus, setNewStatus] = useState<ObjectStatus>('Active');
  const [submitting, setSubmitting] = useState(false);

  const summaryRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!object) return;
    setActionType('Worked On');
    setSummary('');
    setPresetKey('1h');
    setCustomDateTime(toLocalDateTimeInputValue(object.nextActionDue));
    setNewStatus(object.status === 'Snoozed' ? 'Active' : object.status);
    setSubmitting(false);

    const timer = setTimeout(() => {
      summaryRef.current?.focus();
    }, 10);
    return () => clearTimeout(timer);
  }, [object]);

  useEffect(() => {
    if (!object) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [object, onClose]);

  const computedDueIso = useMemo(() => {
    if (presetKey === 'none') return null;
    if (presetKey === 'custom') {
      const parsed = new Date(customDateTime);
      return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }
    const preset = TIMER_PRESETS.find((p) => p.key === presetKey);
    return preset?.minutes ? addMinutesIso(preset.minutes) : null;
  }, [presetKey, customDateTime]);

  if (!object) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        objectId: object.id,
        actionType,
        summary: summary.trim() || actionType,
        nextActionDue: newStatus === 'Closed' ? null : computedDueIso,
        newStatus,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-log-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-3xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-6 shadow-[var(--pd-shadow-float)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--pd-border)] pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--pd-accent)]">
                Quick Action Log
              </span>
              <span className="rounded-full bg-[var(--pd-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--pd-accent)]">
                {object.type}
              </span>
            </div>
            <h2
              id="quick-log-title"
              className="font-heading mt-1.5 truncate text-base font-bold text-[var(--pd-text)]"
            >
              {object.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Action Type Pills */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-[var(--pd-text-secondary)]">
              Action Type
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ACTION_TYPES.map((type) => {
                const active = actionType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setActionType(type)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--pd-accent)] bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
                        : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-border-strong)] hover:text-[var(--pd-text)]'
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Summary / Notes */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="quick-log-summary"
                className="text-xs font-semibold text-[var(--pd-text-secondary)]"
              >
                Summary / Notes
              </label>
              <span className="font-mono-num rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-0.5 text-[11px] text-[var(--pd-text-muted)]">
                Ctrl+Enter to save
              </span>
            </div>
            <textarea
              id="quick-log-summary"
              ref={summaryRef}
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder="What happened? e.g. Left voicemail and sent troubleshooting steps..."
              className="w-full rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
            />
          </div>

          {/* Next Action Due Presets */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pd-text-secondary)]">
                <AlarmClock className="h-3.5 w-3.5 text-[var(--pd-accent)]" />
                Next Action Due
              </label>
              <span className="font-mono-num rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {computedDueIso
                  ? `Sets timer for ${formatClockTime(computedDueIso)}`
                  : 'Clears follow-up timer'}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TIMER_PRESETS.map((preset) => {
                const active = presetKey === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setPresetKey(preset.key)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-border-strong)]'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setPresetKey('custom')}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  presetKey === 'custom'
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-border-strong)]'
                }`}
              >
                Custom
              </button>

              <button
                type="button"
                onClick={() => setPresetKey('none')}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  presetKey === 'none'
                    ? 'border-[var(--pd-border-strong)] bg-[var(--pd-surface-hover)] text-[var(--pd-text)]'
                    : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-muted)] hover:border-[var(--pd-border-strong)]'
                }`}
              >
                No timer
              </button>
            </div>

            {presetKey === 'custom' && (
              <input
                type="datetime-local"
                value={customDateTime}
                onChange={(e) => setCustomDateTime(e.target.value)}
                className="mt-2.5 w-full rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3 py-2 text-xs text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
              />
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--pd-border)] pt-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--pd-text-muted)]">
                Status after log:
              </span>
              <div className="inline-flex rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-0.5">
                {(['Active', 'Waiting', 'Closed'] as ObjectStatus[]).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setNewStatus(status)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      newStatus === status
                        ? 'bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
                        : 'text-[var(--pd-text-secondary)] hover:text-[var(--pd-text)]'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[var(--pd-border)] px-4 py-1.5 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-subtle)] hover:text-[var(--pd-text)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-full bg-[var(--pd-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)] disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save Action Log'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
