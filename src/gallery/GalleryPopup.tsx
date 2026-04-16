import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Trash2, Download, ExternalLink, RefreshCw } from 'lucide-react';
import { platformDisplayName } from '@/lib/platformLabels';
import type { Movie } from './types';

interface GalleryPopupProps {
  movies: Movie[];
  onOpenDashboard: () => void;
  onSync: () => void;
  onExport: () => void;
  onClear: () => void;
  /** 切换到经典弹窗界面（由扩展注入，避免绝对定位被遮挡） */
  onSwitchToClassic?: () => void;
}

export default function GalleryPopup({ movies, onOpenDashboard, onSync, onExport, onClear, onSwitchToClassic }: GalleryPopupProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredMovies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return movies;
    return movies.filter((m) => (m.title || '').toLowerCase().includes(q));
  }, [movies, searchQuery]);

  const avgProgress = movies.length > 0 ? Math.round(movies.reduce((acc, m) => acc + (m.progress || 0), 0) / movies.length) : 0;
  const doneCount = movies.filter((m) => (m.progress || 0) === 100).length;

  return (
    <div className="w-[400px] bg-white rounded-3xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.1)] border border-gray-100 overflow-hidden font-sans text-gray-800 relative flex flex-col h-[600px]">
      <div className="p-6 pb-3">
        <div className="flex justify-between items-start gap-3">
          <h1 className="text-2xl font-light tracking-tighter shrink-0">Gallery.</h1>
          {onSwitchToClassic && (
            <button
              type="button"
              onClick={onSwitchToClassic}
              className="shrink-0 px-3 py-1.5 rounded-full bg-black text-white text-[10px] font-bold uppercase tracking-widest shadow-md hover:bg-gray-800 transition-colors"
              title="切换到经典界面"
            >
              经典
            </button>
          )}
        </div>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={onOpenDashboard}
            className="text-[10px] font-bold uppercase tracking-widest text-gray-400 hover:text-black transition-colors flex items-center gap-1 py-1"
          >
            Open <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="px-6 py-4 flex gap-8 border-b border-gray-100">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-gray-400 mb-1 font-bold">Total</div>
          <div className="text-2xl font-light">{movies.length}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-widest text-gray-400 mb-1 font-bold">Progress</div>
          <div className="text-2xl font-light">{avgProgress}%</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-widest text-gray-400 mb-1 font-bold">Done</div>
          <div className="text-2xl font-light">{doneCount}</div>
        </div>
      </div>

      <div className="p-6 py-4 space-y-4 border-b border-gray-100">
        <div className="flex gap-2">
          <button
            onClick={onSync}
            className="flex-1 bg-black text-white py-2.5 rounded-full text-xs font-medium hover:bg-gray-800 transition-colors flex items-center justify-center gap-2 shadow-md"
          >
            <RefreshCw className="w-3 h-3" /> Sync Current
          </button>
          <button
            onClick={onExport}
            className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-400 hover:text-black hover:border-black transition-all"
            title="导出"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            onClick={onClear}
            className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-400 hover:text-red-500 hover:border-red-500 transition-all"
            title="清空"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-gray-50 border-none rounded-full pl-10 pr-4 py-2 text-sm outline-none focus:ring-1 focus:ring-black transition-shadow"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-2">
        <AnimatePresence>
          {filteredMovies.map((movie) => (
            <motion.div
              key={movie.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="group flex items-center gap-4 p-2 rounded-2xl hover:bg-gray-50 transition-colors cursor-pointer"
            >
              <img
                src={movie.poster}
                alt={movie.title}
                className="w-12 h-16 object-cover rounded-xl shadow-sm filter grayscale group-hover:grayscale-0 transition-all duration-500"
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-sm truncate group-hover:text-black text-gray-700 transition-colors">{movie.title}</h3>
                <div className="text-xs text-gray-400 mt-1 font-serif italic">{platformDisplayName(movie.platform)}</div>
                <div className="mt-2 h-1 w-full bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-gray-600 transition-all duration-1000" style={{ width: `${movie.progress}%` }} />
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {filteredMovies.length === 0 && <div className="text-center text-gray-400 mt-10 text-sm">Gallery is empty.</div>}
      </div>
    </div>
  );
}

