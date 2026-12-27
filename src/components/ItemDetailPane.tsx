import { useEffect, useMemo, useState, type RefObject } from 'react';
import {
  ACTION_TYPES,
  OBJECT_STATUSES,
  OBJECT_TYPES,
  TIMER_PRESETS,
  resolveObjectColor,
  type ActionLog,
  type ActionType,
  type CreateActionLogInput,
  type ObjectStatus,
  type OverdueAlert,
  type TimerPresetKey,
  type UpdateObjectInput,
  type WorkObject,
} from '../types';
import {
  formatCalmTiming,
  formatObjectSubtitle,
  formatReminderPreview,
} from '../utils/grouping';
import {
  addMinutesIso,
  formatActionLogForCopy,
  formatActionTrailForCopy,
  formatTimestampLabel,
  toLocalDateTimeInputValue,
} from '../utils/time';

async function copyTextToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }
}

interface ItemDetailPaneProps {
  object: WorkObject;
  logs: ActionLog[];
  alert?: OverdueAlert;
  knownTypes: string[];
  knownClients: string[];
  typeColors: Record<string, string>;
  defaultWatchdogMinutes: number;
  nowMs: number;
  logInputRef?: RefObject<HTMLTextAreaElement | null>;
  onAddActionLog: (input: CreateActionLogInput) => Promise<void>;
  onUpdate: (input: UpdateObjectInput) => Promise<void>;
  onSnooze: (id: string, minutes: number) => Promise<void>;
  onCloseObject: (id: string) => Promise<void>;
  onReopenObject: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function ItemDetailPane({
  object,
  logs,
  alert,
  knownTypes,
  knownClients,
  typeColors,
  defaultWatchdogMinutes,
  nowMs,
  logInputRef,
  onAddActionLog,
  onUpdate,
  onSnooze,
  onCloseObject,
  onReopenObject,
  onDelete,
}: ItemDetailPaneProps) {
  // Inline quick-log state
  const [summary, setSummary] = useState('');
  const [actionType, setActionType] = useState<ActionType>(ACTION_TYPES[0]);
  const [timerPreset, setTimerPreset] = useState<TimerPresetKey>('1h');
  const [customDateTime, setCustomDateTime] = useState(() =>
    toLocalDateTimeInputValue(null)
  );
  const [waitingOnOthers, setWaitingOnOthers] = useState(
    object.status === 'Waiting'
  );
  const [submittingLog, setSubmittingLog] = useState(false);

  // Inline edit state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(object.title);
  const [editClient, setEditClient] = useState(object.client);
  const [editType, setEditType] = useState(object.type);
  const [editNotes, setEditNotes] = useState(object.description);
  const [editStatus, setEditStatus] = useState<ObjectStatus>(object.status);
  const [editWatchdog, setEditWatchdog] = useState(
    object.watchdogMinutes !== null ? String(object.watchdogMinutes) : ''
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Copy feedback
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const allTypes = useMemo(() => {
    return Array.from(new Set<string>([...OBJECT_TYPES, ...knownTypes, object.type]));
  }, [knownTypes, object.type]);

  // Reset form fields when switching selected item
  useEffect(() => {
    setEditing(false);
    setConfirmDelete(false);
    setCopiedLogId(null);
    setCopiedAll(false);
    setSummary('');
    setActionType(ACTION_TYPES[0]);
    setTimerPreset('1h');
    setCustomDateTime(toLocalDateTimeInputValue(null));
    setWaitingOnOthers(object.status === 'Waiting');

    setEditTitle(object.title);
    setEditClient(object.client);
    setEditType(object.type);
    setEditNotes(object.description);
    setEditStatus(object.status);
    setEditWatchdog(
      object.watchdogMinutes !== null ? String(object.watchdogMinutes) : ''
    );
  }, [object.id]);

  // Sync edit form values if item is updated externally while not editing
  useEffect(() => {
    if (editing) return;
    setEditTitle(object.title);
    setEditClient(object.client);
    setEditType(object.type);
    setEditNotes(object.description);
    setEditStatus(object.status);
    setEditWatchdog(
      object.watchdogMinutes !== null ? String(object.watchdogMinutes) : ''
    );
  }, [object, editing]);

  const typeColor = resolveObjectColor(object.type, null, typeColors);
  const timing = formatCalmTiming(object, alert, nowMs);
  const subtitle = formatObjectSubtitle(object);

  const computedNextDueIso = useMemo(() => {
    if (timerPreset === 'none') return null;
    if (timerPreset === 'custom') {
      const parsed = new Date(customDateTime);
      return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
    }
    const preset = TIMER_PRESETS.find((p) => p.key === timerPreset);
    return preset?.minutes ? addMinutesIso(preset.minutes, new Date(nowMs)) : null;
  }, [timerPreset, customDateTime, nowMs]);

  const reminderPreview = formatReminderPreview(computedNextDueIso, nowMs);

  const handleLogSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submittingLog) return;
    setSubmittingLog(true);
    try {
      const nextDue =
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

      await onAddActionLog({
        objectId: object.id,
        actionType,
        summary: summary.trim(),
        nextActionDue: nextDue,
        newStatus: waitingOnOthers ? 'Waiting' : 'Active',
      });
      setSummary('');
    } finally {
      setSubmittingLog(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim() || savingEdit) return;
    setSavingEdit(true);
    try {
      const parsedWatchdog =
        editWatchdog.trim() === ''
          ? null
          : Math.max(0, Math.floor(Number(editWatchdog)));

      await onUpdate({
        id: object.id,
        title: editTitle.trim(),
        client: editClient.trim(),
        type: editType,
        description: editNotes.trim(),
        status: editStatus,
        watchdogMinutes:
          parsedWatchdog !== null && Number.isNaN(parsedWatchdog)
            ? null
            : parsedWatchdog,
      });
      setEditing(false);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCopyLog = async (log: ActionLog) => {
    await copyTextToClipboard(formatActionLogForCopy(object.title, log));
    setCopiedLogId(log.id);
    setTimeout(() => {
      setCopiedLogId((cur) => (cur === log.id ? null : cur));
    }, 1500);
  };

  const handleCopyAll = async () => {
    await copyTextToClipboard(formatActionTrailForCopy(object, logs));
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1500);
  };

  return (
    <div className="flex flex-col gap-5 pb-8">
      {/* Header: Title + Edit / Close item */}
      <div>
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-heading text-[18px] font-semibold leading-snug text-[var(--pd-text)]">
            {object.title}
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing((v) => !v);
                setConfirmDelete(false);
              }}
              className={`rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                editing
                  ? 'bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
                  : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
              }`}
            >
              {editing ? 'Cancel' : 'Edit'}
            </button>

            {object.status === 'Closed' ? (
              <button
                type="button"
                onClick={() => void onReopenObject(object.id)}
                className="rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3 py-1 text-[13px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
              >
                Reopen
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onCloseObject(object.id)}
                className="rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-3 py-1 text-[13px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
              >
                Close item
              </button>
            )}
          </div>
        </div>

        {/* Type square + Client/Status subtitle */}
        <div className="mt-1.5 flex items-center gap-2 text-[13px] text-[var(--pd-text-secondary)]">
          <span
            style={{ backgroundColor: typeColor }}
            className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
            aria-hidden="true"
          />
          <span>{subtitle}</span>
        </div>

        {/* Notes / Description (when not editing) */}
        {!editing && object.description && (
          <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[var(--pd-text)]/90">
            {object.description}
          </p>
        )}
      </div>

      {/* Inline Edit Form */}
      {editing && (
        <form
          onSubmit={handleSaveEdit}
          className="space-y-4 rounded-xl border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] p-4"
        >
          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--pd-text)]">
              What needs doing?
            </label>
            <input
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] px-3 py-2 text-[13.5px] text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--pd-text)]">
              Client
            </label>
            <input
              type="text"
              list="detail-client-suggestions"
              value={editClient}
              onChange={(e) => setEditClient(e.target.value)}
              placeholder="Leave empty for internal work"
              className="w-full rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] px-3 py-2 text-[13.5px] text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
            />
            <datalist id="detail-client-suggestions">
              {knownClients.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--pd-text)]">
              Type
            </label>
            <div className="flex flex-wrap gap-1.5">
              {allTypes.map((typeName) => {
                const selected = editType === typeName;
                const dotColor = resolveObjectColor(typeName, null, typeColors);
                return (
                  <button
                    key={typeName}
                    type="button"
                    onClick={() => setEditType(typeName)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] transition ${
                      selected
                        ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                        : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: dotColor }}
                      className="h-2 w-2 rounded-full"
                    />
                    {typeName}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--pd-text)]">
              Notes
            </label>
            <textarea
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Contact, reference number, anything you'll need later"
              className="w-full resize-y rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] px-3 py-2 text-[13px] leading-relaxed text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--pd-text)]">
                Status
              </label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as ObjectStatus)}
                className="w-full rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] px-3 py-1.5 text-[13px] text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
              >
                {OBJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-[var(--pd-text)]">
                Quiet reminder (min)
              </label>
              <input
                type="number"
                min={0}
                value={editWatchdog}
                onChange={(e) => setEditWatchdog(e.target.value)}
                placeholder={`Default (${defaultWatchdogMinutes})`}
                className="w-full rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] px-3 py-1.5 text-[13px] text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--pd-border)] pt-3">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-red-500 transition hover:bg-red-500/10"
              >
                Delete item
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onDelete(object.id)}
                className="rounded-md bg-red-600 px-3 py-1.5 text-[12.5px] font-semibold text-white transition hover:bg-red-500"
              >
                Confirm delete
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setConfirmDelete(false);
                }}
                className="rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit || !editTitle.trim()}
                className="rounded-md bg-[var(--pd-accent)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)] disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Due Status & Snooze Strip */}
      {!editing && object.status !== 'Closed' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pd-border)] pt-4">
          <span
            className={`font-mono-num text-[13.5px] font-semibold ${
              timing.isOverdue
                ? 'text-[var(--pd-overdue)]'
                : 'text-[var(--pd-text)]'
            }`}
          >
            {timing.detailSummary}
          </span>

          <div className="flex items-center gap-1.5">
            <span className="mr-0.5 text-[12.5px] text-[var(--pd-text-muted)]">
              Snooze
            </span>
            <button
              type="button"
              onClick={() => void onSnooze(object.id, 15)}
              className="rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
            >
              15 min
            </button>
            <button
              type="button"
              onClick={() => void onSnooze(object.id, 60)}
              className="rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
            >
              1 hour
            </button>
          </div>
        </div>
      )}

      {/* Inline Quick-Log Card (matching Today, light theme@2x.png) */}
      {!editing && object.status !== 'Closed' && (
        <form
          onSubmit={handleLogSubmit}
          className="rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface)] p-4 shadow-[var(--pd-shadow-card)]"
        >
          <label
            htmlFor="inline-log-summary"
            className="mb-2 block text-[13px] font-semibold text-[var(--pd-text)]"
          >
            What happened?
          </label>
          <textarea
            id="inline-log-summary"
            ref={logInputRef}
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleLogSubmit();
              }
            }}
            placeholder="Left a voicemail, sent the reset steps"
            className="w-full resize-y rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] px-3 py-2 text-[13px] leading-relaxed text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
          />

          {/* Action Type Pills */}
          <div className="mt-3 flex flex-wrap items-center gap-1">
            {ACTION_TYPES.map((type) => {
              const active = actionType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setActionType(type)}
                  className={`rounded-md px-2.5 py-1 text-[12.5px] transition ${
                    active
                      ? 'bg-[var(--pd-pill-active-bg)] font-semibold text-[var(--pd-pill-active-fg)]'
                      : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>

          {/* Follow-up Preset Row */}
          <div className="mt-4">
            <div className="mb-1.5 text-[12.5px] font-semibold text-[var(--pd-text)]">
              Follow up again in
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {TIMER_PRESETS.map((preset) => {
                const active = timerPreset === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setTimerPreset(preset.key)}
                    className={`rounded-md px-2.5 py-1 text-[12.5px] transition ${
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
                className={`rounded-md px-2.5 py-1 text-[12.5px] transition ${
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
                className={`rounded-md px-2.5 py-1 text-[12.5px] transition ${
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
                className="font-mono-num mt-2.5 w-full rounded-md border border-[var(--pd-border-strong)] bg-[var(--pd-surface-subtle)] px-3 py-1.5 text-[12.5px] text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
              />
            )}
          </div>

          {/* Waiting on someone else checkbox */}
          <label className="mt-3.5 inline-flex cursor-pointer items-center gap-2 text-[13px] text-[var(--pd-text)]">
            <input
              type="checkbox"
              checked={waitingOnOthers}
              onChange={(e) => setWaitingOnOthers(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--pd-border-strong)] accent-[var(--pd-accent)]"
            />
            <span>I&apos;m waiting on someone else</span>
          </label>

          {/* Footer: Reminder Preview + Log it */}
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="font-mono-num text-[12.5px] text-[var(--pd-text-muted)]">
              {reminderPreview}
            </span>
            <button
              type="submit"
              disabled={submittingLog}
              className="rounded-md bg-[var(--pd-accent)] px-4 py-1.5 text-[13px] font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)] disabled:opacity-50"
            >
              {submittingLog ? 'Logging...' : 'Log it'}
            </button>
          </div>
        </form>
      )}

      {/* History Section */}
      <section aria-label="History">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[13.5px] font-semibold text-[var(--pd-text)]">
            History
          </h3>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={() => void handleCopyAll()}
              className="rounded-md px-2 py-0.5 text-[12.5px] font-medium text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
            >
              {copiedAll ? 'Copied all' : 'Copy all'}
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <p className="py-3 text-[13px] text-[var(--pd-text-muted)]">
            No updates logged yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--pd-border)]">
            {logs.map((log) => (
              <article key={log.id} className="py-3 first:pt-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[13px]">
                    <span className="font-semibold text-[var(--pd-text)]">
                      {log.actionType}
                    </span>
                    <span className="font-mono-num text-[12px] text-[var(--pd-text-muted)]">
                      {formatTimestampLabel(log.timestamp)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyLog(log)}
                    className="rounded-md px-2 py-0.5 text-[12px] font-medium text-[var(--pd-text-muted)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
                  >
                    {copiedLogId === log.id ? 'Copied' : 'Copy'}
                  </button>
                </div>
                {log.summary && (
                  <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--pd-text-secondary)]">
                    {log.summary}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
