function simpleHash(str){
  let hash = 0;
  const text = String(str || '');
  for(let i = 0; i < text.length; i++){
    hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(16);
}

function formatDuration(sec){
  if(!sec) return '0分钟';
  const m = Math.floor(sec/60);
  if(m < 60) return m + '分钟';
  const h = (m/60).toFixed(1);
  return h + '小时';
}

function renderStats(records){
  const total = records.length;
  // 平均观看进度（百分比）
  const progressVals = records.map(r => (r.progress_percent ?? r.raw_meta?.progress ?? null)).filter(v=>v!=null && !isNaN(v));
  const avgProgress = progressVals.length ? (progressVals.reduce((s,v)=>s+v,0)/progressVals.length) : 0;
  const completed = records.filter(r=> (r.progress_percent ?? r.raw_meta?.progress ?? 0) >= 100 ).length;
  document.getElementById('totalCount').textContent = total;
  document.getElementById('totalHours').textContent = progressVals.length ? `${Math.round(avgProgress)}%` : '-';
  document.getElementById('last7').textContent = completed + '部';
}

function renderList(records){
  const container = document.getElementById('recordList');
  container.innerHTML = '';
  records.forEach(r=>{
    const epTextField = r.raw_meta?.ep_text;
    const epRaw = (r.raw_meta && r.raw_meta.ep !== undefined) ? r.raw_meta.ep : null;
    const totalRaw = r.total_episodes ?? r.total_ep ?? null;
    const totalValid = Number.isInteger(totalRaw) && totalRaw >= 2 && totalRaw <= 2000;
    const prog = (r.progress_percent ?? r.raw_meta?.progress ?? null);
    let detail = '-';

    // 综艺：只保留“09-14期 已看1%”这类片段，优先匹配区间“XX-XX期”，避免匹配到前面的“14期”
    function normalizeVarietyText(t){
      if(!t || typeof t !== 'string') return t;
      const s = t.trim();
      const intervalRe = /\d{1,3}\s*[-~～至]\s*\d{1,3}\s*期/;
      const intervalMatch = s.match(intervalRe);
      if(intervalMatch && intervalMatch.index !== undefined){
        return s.slice(intervalMatch.index).trim();
      }
      const singleRe = /第?\s*\d+\s*期/;
      const singleMatch = s.match(singleRe);
      if(singleMatch && singleMatch.index !== undefined){
        return s.slice(singleMatch.index).trim();
      }
      return s;
    }

    if(typeof epTextField === 'string' && epTextField.trim()){
      let t = epTextField.trim();
      // 爱奇艺综艺：只保留“第N期 / XX-XX期 …”部分
      if(r.platform === 'iqiyi' && /期/.test(t)){
        t = normalizeVarietyText(t);
      }
      detail = t;
    }else if(typeof epRaw === 'string' && epRaw.trim()){
      let t = epRaw.trim();
      if(/期/.test(t)){ // 综艺：展示“第X期/XX-XX期 已看Y%”等；同样去掉多余前缀
        if(r.platform === 'iqiyi'){
          t = normalizeVarietyText(t);
        }
        detail = t;
      }else{
        const m = t.match(/第?\s*(\d+)\s*集/);
        if(m){
          const epNum = parseInt(m[1],10);
          detail = '第' + epNum + '集' + (totalValid ? (' / 全' + totalRaw + '集') : '');
        }
      }
    }else if(typeof epRaw === 'number' && isFinite(epRaw)){
      detail = '第' + epRaw + '集' + (totalValid ? (' / 全' + totalRaw + '集') : '');
    }
    if(detail === '-' && prog !== null && prog !== undefined){
      const p = Math.round(parseFloat(prog));
      detail = (isFinite(p) ? (p + '%') : String(prog));
    }
    const posterUrl = r.tmdb_meta?.poster_url || r.thumbnail_url || '';
    const rating = r.tmdb_meta?.vote_average != null ? Number(r.tmdb_meta.vote_average).toFixed(1) : '';
    const el = document.createElement('div');
    el.className = 'record';
    el.innerHTML = `
      <img src="${posterUrl}" alt="thumb" onerror="this.style.display='none'" />
      <div class="meta">
        <div class="title"></div>
        <div class="sub">${r.platform} · ${ detail }</div>
      </div>
      <div class="actions">
        <button data-id="${r.id}" class="open">打开</button>
        <button data-id="${r.id}" class="del">×</button>
      </div>
    `;
    const titleDiv = el.querySelector('.meta .title');
    titleDiv.textContent = r.title || '';
    if(rating){ const sp = document.createElement('span'); sp.className = 'tmdb-rating'; sp.textContent = ' ★ ' + rating; titleDiv.appendChild(sp); }
    container.appendChild(el);
  });
}

function loadRecords(cb){
  chrome.storage.local.get(['records'], res=>{
    const records = res.records || [];
    cb(records);
  });
}

function saveRecords(records, cb){
  chrome.storage.local.set({records}, cb||(()=>{}));
}

function exportCSV(records){
  if(!records || records.length===0) return alert('没有数据可导出');
  const header = ['id','platform','title','url','total_episodes','progress_percent','thumbnail_url','raw_meta'];
  const rows = records.map(r=>header.map(h=>{
    let v = r[h];
    if(h === 'progress_percent' && (v==null || v===undefined)) v = (r.raw_meta && r.raw_meta.progress) ? r.raw_meta.progress : v;
    if(typeof v === 'object') v = JSON.stringify(v);
    if(v==null) v = '';
    return '"'+String(v).replace(/"/g,'""')+'"';
  }).join(','));
  const csv = '\uFEFF' + header.join(',') + '\n' + rows.join('\n');
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'watch_records.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function exportJSON(records){
  if(!records || records.length===0) return alert('没有数据可导出');
  const blob = new Blob([JSON.stringify(records,null,2)], {type:'application/json;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'watch_records.json'; a.click();
  URL.revokeObjectURL(url);
}

function applyFilters(records, opt){
  const s = Object.assign({platform:'all', sort:'desc', keyword:''}, opt||{});
  let list = records.slice();
  const supported = new Set(['tencent','iqiyi','mgtv']);
  if(s.platform && s.platform !== 'all' && supported.has(s.platform)){
    list = list.filter(r=>r.platform===s.platform);
  }
  if(s.keyword && s.keyword.trim()){
    const kw = s.keyword.trim().toLowerCase();
    list = list.filter(r=> (r.title||'').toLowerCase().includes(kw));
  }
  if(s.sort === 'asc'){
    list.sort((a,b)=>{
      const ta = a.watch_start ? new Date(a.watch_start).getTime() : 0;
      const tb = b.watch_start ? new Date(b.watch_start).getTime() : 0;
      return ta - tb;
    });
  }else{
    list.sort((a,b)=>{
      const ta = a.watch_start ? new Date(a.watch_start).getTime() : 0;
      const tb = b.watch_start ? new Date(b.watch_start).getTime() : 0;
      return tb - ta;
    });
  }
  return list;
}

function bindActions(){
  let allRecords = [];
  let grabbing = false;
  const $ = id=>document.getElementById(id);
  document.getElementById('btnClear').addEventListener('click', ()=>{
    if(!confirm('确定清空所有记录？')) return;
    saveRecords([], ()=>{ allRecords=[]; renderStats([]); renderList([]); });
  });
  document.getElementById('btnExport').addEventListener('click', ()=>{
    loadRecords(records=>{
      const fmtSel = $('exportFormat');
      const rngSel = $('exportRange');
      const fmt = fmtSel ? fmtSel.value : 'csv';
      const rng = rngSel ? rngSel.value : 'all';
      const st = {
        platform: ($('platformFilter')||{}).value || 'all',
        sort: ($('sortOrder')||{}).value || 'desc',
        keyword: ($('keyword')||{}).value || ''
      };
      let data = records.slice();
      if(rng === 'platform'){
        if(st.platform && st.platform!=='all') data = data.filter(r=>r.platform===st.platform);
      }
      if(fmt === 'json') exportJSON(data); else exportCSV(data);
    });
  });
  const btnDemo = document.getElementById('btnDemo');
  if(btnDemo){
    btnDemo.addEventListener('click', async ()=>{
      const url = chrome.runtime.getURL('demo-data.json');
      const res = await fetch(url);
      const data = await res.json();
      saveRecords(data, ()=>{ allRecords=data; const cur = applyFilters(allRecords, currentState()); renderStats(cur); renderList(cur); });
    });
  }
  if(document.getElementById('btnSettings')){
    document.getElementById('btnSettings').addEventListener('click', ()=>{ chrome.runtime.openOptionsPage(); });
  }
  const btnVisual = document.getElementById('btnVisual');
  if(btnVisual){ btnVisual.addEventListener('click', ()=>{ chrome.tabs.create({url: chrome.runtime.getURL('visual.html')}); }); }
  document.getElementById('btnGrabPage').addEventListener('click', ()=>{
    if(grabbing) return;
    grabbing = true;
    const btn = document.getElementById('btnGrabPage');
    const oldText = btn.textContent;
    btn.disabled = true; btn.textContent = '抓取中...';
    chrome.tabs.query({active:true,currentWindow:true}, (tabs)=>{
      const tab = tabs && tabs[0];
      if(!tab){ 
        grabbing=false; 
        btn.disabled=false; btn.textContent = oldText;
        return alert('未找到活动标签页'); 
      }
      const sendAndReceive = (attempt=0) => new Promise((resolve, reject)=>{
        chrome.tabs.sendMessage(tab.id, {type:'EXTRACT_NOW'}, (resp)=>{
          if(!chrome.runtime.lastError && resp && resp.data) return resolve(resp);
          return reject(new Error(chrome.runtime.lastError?.message || 'no_response'));
        });
      });

      const injectContentScript = () => new Promise((resolve, reject)=>{
        chrome.scripting.executeScript({target:{tabId: tab.id}, files:['content_script.js']}, ()=>{
          if(chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
          resolve();
        });
      });

      const handleExtractResp = (resp)=>{
        let recs = resp.data; if(!Array.isArray(recs)) recs = [recs];
        recs = recs.map((r, index)=>({...r, id: r.id || ('r' + simpleHash(JSON.stringify({
          title: r.title || '',
          url: r.url || '',
          platform: r.platform || '',
          watch_start: r.watch_start || '',
          index
        })))}));
        chrome.runtime.sendMessage({type:'SAVE_RECORDS', records: recs}, (res)=>{
          if(!res){ 
            grabbing=false; 
            btn.disabled=false; btn.textContent = oldText;
            return alert('保存失败'); 
          }
          alert('已保存 '+res.added+' 条，已存在 '+res.skipped+' 条');
          loadRecords(records=>{
            allRecords = records;
            const cur = applyFilters(allRecords, currentState());
            renderStats(cur); renderList(cur);
            grabbing=false; 
            btn.disabled=false; btn.textContent = oldText;
          });
        });
      };

      (async ()=>{
        try{
          const resp = await sendAndReceive();
          handleExtractResp(resp);
        }catch(e){
          try{
            await injectContentScript();
          }catch(err){
            grabbing=false; 
            btn.disabled=false; btn.textContent = oldText;
            return alert('注入内容脚本失败：' + err.message);
          }
          const delays = [150, 350, 700, 1200];
          let lastErr = null;
          for(let i=0;i<delays.length;i++){
            await new Promise(r=>setTimeout(r, delays[i]));
            try{
              const resp2 = await sendAndReceive(i+1);
              handleExtractResp(resp2);
              return;
            }catch(err2){ lastErr = err2; }
          }
          grabbing=false; 
          btn.disabled=false; btn.textContent = oldText;
          alert('无法抓取：' + (lastErr?.message || '对内容脚本无响应，请刷新页面或确认页面允许扩展注入后重试。'));
        }
      })();
    });
  });

  document.getElementById('recordList').addEventListener('click', (e)=>{
    const id = e.target.dataset.id;
    if(!id) return;
    if(e.target.classList.contains('del')){
      loadRecords(records=>{
        const next = records.filter(r=>r.id !== id);
        saveRecords(next, ()=>{
          allRecords = next;
          const cur = applyFilters(allRecords, currentState());
          renderStats(cur); renderList(cur);
        });
      });
    } else if(e.target.classList.contains('open')){
      loadRecords(records=>{
        const rec = records.find(r=>r.id===id);
        if(rec && rec.url) chrome.tabs.create({url:rec.url});
      });
    }
  });

  function currentState(){
    return {
      platform: (document.getElementById('platformFilter')||{}).value || 'all',
      sort: (document.getElementById('sortOrder')||{}).value || 'desc',
      keyword: (document.getElementById('keyword')||{}).value || ''
    };
  }

  ['platformFilter','sortOrder','keyword'].forEach(id=>{
    const el = document.getElementById(id);
    if(!el) return;
    const evt = (id==='keyword')?'input':'change';
    el.addEventListener(evt, ()=>{
      loadRecords(records=>{
        allRecords = records;
        const cur = applyFilters(allRecords, currentState());
        renderStats(cur); renderList(cur);
      });
    });
  });

  chrome.storage.local.get(['settings'], res=>{
    const s = Object.assign({ defaultPlatform:'all', defaultSort:'desc', defaultRange:'all' }, res.settings || {});
    const pf = document.getElementById('platformFilter');
    const so = document.getElementById('sortOrder');
    if(pf) pf.value = s.defaultPlatform;
    if(so) so.value = s.defaultSort;
    loadRecords(records=>{
      allRecords = records;
      const cur = applyFilters(allRecords, currentState());
      renderStats(cur); renderList(cur);
    });
  });

  // 监听存储变化（例如通过页面浮动按钮保存后自动刷新弹窗）
  chrome.storage.onChanged.addListener((changes, area)=>{
    if(area === 'local' && changes.records){
      loadRecords(records=>{
        allRecords = records;
        const cur = applyFilters(allRecords, currentState());
        renderStats(cur); renderList(cur);
      });
    }
  });
}

// init
bindActions();
