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
  const connection={pages:{state:'idle'},legacy:{state:'idle'}};
  let write={state:'idle'};
  const tell=()=>dispatchEvent(new Event('sleep-visits-diagnostics'));
  const setWrite=(state,route='',reason='')=>{write={state,route,reason};tell()};
  const markRead=(route,state,reason='')=>{connection[route]={state,reason};tell()};
  const fault=(code)=>Object.assign(Error(code),{code});
  const codeOf=(e)=>e?.code||'network';
  function diagnostics(){
    const skip=preview?'preview':isExcluded()||ls(PREF)==='off'?'excluded':'';
    return {connection:{pages:{...connection.pages},legacy:{...connection.legacy}},
      write:write.state==='idle'&&skip?{state:'skipped',reason:skip}:{...write},last:lastKnown()};
  }
  function remember(data){
    const previous=lastKnown();
    if(previous&&data.total<previous.total)return data;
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
      if(method==='POST'&&route==='pages'&&r.status===204)return null;
      if(!r.ok)throw fault('http-'+r.status);
      if(method==='POST'&&route==='pages')throw fault('response');
      let x;
      try{x=await r.json()}catch{throw fault('response')}
      if(!dateOK(x))throw fault('response');
      return x;
    }catch(e){
      if(controller.signal.aborted)throw fault('timeout');
      if(e?.code)throw e;
      throw fault(navigator.onLine===false?'offline':'network');
    }finally{clearTimeout(timer)}
  }
  async function readEither(timeout=4200){
    const routes=Object.keys(urls).filter(key=>urls[key]);
    // Promise.any is supported in current Safari; keep compatibility with older iPhones.
    return new Promise((resolve,reject)=>{
      let left=routes.length;
      if(!left)reject(fault('unreachable'));
      routes.forEach(route=>{
        markRead(route,'pending');
        request(route,'/counts','GET',undefined,timeout).then(data=>{
          remember(data);markRead(route,'ok');resolve({route,data});
        },e=>{
          markRead(route,'failed',codeOf(e));
          if(--left===0)reject(fault('unreachable'));
        });
      });
    });
  }
  async function counts(){
    if(preview)throw Error('Unavailable');
    if(pending)await Promise.race([pending,new Promise(ok=>setTimeout(ok,700))]);
    return (await readEither()).data;
  }
  function countVisit(){
    if(preview||attempted||isExcluded()||ls(PREF)==='off'||document.visibilityState!=='visible'||document.prerendering)return;
    attempted=true;
    setWrite('pending');
    pending=(async()=>{
      let route;
      try{({route}=await readEither())}catch{setWrite('failed','','unreachable');return}
      if(isExcluded()||ls(PREF)==='off'){setWrite('skipped','','excluded');return}
      setWrite('pending',route);
      if(route==='legacy'){
        try{await request(route,'/visit','POST');setWrite('ok',route)}
        catch(e){setWrite('unknown',route,codeOf(e))}
        return;
      }
      let receipt;
      try{
        const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);
        receipt=String(Date.now())+'.'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
      }catch{setWrite('failed',route,'browser');return}
      try{await request(route,'/visit-v2','POST',receipt);setWrite('ok',route)}catch(e){
        // A lost response does not tell us whether the server committed the request.
        if(isExcluded()||ls(PREF)==='off'){setWrite('unknown',route,codeOf(e));return}
        try{await request(route,'/visit-v2','POST',receipt);setWrite('ok',route)}
        catch(retryError){setWrite('unknown',route,codeOf(retryError))}
      }
    })().catch(()=>setWrite('unknown','','network'));
  }
  function enable(){
    if(!isExcluded())save('on');
    return state();
  }
  function disable(){
    save('off');tell();
    return state();
  }
  globalThis.SleepVisits=Object.freeze({counts,lastKnown,diagnostics,state,enable,disable});
  document.addEventListener('visibilitychange',countVisit);
  document.addEventListener('prerenderingchange',countVisit);
  addEventListener('pageshow',countVisit);
  setTimeout(countVisit,0);
})();
