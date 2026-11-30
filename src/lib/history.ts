import { computeTranscriptStats } from './stats';
import type { TranscriptionResult } from './types';

export const MAX_HISTORY_ITEMS = 20;
const DB_NAME = 'giga_transcribe_db';
const DB_VERSION = 1;
const STORE_NAME = 'history';

export interface HistoryEntry {
  id: string;
  createdAt: number;
  wordCount: number;
  sentenceCount: number;
  previewText: string;
  result: TranscriptionResult;
}

let memoryFallback: HistoryEntry[] = [];

function openHistoryDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadHistory(): Promise<HistoryEntry[]> {
  const db = await openHistoryDb();
  if (!db) {
    return [...memoryFallback].sort((a, b) => b.createdAt - a.createdAt);
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as HistoryEntry[]) ?? [];
        items.sort((a, b) => b.createdAt - a.createdAt);
        db.close();
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function saveHistoryEntry(result: TranscriptionResult): Promise<HistoryEntry[]> {
  if (result.segments.length === 0) {
    return loadHistory();
  }

  const stats = computeTranscriptStats(result.segments);
  const entry: HistoryEntry = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    wordCount: stats.wordCount,
    sentenceCount: stats.sentenceCount,
    previewText: stats.previewText,
    result,
  };

  const db = await openHistoryDb();
  if (!db) {
    memoryFallback = [entry, ...memoryFallback].slice(0, MAX_HISTORY_ITEMS);
    return [...memoryFallback];
  }

  const existing = await loadHistory();
  const nextList = [entry, ...existing];
  const toEvict = nextList.slice(MAX_HISTORY_ITEMS);
  const trimmed = nextList.slice(0, MAX_HISTORY_ITEMS);

  const writeDb = await openHistoryDb();
  if (!writeDb) return trimmed;

  return new Promise((resolve) => {
    try {
      const tx = writeDb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(entry);
      for (const old of toEvict) {
        store.delete(old.id);
      }
      tx.oncomplete = () => {
        writeDb.close();
        resolve(trimmed);
      };
      tx.onerror = () => {
        writeDb.close();
        resolve(trimmed);
      };
    } catch {
      writeDb.close();
      resolve(trimmed);
    }
  });
}

export async function deleteHistoryEntry(id: string): Promise<HistoryEntry[]> {
  const db = await openHistoryDb();
  if (!db) {
    memoryFallback = memoryFallback.filter((item) => item.id !== id);
    return [...memoryFallback];
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        void loadHistory().then(resolve);
      };
      tx.onerror = () => {
        db.close();
        void loadHistory().then(resolve);
      };
    } catch {
      db.close();
      void loadHistory().then(resolve);
    }
  });
}

export async function clearHistory(): Promise<void> {
  memoryFallback = [];
  const db = await openHistoryDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
