import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ThemeMode, ToastNotificationPayload } from '../types';
import { PulseDeskLogo } from './PulseDeskLogo';

function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(659.25, now, 0.14); // E5
    playTone(880.0, now + 0.1, 0.22); // A5
    setTimeout(() => {
      void ctx.close();
    }, 500);
  } catch {
    // Ignore audio context restrictions
  }
}

function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): 'dark' | 'light' {
  if (mode === 'system') return systemPrefersDark ? 'dark' : 'light';
  return mode;
}

export function ToastNotificationApp() {
  const [payload, setPayload] = useState<ToastNotificationPayload | null>(null);
  const [hovered, setHovered] = useState(false);
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const lastSoundIdRef = useRef<string | null>(null);

  const acceptPayload = useCallback((next: ToastNotificationPayload | null) => {
    if (!next) return;
    setPayload(next);
    if (next.soundEnabled && lastSoundIdRef.current !== next.id) {
      lastSoundIdRef.current = next.id;
      playGentleChime();
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const mode = payload?.themeMode ?? 'dark';
    const resolved = resolveTheme(mode, systemPrefersDark);
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }, [payload?.themeMode, systemPrefersDark]);

  useEffect(() => {
    if (!window.pulsedesk) return;
    void window.pulsedesk.getPendingToast().then(acceptPayload);
    const unsub = window.pulsedesk.onToastPayload(acceptPayload);
    return () => unsub();
  }, [acceptPayload]);

  // Auto-dismiss after 15 seconds unless hovered
  useEffect(() => {
    if (!payload || hovered) return;
    const timer = setTimeout(() => {
      void window.pulsedesk?.dismissToast();
    }, 15_000);
    return () => clearTimeout(timer);
  }, [payload, hovered]);

  const handleDismiss = () => {
    void window.pulsedesk?.dismissToast();
  };

  const handleLogIt = async () => {
    if (!payload || !window.pulsedesk) return;
    if (payload.kind === 'single' && payload.objectId) {
      await window.pulsedesk.openMainWindow(payload.objectId, true);
    } else {
      await window.pulsedesk.openMainWindow(payload.objectId, false);
    }
    await window.pulsedesk.dismissToast();
  };

  const handleSnooze = async (minutes: number) => {
    if (!payload || !window.pulsedesk) return;
    if (payload.kind === 'single' && payload.objectId) {
      await window.pulsedesk.snoozeObject(payload.objectId, minutes);
    } else if (payload.kind === 'batch' && payload.objectIds?.length) {
      await window.pulsedesk.snoozeBatch(payload.objectIds, minutes);
    }
    await window.pulsedesk.dismissToast();
  };

  if (!payload) {
    return <div className="h-screen w-screen bg-transparent" />;
  }

  const isBatch = payload.kind === 'batch';

  return (
    <div
      className="h-screen w-screen bg-transparent p-2 select-none"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="flex h-full w-full flex-col justify-between rounded-xl border border-[var(--pd-border-strong)] bg-[var(--pd-surface)] p-4 text-[var(--pd-text)] shadow-2xl">
        {/* Top Row: Brand + Close */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PulseDeskLogo className="h-[18px] w-[18px] shrink-0" hasOverdue />
              <span className="text-[12.5px] font-medium text-[var(--pd-text)]">
                PulseDesk
              </span>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss notification"
              className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--pd-text-muted)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Title & Body */}
          <div className="mt-2.5">
            <div className="truncate text-[14.5px] font-semibold leading-snug text-[var(--pd-text)]">
              {payload.title}
            </div>
            <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-[var(--pd-text-secondary)]">
              {payload.body}
            </p>
          </div>
        </div>

        {/* Action Buttons Row */}
        {isBatch ? (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void handleLogIt()}
              className="rounded-md bg-[var(--pd-surface-subtle)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
            >
              Open
            </button>
            <button
              type="button"
              onClick={() => void handleSnooze(15)}
              className="rounded-md bg-[var(--pd-surface-subtle)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
            >
              Snooze 15 min
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-md bg-[var(--pd-surface-subtle)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
            >
              Dismiss
            </button>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void handleLogIt()}
              className="rounded-md bg-[var(--pd-surface-subtle)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
            >
              Log it
            </button>
            <button
              type="button"
              onClick={() => void handleSnooze(15)}
              className="rounded-md bg-[var(--pd-surface-subtle)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
            >
              Snooze 15 min
            </button>
            <button
              type="button"
              onClick={() => void handleSnooze(60)}
              className="rounded-md bg-[var(--pd-surface-subtle)] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--pd-text)] transition hover:bg-[var(--pd-surface-hover)]"
            >
              Snooze 1 hour
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
