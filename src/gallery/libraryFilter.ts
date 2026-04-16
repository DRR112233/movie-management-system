import type { Movie } from './types';

export type GallerySort = '最近优先' | '最早优先';
export type GalleryMatch = '全部' | '已匹配' | '未匹配';

export function filterAndSortMovies(
  movies: Movie[],
  options: {
    keyword: string;
    platform: string;
    sort: GallerySort;
    match: GalleryMatch;
    favoriteOnly: boolean;
    ratedOnly: boolean;
    minProgress: number;
  }
): Movie[] {
  let next = movies.slice();
  const kw = options.keyword.trim().toLowerCase();

  if (kw) {
    next = next.filter((m) => {
      const parts = [m.title, m.director, m.genre, m.synopsis, ...(m.actors || [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return parts.includes(kw);
    });
  }

  if (options.platform !== '全部') next = next.filter((m) => m.platform === options.platform);
  if (options.match === '已匹配') next = next.filter((m) => m.matchStatus === 'matched');
  if (options.match === '未匹配') next = next.filter((m) => m.matchStatus === 'unmatched');
  if (options.favoriteOnly) next = next.filter((m) => m.favorite);
  if (options.ratedOnly) next = next.filter((m) => m.myRating > 0);
  if (options.minProgress > 0) next = next.filter((m) => (m.progress || 0) >= options.minProgress);

  const dir = options.sort === '最早优先' ? 1 : -1;
  next.sort((a, b) => {
    const ta = a.watchStart ? new Date(a.watchStart).getTime() : 0;
    const tb = b.watchStart ? new Date(b.watchStart).getTime() : 0;
    return (ta - tb) * dir;
  });

  return next;
}
