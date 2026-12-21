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
  // Read routes may race. A document pins its write route before sending.
  const SNAP='sleep-visit-v2:public-last';
  const urls={pages:'https://sleepgod-observatory.pages.dev',legacy:''};
  try{const u=new URL(globalThis.SleepVisitsConfig?.endpoint);if(u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash)urls.legacy=u.origin}catch{}
  const dateOK=(v)=>/^\d{4}-\d{2}-\d{2}$/.test(v?.date)&&Number.isSafeInteger(v.today)&&Number.isSafeInteger(v.total)&&v.today>=0&&v.total>=v.today;
  let publicLast=null, pending=null;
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
  const MAX_ATTEMPTS=3, MAX_AGE=9*60*1000, RETRY_DELAY=8000;
  const excluded=()=>isExcluded()||ls(PREF)==='off';
  const visible=()=>document.visibilityState==='visible'&&!document.prerendering;
  let attempts=0, retryTimer=null, startedAt=0, receipt=null, writeRoute='', uncertain=false, queued=false;
  // Prefer the route with transactional receipts. Use the old route at most once,
  // and only before any write has been sent to the new route.
  async function chooseWriteRoute(){
    const canRead=async route=>{
      if(!urls[route])return false;
      markRead(route,'pending');
      try{remember(await request(route,'/counts'));markRead(route,'ok');return true}
      catch(e){markRead(route,'failed',codeOf(e));return false}
    };
    const legacy=canRead('legacy');
    if(await canRead('pages'))return 'pages';
    return await legacy?'legacy':'';
  }
  function scheduleRetry(){
    if(retryTimer!==null||attempts>=MAX_ATTEMPTS||!visible()||excluded()||
       navigator.onLine===false||Date.now()-startedAt>=MAX_AGE||writeRoute==='legacy')return;
    retryTimer=setTimeout(()=>{retryTimer=null;countVisit()},RETRY_DELAY);
  }
  function countVisit(){
    if(preview||excluded()||!visible()||write.state==='ok'||writeRoute==='legacy')return;
    if(navigator.onLine===false){
      if(!pending&&!uncertain)setWrite('failed',writeRoute,'offline');
      return;
    }
    if(pending){queued=true;return}
    if(attempts>=MAX_ATTEMPTS||startedAt&&Date.now()-startedAt>=MAX_AGE)return;
    if(retryTimer!==null){clearTimeout(retryTimer);retryTimer=null}
    if(!startedAt)startedAt=Date.now();
    attempts++;
    setWrite('pending',writeRoute);
    pending=(async()=>{
      const route=writeRoute||await chooseWriteRoute();
      if(excluded()){
        setWrite(uncertain?'unknown':'skipped',writeRoute,'excluded');
        return;
      }
      if(!route){setWrite('failed','','unreachable');return}
      if(!visible()||navigator.onLine===false||Date.now()-startedAt>=MAX_AGE){
        setWrite(uncertain?'unknown':'failed',writeRoute,navigator.onLine===false?'offline':'');
        return;
      }
      if(!receipt&&route==='pages'){
        try{
          const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);
          receipt=String(Date.now())+'.'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
        }catch{setWrite('failed',route,'browser');return}
      }
      writeRoute=route;
      setWrite('pending',route);
      try{
        if(route==='pages')await request(route,'/visit-v2','POST',receipt);
        else await request(route,'/visit','POST');
        setWrite('ok',route);
      }catch(e){
        const reason=codeOf(e);
        // These explicit rejections are pre-write on the confirmed Pages handler.
        // A prior dropped response still makes the outcome unknown.
        if(route==='legacy'||!['http-400','http-403','http-404','http-405'].includes(reason))uncertain=true;
        setWrite(uncertain?'unknown':'failed',route,reason);
      }
    })().catch(()=>setWrite(writeRoute?'unknown':'failed',writeRoute,'network')).finally(()=>{
      pending=null;
      const retryRequested=queued;queued=false;
      if((write.state==='failed'||write.state==='unknown')&&(attempts===1||retryRequested))scheduleRetry();
    });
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
  addEventListener('online',countVisit);
  setTimeout(countVisit,0);
})();
