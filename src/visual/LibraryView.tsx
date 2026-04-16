import React from 'react';
import { motion } from 'motion/react';
import PosterImage from '@/components/PosterImage';
import { platformDisplayName } from '@/lib/platformLabels';
import { PLATFORM_OPTIONS } from '@/lib/platforms';
import { LayoutGrid, Star, Filter, Search } from 'lucide-react';
import type { WatchRecord } from '@/types';
import type { LibraryFilter } from './visualLib';
import type { AppSettings } from '@/types';

interface LibraryViewProps {
  records: WatchRecord[];
  filter: LibraryFilter;
  onFilterChange: (f: LibraryFilter) => void;
  settings: AppSettings;
  onSelectRecord: (r: WatchRecord) => void;
}

export default function LibraryView({
  records,
  filter,
  onFilterChange,
  onSelectRecord,
}: LibraryViewProps) {
  const update = (key: keyof LibraryFilter, value: string | number | null) => {
    onFilterChange({ ...filter, [key]: value });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="space-y-8 max-w-7xl mx-auto"
    >
      {/* 筛选栏 - 与 four-seasons 一致：Filters 标签 + 每项含义清晰 */}
      <div className="flex flex-wrap items-center gap-4 p-4 bg-[var(--color-card)]/60 backdrop-blur-md rounded-2xl border border-[var(--color-border)] shadow-sm sticky top-0 z-10">
        <div className="flex items-center gap-2 px-2">
          <Filter size={18} className="text-[var(--color-primary)]" />
          <span className="text-sm font-bold text-[var(--color-primary-text)]">筛选</span>
        </div>
        <div className="h-6 w-px bg-[var(--color-border)]" />
        <div className="flex items-center gap-2 bg-white/50 border border-[var(--color-border)] rounded-lg px-3 py-2 hover:bg-white/80 transition-colors">
          <Search size={16} className="opacity-70 text-[var(--color-text)]" />
          <input
            type="search"
            className="w-44 sm:w-56 bg-transparent focus:outline-none text-sm text-[var(--color-text)] placeholder:opacity-60"
            value={(filter as any).keyword || ''}
            onChange={(e) => update('keyword', e.target.value)}
            placeholder="搜索 标题 / 演员 / 导演 / 类型"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--color-text)] opacity-80 whitespace-nowrap">平台</span>
          <select
            className="text-sm bg-white/50 border border-[var(--color-border)] rounded-lg px-3 py-2 focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none hover:bg-white/80 transition-colors cursor-pointer text-[var(--color-text)]"
            value={filter.platform}
            onChange={(e) => update('platform', e.target.value)}
          >
            {PLATFORM_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.value === 'all' ? '全部平台' : option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--color-text)] opacity-80 whitespace-nowrap">排序</span>
          <select
            className="text-sm bg-white/50 border border-[var(--color-border)] rounded-lg px-3 py-2 focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none hover:bg-white/80 transition-colors cursor-pointer text-[var(--color-text)]"
            value={filter.sort}
            onChange={(e) => update('sort', e.target.value)}
          >
            <option value="desc">最近观看</option>
            <option value="asc">最早观看</option>
          </select>
        </div>
        <div className="flex items-center gap-2 text-sm bg-white/50 border border-[var(--color-border)] rounded-lg px-3 py-2 hover:bg-white/80 transition-colors">
          <span className="opacity-70 font-medium text-[var(--color-text)] whitespace-nowrap">最小进度</span>
          <input
            type="number"
            min={0}
            max={100}
            placeholder="0"
            className="w-12 bg-transparent focus:outline-none text-right font-mono font-bold text-[var(--color-text)]"
            value={filter.minProgress ?? ''}
            onChange={(e) => update('minProgress', e.target.value === '' ? null : parseFloat(e.target.value))}
          />
          <span className="opacity-70 text-[var(--color-text)]">%</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--color-text)] opacity-80 whitespace-nowrap">评分</span>
          <select
            className="text-sm bg-white/50 border border-[var(--color-border)] rounded-lg px-3 py-2 focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none cursor-pointer text-[var(--color-text)]"
            value={filter.ratingFilter}
            onChange={(e) => update('ratingFilter', e.target.value)}
          >
            <option value="all">全部</option>
            <option value="rated">已评分</option>
            <option value="unrated">未评分</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--color-text)] opacity-80 whitespace-nowrap">收藏</span>
          <select
            className="text-sm bg-white/50 border border-[var(--color-border)] rounded-lg px-3 py-2 focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none cursor-pointer text-[var(--color-text)]"
            value={filter.favoriteFilter}
            onChange={(e) => update('favoriteFilter', e.target.value)}
          >
            <option value="all">全部</option>
            <option value="favorite">仅收藏</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--color-text)] opacity-80 whitespace-nowrap">匹配</span>
          <select
            className="text-sm bg-white/50 border border-[var(--color-border)] rounded-lg px-3 py-2 focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none cursor-pointer text-[var(--color-text)]"
            value={filter.matchFilter}
            onChange={(e) => update('matchFilter', e.target.value)}
          >
            <option value="all">全部</option>
            <option value="matched">已匹配</option>
            <option value="unmatched">未匹配</option>
          </select>
        </div>
        <div className="ml-auto text-sm font-mono font-medium bg-[var(--color-primary)]/10 text-[var(--color-primary)] px-3 py-1 rounded-full">
          {records.length} 条
        </div>
      </div>

      {/* 卡片网格 - 与 four-seasons 一致 2:3 海报，更多列以缩小单卡 */}
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-4 pb-10">
        {records.map((r) => {
          const posterUrl = r.tmdb_meta?.poster_url || r.thumbnail_url || '';
          const rating = r.tmdb_meta?.vote_average != null ? Number(r.tmdb_meta.vote_average).toFixed(1) : '';
          const progress = r.progress_percent != null ? Number(r.progress_percent) : (r.raw_meta?.progress != null ? Number(r.raw_meta.progress) : 0);
          const isFav = r.favorite === true;
          const platformLabel = platformDisplayName(r.platform);

          return (
            <motion.div
              key={r.id}
              layoutId={`movie-${r.id}`}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card rounded-xl overflow-hidden cursor-pointer relative group shadow-sm hover:shadow-lg transition-all duration-300"
              onClick={() => onSelectRecord(r)}
              whileHover={{ y: -4, scale: 1.02 }}
            >
              {/* 海报区：2:3 比例，与 four-seasons 一致 */}
              <div className="aspect-[2/3] bg-[var(--color-accent)]/30 relative overflow-hidden">
                {posterUrl ? (
                  <PosterImage src={posterUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[var(--color-text)] opacity-50">
                    <LayoutGrid size={32} />
                    <span className="text-xs mt-2 font-hand text-lg">No Poster</span>
                  </div>
                )}
                {isFav && (
                  <span className="absolute top-3 right-3 text-red-500 text-lg drop-shadow-md" title="已收藏">♥</span>
                )}
                {/* 底部进度条 - 与 four-seasons 一致 */}
                <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/20">
                  <div className="h-full bg-[var(--color-primary)] shadow-[0_0_10px_var(--color-primary)] transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>

              <div className="p-2.5 relative">
                <h3 className="font-bold text-sm truncate text-[var(--color-primary-text)] group-hover:text-[var(--color-primary)] transition-colors" title={r.title || r.url || ''}>
                  {r.title || r.url || '未命名'}
                </h3>
                <div className="flex justify-between items-center mt-1.5 text-xs opacity-70">
                  <span className="bg-[var(--color-accent)]/30 border border-[var(--color-accent)]/50 px-1.5 py-0.5 rounded text-[9px] font-bold text-[var(--color-primary-text)]">
                    {platformLabel || '—'}
                  </span>
                  <div className="flex items-center gap-1">
                    <Star size={10} fill="currentColor" className="text-amber-400" />
                    <span className="font-mono font-bold text-xs text-[var(--color-text)]">{rating || '—'}</span>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {records.length === 0 && (
        <div className="text-center py-16 opacity-50 font-hand text-xl text-[var(--color-text)]">暂无记录，去视频站看几部就会自动记上啦～</div>
      )}
    </motion.div>
  );
}
