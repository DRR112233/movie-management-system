export const PLATFORM_OPTIONS = [
  { value: 'all', label: '全部' },
  { value: 'tencent', label: '腾讯视频' },
  { value: 'iqiyi', label: '爱奇艺' },
  { value: 'youku', label: '优酷' },
  { value: 'mgtv', label: '芒果TV' },
] as const;

export const SUPPORTED_PLATFORM_VALUES: Set<string> = new Set(
  PLATFORM_OPTIONS.map((item) => item.value).filter((value) => value !== 'all')
);
