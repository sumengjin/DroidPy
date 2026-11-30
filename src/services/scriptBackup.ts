import { PythonFile, ScriptBackupSnapshot } from '../types/ide';

const BACKUP_STORAGE_KEY = 'droidpy_script_backups_v1';

const NATIVE_BACKUP_STORE_ERROR = '__DROIDPY_NATIVE_BACKUP_STORE_ERROR__';

function readRawBackupStore(): string | null {
  const bridge = typeof window !== 'undefined' ? window.DroidPyNative : undefined;
  if (bridge?.readScriptBackups) {
    const nativeRaw = bridge.readScriptBackups();
    if (nativeRaw === NATIVE_BACKUP_STORE_ERROR) {
      throw new Error('DROIDPY_BACKUP_STORE_CORRUPT');
    }
    if (nativeRaw.trim()) return nativeRaw;

    // One-time, lossless migration: keep the old localStorage copy as a
    // recovery fallback, but use the validated private native file thereafter.
    const legacyRaw = localStorage.getItem(BACKUP_STORAGE_KEY);
    if (legacyRaw !== null) {
      if (!bridge.writeScriptBackups?.(legacyRaw)) {
        throw new Error('DROIDPY_BACKUP_MIGRATION_FAILED');
      }
      return legacyRaw;
    }
    return null;
  }
  return localStorage.getItem(BACKUP_STORAGE_KEY);
}

function writeRawBackupStore(raw: string): void {
  const bridge = typeof window !== 'undefined' ? window.DroidPyNative : undefined;
  if (bridge?.readScriptBackups) {
    if (!bridge.writeScriptBackups || !bridge.writeScriptBackups(raw)) {
      throw new Error('DROIDPY_BACKUP_SAVE_FAILED');
    }
    return;
  }
  localStorage.setItem(BACKUP_STORAGE_KEY, raw);
}

function calcFilesBytes(files: PythonFile[]): number {
  let bytes = 0;
  for (const f of files) {
    bytes += new Blob([f.content]).size;
  }
  return bytes;
}

function makeBackupId(): string {
  return `bak-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isBackupSnapshot(value: unknown): value is ScriptBackupSnapshot {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<ScriptBackupSnapshot>;
  return (
    typeof item.id === 'string' &&
    typeof item.createdAt === 'number' &&
    typeof item.label === 'string' &&
    Array.isArray(item.files) &&
    item.files.every(
      (file) =>
        Boolean(file) &&
        typeof file === 'object' &&
        typeof (file as Partial<PythonFile>).name === 'string' &&
        typeof (file as Partial<PythonFile>).content === 'string'
    )
  );
}

/**
 * Strictly reads the backup store. A malformed store must never be treated as
 * empty during a write, because doing so could overwrite the only recoverable
 * copy of the user's snapshots.
 */
export type ScriptBackupReadResult =
  | { status: 'missing'; backups: [] }
  | { status: 'valid'; backups: ScriptBackupSnapshot[] }
  | { status: 'invalid'; reason: 'corrupt' };

/**
 * Strict, read-only view for native consumers. Unlike listScriptBackups(),
 * this preserves the distinction between an absent store and damaged data.
 * It never repairs, initializes, or writes the localStorage key.
 */
export function readScriptBackupsStrict(): ScriptBackupReadResult {
  const raw = readRawBackupStore();
  if (raw === null) return { status: 'missing', backups: [] };

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isBackupSnapshot)) {
      return { status: 'invalid', reason: 'corrupt' };
    }
    return {
      status: 'valid',
      backups: [...parsed].sort((a, b) => b.createdAt - a.createdAt),
    };
  } catch {
    return { status: 'invalid', reason: 'corrupt' };
  }
}

function readSnapshotsStrict(): ScriptBackupSnapshot[] {
  const result = readScriptBackupsStrict();
  if (result.status === 'invalid') {
    throw new Error('DROIDPY_BACKUP_STORE_CORRUPT');
  }
  return result.backups;
}

/**
 * Writes exactly the requested snapshot list. localStorage.setItem is atomic
 * for a single key: on quota failure the previous value remains untouched.
 * Never evict older snapshots automatically to make a new backup fit.
 */
function writeSnapshots(list: ScriptBackupSnapshot[]): ScriptBackupSnapshot[] {
  try {
    writeRawBackupStore(JSON.stringify(list));
  } catch {
    throw new Error('DROIDPY_BACKUP_SAVE_FAILED');
  }
  return [...list].sort((a, b) => b.createdAt - a.createdAt);
}

export function listScriptBackups(): ScriptBackupSnapshot[] {
  try {
    return readSnapshotsStrict();
  } catch {
    // Read-only UI listing may degrade to empty, but all write operations use
    // readSnapshotsStrict() and therefore refuse to overwrite damaged data.
    return [];
  }
}

export function createScriptBackup(
  files: PythonFile[],
  label?: string,
  reason: ScriptBackupSnapshot['reason'] = 'manual'
): ScriptBackupSnapshot {
  const clonedFiles: PythonFile[] = files.map((f) => ({
    id: String(f.id),
    name: String(f.name),
    content: String(f.content),
    updatedAt: typeof f.updatedAt === 'number' ? f.updatedAt : Date.now(),
  }));

  const now = Date.now();
  const d = new Date(now);
  const stamp = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(
    d.getHours()
  ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  const snapshot: ScriptBackupSnapshot = {
    id: makeBackupId(),
    createdAt: now,
    label: (label ?? '').trim() || `Snapshot ${stamp}`,
    reason,
    fileCount: clonedFiles.length,
    totalBytes: calcFilesBytes(clonedFiles),
    files: clonedFiles,
  };

  const nativeBridge = typeof window !== 'undefined' ? window.DroidPyNative : undefined;
  if (nativeBridge?.createScriptBackup) {
    // Ensure any pre-existing localStorage snapshots are migrated before mutation.
    readSnapshotsStrict();
    const raw = nativeBridge.createScriptBackup(JSON.stringify(clonedFiles), snapshot.label, reason, now);
    if (raw === '__DROIDPY_NATIVE_BACKUP_OPERATION_ERROR__') throw new Error('DROIDPY_BACKUP_SAVE_FAILED');
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.every(isBackupSnapshot) || !parsed[0]) {
        throw new Error('Invalid native backup response');
      }
      return parsed[0] as ScriptBackupSnapshot;
    } catch {
      throw new Error('DROIDPY_BACKUP_SAVE_FAILED');
    }
  }

  // Do not silently evict any previous backup. If storage is full, this throws
  // and the caller must report failure; the previous stored value is retained.
  const existing = readSnapshotsStrict();
  writeSnapshots([snapshot, ...existing]);
  return snapshot;
}

export function deleteScriptBackup(id: string): ScriptBackupSnapshot[] {
  const nativeBridge = typeof window !== 'undefined' ? window.DroidPyNative : undefined;
  if (nativeBridge?.deleteScriptBackup) {
    readSnapshotsStrict();
    const raw = nativeBridge.deleteScriptBackup(id);
    if (raw === '__DROIDPY_NATIVE_BACKUP_OPERATION_ERROR__') throw new Error('DROIDPY_BACKUP_SAVE_FAILED');
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.every(isBackupSnapshot)) throw new Error('Invalid native backup response');
      return [...parsed].sort((a, b) => b.createdAt - a.createdAt);
    } catch {
      throw new Error('DROIDPY_BACKUP_SAVE_FAILED');
    }
  }
  const next = readSnapshotsStrict().filter((b) => b.id !== id);
  return writeSnapshots(next);
}

export function exportScriptBackupJson(snapshot: ScriptBackupSnapshot): string {
  const nativeBridge = typeof window !== 'undefined' ? window.DroidPyNative : undefined;
  if (nativeBridge?.exportScriptBackup) {
    const raw = nativeBridge.exportScriptBackup(snapshot.id, Date.now());
    if (raw === '__DROIDPY_NATIVE_BACKUP_OPERATION_ERROR__' || !raw.trim()) throw new Error('DROIDPY_BACKUP_EXPORT_FAILED');
    return raw;
  }
  return JSON.stringify(
    {
      format: 'droidpy-script-backup-v1',
      exportedAt: Date.now(),
      snapshot,
    },
    null,
    2
  );
}

export function parseScriptBackupJson(raw: string): ScriptBackupSnapshot | null {
  const nativeBridge = typeof window !== 'undefined' ? window.DroidPyNative : undefined;
  if (nativeBridge?.importScriptBackup) {
    try {
      // Preserve any existing legacy snapshots before native import mutates the store.
      readSnapshotsStrict();
      const result = nativeBridge.importScriptBackup(raw, Date.now());
      if (result === '__DROIDPY_NATIVE_BACKUP_OPERATION_ERROR__') return null;
      const parsed: unknown = JSON.parse(result);
      if (!Array.isArray(parsed) || !parsed.every(isBackupSnapshot) || !parsed[0]) return null;
      return parsed[0] as ScriptBackupSnapshot;
    } catch {
      return null;
    }
  }
  try {
    const parsed = JSON.parse(raw) as {
      format?: string;
      snapshot?: Partial<ScriptBackupSnapshot>;
      files?: unknown;
      label?: string;
    };
    const srcFiles = Array.isArray(parsed?.snapshot?.files)
      ? parsed.snapshot.files
      : Array.isArray(parsed?.files)
      ? parsed.files
      : null;
    if (!srcFiles || srcFiles.length === 0) return null;

    const validFiles: PythonFile[] = [];
    for (const item of srcFiles) {
      if (item && typeof item === 'object') {
        const rec = item as Partial<PythonFile>;
        if (typeof rec.name === 'string' && rec.name.trim() && typeof rec.content === 'string') {
          validFiles.push({
            id: typeof rec.id === 'string' && rec.id ? rec.id : `imp-${Date.now()}-${validFiles.length}`,
            name: rec.name.trim(),
            content: rec.content,
            updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
          });
        }
      }
    }
    if (validFiles.length === 0) return null;

    const rawLabel =
      (typeof parsed?.snapshot?.label === 'string' && parsed.snapshot.label.trim()) ||
      (typeof parsed?.label === 'string' && parsed.label.trim()) ||
      'Imported Backup';

    return createScriptBackup(validFiles, rawLabel, 'import');
  } catch {
    return null;
  }
}
