import React, { useEffect, useRef, useState, useMemo } from 'react';
import { motion } from 'motion/react';
import type { WatchRecord } from '@/types';
import { platformDisplayName } from '@/lib/platformLabels';
import { useTheme } from '@/context/ThemeContext';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

function useElementRect(ref: React.RefObject<HTMLElement>, id: string) {
  const [rect, setRect] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      setRect({ w, h });
      // #region agent log
      if (w <= 0 || h <= 0) {
        fetch('http://127.0.0.1:7937/ingest/9cce4214-2fb8-468b-a553-1bfe700a5544',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'f004d7'},body:JSON.stringify({sessionId:'f004d7',runId:'pre-fix',hypothesisId:'RC2',location:'src/visual/StatsView.tsx:rect',message:'chart rect invalid',data:{id,w,h},timestamp:Date.now()})}).catch(()=>{});
      }
      // #endregion
    };
    update();
    const ro = new ResizeObserver(() => update());
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, id]);
  return rect;
}

function extractYear(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === 'number' && v >= 1900 && v <= 2100) return String(v);
  const s = String(v).trim();
  const m = s.match(/\d{4}/);
  return m && parseInt(m[0], 10) >= 1900 && parseInt(m[0], 10) <= 2100 ? m[0] : null;
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const h = (hex || '').trim();
  const m = h.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return null;
  const raw = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  const raw6 = raw.length === 8 ? raw.slice(0, 6) : raw; // 忽略 alpha
  const r = parseInt(raw6.slice(0, 2), 16);
  const g = parseInt(raw6.slice(2, 4), 16);
  const b = parseInt(raw6.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
  return { r, g, b };
}

function cssColorToRgb(v: string): { r: number; g: number; b: number } | null {
  const s = (v || '').trim();
  if (!s) return null;
  if (s.startsWith('#')) return hexToRgb(s);
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (!m) return null;
  const r = Math.round(Number(m[1]));
  const g = Math.round(Number(m[2]));
  const b = Math.round(Number(m[3]));
  if (![r, g, b].every((n) => Number.isFinite(n) && n >= 0 && n <= 255)) return null;
  return { r, g, b };
}

function mixRgb(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }, t: number) {
  const k = clamp01(t);
  return {
    r: Math.round(a.r + (b.r - a.r) * k),
    g: Math.round(a.g + (b.g - a.g) * k),
    b: Math.round(a.b + (b.b - a.b) * k),
  };
}

function rgbToCss(c: { r: number; g: number; b: number }, alpha = 1) {
  const a = clamp01(alpha);
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

function rgbToHsl(c: { r: number; g: number; b: number }) {
  const r = c.r / 255;
  const g = c.g / 255;
  const b = c.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r:
        h = ((g - b) / d) % 6;
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  return { h, s, l };
}

function hslToRgb(h: number, s: number, l: number) {
  const C = (1 - Math.abs(2 * l - 1)) * s;
  const X = C * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - C / 2;
  let r1 = 0, g1 = 0, b1 = 0;
  if (h < 60) [r1, g1, b1] = [C, X, 0];
  else if (h < 120) [r1, g1, b1] = [X, C, 0];
  else if (h < 180) [r1, g1, b1] = [0, C, X];
  else if (h < 240) [r1, g1, b1] = [0, X, C];
  else if (h < 300) [r1, g1, b1] = [X, 0, C];
  else [r1, g1, b1] = [C, 0, X];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

interface StatsViewProps {
  records: WatchRecord[];
}

export default function StatsView({ records }: StatsViewProps) {
  const { theme } = useTheme();
  const [recommendLoading, setRecommendLoading] = useState(false);
  const [recommendList, setRecommendList] = useState<{ title: string; year?: string; reason?: string; poster_url?: string }[]>([]);
  const genreCardRef = useRef<HTMLDivElement | null>(null);
  const actorCardRef = useRef<HTMLDivElement | null>(null);
  const directorCardRef = useRef<HTMLDivElement | null>(null);
  const platformChartRef = useRef<HTMLDivElement | null>(null);
  const yearChartRef = useRef<HTMLDivElement | null>(null);
  const genreChartRef = useRef<HTMLDivElement | null>(null);
  const actorChartRef = useRef<HTMLDivElement | null>(null);
  const directorChartRef = useRef<HTMLDivElement | null>(null);

  const platformRect = useElementRect(platformChartRef as any, 'platform');
  const yearRect = useElementRect(yearChartRef as any, 'year');
  const genreRect = useElementRect(genreChartRef as any, 'genre');
  const actorRect = useElementRect(actorChartRef as any, 'actor');
  const directorRect = useElementRect(directorChartRef as any, 'director');

  const chartTheme = useMemo(() => {
    const root = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
    const primaryRaw = root?.getPropertyValue('--color-primary')?.trim() || '#86efac';
    const accentRaw = root?.getPropertyValue('--color-accent')?.trim() || '#fbcfe8';
    const border = root?.getPropertyValue('--color-border')?.trim() || 'rgba(0,0,0,0.08)';
    const text = root?.getPropertyValue('--color-text')?.trim() || '#4b5563';
    const white = { r: 255, g: 255, b: 255 };
    const primary = cssColorToRgb(primaryRaw) || { r: 134, g: 239, b: 172 };
    const accent = cssColorToRgb(accentRaw) || { r: 251, g: 207, b: 232 };
    // 更易区分的“主题柔和”调色板：基于 primary/accent 的色相，等距旋转生成 ≥ 8 色
    const base = rgbToHsl(mixRgb(primary, accent, 0.35));
    const palette = Array.from({ length: 8 }).map((_, i) => {
      const h = (base.h + i * 38) % 360;
      const s = Math.max(0.35, Math.min(0.55, base.s || 0.45));
      const l = 0.78; // 统一浅色，避免艳/深
      const rgb = hslToRgb(h, s, l);
      // 与白色再混一点，保持玻璃风
      const pastel = mixRgb(rgb, white, 0.18);
      return rgbToCss(pastel, 1);
    });
    const gridStroke = border.startsWith('rgba') || border.startsWith('#') ? border : 'rgba(0,0,0,0.08)';
    const tooltipStyle = {
      background: 'rgba(255,255,255,0.92)',
      borderRadius: 14,
      border: '1px solid rgba(255,255,255,0.65)',
      boxShadow: '0 18px 45px rgba(0,0,0,0.12)',
      color: text,
    };
    const tickStyle = { fill: text, fontSize: 12};
    const barMix = theme === 'spring' || theme === 'summer' ? 0.38 : 0.22;
    const primaryBar = rgbToCss(mixRgb(primary, white, barMix), 0.88);
    const accentBar = rgbToCss(mixRgb(accent, white, Math.max(0.18, barMix - 0.06)), 0.88);
    const barStroke = rgbToCss(mixRgb(primary, white, 0.08), 0.22);
    return { palette, gridStroke, tooltipStyle, tickStyle, primaryBar, accentBar, barStroke };
  }, [theme]);

  const stats = useMemo(() => {
    const total = records.length;
    const withMeta = records.filter((r) => r.tmdb_meta).length;
    const platformCounts: Record<string, number> = {};
    const genreCounts: Record<string, number> = {};
    const actorCounts: Record<string, number> = {};
    const directorCounts: Record<string, number> = {};
    const yearCounts: Record<string, number> = {};
    const ratedCount = records.filter((r) => typeof r.user_rating === 'number' && !Number.isNaN(r.user_rating)).length;
    const favCount = records.filter((r) => r.favorite === true).length;
    const finishedCount = records.filter((r) => {
      const p = r.progress_percent != null ? Number(r.progress_percent) : (r.raw_meta?.progress != null ? Number(r.raw_meta.progress) : 0);
      return p >= 100;
    }).length;

    // 🎬 计算总观看时长（分钟 -> 小时）
    // 仅统计已看完的记录（进度100%），使用 tmdb_meta.runtime 或默认 45 分钟
    let totalWatchMinutes = 0;
    records.forEach((r) => {
      const p = r.progress_percent != null ? Number(r.progress_percent) : (r.raw_meta?.progress != null ? Number(r.raw_meta.progress) : 0);
      if (p >= 100) {
        // 电影：使用 runtime；剧集：估算每集 45 分钟
        const runtime = r.tmdb_meta?.runtime;
        if (runtime && typeof runtime === 'number' && runtime > 0) {
          totalWatchMinutes += runtime;
        } else {
          totalWatchMinutes += 45; // 默认 45 分钟
        }
      } else if (p > 0) {
        // 未完成的按进度比例计算
        const runtime = r.tmdb_meta?.runtime || 45;
        totalWatchMinutes += Math.round(runtime * (p / 100));
      }
    });
    const totalWatchHours = Math.round(totalWatchMinutes / 60 * 10) / 10; // 保留一位小数

    records.forEach((r) => {
      const p = (r.platform || '').trim() || 'other';
      platformCounts[p] = (platformCounts[p] || 0) + 1;
      const genres = r.tmdb_meta?.genres || [];
      genres.forEach((g) => {
        const k = String(g).trim();
        if (k) genreCounts[k] = (genreCounts[k] || 0) + 1;
      });
      const cast = r.tmdb_meta?.cast || [];
      cast.forEach((name) => {
        const k = String(name).trim();
        if (k) actorCounts[k] = (actorCounts[k] || 0) + 1;
      });
      const dir = r.tmdb_meta?.director;
      if (dir && String(dir).trim()) {
        const k = String(dir).trim();
        directorCounts[k] = (directorCounts[k] || 0) + 1;
      }
      const y = extractYear(r.tmdb_meta?.year ?? r.raw_meta?.year ?? undefined);
      if (y) yearCounts[y] = (yearCounts[y] || 0) + 1;
    });
    const platformList = Object.entries(platformCounts).map(([key, count]: [string, number]) => ({
      key,
      label: platformDisplayName(key),
      count: Number(count) || 0,
    }));
    const genreList = Object.entries(genreCounts)
      .map(([key, count]: [string, number]) => ({ key, count: Number(count) || 0 }))
      .sort((a, b) => Number(b.count) - Number(a.count))
      .slice(0, 20);
    const actorList = Object.entries(actorCounts)
      .map(([key, count]: [string, number]) => ({ key, count: Number(count) || 0 }))
      .sort((a, b) => Number(b.count) - Number(a.count))
      .slice(0, 10);
    const directorList = Object.entries(directorCounts)
      .map(([key, count]: [string, number]) => ({ key, count: Number(count) || 0 }))
      .sort((a, b) => Number(b.count) - Number(a.count))
      .slice(0, 10);
    const yearList = Object.entries(yearCounts)
      .map(([key, count]: [string, number]) => ({ key, count: Number(count) || 0 }))
      .sort((a, b) => Number(a.key) - Number(b.key));
    const maxPlatform = Math.max(1, ...platformList.map((x) => x.count));
    const maxGenre = Math.max(1, ...genreList.map((x) => x.count));
    return {
      total,
      withMeta,
      platformList,
      genreList,
      actorList,
      directorList,
      yearList,
      ratedCount,
      favCount,
      finishedCount,
      totalWatchHours,
      maxPlatform,
      maxGenre,
    };
  }, [records]);

  useEffect(() => {
    try {
      const topGenre = stats.genreList.slice(0, 10).map((x) => x.key);
      const topActor = stats.actorList.slice(0, 10).map((x) => x.key);
      const topDirector = stats.directorList.slice(0, 10).map((x) => x.key);
      const data = {
        genreMax: Math.max(0, ...topGenre.map((s) => String(s).length)),
        actorMax: Math.max(0, ...topActor.map((s) => String(s).length)),
        directorMax: Math.max(0, ...topDirector.map((s) => String(s).length)),
        genreCardW: genreCardRef.current?.clientWidth ?? null,
        actorCardW: actorCardRef.current?.clientWidth ?? null,
        directorCardW: directorCardRef.current?.clientWidth ?? null,
      };
      // #region agent log
      fetch('http://127.0.0.1:7937/ingest/9cce4214-2fb8-468b-a553-1bfe700a5544',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'f004d7'},body:JSON.stringify({sessionId:'f004d7',runId:'pre-fix',hypothesisId:'C1',location:'src/visual/StatsView.tsx:measure',message:'label lengths + card widths',data,timestamp:Date.now()})}).catch(()=>{});
      // #endregion
    } catch {}
  }, [stats.genreList, stats.actorList, stats.directorList]);

  useEffect(() => {
    const nodes: Array<{ id: string; el: HTMLDivElement | null }> = [
      { id: 'platform', el: platformChartRef.current },
      { id: 'year', el: yearChartRef.current },
      { id: 'genre', el: genreChartRef.current },
      { id: 'actor', el: actorChartRef.current },
      { id: 'director', el: directorChartRef.current },
    ];
    const snap = nodes.map(({ id, el }) => {
      const r = el?.getBoundingClientRect();
      return { id, w: r ? Math.round(r.width) : null, h: r ? Math.round(r.height) : null };
    });
    // #region agent log
    fetch('http://127.0.0.1:7937/ingest/9cce4214-2fb8-468b-a553-1bfe700a5544',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'f004d7'},body:JSON.stringify({sessionId:'f004d7',runId:'pre-fix',hypothesisId:'RC1',location:'src/visual/StatsView.tsx:chart-rects',message:'chart container rects',data:{snap},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
  }, []);

  const yAxisWidth = useMemo(() => {
    const maxLen = (arr: { key: string }[]) => Math.max(0, ...arr.slice(0, 10).map((x) => String(x.key || '').length));
    // 这里用更紧凑的字宽估计，并设置更小上限；全名仍可通过 Tooltip 查看
    const calc = (n: number) => Math.max(86, Math.min(100, 10 + n * 9));
    const genre = calc(maxLen(stats.genreList));
    const actor = calc(maxLen(stats.actorList));
    const director = calc(maxLen(stats.directorList));
    const shared = Math.max(genre, actor, director);
    // #region agent log
    fetch('http://127.0.0.1:7937/ingest/9cce4214-2fb8-468b-a553-1bfe700a5544',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'f004d7'},body:JSON.stringify({sessionId:'f004d7',runId:'pre-fix',hypothesisId:'AL1',location:'src/visual/StatsView.tsx:yAxisWidth',message:'yAxis widths computed',data:{genre,actor,director,shared},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    return { genre, actor, director, shared };
  }, [stats.genreList, stats.actorList, stats.directorList]);

  const achievements = useMemo(() => {
    const { total, ratedCount, favCount, finishedCount } = stats;
    return [
      { id: 'first', title: '首次记录', desc: '添加第一条观影记录', done: total >= 1 },
      { id: 'ten', title: '观影十部', desc: '累计记录 10 部影视', done: total >= 10 },
      { id: 'fifty', title: '观影五十部', desc: '累计记录 50 部影视', done: total >= 50 },
      { id: 'hundred', title: '百部达成', desc: '累计记录 100 部影视', done: total >= 100 },
      { id: 'first_done', title: '首部完结', desc: '完成第一部影视', done: finishedCount >= 1 },
      { id: 'ten_done', title: '十部完结', desc: '完成 10 部影视', done: finishedCount >= 10 },
      { id: 'collector', title: '收藏达人', desc: '收藏 5 部影视', done: favCount >= 5 },
      { id: 'rater', title: '评分达人', desc: '为 10 部影视评分', done: ratedCount >= 10 },
    ];
  }, [stats]);

  const growth = useMemo(() => {
    const xp =
      stats.total * 10 +
      stats.finishedCount * 20 +
      stats.ratedCount * 5 +
      stats.favCount * 5 +
      stats.withMeta * 2;
    // 与主页（VisualApp）一致，避免“等级不同步”
    const thresholds = [0, 300, 800, 1500, 2500, 4000, 6000, 8500, 11500, 15000, 19000];
    const names = ['新芽', '幼苗', '小树', '繁枝', '繁茂', '结实', '常青', '林冠', '森林', '四季'];
    let level = 1;
    for (let i = 0; i < thresholds.length; i++) {
      if (xp >= thresholds[i]) level = i + 1;
    }
    const cappedLevel = Math.min(level, names.length);
    const currentBase = thresholds[cappedLevel - 1] ?? 0;
    const next = thresholds[cappedLevel] ?? (currentBase + 500);
    const pct = Math.max(0, Math.min(100, Math.round(((xp - currentBase) / Math.max(1, next - currentBase)) * 100)));
    return {
      xp,
      level: cappedLevel,
      name: names[cappedLevel - 1] || names[names.length - 1],
      currentBase,
      next,
      pct,
      nextRemaining: Math.max(0, next - xp),
    };
  }, [stats]);

  const handleRecommend = () => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    setRecommendLoading(true);
    setRecommendList([]);
    const prefs = {
      nonce: Date.now(),
      genres: stats.genreList.slice(0, 8).map((x) => x.key),
      actors: [] as string[],
      directors: [] as string[],
      userRated: records
        .filter((r) => typeof r.user_rating === 'number' && !Number.isNaN(r.user_rating))
        .slice(0, 30)
        .map((r) => ({
          title: r.title || '',
          year: r.tmdb_meta?.year ? String(r.tmdb_meta.year) : '',
          user_rating: Number(r.user_rating),
        })),
      userFavorites: records
        .filter((r) => r.favorite)
        .slice(0, 30)
        .map((r) => ({
          title: r.title || '',
          year: r.tmdb_meta?.year ? String(r.tmdb_meta.year) : '',
        })),
      watchedTitles: records
        .filter((r) => (r.title || '').trim())
        .slice(0, 150)
        .map((r) => ({
          title: (r.title || '').trim(),
          year: r.tmdb_meta?.year ? String(r.tmdb_meta.year) : '',
        })),
    };
    chrome.runtime.sendMessage({ type: 'GET_RECOMMENDATIONS', preferences: prefs }, (res: { ok?: boolean; list?: { title: string; year?: string; reason?: string }[]; error?: string }) => {
      setRecommendLoading(false);
      if (res?.ok && Array.isArray(res.list) && res.list.length) {
        setRecommendList(res.list);
        res.list.forEach((item, i) => {
          chrome.runtime.sendMessage({ type: 'GET_POSTER_FOR_TITLE', title: item.title, year: item.year }, (r: { ok?: boolean; poster_url?: string }) => {
            if (r?.ok && r.poster_url)
              setRecommendList((prev) => {
                const next = [...prev];
                if (next[i]) next[i] = { ...next[i], poster_url: r.poster_url };
                return next;
              });
          });
        });
      } else {
        setRecommendList([{ title: res?.error || '暂无推荐，请先配置大模型 API Key 并完成部分元数据匹配' }]);
      }
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="max-w-4xl mx-auto space-y-6"
    >
      <div className="glass-card rounded-2xl p-5">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70 mb-4">成就</h2>
        <p className="text-xs text-[var(--color-text)] opacity-70 mb-4">持续记录观影，解锁更多成就</p>
        <div className="mb-4 rounded-xl border border-white/40 bg-white/25 p-4">
          <div className="flex items-baseline justify-between gap-3 flex-wrap">
            <div className="text-sm font-bold text-[var(--color-primary-text)]">
              成长等级 Lv{growth.level} · {growth.name}
            </div>
            <div className="text-xs text-[var(--color-text)] opacity-70">
              成长值 {growth.xp} · 距离下一阶段还差 {growth.nextRemaining}
            </div>
          </div>
          <div className="mt-3 h-2.5 bg-white/40 rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--color-primary)] rounded-full transition-all"
              style={{ width: growth.pct + '%' }}
            />
          </div>
          <div className="mt-2 text-[11px] text-[var(--color-text)] opacity-70">
            建议：多记录、完成进度、补全元数据与评分，会提升成长速度
          </div>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
          {achievements.map((a) => (
            <div
              key={a.id}
              className={`rounded-xl px-4 py-3 border transition-all ${
                a.done
                  ? 'bg-[var(--color-primary)]/20 border-[var(--color-primary)]/50 text-[var(--color-primary-text)]'
                  : 'bg-white/20 border-white/30 text-[var(--color-text)] opacity-60'
              }`}
            >
              <div className="font-bold text-sm">{a.title}</div>
              <div className="text-xs opacity-80 mt-0.5">{a.desc}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
        <div className="glass-card rounded-2xl p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70 mb-3">总览</h2>
          <div className="flex gap-6 flex-wrap">
            <div>
              <div className="text-2xl font-bold text-[var(--color-primary-text)]">{stats.total}</div>
              <div className="text-xs text-[var(--color-text)] opacity-70">总记录</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-[var(--color-primary-text)]">{stats.withMeta}</div>
              <div className="text-xs text-[var(--color-text)] opacity-70">已匹配元数据</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-[var(--color-primary-text)]">{stats.finishedCount}</div>
              <div className="text-xs text-[var(--color-text)] opacity-70">已看完</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-[var(--color-primary-text)]">{stats.totalWatchHours}<span className="text-base font-normal opacity-70">h</span></div>
              <div className="text-xs text-[var(--color-text)] opacity-70">观看时长</div>
            </div>
          </div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70 mb-3">收藏与评分</h2>
          <div className="flex gap-6 flex-wrap">
            <div>
              <div className="text-2xl font-bold text-[var(--color-primary-text)]">{stats.ratedCount}</div>
              <div className="text-xs text-[var(--color-text)] opacity-70">已评分</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-[var(--color-primary-text)]">{stats.favCount}</div>
              <div className="text-xs text-[var(--color-text)] opacity-70">收藏</div>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70 mb-3">平台记录占比</h2>
        {stats.platformList.length === 0 ? (
          <p className="text-sm text-[var(--color-text)] opacity-70">暂无数据</p>
        ) : (
          <div ref={platformChartRef} className="h-64 min-h-[256px] min-w-0">
            {platformRect.w > 0 && platformRect.h > 0 ? (
              <PieChart width={platformRect.w} height={platformRect.h}>
                  <Pie
                    data={stats.platformList}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={70}
                    paddingAngle={4}
                  >
                    {stats.platformList.map((entry, index) => (
                      <Cell key={entry.key} fill={chartTheme.palette[index % chartTheme.palette.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={chartTheme.tooltipStyle as any}
                    formatter={(value: any) => {
                      const n = Number(value) || 0;
                      const pct = stats.total ? Math.round((n / stats.total) * 100) : 0;
                      return [`${n} 条（${pct}%）`, ''];
                    }}
                    labelFormatter={(label: any) => String(label)}
                  />
                  <Legend
                    verticalAlign="bottom"
                    height={40}
                    formatter={(value: any) => (
                      <span style={{ color: 'var(--color-text)', fontSize: 12, opacity: 0.85 }}>{String(value)}</span>
                    )}
                  />
              </PieChart>
            ) : (
              <div className="w-full h-full rounded-xl bg-white/20 border border-white/30" />
            )}
          </div>
        )}
      </div>

      <div ref={genreCardRef} className="glass-card rounded-2xl p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70 mb-3">最喜欢的类型</h2>
          {stats.genreList.length === 0 ? (
            <p className="text-sm text-[var(--color-text)] opacity-70">暂无数据，请先进行元数据匹配</p>
          ) : (
            <div ref={genreChartRef} className="h-80 min-h-[320px] min-w-0">
              {genreRect.w > 0 && genreRect.h > 0 ? (
                <BarChart
                    width={genreRect.w}
                    height={genreRect.h}
                    data={stats.genreList.slice(0, 10)}
                    layout="vertical"
                    margin={{ left: yAxisWidth.shared + 8, right: 16, top: 8, bottom: 8 }}
                  >
                    <CartesianGrid stroke={chartTheme.gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis type="number" allowDecimals={false} tick={chartTheme.tickStyle} />
                  <YAxis type="category" dataKey="key" width={yAxisWidth.shared} tick={chartTheme.tickStyle} interval={0} />
                    <Tooltip contentStyle={chartTheme.tooltipStyle as any} formatter={(value: any) => [`${Number(value) || 0} 次`, '出现次数']} />
                    <Bar dataKey="count" fill={chartTheme.primaryBar} stroke={chartTheme.barStroke} strokeWidth={1} radius={10} />
                  </BarChart>
              ) : (
                <div className="w-full h-full rounded-xl bg-white/20 border border-white/30" />
              )}
            </div>
          )}
      </div>

      <div ref={actorCardRef} className="glass-card rounded-2xl p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70 mb-3">最喜欢的演员</h2>
          {stats.actorList.length === 0 ? (
            <p className="text-sm text-[var(--color-text)] opacity-70">暂无数据，请先完成部分元数据匹配</p>
          ) : (
            <div ref={actorChartRef} className="h-80 min-h-[320px] min-w-0">
              {actorRect.w > 0 && actorRect.h > 0 ? (
                <BarChart
                    width={actorRect.w}
                    height={actorRect.h}
                    data={stats.actorList.slice(0, 10)}
                    layout="vertical"
                    margin={{ left: yAxisWidth.shared + 8, right: 16, top: 8, bottom: 8 }}
                  >
                    <CartesianGrid stroke={chartTheme.gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis type="number" allowDecimals={false} tick={chartTheme.tickStyle} />
                  <YAxis type="category" dataKey="key" width={yAxisWidth.shared} tick={chartTheme.tickStyle} interval={0} />
                    <Tooltip contentStyle={chartTheme.tooltipStyle as any} formatter={(value: any) => [`${Number(value) || 0} 部`, '出现次数']} />
                    <Bar dataKey="count" fill={chartTheme.primaryBar} stroke={chartTheme.barStroke} strokeWidth={1} radius={10} />
                  </BarChart>
              ) : (
                <div className="w-full h-full rounded-xl bg-white/20 border border-white/30" />
              )}
            </div>
          )}
      </div>

      <div ref={directorCardRef} className="glass-card rounded-2xl p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70 mb-3">最喜欢的导演</h2>
          {stats.directorList.length === 0 ? (
            <p className="text-sm text-[var(--color-text)] opacity-70">暂无数据，请先完成部分元数据匹配</p>
          ) : (
            <div ref={directorChartRef} className="h-80 min-h-[320px] min-w-0">
              {directorRect.w > 0 && directorRect.h > 0 ? (
                <BarChart
                    width={directorRect.w}
                    height={directorRect.h}
                    data={stats.directorList.slice(0, 10)}
                    layout="vertical"
                    margin={{ left: yAxisWidth.shared + 8, right: 16, top: 8, bottom: 8 }}
                  >
                    <CartesianGrid stroke={chartTheme.gridStroke} strokeDasharray="3 3" vertical={false} />
                    <XAxis type="number" allowDecimals={false} tick={chartTheme.tickStyle} />
                  <YAxis type="category" dataKey="key" width={yAxisWidth.shared} tick={chartTheme.tickStyle} interval={0} />
                    <Tooltip contentStyle={chartTheme.tooltipStyle as any} formatter={(value: any) => [`${Number(value) || 0} 部`, '出现次数']} />
                    <Bar dataKey="count" fill={chartTheme.primaryBar} stroke={chartTheme.barStroke} strokeWidth={1} radius={10} />
                  </BarChart>
              ) : (
                <div className="w-full h-full rounded-xl bg-white/20 border border-white/30" />
              )}
            </div>
          )}
      </div>

      <div className="glass-card rounded-2xl p-5">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70 mb-3">最常出现的年份</h2>
        {stats.yearList.length === 0 ? (
          <p className="text-sm text-[var(--color-text)] opacity-70">暂无数据</p>
        ) : (
          <div ref={yearChartRef} className="h-64 min-h-[256px] min-w-0">
            {yearRect.w > 0 && yearRect.h > 0 ? (
              <BarChart width={yearRect.w} height={yearRect.h} data={stats.yearList} margin={{ left: 8, right: 8, top: 8, bottom: 8 }}>
                  <CartesianGrid stroke={chartTheme.gridStroke} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="key" tick={chartTheme.tickStyle} />
                  <YAxis allowDecimals={false} tick={chartTheme.tickStyle} />
                  <Tooltip contentStyle={chartTheme.tooltipStyle as any} formatter={(value: any) => [`${Number(value) || 0} 部`, '数量']} />
                  <Bar dataKey="count" fill={chartTheme.primaryBar} stroke={chartTheme.barStroke} strokeWidth={1} radius={[8, 8, 0, 0]} />
                </BarChart>
            ) : (
              <div className="w-full h-full rounded-xl bg-white/20 border border-white/30" />
            )}
          </div>
        )}
      </div>

      <div className="glass-card rounded-2xl p-5">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--color-text)] opacity-70 mb-2">智能推荐</h2>
        <p className="text-xs text-[var(--color-text)] opacity-70 mb-3">根据你的观影偏好由大模型推荐可能喜欢的影视</p>
        <button
          type="button"
          onClick={handleRecommend}
          disabled={recommendLoading}
          className="hand-drawn-btn bg-[var(--color-primary)] text-[var(--color-primary-text)] px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {recommendLoading ? '推荐中…' : '根据我的偏好推荐'}
        </button>
        <ul className="mt-4 space-y-2">
          {recommendList.map((item, i) => (
            <li key={i} className="flex gap-3 items-start text-sm text-[var(--color-text)]">
              {item.poster_url ? (
                <img src={item.poster_url} alt="" className="w-12 aspect-[2/3] object-cover rounded-lg flex-shrink-0" />
              ) : (
                <div className="w-12 aspect-[2/3] bg-white/30 rounded-lg flex-shrink-0" />
              )}
              <div>
                <strong className="text-[var(--color-primary-text)]">{item.title}</strong>
                {item.year && <span className="opacity-70 ml-1">({item.year})</span>}
                {item.reason && <div className="text-xs opacity-70 mt-0.5">{item.reason}</div>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}
