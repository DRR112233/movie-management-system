document.addEventListener('DOMContentLoaded', ()=>{
  const els = {
    defaultPlatform: document.getElementById('defaultPlatform'),
    defaultSort: document.getElementById('defaultSort'),
    minProgress: document.getElementById('minProgress'),
    metadataSource: document.getElementById('metadataSource'),
    tmdbProxyBaseUrl: document.getElementById('tmdbProxyBaseUrl'),
    tmdbApiKey: document.getElementById('tmdbApiKey'),
    tmdbAccessToken: document.getElementById('tmdbAccessToken'),
    llmProvider: document.getElementById('llmProvider'),
    llmApiKey: document.getElementById('llmApiKey'),
    llmBaseUrl: document.getElementById('llmBaseUrl'),
    llmModel: document.getElementById('llmModel'),
    rowLlmBaseUrl: document.getElementById('rowLlmBaseUrl'),
    rowLlmModel: document.getElementById('rowLlmModel'),
    btnSave: document.getElementById('btnSave'),
    btnReset: document.getElementById('btnReset'),
  };
  function defaults(){
    return {
      defaultPlatform:'all', defaultSort:'desc', minProgress:'',
      metadataSource:'tmdb', tmdbProxyBaseUrl:'', tmdbApiKey:'', tmdbAccessToken:'',
      llmProvider:'deepseek', llmApiKey:'', llmBaseUrl:'', llmModel:''
    };
  }
  function toggleCustomLlm(){
    const isCustom = (els.llmProvider && els.llmProvider.value === 'custom');
    if(els.rowLlmBaseUrl) els.rowLlmBaseUrl.style.display = isCustom ? '' : 'none';
    if(els.rowLlmModel) els.rowLlmModel.style.display = isCustom ? '' : 'none';
  }
  function load(){
    chrome.storage.local.get(['settings'], res=>{
      const s = Object.assign(defaults(), res.settings || {});
      els.defaultPlatform.value = s.defaultPlatform;
      els.defaultSort.value = s.defaultSort;
      els.minProgress.value = s.minProgress;
      if(els.metadataSource) els.metadataSource.value = s.metadataSource || 'tmdb';
      if(els.tmdbProxyBaseUrl) els.tmdbProxyBaseUrl.value = s.tmdbProxyBaseUrl || '';
      if(els.tmdbApiKey) els.tmdbApiKey.value = s.tmdbApiKey || '';
      if(els.tmdbAccessToken) els.tmdbAccessToken.value = s.tmdbAccessToken || '';
      if(els.llmProvider) els.llmProvider.value = s.llmProvider || 'deepseek';
      if(els.llmApiKey) els.llmApiKey.value = s.llmApiKey || '';
      if(els.llmBaseUrl) els.llmBaseUrl.value = s.llmBaseUrl || '';
      if(els.llmModel) els.llmModel.value = s.llmModel || 'gpt-3.5-turbo';
      toggleCustomLlm();
    });
  }
  function save(){
    const s = {
      defaultPlatform: els.defaultPlatform.value,
      defaultSort: els.defaultSort.value,
      minProgress: els.minProgress.value,
      metadataSource: (els.metadataSource && els.metadataSource.value) || 'tmdb',
      tmdbProxyBaseUrl: (els.tmdbProxyBaseUrl && els.tmdbProxyBaseUrl.value) ? els.tmdbProxyBaseUrl.value.trim().replace(/\/+$/, '') : '',
      tmdbApiKey: (els.tmdbApiKey && els.tmdbApiKey.value) ? els.tmdbApiKey.value.trim() : '',
      tmdbAccessToken: (els.tmdbAccessToken && els.tmdbAccessToken.value) ? els.tmdbAccessToken.value.trim() : '',
      llmProvider: (els.llmProvider && els.llmProvider.value) || 'deepseek',
      llmApiKey: (els.llmApiKey && els.llmApiKey.value) ? els.llmApiKey.value.trim() : '',
      llmBaseUrl: (els.llmBaseUrl && els.llmBaseUrl.value) ? els.llmBaseUrl.value.trim().replace(/\/+$/, '') : '',
      llmModel: (els.llmModel && els.llmModel.value) ? els.llmModel.value.trim() : 'gpt-3.5-turbo'
    };
    chrome.storage.local.set({settings: s}, ()=>{
      els.btnSave.textContent = '已保存';
      setTimeout(()=>{ els.btnSave.textContent = '保存'; }, 800);
    });
  }
  function reset(){
    chrome.storage.local.set({settings: defaults()}, load);
  }
  els.btnSave.addEventListener('click', save);
  els.btnReset.addEventListener('click', reset);
  if(els.llmProvider) els.llmProvider.addEventListener('change', toggleCustomLlm);
  load();
});
