import { ArrowUpRight, Headphones, Link2, Mic2, Play, Plus, Youtube, Library } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import SongCard from "../../components/music/SongCard";
import SectionHeader from "../../components/music/SectionHeader";
import { genres, songs } from "../../data/catalogue";
import { useAppStore } from "../../store/useAppStore";
import { extractYoutubeId, getSongSource } from "../../lib/songLibrary";

export default function HomePage() {
  const navigate = useNavigate();
  const setCurrentSong = useAppStore((state) => state.setCurrentSong);
  const setPreviewQueue = useAppStore((state) => state.setPreviewQueue);
  const featured = songs.find((song) => song.isFeatured) ?? songs[0];

  return (
    <div className="home-page">
      <section className="hero">
        <div className="hero-noise" />
        <div className="hero-copy">
          <span className="eyebrow"><span className="live-dot" /> YOUR NIGHT. YOUR STAGE.</span>
          <h1>Find your song.<br /><span>Own the moment.</span></h1>
          <p>From the first note to the final chorus, this is your time to shine.</p>
          <div className="hero-actions">
            <button className="button-primary" onClick={() => navigate(`/genre/${encodeURIComponent("Amapiano")}`)}><Play size={17} fill="currentColor" /> Explore music</button>
            <button className="button-glass" onClick={() => document.getElementById("quick-actions")?.scrollIntoView({ behavior: "smooth" })}>Bring your own music <ArrowUpRight size={16} /></button>
          </div>
        </div>
        <div className="hero-feature">
          <div className="feature-art"><img src={featured.artwork} alt="" /></div>
          <div className="feature-caption"><span>TONIGHT'S SPOTLIGHT</span><strong>{featured.title}</strong><small>{featured.artist}</small></div>
          <div className="feature-actions"><button className="feature-preview" aria-label="Preview featured song" onClick={() => { const queue = songs.map((song) => ({ song, audioUrl: getSongSource(song.id)?.audioPreviewUrl ?? null, youtubeId: extractYoutubeId(getSongSource(song.id)?.youtubeUrl ?? "") })).filter((item) => item.audioUrl || item.youtubeId); setPreviewQueue(queue, Math.max(0, queue.findIndex((item) => item.song.id === featured.id))); }}><Play size={16} fill="currentColor"/> Play</button><button className="feature-karaoke" aria-label="Karaoke featured song" onClick={() => navigate("/karaoke")}><Mic2 size={16}/> Karaoke</button></div>
        </div>
        <div className="hero-glow hero-glow-one" /><div className="hero-glow hero-glow-two" />
      </section>

      <section className="quick-actions" id="quick-actions">
        <div className="quick-intro"><span className="eyebrow">MAKE IT YOURS</span><h2>Got a song in mind?</h2><p>Bring your own track to the party.</p></div>
        <button className="quick-action" onClick={() => { setCurrentSong(null); navigate("/prepare"); }}><span className="quick-icon purple"><Plus size={20} /></span><span><strong>Upload music</strong><small>Audio, video & lyrics</small></span><ArrowUpRight size={17} /></button>
        <button className="quick-action" onClick={() => { setCurrentSong(null); navigate("/prepare"); }}><span className="quick-icon cyan"><Link2 size={20} /></span><span><strong>Paste a URL</strong><small>Direct audio or video link</small></span><ArrowUpRight size={17} /></button>
        <button className="quick-action" onClick={() => { setCurrentSong(null); navigate("/prepare"); }}><span className="quick-icon pink"><Youtube size={20} /></span><span><strong>YouTube</strong><small>Sing along to a video</small></span><ArrowUpRight size={17} /></button>
      </section>

      <section className="content-section">
        <div className="library-shortcut"><div><span className="eyebrow">YOUR SONG COLLECTION</span><strong>Manage catalogue sources and lyrics</strong><small>Add YouTube lyric-video links, direct audio previews and reusable lyrics for songs already in VYBE.</small></div><button onClick={() => navigate("/library")}><Library size={16}/> Song Library <ArrowUpRight size={15}/></button></div>
        <SectionHeader title="Trending right now" subtitle="Songs getting the room singing." action="Explore all" onAction={() => navigate("/search")} />
        <div className="song-grid">{songs.slice(0, 4).map((song) => <SongCard key={song.id} song={song} />)}</div>
      </section>

      <section className="content-section">
        <SectionHeader title="Fresh on the playlist" subtitle="New additions worth discovering." action="See what's new" onAction={() => navigate("/search")} />
        <div className="song-grid">{songs.filter((song) => song.isNew).map((song) => <SongCard key={song.id} song={song} />)}</div>
      </section>

      <section className="content-section genre-section" id="genres">
        <SectionHeader title="Find your sound" subtitle="Twelve worlds. One stage." />
        <div className="genre-grid">
          {genres.map((genre, index) => (
            <motion.button key={genre.name} className="genre-card" style={{ "--genre-colour": genre.colour } as React.CSSProperties} onClick={() => navigate(`/genre/${encodeURIComponent(genre.name)}`)} whileHover={{ y: -4, scale: 1.015 }}>
              <span className="genre-index">{String(index + 1).padStart(2, "0")}</span>
              <span className="genre-orb" />
              <span className="genre-title">{genre.name}</span>
              <span className="genre-description">{genre.description}</span>
              <ArrowUpRight className="genre-arrow" size={18} />
            </motion.button>
          ))}
        </div>
      </section>

      <section className="closing-banner">
        <div><Headphones size={22} /><span>THE MIC IS YOURS</span></div>
        <h2>Every great night has a soundtrack.</h2>
        <p>Find yours, turn it up, and let the room hear you.</p>
      </section>
    </div>
  );
}
