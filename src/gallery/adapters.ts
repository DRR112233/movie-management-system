import type { WatchRecord } from '@/types';
import type { Movie } from './types';

function clamp01to100(n: number) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

function toStr(v: unknown) {
  return typeof v === 'string' ? v : v == null ? '' : String(v);
}

export function recordToMovie(r: WatchRecord): Movie {
  const m = r.tmdb_meta || {};
  const poster = (m.poster_url || r.thumbnail_url || '').trim();
  const progressRaw =
    r.progress_percent != null
      ? Number(r.progress_percent)
      : r.raw_meta?.progress != null
        ? Number(r.raw_meta.progress)
        : 0;
  const tmdbRating = m.vote_average != null ? Number(m.vote_average) : 0;
  const myRating = r.user_rating != null ? Number(r.user_rating) : 0;

  return {
    id: r.id,
    title: (r.title || r.url || '').trim() || '未命名',
    poster,
    watchUrl: (r.url || '').trim(),
    watchStart: (r.watch_start || '').trim(),
    platform: (r.platform || '').trim() || '—',
    progress: clamp01to100(progressRaw),
    myRating: Number.isFinite(myRating) ? myRating : 0,
    tmdbRating: Number.isFinite(tmdbRating) ? tmdbRating : 0,
    favorite: r.favorite === true,
    matchStatus: r.tmdb_id != null && String(r.tmdb_id).trim() !== '' ? 'matched' : 'unmatched',
    year: toStr(m.year).trim(),
    duration: m.runtime != null && Number.isFinite(Number(m.runtime)) ? Number(m.runtime) : 0,
    genre: Array.isArray(m.genres) ? m.genres.filter(Boolean).join(' / ') : '',
    director: toStr(m.director).trim(),
    actors: Array.isArray(m.cast) ? m.cast.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : [],
    synopsis: toStr(m.overview).trim(),
    myReview: toStr(r.user_review).trim(),
  };
}

export function movieToFeedbackPatch(movie: Movie) {
  return {
    user_rating: movie.myRating > 0 ? movie.myRating : null,
    user_review: movie.myReview || '',
    favorite: movie.favorite === true,
  } as const;
}

export function movieToMetaPatch(movie: Movie): Partial<WatchRecord['tmdb_meta']> {
  const genres = movie.genre
    ? movie.genre
        .split(/[/｜|、,，]/g)
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  return {
    year: movie.year || undefined,
    runtime: movie.duration || undefined,
    genres: genres?.length ? genres : undefined,
    director: movie.director || undefined,
    cast: movie.actors?.length ? movie.actors : undefined,
    overview: movie.synopsis || undefined,
  };
}

