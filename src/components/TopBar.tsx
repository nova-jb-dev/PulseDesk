import {
  ChevronLeft,
  CircleHelp,
  Copy,
  Minus,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { PulseDeskLogo } from './PulseDeskLogo';

export type ActiveSubpage = 'today' | 'settings' | 'guide';

interface TopBarProps {
  subpage: ActiveSubpage;
  isMaximized: boolean;
  hasOverdue: boolean;
  searchQuery: string;
  hasElectronWindow: boolean;
  usesNativeTitleBarOverlay: boolean;
  onNavigateToday: () => void;
  onOpenCommandPalette: () => void;
  onNewItem: () => void;
  onToggleGuide: () => void;
  onToggleSettings: () => void;
  onWindowMinimize: () => void;
  onWindowToggleMaximize: () => void;
  onWindowClose: () => void;
}

export function TopBar({
  subpage,
  isMaximized,
  hasOverdue,
  searchQuery,
  hasElectronWindow,
  usesNativeTitleBarOverlay,
  onNavigateToday,
  onOpenCommandPalette,
  onNewItem,
  onToggleGuide,
  onToggleSettings,
  onWindowMinimize,
  onWindowToggleMaximize,
  onWindowClose,
}: TopBarProps) {
  const isDashboard = subpage === 'today';

  return (
    <header className="app-drag flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--pd-border)] bg-[var(--pd-topbar)] pl-4 pr-2 select-none">
      {/* Left: Brand + Optional Back to Today */}
      <div className="flex min-w-0 shrink-0 items-center gap-3">
        <button
          type="button"
          onClick={onNavigateToday}
          className="app-no-drag flex items-center gap-2 rounded-md py-1 pr-1 text-left transition hover:opacity-90"
        >
          <PulseDeskLogo className="h-[22px] w-[22px] shrink-0" hasOverdue={hasOverdue} />
          <span className="font-heading text-[15px] font-semibold tracking-tight text-[var(--pd-text)]">
            PulseDesk
          </span>
        </button>

        {!isDashboard && (
          <button
            type="button"
            onClick={onNavigateToday}
            className="app-no-drag inline-flex items-center gap-1 rounded-md px-2 py-1 text-[13px] font-medium text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back to today</span>
          </button>
        )}
      </div>

      {/* Center: Command / Search Trigger (outer flex-1 stays draggable!) */}
      {isDashboard ? (
        <div className="flex flex-1 justify-center px-4">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="app-no-drag flex w-full max-w-[440px] items-center justify-between gap-3 rounded-md border border-[var(--pd-border)] bg-[var(--pd-surface)] px-3.5 py-1.5 text-left text-[13px] transition hover:border-[var(--pd-border-strong)] hover:bg-[var(--pd-surface-subtle)]"
          >
            <span
              className={`truncate ${
                searchQuery.trim()
                  ? 'text-[var(--pd-text)]'
                  : 'text-[var(--pd-text-muted)]'
              }`}
            >
              {searchQuery.trim()
                ? `Filter: ${searchQuery.trim()}`
                : 'Find an item or run a command'}
            </span>
            <kbd className="font-mono-num shrink-0 text-[11px] font-medium text-[var(--pd-text-muted)]">
              Ctrl+K
            </kbd>
          </button>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* Right: Actions + Native Windows TitleBarOverlay Spacer (or fallback controls) */}
      <div className="flex shrink-0 items-center gap-1.5">
        {isDashboard && (
          <button
            type="button"
            onClick={onNewItem}
            className="app-no-drag mr-1 inline-flex items-center rounded-md bg-[var(--pd-accent)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--pd-accent-fg)] transition hover:bg-[var(--pd-accent-hover)]"
          >
            New item
          </button>
        )}

        <button
          type="button"
          onClick={onToggleGuide}
          title="User guide"
          aria-label="User guide"
          aria-pressed={subpage === 'guide'}
          className={`app-no-drag flex h-8 w-8 items-center justify-center rounded-md transition ${
            subpage === 'guide'
              ? 'bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
              : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
          }`}
        >
          <CircleHelp className="h-[17px] w-[17px]" />
        </button>

        <button
          type="button"
          onClick={onToggleSettings}
          title="Settings"
          aria-label="Settings"
          aria-pressed={subpage === 'settings'}
          className={`app-no-drag flex h-8 w-8 items-center justify-center rounded-md transition ${
            subpage === 'settings'
              ? 'bg-[var(--pd-accent-soft)] text-[var(--pd-accent)]'
              : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
          }`}
        >
          <SlidersHorizontal className="h-[16px] w-[16px]" />
        </button>

        {/* On Windows, reserve space for the native DWM titleBarOverlay buttons */}
        {usesNativeTitleBarOverlay ? (
          <div className="h-9 w-[136px] shrink-0" aria-hidden="true" />
        ) : (
          hasElectronWindow && (
            <div className="app-no-drag ml-1 flex items-center border-l border-[var(--pd-border)] pl-1">
              <button
                type="button"
                onClick={onWindowMinimize}
                title="Minimize"
                aria-label="Minimize window"
                className="flex h-9 w-10 items-center justify-center rounded-sm text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onWindowToggleMaximize}
                title={isMaximized ? 'Restore' : 'Maximize'}
                aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
                className="flex h-9 w-10 items-center justify-center rounded-sm text-[var(--pd-text-secondary)] transition hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]"
              >
                {isMaximized ? (
                  <Copy className="h-3 w-3 rotate-180" />
                ) : (
                  <Square className="h-3 w-3" />
                )}
              </button>
              <button
                type="button"
                onClick={onWindowClose}
                title="Close"
                aria-label="Close window"
                className="flex h-9 w-10 items-center justify-center rounded-sm text-[var(--pd-text-secondary)] transition hover:bg-red-600 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        )}
      </div>
    </header>
  );
}
