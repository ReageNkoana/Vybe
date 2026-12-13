import React from 'react';
import {
  Grid,
  Card,
  CardContent,
  CardActionArea,
  Typography,
  Box,
  Chip,
} from '@mui/material';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import { sampleSongs, type Song } from '../data/sampleSongs';

interface SongSelectorProps {
  onSelectSong: (song: Song) => void;
}

const SongSelector: React.FC<SongSelectorProps> = ({ onSelectSong }) => {
  return (
    <Box sx={{ mt: 4 }}>
      <Typography
        variant="h5"
        gutterBottom
        sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
      >
        <MusicNoteIcon /> Choose a Song
      </Typography>
      <Grid container spacing={3}>
        {sampleSongs.map((song) => (
          <Grid size={{ xs: 12, sm: 6, md: 4 }} key={song.id}>
            <Card
              sx={{
                height: '100%',
                transition: 'transform 0.3s, box-shadow 0.3s',
                '&:hover': {
                  transform: 'translateY(-8px)',
                  boxShadow: 6,
                },
              }}
            >
              <CardActionArea onClick={() => onSelectSong(song)}>
                <CardContent>
                  <Typography variant="h6" component="div" gutterBottom>
                    {song.title}
                  </Typography>
                  <Chip
                    label={`${song.lyrics?.length ?? 0} lines`}
                    size="small"
                    color="primary"
                    variant="outlined"
                  />
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mt: 2 }}
                  >
                    Click to start singing! 🎤
                  </Typography>
                </CardContent>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

export default SongSelector;