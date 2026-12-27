import { useEffect, useRef, useState } from 'react';
import guideBoardImg from '../assets/guide/guide-board.png';
import guideNotificationImg from '../assets/guide/guide-notification.png';
import guideRemindersImg from '../assets/guide/guide-reminders.png';
import guideTodayHistoryImg from '../assets/guide/guide-today-history.png';
import guideTrayImg from '../assets/guide/guide-tray.png';

interface GuideSectionMeta {
  id: string;
  title: string;
}

const GUIDE_SECTIONS: GuideSectionMeta[] = [
  { id: 'quick-start', title: 'Quick start' },
  { id: 'your-day-timeline', title: 'Your day timeline' },
  { id: 'list-and-board', title: 'List and Board views' },
  { id: 'adding-and-logging', title: 'Adding and logging items' },
  { id: 'waiting-and-snoozing', title: 'Waiting, snoozing and closing' },
  { id: 'quiet-and-working-hours', title: 'Quiet items and working hours' },
  { id: 'notifications-and-tray', title: 'Notifications and the system tray' },
  { id: 'types-and-appearance', title: 'Types and appearance' },
  { id: 'keyboard-shortcuts', title: 'Keyboard shortcuts' },
  { id: 'if-something-isnt-right', title: "If something isn't right" },
  { id: 'your-data', title: 'Your data' },
];

export function UserGuideView() {
  const [activeId, setActiveId] = useState<string>(GUIDE_SECTIONS[0].id);
  const contentRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;

    const handleScroll = () => {
      const containerTop = container.getBoundingClientRect().top;
      let current = GUIDE_SECTIONS[0].id;

      for (const sec of GUIDE_SECTIONS) {
        const el = sectionRefs.current[sec.id];
        if (!el) continue;
        const offset = el.getBoundingClientRect().top - containerTop;
        if (offset <= 88) {
          current = sec.id;
        }
      }

      // If scrolled to the very bottom, highlight the final section
      if (
        container.scrollHeight - container.scrollTop - container.clientHeight <
        24
      ) {
        current = GUIDE_SECTIONS[GUIDE_SECTIONS.length - 1].id;
      }

      setActiveId(current);
    };

    handleScroll();
    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToSection = (id: string) => {
    setActiveId(id);
    const el = sectionRefs.current[id];
    const container = contentRef.current;
    if (!el || !container) return;
    const top =
      el.getBoundingClientRect().top -
      container.getBoundingClientRect().top +
      container.scrollTop -
      24;
    container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Left Sticky Table of Contents (RecordReport style) */}
      <aside
        aria-label="User guide sections"
        className="w-[248px] shrink-0 overflow-y-auto border-r border-[var(--pd-border)] bg-[var(--pd-surface-subtle)]/45 px-5 py-7 dark:bg-[var(--pd-topbar)]/45"
      >
        <h1 className="font-heading mb-5 px-2.5 text-[22px] font-bold tracking-tight text-[var(--pd-text)]">
          User guide
        </h1>

        <nav className="space-y-0.5">
          {GUIDE_SECTIONS.map((sec) => {
            const active = activeId === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollToSection(sec.id)}
                className={`block w-full rounded-md px-3 py-2 text-left text-[13.5px] leading-snug transition ${
                  active
                    ? 'bg-[var(--pd-accent-soft)] font-semibold text-[var(--pd-text)]'
                    : 'text-[var(--pd-text-secondary)] hover:bg-[var(--pd-surface-hover)] hover:text-[var(--pd-text)]'
                }`}
              >
                {sec.title}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Right Scrollable Reading Pane */}
      <div
        ref={contentRef}
        className="flex-1 overflow-y-auto px-8 py-8 md:px-14"
      >
        <div className="max-w-[680px] space-y-12 pb-24 text-[14px] leading-relaxed text-[var(--pd-text-secondary)]">
          {/* Quick start */}
          <section
            id="quick-start"
            ref={(el) => {
              sectionRefs.current['quick-start'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              Quick start
            </h2>
            <ol className="list-decimal space-y-2.5 pl-5">
              <li>
                Choose <strong className="text-[var(--pd-text)]">New item</strong>{' '}
                (or press <kbd className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface)] px-1.5 py-0.5 text-[12px] text-[var(--pd-text)]">N</kbd>), type what needs doing, optionally add a client, pick a type, and choose when you want to follow up.
              </li>
              <li>
                Your items are grouped by time:{' '}
                <strong className="text-[var(--pd-text)]">Overdue</strong>,{' '}
                <strong className="text-[var(--pd-text)]">Next hour</strong>,{' '}
                <strong className="text-[var(--pd-text)]">Later today</strong>, and{' '}
                <strong className="text-[var(--pd-text)]">Not today</strong>.
              </li>
              <li>
                Select any item to view its notes, snooze it, or log what happened right inside the right-hand panel.
              </li>
              <li>
                When you log an update, set your next follow-up time (or tick{' '}
                <strong className="text-[var(--pd-text)]">I&apos;m waiting on someone else</strong>) and choose{' '}
                <strong className="text-[var(--pd-text)]">Log it</strong>.
              </li>
              <li>
                Use <strong className="text-[var(--pd-text)]">Copy</strong> or{' '}
                <strong className="text-[var(--pd-text)]">Copy all</strong> in{' '}
                <strong className="text-[var(--pd-text)]">History</strong> to paste a clean timestamped summary straight into your ticketing system or CRM.
              </li>
              <li>
                Close the window whenever you want it out of the way — PulseDesk stays in the system tray and reminds you when follow-ups come due.
              </li>
            </ol>
            <p className="mt-4">
              PulseDesk runs completely locally on your PC. There are no accounts, no cloud sync, and no background network requests.
            </p>
          </section>

          {/* Your day timeline */}
          <section
            id="your-day-timeline"
            ref={(el) => {
              sectionRefs.current['your-day-timeline'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              Your day timeline
            </h2>
            <p>
              The strip across the top shows your working day from start to finish (matching the working hours you set in{' '}
              <strong className="text-[var(--pd-text)]">Settings</strong>). The vertical line marks the current time.
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                <strong className="text-[var(--pd-text)]">Amber dots left of now</strong> are overdue items or quiet items that need attention.
              </li>
              <li>
                <strong className="text-[var(--pd-text)]">Filled teal dots right of now</strong> are follow-ups coming up later today.
              </li>
              <li>
                <strong className="text-[var(--pd-text)]">Hollow rings right of now</strong> are snoozed items waiting to wake up.
              </li>
              <li>
                <strong className="text-[var(--pd-text)]">Small ticks along the bottom edge</strong> show when you last logged updates earlier today.
              </li>
            </ul>
            <p className="mt-3">
              Click any dot or label to jump straight to that item. Use the small chevron in the top-right corner of the timeline to{' '}
              <strong className="text-[var(--pd-text)]">minimise</strong> it to a slim dot bar, or turn off{' '}
              <strong className="text-[var(--pd-text)]">Show my day across the top</strong> in{' '}
              <strong className="text-[var(--pd-text)]">Settings</strong> to remove it completely.
            </p>
          </section>

          {/* List and Board views */}
          <section
            id="list-and-board"
            ref={(el) => {
              sectionRefs.current['list-and-board'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              List and Board views
            </h2>
            <p>
              Switch between <strong className="text-[var(--pd-text)]">List</strong> and{' '}
              <strong className="text-[var(--pd-text)]">Board</strong> at the top right of the workspace (or via{' '}
              <kbd className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface)] px-1.5 py-0.5 text-[12px] text-[var(--pd-text)]">Ctrl+K</kbd>). Your choice is remembered automatically.
            </p>
            <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--pd-border)]">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text)]">
                    <th className="px-3.5 py-2.5 font-semibold">View</th>
                    <th className="px-3.5 py-2.5 font-semibold">Best for</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pd-border)]">
                  <tr>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pd-text)]">List</td>
                    <td className="px-3.5 py-2.5">
                      Working steadily through your queue with the selected item and inline logger always open on the right.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pd-text)]">Board</td>
                    <td className="px-3.5 py-2.5">
                      Seeing Overdue, Next hour, Later today, and Not today side by side. Click any card to open its panel, and press{' '}
                      <kbd className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface)] px-1 py-0.5 text-[11px] text-[var(--pd-text)]">Esc</kbd>{' '}
                      or choose <strong className="text-[var(--pd-text)]">Close panel</strong> to return to all four columns.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3">
              Use the status tabs (<strong className="text-[var(--pd-text)]">Open</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Waiting</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Snoozed</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Closed</strong>) and the{' '}
              <strong className="text-[var(--pd-text)]">All types</strong> dropdown to narrow the view. Need to find a closed item quickly? Press{' '}
              <kbd className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface)] px-1.5 py-0.5 text-[12px] text-[var(--pd-text)]">Ctrl+K</kbd> — search checks both open and closed items.
            </p>
            <figure className="mt-4">
              <img
                src={guideBoardImg}
                alt="Board view showing Overdue, Next hour, Later today, and Not today columns"
                className="w-full rounded-lg border border-[var(--pd-border)] shadow-sm"
              />
              <figcaption className="mt-2 text-[12px] text-[var(--pd-text-muted)]">
                Board view groups open items across four time horizons.
              </figcaption>
            </figure>
          </section>

          {/* Adding and logging items */}
          <section
            id="adding-and-logging"
            ref={(el) => {
              sectionRefs.current['adding-and-logging'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              Adding and logging items
            </h2>
            <p>
              Every item has a short title (<strong className="text-[var(--pd-text)]">What needs doing?</strong>), an optional{' '}
              <strong className="text-[var(--pd-text)]">Client</strong> (leave blank for internal work — previous client names autocomplete as you type), a{' '}
              <strong className="text-[var(--pd-text)]">Type</strong>, optional{' '}
              <strong className="text-[var(--pd-text)]">Notes</strong>, and a{' '}
              <strong className="text-[var(--pd-text)]">First follow-up</strong> time.
            </p>
            <p className="mt-3">
              When you make progress on an item, type a line or two into{' '}
              <strong className="text-[var(--pd-text)]">What happened?</strong> (press{' '}
              <kbd className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface)] px-1.5 py-0.5 text-[12px] text-[var(--pd-text)]">L</kbd> to jump straight there), choose whether you{' '}
              <strong className="text-[var(--pd-text)]">Worked on</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Emailed</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Called</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Chased</strong>, or wrote a{' '}
              <strong className="text-[var(--pd-text)]">Private note</strong>, pick when to follow up again, and press{' '}
              <strong className="text-[var(--pd-text)]">Log it</strong> (or{' '}
              <kbd className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface)] px-1.5 py-0.5 text-[12px] text-[var(--pd-text)]">Ctrl+Enter</kbd>).
            </p>
            <p className="mt-3">
              Each update is saved to <strong className="text-[var(--pd-text)]">History</strong> with a timestamp. Click{' '}
              <strong className="text-[var(--pd-text)]">Copy</strong> on a single entry or{' '}
              <strong className="text-[var(--pd-text)]">Copy all</strong> for the full audit trail formatted as plain text.
            </p>
            <figure className="mt-4">
              <img
                src={guideTodayHistoryImg}
                alt="List view with the inline logger and History Copy / Copy all highlighted"
                className="w-full rounded-lg border border-[var(--pd-border)] shadow-sm"
              />
              <figcaption className="mt-2 text-[12px] text-[var(--pd-text-muted)]">
                Log updates inline and use Copy or Copy all in History to paste into your ticketing system or CRM.
              </figcaption>
            </figure>
          </section>

          {/* Waiting, snoozing and closing */}
          <section
            id="waiting-and-snoozing"
            ref={(el) => {
              sectionRefs.current['waiting-and-snoozing'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              Waiting, snoozing and closing
            </h2>
            <div className="overflow-x-auto rounded-lg border border-[var(--pd-border)]">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text)]">
                    <th className="px-3.5 py-2.5 font-semibold">State</th>
                    <th className="px-3.5 py-2.5 font-semibold">How it behaves</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pd-border)]">
                  <tr>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pd-text)]">Waiting</td>
                    <td className="px-3.5 py-2.5">
                      Tick <strong className="text-[var(--pd-text)]">I&apos;m waiting on someone else</strong> when logging an update. The item stays in <strong className="text-[var(--pd-text)]">Open</strong> and appears under the <strong className="text-[var(--pd-text)]">Waiting</strong> tab, and will still remind you when its follow-up time arrives.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pd-text)]">Snoozed</td>
                    <td className="px-3.5 py-2.5">
                      Use <strong className="text-[var(--pd-text)]">Snooze 15 min</strong> or <strong className="text-[var(--pd-text)]">1 hour</strong> (or <strong className="text-[var(--pd-text)]">Snooze all 15 min</strong> on the Overdue header) to push reminders back cleanly. When the snooze ends, the item wakes automatically.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pd-text)]">Closed</td>
                    <td className="px-3.5 py-2.5">
                      Choose <strong className="text-[var(--pd-text)]">Close item</strong> once finished. Closed items stop reminding you and move to the <strong className="text-[var(--pd-text)]">Closed</strong> tab, where you can still inspect history, copy notes, or <strong className="text-[var(--pd-text)]">Reopen</strong> them.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Quiet items and working hours */}
          <section
            id="quiet-and-working-hours"
            ref={(el) => {
              sectionRefs.current['quiet-and-working-hours'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              Quiet items and working hours
            </h2>
            <p>
              <strong className="text-[var(--pd-text)]">Quiet items.</strong> In{' '}
              <strong className="text-[var(--pd-text)]">Settings → Reminders</strong>, you can ask PulseDesk to nudge you when an item with{' '}
              <strong className="text-[var(--pd-text)]">no follow-up set</strong> hasn&apos;t been updated for 30 minutes, 1 hour, 2 hours, or 4 hours. If you have set a follow-up time, that time always wins — PulseDesk will never interrupt you early.
            </p>
            <p className="mt-3">
              You can also override the quiet reminder for a single item under{' '}
              <strong className="text-[var(--pd-text)]">Edit</strong> (leave blank to use the default, or enter <code className="font-mono-num text-[12.5px] text-[var(--pd-text)]">0</code> to turn it off for that item).
            </p>
            <p className="mt-3">
              <strong className="text-[var(--pd-text)]">Working hours.</strong> Turn on{' '}
              <strong className="text-[var(--pd-text)]">Only remind me in working hours</strong> and pick your working days and times (for example, Mon–Fri, 08:00 to 18:00). Anything that falls due overnight or on a weekend waits quietly and arrives as one single notification when your next working day begins.
            </p>
            <figure className="mt-4">
              <img
                src={guideRemindersImg}
                alt="Settings Reminders section highlighting quiet items and working hours"
                className="w-full rounded-lg border border-[var(--pd-border)] shadow-sm"
              />
              <figcaption className="mt-2 text-[12px] text-[var(--pd-text-muted)]">
                Quiet-item threshold and working-hours schedule in Settings → Reminders.
              </figcaption>
            </figure>
          </section>

          {/* Notifications and the system tray */}
          <section
            id="notifications-and-tray"
            ref={(el) => {
              sectionRefs.current['notifications-and-tray'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              Notifications and the system tray
            </h2>
            <p>
              When an item becomes overdue during working hours, PulseDesk shows a notification with the item title, client, and your last note, along with quick actions to jump straight in or snooze it. The PulseDesk icon in your system tray also shifts its top-right dot to warm amber whenever anything is overdue.
            </p>
            <p className="mt-3">
              With <strong className="text-[var(--pd-text)]">Keep reminding me after I close the window</strong> turned on, closing the main window hides PulseDesk to the system tray so timers keep running silently. Left-click the tray icon for a quick overview with inline{' '}
              <strong className="text-[var(--pd-text)]">15 min</strong> snooze buttons and a bottom quick-add box (you can pick its default item type under{' '}
              <strong className="text-[var(--pd-text)]">Settings → Types</strong>). Right-click the tray icon to open PulseDesk, check timers immediately, or quit completely.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <figure>
                <img
                  src={guideTrayImg}
                  alt="System tray popover window showing overdue items, 15 min snooze buttons, and quick-add box"
                  className="w-full rounded-lg border border-[var(--pd-border)] shadow-sm"
                />
                <figcaption className="mt-2 text-[12px] text-[var(--pd-text-muted)]">
                  Left-click the tray icon to snooze overdue items or quick-add a new one.
                </figcaption>
              </figure>
              <figure>
                <img
                  src={guideNotificationImg}
                  alt="Actionable notification popup with Log it, Snooze 15 min, and Snooze 1 hour buttons"
                  className="w-full rounded-lg border border-[var(--pd-border)] shadow-sm"
                />
                <figcaption className="mt-2 text-[12px] text-[var(--pd-text-muted)]">
                  Actionable notifications let you jump straight to logging or snooze in one click.
                </figcaption>
              </figure>
            </div>
          </section>

          {/* Types and appearance */}
          <section
            id="types-and-appearance"
            ref={(el) => {
              sectionRefs.current['types-and-appearance'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              Types and appearance
            </h2>
            <p>
              Each type (<strong className="text-[var(--pd-text)]">Ticket</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Project</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Sales lead</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Job</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Internal task</strong>) has its own colour square so you can scan your day at a glance. Open{' '}
              <strong className="text-[var(--pd-text)]">Settings → Types</strong> to click any colour square and change it, or add custom types such as{' '}
              <em>Change request</em> or <em>Onboarding</em>.
            </p>
            <p className="mt-3">
              Under <strong className="text-[var(--pd-text)]">Appearance</strong>, switch between{' '}
              <strong className="text-[var(--pd-text)]">Match Windows</strong>,{' '}
              <strong className="text-[var(--pd-text)]">Dark</strong>, and{' '}
              <strong className="text-[var(--pd-text)]">Light</strong> themes, pick your default layout, and turn the top timeline on or off.
            </p>
          </section>

          {/* Keyboard shortcuts */}
          <section
            id="keyboard-shortcuts"
            ref={(el) => {
              sectionRefs.current['keyboard-shortcuts'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              Keyboard shortcuts
            </h2>
            <div className="overflow-x-auto rounded-lg border border-[var(--pd-border)]">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--pd-border)] bg-[var(--pd-surface-subtle)] text-[var(--pd-text)]">
                    <th className="px-3.5 py-2.5 font-semibold">Shortcut</th>
                    <th className="px-3.5 py-2.5 font-semibold">What it does</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pd-border)]">
                  {[
                    ['Ctrl+K', 'Find any item (open or closed) or run a command'],
                    ['N', 'Open the New item panel'],
                    ['L', 'Focus the What happened? box on the selected item'],
                    ['J / K or ↓ / ↑', 'Move selection down or up through your items'],
                    ['Ctrl+Enter', 'Save your update or add the new item'],
                    ['Esc', 'Close the command palette, cancel New item, hide the Board side panel, or return to Today'],
                  ].map(([shortcut, action]) => (
                    <tr key={shortcut}>
                      <td className="font-mono-num px-3.5 py-2.5 font-semibold text-[var(--pd-text)]">
                        {shortcut}
                      </td>
                      <td className="px-3.5 py-2.5">{action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* If something isn't right */}
          <section
            id="if-something-isnt-right"
            ref={(el) => {
              sectionRefs.current['if-something-isnt-right'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              If something isn&apos;t right
            </h2>
            <div className="space-y-3">
              <p>
                <strong className="text-[var(--pd-text)]">Windows isn&apos;t showing notifications.</strong>{' '}
                Open <strong className="text-[var(--pd-text)]">Settings → Reminders</strong> and click{' '}
                <strong className="text-[var(--pd-text)]">Send a test</strong>. Also check Windows{' '}
                <em>Do not disturb / Focus Assist</em> and make sure PulseDesk is allowed in Windows Settings → System → Notifications.
              </p>
              <p>
                <strong className="text-[var(--pd-text)]">Reminders aren&apos;t popping up right now.</strong>{' '}
                Check <strong className="text-[var(--pd-text)]">Only remind me in working hours</strong> in Settings — if it is outside your selected days or hours, notifications wait until your next working day starts.
              </p>
              <p>
                <strong className="text-[var(--pd-text)]">You can&apos;t find an older finished item.</strong>{' '}
                Switch to the <strong className="text-[var(--pd-text)]">Closed</strong> tab, or press{' '}
                <kbd className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface)] px-1.5 py-0.5 text-[12px] text-[var(--pd-text)]">Ctrl+K</kbd> and type part of its title or client name.
              </p>
            </div>
          </section>

          {/* Your data */}
          <section
            id="your-data"
            ref={(el) => {
              sectionRefs.current['your-data'] = el;
            }}
          >
            <h2 className="font-heading mb-3.5 text-[20px] font-semibold text-[var(--pd-text)]">
              Your data
            </h2>
            <p>
              Everything is stored locally on this computer in a single SQLite database file at{' '}
              <code className="font-mono-num rounded border border-[var(--pd-border)] bg-[var(--pd-surface)] px-1.5 py-0.5 text-[12.5px] text-[var(--pd-text)]">
                %APPDATA%\PulseDesk\pulsedesk.db
              </code>
              . PulseDesk never sends telemetry, analytics, or your work items over the internet.
            </p>
            <p className="mt-3">
              Use <strong className="text-[var(--pd-text)]">Settings → Your data → Open folder</strong> to jump straight to the database folder if you ever want to back it up or copy it to a new PC. Upgrading or uninstalling PulseDesk leaves your database untouched.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
