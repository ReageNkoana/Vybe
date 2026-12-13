import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Pause, Play, Volume2, X, Shuffle, ListMusic, Grip, ChevronDown, Maximize2 } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";

function formatTime(value: number) {
  if (!Number.isFinite(value)) return "0:00";
  return `${Math.floor(value / 60)}:${Math.floor(value % 60).toString().padStart(2, "0")}`;
}

type PlayerLyric = { time: number; text: string };
function parsePlayerLyrics(raw: string): PlayerLyric[] {
  const entries: PlayerLyric[] = [];
  const offsetMatch = raw.match(/^\[offset:\s*(-?\d+)\]/im);
  const offset = offsetMatch ? Number(offsetMatch[1]) / 1000 : 0;
  for (const rawLine of raw.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^\[(?:ar|al|ti|by|re|ve|length|offset|id):/i.test(line)) continue;
    const stamps = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!stamps.length) continue;
    const text = line.replace(/(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/, "").trim();
    if (!text) continue;
    for (const stamp of stamps) {
      const fraction = stamp[3] ? Number(`0.${stamp[3]}`) : 0;
      entries.push({ time: Math.max(0, Number(stamp[1]) * 60 + Number(stamp[2]) + fraction + offset), text });
    }
  }
  if (entries.length) return entries.sort((a, b) => a.time - b.time);
  return raw.split(/\r?\n/).map(line => line.trim()).filter(line => line && !/^\[(?:ar|al|ti|by|re|ve|length|offset|id):/i.test(line)).map((text, index) => ({ time: index * 4, text }));
}

export default function MiniPlayer() {
  const { previewSong, previewAudioUrl, previewYoutubeId, isPlaying, setIsPlaying, clearPreview, shuffleEnabled, autoplayEnabled, setShuffleEnabled, setAutoplayEnabled, playNextPreview, lyricsText } = useAppStore();
  const audioRef = useRef<HTMLAudioElement>(null);
  const youtubeFrameRef = useRef<HTMLIFrameElement>(null);
  const [volume, setVolume] = useState(0.8);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const swipeStart = useRef<{x:number;y:number}|null>(null);
  const [floatRect, setFloatRect] = useState(() => {
    try { return JSON.parse(localStorage.getItem("vybe-youtube-window-v1") || "null") || { x: Math.max(16, window.innerWidth - 340), y: 90, width: 300, height: 190 }; }
    catch { return { x: Math.max(16, window.innerWidth - 340), y: 90, width: 300, height: 190 }; }
  });
  const dragRef = useRef<{x:number;y:number;left:number;top:number}|null>(null);
  const endedRef = useRef(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!previewAudioUrl) { audio.pause(); audio.removeAttribute("src"); return; }
    audio.src = previewAudioUrl; audio.volume = volume; audio.load();
    if (isPlaying) void audio.play().catch(() => setIsPlaying(false));
  }, [previewAudioUrl, previewSong?.id]);

  useEffect(() => {
    const frame = youtubeFrameRef.current;
    if (!frame || !previewYoutubeId) return;
    frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: "vybe-mini-player" }), "https://www.youtube-nocookie.com");
    const send = (func: string, args: unknown[] = []) =>
      frame.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "https://www.youtube-nocookie.com");
    send(isPlaying ? "playVideo" : "pauseVideo");
    send("setVolume", [Math.round(volume * 100)]);
    send("addEventListener", ["onStateChange"]);
    const poll = window.setInterval(() => {
      frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: "vybe-mini-player" }), "https://www.youtube-nocookie.com");
      send("getCurrentTime"); send("getDuration"); send("getPlayerState");
    }, 500);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "https://www.youtube-nocookie.com" || typeof event.data !== "string") return;
      try {
        const message = JSON.parse(event.data);
        const playerState = message.event === "onStateChange" ? Number(message.info) : message.info?.playerState;
        if (message.event === "infoDelivery" && message.info) {
          if (Number.isFinite(message.info.currentTime)) setCurrentTime(message.info.currentTime);
          if (Number.isFinite(message.info.duration) && message.info.duration > 0) setDuration(message.info.duration);
        }
        if (playerState === 1) setIsPlaying(true);
        if (playerState === 2) setIsPlaying(false);
        if (playerState === 0 && !endedRef.current) { endedRef.current = true; setIsPlaying(false); playNextPreview(); }
      } catch { /* Ignore unrelated iframe messages. */ }
    };
    window.addEventListener("message", onMessage);
    return () => { window.clearInterval(poll); window.removeEventListener("message", onMessage); };
  }, [isPlaying, previewYoutubeId, volume, setIsPlaying, playNextPreview]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !previewAudioUrl) return;
    if (isPlaying && audio.paused) void audio.play().catch(() => setIsPlaying(false));
    if (!isPlaying && !audio.paused) audio.pause();
  }, [isPlaying, previewAudioUrl, setIsPlaying]);

  useEffect(() => { setCurrentTime(0); setDuration(0); endedRef.current = false; }, [previewAudioUrl, previewYoutubeId, previewSong?.id]);
  useEffect(() => { if (previewYoutubeId) youtubeFrameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "seekTo", args: [0, true] }), "https://www.youtube-nocookie.com"); }, [previewSong?.id, previewYoutubeId]);
  useEffect(() => { localStorage.setItem("vybe-youtube-window-v1", JSON.stringify(floatRect)); }, [floatRect]);
  useEffect(() => { const el = document.querySelector<HTMLElement>(".vybe-floating-video"); if (!el) return; const observer = new ResizeObserver(() => setFloatRect((r:any) => ({...r,width:el.offsetWidth,height:el.offsetHeight}))); observer.observe(el); return () => observer.disconnect(); }, [previewYoutubeId]);
  useEffect(() => {
    const move = (event: globalThis.PointerEvent) => { if (!dragRef.current) return; const d = dragRef.current; setFloatRect((r:any) => ({ ...r, x: Math.max(0, Math.min(window.innerWidth - r.width, d.left + event.clientX - d.x)), y: Math.max(0, Math.min(window.innerHeight - 100, d.top + event.clientY - d.y)) })); };
    const up = () => { dragRef.current = null; };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, []);
  function startDrag(event: ReactPointerEvent) { if ((event.target as HTMLElement).closest("button")) return; dragRef.current = { x:event.clientX, y:event.clientY, left:floatRect.x, top:floatRect.y }; }
  if (!previewSong) return null;
  const playerLyrics = parsePlayerLyrics(lyricsText || "");
  const activeLyricIndex = playerLyrics.length ? Math.max(0, playerLyrics.reduce((active, line, index) => line.time <= currentTime ? index : active, -1)) : -1;
  function startExpandGesture(event: ReactPointerEvent<HTMLDivElement>) {
    swipeStart.current = { x: event.clientX, y: event.clientY };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }
  function finishExpandGesture(event: ReactPointerEvent<HTMLDivElement>) {
    if (!swipeStart.current) return;
    const deltaY = event.clientY - swipeStart.current.y;
    const deltaX = Math.abs(event.clientX - swipeStart.current.x);
    if (deltaY < -55 && Math.abs(deltaY) > deltaX) setExpanded(true);
    swipeStart.current = null;
  }

  async function toggle() {
    if (previewYoutubeId) {
      youtubeFrameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: isPlaying ? "pauseVideo" : "playVideo", args: [] }), "https://www.youtube-nocookie.com");
      setIsPlaying(!isPlaying); return;
    }
    const audio = audioRef.current;
    if (!audio || !previewAudioUrl) return;
    if (audio.paused) await audio.play().catch(() => setIsPlaying(false)); else audio.pause();
  }
  function seek(value: number) {
    setCurrentTime(value);
    if (previewYoutubeId) youtubeFrameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "seekTo", args: [value, true] }), "https://www.youtube-nocookie.com");
    else if (audioRef.current) audioRef.current.currentTime = value;
  }

  return <>
  {expanded && <section className="vybe-now-playing" role="dialog" aria-modal="true" aria-label="Now playing">
    <div className="now-playing-backdrop" style={{ backgroundImage: `linear-gradient(180deg, var(--now-playing-backdrop, #100b1dcc), var(--now-playing-base, #090810f5)),url("${previewSong.artwork}")` }} />
    <button className="now-playing-collapse" onClick={() => setExpanded(false)} aria-label="Collapse player"><ChevronDown size={24}/></button>
    <div className={`now-playing-content ${previewYoutubeId ? "has-video" : ""}`}>
      {!previewYoutubeId && <div className="now-playing-art"><img src={previewSong.artwork} alt=""/><span>NOW PLAYING</span></div>}
      <div className="now-playing-track"><h2>{previewSong.title}</h2><p>{previewSong.artist}</p></div>
      <div className="now-playing-lyrics lyrics-window lyrics-style-line" aria-live="polite">
        {playerLyrics.length ? <>
          <div className="lyric-line lyric-previous">{playerLyrics[activeLyricIndex - 1]?.text ?? ""}</div>
          <div className="lyric-current">{playerLyrics[activeLyricIndex]?.text ?? playerLyrics[0]?.text}</div>
          <div className="lyric-line lyric-next">{playerLyrics[activeLyricIndex + 1]?.text ?? ""}</div>
        </> : <div className="now-lyrics-empty"><Maximize2 size={19}/><span>Enjoy the music</span><small>Lyrics will appear here when they’re available.</small></div>}
      </div>
      <div className="now-playing-controls"><div className="now-playing-times"><span>{formatTime(currentTime)}</span><span>{duration ? formatTime(duration) : "--:--"}</span></div><input aria-label="Seek song" type="range" min="0" max={duration || 1} step=".1" value={Math.min(currentTime, duration || 1)} onChange={e => seek(Number(e.target.value))} disabled={!duration}/><div className="now-playing-buttons"><button onClick={toggle} disabled={!previewAudioUrl && !previewYoutubeId} aria-label={isPlaying ? "Pause" : "Play"}>{isPlaying ? <Pause size={21} fill="currentColor"/> : <Play size={21} fill="currentColor"/>}</button><button className={shuffleEnabled ? "active" : ""} onClick={() => setShuffleEnabled(!shuffleEnabled)} aria-label="Shuffle"><Shuffle size={18}/></button></div></div>
    </div>
  </section>}
  <footer className={`mini-player ${previewYoutubeId ? "mini-player-youtube" : ""} ${expanded ? "mini-player-expanded" : ""}`}>
    <div className="mini-player-grab" role="button" tabIndex={0} onPointerDown={startExpandGesture} onPointerUp={finishExpandGesture} onPointerCancel={() => { swipeStart.current = null; }} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setExpanded(true); }} title="Swipe up for full player"><span/><small>DRAG UP</small></div>
    <audio ref={audioRef} preload="auto" onTimeUpdate={e => setCurrentTime(e.currentTarget.currentTime)} onLoadedMetadata={e => setDuration(e.currentTarget.duration || 0)} onPlay={() => { if (previewAudioUrl) setIsPlaying(true); }} onPause={() => { if (previewAudioUrl) setIsPlaying(false); }} onEnded={() => { if (previewAudioUrl) { setIsPlaying(false); playNextPreview(); } }} />
    {previewYoutubeId && <div className={`vybe-floating-video ${expanded ? "now-playing-video" : ""}`} style={expanded ? { left: "50%", top: "10vh", width: "min(760px, calc(100vw - 40px))", height: "min(40vh, 340px)", transform: "translateX(-50%)" } : { left: floatRect.x, top: floatRect.y, width: floatRect.width, height: floatRect.height }}>
      <div className="vybe-floating-video-head" onPointerDown={expanded ? undefined : startDrag}><Grip size={14}/><span>{previewSong.title}</span><button onClick={() => setFloatRect((r:any)=>({...r,width:Math.max(220,r.width-60),height:Math.max(140,r.height-40)}))} title="Make smaller">−</button><button onClick={() => setFloatRect((r:any)=>({...r,width:Math.min(720,r.width+60),height:Math.min(480,r.height+40)}))} title="Make larger">＋</button></div>
      <iframe ref={youtubeFrameRef} title="YouTube music player" className="mini-youtube-audio" src={`https://www.youtube-nocookie.com/embed/${previewYoutubeId}?autoplay=1&controls=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`} onLoad={() => youtubeFrameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: "vybe-mini-player" }), "https://www.youtube-nocookie.com")} allow="autoplay; encrypted-media; picture-in-picture" />
      <div className="vybe-floating-resize" aria-label="Resize video player" />
    </div>}
    <div className="mini-track"><img src={previewSong.artwork} alt="" /><div><strong>{previewSong.title}</strong><span>{previewSong.artist}</span></div></div>
    <div className="mini-transport"><button className="play-button" onClick={toggle} disabled={!previewAudioUrl && !previewYoutubeId} aria-label={isPlaying ? "Pause preview" : "Play preview"}>{isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button><div className="mini-timeline"><div className="mini-time-labels"><span>{formatTime(currentTime)}</span><span>{duration ? formatTime(duration) : "--:--"}</span></div><input aria-label="Seek song" type="range" min="0" max={duration || 1} step=".1" value={Math.min(currentTime, duration || 1)} onChange={e => seek(Number(e.target.value))} disabled={!duration} /></div>
    </div><div className="mini-controls mini-controls-right"><button className={`mini-mode-button ${shuffleEnabled ? "active" : ""}`} onClick={() => setShuffleEnabled(!shuffleEnabled)} title="Shuffle queue" aria-label="Toggle shuffle"><Shuffle size={15}/></button><button className={`mini-mode-button ${autoplayEnabled ? "active" : ""}`} onClick={() => setAutoplayEnabled(!autoplayEnabled)} title="Queue and autoplay" aria-label="Toggle queue and autoplay"><ListMusic size={15}/></button></div>
    <div className="mini-volume"><Volume2 size={17} /><input aria-label="Volume" type="range" min="0" max="1" step=".01" value={volume} onChange={e => { const next = Number(e.target.value); setVolume(next); if (audioRef.current) audioRef.current.volume = next; if (previewYoutubeId) youtubeFrameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "setVolume", args: [Math.round(next * 100)] }), "https://www.youtube-nocookie.com"); }} /><button className="mini-close" onClick={clearPreview} title="Close preview" aria-label="Close preview"><X size={16}/></button></div>
  </footer>
  </>;
}
