<p align="left">
  <img src="assets/icon.png" alt="PulseDesk Icon" width="64" align="absmiddle" />
</p>

# PulseDesk

A fast, open-source, local-first Windows desktop work object & follow-up watchdog tracker by **Brackley Dev** — built with **Electron**, **React**, **TypeScript**, and embedded **SQLite** (`sql.js`), and packaged as both a Windows Installer (`PulseDesk-Setup.exe`) and a portable standalone `.exe` (`PulseDesk.exe`).

## Download

Download prebuilt binaries from the repository's **Releases** page (or build them locally using `.\scripts\build-win.ps1`):

- **Windows Installer (`PulseDesk-Setup.exe`)** *(Recommended)* — installs per-user (no admin required), supports choosing a custom install directory, adds Start Menu and Desktop shortcuts, registers in **Settings → Apps → Installed apps**, and enables Launch at Windows startup by default.
- **Portable Single `.exe` (`PulseDesk.exe`)** — run directly with no installation.

## Features

### Work Objects & Dual-Theme Workspace
- **Flexible Work Objects**: Track default types (**Ticket**, **Project**, **Sales Lead**, **Job**, **Internal Task**) or create unlimited custom object types, with 10 quick color swatches plus per-object hex overrides and statuses (**Active**, **Waiting**, **Snoozed**, **Closed**).
- **Hybrid Desktop Navigation**: Left sidebar with a live **Watchdog Health** progress ring, status queue counts (including **Overdue Alerts**), color-coded **Types** filter list, SQLite status indicator, and a **Ctrl+K** Command Palette launcher.
- **Command Header & Dual Layouts**: Top header with live KPI pills (**Overdue**, **Due Soon**, **On Track**, or **All Clear · 0 Overdue**), instant search bar (`/`), **Bento Grid** and **Compact List** view switcher, and a **New Object** (`N`) trigger.
- **Dark, Light & System Themes**: Instant switching between **Dark · Carbon Teal**, **Light · Daylight Desk**, and **System · Match Windows**, persisted in SQLite.

### Watchdog Timers & Persistent Alert Queue
- **1-Second Live Telemetry**: Real-time countdowns, time-since-last-action readouts, completion bars, and semantic traffic-light badges (**OVERDUE**, **DUE SOON** within 15 minutes, **IDLE SOON** at 75% of the idle watchdog threshold, **ON TRACK**, **SNOOZED**, **CLOSED**, and **NO TIMER**).
- **Persistent Alert Queue (`SLA BREACH ALERT`)**: Highlights all overdue follow-ups and idle items at the top of the workspace with 1-click **Log Action**, **+15m**, **+1h**, and **Close** actions.
- **Background Scheduler (5-Second Tick)**: Automatically wakes expired snoozed items back to **Active**, avoids duplicate alert spam per deadline/activity cycle, and syncs live state to the UI.
- **Native Windows Toast Notifications & Tray Badges**: Dispatches click-to-focus Windows Toast notifications (with System Tray balloon fallback), swaps the tray icon to the alert badge variant, sets a Windows taskbar overlay icon, and updates the window title (`(N Overdue) PulseDesk`).

### Pop-Out Detail Tray & Action Audit Trail
- **Slide-Over Detail Tray**: Displays full item metadata alongside **Next Action Due** and **Time Since Last Action** telemetry cards and a quick-action pill bar (**Log Action (`L`)**, **Snooze 15m**, **Snooze 1h**, **Close**, **Edit Details**).
- **Inline Edit & Per-Object Watchdog Override**: Update title, type (or custom type), color override, status, description, or override the idle alert threshold for an individual object (with explicit confirmation before deletion).
- **Chronological Action Audit Trail & 1-Click Copy**: View timestamped action history in a vertical timeline and click **Copy** on any entry to copy a clean plain-text summary block formatted for PSA, ticketing, or CRM paste.

### Quick Action Log & Command Palette
- **Quick Action Log (`L`)**: Log updates categorized as **Worked On**, **Private Note**, **Emailed Customer**, **Called Customer**, or **Chased Confirmation**, press `Ctrl+Enter` to save immediately, set a follow-up timer via 1-click presets (**15m**, **30m**, **1h**, **4h**, **1d**, **Custom**, or **No timer**) with a live target clock readout, and optionally update status (**Active**, **Waiting**, **Closed**).
- **Command Palette (`Ctrl+K`)**: Fuzzy-jump directly to matching work objects or execute instant actions — **Create New Work Object**, **Quick Action Log on Selected Object**, **Snooze All Overdue Alerts by +15m**, **Switch Theme**, **Toggle Bento Grid / Compact List View**, and **Open Watchdog & Desktop Settings**.

### System Tray, Startup & Local Storage
- **System Tray & Single Instance**: Closing the window hides PulseDesk to the system tray (single-instance locked) so watchdog timers keep running silently in the background. Right-click the tray icon to **Open PulseDesk**, **Check Timers Now**, or **Quit PulseDesk**.
- **Windows Startup Integration**: Enabled by default (`Launch at Windows startup`), automatically registering both installed and portable executables so PulseDesk starts silently with Windows.
- **100% Local & Offline**: Embedded WebAssembly SQLite (`sql.js`) with atomic file writes and a strict `'self'` Content Security Policy — zero cloud accounts, telemetry, or external network requests.

## Settings Reference

Open **Settings** from the header gear button, sidebar footer, or Command Palette (`Ctrl+K`). All preferences persist locally in SQLite (`%APPDATA%\PulseDesk\pulsedesk.db`):

| Section | Setting | Default | Description |
| --- | --- | --- | --- |
| Appearance | Theme & Colour Scheme | `Dark · Carbon Teal` | Switch between **Dark · Carbon Teal**, **Light · Daylight Desk**, and **System · Match Windows** |
| Appearance | Layout View Mode | `Bento Grid` | Toggle between **Bento Grid** cards and **Compact List** rows (persisted in SQLite) |
| Watchdog | Default Idle Alert Threshold | `1h` (60 min) | Idle timeout (`30m`, `1h`, `2h`, `4h`, or `Off`) before an active item triggers a Watchdog reminder |
| Object Types | Object Type Colours | `Ticket` `#06B6D4`, `Project` `#6366F1`, `Sales Lead` `#10B981`, `Job` `#8B5CF6`, `Internal Task` `#64748B` | Customize hex colors per object type or click **Add Custom Type** to define new categories |
| Windows Behavior | Notification sound | `On` | Play chime on overdue follow-up alerts |
| Windows Behavior | Keep running in system tray on close | `On` | Hide window to the system tray on close so watchdog timers keep running |
| Windows Behavior | Launch at Windows startup | `On` | Register PulseDesk with Windows startup apps when signing in |
| Diagnostics | Send Test Notification | — | Dispatch a test Windows Toast / Tray notification alongside live Toast & System Tray previews |

## Keyboard Shortcuts

| Shortcut | Where | Action |
| --- | --- | --- |
| `Ctrl+K` (`Cmd+K`) | Global (In-App) | Open / close the Command Palette |
| `N` | Dashboard | Create a new work object |
| `L` | Dashboard / Detail Tray | Open Quick Action Log for the selected or open object |
| `J` / `K` or `↓` / `↑` | Dashboard | Move selection down / up |
| `Enter` | Dashboard / Command Palette | Open selected object detail tray or run selected command |
| `/` | Dashboard | Focus the search bar |
| `Ctrl+Enter` | Quick Action Log | Save the action log immediately |
| `Esc` | Modals / Detail Tray / Settings | Close the active palette, modal, detail tray, or settings view |

## Building on Windows (Installer & Portable `.exe`)

Requires [Node.js 20+ (22 LTS recommended)](https://nodejs.org/) on Windows 10/11:

```powershell
# Install dependencies and run PulseDesk in development mode
npm install
npm run dev

# Run TypeScript checks and unit tests
npm run typecheck
npm test

# Build icons, test, compile, and package BOTH PulseDesk-Setup.exe and PulseDesk.exe
.\scripts\build-win.ps1

# Optional flags for scripts\build-win.ps1:
#   -PortableOnly   Build only portable PulseDesk.exe
#   -SkipInstall    Skip npm install / npm ci
#   -NoPause        Exit without waiting for Enter (used in CI)
```

Packaged binaries are written to `release\PulseDesk-Setup.exe` and `release\PulseDesk.exe`. The PowerShell build script automatically generates application/tray icons from `assets\logo-source.png` and includes recovery from Electron's cached Windows archive if `extract-zip` exits early.

## Data & Database Location

- **SQLite Database**: `%APPDATA%\PulseDesk\pulsedesk.db` (stores work objects, action audit logs, and app settings). Upgrading or uninstalling via `PulseDesk-Setup.exe` preserves your database.

## GitHub Actions CI & Releases

Pushing to `main` triggers [.github/workflows/build.yml](.github/workflows/build.yml) on `windows-latest`, which automatically installs dependencies, runs `npm run typecheck` and `npm test`, builds both `PulseDesk-Setup.exe` and `PulseDesk.exe` via `.\scripts\build-win.ps1 -NoPause`, and uploads them as workflow artifacts. Pushing a version tag (e.g. `git tag v1.0.0 && git push origin v1.0.0`) automatically creates a GitHub Release with `PulseDesk-Setup.exe` and `PulseDesk.exe` attached.

## License

[MIT](LICENSE) — Copyright (c) 2026 Brackley Dev
