import type { WatchRecord } from '@/types';
import type { Movie } from '@/gallery/types';

export type RecommendItem = {
  title: string;
  year?: string;
  reason?: string;
  poster_url?: string;
};

type RecommendationPreferences = {
  nonce: number;
  genres: string[];
  actors: string[];
  directors: string[];
  userRated: { title: string; year: string; user_rating: number }[];
  userFavorites: { title: string; year: string }[];
  watchedTitles: { title: string; year: string }[];
};

function toYearString(value: unknown): string {
  return value == null ? '' : String(value);
}

export function buildRecommendationPreferencesFromRecords(
  records: WatchRecord[],
  topGenres: string[]
): RecommendationPreferences {
  return {
    nonce: Date.now(),
    genres: topGenres.slice(0, 8),
    actors: [],
    directors: [],
    userRated: records
      .filter((r) => typeof r.user_rating === 'number' && !Number.isNaN(r.user_rating))
      .slice(0, 30)
      .map((r) => ({
        title: r.title || '',
        year: toYearString(r.tmdb_meta?.year),
        user_rating: Number(r.user_rating),
      })),
    userFavorites: records
      .filter((r) => r.favorite)
      .slice(0, 30)
      .map((r) => ({
        title: r.title || '',
        year: toYearString(r.tmdb_meta?.year),
      })),
    watchedTitles: records
      .filter((r) => (r.title || '').trim())
      .slice(0, 150)
      .map((r) => ({
        title: (r.title || '').trim(),
        year: toYearString(r.tmdb_meta?.year),
      })),
  };
}

export function buildRecommendationPreferencesFromMovies(
  movies: Movie[],
  topGenres: string[]
): RecommendationPreferences {
  return {
    nonce: Date.now(),
    genres: topGenres.slice(0, 8),
    actors: [],
    directors: [],
    userRated: movies
      .filter((m) => typeof m.myRating === 'number' && !Number.isNaN(m.myRating))
      .slice(0, 30)
      .map((m) => ({
        title: m.title || '',
        year: toYearString(m.year),
        user_rating: Number(m.myRating),
      })),
    userFavorites: movies
      .filter((m) => m.favorite)
      .slice(0, 30)
      .map((m) => ({
        title: m.title || '',
        year: toYearString(m.year),
      })),
    watchedTitles: movies
      .filter((m) => (m.title || '').trim())
      .slice(0, 150)
      .map((m) => ({
        title: (m.title || '').trim(),
        year: toYearString(m.year),
      })),
  };
}

export function fetchRecommendations(
  preferences: RecommendationPreferences
): Promise<{ ok: true; list: RecommendItem[] } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      resolve({ ok: false, error: '扩展环境不可用' });
      return;
    }
    chrome.runtime.sendMessage(
      { type: 'GET_RECOMMENDATIONS', preferences },
      (res: { ok?: boolean; list?: RecommendItem[]; error?: string }) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message || '推荐请求失败' });
          return;
        }
        if (res?.ok && Array.isArray(res.list) && res.list.length) {
          resolve({ ok: true, list: res.list });
          return;
        }
        resolve({ ok: false, error: res?.error || '暂无推荐，请先配置大模型 API Key 并完成部分元数据匹配' });
      }
    );
  });
}

export async function enrichRecommendationPosters(list: RecommendItem[]): Promise<RecommendItem[]> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage || !Array.isArray(list) || list.length === 0) {
    return list;
  }

  const posterTasks = list.map(
    (item) =>
      new Promise<RecommendItem>((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'GET_POSTER_FOR_TITLE', title: item.title, year: item.year },
          (res: { ok?: boolean; poster_url?: string }) => {
            if (chrome.runtime.lastError || !res?.ok || !res.poster_url) {
              resolve(item);
              return;
            }
            resolve({ ...item, poster_url: res.poster_url });
          }
        );
      })
  );

  return Promise.all(posterTasks);
}
