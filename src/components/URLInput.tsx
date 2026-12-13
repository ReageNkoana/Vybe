import React, { useState } from 'react';
import { TextField, Button, Box, Tabs, Tab, Typography } from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import LibraryMusicIcon from '@mui/icons-material/LibraryMusic';
import SongSelector from './SongSelector';
import type { Song } from '../data/sampleSongs';

interface URLInputProps {
  onUrlSubmit: (url: string, lyrics?: Array<{ time: number; text: string }>) => void;
}

const URLInput: React.FC<URLInputProps> = ({ onUrlSubmit }) => {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [tabValue, setTabValue] = useState(0);

  const validateAndSubmit = () => {
    if (!url) {
      setError('Please enter a URL');
      return;
    }

    try {
      new URL(url);
      setError('');
      onUrlSubmit(url); // No lyrics for custom URL
    } catch {
      setError('Please enter a valid URL');
    }
  };

  const handleSongSelect = (song: Song) => {
    onUrlSubmit(song.url, song.lyrics);
  };

  return (
    <Box sx={{ maxWidth: 800, mx: 'auto', my: 4 }}>
      <Tabs
        value={tabValue}
        onChange={(_e, v) => setTabValue(v)}
        sx={{ mb: 3 }}
      >
        <Tab icon={<LibraryMusicIcon />} label="Sample Songs" />
        <Tab icon={<CloudUploadIcon />} label="Custom URL" />
      </Tabs>

      {tabValue === 0 && <SongSelector onSelectSong={handleSongSelect} />}

      {tabValue === 1 && (
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Enter any MP3 or audio URL to start karaoke
          </Typography>
          <TextField
            fullWidth
            label="Enter audio URL (MP3, etc.)"
            variant="outlined"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && validateAndSubmit()}
            error={!!error}
            helperText={error}
            sx={{ mb: 2 }}
          />
          <Button
            fullWidth
            variant="contained"
            size="large"
            startIcon={<CloudUploadIcon />}
            onClick={validateAndSubmit}
            sx={{
              background: 'linear-gradient(45deg, #FE6B8B 30%, #FF8E53 90%)',
              '&:hover': {
                background: 'linear-gradient(45deg, #FE6B8B 50%, #FF8E53 100%)',
              },
            }}
          >
            Load Karaoke Track
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default URLInput;