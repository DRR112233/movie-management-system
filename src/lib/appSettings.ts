import type { AppSettings } from '@/types';

export const DEFAULT_SETTINGS: AppSettings = {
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

export function normalizeAppSettings(input?: Partial<AppSettings> | null): AppSettings {
  const raw = { ...DEFAULT_SETTINGS, ...(input || {}) } as AppSettings;
  const visualCss = (raw.visualCss || '').trim() ? raw.visualCss : raw.customCss;
  return {
    ...raw,
    visualCss,
    customCss: visualCss,
  };
}
