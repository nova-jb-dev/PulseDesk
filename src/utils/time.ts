export function addMinutesIso(minutes: number, from: Date = new Date()): string {
  return new Date(from.getTime() + minutes * 60_000).toISOString();
}

export function formatDurationMs(ms: number, includeSeconds = true): string {
  const abs = Math.max(0, Math.floor(Math.abs(ms) / 1000));
  const days = Math.floor(abs / 86400);
  const hours = Math.floor((abs % 86400) / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  const seconds = abs % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d ${minutes}m`;
  }
  if (hours > 0) {
    return includeSeconds
      ? `${hours}h ${String(minutes).padStart(2, '0')}m`
      : `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return includeSeconds
      ? `${minutes}m ${String(seconds).padStart(2, '0')}s`
      : `${minutes}m`;
  }
  return includeSeconds ? `${seconds}s` : '<1m';
}

export function formatHumanInterval(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  }
  if (minutes % 1440 === 0) {
    const days = minutes / 1440;
    return `${days} day${days === 1 ? '' : 's'}`;
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

export function formatClockTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatTimestampLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const time = formatClockTime(iso);
  if (sameDay) {
    return time;
  }
  const day = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${day} ${time}`;
}

export function toLocalDateTimeInputValue(iso: string | null): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 60 * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatCopyDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatNextActionDueLine(nextActionDue: string | null): string {
  return nextActionDue
    ? `[Next action due: ${formatCopyDateTime(nextActionDue)}]`
    : '[Next action due: None]';
}

export function formatActionLogForCopy(
  objectTitle: string,
  log: {
    actionType: string;
    summary: string;
    timestamp: string;
    nextActionDue: string | null;
  }
): string {
  const header = `[${log.actionType}] ${objectTitle}`;
  const when = formatCopyDateTime(log.timestamp);
  const summary = log.summary.trim() || log.actionType;
  const nextDue = formatNextActionDueLine(log.nextActionDue);

  return `${header}\n${when}\n${summary}\n${nextDue}`;
}

export function formatActionTrailForCopy(
  object: {
    type: string;
    title: string;
    status: string;
    createdAt: string;
  },
  logs: Array<{
    actionType: string;
    summary: string;
    timestamp: string;
    nextActionDue: string | null;
  }>
): string {
  const header = [
    `[${object.type}] ${object.title} (${object.status})`,
    `Created: ${formatCopyDateTime(object.createdAt)}`,
    `Actions: ${logs.length}`,
  ].join('\n');

  if (logs.length === 0) {
    return header;
  }

  const entries = logs.map((log) => {
    const when = formatCopyDateTime(log.timestamp);
    const summary = log.summary.trim() || log.actionType;
    const nextDue = formatNextActionDueLine(log.nextActionDue);
    return `[${log.actionType}] ${when}\n${summary}\n${nextDue}`;
  });

  return `${header}\n\n---\n\n${entries.join('\n\n---\n\n')}`;
}
