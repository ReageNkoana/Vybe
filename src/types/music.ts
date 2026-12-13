export interface Song {
  id: string;
  title: string;
  artist: string;
  genre: string;
  subGenre: string;
  duration: string;
  artwork: string;
  isFeatured?: boolean;
  isNew?: boolean;
}

export interface Genre {
  name: string;
  description: string;
  colour: string;
  songCount: number;
}

export type AppTheme = "dark" | "light";
