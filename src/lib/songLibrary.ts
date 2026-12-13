import type { Song } from "../types/music";

export type SongSourceRecord = {
  songId: string;
  youtubeUrl?: string;
  audioPreviewUrl?: string;
  lyricsText?: string;
  updatedAt: string;
};

const LIBRARY_KEY = "vybe-song-library-v1";

export function readSongLibrary(): SongSourceRecord[] {
  try {
    const value = JSON.parse(localStorage.getItem(LIBRARY_KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function getSongSource(songId: string): SongSourceRecord | undefined {
  return readSongLibrary().find((entry) => entry.songId === songId);
}

export function saveSongSource(record: SongSourceRecord) {
  const all = readSongLibrary().filter((entry) => entry.songId !== record.songId);
  all.push({ ...record, updatedAt: new Date().toISOString() });
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(all));
}

export function makeSongFromRequest(title: string, artist: string, id?: string): Song {
  return {
    id: id ?? `personal-${Date.now()}`,
    title,
    artist,
    genre: "Personal",
    subGenre: "Party request",
    duration: "--:--",
    artwork: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&q=85",
  };
}

export function extractYoutubeId(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.hostname.includes("youtu.be")) return url.pathname.slice(1).split("/")[0] || null;
    if (url.hostname.includes("youtube.com")) {
      if (url.pathname === "/watch") return url.searchParams.get("v");
      return url.pathname.match(/\/(embed|shorts|live)\/([^/?]+)/)?.[2] ?? null;
    }
  } catch { return null; }
  return null;
}
