import { MODEL_CATALOG, SILERO_VAD_MODEL } from '../models/catalog';
import type { ModelSpec } from './types';

export const MODEL_CACHE_NAME = 'giga-transcribe-models-v1';
const TRANSFORMERS_CACHE_NAME = 'transformers-cache';

/**
 * Ask the browser to mark origin storage as persistent so downloaded models
 * are not evicted automatically on low disk space.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore in restricted contexts
  }
  return false;
}

export async function getStorageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usage: est.usage ?? 0,
        quota: est.quota ?? 0,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Fetch a remote model asset with persistent Cache API storage,
 * streaming progress updates, and AbortSignal support.
 */
export async function fetchAndCacheArrayBuffer(
  url: string,
  expectedBytes: number,
  options?: {
    onProgress?: (loaded: number, total: number) => void;
    signal?: AbortSignal;
  },
): Promise<ArrayBuffer> {
  const { onProgress, signal } = options ?? {};

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) {
        const buf = await cached.arrayBuffer();
        onProgress?.(buf.byteLength, buf.byteLength || expectedBytes);
        return buf;
      }
    } catch {
      // Cache API might be unavailable in private browsing; proceed to fetch
    }
  }

  const response = await fetch(url, {
    mode: 'cors',
    credentials: 'omit',
    signal,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while downloading ${url}`);
  }

  const headerLen = Number(response.headers.get('content-length') ?? 0);
  const total = headerLen > 0 ? headerLen : expectedBytes;

  let buffer: ArrayBuffer;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(loaded, Math.max(total, loaded));
      }
    }

    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    buffer = merged.buffer;
  } else {
    buffer = await response.arrayBuffer();
    onProgress?.(buffer.byteLength, Math.max(total, buffer.byteLength));
  }

  // Persist into Cache API for instant offline reuse on future visits
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const toStore = new Response(buffer.slice(0), {
        status: 200,
        headers: {
          'Content-Type': response.headers.get('content-type') || 'application/octet-stream',
          'Content-Length': String(buffer.byteLength),
        },
      });
      await cache.put(url, toStore);
    } catch {
      // Quota exceeded or restricted storage — still return in-memory buffer
    }
  }

  return buffer;
}

export async function fetchAndCacheText(
  url: string,
  expectedBytes: number,
  options?: {
    onProgress?: (loaded: number, total: number) => void;
    signal?: AbortSignal;
  },
): Promise<string> {
  const buf = await fetchAndCacheArrayBuffer(url, expectedBytes, options);
  return new TextDecoder('utf-8').decode(buf);
}

/** Check if every file of a custom GigaAM model is already present in Cache API. */
async function isGigaAmModelCached(model: ModelSpec): Promise<boolean> {
  if (!model.files || model.files.length === 0 || typeof caches === 'undefined') {
    return false;
  }
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    for (const file of model.files) {
      const match = await cache.match(file.url);
      if (!match) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Check if a Transformers.js Whisper model has its encoder & decoder cached. */
async function isWhisperModelCached(model: ModelSpec): Promise<boolean> {
  if (!model.hfRepoId || typeof caches === 'undefined') {
    return false;
  }
  try {
    const cache = await caches.open(TRANSFORMERS_CACHE_NAME);
    const keys = await cache.keys();
    const repoMarker = model.hfRepoId;
    let hasEncoder = false;
    let hasDecoder = false;
    for (const req of keys) {
      if (req.url.includes(repoMarker)) {
        if (req.url.includes('encoder')) hasEncoder = true;
        if (req.url.includes('decoder')) hasDecoder = true;
      }
    }
    return hasEncoder && hasDecoder;
  } catch {
    return false;
  }
}

export async function isModelCached(model: ModelSpec): Promise<boolean> {
  if (model.engine === 'whisper') {
    return isWhisperModelCached(model);
  }
  return isGigaAmModelCached(model);
}

export async function getAllCachedModelIds(): Promise<Set<string>> {
  const cached = new Set<string>();
  await Promise.all(
    MODEL_CATALOG.map(async (model) => {
      if (await isModelCached(model)) {
        cached.add(model.id);
      }
    }),
  );
  return cached;
}

export async function isSileroVadCached(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    return Boolean(await cache.match(SILERO_VAD_MODEL.url));
  } catch {
    return false;
  }
}

export async function evictModelFromCache(model: ModelSpec): Promise<void> {
  if (typeof caches === 'undefined') return;

  if (model.engine === 'whisper' && model.hfRepoId) {
    try {
      const cache = await caches.open(TRANSFORMERS_CACHE_NAME);
      const keys = await cache.keys();
      await Promise.all(
        keys
          .filter((req) => req.url.includes(model.hfRepoId!))
          .map((req) => cache.delete(req)),
      );
    } catch {
      // ignore
    }
    return;
  }

  if (model.files) {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await Promise.all(model.files.map((f) => cache.delete(f.url)));
    } catch {
      // ignore
    }
  }
}
