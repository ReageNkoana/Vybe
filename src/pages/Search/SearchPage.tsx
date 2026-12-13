import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import SongCard from "../../components/music/SongCard";
import { songs } from "../../data/catalogue";

export default function SearchPage() {
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const results = useMemo(() => songs.filter((song) => `${song.title} ${song.artist} ${song.genre} ${song.subGenre}`.toLowerCase().includes(query.toLowerCase())), [query]);

  return <div className="search-page"><span className="eyebrow">MUSIC DISCOVERY</span><h1>Find your next anthem.</h1><div className="large-search"><Search size={20} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search songs, artists, genres..." /></div><div className="section-header"><div><h2>{query ? `Results for “${query}”` : "Popular songs"}</h2><p>{results.length} songs found</p></div></div>{results.length ? <div className="song-grid">{results.map((song) => <SongCard key={song.id} song={song} />)}</div> : <div className="empty-state"><h3>No matches just yet.</h3><p>Try another song, artist or genre.</p></div>}</div>;
}
