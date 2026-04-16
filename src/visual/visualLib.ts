import type { WatchRecord } from '@/types';

export function getDetailForRecord(r: WatchRecord): string {
  const epText = r.raw_meta?.ep_text;
  const epRaw = r.raw_meta?.ep;
  const totalRaw = r.total_episodes ?? r.total_ep ?? null;
  const totalValid = typeof totalRaw === 'number' && totalRaw >= 2 && totalRaw <= 2000;
  const prog = r.progress_percent ?? r.raw_meta?.progress ?? null;
  let detail = '-';
  if (typeof epText === 'string' && epText.trim()) {
    detail = epText.trim();
  } else if (typeof epRaw === 'string' && epRaw.trim()) {
    const m = epRaw.match(/第?\s*(\d+)\s*集/);
    if (m) detail = '第' + parseInt(m[1], 10) + '集' + (totalValid ? ' / 全' + totalRaw + '集' : '');
    else detail = epRaw.trim();
  } else if (typeof epRaw === 'number' && isFinite(epRaw)) {
    detail = '第' + epRaw + '集' + (totalValid ? ' / 全' + totalRaw + '集' : '');
  }
  if (detail === '-' && prog != null) {
    const p = Math.round(parseFloat(String(prog)));
    detail = isFinite(p) ? p + '%' : String(prog);
  }
  return detail;
}

export interface LibraryFilter {
  platform: string;
  sort: string;
  minProgress: number | null;
  keyword: string;
  ratingFilter: string;
  minUserRating: number | null;
  favoriteFilter: string;
  matchFilter: string;
}

export function applyLibraryFilter(records: WatchRecord[], filter: LibraryFilter): WatchRecord[] {
  let list = records.slice();
  const kw = (filter.keyword || '').trim().toLowerCase();
  if (kw) {
    list = list.filter((r) => {
      const parts: string[] = [];
      if (r.title) parts.push(String(r.title));
      if (r.url) parts.push(String(r.url));
      const m = r.tmdb_meta;
      if (m) {
        if ((m as any).title) parts.push(String((m as any).title));
        if (m.overview) parts.push(String(m.overview));
        if (m.director) parts.push(String(m.director));
        if (Array.isArray(m.genres)) parts.push(m.genres.join(' '));
        if (Array.isArray(m.cast)) parts.push(m.cast.join(' '));
        if (m.year != null) parts.push(String(m.year));
      }
      return parts.join(' ').toLowerCase().includes(kw);
    });
  }
  if (filter.platform && filter.platform !== 'all')
    list = list.filter((r) => r.platform === filter.platform);
  if (filter.minProgress != null && !isNaN(filter.minProgress))
    list = list.filter((r) => {
      const p = r.progress_percent ?? r.raw_meta?.progress;
      return p != null && !isNaN(parseFloat(String(p))) && parseFloat(String(p)) >= filter.minProgress!;
    });
  if (filter.ratingFilter === 'rated')
    list = list.filter((r) => {
      const n = Number(r.user_rating);
      return r.user_rating != null && !isNaN(n) && n >= 1 && n <= 10;
    });
  if (filter.ratingFilter === 'unrated')
    list = list.filter((r) => {
      const n = Number(r.user_rating);
      return r.user_rating == null || isNaN(n) || n < 1;
    });
  if (filter.minUserRating != null && !isNaN(filter.minUserRating)) {
    const min = filter.minUserRating;
    list = list.filter((r) => r.user_rating != null && Number(r.user_rating) >= min);
  }
  if (filter.favoriteFilter === 'favorite') list = list.filter((r) => r.favorite === true);
  if (filter.matchFilter === 'matched') list = list.filter((r) => r.tmdb_id && r.tmdb_id !== 'llm');
  if (filter.matchFilter === 'unmatched') list = list.filter((r) => !r.tmdb_id || r.tmdb_id === 'llm');
  const dir = filter.sort === 'asc' ? 1 : -1;
  list.sort((a, b) => {
    const ta = a.watch_start ? new Date(a.watch_start).getTime() : 0;
    const tb = b.watch_start ? new Date(b.watch_start).getTime() : 0;
    return (ta - tb) * dir;
  });
  return list;
}

export function toCSV(records: WatchRecord[]): string {
  const headers = ['id', 'title', 'url', 'watch_start', 'progress', 'overview', 'genres', 'cast', 'director', 'year', 'vote_average', 'user_rating', 'user_review', 'favorite'];
  const lines = [headers.join(',')];
  records.forEach((r) => {
    const m = r.tmdb_meta || {};
    const overview = (m.overview || '').replace(/"/g, '""').replace(/\n/g, ' ');
    const genres = Array.isArray(m.genres) ? m.genres.join('、') : '';
    const cast = Array.isArray(m.cast) ? m.cast.join('、') : '';
    const vals = [
      r.id,
      '"' + (r.title || '').replace(/"/g, '""') + '"',
      '"' + (r.url || '').replace(/"/g, '""') + '"',
      r.watch_start || '',
      r.progress_percent ?? r.raw_meta?.progress ?? '',
      '"' + overview + '"',
      '"' + genres.replace(/"/g, '""') + '"',
      '"' + cast.replace(/"/g, '""') + '"',
      '"' + (m.director || '').replace(/"/g, '""') + '"',
      m.year || '',
      m.vote_average != null ? String(m.vote_average) : '',
      r.user_rating != null ? String(r.user_rating) : '',
      '"' + (r.user_review || '').replace(/"/g, '""') + '"',
      r.favorite ? '1' : '0',
    ];
    lines.push(vals.join(','));
  });
  return lines.join('\n');
}
