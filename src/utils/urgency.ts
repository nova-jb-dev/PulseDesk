import type { OverdueAlert, WorkObject } from '../types';

export type TrafficLight = 'red' | 'amber' | 'green' | 'neutral';

export interface ObjectUrgencyInfo {
  trafficLight: TrafficLight;
  trafficLabel: string;
  isOverdue: boolean;
  hasDue: boolean;
  remainingMs: number;
  elapsedSinceActionMs: number;
  effectiveWatchdog: number;
  progressPercent: number;
}

/**
 * Computes semantic traffic-light status, countdown metrics, and progress-bar
 * completion percentage for a work object card or list row.
 */
export function computeObjectUrgency(
  object: WorkObject,
  alert: OverdueAlert | undefined,
  defaultWatchdogMinutes: number,
  nowMs: number
): ObjectUrgencyInfo {
  const isOverdue = Boolean(alert);
  const lastActionMs = Date.parse(object.lastActionAt);
  const elapsedSinceActionMs = !Number.isNaN(lastActionMs)
    ? Math.max(0, nowMs - lastActionMs)
    : 0;

  const dueMs = object.nextActionDue ? Date.parse(object.nextActionDue) : NaN;
  const hasDue = !Number.isNaN(dueMs) && object.status !== 'Closed';
  const remainingMs = hasDue ? dueMs - nowMs : 0;

  const effectiveWatchdog =
    object.watchdogMinutes !== null
      ? object.watchdogMinutes
      : defaultWatchdogMinutes;

  const approachingWatchdog =
    !hasDue &&
    object.status !== 'Closed' &&
    object.status !== 'Snoozed' &&
    effectiveWatchdog > 0 &&
    elapsedSinceActionMs >= effectiveWatchdog * 60_000 * 0.75;

  let trafficLight: TrafficLight = 'neutral';
  let trafficLabel = 'NO TIMER';

  if (object.status === 'Closed') {
    trafficLight = 'neutral';
    trafficLabel = 'CLOSED';
  } else if (isOverdue || (hasDue && remainingMs <= 0)) {
    trafficLight = 'red';
    trafficLabel = 'OVERDUE';
  } else if (
    (hasDue && remainingMs <= 15 * 60_000) ||
    approachingWatchdog
  ) {
    trafficLight = 'amber';
    trafficLabel = approachingWatchdog ? 'IDLE SOON' : 'DUE SOON';
  } else if (object.status === 'Snoozed') {
    trafficLight = 'neutral';
    trafficLabel = 'SNOOZED';
  } else if (hasDue || effectiveWatchdog > 0) {
    trafficLight = 'green';
    trafficLabel = 'ON TRACK';
  }

  let progressPercent = 0;
  if (object.status === 'Closed' || trafficLabel === 'NO TIMER') {
    progressPercent = 0;
  } else if (trafficLight === 'red') {
    progressPercent = 100;
  } else if (hasDue) {
    if (!Number.isNaN(lastActionMs) && dueMs > lastActionMs) {
      const totalWindow = dueMs - lastActionMs;
      const elapsedWindow = Math.max(0, nowMs - lastActionMs);
      progressPercent = Math.min(
        96,
        Math.max(8, Math.round((elapsedWindow / totalWindow) * 100))
      );
    } else {
      progressPercent = 50;
    }
  } else if (effectiveWatchdog > 0) {
    const thresholdMs = effectiveWatchdog * 60_000;
    progressPercent = Math.min(
      100,
      Math.max(6, Math.round((elapsedSinceActionMs / thresholdMs) * 100))
    );
  }

  return {
    trafficLight,
    trafficLabel,
    isOverdue,
    hasDue,
    remainingMs,
    elapsedSinceActionMs,
    effectiveWatchdog,
    progressPercent,
  };
}
