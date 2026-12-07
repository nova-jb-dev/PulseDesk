import { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  History,
  Palette,
  PlusCircle,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  COLOR_SWATCHES,
  OBJECT_STATUSES,
  OBJECT_TYPES,
  resolveObjectColor,
  type ActionLog,
  type ObjectStatus,
  type OverdueAlert,
  type UpdateObjectInput,
  type WorkObject,
} from '../types';
import {
  formatActionLogForCopy,
  formatActionTrailForCopy,
  formatClockTime,
  formatDurationMs,
  formatTimestampLabel,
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

interface ObjectDrawerProps {
  object: WorkObject | null;
  logs: ActionLog[];
  alert?: OverdueAlert;
  knownTypes: string[];
  knownClients: string[];
  typeColors: Record<string, string>;
  nowMs: number;
  defaultWatchdogMinutes: number;
  onClose: () => void;
  onQuickLog: (id: string) => void;
  onUpdate: (input: UpdateObjectInput) => Promise<void>;
  onSnooze: (id: string, minutes: number) => Promise<void>;
  onCloseObject: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function ObjectDrawer({
  object,
  logs,
  alert,
  knownTypes,
  knownClients,
  typeColors,
  nowMs,
  defaultWatchdogMinutes,
  onClose,
  onQuickLog,
  onUpdate,
  onSnooze,
  onCloseObject,
  onDelete,
}: ObjectDrawerProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');
  const [selectedTypeOption, setSelectedTypeOption] = useState('Ticket');
  const [customTypeName, setCustomTypeName] = useState('');
  const [customColor, setCustomColor] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ObjectStatus>('Active');
  const [watchdogInput, setWatchdogInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const allTypeButtons = useMemo(() => {
    const merged = new Set<string>([...OBJECT_TYPES, ...knownTypes]);
    return Array.from(merged);
  }, [knownTypes]);

  useEffect(() => {
    if (!object) return;
    setEditing(false);
    setConfirmDelete(false);
    setCopiedLogId(null);
    setCopiedAll(false);
    setTitle(object.title);
    setClient(object.client);
    if (allTypeButtons.includes(object.type)) {
      setSelectedTypeOption(object.type);
      setCustomTypeName('');
    } else {
      setSelectedTypeOption('__custom__');
      setCustomTypeName(object.type);
    }
    setCustomColor(object.customColor);
    setDescription(object.description);
    setStatus(object.status);
    setWatchdogInput(
      object.watchdogMinutes !== null ? String(object.watchdogMinutes) : ''
    );
  }, [object, allTypeButtons]);

  if (!object) return null;

  const accentColor = resolveObjectColor(
    object.type,
    object.customColor,
    typeColors
  );
  const effectiveEditType =
    selectedTypeOption === '__custom__'
      ? customTypeName.trim() || object.type
      : selectedTypeOption;
  const editTypeDefaultColor = resolveObjectColor(
    effectiveEditType,
    null,
    typeColors
  );

  const lastActionMs = Date.parse(object.lastActionAt);
  const elapsedMs = !Number.isNaN(lastActionMs)
    ? Math.max(0, nowMs - lastActionMs)
    : 0;

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const parsedWatchdog =
      watchdogInput.trim() === ''
        ? null
        : Math.max(0, Math.floor(Number(watchdogInput)));

    await onUpdate({
      id: object.id,
      title: title.trim(),
      client: client.trim(),
      type: effectiveEditType,
      description: description.trim(),
      status,
      customColor,
      watchdogMinutes:
        parsedWatchdog !== null && Number.isNaN(parsedWatchdog)
          ? null
          : parsedWatchdog,
    });
    setEditing(false);
  };

  const handleCopyLog = async (log: ActionLog) => {
    const text = formatActionLogForCopy(object.title, log);
    await copyTextToClipboard(text);
    setCopiedLogId(log.id);
    setTimeout(() => {
      setCopiedLogId((prev) => (prev === log.id ? null : prev));
    }, 1500);
  };

  const handleCopyAllLogs = async () => {
    const text = formatActionTrailForCopy(object, logs);
    await copyTextToClipboard(text);
    setCopiedAll(true);
    setTimeout(() => {
      setCopiedAll(false);
    }, 1500);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/50 p-3 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <aside
        aria-label="Work object details"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[560px] flex-col overflow-hidden rounded-3xl border border-[var(--pd-border)] bg-[var(--pd-surface)] shadow-[var(--pd-shadow-float)]"
      >
        {/* Tray Header */}
        <header className="flex items-start justify-between gap-3 border-b border-[var(--pd-border)] px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                style={{
                  backgroundColor: `${accentColor}1A`,
                  borderColor: `${accentColor}4D`,
                  color: accentColor,
                }}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
              >
                <span
                  style={{ backgroundColor: accentColor }}
                  className="h-1.5 w-1.5 rounded-full"
                />
                {object.type}
              </span>
              <span className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--pd-text-secondary)]">
                {object.status}
              </span>
              {object.client && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--pd-text-secondary)]">
                  <Building2 className="h-3 w-3 text-[var(--pd-text-muted)]" />
                  {object.client}
                </span>
              )}
              {alert && (
                <span className="font-mono-num rounded-full border border-red-500/35 bg-red-500/10 px-2.5 py-0.5 text-xs font-semibold text-red-600 dark:text-red-400">
                  {alert.reason === 'due' ? 'Overdue ' : 'Idle '}
                  {formatDurationMs(
                    Math.max(0, nowMs - Date.parse(alert.overdueSince)) ||
                      alert.elapsedMs
                  )}
                </span>
              )}
            </div>
            <h2 className="font-heading mt-2.5 text-lg font-bold leading-snug text-[var(--pd-text)]">
              {object.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail tray"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Quick Action Pill Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-2.5">
            <button
              type="button"
              onClick={() => onQuickLog(object.id)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--pd-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Log Action (L)
            </button>
            {object.status !== 'Closed' && (
              <>
                <button
                  type="button"
                  onClick={() => void onSnooze(object.id, 15)}
                  className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3 py-1.5 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]"
                >
                  Snooze 15m
                </button>
                <button
                  type="button"
                  onClick={() => void onSnooze(object.id, 60)}
                  className="rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3 py-1.5 text-xs font-medium text-[var(--pd-text-secondary)] transition hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]"
                >
                  Snooze 1h
                </button>
                <button
                  type="button"
                  onClick={() => void onCloseObject(object.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Close
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className={`ml-auto rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                editing
                  ? 'border-[var(--pd-accent)] bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
                  : 'border-[var(--pd-border)] bg-[var(--pd-surface)] text-[var(--pd-text-secondary)] hover:text-[var(--pd-text)]'
              }`}
            >
              {editing ? 'Cancel Edit' : 'Edit Details'}
            </button>
          </div>

          {/* 2-Column Timing Telemetry Cards */}
          <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--pd-text-muted)]">
                <AlarmClock className="h-3.5 w-3.5 text-[var(--pd-accent)]" />
                Next Action Due
              </div>
              <div
                className={`font-mono-num mt-1.5 text-xs font-bold ${
                  alert
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-[var(--pd-text)]'
                }`}
              >
                {object.nextActionDue
                  ? formatTimestampLabel(object.nextActionDue)
                  : 'None scheduled'}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--pd-text-muted)]">
                <Clock className="h-3.5 w-3.5 text-[var(--pd-accent)]" />
                Time Since Last Action
              </div>
              <div className="font-mono-num mt-1.5 text-xs font-bold text-[var(--pd-text)]">
                {formatDurationMs(elapsedMs)} · at {formatClockTime(object.lastActionAt)}
              </div>
            </div>
          </div>

          {/* Details / Edit Form */}
          {editing ? (
            <form
              onSubmit={handleSaveDetails}
              className="mt-4 space-y-3.5 rounded-2xl border border-[var(--pd-accent-border)] bg-[var(--pd-surface-subtle)] p-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--pd-text-secondary)]">
                    Type
                  </label>
                  <select
                    value={selectedTypeOption}
                    onChange={(e) => setSelectedTypeOption(e.target.value)}
                    className="w-full rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3 py-2 text-xs text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
                  >
                    {allTypeButtons.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                    <option value="__custom__">Custom...</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--pd-text-secondary)]">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ObjectStatus)}
                    className="w-full rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3 py-2 text-xs text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
                  >
                    {OBJECT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedTypeOption === '__custom__' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--pd-text-secondary)]">
                    Custom Object Type
                  </label>
                  <input
                    type="text"
                    value={customTypeName}
                    onChange={(e) => setCustomTypeName(e.target.value)}
                    placeholder="e.g. Incident, Change Request"
                    className="w-full rounded-xl border border-[var(--pd-accent-border)] bg-[var(--pd-surface)] px-3 py-2 text-xs text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--pd-text-secondary)]">
                    <Palette className="h-3.5 w-3.5 text-[var(--pd-accent)]" />
                    Colour Override
                  </label>
                  <span className="font-mono-num text-[11px] text-[var(--pd-text-muted)]">
                    {customColor ? customColor : 'Type default'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCustomColor(null)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      customColor === null
                        ? 'border-[var(--pd-accent)] bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
                        : 'border-[var(--pd-border)] bg-[var(--pd-surface)] text-[var(--pd-text-secondary)]'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: editTypeDefaultColor }}
                      className="h-2 w-2 rounded-full"
                    />
                    Default
                  </button>
                  {COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.name}
                      onClick={() => setCustomColor(swatch.hex)}
                      style={{ backgroundColor: swatch.hex }}
                      className={`h-5 w-5 rounded-full border transition ${
                        customColor?.toLowerCase() === swatch.hex.toLowerCase()
                          ? 'scale-110 border-white ring-2 ring-[var(--pd-accent)]'
                          : 'border-black/15 opacity-85 hover:opacity-100'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    title="Pick custom hex colour"
                    value={customColor ?? editTypeDefaultColor}
                    onChange={(e) => setCustomColor(e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded-lg border border-[var(--pd-border)] bg-transparent p-0"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--pd-text-secondary)]">
                  Reference / Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3 py-2 text-sm text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--pd-text-secondary)]">
                  Client
                </label>
                <input
                  type="text"
                  list="drawer-object-client-list"
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                  placeholder="e.g. Pride Mobility"
                  className="w-full rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3 py-2 text-sm text-[var(--pd-text)] placeholder:text-[var(--pd-text-muted)] focus:border-[var(--pd-accent)] focus:outline-none"
                />
                <datalist id="drawer-object-client-list">
                  {knownClients.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--pd-text-secondary)]">
                  Brief Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3 py-2 text-xs leading-relaxed text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[var(--pd-text-secondary)]">
                    Idle Watchdog Override (minutes)
                  </label>
                  <span className="text-[11px] text-[var(--pd-text-muted)]">
                    Blank = global {defaultWatchdogMinutes}m, 0 = off
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  value={watchdogInput}
                  onChange={(e) => setWatchdogInput(e.target.value)}
                  placeholder={`Default (${defaultWatchdogMinutes}m)`}
                  className="w-full rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3 py-2 text-xs text-[var(--pd-text)] focus:border-[var(--pd-accent)] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-500/20 dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Object
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onDelete(object.id)}
                    className="rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500"
                  >
                    Confirm Delete
                  </button>
                )}

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--pd-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Changes
                </button>
              </div>
            </form>
          ) : (
            object.description && (
              <p className="mt-4 rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-4 text-xs leading-relaxed text-[var(--pd-text-secondary)]">
                {object.description}
              </p>
            )
          )}

          {/* Action Log Audit Trail */}
          <div className="mt-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--pd-text-secondary)]">
                <History className="h-3.5 w-3.5 text-[var(--pd-accent)]" />
                Action Audit Trail ({logs.length})
              </h3>
              <div className="flex items-center gap-2.5">
                {logs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCopyAllLogs()}
                    title="Copy entire action audit trail to clipboard"
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                      copiedAll
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]'
                    }`}
                  >
                    {copiedAll ? (
                      <>
                        <Check className="h-3 w-3" />
                        Copied All
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy All
                      </>
                    )}
                  </button>
                )}
                <span className="font-mono-num text-[11px] text-[var(--pd-text-muted)]">
                  Created {formatTimestampLabel(object.createdAt)}
                </span>
              </div>
            </div>

            {logs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--pd-border)] p-6 text-center text-xs text-[var(--pd-text-muted)]">
                No actions logged yet. Press{' '}
                <kbd className="font-mono-num rounded-full border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] px-2 py-0.5 text-[var(--pd-text)]">
                  L
                </kbd>{' '}
                to log your first update.
              </div>
            ) : (
              <ol className="relative space-y-3 border-l-2 border-[var(--pd-border)] pl-5">
                {logs.map((log) => (
                  <li key={log.id} className="relative">
                    <span className="absolute -left-[27px] top-3 h-3 w-3 rounded-full border-2 border-[var(--pd-surface)] bg-[var(--pd-accent)]" />
                    <div className="rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-[var(--pd-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--pd-accent)]">
                            {log.actionType}
                          </span>
                          <span className="font-mono-num text-[11px] font-medium text-[var(--pd-text-muted)]">
                            {formatTimestampLabel(log.timestamp)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyLog(log)}
                          title="Copy action log to clipboard"
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                            copiedLogId === log.id
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-[var(--pd-border)] bg-[var(--pd-surface)] text-[var(--pd-text-secondary)] hover:border-[var(--pd-accent-border)] hover:text-[var(--pd-text)]'
                          }`}
                        >
                          {copiedLogId === log.id ? (
                            <>
                              <Check className="h-3 w-3" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      {log.summary && (
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[var(--pd-text)]">
                          {log.summary}
                        </p>
                      )}
                      {log.nextActionDue && (
                        <p className="font-mono-num mt-2 flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          <AlarmClock className="h-3 w-3" />
                          Next action due set to {formatTimestampLabel(log.nextActionDue)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
