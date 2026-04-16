/** 扩展内 platform 字段（slug）→ 界面展示用中文名 */
export const PLATFORM_DISPLAY_NAMES: Record<string, string> = {
  tencent: '腾讯视频',
  iqiyi: '爱奇艺',
  youku: '优酷',
  mgtv: '芒果TV',
  bilibili: '哔哩哔哩',
  bili: '哔哩哔哩',
  other: '其他',
};

export function platformDisplayName(platform: string | undefined | null): string {
  const raw = (platform ?? '').trim();
  if (!raw || raw === '—') return '—';
  if (raw === '未知平台') return '未知平台';
  const lower = raw.toLowerCase();
  if (PLATFORM_DISPLAY_NAMES[lower]) return PLATFORM_DISPLAY_NAMES[lower];
  return raw;
}
