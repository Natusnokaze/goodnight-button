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
  // Read routes may race. A document writes to exactly one route.
  const SNAP='sleep-visit-v2:public-last';
  const urls={pages:'https://sleepgod-observatory.pages.dev',legacy:''};
  try{const u=new URL(globalThis.SleepVisitsConfig?.endpoint);if(u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash)urls.legacy=u.origin}catch{}
  const dateOK=(v)=>/^\d{4}-\d{2}-\d{2}$/.test(v?.date)&&Number.isSafeInteger(v.today)&&Number.isSafeInteger(v.total)&&v.today>=0&&v.total>=v.today;
  let publicLast=null, pending=null, attempted=false;
  function remember(data){
    publicLast={...data,checkedAt:Date.now()};
    try{localStorage.setItem(SNAP,JSON.stringify(publicLast))}catch{}
    return data;
  }
  function lastKnown(){
    let x=publicLast;
    if(!x)try{x=JSON.parse(ls(SNAP))}catch{}
    return dateOK(x)&&Number.isSafeInteger(x.checkedAt)&&x.checkedAt>0&&x.checkedAt<=Date.now()?x:null;
  }
  async function request(route,path,method='GET',body,timeout=4200){
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeout);
    try{
      const r=await fetch(urls[route]+path,{method,body,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',keepalive:method==='POST',signal:controller.signal});
      if(method==='POST'&&r.status===204)return null;
      if(!r.ok)throw Error('Unavailable');
      const x=await r.json();
      if(!dateOK(x))throw Error('Bad response');
      return x;
    }finally{clearTimeout(timer)}
  }
  async function readEither(timeout=4200){
    const routes=Object.keys(urls).filter(key=>urls[key]);
    // Promise.any is supported in current Safari; keep compatibility with older iPhones.
    return new Promise((resolve,reject)=>{
      let left=routes.length;
      if(!left)reject(Error('Unavailable'));
      routes.forEach(route=>request(route,'/counts','GET',undefined,timeout)
        .then(data=>resolve({route,data}),()=>{if(--left===0)reject(Error('Unavailable'))}));
    });
  }
  async function counts(){
    if(preview)throw Error('Unavailable');
    if(pending)await Promise.race([pending,new Promise(ok=>setTimeout(ok,700))]);
    return remember((await readEither()).data);
  }
  function countVisit(){
    if(preview||attempted||isExcluded()||ls(PREF)==='off'||document.visibilityState!=='visible'||document.prerendering)return;
    attempted=true;
    pending=(async()=>{
      // Choose using read-only requests before trying any write.
      const {route}=await readEither();
      if(isExcluded()||ls(PREF)==='off')return;
      if(route==='legacy'){
        const returned=await request(route,'/visit','POST');
        if(returned)remember(returned);
        return;
      }
      const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);
      const receipt=String(Date.now())+'.'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
      try{await request(route,'/visit-v2','POST',receipt)}catch{
        // Reuse the identical one-time receipt on the same backend; never retry via the legacy POST.
        if(!isExcluded()&&ls(PREF)!=='off')await request(route,'/visit-v2','POST',receipt);
      }
    })().catch(()=>{});
  }
  function enable(){
    if(!isExcluded())save('on');
    return state();
  }
  function disable(){
    save('off');
    return state();
  }
  globalThis.SleepVisits=Object.freeze({counts,lastKnown,state,enable,disable});
  document.addEventListener('visibilitychange',countVisit);
  document.addEventListener('prerenderingchange',countVisit);
  addEventListener('pageshow',countVisit);
  setTimeout(countVisit,0);
})();
