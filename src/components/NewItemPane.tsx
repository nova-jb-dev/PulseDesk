import { useEffect, useMemo, useRef, useState } from 'react';
import {
  OBJECT_TYPES,
  TIMER_PRESETS,
  resolveObjectColor,
  type CreateObjectInput,
  type TimerPresetKey,
} from '../types';
import { formatReminderPreview } from '../utils/grouping';
import { addMinutesIso, toLocalDateTimeInputValue } from '../utils/time';

interface NewItemPaneProps {
  knownTypes: string[];
  knownClients: string[];
  typeColors: Record<string, string>;
  nowMs: number;
  onCancel: () => void;
  onCreate: (input: CreateObjectInput) => Promise<void>;
}

export function NewItemPane({
  knownTypes,
  knownClients,
  typeColors,
  nowMs,
  onCancel,
  onCreate,
}: NewItemPaneProps) {
  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');
  const [selectedType, setSelectedType] = useState<string>('Ticket');
  const [notes, setNotes] = useState('');
  const [timerPreset, setTimerPreset] = useState<TimerPresetKey>('1h');
  const [customDateTime, setCustomDateTime] = useState(() =>
    toLocalDateTimeInputValue(null)
  );
  const [submitting, setSubmitting] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);

  const allTypes = useMemo(() => {
    return Array.from(new Set<string>([...OBJECT_TYPES, ...knownTypes]));
  }, [knownTypes]);

  useEffect(() => {
    titleInputRef.current?.focus();
  }, []);

  const computedDueIso = useMemo(() => {
    if (timerPreset === 'none') return null;
    if (timerPreset === 'custom') {
      const parsed = new Date(customDateTime);
      return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }
    const preset = TIMER_PRESETS.find((p) => p.key === timerPreset);
    return preset?.minutes ? addMinutesIso(preset.minutes, new Date(nowMs)) : null;
  }, [timerPreset, customDateTime, nowMs]);

  const reminderPreview = formatReminderPreview(computedDueIso, nowMs);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      const nextActionDue =
        timerPreset === 'none'
          ? null
          : timerPreset === 'custom'
            ? (() => {
                const d = new Date(customDateTime);
                return Number.isNaN(d.getTime()) ? null : d.toISOString();
              })()
            : (() => {
                const preset = TIMER_PRESETS.find((p) => p.key === timerPreset);
                return preset?.minutes ? addMinutesIso(preset.minutes) : null;
              })();

      await onCreate({
        type: selectedType,
        title: title.trim(),
        client: client.trim(),
        description: notes.trim(),
        status: 'Active',
        nextActionDue,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5 pb-8">
      <h2 className="font-heading text-[18px] font-semibold text-[var(--pd-text)]">
        New item
      </h2>

      {/* What needs doing? */}
      <div>
        <label
          htmlFor="new-item-title"
          className="mb-1.5 block text-[13px] font-semibold text-[var(--pd-text)]"
        >
          What needs doing?
        </label>
        <input
          id="new-item-title"
          ref={titleInputRef}
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ring Dana about the porting date"
          className="w-full rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3 py-2 text-[13.5px] text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
        />
      </div>

      {/* Client */}
      <div>
        <label
          htmlFor="new-item-client"
          className="mb-1.5 block text-[13px] font-semibold text-[var(--pd-text)]"
        >
          Client
        </label>
        <input
          id="new-item-client"
          type="text"
          list="new-item-client-suggestions"
          value={client}
          onChange={(e) => setClient(e.target.value)}
          placeholder="Leave empty for internal work"
          className="w-full rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3 py-2 text-[13.5px] text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
        />
        <datalist id="new-item-client-suggestions">
          {knownClients.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>

      {/* Type inline pills */}
      <div>
        <div className="mb-1.5 text-[13px] font-semibold text-[var(--pd-text)]">
          Type
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {allTypes.map((typeName) => {
            const active = selectedType === typeName;
            const dotColor = resolveObjectColor(typeName, null, typeColors);
            return (
              <button
                key={typeName}
                type="button"
                onClick={() => setSelectedType(typeName)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] transition ${
                  active
                    ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                    : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                }`}
              >
                <span
                  style={{ backgroundColor: dotColor }}
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                />
                <span>{typeName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Notes */}
      <div>
        <label
          htmlFor="new-item-notes"
          className="mb-1.5 block text-[13px] font-semibold text-[var(--pd-text)]"
        >
          Notes
        </label>
        <textarea
          id="new-item-notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSubmit();
            }
          }}
          placeholder="Contact, reference number, anything you'll need later"
          className="w-full resize-y rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3 py-2 text-[13.5px] leading-relaxed text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
        />
      </div>

      {/* First follow-up in */}
      <div>
        <div className="mb-1.5 text-[13px] font-semibold text-[var(--pd-text)]">
          First follow-up in
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {TIMER_PRESETS.map((preset) => {
            const active = timerPreset === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => setTimerPreset(preset.key)}
                className={`rounded-md px-2.5 py-1 text-[13px] transition ${
                  active
                    ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                    : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setTimerPreset('custom');
              setCustomDateTime(toLocalDateTimeInputValue(null));
            }}
            className={`rounded-md px-2.5 py-1 text-[13px] transition ${
              timerPreset === 'custom'
                ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
            }`}
          >
            Set time
          </button>
          <button
            type="button"
            onClick={() => setTimerPreset('none')}
            className={`rounded-md px-2.5 py-1 text-[13px] transition ${
              timerPreset === 'none'
                ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
            }`}
          >
            None
          </button>
        </div>

        {timerPreset === 'custom' && (
          <input
            type="datetime-local"
            value={customDateTime}
            onChange={(e) => setCustomDateTime(e.target.value)}
            className="font-mono-num mt-2.5 w-full rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3 py-1.5 text-[12.5px] text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
          />
        )}

        <p className="font-mono-num mt-2 text-[12.5px] text-[var(--pd-text-muted)]">
          {reminderPreview}
        </p>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md px-3.5 py-2 text-[13px] font-medium text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting || !title.trim()}
          className="rounded-md bg-[var(--pd-accent)] px-4 py-2 text-[13px] font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)] disabled:opacity-50"
        >
          {submitting ? 'Adding...' : 'Add item'}
        </button>
      </div>
    </form>
  );
}
