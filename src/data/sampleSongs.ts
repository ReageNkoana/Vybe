export interface Song {
  id: number;
  title: string;
  url: string;
  lyrics?: Array<{ time: number; text: string }>;
}

export const sampleSongs: Song[] = [
  {
    id: 1,
    title: 'Bohemian Rhapsody',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    lyrics: [
      { time: 0, text: '🎤 Is this the real life?' },
      { time: 3, text: '🎵 Is this just fantasy?' },
      { time: 6, text: '✨ Caught in a landslide...' },
      { time: 9, text: '🌟 No escape from reality' },
      { time: 12, text: '🎸 Open your eyes' },
      { time: 15, text: 'Look up to the skies and see...' },
    ],
  },
  {
    id: 2,
    title: 'Happy Birthday',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    lyrics: [
      { time: 0, text: '🎂 Happy birthday to you!' },
      { time: 3, text: '🎉 Happy birthday to you!' },
      { time: 6, text: '🎈 Happy birthday dear friend!' },
      { time: 9, text: '🥳 Happy birthday to you!' },
    ],
  },
  {
    id: 3,
    title: 'Pop Song',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    lyrics: [
      { time: 0, text: '♪ Dance all night ♪' },
      { time: 3, text: '🎵 Feel the rhythm 🎵' },
      { time: 6, text: '⭐ Shine so bright ⭐' },
      { time: 9, text: "🌟 Tonight's the night! 🌟" },
    ],
  },
];