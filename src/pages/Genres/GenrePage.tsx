import { ArrowLeft, ChevronRight } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import SongCard from "../../components/music/SongCard";
import { genres, songs, subGenres } from "../../data/catalogue";

export default function GenrePage() {
  const { genreName = "" } = useParams();
  const navigate = useNavigate();
  const name = decodeURIComponent(genreName);
  const genre = genres.find((item) => item.name.toLowerCase() === name.toLowerCase());
  const tracks = songs.filter((song) => song.genre.toLowerCase() === name.toLowerCase());

  if (!genre) return <div className="empty-state"><h2>Genre not found</h2><button className="button-primary" onClick={() => navigate("/")}>Back home</button></div>;

  return (
    <div className="genre-page">
      <button className="back-link" onClick={() => navigate(-1)}><ArrowLeft size={16} /> Back to browse</button>
      <section className="genre-page-hero" style={{ "--genre-colour": genre.colour } as React.CSSProperties}>
        <span className="eyebrow">EXPLORE GENRE</span><h1>{genre.name}</h1><p>{genre.description}</p><span className="genre-count">{genre.songCount} songs in the library</span>
      </section>
      {(subGenres[name]?.length ?? 0) > 0 && <section className="content-section"><div className="section-header"><div><h2>Explore the sounds</h2><p>Pick a sub-genre to narrow it down.</p></div></div><div className="subgenre-list">{subGenres[name].map((sub) => <button key={sub} className="subgenre-chip">{sub}<ChevronRight size={15} /></button>)}</div></section>}
      <section className="content-section"><div className="section-header"><div><h2>All {genre.name}</h2><p>Every track across this genre.</p></div></div>{tracks.length ? <div className="song-grid">{tracks.map((song) => <SongCard key={song.id} song={song} />)}</div> : <div className="empty-state"><h3>More songs are on the way.</h3><p>This genre is ready for your next upload.</p></div>}</section>
    </div>
  );
}
