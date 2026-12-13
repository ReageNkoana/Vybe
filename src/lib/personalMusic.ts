export type PersonalSong = {
  id: string; title: string; artist: string; sourceType: 'upload' | 'youtube' | 'url';
  sourceUrl?: string; youtubeUrl?: string; mediaKind: 'audio' | 'video'; lyricsText: string;
  artwork?: string; fileName?: string; createdAt: string; updatedAt: string;
};
const META_KEY = 'vybe-personal-music-v2';
const DB_NAME = 'vybe-personal-music-files';
const STORE = 'media';
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE); };
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
}
export function readPersonalSongs(): PersonalSong[] {
  try { const value = JSON.parse(localStorage.getItem(META_KEY) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; }
}
export function savePersonalSong(song: PersonalSong) {
  const all = readPersonalSongs(); const index = all.findIndex(x => x.id === song.id);
  if (index >= 0) all[index] = song; else all.push(song);
  localStorage.setItem(META_KEY, JSON.stringify(all));
}
export function deletePersonalSong(id: string) {
  localStorage.setItem(META_KEY, JSON.stringify(readPersonalSongs().filter(x => x.id !== id)));
  void openDb().then(db => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(id); });
}
export async function saveMedia(id: string, file: Blob) {
  const db = await openDb(); return new Promise<void>((resolve, reject) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(file, id); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
}
export async function getMediaUrl(id: string): Promise<string | undefined> {
  const db = await openDb(); return new Promise((resolve, reject) => { const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id); req.onsuccess = () => resolve(req.result ? URL.createObjectURL(req.result as Blob) : undefined); req.onerror = () => reject(req.error); });
}
export function youtubeId(value: string): string | null {
  try { const u = new URL(value); if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0] || null; if (u.hostname.includes('youtube.com')) return u.searchParams.get('v') || u.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || null; } catch {} return null;
}
export function newPersonalSong(title: string, artist: string, sourceType: PersonalSong['sourceType'], mediaKind: PersonalSong['mediaKind'], extra: Partial<PersonalSong> = {}): PersonalSong {
  const now = new Date().toISOString(); return { id: `my-${Date.now()}-${Math.random().toString(36).slice(2,7)}`, title, artist, sourceType, mediaKind, lyricsText: '', createdAt: now, updatedAt: now, ...extra };
}
