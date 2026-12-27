import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import initSqlJs, { Database, SqlJsStatic } from 'sql.js';
import {
  DEFAULT_TYPE_COLORS,
  type ActionLog,
  type AppSettings,
  type CreateActionLogInput,
  type CreateObjectInput,
  type ObjectStatus,
  type ThemeMode,
  type UpdateObjectInput,
  type ViewMode,
  type WorkObject,
} from '../src/types';

export const DEFAULT_SETTINGS: AppSettings = {
  defaultWatchdogMinutes: 60,
  soundEnabled: true,
  minimizeToTrayOnClose: true,
  launchAtStartup: true,
  typeColors: { ...DEFAULT_TYPE_COLORS },
  themeMode: 'dark',
  viewMode: 'list',
  showTimeline: true,
  timelineMinimized: false,
  workingHoursEnabled: true,
  workingDays: [1, 2, 3, 4, 5],
  workingHoursStart: '08:00',
  workingHoursEnd: '18:00',
  trayDefaultType: 'Ticket',
};

function sanitizeClockHHMM(value: string | undefined, fallback: string): string {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return fallback;
  const [h, m] = value.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallback;
  }
  return value;
}

function sanitizeWorkingDays(value: unknown, fallback: number[]): number[] {
  if (!Array.isArray(value)) return [...fallback];
  const unique = Array.from(
    new Set(
      value
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    )
  ).sort((a, b) => a - b);
  return unique;
}

const CURRENT_SCHEMA_VERSION = 3;

export interface PulseDeskDBOptions {
  dbPath: string;
  wasmPath?: string;
}

export class PulseDeskDB {
  private readonly dbPath: string;
  private readonly wasmPath?: string;
  private SQL: SqlJsStatic | null = null;
  private db: Database | null = null;

  constructor(options: PulseDeskDBOptions) {
    this.dbPath = options.dbPath;
    this.wasmPath = options.wasmPath;
  }

  async init(): Promise<void> {
    if (this.db) return;

    const resolvedWasm =
      this.wasmPath ?? require.resolve('sql.js/dist/sql-wasm.wasm');
    const wasmBinary = fs.readFileSync(resolvedWasm);
    this.SQL = await initSqlJs({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) });

    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });

    if (fs.existsSync(this.dbPath)) {
      const fileBuffer = fs.readFileSync(this.dbPath);
      this.db = new this.SQL.Database(new Uint8Array(fileBuffer));
    } else {
      this.db = new this.SQL.Database();
    }

    this.db.run('PRAGMA foreign_keys = ON;');
    this.migrate();
    this.persist();
  }

  private getDatabase(): Database {
    if (!this.db) {
      throw new Error('PulseDeskDB has not been initialized. Call init() first.');
    }
    return this.db;
  }

  private migrate(): void {
    const db = this.getDatabase();
    const versionRow = db.exec('PRAGMA user_version;');
    const currentVersion =
      versionRow.length > 0 && versionRow[0].values.length > 0
        ? Number(versionRow[0].values[0][0])
        : 0;

    if (currentVersion < 1) {
      db.run(`
        CREATE TABLE IF NOT EXISTS work_objects (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Active',
          last_action_at TEXT NOT NULL,
          next_action_due TEXT,
          snoozed_until TEXT,
          watchdog_minutes INTEGER,
          due_notified_for TEXT,
          untouched_notified_for TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS action_logs (
          id TEXT PRIMARY KEY,
          object_id TEXT NOT NULL REFERENCES work_objects(id) ON DELETE CASCADE,
          action_type TEXT NOT NULL,
          summary TEXT NOT NULL DEFAULT '',
          timestamp TEXT NOT NULL,
          next_action_due TEXT
        );

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_work_objects_status
          ON work_objects(status);

        CREATE INDEX IF NOT EXISTS idx_action_logs_object_ts
          ON action_logs(object_id, timestamp DESC);
      `);
      db.run(`PRAGMA user_version = 1;`);
    }

    if (currentVersion < 2) {
      const cols = this.queryAll(`PRAGMA table_info(work_objects);`);
      const hasCustomColor = cols.some((c) => String(c.name) === 'custom_color');
      if (!hasCustomColor) {
        db.run(`ALTER TABLE work_objects ADD COLUMN custom_color TEXT;`);
      }
      db.run(`PRAGMA user_version = 2;`);
    }

    if (currentVersion < 3) {
      const cols = this.queryAll(`PRAGMA table_info(work_objects);`);
      const hasClient = cols.some((c) => String(c.name) === 'client');
      if (!hasClient) {
        db.run(`ALTER TABLE work_objects ADD COLUMN client TEXT NOT NULL DEFAULT '';`);
      }
      db.run(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
    }
  }

  persist(): void {
    const db = this.getDatabase();
    const exported = db.export();
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(exported));
    fs.renameSync(tmpPath, this.dbPath);
  }

  close(): void {
    if (this.db) {
      this.persist();
      this.db.close();
      this.db = null;
    }
  }

  getDbPath(): string {
    return this.dbPath;
  }

  private mapWorkObjectRow(row: Record<string, unknown>): WorkObject {
    return {
      id: String(row.id),
      type: String(row.type),
      title: String(row.title),
      client: String(row.client ?? ''),
      description: String(row.description ?? ''),
      status: String(row.status) as ObjectStatus,
      customColor: row.custom_color != null ? String(row.custom_color) : null,
      lastActionAt: String(row.last_action_at),
      nextActionDue: row.next_action_due != null ? String(row.next_action_due) : null,
      snoozedUntil: row.snoozed_until != null ? String(row.snoozed_until) : null,
      watchdogMinutes:
        row.watchdog_minutes != null ? Number(row.watchdog_minutes) : null,
      dueNotifiedFor:
        row.due_notified_for != null ? String(row.due_notified_for) : null,
      untouchedNotifiedFor:
        row.untouched_notified_for != null
          ? String(row.untouched_notified_for)
          : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapActionLogRow(row: Record<string, unknown>): ActionLog {
    return {
      id: String(row.id),
      objectId: String(row.object_id),
      actionType: String(row.action_type),
      summary: String(row.summary ?? ''),
      timestamp: String(row.timestamp),
      nextActionDue:
        row.next_action_due != null ? String(row.next_action_due) : null,
    };
  }

  private queryAll(
    sql: string,
    params: (string | number | null)[] = []
  ): Record<string, unknown>[] {
    const db = this.getDatabase();
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const rows: Record<string, unknown>[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  private queryOne(
    sql: string,
    params: (string | number | null)[] = []
  ): Record<string, unknown> | null {
    const rows = this.queryAll(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  listObjects(): WorkObject[] {
    const rows = this.queryAll(
      `SELECT * FROM work_objects ORDER BY updated_at DESC`
    );
    return rows.map((r) => this.mapWorkObjectRow(r));
  }

  getObject(id: string): WorkObject | null {
    const row = this.queryOne(`SELECT * FROM work_objects WHERE id = ?`, [id]);
    return row ? this.mapWorkObjectRow(row) : null;
  }

  createObject(input: CreateObjectInput, now: Date = new Date()): WorkObject {
    const db = this.getDatabase();
    const id = crypto.randomUUID();
    const nowIso = now.toISOString();
    const status: ObjectStatus = input.status ?? 'Active';
    const customColor =
      input.customColor && input.customColor.trim().length > 0
        ? input.customColor.trim()
        : null;
    const nextActionDue = input.nextActionDue ?? null;
    const watchdogMinutes =
      input.watchdogMinutes !== undefined ? input.watchdogMinutes : null;

    db.run(
      `INSERT INTO work_objects (
        id, type, title, client, description, status, custom_color, last_action_at,
        next_action_due, snoozed_until, watchdog_minutes,
        due_notified_for, untouched_notified_for, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, NULL, ?, ?)`,
      [
        id,
        input.type.trim() || 'Ticket',
        input.title.trim(),
        (input.client ?? '').trim(),
        (input.description ?? '').trim(),
        status,
        customColor,
        nowIso,
        nextActionDue,
        watchdogMinutes,
        nowIso,
        nowIso,
      ]
    );

    if (input.initialNote && input.initialNote.trim().length > 0) {
      const logId = crypto.randomUUID();
      db.run(
        `INSERT INTO action_logs (id, object_id, action_type, summary, timestamp, next_action_due)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          logId,
          id,
          'Private Note',
          input.initialNote.trim(),
          nowIso,
          nextActionDue,
        ]
      );
    }

    this.persist();
    return this.getObject(id)!;
  }

  updateObject(input: UpdateObjectInput, now: Date = new Date()): WorkObject {
    const db = this.getDatabase();
    const existing = this.getObject(input.id);
    if (!existing) {
      throw new Error(`WorkObject not found: ${input.id}`);
    }

    const nowIso = now.toISOString();
    const nextType = input.type !== undefined ? input.type.trim() : existing.type;
    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    const nextClient =
      input.client !== undefined ? input.client.trim() : existing.client;
    const nextDesc =
      input.description !== undefined
        ? input.description.trim()
        : existing.description;
    const nextStatus = input.status !== undefined ? input.status : existing.status;
    const nextCustomColor =
      input.customColor !== undefined
        ? input.customColor && input.customColor.trim().length > 0
          ? input.customColor.trim()
          : null
        : existing.customColor;
    const nextDue =
      input.nextActionDue !== undefined
        ? input.nextActionDue
        : existing.nextActionDue;
    const nextSnoozedUntil =
      input.snoozedUntil !== undefined
        ? input.snoozedUntil
        : existing.snoozedUntil;
    const nextWatchdog =
      input.watchdogMinutes !== undefined
        ? input.watchdogMinutes
        : existing.watchdogMinutes;

    const dueNotifiedFor =
      nextDue !== existing.nextActionDue ? null : existing.dueNotifiedFor;

    db.run(
      `UPDATE work_objects SET
        type = ?,
        title = ?,
        client = ?,
        description = ?,
        status = ?,
        custom_color = ?,
        next_action_due = ?,
        snoozed_until = ?,
        watchdog_minutes = ?,
        due_notified_for = ?,
        updated_at = ?
      WHERE id = ?`,
      [
        nextType,
        nextTitle,
        nextClient,
        nextDesc,
        nextStatus,
        nextCustomColor,
        nextDue,
        nextSnoozedUntil,
        nextWatchdog,
        dueNotifiedFor,
        nowIso,
        input.id,
      ]
    );

    this.persist();
    return this.getObject(input.id)!;
  }

  deleteObject(id: string): void {
    const db = this.getDatabase();
    db.run(`DELETE FROM work_objects WHERE id = ?`, [id]);
    this.persist();
  }

  snoozeObject(
    id: string,
    minutes: number,
    now: Date = new Date()
  ): WorkObject {
    const db = this.getDatabase();
    const existing = this.getObject(id);
    if (!existing) {
      throw new Error(`WorkObject not found: ${id}`);
    }
    const nowIso = now.toISOString();
    const targetIso = new Date(now.getTime() + minutes * 60_000).toISOString();

    db.run(
      `UPDATE work_objects SET
        status = 'Snoozed',
        snoozed_until = ?,
        next_action_due = ?,
        last_action_at = ?,
        due_notified_for = NULL,
        untouched_notified_for = NULL,
        updated_at = ?
      WHERE id = ?`,
      [targetIso, targetIso, nowIso, nowIso, id]
    );

    const logId = crypto.randomUUID();
    db.run(
      `INSERT INTO action_logs (id, object_id, action_type, summary, timestamp, next_action_due)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        logId,
        id,
        'Private Note',
        `Snoozed follow-up for ${minutes} minute${minutes === 1 ? '' : 's'}`,
        nowIso,
        targetIso,
      ]
    );

    this.persist();
    return this.getObject(id)!;
  }

  closeObject(id: string, now: Date = new Date()): WorkObject {
    const db = this.getDatabase();
    const existing = this.getObject(id);
    if (!existing) {
      throw new Error(`WorkObject not found: ${id}`);
    }
    const nowIso = now.toISOString();

    db.run(
      `UPDATE work_objects SET
        status = 'Closed',
        next_action_due = NULL,
        snoozed_until = NULL,
        updated_at = ?
      WHERE id = ?`,
      [nowIso, id]
    );

    const logId = crypto.randomUUID();
    db.run(
      `INSERT INTO action_logs (id, object_id, action_type, summary, timestamp, next_action_due)
       VALUES (?, ?, ?, ?, ?, NULL)`,
      [logId, id, 'Private Note', 'Closed work object', nowIso]
    );

    this.persist();
    return this.getObject(id)!;
  }

  getActionLogs(objectId: string): ActionLog[] {
    const rows = this.queryAll(
      `SELECT * FROM action_logs WHERE object_id = ? ORDER BY timestamp DESC`,
      [objectId]
    );
    return rows.map((r) => this.mapActionLogRow(r));
  }

  getLatestActionLog(objectId: string): ActionLog | null {
    const row = this.queryOne(
      `SELECT * FROM action_logs WHERE object_id = ? ORDER BY timestamp DESC LIMIT 1`,
      [objectId]
    );
    return row ? this.mapActionLogRow(row) : null;
  }

  addActionLog(
    input: CreateActionLogInput,
    now: Date = new Date()
  ): { object: WorkObject; log: ActionLog } {
    const db = this.getDatabase();
    const existing = this.getObject(input.objectId);
    if (!existing) {
      throw new Error(`WorkObject not found: ${input.objectId}`);
    }

    const logId = crypto.randomUUID();
    const nowIso = now.toISOString();
    const nextStatus: ObjectStatus =
      input.newStatus ?? (existing.status === 'Snoozed' ? 'Active' : existing.status);

    db.run(
      `INSERT INTO action_logs (id, object_id, action_type, summary, timestamp, next_action_due)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        logId,
        input.objectId,
        input.actionType.trim() || 'Worked On',
        input.summary.trim(),
        nowIso,
        input.nextActionDue,
      ]
    );

    db.run(
      `UPDATE work_objects SET
        status = ?,
        last_action_at = ?,
        next_action_due = ?,
        snoozed_until = NULL,
        due_notified_for = NULL,
        untouched_notified_for = NULL,
        updated_at = ?
      WHERE id = ?`,
      [nextStatus, nowIso, input.nextActionDue, nowIso, input.objectId]
    );

    this.persist();

    const updatedObj = this.getObject(input.objectId)!;
    const logRow = this.queryOne(`SELECT * FROM action_logs WHERE id = ?`, [
      logId,
    ]);
    return {
      object: updatedObj,
      log: this.mapActionLogRow(logRow!),
    };
  }

  markDueNotified(objectId: string, dueKey: string): void {
    const db = this.getDatabase();
    db.run(`UPDATE work_objects SET due_notified_for = ? WHERE id = ?`, [
      dueKey,
      objectId,
    ]);
    this.persist();
  }

  markUntouchedNotified(objectId: string, lastActionKey: string): void {
    const db = this.getDatabase();
    db.run(`UPDATE work_objects SET untouched_notified_for = ? WHERE id = ?`, [
      lastActionKey,
      objectId,
    ]);
    this.persist();
  }

  wakeSnoozedObject(objectId: string, now: Date = new Date()): WorkObject {
    const db = this.getDatabase();
    const nowIso = now.toISOString();
    db.run(
      `UPDATE work_objects SET
        status = 'Active',
        snoozed_until = NULL,
        updated_at = ?
      WHERE id = ?`,
      [nowIso, objectId]
    );
    this.persist();
    return this.getObject(objectId)!;
  }

  getSettings(): AppSettings {
    const rows = this.queryAll(`SELECT key, value FROM app_settings`);
    const map = new Map<string, string>();
    for (const row of rows) {
      map.set(String(row.key), String(row.value));
    }

    let parsedTypeColors: Record<string, string> = { ...DEFAULT_TYPE_COLORS };
    if (map.has('typeColors')) {
      try {
        const raw = JSON.parse(map.get('typeColors')!) as Record<string, unknown>;
        if (raw && typeof raw === 'object') {
          for (const [k, v] of Object.entries(raw)) {
            if (typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v)) {
              parsedTypeColors[k] = v;
            }
          }
        }
      } catch {
        parsedTypeColors = { ...DEFAULT_TYPE_COLORS };
      }
    }

    const rawTheme = map.get('themeMode');
    const themeMode: ThemeMode =
      rawTheme === 'dark' || rawTheme === 'light' || rawTheme === 'system'
        ? rawTheme
        : DEFAULT_SETTINGS.themeMode;

    const rawView = map.get('viewMode');
    const viewMode: ViewMode =
      rawView === 'list'
        ? 'list'
        : rawView === 'board' || rawView === 'grid'
          ? 'board'
          : DEFAULT_SETTINGS.viewMode;

    let parsedWorkingDays = [...DEFAULT_SETTINGS.workingDays];
    if (map.has('workingDays')) {
      try {
        parsedWorkingDays = sanitizeWorkingDays(
          JSON.parse(map.get('workingDays')!),
          DEFAULT_SETTINGS.workingDays
        );
      } catch {
        parsedWorkingDays = [...DEFAULT_SETTINGS.workingDays];
      }
    }

    return {
      defaultWatchdogMinutes: map.has('defaultWatchdogMinutes')
        ? Number(map.get('defaultWatchdogMinutes'))
        : DEFAULT_SETTINGS.defaultWatchdogMinutes,
      soundEnabled: map.has('soundEnabled')
        ? map.get('soundEnabled') === 'true'
        : DEFAULT_SETTINGS.soundEnabled,
      minimizeToTrayOnClose: map.has('minimizeToTrayOnClose')
        ? map.get('minimizeToTrayOnClose') === 'true'
        : DEFAULT_SETTINGS.minimizeToTrayOnClose,
      launchAtStartup: map.has('launchAtStartup')
        ? map.get('launchAtStartup') === 'true'
        : DEFAULT_SETTINGS.launchAtStartup,
      typeColors: parsedTypeColors,
      themeMode,
      viewMode,
      showTimeline: map.has('showTimeline')
        ? map.get('showTimeline') === 'true'
        : DEFAULT_SETTINGS.showTimeline,
      timelineMinimized: map.has('timelineMinimized')
        ? map.get('timelineMinimized') === 'true'
        : DEFAULT_SETTINGS.timelineMinimized,
      workingHoursEnabled: map.has('workingHoursEnabled')
        ? map.get('workingHoursEnabled') === 'true'
        : DEFAULT_SETTINGS.workingHoursEnabled,
      workingDays: parsedWorkingDays,
      workingHoursStart: sanitizeClockHHMM(
        map.get('workingHoursStart'),
        DEFAULT_SETTINGS.workingHoursStart
      ),
      workingHoursEnd: sanitizeClockHHMM(
        map.get('workingHoursEnd'),
        DEFAULT_SETTINGS.workingHoursEnd
      ),
      trayDefaultType:
        map.get('trayDefaultType')?.trim() || DEFAULT_SETTINGS.trayDefaultType,
    };
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const db = this.getDatabase();
    const current = this.getSettings();
    const merged: AppSettings = {
      ...current,
      ...partial,
      typeColors: partial.typeColors
        ? { ...current.typeColors, ...partial.typeColors }
        : current.typeColors,
      themeMode:
        partial.themeMode === 'dark' ||
        partial.themeMode === 'light' ||
        partial.themeMode === 'system'
          ? partial.themeMode
          : current.themeMode,
      viewMode:
        partial.viewMode === 'board' || partial.viewMode === 'list'
          ? partial.viewMode
          : current.viewMode,
      workingDays:
        partial.workingDays !== undefined
          ? sanitizeWorkingDays(partial.workingDays, current.workingDays)
          : current.workingDays,
      workingHoursStart: sanitizeClockHHMM(
        partial.workingHoursStart,
        current.workingHoursStart
      ),
      workingHoursEnd: sanitizeClockHHMM(
        partial.workingHoursEnd,
        current.workingHoursEnd
      ),
      trayDefaultType:
        partial.trayDefaultType !== undefined &&
        partial.trayDefaultType.trim().length > 0
          ? partial.trayDefaultType.trim()
          : current.trayDefaultType,
    };

    const entries: [string, string][] = [
      ['defaultWatchdogMinutes', String(Math.max(0, Math.floor(merged.defaultWatchdogMinutes)))],
      ['soundEnabled', String(Boolean(merged.soundEnabled))],
      ['minimizeToTrayOnClose', String(Boolean(merged.minimizeToTrayOnClose))],
      ['launchAtStartup', String(Boolean(merged.launchAtStartup))],
      ['typeColors', JSON.stringify(merged.typeColors)],
      ['themeMode', merged.themeMode],
      ['viewMode', merged.viewMode],
      ['showTimeline', String(Boolean(merged.showTimeline))],
      ['timelineMinimized', String(Boolean(merged.timelineMinimized))],
      ['workingHoursEnabled', String(Boolean(merged.workingHoursEnabled))],
      ['workingDays', JSON.stringify(merged.workingDays)],
      ['workingHoursStart', merged.workingHoursStart],
      ['workingHoursEnd', merged.workingHoursEnd],
      ['trayDefaultType', merged.trayDefaultType],
    ];

    for (const [key, value] of entries) {
      db.run(
        `INSERT INTO app_settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [key, value]
      );
    }

    this.persist();
    return this.getSettings();
  }
}
