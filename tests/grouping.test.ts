import { describe, expect, it } from 'vitest';
import type { OverdueAlert, WorkObject } from '../src/types';
import {
  buildDashboardHeadline,
  formatCalmDuration,
  formatCalmTiming,
  formatObjectSubtitle,
  groupObjectsByHorizon,
} from '../src/utils/grouping';

function makeObject(
  overrides: Partial<WorkObject> & { id: string; title: string }
): WorkObject {
  return {
    type: 'Ticket',
    client: '',
    description: '',
    status: 'Active',
    customColor: null,
    lastActionAt: new Date(2026, 11, 27, 9, 30, 0).toISOString(),
    nextActionDue: null,
    snoozedUntil: null,
    watchdogMinutes: null,
    dueNotifiedFor: null,
    untouchedNotifiedFor: null,
    createdAt: new Date(2026, 11, 27, 9, 0, 0).toISOString(),
    updatedAt: new Date(2026, 11, 27, 9, 30, 0).toISOString(),
    ...overrides,
  };
}

describe('Time-horizon grouping and calm formatting', () => {
  it('formats durations without ticking seconds', () => {
    expect(formatCalmDuration(25_000)).toBe('< 1 min');
    expect(formatCalmDuration(14 * 60_000)).toBe('14 min');
    expect(formatCalmDuration(96 * 60_000)).toBe('1h 36m');
    expect(formatCalmDuration(120 * 60_000)).toBe('2h');
    expect(formatCalmDuration(26 * 60 * 60_000)).toBe('1d 2h');
  });

  it('builds natural subtitles with client and waiting suffix', () => {
    expect(
      formatObjectSubtitle(makeObject({ id: '1', title: 'A', type: 'Ticket', client: 'Harbour Dental' }))
    ).toBe('Ticket for Harbour Dental');
    expect(
      formatObjectSubtitle(
        makeObject({ id: '2', title: 'B', type: 'Job', client: 'Oakfield School', status: 'Waiting' })
      )
    ).toBe('Job for Oakfield School, waiting');
    expect(
      formatObjectSubtitle(makeObject({ id: '3', title: 'C', type: 'Internal task', client: '' }))
    ).toBe('Internal task');
  });

  it('groups open items into Overdue, Next hour, Later today, and Not today', () => {
    const nowMs = new Date(2026, 11, 27, 11, 11, 0).getTime();

    const overdueQuiet = makeObject({
      id: 'q1',
      title: 'Order replacement headsets',
      lastActionAt: new Date(2026, 11, 27, 9, 35, 0).toISOString(),
    });
    const overdueDue = makeObject({
      id: 'd1',
      title: 'VPN drops every few minutes',
      client: 'Harbour Dental',
      nextActionDue: new Date(2026, 11, 27, 10, 45, 0).toISOString(),
    });
    const nextHour = makeObject({
      id: 'n1',
      title: 'Check Unit 4 phones are back',
      nextActionDue: new Date(2026, 11, 27, 11, 25, 0).toISOString(),
    });
    const laterToday = makeObject({
      id: 'l1',
      title: 'Set up the new starter laptop',
      nextActionDue: new Date(2026, 11, 27, 13, 30, 0).toISOString(),
    });
    const tomorrow = makeObject({
      id: 't1',
      title: 'Move mailboxes to Microsoft 365',
      nextActionDue: new Date(2026, 11, 28, 9, 30, 0).toISOString(),
    });
    const noFollowUp = makeObject({
      id: 'f1',
      title: 'Update the handset setup guide',
      nextActionDue: null,
    });

    const alertMap = new Map<string, OverdueAlert>([
      [
        'q1',
        {
          objectId: 'q1',
          title: overdueQuiet.title,
          type: 'Internal task',
          status: 'Active',
          reason: 'untouched',
          overdueSince: new Date(2026, 11, 27, 10, 35, 0).toISOString(),
          elapsedMs: 96 * 60_000,
          message: 'Untouched',
        },
      ],
      [
        'd1',
        {
          objectId: 'd1',
          title: overdueDue.title,
          type: 'Ticket',
          status: 'Active',
          reason: 'due',
          overdueSince: overdueDue.nextActionDue!,
          elapsedMs: 26 * 60_000,
          message: 'Due',
        },
      ],
    ]);

    const groups = groupObjectsByHorizon(
      [overdueQuiet, overdueDue, nextHour, laterToday, tomorrow, noFollowUp],
      alertMap,
      nowMs
    );

    expect(groups.find((g) => g.key === 'overdue')?.items.map((o) => o.id)).toEqual(['q1', 'd1']);
    expect(groups.find((g) => g.key === 'nextHour')?.items.map((o) => o.id)).toEqual(['n1']);
    expect(groups.find((g) => g.key === 'laterToday')?.items.map((o) => o.id)).toEqual(['l1']);
    expect(groups.find((g) => g.key === 'notToday')?.items.map((o) => o.id)).toEqual(['t1', 'f1']);

    expect(
      buildDashboardHeadline([overdueQuiet, overdueDue, nextHour, laterToday, tomorrow], alertMap, nowMs)
    ).toBe('2 overdue. Next at 11:25.');

    const timingDue = formatCalmTiming(overdueDue, alertMap.get('d1'), nowMs);
    expect(timingDue.primary).toBe('26 min late');
    expect(timingDue.secondary).toBe('due 10:45');
    expect(timingDue.isOverdue).toBe(true);

    const timingQuiet = formatCalmTiming(overdueQuiet, alertMap.get('q1'), nowMs);
    expect(timingQuiet.primary).toBe('No update');
    expect(timingQuiet.secondary).toBe('for 1h 36m');
  });
});
