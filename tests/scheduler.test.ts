import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PulseDeskDB } from '../electron/db';
import {
  evaluateOverdueAlerts,
  isWithinWorkingHours,
  PulseScheduler,
} from '../electron/scheduler';

describe('PulseScheduler, quiet-item rule & working hours', () => {
  let tmpDir: string;
  let db: PulseDeskDB;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsedesk-sched-'));
    db = new PulseDeskDB({ dbPath: path.join(tmpDir, 'pulsedesk.db') });
    await db.init();
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('triggers due notification once during working hours and keeps persistent alert until resolved', () => {
    // Monday 2026-12-07 at 10:00 local time (inside default Mon-Fri 08:00-18:00)
    const t0 = new Date(2026, 11, 7, 10, 0, 0);
    const due = new Date(2026, 11, 7, 10, 30, 0).toISOString();
    const obj = db.createObject(
      {
        type: 'Project',
        title: 'Project 234512',
        nextActionDue: due,
      },
      t0
    );

    const onNotify = vi.fn();
    const onSync = vi.fn();
    const scheduler = new PulseScheduler(db, { onNotify, onSync });

    // Before due time: no alerts
    let alerts = scheduler.tick(new Date(2026, 11, 7, 10, 25, 0));
    expect(alerts).toHaveLength(0);
    expect(onNotify).not.toHaveBeenCalled();

    // At/after due time: notifies once
    alerts = scheduler.tick(new Date(2026, 11, 7, 10, 31, 0));
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).toBe('Next action due on Project 234512');
    expect(onNotify).toHaveBeenCalledTimes(1);

    // Subsequent tick while still overdue: does NOT spam toast, but persistent alert remains
    alerts = scheduler.tick(new Date(2026, 11, 7, 10, 35, 0));
    expect(alerts).toHaveLength(1);
    expect(onNotify).toHaveBeenCalledTimes(1);

    // Logging a new action with a future timer clears the alert
    db.addActionLog(
      {
        objectId: obj.id,
        actionType: 'Worked on',
        summary: 'Sent follow-up',
        nextActionDue: new Date(2026, 11, 7, 11, 30, 0).toISOString(),
      },
      new Date(2026, 11, 7, 10, 36, 0)
    );

    alerts = scheduler.tick(new Date(2026, 11, 7, 10, 37, 0));
    expect(alerts).toHaveLength(0);
  });

  it('triggers quiet-item alert only for items with NO follow-up set; a future follow-up always wins', () => {
    const t0 = new Date(2026, 11, 7, 9, 0, 0);

    // Item A: no follow-up set -> should fire quiet-item alert after 60m
    db.createObject(
      {
        type: 'Ticket',
        title: 'Quiet Ticket',
        nextActionDue: null,
      },
      t0
    );

    // Item B: follow-up set for 4 hours away -> MUST NOT trigger 60m quiet alert!
    db.createObject(
      {
        type: 'Ticket',
        title: 'Scheduled Ticket',
        nextActionDue: new Date(2026, 11, 7, 13, 0, 0).toISOString(),
      },
      t0
    );

    const onNotify = vi.fn();
    const scheduler = new PulseScheduler(db, { onNotify, onSync: vi.fn() });

    // 59 minutes later -> neither overdue
    expect(scheduler.tick(new Date(2026, 11, 7, 9, 59, 0))).toHaveLength(0);

    // 90 minutes later -> ONLY Quiet Ticket triggers; Scheduled Ticket's future follow-up wins!
    const alerts = scheduler.tick(new Date(2026, 11, 7, 10, 30, 0));
    expect(alerts).toHaveLength(1);
    expect(alerts[0].title).toBe('Quiet Ticket');
    expect(alerts[0].reason).toBe('untouched');
    expect(onNotify).toHaveBeenCalledTimes(1);
  });

  it('holds overnight alerts outside working hours and delivers them as one combined notification at start of working day', () => {
    const t0 = new Date(2026, 11, 7, 17, 30, 0); // Monday 17:30
    db.createObject(
      {
        type: 'Ticket',
        title: 'Overnight Ticket 1',
        nextActionDue: new Date(2026, 11, 7, 19, 0, 0).toISOString(),
      },
      t0
    );
    db.createObject(
      {
        type: 'Sales Lead',
        title: 'Overnight Lead 2',
        nextActionDue: new Date(2026, 11, 7, 21, 0, 0).toISOString(),
      },
      t0
    );

    const onNotify = vi.fn();
    const onNotifyBatch = vi.fn();
    const scheduler = new PulseScheduler(db, {
      onNotify,
      onNotifyBatch,
      onSync: vi.fn(),
    });

    // At 22:00 Monday (outside 08:00-18:00): alerts exist in state, but ZERO notifications fire
    const overnightAlerts = scheduler.tick(new Date(2026, 11, 7, 22, 0, 0));
    expect(overnightAlerts).toHaveLength(2);
    expect(onNotify).not.toHaveBeenCalled();
    expect(onNotifyBatch).not.toHaveBeenCalled();

    // At 08:00 Tuesday (start of working hours): arrives as ONE combined batch notification!
    const morningAlerts = scheduler.tick(new Date(2026, 11, 8, 8, 0, 0));
    expect(morningAlerts).toHaveLength(2);
    expect(onNotify).not.toHaveBeenCalled();
    expect(onNotifyBatch).toHaveBeenCalledTimes(1);
    expect(onNotifyBatch.mock.calls[0][0]).toHaveLength(2);

    // Subsequent tick at 08:05 does NOT repeat the notification
    scheduler.tick(new Date(2026, 11, 8, 8, 5, 0));
    expect(onNotifyBatch).toHaveBeenCalledTimes(1);
  });

  it('respects working days (Mon-Fri default excludes Saturday/Sunday)', () => {
    const settings = db.getSettings();
    expect(isWithinWorkingHours(settings, new Date(2026, 11, 7, 10, 0, 0))).toBe(true); // Mon 10:00
    expect(isWithinWorkingHours(settings, new Date(2026, 11, 7, 7, 59, 0))).toBe(false); // Mon 07:59
    expect(isWithinWorkingHours(settings, new Date(2026, 11, 7, 18, 0, 0))).toBe(false); // Mon 18:00
    expect(isWithinWorkingHours(settings, new Date(2026, 11, 5, 11, 0, 0))).toBe(false); // Sat 11:00

    const unrestricted = db.updateSettings({ workingHoursEnabled: false });
    expect(isWithinWorkingHours(unrestricted, new Date(2026, 11, 5, 23, 0, 0))).toBe(true);
  });

  it('wakes snoozed objects when snooze window expires', () => {
    const t0 = new Date(2026, 11, 7, 11, 0, 0);
    const obj = db.createObject(
      { type: 'Sales Lead', title: 'Acme Renewal' },
      t0
    );
    db.snoozeObject(obj.id, 15, t0);

    const onNotify = vi.fn();
    const scheduler = new PulseScheduler(db, { onNotify, onSync: vi.fn() });

    expect(scheduler.tick(new Date(2026, 11, 7, 11, 10, 0))).toHaveLength(0);

    const alerts = scheduler.tick(new Date(2026, 11, 7, 11, 15, 0));
    expect(alerts).toHaveLength(1);
    expect(db.getObject(obj.id)?.status).toBe('Active');
    expect(onNotify).toHaveBeenCalledTimes(1);
  });

  it('never alerts on Closed objects', () => {
    const t0 = new Date(2026, 11, 7, 9, 0, 0);
    const obj = db.createObject(
      {
        type: 'Job',
        title: 'Closed Job',
        nextActionDue: new Date(2026, 11, 7, 9, 30, 0).toISOString(),
      },
      t0
    );
    db.closeObject(obj.id, new Date(2026, 11, 7, 9, 10, 0));

    const alerts = evaluateOverdueAlerts(
      db.listObjects(),
      db.getSettings(),
      new Date(2026, 11, 7, 15, 0, 0)
    );
    expect(alerts).toHaveLength(0);
  });
});
