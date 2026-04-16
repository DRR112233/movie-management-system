import { useState, useEffect, useCallback } from 'react';
import type { WatchRecord, AppSettings } from '@/types';

const defaultSettings: AppSettings = {
  defaultPlatform: 'all',
  defaultSort: 'desc',
  minProgress: '',
  metadataSource: 'tmdb',
  tmdbProxyBaseUrl: '',
  tmdbApiKey: '',
  tmdbAccessToken: '',
  llmProvider: 'deepseek',
  llmApiKey: '',
  llmBaseUrl: '',
  llmModel: 'gpt-3.5-turbo',
  customCss: '',
  visualCss: '',
  fontPreset: 'playful',
  bgmEnabled: false,
  bgmVolume: 0.2,
  bgmAudioDataUrl: '',
  bgmAudioName: '',
};

export function useVisualRecords() {
  const [records, setRecords] = useState<WatchRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [tmdbStatus, setTmdbStatus] = useState('');
  const isExtension = typeof chrome !== 'undefined' && !!chrome.storage?.local;

  const getRecords = useCallback((): Promise<WatchRecord[]> => {
    if (!isExtension) return Promise.resolve([]);
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        setTmdbStatus('');
        resolve([]);
      }, 8000);
      chrome.runtime.sendMessage({ type: 'GET_RECORDS' }, (resp: { ok?: boolean; records?: WatchRecord[] }) => {
        clearTimeout(t);
        if (chrome.runtime.lastError) {
          resolve([]);
          return;
        }
        if (resp?.ok && Array.isArray(resp.records)) {
          resolve(resp.records);
        } else resolve([]);
      });
    });
  }, [isExtension]);

  const load = useCallback(() => {
    getRecords().then((list) => {
      setRecords(list);
    });
    if (!isExtension) return;
    chrome.storage.local.get(['settings'], (res) => {
      const raw = { ...defaultSettings, ...(res.settings || {}) } as AppSettings;
      const visualCss = (raw.visualCss || '').trim() ? raw.visualCss : raw.customCss;
      setSettings({ ...raw, visualCss, customCss: visualCss });
    });
  }, [getRecords, isExtension]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!isExtension) return;
    const listener = (
      changes: Record<string, { newValue?: unknown }>,
      area: string
    ) => {
      if (area !== 'local') return;
      if (changes.records?.newValue !== undefined)
        setRecords(changes.records.newValue as WatchRecord[]);
      if (changes.settings?.newValue !== undefined)
        setSettings((prev) => {
          const raw = { ...defaultSettings, ...(changes.settings!.newValue as object) } as AppSettings;
          const visualCss = (raw.visualCss || '').trim() ? raw.visualCss : raw.customCss;
          return { ...raw, visualCss, customCss: visualCss };
        });
      if (changes.tmdb_progress?.newValue) {
        const p = changes.tmdb_progress.newValue as { current?: number; total?: number; matched?: number; failed?: number; title?: string };
        setTmdbStatus(
          `正在匹配：第 ${p.current ?? 0}/${p.total ?? 0} 条，已成功 ${p.matched ?? 0} 未命中 ${p.failed ?? 0} — ${(p.title ?? '').slice(0, 12)}${(p.title ?? '').length > 12 ? '…' : ''}`
        );
      }
      if (changes.tmdb_batch_result?.newValue) {
        const v = changes.tmdb_batch_result.newValue as { matched?: number; failed?: number; remaining?: number };
        setTmdbStatus(
          (v.remaining ?? 0) > 0
            ? `本批完成：成功 ${v.matched ?? 0}，未命中 ${v.failed ?? 0}；剩余 ${v.remaining ?? 0} 条`
            : `匹配完成：成功 ${v.matched ?? 0}，未命中 ${v.failed ?? 0}`
        );
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [isExtension]);

  const clearRecords = useCallback(() => {
    if (!isExtension) return;
    chrome.runtime.sendMessage({ type: 'CLEAR_RECORDS' }, (resp: { ok?: boolean }) => {
      if (chrome.runtime.lastError) return;
      if (resp?.ok) load();
    });
  }, [isExtension, load]);

  const updateFeedback = useCallback(
    (recordId: string, user_rating: number | null, user_review: string, favorite: boolean) => {
      if (!isExtension) return;
      chrome.runtime.sendMessage(
        { type: 'UPDATE_RECORD_FEEDBACK', recordId, user_rating, user_review, favorite },
        (resp: { ok?: boolean }) => {
          if (chrome.runtime.lastError) return;
          if (resp?.ok) load();
        }
      );
    },
    [isExtension, load]
  );

  const updateMeta = useCallback(
    (recordId: string, tmdb_meta: Partial<WatchRecord['tmdb_meta']>) => {
      if (!isExtension) return;
      chrome.runtime.sendMessage(
        { type: 'UPDATE_RECORD_META', recordId, tmdb_meta },
        (resp: { ok?: boolean }) => {
          if (chrome.runtime.lastError) return;
          if (resp?.ok) load();
        }
      );
    },
    [isExtension, load]
  );

  const startTmdbMatch = useCallback(() => {
    if (!isExtension) return;
    // #region agent log
    fetch('http://127.0.0.1:7937/ingest/9cce4214-2fb8-468b-a553-1bfe700a5544',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0daf2d'},body:JSON.stringify({sessionId:'0daf2d',runId:'tmdb-miss',hypothesisId:'H0',location:'src/visual/useVisualRecords.ts:startTmdbMatch',message:'start TMDB batch match',data:{hasProxy:!!(settings.tmdbProxyBaseUrl||'').trim(),metadataSource:settings.metadataSource||'',hasKey:!!(settings.tmdbApiKey||'').trim(),hasToken:!!(settings.tmdbAccessToken||'').trim(),recordsInUI:records.length},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    setTmdbStatus('正在自动匹配元数据…');
    chrome.storage.local.remove(['tmdb_progress'], () => {});
    chrome.runtime.sendMessage({ type: 'TMDB_BATCH_MATCH', limit: 200 }, (res: { ok?: boolean; matched?: number; failed?: number; remaining?: number; paused?: boolean }) => {
      // #region agent log
      fetch('http://127.0.0.1:7937/ingest/9cce4214-2fb8-468b-a553-1bfe700a5544',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0daf2d'},body:JSON.stringify({sessionId:'0daf2d',runId:'tmdb-miss',hypothesisId:'H0',location:'src/visual/useVisualRecords.ts:startTmdbMatch',message:'TMDB_BATCH_MATCH response',data:{hasRes:!!res,ok:!!res?.ok,matched:res?.matched??null,failed:res?.failed??null,remaining:res?.remaining??null,paused:!!res?.paused},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      if (chrome.runtime.lastError) {
        setTmdbStatus('匹配消息失败：' + (chrome.runtime.lastError.message || '请稍后重试'));
        load();
        return;
      }
      if (!res) {
        setTmdbStatus('匹配请求无响应');
        return;
      }
      if (!res.ok) {
        setTmdbStatus('请先在设置中填写 TMDB 或大模型 API Key');
        load();
        return;
      }
      if (res.paused) {
        setTmdbStatus('已暂停匹配');
        load();
        return;
      }
      setTmdbStatus(
        (res.remaining ?? 0) > 0
          ? `本批完成：成功 ${res.matched ?? 0}，未命中 ${res.failed ?? 0}；剩余 ${res.remaining ?? 0} 条`
          : `匹配完成：成功 ${res.matched ?? 0}，未命中 ${res.failed ?? 0}`
      );
      load();
    });
  }, [isExtension, load]);

  const pauseTmdbMatch = useCallback(() => {
    if (!isExtension) return;
    chrome.runtime.sendMessage({ type: 'TMDB_PAUSE_MATCH' }, () => {
      if (chrome.runtime.lastError) {
        setTmdbStatus('暂停失败：' + (chrome.runtime.lastError.message || ''));
        return;
      }
      setTmdbStatus('已暂停匹配');
      chrome.storage.local.remove(['tmdb_progress'], () => {});
      load();
    });
  }, [isExtension, load]);

  return {
    records,
    settings,
    tmdbStatus,
    setTmdbStatus,
    getRecords,
    load,
    clearRecords,
    updateFeedback,
    updateMeta,
    startTmdbMatch,
    pauseTmdbMatch,
    isExtension,
  };
}
