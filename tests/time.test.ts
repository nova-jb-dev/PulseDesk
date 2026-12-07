import { describe, expect, it } from 'vitest';
import {
  addMinutesIso,
  formatActionLogForCopy,
  formatActionTrailForCopy,
  formatCopyDateTime,
  formatDurationMs,
  formatHumanInterval,
} from '../src/utils/time';

describe('time utilities', () => {
  it('formats durations cleanly across seconds, minutes, hours, days', () => {
    expect(formatDurationMs(45_000)).toBe('45s');
    expect(formatDurationMs(5 * 60_000 + 8_000)).toBe('5m 08s');
    expect(formatDurationMs(2 * 3600_000 + 4 * 60_000)).toBe('2h 04m');
    expect(formatDurationMs(26 * 3600_000)).toBe('1d 2h');
  });

  it('formats human watchdog intervals', () => {
    expect(formatHumanInterval(15)).toBe('15 minutes');
    expect(formatHumanInterval(60)).toBe('1 hour');
    expect(formatHumanInterval(240)).toBe('4 hours');
    expect(formatHumanInterval(1440)).toBe('1 day');
  });

  it('computes future ISO deadlines from minute presets', () => {
    const base = new Date('2026-12-05T15:00:00.000Z');
    expect(addMinutesIso(15, base)).toBe('2026-12-05T15:15:00.000Z');
    expect(addMinutesIso(60, base)).toBe('2026-12-05T16:00:00.000Z');
  });

  it('formats an action log into plain text for clipboard copy', () => {
    const ts = '2026-12-05T15:43:00.000Z';
    const nextDue = '2026-12-05T17:00:00.000Z';
    const formatted = formatActionLogForCopy('Ticket 223432 - Outlook not working', {
      actionType: 'Emailed Customer',
      summary: 'Sent O365 credential reset link.',
      timestamp: ts,
      nextActionDue: nextDue,
    });

    expect(formatted).toBe(
      `[Emailed Customer] Ticket 223432 - Outlook not working\n${formatCopyDateTime(ts)}\nSent O365 credential reset link.\n[Next action due: ${formatCopyDateTime(nextDue)}]`
    );

    const withoutDue = formatActionLogForCopy('Ticket 223432 - Outlook not working', {
      actionType: 'Private Note',
      summary: 'Closed after confirmation.',
      timestamp: ts,
      nextActionDue: null,
    });
    expect(withoutDue).toContain('[Next action due: None]');
  });

  it('formats an entire action audit trail into plain text for export', () => {
    const createdAt = '2026-12-07T09:25:00.000Z';
    const ts1 = '2026-12-07T17:05:00.000Z';
    const due1 = '2026-12-07T18:05:00.000Z';
    const ts2 = '2026-12-07T11:50:00.000Z';

    const formatted = formatActionTrailForCopy(
      {
        type: 'Ticket',
        title: 'Ticket 222125',
        status: 'Waiting',
        createdAt,
      },
      [
        {
          actionType: 'Emailed Customer',
          summary: 'Chased',
          timestamp: ts1,
          nextActionDue: due1,
        },
        {
          actionType: 'Private Note',
          summary: '',
          timestamp: ts2,
          nextActionDue: null,
        },
      ]
    );

    expect(formatted).toBe(
      [
        `[Ticket] Ticket 222125 (Waiting)\nCreated: ${formatCopyDateTime(createdAt)}\nActions: 2`,
        `[Emailed Customer] ${formatCopyDateTime(ts1)}\nChased\n[Next action due: ${formatCopyDateTime(due1)}]`,
        `[Private Note] ${formatCopyDateTime(ts2)}\nPrivate Note\n[Next action due: None]`,
      ].join('\n\n---\n\n')
    );
  });
});
