import { useState, useEffect, useCallback } from 'react';
import type { WatchRecord, AppSettings } from '@/types';
import { DEFAULT_SETTINGS, normalizeAppSettings } from '@/lib/appSettings';
import { normalizeRecords } from '@/lib/records';

export function useVisualRecords() {
  const [records, setRecords] = useState<WatchRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [tmdbStatus, setTmdbStatus] = useState('');
  const [isMatching, setIsMatching] = useState(false);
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
          resolve(normalizeRecords(resp.records));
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
      setSettings(normalizeAppSettings(res.settings || {}));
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
        setRecords(normalizeRecords(changes.records.newValue as WatchRecord[]));
      if (changes.settings?.newValue !== undefined)
        setSettings(normalizeAppSettings(changes.settings!.newValue as Partial<AppSettings>));
      if (Object.prototype.hasOwnProperty.call(changes, 'tmdb_progress')) {
        const v = (changes.tmdb_progress as { newValue?: unknown })?.newValue;
        if (v) {
          setIsMatching(true);
          const p = v as { current?: number; total?: number; matched?: number; failed?: number; title?: string };
          setTmdbStatus(
            `正在匹配：第 ${p.current ?? 0}/${p.total ?? 0} 条，已成功 ${p.matched ?? 0} 未命中 ${p.failed ?? 0} — ${(p.title ?? '').slice(0, 12)}${(p.title ?? '').length > 12 ? '…' : ''}`
          );
        } else {
          setIsMatching(false);
        }
      }
      if (changes.tmdb_batch_result?.newValue) {
        setIsMatching(false);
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
    setIsMatching(true);
    setTmdbStatus('正在自动匹配元数据…');
    chrome.storage.local.remove(['tmdb_progress'], () => {});
    chrome.runtime.sendMessage({ type: 'TMDB_BATCH_MATCH', limit: 200 }, (res: { ok?: boolean; matched?: number; failed?: number; remaining?: number; paused?: boolean }) => {
      if (chrome.runtime.lastError) {
        setIsMatching(false);
        setTmdbStatus('匹配消息失败：' + (chrome.runtime.lastError.message || '请稍后重试'));
        load();
        return;
      }
      if (!res) {
        setIsMatching(false);
        setTmdbStatus('匹配请求无响应');
        return;
      }
      if (!res.ok) {
        setIsMatching(false);
        setTmdbStatus('请先在设置中填写 TMDB 或大模型 API Key');
        load();
        return;
      }
      if (res.paused) {
        setIsMatching(false);
        setTmdbStatus('已暂停匹配');
        load();
        return;
      }
      setIsMatching(false);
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
      setIsMatching(false);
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
    isMatching,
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
