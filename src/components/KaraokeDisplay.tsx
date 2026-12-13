import React, { useEffect, useRef, useState } from 'react';
import { Box, Typography, Paper, IconButton } from '@mui/material';
import { motion, AnimatePresence } from 'framer-motion';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import ReplayIcon from '@mui/icons-material/Replay';

interface KaraokeDisplayProps {
  audioUrl: string;
  lyrics?: Array<{ time: number; text: string }>;
}

const KaraokeDisplay: React.FC<KaraokeDisplayProps> = ({ audioUrl, lyrics: providedLyrics }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  
  // Default lyrics if none provided
  const defaultLyrics = [
    { time: 0, text: "🎤 Ready to sing? 🎤" },
    { time: 2, text: "♪ Sing along with the music ♪" },
    { time: 5, text: "✨ You're doing great! ✨" },
    { time: 8, text: "🎵 Keep going! 🎵" },
    { time: 11, text: "🌟 Amazing performance! 🌟" },
  ];
  
  const lyrics = providedLyrics || defaultLyrics;
  const currentLyric = [...lyrics].reverse().find(l => currentTime >= l.time) || lyrics[0];

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.load();
      audioRef.current.play();
      setIsPlaying(true);
    }
  }, [audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const updateTime = () => setCurrentTime(audio.currentTime);
    audio.addEventListener('timeupdate', updateTime);
    audio.addEventListener('ended', () => setIsPlaying(false));
    
    return () => {
      audio.removeEventListener('timeupdate', updateTime);
      audio.removeEventListener('ended', () => setIsPlaying(false));
    };
  }, []);

  const togglePlayPause = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const restartSong = () => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  return (
    <Box sx={{ mt: 4 }}>
      <audio ref={audioRef} src={audioUrl} />
      
      <Paper 
        elevation={3}
        sx={{
          p: 4,
          minHeight: 250,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          borderRadius: 4,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={currentLyric.text}
            initial={{ opacity: 0, y: 30, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -30, scale: 0.9 }}
            transition={{ duration: 0.4, type: "spring", stiffness: 100 }}
          >
            <Typography 
              variant="h3" 
              align="center"
              sx={{
                color: 'white',
                textShadow: '2px 2px 4px rgba(0,0,0,0.3)',
                fontWeight: 'bold',
                fontSize: { xs: '1.5rem', sm: '2rem', md: '3rem' },
                animation: isPlaying ? 'pulse 1s infinite' : 'none',
                '@keyframes pulse': {
                  '0%': { transform: 'scale(1)', opacity: 1 },
                  '50%': { transform: 'scale(1.05)', opacity: 0.9 },
                  '100%': { transform: 'scale(1)', opacity: 1 },
                }
              }}
            >
              {currentLyric.text}
            </Typography>
          </motion.div>
        </AnimatePresence>
      </Paper>
      
      <Box sx={{ mt: 3, display: 'flex', justifyContent: 'center', gap: 2 }}>
        <IconButton 
          onClick={togglePlayPause}
          sx={{ 
            bgcolor: '#667eea', 
            color: 'white',
            '&:hover': { bgcolor: '#764ba2' }
          }}
        >
          {isPlaying ? <PauseIcon /> : <PlayArrowIcon />}
        </IconButton>
        <IconButton 
          onClick={restartSong}
          sx={{ 
            bgcolor: '#667eea', 
            color: 'white',
            '&:hover': { bgcolor: '#764ba2' }
          }}
        >
          <ReplayIcon />
        </IconButton>
      </Box>
      
      <Box sx={{ mt: 2, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          🎵 {currentTime.toFixed(1)} seconds 🎵
        </Typography>
      </Box>
    </Box>
  );
};

export default KaraokeDisplay;