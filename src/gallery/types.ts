export interface Movie {
  id: string;
  title: string;
  poster: string;
  watchUrl: string;
  watchStart: string;
  platform: string;
  progress: number;
  myRating: number;
  tmdbRating: number;
  favorite: boolean;
  matchStatus: 'matched' | 'unmatched';
  year: string;
  duration: number;
  genre: string;
  director: string;
  actors: string[];
  synopsis: string;
  myReview: string;
}

