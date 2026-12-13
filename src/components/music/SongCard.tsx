import { motion } from "framer-motion";
import { Mic2, Play } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { Song } from "../../types/music";
import { useAppStore } from "../../store/useAppStore";
import { extractYoutubeId, getSongSource } from "../../lib/songLibrary";
import { songs as catalogueSongs } from "../../data/catalogue";

export default function SongCard({ song }: { song: Song }) {
  const setPreviewQueue = useAppStore((state) => state.setPreviewQueue);
  const navigate = useNavigate();

  function previewSong() {
    const queue = catalogueSongs.map((item) => { const source = getSongSource(item.id); return { song: item, audioUrl: source?.audioPreviewUrl ?? null, youtubeId: extractYoutubeId(source?.youtubeUrl ?? "") }; }).filter((item) => item.audioUrl || item.youtubeId);
    const index = queue.findIndex((item) => item.song.id === song.id);
    if (index >= 0) setPreviewQueue(queue, index);
  }

  function startKaraoke() {
    navigate("/karaoke");
  }

  return <motion.article className="song-card" whileHover={{ y: -5 }} transition={{ duration: 0.2 }}>
    <div className="song-artwork-wrap">
      <img className="song-artwork" src={song.artwork} alt={`${song.title} artwork`} loading="lazy" />
      {song.isNew && <span className="new-pill">NEW</span>}
    </div>
    <div className="song-meta"><strong>{song.title}</strong><span>{song.artist}</span></div>
    <div className="song-card-actions">
      <button className="song-preview-button" onClick={previewSong} title="Preview audio"><Play size={14} fill="currentColor"/> Play</button>
      <button className="song-karaoke-button" onClick={startKaraoke} title="Go to karaoke"><Mic2 size={14}/> Karaoke</button>
    </div>
  </motion.article>;
}
