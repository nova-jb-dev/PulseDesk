import { describe, expect, it } from 'vitest';
import type { OverdueAlert, WorkObject } from '../src/types';
import { computeObjectUrgency } from '../src/utils/urgency';

function makeObject(overrides: Partial<WorkObject> = {}): WorkObject {
  return {
    id: 'obj-1',
    type: 'Ticket',
    title: 'Ticket #223432',
    client: '',
    description: 'Outlook sync failure',
    status: 'Active',
    customColor: null,
    lastActionAt: '2026-12-06T12:00:00.000Z',
    nextActionDue: '2026-12-06T13:00:00.000Z',
    snoozedUntil: null,
    watchdogMinutes: null,
    dueNotifiedFor: null,
    untouchedNotifiedFor: null,
    createdAt: '2026-12-06T12:00:00.000Z',
    updatedAt: '2026-12-06T12:00:00.000Z',
    ...overrides,
  };
}

describe('computeObjectUrgency', () => {
  it('returns green ON TRACK and bounded progress when timer has >15m left', () => {
    const obj = makeObject();
    const nowMs = Date.parse('2026-12-06T12:30:00.000Z');
    const result = computeObjectUrgency(obj, undefined, 60, nowMs);

    expect(result.trafficLight).toBe('green');
    expect(result.trafficLabel).toBe('ON TRACK');
    expect(result.progressPercent).toBe(50);
  });

  it('returns amber DUE SOON when deadline is within 15 minutes', () => {
    const obj = makeObject();
    const nowMs = Date.parse('2026-12-06T12:50:00.000Z');
    const result = computeObjectUrgency(obj, undefined, 60, nowMs);

    expect(result.trafficLight).toBe('amber');
    expect(result.trafficLabel).toBe('DUE SOON');
    expect(result.progressPercent).toBeGreaterThanOrEqual(80);
    expect(result.progressPercent).toBeLessThanOrEqual(96);
  });

  it('returns red OVERDUE with 100% progress when past due or alert is present', () => {
    const obj = makeObject();
    const alert: OverdueAlert = {
      objectId: 'obj-1',
      title: obj.title,
      type: obj.type,
      status: obj.status,
      reason: 'due',
      overdueSince: obj.nextActionDue!,
      elapsedMs: 600_000,
      message: 'Next action due',
    };
    const nowMs = Date.parse('2026-12-06T13:10:00.000Z');
    const result = computeObjectUrgency(obj, alert, 60, nowMs);

    expect(result.trafficLight).toBe('red');
    expect(result.trafficLabel).toBe('OVERDUE');
    expect(result.progressPercent).toBe(100);
  });

  it('returns amber IDLE SOON at 75%+ of idle watchdog when no due date exists', () => {
    const obj = makeObject({ nextActionDue: null });
    const nowMs = Date.parse('2026-12-06T12:48:00.000Z');
    const result = computeObjectUrgency(obj, undefined, 60, nowMs);

    expect(result.trafficLight).toBe('amber');
    expect(result.trafficLabel).toBe('IDLE SOON');
    expect(result.progressPercent).toBe(80);
  });

  it('returns neutral SNOOZED and CLOSED cleanly', () => {
    const nowMs = Date.parse('2026-12-06T12:30:00.000Z');
    const snoozed = computeObjectUrgency(
      makeObject({ status: 'Snoozed', snoozedUntil: '2026-12-06T13:30:00.000Z', nextActionDue: '2026-12-06T13:30:00.000Z' }),
      undefined,
      60,
      nowMs
    );
    expect(snoozed.trafficLight).toBe('neutral');
    expect(snoozed.trafficLabel).toBe('SNOOZED');

    const closed = computeObjectUrgency(
      makeObject({ status: 'Closed', nextActionDue: null }),
      undefined,
      60,
      nowMs
    );
    expect(closed.trafficLight).toBe('neutral');
    expect(closed.trafficLabel).toBe('CLOSED');
    expect(closed.progressPercent).toBe(0);
  });
});
