// background worker (service worker)
importScripts('tmdb.js', 'llm-meta.js');

function __dbgLog(){ }
function __dbgLog2(){ }

chrome.runtime.onInstalled.addListener(()=>{
  console.log('观影助手 已安装');
});

function mergeMeta(existing, incoming){
    if(!incoming || typeof incoming !== 'object') return existing || {};
    const out = { ...(existing || {}) };
    const keys = ['overview','genres','cast','director','year','runtime','poster_path','poster_url','title','vote_average','tmdb_id','tmdb_type'];
    keys.forEach(k => {
      const v = incoming[k];
      if(v === undefined || v === null) return;
      const ex = out[k];
      const empty = ex === undefined || ex === null || ex === '' || (Array.isArray(ex) && ex.length === 0);
      if(empty && (v !== '' && v !== null && (Array.isArray(v) ? v.length > 0 : true))) out[k] = v;
    });
    return out;
  }

function normalizeRecords(records){
  return (Array.isArray(records) ? records : []).map((r) => {
    if (!r || r.platform !== 'iqiyi' || !r.url) return r;
    const needSearch = /\/tvg\/|to_page_url|timestamp|\/s\?kw=/i.test(r.url);
    if (!needSearch) return r;
    const title = (r.title || '').trim().slice(0, 80);
    return { ...r, url: 'https://www.iqiyi.com/search/' + encodeURIComponent(title) + '.html' };
  });
}

let recordsMutationQueue = Promise.resolve();

function getStoredRecords(){
  return new Promise((resolve) => {
    chrome.storage.local.get(['records'], (res) => {
      resolve(normalizeRecords(res.records || []));
    });
  });
}

function setStoredRecords(records){
  const next = normalizeRecords(records);
  return new Promise((resolve) => {
    chrome.storage.local.set({ records: next }, () => resolve(next));
  });
}

function updateStoredRecords(mutator){
  const task = recordsMutationQueue.then(async () => {
    const current = await getStoredRecords();
    const result = await mutator(current);
    if(result && typeof result === 'object' && Array.isArray(result.records)){
      const written = await setStoredRecords(result.records);
      return { ...result, records: written };
    }
    const written = await setStoredRecords(result);
    return { records: written };
  });
  recordsMutationQueue = task.catch(() => {});
  return task;
}

function mergeTmdbBatchIntoLatest(latestRecords, batchRecords){
  const batchMap = new Map(
    (Array.isArray(batchRecords) ? batchRecords : [])
      .filter((r) => r && r.id)
      .map((r) => [r.id, r])
  );

  return latestRecords.map((record) => {
    const batchRecord = batchMap.get(record.id);
    if(!batchRecord) return record;
    if(
      batchRecord.tmdb_id === record.tmdb_id &&
      batchRecord.tmdb_type === record.tmdb_type &&
      batchRecord.tmdb_status === record.tmdb_status &&
      JSON.stringify(batchRecord.tmdb_meta || {}) === JSON.stringify(record.tmdb_meta || {})
    ){
      return record;
    }
    return {
      ...record,
      tmdb_id: batchRecord.tmdb_id,
      tmdb_type: batchRecord.tmdb_type,
      tmdb_status: batchRecord.tmdb_status,
      tmdb_meta: batchRecord.tmdb_meta,
    };
  });
}

function persistBatchMatchedRecords(batchRecords){
  return updateStoredRecords((latestRecords) => ({
    records: mergeTmdbBatchIntoLatest(latestRecords, batchRecords),
  }));
}

function trimString(v){
  return String(v || '').trim();
}

function normalizeTestSettings(settings){
  return {
    metadataSource: trimString(settings?.metadataSource || 'tmdb'),
    tmdbProxyBaseUrl: trimString(settings?.tmdbProxyBaseUrl),
    tmdbApiKey: trimString(settings?.tmdbApiKey),
    tmdbAccessToken: trimString(settings?.tmdbAccessToken),
    llmProvider: trimString(settings?.llmProvider || 'deepseek'),
    llmApiKey: trimString(settings?.llmApiKey),
    llmBaseUrl: trimString(settings?.llmBaseUrl).replace(/\/+$/, ''),
    llmModel: trimString(settings?.llmModel || 'gpt-3.5-turbo'),
  };
}

function hasTmdbConfig(settings){
  return !!(trimString(settings.tmdbApiKey) || trimString(settings.tmdbAccessToken));
}

function hasLlmConfig(settings){
  if ((settings.llmProvider || 'deepseek') === 'custom') return !!trimString(settings.llmBaseUrl);
  return !!trimString(settings.llmApiKey);
}

function getTmdbBaseFromSettings(settings){
  const raw = trimString(settings.tmdbProxyBaseUrl);
  if (!raw) return 'https://api.themoviedb.org/3';
  return /(^|\/)3$/.test(raw) ? raw : raw + '/3';
}

async function testTmdbConnection(settings){
  const normalized = normalizeTestSettings(settings);
  if (!hasTmdbConfig(normalized)) throw new Error('TMDB 未配置：请填写 API Key 或 Access Token');
  const params = new URLSearchParams({ query: 'test', language: 'zh-CN' });
  if (normalized.tmdbApiKey) params.set('api_key', normalized.tmdbApiKey);
  const headers = { Accept: 'application/json' };
  if (normalized.tmdbAccessToken) headers.Authorization = 'Bearer ' + normalized.tmdbAccessToken;
  const res = await fetch(getTmdbBaseFromSettings(normalized) + '/search/movie?' + params.toString(), {
    method: 'GET',
    headers,
  });
  if (!res.ok) throw new Error('TMDB 请求失败：HTTP ' + res.status);
  const data = await res.json();
  if (!Array.isArray(data?.results)) throw new Error('TMDB 返回格式异常');
  if (data.results.length === 0) throw new Error('TMDB 请求成功但未返回有效结果');
  return true;
}

function getChatCompletionsUrl(provider, baseUrl){
  const builtIn = {
    deepseek: 'https://api.deepseek.com/chat/completions',
    moonshot: 'https://api.moonshot.ai/v1/chat/completions',
    zhipu: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
  };
  if (provider !== 'custom') return builtIn[provider] || builtIn.deepseek;
  const base = trimString(baseUrl).replace(/\/+$/, '');
  return (base.endsWith('/v1') ? base : base + '/v1') + '/chat/completions';
}

async function testLlmConnection(settings){
  const normalized = normalizeTestSettings(settings);
  if (!hasLlmConfig(normalized)) throw new Error('大模型未配置：请填写 API Key 或自定义 API 地址');
  if (normalized.llmProvider === 'qwen') {
    if (!normalized.llmApiKey) throw new Error('通义千问未配置 API Key');
    const res = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + normalized.llmApiKey,
      },
      body: JSON.stringify({
        model: 'qwen-turbo',
        input: {
          messages: [
            { role: 'system', content: '你是一个连接检测助手。只返回一个 JSON 对象。' },
            { role: 'user', content: '请返回 {"ok":true}' },
          ],
        },
        parameters: { result_format: 'message' },
      }),
    });
    if (!res.ok) throw new Error('大模型请求失败：HTTP ' + res.status);
    const data = await res.json();
    const content = data?.output?.choices?.[0]?.message?.content;
    if (!trimString(content)) throw new Error('大模型返回为空');
    return true;
  }

  const headers = { 'Content-Type': 'application/json' };
  if (normalized.llmApiKey) headers.Authorization = 'Bearer ' + normalized.llmApiKey;
  const modelMap = {
    deepseek: 'deepseek-chat',
    moonshot: 'moonshot-v1',
    zhipu: 'glm-4-flash',
    custom: normalized.llmModel || 'gpt-3.5-turbo',
  };
  const res = await fetch(getChatCompletionsUrl(normalized.llmProvider, normalized.llmBaseUrl), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: modelMap[normalized.llmProvider] || modelMap.deepseek,
      messages: [
        { role: 'system', content: '你是一个连接检测助手。只返回一个 JSON 对象。' },
        { role: 'user', content: '请返回 {"ok":true}' },
      ],
      stream: false,
    }),
  });
  if (!res.ok) throw new Error('大模型请求失败：HTTP ' + res.status);
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!trimString(content)) throw new Error('大模型返回为空');
  return true;
}

  chrome.runtime.onMessage.addListener((msg, sender, reply)=>{
  if(!msg || !msg.type) return;
  if(msg.type === 'DBG_LOG'){
    __dbgLog(msg.payload || {location:'background.js',message:'DBG_LOG empty'});
    reply({ok:true});
    return;
  }
  if(msg.type === 'PING'){
    reply({pong:true});
    return;
  }

  // 由页面发起的跨域请求走 background，绕开页面 CORS
  if(msg.type === 'HTTP_FETCH'){
    (async () => {
      try {
        const url = String(msg.url || '');
        if(!url) { reply({ ok:false, status:0, error:'no_url' }); return; }
        const headers = (msg.headers && typeof msg.headers === 'object') ? msg.headers : {};
        const res = await fetch(url, { method: 'GET', headers });
        const text = await res.text();
        reply({ ok: true, status: res.status, text });
      } catch(e){
        reply({ ok:false, status:0, error: (e && e.message) ? String(e.message) : 'fetch_failed' });
      }
    })();
    return true;
  }

  if(msg.type === 'TEST_CONNECTION'){
    (async () => {
      try {
        const settings = normalizeTestSettings(msg.settings || {});
        const metadataSource = settings.metadataSource || 'tmdb';
        const hasTmdb = hasTmdbConfig(settings);
        const hasLlm = hasLlmConfig(settings);
        if(metadataSource === 'tmdb' && !hasTmdb){ reply({ ok: false, error: 'TMDB 未配置：请填写 API Key 或 Access Token' }); return; }
        if(metadataSource === 'llm' && !hasLlm){ reply({ ok: false, error: '大模型未配置：请填写 API Key 或自定义 API 地址' }); return; }
        if(metadataSource === 'hybrid' && !hasTmdb && !hasLlm){ reply({ ok: false, error: '混合模式需至少配置 TMDB 或大模型其一' }); return; }
        const errors = [];
        if(metadataSource === 'tmdb' || metadataSource === 'hybrid'){
          try{
            await testTmdbConnection(settings);
          }catch(e){
            errors.push('TMDB: ' + ((e && e.message) ? String(e.message) : '连接失败'));
          }
        }
        if(metadataSource === 'llm' || metadataSource === 'hybrid'){
          try{
            await testLlmConnection(settings);
          }catch(e){
            errors.push('LLM: ' + ((e && e.message) ? String(e.message) : '连接失败'));
          }
        }
        if(errors.length > 0){ reply({ ok: false, error: errors.join('；') }); return; }
        reply({ ok: true });
      }catch(e){ reply({ ok: false, error: (e && e.message) ? String(e.message) : '验证失败' }); }
    })();
    return true;
  }

  if(msg.type === 'TEST_TMDB'){
    (async () => {
      try {
        const settings = normalizeTestSettings(msg.settings || {});
        const hasTmdb = hasTmdbConfig(settings);
        __dbgLog2({hypothesisId:'H4',location:'background.js:TEST_TMDB',message:'verify start',data:{hasTmdb,keyLen:(settings.tmdbApiKey||'').length,tokenLen:(settings.tmdbAccessToken||'').length,hasTMDBModule:!!globalThis.TMDB}});
        if(!hasTmdb){ reply({ ok: false, error: 'TMDB 未配置：请填写 API Key 或 Access Token' }); return; }
        await testTmdbConnection(settings);
        reply({ ok: true });
      } catch(e){
        __dbgLog2({hypothesisId:'H4',location:'background.js:TEST_TMDB',message:'verify failed',data:{err:(e&&e.message)||String(e||'')}});
        reply({ ok: false, error: (e && e.message) ? String(e.message) : 'TMDB 验证失败' });
      }
    })();
    return true;
  }

  if(msg.type === 'TEST_LLM'){
    (async () => {
      try {
        const settings = normalizeTestSettings(msg.settings || {});
        const hasLlm = hasLlmConfig(settings);
        if(!hasLlm){ reply({ ok: false, error: '大模型未配置：请填写 API Key 或自定义 API 地址' }); return; }
        await testLlmConnection(settings);
        reply({ ok: true });
      } catch(e){
        reply({ ok: false, error: (e && e.message) ? String(e.message) : '大模型验证失败' });
      }
    })();
    return true;
  }
  if(msg.type === 'TMDB_SEARCH'){
    const { type, query, year } = msg;
    if(!globalThis.TMDB) return reply({ ok: false, results: [] });
    globalThis.TMDB.searchTMDB(type || 'movie', query, year).then(results => reply({ ok: true, results })).catch(() => reply({ ok: false, results: [] }));
    return true;
  }
  if(msg.type === 'TMDB_DETAILS'){
    const { type, id } = msg;
    if(!globalThis.TMDB) return reply({ ok: false, meta: null });
    globalThis.TMDB.getTMDBDetails(type || 'movie', id).then(meta => reply({ ok: true, meta })).catch(() => reply({ ok: false, meta: null }));
    return true;
  }
  if(msg.type === 'TMDB_MATCH_ONE'){
    const { title, year } = msg;
    if(!globalThis.TMDB) return reply({ ok: false, data: null });
    globalThis.TMDB.matchOne(title, year).then(data => reply({ ok: true, data })).catch(() => reply({ ok: false, data: null }));
    return true;
  }
  if(msg.type === 'TMDB_PAUSE_MATCH'){
    globalThis.__tmdbCancel = true;
    reply({ ok: true, paused: true });
    return;
  }
  if(msg.type === 'TMDB_BATCH_MATCH'){
    globalThis.__tmdbCancel = false;
    const maxPerRun = Math.min(Number(msg.limit) || 100, 500);
    __dbgLog({runId:'tmdb',hypothesisId:'T1',location:'background.js:TMDB_BATCH_MATCH',message:'batch start',data:{limit:maxPerRun,hasTMDB:!!globalThis.TMDB}});
    chrome.storage.local.get(['settings'], async (settingsRes) => {
      let responded = false;
      const finish = (payload) => {
        if (responded) return;
        responded = true;
        try { reply(payload); } catch (e) {}
      };
      try {
      const records = await getStoredRecords();
      const settings = settingsRes.settings || {};
      const metadataSource = (settings.metadataSource || 'tmdb').trim();
      let keyLen = 0; let tokenLen = 0; let hasLlm = false;
      try{
        if(globalThis.TMDB?.getApiKey){ const k = await globalThis.TMDB.getApiKey(); keyLen = (k||'').length; }
        if(globalThis.TMDB?.getAccessToken){ const t = await globalThis.TMDB.getAccessToken(); tokenLen = (t||'').length; }
        if(globalThis.LLM_META?.getSettings){ const s = await globalThis.LLM_META.getSettings(); hasLlm = s.llmProvider === 'custom' ? !!(s.llmBaseUrl || '').trim() : !!(s.llmApiKey || '').trim(); }
      }catch(e){}
      const hasTmdb = !!(keyLen || tokenLen);
      __dbgLog2({hypothesisId:'H5',location:'background.js:TMDB_BATCH_MATCH',message:'batch settings',data:{metadataSource,hasTmdb,hasLlm,recordsCount:records.length,toMatchCount:records.filter(r=>r && !r.tmdb_id && r.title).length}});
      if(metadataSource === 'tmdb' && !hasTmdb){ finish({ ok: false }); return; }
      if(metadataSource === 'llm' && !hasLlm){ finish({ ok: false }); return; }
      if(metadataSource === 'hybrid' && !hasTmdb && !hasLlm){ finish({ ok: false }); return; }
      const toMatch = records.filter(r => r && !r.tmdb_id && r.title);
      const slice = toMatch.slice(0, maxPerRun);
      let matched = 0, failed = 0;
      const batchSize = (globalThis.LLM_META && globalThis.LLM_META.BATCH_SIZE) || 6;
      __dbgLog({runId:'tmdb',hypothesisId:'T2',location:'background.js:TMDB_BATCH_MATCH',message:'batch prepared',data:{recordsCount:records.length,toMatch:toMatch.length,slice:slice.length,metadataSource,hasTmdb,hasLlm}});
      for(let i = 0; i < slice.length; i++){
        if(globalThis.__tmdbCancel){
          await persistBatchMatchedRecords(records);
          chrome.storage.local.set({ tmdb_batch_result: { matched, failed, remaining: toMatch.length - slice.length }, tmdb_progress: null }, () => {});
          finish({ ok: true, matched, failed, total: slice.length, remaining: toMatch.length - slice.length, paused: true });
          return;
        }
        const r = slice[i];
        let data = null;
        let errMsg = '';
        try {
          if(metadataSource === 'llm' && globalThis.LLM_META && globalThis.LLM_META.matchBatch){
            const chunk = slice.slice(i, Math.min(i + batchSize, slice.length));
            const batchItems = chunk.map(x => ({ title: x.title, year: x.raw_meta?.year }));
            const results = await globalThis.LLM_META.matchBatch(batchItems);
            for(let j = 0; j < results.length && (i + j) < slice.length; j++){
              const res = results[j];
              const rec = slice[i + j];
              if(res && res.tmdb_id){
                const idx = records.findIndex(x => x.id === rec.id);
                if(idx >= 0){
                  const merged = mergeMeta(records[idx].tmdb_meta, res.tmdb_meta);
                  records[idx] = { ...records[idx], tmdb_id: res.tmdb_id, tmdb_type: res.tmdb_type || records[idx].tmdb_type, tmdb_meta: merged, tmdb_status: 'llm' };
                  matched++;
                }
              } else failed++;
              const title = (rec && rec.title) ? rec.title : '';
              chrome.storage.local.set({ tmdb_last_debug: { title, gotMatch: !!(res && res.tmdb_id), err: null, apiInfo: 'LLM 批量' } }, ()=>{});
              chrome.storage.local.set({ tmdb_progress: { current: i + j + 1, total: slice.length, matched, failed, title } }, ()=>{});
            }
            i += results.length - 1;
            if((i + 1) % 5 === 0 || i === slice.length - 1) await persistBatchMatchedRecords(records);
            continue;
          }
          if(globalThis.__tmdbCancel) break;
          if(metadataSource === 'hybrid'){
            data = await globalThis.TMDB.matchOne(r.title, r.raw_meta?.year, r.platform);
            if((!data || !data.tmdb_id) && hasLlm){
              data = await globalThis.LLM_META.matchOne(r.title, r.raw_meta?.year);
            }
          } else {
            data = await globalThis.TMDB.matchOne(r.title, r.raw_meta?.year, r.platform);
          }
          if(data && data.tmdb_id){
            const idx = records.findIndex(x => x.id === r.id);
            if(idx >= 0){
              const merged = mergeMeta(records[idx].tmdb_meta, data.tmdb_meta);
              records[idx] = { ...records[idx], tmdb_id: data.tmdb_id, tmdb_type: data.tmdb_type || records[idx].tmdb_type, tmdb_meta: merged, tmdb_status: 'matched' };
              matched++;
            }
          } else failed++;
        } catch(e) {
          failed++;
          errMsg = (e && e.message) ? String(e.message).slice(0, 50) : '';
          if(metadataSource === 'hybrid' && hasLlm){
            try {
              data = await globalThis.LLM_META.matchOne(r.title, r.raw_meta?.year);
              if(data && data.tmdb_id){
                const idx = records.findIndex(x => x.id === r.id);
                if(idx >= 0){
                  const merged = mergeMeta(records[idx].tmdb_meta, data.tmdb_meta);
                  records[idx] = { ...records[idx], tmdb_id: data.tmdb_id, tmdb_type: data.tmdb_type || records[idx].tmdb_type, tmdb_meta: merged, tmdb_status: 'llm' };
                  matched++;
                  failed--;
                }
              }
            } catch(e2){}
          }
        }
        __dbgLog2({hypothesisId:'H6',location:'background.js:TMDB_BATCH_MATCH',message:'one result',data:{i:i+1,total:slice.length,platform:r.platform||'',titleLen:(r.title||'').length,hasYear:!!(r.raw_meta&&r.raw_meta.year),got:!!(data&&data.tmdb_id),type:(data&&data.tmdb_type)||'',err:errMsg||null}});
        let apiInfo = '';
        try{ const d = globalThis.TMDB?.getLastMultiDebug?.(); if(d){ apiInfo = d.total >= 0 ? `API ${d.movieTv} 条影剧` : `API 错误`; if(d.err) apiInfo += ' ' + (d.err||'').slice(0,25); } }catch(e){}
        chrome.storage.local.set({ tmdb_last_debug: { title: r.title, gotMatch: !!(data && data.tmdb_id), err: errMsg || null, apiInfo } }, ()=>{});
        chrome.storage.local.set({ tmdb_progress: { current: i + 1, total: slice.length, matched, failed, title: r.title } }, ()=>{});
        if((i + 1) % 5 === 0 || i === slice.length - 1){
          await persistBatchMatchedRecords(records);
        }
        if(globalThis.__tmdbCancel){
          const remaining = Math.max(0, toMatch.length - (i + 1));
          await persistBatchMatchedRecords(records);
          chrome.storage.local.set({ tmdb_batch_result: { matched, failed, remaining }, tmdb_progress: null }, () => {
            finish({ ok: true, matched, failed, total: slice.length, remaining, paused: true });
          });
          return;
        }
      }
      const remaining = Math.max(0, toMatch.length - slice.length);
      __dbgLog({runId:'tmdb',hypothesisId:'T6',location:'background.js:TMDB_BATCH_MATCH',message:'batch done',data:{matched,failed,total:slice.length,remaining}});
      await persistBatchMatchedRecords(records);
      chrome.storage.local.set({ tmdb_batch_result: { matched, failed, remaining }, tmdb_progress: null }, () => {
        __dbgLog({runId:'tmdb',hypothesisId:'T7',location:'background.js:TMDB_BATCH_MATCH',message:'batch written to storage',data:{matched,failed,remaining}});
        finish({ ok: true, matched, failed, total: slice.length, remaining });
      });
      } catch (e) {
        finish({ ok: false, error: (e && e.message) ? String(e.message) : 'TMDB_BATCH_MATCH_failed' });
      }
    });
    return true;
  }
  if(msg.type === 'TMDB_SET_MANUAL'){
    const { recordId, tmdb_id, tmdb_type } = msg;
    if(!recordId || !tmdb_id || !tmdb_type || !globalThis.TMDB) return reply({ ok: false });
    globalThis.TMDB.getTMDBDetails(tmdb_type, tmdb_id).then(meta => {
      if(!meta) return reply({ ok: false });
      updateStoredRecords((records) => ({
        records: records.map(r => {
          if(r.id !== recordId) return r;
          const merged = mergeMeta(r.tmdb_meta, meta);
          return { ...r, tmdb_id: meta.tmdb_id, tmdb_type: meta.tmdb_type, tmdb_meta: merged, tmdb_status: 'manual' };
        })
      })).then(() => reply({ ok: true })).catch(() => reply({ ok: false }));
    }).catch(() => reply({ ok: false }));
    return true;
  }

  if(msg.type === 'SAVE_RECORDS'){
    const incoming = Array.isArray(msg.records) ? msg.records : [];
    updateStoredRecords((existing)=>{
      // 记录已有的 id 和 url 以便去重
      const idSet = new Set(existing.map(r=>r.id).filter(Boolean));
      const urlSet = new Set(existing.map(r=>r.url).filter(Boolean));
      
      let added = 0, skipped = 0;
      incoming.forEach(r=>{
        if(!r) return;
        // 只要 id 或 url 匹配其中一个，就认为是重复记录
        const isDuplicate = (r.id && idSet.has(r.id)) || (r.url && urlSet.has(r.url));
        
        if(isDuplicate) { 
          skipped++; 
          return; 
        }
        
        existing.push(r);
        if(r.id) idSet.add(r.id);
        if(r.url) urlSet.add(r.url);
        added++;
      });
      
      return { records: existing, added, skipped };
    }).then((result) => {
      reply({ok:true, added: result.added || 0, skipped: result.skipped || 0});
    }).catch(() => reply({ ok:false, added:0, skipped:0 }));
    return true; // async
  }
  if(msg.type === 'GET_RECORDS'){
    __dbgLog({runId:'bg',hypothesisId:'G1',location:'background.js:GET_RECORDS',message:'GET_RECORDS received',data:{}});
    chrome.storage.local.get(['records'], (res)=>{
      const existing = normalizeRecords(res.records || []);
      __dbgLog({runId:'bg',hypothesisId:'G1',location:'background.js:GET_RECORDS',message:'GET_RECORDS replying',data:{count:existing.length}});
      reply({ok:true, records: existing});
    });
    return true;
  }

  if(msg.type === 'GET_RECOMMENDATIONS'){
    const preferences = msg.preferences || {};
    const normalizeTitle = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const watchedSet = new Set(
      Array.isArray(preferences.watchedTitles)
        ? preferences.watchedTitles
            .map((x) => normalizeTitle((x && x.title) || ''))
            .filter(Boolean)
        : []
    );

    const buildHeuristicReason = (meta, prefs) => {
      const likedGenres = Array.isArray(prefs.genres) ? prefs.genres.slice(0, 6) : [];
      const g = meta && Array.isArray(meta.genres) ? meta.genres : [];
      const overlap = likedGenres.filter((x) => g.includes(x));
      if(overlap.length) return '符合你常看的类型：' + overlap.slice(0, 2).join('、');
      if(meta && meta.director) return '导演风格相近：' + meta.director;
      return '可能符合你的观影偏好';
    };

    const scoreCandidate = (meta, prefs) => {
      const likedGenres = Array.isArray(prefs.genres) ? prefs.genres : [];
      const g = meta && Array.isArray(meta.genres) ? meta.genres : [];
      const director = meta && meta.director ? String(meta.director) : '';
      const cast = meta && Array.isArray(meta.cast) ? meta.cast : [];
      const year = meta && meta.year ? parseInt(String(meta.year), 10) : null;
      const vote = meta && meta.vote_average != null ? Number(meta.vote_average) : null;

      let score = 0;
      const genreOverlap = likedGenres.filter((x) => g.includes(x)).length;
      score += genreOverlap * 2.2;

      // 喜欢的演员/导演：从用户收藏/高分条目中粗略提取
      const favPeople = new Set();
      const rated = Array.isArray(prefs.userRated) ? prefs.userRated : [];
      const favs = Array.isArray(prefs.userFavorites) ? prefs.userFavorites : [];
      rated.filter(x => x && Number(x.user_rating) >= 8).slice(0, 12).forEach(x => { if(x.director) favPeople.add(String(x.director)); });
      favs.slice(0, 12).forEach(x => { if(x.director) favPeople.add(String(x.director)); });
      if(director && favPeople.has(director)) score += 2.5;

      // 轻量演员加权：如果用户提供了常看演员字段（目前 prefs.actors 通常为空，但留接口）
      const likedActors = Array.isArray(prefs.actors) ? prefs.actors : [];
      const castOverlap = likedActors.filter((x) => cast.includes(x)).length;
      score += castOverlap * 1.4;

      // 年代偏好：以用户已评分作品年份中位数为目标，越接近分越高（没有就不加）
      const ratedYears = rated.map(x => x && x.year ? parseInt(String(x.year),10) : null).filter(n => Number.isFinite(n));
      if(ratedYears.length && year && Number.isFinite(year)){
        ratedYears.sort((a,b)=>a-b);
        const mid = ratedYears[Math.floor(ratedYears.length/2)];
        const d = Math.abs(year - mid);
        score += Math.max(0, 1.8 - d / 10); // 10年差约 -1.0
      }

      // TMDB 平均分轻权重（避免“全靠热度”）
      if(vote != null && Number.isFinite(vote)) score += Math.max(0, Math.min(2, (vote - 6) * 0.35));

      return score;
    };

    const doRecommend = async () => {
      // 1) TMDB 候选生成（若可用）
      let ranked = [];
      let tmdbOk = false;
      try{
        const hasTmdb = !!(globalThis.TMDB && globalThis.TMDB.getRecommendations && (await globalThis.TMDB.getApiKey() || await globalThis.TMDB.getAccessToken()));
        if(hasTmdb){
          tmdbOk = true;
          const seedRecords = await new Promise(resolve => {
            chrome.storage.local.get(['records'], (res) => resolve((res && res.records) ? res.records : []));
          });
          const records = Array.isArray(seedRecords) ? seedRecords : [];
          const seeds = records
            .filter(r => r && r.tmdb_id && r.tmdb_type && (r.favorite || (typeof r.user_rating === 'number' && r.user_rating >= 8)))
            .slice(0, 12);

          const seenIds = new Set(records.filter(r => r && r.tmdb_id && String(r.tmdb_id).match(/^\d+$/)).map(r => r.tmdb_type + ':' + r.tmdb_id));
          const candidates = new Map(); // key -> { tmdb_id, tmdb_type }

          for(const s of seeds){
            const sid = parseInt(String(s.tmdb_id), 10);
            if(!sid || !Number.isFinite(sid)) continue;
            const st = s.tmdb_type === 'tv' ? 'tv' : 'movie';
            const recs = await globalThis.TMDB.getRecommendations(st, sid, 'zh-CN');
            recs.slice(0, 8).forEach(x => {
              const k = st + ':' + x.id;
              if(seenIds.has(k)) return;
              if(watchedSet.has(normalizeTitle(x.title))) return;
              if(!candidates.has(k)) candidates.set(k, { tmdb_id: x.id, tmdb_type: st });
            });
          }

          const candList = Array.from(candidates.values()).slice(0, 40);
          const metas = [];
          for(const c of candList){
            const meta = await globalThis.TMDB.getTMDBDetails(c.tmdb_type, c.tmdb_id);
            if(!meta || !meta.title) continue;
            if(watchedSet.has(normalizeTitle(meta.title))) continue;
            metas.push(meta);
          }

          ranked = metas
            .map(meta => ({
              title: meta.title,
              year: meta.year ? String(meta.year) : '',
              reason: '',
              __score: scoreCandidate(meta, preferences),
              __meta: meta
            }))
            .sort((a,b) => b.__score - a.__score)
            .slice(0, 12);
        }
      }catch(e){
        ranked = [];
      }

      // 2) 混合：即使 TMDB 候选足够，也引入 LLM 新候选（更“可刷新”）
      const tmdbList = ranked.map(x => ({ title: x.title, year: x.year, reason: x.reason, __meta: x.__meta, __source: 'tmdb', __score: x.__score }));
      let llmRaw = [];
      try{
        if(globalThis.LLM_META && globalThis.LLM_META.recommend){
          llmRaw = await globalThis.LLM_META.recommend(preferences);
        }
      }catch(e){ llmRaw = []; }
      const llmList0 = Array.isArray(llmRaw) ? llmRaw.slice(0, 10) : [];

      // 将 LLM 候选尽量映射到 TMDB 元数据（用于更好的去重与个性化排序）；限制次数避免太多请求
      const llmEnriched = [];
      if(llmList0.length){
        const maxEnrich = tmdbOk ? 6 : 8;
        for(let i = 0; i < llmList0.length && llmEnriched.length < maxEnrich; i++){
          const it = llmList0[i];
          const t = (it && it.title) ? String(it.title).trim() : '';
          if(!t) continue;
          if(watchedSet.has(normalizeTitle(t))) continue;
          let meta = null;
          try{
            if(globalThis.TMDB && globalThis.TMDB.matchOne){
              const match = await globalThis.TMDB.matchOne(t, it.year || null, null);
              if(match && match.tmdb_id && match.tmdb_type){
                meta = match.tmdb_meta || null;
              }
            }
          }catch(e){ meta = null; }
          llmEnriched.push({
            title: t,
            year: it.year != null ? String(it.year) : (meta && meta.year ? String(meta.year) : ''),
            reason: it.reason ? String(it.reason) : '',
            __meta: meta,
            __source: 'llm',
            __score: meta ? scoreCandidate(meta, preferences) + 0.4 : 0.4 // 给一点“探索加成”
          });
        }
      }

      // 合并去重：优先保留有 meta 的、以及 TMDB 结果；标题去重即可（实际体验足够）
      const mergedMap = new Map();
      const pushOne = (x) => {
        const key = normalizeTitle(x.title);
        if(!key) return;
        if(watchedSet.has(key)) return;
        const ex = mergedMap.get(key);
        if(!ex) { mergedMap.set(key, x); return; }
        // 若已有但缺 meta，而新的有 meta，则替换；若同等则保留 tmdb 源
        if(!ex.__meta && x.__meta) { mergedMap.set(key, x); return; }
        if(ex.__source !== 'tmdb' && x.__source === 'tmdb') { mergedMap.set(key, x); return; }
      };
      tmdbList.forEach(pushOne);
      llmEnriched.forEach(pushOne);

      let pool = Array.from(mergedMap.values());
      // 若 TMDB 完全不可用，则直接返回 LLM 原始列表（保持可用性）
      if(pool.length === 0 && llmList0.length){
        return llmList0.filter(x => x && x.title).slice(0, 10);
      }

      // 排序：有 meta 的按 score，无 meta 的放后；并保证至少 3 条来自 LLM（如果有）
      pool.sort((a,b) => (b.__score || 0) - (a.__score || 0));
      const picked = [];
      const llmPicked = [];
      const tmdbPicked = [];
      for(const x of pool){
        if(picked.length >= 10) break;
        picked.push(x);
        if(x.__source === 'llm') llmPicked.push(x);
        else tmdbPicked.push(x);
      }
      if(llmPicked.length < 3){
        const moreLlm = pool.filter(x => x.__source === 'llm' && !picked.includes(x));
        for(const x of moreLlm){
          if(llmPicked.length >= 3) break;
          // 替换末尾的 tmdb 条目，避免全一样
          const idx = picked.findIndex(p => p.__source !== 'llm');
          if(idx >= 0){
            picked[idx] = x;
            llmPicked.push(x);
          }
        }
      }

      let list = picked.map(x => ({ title: x.title, year: x.year, reason: x.reason, __meta: x.__meta }));

      // 3) 解释：优先用大模型补“理由”，没配置则用本地启发式理由
      try{
        if(globalThis.LLM_META && globalThis.LLM_META.explain){
          // 仅对缺 reason 的条目补解释，避免覆盖 LLM 已给出的理由
          const needExplain = list.map((x, idx) => ({ idx, title: x.title, year: x.year, hasReason: !!(x.reason || '').trim() }));
          const toExplain = needExplain.filter(x => !x.hasReason).map(x => ({ title: x.title, year: x.year }));
          const explained = toExplain.length ? await globalThis.LLM_META.explain(preferences, toExplain) : [];
          const map = new Map(explained.map(x => [normalizeTitle(x.title) + '|' + String(x.year||''), x.reason || '']));
          list = list.map(x => {
            const has = (x.reason || '').trim();
            if(has) return { title: x.title, year: x.year, reason: has };
            const r = map.get(normalizeTitle(x.title) + '|' + String(x.year||'')) || buildHeuristicReason(x.__meta, preferences);
            return { title: x.title, year: x.year, reason: r };
          });
        } else {
          list = list.map(x => ({ title: x.title, year: x.year, reason: buildHeuristicReason(x.__meta, preferences) }));
        }
      }catch(e){
        list = list.map(x => ({ title: x.title, year: x.year, reason: buildHeuristicReason(x.__meta, preferences) }));
      }

      return list.map(x => ({ title: x.title, year: x.year, reason: x.reason }));
    };

    (async () => {
      try{
        const list = await doRecommend();
        reply({ ok: true, list: Array.isArray(list) ? list : [] });
      }catch(e){
        reply({ ok: false, list: [], error: (e && e.message) ? String(e.message) : '推荐请求失败' });
      }
    })();
    return true;
  }
  if(msg.type === 'GET_POSTER_FOR_TITLE'){
    const { title, year } = msg;
    if(!title || !globalThis.TMDB) return reply({ ok: false, poster_url: null });
    const base = globalThis.TMDB.IMAGE_BASE || 'https://image.tmdb.org/t/p/w500';
    (async () => {
      try {
        const movie = await globalThis.TMDB.searchTMDB('movie', String(title).trim(), year || null);
        if(movie && movie[0] && movie[0].poster_path){ reply({ ok: true, poster_url: base + movie[0].poster_path }); return; }
        const tv = await globalThis.TMDB.searchTMDB('tv', String(title).trim(), year || null);
        if(tv && tv[0] && tv[0].poster_path){ reply({ ok: true, poster_url: base + tv[0].poster_path }); return; }
        reply({ ok: true, poster_url: null });
      } catch(e){ reply({ ok: true, poster_url: null }); }
    })();
    return true;
  }

  if(msg.type === 'CLEAR_RECORDS'){
    updateStoredRecords(() => ({ records: [] }))
      .then(() => reply({ok:true}))
      .catch(() => reply({ok:false}));
    return true;
  }

  // 用户编辑元数据：合并到 record.tmdb_meta（导演、主演、类型、简介等）
  if(msg.type === 'UPDATE_RECORD_META'){
    const { recordId, tmdb_meta: patch } = msg;
    if(!recordId || !patch || typeof patch !== 'object') return reply({ ok: false });
    updateStoredRecords((records) => {
      const idx = records.findIndex(r => r && r.id === recordId);
      if(idx < 0) return { ok: false, records };
      const r = records[idx];
      const merged = { ...(r.tmdb_meta || {}) };
      if(patch.year !== undefined) merged.year = patch.year;
      if(patch.runtime !== undefined) merged.runtime = patch.runtime;
      if(patch.director !== undefined) merged.director = patch.director;
      if(patch.cast !== undefined) merged.cast = Array.isArray(patch.cast) ? patch.cast : (patch.cast ? [patch.cast] : []);
      if(patch.genres !== undefined) merged.genres = Array.isArray(patch.genres) ? patch.genres : (patch.genres ? [patch.genres] : []);
      if(patch.overview !== undefined) merged.overview = patch.overview;
      records[idx] = { ...r, tmdb_meta: merged };
      return { ok: true, records };
    }).then((result) => reply({ ok: result.ok !== false })).catch(() => reply({ ok: false }));
    return true;
  }

  // 用户反馈：更新单条记录的评分、影评、收藏（仅合并字段，不覆盖其他数据）
  if(msg.type === 'UPDATE_RECORD_FEEDBACK'){
    const { recordId, user_rating, user_review, favorite } = msg;
    if(!recordId) return reply({ ok: false });
    updateStoredRecords((records) => {
      const idx = records.findIndex(r => r && r.id === recordId);
      if(idx < 0) return { ok: false, records };
      const r = records[idx];
      const next = { ...r };
      if(user_rating !== undefined) next.user_rating = user_rating == null || user_rating === '' ? null : Math.min(10, Math.max(0, Number(user_rating)));
      if(user_review !== undefined) next.user_review = user_review == null ? '' : String(user_review).trim();
      if(favorite !== undefined) next.favorite = !!favorite;
      records[idx] = next;
      return { ok: true, records };
    }).then((result) => reply({ ok: result.ok !== false })).catch(() => reply({ ok: false }));
    return true;
  }
});
