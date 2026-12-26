import type { TradingBoard, NativeMediaResult } from './types';

const DB_NAME = 'tradeslate_local_db';
const DB_VERSION = 1;
const STORE_MEDIA = 'media_blobs';
const STORAGE_KEY = 'tradeslate_boards_v1';

export const isNativeDesktop = (): boolean => Boolean(window.tradeSlateNative?.isNative);

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaBlob(file: File): Promise<NativeMediaResult> {
  if (window.tradeSlateNative?.isNative) {
    const buffer = await file.arrayBuffer();
    return window.tradeSlateNative.saveMediaFile(file.name, buffer);
  }

  const db = await openDb();
  const id = `blob_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).put({
      id,
      fileName: file.name,
      mimeType: file.type,
      size: file.size,
      blob: file,
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const url = URL.createObjectURL(file);
  return {
    mediaId: id,
    url,
    fileName: file.name,
    size: file.size,
    mimeType: file.type,
  };
}

export async function resolveMediaUrl(mediaId?: string, fallbackUrl?: string): Promise<string | undefined> {
  if (!mediaId) return fallbackUrl;
  if (window.tradeSlateNative?.isNative) {
    return `tradeslate-media://local/${encodeURIComponent(mediaId)}`;
  }
  if (!mediaId.startsWith('blob_')) {
    return fallbackUrl;
  }
  try {
    const db = await openDb();
    const record = await new Promise<{ blob: Blob } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const req = tx.objectStore(STORE_MEDIA).get(mediaId);
      req.onsuccess = () => resolve(req.result as { blob: Blob } | undefined);
      req.onerror = () => reject(req.error);
    });
    if (record?.blob) {
      return URL.createObjectURL(record.blob);
    }
  } catch {
    // ignore missing blob
  }
  return fallbackUrl;
}

export async function loadBoardsFromStorage(): Promise<TradingBoard[] | null> {
  try {
    let raw: string | null = null;
    if (window.tradeSlateNative?.isNative) {
      raw = await window.tradeSlateNative.loadBoards();
    } else {
      raw = localStorage.getItem(STORAGE_KEY);
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TradingBoard[];
    if (!Array.isArray(parsed) || parsed.length === 0) return null;

    // Re-hydrate IndexedDB object URLs for browser preview mode
    for (const board of parsed) {
      for (const node of board.nodes) {
        if (node.mediaId) {
          const url = await resolveMediaUrl(node.mediaId, node.mediaUrl);
          if (url) node.mediaUrl = url;
        }
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveBoardsToStorage(boards: TradingBoard[]): Promise<void> {
  // Strip ephemeral blob: URLs before persisting so IDs resolve cleanly on reload
  const serializable = boards.map((board) => ({
    ...board,
    nodes: board.nodes.map((node) => ({
      ...node,
      mediaUrl: node.mediaUrl?.startsWith('blob:') ? undefined : node.mediaUrl,
    })),
  }));
  const jsonText = JSON.stringify(serializable, null, 2);

  if (window.tradeSlateNative?.isNative) {
    await window.tradeSlateNative.saveBoards(jsonText);
  } else {
    localStorage.setItem(STORAGE_KEY, jsonText);
  }
}

export async function exportBoardsBackup(boards: TradingBoard[]): Promise<boolean> {
  const jsonText = JSON.stringify(boards, null, 2);
  const defaultName = `tradeslate-backup-${new Date().toISOString().slice(0, 10)}.json`;
  if (window.tradeSlateNative?.isNative) {
    const res = await window.tradeSlateNative.exportBackup(jsonText, defaultName);
    return !res.canceled;
  }
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
