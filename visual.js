document.addEventListener('DOMContentLoaded', ()=>{
  const btnClear = document.getElementById('btn-clear');
  const btnExport = document.getElementById('btn-export');
  const summaryEl = document.getElementById('summary');
  const timelineEl = document.getElementById('timeline');
  const viewLibrary = document.getElementById('view-library');
  const viewStats = document.getElementById('view-stats');
  const statsContent = document.getElementById('stats-content');
  const tabLibrary = document.getElementById('tab-library');
  const tabStats = document.getElementById('tab-stats');
  const libPlatform = document.getElementById('lib-platform');
  const libSort = document.getElementById('lib-sort');
  const libMinProgress = document.getElementById('lib-minProgress');
  const libRatingFilter = document.getElementById('lib-ratingFilter');
  const libMinUserRating = document.getElementById('lib-minUserRating');
  const libFavoriteFilter = document.getElementById('lib-favoriteFilter');
  const libMatchFilter = document.getElementById('lib-matchFilter');
  const tmdbStatusEl = document.getElementById('tmdb-status');
  let allRecords = [];
  const tmdbDebugEl = document.getElementById('tmdb-debug');
  const btnTmdbMatch = document.getElementById('btn-tmdb-match');
  const btnTmdbPause = document.getElementById('btn-tmdb-pause');
  const tmdbMatchHintEl = document.getElementById('tmdb-match-hint');
  const detailOverlay = document.getElementById('detail-overlay');
  const detailBackdrop = detailOverlay && detailOverlay.querySelector('.detail-backdrop');
  const detailClose = detailOverlay && detailOverlay.querySelector('.detail-close');
  const detailWatchLink = document.getElementById('detail-watch-link');

  // #region agent log (debug helper)
  function __dbgLog(payload){
    try{
      chrome.runtime.sendMessage({type:'DBG_LOG', payload: Object.assign({timestamp:Date.now()}, payload||{})}, ()=>{});
    }catch(e){}
  }
  window.addEventListener('error', (e)=>__dbgLog({runId:'visual',hypothesisId:'V0',location:'visual.js:window.error',message:'window error',data:{msg:String(e?.message||''),src:String(e?.filename||''),line:e?.lineno||null}}));
  window.addEventListener('unhandledrejection', (e)=>__dbgLog({runId:'visual',hypothesisId:'V0',location:'visual.js:unhandledrejection',message:'unhandledrejection',data:{reason:String(e?.reason&&e.reason.message||e?.reason||'')}}));
  __dbgLog({runId:'visual',hypothesisId:'V1',location:'visual.js:init',message:'visual loaded',data:{}});
  // #endregion

  const settingsOverlay = document.getElementById('settings-overlay');
  const settingsBackdrop = settingsOverlay && settingsOverlay.querySelector('.settings-backdrop');
  const settingsClose = settingsOverlay && settingsOverlay.querySelector('.settings-close');
  const visPlatform = document.getElementById('vis-defaultPlatform');
  const visSort = document.getElementById('vis-defaultSort');
  const visMinProgress = document.getElementById('vis-minProgress');
  const visMetadataSource = document.getElementById('vis-metadataSource');
  const visTmdbProxyBaseUrl = document.getElementById('vis-tmdbProxyBaseUrl');
  const visTmdbKey = document.getElementById('vis-tmdbApiKey');
  const visTmdbAccessToken = document.getElementById('vis-tmdbAccessToken');
  const visLlmProvider = document.getElementById('vis-llmProvider');
  const visLlmApiKey = document.getElementById('vis-llmApiKey');
  const visLlmBaseUrl = document.getElementById('vis-llmBaseUrl');
  const visLlmModel = document.getElementById('vis-llmModel');
  const visRowLlmBaseUrl = document.getElementById('vis-rowLlmBaseUrl');
  const visRowLlmModel = document.getElementById('vis-rowLlmModel');
  const visBtnSave = document.getElementById('vis-btnSave');
  const visBtnClose = document.getElementById('vis-btnClose');
  const visBtnTestTmdb = document.getElementById('vis-btnTestTmdb');
  const visTmdbTestResult = document.getElementById('vis-tmdbTestResult');
  function openSettings(){
    chrome.storage.local.get(['settings'], (res)=>{
      const s = Object.assign({ defaultPlatform:'all', defaultSort:'desc', minProgress:'', metadataSource:'tmdb', tmdbProxyBaseUrl:'', tmdbApiKey:'', tmdbAccessToken:'', llmProvider:'deepseek', llmApiKey:'', llmBaseUrl:'', llmModel:'' }, res.settings || {});
      if(visPlatform) visPlatform.value = s.defaultPlatform || 'all';
      if(visSort) visSort.value = s.defaultSort || 'desc';
      if(visMinProgress) visMinProgress.value = s.minProgress != null ? s.minProgress : '';
      if(visMetadataSource) visMetadataSource.value = s.metadataSource || 'tmdb';
      if(visTmdbProxyBaseUrl) visTmdbProxyBaseUrl.value = s.tmdbProxyBaseUrl || '';
      if(visTmdbKey) visTmdbKey.value = s.tmdbApiKey || '';
      if(visTmdbAccessToken) visTmdbAccessToken.value = s.tmdbAccessToken || '';
      if(visLlmProvider) visLlmProvider.value = s.llmProvider || 'deepseek';
      if(visLlmApiKey) visLlmApiKey.value = s.llmApiKey || '';
      if(visLlmBaseUrl) visLlmBaseUrl.value = s.llmBaseUrl || '';
      if(visLlmModel) visLlmModel.value = s.llmModel || 'gpt-3.5-turbo';
      if(visRowLlmBaseUrl) visRowLlmBaseUrl.style.display = (s.llmProvider === 'custom') ? '' : 'none';
      if(visRowLlmModel) visRowLlmModel.style.display = (s.llmProvider === 'custom') ? '' : 'none';
      if(settingsOverlay) settingsOverlay.setAttribute('aria-hidden', 'false');
    });
  }
  function closeSettings(){
    if(settingsOverlay) settingsOverlay.setAttribute('aria-hidden', 'true');
  }
  function saveSettings(){
    const s = {
      defaultPlatform: visPlatform ? visPlatform.value : 'all',
      defaultSort: visSort ? visSort.value : 'desc',
      minProgress: visMinProgress ? visMinProgress.value : '',
      metadataSource: (visMetadataSource && visMetadataSource.value) || 'tmdb',
      tmdbProxyBaseUrl: (visTmdbProxyBaseUrl && visTmdbProxyBaseUrl.value) ? visTmdbProxyBaseUrl.value.trim().replace(/\/+$/, '') : '',
      tmdbApiKey: (visTmdbKey && visTmdbKey.value) ? visTmdbKey.value.trim() : '',
      tmdbAccessToken: (visTmdbAccessToken && visTmdbAccessToken.value) ? visTmdbAccessToken.value.trim() : '',
      llmProvider: (visLlmProvider && visLlmProvider.value) || 'deepseek',
      llmApiKey: (visLlmApiKey && visLlmApiKey.value) ? visLlmApiKey.value.trim() : '',
      llmBaseUrl: (visLlmBaseUrl && visLlmBaseUrl.value) ? visLlmBaseUrl.value.trim().replace(/\/+$/, '') : '',
      llmModel: (visLlmModel && visLlmModel.value) ? visLlmModel.value.trim() : 'gpt-3.5-turbo'
    };
    chrome.storage.local.set({ settings: s }, ()=>{ closeSettings(); });
  }
  if(visLlmProvider) visLlmProvider.addEventListener('change', ()=>{
    const isCustom = visLlmProvider.value === 'custom';
    if(visRowLlmBaseUrl) visRowLlmBaseUrl.style.display = isCustom ? '' : 'none';
    if(visRowLlmModel) visRowLlmModel.style.display = isCustom ? '' : 'none';
  });
  const btnSettings = document.getElementById('btn-settings');
  if(btnSettings) btnSettings.addEventListener('click', openSettings);
  if(settingsBackdrop) settingsBackdrop.addEventListener('click', closeSettings);
  if(settingsClose) settingsClose.addEventListener('click', closeSettings);
  if(visBtnClose) visBtnClose.addEventListener('click', closeSettings);
  if(visBtnSave) visBtnSave.addEventListener('click', saveSettings);
  if(visBtnTestTmdb && visTmdbTestResult) visBtnTestTmdb.addEventListener('click', async ()=>{
    const st = await new Promise(r=>chrome.storage.local.get(['settings'], res=>r(res.settings||{})));
    const key = (visTmdbKey && visTmdbKey.value ? visTmdbKey.value.trim() : '') || (st.tmdbApiKey||'');
    const token = (visTmdbAccessToken && visTmdbAccessToken.value ? visTmdbAccessToken.value.trim() : '') || (st.tmdbAccessToken||'');
    const proxyBase = (visTmdbProxyBaseUrl && visTmdbProxyBaseUrl.value ? visTmdbProxyBaseUrl.value.trim().replace(/\/+$/, '') : '') || (st.tmdbProxyBaseUrl||'');
    visTmdbTestResult.textContent = '检测中…';
    visTmdbTestResult.className = 'settings-test-result';
    if(!key && !token){ visTmdbTestResult.textContent = '请填写 API Key 或 Access Token 其一并保存'; visTmdbTestResult.className = 'settings-test-result err'; return; }
    try {
      const headers = { 'Accept': 'application/json' };
      if(token) headers['Authorization'] = 'Bearer ' + token;
      const base = proxyBase ? proxyBase + '/3' : 'https://api.themoviedb.org/3';
      const url = base + '/configuration' + (key ? '?api_key=' + encodeURIComponent(key) : '');
      const res = await fetch(url, { method: 'GET', headers });
      if(res.ok){ visTmdbTestResult.textContent = '连接成功，Key 有效'; visTmdbTestResult.className = 'settings-test-result ok'; }
      else if(res.status === 401){ visTmdbTestResult.textContent = '401：Key 无效，请检查'; visTmdbTestResult.className = 'settings-test-result err'; }
      else { visTmdbTestResult.textContent = res.status + '：' + (await res.text()).slice(0,40); visTmdbTestResult.className = 'settings-test-result err'; }
    } catch(e) {
      const msg = (e&&e.message)||'';
      visTmdbTestResult.textContent = msg.includes('fetch') ? 'Failed to fetch：扩展请求 api.themoviedb.org 失败（与网页 www 不同子域）。请点「用浏览器打开 API」对比：新标签能打开则网络通，问题在扩展。' : msg;
      visTmdbTestResult.className = 'settings-test-result err';
    }
  });
  const visBtnOpenApiTab = document.getElementById('vis-btnOpenApiTab');
  if(visBtnOpenApiTab) visBtnOpenApiTab.addEventListener('click', async ()=>{
    const st = await new Promise(r=>chrome.storage.local.get(['settings'], res=>r(res.settings||{})));
    const key = (visTmdbKey && visTmdbKey.value ? visTmdbKey.value.trim() : '') || (st.tmdbApiKey||'');
    const proxyBase = (visTmdbProxyBaseUrl && visTmdbProxyBaseUrl.value ? visTmdbProxyBaseUrl.value.trim().replace(/\/+$/, '') : '') || (st.tmdbProxyBaseUrl||'');
    if(!key){ if(visTmdbTestResult){ visTmdbTestResult.textContent = '请先填写 API Key 再试'; visTmdbTestResult.className = 'settings-test-result err'; } return; }
    const base = proxyBase ? proxyBase + '/3' : 'https://api.themoviedb.org/3';
    chrome.tabs.create({ url: base + '/configuration?api_key=' + encodeURIComponent(key) });
  });
  let currentView = 'library';
  function setView(view){
    currentView = view || 'library';
    if(viewLibrary) viewLibrary.setAttribute('aria-hidden', currentView !== 'library');
    if(viewStats) viewStats.setAttribute('aria-hidden', currentView !== 'stats');
    if(tabLibrary) tabLibrary.classList.toggle('active', currentView === 'library');
    if(tabStats) tabStats.classList.toggle('active', currentView === 'stats');
    if(currentView === 'stats') getRecords().then(recs => renderStats(recs || []));
  }
  if(tabLibrary) tabLibrary.addEventListener('click', ()=> setView('library'));
  if(tabStats) tabStats.addEventListener('click', ()=> setView('stats'));

  let _updatingFilters = false;
  function onLibraryFilterChange(){ if(_updatingFilters) return; if(allRecords.length >= 0) render(applyLibraryFilter()); }
  if(libPlatform) libPlatform.addEventListener('change', onLibraryFilterChange);
  if(libSort) libSort.addEventListener('change', onLibraryFilterChange);
  if(libMinProgress) libMinProgress.addEventListener('input', onLibraryFilterChange);
  if(libRatingFilter) libRatingFilter.addEventListener('change', onLibraryFilterChange);
  if(libMinUserRating) libMinUserRating.addEventListener('input', onLibraryFilterChange);
  if(libFavoriteFilter) libFavoriteFilter.addEventListener('change', onLibraryFilterChange);
  if(libMatchFilter) libMatchFilter.addEventListener('change', onLibraryFilterChange);

  let matchPaused = false;
  function updateMatchHintAndPauseBtn(){
    if(tmdbMatchHintEl){
      if(autoMatchRunning){
        tmdbMatchHintEl.textContent = '匹配中无法评分与推荐，可点击「暂停匹配」后操作';
        tmdbMatchHintEl.setAttribute('aria-hidden', 'false');
      } else {
        tmdbMatchHintEl.textContent = '';
        tmdbMatchHintEl.setAttribute('aria-hidden', 'true');
      }
    }
    if(btnTmdbPause){
      btnTmdbPause.style.display = autoMatchRunning ? 'inline-block' : 'none';
      btnTmdbPause.disabled = !autoMatchRunning;
    }
  }
  if(btnTmdbMatch) btnTmdbMatch.addEventListener('click', ()=>{
    matchPaused = false;
    setTmdbStatus('已点击，正在请求匹配…');
    if(autoMatchRunning){
      setTmdbStatus('正在匹配中，将重新开始…');
      autoMatchRunning = false;
    }
    try {
      startAutoMatch();
    } catch(e) {
      setTmdbStatus('匹配启动失败：' + (e && e.message ? e.message : '请重试'));
    }
  });
  if(btnTmdbPause) btnTmdbPause.addEventListener('click', ()=>{
    matchPaused = true;
    autoMatchRunning = false;
    setTmdbStatus('已暂停，可进行评分与推荐；再次点击「TMDB 匹配」继续');
    updateMatchHintAndPauseBtn();
  });
  btnClear.addEventListener('click', ()=>{
    if(!confirm('确定清空本地保存的所有观影记录吗？')) return;
    chrome.runtime.sendMessage({type:'CLEAR_RECORDS'}, (resp)=>{
      if(resp?.ok) loadAndRender();
    });
  });
  btnExport.addEventListener('click', async ()=>{
    const data = await getRecords();
    const csv = toCSV(data);
    const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'records.csv'; document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  });

  if(detailBackdrop) detailBackdrop.addEventListener('click', closeDetail);
  if(detailClose) detailClose.addEventListener('click', closeDetail);

  async function getRecords(){
    __dbgLog({runId:'visual',hypothesisId:'V9',location:'visual.js:getRecords',message:'GET_RECORDS send',data:{}});
    const withTimeout = new Promise((resolve)=>{
      const t = setTimeout(()=>{
        __dbgLog({runId:'visual',hypothesisId:'V9',location:'visual.js:getRecords',message:'GET_RECORDS timeout',data:{ms:8000}});
        resolve([]);
      }, 8000);
      chrome.runtime.sendMessage({type:'GET_RECORDS'}, (resp)=>{
        clearTimeout(t);
        __dbgLog({runId:'visual',hypothesisId:'V10',location:'visual.js:getRecords',message:'GET_RECORDS response',data:{ok:!!resp?.ok,count:(resp?.records||[]).length}});
        if(resp?.ok) resolve(resp.records || []); else resolve([]);
      });
    });
    return withTimeout;
  }

  function normalizeVarietyText(t){
    if(!t || typeof t !== 'string') return t;
    const s = t.trim();
    const intervalRe = /\d{1,3}\s*[-~～至]\s*\d{1,3}\s*期/;
    const intervalMatch = s.match(intervalRe);
    if(intervalMatch && intervalMatch.index !== undefined) return s.slice(intervalMatch.index).trim();
    const singleRe = /第?\s*\d+\s*期/;
    const singleMatch = s.match(singleRe);
    if(singleMatch && singleMatch.index !== undefined) return s.slice(singleMatch.index).trim();
    return s;
  }
  function getDetailForRecord(r){
    const epTextField = r.raw_meta?.ep_text;
    const epRaw = (r.raw_meta && r.raw_meta.ep !== undefined) ? r.raw_meta.ep : null;
    const totalRaw = r.total_episodes ?? r.total_ep ?? null;
    const totalValid = Number.isInteger(totalRaw) && totalRaw >= 2 && totalRaw <= 2000;
    const prog = r.progress_percent ?? r.raw_meta?.progress ?? null;
    let detail = '-';
    if(typeof epTextField === 'string' && epTextField.trim()){
      let t = epTextField.trim();
      if(r.platform === 'iqiyi' && /期/.test(t)) t = normalizeVarietyText(t);
      detail = t;
    } else if(typeof epRaw === 'string' && epRaw.trim()){
      let t = epRaw.trim();
      if(/期/.test(t)){ if(r.platform === 'iqiyi') t = normalizeVarietyText(t); detail = t; }
      else {
        const m = t.match(/第?\s*(\d+)\s*集/);
        if(m){ const epNum = parseInt(m[1],10); detail = '第'+epNum+'集'+(totalValid ? ' / 全'+totalRaw+'集' : ''); }
      }
    } else if(typeof epRaw === 'number' && isFinite(epRaw)){
      detail = '第'+epRaw+'集'+(totalValid ? ' / 全'+totalRaw+'集' : '');
    }
    if(detail === '-' && prog != null && prog !== undefined){
      const p = Math.round(parseFloat(prog));
      detail = isFinite(p) ? (p + '%') : String(prog);
    }
    return detail;
  }

  function getLibraryFilter(){
    const platform = (libPlatform && libPlatform.value) ? libPlatform.value : 'all';
    const sort = (libSort && libSort.value) ? libSort.value : 'desc';
    const minP = (libMinProgress && libMinProgress.value !== '') ? parseFloat(libMinProgress.value) : null;
    const ratingFilter = (libRatingFilter && libRatingFilter.value) ? libRatingFilter.value : 'all';
    const minUserRating = (libMinUserRating && libMinUserRating.value !== '') ? parseFloat(libMinUserRating.value) : null;
    const favoriteFilter = (libFavoriteFilter && libFavoriteFilter.value) ? libFavoriteFilter.value : 'all';
    const matchFilter = (libMatchFilter && libMatchFilter.value) ? libMatchFilter.value : 'all';
    return { platform, sort, minProgress: isNaN(minP) ? null : minP, ratingFilter, minUserRating: isNaN(minUserRating) ? null : minUserRating, favoriteFilter, matchFilter };
  }
  function applyLibraryFilter(){
    const { platform, sort, minProgress, ratingFilter, minUserRating, favoriteFilter, matchFilter } = getLibraryFilter();
    let list = (allRecords || []).slice();
    if(platform && platform !== 'all') list = list.filter(r => r && r.platform === platform);
    if(minProgress != null && !isNaN(minProgress)){
      list = list.filter(r => {
        const p = r.progress_percent ?? r.raw_meta?.progress;
        return p != null && !isNaN(parseFloat(p)) && parseFloat(p) >= minProgress;
      });
    }
    if(ratingFilter === 'rated') list = list.filter(r => r && r.user_rating != null && !isNaN(Number(r.user_rating)));
    if(ratingFilter === 'unrated') list = list.filter(r => r && (r.user_rating == null || r.user_rating === ''));
    if(minUserRating != null && !isNaN(minUserRating)) list = list.filter(r => r && r.user_rating != null && Number(r.user_rating) >= minUserRating);
    if(favoriteFilter === 'favorite') list = list.filter(r => r && r.favorite === true);
    if(matchFilter === 'matched') list = list.filter(r => r && r.tmdb_id && r.tmdb_id !== 'llm');
    if(matchFilter === 'unmatched') list = list.filter(r => r && (!r.tmdb_id || r.tmdb_id === 'llm'));
    const dir = sort === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      const ta = a.watch_start ? new Date(a.watch_start).getTime() : 0;
      const tb = b.watch_start ? new Date(b.watch_start).getTime() : 0;
      return (ta - tb) * dir;
    });
    return list;
  }

  function render(recs){
    summaryEl.innerHTML = '';
    timelineEl.innerHTML = '';
    const total = recs.length;
    const matched = recs.filter(r=>r.tmdb_id).length;
    const counter = document.createElement('div');
    counter.className = 'counter';
    counter.textContent = `共 ${total} 条 · 已匹配元数据 ${matched} 条`;
    summaryEl.appendChild(counter);

    const sorted = recs.slice();

    sorted.forEach(it=>{
      const card = document.createElement('div');
      card.className = 'lib-card';
      const posterUrl = it.tmdb_meta?.poster_url || it.thumbnail_url || '';
      const detail = getDetailForRecord(it);
      const rating = it.tmdb_meta?.vote_average != null ? Number(it.tmdb_meta.vote_average).toFixed(1) : '';
      const userRating = it.user_rating != null && it.user_rating !== '' ? Number(it.user_rating).toFixed(1) : '';
      const isFav = it.favorite === true;
      card.innerHTML = `
        <div class="poster"><img src="${escapeHtml(posterUrl)}" alt="" loading="lazy" onerror="this.style.display='none'">${isFav ? '<span class="lib-card-favorite" title="已收藏">♥</span>' : ''}</div>
        <div class="info">
          <div class="title">${escapeHtml(it.title || it.url || '')}</div>
          <div class="sub">${escapeHtml(it.platform + ' · ' + detail)}</div>
          ${rating ? '<div class="rating">★ '+escapeHtml(rating)+'</div>' : ''}
          ${userRating ? '<div class="user-rating">我的评分 ★ '+escapeHtml(userRating)+'</div>' : ''}
        </div>
      `;
      card.addEventListener('click', ()=> showDetail(it));
      timelineEl.appendChild(card);
    });

    // #region agent log (poster computed style sample)
    try{
      const firstPoster = timelineEl.querySelector('.lib-card .poster');
      if(firstPoster){
        const bg = getComputedStyle(firstPoster).backgroundImage;
        const first = sorted[0] || {};
        __dbgLog({runId:'visual',hypothesisId:'V2',location:'visual.js:render',message:'poster sample',data:{posterUrl:(first.tmdb_meta?.poster_url||first.thumbnail_url||null),computedBg:bg}});
      }
    }catch(e){}
    // #endregion
  }

  function escapeHtml(s){
    if(s == null) return '';
    const div = document.createElement('div');
    div.textContent = String(s);
    return div.innerHTML;
  }

  const detailRatingStars = document.getElementById('detail-rating-stars');
  const detailRatingValue = document.getElementById('detail-rating-value');
  const detailRatingClear = document.getElementById('detail-rating-clear');
  const detailFavorite = document.getElementById('detail-favorite');
  const detailReview = document.getElementById('detail-review');
  const detailEditMetaBtn = document.getElementById('detail-edit-meta-btn');
  const detailEditMetaPanel = document.getElementById('detail-edit-meta');
  const detailEditDirector = document.getElementById('detail-edit-director');
  const detailEditCast = document.getElementById('detail-edit-cast');
  const detailEditGenres = document.getElementById('detail-edit-genres');
  const detailEditOverview = document.getElementById('detail-edit-overview');
  const detailMetaSave = document.getElementById('detail-meta-save');
  let currentDetailRecord = null;
  let reviewSaveTimer = null;

  function saveFeedback(){
    if(!currentDetailRecord || !currentDetailRecord.id) return;
    const user_rating = currentDetailRecord.user_rating != null && currentDetailRecord.user_rating !== '' ? Number(currentDetailRecord.user_rating) : null;
    const user_review = (detailReview && detailReview.value) ? detailReview.value.trim() : '';
    const favorite = detailFavorite ? detailFavorite.checked : false;
    chrome.runtime.sendMessage({ type: 'UPDATE_RECORD_FEEDBACK', recordId: currentDetailRecord.id, user_rating, user_review, favorite }, (resp) => {
      if(resp && resp.ok){
        const idx = allRecords.findIndex(r => r && r.id === currentDetailRecord.id);
        if(idx >= 0){ allRecords[idx] = { ...allRecords[idx], user_rating, user_review, favorite }; render(applyLibraryFilter()); }
      }
    });
  }

  function showDetail(record){
    if(!detailOverlay) return;
    currentDetailRecord = record;
    const poster = detailOverlay.querySelector('.detail-poster');
    const title = detailOverlay.querySelector('.detail-title');
    const rating = detailOverlay.querySelector('.detail-rating');
    const yearRuntime = detailOverlay.querySelector('.detail-year-runtime');
    const genres = detailOverlay.querySelector('.detail-genres');
    const director = detailOverlay.querySelector('.detail-director');
    const cast = detailOverlay.querySelector('.detail-cast');
    const overview = detailOverlay.querySelector('.detail-overview');
    const progress = detailOverlay.querySelector('.detail-progress');

    const m = record.tmdb_meta || {};
    const posterUrl = (m.poster_url || record.thumbnail_url || '').trim();
    const detailImg = detailOverlay.querySelector('#detail-poster-img');
    if(detailImg){ detailImg.src = posterUrl || ''; detailImg.style.display = posterUrl ? '' : 'none'; }
    if(title) title.textContent = record.title || record.url || '';
    if(rating) rating.textContent = m.vote_average != null ? '★ ' + Number(m.vote_average).toFixed(1) + (record.tmdb_id === 'llm' ? ' (估计)' : '') : '';
    if(yearRuntime) yearRuntime.textContent = [m.year, m.runtime ? m.runtime + ' 分钟' : ''].filter(Boolean).join(' · ');
    if(genres) genres.textContent = (m.genres && m.genres.length) ? '类型：' + m.genres.join('、') : '';
    if(director) director.textContent = m.director ? '导演：' + m.director : '';
    if(cast) cast.textContent = (m.cast && m.cast.length) ? '主演：' + m.cast.join('、') : '';
    if(overview) overview.textContent = m.overview || '暂无简介';
    const prog = record.progress_percent != null ? record.progress_percent + '%' : (record.raw_meta?.progress != null ? record.raw_meta.progress + '%' : '');
    if(progress) progress.textContent = prog ? '观看进度：' + prog : '';
    if(detailWatchLink) detailWatchLink.href = record.url || '#';

    const userRating = record.user_rating != null && record.user_rating !== '' ? Number(record.user_rating) : null;
    if(detailRatingValue) detailRatingValue.textContent = userRating != null ? userRating.toFixed(1) + ' 分' : '';
    if(detailRatingStars){
      detailRatingStars.querySelectorAll('.star').forEach(btn => {
        const v = parseInt(btn.getAttribute('data-value'), 10);
        btn.classList.toggle('active', userRating != null && v <= userRating);
      });
    }
    if(detailFavorite) detailFavorite.checked = record.favorite === true;
    if(detailReview) detailReview.value = (record.user_review || '').trim();
    if(detailEditDirector) detailEditDirector.value = (m.director || '').trim();
    if(detailEditCast) detailEditCast.value = Array.isArray(m.cast) ? m.cast.join('、') : '';
    if(detailEditGenres) detailEditGenres.value = Array.isArray(m.genres) ? m.genres.join('、') : '';
    if(detailEditOverview) detailEditOverview.value = (m.overview || '').trim();
    if(!record.tmdb_meta && (detailEditDirector || detailEditCast || detailEditGenres || detailEditOverview)) record.tmdb_meta = {};
    if(detailEditMetaPanel){ detailEditMetaPanel.classList.add('detail-edit-meta--hidden'); detailEditMetaPanel.setAttribute('aria-hidden', 'true'); }
    if(detailEditMetaBtn){ detailEditMetaBtn.textContent = '编辑元数据'; }
    detailOverlay.setAttribute('aria-hidden', 'false');
  }
  if(detailEditMetaBtn && detailEditMetaPanel){
    detailEditMetaBtn.addEventListener('click', () => {
      const isHidden = detailEditMetaPanel.classList.toggle('detail-edit-meta--hidden');
      detailEditMetaPanel.setAttribute('aria-hidden', isHidden ? 'true' : 'false');
      detailEditMetaBtn.textContent = isHidden ? '编辑元数据' : '收起';
    });
  }

  if(detailRatingStars){
    detailRatingStars.addEventListener('click', (e) => {
      const btn = e.target.closest('.star');
      if(!btn || !currentDetailRecord) return;
      const value = parseInt(btn.getAttribute('data-value'), 10);
      detailRatingStars.querySelectorAll('.star').forEach(b => {
        const v = parseInt(b.getAttribute('data-value'), 10);
        b.classList.toggle('active', v <= value);
      });
      if(detailRatingValue) detailRatingValue.textContent = value + ' 分';
      currentDetailRecord.user_rating = value;
      saveFeedback();
    });
  }
  if(detailRatingClear){
    detailRatingClear.addEventListener('click', () => {
      if(!currentDetailRecord) return;
      if(detailRatingStars) detailRatingStars.querySelectorAll('.star').forEach(b => b.classList.remove('active'));
      if(detailRatingValue) detailRatingValue.textContent = '';
      currentDetailRecord.user_rating = null;
      saveFeedback();
    });
  }
  if(detailFavorite) detailFavorite.addEventListener('change', () => { if(currentDetailRecord) { currentDetailRecord.favorite = detailFavorite.checked; saveFeedback(); } });
  if(detailReview){
    detailReview.addEventListener('blur', () => { if(currentDetailRecord) saveFeedback(); });
    detailReview.addEventListener('input', () => {
      if(currentDetailRecord) currentDetailRecord.user_review = detailReview.value;
      if(reviewSaveTimer) clearTimeout(reviewSaveTimer);
      reviewSaveTimer = setTimeout(() => { if(currentDetailRecord) saveFeedback(); reviewSaveTimer = null; }, 800);
    });
  }
  if(detailMetaSave){
    detailMetaSave.addEventListener('click', () => {
      if(!currentDetailRecord || !currentDetailRecord.id) return;
      const director = (detailEditDirector && detailEditDirector.value) ? detailEditDirector.value.trim() : '';
      const castStr = (detailEditCast && detailEditCast.value) ? detailEditCast.value.trim() : '';
      const genresStr = (detailEditGenres && detailEditGenres.value) ? detailEditGenres.value.trim() : '';
      const overview = (detailEditOverview && detailEditOverview.value) ? detailEditOverview.value.trim() : '';
      const cast = castStr ? castStr.split(/[、,，]/).map(s=>s.trim()).filter(Boolean) : [];
      const genres = genresStr ? genresStr.split(/[、,，]/).map(s=>s.trim()).filter(Boolean) : [];
      chrome.runtime.sendMessage({
        type: 'UPDATE_RECORD_META',
        recordId: currentDetailRecord.id,
        tmdb_meta: { director: director || null, cast: cast.length ? cast : null, genres: genres.length ? genres : null, overview: overview || null }
      }, (resp) => {
        if(resp && resp.ok){
          const idx = allRecords.findIndex(r => r && r.id === currentDetailRecord.id);
          if(idx >= 0){
            const m = allRecords[idx].tmdb_meta || {};
            allRecords[idx].tmdb_meta = { ...m, director: director || m.director, cast: cast.length ? cast : (m.cast||[]), genres: genres.length ? genres : (m.genres||[]), overview: overview || m.overview };
            render(applyLibraryFilter());
          }
        }
      });
    });
  }

  function closeDetail(){
    if(detailOverlay) detailOverlay.setAttribute('aria-hidden', 'true');
  }

  function setTmdbStatus(text){
    if(tmdbStatusEl) tmdbStatusEl.textContent = text || '';
  }
  function setTmdbDebug(text){
    if(!tmdbDebugEl) return;
    tmdbDebugEl.textContent = text || '';
    tmdbDebugEl.setAttribute('aria-hidden', text ? 'false' : 'true');
  }

  let autoMatchRunning = false;
  function startAutoMatch(){
    if(autoMatchRunning) return;
    autoMatchRunning = true;
    updateMatchHintAndPauseBtn();
    setTmdbStatus('正在自动匹配元数据…');
    chrome.storage.local.remove(['tmdb_progress'], ()=>{});
    __dbgLog({runId:'visual',hypothesisId:'V3',location:'visual.js:startAutoMatch',message:'send TMDB_BATCH_MATCH',data:{}});
    // 如果 12 秒没回调，记录一次“疑似卡住”
    const t0 = Date.now();
    setTimeout(()=>{ if(autoMatchRunning) __dbgLog({runId:'visual',hypothesisId:'V4',location:'visual.js:startAutoMatch',message:'TMDB_BATCH_MATCH no response yet',data:{waitMs:Date.now()-t0}}); }, 12000);
    chrome.runtime.sendMessage({ type: 'TMDB_BATCH_MATCH', limit: 200 }, (res)=>{
      if(!res){
        setTmdbStatus('匹配请求无响应');
        __dbgLog({runId:'visual',hypothesisId:'V4',location:'visual.js:startAutoMatch',message:'TMDB_BATCH_MATCH callback missing',data:{}});
        autoMatchRunning = false;
        updateMatchHintAndPauseBtn();
        return;
      }
      if(!res.ok){
        setTmdbStatus('请先在设置中填写对应凭证（TMDB 或大模型 API Key）');
        __dbgLog({runId:'visual',hypothesisId:'V5',location:'visual.js:startAutoMatch',message:'TMDB_BATCH_MATCH not ok',data:{res}});
        loadAndRender();
        autoMatchRunning = false;
        updateMatchHintAndPauseBtn();
        return;
      }
      const { matched, failed, remaining } = res;
      setTmdbStatus(remaining > 0 ? `本批完成：成功 ${matched}，未命中 ${failed}；剩余 ${remaining} 条，继续匹配中…` : `匹配完成：本批成功 ${matched}，未命中 ${failed}`);
      __dbgLog({runId:'visual',hypothesisId:'V6',location:'visual.js:startAutoMatch',message:'TMDB_BATCH_MATCH ok',data:{matched,failed,remaining}});
      loadAndRender();
      if(remaining > 0 && !matchPaused){
        setTimeout(startAutoMatch, 600);
      } else {
        if(remaining > 0 && matchPaused) setTmdbStatus('已暂停，可进行评分与推荐；再次点击「TMDB 匹配」继续');
        else if(remaining === 0) setTmdbStatus('元数据匹配已完成');
        autoMatchRunning = false;
        updateMatchHintAndPauseBtn();
      }
    });
  }

  const PLATFORM_NAMES = { tencent: '腾讯视频', iqiyi: '爱奇艺', youku: '优酷', mgtv: '芒果TV' };

  function isUnknownLabel(s){
    if(!s || typeof s !== 'string') return true;
    const t = s.trim();
    if(t === '') return true;
    const lower = t.toLowerCase();
    if(lower === '未知' || lower === 'unknown' || lower === '无' || lower === '暂无' || lower === '待定') return true;
    if(/^未知演员\d*$/.test(t) || /^未知\d+$/.test(t) || /^待定.*$/.test(t)) return true;
    if(/演员\d+$/.test(t) && t.length <= 6) return true;
    return false;
  }
  function extractYear(v){
    if(v == null) return null;
    if(typeof v === 'number' && v >= 1900 && v <= 2100) return String(v);
    const s = String(v).trim();
    const m = s.match(/\d{4}/);
    return m && parseInt(m[0], 10) >= 1900 && parseInt(m[0], 10) <= 2100 ? m[0] : null;
  }
  function computeStats(recs, displayLimit){
    const total = recs.length;
    const withMeta = recs.filter(r => r && r.tmdb_meta).length;
    const platformCounts = {};
    const genreCounts = {};
    const actorCounts = {};
    const directorCounts = {};
    const yearCounts = {};
    recs.forEach(r => {
      if(!r) return;
      const p = (r.platform || '').trim() || 'other';
      platformCounts[p] = (platformCounts[p] || 0) + 1;
      const genres = r.tmdb_meta && Array.isArray(r.tmdb_meta.genres) ? r.tmdb_meta.genres : [];
      genres.forEach(g => { const k = String(g).trim(); if(k && !isUnknownLabel(k)) genreCounts[k] = (genreCounts[k] || 0) + 1; });
      const cast = r.tmdb_meta && Array.isArray(r.tmdb_meta.cast) ? r.tmdb_meta.cast : [];
      cast.forEach(c => { const k = String(c).trim(); if(k && !isUnknownLabel(k)) actorCounts[k] = (actorCounts[k] || 0) + 1; });
      const dir = r.tmdb_meta && r.tmdb_meta.director ? String(r.tmdb_meta.director).trim() : '';
      if(dir && !isUnknownLabel(dir)) directorCounts[dir] = (directorCounts[dir] || 0) + 1;
      const y = extractYear(r.tmdb_meta && r.tmdb_meta.year);
      if(y) yearCounts[y] = (yearCounts[y] || 0) + 1;
    });
    const platformList = Object.entries(platformCounts).map(([k, v]) => ({ key: k, label: PLATFORM_NAMES[k] || k, count: v }));
    const limit = (typeof displayLimit === 'number' && displayLimit > 0) ? Math.min(displayLimit, 100) : 30;
    const genreList = Object.entries(genreCounts).map(([k, v]) => ({ key: k, count: v })).sort((a, b) => b.count - a.count).slice(0, limit);
    const actorList = Object.entries(actorCounts).map(([k, v]) => ({ key: k, count: v })).sort((a, b) => b.count - a.count).slice(0, limit);
    const directorList = Object.entries(directorCounts).map(([k, v]) => ({ key: k, count: v })).sort((a, b) => b.count - a.count).slice(0, limit);
    const yearList = Object.entries(yearCounts).map(([k, v]) => ({ key: k, count: v })).sort((a, b) => b.key.localeCompare(a.key)).slice(0, limit);
    const ratedCount = recs.filter(r => r && r.user_rating != null && r.user_rating !== '').length;
    const favCount = recs.filter(r => r && r.favorite === true).length;
    const ratingBuckets = {};
    recs.forEach(r => {
      if(!r || (r.user_rating == null || r.user_rating === '')) return;
      const v = Math.min(10, Math.max(1, Math.round(Number(r.user_rating))));
      ratingBuckets[v] = (ratingBuckets[v] || 0) + 1;
    });
    const ratingDist = [1,2,3,4,5,6,7,8,9,10].map(v => ({ score: v, count: ratingBuckets[v] || 0 }));
    return { total, withMeta, platformList, genreList, actorList, directorList, yearList, ratedCount, favCount, ratingDist };
  }

  function renderStats(recs){
    if(!statsContent) return;
    chrome.storage.local.get(['statsOptions'], (res) => {
      const opts = res.statsOptions || {};
      const displayLimit = opts.displayLimit || 30;
      const cardSize = opts.cardSize || 'normal';
      const stats = computeStats(recs || [], displayLimit);
      const { total, withMeta, platformList, genreList, actorList, directorList, yearList, ratedCount, favCount, ratingDist } = stats;
    const maxPlatform = Math.max(1, ...platformList.map(x => x.count));
    const maxGenre = Math.max(1, ...genreList.map(x => x.count));
    const maxActor = Math.max(1, ...actorList.map(x => x.count));
    const maxDirector = Math.max(1, ...directorList.map(x => x.count));
    const maxYear = Math.max(1, ...yearList.map(x => x.count));
    const maxRating = Math.max(1, ...ratingDist.map(x => x.count));

    function bar(value, max, colorClass){
      const pct = max ? Math.round((value / max) * 100) : 0;
      return `<div class="stat-bar-wrap"><div class="stat-bar ${colorClass || ''}" style="width:${pct}%"></div></div>`;
    }

    let html = '<div class="stats-toolbar">';
    html += '<label>各榜单显示条数</label><select id="stats-display-limit"><option value="10"' + (displayLimit===10?' selected':'') + '>10</option><option value="20"' + (displayLimit===20?' selected':'') + '>20</option><option value="30"' + (displayLimit===30?' selected':'') + '>30</option><option value="50"' + (displayLimit===50?' selected':'') + '>50</option></select>';
    html += '<label>卡片大小</label><select id="stats-card-size"><option value="normal"' + (cardSize==='normal'?' selected':'') + '>标准</option><option value="compact"' + (cardSize==='compact'?' selected':'') + '>紧凑</option></select>';
    html += '</div>';
    const topGenre = genreList.length ? genreList[0].key : '';
    let tipText = '';
    if(total === 0) tipText = '🎬 还没有记录，去视频站看几部就会自动记上啦～';
    else if(total < 5) tipText = '📺 多添加几部影片，统计会更丰富哦';
    else if(total < 15) tipText = '✨ 片单初具规模，继续保持！';
    else if(total < 40) tipText = '🔥 已看 ' + total + ' 部，口味越来越清晰了';
    else tipText = '🏆 观影达人！已记录 ' + total + ' 部，试试智能推荐吧';
    if(topGenre && total >= 5) tipText += ' · 当前最常看：' + escapeHtml(topGenre);
    html += '<div class="stats-cards-wrap stats-size-' + (cardSize || 'normal') + '">';
    html += '<div class="stat-card stat-card-tip"><p class="stat-tip-text">' + tipText + '</p></div>';
    html += '<div class="stats-overview stat-card"><h2>总览</h2><div class="stats-overview-grid"><div class="stat-num"><span class="stat-num-value">' + total + '</span><span class="stat-num-label">总记录</span></div><div class="stat-num"><span class="stat-num-value">' + withMeta + '</span><span class="stat-num-label">已匹配元数据</span></div></div></div>';
    html += '<div class="stat-card"><h2>收藏与已评分</h2><div class="stats-overview-grid"><div class="stat-num"><span class="stat-num-value">' + (ratedCount || 0) + '</span><span class="stat-num-label">已评分</span></div><div class="stat-num"><span class="stat-num-value">' + (favCount || 0) + '</span><span class="stat-num-label">收藏</span></div></div></div>';

    html += '<div class="stat-card"><h2>平台记录占比</h2><div class="stat-list">';
    platformList.forEach(({ label, count }) => {
      const pct = total ? Math.round((count / total) * 100) : 0;
      html += '<div class="stat-row"><span class="stat-label">' + escapeHtml(label) + '</span><span class="stat-value">' + count + ' 条 (' + pct + '%)</span>' + bar(count, maxPlatform, 'platform') + '</div>';
    });
    html += '</div></div>';

    html += '<div class="stat-card"><h2>最喜欢的类型</h2><p class="stat-hint">来自已匹配元数据（已排除未知）</p><div class="stat-list">';
    if(genreList.length === 0) html += '<p class="stat-empty">暂无数据，请先进行元数据匹配</p>';
    else genreList.forEach(({ key, count }) => { html += '<div class="stat-row"><span class="stat-label">' + escapeHtml(key) + '</span><span class="stat-value">' + count + '</span>' + bar(count, maxGenre, 'genre') + '</div>'; });
    html += '</div></div>';

    html += '<div class="stat-card"><h2>最喜欢的演员</h2><p class="stat-hint">出现于已匹配作品（已排除未知）</p><div class="stat-list">';
    if(actorList.length === 0) html += '<p class="stat-empty">暂无数据，请先进行元数据匹配</p>';
    else actorList.forEach(({ key, count }) => { html += '<div class="stat-row"><span class="stat-label">' + escapeHtml(key) + '</span><span class="stat-value">' + count + ' 部</span>' + bar(count, maxActor, 'actor') + '</div>'; });
    html += '</div></div>';

    html += '<div class="stat-card"><h2>常看导演</h2><p class="stat-hint">已匹配作品中的导演（已排除未知）</p><div class="stat-list">';
    if(directorList.length === 0) html += '<p class="stat-empty">暂无数据</p>';
    else directorList.forEach(({ key, count }) => { html += '<div class="stat-row"><span class="stat-label">' + escapeHtml(key) + '</span><span class="stat-value">' + count + ' 部</span>' + bar(count, maxDirector, 'director') + '</div>'; });
    html += '</div></div>';

    html += '<div class="stat-card"><h2>作品年份分布</h2><p class="stat-hint">按元数据中的上映/首播年份（支持 2024 或 2024-01-15 等格式）</p><div class="stat-list">';
    if(yearList.length === 0) html += '<p class="stat-empty">暂无数据，请先进行元数据匹配</p>';
    else yearList.forEach(({ key, count }) => { html += '<div class="stat-row"><span class="stat-label">' + escapeHtml(key) + ' 年</span><span class="stat-value">' + count + '</span>' + bar(count, maxYear, 'year') + '</div>'; });
    html += '</div></div>';

    html += '<div class="stat-card"><h2>我的评分分布</h2><p class="stat-hint">你对影片的打分（1–10 分）</p><div class="stat-list">';
    ratingDist.forEach(({ score, count }) => { html += '<div class="stat-row"><span class="stat-label">' + score + ' 分</span><span class="stat-value">' + count + ' 部</span>' + bar(count, maxRating, 'actor') + '</div>'; });
    html += '</div></div>';

    html += '<div class="stat-card stat-card-recommend"><h2>智能推荐</h2><p class="stat-hint">根据你的观影偏好（类型、演员、导演）由大模型推荐可能喜欢的影视</p><button type="button" id="btn-recommend" class="controls btn-recommend">根据我的偏好推荐</button><ul id="recommend-result" class="recommend-list" aria-live="polite"></ul></div>';
    html += '</div>';

    statsContent.innerHTML = html;
    statsContent.classList.remove('stats-size-compact', 'stats-size-normal');
    if(cardSize === 'compact') statsContent.classList.add('stats-size-compact');
    else statsContent.classList.add('stats-size-normal');

    const selLimit = document.getElementById('stats-display-limit');
    const selSize = document.getElementById('stats-card-size');
    if(selLimit) selLimit.addEventListener('change', () => {
      const val = parseInt(selLimit.value, 10);
      chrome.storage.local.set({ statsOptions: Object.assign({}, opts, { displayLimit: isNaN(val) ? 30 : val }) }, () => renderStats(allRecords));
    });
    if(selSize) selSize.addEventListener('change', () => {
      const val = selSize.value || 'normal';
      chrome.storage.local.set({ statsOptions: Object.assign({}, opts, { cardSize: val }) }, () => renderStats(allRecords));
    });
    lastStatsForRecommend = stats;
    const btnRec = document.getElementById('btn-recommend');
    const listRec = document.getElementById('recommend-result');
    if(btnRec && listRec){
      btnRec.addEventListener('click', async ()=>{
        btnRec.disabled = true;
        btnRec.textContent = '推荐中…';
        listRec.innerHTML = '';
        const prefs = lastStatsForRecommend ? {
          genres: (lastStatsForRecommend.genreList || []).slice(0, 8).map(x => x.key),
          actors: (lastStatsForRecommend.actorList || []).slice(0, 8).map(x => x.key),
          directors: (lastStatsForRecommend.directorList || []).slice(0, 5).map(x => x.key)
        } : {};
        const withRating = (allRecords || []).filter(r => r && r.user_rating != null && r.user_rating !== '');
        const withFav = (allRecords || []).filter(r => r && r.favorite === true);
        prefs.userRated = withRating.map(r => ({
          title: r.title || '',
          year: (r.tmdb_meta && r.tmdb_meta.year) ? String(r.tmdb_meta.year) : '',
          user_rating: Number(r.user_rating)
        })).slice(0, 30);
        prefs.userFavorites = withFav.map(r => ({
          title: r.title || '',
          year: (r.tmdb_meta && r.tmdb_meta.year) ? String(r.tmdb_meta.year) : ''
        })).slice(0, 30);
        // 已观看列表：推荐时必须排除，只推荐没看过的
        prefs.watchedTitles = (allRecords || []).filter(r => r && (r.title || '').trim()).map(r => ({
          title: (r.title || '').trim(),
          year: (r.tmdb_meta && r.tmdb_meta.year) ? String(r.tmdb_meta.year) : ''
        })).slice(0, 150);
        try {
          const res = await new Promise((resolve) => { chrome.runtime.sendMessage({ type: 'GET_RECOMMENDATIONS', preferences: prefs }, resolve); });
          if(res && res.ok && Array.isArray(res.list) && res.list.length){
            listRec.innerHTML = res.list.map((item, i) => '<li class="rec-item" data-i="' + i + '"><img class="rec-poster" alt="" src=""><div class="rec-body"><strong>' + escapeHtml(item.title || '') + '</strong>' + (item.year ? ' <span class="rec-year">(' + escapeHtml(item.year) + ')</span>' : '') + (item.reason ? '<div class="rec-reason">' + escapeHtml(item.reason) + '</div>' : '') + '</div></li>').join('');
            res.list.forEach((item, i) => {
              chrome.runtime.sendMessage({ type: 'GET_POSTER_FOR_TITLE', title: item.title, year: item.year }, r => {
                if(r && r.ok && r.poster_url && listRec){
                  const el = listRec.querySelector('.rec-item[data-i="' + i + '"] .rec-poster');
                  if(el) el.src = r.poster_url;
                }
              });
            });
          } else {
            listRec.innerHTML = '<li class="rec-empty">' + (res && res.error ? escapeHtml(res.error) : '暂无推荐，请先在设置中配置大模型 API Key 并完成部分元数据匹配') + '</li>';
          }
        } catch(e){
          listRec.innerHTML = '<li class="rec-empty">请求失败，请检查网络与 API 配置</li>';
        }
        btnRec.disabled = false;
        btnRec.textContent = '根据我的偏好推荐';
      });
    }
    });
  }

  let lastStatsForRecommend = null;

  async function loadAndRender(){
    __dbgLog({runId:'visual',hypothesisId:'V7',location:'visual.js:loadAndRender',message:'loadAndRender begin',data:{}});
    const recs = await getRecords();
    allRecords = recs || [];
    chrome.storage.local.get(['settings'], res => {
      const s = res.settings || {};
      _updatingFilters = true;
      if(libPlatform) libPlatform.value = s.defaultPlatform || 'all';
      if(libSort) libSort.value = s.defaultSort || 'desc';
      if(libMinProgress) libMinProgress.value = s.minProgress != null ? s.minProgress : '';
      if(libRatingFilter) libRatingFilter.value = 'all';
      if(libMinUserRating) libMinUserRating.value = '';
      if(libFavoriteFilter) libFavoriteFilter.value = 'all';
      if(libMatchFilter) libMatchFilter.value = 'all';
      setTimeout(() => { _updatingFilters = false; }, 0);
      render(applyLibraryFilter());
    });
    if(currentView === 'stats' && statsContent) renderStats(recs || []);
    const unmatched = (recs || []).filter(r=> r && !r.tmdb_id && r.title ).length;
    __dbgLog({runId:'visual',hypothesisId:'V8',location:'visual.js:loadAndRender',message:'loadAndRender counts',data:{total:(recs||[]).length,unmatched,matched:(recs||[]).filter(r=>r&&r.tmdb_id).length}});
    if(unmatched > 0 && !autoMatchRunning) startAutoMatch();
    else if(unmatched === 0 && !autoMatchRunning) setTmdbStatus('元数据匹配已完成');
  }

  function toCSV(recs){
    const headers = ['id','title','url','watch_start','progress','section','overview','genres','cast','director','year','vote_average','user_rating','user_review','favorite'];
    const lines = [headers.join(',')];
    recs.forEach(r=>{
      const m = r.tmdb_meta || {};
      const overview = (m.overview || '').replace(/"/g,'""').replace(/\n/g,' ');
      const genres = Array.isArray(m.genres) ? m.genres.join('、') : '';
      const cast = Array.isArray(m.cast) ? m.cast.join('、') : '';
      const director = m.director || '';
      const year = m.year || '';
      const vote = m.vote_average != null ? String(m.vote_average) : '';
      const userReview = (r.user_review || '').replace(/"/g,'""').replace(/\n/g,' ');
      const vals = [r.id, escapeCSV(r.title), '"'+(r.url||'').replace(/"/g,'""')+'"', r.watch_start || '', r.progress_percent ?? r.raw_meta?.progress ?? '', r.raw_meta?.section ?? '', '"'+overview+'"', escapeCSV(genres), escapeCSV(cast), escapeCSV(director), year, vote, r.user_rating != null ? String(r.user_rating) : '', '"'+userReview+'"', r.favorite ? '1' : '0'];
      lines.push(vals.join(','));
    });
    return lines.join('\n');
  }
  function escapeCSV(v){ if(v == null && v !== 0) return ''; return '"'+String(v).replace(/"/g,'""')+'"'; }

  let loadAndRenderDebounceTimer = null;
  function debouncedLoadAndRender(){
    if(loadAndRenderDebounceTimer) clearTimeout(loadAndRenderDebounceTimer);
    loadAndRenderDebounceTimer = setTimeout(() => {
      loadAndRenderDebounceTimer = null;
      loadAndRender();
    }, 400);
  }

  chrome.storage.onChanged.addListener((changes, area)=>{
    if(area !== 'local') return;
    if(changes.records){
      const newRecords = Array.isArray(changes.records.newValue) ? changes.records.newValue : [];
      allRecords = newRecords;
      render(applyLibraryFilter());
      if(currentView === 'stats' && statsContent) renderStats(allRecords);
      return;
    }
    // 实时进度：第 X/Y 条，已成功 A 未命中 B — 当前片名
    if(changes.tmdb_progress && changes.tmdb_progress.newValue){
      const p = changes.tmdb_progress.newValue;
      setTmdbStatus(`正在匹配：第 ${p.current}/${p.total} 条，已成功 ${p.matched} 未命中 ${p.failed} — 当前：${(p.title||'').slice(0,12)}${(p.title||'').length > 12 ? '…' : ''}`);
    }
    // 匹配结果通过 storage 下发，避免 callback 丢失导致一直显示“正在匹配”
    if(changes.tmdb_batch_result && changes.tmdb_batch_result.newValue){
      const v = changes.tmdb_batch_result.newValue;
      const { matched, failed, remaining } = v;
      setTmdbStatus(remaining > 0 ? `本批完成：成功 ${matched}，未命中 ${failed}；剩余 ${remaining} 条，继续匹配中…` : `匹配完成：本批成功 ${matched}，未命中 ${failed}`);
      chrome.storage.local.remove(['tmdb_progress'], ()=>{});
      autoMatchRunning = false;
      if(loadAndRenderDebounceTimer){ clearTimeout(loadAndRenderDebounceTimer); loadAndRenderDebounceTimer = null; }
      loadAndRender();
      if(remaining > 0 && !matchPaused) setTimeout(startAutoMatch, 600);
      else { autoMatchRunning = false; updateMatchHintAndPauseBtn(); }
    }
    // 上次匹配调试信息（第一条的匹配结果，便于排查“为什么匹配不到”）
    if(changes.tmdb_last_debug && changes.tmdb_last_debug.newValue){
      const d = changes.tmdb_last_debug.newValue;
      setTmdbDebug(d.title ? `上次：${(d.title||'').slice(0,10)}${(d.title||'').length > 10 ? '…' : ''} → ${d.gotMatch ? '成功' : '未命中'}${d.apiInfo ? ' ' + d.apiInfo : ''}${d.err ? ' ' + d.err : ''}` : '');
    }
  });

  loadAndRender();
});
