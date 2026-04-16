import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { WatchRecord, AppSettings } from '@/types';
import { DEFAULT_SETTINGS, normalizeAppSettings } from '@/lib/appSettings';
import { normalizeRecords } from '@/lib/records';

interface ChromeStorageContextType {
  records: WatchRecord[];
  settings: AppSettings;
  setRecords: (r: WatchRecord[] | ((prev: WatchRecord[]) => WatchRecord[])) => void;
  loadRecords: (cb: (r: WatchRecord[]) => void) => void;
  saveRecords: (r: WatchRecord[], cb?: () => void) => void;
  loadSettings: (cb: (s: AppSettings) => void) => void;
  saveSettings: (s: Partial<AppSettings>, cb?: () => void) => void;
  isExtension: boolean;
}

const ChromeStorageContext = createContext<ChromeStorageContextType | undefined>(undefined);

function useChromeStorage() {
  const [records, setRecordsState] = useState<WatchRecord[]>([]);
  const [settings, setSettingsState] = useState<AppSettings>(DEFAULT_SETTINGS);
  const isExtension = typeof chrome !== 'undefined' && !!chrome.storage?.local;

  const loadRecords = useCallback((cb: (r: WatchRecord[]) => void) => {
    if (!isExtension) {
      cb([]);
      return;
    }
    chrome.runtime.sendMessage({ type: 'GET_RECORDS' }, (resp: { ok?: boolean; records?: WatchRecord[] }) => {
      if (chrome.runtime.lastError) {
        cb([]);
        return;
      }
      const list = resp?.ok ? normalizeRecords(resp.records) : [];
      setRecordsState(list);
      cb(list);
    });
  }, [isExtension]);

  const saveRecords = useCallback((list: WatchRecord[], cb?: () => void) => {
    if (!isExtension) {
      cb?.();
      return;
    }
    chrome.storage.local.set({ records: list }, () => {
      setRecordsState(list);
      cb?.();
    });
  }, [isExtension]);

  const loadSettings = useCallback((cb: (s: AppSettings) => void) => {
    if (!isExtension) {
      cb(DEFAULT_SETTINGS);
      return;
    }
    chrome.storage.local.get(['settings'], (res) => {
      const s = normalizeAppSettings(res.settings || {});
      setSettingsState(s);
      cb(s);
    });
  }, [isExtension]);

  const saveSettings = useCallback((updates: Partial<AppSettings>, cb?: () => void) => {
    if (!isExtension) {
      cb?.();
      return;
    }
    setSettingsState((prev) => {
      const next = normalizeAppSettings({ ...prev, ...updates });
      chrome.storage.local.set({ settings: next }, () => cb?.());
      return next;
    });
  }, [isExtension]);

  const setRecords = useCallback((arg: WatchRecord[] | ((prev: WatchRecord[]) => WatchRecord[])) => {
    if (typeof arg === 'function') {
      setRecordsState((prev) => {
        const next = normalizeRecords(arg(prev));
        if (isExtension) chrome.storage.local.set({ records: next });
        return next;
      });
    } else {
      const next = normalizeRecords(arg);
      setRecordsState(next);
      if (isExtension) chrome.storage.local.set({ records: next });
    }
  }, [isExtension]);

  useEffect(() => {
    loadRecords(() => {});
    loadSettings(() => {});
  }, [loadRecords, loadSettings]);

  useEffect(() => {
    if (!isExtension) return;
    const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'local') {
        if (changes.records?.newValue !== undefined) setRecordsState(normalizeRecords(changes.records.newValue as WatchRecord[]));
        if (changes.settings?.newValue !== undefined) setSettingsState(normalizeAppSettings(changes.settings.newValue as Partial<AppSettings>));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [isExtension]);

  return {
    records,
    settings,
    setRecords,
    loadRecords,
    saveRecords,
    loadSettings,
    saveSettings,
    isExtension,
  };
}

export function ChromeStorageProvider({ children }: { children: React.ReactNode }) {
  const value = useChromeStorage();
  return (
    <ChromeStorageContext.Provider value={value}>
      {children}
    </ChromeStorageContext.Provider>
  );
}

export function useChromeStorageContext() {
  const ctx = useContext(ChromeStorageContext);
  if (ctx === undefined) throw new Error('useChromeStorageContext must be used within ChromeStorageProvider');
  return ctx;
}
