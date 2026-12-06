import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PulseDeskDB } from '../electron/db';
import { evaluateOverdueAlerts, PulseScheduler } from '../electron/scheduler';

describe('PulseScheduler & evaluateOverdueAlerts', () => {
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

  it('triggers due notification once and keeps persistent alert until resolved', () => {
    const t0 = new Date('2026-12-05T15:00:00.000Z');
    const due = new Date('2026-12-05T15:30:00.000Z').toISOString();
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
    let alerts = scheduler.tick(new Date('2026-12-05T15:25:00.000Z'));
    expect(alerts).toHaveLength(0);
    expect(onNotify).not.toHaveBeenCalled();

    // At/after due time: notifies once
    alerts = scheduler.tick(new Date('2026-12-05T15:31:00.000Z'));
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).toBe('Next action due on Project 234512');
    expect(onNotify).toHaveBeenCalledTimes(1);

    // Subsequent tick while still overdue: does NOT spam toast, but persistent alert remains
    alerts = scheduler.tick(new Date('2026-12-05T15:35:00.000Z'));
    expect(alerts).toHaveLength(1);
    expect(onNotify).toHaveBeenCalledTimes(1);

    // Logging a new action with a future timer clears the alert
    db.addActionLog(
      {
        objectId: obj.id,
        actionType: 'Worked On',
        summary: 'Sent follow-up',
        nextActionDue: new Date('2026-12-05T16:30:00.000Z').toISOString(),
      },
      new Date('2026-12-05T15:36:00.000Z')
    );

    alerts = scheduler.tick(new Date('2026-12-05T15:37:00.000Z'));
    expect(alerts).toHaveLength(0);
  });

  it('triggers untouched watchdog alert when object sits idle past threshold', () => {
    const t0 = new Date('2026-12-05T14:00:00.000Z');
    db.createObject(
      {
        type: 'Ticket',
        title: 'Ticket 223432',
        nextActionDue: null,
      },
      t0
    );

    const onNotify = vi.fn();
    const scheduler = new PulseScheduler(db, { onNotify, onSync: vi.fn() });

    // 59 minutes later -> not overdue yet
    expect(scheduler.tick(new Date('2026-12-05T14:59:00.000Z'))).toHaveLength(0);

    // 60 minutes later -> triggers untouched alert
    const alerts = scheduler.tick(new Date('2026-12-05T15:00:00.000Z'));
    expect(alerts).toHaveLength(1);
    expect(alerts[0].reason).toBe('untouched');
    expect(alerts[0].message).toBe("Haven't updated Ticket 223432 in 1 hour");
    expect(onNotify).toHaveBeenCalledTimes(1);
  });

  it('wakes snoozed objects when snooze window expires', () => {
    const t0 = new Date('2026-12-05T15:00:00.000Z');
    const obj = db.createObject(
      { type: 'Sales Lead', title: 'Acme Renewal' },
      t0
    );
    db.snoozeObject(obj.id, 15, t0);

    const onNotify = vi.fn();
    const scheduler = new PulseScheduler(db, { onNotify, onSync: vi.fn() });

    expect(scheduler.tick(new Date('2026-12-05T15:10:00.000Z'))).toHaveLength(0);

    const alerts = scheduler.tick(new Date('2026-12-05T15:15:00.000Z'));
    expect(alerts).toHaveLength(1);
    expect(db.getObject(obj.id)?.status).toBe('Active');
    expect(onNotify).toHaveBeenCalledTimes(1);
  });

  it('never alerts on Closed objects', () => {
    const t0 = new Date('2026-12-05T12:00:00.000Z');
    const obj = db.createObject(
      {
        type: 'Job',
        title: 'Closed Job',
        nextActionDue: '2026-12-05T12:30:00.000Z',
      },
      t0
    );
    db.closeObject(obj.id, new Date('2026-12-05T12:10:00.000Z'));

    const alerts = evaluateOverdueAlerts(
      db.listObjects(),
      db.getSettings(),
      new Date('2026-12-05T18:00:00.000Z')
    );
    expect(alerts).toHaveLength(0);
  });
});
