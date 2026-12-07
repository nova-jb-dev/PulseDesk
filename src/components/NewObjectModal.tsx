import { useEffect, useMemo, useRef, useState } from 'react';
import { AlarmClock, Palette, Plus, X } from 'lucide-react';
import {
  COLOR_SWATCHES,
  OBJECT_TYPES,
  resolveObjectColor,
  TIMER_PRESETS,
  type CreateObjectInput,
  type ObjectStatus,
  type TimerPresetKey,
} from '../types';
import {
  addMinutesIso,
  formatClockTime,
  toLocalDateTimeInputValue,
} from '../utils/time';

interface NewObjectModalProps {
  open: boolean;
  knownTypes: string[];
  knownClients: string[];
  typeColors: Record<string, string>;
  onClose: () => void;
  onCreate: (input: CreateObjectInput) => Promise<void>;
}

export function NewObjectModal({
  open,
  knownTypes,
  knownClients,
  typeColors,
  onClose,
  onCreate,
}: NewObjectModalProps) {
  const [selectedTypeOption, setSelectedTypeOption] = useState<string>('Ticket');
  const [customTypeName, setCustomTypeName] = useState('');
  const [customColor, setCustomColor] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ObjectStatus>('Active');
  const [presetKey, setPresetKey] = useState<TimerPresetKey>('1h');
  const [customDateTime, setCustomDateTime] = useState(() =>
    toLocalDateTimeInputValue(null)
  );
  const [submitting, setSubmitting] = useState(false);

  const titleRef = useRef<HTMLInputElement>(null);
  const customTypeRef = useRef<HTMLInputElement>(null);

  const allTypeButtons = useMemo(() => {
    const merged = new Set<string>([...OBJECT_TYPES, ...knownTypes]);
    return Array.from(merged);
  }, [knownTypes]);

  useEffect(() => {
    if (!open) return;
    setSelectedTypeOption('Ticket');
    setCustomTypeName('');
    setCustomColor(null);
    setTitle('');
    setClient('');
    setDescription('');
    setStatus('Active');
    setPresetKey('1h');
    setCustomDateTime(toLocalDateTimeInputValue(null));
    setSubmitting(false);

    const timer = setTimeout(() => {
      titleRef.current?.focus();
    }, 10);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const effectiveType =
    selectedTypeOption === '__custom__'
      ? customTypeName.trim() || 'Custom'
      : selectedTypeOption;

  const typeDefaultColor = resolveObjectColor(effectiveType, null, typeColors);
  const previewColor = customColor ?? typeDefaultColor;

  const computedDueIso = useMemo(() => {
    if (presetKey === 'none') return null;
    if (presetKey === 'custom') {
      const parsed = new Date(customDateTime);
      return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }
    const preset = TIMER_PRESETS.find((p) => p.key === presetKey);
    return preset?.minutes ? addMinutesIso(preset.minutes) : null;
  }, [presetKey, customDateTime]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    if (selectedTypeOption === '__custom__' && !customTypeName.trim()) {
      customTypeRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        type: effectiveType,
        title: title.trim(),
        client: client.trim(),
        description: description.trim(),
        status,
        customColor,
        nextActionDue: computedDueIso,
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
        aria-labelledby="new-object-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-3xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-6 shadow-[var(--pd-shadow-float)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--pd-border)] pb-4">
          <div className="flex items-center gap-2.5">
            <h2
              id="new-object-title"
              className="font-heading text-base font-bold text-[var(--pd-text)]"
            >
              Track New Work Object
            </h2>
            <kbd className="font-mono-num rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--pd-text-muted)]">
              N
            </kbd>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Object Type */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-[var(--pd-text-secondary)]">
              Object Type
            </label>
            <div className="flex flex-wrap gap-1.5">
              {allTypeButtons.map((t) => {
                const active = selectedTypeOption === t;
                const tColor = resolveObjectColor(t, null, typeColors);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTypeOption(t)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--pd-accent)] bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
                        : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-border-strong)] hover:text-[var(--pd-text)]'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: tColor }}
                      className="h-2 w-2 rounded-full"
                    />
                    {t}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setSelectedTypeOption('__custom__');
                  setTimeout(() => customTypeRef.current?.focus(), 10);
                }}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  selectedTypeOption === '__custom__'
                    ? 'border-[var(--pd-accent)] bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
                    : 'border-dashed border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-accent-border)]'
                }`}
              >
                + Custom
              </button>
            </div>

            {selectedTypeOption === '__custom__' && (
              <input
                ref={customTypeRef}
                type="text"
                required
                value={customTypeName}
                onChange={(e) => setCustomTypeName(e.target.value)}
                placeholder="Enter custom object type (e.g. Incident, Onboarding, Change)"
                className="mt-2.5 w-full rounded-2xl border border-[var(--pd-accent-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2 text-xs text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
              />
            )}
          </div>

          {/* Object Colour */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pd-text-secondary)]">
                <Palette className="h-3.5 w-3.5 text-[var(--pd-accent)]" />
                Object Colour
              </label>
              <span className="font-mono-num text-[11px] text-[var(--pd-text-muted)]">
                {customColor ? `Custom (${customColor})` : `Using ${effectiveType} colour`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCustomColor(null)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  customColor === null
                    ? 'border-[var(--pd-accent)] bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
                    : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-border-strong)]'
                }`}
              >
                <span
                  style={{ backgroundColor: typeDefaultColor }}
                  className="h-2.5 w-2.5 rounded-full"
                />
                Type Default
              </button>

              {COLOR_SWATCHES.map((swatch) => {
                const selected = customColor?.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.name}
                    onClick={() => setCustomColor(swatch.hex)}
                    style={{ backgroundColor: swatch.hex }}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      selected
                        ? 'scale-110 border-white ring-2 ring-[var(--pd-accent)]'
                        : 'border-black/15 opacity-85 hover:scale-105 hover:opacity-100'
                    }`}
                  />
                );
              })}

              <label
                title="Pick custom hex colour"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--pd-text-secondary)] hover:border-[var(--pd-border-strong)]"
              >
                <input
                  type="color"
                  value={previewColor}
                  onChange={(e) => setCustomColor(e.target.value)}
                  className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                />
                Picker
              </label>
            </div>
          </div>

          {/* Reference / Title */}
          <div>
            <label
              htmlFor="new-object-ref"
              className="mb-1.5 block text-xs font-semibold text-[var(--pd-text-secondary)]"
            >
              Reference / Title *
            </label>
            <input
              id="new-object-ref"
              ref={titleRef}
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Ticket #223604 — SharePoint permissions audit for HR"
              className="w-full rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
            />
          </div>

          {/* Client */}
          <div>
            <label
              htmlFor="new-object-client"
              className="mb-1.5 block text-xs font-semibold text-[var(--pd-text-secondary)]"
            >
              Client
            </label>
            <input
              id="new-object-client"
              type="text"
              list="new-object-client-list"
              value={client}
              onChange={(e) => setClient(e.target.value)}
              placeholder="e.g. Pride Mobility"
              className="w-full rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
            />
            <datalist id="new-object-client-list">
              {knownClients.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          {/* Brief Description */}
          <div>
            <label
              htmlFor="new-object-desc"
              className="mb-1.5 block text-xs font-semibold text-[var(--pd-text-secondary)]"
            >
              Brief Description
            </label>
            <textarea
              id="new-object-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context, customer contact, or blocker summary..."
              className="w-full rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
            />
          </div>

          {/* First Follow-Up Due */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pd-text-secondary)]">
                <AlarmClock className="h-3.5 w-3.5 text-[var(--pd-accent)]" />
                First Follow-Up Due
              </label>
              <span className="font-mono-num rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {computedDueIso
                  ? `Due at ${formatClockTime(computedDueIso)}`
                  : 'Watchdog timer only'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TIMER_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => setPresetKey(preset.key)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    presetKey === preset.key
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-border-strong)]'
                  }`}
                >
                  {preset.shortLabel}
                </button>
              ))}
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
                Initial status:
              </span>
              <div className="inline-flex rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-0.5">
                {(['Active', 'Waiting'] as ObjectStatus[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      status === s
                        ? 'bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
                        : 'text-[var(--pd-text-secondary)] hover:text-[var(--pd-text)]'
                    }`}
                  >
                    {s}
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
                disabled={submitting || !title.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--pd-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {submitting ? 'Creating...' : 'Create Object'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
