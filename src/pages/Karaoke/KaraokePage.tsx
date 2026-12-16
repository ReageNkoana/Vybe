import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Captions,
  Expand,
  FileText,
  ListMusic,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Trophy,
  Users,
  X,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  Check,
  Trash2,
  Palette,
  Video,
  LayoutPanelTop,
  Upload,
  SunMoon,
} from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import {
  extractYoutubeId,
  getSongSource,
  makeSongFromRequest,
} from "../../lib/songLibrary";
import { songs as catalogueSongs } from "../../data/catalogue";
import { getMediaUrl, readPersonalSongs } from "../../lib/personalMusic";
import { micEngine, useMicState } from "../../lib/micEngine";
import MicPanel from "../../components/karaoke/MicPanel";
import ScoreHud from "../../components/karaoke/ScoreHud";
import ResultsBreakdown, { type ResultMode } from "../../components/karaoke/ResultsBreakdown";
import {
  PerformanceRecorder,
  hasTimedLyrics,
  type LiveSummary,
  type PerformanceResult,
} from "../../lib/karaokeScoring";

type LyricLine = { time: number; text: string };
type Player = { id: string; name: string; scores: number[] };
type PartyRequest = {
  id: string;
  playerName: string;
  title: string;
  artist: string;
  sourceUrl: string;
  sourceType: "youtube" | "audio" | "video" | "upload";
  mediaType?: "audio" | "video";
  mediaUrl?: string;
  lyricsText: string;
  scoreEnabled: boolean;
  played?: boolean;
};
type Result = {
  name: string;
  score: number;
  mode: ResultMode;
  detail?: PerformanceResult;
  speakers: boolean;
};

const SESSION_KEY = "vybe-karaoke-session-v1";
const QUEUE_KEY = "vybe-party-queue-v1";
const looks = [
  "aurora",
  "violet",
  "sunset",
  "ocean",
  "emerald",
  "rose",
  "laser",
  "pulse",
  "spotlight",
  "strobe",
];

const bundledThemeMedia = Object.entries(
  import.meta.glob("../../theme/media/*.{png,jpg,jpeg,webp,gif,mp4,webm}", {
    eager: true,
    query: "?url",
    import: "default",
  }),
) as [string, string][];

const themeMediaItems = bundledThemeMedia.map(([path, url]) => ({
  name: path.split("/").pop() || "Theme media",
  url,
  type: /\.(mp4|webm)$/i.test(path) ? ("video" as const) : ("image" as const),
}));

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}

function parseLyrics(raw: string): LyricLine[] {
  const entries: LyricLine[] = [];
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
      const time = Math.max(
        0,
        Number(stamp[1]) * 60 + Number(stamp[2]) + fraction + offset,
      );
      entries.push({ time, text });
    }
  }

  if (entries.length) return entries.sort((a, b) => a.time - b.time);

  // Plain, untimed text remains readable with a gentle line-by-line fallback.
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line && !/^\[(?:ar|al|ti|by|re|ve|length|offset|id):/i.test(line),
    )
    .map((text, index) => ({ time: index * 4, text }));
}

function readPlayers(): Player[] {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function readQueue(): PartyRequest[] {
  try {
    const value = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export default function KaraokePage() {
  const navigate = useNavigate();

  const {
    currentSong,
    audioUrl,
    youtubeVideoId,
    lyricsText,
    backgroundChoice,
    stageBackgroundChoice,
    customStageBackgroundUrl,
    customStageBackgroundType,
    mediaType,
    setLyricsText,
    setIsPlaying,
    setCurrentSong,
    setAudioUrl,
    setYoutubeVideoId,
  } = useAppStore();

  const audioRef = useRef<HTMLAudioElement>(null);
  const youtubeStageRef = useRef<HTMLIFrameElement>(null);
  const lyricsInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);

  const youtubeEndedRef = useRef(false);
  const autoStartHandledRef = useRef(false);
  const voiceSamplesRef = useRef(0);
  const activeSamplesRef = useRef(0);
  // Latest values for callbacks that outlive a render (YouTube message handler, timers).
  const scoreEnabledRef = useRef(false);
  const singerRef = useRef("Guest singer");
  const playingRef = useRef(false);
  const youtubeRef = useRef(false);
  const directVideoRef = useRef(false);
  const lyricsTextRef = useRef("");
  const recorderRef = useRef<{ sig: string; rec: PerformanceRecorder } | null>(null);
  const clockRef = useRef({ t: 0, at: 0 });
  const lastDoneRef = useRef(-1);
  const calibratedRef = useRef(false);
  const micDroppedRef = useRef(false);
  const turnRef = useRef(0);
  // Mirrors `countdown` but is cleared synchronously right before play() is called. The media
  // elements' onPlay handlers read this, not React state: otherwise the "play" event can fire before
  // React re-renders and the handler (still seeing countdown = 0) pauses the song again.
  const countdownRef = useRef<number | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.85);

  const [showLyricsEditor, setShowLyricsEditor] = useState(false);
  const [showAppearanceMenu, setShowAppearanceMenu] = useState(false);
  const [videoLayout, setVideoLayout] = useState<"video-left" | "video-right" | "video-top">(
    "video-left",
  );
  const [lyricsStyle, setLyricsStyle] = useState<
    "line" | "word" | "scroll" | "karaoke" | "fade" | "stack"
  >("line");
  const [showVideo, setShowVideo] = useState(true);
  const [showPresentationMenu, setShowPresentationMenu] = useState(false);
  const [showBackgroundMenu, setShowBackgroundMenu] = useState(false);
  const [fontScale, setFontScale] = useState(1);

  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [players, setPlayers] = useState<Player[]>(readPlayers);
  const [queue, setQueue] = useState<PartyRequest[]>(readQueue);
  const [personalSongs] = useState(readPersonalSongs);

  const [playerName, setPlayerName] = useState("");
  const [requestError, setRequestError] = useState("");
  const [selectedQueueSongs, setSelectedQueueSongs] = useState<string[]>([]);

  const [currentSinger, setCurrentSinger] = useState("Guest singer");
  const [currentTurnScoreEnabled, setCurrentTurnScoreEnabled] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const mic = useMicState();
  const [live, setLive] = useState<LiveSummary | null>(null);
  const [arming, setArming] = useState(false);
  const [turnNotice, setTurnNotice] = useState("");

  useEffect(() => {
    scoreEnabledRef.current = currentTurnScoreEnabled;
    singerRef.current = currentSinger;
    playingRef.current = playing;
    youtubeRef.current = Boolean(youtubeVideoId);
    directVideoRef.current = Boolean(audioUrl && mediaType === "video");
    lyricsTextRef.current = lyricsText;
  });

  useEffect(() => {
    countdownRef.current = countdown;
  }, [countdown]);

  // Song clock. Audio/video elements are read directly; YouTube only reports every 500 ms,
  // so between reports we interpolate from the last one.
  useEffect(() => {
    clockRef.current = { t: currentTime, at: performance.now() };
  }, [currentTime]);

  function getSongTime() {
    if (!youtubeRef.current) {
      const el = directVideoRef.current
        ? document.querySelector<HTMLVideoElement>(".karaoke-stage video.stage-video")
        : audioRef.current;
      if (el && Number.isFinite(el.currentTime)) return el.currentTime;
    }
    const c = clockRef.current;
    return playingRef.current ? c.t + (performance.now() - c.at) / 1000 : c.t;
  }

  /** The scorer for the current lyrics, or null when they have no real timestamps. */
  function ensureRecorder(): PerformanceRecorder | null {
    const raw = lyricsTextRef.current;
    if (!raw.trim() || !hasTimedLyrics(raw)) return null;
    const cur = recorderRef.current;
    if (cur && cur.sig === raw) return cur.rec;
    const rec = new PerformanceRecorder(parseLyrics(raw));
    recorderRef.current = { sig: raw, rec };
    return rec;
  }

  // Feed the scorer from the mic engine while the song is playing.
  useEffect(
    () =>
      micEngine.onTick((level) => {
        if (!scoreEnabledRef.current || !playingRef.current) return;
        if (!level.calibrating) {
          voiceSamplesRef.current++;
          if (level.active) activeSamplesRef.current++;
        }
        const rec = ensureRecorder();
        if (!rec) return;
        const t = getSongTime();
        rec.push(t, level.calibrating ? 0 : level.active ? 2 : 1);
        const done = rec.completedCount(t);
        if (done !== lastDoneRef.current) {
          lastDoneRef.current = done;
          setLive(rec.live(t));
        }
      }),
    [],
  );

  // When the song actually starts, re-learn "silence" with the music playing (only if there is a
  // long enough intro for the singer to stay quiet). This closes the false-trigger window at song start.
  useEffect(() => {
    if (!playing || calibratedRef.current || !scoreEnabledRef.current) return;
    calibratedRef.current = true;
    const first = ensureRecorder()?.firstScorableStart ?? null;
    if (micEngine.getState().status === "on" && getSongTime() < 1 && first !== null && first >= 2.5)
      micEngine.recalibrate();
  }, [playing]);

  // If the mic drops mid-song, keep the turn scored (lines after the drop count as "not heard"),
  // but remember it so the results can say so.
  useEffect(() => {
    if (mic.status === "error" && scoreEnabledRef.current) micDroppedRef.current = true;
  }, [mic.status]);

  /** Opens the mic (asking permission) BEFORE the countdown, so a prompt never lands mid-song. */
  async function armThenCount(turn: number) {
    setArming(true);
    const outcome = await Promise.race([
      micEngine.start().then((ok) => (ok ? "ok" : "fail")),
      new Promise<string>((resolve) => window.setTimeout(() => resolve("timeout"), 15000)),
    ]);
    if (turn !== turnRef.current) return; // a newer turn took over
    setArming(false);
    if (outcome === "timeout") {
      micEngine.stop();
      setTurnNotice("The microphone didn't start in time, so this turn won't be scored.");
    }
    if (outcome !== "ok") setCurrentTurnScoreEnabled(false);
    setCountdown(3);
  }

  const initialQueueHandled = useRef(false);
  const [stageReady, setStageReady] = useState(false);

  const [result, setResult] = useState<Result | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [resultDisplay, setResultDisplay] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const lyrics = useMemo(
    () => (lyricsText.trim() ? parseLyrics(lyricsText) : []),
    [lyricsText],
  );

  const activeIndex = lyrics.length
    ? lyrics.reduce(
        (found, line, index) => (currentTime >= line.time ? index : found),
        -1,
      )
    : 0;

  const hasVideo = Boolean(youtubeVideoId || (audioUrl && mediaType === "video"));
  const timedLyrics = hasTimedLyrics(lyricsText);
  const isDirectVideo = Boolean(audioUrl && mediaType === "video");

  const sortedPlayers = [...players].sort((a, b) => {
    const aAvg = a.scores.length
      ? a.scores.reduce((x, y) => x + y, 0) / a.scores.length
      : 0;
    const bAvg = b.scores.length
      ? b.scores.reduce((x, y) => x + y, 0) / b.scores.length
      : 0;
    return bAvg - aAvg;
  });

  const nextQueued = queue.find((item) => !item.played);
  const nextName = nextQueued?.playerName || "—";
  const trackTitle = currentSong?.title ?? "Your track";
  const trackArtist = currentSong?.artist ?? "Your own music";

  useEffect(() => {
    if (currentSong) {
      const saved = localStorage.getItem(`vybe-lyrics-${currentSong.id}`);
      const record = (() => {
        try {
          return JSON.parse(
            localStorage.getItem("vybe-song-library-v1") ?? "[]",
          ).find((entry: { songId: string }) => entry.songId === currentSong.id);
        } catch {
          return undefined;
        }
      })();
      if (record?.youtubeUrl) setYoutubeVideoId(extractYoutubeId(record.youtubeUrl));
      else if (record?.audioPreviewUrl) setAudioUrl(record.audioPreviewUrl, "audio");
      if (record?.lyricsText) setLyricsText(record.lyricsText);
      else if (saved && !lyricsText.trim()) setLyricsText(saved);
    }
  }, [currentSong?.id]);

  useEffect(() => {
    if (currentSong && lyricsText.trim())
      localStorage.setItem(`vybe-lyrics-${currentSong.id}`, lyricsText);
  }, [currentSong?.id, lyricsText]);

  useEffect(() => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(players));
  }, [players]);

  useEffect(() => {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  }, [queue]);

  // Entering the stage always starts clean and loads the first queued song.
  // The ref prevents React StrictMode's development remount from starting it twice.
  useEffect(() => {
    if (initialQueueHandled.current) return;
    initialQueueHandled.current = true;

    audioRef.current?.pause();
    document
      .querySelector<HTMLVideoElement>(
        "video.karaoke-stage-video, .karaoke-stage video.stage-video",
      )
      ?.pause();

    setCountdown(null);
    setCurrentTime(0);
    setDuration(0);
    setPlaying(false);
    setIsPlaying(false);
    setCurrentSong(null);
    setAudioUrl(null);
    setYoutubeVideoId(null);
    setLyricsText("");
    setShowResults(false);
    setResult(null);
    stopMic();

    if (queue.length) {
      const first = { ...queue[0], played: true };
      setQueue((items) =>
        items.map((item, index) => ({ ...item, played: index === 0 })),
      );
      window.setTimeout(() => {
        startQueuedRequest(first);
        setStageReady(true);
      }, 0);
    } else {
      setStageReady(true);
    }
    // This is intentionally a one-time stage-entry action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl || hasVideo) return;
    audio.src = audioUrl;
    audio.load();
    setCurrentTime(0);
    setPlaying(false);
    setIsPlaying(false);
  }, [audioUrl, hasVideo, setIsPlaying]);

  useEffect(() => {
    youtubeEndedRef.current = false;
  }, [youtubeVideoId]);

  useEffect(() => {
    const frame = youtubeStageRef.current;
    if (!frame || !youtubeVideoId) return;

    const send = (func: string, args: unknown[] = []) =>
      frame.contentWindow?.postMessage(
        JSON.stringify({ event: "command", func, args }),
        "https://www.youtube-nocookie.com",
      );

    frame.contentWindow?.postMessage(
      JSON.stringify({ event: "listening", id: "vybe-karaoke" }),
      "https://www.youtube-nocookie.com",
    );

    const poll = window.setInterval(() => {
      frame.contentWindow?.postMessage(
        JSON.stringify({ event: "listening", id: "vybe-karaoke" }),
        "https://www.youtube-nocookie.com",
      );
      send("getCurrentTime");
      send("getDuration");
      send("getPlayerState");
    }, 500);

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "https://www.youtube-nocookie.com") return;
      if (typeof event.data !== "string") return;
      try {
        const message = JSON.parse(event.data);
        if (message.event === "infoDelivery" && message.info) {
          if (Number.isFinite(message.info.currentTime))
            setCurrentTime(message.info.currentTime);
          if (Number.isFinite(message.info.duration) && message.info.duration > 0)
            setDuration(message.info.duration);
          if (message.info.playerState === 1 && countdown !== null) {
            send("pauseVideo");
            setPlaying(false);
            setIsPlaying(false);
          } else if (message.info.playerState === 1) {
            setPlaying(true);
            setIsPlaying(true);
          }
          if (message.info.playerState === 2) {
            setPlaying(false);
            setIsPlaying(false);
          }
          if (
            message.info.playerState === 0 &&
            countdown === null &&
            !youtubeEndedRef.current
          ) {
            youtubeEndedRef.current = true;
            setPlaying(false);
            setIsPlaying(false);
            finishPerformance();
          }
        }
      } catch {
        /* Ignore unrelated iframe messages. */
      }
    };

    window.addEventListener("message", onMessage);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener("message", onMessage);
    };
  }, [youtubeVideoId, countdown, setIsPlaying]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(
    () => () => {
      setIsPlaying(false);
      stopMic();
    },
    [],
  );

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      const timer = window.setTimeout(() => {
        countdownRef.current = null;
        const audio = audioRef.current;
        if (youtubeVideoId) {
          youtubeStageRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: "command", func: "playVideo", args: [] }),
            "https://www.youtube-nocookie.com",
          );
        } else if (isDirectVideo) {
          const video = document.querySelector<HTMLVideoElement>(
            ".karaoke-stage video.stage-video",
          );
          if (video instanceof HTMLVideoElement)
            void video.play().catch(() => setPlaying(false));
        } else if (audio) {
          void audio.play().catch(() => setPlaying(false));
        }
        setCountdown(null);
      }, 1200);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(
      () => setCountdown((value) => (value === null ? null : value - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [countdown, youtubeVideoId, isDirectVideo]);

  // A newly opened karaoke stage always starts from the first waiting queue item.
  // Clear any mini-player/session state first so an old song cannot flash on stage.
  useEffect(() => {
    if (autoStartHandledRef.current) return;
    autoStartHandledRef.current = true;

    const cleanQueue = queue.map((item) => ({ ...item, played: false }));
    if (cleanQueue.length) {
      setQueue(cleanQueue);
      startQueuedRequest(cleanQueue[0]);
    } else {
      setCurrentSong(null);
      setAudioUrl(null);
      setYoutubeVideoId(null);
      setLyricsText("");
      setCurrentTime(0);
      setDuration(0);
      setPlaying(false);
      setIsPlaying(false);
      setCountdown(null);
    }
    // Intentionally run once on page entry, using the queue loaded for this visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!result) {
      setResultDisplay(0);
      return;
    }
    let value = 0;
    const timer = window.setInterval(() => {
      value = Math.min(
        result.score,
        value + Math.max(1, Math.ceil(result.score / 45)),
      );
      setResultDisplay(value);
      if (value >= result.score) window.clearInterval(timer);
    }, 35);
    return () => window.clearInterval(timer);
  }, [result]);

  async function togglePlay() {
    if (countdown !== null) return;
    if (youtubeVideoId) {
      youtubeStageRef.current?.contentWindow?.postMessage(
        JSON.stringify({
          event: "command",
          func: playing ? "pauseVideo" : "playVideo",
          args: [],
        }),
        "https://www.youtube-nocookie.com",
      );
      return;
    }
    if (isDirectVideo) {
      const video = document.querySelector<HTMLVideoElement>(
        ".karaoke-stage video.stage-video",
      );
      if (!(video instanceof HTMLVideoElement)) return;
      if (video.paused) await video.play().catch(() => setPlaying(false));
      else video.pause();
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) await audio.play().catch(() => setPlaying(false));
    else audio.pause();
  }

  function seek(value: number) {
    recorderRef.current?.rec.seeked(value);
    lastDoneRef.current = -1;
    clockRef.current = { t: value, at: performance.now() };
    setCurrentTime(value);
    if (youtubeVideoId) {
      youtubeStageRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "command", func: "seekTo", args: [value, true] }),
        "https://www.youtube-nocookie.com",
      );
    } else if (isDirectVideo) {
      const video = document.querySelector<HTMLVideoElement>(
        ".karaoke-stage video.stage-video",
      );
      if (video instanceof HTMLVideoElement) video.currentTime = value;
    } else if (audioRef.current) {
      audioRef.current.currentTime = value;
    }
  }

  async function toggleFullscreen() {
    const stage = document.getElementById("karaoke-stage");
    if (!stage) return;
    if (!document.fullscreenElement) await stage.requestFullscreen?.();
    else await document.exitFullscreen?.();
  }

  function loadLyrics(file?: File) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLyricsText(String(reader.result ?? ""));
    reader.readAsText(file);
  }

  function loadBackground(file?: File) {
    if (!file) return;
    const previous = useAppStore.getState().customStageBackgroundUrl;
    if (previous?.startsWith("blob:")) URL.revokeObjectURL(previous);
    useAppStore
      .getState()
      .setCustomStageBackgroundUrl(
        URL.createObjectURL(file),
        file.type.startsWith("video/") ? "video" : "image",
      );
    setShowVideo(false);
    setShowBackgroundMenu(false);
  }

  function chooseThemeMedia(item: { url: string; type: "image" | "video" }) {
    useAppStore.getState().setCustomStageBackgroundUrl(item.url, item.type);
    setShowVideo(false);
    setShowBackgroundMenu(false);
  }

  function stopMic() {
    micEngine.stop();
  }

  function activityResult(name: string, speakers: boolean): Result {
    return voiceSamplesRef.current
      ? {
          name,
          speakers,
          mode: "activity",
          score: Math.min(100, Math.round((activeSamplesRef.current / voiceSamplesRef.current) * 100)),
        }
      : { name, speakers, mode: "none", score: 0 };
  }

  function finishPerformance() {
    const name = singerRef.current || "Guest singer";
    const speakers = micEngine.getState().mode === "speakers";
    let next: Result = { name, speakers, mode: "none", score: 0 };
    if (scoreEnabledRef.current) {
      const rec = ensureRecorder();
      if (rec) {
        const detail = rec.finish({ speakers, micDropped: micDroppedRef.current });
        next =
          detail.scoredLines > 0
            ? { name, speakers, mode: "lines", score: detail.score, detail }
            : activityResult(name, speakers);
      } else next = activityResult(name, speakers);
    }
    const score = next.score;
    setResult(next);
    setShowResults(true);
    stopMic();
    setPlayers((list) => {
      const exists = list.some(
        (player) => player.name.toLowerCase() === name.toLowerCase(),
      );
      // An unscored turn must not drag the singer's average down with a 0.
      if (next.mode === "none")
        return exists ? list : [...list, { id: `${Date.now()}`, name, scores: [] }];
      return exists
        ? list.map((player) =>
            player.name.toLowerCase() === name.toLowerCase()
              ? { ...player, scores: [...player.scores, score] }
              : player,
          )
        : [...list, { id: `${Date.now()}`, name, scores: [score] }];
    });
    if (audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
      setIsPlaying(false);
    }
    if (youtubeVideoId) {
      youtubeStageRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "command", func: "pauseVideo", args: [] }),
        "https://www.youtube-nocookie.com",
      );
    }
  }

  function addPlayer() {
    const name = playerName.trim();
    if (!name) return;
    if (!players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      setPlayers((list) => [
        ...list,
        { id: `${Date.now()}-${Math.random()}`, name, scores: [] },
      ]);
    setPlayerName("");
    if (!currentSinger || currentSinger === "Guest singer") setCurrentSinger(name);
  }

  async function toggleQueueSong(songId: string, checked: boolean) {
    const personalId = songId.startsWith("personal:") ? songId.slice(9) : null;
    const personalSong = personalId
      ? personalSongs.find((entry) => entry.id === personalId)
      : null;
    const song = catalogueSongs.find((entry) => entry.id === songId);
    if (!song && !personalSong) return;

    if (!checked) {
      setSelectedQueueSongs((items) => items.filter((id) => id !== songId));
      setQueue((items) => items.filter((item) => item.id !== songId || item.played));
      return;
    }

    const singer = playerName.trim() || currentSinger || "Guest singer";
    let title = song?.title || personalSong?.title || "";
    let artist = song?.artist || personalSong?.artist || "";
    let youtubeId = "";
    let mediaUrl = "";
    let sourceUrl = "";
    let sourceType: PartyRequest["sourceType"] = "audio";
    let mediaType: "audio" | "video" = "audio";
    let lyrics = "";

    if (song) {
      const source = getSongSource(song.id);
      youtubeId = extractYoutubeId(source?.youtubeUrl || "") || "";
      mediaUrl = source?.audioPreviewUrl || "";
      sourceUrl = source?.youtubeUrl || mediaUrl;
      lyrics = source?.lyricsText || "";
      sourceType = youtubeId ? "youtube" : "audio";
    } else if (personalSong) {
      lyrics = personalSong.lyricsText || "";
      mediaType = personalSong.mediaKind;
      if (personalSong.sourceType === "youtube") {
        youtubeId = extractYoutubeId(personalSong.youtubeUrl || "") || "";
        sourceUrl = personalSong.youtubeUrl || "";
        sourceType = "youtube";
      } else if (personalSong.sourceType === "url") {
        mediaUrl = personalSong.sourceUrl || "";
        sourceUrl = mediaUrl;
        sourceType = personalSong.mediaKind === "video" ? "video" : "audio";
      } else {
        mediaUrl = (await getMediaUrl(personalSong.id)) || "";
        sourceUrl = mediaUrl;
        sourceType = "upload";
      }
    }

    if (!youtubeId && !mediaUrl) {
      setRequestError(`${title} does not have a playable source yet.`);
      return;
    }

    const item: PartyRequest = {
      id: songId,
      playerName: singer,
      title,
      artist,
      sourceUrl,
      sourceType,
      mediaType,
      mediaUrl,
      lyricsText: lyrics,
      scoreEnabled: false,
    };

    setSelectedQueueSongs((items) =>
      items.includes(songId) ? items : [...items, songId],
    );
    setQueue((items) =>
      items.some((entry) => entry.id === songId) ? items : [...items, item],
    );
    setPlayers((items) =>
      items.some((entry) => entry.name.toLowerCase() === singer.toLowerCase())
        ? items
        : [
            ...items,
            { id: `${Date.now()}-${Math.random()}`, name: singer, scores: [] },
          ],
    );
    setRequestError("");
  }

  function startQueuedRequest(item: PartyRequest) {
    setQueue((list) =>
      list.map((entry) => (entry.id === item.id ? { ...entry, played: true } : entry)),
    );
    const song = makeSongFromRequest(item.title, item.artist);
    youtubeEndedRef.current = false;
    audioRef.current?.pause();
    document
      .querySelector<HTMLVideoElement>(
        "video.karaoke-stage-video, .karaoke-stage video.stage-video",
      )
      ?.pause();

    setCurrentSong(null);
    setAudioUrl(null);
    setYoutubeVideoId(null);
    setLyricsText("");
    setCurrentSong(song);
    setLyricsText(item.lyricsText || "");
    setCurrentSinger(item.playerName);
    // Honour the singer's Score setting from Party Setup (it was previously ignored).
    setCurrentTurnScoreEnabled(Boolean(item.scoreEnabled));
    scoreEnabledRef.current = Boolean(item.scoreEnabled);
    recorderRef.current = null;
    calibratedRef.current = false;
    micDroppedRef.current = false;
    lastDoneRef.current = -1;
    setLive(null);
    setTurnNotice("");
    setArming(false);
    const turn = ++turnRef.current;
    setCurrentTime(0);
    setDuration(0);
    setPlaying(false);
    setIsPlaying(false);
    stopMic();

    if (item.sourceType === "youtube")
      setYoutubeVideoId(extractYoutubeId(item.sourceUrl) ?? null);
    else
      setAudioUrl(
        item.mediaUrl ?? null,
        item.mediaType ?? (item.sourceType === "video" ? "video" : "audio"),
      );

    setShowVideo(true);
    setQueueOpen(false);
    voiceSamplesRef.current = 0;
    activeSamplesRef.current = 0;
    if (item.scoreEnabled) void armThenCount(turn);
    else setCountdown(3);
  }

  function startNext() {
    const next = queue.find((item) => !item.played);
    if (next) {
      startQueuedRequest(next);
      return;
    }
    setQueueOpen(true);
  }

  function nextSinger() {
    setShowResults(false);
    setResult(null);
    startNext();
  }

  async function toggleCurrentMic() {
    const status = micEngine.getState().status;
    if (status === "on" || status === "starting") {
      micEngine.stop();
      setCurrentTurnScoreEnabled(false);
      return;
    }
    setCurrentTurnScoreEnabled(true);
    scoreEnabledRef.current = true;
    setTurnNotice("");
    voiceSamplesRef.current = 0;
    activeSamplesRef.current = 0;
    const ok = await micEngine.start();
    if (!ok) setCurrentTurnScoreEnabled(false);
  }

  function chooseLook(look: string) {
    useAppStore.getState().setCustomStageBackgroundUrl(null);
    useAppStore.getState().setStageBackgroundChoice(look);
    setShowBackgroundMenu(false);
  }

  function chooseAppearance(look: string) {
    useAppStore.getState().setBackgroundChoice(look);
    setShowAppearanceMenu(false);
  }

  const resultMessage = !result
    ? ""
    : result.mode === "none"
      ? "THANKS FOR SINGING!"
      : result.score >= 100
      ? "PERFECT PERFORMANCE!"
      : result.score >= 90
        ? "THE CROWD IS LOVING IT!"
        : result.score >= 70
          ? "GREAT ENERGY!"
          : result.score >= 50
            ? "NICE TRY!"
            : "KEEP PRACTISING!";

  return (
    <main
      className={`karaoke-page bg-${backgroundChoice} ${
        stageReady ? "" : "karaoke-stage-initialising"
      }`}
    >
      <audio
        ref={audioRef}
        src={!hasVideo ? (audioUrl ?? undefined) : undefined}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
        onPlay={(event) => {
          if (countdownRef.current !== null) {
            event.currentTarget.pause();
            return;
          }
          setPlaying(true);
          setIsPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
          setIsPlaying(false);
        }}
        onEnded={() => {
          setPlaying(false);
          setIsPlaying(false);
          finishPerformance();
        }}
        onVolumeChange={(event) => setVolume(event.currentTarget.volume)}
      />
      <header className="karaoke-topbar karaoke-topbar-clean">
        <button
          className="karaoke-back"
          onClick={() => navigate(-1)}
          title="Back to music"
        >
          <ArrowLeft size={17} />
          <span>Back</span>
        </button>
        <div className="karaoke-brand">
          <span className="brand-mark">
            <Mic size={17} />
          </span>
          VYBE<span className="brand-period">.</span>
          <small> KARAOKE STAGE</small>
        </div>
        <div className="karaoke-top-actions" aria-label="Stage controls">
          <MicPanel onToggle={() => void toggleCurrentMic()} />
          <button
            className="stage-icon"
            onClick={() => setQueueOpen(true)}
            title="Party queue and song requests"
            aria-label="Party queue"
          >
            <ListMusic size={18} />
            {queue.length > 0 && <i className="toolbar-count">{queue.length}</i>}
          </button>
          <button
            className="stage-icon"
            onClick={() => setScoreboardOpen(true)}
            title="Leaderboard"
            aria-label="Leaderboard"
          >
            <Trophy size={18} />
          </button>
          <div className="stage-menu-wrap">
            <button
              className={`stage-icon ${showPresentationMenu ? "stage-icon-active" : ""}`}
              onClick={() => {
                setShowPresentationMenu((v) => !v);
                setShowBackgroundMenu(false);
              }}
              title="Video and lyrics layout"
              aria-label="Video and lyrics layout"
            >
              <Captions size={18} />
            </button>
            {showPresentationMenu && (
              <div className="stage-theme-dropdown presentation-dropdown">
                <strong>
                  <LayoutPanelTop size={15} /> VIDEO & LYRICS
                </strong>
                <button
                  className={showVideo ? "selected" : ""}
                  onClick={() => {
                    setShowVideo(true);
                    setShowPresentationMenu(false);
                  }}
                >
                  <Video size={15} /> Video + lyrics
                </button>
                <button
                  className={!showVideo ? "selected" : ""}
                  onClick={() => {
                    setShowVideo(false);
                    setShowPresentationMenu(false);
                  }}
                >
                  <Captions size={15} /> Lyrics only (keep music playing)
                </button>
                <div className="dropdown-divider" />
                <small>Choose how video and lyrics are arranged</small>
                <button
                  className={videoLayout === "video-left" ? "selected" : ""}
                  onClick={() => {
                    setVideoLayout("video-left");
                    setShowVideo(true);
                    setShowPresentationMenu(false);
                  }}
                >
                  Video left · Lyrics right
                </button>
                <button
                  className={videoLayout === "video-right" ? "selected" : ""}
                  onClick={() => {
                    setVideoLayout("video-right");
                    setShowVideo(true);
                    setShowPresentationMenu(false);
                  }}
                >
                  Lyrics left · Video right
                </button>
                <button
                  className={videoLayout === "video-top" ? "selected" : ""}
                  onClick={() => {
                    setVideoLayout("video-top");
                    setShowVideo(true);
                    setShowPresentationMenu(false);
                  }}
                >
                  Video top · Lyrics bottom
                </button>
              </div>
            )}
          </div>
          <button
            className="stage-icon"
            onClick={() => lyricsInputRef.current?.click()}
            title="Upload or replace lyrics"
            aria-label="Upload lyrics"
          >
            <FileText size={18} />
          </button>
          <button
            className="stage-icon"
            onClick={() => setShowLyricsEditor((value) => !value)}
            title="Edit lyrics and display style"
            aria-label="Edit lyrics"
          >
            <Settings2 size={18} />
          </button>
          <div className="stage-menu-wrap">
            <button
              className={`stage-icon ${showAppearanceMenu ? "stage-icon-active" : ""}`}
              onClick={() => {
                setShowAppearanceMenu((v) => !v);
                setShowBackgroundMenu(false);
                setShowPresentationMenu(false);
              }}
              title="Built-in app appearance"
              aria-label="Built-in app appearance"
            >
              <SunMoon size={18} />
            </button>
            {showAppearanceMenu && (
              <div className="stage-theme-dropdown appearance-dropdown">
                <strong>
                  <SunMoon size={15} /> APP APPEARANCE
                </strong>
                <small>
                  Changes the stage chrome only — not the lyrics background.
                </small>
                <div className="theme-look-grid">
                  {looks.map((look) => (
                    <button
                      key={look}
                      className={`theme-look theme-look-${look} ${
                        backgroundChoice === look ? "selected" : ""
                      }`}
                      onClick={() => chooseAppearance(look)}
                    >
                      {look}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="stage-menu-wrap">
            <button
              className={`stage-icon ${showBackgroundMenu ? "stage-icon-active" : ""}`}
              onClick={() => {
                setShowBackgroundMenu((v) => !v);
                setShowPresentationMenu(false);
              }}
              title="Stage themes and custom backgrounds"
              aria-label="Stage themes"
            >
              <Palette size={18} />
            </button>
            {showBackgroundMenu && (
              <div className="stage-theme-dropdown background-dropdown">
                <strong>
                  <Palette size={15} /> STAGE BACKGROUND
                </strong>
                <small>Built-in looks</small>
                <div className="theme-look-grid">
                  <button
                    className={`theme-look ${
                      stageBackgroundChoice === "none" && !customStageBackgroundUrl
                        ? "selected"
                        : ""
                    }`}
                    onClick={() => chooseLook("none")}
                  >
                    None
                  </button>
                  {looks.map((look) => (
                    <button
                      key={look}
                      className={`theme-look theme-look-${look} ${
                        stageBackgroundChoice === look && !customStageBackgroundUrl
                          ? "selected"
                          : ""
                      }`}
                      onClick={() => chooseLook(look)}
                    >
                      {look}
                    </button>
                  ))}
                </div>
                <div className="dropdown-divider" />
                <label htmlFor="theme-media-select">Choose stage background media</label>
                <select
                  id="theme-media-select"
                  defaultValue=""
                  onChange={(e) => {
                    const item = themeMediaItems.find(
                      (entry) => entry.url === e.target.value,
                    );
                    if (item) chooseThemeMedia(item);
                  }}
                >
                  <option value="">
                    {themeMediaItems.length
                      ? "Select from src/theme/media"
                      : "No media found in theme folder"}
                  </option>
                  {themeMediaItems.map((item) => (
                    <option key={item.url} value={item.url}>
                      {item.name} · {item.type}
                    </option>
                  ))}
                </select>
                {!themeMediaItems.length && (
                  <small className="theme-folder-hint">
                    Add JPG, PNG, WEBP, GIF, MP4 or WEBM files to{" "}
                    <code>src/theme/media</code> and restart Vite.
                  </small>
                )}
                <button
                  className="theme-upload-button"
                  onClick={() => backgroundInputRef.current?.click()}
                >
                  <Upload size={15} /> Upload custom media
                </button>
                {customStageBackgroundUrl && (
                  <button
                    onClick={() => {
                      useAppStore.getState().setCustomStageBackgroundUrl(null);
                      setShowBackgroundMenu(false);
                    }}
                  >
                    Clear stage background
                  </button>
                )}
              </div>
            )}
          </div>
          <button
            className="stage-icon"
            onClick={finishPerformance}
            title="Finish this singer's turn and show score"
            aria-label="Finish performance"
          >
            <Check size={18} />
          </button>
          <button
            className="stage-icon"
            onClick={toggleFullscreen}
            title="Fullscreen stage"
            aria-label="Fullscreen"
          >
            <Expand size={18} />
          </button>
        </div>
      </header>

      <section className="karaoke-content">
        <div className="karaoke-track-heading karaoke-singer-heading">
          {currentSong?.artwork && <img src={currentSong.artwork} alt="" />}
          <div className="karaoke-track-title">
            <span>NOW ON STAGE · {trackArtist}</span>
            <h1>{trackTitle}</h1>
            <p>{currentSong?.genre ?? "Karaoke performance"}</p>
          </div>
          <div className="singer-turns">
            <div className="singer-current">
              <span>
                <i /> CURRENTLY SINGING
              </span>
              <strong>{currentSinger || "Add a singer"}</strong>
            </div>
            <div className="singer-next">
              <span>UP NEXT</span>
              <strong>{nextName}</strong>
            </div>
          </div>
        </div>

        {mic.status === "error" && mic.error && (
          <div className="mic-permission-notice">
            {mic.error} You can keep singing without scoring.
          </div>
        )}
        {turnNotice && <div className="mic-permission-notice">{turnNotice}</div>}

        <section
          id="karaoke-stage"
          aria-label="Karaoke stage"
          className={`karaoke-stage stage-bg-${stageBackgroundChoice} ${
            hasVideo && showVideo ? `video-stage video-layout-${videoLayout}` : ""
          }`}
          style={
            customStageBackgroundUrl && customStageBackgroundType === "image"
              ? {
                  backgroundImage: `linear-gradient(#08071055,#08071077),url("${customStageBackgroundUrl}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
              : undefined
          }
        >
          {customStageBackgroundUrl && customStageBackgroundType === "video" && (
            <video
              className="stage-bg-video"
              src={customStageBackgroundUrl}
              autoPlay
              muted
              loop
              playsInline
            />
          )}
          {hasVideo && (
            <div
              className={`karaoke-video-pane ${showVideo ? "" : "video-pane-hidden"}`}
            >
              {youtubeVideoId && (
                <iframe
                  ref={youtubeStageRef}
                  className="stage-video"
                  src={`https://www.youtube-nocookie.com/embed/${youtubeVideoId}?autoplay=0&controls=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin=${encodeURIComponent(
                    window.location.origin,
                  )}`}
                  title="YouTube karaoke video"
                  onLoad={() =>
                    youtubeStageRef.current?.contentWindow?.postMessage(
                      JSON.stringify({ event: "listening", id: "vybe-karaoke" }),
                      "https://www.youtube-nocookie.com",
                    )
                  }
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              )}
              {isDirectVideo && (
                <video
                  className="stage-video"
                  src={audioUrl ?? undefined}
                  controls
                  playsInline
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                  onPlay={(e) => {
                    if (countdownRef.current !== null) {
                      e.currentTarget.pause();
                      return;
                    }
                    setPlaying(true);
                    setIsPlaying(true);
                  }}
                  onPause={() => {
                    setPlaying(false);
                    setIsPlaying(false);
                  }}
                  onEnded={finishPerformance}
                />
              )}
            </div>
          )}
          {(!hasVideo || !showVideo) && <div className="stage-orb stage-orb-one" />}
          <div
            className={`karaoke-lyrics-pane ${
              hasVideo && showVideo ? "lyrics-pane-video-mode" : ""
            } ${countdown !== null ? "lyrics-countdown-hidden" : ""}`}
          >
            {(!hasVideo || !showVideo) && (
              <>
                <div className="stage-orb stage-orb-two" />
                <div className="stage-top-label">
                  <span>
                    <i />
                    {playing ? "SING IT OUT" : "YOUR MOMENT STARTS HERE"}
                  </span>
                  <span>VYBE SESSION</span>
                </div>
              </>
            )}
            <div className={`lyrics-window lyrics-style-${lyricsStyle}`}>
              {lyrics.length ? (
                <>
                  <div className="lyric-line lyric-previous">
                    {lyrics[activeIndex - 1]?.text ?? ""}
                  </div>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${activeIndex}-${lyrics[activeIndex]?.text}`}
                      className="lyric-current"
                      style={{ fontSize: `${2.8 * fontScale}rem` }}
                      initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
                      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                      exit={{ opacity: 0, y: -18, filter: "blur(6px)" }}
                      transition={{ duration: 0.35 }}
                    >
                      {lyricsStyle === "word" || lyricsStyle === "karaoke"
                        ? lyrics[activeIndex]?.text.split(" ").map((word, index) => (
                            <span
                              key={index}
                              className={`word-highlight ${
                                lyricsStyle === "karaoke" ? "karaoke-sweep-word" : ""
                              }`}
                            >
                              {word}{" "}
                            </span>
                          ))
                        : lyrics[activeIndex]?.text}
                    </motion.div>
                  </AnimatePresence>
                  <div className="lyric-line lyric-next">
                    {lyrics[activeIndex + 1]?.text ?? ""}
                  </div>
                  <div className="lyric-line lyric-next-two">
                    {lyrics[activeIndex + 2]?.text ?? ""}
                  </div>
                </>
              ) : (
                <div className="lyrics-empty">
                  <Captions size={27} />
                  <strong>Your lyrics will appear here</strong>
                  <span>
                    Upload a .txt or timed .lrc file, or add lyrics in Song Library.
                  </span>
                  <button onClick={() => lyricsInputRef.current?.click()}>
                    Add lyrics
                  </button>
                </div>
              )}
            </div>
            {(!hasVideo || !showVideo || customStageBackgroundUrl) && (
              <div className="stage-bottom-label">
                <span>♪ &nbsp; FEEL THE MUSIC</span>
                <span>
                  {lyrics.length
                    ? `${activeIndex + 1} / ${lyrics.length} LINES`
                    : "LYRICS OPTIONAL"}
                </span>
              </div>
            )}
          </div>
          <ScoreHud
            enabled={currentTurnScoreEnabled}
            arming={arming}
            timed={timedLyrics}
            live={live}
            micStatus={mic.status}
          />
          {countdown !== null && (
            <div className="stage-countdown">
              <span>{countdown === 0 ? "SING!" : countdown}</span>
            </div>
          )}
        </section>

        {!audioUrl && !youtubeVideoId && currentSong && (
          <div className="catalogue-audio-note">
            <span>♪</span>
            <div>
              <strong>{currentSong.title} is on stage</strong>
              <small>
                No playable source is connected yet. Add a YouTube video or audio
                preview in Song Library.
              </small>
            </div>
          </div>
        )}

        {(audioUrl || youtubeVideoId) && (
          <div className="karaoke-transport">
            <div className="transport-time">
              <span>{formatTime(currentTime)}</span>
              <span>
                {duration ? formatTime(duration) : (currentSong?.duration ?? "--:--")}
              </span>
            </div>
            <input
              className="karaoke-progress"
              type="range"
              min={0}
              max={duration || 100}
              step=".1"
              value={Math.min(currentTime, duration || 100)}
              onChange={(event) => seek(Number(event.target.value))}
              aria-label="Seek song or video"
              style={
                {
                  "--progress": `${duration ? (currentTime / duration) * 100 : 0}%`,
                } as React.CSSProperties
              }
            />
            <div className="transport-controls">
              <button
                className="transport-secondary"
                onClick={() => seek(0)}
                aria-label="Restart"
                title="Restart"
              >
                <RotateCcw size={19} />
              </button>
              <button
                className="transport-play"
                onClick={togglePlay}
                aria-label={playing ? "Pause" : "Play"}
              >
                {playing ? (
                  <Pause size={22} fill="currentColor" />
                ) : (
                  <Play size={22} fill="currentColor" />
                )}
              </button>
              <div className="transport-volume">
                <button
                  className="transport-secondary"
                  onClick={() => {
                    const next = volume > 0 ? 0 : 0.85;
                    setVolume(next);
                    if (audioRef.current) audioRef.current.volume = next;
                    if (isDirectVideo) {
                      const v = document.querySelector<HTMLVideoElement>(
                        ".karaoke-stage video.stage-video",
                      );
                      if (v) v.volume = next;
                    }
                    if (youtubeVideoId)
                      youtubeStageRef.current?.contentWindow?.postMessage(
                        JSON.stringify({
                          event: "command",
                          func: "setVolume",
                          args: [Math.round(next * 100)],
                        }),
                        "https://www.youtube-nocookie.com",
                      );
                  }}
                  aria-label="Mute or unmute"
                >
                  {volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={volume}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setVolume(next);
                    if (audioRef.current) audioRef.current.volume = next;
                    if (isDirectVideo) {
                      const v = document.querySelector<HTMLVideoElement>(
                        ".karaoke-stage video.stage-video",
                      );
                      if (v) v.volume = next;
                    }
                    if (youtubeVideoId)
                      youtubeStageRef.current?.contentWindow?.postMessage(
                        JSON.stringify({
                          event: "command",
                          func: "setVolume",
                          args: [Math.round(next * 100)],
                        }),
                        "https://www.youtube-nocookie.com",
                      );
                  }}
                  aria-label="Volume"
                />
              </div>
              <button
                className="transport-secondary"
                onClick={() =>
                  setFontScale((value) =>
                    Math.max(0.75, Number((value - 0.1).toFixed(1))),
                  )
                }
                aria-label="Smaller lyrics"
              >
                −
              </button>
              <button
                className="transport-secondary"
                onClick={() =>
                  setFontScale((value) =>
                    Math.min(1.4, Number((value + 0.1).toFixed(1))),
                  )
                }
                aria-label="Larger lyrics"
              >
                ＋
              </button>
            </div>
          </div>
        )}

        {showLyricsEditor && (
          <section className="lyrics-editor karaoke-compact-editor">
            <div>
              <strong>Lyrics & presentation</strong>
              <p>
                Timed .lrc files are supported, including metadata and multiple
                timestamps per line. Plain text is shown line by line.
              </p>
            </div>
            <div className="lyrics-style-inline">
              <label htmlFor="lyrics-style">Display style</label>
              <select
                id="lyrics-style"
                value={lyricsStyle}
                onChange={(event) =>
                  setLyricsStyle(event.target.value as "word" | "line" | "scroll")
                }
              >
                <option value="line">Line reveal</option>
                <option value="word">Word highlight</option>
                <option value="scroll">Smooth scrolling</option>
                <option value="karaoke">Karaoke word sweep</option>
                <option value="fade">Soft fade</option>
                <option value="stack">Three-line focus</option>
              </select>
            </div>
            <textarea
              value={lyricsText}
              onChange={(event) => setLyricsText(event.target.value)}
              placeholder={
                "[00:00] First lyric line\n[00:05] Second lyric line\n[00:10] Third lyric line"
              }
            />
            <small>
              Catalogue lyrics are saved in this browser. This prototype scores
              microphone activity only, not lyric accuracy or pitch.
            </small>
          </section>
        )}
      </section>

      <input
        ref={lyricsInputRef}
        hidden
        type="file"
        accept=".txt,.lrc,text/plain"
        onChange={(event) => loadLyrics(event.target.files?.[0])}
      />
      <input
        ref={backgroundInputRef}
        hidden
        type="file"
        accept="image/*,video/*,.gif"
        onChange={(event) => loadBackground(event.target.files?.[0])}
      />

      {isFullscreen && <div className="fullscreen-hint">Press Esc to leave stage mode</div>}

      <AnimatePresence>
        {(scoreboardOpen || queueOpen) && (
          <>
            <motion.button
              className="scoreboard-scrim"
              aria-label="Close party panel"
              onClick={() => {
                setScoreboardOpen(false);
                setQueueOpen(false);
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.aside
              className="scoreboard-drawer party-drawer"
              initial={{ x: 430 }}
              animate={{ x: 0 }}
              exit={{ x: 430 }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
            >
              <div className="drawer-heading">
                <div>
                  <span>VYBE PARTY MODE</span>
                  <h2>
                    {queueOpen ? (
                      <>
                        <ListMusic size={21} /> Song queue
                      </>
                    ) : (
                      <>
                        <Trophy size={21} /> Leaderboard
                      </>
                    )}
                  </h2>
                </div>
                <button
                  onClick={() => {
                    setQueueOpen(false);
                    setScoreboardOpen(false);
                  }}
                >
                  <X size={20} />
                </button>
              </div>

              {queueOpen ? (
                <>
                  <div className="party-queue-list">
                    {queue.length ? (
                      queue.map((item, index) => (
                        <div className="party-queue-item" key={item.id}>
                          <span className="queue-position">{index + 1}</span>
                          <div>
                            <strong>{item.title}</strong>
                            <small>
                              {item.playerName} · {item.artist}
                              {item.played ? " · Played" : " · Waiting"}
                            </small>
                            <small className="queue-source-label">
                              {item.sourceType === "youtube"
                                ? "YouTube video"
                                : item.sourceType === "upload"
                                  ? "Uploaded file (this tab)"
                                  : "Direct media link"}
                            </small>
                          </div>
                          <button
                            title="Remove request"
                            onClick={() =>
                              setQueue((list) =>
                                list.filter((entry) => entry.id !== item.id),
                              )
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                          <button
                            className="queue-play-button"
                            title="Start this song now"
                            onClick={() => startQueuedRequest(item)}
                          >
                            <Play size={15} fill="currentColor" />
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="empty-players">
                        <ListMusic size={27} />
                        <strong>No songs queued</strong>
                        <span>Choose songs from the list below to build your queue.</span>
                      </div>
                    )}
                  </div>
                  <div className="queue-request-form">
                    <h3>
                      <ListMusic size={16} /> Pick songs for the queue
                    </h3>
                    <input
                      value={playerName}
                      onChange={(event) => {
                        const value = event.target.value;
                        setPlayerName(value);
                        if (value.trim())
                          setQueue((items) =>
                            items.map((item) =>
                              selectedQueueSongs.includes(item.id)
                                ? { ...item, playerName: value.trim() }
                                : item,
                            ),
                          );
                      }}
                      placeholder="Singer name (optional)"
                      aria-label="Singer name"
                    />
                    <div className="queue-song-picker">
                      {personalSongs.map((song) => {
                        const id = `personal:${song.id}`;
                        return (
                          <label key={id} className="queue-song-option">
                            <input
                              type="checkbox"
                              checked={
                                selectedQueueSongs.includes(id) ||
                                queue.some((item) => item.id === id)
                              }
                              onChange={(event) => {
                                void toggleQueueSong(id, event.target.checked);
                              }}
                            />
                            <span>
                              <strong>{song.title}</strong>
                              <small>{song.artist} · Song Library</small>
                            </span>
                          </label>
                        );
                      })}
                      {catalogueSongs.map((song) => (
                        <label key={song.id} className="queue-song-option">
                          <input
                            type="checkbox"
                            checked={
                              selectedQueueSongs.includes(song.id) ||
                              queue.some((item) => item.id === song.id)
                            }
                            onChange={(event) => {
                              void toggleQueueSong(song.id, event.target.checked);
                            }}
                          />
                          <span>
                            <strong>{song.title}</strong>
                            <small>{song.artist} · VYBE catalogue</small>
                          </span>
                        </label>
                      ))}
                    </div>
                    {requestError && <small className="mic-error">{requestError}</small>}
                    <small>
                      Tick as many existing songs as you want. They are added
                      immediately and remain in the queue after playing so you can
                      replay them.
                    </small>
                  </div>
                  <button
                    className="queue-switch-button"
                    onClick={() => setQueueOpen(false)}
                  >
                    View leaderboard
                  </button>
                </>
              ) : (
                <>
                  <div className="add-player-row">
                    <input
                      value={playerName}
                      onChange={(event) => setPlayerName(event.target.value)}
                      onKeyDown={(event) => event.key === "Enter" && addPlayer()}
                      placeholder="Add a player's name"
                    />
                    <button onClick={addPlayer}>
                      <Plus size={17} /> Add
                    </button>
                  </div>
                  <div className="leaderboard-list">
                    {sortedPlayers.length ? (
                      sortedPlayers.map((player, index) => (
                        <div
                          className={`leaderboard-player ${
                            currentSinger === player.name ? "up-next" : ""
                          }`}
                          key={player.id}
                        >
                          <span className="leader-rank">
                            {index === 0
                              ? "🥇"
                              : index === 1
                                ? "🥈"
                                : index === 2
                                  ? "🥉"
                                  : `#${index + 1}`}
                          </span>
                          <div className="leader-name">
                            <strong>{player.name}</strong>
                            <small>
                              {currentSinger === player.name
                                ? "Currently singing"
                                : player.scores.length
                                  ? `${player.scores.length} performance${
                                      player.scores.length === 1 ? "" : "s"
                                    }`
                                  : "Waiting to sing"}
                            </small>
                          </div>
                          <strong className="leader-score">
                            {player.scores.length
                              ? `${Math.round(
                                  player.scores.reduce((a, b) => a + b, 0) /
                                    player.scores.length,
                                )}%`
                              : "—"}
                          </strong>
                        </div>
                      ))
                    ) : (
                      <div className="empty-players">
                        <Users size={28} />
                        <strong>No players yet</strong>
                        <span>Add names or open the queue to add songs for each player.</span>
                      </div>
                    )}
                  </div>
                  <div className="queue-next-card">
                    <span>
                      {" "}
                      <SkipForward size={15} /> UP NEXT
                    </span>
                    <strong>{nextName}</strong>
                    <small>
                      {nextQueued
                        ? nextQueued.title
                        : "All queued songs have been played."}
                    </small>
                    <button
                      disabled={!nextQueued}
                      onClick={() => {
                        setScoreboardOpen(false);
                        startNext();
                      }}
                    >
                      <Play size={16} fill="currentColor" /> Continue to countdown
                    </button>
                  </div>
                  <button
                    className="queue-switch-button"
                    onClick={() => setQueueOpen(true)}
                  >
                    Open song queue ({queue.length})
                  </button>
                  <button
                    className="clear-session"
                    onClick={() => {
                      setPlayers([]);
                      setQueue([]);
                      setCurrentSinger("");
                      localStorage.removeItem(SESSION_KEY);
                      localStorage.removeItem(QUEUE_KEY);
                    }}
                  >
                    Clear party session
                  </button>
                </>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showResults && result && (
          <motion.div
            className="results-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className={`results-card ${result.mode !== "none" ? "has-breakdown" : ""}`}
              initial={{ y: 35, scale: 0.94 }}
              animate={{ y: 0, scale: 1 }}
            >
              <button className="results-close" onClick={() => setShowResults(false)}>
                <X size={19} />
              </button>
              <div className="results-confetti">
                <Sparkles size={30} />
              </div>
              <span className="results-eyebrow">PERFORMANCE COMPLETE</span>
              <h2>{result.name}</h2>
              <div className="results-score">{result.mode === "none" ? "—" : `${resultDisplay}%`}</div>
              <h3>{resultMessage}</h3>
              {result.mode !== "none" && (
                <>
                  <div className="results-meter">
                    <span style={{ width: `${result.score}%` }} />
                  </div>
                  <div className="results-reaction">
                    {result.score >= 90
                      ? "👏 👏 🎉 🥳 🎊"
                      : result.score >= 70
                        ? "👏 👏 🎶"
                        : result.score >= 50
                          ? "👏 🙂"
                          : "😬 Keep practising!"}
                  </div>
                </>
              )}
              <ResultsBreakdown mode={result.mode} detail={result.detail} />
              <div className="results-buttons">
                <button
                  className="results-secondary"
                  onClick={() => {
                    setShowResults(false);
                    setScoreboardOpen(true);
                  }}
                >
                  View leaderboard
                </button>
                <button className="results-primary" onClick={nextSinger}>
                  <SkipForward size={16} /> Next singer
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}