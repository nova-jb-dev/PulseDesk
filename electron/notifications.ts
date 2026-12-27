import fs from 'node:fs';
import { Notification } from 'electron';
import type { AppSettings, OverdueAlert } from '../src/types';

const activeNotifications = new Set<Notification>();

export interface NotificationDispatcherOptions {
  iconPath?: string;
  onSelectObject?: (objectId: string) => void;
  onFallbackBalloon?: (title: string, content: string) => void;
}

export function buildNotificationContent(
  alert: OverdueAlert
): { title: string; body: string } {
  const statusTag =
    alert.reason === 'due'
      ? `${alert.type} · Follow-Up Due`
      : `${alert.type} · Idle Watchdog`;

  // Put the full object title in the Toast header so Windows never truncates it behind a prefix
  return {
    title: alert.title,
    body: `${statusTag}\n${alert.message}`,
  };
}

export function buildBatchNotificationContent(
  alerts: OverdueAlert[]
): { title: string; body: string } {
  const count = alerts.length;
  const previewNames = alerts.slice(0, 3).map((a) => a.title);
  const remainder = count - previewNames.length;
  const summary =
    remainder > 0
      ? `${previewNames.join(', ')}, and ${remainder} more`
      : previewNames.join(', ');

  return {
    title: `${count} overdue follow-ups`,
    body: summary,
  };
}

export class NotificationDispatcher {
  private readonly iconPath?: string;
  private readonly onSelectObject?: (objectId: string) => void;
  private readonly onFallbackBalloon?: (title: string, content: string) => void;

  constructor(options: NotificationDispatcherOptions = {}) {
    this.iconPath = options.iconPath;
    this.onSelectObject = options.onSelectObject;
    this.onFallbackBalloon = options.onFallbackBalloon;
  }

  sendOverdueAlert(alert: OverdueAlert, settings: AppSettings): boolean {
    const { title, body } = buildNotificationContent(alert);
    return this.dispatch(title, body, settings, () => {
      this.onSelectObject?.(alert.objectId);
    });
  }

  sendBatchDigest(alerts: OverdueAlert[], settings: AppSettings): boolean {
    if (alerts.length === 0) return false;
    if (alerts.length === 1) {
      return this.sendOverdueAlert(alerts[0], settings);
    }
    const { title, body } = buildBatchNotificationContent(alerts);
    return this.dispatch(title, body, settings, () => {
      this.onSelectObject?.(alerts[0].objectId);
    });
  }

  sendTest(settings: AppSettings): { ok: boolean; method: string; error?: string } {
    const title = 'PulseDesk Notification Test — Full Object Name Preview';
    const body =
      'Ticket #1042 · Follow-Up Due\nWindows desktop notifications are active and ready.';

    if (!Notification.isSupported()) {
      if (this.onFallbackBalloon) {
        this.onFallbackBalloon(title, body);
        return { ok: true, method: 'tray-balloon' };
      }
      return { ok: false, method: 'none', error: 'OS notifications not supported' };
    }

    this.dispatch(title, body, settings);
    return { ok: true, method: 'toast' };
  }

  private dispatch(
    title: string,
    body: string,
    settings: AppSettings,
    onClick?: () => void
  ): boolean {
    if (!Notification.isSupported()) {
      this.onFallbackBalloon?.(title, body);
      return Boolean(this.onFallbackBalloon);
    }

    const validIcon =
      this.iconPath && fs.existsSync(this.iconPath) ? this.iconPath : undefined;

    const notification = new Notification({
      title,
      body,
      icon: validIcon,
      silent: !settings.soundEnabled,
      urgency: 'critical',
    });

    activeNotifications.add(notification);

    notification.on('click', () => {
      onClick?.();
    });

    notification.on('failed', (_event, error) => {
      activeNotifications.delete(notification);
      console.error('[PulseDesk] Native toast failed, falling back to tray balloon:', error);
      this.onFallbackBalloon?.(title, body);
    });

    notification.on('close', () => {
      activeNotifications.delete(notification);
    });

    notification.show();
    return true;
  }
}
