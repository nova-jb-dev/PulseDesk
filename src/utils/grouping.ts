import type { OverdueAlert, WorkObject } from '../types';
import { formatClockTime } from './time';

export type TimeBucketKey = 'overdue' | 'nextHour' | 'laterToday' | 'notToday';

export interface TimeBucketGroup {
  key: TimeBucketKey;
  label: string;
  items: WorkObject[];
}

export interface CalmTimingDisplay {
  primary: string;
  secondary: string;
  detailSummary: string;
  isOverdue: boolean;
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getLocalDayDiff(target: Date, now: Date): number {
  const targetMidnight = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const nowMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  return Math.round((targetMidnight - nowMidnight) / 86_400_000);
}

/**
 * Formats durations in calm minute/hour granularity (never ticking seconds).
 */
export function formatCalmDuration(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalMinutes = Math.floor(safeMs / 60_000);

  if (totalMinutes < 1) {
    return '< 1 min';
  }
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function formatRelativeDayLabel(date: Date, now: Date): string {
  const diff = getLocalDayDiff(date, now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff <= 6) {
    return date.toLocaleDateString([], { weekday: 'long' });
  }
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export function formatObjectSubtitle(obj: WorkObject): string {
  const base = obj.client.trim()
    ? `${obj.type} for ${obj.client.trim()}`
    : obj.type;

  if (obj.status === 'Waiting') {
    return `${base}, waiting`;
  }
  return base;
}

export function formatCalmTiming(
  obj: WorkObject,
  alert: OverdueAlert | undefined,
  nowMs: number
): CalmTimingDisplay {
  const now = new Date(nowMs);

  if (obj.status === 'Closed') {
    const updated = new Date(obj.updatedAt);
    const updatedLabel = Number.isNaN(updated.getTime())
      ? ''
      : isSameLocalDay(updated, now)
        ? `at ${formatClockTime(obj.updatedAt)}`
        : formatRelativeDayLabel(updated, now);
    return {
      primary: 'Closed',
      secondary: updatedLabel,
      detailSummary: updatedLabel ? `Closed ${updatedLabel}` : 'Closed',
      isOverdue: false,
    };
  }

  const dueMs = obj.nextActionDue ? Date.parse(obj.nextActionDue) : NaN;
  const hasDue = !Number.isNaN(dueMs);

  // Overdue via untouched/quiet watchdog
  if (alert?.reason === 'untouched') {
    const lastMs = Date.parse(obj.lastActionAt);
    const idleMs = Number.isNaN(lastMs)
      ? alert.elapsedMs
      : Math.max(0, nowMs - lastMs);
    const dur = formatCalmDuration(idleMs);
    return {
      primary: 'No update',
      secondary: `for ${dur}`,
      detailSummary: `No update for ${dur}`,
      isOverdue: true,
    };
  }

  // Overdue via past follow-up due time
  if (alert || (hasDue && dueMs <= nowMs)) {
    const refIso = alert?.overdueSince ?? obj.nextActionDue!;
    const refMs = Date.parse(refIso);
    const refDate = new Date(refMs);
    const lateMs = Math.max(0, nowMs - refMs);
    const lateStr =
      lateMs < 60_000 ? 'Due now' : `${formatCalmDuration(lateMs)} late`;
    const dueClock = formatClockTime(refIso);
    const dueSecondary = isSameLocalDay(refDate, now)
      ? `due ${dueClock}`
      : `due ${formatRelativeDayLabel(refDate, now)}`;
    const detailSummary = isSameLocalDay(refDate, now)
      ? lateMs < 60_000
        ? `Due ${dueClock}`
        : `Due ${dueClock}, ${formatCalmDuration(lateMs)} late`
      : `Due ${formatRelativeDayLabel(refDate, now)} at ${dueClock}`;
    return {
      primary: lateStr,
      secondary: dueSecondary,
      detailSummary,
      isOverdue: true,
    };
  }

  // Upcoming follow-up scheduled
  if (hasDue && dueMs > nowMs) {
    const dueDate = new Date(dueMs);
    const clock = formatClockTime(obj.nextActionDue!);
    const remainingMs = dueMs - nowMs;

    if (isSameLocalDay(dueDate, now)) {
      const inStr = `in ${formatCalmDuration(remainingMs)}`;
      return {
        primary: clock,
        secondary: obj.status === 'Snoozed' ? 'snoozed' : inStr,
        detailSummary:
          obj.status === 'Snoozed'
            ? `Snoozed until ${clock} (${inStr})`
            : `Due ${clock}, ${inStr}`,
        isOverdue: false,
      };
    }

    const dayLabel = formatRelativeDayLabel(dueDate, now);
    return {
      primary: clock,
      secondary: obj.status === 'Snoozed' ? 'snoozed' : dayLabel,
      detailSummary:
        obj.status === 'Snoozed'
          ? `Snoozed until ${dayLabel} at ${clock}`
          : `Due ${dayLabel} at ${clock}`,
      isOverdue: false,
    };
  }

  return {
    primary: 'No follow-up',
    secondary: '',
    detailSummary: 'No follow-up scheduled',
    isOverdue: false,
  };
}

export function classifyTimeBucket(
  obj: WorkObject,
  alert: OverdueAlert | undefined,
  nowMs: number
): TimeBucketKey {
  const dueMs = obj.nextActionDue ? Date.parse(obj.nextActionDue) : NaN;
  const hasDue = !Number.isNaN(dueMs);

  if (alert || (hasDue && dueMs <= nowMs)) {
    return 'overdue';
  }

  if (hasDue && dueMs > nowMs) {
    const remainingMs = dueMs - nowMs;
    if (remainingMs <= 60 * 60_000) {
      return 'nextHour';
    }
    if (isSameLocalDay(new Date(dueMs), new Date(nowMs))) {
      return 'laterToday';
    }
  }

  return 'notToday';
}

export function groupObjectsByHorizon(
  objects: WorkObject[],
  alertMap: Map<string, OverdueAlert>,
  nowMs: number
): TimeBucketGroup[] {
  const buckets: Record<TimeBucketKey, WorkObject[]> = {
    overdue: [],
    nextHour: [],
    laterToday: [],
    notToday: [],
  };

  for (const obj of objects) {
    const bucket = classifyTimeBucket(obj, alertMap.get(obj.id), nowMs);
    buckets[bucket].push(obj);
  }

  // Overdue: most overdue / oldest first (longest elapsed time at top)
  buckets.overdue.sort((a, b) => {
    const aAlert = alertMap.get(a.id);
    const bAlert = alertMap.get(b.id);
    const aElapsed = aAlert
      ? aAlert.elapsedMs
      : a.nextActionDue
        ? Math.max(0, nowMs - Date.parse(a.nextActionDue))
        : 0;
    const bElapsed = bAlert
      ? bAlert.elapsedMs
      : b.nextActionDue
        ? Math.max(0, nowMs - Date.parse(b.nextActionDue))
        : 0;
    return bElapsed - aElapsed;
  });

  // Upcoming buckets: soonest due first, no-follow-up last
  const sortUpcoming = (a: WorkObject, b: WorkObject) => {
    const aDue = a.nextActionDue ? Date.parse(a.nextActionDue) : Infinity;
    const bDue = b.nextActionDue ? Date.parse(b.nextActionDue) : Infinity;
    if (aDue !== bDue) return aDue - bDue;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  };

  buckets.nextHour.sort(sortUpcoming);
  buckets.laterToday.sort(sortUpcoming);
  buckets.notToday.sort(sortUpcoming);

  return [
    { key: 'overdue', label: 'Overdue', items: buckets.overdue },
    { key: 'nextHour', label: 'Next hour', items: buckets.nextHour },
    { key: 'laterToday', label: 'Later today', items: buckets.laterToday },
    { key: 'notToday', label: 'Not today', items: buckets.notToday },
  ];
}

export function buildDashboardHeadline(
  objects: WorkObject[],
  alertMap: Map<string, OverdueAlert>,
  nowMs: number
): string {
  const openItems = objects.filter((o) => o.status !== 'Closed');
  if (openItems.length === 0) {
    return 'Nothing open right now.';
  }

  const now = new Date(nowMs);
  let overdueCount = 0;
  let nextUpcomingTodayMs: number | null = null;

  for (const obj of openItems) {
    const dueMs = obj.nextActionDue ? Date.parse(obj.nextActionDue) : NaN;
    const isOverdue = Boolean(alertMap.get(obj.id)) || (!Number.isNaN(dueMs) && dueMs <= nowMs);
    if (isOverdue) {
      overdueCount += 1;
      continue;
    }
    if (!Number.isNaN(dueMs) && dueMs > nowMs && isSameLocalDay(new Date(dueMs), now)) {
      if (nextUpcomingTodayMs === null || dueMs < nextUpcomingTodayMs) {
        nextUpcomingTodayMs = dueMs;
      }
    }
  }

  const nextClock =
    nextUpcomingTodayMs !== null
      ? formatClockTime(new Date(nextUpcomingTodayMs).toISOString())
      : null;

  if (overdueCount > 0) {
    return nextClock
      ? `${overdueCount} overdue. Next at ${nextClock}.`
      : `${overdueCount} overdue.`;
  }

  return nextClock ? `All clear. Next at ${nextClock}.` : 'All clear for today.';
}

export function formatReminderPreview(targetIso: string | null, nowMs: number): string {
  if (!targetIso) {
    return 'No follow-up reminder set.';
  }
  const targetDate = new Date(targetIso);
  if (Number.isNaN(targetDate.getTime())) {
    return 'Pick a valid date and time.';
  }
  const now = new Date(nowMs);
  const clock = formatClockTime(targetIso);
  if (isSameLocalDay(targetDate, now)) {
    return `Reminds you at ${clock}.`;
  }
  return `Reminds you ${formatRelativeDayLabel(targetDate, now)} at ${clock}.`;
}
