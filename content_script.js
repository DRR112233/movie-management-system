// 内容脚本：插入“抓取记录”按钮，尝试从页面中提取视频链接/标题/封面并发送到后台保存
(function(){
  const host = location.hostname || '';
  const platform =
    host.includes('v.qq.com') ? 'tencent' :
    host.includes('iqiyi.com') ? 'iqiyi' :
    host.includes('youku.com') ? 'youku' :
    host.includes('mgtv.com') ? 'mgtv' :
    'unknown';

  function normalizeUrl(u){ try{ const url = new URL(u, location.href); return url.href.split('#')[0].split('?')[0]; }catch(e){ return u; } }
  
  // 确定性 ID 生成：移除随机数，确保同一内容产生同一 ID，防止重复抓取
  function genId(str){ 
    if (!str) return 'empty';
    try{ 
      return btoa(unescape(encodeURIComponent(str))).replace(/=+$/,''); 
    }catch(e){ 
      // 备用确定性哈希：如果 btoa 失败，使用简单的字符串哈希
      let hash = 0;
      for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash) + str.charCodeAt(i);
        hash |= 0;
      }
      return 'h' + Math.abs(hash).toString(36);
    } 
  }

  function extractTencent(){
    try{
      const url = normalizeUrl(location.href);
      // 如果是历史页，尝试遍历列表中的每一条记录
      if(url.includes('/u/history') || url.includes('/user/history') || url.includes('/history')){
        // 先尝试定位页面中最可能的“历史记录列表”容器：选取包含最多带图片链接的容器
        function findBestContainer(){
          const candidates = Array.from(document.querySelectorAll('div,ul,section'));
          let best = document;
          let bestCount = 0;
          candidates.forEach(el=>{
            try{
              const count = el.querySelectorAll('a[href] img').length;
              if(count > bestCount){ bestCount = count; best = el; }
            }catch(e){}
          });
          // 需要至少 3 个带图链接才认为是内容列表，否则回退到 document
          return bestCount >= 3 ? best : document;
        }

        const container = findBestContainer();

        // 如果页面存在腾讯历史的网格容器（使用你提供的精确选择器优先匹配）
        const historyContainer = document.querySelector('.grid-waterfall__content.grid-waterfall__content--web') || document.querySelector('.grid-waterfall__content') || document.querySelector('.history-list') || document.querySelector('[module-id="history"]');
        if(historyContainer){
          // 遍历整个文档的所有历史条目，避免只取到第一个模块的情况
          const items = Array.from(document.querySelectorAll('.history-item'));
          const list = new Map();
          items.forEach(item=>{
            try{
              // 片名：优先使用你提供的选择器
              const titleEl = item.querySelector('.history-item__title > span') || item.querySelector('.history-item__title--main-title') || item.querySelector('.title-ellipsis_1');
              const title = titleEl?.getAttribute('title') || titleEl?.textContent?.trim() || '';
              // 集数/副标题
              const epEl = item.querySelector('.history-item__title > div > span.title-ellipsis_1.history-item__title--sub-title__text') || item.querySelector('.history-item__title--sub-title__text');
              const epText = epEl?.getAttribute('title') || epEl?.textContent?.trim() || '';
              // 进度/百分比：取 .actual-progress 的 width
              const progEl = item.querySelector('.actual-progress') || item.querySelector('.history-item__title--sub-title__suffix');
              let progress = '';
              if(progEl && progEl.title) progress = progEl.title;
              else if(progEl && progEl.style && progEl.style.width) progress = progEl.style.width;
              // 如果是百分比形式（如 '20%'）或 width (如 '20%'), 保留为百分比
              if(progress && !progress.includes('%') && progEl && progEl.style && progEl.style.width) progress = progEl.style.width;
              const img = item.querySelector('.poster__img')?.src || item.querySelector('img.poster__img')?.getAttribute('data-src') || '';
              const a = item.querySelector('a[href]');
              // 如果条目没有直接的链接，优先使用 dt-params 中的 cid 或 vid 构造一个合理的条目 URL，避免退回到整页 URL
              let link = null;
              if(a) link = normalizeUrl(a.href);
              const dt = item.getAttribute('dt-params') || item.getAttribute('data-params') || '';
              let vid = null; let cid = null;
              if(dt){
                const mVid = dt.match(/vid=([^&"']+)/i);
                const mCid = dt.match(/cid=([^&"']+)/i);
                if(mVid) vid = decodeURIComponent(mVid[1]);
                if(mCid) cid = decodeURIComponent(mCid[1]);
              }
              if(!link){
                if(vid) link = 'https://v.qq.com/x/cover/' + vid + '.html';
                else if(cid) link = 'https://v.qq.com/x/cover/' + cid + '.html';
                else link = normalizeUrl(location.href) + '#item-' + genId([title, item.textContent || '', location.pathname].join('|'));
              }
              const id = vid ? ('tencent_'+vid) : (cid ? ('tencent_cid_'+cid) : genId(link));
              let watch_start = new Date().toISOString();
              // 优先解析条目内的时间节点；如果没有，则尝试读取模块标题（例如“昨日”“更早”“更多”）
              const timeNode = item.querySelector('.time') || item.querySelector('.date') || item.querySelector('.update_time');
              if(timeNode && timeNode.textContent){ const parsed = Date.parse(timeNode.textContent.trim()); if(!isNaN(parsed)) watch_start = new Date(parsed).toISOString(); }
              // 从上层模块获取分组标题（例如页面片段中 .today-module > .mod-title）以保留 "昨日/更早/更多" 信息
              const moduleEl = item.closest('.today-module') || item.closest('.mod-container') || item.closest('[module-id]');
              const sectionLabel = moduleEl?.querySelector('.mod-title')?.textContent?.trim() || null;
              // 根据常见中文标签做简单推断：'昨日' -> 昨日的 ISO 字符串；'今日'/'今天' -> 今天；其他保留为 raw_meta
              if(!timeNode && sectionLabel){
                const lbl = sectionLabel.replace(/\s+/g,'');
                if(/^(昨日|昨天)$/.test(lbl)){
                  const d = new Date(); d.setDate(d.getDate()-1); watch_start = d.toISOString();
                }else if(/^(今日|今天)$/.test(lbl)){
                  watch_start = new Date().toISOString();
                }
              }
              const duration_seconds = 0;
              // 将 progress 从 'width' 转为数值百分比（如 '20%'=>20）以便后续展示
              const progressPercent = typeof progress === 'string' && progress.includes('%') ? parseFloat(progress) : null;
              // 解析总集数（角标底部文字，例如 “全24集”）
              const totalEl = item.querySelector('.corner.corner-bottomright.history-item-poster__corner') || item.querySelector('.poster__front-layer .corner.corner-bottomright') || item.querySelector('.history-item-poster__corner.corner-bottomright');
              const totalText = totalEl?.textContent?.trim() || '';
              const totalMatch = totalText.match(/(\d+)/);
              const totalEpisodes = totalMatch ? parseInt(totalMatch[1],10) : null;
              if(!list.has(link)) list.set(link, { id, platform:'tencent', title, url:link, 
                total_ep: totalEpisodes,
                progress: progressPercent,
                total_episodes: totalEpisodes,
                progress_percent: progressPercent,
                duration_seconds: 0, thumbnail_url: img,
                raw_meta: {vid, cid, ep: epText, progress: progressPercent, section: sectionLabel} });
            }catch(e){ }
          });
          return Array.from(list.values());
        }

        // 否则回退到在选定 container 内扫描链接的通用策略
        const anchors = Array.from(container.querySelectorAll('a[href]'));
        const vids = new Map();
        const blacklist = ['/channel/', '/topic/', '/about', '/download', '/adoptout', '/ads', '/bia/','/biu/', '/cgi-bin/'];
        const isLikelyVideoLink = (link, a)=>{
          if(!link) return false;
          try{
            const u = new URL(link);
            if(u.pathname === '/' || u.pathname.length < 3) return false;
            for(const b of blacklist) if(u.pathname.includes(b)) return false;
            if(/\.html($|\?)/i.test(u.pathname)) return true;
            if(/\/x\//i.test(u.pathname)) return true;
            if(/play|view|cover|detail|item/.test(u.pathname)) return true;
            if(a.querySelector('img')) return true;
          }catch(e){ }
          return false;
        };

        anchors.forEach(a=>{
          try{
            const href = a.href; if(!href) return;
            if(!href.includes('v.qq.com')) return;
            const link = normalizeUrl(href);
            if(vids.has(link)) return;
            if(!isLikelyVideoLink(link, a)) return;
            const title = a.getAttribute('title') || a.getAttribute('data-title') || (a.textContent||'').trim() || document.querySelector('meta[property="og:title"]')?.content || '';
            const img = a.querySelector('img')?.src || a.querySelector('img')?.getAttribute('data-src') || document.querySelector('meta[property="og:image"]')?.content || '';
            let watch_start = new Date().toISOString();
            const li = a.closest('li') || a.closest('.item') || a.closest('.card') || a.parentElement;
            const timeNode = li?.querySelector('.time') || li?.querySelector('.date') || li?.querySelector('.video_time') || li?.querySelector('.update_time');
            if(timeNode && timeNode.textContent){ const txt = timeNode.textContent.trim(); const parsed = Date.parse(txt); if(!isNaN(parsed)) watch_start = new Date(parsed).toISOString(); }
            let duration_seconds = 0;
            const durNode = li?.querySelector('.duration') || a.querySelector('.duration');
            if(durNode && durNode.textContent){ const parts = durNode.textContent.trim().split(':').map(p=>parseInt(p,10)||0); if(parts.length===3) duration_seconds = parts[0]*3600 + parts[1]*60 + parts[2]; else if(parts.length===2) duration_seconds = parts[0]*60 + parts[1]; else duration_seconds = parts[0] || 0; }
            let vid = null;
            const patterns = [/\/x\/cover\/([\w\-]+)\.html/i, /play\/([\w\-]+)\.html/i, /view\/([\w\-]+)\.html/i, /\/([a-z0-9_\-]+)\.html/i];
            for(const p of patterns){ const m = link.match(p); if(m){ vid = m[1]; break; } }
            const id = vid ? ('tencent_'+vid) : genId(link);
            vids.set(link, {
              id, platform:'tencent', title, url:link, watch_start, 
              total_ep: null, progress: null,
              total_episodes: null, progress_percent: null,
              duration_seconds, thumbnail_url: img, raw_meta:{source:'history'}
            });
          }catch(e){ }
        });
        if(vids.size>0) return Array.from(vids.values());
        }
      const title = document.querySelector('meta[property="og:title"]')?.content || document.title || '';
      let vid = null;
      const vidPatterns = [/\/x\/cover\/([\w\-]+)\.html/i, /play\/([\w\-]+)\.html/i, /view\/([\w\-]+)\.html/i, /\/([a-z0-9_\-]+)\.html/i];
      for(const p of vidPatterns){ const m = url.match(p); if(m){ vid = m[1]; break; } }
      const img = document.querySelector('meta[property="og:image"]')?.content || '';
      let duration_seconds = 0;
      const durNode = document.querySelector('.duration') || document.querySelector('.mod_info .time') || document.querySelector('.video_time');
      if(durNode && durNode.textContent){
        const parts = durNode.textContent.trim().split(':').map(p=>parseInt(p,10)||0);
        if(parts.length===3) duration_seconds = parts[0]*3600 + parts[1]*60 + parts[2];
        else if(parts.length===2) duration_seconds = parts[0]*60 + parts[1];
        else duration_seconds = parts[0] || 0;
      }
      const id = vid ? (platform + '_' + vid) : genId(url);
      return [{
        id,
        platform,
        title: title,
        url: url,
        total_ep: null,
        progress: null,
        total_episodes: null,
        progress_percent: null,
        watch_start: new Date().toISOString(),
        duration_seconds: duration_seconds,
        thumbnail_url: img,
        raw_meta: {vid}
      }];
    }catch(e){
      return [];
    }
  }

  function extractIqiyi(){
    try{
      const container =
        document.querySelector('.history_innerContainer__0Sewn') ||
        document.querySelector('[class*="history_innerContainer"]') ||
        document.body;

      const results = new Map();
      const byKey = new Map();
      function score(r){
        let s = 0;
        if(r?.raw_meta?.tv_id) s += 8;
        if(r?.raw_meta?.ep !== undefined && r?.raw_meta?.ep !== null) s += 4;
        if(r?.progress !== undefined && r?.progress !== null) s += 2;
        if(r?.thumbnail_url) s += 1;
        if(r?.raw_meta?.hint) s -= 3;
        return s;
      }
      function keyFor(r){
        const tv = r?.raw_meta?.tv_id;
        const aid = r?.raw_meta?.album_id;
        const ep = r?.raw_meta?.ep;
        const t = r?.title || '';
        if(tv) return 'tvid:'+tv;
        if(aid && (ep !== undefined && ep !== null)) return 'aid:'+aid+':ep:'+ep;
        if(aid) return 'aid:'+aid+':title:'+genId(t);
        if(ep !== undefined && ep !== null) return 'title:'+genId(t)+':ep:'+ep;
        return 'title:'+genId(t);
      }
      function addRec(r){
        const k = keyFor(r);
        const prev = byKey.get(k);
        if(!prev || score(r) > score(prev)) byKey.set(k, r);
      }
      let sections = Array.from(container.querySelectorAll('[class*="history_periodSection"]'));
      if(sections.length === 0) sections = Array.from(container.querySelectorAll('.history_periodSection__3aJnd'));
      if(sections.length === 0) sections = [container];

      sections.forEach(section=>{
        const labelEl =
          section.querySelector('[class*="history_periodText"]') ||
          section.querySelector('.history_periodText__tFKs8');
        const sectionLabel = labelEl && labelEl.textContent ? labelEl.textContent.trim() : '';

        let items = Array.from(section.querySelectorAll('[class*="tiles-item_container"]'));
        if(items.length === 0) items = Array.from(section.querySelectorAll('.tiles-item_container__OaNPB'));
        if(items.length === 0) items = Array.from(section.querySelectorAll('#tiles_item'));
        if(items.length === 0){
          items = Array.from(section.querySelectorAll('li,div')).filter(el=>{
            return el.querySelector('a[href*="iqiyi.com"], a[href^="/v_"], a[href*="/v_"]') &&
                   (el.querySelector('img') || el.querySelector('[class*="poster"]'));
          });
        }

        items.forEach(item=>{
          try{
            if(item.offsetWidth === 0 || item.offsetHeight === 0){
              return;
            }

            const titleEl =
              item.querySelector('#title_row') ||
              item.querySelector('[class*="tiles-item_title"]') ||
              item.querySelector('.tiles-item_title_multi__Z76+A') ||
              item.querySelector('[title]') ||
              item.querySelector('a[title]') ||
              item.querySelector('img[alt]');
            let title = '';
            if(titleEl){
              title = (titleEl.getAttribute('title') || titleEl.getAttribute('alt') || titleEl.textContent || '').trim();
            }

            const descEl =
              item.querySelector('#desc_row [class*="tiles-item_desc_watch"]') ||
              item.querySelector('.tiles-item_desc_watch__c6F5L');
            const watchDesc = (descEl && (descEl.getAttribute('title') || descEl.textContent) || '').trim();
            let progress = null;
            let currentEp = null;
            let epText = null;
            if(watchDesc){
              const mPerc = watchDesc.match(/(\d+)%/);
              if(mPerc){ progress = parseFloat(mPerc[1]); }
              const mEp = watchDesc.match(/第?(\d+)[集话]/);
              if(mEp){ currentEp = parseInt(mEp[1],10); }
              // 尝试从描述中提取“第N期...”等综艺信息全文
              const mVariety = watchDesc.match(/第?\s*\d+\s*期[^，。；\n]*/);
              if(mVariety){ epText = mVariety[0].trim(); }
            }

            const bar = item.querySelector('#sub') || item.querySelector('[class*="progress-bar"]');
            if(!progress && bar && bar.style && bar.style.width){
              const mBar = bar.style.width.match(/(\d+(?:\.\d+)?)%/);
              if(mBar) progress = parseFloat(mBar[1]);
            }

            // 当 watchDesc/选择器失效时，使用卡片文本兜底解析（日志已证明文本中含“第N集”“XX集全”“已看YY%”）
            if(!watchDesc){
              const raw = (item.textContent || '').replace(/\s+/g,' ').trim();
              if(progress === null || progress === undefined){
                const mPerc2 = raw.match(/(\d+(?:\.\d+)?)%/);
                if(mPerc2) progress = parseFloat(mPerc2[1]);
              }
              if(!epText){
                const mVariety2 = raw.match(/第?\s*\d+\s*期[^，。；\n]*/);
                if(mVariety2) epText = mVariety2[0].trim();
              }
              if(currentEp === null || currentEp === undefined){
                const mEp2 = raw.match(/看至\s*第?\s*(\d+)\s*(集|话)|第\s*(\d+)\s*(集|话)|更新至\s*(\d+)\s*集/);
                const epNum = mEp2 ? (mEp2[1] || mEp2[3] || mEp2[5]) : null;
                if(epNum) currentEp = parseInt(epNum,10);
              }
            }

            // 优先用条目内指向播放页/专辑页的链接（/v_xxx.html 或 /a_xxx.html），避免用到 api/timestamp 等坏链
            let titleLinkA =
              item.querySelector('a[href*="/v_"][href*=".html"], a[href*="/a_"][href*=".html"]') ||
              item.querySelector('#titles a') ||
              item.querySelector('a[href*="iqiyi.com"]') ||
              item.querySelector('a[href^="/v_"], a[href*="/v_"]') ||
              item.querySelector('a[href^="/a_"], a[href*="/a_"]') ||
              item.querySelector('a[data-href], [data-href], [data-url], [data-link]');

            let link = '';
            let hrefCandidate = '';
            // #region agent log (iqiyi link sample helper)
            if(typeof window.__iqiyi_link_log_count === 'undefined') window.__iqiyi_link_log_count = 0;
            // #endregion
            if(titleLinkA){
              hrefCandidate = titleLinkA.getAttribute('href') || titleLinkA.getAttribute('data-href') || titleLinkA.getAttribute('data-url') || titleLinkA.getAttribute('data-link') || '';
            }
            if(hrefCandidate && !/^javascript:/i.test(hrefCandidate)){
              try{
                const u = new URL(hrefCandidate, location.href);
                const pathname = u.pathname || '';
                const isBadPath = /\/api\//i.test(pathname) || /callback/i.test(pathname) || /timestamp/i.test(pathname) || /\/tvg\//i.test(pathname) || /to_page_url/i.test(pathname);
                let watchPath = null;
                const vMatch = pathname.match(/\/v_([a-zA-Z0-9_-]+)\.html/i);
                const aMatch = pathname.match(/\/a_([a-zA-Z0-9_-]+)\.html/i);
                if(vMatch) watchPath = '/v_' + vMatch[1] + '.html';
                else if(aMatch) watchPath = '/a_' + aMatch[1] + '.html';
                else if(isBadPath){
                  const vLink = item.querySelector('a[href*="/v_"], a[href*="/a_"]');
                  const vHref = vLink && (vLink.getAttribute('href') || vLink.getAttribute('data-href') || '');
                  if(vHref){
                    try{
                      const vu = new URL(vHref, location.href);
                      const p = vu.pathname || '';
                      const vm = p.match(/\/v_([a-zA-Z0-9_-]+)\.html/i);
                      const am = p.match(/\/a_([a-zA-Z0-9_-]+)\.html/i);
                      if(vm) watchPath = '/v_' + vm[1] + '.html';
                      else if(am) watchPath = '/a_' + am[1] + '.html';
                    }catch(ee){}
                  }
                }
                if(watchPath){
                  link = location.origin + watchPath;
                } else if(isBadPath){
                  // 坏路径（如 /tvg/to_page_url）不能作为 base；爱奇艺搜索页格式为 /search/关键词.html
                  const kw = (title||'').trim().slice(0,80);
                  link = location.origin + '/search/' + encodeURIComponent(kw) + '.html';
                } else {
                  const base = normalizeUrl(u.href);
                  const tvId = u.searchParams.get('tv_id') || u.searchParams.get('tvid');
                  const albumId = u.searchParams.get('album_id') || u.searchParams.get('aid');
                  if(tvId) link = base + '#tvid-' + tvId;
                  else if(currentEp !== null && currentEp !== undefined) link = base + '#ep-' + currentEp;
                  else if(albumId) link = base + '#aid-' + albumId;
                  else link = base + '#title-' + genId(title);
                }
                // #region agent log (iqiyi link sample)
                if(window.__iqiyi_link_log_count < 5){
                  window.__iqiyi_link_log_count++;
                  try{
                    chrome.runtime.sendMessage({type:'DBG_LOG', payload:{runId:'iqiyi',hypothesisId:'I1',location:'content_script.js:extractIqiyi',message:'iqiyi link built',data:{pageOrigin:location.origin,hrefPath:(pathname||'').slice(0,80),finalLink:link.slice(0,120),isBadPath,hasV:!!watchPath,isSearchFallback:link.indexOf('/s?kw=')!==-1}}}, ()=>{});
                  }catch(e){}
                }
                // #endregion
              }catch(e){
                link = normalizeUrl(hrefCandidate) + '#title-' + genId(title);
              }
            }else{
              link = location.origin + location.pathname + '#title-' + genId(title);
            }
            let albumId = null;
            let tvId = null;
            if(titleLinkA && hrefCandidate){
              try{
                const u = new URL(hrefCandidate, location.href);
                albumId = u.searchParams.get('album_id') || u.searchParams.get('aid');
                tvId = u.searchParams.get('tv_id') || u.searchParams.get('tvid');
              }catch(e){}
            }

            const imgEl =
              item.querySelector('img.card-memos_poster__GmcdQ') ||
              item.querySelector('img');
            const img = imgEl?.src || imgEl?.getAttribute('data-src') || '';

            const totalEl =
              item.querySelector('.card-memos_update_info_text__M8ybR') ||
              item.querySelector('[class*="card-memos_update_info"]');
            let totalEp = null;
            let totalText = '';
            if(totalEl && totalEl.textContent){
              totalText = totalEl.textContent.trim();
              const mTotal = totalText.match(/(\d+)/);
              if(mTotal) totalEp = parseInt(mTotal[1],10);
            }
            // 兜底：从卡片文本提取“XX集全 / 全XX集 / 共XX集”
            if(!totalEp){
              const raw = (item.textContent || '').replace(/\s+/g,' ').trim();
              const mTotal2 = raw.match(/(\d+)\s*集全|(共|全)\s*(\d+)\s*集/);
              const totalNum = mTotal2 ? (mTotal2[1] || mTotal2[3]) : null;
              if(totalNum) totalEp = parseInt(totalNum,10);
              if(!totalText && mTotal2) totalText = mTotal2[0];
            }
            if(!title){
              const t2 = item.querySelector('[class*="title"], h3, h4, a[title]')?.textContent || '';
              title = (t2 || '').trim();
            }
            if(!title) return;

            addRec({
              id: genId(link),
              platform:'iqiyi',
              title: title.replace(/\s+/g,' '),
              url: link,
              total_ep: totalEp,
              progress: progress,
              total_episodes: totalEp,
              progress_percent: progress,
              watch_start: new Date().toISOString(),
              duration_seconds: 0,
              thumbnail_url: img,
              raw_meta:{
                section: sectionLabel,
                ep: (epText || currentEp),
                ep_text: epText || undefined,
                watch_desc: watchDesc,
                album_id: albumId,
                tv_id: tvId
              }
            });
          }catch(e){}
        });

        if(byKey.size < 3){
          const hints = Array.from(section.querySelectorAll('*')).filter(el=>{
            const t = el.textContent || '';
            return /(看至|已看完|观看不足|\d+%)/.test(t);
          });
          hints.forEach(h=>{
            try{
              let card = h;
              for(let i=0;i<8;i++){
                if(!card) break;
                if(card.querySelector && (card.querySelector('img') || card.querySelector('a'))) break;
                card = card.parentElement;
              }
              if(!card) return;
              let a = card.querySelector('a[href*="iqiyi.com"]') || card.querySelector('a[href^="/v_"], a[href*="/v_"]') || card.querySelector('a[data-href], [data-href], [data-url], [data-link]');
              let hrefCandidate = a?.getAttribute?.('href') || a?.getAttribute?.('data-href') || a?.getAttribute?.('data-url') || a?.getAttribute?.('data-link') || '';
              let link = '';
              if(hrefCandidate && !/^javascript:/i.test(hrefCandidate)){
                try{
                  const u = new URL(hrefCandidate, location.href);
                  const base = normalizeUrl(u.href);
                  const tvId = u.searchParams.get('tv_id') || u.searchParams.get('tvid');
                  const albumId = u.searchParams.get('album_id') || u.searchParams.get('aid');
                  if(tvId) link = base + '#tvid-' + tvId;
                  else if(albumId) link = base + '#aid-' + albumId;
                  else link = base;
                }catch(e){
                  link = normalizeUrl(hrefCandidate);
                }
              }else{
                link = location.origin + location.pathname + '#hint-' + genId([title, card.textContent || '', sectionLabel || ''].join('|'));
              }
              let title = (card.querySelector('[title]')?.getAttribute('title') || card.querySelector('a')?.textContent || card.textContent || '').trim();
              if(!title) return;
              const imgEl = card.querySelector('img');
              const img = imgEl?.src || imgEl?.getAttribute('data-src') || '';
              let progress = null;
              const t = card.textContent || '';
              const m = t.match(/(\d+(?:\.\d+)?)%/);
              if(m) progress = parseFloat(m[1]);
              addRec({
                id: genId(link),
                platform:'iqiyi',
                title: title.replace(/\s+/g,' '),
                url: link,
                total_ep: null,
                progress: progress,
                total_episodes: null,
                progress_percent: progress,
                watch_start: new Date().toISOString(),
                duration_seconds: 0,
                thumbnail_url: img,
                raw_meta:{ section: sectionLabel, hint: true }
              });
            }catch(e){}
          });
        }
      });

      if(byKey.size){
        return Array.from(byKey.values());
      }

      const url = normalizeUrl(location.href);
      const title = document.querySelector('meta[property="og:title"]')?.content || document.title || '';
      const img = document.querySelector('meta[property="og:image"]')?.content || '';
      return [{
        id: genId(url),
        platform:'iqiyi',
        title,
        url,
        total_ep: null,
        progress: null,
        total_episodes: null,
        progress_percent: null,
        watch_start: new Date().toISOString(),
        duration_seconds: 0,
        thumbnail_url: img,
        raw_meta:{source:'iqiyi_single'}
      }];
    }catch(e){
      return [];
    }
  }

  function extractMgtv(){
    try{
      const container = document.querySelector('.timebar-wrapper') || document.querySelector('.play-history-list');
      const results = [];
      if(container){
        const sections = container.querySelectorAll('.play-wrapper') || [container];
        sections.forEach(section=>{
          const labelEl = section.querySelector('.usercon-title');
          const sectionLabel = labelEl && labelEl.textContent ? labelEl.textContent.trim() : '';
          
          const listItems = section.querySelectorAll('li.towatch-play');
          listItems.forEach(li=>{
            try{
              // 关键：标题在 .listtxt .til a 里面，而不是第一个 a
              const titleLinkA = li.querySelector('.listtxt .til a') || li.querySelector('.listtxt a');
              if(!titleLinkA) return;
              
              const link = normalizeUrl(titleLinkA.href);
              const title = (titleLinkA.getAttribute('title') || titleLinkA.textContent || '').trim();
              
              // 图片取 p.listpic img
              const imgEl = li.querySelector('.listpic img') || li.querySelector('img');
              const img = imgEl?.src || imgEl?.getAttribute('data-src') || '';
              
              // 进度取 .watchtxt em (例如 1%)
              let progress = null;
              const progEm = li.querySelector('.watchtxt em');
              if(progEm && progEm.textContent){
                const mPerc = progEm.textContent.match(/(\d+)/);
                if(mPerc) progress = parseFloat(mPerc[1]);
              }
              // 进度条宽度兜底
              if(progress === null){
                const bar = li.querySelector('[style*="width"]');
                if(bar && bar.style && bar.style.width){
                  const mBar = bar.style.width.match(/(\d+(?:\.\d+)?)%/);
                  if(mBar) progress = parseFloat(mBar[1]);
                }
              }
              
              let totalEp = null;
              // 从标题或描述中尝试提取总集数
              const mTotal = title.match(/第(\d+)集/) || li.textContent.match(/(\d+)\s*集/);
              if(mTotal) totalEp = parseInt(mTotal[1],10);

              const row = {
                id: genId(link),
                platform: 'mgtv',
                title: title,
                url: link,
                total_ep: totalEp,
                progress: progress,
                total_episodes: totalEp,
                progress_percent: progress,
                watch_start: new Date().toISOString(),
                duration_seconds: 0,
                thumbnail_url: img,
                raw_meta: {
                  section: sectionLabel
                }
              };
              results.push(row);
            }catch(e){}
          });
        });
        if(results.length) return results;
      }
      const url = normalizeUrl(location.href);
      const title = document.querySelector('meta[property="og:title"]')?.content || document.title || '';
      const img = document.querySelector('meta[property="og:image"]')?.content || '';
      return [{
        id: genId(url), platform: 'mgtv', title, url, total_ep: null, progress: null,
        total_episodes: null, progress_percent: null, watch_start: new Date().toISOString(),
        duration_seconds: 0, thumbnail_url: img, raw_meta: {source:'mgtv_single'}
      }];
    }catch(e){
      return [];
    }
  }

  function extractGeneric(){
    // 通用提取：查找页面中指向本站域名的视频链接
    const anchors = Array.from(document.querySelectorAll('a[href]'));
    const vids = new Map();
    anchors.forEach(a=>{
      const href = a.href;
      if(!href) return;
      if(!href.includes(host)) return;
      const url = normalizeUrl(href);
      if(vids.has(url)) return;
      const title = (a.getAttribute('title') || a.textContent || '').trim() || document.querySelector('meta[property="og:title"]')?.content || document.title || '';
      const img = a.querySelector('img')?.src || document.querySelector('meta[property="og:image"]')?.content || '';
      vids.set(url, {
        id: genId(url),
        platform,
        title: title,
        url: url,
        total_ep: null,
        progress: null,
        total_episodes: null,
        progress_percent: null,
        watch_start: new Date().toISOString(),
        duration_seconds: 0,
        thumbnail_url: img,
        raw_meta: {source:'content_script_auto'}
      });
    });
    return Array.from(vids.values()).slice(0,200);
  }

  function extract(){
    if(platform === 'tencent') return extractTencent();
    if(platform === 'iqiyi') return extractIqiyi();
    if(platform === 'mgtv') return extractMgtv();
    return extractGeneric();
  }

  function insertButton(){
    if(document.getElementById('watch-grab-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'watch-grab-btn';
    btn.textContent = '抓取记录';
    btn.title = '单击抓取当前已加载记录；按住 Alt 并点击以先加载全部历史再抓取';
    Object.assign(btn.style,{
      position: 'fixed', right: '14px', bottom: '120px', zIndex: 2147483647,
      padding: '8px 10px', background: '#1e6fff', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer'
    });
    btn.addEventListener('click', async (e)=>{
      btn.disabled = true;
      const isLoadAll = e.altKey || e.ctrlKey;
      try{
        if(isLoadAll){ btn.textContent = '加载全部中...'; await loadAllHistory(); }
        else { btn.textContent = '抓取中...'; }
        const recs = extract();
        if(!recs || recs.length === 0){ alert('未检测到可抓取的记录，请在历史页或包含播放链接的列表页重试。'); return; }
        
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({type:'SAVE_RECORDS', records: recs}, (resp)=>{
            const added = resp?.added || 0; const skipped = resp?.skipped || 0;
            alert('已保存 ' + added + ' 条，已存在 ' + skipped + ' 条。');
          });
        } else {
          alert('抓取失败：扩展上下文已失效（通常是因为扩展已重载），请刷新当前页面后重试。');
        }
      }catch(e){ console.error('抓取失败', e); alert('抓取失败：' + (e && e.message)); }
      finally{ btn.disabled=false; btn.textContent='抓取记录'; }
    });
    document.body.appendChild(btn);
  }

  // 确保按钮在 SPA 页面变化后仍存在
  insertButton();
  // 异步尝试把历史列表全部展开的辅助函数
  async function loadAllHistory(){
    // 如果页面使用无限下滑加载，则通过自动下滑直至没有新条目来加载全部历史
    const container = document.querySelector('.grid-waterfall__content.grid-waterfall__content--web') || 
                      document.querySelector('.grid-waterfall__content') || 
                      document.querySelector('[module-id="history"]') || 
                      document.querySelector('.history_innerContainer__0Sewn') || 
                      document.querySelector('[class*="history_innerContainer"]') || 
                      document.querySelector('.mineV2_pageNewContainer__Ux9pK') ||
                      document.querySelector('[class*="mineV2_pageNewContainer"]') ||
                      document.body;
    const itemSelector = platform === 'tencent'
      ? '.history-item'
      : platform === 'iqiyi'
        ? 'a[href*="/v_"], a[href*="/play/"], a[href*="/a_"]'
        : platform === 'mgtv'
          ? 'li.towatch-play'
          : '.history-item';
    const maxAttempts = 60;
    let attempts = 0;
    let lastCount = container.querySelectorAll(itemSelector).length;
    function waitForNewItems(timeout = 2000){
      return new Promise((resolve)=>{
        let resolved = false;
        const mo = new MutationObserver(()=>{
          const now = container.querySelectorAll(itemSelector).length;
          if(now > lastCount){ lastCount = now; if(!resolved){ resolved = true; mo.disconnect(); resolve(true); } }
        });
        mo.observe(container, {childList:true, subtree:true});
        // also resolve after timeout even if no change
        const t = setTimeout(()=>{ if(!resolved){ resolved = true; mo.disconnect(); resolve(false); } }, timeout);
      });
    }

    while(attempts < maxAttempts){
      attempts++;
      const before = container.querySelectorAll(itemSelector).length;
      // 滚动到底部触发加载
      window.scrollTo({top: document.body.scrollHeight, behavior: 'smooth'});
      if(container && container !== document.body){
        try{
          container.scrollTo({top: container.scrollHeight, behavior: 'smooth'});
        }catch(e){}
      }
      // 等待短时 DOM 更新
      const changed = await waitForNewItems(2200);
      const after = container.querySelectorAll(itemSelector).length;
      if(!changed && after <= before){
        // 再做几次短等待尝试稳定
        await new Promise(r=>setTimeout(r, 700));
        const after2 = container.querySelectorAll(itemSelector).length;
        if(after2 <= before) break;
      }
      // small delay before next scroll
      await new Promise(r=>setTimeout(r, 400));
    }
  }
  const mo = new MutationObserver(()=>insertButton());
  mo.observe(document.documentElement || document.body, {childList:true, subtree:true});

  // 支持被动提取请求
  chrome.runtime.onMessage.addListener((msg, sender, reply)=>{
    if(msg && msg.type === 'EXTRACT_NOW'){
      reply({ok:true, data: extract()});
    }
  });
})();
