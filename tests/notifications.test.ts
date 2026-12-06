import { describe, expect, it } from 'vitest';
import { buildNotificationContent } from '../electron/notifications';
import type { OverdueAlert } from '../src/types';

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
      overdueSince: '2026-12-05T16:00:00.000Z',
      elapsedMs: 60_000,
      message: `Next action due on ${longTitle}`,
    };

    const content = buildNotificationContent(alert);
    expect(content.title).toBe(longTitle);
    expect(content.body).toContain('Ticket · Follow-Up Due');
    expect(content.body).toContain(longTitle);
  });
});
