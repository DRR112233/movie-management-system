import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { platformDisplayName } from '@/lib/platformLabels';
import type { Movie } from './types';

type RecommendItem = { title: string; year?: string; reason?: string; poster_url?: string };

export default function GalleryStats({ movies }: { movies: Movie[] }) {
  const [recommendLoading, setRecommendLoading] = useState(false);
  const [recommendList, setRecommendList] = useState<RecommendItem[]>([]);

  const stats = useMemo(() => {
    const total = movies.length;
    const matched = movies.filter((m) => m.matchStatus === 'matched').length;
    const rated = movies.filter((m) => m.myRating > 0).length;
    const favorites = movies.filter((m) => m.favorite).length;
    const done = movies.filter((m) => m.progress >= 100).length;
    const avgProgress =
      total > 0 ? Math.round(movies.reduce((acc, m) => acc + (m.progress || 0), 0) / total) : 0;

    const ratedList = movies.filter((m) => m.myRating > 0);
    const avgMyRating =
      ratedList.length > 0
        ? (ratedList.reduce((acc, m) => acc + m.myRating, 0) / ratedList.length).toFixed(1)
        : '-';

    const tmdbList = movies.filter((m) => m.tmdbRating > 0);
    const avgTmdbRating =
      tmdbList.length > 0
        ? (tmdbList.reduce((acc, m) => acc + m.tmdbRating, 0) / tmdbList.length).toFixed(1)
        : '-';

    const platformMap = new Map<string, number>();
    const genreMap = new Map<string, number>();
    const yearMap = new Map<string, number>();

    for (const m of movies) {
      const p = m.platform || '未知平台';
      platformMap.set(p, (platformMap.get(p) || 0) + 1);

      const year = (m.year || '').trim();
      if (year) yearMap.set(year, (yearMap.get(year) || 0) + 1);

      const parts = (m.genre || '')
        .split(/[/｜|、,，]/g)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const g of parts) {
        genreMap.set(g, (genreMap.get(g) || 0) + 1);
      }
    }

    const platforms = Array.from(platformMap.entries()).sort((a, b) => b[1] - a[1]);
    const genres = Array.from(genreMap.entries()).sort((a, b) => b[1] - a[1]);
    const years = Array.from(yearMap.entries()).sort((a, b) => Number(b[0]) - Number(a[0]));

    return {
      total,
      matched,
      unmatched: Math.max(0, total - matched),
      rated,
      favorites,
      done,
      avgProgress,
      avgMyRating,
      avgTmdbRating,
      platforms,
      topGenres: genres.slice(0, 6),
      years: years.slice(0, 8),
      genreSeries: genres.slice(0, 8).map(([name, value]) => ({ name, value })),
      yearSeries: years
        .slice(0, 12)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => Number(a.name) - Number(b.name)),
      /** 与 StatsView 的 genreList 前 8 项一致，供 GET_RECOMMENDATIONS */
      genreListKeys: genres.slice(0, 8).map(([key]) => key),
    };
  }, [movies]);

  const topPlatformCount = stats.platforms[0]?.[1] || 0;
  const topGenreCount = stats.genreSeries[0]?.value || 0;
  const topYearCount = Math.max(0, ...stats.yearSeries.map((x) => x.value));
  const dynamicLine = useMemo(() => {
    if (stats.total === 0) return '“这里还空着。去任意视频站看一部，Gallery 会自动为你点亮第一盏灯。”';
    const topPlatform = stats.platforms[0]?.[0] || '';
    const topGenre = stats.topGenres[0]?.[0] || '';
    const parts: string[] = [];
    if (topPlatform) parts.push(`你最常出没在「${platformDisplayName(topPlatform)}」`);
    if (topGenre) parts.push(`偏爱「${topGenre}」的气质`);
    parts.push(`平均进度 ${stats.avgProgress}%`);
    if (stats.done > 0) parts.push(`已看完 ${stats.done} 部`);
    if (stats.favorites > 0) parts.push(`收藏 ${stats.favorites} 部`);
    if (stats.rated > 0) parts.push(`评分 ${stats.rated} 部`);
    return `“${parts.join('，')}。”`;
  }, [stats.total, stats.platforms, stats.topGenres, stats.avgProgress, stats.done, stats.favorites, stats.rated]);

  /** 与 visual/StatsView 智能推荐同一套：GET_RECOMMENDATIONS + GET_POSTER_FOR_TITLE */
  function handleRecommend() {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    setRecommendLoading(true);
    setRecommendList([]);
    const prefs = {
      nonce: Date.now(),
      genres: stats.genreListKeys.slice(0, 8),
      actors: [] as string[],
      directors: [] as string[],
      userRated: movies
        .filter((m) => typeof m.myRating === 'number' && !Number.isNaN(m.myRating))
        .slice(0, 30)
        .map((m) => ({
          title: m.title || '',
          year: m.year ? String(m.year) : '',
          user_rating: Number(m.myRating),
        })),
      userFavorites: movies
        .filter((m) => m.favorite)
        .slice(0, 30)
        .map((m) => ({
          title: m.title || '',
          year: m.year ? String(m.year) : '',
        })),
      watchedTitles: movies
        .filter((m) => (m.title || '').trim())
        .slice(0, 150)
        .map((m) => ({
          title: (m.title || '').trim(),
          year: m.year ? String(m.year) : '',
        })),
    };
    chrome.runtime.sendMessage(
      { type: 'GET_RECOMMENDATIONS', preferences: prefs },
      (res: { ok?: boolean; list?: { title: string; year?: string; reason?: string }[]; error?: string }) => {
        setRecommendLoading(false);
        if (res?.ok && Array.isArray(res.list) && res.list.length) {
          setRecommendList(res.list);
          res.list.forEach((item, i) => {
            chrome.runtime.sendMessage(
              { type: 'GET_POSTER_FOR_TITLE', title: item.title, year: item.year },
              (r: { ok?: boolean; poster_url?: string }) => {
                if (r?.ok && r.poster_url)
                  setRecommendList((prev) => {
                    const next = [...prev];
                    if (next[i]) next[i] = { ...next[i], poster_url: r.poster_url };
                    return next;
                  });
              }
            );
          });
        } else {
          setRecommendList([
            { title: res?.error || '暂无推荐，请先配置大模型 API Key 并完成部分元数据匹配' },
          ]);
        }
      }
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="p-8 md:p-16 max-w-[1400px] mx-auto"
    >
      <div className="mb-20 text-center">
        <p className="text-2xl font-serif italic text-gray-400">{dynamicLine}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-12">
        <div className="bg-white p-10 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
          <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-8">总览</h4>
          <div className="flex items-end gap-4 mb-3">
            <span className="text-7xl font-light tracking-tighter">{stats.total}</span>
            <span className="text-gray-400 mb-2">总记录数</span>
          </div>
          <div className="text-sm text-gray-500">
            {stats.matched} 条已匹配元数据 · 未匹配 {stats.unmatched} 条
          </div>
        </div>

        <div className="bg-white p-10 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
          <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-8">收藏与评分</h4>
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <span className="text-gray-600 text-lg">已评分</span>
              <span className="font-mono text-2xl">{stats.rated}</span>
            </div>
            <div className="h-px w-full bg-gray-100" />
            <div className="flex justify-between items-center">
              <span className="text-gray-600 text-lg">收藏</span>
              <span className="font-mono text-2xl text-red-500">{stats.favorites}</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-10 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
          <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-8">观看进度</h4>
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <span className="text-gray-600 text-lg">平均进度</span>
              <span className="font-mono text-2xl">{stats.avgProgress}%</span>
            </div>
            <div className="h-px w-full bg-gray-100" />
            <div className="flex justify-between items-center">
              <span className="text-gray-600 text-lg">已看完</span>
              <span className="font-mono text-2xl">{stats.done}</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-10 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
          <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-8">评分表现</h4>
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <span className="text-gray-600 text-lg">我的均分</span>
              <span className="font-mono text-2xl">{stats.avgMyRating}</span>
            </div>
            <div className="h-px w-full bg-gray-100" />
            <div className="flex justify-between items-center">
              <span className="text-gray-600 text-lg">TMDB 均分</span>
              <span className="font-mono text-2xl">{stats.avgTmdbRating}</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-10 border border-gray-100 shadow-sm hover:shadow-md transition-shadow lg:col-span-2">
          <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-8">平台分布</h4>
          <div className="space-y-4">
            {stats.platforms.length === 0 && <div className="text-sm text-gray-400">暂无平台数据</div>}
            {stats.platforms.map(([name, count]) => {
              const width = topPlatformCount > 0 ? Math.max(8, Math.round((count / topPlatformCount) * 100)) : 0;
              return (
                <div key={name} className="flex items-center gap-4">
                  <div className="w-28 text-sm text-gray-600 truncate">{platformDisplayName(name)}</div>
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-gray-400" style={{ width: `${width}%` }} />
                  </div>
                  <div className="w-10 text-right font-mono text-sm text-gray-500">{count}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white p-10 border border-gray-100 shadow-sm">
          <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-8">类型偏好 TOP6</h4>
          {stats.genreSeries.length === 0 ? (
            <div className="text-sm text-gray-400">暂无类型数据</div>
          ) : (
            <div className="space-y-5">
              {stats.genreSeries.slice(0, 6).map((g) => {
                const percent = topGenreCount > 0 ? Math.round((g.value / topGenreCount) * 100) : 0;
                return (
                  <div key={g.name}>
                    <div className="flex justify-between text-sm mb-2">
                      <span className="text-gray-600">{g.name}</span>
                      <span className="font-mono text-gray-400">{g.value} 部</span>
                    </div>
                    <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-gray-400" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white p-10 border border-gray-100 shadow-sm">
          <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-8">年份分布</h4>
          {stats.yearSeries.length === 0 ? (
            <div className="text-sm text-gray-400">暂无年份数据</div>
          ) : (
            <div className="space-y-5">
              {stats.yearSeries.slice(0, 10).map((y) => {
                const percent = topYearCount > 0 ? Math.round((y.value / topYearCount) * 100) : 0;
                return (
                  <div key={y.name}>
                    <div className="flex justify-between text-sm mb-2">
                      <span className="text-gray-600">{y.name}</span>
                      <span className="font-mono text-gray-400">{y.value} 部</span>
                    </div>
                    <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-gray-400" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 智能推荐：与 visual/StatsView 同一套 GET_RECOMMENDATIONS，仅 UI 为 Gallery 深色块 */}
      <div className="mt-12 bg-black text-white p-10 md:p-16 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/4" />
        <div className="relative z-10 max-w-3xl">
          <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-2">智能推荐</h4>
          <h2 className="text-3xl md:text-4xl font-light mb-3">发现您的下一部杰作</h2>
          <p className="text-gray-400 text-sm mb-8 leading-relaxed">
            根据你的观影偏好由大模型推荐可能喜欢的影视
          </p>
          <button
            type="button"
            onClick={handleRecommend}
            disabled={recommendLoading}
            className="bg-white text-black px-8 py-3.5 rounded-full text-sm font-medium hover:bg-gray-200 transition-colors shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {recommendLoading ? '推荐中…' : '根据我的偏好推荐'}
          </button>
          <ul className="mt-8 space-y-4">
            {recommendList.map((item, i) => (
              <li key={i} className="flex gap-4 items-start text-sm text-gray-200">
                {item.poster_url ? (
                  <img src={item.poster_url} alt="" className="w-14 aspect-[2/3] object-cover rounded-lg flex-shrink-0" />
                ) : (
                  <div className="w-14 aspect-[2/3] bg-white/15 rounded-lg flex-shrink-0" />
                )}
                <div>
                  <strong className="text-white font-medium">{item.title}</strong>
                  {item.year && <span className="opacity-60 ml-1">({item.year})</span>}
                  {item.reason && <div className="text-xs text-gray-400 mt-1 leading-relaxed">{item.reason}</div>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </motion.div>
  );
}

