import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, AudioLines, Check, FileText, ImagePlus, Link2, Music2, Youtube } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";

const looks = [
  { id: "aurora", name: "Aurora", className: "look-aurora" },
  { id: "violet", name: "Violet haze", className: "look-violet" },
  { id: "sunset", name: "Sunset", className: "look-sunset" },
  { id: "ocean", name: "Ocean", className: "look-ocean" },
  { id: "emerald", name: "Emerald", className: "look-emerald" },
  { id: "rose", name: "Rose glow", className: "look-rose" },
  { id: "laser", name: "Laser sweep", className: "look-laser" },
  { id: "pulse", name: "Pulse lights", className: "look-pulse" },
  { id: "spotlight", name: "Moving spots", className: "look-spotlight" },
  { id: "strobe", name: "Neon waves", className: "look-strobe" },
];

function youtubeId(value: string) {
  try {
    const url = new URL(value);
    if (url.hostname.includes("youtu.be")) return url.pathname.slice(1).split("/")[0] || null;
    if (url.hostname.includes("youtube.com")) {
      if (url.pathname === "/watch") return url.searchParams.get("v");
      const match = url.pathname.match(/\/(embed|shorts|live)\/([^/?]+)/);
      return match?.[2] ?? null;
    }
  } catch { return null; }
  return null;
}

export default function PreparePage() {
  const navigate = useNavigate();
  const { audioUrl, youtubeVideoId, setAudioUrl, setYoutubeVideoId, setLyricsText, setStageBackgroundChoice, setCustomStageBackgroundUrl } = useAppStore();
  const backgroundChoice = useAppStore((state) => state.stageBackgroundChoice);
  const audioInput = useRef<HTMLInputElement>(null);
  const lyricsInput = useRef<HTMLInputElement>(null);
  const backgroundInput = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [audioName, setAudioName] = useState("");
  const [lyricsName, setLyricsName] = useState("");
  const [backgroundName, setBackgroundName] = useState("");

  function applyUrl() {
    const trimmed = url.trim();
    if (!trimmed) { setError("Paste a YouTube link or a direct audio/video file URL."); return; }
    const id = youtubeId(trimmed);
    if (id) { setYoutubeVideoId(id); setError(""); return; }
    try {
      const parsed = new URL(trimmed);
      if (!/^https?:$/.test(parsed.protocol)) throw new Error("Unsupported URL");
      if (/\.(mp3|m4a|wav|ogg|aac|mp4|webm|mov)(\?|$)/i.test(parsed.pathname + parsed.search)) {
        setAudioUrl(trimmed, /\.(mp4|webm|mov)(\?|$)/i.test(parsed.pathname + parsed.search) ? "video" : "audio"); setError("");
      } else {
        setError("This looks like a webpage, not a direct media file. YouTube links are supported; other sites must provide a direct audio/video file URL.");
      }
    } catch { setError("Enter a valid http or https URL."); }
  }

  function chooseAudio(file?: File) {
    if (!file) return;
    const previous = useAppStore.getState().audioUrl;
    if (previous?.startsWith("blob:")) URL.revokeObjectURL(previous);
    setAudioUrl(URL.createObjectURL(file), file.type.startsWith("video/") ? "video" : "audio");
    setAudioName(file.name);
  }

  function chooseLyrics(file?: File) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { setLyricsText(String(reader.result ?? "")); setLyricsName(file.name); };
    reader.readAsText(file);
  }

  function chooseBackground(file?: File) {
    if (!file) return;
    const previous = useAppStore.getState().customStageBackgroundUrl;
    if (previous?.startsWith("blob:")) URL.revokeObjectURL(previous);
    setCustomStageBackgroundUrl(URL.createObjectURL(file), file.type.startsWith("video/") ? "video" : "image");
    setBackgroundName(file.name);
  }

  const hasSource = Boolean(audioUrl || youtubeVideoId);
  return (
    <main className="prepare-page">
      <header className="prepare-topbar"><button className="karaoke-back" onClick={() => navigate(-1)}><ArrowLeft size={17} /> Back</button><div className="karaoke-brand"><span className="brand-mark"><Music2 size={17} /></span> VYBE<span className="brand-period">.</span><small> SET UP YOUR SESSION</small></div><span className="prepare-step">BEFORE YOU HIT THE STAGE</span></header>
      <section className="prepare-content">
        <div className="prepare-heading"><span className="prepare-eyebrow">YOUR OWN MUSIC</span><h1>Bring your song.<br/><span>Make it a moment.</span></h1><p>This space is for music you add yourself. Catalogue songs go straight to the karaoke stage.</p></div>
        <div className="prepare-grid">
          <section className="prepare-card prepare-source"><div className="prepare-card-title"><span className="prepare-icon"><Link2 size={19}/></span><div><h2>Add your own song or video</h2><p>Upload a personal track or paste a link to your own music.</p></div></div>
            <div className="source-url"><input value={url} onChange={e=>setUrl(e.target.value)} onKeyDown={e=>e.key==="Enter"&&applyUrl()} placeholder="Paste a YouTube or direct media URL"/><button onClick={applyUrl}>Use link</button></div>
            {error && <p className="prepare-error">{error}</p>}
            <div className="source-divider"><span>OR</span></div>
            <button className={`upload-choice ${audioUrl && !youtubeVideoId ? "chosen" : ""}`} onClick={()=>audioInput.current?.click()}><AudioLines size={20}/><span><strong>{audioName || (audioUrl && !youtubeVideoId ? "Audio track selected" : "Upload an audio file")}</strong><small>MP3, WAV, M4A, OGG and more</small></span>{audioUrl && !youtubeVideoId ? <Check size={18}/> : <ImagePlus size={18}/>}</button>
            {youtubeVideoId && <div className="selected-source"><Youtube size={17}/> YouTube video link selected</div>}
            <small className="prepare-note">YouTube videos can play as video on the stage. For other websites, use a direct media-file URL; normal webpage links often block playback.</small>
          </section>
          <section className="prepare-card"><div className="prepare-card-title"><span className="prepare-icon"><FileText size={19}/></span><div><h2>Lyrics (optional)</h2><p>Add your own lyrics for the on-screen sing-along.</p></div></div>
            <button className={`upload-choice ${lyricsName ? "chosen" : ""}`} onClick={()=>lyricsInput.current?.click()}><FileText size={20}/><span><strong>{lyricsName || "Upload lyric file"}</strong><small>Plain text (.txt) or timed lyrics (.lrc)</small></span>{lyricsName ? <Check size={18}/> : <ImagePlus size={18}/>}</button>
            <p className="prepare-note">No lyrics? That's fine. You can still play your song or video. You can add lyrics later on the stage.</p>
          </section>
        </div>
        <section className="prepare-card look-card"><div className="prepare-card-title"><span className="prepare-icon"><ImagePlus size={19}/></span><div><h2>Choose your stage look</h2><p>Keep the VYBE colour themes or bring your own background image, GIF or video.</p></div></div>
          <div className="stage-look-grid"><button className={`stage-look stage-look-none ${backgroundChoice==="none" ? "selected" : ""}`} onClick={()=>{setCustomStageBackgroundUrl(null);setStageBackgroundChoice("none")}}><span className="look-preview"/><span>None</span>{backgroundChoice==="none"&&<Check size={14}/>}</button>{looks.map(look=><button key={look.id} className={`stage-look ${look.className} ${backgroundChoice===look.id ? "selected" : ""}`} onClick={()=>{setCustomStageBackgroundUrl(null);setStageBackgroundChoice(look.id)}}><span className="look-preview"/><span>{look.name}</span>{backgroundChoice===look.id&&<Check size={14}/>}</button>)}</div>
          <button className={`upload-choice background-upload ${backgroundName ? "chosen" : ""}`} onClick={()=>backgroundInput.current?.click()}><ImagePlus size={20}/><span><strong>{backgroundName || "Upload your own stage background"}</strong><small>Image, animated GIF or video</small></span>{backgroundName ? <Check size={18}/> : <ImagePlus size={18}/>}</button>
        </section>
        <div className="prepare-footer"><span>{hasSource ? "Your source is ready." : "Choose a song source to continue."} Lyrics and custom backgrounds are optional.</span><button className="karaoke-primary" disabled={!hasSource} onClick={()=>navigate("/karaoke")}>Enter karaoke stage <ArrowLeft size={16} className="enter-arrow"/></button></div>
      </section>
      <input ref={audioInput} hidden type="file" accept="audio/*,video/mp4,video/webm" onChange={e=>chooseAudio(e.target.files?.[0])}/>
      <input ref={lyricsInput} hidden type="file" accept=".txt,.lrc,text/plain" onChange={e=>chooseLyrics(e.target.files?.[0])}/>
      <input ref={backgroundInput} hidden type="file" accept="image/*,video/*,.gif" onChange={e=>chooseBackground(e.target.files?.[0])}/>
    </main>
  );
}
