import type { AuditLogEntry, StudioDatabase } from '../types/studio';

export type StorageBackend = 'indexeddb' | 'memory';

export interface StudioRepository {
  load(seedFactory: () => StudioDatabase): Promise<StudioDatabase>;
  save(db: StudioDatabase): Promise<StudioDatabase>;
  reset(seedFactory: () => StudioDatabase): Promise<StudioDatabase>;
  appendAuditEvent(entry: AuditLogEntry): Promise<StudioDatabase | null>;
  getStorageBackend(): StorageBackend;
  getLastError(): string | null;
  exportPreMigrationBackup(): Promise<string | null>;
}

const DB_NAME = 'directors-ghost-production';
const DB_VERSION = 2;
const STORE_NAME = 'studio_state';
const BLOB_STORE_NAME = 'blob_assets';
const RECORD_KEY = 'workspace_db_a2a';
const PRE_MIGRATION_BACKUP_KEY = 'directors_ghost_pre_migration_backup';

function formatStorageError(err: unknown, fallback: string): string {
  if (!err || typeof err !== 'object') return fallback;
  const domErr = err as { name?: string; message?: string };
  if (domErr.name === 'QuotaExceededError') {
    return 'Browser storage quota exceeded. Export a JSON backup in Settings and remove unused assets.';
  }
  if (domErr.name === 'SecurityError' || domErr.name === 'InvalidStateError') {
    return 'Persistent browser storage is unavailable (private browsing or restricted context). Running in temporary memory mode.';
  }
  if (domErr.name === 'VersionError') {
    return 'Stored workspace schema is newer than this app version. Export a backup before resetting.';
  }
  return domErr.message || fallback;
}

function cloneData<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function enforceAppendOnlyAuditLog(
  persisted: StudioDatabase | null,
  incoming: StudioDatabase
): StudioDatabase {
  const existingAudit = persisted?.auditLog ?? [];
  const nextAudit = incoming.auditLog ?? [];
  if (existingAudit.length === 0) {
    return incoming;
  }

  // Immutable append-only guarantee: previously persisted entries cannot be modified or removed.
  const preservedPrefix = cloneData(existingAudit);
  const existingIds = new Set(preservedPrefix.map((e) => e.id));
  const newlyAppended = nextAudit
    .filter((e) => !existingIds.has(e.id))
    .map((e, idx) => ({
      ...cloneData(e),
      sequence: preservedPrefix.length + idx + 1,
    }));

  return {
    ...incoming,
    auditLog: [...preservedPrefix, ...newlyAppended],
  };
}

export class IndexedDBRepository implements StudioRepository {
  private memoryStore = new Map<string, StudioDatabase>();
  private backend: StorageBackend = 'memory';
  private lastError: string | null = null;
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private readonly dbName: string;

  constructor(dbName = DB_NAME) {
    this.dbName = dbName;
  }

  getStorageBackend(): StorageBackend {
    return this.backend;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  private tryPersistPreMigrationBackup(snapshot: StudioDatabase | null): string | null {
    if (!snapshot) return null;
    try {
      const json = JSON.stringify(snapshot);
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(PRE_MIGRATION_BACKUP_KEY, json);
        } catch {
          // Quota or private mode may block localStorage backup; still return JSON string.
        }
      }
      return json;
    } catch {
      return null;
    }
  }

  async exportPreMigrationBackup(): Promise<string | null> {
    const current = this.memoryStore.get(RECORD_KEY) ?? (await this.readFromIdb());
    return this.tryPersistPreMigrationBackup(current);
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.backend = 'memory';
      this.lastError = null;
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(this.dbName, DB_VERSION);
        req.onupgradeneeded = (event) => {
          const db = req.result;
          const oldVersion = event.oldVersion ?? 0;
          if (oldVersion > 0 && oldVersion < DB_VERSION && db.objectStoreNames.contains(STORE_NAME)) {
            try {
              const upgradeTx = req.transaction;
              if (upgradeTx) {
                const getReq = upgradeTx.objectStore(STORE_NAME).get(RECORD_KEY);
                getReq.onsuccess = () => {
                  const prev = getReq.result as StudioDatabase | undefined;
                  if (prev) {
                    this.tryPersistPreMigrationBackup(prev);
                  }
                };
              }
            } catch {
              // Best-effort pre-migration backup; never abort a valid schema upgrade.
            }
          }
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
          if (!db.objectStoreNames.contains(BLOB_STORE_NAME)) {
            db.createObjectStore(BLOB_STORE_NAME);
          }
        };
        req.onblocked = () => {
          this.backend = 'memory';
          this.lastError =
            'Database upgrade is blocked by another open tab. Close other tabs or reload to keep changes saved.';
          resolve(null);
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
            this.lastError = 'Workspace storage was updated in another tab. Reload to sync.';
          };
          this.backend = 'indexeddb';
          this.lastError = null;
          resolve(db);
        };
        req.onerror = () => {
          this.backend = 'memory';
          this.lastError = formatStorageError(
            req.error,
            'Could not open local IndexedDB storage; running in temporary memory mode.'
          );
          resolve(null);
        };
      } catch (err) {
        this.backend = 'memory';
        this.lastError = formatStorageError(
          err,
          'Could not initialize local IndexedDB storage; running in temporary memory mode.'
        );
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  private async readFromIdb(): Promise<StudioDatabase | null> {
    const db = await this.openDb();
    if (!db) return this.memoryStore.get(RECORD_KEY) ?? null;

    return new Promise<StudioDatabase | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(RECORD_KEY);
        req.onsuccess = () => {
          resolve((req.result as StudioDatabase | undefined) ?? null);
        };
        req.onerror = () => {
          this.lastError = formatStorageError(req.error, 'Failed to read workspace from local storage.');
          resolve(this.memoryStore.get(RECORD_KEY) ?? null);
        };
      } catch (err) {
        this.lastError = formatStorageError(err, 'Failed to read workspace from local storage.');
        resolve(this.memoryStore.get(RECORD_KEY) ?? null);
      }
    });
  }

  private async writeToIdb(data: StudioDatabase): Promise<void> {
    const snapshot = cloneData(data);
    this.memoryStore.set(RECORD_KEY, snapshot);

    const db = await this.openDb();
    if (!db) return;

    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(snapshot, RECORD_KEY);
        req.onsuccess = () => {
          this.lastError = null;
          resolve();
        };
        req.onerror = () => {
          const message = formatStorageError(req.error, 'IndexedDB write failed.');
          this.lastError = message;
          reject(new Error(message));
        };
        tx.onabort = () => {
          const message = formatStorageError(tx.error, 'IndexedDB transaction aborted.');
          this.lastError = message;
          reject(new Error(message));
        };
      } catch (err) {
        const message = formatStorageError(err, 'IndexedDB write failed.');
        this.lastError = message;
        reject(new Error(message));
      }
    });
  }

  async load(seedFactory: () => StudioDatabase): Promise<StudioDatabase> {
    const existing = await this.readFromIdb();
    if (existing) {
      const cloned = cloneData(existing);
      this.memoryStore.set(RECORD_KEY, cloned);
      return cloneData(cloned);
    }
    const seeded = cloneData(seedFactory());
    await this.writeToIdb(seeded);
    return seeded;
  }

  async save(db: StudioDatabase): Promise<StudioDatabase> {
    const persisted = this.memoryStore.get(RECORD_KEY) ?? (await this.readFromIdb());
    const enforced = enforceAppendOnlyAuditLog(persisted, cloneData(db));
    const next: StudioDatabase = {
      ...enforced,
      lastSavedAt: new Date().toISOString(),
    };
    await this.writeToIdb(next);
    return next;
  }

  async appendAuditEvent(entry: AuditLogEntry): Promise<StudioDatabase | null> {
    const current = this.memoryStore.get(RECORD_KEY) ?? (await this.readFromIdb());
    if (!current) return null;
    const currentLog = current.auditLog ?? [];
    if (currentLog.some((e) => e.id === entry.id)) {
      return cloneData(current);
    }
    const appended: AuditLogEntry = {
      ...cloneData(entry),
      sequence: currentLog.length + 1,
    };
    const next: StudioDatabase = {
      ...cloneData(current),
      auditLog: [...currentLog, appended],
      lastSavedAt: new Date().toISOString(),
    };
    await this.writeToIdb(next);
    return next;
  }

  async reset(seedFactory: () => StudioDatabase): Promise<StudioDatabase> {
    const fresh: StudioDatabase = {
      ...cloneData(seedFactory()),
      lastSavedAt: new Date().toISOString(),
    };
    await this.writeToIdb(fresh);
    return fresh;
  }
}

export class UndoRedoStack<T> {
  private past: T[] = [];
  private future: T[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 40) {
    this.maxEntries = maxEntries;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get undoCount(): number {
    return this.past.length;
  }

  get redoCount(): number {
    return this.future.length;
  }

  pushPrevious(state: T): void {
    this.past.push(cloneData(state));
    if (this.past.length > this.maxEntries) {
      this.past.shift();
    }
    this.future = [];
  }

  undo(current: T): T | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(cloneData(current));
    return cloneData(prev);
  }

  redo(current: T): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(cloneData(current));
    return cloneData(next);
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }
}
