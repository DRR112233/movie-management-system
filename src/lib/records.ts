import type { WatchRecord } from '@/types';

function normalizeIqiyiUrl(record: WatchRecord): WatchRecord {
  if (!record || record.platform !== 'iqiyi' || !record.url) return record;
  const needSearch = /\/tvg\/|to_page_url|timestamp|\/s\?kw=/i.test(record.url);
  if (!needSearch) return record;
  const title = (record.title || '').trim().slice(0, 80);
  return {
    ...record,
    url: 'https://www.iqiyi.com/search/' + encodeURIComponent(title) + '.html',
  };
}

export function normalizeRecords(records: WatchRecord[] | null | undefined): WatchRecord[] {
  const list = Array.isArray(records) ? records : [];
  return list.map(normalizeIqiyiUrl);
}
