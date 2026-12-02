import { PythonFile } from '../types/ide';

export interface StorageEstimateInfo {
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
  persisted: boolean;
}

export interface DirectoryHandleLike {
  name: string;
  kind: 'directory';
  values: () => AsyncIterable<FileSystemHandleLike>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<FileSystemFileHandleLike>;
  getDirectoryHandle: (name: string, options?: { create?: boolean }) => Promise<DirectoryHandleLike>;
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

interface FileSystemHandleLike {
  kind: 'file' | 'directory';
  name: string;
}

interface FileSystemFileHandleLike extends FileSystemHandleLike {
  kind: 'file';
  getFile: () => Promise<File>;
  createWritable: () => Promise<{
    write: (data: string) => Promise<void>;
    close: () => Promise<void>;
    abort?: () => Promise<void>;
  }>;
}

export function supportsDirectoryAccess(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function getStorageStatus(): Promise<StorageEstimateInfo> {
  try {
    const hasEstimate = typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function';
    const hasPersisted = typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persisted === 'function';
    const estimate = hasEstimate ? await navigator.storage.estimate() : { usage: 0, quota: 0 };
    const persisted = hasPersisted ? await navigator.storage.persisted() : false;
    return {
      supported: hasEstimate,
      usageBytes: estimate.usage ?? 0,
      quotaBytes: estimate.quota ?? 0,
      persisted,
    };
  } catch {
    return {
      supported: false,
      usageBytes: 0,
      quotaBytes: 0,
      persisted: false,
    };
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
    return false;
  } catch {
    return false;
  }
}

export async function requestLinkedDirectory(): Promise<DirectoryHandleLike | null> {
  const win = window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<DirectoryHandleLike>;
  };
  if (typeof win.showDirectoryPicker !== 'function') {
    return null;
  }
  const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
  if (handle.requestPermission) {
    const state = await handle.requestPermission({ mode: 'readwrite' });
    if (state !== 'granted') {
      throw new Error('未取得資料夾讀寫授權');
    }
  }
  return handle;
}

const WORKSPACE_TEXT_EXTENSIONS = [
  '.py',
  '.json',
  '.csv',
  '.txt',
  '.md',
  '.html',
  '.xml',
  '.yaml',
  '.yml',
  '.ini',
  '.cfg',
  '.log',
  '.sh',
  '.toml',
];

function isSupportedWorkspaceFilename(name: string): boolean {
  const lower = name.toLowerCase();
  return lower === 'requirements.txt' || WORKSPACE_TEXT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export async function pickDirectoryFilesViaInput(): Promise<{
  folderName: string;
  files: PythonFile[];
} | null> {
  if (typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.opacity = '0';

    let settled = false;
    const cleanup = () => {
      window.removeEventListener('focus', onWindowFocus);
      input.remove();
    };

    const finish = (result: { folderName: string; files: PythonFile[] } | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const onWindowFocus = () => {
      window.setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finish(null);
        }
      }, 600);
    };

    input.addEventListener('cancel', () => finish(null), { once: true });
    input.addEventListener(
      'change',
      async () => {
        const list = input.files;
        if (!list || list.length === 0) {
          finish(null);
          return;
        }
        const imported: PythonFile[] = [];
        let folderName = 'local-folder';
        for (const file of Array.from(list)) {
          const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
          if (rel.includes('/')) {
            folderName = rel.split('/')[0] || folderName;
          }
          const basename = file.name;
          if (!basename || basename.startsWith('.') || !isSupportedWorkspaceFilename(basename)) {
            continue;
          }
          if (file.size > 512 * 1024) continue;
          try {
            const text = await file.text();
            const relativePath = rel.includes('/') ? rel.split('/').slice(1).join('/') : basename;
            imported.push({
              id: `dir-${relativePath}-${file.lastModified}-${Math.random().toString(36).slice(2, 6)}`,
              name: basename,
              relativePath,
              content: text,
              updatedAt: file.lastModified || Date.now(),
            });
          } catch {
            // Skip unreadable entry
          }
        }
        finish({ folderName, files: imported });
      },
      { once: true }
    );

    document.body.appendChild(input);
    window.addEventListener('focus', onWindowFocus, { once: true });
    input.click();
  });
}

export async function readPythonFilesFromDirectory(handle: DirectoryHandleLike): Promise<PythonFile[]> {
  const imported: PythonFile[] = [];
  const walk = async (directory: DirectoryHandleLike, parentPath: string): Promise<void> => {
    for await (const entry of directory.values()) {
      if (!entry.name || entry.name.startsWith('.') || entry.name === '..' ||
          entry.name.includes('/') || entry.name.includes('\\\\')) continue;
      const relativePath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
      if (entry.kind === 'directory') {
        await walk(entry as DirectoryHandleLike, relativePath);
        continue;
      }
      if (!isSupportedWorkspaceFilename(entry.name)) continue;
      const fileHandle = entry as FileSystemFileHandleLike;
      const file = await fileHandle.getFile();
      if (file.size > 512 * 1024) continue;
      try {
        const content = await file.text();
        imported.push({
          id: `fs-${relativePath}-${file.lastModified}`,
          name: entry.name,
          relativePath,
          content,
          updatedAt: file.lastModified || Date.now(),
        });
      } catch {
        // Skip unreadable entries without aborting the rest of the project import.
      }
    }
  };
  await walk(handle, '');
  return imported;
}

export async function writeFilesToDirectory(
  handle: DirectoryHandleLike,
  files: PythonFile[]
): Promise<number> {
  if (handle.queryPermission) {
    const state = await handle.queryPermission({ mode: 'readwrite' });
    if (state !== 'granted') {
      if (!handle.requestPermission) {
        throw new Error('無法重新要求資料夾讀寫授權');
      }
      const next = await handle.requestPermission({ mode: 'readwrite' });
      if (next !== 'granted') {
        throw new Error('裝置拒絕寫入資料夾權限');
      }
    }
  }
  let written = 0;
  for (const f of files) {
    // Preserve imported project structure instead of flattening every file into
    // the root folder (which could overwrite different files with the same name).
    const relativePath = (f.relativePath || f.name).replace(/\\/g, '/');
    const segments = relativePath.split('/');
    if (
      !relativePath ||
      relativePath.startsWith('/') ||
      /^[A-Za-z]:/.test(relativePath) ||
      segments.some((segment) =>
        !segment ||
        segment === '.' ||
        segment === '..' ||
        /[\u0000-\u001f\u007f]/.test(segment)
      ) ||
      segments[segments.length - 1] !== f.name
    ) {
      throw new Error(`無效的專案相對路徑：${relativePath}`);
    }

    let targetDirectory = handle;
    for (const directoryName of segments.slice(0, -1)) {
      targetDirectory = await targetDirectory.getDirectoryHandle(directoryName, { create: true });
    }
    const fileName = segments[segments.length - 1];
    const fh = await targetDirectory.getFileHandle(fileName, { create: true });
    const writable = await fh.createWritable();
    try {
      await writable.write(f.content);
      await writable.close();
    } catch (error) {
      try {
        await writable.abort?.();
      } catch {
        // Preserve the original write error.
      }
      throw error;
    }
    written += 1;
  }
  return written;
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  if (mb >= 1) {
    return `${mb.toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
