import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

interface SecurityQuestionRecord {
  question: string;
  answerSalt: string;
  answerHash: string;
}

interface MartSessionInfo {
  tokenHash: string;
  type: 'admin' | 'staff';
  id: string;
  username: string;
  fullName: string;
  role: string;
  acl: string[];
  expiresAt: number;
}

interface MartAuthedRequest extends Request {
  martSession?: MartSessionInfo;
}

interface EmployeeDbRow {
  id: string;
  full_name: string;
  role: string;
  username: string | null;
  has_login: number;
  password_salt: string;
  password_hash: string;
  acl_json: string;
  phone: string;
  email: string;
  status: string;
  join_date: string;
  sort_order: number;
  updated_at: string;
}

interface AdminDbRow {
  id: string;
  full_name: string;
  username: string;
  password_salt: string;
  password_hash: string;
  security_questions_json: string;
  updated_at: string;
}

interface CollectionDbRow {
  name: string;
  data_json: string;
  updated_at: string;
}

interface SessionDbRow {
  token_hash: string;
  user_type: string;
  user_id: string;
  username: string;
  full_name: string;
  role: string;
  acl_json: string;
  expires_at: number;
  created_at: number;
}

interface JsonDatabaseState {
  adminAccount: AdminDbRow | null;
  employees: EmployeeDbRow[];
  collections: Record<string, CollectionDbRow>;
  sessions: Record<string, SessionDbRow>;
}

interface SqliteStatementLike {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): unknown;
}

interface SqliteDbLike {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatementLike;
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets');
const PRODUCT_UPLOADS_DIR = path.resolve(PUBLIC_ASSETS_DIR, 'products', 'uploads');
const DB_PATH = path.join(DATA_DIR, 'almadina-mart.db');
const JSON_DB_PATH = path.join(DATA_DIR, 'almadina-mart.json');
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const RECOVERY_TTL_MS = 10 * 60 * 1000;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB max product photo upload

const ASSIGNABLE_PERM_KEYS = new Set<string>([
  'dashboard:view',
  'pos:access',
  'products:view',
  'products:manage',
  'categories:manage',
  'barcode:access',
  'inventory:view',
  'inventory:adjust',
  'purchases:manage',
  'suppliers:manage',
  'customers:manage',
  'discounts:manage',
  'invoices:view',
  'invoices:delete',
  'reports:view',
  'employees:manage',
]);

const ROLE_PRESETS: Record<string, string[]> = {
  'Head Cashier': ['dashboard:view', 'pos:access', 'products:view', 'barcode:access', 'customers:manage', 'discounts:manage', 'invoices:view'],
  'Store Manager': ['dashboard:view', 'pos:access', 'products:view', 'products:manage', 'categories:manage', 'barcode:access', 'inventory:view', 'inventory:adjust', 'purchases:manage', 'suppliers:manage', 'customers:manage', 'discounts:manage', 'invoices:view', 'invoices:delete', 'reports:view'],
  'Manager': ['dashboard:view', 'pos:access', 'products:view', 'products:manage', 'categories:manage', 'barcode:access', 'inventory:view', 'inventory:adjust', 'purchases:manage', 'suppliers:manage', 'customers:manage', 'discounts:manage', 'invoices:view', 'invoices:delete', 'reports:view'],
  'Cashier': ['pos:access', 'products:view', 'customers:manage', 'invoices:view'],
  'Inventory Manager': ['dashboard:view', 'products:view', 'products:manage', 'categories:manage', 'barcode:access', 'inventory:view', 'inventory:adjust', 'purchases:manage', 'suppliers:manage'],
  'Salesperson': ['pos:access', 'products:view', 'customers:manage', 'invoices:view'],
};

const BUSINESS_COLLECTIONS = new Set<string>([
  'categories',
  'suppliers',
  'products',
  'customers',
  'discounts',
  'settings',
  'sales',
  'saleItems',
  'purchases',
  'purchaseItems',
  'inventoryMovements',
  'invoices',
]);

const DEFAULT_EMPLOYEES_SEED = [
  {
    id: 'EMP-01',
    fullName: 'Bilal Mustafa',
    role: 'Head Cashier',
    username: 'bilal.mustafa',
    acl: ROLE_PRESETS['Head Cashier'],
    phone: '+92 301 2345671',
    email: 'bilal@almadinamart.pk',
    status: 'Active',
    joinDate: '2024-06-01',
    sortOrder: 1,
  },
  {
    id: 'EMP-02',
    fullName: 'M Usman',
    role: 'Store Manager',
    username: 'm.usman',
    acl: ROLE_PRESETS['Store Manager'],
    phone: '+92 302 3456782',
    email: 'usman@almadinamart.pk',
    status: 'Active',
    joinDate: '2024-07-15',
    sortOrder: 2,
  },
  {
    id: 'EMP-03',
    fullName: 'Sohail Faiz',
    role: 'Cashier',
    username: 'sohail.faiz',
    acl: ROLE_PRESETS['Cashier'],
    phone: '+92 303 4567893',
    email: 'sohail@almadinamart.pk',
    status: 'Active',
    joinDate: '2025-01-10',
    sortOrder: 3,
  },
  {
    id: 'EMP-04',
    fullName: 'Shahzaib',
    role: 'Inventory Manager',
    username: 'shahzaib',
    acl: ROLE_PRESETS['Inventory Manager'],
    phone: '+92 304 5678904',
    email: 'shahzaib@almadinamart.pk',
    status: 'Active',
    joinDate: '2024-11-20',
    sortOrder: 4,
  },
];

let sqlite: SqliteDbLike | null = null;
let jsonState: JsonDatabaseState | null = null;
let activeStorageLabel = DB_PATH;

function persistJsonState(): void {
  if (!jsonState) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${JSON_DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(jsonState, null, 2), 'utf8');
  fs.renameSync(tmpPath, JSON_DB_PATH);
}

async function initDatabase(): Promise<void> {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  try {
    const sqliteModule = (await import('node:sqlite')) as { DatabaseSync: new (filename: string) => SqliteDbLike };
    const db = new sqliteModule.DatabaseSync(DB_PATH);
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;

      CREATE TABLE IF NOT EXISTS admin_account (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        username TEXT NOT NULL UNIQUE,
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        security_questions_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS employees (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL,
        username TEXT UNIQUE,
        has_login INTEGER NOT NULL DEFAULT 0,
        password_salt TEXT NOT NULL DEFAULT '',
        password_hash TEXT NOT NULL DEFAULT '',
        acl_json TEXT NOT NULL DEFAULT '[]',
        phone TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Active',
        join_date TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS collections (
        name TEXT PRIMARY KEY,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_type TEXT NOT NULL,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL,
        acl_json TEXT NOT NULL DEFAULT '[]',
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);
    sqlite = db;
    activeStorageLabel = DB_PATH;
    return;
  } catch (err) {
    console.warn('node:sqlite unavailable on this Node runtime; using file database fallback:', err instanceof Error ? err.message : String(err));
  }

  // Node 18 / 20 compatible durable JSON file database fallback
  if (fs.existsSync(JSON_DB_PATH)) {
    try {
      const raw = fs.readFileSync(JSON_DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<JsonDatabaseState>;
      jsonState = {
        adminAccount: parsed.adminAccount || null,
        employees: Array.isArray(parsed.employees) ? parsed.employees : [],
        collections: parsed.collections && typeof parsed.collections === 'object' ? parsed.collections : {},
        sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
      };
    } catch {
      jsonState = { adminAccount: null, employees: [], collections: {}, sessions: {} };
    }
  } else {
    jsonState = { adminAccount: null, employees: [], collections: {}, sessions: {} };
    persistJsonState();
  }
  activeStorageLabel = JSON_DB_PATH;
}

const dbStore = {
  ensureDefaultEmployees(): void {
    const now = new Date().toISOString();
    if (sqlite) {
      const existing = sqlite
        .prepare('SELECT id, full_name, username, email FROM employees')
        .all() as Array<{ id: string; full_name: string; username: string | null; email: string }>;

      if (existing.length === 0) {
        const stmt = sqlite.prepare(`
          INSERT INTO employees (
            id, full_name, role, username, has_login, password_salt, password_hash,
            acl_json, phone, email, status, join_date, sort_order, updated_at
          ) VALUES (?, ?, ?, ?, 0, '', '', ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const emp of DEFAULT_EMPLOYEES_SEED) {
          stmt.run(
            emp.id,
            emp.fullName,
            emp.role,
            emp.username,
            JSON.stringify(emp.acl),
            emp.phone,
            emp.email,
            emp.status,
            emp.joinDate,
            emp.sortOrder,
            now
          );
        }
      } else {
        const emp04 = existing.find((e) => e.id === 'EMP-04');
        if (emp04 && emp04.full_name.trim().toLowerCase() === 'm rizwan') {
          const nextUsername = emp04.username && emp04.username.toLowerCase() === 'm.rizwan' ? 'shahzaib' : emp04.username;
          const nextEmail =
            emp04.email && emp04.email.toLowerCase() === 'rizwan@almadinamart.pk'
              ? 'shahzaib@almadinamart.pk'
              : emp04.email;
          sqlite
            .prepare('UPDATE employees SET full_name = ?, username = ?, email = ?, updated_at = ? WHERE id = ?')
            .run('Shahzaib', nextUsername, nextEmail, now, 'EMP-04');
        }
      }

      sqlite.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
      return;
    }

    if (!jsonState) return;
    let changed = false;
    if (jsonState.employees.length === 0) {
      jsonState.employees = DEFAULT_EMPLOYEES_SEED.map((emp) => ({
        id: emp.id,
        full_name: emp.fullName,
        role: emp.role,
        username: emp.username,
        has_login: 0,
        password_salt: '',
        password_hash: '',
        acl_json: JSON.stringify(emp.acl),
        phone: emp.phone,
        email: emp.email,
        status: emp.status,
        join_date: emp.joinDate,
        sort_order: emp.sortOrder,
        updated_at: now,
      }));
      changed = true;
    } else {
      const emp04 = jsonState.employees.find((e) => e.id === 'EMP-04');
      if (emp04 && emp04.full_name.trim().toLowerCase() === 'm rizwan') {
        emp04.full_name = 'Shahzaib';
        if (emp04.username && emp04.username.toLowerCase() === 'm.rizwan') emp04.username = 'shahzaib';
        if (emp04.email && emp04.email.toLowerCase() === 'rizwan@almadinamart.pk') emp04.email = 'shahzaib@almadinamart.pk';
        emp04.updated_at = now;
        changed = true;
      }
    }

    const cutoff = Date.now();
    for (const [k, s] of Object.entries(jsonState.sessions)) {
      if (!s || s.expires_at <= cutoff) {
        delete jsonState.sessions[k];
        changed = true;
      }
    }
    if (changed) persistJsonState();
  },

  getAdminRow(): AdminDbRow | undefined {
    if (sqlite) {
      return sqlite.prepare('SELECT * FROM admin_account LIMIT 1').get() as AdminDbRow | undefined;
    }
    return jsonState?.adminAccount || undefined;
  },

  setupAdmin(params: {
    fullName: string;
    username: string;
    adminSalt: string;
    adminHash: string;
    secJson: string;
    now: string;
    quickStaff: { enabled?: boolean; username?: string; password?: string; salt?: string; hash?: string } | null;
  }): void {
    if (sqlite) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        sqlite
          .prepare(`
            INSERT INTO admin_account (id, full_name, username, password_salt, password_hash, security_questions_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `)
          .run('ADMIN-01', params.fullName, params.username, params.adminSalt, params.adminHash, params.secJson, params.now);

        if (params.quickStaff && params.quickStaff.enabled) {
          const target =
            (sqlite.prepare("SELECT id FROM employees WHERE id = 'EMP-01' LIMIT 1").get() as { id: string } | undefined) ||
            (sqlite.prepare('SELECT id FROM employees ORDER BY sort_order ASC LIMIT 1').get() as { id: string } | undefined);

          if (target && params.quickStaff.salt && params.quickStaff.hash) {
            sqlite
              .prepare(`
                UPDATE employees
                SET username = ?, has_login = 1, password_salt = ?, password_hash = ?, updated_at = ?
                WHERE id = ?
              `)
              .run(
                String(params.quickStaff.username || '').trim(),
                params.quickStaff.salt,
                params.quickStaff.hash,
                params.now,
                target.id
              );
          }
        }
        sqlite.exec('COMMIT');
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
      return;
    }

    if (!jsonState) return;
    jsonState.adminAccount = {
      id: 'ADMIN-01',
      full_name: params.fullName,
      username: params.username,
      password_salt: params.adminSalt,
      password_hash: params.adminHash,
      security_questions_json: params.secJson,
      updated_at: params.now,
    };

    if (params.quickStaff && params.quickStaff.enabled && params.quickStaff.salt && params.quickStaff.hash) {
      const sorted = [...jsonState.employees].sort((a, b) => a.sort_order - b.sort_order);
      const target = sorted.find((e) => e.id === 'EMP-01') || sorted[0];
      if (target) {
        target.username = String(params.quickStaff.username || '').trim();
        target.has_login = 1;
        target.password_salt = params.quickStaff.salt;
        target.password_hash = params.quickStaff.hash;
        target.updated_at = params.now;
      }
    }
    persistJsonState();
  },

  updateAdminPassword(adminId: string, salt: string, hash: string, nowIso: string): void {
    if (sqlite) {
      sqlite
        .prepare('UPDATE admin_account SET password_salt = ?, password_hash = ?, updated_at = ? WHERE id = ?')
        .run(salt, hash, nowIso, adminId);
      return;
    }
    if (!jsonState || !jsonState.adminAccount) return;
    jsonState.adminAccount.password_salt = salt;
    jsonState.adminAccount.password_hash = hash;
    jsonState.adminAccount.updated_at = nowIso;
    persistJsonState();
  },

  updateAdminCredentials(adminId: string, fullName: string, username: string, salt: string, hash: string, nowIso: string): void {
    if (sqlite) {
      sqlite
        .prepare('UPDATE admin_account SET full_name = ?, username = ?, password_salt = ?, password_hash = ?, updated_at = ? WHERE id = ?')
        .run(fullName, username, salt, hash, nowIso, adminId);
      return;
    }
    if (!jsonState || !jsonState.adminAccount) return;
    jsonState.adminAccount.full_name = fullName;
    jsonState.adminAccount.username = username;
    jsonState.adminAccount.password_salt = salt;
    jsonState.adminAccount.password_hash = hash;
    jsonState.adminAccount.updated_at = nowIso;
    persistJsonState();
  },

  updateAdminSecurityQuestions(adminId: string, secJson: string, nowIso: string): void {
    if (sqlite) {
      sqlite
        .prepare('UPDATE admin_account SET security_questions_json = ?, updated_at = ? WHERE id = ?')
        .run(secJson, nowIso, adminId);
      return;
    }
    if (!jsonState || !jsonState.adminAccount) return;
    jsonState.adminAccount.security_questions_json = secJson;
    jsonState.adminAccount.updated_at = nowIso;
    persistJsonState();
  },

  listEmployees(): EmployeeDbRow[] {
    if (sqlite) {
      return sqlite.prepare('SELECT * FROM employees ORDER BY sort_order ASC, id ASC').all() as EmployeeDbRow[];
    }
    if (!jsonState) return [];
    return [...jsonState.employees].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  },

  getEmployeeById(id: string): EmployeeDbRow | undefined {
    if (sqlite) {
      return sqlite.prepare('SELECT * FROM employees WHERE id = ? LIMIT 1').get(id) as EmployeeDbRow | undefined;
    }
    return jsonState?.employees.find((e) => e.id === id);
  },

  getEmployeeByUsername(username: string, excludeId?: string): EmployeeDbRow | undefined {
    if (sqlite) {
      if (excludeId) {
        return sqlite
          .prepare('SELECT * FROM employees WHERE id != ? AND LOWER(username) = LOWER(?) LIMIT 1')
          .get(excludeId, username) as EmployeeDbRow | undefined;
      }
      return sqlite
        .prepare('SELECT * FROM employees WHERE LOWER(username) = LOWER(?) LIMIT 1')
        .get(username) as EmployeeDbRow | undefined;
    }
    const lower = username.toLowerCase();
    return jsonState?.employees.find(
      (e) => (!excludeId || e.id !== excludeId) && (e.username || '').toLowerCase() === lower
    );
  },

  updateEmployeeCreds(params: {
    id: string;
    username: string;
    role: string;
    aclJson: string;
    hasLogin: number;
    salt: string;
    hash: string;
    nowIso: string;
  }): EmployeeDbRow | undefined {
    if (sqlite) {
      sqlite
        .prepare(`
          UPDATE employees
          SET username = ?, role = ?, acl_json = ?, has_login = ?, password_salt = ?, password_hash = ?, updated_at = ?
          WHERE id = ?
        `)
        .run(params.username, params.role, params.aclJson, params.hasLogin, params.salt, params.hash, params.nowIso, params.id);
      return sqlite.prepare('SELECT * FROM employees WHERE id = ? LIMIT 1').get(params.id) as EmployeeDbRow | undefined;
    }
    if (!jsonState) return undefined;
    const emp = jsonState.employees.find((e) => e.id === params.id);
    if (!emp) return undefined;
    emp.username = params.username;
    emp.role = params.role;
    emp.acl_json = params.aclJson;
    emp.has_login = params.hasLogin;
    emp.password_salt = params.salt;
    emp.password_hash = params.hash;
    emp.updated_at = params.nowIso;
    persistJsonState();
    return emp;
  },

  syncEmployeesCollection(items: Array<Record<string, unknown>>, isAdmin: boolean, nowIso: string): EmployeeDbRow[] {
    const existingRows = this.listEmployees();
    const existingMap = new Map<string, EmployeeDbRow>();
    for (const row of existingRows) existingMap.set(row.id, row);

    const incomingIds = new Set<string>();
    const nextRows: EmployeeDbRow[] = [];

    for (let idx = 0; idx < items.length; idx++) {
      const rawItem = items[idx];
      const id = String(rawItem?.id || '').trim();
      if (!id) continue;
      incomingIds.add(id);

      const prev = existingMap.get(id);
      const fullName = String(rawItem?.fullName || prev?.full_name || 'Staff Member').trim();
      const role = String(rawItem?.role || prev?.role || 'Cashier').trim();

      const usernameRaw = isAdmin
        ? String(rawItem?.username ?? prev?.username ?? '').trim()
        : String(prev?.username ?? rawItem?.username ?? '').trim();
      const username = usernameRaw || null;

      const aclList = isAdmin
        ? sanitizeAcl(rawItem?.acl)
        : sanitizeAcl(parseJsonSafe<string[]>(prev?.acl_json || '[]', ROLE_PRESETS[role] || ROLE_PRESETS['Cashier']));
      const effectiveAcl = aclList.length > 0 ? aclList : (ROLE_PRESETS[role] || ROLE_PRESETS['Cashier']);

      nextRows.push({
        id,
        full_name: fullName,
        role,
        username,
        has_login: prev ? prev.has_login : 0,
        password_salt: prev ? prev.password_salt : '',
        password_hash: prev ? prev.password_hash : '',
        acl_json: JSON.stringify(effectiveAcl),
        phone: String(rawItem?.phone || ''),
        email: String(rawItem?.email || ''),
        status: String(rawItem?.status || 'Active'),
        join_date: String(rawItem?.joinDate || ''),
        sort_order: prev ? prev.sort_order : idx + 1,
        updated_at: nowIso,
      });
    }

    if (sqlite) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const upsertStmt = sqlite.prepare(`
          INSERT INTO employees (
            id, full_name, role, username, has_login, password_salt, password_hash,
            acl_json, phone, email, status, join_date, sort_order, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            full_name = excluded.full_name,
            role = excluded.role,
            username = excluded.username,
            acl_json = excluded.acl_json,
            phone = excluded.phone,
            email = excluded.email,
            status = excluded.status,
            join_date = excluded.join_date,
            sort_order = excluded.sort_order,
            updated_at = excluded.updated_at
        `);
        for (const row of nextRows) {
          upsertStmt.run(
            row.id,
            row.full_name,
            row.role,
            row.username,
            row.has_login,
            row.password_salt,
            row.password_hash,
            row.acl_json,
            row.phone,
            row.email,
            row.status,
            row.join_date,
            row.sort_order,
            row.updated_at
          );
        }
        for (const existingId of existingMap.keys()) {
          if (!incomingIds.has(existingId)) {
            sqlite.prepare('DELETE FROM employees WHERE id = ?').run(existingId);
            sqlite.prepare("DELETE FROM sessions WHERE user_type = 'staff' AND user_id = ?").run(existingId);
          }
        }
        sqlite.exec('COMMIT');
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
      return this.listEmployees();
    }

    if (jsonState) {
      jsonState.employees = nextRows;
      for (const existingId of existingMap.keys()) {
        if (!incomingIds.has(existingId)) {
          for (const [tokenHash, s] of Object.entries(jsonState.sessions)) {
            if (s.user_type === 'staff' && s.user_id === existingId) {
              delete jsonState.sessions[tokenHash];
            }
          }
        }
      }
      persistJsonState();
    }
    return this.listEmployees();
  },

  createSession(row: SessionDbRow): void {
    if (sqlite) {
      sqlite
        .prepare(`
          INSERT INTO sessions (token_hash, user_type, user_id, username, full_name, role, acl_json, expires_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          row.token_hash,
          row.user_type,
          row.user_id,
          row.username,
          row.full_name,
          row.role,
          row.acl_json,
          row.expires_at,
          row.created_at
        );
      return;
    }
    if (!jsonState) return;
    jsonState.sessions[row.token_hash] = row;
    persistJsonState();
  },

  getSession(tokenHash: string): SessionDbRow | undefined {
    if (sqlite) {
      return sqlite.prepare('SELECT * FROM sessions WHERE token_hash = ? LIMIT 1').get(tokenHash) as SessionDbRow | undefined;
    }
    return jsonState?.sessions[tokenHash];
  },

  deleteSession(tokenHash: string): void {
    if (sqlite) {
      sqlite.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return;
    }
    if (!jsonState) return;
    delete jsonState.sessions[tokenHash];
    persistJsonState();
  },

  deleteAdminSessions(): void {
    if (sqlite) {
      sqlite.prepare("DELETE FROM sessions WHERE user_type = 'admin'").run();
      return;
    }
    if (!jsonState) return;
    for (const [k, s] of Object.entries(jsonState.sessions)) {
      if (s.user_type === 'admin') delete jsonState.sessions[k];
    }
    persistJsonState();
  },

  updateSessionIdentity(tokenHash: string, fullName: string, username: string): void {
    if (sqlite) {
      sqlite.prepare('UPDATE sessions SET full_name = ?, username = ? WHERE token_hash = ?').run(fullName, username, tokenHash);
      return;
    }
    if (!jsonState || !jsonState.sessions[tokenHash]) return;
    jsonState.sessions[tokenHash].full_name = fullName;
    jsonState.sessions[tokenHash].username = username;
    persistJsonState();
  },

  listCollections(): Array<{ name: string; data_json: string }> {
    if (sqlite) {
      return sqlite.prepare('SELECT name, data_json FROM collections').all() as Array<{ name: string; data_json: string }>;
    }
    if (!jsonState) return [];
    return Object.values(jsonState.collections).map((c) => ({ name: c.name, data_json: c.data_json }));
  },

  upsertCollection(name: string, serialized: string, nowIso: string): void {
    if (sqlite) {
      sqlite
        .prepare(`
          INSERT INTO collections (name, data_json, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(name) DO UPDATE SET
            data_json = excluded.data_json,
            updated_at = excluded.updated_at
        `)
        .run(name, serialized, nowIso);
      return;
    }
    if (!jsonState) return;
    jsonState.collections[name] = { name, data_json: serialized, updated_at: nowIso };
    persistJsonState();
  },

  importCollections(entries: Array<[string, string]>, nowIso: string): void {
    if (sqlite) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const stmt = sqlite.prepare(`
          INSERT INTO collections (name, data_json, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(name) DO UPDATE SET
            data_json = excluded.data_json,
            updated_at = excluded.updated_at
        `);
        for (const [key, serialized] of entries) {
          stmt.run(key, serialized, nowIso);
        }
        sqlite.exec('COMMIT');
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
      return;
    }
    if (!jsonState) return;
    for (const [key, serialized] of entries) {
      jsonState.collections[key] = { name: key, data_json: serialized, updated_at: nowIso };
    }
    persistJsonState();
  },

  clearCollections(): void {
    if (sqlite) {
      sqlite.prepare('DELETE FROM collections').run();
      return;
    }
    if (!jsonState) return;
    jsonState.collections = {};
    persistJsonState();
  },
};

const recoveryTokens = new Map<string, { username: string; expiresAt: number }>();
const forgotAttempts = new Map<string, { failures: number; cooldownUntil: number }>();

function generateSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

function hashSecret(secret: string, salt: string): string {
  return crypto.scryptSync(secret, salt, 64).toString('hex');
}

function verifySecret(secret: string, salt: string, expectedHash: string): boolean {
  if (!secret || !salt || !expectedHash) return false;
  try {
    const derived = crypto.scryptSync(secret, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function normalizeSecurityAnswer(ans: unknown): string {
  return String(ans ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function sanitizeAcl(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const clean: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (typeof item === 'string' && ASSIGNABLE_PERM_KEYS.has(item) && !seen.has(item)) {
      seen.add(item);
      clean.push(item);
    }
  }
  return clean;
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizeEmployeeForClient(row: EmployeeDbRow) {
  const acl = sanitizeAcl(parseJsonSafe<string[]>(row.acl_json, []));
  const effectiveAcl = acl.length > 0 ? acl : (ROLE_PRESETS[row.role] || ROLE_PRESETS['Cashier']);
  return {
    id: row.id,
    fullName: row.full_name,
    role: row.role,
    username: row.username || '',
    hasLogin: Boolean(row.has_login === 1 && row.password_hash),
    acl: effectiveAcl,
    phone: row.phone,
    email: row.email,
    status: row.status,
    joinDate: row.join_date,
  };
}

function parseSecurityQuestions(admin: AdminDbRow | undefined): SecurityQuestionRecord[] {
  if (!admin) return [];
  const list = parseJsonSafe<SecurityQuestionRecord[]>(admin.security_questions_json, []);
  return Array.isArray(list) ? list : [];
}

function hasSecurityQuestions(admin: AdminDbRow | undefined): boolean {
  const qs = parseSecurityQuestions(admin);
  return qs.length === 3 && qs.every((q) => Boolean(q && q.question && q.answerSalt && q.answerHash));
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function createMartSession(payload: {
  type: 'admin' | 'staff';
  id: string;
  username: string;
  fullName: string;
  role: string;
  acl: string[];
}): { token: string; session: Omit<MartSessionInfo, 'tokenHash' | 'expiresAt'> } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  dbStore.createSession({
    token_hash: tokenHash,
    user_type: payload.type,
    user_id: payload.id,
    username: payload.username,
    full_name: payload.fullName,
    role: payload.role,
    acl_json: JSON.stringify(payload.acl),
    expires_at: expiresAt,
    created_at: now,
  });

  return {
    token: rawToken,
    session: {
      type: payload.type,
      id: payload.id,
      username: payload.username,
      fullName: payload.fullName,
      role: payload.role,
      acl: payload.acl,
    },
  };
}

function extractMartToken(req: Request): string | null {
  const header = String(req.headers['x-mart-session'] || '');
  const match = header.match(/^([a-f0-9]{32,128})$/i);
  return match ? match[1] : null;
}

function requireMartSession(req: MartAuthedRequest, res: Response, next: NextFunction): void {
  const rawToken = extractMartToken(req);
  if (!rawToken) {
    res.status(401).json({ success: false, message: 'Mart access sign-in required.' });
    return;
  }

  const tokenHash = hashSessionToken(rawToken);
  const row = dbStore.getSession(tokenHash);

  if (!row || row.expires_at <= Date.now()) {
    if (row) dbStore.deleteSession(tokenHash);
    res.status(401).json({ success: false, message: 'Session expired. Please sign in again.' });
    return;
  }

  if (row.user_type === 'staff') {
    const emp = dbStore.getEmployeeById(row.user_id);
    if (!emp || emp.status !== 'Active' || emp.has_login !== 1 || !emp.password_hash) {
      dbStore.deleteSession(tokenHash);
      res.status(401).json({ success: false, message: 'Staff account is inactive or disabled.' });
      return;
    }
    const freshAcl = sanitizeAcl(parseJsonSafe<string[]>(emp.acl_json, []));
    req.martSession = {
      tokenHash,
      type: 'staff',
      id: emp.id,
      username: emp.username || row.username,
      fullName: emp.full_name,
      role: emp.role,
      acl: freshAcl.length > 0 ? freshAcl : (ROLE_PRESETS[emp.role] || ROLE_PRESETS['Cashier']),
      expiresAt: row.expires_at,
    };
  } else {
    req.martSession = {
      tokenHash,
      type: 'admin',
      id: row.user_id,
      username: row.username,
      fullName: row.full_name,
      role: 'Administrator',
      acl: ['*'],
      expiresAt: row.expires_at,
    };
  }

  next();
}

function requireMartAdmin(req: MartAuthedRequest, res: Response, next: NextFunction): void {
  if (!req.martSession || req.martSession.type !== 'admin') {
    res.status(403).json({ success: false, message: 'Administrator access required.' });
    return;
  }
  next();
}

function sessionHasAnyPermission(session: MartSessionInfo, perms: string[]): boolean {
  if (session.type === 'admin') return true;
  return perms.some((p) => session.acl.includes(p));
}

function canWriteCollection(session: MartSessionInfo, collectionName: string): boolean {
  if (session.type === 'admin') return true;
  switch (collectionName) {
    case 'settings':
      return false;
    case 'employees':
      return sessionHasAnyPermission(session, ['employees:manage']);
    case 'products':
      return sessionHasAnyPermission(session, ['products:manage', 'inventory:adjust', 'purchases:manage', 'pos:access', 'invoices:delete']);
    case 'categories':
      return sessionHasAnyPermission(session, ['categories:manage']);
    case 'suppliers':
      return sessionHasAnyPermission(session, ['suppliers:manage']);
    case 'purchases':
    case 'purchaseItems':
      return sessionHasAnyPermission(session, ['purchases:manage']);
    case 'customers':
      return sessionHasAnyPermission(session, ['customers:manage', 'pos:access']);
    case 'discounts':
      return sessionHasAnyPermission(session, ['discounts:manage']);
    case 'sales':
    case 'saleItems':
    case 'invoices':
      return sessionHasAnyPermission(session, ['pos:access', 'invoices:delete']);
    case 'inventoryMovements':
      return sessionHasAnyPermission(session, ['pos:access', 'inventory:adjust', 'purchases:manage', 'products:manage', 'invoices:delete']);
    default:
      return false;
  }
}

function createApiRouter(): express.Router {
  const router = express.Router();

  // Auth status for startup Access Selection & Staff Username dropdown
  router.get('/auth/status', (_req: Request, res: Response) => {
    try {
      dbStore.ensureDefaultEmployees();
      const admin = dbStore.getAdminRow();
      const empRows = dbStore.listEmployees();

      const staffList = empRows.map((row) => ({
        id: row.id,
        fullName: row.full_name,
        username: row.username || '',
        role: row.role,
        status: row.status,
        hasLogin: Boolean(row.has_login === 1 && row.password_hash),
      }));

      res.json({
        success: true,
        adminConfigured: Boolean(admin && admin.password_hash),
        adminSummary: admin
          ? {
              fullName: admin.full_name,
              username: admin.username,
              configured: true,
              hasSecurityQuestions: hasSecurityQuestions(admin),
            }
          : {
              fullName: '',
              username: '',
              configured: false,
              hasSecurityQuestions: false,
            },
        staffList,
      });
    } catch (error) {
      console.error('Error loading auth status:', error);
      res.status(500).json({ success: false, message: 'Unable to load portal status.' });
    }
  });

  // First-run Administrator setup
  router.post('/auth/setup-admin', (req: Request, res: Response) => {
    try {
      dbStore.ensureDefaultEmployees();
      const existingAdmin = dbStore.getAdminRow();
      if (existingAdmin && existingAdmin.password_hash) {
        res.status(409).json({
          success: false,
          message: 'Administrator account is already configured. Please sign in.',
        });
        return;
      }

      const body = req.body || {};
      const fullName = String(body.fullName || '').trim();
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const securityQuestionsInput = Array.isArray(body.securityQuestions) ? body.securityQuestions : [];

      if (fullName.length < 2 || fullName.length > 80) {
        res.status(400).json({ success: false, message: 'Administrator full name must be at least 2 characters.' });
        return;
      }
      if (username.length < 3 || username.length > 64) {
        res.status(400).json({ success: false, message: 'Administrator username must be between 3 and 64 characters.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ success: false, message: 'Administrator password must be at least 6 characters.' });
        return;
      }
      if (securityQuestionsInput.length !== 3) {
        res.status(400).json({ success: false, message: 'Please provide 3 security questions and answers.' });
        return;
      }

      const qTexts: string[] = securityQuestionsInput.map((q: { question?: unknown }) => String(q?.question || '').trim());
      if (new Set(qTexts).size !== 3 || qTexts.some((q: string) => !q)) {
        res.status(400).json({ success: false, message: 'Please pick 3 different security questions.' });
        return;
      }

      const answers: string[] = securityQuestionsInput.map((q: { answer?: unknown }) => normalizeSecurityAnswer(q?.answer));
      if (answers.some((a: string) => a.length < 2)) {
        res.status(400).json({ success: false, message: 'Each security answer must be at least 2 characters.' });
        return;
      }

      if (dbStore.getEmployeeByUsername(username)) {
        res.status(400).json({ success: false, message: 'Username already belongs to a Staff member.' });
        return;
      }

      const quickStaff = body.quickStaff && typeof body.quickStaff === 'object' ? body.quickStaff : null;
      let quickStaffPrepared: { enabled: boolean; username: string; salt: string; hash: string } | null = null;
      if (quickStaff && quickStaff.enabled) {
        const qsUser = String(quickStaff.username || '').trim();
        const qsPass = String(quickStaff.password || '');
        if (qsUser.length < 3 || qsUser.toLowerCase() === username.toLowerCase()) {
          res.status(400).json({ success: false, message: 'Staff username must be unique and at least 3 characters.' });
          return;
        }
        if (qsPass.length < 4) {
          res.status(400).json({ success: false, message: 'Quick staff password must be at least 4 characters.' });
          return;
        }
        const staffSalt = generateSalt();
        quickStaffPrepared = {
          enabled: true,
          username: qsUser,
          salt: staffSalt,
          hash: hashSecret(qsPass, staffSalt),
        };
      }

      const now = new Date().toISOString();
      const adminSalt = generateSalt();
      const adminHash = hashSecret(password, adminSalt);
      const secRecords: SecurityQuestionRecord[] = qTexts.map((question: string, idx: number) => {
        const aSalt = generateSalt();
        return {
          question,
          answerSalt: aSalt,
          answerHash: hashSecret(answers[idx], aSalt),
        };
      });

      dbStore.setupAdmin({
        fullName,
        username,
        adminSalt,
        adminHash,
        secJson: JSON.stringify(secRecords),
        now,
        quickStaff: quickStaffPrepared,
      });

      const created = createMartSession({
        type: 'admin',
        id: 'ADMIN-01',
        username,
        fullName,
        role: 'Administrator',
        acl: ['*'],
      });

      res.json({ success: true, ...created });
    } catch (error) {
      console.error('Admin setup failed:', error);
      res.status(500).json({ success: false, message: 'Could not create Administrator account.' });
    }
  });

  // Administrator login
  router.post('/auth/login-admin', (req: Request, res: Response) => {
    try {
      dbStore.ensureDefaultEmployees();
      const admin = dbStore.getAdminRow();
      if (!admin || !admin.password_hash) {
        res.status(404).json({ success: false, code: 'ADMIN_NOT_CONFIGURED', message: 'Administrator account is not set up yet.' });
        return;
      }

      const username = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      if (!username || !password) {
        res.status(400).json({ success: false, message: 'Please enter Administrator username and password.' });
        return;
      }

      const usernameMatches = username.toLowerCase() === admin.username.toLowerCase();
      const passwordMatches = usernameMatches && verifySecret(password, admin.password_salt, admin.password_hash);

      if (!usernameMatches || !passwordMatches) {
        if (dbStore.getEmployeeByUsername(username)) {
          res.status(401).json({
            success: false,
            message: 'That is a Staff account. Please go back and choose "Staff Access".',
          });
          return;
        }
        res.status(401).json({ success: false, message: 'Invalid Administrator username or password.' });
        return;
      }

      const created = createMartSession({
        type: 'admin',
        id: admin.id,
        username: admin.username,
        fullName: admin.full_name,
        role: 'Administrator',
        acl: ['*'],
      });

      res.json({ success: true, ...created });
    } catch (error) {
      console.error('Admin login error:', error);
      res.status(500).json({ success: false, message: 'Sign-in failed. Please try again.' });
    }
  });

  // Staff login
  router.post('/auth/login-staff', (req: Request, res: Response) => {
    try {
      dbStore.ensureDefaultEmployees();
      const username = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');

      if (!username) {
        res.status(400).json({ success: false, message: 'Please select a Staff username from the dropdown list.' });
        return;
      }
      if (!password) {
        res.status(400).json({ success: false, message: 'Please type your Staff password.' });
        return;
      }

      const admin = dbStore.getAdminRow();
      if (admin && admin.username.toLowerCase() === username.toLowerCase()) {
        res.status(401).json({
          success: false,
          message: 'Administrator credentials cannot sign into Staff Access. Choose "Administrator Access".',
        });
        return;
      }

      const staff = dbStore.getEmployeeByUsername(username);
      if (!staff) {
        res.status(404).json({ success: false, message: 'Selected Staff account was not found.' });
        return;
      }
      if (staff.has_login !== 1 || !staff.password_hash) {
        res.status(403).json({
          success: false,
          message: `Password has not been set yet for ${staff.full_name}. Ask the Administrator to set a password in Staff Management.`,
        });
        return;
      }
      if (staff.status !== 'Active') {
        res.status(403).json({ success: false, message: 'This Staff account is marked Inactive. Contact the Administrator.' });
        return;
      }

      if (!verifySecret(password, staff.password_salt, staff.password_hash)) {
        res.status(401).json({ success: false, message: 'Incorrect Staff password.' });
        return;
      }

      const acl = sanitizeAcl(parseJsonSafe<string[]>(staff.acl_json, []));
      const effectiveAcl = acl.length > 0 ? acl : (ROLE_PRESETS[staff.role] || ROLE_PRESETS['Cashier']);

      const created = createMartSession({
        type: 'staff',
        id: staff.id,
        username: staff.username || username,
        fullName: staff.full_name,
        role: staff.role || 'Staff',
        acl: effectiveAcl,
      });

      res.json({ success: true, ...created });
    } catch (error) {
      console.error('Staff login error:', error);
      res.status(500).json({ success: false, message: 'Staff sign-in failed.' });
    }
  });

  // Logout Mart session
  router.post('/auth/logout', (req: Request, res: Response) => {
    try {
      const rawToken = extractMartToken(req);
      if (rawToken) {
        dbStore.deleteSession(hashSessionToken(rawToken));
      }
      res.json({ success: true });
    } catch (error) {
      console.error('Logout error:', error);
      res.json({ success: true });
    }
  });

  // Forgot Password Step 1: Load 3 Security Question Texts
  router.post('/auth/forgot/load-questions', (req: Request, res: Response) => {
    try {
      const admin = dbStore.getAdminRow();
      if (!admin) {
        res.status(404).json({ success: false, code: 'ADMIN_NOT_CONFIGURED', message: 'No Administrator account exists yet.' });
        return;
      }

      const username = String(req.body?.username || '').trim();
      if (!username || username.toLowerCase() !== admin.username.toLowerCase()) {
        res.status(404).json({ success: false, message: 'No Administrator account matches that username.' });
        return;
      }

      if (!hasSecurityQuestions(admin)) {
        res.status(400).json({
          success: false,
          message: '3 Security Questions are not configured on this Administrator account yet. Sign in and set them under Settings -> Security Questions Recovery.',
        });
        return;
      }

      const qs = parseSecurityQuestions(admin);
      res.json({
        success: true,
        questions: qs.map((q) => q.question),
      });
    } catch (error) {
      console.error('Load security questions failed:', error);
      res.status(500).json({ success: false, message: 'Could not load security questions.' });
    }
  });

  // Forgot Password Step 2: Verify 3 Security Answers
  router.post('/auth/forgot/verify-questions', (req: Request, res: Response) => {
    try {
      const admin = dbStore.getAdminRow();
      if (!admin || !hasSecurityQuestions(admin)) {
        res.status(400).json({ success: false, message: '3 Security Questions are not configured for this Administrator account.' });
        return;
      }

      const trackerKey = `${req.ip || 'local'}:${admin.username.toLowerCase()}`;
      const state = forgotAttempts.get(trackerKey) || { failures: 0, cooldownUntil: 0 };
      const now = Date.now();
      if (now < state.cooldownUntil) {
        const waitSec = Math.ceil((state.cooldownUntil - now) / 1000);
        res.status(429).json({
          success: false,
          message: `Too many incorrect answers. Please wait ${waitSec}s before trying again.`,
        });
        return;
      }

      const username = String(req.body?.username || '').trim();
      if (!username || username.toLowerCase() !== admin.username.toLowerCase()) {
        res.status(400).json({ success: false, message: 'Administrator username mismatch.' });
        return;
      }

      const answers = Array.isArray(req.body?.answers) ? req.body.answers.map(normalizeSecurityAnswer) : [];
      if (answers.length !== 3 || answers.some((a: string) => !a)) {
        res.status(400).json({ success: false, message: 'Please answer all 3 security questions.' });
        return;
      }

      const qs = parseSecurityQuestions(admin);
      const allMatch =
        verifySecret(answers[0], qs[0].answerSalt, qs[0].answerHash) &&
        verifySecret(answers[1], qs[1].answerSalt, qs[1].answerHash) &&
        verifySecret(answers[2], qs[2].answerSalt, qs[2].answerHash);

      if (!allMatch) {
        state.failures += 1;
        if (state.failures >= 5) {
          state.cooldownUntil = now + 30_000;
          state.failures = 0;
          forgotAttempts.set(trackerKey, state);
          res.status(429).json({
            success: false,
            message: '5 incorrect verification attempts. Please wait 30 seconds before trying again.',
          });
          return;
        }
        forgotAttempts.set(trackerKey, state);
        res.status(401).json({
          success: false,
          message: `One or more security question answers did not match (${5 - state.failures} attempt(s) left before cooldown).`,
        });
        return;
      }

      forgotAttempts.delete(trackerKey);
      const recoveryToken = crypto.randomBytes(24).toString('hex');
      recoveryTokens.set(recoveryToken, {
        username: admin.username,
        expiresAt: now + RECOVERY_TTL_MS,
      });

      res.json({ success: true, recoveryToken });
    } catch (error) {
      console.error('Verify security questions failed:', error);
      res.status(500).json({ success: false, message: 'Verification error.' });
    }
  });

  // Forgot Password Step 3: Save New Password using Recovery Token
  router.post('/auth/forgot/reset', (req: Request, res: Response) => {
    try {
      const token = String(req.body?.recoveryToken || '');
      const newPassword = String(req.body?.newPassword || '');

      const record = recoveryTokens.get(token);
      if (!record || Date.now() > record.expiresAt) {
        if (token) recoveryTokens.delete(token);
        res.status(401).json({ success: false, message: 'Recovery session expired. Please verify your 3 Security Questions again.' });
        return;
      }

      if (newPassword.length < 6) {
        res.status(400).json({ success: false, message: 'New Administrator password must be at least 6 characters.' });
        return;
      }

      const admin = dbStore.getAdminRow();
      if (!admin || admin.username.toLowerCase() !== record.username.toLowerCase()) {
        res.status(400).json({ success: false, message: 'Administrator account mismatch. Please restart recovery.' });
        return;
      }

      const nextSalt = generateSalt();
      const nextHash = hashSecret(newPassword, nextSalt);
      const nowIso = new Date().toISOString();

      dbStore.updateAdminPassword(admin.id, nextSalt, nextHash, nowIso);
      recoveryTokens.delete(token);
      dbStore.deleteAdminSessions();

      res.json({ success: true, username: admin.username });
    } catch (error) {
      console.error('Forgot password reset failed:', error);
      res.status(500).json({ success: false, message: 'Could not reset password.' });
    }
  });

  // Admin: Update Admin Name, Username, Password
  router.post('/auth/admin-credentials', requireMartSession, requireMartAdmin, (req: MartAuthedRequest, res: Response) => {
    try {
      const admin = dbStore.getAdminRow();
      if (!admin) {
        res.status(404).json({ success: false, message: 'Administrator account not found.' });
        return;
      }

      const fullName = String(req.body?.fullName || '').trim() || admin.full_name;
      const username = String(req.body?.username || '').trim();
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');

      if (!currentPassword || !verifySecret(currentPassword, admin.password_salt, admin.password_hash)) {
        res.status(401).json({ success: false, message: 'Current Administrator password is incorrect.' });
        return;
      }

      if (username.length < 3 || username.length > 64) {
        res.status(400).json({ success: false, message: 'Administrator username must be between 3 and 64 characters.' });
        return;
      }

      if (dbStore.getEmployeeByUsername(username)) {
        res.status(400).json({ success: false, message: 'Username already belongs to a Staff account.' });
        return;
      }

      let nextSalt = admin.password_salt;
      let nextHash = admin.password_hash;
      if (newPassword) {
        if (newPassword.length < 6) {
          res.status(400).json({ success: false, message: 'New Administrator password must be at least 6 characters.' });
          return;
        }
        nextSalt = generateSalt();
        nextHash = hashSecret(newPassword, nextSalt);
      }

      const nowIso = new Date().toISOString();
      dbStore.updateAdminCredentials(admin.id, fullName, username, nextSalt, nextHash, nowIso);

      if (req.martSession) {
        dbStore.updateSessionIdentity(req.martSession.tokenHash, fullName, username);
      }

      res.json({
        success: true,
        adminSummary: {
          fullName,
          username,
          configured: true,
          hasSecurityQuestions: hasSecurityQuestions(admin),
        },
      });
    } catch (error) {
      console.error('Update admin credentials failed:', error);
      res.status(500).json({ success: false, message: 'Could not update administrator credentials.' });
    }
  });

  // Admin: Update 3 Security Questions
  router.post('/auth/recovery-questions', requireMartSession, requireMartAdmin, (req: MartAuthedRequest, res: Response) => {
    try {
      const admin = dbStore.getAdminRow();
      if (!admin) {
        res.status(404).json({ success: false, message: 'Administrator account not found.' });
        return;
      }

      const currentPassword = String(req.body?.currentPassword || '');
      if (!currentPassword || !verifySecret(currentPassword, admin.password_salt, admin.password_hash)) {
        res.status(401).json({ success: false, message: 'Current Administrator password is incorrect.' });
        return;
      }

      const items = Array.isArray(req.body?.questions) ? req.body.questions : [];
      if (items.length !== 3) {
        res.status(400).json({ success: false, message: 'All 3 security questions are required.' });
        return;
      }

      const qTexts: string[] = items.map((item: { question?: unknown }) => String(item?.question || '').trim());
      if (new Set(qTexts).size !== 3 || qTexts.some((q: string) => !q)) {
        res.status(400).json({ success: false, message: 'Select 3 distinct security questions.' });
        return;
      }

      const existingQs = parseSecurityQuestions(admin);
      const nextSecurityQuestions: SecurityQuestionRecord[] = [];

      for (let i = 0; i < 3; i++) {
        const normalizedAnswer = normalizeSecurityAnswer(items[i]?.answer);
        if (normalizedAnswer) {
          if (normalizedAnswer.length < 2) {
            res.status(400).json({ success: false, message: `Answer ${i + 1} must be at least 2 characters.` });
            return;
          }
          const aSalt = generateSalt();
          nextSecurityQuestions.push({
            question: qTexts[i],
            answerSalt: aSalt,
            answerHash: hashSecret(normalizedAnswer, aSalt),
          });
        } else if (existingQs[i] && existingQs[i].question === qTexts[i] && existingQs[i].answerHash) {
          nextSecurityQuestions.push(existingQs[i]);
        } else {
          res.status(400).json({ success: false, message: `Please enter Answer ${i + 1} for Security Question ${i + 1}.` });
          return;
        }
      }

      dbStore.updateAdminSecurityQuestions(admin.id, JSON.stringify(nextSecurityQuestions), new Date().toISOString());
      res.json({ success: true });
    } catch (error) {
      console.error('Update recovery questions failed:', error);
      res.status(500).json({ success: false, message: 'Could not save security questions.' });
    }
  });

  // Admin: Assign or Reset Staff Username, Password, Role & ACL
  router.post('/auth/staff-credentials', requireMartSession, requireMartAdmin, (req: MartAuthedRequest, res: Response) => {
    try {
      dbStore.ensureDefaultEmployees();
      const employeeId = String(req.body?.employeeId || '').trim();
      const cleanUsername = String(req.body?.username || '').trim();
      const newPassword = String(req.body?.newPassword || '');
      const role = String(req.body?.role || '').trim();
      const acl = sanitizeAcl(req.body?.acl);

      const emp = dbStore.getEmployeeById(employeeId);
      if (!emp) {
        res.status(404).json({ success: false, message: 'Staff member not found.' });
        return;
      }

      if (cleanUsername.length < 3 || cleanUsername.length > 64) {
        res.status(400).json({ success: false, message: 'Staff username must be at least 3 characters.' });
        return;
      }

      const admin = dbStore.getAdminRow();
      if (admin && admin.username.toLowerCase() === cleanUsername.toLowerCase()) {
        res.status(400).json({ success: false, message: 'Username cannot match the Administrator username.' });
        return;
      }

      const conflict = dbStore.getEmployeeByUsername(cleanUsername, employeeId);
      if (conflict) {
        res.status(400).json({ success: false, message: `Username "${cleanUsername}" is already assigned to ${conflict.full_name}.` });
        return;
      }

      const hasExistingLogin = emp.has_login === 1 && Boolean(emp.password_hash);
      if (!hasExistingLogin && newPassword.length < 4) {
        res.status(400).json({ success: false, message: 'Please enter a password (min 4 characters) to activate Staff login.' });
        return;
      }
      if (newPassword && newPassword.length < 4) {
        res.status(400).json({ success: false, message: 'Staff password must be at least 4 characters.' });
        return;
      }
      if (acl.length === 0) {
        res.status(400).json({ success: false, message: 'Select at least one ACL permission for this Staff account.' });
        return;
      }

      let nextHasLogin = emp.has_login;
      let nextSalt = emp.password_salt;
      let nextHash = emp.password_hash;
      if (newPassword) {
        nextSalt = generateSalt();
        nextHash = hashSecret(newPassword, nextSalt);
        nextHasLogin = 1;
      }

      const nextRole = role || emp.role;
      const updated = dbStore.updateEmployeeCreds({
        id: employeeId,
        username: cleanUsername,
        role: nextRole,
        aclJson: JSON.stringify(acl),
        hasLogin: nextHasLogin,
        salt: nextSalt,
        hash: nextHash,
        nowIso: new Date().toISOString(),
      });

      res.json({
        success: true,
        employee: updated ? sanitizeEmployeeForClient(updated) : null,
      });
    } catch (error) {
      console.error('Staff credentials update failed:', error);
      res.status(500).json({ success: false, message: 'Could not save staff credentials.' });
    }
  });

  // Hydrate all authorized collections & sanitized employees on login
  router.get('/db/bootstrap', requireMartSession, (req: MartAuthedRequest, res: Response) => {
    try {
      dbStore.ensureDefaultEmployees();
      const admin = dbStore.getAdminRow();
      const empRows = dbStore.listEmployees();
      const colRows = dbStore.listCollections();

      const collectionsMap: Record<string, unknown> = {};
      for (const row of colRows) {
        if (BUSINESS_COLLECTIONS.has(row.name)) {
          collectionsMap[row.name] = parseJsonSafe<unknown>(row.data_json, null);
        }
      }
      collectionsMap.employees = empRows.map(sanitizeEmployeeForClient);

      res.json({
        success: true,
        session: {
          type: req.martSession!.type,
          id: req.martSession!.id,
          username: req.martSession!.username,
          fullName: req.martSession!.fullName,
          role: req.martSession!.role,
          acl: req.martSession!.acl,
        },
        adminSummary: admin
          ? {
              fullName: admin.full_name,
              username: admin.username,
              configured: true,
              hasSecurityQuestions: hasSecurityQuestions(admin),
              securityQuestionTexts: req.martSession!.type === 'admin'
                ? parseSecurityQuestions(admin).map((q) => q.question)
                : [],
            }
          : {
              fullName: 'Sarmad Ali',
              username: 'admin',
              configured: false,
              hasSecurityQuestions: false,
              securityQuestionTexts: [],
            },
        collections: collectionsMap,
      });
    } catch (error) {
      console.error('Database bootstrap failed:', error);
      res.status(500).json({ success: false, message: 'Failed to load store data.' });
    }
  });

  // Save a collection with ACL & field-level integrity enforcement
  router.put('/db/collection/:name', requireMartSession, (req: MartAuthedRequest, res: Response) => {
    try {
      const name = String(req.params.name || '').trim();
      if (name !== 'employees' && !BUSINESS_COLLECTIONS.has(name)) {
        res.status(400).json({ success: false, message: 'Unknown or protected collection.' });
        return;
      }

      if (!canWriteCollection(req.martSession!, name)) {
        res.status(403).json({ success: false, message: `Access denied for updating "${name}".` });
        return;
      }

      const data = req.body?.data;
      if (data === undefined || data === null) {
        res.status(400).json({ success: false, message: 'Missing collection payload.' });
        return;
      }

      const nowIso = new Date().toISOString();

      if (name === 'employees') {
        if (!Array.isArray(data)) {
          res.status(400).json({ success: false, message: 'Employees collection must be an array.' });
          return;
        }
        const isAdmin = req.martSession!.type === 'admin';
        const freshRows = dbStore.syncEmployeesCollection(data as Array<Record<string, unknown>>, isAdmin, nowIso);
        res.json({ success: true, data: freshRows.map(sanitizeEmployeeForClient) });
        return;
      }

      dbStore.upsertCollection(name, JSON.stringify(data), nowIso);
      res.json({ success: true });
    } catch (error) {
      console.error('Collection write failed:', error);
      res.status(500).json({ success: false, message: 'Could not save data.' });
    }
  });

  // Admin: Bulk import backup JSON
  router.post('/db/import', requireMartSession, requireMartAdmin, (req: MartAuthedRequest, res: Response) => {
    try {
      const incoming = req.body?.collections;
      if (!incoming || typeof incoming !== 'object') {
        res.status(400).json({ success: false, message: 'Invalid backup collections payload.' });
        return;
      }

      const entries: Array<[string, string]> = [];
      for (const [key, val] of Object.entries(incoming as Record<string, unknown>)) {
        if (BUSINESS_COLLECTIONS.has(key) && val !== undefined && val !== null) {
          entries.push([key, JSON.stringify(val)]);
        }
      }

      dbStore.importCollections(entries, new Date().toISOString());
      res.json({ success: true, importedCount: entries.length });
    } catch (error) {
      console.error('Bulk import failed:', error);
      res.status(500).json({ success: false, message: 'Backup import failed.' });
    }
  });

  // Admin: Reset business collections to defaults while preserving Admin & Staff credentials
  router.post('/db/reset', requireMartSession, requireMartAdmin, (_req: MartAuthedRequest, res: Response) => {
    try {
      dbStore.clearCollections();
      res.json({ success: true });
    } catch (error) {
      console.error('Reset failed:', error);
      res.status(500).json({ success: false, message: 'Failed to reset store data.' });
    }
  });

  // Admin/Manager: Upload product photograph to local project storage
  router.post('/products/upload-image', requireMartSession, async (req: MartAuthedRequest, res: Response) => {
    try {
      if (!sessionHasAnyPermission(req.martSession!, ['products:manage'])) {
        res.status(403).json({ success: false, message: 'Permission "products:manage" is required to upload product images.' });
        return;
      }

      const dataUrl = String(req.body?.dataUrl || '').trim();
      const match = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
      if (!match) {
        res.status(400).json({ success: false, message: 'Unsupported image format. Please upload PNG, JPG, or WebP.' });
        return;
      }

      const declaredType = match[1].toLowerCase();
      const cleanBase64 = match[2].replace(/\s+/g, '');
      const buffer = Buffer.from(cleanBase64, 'base64');

      if (buffer.length < 64) {
        res.status(400).json({ success: false, message: 'Uploaded image file is empty or corrupted.' });
        return;
      }
      if (buffer.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({ success: false, message: 'Image exceeds maximum allowed size of 5 MB.' });
        return;
      }

      // Verify binary magic bytes match declared raster image type
      const isPng = buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
      const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      const isWebp =
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP';

      const validMagic =
        (declaredType === 'png' && isPng) ||
        ((declaredType === 'jpg' || declaredType === 'jpeg') && isJpeg) ||
        (declaredType === 'webp' && isWebp) ||
        isPng ||
        isJpeg ||
        isWebp;

      if (!validMagic) {
        res.status(400).json({ success: false, message: 'File signature validation failed. Upload a valid PNG, JPEG, or WebP photo.' });
        return;
      }

      fs.mkdirSync(PRODUCT_UPLOADS_DIR, { recursive: true });
      const rawHint = String(req.body?.productId || 'product')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 24) || 'product';
      const randomHex = crypto.randomBytes(6).toString('hex');

      let finalFilename = `${rawHint}-${Date.now()}-${randomHex}.webp`;
      let targetPath = path.resolve(PRODUCT_UPLOADS_DIR, finalFilename);
      if (!targetPath.startsWith(PRODUCT_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ success: false, message: 'Invalid storage path.' });
        return;
      }

      try {
        const sharpMod = await import('sharp');
        const sharpFn = sharpMod.default;
        await sharpFn(buffer)
          .rotate()
          .resize(480, 480, {
            fit: 'contain',
            background: { r: 255, g: 255, b: 255, alpha: 1 },
            withoutEnlargement: true,
          })
          .webp({ quality: 86 })
          .toFile(targetPath);
      } catch {
        // Fallback if sharp unavailable: write verified binary directly with verified extension
        const ext = isPng ? 'png' : isWebp ? 'webp' : 'jpg';
        finalFilename = `${rawHint}-${Date.now()}-${randomHex}.${ext}`;
        targetPath = path.resolve(PRODUCT_UPLOADS_DIR, finalFilename);
        if (!targetPath.startsWith(PRODUCT_UPLOADS_DIR + path.sep)) {
          res.status(400).json({ success: false, message: 'Invalid storage path.' });
          return;
        }
        fs.writeFileSync(targetPath, buffer);
      }

      res.json({
        success: true,
        imagePath: `/assets/products/uploads/${finalFilename}`,
      });
    } catch (error) {
      console.error('Product image upload failed:', error);
      res.status(500).json({ success: false, message: 'Failed to save product image locally.' });
    }
  });

  // Admin/Manager: Delete an admin-uploaded product photograph safely inside uploads/
  router.post('/products/delete-uploaded-image', requireMartSession, (req: MartAuthedRequest, res: Response) => {
    try {
      if (!sessionHasAnyPermission(req.martSession!, ['products:manage'])) {
        res.status(403).json({ success: false, message: 'Permission "products:manage" is required.' });
        return;
      }

      const imagePath = String(req.body?.imagePath || '').trim();
      const prefix = '/assets/products/uploads/';
      if (!imagePath.startsWith(prefix)) {
        // Not an admin-uploaded custom file (stock catalog asset); succeed cleanly without deleting stock photo
        res.json({ success: true, deleted: false });
        return;
      }

      const relName = imagePath.slice(prefix.length);
      if (!relName || relName.includes('/') || relName.includes('\\') || relName.includes('..')) {
        res.status(400).json({ success: false, message: 'Invalid uploaded image reference.' });
        return;
      }

      const targetPath = path.resolve(PRODUCT_UPLOADS_DIR, relName);
      if (!targetPath.startsWith(PRODUCT_UPLOADS_DIR + path.sep)) {
        res.status(400).json({ success: false, message: 'Path traversal rejected.' });
        return;
      }

      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
        res.json({ success: true, deleted: true });
        return;
      }
      res.json({ success: true, deleted: false });
    } catch (error) {
      console.error('Delete uploaded image failed:', error);
      res.status(500).json({ success: false, message: 'Could not remove uploaded image.' });
    }
  });

  return router;
}

async function startServer(): Promise<void> {
  await initDatabase();
  dbStore.ensureDefaultEmployees();
  fs.mkdirSync(PRODUCT_UPLOADS_DIR, { recursive: true });

  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.use('/api', createApiRouter());

  app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API Error:', err.message);
    res.status(500).json({ success: false, message: 'Internal server error.' });
  });

  // Always serve local offline product/category photography & runtime uploads directly
  app.use('/assets', express.static(PUBLIC_ASSETS_DIR));
  app.use('/public/assets', express.static(PUBLIC_ASSETS_DIR));

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use('/js', express.static(path.resolve(process.cwd(), 'js')));
    app.use('/css', express.static(path.resolve(process.cwd(), 'css')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Madina Mart server running on http://0.0.0.0:${PORT} (DB: ${activeStorageLabel})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
