import type { OverdueAlert, WorkObject } from '../types';
import { formatClockTime, formatDurationMs } from './time';

export interface TimelineHourTick {
  hour: number;
  label: string;
  percent: number;
}

export interface TimelineEntry {
  id: string;
  title: string;
  percent: number;
  side: 'overdue' | 'upcoming';
  isSnoozed: boolean;
  lane: 0 | 1 | 2;
  showLabel: boolean;
  tooltip: string;
}

export interface DayTimelineModel {
  hours: TimelineHourTick[];
  nowPercent: number;
  nowLabel: string;
  nowOutside: 'before' | 'after' | null;
  activityTicks: number[];
  entries: TimelineEntry[];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function estimateLabelWidthPercent(title: string): number {
  const effectiveChars = Math.min(title.length, 30);
  return clamp(effectiveChars * 0.56 + 3.2, 7.5, 21.5);
}

/**
 * Computes geometry and non-overlapping 3-lane layout for the top Day Timeline.
 */
export function buildDayTimelineModel(
  objects: WorkObject[],
  alertMap: Map<string, OverdueAlert>,
  defaultWatchdogMinutes: number,
  nowMs: number,
  startHour = 8,
  endHour = 18
): DayTimelineModel {
  const safeStart = clamp(Math.floor(startHour), 0, 22);
  const safeEnd = clamp(Math.floor(endHour), safeStart + 1, 24);
  const totalMinutes = (safeEnd - safeStart) * 60;

  const now = new Date(nowMs);
  const dayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    safeStart,
    0,
    0,
    0
  );
  const dayStartMs = dayStart.getTime();
  const dayEndMs = dayStartMs + totalMinutes * 60_000;

  const toPercent = (ms: number): number =>
    ((ms - dayStartMs) / (totalMinutes * 60_000)) * 100;

  const hours: TimelineHourTick[] = [];
  for (let h = safeStart; h <= safeEnd; h++) {
    const pct = ((h - safeStart) / (safeEnd - safeStart)) * 100;
    hours.push({
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      percent: pct,
    });
  }

  const rawNowPct = toPercent(nowMs);
  const nowOutside: 'before' | 'after' | null =
    rawNowPct < 0 ? 'before' : rawNowPct > 100 ? 'after' : null;
  const nowPercent = clamp(rawNowPct, 0, 100);
  const nowLabel = formatClockTime(now.toISOString());

  // Subtle activity tick marks along the bottom ruler (left of "now")
  const rawTicks: number[] = [];
  for (const obj of objects) {
    const lastMs = Date.parse(obj.lastActionAt);
    if (!Number.isNaN(lastMs) && lastMs <= nowMs && isSameLocalDay(new Date(lastMs), now)) {
      const pct = toPercent(lastMs);
      if (pct >= 0.5 && pct <= Math.max(0.5, nowPercent - 0.8)) {
        rawTicks.push(pct);
      }
    }
    const createdMs = Date.parse(obj.createdAt);
    if (
      !Number.isNaN(createdMs) &&
      createdMs <= nowMs &&
      isSameLocalDay(new Date(createdMs), now)
    ) {
      const pct = toPercent(createdMs);
      if (pct >= 0.5 && pct <= Math.max(0.5, nowPercent - 0.8)) {
        rawTicks.push(pct);
      }
    }
  }
  rawTicks.sort((a, b) => a - b);
  const activityTicks: number[] = [];
  for (const t of rawTicks) {
    if (activityTicks.length === 0 || t - activityTicks[activityTicks.length - 1] >= 1.1) {
      activityTicks.push(t);
    }
  }

  interface RawPoint {
    id: string;
    title: string;
    targetMs: number;
    percent: number;
    side: 'overdue' | 'upcoming';
    isSnoozed: boolean;
    tooltip: string;
  }

  const overduePoints: RawPoint[] = [];
  const upcomingPoints: RawPoint[] = [];

  for (const obj of objects) {
    if (obj.status === 'Closed') continue;

    const alert = alertMap.get(obj.id);
    const dueMs = obj.nextActionDue ? Date.parse(obj.nextActionDue) : NaN;
    const hasValidDue = !Number.isNaN(dueMs);

    if (alert || (hasValidDue && dueMs <= nowMs)) {
      const referenceMs = alert
        ? Date.parse(alert.overdueSince)
        : dueMs;
      const safeRefMs = Number.isNaN(referenceMs) ? nowMs - 60_000 : referenceMs;
      const lateMs = Math.max(0, nowMs - safeRefMs);

      let tooltip: string;
      if (alert?.reason === 'untouched') {
        const lastMs = Date.parse(obj.lastActionAt);
        const idleMs = Number.isNaN(lastMs) ? alert.elapsedMs : Math.max(0, nowMs - lastMs);
        tooltip = `${obj.title} — No update for ${formatDurationMs(idleMs, false)}`;
      } else {
        tooltip = `${obj.title} — Due ${formatClockTime(new Date(safeRefMs).toISOString())} (${formatDurationMs(lateMs, false)} late)`;
      }

      // Position overdue items on the left side of the "now" line
      const maxOverduePct = Math.max(4, nowPercent - 1.8);
      const rawPct = toPercent(safeRefMs);
      const pct = clamp(rawPct, 4, maxOverduePct);

      overduePoints.push({
        id: obj.id,
        title: obj.title,
        targetMs: safeRefMs,
        percent: pct,
        side: 'overdue',
        isSnoozed: false,
        tooltip,
      });
      continue;
    }

    // Upcoming items due later today (within today's calendar day)
    if (hasValidDue && dueMs > nowMs && isSameLocalDay(new Date(dueMs), now)) {
      const remainingMs = dueMs - nowMs;
      const minUpcomingPct = Math.min(96, nowPercent + 2.0);
      const pct = clamp(toPercent(dueMs), minUpcomingPct, 96.5);
      const statusSuffix = obj.status === 'Snoozed' ? ', snoozed' : '';
      const tooltip = `${obj.title} — ${formatClockTime(obj.nextActionDue!)} (in ${formatDurationMs(remainingMs, false)}${statusSuffix})`;

      upcomingPoints.push({
        id: obj.id,
        title: obj.title,
        targetMs: dueMs,
        percent: pct,
        side: 'upcoming',
        isSnoozed: obj.status === 'Snoozed',
        tooltip,
      });
      continue;
    }

    // Items with no due time that will hit quiet-item watchdog later today
    if (!hasValidDue && obj.status !== 'Snoozed') {
      const effectiveWatchdog =
        obj.watchdogMinutes !== null ? obj.watchdogMinutes : defaultWatchdogMinutes;
      if (effectiveWatchdog > 0) {
        const lastMs = Date.parse(obj.lastActionAt);
        if (!Number.isNaN(lastMs)) {
          const quietDueMs = lastMs + effectiveWatchdog * 60_000;
          if (quietDueMs > nowMs && quietDueMs <= dayEndMs) {
            const remainingMs = quietDueMs - nowMs;
            const minUpcomingPct = Math.min(96, nowPercent + 2.0);
            const pct = clamp(toPercent(quietDueMs), minUpcomingPct, 96.5);
            upcomingPoints.push({
              id: obj.id,
              title: obj.title,
              targetMs: quietDueMs,
              percent: pct,
              side: 'upcoming',
              isSnoozed: false,
              tooltip: `${obj.title} — Quiet reminder at ${formatClockTime(new Date(quietDueMs).toISOString())} (in ${formatDurationMs(remainingMs, false)})`,
            });
          }
        }
      }
    }
  }

  const entries: TimelineEntry[] = [];

  // Pack overdue points into 3 lanes (newest/closest to now first -> lane 0 top, cascading down)
  overduePoints.sort((a, b) => b.targetMs - a.targetMs);
  const overdueLaneIntervals: Array<Array<[number, number]>> = [[], [], []];

  for (const pt of overduePoints) {
    const labelW = estimateLabelWidthPercent(pt.title);
    const start = pt.percent - labelW;
    const end = pt.percent + 1.2;

    let chosenLane: 0 | 1 | 2 | null = null;
    for (let lane = 0; lane < 3; lane++) {
      const collides = overdueLaneIntervals[lane].some(
        ([s, e]) => !(end < s - 0.8 || start > e + 0.8)
      );
      if (!collides) {
        chosenLane = lane as 0 | 1 | 2;
        overdueLaneIntervals[lane].push([start, end]);
        break;
      }
    }

    if (chosenLane !== null) {
      entries.push({
        id: pt.id,
        title: pt.title,
        percent: pt.percent,
        side: 'overdue',
        isSnoozed: false,
        lane: chosenLane,
        showLabel: pt.percent >= 8,
        tooltip: pt.tooltip,
      });
    } else {
      entries.push({
        id: pt.id,
        title: pt.title,
        percent: pt.percent,
        side: 'overdue',
        isSnoozed: false,
        lane: 2,
        showLabel: false,
        tooltip: pt.tooltip,
      });
    }
  }

  // Pack upcoming points into 3 lanes chronologically (earliest first)
  upcomingPoints.sort((a, b) => a.targetMs - b.targetMs);
  const upcomingLaneIntervals: Array<Array<[number, number]>> = [[], [], []];

  for (const pt of upcomingPoints) {
    const labelW = estimateLabelWidthPercent(pt.title);
    const start = pt.percent - 1.2;
    const end = pt.percent + labelW;

    let chosenLane: 0 | 1 | 2 | null = null;
    for (let lane = 0; lane < 3; lane++) {
      const collides = upcomingLaneIntervals[lane].some(
        ([s, e]) => !(end < s - 0.8 || start > e + 0.8)
      );
      if (!collides) {
        chosenLane = lane as 0 | 1 | 2;
        upcomingLaneIntervals[lane].push([start, end]);
        break;
      }
    }

    if (chosenLane !== null) {
      entries.push({
        id: pt.id,
        title: pt.title,
        percent: pt.percent,
        side: 'upcoming',
        isSnoozed: pt.isSnoozed,
        lane: chosenLane,
        showLabel: pt.percent <= 92,
        tooltip: pt.tooltip,
      });
    } else {
      entries.push({
        id: pt.id,
        title: pt.title,
        percent: pt.percent,
        side: 'upcoming',
        isSnoozed: pt.isSnoozed,
        lane: 2,
        showLabel: false,
        tooltip: pt.tooltip,
      });
    }
  }

  return {
    hours,
    nowPercent,
    nowLabel,
    nowOutside,
    activityTicks,
    entries,
  };
}
