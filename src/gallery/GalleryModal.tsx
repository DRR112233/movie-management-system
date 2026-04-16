import { motion, AnimatePresence } from 'motion/react';
import { X, Star, Heart, Edit3, ExternalLink, ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { platformDisplayName } from '@/lib/platformLabels';
import type { Movie } from './types';

interface GalleryModalProps {
  movie: Movie;
  onClose: () => void;
  onUpdate: (updatedMovie: Movie) => void;
  disableEditing?: boolean;
}

export default function GalleryModal({ movie, onClose, onUpdate, disableEditing = false }: GalleryModalProps) {
  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [editYear, setEditYear] = useState(movie.year || '');
  const [editDuration, setEditDuration] = useState(String(movie.duration || ''));
  const [editGenre, setEditGenre] = useState(movie.genre || '');
  const [editDirector, setEditDirector] = useState(movie.director || '');
  const [editActors, setEditActors] = useState(movie.actors.join(', '));
  const [editSynopsis, setEditSynopsis] = useState(movie.synopsis || '');

  useEffect(() => {
    setEditYear(movie.year || '');
    setEditDuration(String(movie.duration || ''));
    setEditGenre(movie.genre || '');
    setEditDirector(movie.director || '');
    setEditActors(movie.actors.join(', '));
    setEditSynopsis(movie.synopsis || '');
  }, [movie]);

  const handleRate = (rating: number) => {
    if (disableEditing) return;
    const normalized = Math.max(0, Math.min(10, Math.round(rating)));
    onUpdate({ ...movie, myRating: normalized });
  };

  const toggleFavorite = () => {
    if (disableEditing) return;
    onUpdate({ ...movie, favorite: !movie.favorite });
  };

  const handleSaveMeta = () => {
    if (disableEditing) return;
    const duration = Number(editDuration);
    onUpdate({
      ...movie,
      year: editYear.trim(),
      duration: Number.isFinite(duration) ? Math.max(0, Math.round(duration)) : 0,
      genre: editGenre.trim(),
      director: editDirector.trim(),
      actors: editActors
        .split(/[,，、]/g)
        .map((s) => s.trim())
        .filter(Boolean),
      synopsis: editSynopsis.trim(),
    });
    setIsEditingMeta(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 md:p-12">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-white/80 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-7xl bg-white shadow-2xl overflow-hidden flex flex-col md:flex-row max-h-[95vh]"
      >
        <button
          onClick={onClose}
          className="absolute top-6 right-6 z-20 p-2 bg-white/50 hover:bg-white rounded-full backdrop-blur transition-colors shadow-sm"
        >
          <X className="w-5 h-5 text-gray-800" />
        </button>

        <div className="w-full md:w-2/5 lg:w-[45%] bg-gray-100 relative h-64 md:h-auto shrink-0">
          <img src={movie.poster} alt={movie.title} className="w-full h-full object-cover" />
        </div>

        <div className="w-full md:w-3/5 lg:w-[55%] p-8 md:p-12 lg:p-20 overflow-y-auto custom-scrollbar flex flex-col">
          <div className="mb-12">
            <h2 className="text-4xl lg:text-5xl font-light tracking-tight mb-6 leading-tight">{movie.title}</h2>
            <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500 font-serif italic">
              <span>{movie.year}</span>
              <span>·</span>
              <span>{movie.duration} 分钟</span>
              <span>·</span>
              <span>{movie.genre}</span>
            </div>
          </div>

          <div className="space-y-10 flex-1">
            <div>
              <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-3">简介</h4>
              <p className="text-gray-700 leading-relaxed font-serif text-lg">{movie.synopsis}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
              <div>
                <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-3">导演</h4>
                <p className="text-gray-900 text-lg">{movie.director}</p>
              </div>
              <div>
                <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-3">主演</h4>
                <p className="text-gray-900 leading-snug text-lg">{movie.actors.join(', ')}</p>
              </div>
            </div>

            <div>
              <button
                onClick={() => setIsEditingMeta(!isEditingMeta)}
                disabled={disableEditing}
                className="flex items-center gap-2 text-xs font-bold text-gray-400 hover:text-black transition-colors uppercase tracking-widest"
              >
                <Edit3 className="w-3 h-3" /> 编辑元数据{' '}
                <ChevronDown className={`w-3 h-3 transition-transform ${isEditingMeta ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {isEditingMeta && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="pt-6 pb-2 space-y-4">
                      <input
                        value={editYear}
                        onChange={(e) => setEditYear(e.target.value)}
                        placeholder="年份"
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-black"
                      />
                      <input
                        value={editDuration}
                        onChange={(e) => setEditDuration(e.target.value)}
                        placeholder="时长（分钟）"
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-black"
                      />
                      <input
                        value={editGenre}
                        onChange={(e) => setEditGenre(e.target.value)}
                        placeholder="类型（可用 / 或逗号分隔）"
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-black"
                      />
                      <input
                        value={editDirector}
                        onChange={(e) => setEditDirector(e.target.value)}
                        placeholder="导演"
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-black"
                      />
                      <input
                        value={editActors}
                        onChange={(e) => setEditActors(e.target.value)}
                        placeholder="主演（逗号分隔）"
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-black"
                      />
                      <textarea
                        value={editSynopsis}
                        onChange={(e) => setEditSynopsis(e.target.value)}
                        placeholder="简介"
                        rows={4}
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-black resize-none"
                      />
                      <div className="flex justify-end">
                        <button
                          onClick={handleSaveMeta}
                          className="bg-black text-white px-4 py-1.5 rounded text-sm hover:bg-gray-800 transition-colors"
                        >
                          保存编辑
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="h-px w-full bg-gray-100 my-8" />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-10">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400">我的评分</h4>
                  <button
                    onClick={() => onUpdate({ ...movie, myRating: 0 })}
                    disabled={disableEditing}
                    className="text-[10px] text-gray-400 hover:text-red-500 transition-colors"
                  >
                    清除
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  {[0, 1, 2, 3, 4].map((idx) => {
                    const score = Number(movie.myRating) || 0;
                    const fillPercent = Math.max(0, Math.min(100, (score - idx * 2) * 50));
                    return (
                      <div key={idx} className="relative w-8 h-8">
                        <Star className="w-8 h-8 text-gray-200" />
                        <div className="absolute inset-0 overflow-hidden pointer-events-none" style={{ width: `${fillPercent}%` }}>
                          <Star className="w-8 h-8 fill-black text-black" />
                        </div>
                        <button
                          type="button"
                          className="absolute left-0 top-0 w-1/2 h-full"
                          onClick={() => handleRate(idx * 2 + 1)}
                          disabled={disableEditing}
                          aria-label={`评分 ${idx * 2 + 1} 分`}
                        />
                        <button
                          type="button"
                          className="absolute right-0 top-0 w-1/2 h-full"
                          onClick={() => handleRate(idx * 2 + 2)}
                          disabled={disableEditing}
                          aria-label={`评分 ${idx * 2 + 2} 分`}
                        />
                      </div>
                    );
                  })}
                  <span className="ml-3 text-lg font-mono text-gray-400">{movie.myRating}/10</span>
                </div>
              </div>
              <div>
                <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400 mb-4">观看进度</h4>
                <div className="flex items-center gap-4">
                  <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-black" style={{ width: `${movie.progress}%` }} />
                  </div>
                  <span className="text-lg font-mono text-gray-400">{movie.progress}%</span>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="uppercase tracking-widest text-[10px] font-bold text-gray-400">我的影评</h4>
              </div>
              <textarea
                className="w-full bg-gray-50 border border-gray-100 rounded-xl p-6 text-base text-gray-700 outline-none focus:bg-white focus:border-gray-300 transition-all resize-none font-serif shadow-sm"
                rows={4}
                placeholder="记录您的观影感受... (自动保存)"
                value={movie.myReview}
                onChange={(e) => onUpdate({ ...movie, myReview: e.target.value })}
                disabled={disableEditing}
              />
            </div>
          </div>

          <div className="mt-12 flex flex-col sm:flex-row items-center justify-between pt-8 border-t border-gray-100 gap-4">
            <button
              onClick={toggleFavorite}
              disabled={disableEditing}
              className="flex items-center gap-2 text-sm font-medium hover:text-red-500 transition-colors w-full sm:w-auto justify-center"
            >
              <Heart className={`w-5 h-5 ${movie.favorite ? 'fill-red-500 text-red-500' : ''}`} />
              {movie.favorite ? '已收藏' : '加入收藏'}
            </button>

            <a
              href={movie.watchUrl || '#'}
              target={movie.watchUrl ? '_blank' : undefined}
              rel={movie.watchUrl ? 'noopener noreferrer' : undefined}
              className="flex items-center gap-2 text-sm font-medium bg-black text-white px-8 py-4 rounded-full hover:bg-gray-800 transition-colors shadow-lg w-full sm:w-auto justify-center"
            >
              在 {platformDisplayName(movie.platform)} 观看
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

