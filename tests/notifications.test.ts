import { describe, expect, it } from 'vitest';
import {
  buildBatchNotificationContent,
  buildNotificationContent,
} from '../electron/notifications';
import type { ActionLog, OverdueAlert, WorkObject } from '../src/types';

describe('Windows notification payload builders', () => {
  it('puts the entire long object name in the notification title without truncation', () => {
    const longTitle =
      'Ticket 223432 - Outlook & Exchange Autodiscover broken for Finance & Operations team (Urgent VIP Escalation)';

    const alert: OverdueAlert = {
      objectId: 'obj-1',
      title: longTitle,
      type: 'Ticket',
      status: 'Active',
      reason: 'due',
      overdueSince: '2026-12-07T16:00:00.000Z',
      elapsedMs: 60_000,
      message: `Next action due on ${longTitle}`,
    };

    const content = buildNotificationContent(alert);
    expect(content.title).toBe(longTitle);
    expect(content.body).toContain('Ticket · Follow-Up Due');
    expect(content.body).toContain(longTitle);
  });

  it('includes client name and last action log summary when available', () => {
    const alert: OverdueAlert = {
      objectId: 'obj-2',
      title: 'VPN drops every few minutes',
      type: 'Ticket',
      status: 'Active',
      reason: 'due',
      overdueSince: '2026-12-07T10:45:00.000Z',
      elapsedMs: 120_000,
      message: 'Next action due on VPN drops every few minutes',
    };

    const obj: WorkObject = {
      id: 'obj-2',
      type: 'Ticket',
      title: 'VPN drops every few minutes',
      client: 'Harbour Dental',
      description: '',
      status: 'Active',
      customColor: null,
      lastActionAt: '2026-12-07T09:45:00.000Z',
      nextActionDue: '2026-12-07T10:45:00.000Z',
      snoozedUntil: null,
      watchdogMinutes: null,
      dueNotifiedFor: null,
      untouchedNotifiedFor: null,
      createdAt: '2026-12-07T09:00:00.000Z',
      updatedAt: '2026-12-07T09:45:00.000Z',
    };

    const latestLog: ActionLog = {
      id: 'log-1',
      objectId: 'obj-2',
      actionType: 'Called',
      summary: 'Priya says it drops when the card machine is used.',
      timestamp: '2026-12-07T09:45:00.000Z',
      nextActionDue: '2026-12-07T10:45:00.000Z',
    };

    const content = buildNotificationContent(alert, { object: obj, latestLog });
    expect(content.title).toBe('VPN drops every few minutes');
    expect(content.body).toBe(
      'Follow-up due for Harbour Dental. Last time: Priya says it drops when the card machine is used.'
    );
  });

  it('summarises overnight batch digests cleanly into one notification', () => {
    const alerts: OverdueAlert[] = [
      {
        objectId: '1',
        title: 'VPN drops every few minutes',
        type: 'Ticket',
        status: 'Active',
        reason: 'due',
        overdueSince: '2026-12-07T19:00:00.000Z',
        elapsedMs: 1000,
        message: 'due',
      },
      {
        objectId: '2',
        title: 'Send the phone system quote',
        type: 'Sales Lead',
        status: 'Active',
        reason: 'due',
        overdueSince: '2026-12-07T20:00:00.000Z',
        elapsedMs: 1000,
        message: 'due',
      },
      {
        objectId: '3',
        title: 'Order replacement headsets',
        type: 'Internal Task',
        status: 'Active',
        reason: 'untouched',
        overdueSince: '2026-12-07T21:00:00.000Z',
        elapsedMs: 1000,
        message: 'untouched',
      },
      {
        objectId: '4',
        title: 'Port the 40 main numbers',
        type: 'Project',
        status: 'Active',
        reason: 'due',
        overdueSince: '2026-12-07T22:00:00.000Z',
        elapsedMs: 1000,
        message: 'due',
      },
    ];

    const digest = buildBatchNotificationContent(alerts);
    expect(digest.title).toBe('4 overdue follow-ups');
    expect(digest.body).toBe(
      'VPN drops every few minutes, Send the phone system quote, Order replacement headsets, and 1 more'
    );
  });
});
