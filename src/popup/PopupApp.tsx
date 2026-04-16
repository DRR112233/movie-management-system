import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { useChromeStorageContext } from '@/context/ChromeStorageContext';
import { Search, BarChart2, Download, Trash2, Plus, Play } from 'lucide-react';
import { motion } from 'motion/react';
import { platformDisplayName } from '@/lib/platformLabels';
import { cn } from '@/lib/utils';
import SeasonalDecor from '@/components/SeasonalDecor';
import SeasonalTree from '@/components/SeasonalTree';
import PosterImage from '@/components/PosterImage';
import GalleryPopup from '@/gallery/GalleryPopup';
import { recordToMovie } from '@/gallery/adapters';
import type { WatchRecord } from '@/types';

function formatDuration(sec: number | undefined) {
  if (sec == null || !sec) return '0分钟';
  const m = Math.floor(sec / 60);
  if (m < 60) return m + '分钟';
  return (m / 60).toFixed(1) + '小时';
}

function getDetail(r: WatchRecord): string {
  const epText = r.raw_meta?.ep_text;
  const epRaw = r.raw_meta?.ep;
  const totalRaw = r.total_episodes ?? r.total_ep ?? null;
  const totalValid = typeof totalRaw === 'number' && totalRaw >= 2 && totalRaw <= 2000;
  const prog = r.progress_percent ?? r.raw_meta?.progress ?? null;

  if (typeof epText === 'string' && epText.trim()) return epText.trim();
  if (typeof epRaw === 'string' && epRaw.trim()) {
    const m = epRaw.match(/第?\s*(\d+)\s*集/);
    if (m) return '第' + parseInt(m[1], 10) + '集' + (totalValid ? ' / 全' + totalRaw + '集' : '');
    return epRaw.trim();
  }
  if (typeof epRaw === 'number' && isFinite(epRaw))
    return '第' + epRaw + '集' + (totalValid ? ' / 全' + totalRaw + '集' : '');
  if (prog != null) return Math.round(parseFloat(String(prog))) + '%';
  return '-';
}

function applyFilters(
  records: WatchRecord[],
  opt: { platform: string; sort: string; keyword: string }
): WatchRecord[] {
  let list = records.slice();
  const supported = new Set(['tencent', 'iqiyi', 'mgtv']);
  if (opt.platform && opt.platform !== 'all' && supported.has(opt.platform))
    list = list.filter((r) => r.platform === opt.platform);
  if (opt.keyword?.trim()) {
    const kw = opt.keyword.trim().toLowerCase();
    list = list.filter((r) => (r.title || '').toLowerCase().includes(kw));
  }
  const dir = opt.sort === 'asc' ? 1 : -1;
  list.sort((a, b) => {
    const ta = a.watch_start ? new Date(a.watch_start).getTime() : 0;
    const tb = b.watch_start ? new Date(b.watch_start).getTime() : 0;
    return (ta - tb) * dir;
  });
  return list;
}

function exportCSV(records: WatchRecord[]) {
  if (!records?.length) {
    alert('没有数据可导出');
    return;
  }
  const header = ['id', 'platform', 'title', 'url', 'total_episodes', 'progress_percent', 'thumbnail_url', 'raw_meta'];
  const rows = records.map((r) =>
    header
      .map((h) => {
        let v = (r as unknown as Record<string, unknown>)[h];
        if (h === 'progress_percent' && (v == null)) v = (r.raw_meta?.progress as number) ?? v;
        if (typeof v === 'object') v = JSON.stringify(v);
        return '"' + String(v ?? '').replace(/"/g, '""') + '"';
      })
      .join(',')
  );
  const csv = '\uFEFF' + header.join(',') + '\n' + rows.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'watch_records.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function exportJSON(records: WatchRecord[]) {
  if (!records?.length) {
    alert('没有数据可导出');
    return;
  }
  const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'watch_records.json';
  a.click();
  URL.revokeObjectURL(url);
}

export default function PopupApp() {
  const { theme } = useTheme();
  const { records, loadRecords, saveRecords, settings, loadSettings, isExtension } = useChromeStorageContext();
  const [uiMode, setUiMode] = useState<'gallery' | 'classic'>(() => {
    try {
      const v = localStorage.getItem('ui_mode_popup');
      return v === 'classic' ? 'classic' : 'gallery';
    } catch {
      return 'gallery';
    }
  });
  const [platformFilter, setPlatformFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('desc');
  const [keyword, setKeyword] = useState('');
  const [exportFormat, setExportFormat] = useState<'csv' | 'json'>('csv');
  const [exportRange, setExportRange] = useState<'all' | 'platform'>('all');
  const [grabbing, setGrabbing] = useState(false);

  const filtered = applyFilters(records, {
    platform: platformFilter,
    sort: sortOrder,
    keyword,
  });

  const movies = useMemo(() => records.map(recordToMovie), [records]);

  useEffect(() => {
    loadSettings((s) => {
      setPlatformFilter(s.defaultPlatform || 'all');
      setSortOrder(s.defaultSort || 'desc');
    });
  }, [loadSettings]);

  useEffect(() => {
    try {
      localStorage.setItem('ui_mode_popup', uiMode);
    } catch {}
  }, [uiMode]);

  /** Gallery 模式：弹窗外围纯白；经典模式：恢复 html/body 季节渐变 */
  useEffect(() => {
    if (uiMode === 'gallery') {
      document.documentElement.style.setProperty('background', '#ffffff', 'important');
      document.body.style.setProperty('background', '#ffffff', 'important');
      document.body.classList.add('popup-entry');
    } else {
      document.documentElement.style.removeProperty('background');
      document.body.style.removeProperty('background');
      document.body.classList.remove('popup-entry');
    }
  }, [uiMode]);

  useEffect(() => {
    const el = document.getElementById('popup-shell');
    if (!el) return;
    const cs = getComputedStyle(el);
    const bodyCs = getComputedStyle(document.body);
    const htmlCs = getComputedStyle(document.documentElement);
    // #region agent log
    fetch('http://127.0.0.1:7937/ingest/9cce4214-2fb8-468b-a553-1bfe700a5544',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'f004d7'},body:JSON.stringify({sessionId:'f004d7',runId:'pre-fix',hypothesisId:'B1',location:'src/popup/PopupApp.tsx:style-snapshot',message:'popup frame computed styles',data:{borderWidth:cs.borderWidth,borderStyle:cs.borderStyle,borderColor:cs.borderColor,boxShadow:cs.boxShadow,borderRadius:cs.borderRadius,backgroundColor:cs.backgroundColor,bodyMargin:bodyCs.margin,bodyBg:bodyCs.backgroundColor,htmlBg:htmlCs.backgroundColor},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
  }, []);

  const totalCount = filtered.length;
  const progressVals = filtered
    .map((r) => r.progress_percent ?? r.raw_meta?.progress)
    .filter((v) => v != null && !isNaN(Number(v)));
  const avgProgress = progressVals.length
    ? Math.round(progressVals.reduce<number>((s, v) => s + Number(v), 0) / progressVals.length)
    : 0;
  const completedCount = filtered.filter(
    (r) => (r.progress_percent ?? (r.raw_meta?.progress as number) ?? 0) >= 100
  ).length;

  const handleClear = useCallback(() => {
    if (!confirm('确定清空所有记录？')) return;
    saveRecords([]);
  }, [saveRecords]);

  const handleExport = useCallback(() => {
    let data = records.slice();
    if (exportRange === 'platform' && platformFilter !== 'all')
      data = data.filter((r) => r.platform === platformFilter);
    const list = applyFilters(data, { platform: platformFilter, sort: sortOrder, keyword });
    if (exportFormat === 'json') exportJSON(list);
    else exportCSV(list);
  }, [records, exportFormat, exportRange, platformFilter, sortOrder, keyword]);

  const handleGrab = useCallback(() => {
    if (!isExtension || grabbing) return;
    setGrabbing(true);
    const btn = document.getElementById('btnGrabPage');
    const oldText = btn?.textContent;
    if (btn) {
      (btn as HTMLButtonElement).disabled = true;
      btn.textContent = '抓取中...';
    }
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];
      if (!tab) {
        setGrabbing(false);
        if (btn) {
          (btn as HTMLButtonElement).disabled = false;
          btn.textContent = oldText || '抓取当前页';
        }
        alert('未找到活动标签页');
        return;
      }
      const send = (attempt = 0) =>
        new Promise<{ data: WatchRecord | WatchRecord[] }>((resolve, reject) => {
          chrome.tabs.sendMessage(tab.id!, { type: 'EXTRACT_NOW' }, (resp) => {
            if (!chrome.runtime.lastError && resp?.data) resolve(resp);
            else reject(new Error(chrome.runtime.lastError?.message || 'no_response'));
          });
        });
      const inject = () =>
        new Promise<void>((resolve, reject) => {
          chrome.scripting.executeScript({ target: { tabId: tab.id! }, files: ['content_script.js'] }, () => {
            if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError!.message));
            else resolve();
          });
        });
      send()
        .then((resp) => {
          let recs = Array.isArray(resp.data) ? resp.data : [resp.data];
          recs = recs.map((r) => ({ ...r, id: r.id || 'r' + Date.now() + Math.random().toString(16).slice(2, 8) }));
          chrome.runtime.sendMessage({ type: 'SAVE_RECORDS', records: recs }, (res: { added?: number; skipped?: number } | undefined) => {
            setGrabbing(false);
            if (btn) {
              (btn as HTMLButtonElement).disabled = false;
              btn.textContent = oldText || '抓取当前页';
            }
            if (res) alert('已保存 ' + (res.added ?? 0) + ' 条，已存在 ' + (res.skipped ?? 0) + ' 条');
            loadRecords(() => {});
          });
        })
        .catch(async () => {
          try {
            await inject();
          } catch {
            setGrabbing(false);
            if (btn) {
              (btn as HTMLButtonElement).disabled = false;
              btn.textContent = oldText || '抓取当前页';
            }
            alert('注入内容脚本失败');
            return;
          }
          const delays = [150, 350, 700, 1200];
          for (let i = 0; i < delays.length; i++) {
            await new Promise((r) => setTimeout(r, delays[i]));
            try {
              const resp = await send(i + 1);
              let recs = Array.isArray(resp.data) ? resp.data : [resp.data];
              recs = recs.map((r) => ({ ...r, id: r.id || 'r' + Date.now() + Math.random().toString(16).slice(2, 8) }));
              chrome.runtime.sendMessage({ type: 'SAVE_RECORDS', records: recs }, () => {
                setGrabbing(false);
                if (btn) {
                  (btn as HTMLButtonElement).disabled = false;
                  btn.textContent = oldText || '抓取当前页';
                }
                loadRecords(() => {});
              });
              return;
            } catch {}
          }
          setGrabbing(false);
          if (btn) {
            (btn as HTMLButtonElement).disabled = false;
            btn.textContent = oldText || '抓取当前页';
          }
          alert('无法抓取，请刷新页面后重试');
        });
    });
  }, [isExtension, grabbing, loadRecords]);

  const openVisual = useCallback(() => {
    if (isExtension) chrome.tabs.create({ url: chrome.runtime.getURL('visual.html') });
  }, [isExtension]);

  const deleteRecord = useCallback(
    (id: string) => {
      const next = records.filter((r) => r.id !== id);
      saveRecords(next);
    },
    [records, saveRecords]
  );

  const openRecord = useCallback(
    (r: WatchRecord) => {
      if (r.url && isExtension) chrome.tabs.create({ url: r.url });
    },
    [isExtension]
  );

  const toggleUi = useCallback(() => {
    setUiMode((prev) => (prev === 'gallery' ? 'classic' : 'gallery'));
  }, []);

  if (uiMode === 'gallery') {
    return (
      <div className="w-full min-h-[600px] flex items-center justify-center bg-white">
        <GalleryPopup
          movies={movies}
          onOpenDashboard={openVisual}
          onSync={handleGrab}
          onExport={handleExport}
          onClear={handleClear}
          onSwitchToClassic={toggleUi}
        />
      </div>
    );
  }

  return (
    <div
      id="popup-shell"
      className="w-[380px] h-[600px] relative overflow-hidden font-sans text-[var(--color-text)] flex flex-col glass-panel rounded-[32px] border border-white/30"
    >
      <SeasonalDecor />
      <SeasonalTree activityLevel={Math.min(0.95, 0.3 + filtered.length * 0.02)} />

      <div className="relative h-40 z-10 -mt-2 flex items-end justify-center pb-2 overflow-visible">
        <div className="absolute top-4 right-4 z-20">
          <button
            type="button"
            onClick={toggleUi}
            className="px-3 py-1.5 rounded-full bg-black/70 text-white text-[10px] font-bold uppercase tracking-widest shadow-md hover:bg-black transition-colors"
            title="切换到 Gallery 新界面"
          >
            Gallery
          </button>
        </div>
        <div className="absolute top-4 left-4 flex flex-col items-start z-20">
          <h1 className="font-hand text-3xl font-bold flex items-center gap-2 text-[var(--color-primary-text)] drop-shadow-sm"></h1>
          <div className="text-xs font-medium px-2 py-1 rounded-full bg-white/40 border border-white/50 capitalize text-[var(--color-primary-text)] mt-1 backdrop-blur-sm">
            {theme}
          </div>
        </div>
        <div className="absolute top-20 left-8 flex flex-col items-center z-20">
          <div className="w-0.5 h-6 bg-[var(--color-primary-text)]/30 absolute -top-6 left-1/2 -translate-x-1/2" />
          <div className="w-11 h-11 rounded-full bg-white/70 border border-white/80 flex items-center justify-center shadow-sm backdrop-blur-md">
            <span className="font-hand font-bold text-lg text-[var(--color-primary-text)]">{totalCount}</span>
          </div>
          <span className="text-[10px] font-bold mt-1 bg-white/50 px-1.5 py-0.5 rounded-md text-[var(--color-primary-text)] backdrop-blur-sm">总数</span>
        </div>
        <div className="absolute top-14 left-32 flex flex-col items-center z-20">
          <div className="w-0.5 h-8 bg-[var(--color-primary-text)]/30 absolute -top-8 left-1/2 -translate-x-1/2" />
          <div className="w-11 h-11 rounded-full bg-white/70 border border-white/80 flex items-center justify-center shadow-sm backdrop-blur-md">
            <span className="font-hand font-bold text-lg text-[var(--color-primary-text)]">{avgProgress}%</span>
          </div>
          <span className="text-[10px] font-bold mt-1 bg-white/50 px-1.5 py-0.5 rounded-md text-[var(--color-primary-text)] backdrop-blur-sm">平均</span>
        </div>
        <div className="absolute top-10 left-56 flex flex-col items-center z-20">
          <div className="w-0.5 h-6 bg-[var(--color-primary-text)]/30 absolute -top-6 left-1/2 -translate-x-1/2" />
          <div className="w-11 h-11 rounded-full bg-white/70 border border-white/80 flex items-center justify-center shadow-sm backdrop-blur-md">
            <span className="font-hand font-bold text-lg text-[var(--color-primary-text)]">{completedCount}</span>
          </div>
          <span className="text-[10px] font-bold mt-1 bg-white/50 px-1.5 py-0.5 rounded-md text-[var(--color-primary-text)] backdrop-blur-sm">看完</span>
        </div>
      </div>

      <div className="relative z-10 px-4 py-3 flex gap-4 mt-2">
        <button
          id="btnGrabPage"
          onClick={handleGrab}
          disabled={!isExtension || grabbing}
          className="flex-1 hand-drawn-btn bg-[var(--color-primary)]/80 hover:bg-[var(--color-primary)] text-[var(--color-primary-text)] py-2.5 px-4 text-sm font-medium flex items-center justify-center gap-2 shadow-sm backdrop-blur-sm disabled:opacity-60 min-h-[40px]"
        >
          <Plus size={18} />
          <span className="font-hand text-lg">抓取当前页</span>
        </button>
        <button
          onClick={openVisual}
          className="flex-1 hand-drawn-btn bg-white/50 hover:bg-white/80 text-[var(--color-primary-text)] border border-white/60 py-2.5 px-4 text-sm font-medium flex items-center justify-center gap-2 shadow-sm backdrop-blur-sm min-h-[40px]"
        >
          <BarChart2 size={18} />
          <span className="font-hand text-lg">可视化</span>
        </button>
      </div>

      <div className="relative z-10 px-4 pb-3 flex flex-wrap gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 opacity-40" size={14} />
          <input
            type="text"
            placeholder="搜索标题…"
            className="w-full pl-8 pr-3 py-2 text-sm glass-input rounded-lg"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        <select
          className="text-sm glass-input px-3 py-2 cursor-pointer rounded-lg min-h-[36px]"
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value)}
        >
          <option value="all">全部</option>
          <option value="tencent">腾讯视频</option>
          <option value="iqiyi">爱奇艺</option>
          <option value="mgtv">芒果TV</option>
        </select>
        <select
          className="text-sm glass-input px-3 py-2 cursor-pointer rounded-lg min-h-[36px]"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
        >
          <option value="desc">最近优先</option>
          <option value="asc">最早优先</option>
        </select>
      </div>

      <div className="relative z-10 flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {filtered.length === 0 ? (
          <div className="text-center py-10 opacity-50 text-sm font-hand text-xl">暂无记录…</div>
        ) : (
          filtered.map((r) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card p-3.5 rounded-2xl flex gap-4 group relative cursor-default overflow-hidden"
            >
              <div className="w-14 flex-shrink-0">
                <PosterImage
                  src={r.tmdb_meta?.poster_url || r.thumbnail_url}
                  className="w-full"
                  showPlaceholderIcon={false}
                />
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <h3 className="font-bold text-sm truncate text-[var(--color-primary-text)] flex items-center gap-1">
                  {r.title || ''}
                  {r.tmdb_meta?.vote_average != null && (
                    <span className="text-[var(--color-accent)] text-xs font-medium">★ {Number(r.tmdb_meta.vote_average).toFixed(1)}</span>
                  )}
                </h3>
                <div className="text-xs opacity-70 mt-1">
                  {platformDisplayName(r.platform)} · {getDetail(r)}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => openRecord(r)}
                  className="p-1.5 hover:bg-[var(--color-primary)]/30 rounded-lg transition-colors"
                  title="打开"
                >
                  <Play size={14} />
                </button>
                <button
                  onClick={() => deleteRecord(r.id)}
                  className="p-1.5 hover:bg-red-100 hover:text-red-500 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                  title="删除"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </motion.div>
          ))
        )}
      </div>

      <div className="relative z-10 p-4 border-t border-[var(--color-border)] bg-white/20 backdrop-blur-md flex justify-between items-center flex-wrap gap-3">
        <button
          onClick={handleClear}
          className="text-xs text-red-500 hover:text-red-600 hover:underline flex items-center gap-1 font-medium"
        >
          <Trash2 size={12} /> 清空
        </button>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            className="text-xs glass-input px-2 py-1"
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as 'csv' | 'json')}
          >
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
          </select>
          <select
            className="text-xs glass-input px-2 py-1"
            value={exportRange}
            onChange={(e) => setExportRange(e.target.value as 'all' | 'platform')}
          >
            <option value="all">导出全部</option>
            <option value="platform">当前平台</option>
          </select>
          <button
            onClick={handleExport}
            className="text-xs flex items-center gap-1.5 opacity-90 hover:opacity-100 font-medium hand-drawn-btn bg-white/60 px-3 py-2 rounded-lg"
          >
            <Download size={12} /> 导出
          </button>
        </div>
      </div>
    </div>
  );
}
