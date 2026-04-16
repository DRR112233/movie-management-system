import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Settings, Download, Trash2, PlayCircle, PauseCircle } from 'lucide-react';
import type { Movie } from './types';
import GalleryLibrary from './GalleryLibrary';
import GalleryStats from './GalleryStats';
import GalleryModal from './GalleryModal';

interface GalleryDashboardProps {
  movies: Movie[];
  isMatching: boolean;
  onToggleMatch: (status: boolean) => void;
  onExport: () => void;
  onClear: () => void;
  onOpenSettings?: () => void;
  onUpdateMovie: (updatedMovie: Movie) => void;
}

export default function GalleryDashboard({
  movies,
  isMatching,
  onToggleMatch,
  onExport,
  onClear,
  onOpenSettings,
  onUpdateMovie,
}: GalleryDashboardProps) {
  const [activeTab, setActiveTab] = useState<'library' | 'stats'>('library');
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);

  const matchingTip = useMemo(() => isMatching, [isMatching]);
  const handleUpdateFromModal = useCallback(
    (updatedMovie: Movie) => {
      setSelectedMovie(updatedMovie);
      onUpdateMovie(updatedMovie);
    },
    [onUpdateMovie]
  );

  useEffect(() => {
    if (!selectedMovie) return;
    const latest = movies.find((m) => m.id === selectedMovie.id);
    if (!latest) return;
    setSelectedMovie(latest);
  }, [movies, selectedMovie]);

  return (
    <div className="h-screen w-full bg-[#FAFAFA] text-[#1A1A1A] font-sans flex flex-col overflow-hidden">
      <header className="px-8 md:px-16 py-8 flex flex-col md:flex-row justify-between items-start md:items-end border-b border-gray-200 bg-white/80 backdrop-blur-md z-10 gap-6 md:gap-0">
        <div className="flex flex-col md:flex-row items-start md:items-baseline gap-6 md:gap-16">
          <h1 className="text-4xl font-light tracking-tighter">Gallery.</h1>
          <nav className="flex gap-8">
            <button
              onClick={() => setActiveTab('library')}
              className={`text-lg transition-colors relative ${
                activeTab === 'library' ? 'text-black font-medium' : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              Collection
              {activeTab === 'library' && (
                <motion.div layoutId="nav-indicator" className="absolute -bottom-2 left-0 right-0 h-0.5 bg-black" />
              )}
            </button>
            <button
              onClick={() => setActiveTab('stats')}
              className={`text-lg transition-colors relative ${
                activeTab === 'stats' ? 'text-black font-medium' : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              Exhibition Stats
              {activeTab === 'stats' && (
                <motion.div layoutId="nav-indicator" className="absolute -bottom-2 left-0 right-0 h-0.5 bg-black" />
              )}
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 text-sm">
            {isMatching ? (
              <button
                onClick={() => onToggleMatch(false)}
                className="flex items-center gap-2 text-amber-600 hover:text-amber-700 transition-colors px-4 py-2 rounded-full bg-amber-50"
              >
                <PauseCircle className="w-4 h-4" />
                暂停匹配
              </button>
            ) : (
              <button
                onClick={() => onToggleMatch(true)}
                className="flex items-center gap-2 text-gray-600 hover:text-black transition-colors px-4 py-2 rounded-full hover:bg-gray-100"
              >
                <PlayCircle className="w-4 h-4" />
                TMDB 匹配
              </button>
            )}
          </div>
          <div className="h-6 w-px bg-gray-300" />
          <button
            onClick={onOpenSettings}
            disabled={!onOpenSettings}
            className="text-gray-400 hover:text-black transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            title="设置"
          >
            <Settings className="w-5 h-5" />
          </button>
          <button onClick={onExport} className="text-gray-400 hover:text-black transition-colors" title="导出 CSV">
            <Download className="w-5 h-5" />
          </button>
          <button onClick={onClear} className="text-gray-400 hover:text-red-600 transition-colors" title="清空记录">
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto custom-scrollbar relative">
        {matchingTip && (
          <div className="bg-amber-50 text-amber-800 px-8 md:px-16 py-3 text-sm flex items-center justify-center gap-3 border-b border-amber-100 sticky top-0 z-20">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
            </span>
            匹配中无法评分与推荐，可点击「暂停匹配」后操作
          </div>
        )}

        <AnimatePresence mode="wait">
          {activeTab === 'library' ? (
            <motion.div key="library" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <GalleryLibrary movies={movies} onSelectMovie={setSelectedMovie} />
            </motion.div>
          ) : (
            <motion.div key="stats" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <GalleryStats movies={movies} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {selectedMovie && (
          <GalleryModal
            movie={selectedMovie}
            onClose={() => setSelectedMovie(null)}
            onUpdate={handleUpdateFromModal}
            disableEditing={isMatching}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

