import { Aspect, AssetKind, AssetMeta, Clip, Track } from '../types';

const DB_NAME = 'clipstudio';
const STORE = 'assets';
const PROJECT_KEY = 'clipstudio-project';

interface StoredAsset {
  id: string;
  name: string;
  kind: AssetKind;
  type: string;
  blob: Blob;
  width: number;
  height: number;
  duration: number;
  thumbnail?: string;
  peaks?: number[];
}

export interface ProjectSnapshot {
  clips: Clip[];
  tracks: Track[];
  zoom: number;
  aspect?: Aspect;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB nicht verfügbar'));
  });
}

export async function saveAsset(asset: AssetMeta): Promise<void> {
  try {
    const blob = await (await fetch(asset.url)).blob();
    const db = await openDb();
    const record: StoredAsset = {
      id: asset.id,
      name: asset.name,
      kind: asset.kind,
      type: blob.type || 'application/octet-stream',
      blob,
      width: asset.width,
      height: asset.height,
      duration: asset.duration,
      thumbnail: asset.thumbnail,
      peaks: asset.peaks,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* persistence is best-effort */
  }
}

export async function loadStoredAssets(): Promise<AssetMeta[]> {
  try {
    const db = await openDb();
    const records = await new Promise<StoredAsset[]>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result as StoredAsset[]);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return records.map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind,
      url: URL.createObjectURL(r.blob),
      duration: r.duration,
      width: r.width,
      height: r.height,
      thumbnail: r.thumbnail,
      peaks: r.peaks,
    }));
  } catch {
    return [];
  }
}

export async function deleteStoredAsset(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* ignore */
  }
}

export async function clearStoredAssets(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* ignore */
  }
}

export function saveProject(snapshot: ProjectSnapshot): void {
  try {
    localStorage.setItem(PROJECT_KEY, JSON.stringify(snapshot));
  } catch {
    /* ignore */
  }
}

export function loadProject(): ProjectSnapshot | null {
  try {
    const raw = localStorage.getItem(PROJECT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProjectSnapshot;
    if (!Array.isArray(parsed.clips) || !Array.isArray(parsed.tracks)) return null;
    return parsed;
  } catch {
    return null;
  }
}
