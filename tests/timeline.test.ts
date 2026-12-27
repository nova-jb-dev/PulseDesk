import { describe, expect, it } from 'vitest';
import type { OverdueAlert, WorkObject } from '../src/types';
import { buildDayTimelineModel } from '../src/utils/timeline';

function makeObject(overrides: Partial<WorkObject> & { id: string; title: string }): WorkObject {
  return {
    type: 'Ticket',
    client: 'Harbour Dental',
    description: '',
    status: 'Active',
    customColor: null,
    lastActionAt: new Date(2026, 11, 27, 9, 0, 0).toISOString(),
    nextActionDue: null,
    snoozedUntil: null,
    watchdogMinutes: null,
    dueNotifiedFor: null,
    untouchedNotifiedFor: null,
    createdAt: new Date(2026, 11, 27, 8, 30, 0).toISOString(),
    updatedAt: new Date(2026, 11, 27, 9, 0, 0).toISOString(),
    ...overrides,
  };
}

describe('buildDayTimelineModel', () => {
  it('places overdue items left of now, upcoming today items right of now, and excludes tomorrow/closed items', () => {
    const now = new Date(2026, 11, 27, 11, 10, 0);
    const nowMs = now.getTime();

    const overdueObj = makeObject({
      id: 'overdue-1',
      title: 'VPN drops every few minutes',
      nextActionDue: new Date(2026, 11, 27, 10, 45, 0).toISOString(),
    });
    const upcomingObj = makeObject({
      id: 'upcoming-1',
      title: 'Check Unit 4 phones are back',
      nextActionDue: new Date(2026, 11, 27, 11, 25, 0).toISOString(),
    });
    const snoozedObj = makeObject({
      id: 'snoozed-1',
      title: 'Chase the signed contract',
      status: 'Snoozed',
      nextActionDue: new Date(2026, 11, 27, 16, 15, 0).toISOString(),
      snoozedUntil: new Date(2026, 11, 27, 16, 15, 0).toISOString(),
    });
    const tomorrowObj = makeObject({
      id: 'tomorrow-1',
      title: 'Move mailboxes to Microsoft 365',
      nextActionDue: new Date(2026, 11, 28, 9, 30, 0).toISOString(),
    });
    const closedObj = makeObject({
      id: 'closed-1',
      title: 'Already done',
      status: 'Closed',
      nextActionDue: new Date(2026, 11, 27, 12, 0, 0).toISOString(),
    });

    const alertMap = new Map<string, OverdueAlert>([
      [
        overdueObj.id,
        {
          objectId: overdueObj.id,
          title: overdueObj.title,
          type: overdueObj.type,
          status: overdueObj.status,
          reason: 'due',
          overdueSince: overdueObj.nextActionDue!,
          elapsedMs: 25 * 60_000,
          message: 'Next action due',
        },
      ],
    ]);

    const model = buildDayTimelineModel(
      [overdueObj, upcomingObj, snoozedObj, tomorrowObj, closedObj],
      alertMap,
      60,
      nowMs,
      8,
      18
    );

    expect(model.hours).toHaveLength(11);
    expect(model.hours[0].label).toBe('08:00');
    expect(model.hours[10].label).toBe('18:00');
    expect(model.nowLabel).toBe('11:10');
    expect(model.nowOutside).toBeNull();
    expect(model.nowPercent).toBeGreaterThan(30);
    expect(model.nowPercent).toBeLessThan(33);

    const overdueEntry = model.entries.find((e) => e.id === 'overdue-1');
    const upcomingEntry = model.entries.find((e) => e.id === 'upcoming-1');
    const snoozedEntry = model.entries.find((e) => e.id === 'snoozed-1');

    expect(overdueEntry).toBeDefined();
    expect(overdueEntry!.side).toBe('overdue');
    expect(overdueEntry!.percent).toBeLessThan(model.nowPercent);

    expect(upcomingEntry).toBeDefined();
    expect(upcomingEntry!.side).toBe('upcoming');
    expect(upcomingEntry!.isSnoozed).toBe(false);
    expect(upcomingEntry!.percent).toBeGreaterThan(model.nowPercent);

    expect(snoozedEntry).toBeDefined();
    expect(snoozedEntry!.side).toBe('upcoming');
    expect(snoozedEntry!.isSnoozed).toBe(true);

    // Tomorrow & closed items should not clutter today's timeline
    expect(model.entries.find((e) => e.id === 'tomorrow-1')).toBeUndefined();
    expect(model.entries.find((e) => e.id === 'closed-1')).toBeUndefined();
  });

  it('packs nearby items across separate lanes to avoid overlapping labels', () => {
    const nowMs = new Date(2026, 11, 27, 11, 10, 0).getTime();
    const obj1 = makeObject({
      id: 'a',
      title: 'Check Unit 4 phones are back',
      nextActionDue: new Date(2026, 11, 27, 11, 25, 0).toISOString(),
    });
    const obj2 = makeObject({
      id: 'b',
      title: 'Confirm Friday site visit',
      nextActionDue: new Date(2026, 11, 27, 11, 50, 0).toISOString(),
    });

    const model = buildDayTimelineModel([obj1, obj2], new Map(), 60, nowMs, 8, 18);
    const e1 = model.entries.find((e) => e.id === 'a')!;
    const e2 = model.entries.find((e) => e.id === 'b')!;

    expect(e1.lane).toBe(0);
    expect(e2.lane).toBe(1);
    expect(e1.showLabel).toBe(true);
    expect(e2.showLabel).toBe(true);
  });

  it('clamps cleanly when current time is after working hours', () => {
    const lateEveningMs = new Date(2026, 11, 27, 20, 30, 0).getTime();
    const model = buildDayTimelineModel([], new Map(), 60, lateEveningMs, 8, 18);

    expect(model.nowOutside).toBe('after');
    expect(model.nowPercent).toBe(100);
    expect(model.nowLabel).toBe('20:30');
  });
});
