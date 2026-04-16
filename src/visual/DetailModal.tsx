import React, { useState, useRef, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'motion/react';
import { X, Star, Heart, Edit2, ExternalLink, Save, PartyPopper } from 'lucide-react';
import type { WatchRecord } from '@/types';
import { platformDisplayName } from '@/lib/platformLabels';

// #region agent log
function logDetailLayout(leftCol: HTMLElement | null, posterEl: HTMLElement | null) {
  if (!leftCol || !posterEl) return;
  const colH = leftCol.offsetHeight;
  const posterH = posterEl.offsetHeight;
  fetch('http://127.0.0.1:7937/ingest/9cce4214-2fb8-468b-a553-1bfe700a5544', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': 'f004d7' },
    body: JSON.stringify({
      sessionId: 'f004d7',
      location: 'DetailModal.tsx:layout',
      message: 'Detail poster layout',
      data: { leftColHeight: colH, posterHeight: posterH, hasGap: colH > posterH + 2 },
      timestamp: Date.now(),
      hypothesisId: 'H1',
    }),
  }).catch(() => {});
}
// #endregion

interface DetailModalProps {
  record: WatchRecord | null;
  onClose: () => void;
  onUpdateFeedback: (recordId: string, user_rating: number | null, user_review: string, favorite: boolean) => void;
  onUpdateMeta: (recordId: string, tmdb_meta: Partial<WatchRecord['tmdb_meta']>) => void;
}

export default function DetailModal({ record, onClose, onUpdateFeedback, onUpdateMeta }: DetailModalProps) {
  const [userRating, setUserRating] = useState<number | null>(null);
  const [review, setReview] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editYear, setEditYear] = useState('');
  const [editRuntime, setEditRuntime] = useState('');
  const [editDirector, setEditDirector] = useState('');
  const [editCast, setEditCast] = useState('');
  const [editGenres, setEditGenres] = useState('');
  const [editOverview, setEditOverview] = useState('');
  const leftColRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!record) return;
    const m = record.tmdb_meta || {};
    setUserRating(record.user_rating != null ? Number(record.user_rating) : null);
    setReview((record.user_review || '').trim());
    setFavorite(record.favorite === true);
    setEditYear((m.year || record.raw_meta?.year || '').toString().trim());
    setEditRuntime(m.runtime != null ? String(m.runtime) : '');
    setEditDirector((m.director || '').trim());
    setEditCast(Array.isArray(m.cast) ? m.cast.join(', ') : '');
    setEditGenres(Array.isArray(m.genres) ? m.genres.join(', ') : '');
    setEditOverview((m.overview || '').trim());
  }, [record?.id, record?.user_rating, record?.user_review, record?.favorite, record?.tmdb_meta]);

  useEffect(() => {
    if (!record) return;
    const t = setTimeout(() => {
      logDetailLayout(leftColRef.current, posterRef.current);
    }, 100);
    return () => clearTimeout(t);
  }, [record?.id]);

  if (!record) return null;

  const m = record.tmdb_meta || {};
  const posterUrl = (m.poster_url || record.thumbnail_url || '').trim();
  const progress = record.progress_percent != null ? Number(record.progress_percent) : (record.raw_meta?.progress != null ? Number(record.raw_meta.progress) : 0);
  const platformLabel = platformDisplayName(record.platform);
  const title = (record.title || record.url || '').trim() || '未命名';
  const yearText = (m.year || record.raw_meta?.year || '').toString().trim();
  const runtimeText = m.runtime != null ? String(m.runtime).trim() : '';

  const handleRating = (v: number) => {
    setUserRating(v);
    onUpdateFeedback(record.id, v, review, favorite);
  };

  const handleFavorite = () => {
    const next = !favorite;
    setFavorite(next);
    onUpdateFeedback(record.id, userRating, review, next);
  };

  const handleReviewBlur = () => {
    onUpdateFeedback(record.id, userRating, review, favorite);
  };

  const handleSaveMeta = () => {
    const year = editYear.trim() || undefined;
    const runtimeNum = Number(editRuntime);
    const runtime = Number.isFinite(runtimeNum) && runtimeNum > 0 ? Math.round(runtimeNum) : undefined;
    const director = editDirector.trim() || undefined;
    const cast = editCast.trim() ? editCast.split(/[,，、]/).map((s) => s.trim()).filter(Boolean) : undefined;
    const genres = editGenres.trim() ? editGenres.split(/[,，、]/).map((s) => s.trim()).filter(Boolean) : undefined;
    const overview = editOverview.trim() || undefined;
    onUpdateMeta(record.id, { year, runtime, director, cast, genres, overview });
    setIsEditing(false);
  };

  const handleCelebrate = () => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
      zIndex: 1000,
    });
  };

  const genres = Array.isArray(m.genres) ? m.genres : [];
  const director = m.director || '';
  const cast = Array.isArray(m.cast) ? m.cast : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="glass-modal w-full max-w-4xl max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col md:flex-row border border-white/50"
      >
        {/* Left: Poster - 与 four-seasons 完全一致：无 aspect，填满左列高度；不用 PosterImage 避免内部 aspect 留白 */}
        <div ref={leftColRef} className="w-full md:w-1/3 bg-gray-100/50 relative flex-shrink-0 min-h-0">
          <div ref={posterRef} className="w-full h-full min-h-[200px]">
            {posterUrl ? (
              <img src={posterUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[var(--color-text)] opacity-50 bg-[var(--color-accent)]/20">No Poster</div>
            )}
            <button
              onClick={onClose}
              className="absolute top-4 left-4 p-2 bg-black/50 text-white rounded-full md:hidden"
              aria-label="关闭"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Right: Details - 与 four-seasons MovieDetailModal 一致 */}
        <div className="flex-1 p-6 md:p-8 overflow-y-auto text-[var(--color-text)] relative flex flex-col">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 hover:bg-black/5 rounded-full transition-colors hidden md:block text-[var(--color-text)]"
            aria-label="关闭"
          >
            <X size={20} />
          </button>

          <div className="flex items-start justify-between pr-10">
            <div>
              <h2 className="text-3xl font-bold leading-tight font-hand text-[var(--color-primary-text)]">{title}</h2>
              <div className="flex items-center gap-3 mt-2 text-sm opacity-70">
                <span className="bg-[var(--color-primary)] text-[var(--color-primary-text)] px-2 py-0.5 rounded-md font-medium">
                  {platformLabel || '—'}
                </span>
                {yearText && <span>{yearText}</span>}
                {runtimeText && <span>· {runtimeText} 分钟</span>}
                {record.tmdb_id ? <span>· 已匹配</span> : <span>· 未匹配</span>}
              </div>
            </div>
          </div>

          {/* Ratings - 与 four-seasons 一致 */}
          <div className="flex items-center gap-8 mt-6">
            <div className="flex flex-col gap-1">
              <span className="text-xs uppercase tracking-wider opacity-60 font-bold">TMDB 评分</span>
              <div className="flex items-center gap-2">
                <Star className="text-amber-400 fill-amber-400" size={20} />
                <span className="text-2xl font-bold font-hand">{m.vote_average != null ? Number(m.vote_average).toFixed(1) : '—'}</span>
                <span className="text-xs opacity-50">/10</span>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs uppercase tracking-wider opacity-60 font-bold">我的评分</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => handleRating(star)}
                    className={`w-4 h-8 rounded-sm transition-colors ${
                      (userRating ?? 0) >= star ? 'bg-[var(--color-primary)]' : 'bg-black/10'
                    }`}
                    title={`${star} 分`}
                  />
                ))}
                <span className="ml-2 font-bold text-lg font-hand">{userRating ?? '—'}</span>
              </div>
            </div>
            <div className="flex flex-col gap-1 items-center cursor-pointer" onClick={handleFavorite}>
              <span className="text-xs uppercase tracking-wider opacity-60 font-bold">收藏</span>
              <Heart
                size={24}
                className={favorite ? 'text-red-500 fill-red-500' : 'text-[var(--color-text)] opacity-30'}
              />
            </div>
          </div>

          {/* Progress - 与 four-seasons 一致 */}
          <div className="mt-8">
            <div className="flex justify-between items-center text-sm mb-1">
              <span className="opacity-70">观看进度</span>
              <div className="flex items-center gap-2">
                {progress >= 100 && (
                  <button
                    type="button"
                    onClick={handleCelebrate}
                    className="text-xs bg-amber-100 text-amber-700 px-2 py-1 rounded-full font-bold flex items-center gap-1 hover:bg-amber-200 transition-colors"
                  >
                    <PartyPopper size={14} /> Celebrate!
                  </button>
                )}
                <span className="font-bold font-hand text-lg">{progress}%</span>
              </div>
            </div>
            <div className="h-2 w-full bg-black/5 rounded-full overflow-hidden">
              <div className="h-full bg-[var(--color-primary)] rounded-full transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>

          {/* Metadata - 与 four-seasons 一致 */}
          <div className="mt-8 space-y-4">
            {isEditing ? (
              <div className="space-y-4 bg-white/50 p-4 rounded-xl border border-black/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold opacity-70 text-[var(--color-text)]">年份</label>
                    <input
                      className="w-full mt-1 p-2 rounded border border-black/10 bg-white/50 glass-input text-[var(--color-text)]"
                      value={editYear}
                      onChange={(e) => setEditYear(e.target.value)}
                      placeholder="如 2024"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold opacity-70 text-[var(--color-text)]">时长（分钟）</label>
                    <input
                      className="w-full mt-1 p-2 rounded border border-black/10 bg-white/50 glass-input text-[var(--color-text)]"
                      value={editRuntime}
                      onChange={(e) => setEditRuntime(e.target.value)}
                      placeholder="如 120"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold opacity-70 text-[var(--color-text)]">类型</label>
                  <input
                    className="w-full mt-1 p-2 rounded border border-black/10 bg-white/50 glass-input text-[var(--color-text)]"
                    value={editGenres}
                    onChange={(e) => setEditGenres(e.target.value)}
                    placeholder="用逗号分隔"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold opacity-70 text-[var(--color-text)]">导演</label>
                  <input
                    className="w-full mt-1 p-2 rounded border border-black/10 bg-white/50 glass-input text-[var(--color-text)]"
                    value={editDirector}
                    onChange={(e) => setEditDirector(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold opacity-70 text-[var(--color-text)]">主演</label>
                  <input
                    className="w-full mt-1 p-2 rounded border border-black/10 bg-white/50 glass-input text-[var(--color-text)]"
                    value={editCast}
                    onChange={(e) => setEditCast(e.target.value)}
                    placeholder="用逗号分隔"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold opacity-70 text-[var(--color-text)]">简介</label>
                  <textarea
                    className="w-full mt-1 p-2 rounded border border-black/10 bg-white/50 glass-input h-24 resize-y text-[var(--color-text)]"
                    value={editOverview}
                    onChange={(e) => setEditOverview(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setIsEditing(false)} className="px-3 py-1 text-sm opacity-70 text-[var(--color-text)]">取消</button>
                  <button type="button" onClick={handleSaveMeta} className="px-3 py-1 bg-[var(--color-primary)] text-[var(--color-primary-text)] rounded text-sm flex items-center gap-1">
                    <Save size={14} /> 保存
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex gap-2 flex-wrap">
                  {genres.map((g) => (
                    <span key={g} className="px-2 py-1 bg-[var(--color-accent)]/50 rounded-md text-xs font-medium border border-[var(--color-accent)] text-[var(--color-primary-text)]">
                      {g}
                    </span>
                  ))}
                </div>
                <p className="leading-relaxed opacity-90 text-[var(--color-text)]">{m.overview || '暂无简介'}</p>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="opacity-60 block text-xs uppercase tracking-wider text-[var(--color-text)]">年份</span>
                    <span className="font-medium text-[var(--color-primary-text)]">{yearText || '—'}</span>
                  </div>
                  <div>
                    <span className="opacity-60 block text-xs uppercase tracking-wider text-[var(--color-text)]">时长</span>
                    <span className="font-medium text-[var(--color-primary-text)]">{runtimeText ? `${runtimeText} 分钟` : '—'}</span>
                  </div>
                  <div>
                    <span className="opacity-60 block text-xs uppercase tracking-wider text-[var(--color-text)]">导演</span>
                    <span className="font-medium text-[var(--color-primary-text)]">{director || '—'}</span>
                  </div>
                  <div>
                    <span className="opacity-60 block text-xs uppercase tracking-wider text-[var(--color-text)]">主演</span>
                    <span className="font-medium text-[var(--color-primary-text)]">{cast.join(', ') || '—'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="text-xs flex items-center gap-1 opacity-50 hover:opacity-100 transition-opacity text-[var(--color-text)]"
                >
                  <Edit2 size={12} /> 编辑元数据
                </button>
              </>
            )}
          </div>

          {/* My Review - 与 four-seasons 一致 */}
          <div className="mt-8 pt-8 border-t border-black/10">
            <h3 className="font-bold mb-2 font-hand text-xl text-[var(--color-primary-text)]">我的影评</h3>
            <textarea
              className="w-full p-3 rounded-xl border border-black/10 bg-white/50 focus:bg-white/80 outline-none transition-shadow glass-input text-[var(--color-text)]"
              placeholder="写几句观后感…"
              rows={3}
              value={review}
              onChange={(e) => setReview(e.target.value)}
              onBlur={handleReviewBlur}
            />
          </div>

          {/* Action - 与 four-seasons 一致 */}
          <div className="mt-8">
            <a
              href={record.url || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full py-3 bg-[var(--color-primary)] text-[var(--color-primary-text)] text-center rounded-xl font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 hand-drawn-btn shadow-md"
            >
              <ExternalLink size={18} />
              在 {platformLabel || '平台'} 观看
            </a>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
