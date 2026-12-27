import crypto from 'node:crypto';
import fs from 'node:fs';
import { Notification } from 'electron';
import type {
  ActionLog,
  AppSettings,
  OverdueAlert,
  ToastNotificationPayload,
  WorkObject,
} from '../src/types';

const activeNotifications = new Set<Notification>();

export interface NotificationContext {
  object?: WorkObject | null;
  latestLog?: ActionLog | null;
}

export interface NotificationDispatcherOptions {
  iconPath?: string;
  onSelectObject?: (objectId: string, focusLog?: boolean) => void;
  onShowCustomToast?: (payload: ToastNotificationPayload) => boolean;
  onFallbackBalloon?: (title: string, content: string) => void;
}

export function buildNotificationContent(
  alert: OverdueAlert,
  context?: NotificationContext
): { title: string; body: string } {
  const clientName = context?.object?.client?.trim() ?? '';
  const leadSentence =
    alert.reason === 'due'
      ? clientName
        ? `Follow-up due for ${clientName}.`
        : 'Follow-up due.'
      : clientName
        ? `No recent update for ${clientName}.`
        : 'No recent update.';

  const lastSummary = context?.latestLog?.summary?.trim() ?? '';
  const body = lastSummary
    ? `${leadSentence} Last time: ${lastSummary}`
    : `${leadSentence} ${alert.type} · ${alert.reason === 'due' ? 'Follow-Up Due' : 'Idle Watchdog'} — ${alert.message}`;

  // Put the full object title in the Toast header so nothing truncates it behind a prefix
  return {
    title: alert.title,
    body,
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
  private readonly onSelectObject?: (objectId: string, focusLog?: boolean) => void;
  private readonly onShowCustomToast?: (payload: ToastNotificationPayload) => boolean;
  private readonly onFallbackBalloon?: (title: string, content: string) => void;

  constructor(options: NotificationDispatcherOptions = {}) {
    this.iconPath = options.iconPath;
    this.onSelectObject = options.onSelectObject;
    this.onShowCustomToast = options.onShowCustomToast;
    this.onFallbackBalloon = options.onFallbackBalloon;
  }

  sendOverdueAlert(
    alert: OverdueAlert,
    settings: AppSettings,
    context?: NotificationContext
  ): boolean {
    const { title, body } = buildNotificationContent(alert, context);
    if (this.onShowCustomToast) {
      const shown = this.onShowCustomToast({
        id: crypto.randomUUID(),
        kind: 'single',
        objectId: alert.objectId,
        title,
        body,
        soundEnabled: settings.soundEnabled,
        themeMode: settings.themeMode,
      });
      if (shown) return true;
    }

    return this.dispatchNative(title, body, settings, () => {
      this.onSelectObject?.(alert.objectId, true);
    });
  }

  sendBatchDigest(alerts: OverdueAlert[], settings: AppSettings): boolean {
    if (alerts.length === 0) return false;
    if (alerts.length === 1) {
      return this.sendOverdueAlert(alerts[0], settings);
    }
    const { title, body } = buildBatchNotificationContent(alerts);
    if (this.onShowCustomToast) {
      const shown = this.onShowCustomToast({
        id: crypto.randomUUID(),
        kind: 'batch',
        objectId: alerts[0].objectId,
        objectIds: alerts.map((a) => a.objectId),
        title,
        body,
        soundEnabled: settings.soundEnabled,
        themeMode: settings.themeMode,
      });
      if (shown) return true;
    }

    return this.dispatchNative(title, body, settings, () => {
      this.onSelectObject?.(alerts[0].objectId, false);
    });
  }

  sendTest(settings: AppSettings): { ok: boolean; method: string; error?: string } {
    const title = 'VPN drops every few minutes';
    const body =
      'Follow-up due for Harbour Dental. Last time: Priya says it drops when the card machine is used.';

    if (this.onShowCustomToast) {
      const shown = this.onShowCustomToast({
        id: crypto.randomUUID(),
        kind: 'test',
        title,
        body,
        soundEnabled: settings.soundEnabled,
        themeMode: settings.themeMode,
      });
      if (shown) {
        return { ok: true, method: 'PulseDesk notification' };
      }
    }

    if (!Notification.isSupported()) {
      if (this.onFallbackBalloon) {
        this.onFallbackBalloon(title, body);
        return { ok: true, method: 'tray-balloon' };
      }
      return { ok: false, method: 'none', error: 'OS notifications not supported' };
    }

    this.dispatchNative(title, body, settings);
    return { ok: true, method: 'toast' };
  }

  private dispatchNative(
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
