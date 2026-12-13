import { useMemo, useState } from "react";
import { ArrowUpRight, Compass, Flame, Music2, Search, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import SongCard from "../../components/music/SongCard";
import { genres, songs } from "../../data/catalogue";

export default function DiscoverPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const matches = useMemo(() => songs.filter(song => `${song.title} ${song.artist} ${song.genre} ${song.subGenre}`.toLowerCase().includes(query.toLowerCase())), [query]);
  const fresh = songs.filter(song => song.isNew).slice(0, 4);
  const featuredGenres = genres.slice(0, 6);
  return <div className="discover-page">
    <section className="discover-hero"><span className="eyebrow"><Compass size={14}/> EXPLORE THE SOUND</span><h1>What are we<br/><span>listening to?</span></h1><p>Discover new artists, explore genres and find the next song for your karaoke queue.</p><div className="discover-search"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search songs, artists or genres..."/></div></section>
    {query ? <section className="content-section"><div className="section-header"><div><h2>Search results</h2><p>{matches.length} matches in the VYBE catalogue</p></div></div><div className="song-grid">{matches.map(song=><SongCard key={song.id} song={song}/>)}</div>{!matches.length&&<div className="empty-state"><h3>No matches yet</h3><p>Try a different artist, title or genre.</p></div>}</section> : <>
      <section className="content-section discover-genres"><div className="section-header"><div><h2><Music2 size={18}/> Explore genres</h2><p>Find a sound that matches your mood.</p></div></div><div className="genre-grid">{featuredGenres.map((genre,index)=><button key={genre.name} className="genre-card" style={{"--genre-colour":genre.colour} as React.CSSProperties} onClick={()=>navigate(`/genre/${encodeURIComponent(genre.name)}`)}><span className="genre-index">{String(index+1).padStart(2,"0")}</span><span className="genre-orb"/><span className="genre-title">{genre.name}</span><span className="genre-description">{genre.description}</span><ArrowUpRight className="genre-arrow" size={18}/></button>)}</div></section>
      <section className="content-section"><div className="section-header"><div><h2><Flame size={18}/> Trending discoveries</h2><p>Popular picks to add to your listening rotation.</p></div></div><div className="song-grid">{songs.slice(0,8).map(song=><SongCard key={song.id} song={song}/>)}</div></section>
      <section className="content-section"><div className="section-header"><div><h2><Sparkles size={18}/> Fresh additions</h2><p>New tracks to discover and sing.</p></div></div><div className="song-grid">{fresh.map(song=><SongCard key={song.id} song={song}/>)}</div></section>
    </>}
  </div>;
}
