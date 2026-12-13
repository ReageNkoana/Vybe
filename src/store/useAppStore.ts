import { create } from "zustand";
import type { Song } from "../types/music";

export type PreviewQueueItem = { song: Song; audioUrl: string | null; youtubeId: string | null };

interface AppState {
  previewQueue: PreviewQueueItem[];
  shuffleEnabled: boolean;
  autoplayEnabled: boolean;
  setPreviewQueue: (queue: PreviewQueueItem[], startIndex?: number, shuffle?: boolean) => void;
  setShuffleEnabled: (enabled: boolean) => void;
  setAutoplayEnabled: (enabled: boolean) => void;
  playNextPreview: () => void;
  currentSong: Song | null;
  isPlaying: boolean;
  audioUrl: string | null;
  youtubeVideoId: string | null;
  mediaType: "audio" | "video" | null;
  customBackgroundType: "image" | "video" | null;
  stageBackgroundChoice: string;
  customStageBackgroundUrl: string | null;
  customStageBackgroundType: "image" | "video" | null;
  lyricsText: string;
  backgroundChoice: string;
  customBackgroundUrl: string | null;
  previewAudioUrl: string | null;
  previewYoutubeId: string | null;
  previewSong: Song | null;
  setCurrentSong: (song: Song | null) => void;
  setAudioUrl: (url: string | null, type?: "audio" | "video") => void;
  setYoutubeVideoId: (id: string | null) => void;
  setLyricsText: (text: string) => void;
  setBackgroundChoice: (choice: string) => void;
  setCustomBackgroundUrl: (url: string | null, type?: "image" | "video") => void;
  setStageBackgroundChoice: (choice: string) => void;
  setCustomStageBackgroundUrl: (url: string | null, type?: "image" | "video") => void;
  setPreview: (song: Song | null, audioUrl?: string | null, youtubeId?: string | null) => void;
  clearPreview: () => void;
  togglePlayback: () => void;
  setIsPlaying: (playing: boolean) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  currentSong: null,
  isPlaying: false,
  audioUrl: null,
  youtubeVideoId: null,
  mediaType: null,
  customBackgroundType: null,
  stageBackgroundChoice: "aurora",
  customStageBackgroundUrl: null,
  customStageBackgroundType: null,
  lyricsText: "",
  backgroundChoice: "aurora",
  customBackgroundUrl: null,
  previewAudioUrl: null,
  previewYoutubeId: null,
  previewSong: null,
  previewQueue: [],
  shuffleEnabled: false,
  autoplayEnabled: true,
  setPreviewQueue: (queue, startIndex = 0, shuffle) => {
    if (!queue.length) return;
    const shouldShuffle = shuffle ?? get().shuffleEnabled;
    const safeIndex = Math.max(0, Math.min(startIndex, queue.length - 1));
    const item = queue[safeIndex];
    const remaining = queue.filter((_, index) => index !== safeIndex);
    if (shouldShuffle) { for (let i = remaining.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [remaining[i], remaining[j]] = [remaining[j], remaining[i]]; } }
    set({ previewQueue: remaining, previewSong: item.song, previewAudioUrl: item.audioUrl, previewYoutubeId: item.youtubeId, currentSong: item.song, isPlaying: true, shuffleEnabled: shouldShuffle });
  },
  setShuffleEnabled: (shuffleEnabled) => set({ shuffleEnabled }),
  setAutoplayEnabled: (autoplayEnabled) => set({ autoplayEnabled }),
  playNextPreview: () => set((state) => {
    if (!state.autoplayEnabled || !state.previewQueue.length) return { isPlaying: false };
    const remaining = [...state.previewQueue];
    const index = state.shuffleEnabled ? Math.floor(Math.random() * remaining.length) : 0;
    const item = remaining.splice(index, 1)[0];
    return { previewQueue: remaining, previewSong: item.song, previewAudioUrl: item.audioUrl, previewYoutubeId: item.youtubeId, currentSong: item.song, isPlaying: true };
  }),
  setCurrentSong: (currentSong) => set({ currentSong, previewQueue: [], isPlaying: false, audioUrl: null, youtubeVideoId: null, mediaType: null, lyricsText: "", previewAudioUrl: null, previewYoutubeId: null, previewSong: null }),
  setAudioUrl: (audioUrl, mediaType = "audio") => set({ audioUrl, mediaType: audioUrl ? mediaType : null, youtubeVideoId: null, isPlaying: false }),
  setYoutubeVideoId: (youtubeVideoId) => set({ youtubeVideoId, audioUrl: null, mediaType: null, isPlaying: false }),
  setLyricsText: (lyricsText) => set({ lyricsText }),
  setBackgroundChoice: (backgroundChoice) => set({ backgroundChoice }),
  setCustomBackgroundUrl: (customBackgroundUrl, customBackgroundType = "image") => set({ customBackgroundUrl, customBackgroundType: customBackgroundUrl ? customBackgroundType : null }),
  setStageBackgroundChoice: (stageBackgroundChoice) => set({ stageBackgroundChoice }),
  setCustomStageBackgroundUrl: (customStageBackgroundUrl, customStageBackgroundType = "image") => set({ customStageBackgroundUrl, customStageBackgroundType: customStageBackgroundUrl ? customStageBackgroundType : null }),
  setPreview: (previewSong, previewAudioUrl = null, previewYoutubeId = null) => set({ previewSong, previewAudioUrl, previewYoutubeId, previewQueue: [], currentSong: previewSong, isPlaying: Boolean(previewAudioUrl || previewYoutubeId) }),
  clearPreview: () => set({ previewSong: null, previewAudioUrl: null, previewYoutubeId: null, previewQueue: [], isPlaying: false }),
  togglePlayback: () => set((state) => ({ isPlaying: !state.isPlaying })),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
}));
