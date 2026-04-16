/**
 * TMDB API 封装：搜索与详情，带限速与缓存
 * 使用前需在扩展设置中填写 TMDB API Key（themoviedb.org 申请）
 */
(function(global){
  const DEFAULT_BASE = 'https://api.themoviedb.org/3';
  const IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';
  /** TMDB 约 40–50 次/秒，此处 50ms 约 20 次/秒，留余量避免 429 */
  const MIN_DELAY_MS = 50;
  // #region agent log (debug)
  function __dbg(payload){
    try{
      fetch('http://127.0.0.1:7937/ingest/9cce4214-2fb8-468b-a553-1bfe700a5544',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'0daf2d'},body:JSON.stringify({sessionId:'0daf2d',timestamp:Date.now(),runId:'tmdb-miss',...(payload||{})})}).catch(()=>{});
    }catch(e){}
  }
  // #endregion
  let lastError = null; // { status?: number, message?: string, baseHost?: string, usedProxy?: boolean }
  /** 若设置中填了 TMDB 代理 URL，则请求走代理；否则直连 api.themoviedb.org */
  async function getBase(){
    return new Promise(resolve => {
      if(typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local){
        chrome.storage.local.get(['settings'], res => {
          const raw = (res.settings && res.settings.tmdbProxyBaseUrl) ? String(res.settings.tmdbProxyBaseUrl).trim() : '';
          const url = raw.replace(/\/+$/, '');
          const hasProxy = !!url;
          // 兼容用户填了 .../3 或 .../3/ 的情况，避免拼成 /3/3
          const base = hasProxy ? (/(^|\/)3$/.test(url) ? url : (url + '/3')) : DEFAULT_BASE;
          __dbg({hypothesisId:'H2',location:'tmdb.js:getBase',message:'base resolved',data:{hasProxy,baseHost:(base||'').split('/')[2]||''}});
          resolve(base);
        });
      } else resolve(DEFAULT_BASE);
    });
  }
  let lastRequestTime = 0;
  const searchCache = new Map();
  const multiSearchCache = new Map();
  const detailsCache = new Map();
  let lastMultiDebug = { query: '', total: 0, movieTv: 0 };

  /** 与 TMDB 网站一致的查询规范化：Unicode 标准化、全角转半角、多余空格，避免抓来的标题有隐藏字符导致搜不到 */
  function normalizeQuery(s){
    if(!s || typeof s !== 'string') return '';
    return s
      .normalize('NFKC')
      .replace(/\u3000/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cacheKey(type, query, year, lang){
    return type + '|' + (query||'').trim().toLowerCase() + '|' + (year||'') + '|' + (lang||'zh-CN');
  }

  function delay(ms){
    return new Promise(r => setTimeout(r, ms));
  }

  async function throttle(){
    const now = Date.now();
    const elapsed = now - lastRequestTime;
    if(elapsed < MIN_DELAY_MS) await delay(MIN_DELAY_MS - elapsed);
    lastRequestTime = Date.now();
  }

  async function getApiKey(){
    return new Promise(resolve => {
      if(typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local){
        chrome.storage.local.get(['settings'], res => {
          const key = (res.settings && res.settings.tmdbApiKey) ? res.settings.tmdbApiKey.trim() : '';
          resolve(key);
        });
      } else resolve('');
    });
  }

  async function getAccessToken(){
    return new Promise(resolve => {
      if(typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local){
        chrome.storage.local.get(['settings'], res => {
          const t = (res.settings && res.settings.tmdbAccessToken) ? res.settings.tmdbAccessToken.trim() : '';
          resolve(t);
        });
      } else resolve('');
    });
  }

  function fetchViaBackground(url, headers){
    return new Promise((resolve, reject) => {
      try {
        if(typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return reject(new Error('no_runtime'));
        chrome.runtime.sendMessage({ type: 'HTTP_FETCH', url, headers }, (resp) => {
          if(chrome.runtime.lastError) { reject(new Error(chrome.runtime.lastError.message)); return; }
          if(resp && resp.ok) resolve(resp);
          else reject(new Error((resp && resp.error) ? String(resp.error) : 'bg_fetch_failed'));
        });
      } catch(e){ reject(e); }
    });
  }

  async function fetchJson(url, retried, retried429){
    await throttle();
    const headers = { 'Accept': 'application/json' };
    const token = await getAccessToken();
    if(token) headers['Authorization'] = 'Bearer ' + token;
    try {
      // 扩展页面环境：走 background 代请求，避免代理缺 CORS 头导致页面 fetch 被拦
      const inPage = typeof window !== 'undefined' && typeof document !== 'undefined';
      if(inPage && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage){
        const r = await fetchViaBackground(url, headers);
        if(r.status === 429 && !retried429) {
          await delay(2500);
          return fetchJson(url, retried, true);
        }
        if(r.status && r.status >= 400) {
          lastError = { status: r.status, message: 'TMDB ' + r.status, baseHost: (url||'').split('/')[2]||'' };
          throw new Error('TMDB ' + r.status);
        }
        try { return JSON.parse(r.text || '{}'); } catch { throw new Error('TMDB 返回非 JSON'); }
      }
      const res = await fetch(url, { method: 'GET', headers });
      if(res.status === 429 && !retried429) {
        await delay(2500);
        return fetchJson(url, retried, true);
      }
      if(!res.ok) {
        lastError = { status: res.status, message: 'TMDB ' + res.status, baseHost: (url||'').split('/')[2]||'' };
        throw new Error('TMDB ' + res.status);
      }
      return await res.json();
    } catch(e) {
      const msg = (e && e.message) ? String(e.message) : '';
      const isFetchErr = msg === 'Failed to fetch' || /failed to fetch|network|load/i.test(msg);
      if(isFetchErr && !retried) {
        await delay(800);
        return fetchJson(url, true, retried429);
      }
      lastError = lastError || { message: msg || 'unknown', baseHost: (url||'').split('/')[2]||'' };
      throw e;
    }
  }

  /**
   * 搜索电影或剧集
   * @param {'movie'|'tv'} type
   * @param {string} query 片名
   * @param {number|string} year 年份（可选）
   * @param {string} lang 语言，如 zh-CN、en-US（仅影响返回标题语言，不限制结果）
   * @returns {Promise<{id, title, year, poster_path, ...}[]>}
   */
  async function searchTMDB(type, query, year, lang){
    const [apiKey, token] = await Promise.all([getApiKey(), getAccessToken()]);
    if(!apiKey && !token) return [];
    const langCode = lang || 'zh-CN';
    const ck = cacheKey(type, query, year, langCode);
    if(searchCache.has(ck)) return searchCache.get(ck);
    const q = normalizeQuery(query||'');
    const params = new URLSearchParams({ query: q, language: langCode });
    if(apiKey) params.set('api_key', apiKey);
    if(year) params.set(type === 'movie' ? 'year' : 'first_air_date_year', String(year));
    __dbg({hypothesisId:'H7',location:'tmdb.js:searchTMDB',message:'auth mode',data:{hasApiKey:!!apiKey,apiKeyLen:(apiKey||'').length,hasToken:!!token,tokenLen:(token||'').length,usesApiKeyParam:!!apiKey}});
    const base = await getBase();
    const url = base + '/search/' + type + '?' + params.toString();
    try {
      lastError = null;
      let data = null;
      try{
        data = await fetchJson(url);
      }catch(e){
        const msg = (e && e.message) ? String(e.message) : '';
        const is400 = msg.includes('TMDB 400');
        const isProxy = base !== DEFAULT_BASE;
        if(is400 && isProxy){
          __dbg({hypothesisId:'H2',location:'tmdb.js:searchTMDB',message:'proxy 400, retry direct',data:{type,lang:langCode}});
          data = await fetchJson(DEFAULT_BASE + '/search/' + type + '?' + params.toString());
        } else throw e;
      }
      const list = (data.results || []).slice(0, 10).map(r => ({
        id: r.id,
        title: type === 'movie' ? r.title : r.name,
        year: type === 'movie' ? (r.release_date && r.release_date.slice(0,4)) : (r.first_air_date && r.first_air_date.slice(0,4)),
        poster_path: r.poster_path,
        overview: r.overview,
        vote_average: r.vote_average
      }));
      __dbg({hypothesisId:'H1',location:'tmdb.js:searchTMDB',message:'search ok',data:{type,lang:langCode,queryLen:q.length,hasYear:!!year,results:(data.results||[]).length,top10:list.length}});
      searchCache.set(ck, list);
      return list;
    } catch(e) {
      __dbg({hypothesisId:'H1',location:'tmdb.js:searchTMDB',message:'search failed',data:{type,lang:langCode,queryLen:(String(query||'')).length,hasYear:!!year,err:(e&&e.message)||String(e||'')}});
      return [];
    }
  }

  /**
   * 多类型搜索（与 TMDB 网站搜索一致），返回电影+剧集混合结果，取第一条电影或剧集
   * @param {string} query 片名
   * @param {string} lang 如 zh-CN、en-US
   * @returns {Promise<{tmdb_id, tmdb_type, tmdb_meta}|null>}
   */
  async function searchMulti(query, lang){
    const [apiKey, token] = await Promise.all([getApiKey(), getAccessToken()]);
    if(!apiKey && !token) return null;
    const q = normalizeQuery(query);
    if(!q) return null;
    const langCode = lang || 'zh-CN';
    const ck = 'multi|' + q.toLowerCase() + '|' + langCode;
    if(multiSearchCache.has(ck)) return multiSearchCache.get(ck);
    const params = new URLSearchParams({ query: q, language: langCode });
    if(apiKey) params.set('api_key', apiKey);
    __dbg({hypothesisId:'H7',location:'tmdb.js:searchMulti',message:'auth mode',data:{hasApiKey:!!apiKey,apiKeyLen:(apiKey||'').length,hasToken:!!token,tokenLen:(token||'').length,usesApiKeyParam:!!apiKey}});
    const base = await getBase();
    const url = base + '/search/multi?' + params.toString();
    try {
      lastError = null;
      let data = null;
      try{
        data = await fetchJson(url);
      }catch(e){
        const msg = (e && e.message) ? String(e.message) : '';
        const is400 = msg.includes('TMDB 400');
        const isProxy = base !== DEFAULT_BASE;
        if(is400 && isProxy){
          __dbg({hypothesisId:'H2',location:'tmdb.js:searchMulti',message:'proxy 400, retry direct',data:{lang:langCode}});
          data = await fetchJson(DEFAULT_BASE + '/search/multi?' + params.toString());
        } else throw e;
      }
      const raw = data.results || [];
      const list = raw.filter(r => r.media_type === 'movie' || r.media_type === 'tv');
      lastMultiDebug = { query: q, total: raw.length, movieTv: list.length };
      __dbg({hypothesisId:'H1',location:'tmdb.js:searchMulti',message:'multi ok',data:{lang:langCode,queryLen:q.length,total:raw.length,movieTv:list.length}});
      if(list.length === 0) return null;
      const first = list[0];
      const type = first.media_type;
      const meta = await getTMDBDetails(type, first.id);
      if(!meta) return null;
      const out = { tmdb_id: meta.tmdb_id, tmdb_type: type, tmdb_meta: meta };
      multiSearchCache.set(ck, out);
      return out;
    } catch(e) {
      lastMultiDebug = { query: q, total: -1, movieTv: -1, err: (e&&e.message)||'' };
      __dbg({hypothesisId:'H1',location:'tmdb.js:searchMulti',message:'multi failed',data:{lang:langCode,queryLen:q.length,err:(e&&e.message)||String(e||'')}});
      return null;
    }
  }

  /**
   * 获取电影或剧集详情（含演职员）
   * @param {'movie'|'tv'} type
   * @param {number} id TMDB id
   * @returns {Promise<{runtime, poster_path, genres, cast, director, overview, vote_average, ...}>}
   */
  async function getTMDBDetails(type, id){
    const [apiKey, token] = await Promise.all([getApiKey(), getAccessToken()]);
    if(!apiKey && !token) return null;
    const ck = type + '|' + id;
    if(detailsCache.has(ck)) return detailsCache.get(ck);
    const params = new URLSearchParams({ language: 'zh-CN', append_to_response: 'credits' });
    if(apiKey) params.set('api_key', apiKey);
    __dbg({hypothesisId:'H7',location:'tmdb.js:getTMDBDetails',message:'auth mode',data:{hasApiKey:!!apiKey,apiKeyLen:(apiKey||'').length,hasToken:!!token,tokenLen:(token||'').length,usesApiKeyParam:!!apiKey}});
    const base = await getBase();
    const url = base + '/' + type + '/' + id + '?' + params.toString();
    try {
      lastError = null;
      let data = null;
      try{
        data = await fetchJson(url);
      }catch(e){
        const msg = (e && e.message) ? String(e.message) : '';
        const is400 = msg.includes('TMDB 400');
        const isProxy = base !== DEFAULT_BASE;
        if(is400 && isProxy){
          __dbg({hypothesisId:'H2',location:'tmdb.js:getTMDBDetails',message:'proxy 400, retry direct',data:{type}});
          data = await fetchJson(DEFAULT_BASE + '/' + type + '/' + id + '?' + params.toString());
        } else throw e;
      }
      const credits = data.credits || {};
      const director = (credits.crew || []).find(c => c.job === 'Director');
      const cast = (credits.cast || []).slice(0, 5).map(c => c.name);
      const runtime = type === 'movie' ? data.runtime : (data.episode_run_time && data.episode_run_time[0]);
      const meta = {
        tmdb_id: data.id,
        tmdb_type: type,
        title: type === 'movie' ? data.title : data.name,
        year: type === 'movie' ? (data.release_date && data.release_date.slice(0,4)) : (data.first_air_date && data.first_air_date.slice(0,4)),
        runtime: runtime || null,
        poster_path: data.poster_path,
        poster_url: data.poster_path ? IMAGE_BASE + data.poster_path : null,
        genres: (data.genres || []).map(g => g.name),
        cast,
        director: director ? director.name : null,
        overview: data.overview || null,
        vote_average: data.vote_average != null ? data.vote_average : null
      };
      detailsCache.set(ck, meta);
      return meta;
    } catch(e) {
      return null;
    }
  }

  /**
   * 获取 TMDB 推荐列表（基于某个电影/剧集）
   * @param {'movie'|'tv'} type
   * @param {number|string} id TMDB id
   * @param {string} lang 语言，如 zh-CN
   * @returns {Promise<{id, title, year, poster_path, overview, vote_average}[]>}
   */
  async function getRecommendations(type, id, lang){
    const [apiKey, token] = await Promise.all([getApiKey(), getAccessToken()]);
    if(!apiKey && !token) return [];
    const langCode = lang || 'zh-CN';
    const params = new URLSearchParams({ language: langCode });
    if(apiKey) params.set('api_key', apiKey);
    const base = await getBase();
    const url = base + '/' + type + '/' + id + '/recommendations?' + params.toString();
    try{
      lastError = null;
      let data = null;
      try{
        data = await fetchJson(url);
      }catch(e){
        const msg = (e && e.message) ? String(e.message) : '';
        const is400 = msg.includes('TMDB 400');
        const isProxy = base !== DEFAULT_BASE;
        if(is400 && isProxy){
          data = await fetchJson(DEFAULT_BASE + '/' + type + '/' + id + '/recommendations?' + params.toString());
        } else throw e;
      }
      const list = (data && data.results ? data.results : []).slice(0, 20).map(r => ({
        id: r.id,
        title: type === 'movie' ? r.title : r.name,
        year: type === 'movie' ? (r.release_date && r.release_date.slice(0,4)) : (r.first_air_date && r.first_air_date.slice(0,4)),
        poster_path: r.poster_path,
        overview: r.overview,
        vote_average: r.vote_average
      })).filter(x => x && x.id && x.title);
      return list;
    }catch(e){
      return [];
    }
  }

  /** 从标题中解析年份，如 "成何体统 (2024)"、"某某 2023" */
  function parseYearFromTitle(title){
    if(!title || typeof title !== 'string') return null;
    const m = title.match(/[(（](\d{4})[)）]|(\d{4})\s*年|\s(20\d{2}|19\d{2})\s*$/);
    if(m) return parseInt(m[1] || m[2] || m[3], 10);
    return null;
  }

  /** 芒果 TV 标题常带「剧名 剧名名场面 描述」，只保留剧名用于 TMDB 搜索 */
  function stripMgtvTitle(title){
    if(!title || typeof title !== 'string') return '';
    const s = String(title).replace(/名场面.*$/, '').trim();
    const first = s.split(/\s+/)[0] || '';
    return first.length >= 1 ? first : s.slice(0, 20) || title;
  }

  /** 只保留「纯剧名」给 TMDB 搜：去掉年份、第N季、第N期、综艺等，TMDB 搜「舌尖上的中国 第一季」无结果，搜「舌尖上的中国」才有 */
  function stripTitleForSearch(title){
    if(!title || typeof title !== 'string') return title;
    let s = title
      .replace(/\s*[(（]\d{4}[)）]\s*$/, '')
      .replace(/\s*第?\s*\d+\s*季\s*$/, '')
      .replace(/\s*第?\s*\d+\s*期\s*$/, '')
      .replace(/\s*综艺\s*$/, '')
      .replace(/\s*特别篇\s*$/, '')
      .replace(/\s*番外\s*$/, '')
      .trim();
    while(s.length > 0){
      const next = s.replace(/\s*第?\s*\d+\s*季\s*$/, '').replace(/\s*第?\s*\d+\s*期\s*$/, '').replace(/\s*综艺\s*$/, '').trim();
      if(next === s) break;
      s = next;
    }
    return s || title;
  }

  /**
   * 根据标题和年份自动匹配一条记录：先搜电影，再搜剧集，取第一个结果并拉详情
   * @param {string} title
   * @param {number|string} year 可选；若未传则尝试从 title 解析
   * @param {string} platform 可选；为 mgtv 时会对标题做「名场面」等清洗，只保留剧名
   * @returns {Promise<{tmdb_id, tmdb_type, tmdb_meta}|null>}
   */
  async function matchOne(title, year, platform){
    const [apiKey, token] = await Promise.all([getApiKey(), getAccessToken()]);
    if(!apiKey && !token) return null;
    let rawTitle = (title||'').trim();
    if(platform === 'mgtv') rawTitle = stripMgtvTitle(rawTitle) || rawTitle;
    const cleanTitle = rawTitle.replace(/\s*[(（]\d{4}[)）]\s*$/, '').trim();
    const searchTitle = normalizeQuery(stripTitleForSearch(cleanTitle) || cleanTitle);
    if(!searchTitle) return null;
    let parsedYear = year != null && year !== '' ? parseInt(String(year), 10) : parseYearFromTitle(title);
    if(isNaN(parsedYear) || parsedYear < 1900) parsedYear = null;
    __dbg({hypothesisId:'H3',location:'tmdb.js:matchOne',message:'match start',data:{platform:platform||'',rawLen:rawTitle.length,searchLen:searchTitle.length,hasParsedYear:!!parsedYear}});

    function tryMatch(query, useYear, lang){
      const langCode = lang || 'zh-CN';
      return (async () => {
        const movieList = await searchTMDB('movie', query, useYear, langCode);
        if(movieList.length) {
          const meta = await getTMDBDetails('movie', movieList[0].id);
          if(meta) return { tmdb_id: meta.tmdb_id, tmdb_type: 'movie', tmdb_meta: meta };
        }
        const tvList = await searchTMDB('tv', query, useYear, langCode);
        if(tvList.length) {
          const meta = await getTMDBDetails('tv', tvList[0].id);
          if(meta) return { tmdb_id: meta.tmdb_id, tmdb_type: 'tv', tmdb_meta: meta };
        }
        return null;
      })();
    }

    // 只搜「纯剧名」searchTitle，绝不带「第一季」等后缀（TMDB 搜不到「舌尖上的中国 第一季」，只搜「舌尖上的中国」）
    let out = await searchMulti(searchTitle, 'zh-CN');
    if(!out) out = await searchMulti(searchTitle, 'en-US');
    if(!out) out = await tryMatch(searchTitle, null, 'zh-CN');
    if(!out && parsedYear) out = await tryMatch(searchTitle, parsedYear, 'zh-CN');
    __dbg({hypothesisId:'H3',location:'tmdb.js:matchOne',message:'match done',data:{got:!!(out&&out.tmdb_id),type:(out&&out.tmdb_type)||'',hasParsedYear:!!parsedYear}});
    return out;
  }

  global.TMDB = {
    searchTMDB,
    getTMDBDetails,
    getRecommendations,
    matchOne,
    stripMgtvTitle,
    getApiKey,
    getAccessToken,
    IMAGE_BASE,
    getLastMultiDebug: () => lastMultiDebug,
    getLastError: () => lastError
  };
})(typeof self !== 'undefined' ? self : this);
