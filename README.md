<p align="left">
  <img src="assets/icon.png" alt="PulseDesk Icon" width="64" align="absmiddle" />
</p>

# PulseDesk

[![Download PulseDesk Installer](https://img.shields.io/badge/Download-Windows%20installer-blue)](https://github.com/nova-jb-dev/PulseDesk/releases/latest/download/PulseDesk-Setup.exe)
[![Download Portable EXE](https://img.shields.io/badge/Download-Portable%20EXE-1E293B)](https://github.com/nova-jb-dev/PulseDesk/releases/latest/download/PulseDesk.exe)

**PulseDesk** (Brackley Dev) is a local-first Windows desktop follow-up tracker for tickets, projects, sales leads, jobs, and internal tasks:

1. **See your day at a glance** — track overdue, next-hour, later-today, and future follow-ups across a collapsible day timeline and switchable **List** and **Board** views
2. **Log updates in seconds** — write what happened inline, set your next follow-up (or tick *I'm waiting on someone else*), and copy single entries or the full timestamped history for your PSA or CRM
3. **Quiet-item & working-hours reminders** — get nudged only when items with no follow-up go quiet, and hold overnight or weekend alerts until your next working day starts as one combined notification
4. **Stay in flow from the tray** — left-click the system tray icon to snooze overdue items or quick-add a new item due in 1 hour, and act directly from corner notifications (**Log it**, **Snooze 15 min**, **Snooze 1 hour**)

Built with **Electron**, **React**, **TypeScript**, and embedded **SQLite** (`sql.js`) — 100% local, zero telemetry, zero cloud accounts.

---

## Screenshots

| Today — List View (Dark) | Today — List View (Light) |
| --- | --- |
| ![Today List View Dark](docs/screenshots/01-today-dark.png) | ![Today List View Light](docs/screenshots/02-today-light.png) |

| Today — Board View | Settings |
| --- | --- |
| ![Today Board View](docs/screenshots/03-board.png) | ![Settings](docs/screenshots/04-settings.png) |

| System Tray Popover | Actionable Notification |
| --- | --- |
| ![System Tray Popover](docs/screenshots/05-tray-popover.png) | ![Actionable Notification](docs/screenshots/06-notification.png) |

All screenshots live in [docs/screenshots/](docs/screenshots/).

---

## Privacy & What Touches the Network

PulseDesk is designed so **your work items, client names, and notes never leave your machine**:

- **No accounts, no cloud sync, no telemetry, no crash reporting, no auto-update checks.**
- **Zero network requests:** PulseDesk runs with a strict `'self'` Content Security Policy and never contacts external servers during normal usage.
- **Local storage only:**
  - Embedded SQLite database (items, action history, and preferences): `%APPDATA%\PulseDesk\pulsedesk.db`.
  - Click **Settings → Your data → Open folder** at any time to open Windows Explorer directly to your database file for backup or transfer.

---

## Features & Shortcuts

### Day Timeline, List & Board Views
- **Collapsible day timeline:** Maps your working day across the top with a live `now` marker, amber overdue dots, teal upcoming dots, hollow snoozed rings, and activity ticks. Minimise it to a slim dot bar right from the dashboard or hide it completely in Settings.
- **Split master-detail List view:** Groups items by time horizon (**Overdue** with one-click **Snooze all 15 min**, **Next hour**, **Later today**, **Not today**) with calm minute/hour timing and a persistent right-hand detail & quick-log panel.
- **4-column Board view:** Shows **Overdue**, **Next hour**, **Later today**, and **Not today** side by side; clicking any card opens the detail panel alongside the board (`Esc` or **Close panel** returns to all four columns).
- **Unified `Ctrl+K` command palette:** Search across **both open and closed items** by title, client, type, or notes, or run commands (New item, List/Board, Timeline minimise/hide, Theme switch, Snooze all overdue, Settings, User guide).

### Inline Logging, Working Hours, Tray & Guide
- **Inline quick-log & copyable audit trail:** Log updates (`Worked on`, `Emailed`, `Called`, `Chased`, `Private note`) with preset follow-ups (`15 min`, `30 min`, `1 hour`, `4 hours`, `1 day`, `Set time`, `None`), live reminder preview, **I'm waiting on someone else**, and one-click **Copy** / **Copy all** history export.
- **Smart reminder rules:** A scheduled follow-up time always wins over quiet-item nudges. Enable **Only remind me in working hours** (`Mon–Sun`, custom start/end times) so anything due overnight waits and arrives as one notification when your day starts.
- **System tray popover & actionable notifications:** Left-click the tray icon to inspect overdue items, snooze by **15 min**, or quick-add a new item using your chosen default type. Actionable corner notifications show the client and last note with **Log it**, **Snooze 15 min**, and **Snooze 1 hour** buttons.
- **Built-in User guide (`?`):** Click `?` in the top bar for an in-app guide with a sticky scroll-spy table of contents.

### Keyboard Shortcuts

| Shortcut | Where | Action |
| --- | --- | --- |
| `Ctrl+K` | Global (In-App) | Find any item (open or closed) or run a command |
| `N` | Dashboard | Open the New item panel |
| `L` | Dashboard | Jump straight into the **What happened?** log box |
| `J` / `K` or `↓` / `↑` | Dashboard | Move selection down / up |
| `Ctrl+Enter` | Inline Logger / New Item | Save update (`Log it`) or add the new item |
| `Esc` | Palette / Panels / Subpages | Close palette, cancel New item, hide Board panel, or return to Today |

---

## Settings Reference

Open **Settings** from the sliders icon in the top bar or `Ctrl+K`. Changes save immediately to `%APPDATA%\PulseDesk\pulsedesk.db`:

| Group | Setting | Default | Description |
| --- | --- | --- | --- |
| **Reminders** | Remind me about quiet items after | `1 hour` | `30 min`, `1 hour`, `2 hours`, `4 hours`, or `Never` — applies only to items with no follow-up set |
| | Only remind me in working hours | `On` (`Mon–Fri`, `08:00–18:00`) | Holds overnight/weekend alerts and delivers them as one notification when working hours start; also sets the Day Timeline range |
| | Play a sound | `On` | Plays a subtle chime when a notification appears |
| | Check that Windows is showing notifications | `Send a test` | Dispatches a live preview of PulseDesk's actionable notification |
| **Types** | Type colours & custom types | `Ticket`, `Project`, `Sales Lead`, `Job`, `Internal Task` | Click any colour swatch to customise, see live open item counts, or add custom types |
| | Default type when adding from system tray | `Ticket` | Item type used by the quick-add box in the tray popover |
| **Appearance** | Theme | `Dark` | `Match Windows`, `Dark`, or `Light` |
| | Layout | `List` | `List` or `Board` |
| | Show my day across the top | `On` | Show or completely hide the Day Timeline strip |
| **Starting up** | Start with Windows | `On` | Launch PulseDesk automatically when signing in to Windows |
| | Keep reminding me after I close the window | `On` | Hide to the system tray on close so reminders keep running |
| **Your data** | Database folder | `%APPDATA%\PulseDesk\pulsedesk.db` | **Open folder** opens Windows Explorer straight to your database |

---

## Building from Source (Clean Clone)

### Prerequisites

- **Windows 10 / 11** with [Node.js 20+ (22 LTS recommended)](https://nodejs.org/)

### 1. Run Typecheck & Tests

```powershell
npm install
npm run typecheck
npm test
```

### 2. Build Portable Single `.exe` & Installer

```powershell
# Generates icons, runs typecheck & tests, builds renderer + Electron, and packages both binaries
.\scripts\build-win.ps1

# Optional flags:
#   -PortableOnly   Build only portable PulseDesk.exe
#   -SkipInstall    Skip npm install / npm ci
#   -NoPause        Exit without waiting for Enter (used in CI)
```

Outputs:
- `release\PulseDesk-Setup.exe`
- `release\PulseDesk.exe`

---

## Installing, Updating & Uninstalling on Windows

### Download
- **Installer (recommended):** Download [**PulseDesk-Setup.exe**](https://github.com/nova-jb-dev/PulseDesk/releases/latest/download/PulseDesk-Setup.exe).
- **Portable:** Download [**PulseDesk.exe**](https://github.com/nova-jb-dev/PulseDesk/releases/latest/download/PulseDesk.exe) and run it directly with no installation.

### Install
- **Unsigned app warning:** Release `.exe` and setup builds are not Authenticode-signed, so Microsoft Defender SmartScreen may show **"Windows protected your PC"**. Click *More info* → *Run anyway* only after verifying you downloaded it from this repository's [latest release page](https://github.com/nova-jb-dev/PulseDesk/releases/latest) (or built it yourself).
- **Run `PulseDesk-Setup.exe`:**
  - Installs **per-user only** (no admin prompt) and lets you choose the install directory.
  - Adds Start Menu and Desktop shortcuts and enables **Start with Windows** by default so follow-up reminders stay active.

### Update
- Right-click the PulseDesk tray icon and choose **Quit PulseDesk**, then run the newer `PulseDesk-Setup.exe` (or replace the portable `PulseDesk.exe`). Your items, history, and settings in `%APPDATA%\PulseDesk\pulsedesk.db` are preserved automatically.

### Uninstall
- Open **Settings → Apps → Installed apps**, find **PulseDesk**, and choose **Uninstall**.
- Your database in `%APPDATA%\PulseDesk\pulsedesk.db` stays intact unless you delete it manually.

---

## Licence

- **PulseDesk:** [MIT License](LICENSE) — `Copyright (c) 2026 Brackley Dev`
