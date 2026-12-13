import type { Genre, Song } from "../types/music";

export const genres: Genre[] = [
  { name: "House", description: "Deep grooves. Long nights.", colour: "#9254de", songCount: 128 },
  { name: "Amapiano", description: "The sound of the moment.", colour: "#e58a45", songCount: 96 },
  { name: "R&B", description: "Slow jams and soul.", colour: "#bd477e", songCount: 84 },
  { name: "Hip-Hop", description: "Bars, beats and classics.", colour: "#c49b45", songCount: 112 },
  { name: "Pop", description: "Every chorus you know.", colour: "#db5c9e", songCount: 143 },
  { name: "Afrobeats", description: "Rhythm without borders.", colour: "#299b70", songCount: 76 },
  { name: "Gospel", description: "Songs that lift you up.", colour: "#4d83c6", songCount: 62 },
  { name: "Rock", description: "Turn it all the way up.", colour: "#bd514c", songCount: 58 },
  { name: "Jazz", description: "A little room to improvise.", colour: "#9276c8", songCount: 41 },
  { name: "Dance / Electronic", description: "Made for the dancefloor.", colour: "#319eae", songCount: 73 },
  { name: "Maskandi", description: "Stories rooted in sound.", colour: "#a87945", songCount: 34 },
  { name: "Acoustic / Singer-Songwriter", description: "Just you and the song.", colour: "#77966d", songCount: 49 },
];

export const songs: Song[] = [
  { id: "s1", title: "Imithandazo", artist: "Kabza De Small", genre: "Amapiano", subGenre: "Soulful Piano", duration: "5:42", artwork: "https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=600&q=85", isFeatured: true },
  { id: "s2", title: "Soweto", artist: "Victony", genre: "Afrobeats", subGenre: "Afro-Pop", duration: "3:18", artwork: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=600&q=85" },
  { id: "s3", title: "Essence", artist: "Wizkid ft. Tems", genre: "Afrobeats", subGenre: "Afro-Fusion", duration: "4:09", artwork: "https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=600&q=85", isNew: true },
  { id: "s4", title: "Damage", artist: "H.E.R.", genre: "R&B", subGenre: "Contemporary R&B", duration: "3:43", artwork: "https://images.unsplash.com/photo-1524368535928-5b5e00ddc76b?w=600&q=85" },
  { id: "s5", title: "Uthando", artist: "Zee Nxumalo", genre: "Amapiano", subGenre: "Private School", duration: "4:02", artwork: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=600&q=85", isNew: true },
  { id: "s6", title: "Blinding Lights", artist: "The Weeknd", genre: "Pop", subGenre: "Synth-Pop", duration: "3:20", artwork: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&q=85" },
  { id: "s7", title: "Adorn", artist: "Miguel", genre: "R&B", subGenre: "Alternative R&B", duration: "3:13", artwork: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=600&q=85" },
  { id: "s8", title: "Nkulunkulu", artist: "Spirit Of Praise", genre: "Gospel", subGenre: "Praise & Worship", duration: "6:12", artwork: "https://images.unsplash.com/photo-1501612780327-45045538702b?w=600&q=85" },
];

export const subGenres: Record<string, string[]> = {
  House: ["RSA House", "Deep House", "Afro House", "Tech House", "Progressive House", "Soulful House"],
  Amapiano: ["Soulful Piano", "Private School", "Sgija", "Techno Piano", "Bacardi"],
  "R&B": ["Contemporary R&B", "Neo-Soul", "Alternative R&B", "Quiet Storm"],
  "Hip-Hop": ["Boom Bap", "Trap", "Drill", "Kwaito", "SA Hip-Hop"],
  Pop: ["Dance Pop", "Afropop", "Synth-Pop", "Indie Pop"],
  Afrobeats: ["Afro-Fusion", "Afro-Pop", "Alté"],
  Gospel: ["Contemporary Gospel", "Traditional", "Praise & Worship"],
  Rock: ["Classic Rock", "Indie Rock", "Alternative Rock"],
  Jazz: ["Smooth Jazz", "Bebop", "Soul Jazz"],
  "Dance / Electronic": ["Gqom", "Dancehall", "Reggae", "EDM"],
  Maskandi: [],
  "Acoustic / Singer-Songwriter": [],
};
