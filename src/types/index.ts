export type Theme = 'spring' | 'summer' | 'autumn' | 'winter';

export interface WatchRecord {
  id: string;
  platform: string;
  title: string;
  url?: string;
  watch_start?: string;
  duration_seconds?: number;
  progress_percent?: number;
  thumbnail_url?: string;
  raw_meta?: Record<string, unknown> & { progress?: number; ep?: string | number; ep_text?: string };
  total_episodes?: number;
  total_ep?: number;
  tmdb_id?: string | number;
  tmdb_meta?: {
    poster_url?: string;
    vote_average?: number;
    year?: string | number;
    runtime?: number;
    genres?: string[];
    director?: string;
    cast?: string[];
    overview?: string;
  };
  user_rating?: number | null;
  user_review?: string;
  favorite?: boolean;
}

export interface AppSettings {
  defaultPlatform: string;
  defaultSort: string;
  minProgress: string;
  metadataSource: string;
  tmdbProxyBaseUrl: string;
  tmdbApiKey: string;
  tmdbAccessToken: string;
  llmProvider: string;
  llmApiKey: string;
  llmBaseUrl: string;
  llmModel: string;
  /** 旧字段：已迁移到 visualCss */
  customCss: string;
  /** 仅作用于 visual 页面（影视库） */
  visualCss: string;
  /** 字体风格预设 */
  fontPreset: 'playful' | 'hand' | 'system';
  /** 背景音乐开关（visual 页面） */
  bgmEnabled: boolean;
  /** 背景音乐音量 0-1 */
  bgmVolume: number;
  /** 用户上传的音频（data URL） */
  bgmAudioDataUrl: string;
  /** 用户上传音频文件名（展示用） */
  bgmAudioName: string;
}
