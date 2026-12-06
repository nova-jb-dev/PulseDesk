import type {
  AppSettings,
  OverdueAlert,
  WorkObject,
} from '../src/types';
import { formatHumanInterval } from '../src/utils/time';
import type { PulseDeskDB } from './db';

export function evaluateOverdueAlerts(
  objects: WorkObject[],
  settings: AppSettings,
  now: Date = new Date()
): OverdueAlert[] {
  const nowMs = now.getTime();
  const alerts: OverdueAlert[] = [];

  for (const obj of objects) {
    if (obj.status === 'Closed') {
      continue;
    }

    if (obj.status === 'Snoozed') {
      if (obj.snoozedUntil) {
        const snoozeMs = Date.parse(obj.snoozedUntil);
        if (!Number.isNaN(snoozeMs) && snoozeMs <= nowMs) {
          alerts.push({
            objectId: obj.id,
            title: obj.title,
            type: obj.type,
            status: obj.status,
            reason: 'due',
            overdueSince: obj.snoozedUntil,
            elapsedMs: Math.max(0, nowMs - snoozeMs),
            message: `Next action due on ${obj.title}`,
          });
        }
      }
      continue;
    }

    // Active or Waiting
    if (obj.nextActionDue) {
      const dueMs = Date.parse(obj.nextActionDue);
      if (!Number.isNaN(dueMs) && dueMs <= nowMs) {
        alerts.push({
          objectId: obj.id,
          title: obj.title,
          type: obj.type,
          status: obj.status,
          reason: 'due',
          overdueSince: obj.nextActionDue,
          elapsedMs: Math.max(0, nowMs - dueMs),
          message: `Next action due on ${obj.title}`,
        });
        continue;
      }
    }

    const effectiveWatchdog =
      obj.watchdogMinutes !== null
        ? obj.watchdogMinutes
        : settings.defaultWatchdogMinutes;

    if (effectiveWatchdog > 0) {
      const lastActionMs = Date.parse(obj.lastActionAt);
      const thresholdMs = effectiveWatchdog * 60_000;
      if (!Number.isNaN(lastActionMs) && nowMs - lastActionMs >= thresholdMs) {
        alerts.push({
          objectId: obj.id,
          title: obj.title,
          type: obj.type,
          status: obj.status,
          reason: 'untouched',
          overdueSince: new Date(lastActionMs + thresholdMs).toISOString(),
          elapsedMs: nowMs - lastActionMs,
          message: `Haven't updated ${obj.title} in ${formatHumanInterval(effectiveWatchdog)}`,
        });
      }
    }
  }

  alerts.sort((a, b) => b.elapsedMs - a.elapsedMs);
  return alerts;
}

export interface SchedulerCallbacks {
  onNotify: (alert: OverdueAlert, settings: AppSettings) => void;
  onSync: (alerts: OverdueAlert[], mutated: boolean) => void;
}

export class PulseScheduler {
  private readonly db: PulseDeskDB;
  private readonly callbacks: SchedulerCallbacks;
  private readonly intervalMs: number;
  private timer: NodeJS.Timeout | null = null;
  private lastAlertSignature = '';

  constructor(
    db: PulseDeskDB,
    callbacks: SchedulerCallbacks,
    intervalMs = 5_000
  ) {
    this.db = db;
    this.callbacks = callbacks;
    this.intervalMs = intervalMs;
  }

  start(): void {
    if (this.timer) return;
    this.tick();
    this.timer = setInterval(() => this.tick(), this.intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  tick(now: Date = new Date()): OverdueAlert[] {
    const nowMs = now.getTime();
    let mutated = false;

    // Wake any snoozed objects whose snooze window has expired
    const initialObjects = this.db.listObjects();
    for (const obj of initialObjects) {
      if (obj.status === 'Snoozed' && obj.snoozedUntil) {
        const snoozeMs = Date.parse(obj.snoozedUntil);
        if (!Number.isNaN(snoozeMs) && snoozeMs <= nowMs) {
          this.db.wakeSnoozedObject(obj.id, now);
          mutated = true;
        }
      }
    }

    const objects = mutated ? this.db.listObjects() : initialObjects;
    const settings = this.db.getSettings();
    const alerts = evaluateOverdueAlerts(objects, settings, now);
    const objectMap = new Map(objects.map((o) => [o.id, o]));

    for (const alert of alerts) {
      const obj = objectMap.get(alert.objectId);
      if (!obj) continue;

      if (alert.reason === 'due' && obj.nextActionDue) {
        if (obj.dueNotifiedFor !== obj.nextActionDue) {
          this.callbacks.onNotify(alert, settings);
          this.db.markDueNotified(obj.id, obj.nextActionDue);
          mutated = true;
        }
      } else if (alert.reason === 'untouched') {
        if (obj.untouchedNotifiedFor !== obj.lastActionAt) {
          this.callbacks.onNotify(alert, settings);
          this.db.markUntouchedNotified(obj.id, obj.lastActionAt);
          mutated = true;
        }
      }
    }

    const signature = alerts
      .map((a) => `${a.objectId}:${a.reason}:${a.overdueSince}`)
      .join('|');

    if (mutated || signature !== this.lastAlertSignature) {
      this.lastAlertSignature = signature;
      this.callbacks.onSync(alerts, mutated);
    }

    return alerts;
  }
}
