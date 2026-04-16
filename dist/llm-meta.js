/**
 * 大模型元数据适配：根据片名+年份生成简介、类型、演员、导演等，输出与 tmdb_meta 同构便于可视化复用
 * 支持：DeepSeek、通义千问、月之暗面 Kimi、智谱 GLM、自定义 OpenAI 兼容
 * 支持批量请求以节省 token（一次最多多条）
 */
(function(global){
  const DASHSCOPE_URL = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation';
  const PROVIDERS = {
    deepseek: { url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-chat', openaiFormat: true },
    qwen: { url: DASHSCOPE_URL, model: 'qwen-turbo', openaiFormat: false },
    moonshot: { url: 'https://api.moonshot.ai/v1/chat/completions', model: 'moonshot-v1', openaiFormat: true },
    zhipu: { url: 'https://open.bigmodel.cn/api/paas/v4/chat/completions', model: 'glm-4-flash', openaiFormat: true },
    custom: { url: null, model: null, openaiFormat: true }
  };
  const BATCH_SIZE = 6;
  const SYSTEM_PROMPT_SINGLE = '你是一个影视元数据助手。根据用户给出的片名和年份，仅输出一个 JSON 对象，不要任何其他文字。JSON 必须包含且仅包含以下字段（均为中文）：overview（简介，80字以内）、genres（类型数组，如["剧情","喜剧"]）、cast（主演名字数组，最多5个，仅填真实演员姓名）、director（导演名，没有则空字符串）、vote_average（0-10的估计评分，数字）。禁止输出「待定」「未知」「未知演员」「未知演员1」等占位符；演员与导演只填真实姓名，不知道则留空字符串或空数组。此功能需联网使用。';
  const SYSTEM_PROMPT_BATCH = '你是一个影视元数据助手。用户会给出多部影视的片名和年份，请为每一部输出一个 JSON 对象，按输入顺序组成 JSON 数组。每个对象必须包含：overview、genres、cast（最多5个，仅真实演员姓名）、director、vote_average。禁止输出「待定」「未知」「未知演员」「未知演员1」等占位符；演员与导演只填真实姓名，不知道则留空字符串或空数组。只输出一个 JSON 数组，不要其他说明。';
  const RECOMMEND_PROMPT = '你是一个影视推荐助手。根据用户观影偏好推荐最多10部用户可能喜欢的影视作品。重要：严禁推荐用户已经看过的影片，只能推荐用户没看过的。用户会提供一份「已观看列表」，推荐结果中不得出现该列表中的任何一部（含同片不同译名、同片不同年份视为同一部）。优先推荐与用户高评分、收藏作品风格/类型/主创相近的新片。只输出一个 JSON 数组，不要其他文字。每个元素格式：{"title":"片名","year":"年份或空","reason":"一句话推荐理由"}。片名和理由使用中文。';
  const EXPLAIN_PROMPT = '你是一个影视推荐解释助手。用户会给出：用户偏好摘要、以及一组候选推荐作品（title/year）。你的任务是为每个候选作品生成一句中文推荐理由（<=25字），理由必须具体，尽量引用偏好（类型/导演/演员/相似作品/高分收藏）。只输出一个 JSON 数组，每个元素格式：{"title":"片名","year":"年份或空","reason":"一句话理由"}。输出顺序必须与输入候选顺序一致。不要输出其他文字。';

  function getSettings(){
    return new Promise(resolve => {
      if(typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local){
        chrome.storage.local.get(['settings'], res => {
          const s = res.settings || {};
          resolve({
            llmProvider: (s.llmProvider || 'deepseek').trim(),
            llmApiKey: (s.llmApiKey || '').trim(),
            llmBaseUrl: (s.llmBaseUrl || '').trim().replace(/\/+$/, ''),
            llmModel: (s.llmModel || '').trim() || 'gpt-3.5-turbo'
          });
        });
      } else resolve({ llmProvider: 'deepseek', llmApiKey: '', llmBaseUrl: '', llmModel: 'gpt-3.5-turbo' });
    });
  }

  function extractJson(content){
    if(!content || typeof content !== 'string') return null;
    let s = content.trim();
    const codeBlock = s.match(/```(?:json)?\s*([\s\S]*?)```/);
    if(codeBlock) s = codeBlock[1].trim();
    try { return JSON.parse(s); } catch(e){ return null; }
  }

  function extractJsonArray(content){
    const parsed = extractJson(content);
    if(Array.isArray(parsed)) return parsed;
    if(parsed && typeof parsed === 'object') return [parsed];
    return null;
  }

  function isPlaceholderName(s){
    if(!s || typeof s !== 'string') return true;
    const t = String(s).trim();
    if(!t) return true;
    if(/^未知$|^待定$|^无$|^暂无$|^unknown$/i.test(t)) return true;
    if(/^未知演员\d*$|^未知\d+$|^待定.*$/i.test(t)) return true;
    if(/^演员\d+$/i.test(t) && t.length <= 6) return true;
    return false;
  }
  function toTmdbMetaShape(title, year, raw){
    if(!raw || typeof raw !== 'object') return null;
    const arr = (v) => (Array.isArray(v) ? v : (v != null ? [String(v)] : [])).slice(0, 10).map(String).filter(x => x && !isPlaceholderName(x));
    const str = (v) => (v != null && v !== '' && !isPlaceholderName(String(v).trim())) ? String(v).trim() : null;
    const num = (v) => (typeof v === 'number' && !isNaN(v)) ? v : (parseFloat(v) != null && !isNaN(parseFloat(v)) ? parseFloat(v) : null);
    return {
      tmdb_id: null, tmdb_type: 'movie', title: str(title) || str(raw.title) || '', year: year != null ? String(year) : (str(raw.year) || null),
      runtime: null, poster_path: null, poster_url: null,
      genres: arr(raw.genres).length ? arr(raw.genres) : (raw.genre ? arr(raw.genre) : []),
      cast: arr(raw.cast).length ? arr(raw.cast).slice(0, 5) : [],
      director: str(raw.director) || null,
      overview: str(raw.overview) || str(raw.synopsis) || null,
      vote_average: num(raw.vote_average) != null ? num(raw.vote_average) : null
    };
  }

  function buildOpenAIBody(model, messages, stream){
    return JSON.stringify({ model, messages, stream: stream === false ? false : false });
  }

  function buildQwenBody(model, messages){
    return JSON.stringify({
      model,
      input: { messages },
      parameters: { result_format: 'message' }
    });
  }

  async function callOpenAIFormat(url, apiKey, body){
    const headers = { 'Content-Type': 'application/json' };
    if(apiKey) headers['Authorization'] = 'Bearer ' + apiKey;
    const res = await fetch(url, { method: 'POST', headers, body });
    if(!res.ok) throw new Error('LLM ' + res.status);
    const data = await res.json();
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if(!content) throw new Error('LLM 无有效返回');
    return content;
  }

  async function callQwen(apiKey, body){
    const res = await fetch(PROVIDERS.qwen.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
      body
    });
    if(!res.ok) throw new Error('LLM ' + res.status);
    const data = await res.json();
    const content = data.output && data.output.choices && data.output.choices[0] && data.output.choices[0].message && data.output.choices[0].message.content;
    if(!content) throw new Error('LLM 无有效返回');
    return content;
  }

  async function fetchMetaSingle(provider, apiKey, title, year, baseUrl, model){
    const yearStr = year != null && year !== '' ? String(year) : '未知';
    const userContent = '片名：' + (title || '') + '，年份：' + yearStr;
    if(provider === 'qwen'){
      const body = buildQwenBody(PROVIDERS.qwen.model, [
        { role: 'system', content: SYSTEM_PROMPT_SINGLE },
        { role: 'user', content: userContent }
      ]);
const content = await callQwen(apiKey, body);
    const raw = extractJson(content);
    return toTmdbMetaShape(title, year, raw);
  }
  const url = getChatCompletionsUrl(provider, baseUrl);
    const m = (provider === 'custom' && model) ? model : (PROVIDERS[provider] && PROVIDERS[provider].model);
    if(!m) throw new Error('未配置模型');
    const body = buildOpenAIBody(m, [{ role: 'system', content: SYSTEM_PROMPT_SINGLE }, { role: 'user', content: userContent }], false);
    const content = await callOpenAIFormat(url, apiKey, body);
    const raw = extractJson(content);
    return toTmdbMetaShape(title, year, raw);
  }

  function getChatCompletionsUrl(provider, baseUrl){
    if(provider !== 'custom' || !baseUrl) return PROVIDERS[provider] && PROVIDERS[provider].url;
    const base = baseUrl.replace(/\/+$/, '');
    return (base.endsWith('/v1') ? base : base + '/v1') + '/chat/completions';
  }

  async function fetchMetaBatch(provider, apiKey, items, baseUrl, model){
    if(!items || items.length === 0) return [];
    const lines = items.map((it, i) => (i + 1) + '. 片名：' + (it.title || '') + '，年份：' + (it.year != null && it.year !== '' ? it.year : '未知'));
    const userContent = '请为以下 ' + items.length + ' 部影视分别生成元数据，按顺序输出一个 JSON 数组，每个元素一个对象（overview、genres、cast、director、vote_average）：\n\n' + lines.join('\n');
    if(provider === 'qwen'){
      const body = buildQwenBody(PROVIDERS.qwen.model, [
        { role: 'system', content: SYSTEM_PROMPT_BATCH },
        { role: 'user', content: userContent }
      ]);
      const content = await callQwen(apiKey, body);
      const arr = extractJsonArray(content);
      if(!arr || arr.length === 0) return items.map((it, i) => toTmdbMetaShape(it.title, it.year, null));
      return items.map((it, i) => toTmdbMetaShape(it.title, it.year, arr[i] || null));
    }
    const url = getChatCompletionsUrl(provider, baseUrl);
    const m = (provider === 'custom' && model) ? model : (PROVIDERS[provider] && PROVIDERS[provider].model);
    if(!m) throw new Error('未配置模型');
    const body = buildOpenAIBody(m, [{ role: 'system', content: SYSTEM_PROMPT_BATCH }, { role: 'user', content: userContent }], false);
    const content = await callOpenAIFormat(url, apiKey, body);
    const arr = extractJsonArray(content);
    if(!arr || arr.length === 0) return items.map((it, i) => toTmdbMetaShape(it.title, it.year, null));
    return items.map((it, i) => toTmdbMetaShape(it.title, it.year, arr[i] || null));
  }

  async function matchOne(title, year){
    const { llmProvider, llmApiKey, llmBaseUrl, llmModel } = await getSettings();
    if(llmProvider === 'custom'){ if(!llmBaseUrl) return null; }
    else if(!llmApiKey) return null;
    const key = llmApiKey || '';
    const t = (title || '').trim();
    if(!t) return null;
    const y = year != null && year !== '' ? parseInt(String(year), 10) : null;
    const normalizedYear = isNaN(y) ? null : y;
    const provider = PROVIDERS[llmProvider] ? llmProvider : 'deepseek';
    try {
      const meta = await fetchMetaSingle(provider, key, t, normalizedYear, llmBaseUrl, llmModel);
      if(!meta) return null;
      return { tmdb_id: 'llm', tmdb_type: 'movie', tmdb_meta: meta };
    } catch(e) { throw e; }
  }

  async function matchBatch(itemList){
    const { llmProvider, llmApiKey, llmBaseUrl, llmModel } = await getSettings();
    if(llmProvider === 'custom'){ if(!llmBaseUrl) return []; }
    else if(!llmApiKey) return [];
    const key = llmApiKey || '';
    const list = (itemList || []).filter(it => it && (it.title || '').trim()).slice(0, BATCH_SIZE);
    if(list.length === 0) return [];
    const provider = PROVIDERS[llmProvider] ? llmProvider : 'deepseek';
    const items = list.map(it => ({ title: (it.title || '').trim(), year: it.year != null && it.year !== '' ? it.year : null }));
    try {
      const metas = await fetchMetaBatch(provider, key, items, llmBaseUrl, llmModel);
      return metas.map(meta => meta ? { tmdb_id: 'llm', tmdb_type: 'movie', tmdb_meta: meta } : null);
    } catch(e) { throw e; }
  }

  async function recommend(preferences){
    const { llmProvider, llmApiKey, llmBaseUrl, llmModel } = await getSettings();
    if(llmProvider === 'custom'){ if(!llmBaseUrl) return []; }
    else if(!llmApiKey) return [];
    const key = llmApiKey || '';
    const genres = (preferences && preferences.genres) || [];
    const actors = (preferences && preferences.actors) || [];
    const directors = (preferences && preferences.directors) || [];
    const userRated = (preferences && preferences.userRated) || [];
    const userFavorites = (preferences && preferences.userFavorites) || [];
    const watchedTitles = (preferences && preferences.watchedTitles) || [];
    const nonce = preferences && preferences.nonce != null ? String(preferences.nonce) : '';
    const parts = [];
    if(watchedTitles.length) {
      const watchedStr = watchedTitles.map(x => (x.title || '') + (x.year ? '(' + x.year + ')' : '')).filter(Boolean).join('、');
      parts.push('【已观看列表，严禁推荐以下任何一部，只推荐未看过的】\n' + watchedStr);
    }
    if(nonce) parts.push('本次刷新随机种子：' + nonce + '（为了多样性，本次可适当与上次不同）');
    if(genres.length) parts.push('喜欢的类型：' + genres.slice(0, 8).join('、'));
    if(actors.length) parts.push('常看演员：' + actors.slice(0, 8).join('、'));
    if(directors.length) parts.push('常看导演：' + directors.slice(0, 5).join('、'));
    if(userRated.length) {
      const ratedStr = userRated.slice(0, 15).map(x => (x.title || '') + (x.year ? '(' + x.year + ')' : '') + ' 评分' + (x.user_rating != null ? x.user_rating : '')).join('；');
      parts.push('用户已评分的影片（请参考这些偏好推荐相似但未看过的作品）：' + ratedStr);
    }
    if(userFavorites.length) {
      const favStr = userFavorites.slice(0, 15).map(x => (x.title || '') + (x.year ? '(' + x.year + ')' : '')).join('、');
      parts.push('用户收藏的影片：' + favStr);
    }
    const userContent = (parts.length ? parts.join('\n\n') : '无特定偏好') + '\n\n请根据以上偏好，只推荐用户没看过的影视，只输出 JSON 数组。';
    const provider = PROVIDERS[llmProvider] ? llmProvider : 'deepseek';
    try {
      if(provider === 'qwen'){
        const body = buildQwenBody(PROVIDERS.qwen.model, [
          { role: 'system', content: RECOMMEND_PROMPT },
          { role: 'user', content: userContent }
        ]);
        const content = await callQwen(key, body);
        const arr = extractJsonArray(content);
        return Array.isArray(arr) ? arr.map(x => ({ title: x && x.title ? String(x.title) : '', year: x && x.year != null ? String(x.year) : '', reason: x && x.reason ? String(x.reason) : '' })).filter(x => x.title) : [];
      }
      const url = getChatCompletionsUrl(provider, llmBaseUrl);
      const m = (provider === 'custom' && llmModel) ? llmModel : (PROVIDERS[provider] && PROVIDERS[provider].model);
      if(!m) return [];
      const body = buildOpenAIBody(m, [{ role: 'system', content: RECOMMEND_PROMPT }, { role: 'user', content: userContent }], false);
      const content = await callOpenAIFormat(url, key, body);
      const arr = extractJsonArray(content);
      return Array.isArray(arr) ? arr.map(x => ({ title: x && x.title ? String(x.title) : '', year: x && x.year != null ? String(x.year) : '', reason: x && x.reason ? String(x.reason) : '' })).filter(x => x.title) : [];
    } catch(e) { return []; }
  }

  async function explain(preferences, items){
    const { llmProvider, llmApiKey, llmBaseUrl, llmModel } = await getSettings();
    if(llmProvider === 'custom'){ if(!llmBaseUrl) return []; }
    else if(!llmApiKey) return [];
    const key = llmApiKey || '';
    const list = Array.isArray(items) ? items.filter(x => x && (x.title || '').trim()).slice(0, 10) : [];
    if(list.length === 0) return [];
    const watchedTitles = (preferences && preferences.watchedTitles) || [];
    const genres = (preferences && preferences.genres) || [];
    const userRated = (preferences && preferences.userRated) || [];
    const userFavorites = (preferences && preferences.userFavorites) || [];
    const parts = [];
    if(genres.length) parts.push('喜欢的类型：' + genres.slice(0, 8).join('、'));
    if(userRated.length) parts.push('高评分参考：' + userRated.slice(0, 8).map(x => (x.title || '') + (x.year ? '(' + x.year + ')' : '') + ' ' + (x.user_rating != null ? x.user_rating : '') + '分').join('；'));
    if(userFavorites.length) parts.push('收藏参考：' + userFavorites.slice(0, 8).map(x => (x.title || '') + (x.year ? '(' + x.year + ')' : '')).join('、'));
    if(watchedTitles.length) parts.push('已观看（避免重复）：' + watchedTitles.slice(0, 50).map(x => (x.title || '') + (x.year ? '(' + x.year + ')' : '')).join('、'));
    const cand = list.map((x, i) => (i + 1) + '. ' + x.title + (x.year ? '(' + x.year + ')' : ''));
    const userContent = (parts.length ? parts.join('\n') : '无特定偏好') + '\n\n候选推荐（按顺序）：\n' + cand.join('\n') + '\n\n请为每条候选生成一句理由，只输出 JSON 数组。';
    const provider = PROVIDERS[llmProvider] ? llmProvider : 'deepseek';
    try{
      if(provider === 'qwen'){
        const body = buildQwenBody(PROVIDERS.qwen.model, [
          { role: 'system', content: EXPLAIN_PROMPT },
          { role: 'user', content: userContent }
        ]);
        const content = await callQwen(key, body);
        const arr = extractJsonArray(content);
        return Array.isArray(arr) ? arr.map(x => ({ title: x && x.title ? String(x.title) : '', year: x && x.year != null ? String(x.year) : '', reason: x && x.reason ? String(x.reason) : '' })).filter(x => x.title) : [];
      }
      const url = getChatCompletionsUrl(provider, llmBaseUrl);
      const m = (provider === 'custom' && llmModel) ? llmModel : (PROVIDERS[provider] && PROVIDERS[provider].model);
      if(!m) return [];
      const body = buildOpenAIBody(m, [{ role: 'system', content: EXPLAIN_PROMPT }, { role: 'user', content: userContent }], false);
      const content = await callOpenAIFormat(url, key, body);
      const arr = extractJsonArray(content);
      return Array.isArray(arr) ? arr.map(x => ({ title: x && x.title ? String(x.title) : '', year: x && x.year != null ? String(x.year) : '', reason: x && x.reason ? String(x.reason) : '' })).filter(x => x.title) : [];
    }catch(e){
      return [];
    }
  }

  global.LLM_META = {
    getSettings,
    matchOne,
    matchBatch,
    recommend,
    explain,
    BATCH_SIZE
  };
})(typeof self !== 'undefined' ? self : this);
