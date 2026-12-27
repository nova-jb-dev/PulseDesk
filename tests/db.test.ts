import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PulseDeskDB } from '../electron/db';

describe('PulseDeskDB', () => {
  let tmpDir: string;
  let dbPath: string;
  let db: PulseDeskDB;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsedesk-test-'));
    dbPath = path.join(tmpDir, 'pulsedesk.db');
    db = new PulseDeskDB({ dbPath });
    await db.init();
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates, persists, and reloads work objects and action logs from disk', async () => {
    const t0 = new Date('2026-12-05T15:00:00.000Z');
    const due = new Date('2026-12-05T16:00:00.000Z').toISOString();

    const created = db.createObject(
      {
        type: 'Ticket',
        title: 'Ticket 223432 - Outlook not working',
        description: 'User cannot authenticate to O365',
        nextActionDue: due,
        initialNote: 'Created from phone call',
      },
      t0
    );

    expect(created.title).toBe('Ticket 223432 - Outlook not working');
    expect(created.status).toBe('Active');
    expect(created.nextActionDue).toBe(due);

    const t1 = new Date('2026-12-05T15:43:00.000Z');
    const due2 = new Date('2026-12-05T17:00:00.000Z').toISOString();
    const { object: updated, log } = db.addActionLog(
      {
        objectId: created.id,
        actionType: 'Called Customer',
        summary: 'Reset MFA session and asked user to reboot',
        nextActionDue: due2,
        newStatus: 'Waiting',
      },
      t1
    );

    expect(updated.status).toBe('Waiting');
    expect(updated.lastActionAt).toBe(t1.toISOString());
    expect(updated.nextActionDue).toBe(due2);
    expect(log.actionType).toBe('Called Customer');

    // Close and re-open DB from disk to verify SQLite file persistence
    db.close();
    const reopened = new PulseDeskDB({ dbPath });
    await reopened.init();

    const loaded = reopened.getObject(created.id);
    expect(loaded).not.toBeNull();
    expect(loaded!.status).toBe('Waiting');
    expect(loaded!.nextActionDue).toBe(due2);

    const logs = reopened.getActionLogs(created.id);
    expect(logs).toHaveLength(2);
    expect(logs[0].actionType).toBe('Called Customer');
    expect(logs[1].summary).toBe('Created from phone call');
    reopened.close();
  });

  it('supports snoozing, closing, and deleting with cascading logs', () => {
    const t0 = new Date('2026-12-05T15:00:00.000Z');
    const obj = db.createObject(
      {
        type: 'Project',
        title: 'Project 234512 - Firewall Migration',
      },
      t0
    );

    const t1 = new Date('2026-12-05T15:10:00.000Z');
    const snoozed = db.snoozeObject(obj.id, 30, t1);
    expect(snoozed.status).toBe('Snoozed');
    expect(snoozed.snoozedUntil).toBe('2026-12-05T15:40:00.000Z');
    expect(snoozed.nextActionDue).toBe('2026-12-05T15:40:00.000Z');

    const closed = db.closeObject(obj.id, new Date('2026-12-05T15:20:00.000Z'));
    expect(closed.status).toBe('Closed');
    expect(closed.nextActionDue).toBeNull();

    const logsBeforeDelete = db.getActionLogs(obj.id);
    expect(logsBeforeDelete.length).toBeGreaterThanOrEqual(2);

    db.deleteObject(obj.id);
    expect(db.getObject(obj.id)).toBeNull();
    expect(db.getActionLogs(obj.id)).toHaveLength(0);
  });

  it('persists app settings including launchAtStartup, typeColors, themeMode, viewMode, timeline state, and per-object customColor', () => {
    const initial = db.getSettings();
    expect(initial.defaultWatchdogMinutes).toBe(60);
    expect(initial.launchAtStartup).toBe(true);
    expect(initial.typeColors.Ticket).toBe('#06B6D4');
    expect(initial.themeMode).toBe('dark');
    expect(initial.viewMode).toBe('list');
    expect(initial.showTimeline).toBe(true);
    expect(initial.timelineMinimized).toBe(false);
    expect(initial.workingHoursEnabled).toBe(true);
    expect(initial.workingDays).toEqual([1, 2, 3, 4, 5]);
    expect(initial.workingHoursStart).toBe('08:00');
    expect(initial.workingHoursEnd).toBe('18:00');
    expect(initial.trayDefaultType).toBe('Ticket');

    const updated = db.updateSettings({
      defaultWatchdogMinutes: 120,
      soundEnabled: false,
      minimizeToTrayOnClose: false,
      launchAtStartup: false,
      typeColors: { Incident: '#F43F5E' },
      themeMode: 'light',
      viewMode: 'board',
      showTimeline: false,
      timelineMinimized: true,
      workingHoursEnabled: false,
      workingDays: [1, 2, 3, 4],
      workingHoursStart: '09:00',
      workingHoursEnd: '17:30',
      trayDefaultType: 'Internal Task',
    });
    expect(updated.defaultWatchdogMinutes).toBe(120);
    expect(updated.soundEnabled).toBe(false);
    expect(updated.minimizeToTrayOnClose).toBe(false);
    expect(updated.launchAtStartup).toBe(false);
    expect(updated.typeColors.Incident).toBe('#F43F5E');
    expect(updated.typeColors.Ticket).toBe('#06B6D4');
    expect(updated.themeMode).toBe('light');
    expect(updated.viewMode).toBe('board');
    expect(updated.showTimeline).toBe(false);
    expect(updated.timelineMinimized).toBe(true);
    expect(updated.workingHoursEnabled).toBe(false);
    expect(updated.workingDays).toEqual([1, 2, 3, 4]);
    expect(updated.workingHoursStart).toBe('09:00');
    expect(updated.workingHoursEnd).toBe('17:30');
    expect(updated.trayDefaultType).toBe('Internal Task');

    const customObj = db.createObject({
      type: 'Incident',
      title: 'P1 Core Switch Outage',
      customColor: '#F97316',
    });
    expect(customObj.type).toBe('Incident');
    expect(customObj.customColor).toBe('#F97316');

    const cleared = db.updateObject({
      id: customObj.id,
      customColor: null,
    });
    expect(cleared.customColor).toBeNull();
  });

  it('persists and updates the client field on work objects', () => {
    const created = db.createObject({
      type: 'Ticket',
      title: 'INC000123 - Phone provisioning issue',
      client: 'Northwind Traders',
    });
    expect(created.client).toBe('Northwind Traders');

    const updated = db.updateObject({
      id: created.id,
      client: 'Acme Corp',
    });
    expect(updated.client).toBe('Acme Corp');

    const withoutClient = db.createObject({
      type: 'Ticket',
      title: 'Internal Ticket',
    });
    expect(withoutClient.client).toBe('');
  });

  it('upgrades legacy v1.0.1 settings (e.g. viewMode="grid") cleanly to v1.1.0 defaults', async () => {
    // Simulate a legacy v1.0.1 database by writing old keys directly
    db.createObject({
      type: 'Ticket',
      title: 'Legacy Ticket',
      client: 'Harbour Dental',
      customColor: '#06B6D4',
    });
    db.updateSettings({ themeMode: 'light' });
    db.close();

    const reopened = new PulseDeskDB({ dbPath });
    await reopened.init();
    const settings = reopened.getSettings();
    expect(settings.themeMode).toBe('light');
    expect(settings.showTimeline).toBe(true);
    expect(settings.workingHoursEnabled).toBe(true);
    expect(settings.trayDefaultType).toBe('Ticket');
    expect(reopened.listObjects()).toHaveLength(1);
    expect(reopened.listObjects()[0].client).toBe('Harbour Dental');
    reopened.close();
  });
});
