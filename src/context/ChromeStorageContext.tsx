import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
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
  const [settings, setSettingsState] = useState<AppSettings>(defaultSettings);
  const isExtension = typeof chrome !== 'undefined' && !!chrome.storage?.local;

  const loadRecords = useCallback((cb: (r: WatchRecord[]) => void) => {
    if (!isExtension) {
      cb([]);
      return;
    }
    chrome.storage.local.get(['records'], (res) => {
      const list = Array.isArray(res.records) ? res.records : [];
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
      cb(defaultSettings);
      return;
    }
    chrome.storage.local.get(['settings'], (res) => {
      const s = { ...defaultSettings, ...(res.settings || {}) };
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
      const next = { ...prev, ...updates };
      chrome.storage.local.set({ settings: next }, () => cb?.());
      return next;
    });
  }, [isExtension]);

  const setRecords = useCallback((arg: WatchRecord[] | ((prev: WatchRecord[]) => WatchRecord[])) => {
    if (typeof arg === 'function') {
      setRecordsState((prev) => {
        const next = arg(prev);
        if (isExtension) chrome.storage.local.set({ records: next });
        return next;
      });
    } else {
      setRecordsState(arg);
      if (isExtension) chrome.storage.local.set({ records: arg });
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
        if (changes.records?.newValue !== undefined) setRecordsState(changes.records.newValue as WatchRecord[]);
        if (changes.settings?.newValue !== undefined) setSettingsState({ ...defaultSettings, ...(changes.settings.newValue as object) });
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
