import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Star, Heart } from 'lucide-react';
import { platformDisplayName } from '@/lib/platformLabels';
import type { Movie } from './types';

interface GalleryLibraryProps {
  movies: Movie[];
  onSelectMovie: (m: Movie) => void;
}

export default function GalleryLibrary({ movies, onSelectMovie }: GalleryLibraryProps) {
  const [keyword, setKeyword] = useState('');
  const [platform, setPlatform] = useState('全部');
  const [sort, setSort] = useState<'最近优先' | '最早优先'>('最近优先');
  const [match, setMatch] = useState<'全部' | '已匹配' | '未匹配'>('全部');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [ratedOnly, setRatedOnly] = useState(false);
  const [minProgress, setMinProgress] = useState(0);

  const list = useMemo(() => {
    let next = movies.slice();
    const kw = keyword.trim().toLowerCase();
    if (kw) next = next.filter((m) => (m.title || '').toLowerCase().includes(kw));
    if (platform !== '全部') {
      next = next.filter((m) => m.platform === platform);
    }
    if (match === '已匹配') next = next.filter((m) => m.matchStatus === 'matched');
    if (match === '未匹配') next = next.filter((m) => m.matchStatus === 'unmatched');
    if (favoriteOnly) next = next.filter((m) => m.favorite);
    if (ratedOnly) next = next.filter((m) => m.myRating > 0);
    if (minProgress > 0) next = next.filter((m) => (m.progress || 0) >= minProgress);
    if (sort === '最早优先') {
      next = next.slice().reverse();
    }
    return next;
  }, [movies, keyword, platform, sort, match, favoriteOnly, ratedOnly, minProgress]);

  const platformOptions = useMemo(() => {
    const set = new Set<string>();
    movies.forEach((m) => m.platform && set.add(m.platform));
    return ['全部', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))];
  }, [movies]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="p-8 md:p-16 max-w-[1800px] mx-auto"
    >
      <div className="flex flex-wrap items-center gap-6 mb-12 text-sm text-gray-500">
        <div className="flex items-center gap-3">
          <span className="uppercase tracking-widest text-[10px] font-bold text-gray-400">搜索</span>
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="标题关键字..."
            className="bg-transparent border-b border-gray-300 pb-1 outline-none hover:border-black focus:border-black transition-colors w-48"
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="uppercase tracking-widest text-[10px] font-bold text-gray-400">平台</span>
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="bg-transparent border-b border-gray-300 pb-1 outline-none hover:border-black focus:border-black transition-colors cursor-pointer"
          >
            {platformOptions.map((p) => (
              <option key={p} value={p}>
                {p === '全部' ? '全部' : platformDisplayName(p)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-3">
          <span className="uppercase tracking-widest text-[10px] font-bold text-gray-400">匹配</span>
          <select
            value={match}
            onChange={(e) => setMatch(e.target.value as any)}
            className="bg-transparent border-b border-gray-300 pb-1 outline-none hover:border-black focus:border-black transition-colors cursor-pointer"
          >
            <option>全部</option>
            <option>已匹配</option>
            <option>未匹配</option>
          </select>
        </div>
        <div className="flex items-center gap-3">
          <span className="uppercase tracking-widest text-[10px] font-bold text-gray-400">排序</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as '最近优先' | '最早优先')}
            className="bg-transparent border-b border-gray-300 pb-1 outline-none hover:border-black focus:border-black transition-colors cursor-pointer"
          >
            <option>最近优先</option>
            <option>最早优先</option>
          </select>
        </div>
        <div className="flex items-center gap-3">
          <span className="uppercase tracking-widest text-[10px] font-bold text-gray-400">进度</span>
          <input
            type="range"
            min={0}
            max={100}
            value={minProgress}
            onChange={(e) => setMinProgress(Number(e.target.value))}
            className="w-32"
            style={{ accentColor: '#111827' }}
          />
          <span className="text-xs text-gray-400 font-mono w-10 text-right">{minProgress}%</span>
        </div>
        <label className="flex items-center gap-2 select-none cursor-pointer">
          <input type="checkbox" checked={favoriteOnly} onChange={(e) => setFavoriteOnly(e.target.checked)} />
          <span className="text-xs text-gray-500">仅收藏</span>
        </label>
        <label className="flex items-center gap-2 select-none cursor-pointer">
          <input type="checkbox" checked={ratedOnly} onChange={(e) => setRatedOnly(e.target.checked)} />
          <span className="text-xs text-gray-500">仅已评分</span>
        </label>

        <div className="ml-auto text-gray-400 font-serif italic">
          共 {list.length} 条 · 已匹配元数据 {list.filter((m) => m.matchStatus === 'matched').length} 条
        </div>
      </div>

      <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-8 gap-y-14">
        {list.map((movie, idx) => (
          <motion.div
            key={movie.id}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="group cursor-pointer flex flex-col"
            onClick={() => onSelectMovie(movie)}
          >
            <div className="relative aspect-[2/3] mb-4 overflow-hidden bg-gray-100">
              <img
                src={movie.poster}
                alt={movie.title}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-500" />

              <div className="absolute top-4 left-4 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 transform -translate-x-2 group-hover:translate-x-0">
                {movie.favorite && (
                  <div className="bg-white/90 backdrop-blur p-2 rounded-full shadow-sm text-red-500">
                    <Heart className="w-4 h-4 fill-current" />
                  </div>
                )}
                {movie.myRating > 0 && (
                  <div className="bg-white/90 backdrop-blur px-2 py-1 rounded-full shadow-sm text-xs font-bold flex items-center gap-1">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {movie.myRating}
                  </div>
                )}
              </div>

              <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/20">
                <div className="h-full bg-white" style={{ width: `${movie.progress}%` }} />
              </div>
            </div>

            <h3 className="text-base font-medium leading-tight mb-1.5 group-hover:text-gray-600 transition-colors">{movie.title}</h3>
            <div className="flex items-center justify-between text-xs text-gray-400 font-serif">
              <span>
                {movie.year} · {platformDisplayName(movie.platform)}
              </span>
              {movie.tmdbRating > 0 && <span className="flex items-center gap-1">TMDB {movie.tmdbRating}</span>}
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}

