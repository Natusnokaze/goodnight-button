/* Public, anonymous visit counter. The opt-out preference is never transmitted. */
(() => {
  'use strict';
  const PREF='sleep-visit-v1:preference', GA='sleep-observatory-v1:';
  const query=new URLSearchParams(location.search);
  const production=location.origin==='https://natusnokaze.github.io'&&location.pathname==='/goodnight-button/';
  const preview=!production||query.has('preview')||query.has('test')||navigator.webdriver===true;
  const developer=query.get('analytics')==='off';
  const signal=()=>navigator.globalPrivacyControl===true||['1','yes'].includes(navigator.doNotTrack)||window.doNotTrack==='1';
  const ls=(key)=>{try{return localStorage.getItem(key)}catch{return null}};
  const save=(val)=>{try{localStorage.setItem(PREF,val);return ls(PREF)===val}catch{return false}};
  const isExcluded=()=>developer||ls(GA+'excluded')==='yes'||signal();
  const state=()=>{
    const preference=ls(PREF);
    return {preference,excluded:isExcluded()};
  };
  // The configuration is a fixed HTTPS origin; no credentials or URL query belong here.
  let endpoint='';
  try{const u=new URL(globalThis.SleepVisitsConfig?.endpoint);if(u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash)endpoint=u.origin}catch{}
  async function request(path, method='GET'){
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),4500);
    try{
      const r=await fetch(endpoint+path,{method,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',keepalive:method==='POST',signal:controller.signal});
      if(r.status===204&&method==='POST')return null;
      if(!r.ok)throw Error('Unavailable');
      const x=await r.json();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(x?.date)||!Number.isSafeInteger(x.today)||!Number.isSafeInteger(x.total)||x.today<0||x.total<x.today)throw Error('Bad response');
      return x;
    }finally{clearTimeout(timeout)}
  }
  let pending=null;
  async function counts(){
    if(!endpoint||preview)throw Error('Unavailable');
    await pending;
    return request('/counts');
  }
  let attempted=false;
  function countVisit(){
    if(!endpoint||preview||attempted||isExcluded()||ls(PREF)==='off'||document.visibilityState!=='visible'||document.prerendering)return;
    attempted=true;
    // Once per loaded document, with no retry and no storage shared across reloads.
    pending=request('/visit','POST').catch(()=>{});
  }
  function enable(){
    if(!isExcluded())save('on');
    return state();
  }
  function disable(){
    save('off');
    return state();
  }
  globalThis.SleepVisits=Object.freeze({counts,state,enable,disable});
  document.addEventListener('visibilitychange',countVisit);
  document.addEventListener('prerenderingchange',countVisit);
  addEventListener('pageshow',countVisit);
  setTimeout(countVisit,0);
})();
