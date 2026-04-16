import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import confetti from 'canvas-confetti';
import { useTheme } from '@/context/ThemeContext';
import { useVisualRecords } from './useVisualRecords';
import { applyLibraryFilter, toCSV, type LibraryFilter } from './visualLib';
import { LayoutGrid, BarChart2, Download, Trash2, RefreshCw, Settings, Play, Flower2, Sun, Leaf, Snowflake, Dices, Pause, Music, X as XIcon, Award, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';
import { normalizeAppSettings } from '@/lib/appSettings';
import SeasonalDecor from '@/components/SeasonalDecor';
import SeasonalTree from '@/components/SeasonalTree';
import DetailModal from './DetailModal';
import VisualSettingsModal from './VisualSettingsModal';
import LibraryView from './LibraryView';
import StatsView from './StatsView';
import GalleryDashboard from '@/gallery/GalleryDashboard';
import { recordToMovie } from '@/gallery/adapters';
import type { Movie } from '@/gallery/types';
import type { WatchRecord, AppSettings } from '@/types';

const defaultFilter: LibraryFilter = {
  platform: 'all',
  sort: 'desc',
  minProgress: null,
  keyword: '',
  ratingFilter: 'all',
  minUserRating: null,
  favoriteFilter: 'all',
  matchFilter: 'all',
};

export default function VisualApp() {
  const { theme, setTheme } = useTheme();
  const {
    records,
    settings,
    tmdbStatus,
    setTmdbStatus,
    isMatching,
    load,
    clearRecords,
    updateFeedback,
    updateMeta,
    startTmdbMatch,
    pauseTmdbMatch,
    isExtension,
  } = useVisualRecords();
  const [activeTab, setActiveTab] = useState<'library' | 'stats'>('library');
  const [filter, setFilter] = useState<LibraryFilter>(defaultFilter);
  const [detailRecord, setDetailRecord] = useState<WatchRecord | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [uiMode, setUiMode] = useState<'gallery' | 'classic'>(() => {
    try {
      const v = localStorage.getItem('ui_mode_visual');
      return v === 'classic' ? 'classic' : 'gallery';
    } catch {
      return 'gallery';
    }
  });

  const filtered = applyLibraryFilter(records, filter);
  const movies = useMemo(() => records.map(recordToMovie), [records]);

  const handleBack = useCallback(() => {
    if (isExtension) window.close();
  }, [isExtension]);

  const handleClear = useCallback(() => {
    if (!confirm('确定清空本地保存的所有观影记录吗？')) return;
    clearRecords();
  }, [clearRecords]);

  const handleExport = useCallback(() => {
    const csv = toCSV(records);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'records.csv';
    a.click();
    URL.revokeObjectURL(url);
  }, [records]);

  const handleSaveSettings = useCallback(
    (s: AppSettings) => {
      if (isExtension) chrome.storage.local.set({ settings: normalizeAppSettings(s) }, () => load());
    },
    [isExtension, load]
  );

  const handleSurpriseMe = useCallback(() => {
    const notFinished = filtered.filter((r) => {
      const p = r.progress_percent != null ? Number(r.progress_percent) : (r.raw_meta?.progress != null ? Number(r.raw_meta.progress) : 0);
      return p < 100;
    });
    const pool = notFinished.length > 0 ? notFinished : filtered;
    if (pool.length === 0) return;
    const randomRecord = pool[Math.floor(Math.random() * pool.length)];
    const duration = 3 * 1000;
    const animationEnd = Date.now() + duration;
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 100 };
    const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;
    const interval = setInterval(() => {
      const timeLeft = animationEnd - Date.now();
      if (timeLeft <= 0) return clearInterval(interval);
      const particleCount = 50 * (timeLeft / duration);
      confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } }));
      confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } }));
    }, 250);
    setDetailRecord(randomRecord);
  }, [filtered]);

  const handleThemeChange = useCallback((t: 'spring' | 'summer' | 'autumn' | 'winter') => {
    setTheme(t);
    const colors = {
      spring: ['#fbcfe8', '#f472b6', '#a7f3d0'],
      summer: ['#fef08a', '#facc15', '#60a5fa'],
      autumn: ['#fdba74', '#f97316', '#fcd34d'],
      winter: ['#e0f2fe', '#bae6fd', '#ffffff'],
    };
    confetti({
      particleCount: 40,
      spread: 60,
      origin: { y: 0.1, x: 0.8 },
      colors: colors[t],
      zIndex: 1000,
    });
  }, [setTheme]);

  const handleDetailUpdateFeedback = useCallback(
    (recordId: string, user_rating: number | null, user_review: string, favorite: boolean) => {
      setDetailRecord((prev) => {
        if (!prev || prev.id !== recordId) return prev;
        return {
          ...prev,
          user_rating,
          user_review,
          favorite,
        };
      });
      updateFeedback(recordId, user_rating, user_review, favorite);
    },
    [updateFeedback]
  );

  const handleDetailUpdateMeta = useCallback(
    (recordId: string, tmdb_meta: Partial<WatchRecord['tmdb_meta']>) => {
      setDetailRecord((prev) => {
        if (!prev || prev.id !== recordId) return prev;
        const patch = (tmdb_meta || {}) as Partial<NonNullable<WatchRecord['tmdb_meta']>>;
        const mergedMeta: NonNullable<WatchRecord['tmdb_meta']> = { ...(prev.tmdb_meta || {}) };
        if (patch.year !== undefined) mergedMeta.year = patch.year;
        if (patch.runtime !== undefined) mergedMeta.runtime = patch.runtime;
        if (patch.director !== undefined) mergedMeta.director = patch.director;
        if (patch.cast !== undefined) {
          mergedMeta.cast = Array.isArray(patch.cast) ? patch.cast : patch.cast ? [String(patch.cast)] : [];
        }
        if (patch.genres !== undefined) {
          mergedMeta.genres = Array.isArray(patch.genres) ? patch.genres : patch.genres ? [String(patch.genres)] : [];
        }
        if (patch.overview !== undefined) mergedMeta.overview = patch.overview;
        return {
          ...prev,
          tmdb_meta: mergedMeta,
        };
      });
      updateMeta(recordId, tmdb_meta);
    },
    [updateMeta]
  );

  const seasonIcons = {
    spring: <Flower2 size={20} />,
    summer: <Sun size={20} />,
    autumn: <Leaf size={20} />,
    winter: <Snowflake size={20} />,
  };

  const treeActivity = Math.min(0.95, 0.3 + records.length * 0.01);

  useEffect(() => {
    const css = ((settings.visualCss || settings.customCss) || '').trim();
    let el = document.getElementById('custom-css-inject');
    if (!css) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = 'custom-css-inject';
      document.head.appendChild(el);
    }
    el.textContent = css;
  }, [settings.visualCss, settings.customCss]);

  useEffect(() => {
    if (!detailRecord) return;
    const latest = records.find((r) => r.id === detailRecord.id);
    if (!latest) return;
    setDetailRecord(latest);
  }, [records, detailRecord]);

  useEffect(() => {
    const preset = settings.fontPreset || 'playful';
    const map = {
      playful: {
        sans: '"YouYuan","Comic Sans MS","Segoe UI Variable","Segoe UI","Microsoft YaHei UI",ui-sans-serif,system-ui,sans-serif',
        hand: '"Segoe Print","Comic Sans MS","YouYuan","Patrick Hand",cursive',
      },
      hand: {
        sans: '"M PLUS Rounded 1c","Nunito","Microsoft YaHei UI",ui-sans-serif,system-ui,sans-serif',
        hand: '"Patrick Hand","Segoe Print","Comic Sans MS",cursive',
      },
      system: {
        sans: 'system-ui,"Microsoft YaHei UI",ui-sans-serif,sans-serif',
        hand: 'system-ui,"Microsoft YaHei UI",ui-sans-serif,sans-serif',
      },
    } as const;
    const v = map[preset] || map.playful;
    let el = document.getElementById('font-preset-inject');
    if (!el) {
      el = document.createElement('style');
      el.id = 'font-preset-inject';
      document.head.appendChild(el);
    }
    el.textContent = `:root{--font-sans:${v.sans};--font-hand:${v.hand};}`;
  }, [settings.fontPreset]);

  type ToastItem = { id: string; title: string; desc?: string; kind: 'level' | 'achievement' | 'reward' | 'error' };
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const addToast = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = 't_' + Date.now() + '_' + Math.random().toString(16).slice(2, 8);
    setToasts((prev) => [{ id, ...t }, ...prev].slice(0, 4));
  }, []);

  const achievementState = useMemo(() => {
    const total = records.length;
    const withMeta = records.filter((r) => r.tmdb_meta).length;
    const ratedCount = records.filter((r) => r.user_rating != null).length;
    const favCount = records.filter((r) => r.favorite === true).length;
    const finishedCount = records.filter((r) => {
      const p = r.progress_percent != null ? Number(r.progress_percent) : (r.raw_meta?.progress != null ? Number(r.raw_meta.progress) : 0);
      return p >= 100;
    }).length;
    const achievements = [
      { id: 'first', title: '首次记录', done: total >= 1, reward: '称号「新芽观察者」' },
      { id: 'ten', title: '观影十部', done: total >= 10, reward: '配饰「小小徽章」' },
      { id: 'fifty', title: '观影五十部', done: total >= 50, reward: '称号「片单收藏家」' },
      { id: 'one_fifty', title: '观影一百五十部', done: total >= 150, reward: '配饰「银色边框」' },
      { id: 'three_hundred', title: '观影三百部', done: total >= 300, reward: '称号「影痴」' },
      { id: 'six_hundred', title: '观影六百部', done: total >= 600, reward: '配饰「金色边框」' },
      { id: 'one_thousand', title: '观影一千部', done: total >= 1000, reward: '称号「影史行者」' },

      { id: 'first_done', title: '首部完结', done: finishedCount >= 1, reward: '配饰「完结标识」' },
      { id: 'twenty_done', title: '二十部完结', done: finishedCount >= 20, reward: '称号「不烂尾」' },
      { id: 'eighty_done', title: '八十部完结', done: finishedCount >= 80, reward: '配饰「终章铭牌」' },
      { id: 'two_hundred_done', title: '两百部完结', done: finishedCount >= 200, reward: '称号「完结王」' },

      { id: 'collector_10', title: '收藏 10 部', done: favCount >= 10, reward: '配饰「心愿单」' },
      { id: 'collector_50', title: '收藏 50 部', done: favCount >= 50, reward: '称号「收藏家」' },
      { id: 'collector_200', title: '收藏 200 部', done: favCount >= 200, reward: '配饰「典藏柜」' },

      { id: 'rater_30', title: '评分 30 部', done: ratedCount >= 30, reward: '配饰「评分笔记」' },
      { id: 'rater_150', title: '评分 150 部', done: ratedCount >= 150, reward: '称号「口碑鉴定师」' },
      { id: 'rater_400', title: '评分 400 部', done: ratedCount >= 400, reward: '配饰「星级冠冕」' },

      { id: 'meta_50', title: '完成 50 条元数据匹配', done: withMeta >= 50, reward: '配饰「信息卡」' },
      { id: 'meta_200', title: '完成 200 条元数据匹配', done: withMeta >= 200, reward: '称号「考据党」' },
      { id: 'meta_600', title: '完成 600 条元数据匹配', done: withMeta >= 600, reward: '配饰「百科全书」' },

      {
        id: 'all_rounder',
        title: '全能玩家',
        done: total >= 300 && finishedCount >= 120 && ratedCount >= 150 && favCount >= 80 && withMeta >= 250,
        reward: '称号「四季旅人」+ 配饰「玻璃王冠」',
      },
    ];
    const completed = achievements.filter((a) => a.done).map((a) => a.id);
    const xp = total * 10 + finishedCount * 20 + ratedCount * 5 + favCount * 5 + withMeta * 2;
    const thresholds = [0, 300, 800, 1500, 2500, 4000, 6000, 8500, 11500, 15000, 19000];
    const names = ['新芽', '幼苗', '小树', '繁枝', '繁茂', '结实', '常青', '林冠', '森林', '四季'];
    let level = 1;
    for (let i = 0; i < thresholds.length; i++) if (xp >= thresholds[i]) level = i + 1;
    const cappedLevel = Math.min(level, names.length);
    const name = names[cappedLevel - 1] || names[names.length - 1];
    return { completed, xp, level: cappedLevel, title: name, stats: { total, withMeta, ratedCount, favCount, finishedCount }, achievements };
  }, [records]);

  useEffect(() => {
    const progressKey = 'achievement_progress_v1';
    const shownKey = 'achievement_toast_shown_v1';
    const rewardKey = 'achievement_rewards_v1';
    const isExt = typeof chrome !== 'undefined' && !!chrome.storage?.local;
    const read = (): Promise<{ prev: { completed: string[]; level: number; xp: number } | null; shown: { completed: string[]; level: number } | null; rewards: { unlocked: string[] } | null }> =>
      new Promise((resolve) => {
        if (!isExt) {
          let prev: any = null;
          let shown: any = null;
          let rewards: any = null;
          try { prev = JSON.parse(localStorage.getItem(progressKey) || 'null'); } catch {}
          try { shown = JSON.parse(localStorage.getItem(shownKey) || 'null'); } catch {}
          try { rewards = JSON.parse(localStorage.getItem(rewardKey) || 'null'); } catch {}
          resolve({ prev, shown, rewards });
          return;
        }
        chrome.storage.local.get([progressKey, shownKey, rewardKey], (res) => resolve({ prev: res?.[progressKey] || null, shown: res?.[shownKey] || null, rewards: res?.[rewardKey] || null }));
      });
    const writeProgress = (v: { completed: string[]; level: number; xp: number }) => {
      if (!isExt) { localStorage.setItem(progressKey, JSON.stringify(v)); return; }
      chrome.storage.local.set({ [progressKey]: v }, () => {});
    };
    const writeShown = (v: { completed: string[]; level: number }) => {
      if (!isExt) { localStorage.setItem(shownKey, JSON.stringify(v)); return; }
      chrome.storage.local.set({ [shownKey]: v }, () => {});
    };
    const writeRewards = (v: { unlocked: string[] }) => {
      if (!isExt) { localStorage.setItem(rewardKey, JSON.stringify(v)); return; }
      chrome.storage.local.set({ [rewardKey]: v }, () => {});
    };

    read().then(({ prev, shown, rewards }) => {
      // 第一次初始化：不弹窗（避免历史数据一次性刷屏），但会记录“已展示”
      if (!shown) {
        writeShown({ completed: achievementState.completed, level: achievementState.level });
        writeProgress({ completed: achievementState.completed, level: achievementState.level, xp: achievementState.xp });
        if (!rewards) writeRewards({ unlocked: achievementState.completed });
        return;
      }

      const shownCompleted = new Set(shown.completed || []);
      const newOnes = achievementState.completed.filter((id) => !shownCompleted.has(id));
      const unlocked = new Set((rewards?.unlocked || []) as string[]);
      if (achievementState.level > (shown.level || 1)) {
        addToast({ kind: 'level', title: `等级提升 Lv${achievementState.level}`, desc: `称号更新：${achievementState.title}` });
        confetti({ particleCount: 40, spread: 70, origin: { y: 0.2, x: 0.85 }, zIndex: 2000 });
      }
      newOnes.forEach((id) => {
        const meta = (achievementState.achievements || []).find((x: any) => x.id === id);
        addToast({
          kind: 'achievement',
          title: `解锁成就：${meta?.title || id}`,
          desc: '太棒了，继续保持这个节奏！',
        });
        confetti({ particleCount: 22, spread: 55, origin: { y: 0.25, x: 0.85 }, zIndex: 2000 });
        if (meta?.reward && !unlocked.has(id)) {
          unlocked.add(id);
          addToast({ kind: 'reward', title: '获得奖励', desc: String(meta.reward) });
        }
      });

      if (newOnes.length || achievementState.level > (shown.level || 1)) {
        writeShown({ completed: Array.from(new Set([...(shown.completed || []), ...newOnes])), level: Math.max(shown.level || 1, achievementState.level) });
      }
      if (newOnes.length) writeRewards({ unlocked: Array.from(unlocked) });
      writeProgress({ completed: achievementState.completed, level: achievementState.level, xp: achievementState.xp });
    });
  }, [achievementState, addToast]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopBgm = useCallback(() => {
    const cur = audioRef.current;
    if (!cur) return;
    try { cur.pause(); } catch {}
    try { cur.currentTime = 0; } catch {}
    audioRef.current = null;
  }, []);
  const startBgm = useCallback(() => {
    if (audioRef.current) return;
    try {
      const src = (settings.bgmAudioDataUrl || '').trim();
      if (!src) throw new Error('请先在设置中上传音频');
      const audio = new Audio(src);
      audio.loop = true;
      audio.volume = Math.max(0, Math.min(1, Number(settings.bgmVolume ?? 0.2)));
      audio.preload = 'auto';
      audioRef.current = audio;
      audio.play().catch((e) => {
        audioRef.current = null;
        throw e;
      });
    } catch (e: any) {
      addToast({ kind: 'error', title: 'BGM 启动失败', desc: e?.message ? String(e.message) : '可能被浏览器阻止自动播放' });
    }
  }, [addToast, settings.bgmVolume, settings.bgmAudioDataUrl]);
  useEffect(() => {
    if (!settings.bgmEnabled) stopBgm();
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, Number(settings.bgmVolume ?? 0.2)));
    }
  }, [settings.bgmEnabled, settings.bgmVolume, stopBgm]);

  useEffect(() => {
    try {
      localStorage.setItem('ui_mode_visual', uiMode);
    } catch {}
  }, [uiMode]);

  const toggleUi = useCallback(() => {
    setUiMode((prev) => (prev === 'gallery' ? 'classic' : 'gallery'));
  }, []);

  const handleUpdateMovie = useCallback(
    (updatedMovie: Movie) => {
      const record = records.find((r) => r.id === updatedMovie.id);
      if (!record) return;
      const user_rating = updatedMovie.myRating > 0 ? updatedMovie.myRating : null;
      const user_review = updatedMovie.myReview || '';
      const favorite = updatedMovie.favorite === true;
      updateFeedback(record.id, user_rating, user_review, favorite);
      updateMeta(record.id, {
        year: updatedMovie.year || undefined,
        runtime: updatedMovie.duration || undefined,
        genres: updatedMovie.genre
          ? updatedMovie.genre
              .split(/[/｜|、,，]/g)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
        director: updatedMovie.director || undefined,
        cast: updatedMovie.actors?.length ? updatedMovie.actors : undefined,
        overview: updatedMovie.synopsis || undefined,
      });
    },
    [records, updateFeedback, updateMeta]
  );

  if (uiMode === 'gallery') {
    return (
      <>
        <div className="w-full min-h-screen relative">
          <div className="fixed top-4 right-4 z-[9999]">
            <button
              type="button"
              onClick={toggleUi}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-black text-white text-xs font-medium shadow-lg hover:bg-gray-800 transition-colors"
              title="切换到经典界面"
            >
              <Sparkles size={14} />
              经典界面
            </button>
          </div>
          <GalleryDashboard
            movies={movies}
            isMatching={isMatching}
            onToggleMatch={(status) => (status ? startTmdbMatch() : pauseTmdbMatch())}
            onExport={handleExport}
            onClear={handleClear}
            onOpenSettings={() => setSettingsOpen(true)}
            onUpdateMovie={handleUpdateMovie}
          />
        </div>

        <VisualSettingsModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          initialSettings={settings}
          onSave={handleSaveSettings}
          variant="gallery"
        />

        <div className="fixed top-4 right-4 z-[9999] space-y-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={cn(
                'toast-life pointer-events-auto w-[320px] max-w-[85vw] rounded-2xl border border-white/50 bg-white/75 backdrop-blur-md shadow-lg px-4 py-3',
                t.kind === 'error' ? 'text-red-700' : 'text-[var(--color-primary-text)]'
              )}
              onAnimationEnd={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{t.title}</div>
                  {t.desc && <div className="text-xs opacity-80 mt-0.5 leading-relaxed">{t.desc}</div>}
                </div>
                <button
                  type="button"
                  className="p-1 rounded-lg hover:bg-black/5"
                  onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                  aria-label="关闭提示"
                >
                  <XIcon size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <div id="visual-shell" className="w-full min-h-screen font-sans text-[var(--color-text)] flex flex-col relative overflow-hidden">
      <SeasonalDecor />
      <header className="sticky top-0 z-20 min-h-[72px] py-3 border-b border-[var(--color-border)] bg-[var(--color-card)]/80 backdrop-blur-md px-6 flex items-center justify-between shadow-sm flex-wrap gap-4">
        <div className="absolute left-0 top-0 bottom-0 w-48 overflow-hidden pointer-events-none opacity-40">
          <SeasonalTree activityLevel={treeActivity} compact />
        </div>
        <div className="flex items-center gap-6 flex-wrap relative z-10">
          <div
            className="flex items-center gap-3 cursor-pointer group"
            onClick={handleBack}
          >
            <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)] flex items-center justify-center text-[var(--color-primary-text)] shadow-lg group-hover:scale-105 transition-transform">
              <Play size={20} fill="currentColor" />
            </div>
            <div>
              <h1 className="font-bold text-2xl tracking-tight font-hand text-[var(--color-primary-text)]"></h1>
              <p className="text-xs opacity-60 font-medium tracking-wider uppercase">影视库</p>
            </div>
            <div className="ml-2 hidden md:block">
              <span className="text-xs px-2 py-1 rounded-full bg-white/40 border border-white/50 text-[var(--color-primary-text)] font-bold flex items-center gap-1">
                <Award size={14} />
                {achievementState.title} Lv{achievementState.level}
              </span>
            </div>
          </div>
          <nav className="flex items-center gap-2 bg-white/30 p-2 rounded-xl border border-white/40 backdrop-blur-sm ml-4">
            <button
              onClick={() => setActiveTab('library')}
              className={cn(
                'px-5 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2',
                activeTab === 'library' ? 'bg-white/80 shadow-sm text-[var(--color-primary-text)]' : 'opacity-60 hover:opacity-100'
              )}
            >
              <LayoutGrid size={16} />
              影视库
            </button>
            <button
              onClick={() => setActiveTab('stats')}
              className={cn(
                'px-5 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2',
                activeTab === 'stats' ? 'bg-white/80 shadow-sm text-[var(--color-primary-text)]' : 'opacity-60 hover:opacity-100'
              )}
            >
              <BarChart2 size={16} />
              统计
            </button>
          </nav>
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <button
            type="button"
            onClick={toggleUi}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-black/10 text-[var(--color-primary-text)] border border-white/40 hover:bg-black/15 shadow-sm min-h-[40px]"
            title="切换到 Gallery 新界面"
          >
            <Sparkles size={18} />
            Gallery
          </button>
          <div className="flex gap-2 bg-white/30 p-2 rounded-xl border border-white/40 backdrop-blur-sm">
            {(['spring', 'summer', 'autumn', 'winter'] as const).map((t) => (
              <button
                key={t}
                onClick={() => handleThemeChange(t)}
                className={cn(
                  'w-9 h-9 rounded-lg flex items-center justify-center transition-all hover:scale-110',
                  theme === t ? 'bg-white shadow-md text-[var(--color-primary)] scale-110 ring-2 ring-[var(--color-primary)]/20' : 'text-[var(--color-text)] opacity-60 hover:opacity-100 hover:bg-white/50'
                )}
                title={t}
              >
                {seasonIcons[t]}
              </button>
            ))}
          </div>
          <div className="h-8 w-px bg-[var(--color-border)]" />
          <button
            type="button"
            onClick={() => {
              if (typeof chrome !== 'undefined' && chrome.storage?.local) {
                // 先校验是否已上传音频，避免用户开启后无声
                if (!settings.bgmEnabled && !(settings.bgmAudioDataUrl || '').trim()) {
                  addToast({ kind: 'error', title: '未上传音频', desc: '请先在设置中上传 BGM 音频文件' });
                  chrome.storage.local.set({ settings: { ...settings, bgmEnabled: false } }, () => {});
                  return;
                }
                chrome.storage.local.set({ settings: { ...settings, bgmEnabled: !settings.bgmEnabled } }, () => {});
              }
              if (settings.bgmEnabled) {
                stopBgm();
                addToast({ kind: 'reward', title: 'BGM 已关闭' });
              } else {
                startBgm();
                addToast({ kind: 'reward', title: 'BGM 已开启', desc: '你可以在设置里调节音量' });
              }
            }}
            className={cn(
              'w-10 h-10 flex items-center justify-center rounded-xl transition-colors bg-white/50 backdrop-blur-sm border border-white/50 shadow-sm',
              settings.bgmEnabled ? 'text-[var(--color-primary)]' : 'text-[var(--color-text)] opacity-80 hover:opacity-100'
            )}
            title="背景音乐"
          >
            {settings.bgmEnabled ? <Music size={20} /> : <Music size={20} />}
          </button>
          {activeTab === 'library' && filtered.length > 0 && (
            <button
              onClick={handleSurpriseMe}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-[var(--color-accent)]/80 text-[var(--color-primary-text)] border border-white/40 hover:opacity-90 shadow-sm min-h-[40px]"
            >
              <Dices size={18} />
              Surprise Me!
            </button>
          )}
          {tmdbStatus && <span className="text-xs opacity-80 max-w-[180px] truncate" title={tmdbStatus}>{tmdbStatus}</span>}
          {isMatching ? (
            <button
              onClick={pauseTmdbMatch}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-200 shadow-sm min-h-[40px]"
            >
              <Pause size={16} />
              暂停匹配
            </button>
          ) : (
            <button
              onClick={startTmdbMatch}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-[var(--color-primary)] text-[var(--color-primary-text)] border border-transparent hover:opacity-90 shadow-sm min-h-[40px]"
            >
              <RefreshCw size={16} />
              TMDB 匹配
            </button>
          )}
          <button
            onClick={handleExport}
            className="w-10 h-10 flex items-center justify-center hover:bg-[var(--color-accent)] rounded-xl transition-colors bg-white/50 backdrop-blur-sm border border-white/50 shadow-sm"
            title="导出 CSV"
          >
            <Download size={20} />
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            className="w-10 h-10 flex items-center justify-center hover:bg-[var(--color-accent)] rounded-xl transition-colors bg-white/50 backdrop-blur-sm border border-white/50 shadow-sm"
          >
            <Settings size={20} />
          </button>
          <button
            onClick={handleClear}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm text-red-500 hover:bg-red-50 border border-red-200 min-h-[40px]"
          >
            <Trash2 size={16} />
            清空
          </button>
        </div>
      </header>

      <main className="flex-1 p-6 overflow-auto">
        <AnimatePresence mode="wait">
          {activeTab === 'library' ? (
            <LibraryView
              key="library"
              records={filtered}
              filter={filter}
              onFilterChange={setFilter}
              settings={settings}
              onSelectRecord={setDetailRecord}
            />
          ) : (
            <StatsView key="stats" records={records} />
          )}
        </AnimatePresence>
      </main>

      <DetailModal
        record={detailRecord}
        onClose={() => setDetailRecord(null)}
        onUpdateFeedback={handleDetailUpdateFeedback}
        onUpdateMeta={handleDetailUpdateMeta}
      />
      <VisualSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        initialSettings={settings}
        onSave={handleSaveSettings}
      />

      <div className="fixed top-4 right-4 z-[9999] space-y-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'toast-life pointer-events-auto w-[320px] max-w-[85vw] rounded-2xl border border-white/50 bg-white/75 backdrop-blur-md shadow-lg px-4 py-3',
              t.kind === 'error' ? 'text-red-700' : 'text-[var(--color-primary-text)]'
            )}
            onAnimationEnd={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">{t.title}</div>
                {t.desc && <div className="text-xs opacity-80 mt-0.5 leading-relaxed">{t.desc}</div>}
              </div>
              <button
                type="button"
                className="p-1 rounded-lg hover:bg-black/5"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                aria-label="关闭提示"
              >
                <XIcon size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
