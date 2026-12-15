(() => {
 'use strict';
 const P=globalThis.SleepObsProtocol;
 const id=globalThis.SleepObservatoryConfig?.measurementId;
 const configured=typeof id==='string'&&/^G-[A-Z0-9]{6,15}$/.test(id);
 const C='sleep-observatory-v1:consent',X='sleep-observatory-v1:excluded',L='sleep-observatory-v1:sent',F='sleep-observatory-v1:first-formal';
 let frame=null,ready=false,queue=[],frameTimeout=0,failed=false,started=false,loaded=false,excludedNow=false,blockedNow=false;
 const memory=new Set(), dedupLimit=2400;
 const params=new URLSearchParams(location.search), mode=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true?'standalone':'browser';
 const test=location.protocol!=='https:'||location.hostname!=='natusnokaze.github.io'||location.pathname!=='/goodnight-button/'||params.has('preview')||params.has('test')||Boolean(navigator.webdriver);
 const devLink=params.get('analytics')==='off';
 const privacySignal=()=>navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||navigator.doNotTrack==='yes'||window.doNotTrack==='1';
 const get=k=>{try{return localStorage.getItem(k)}catch{return null}};
 const set=(k,v)=>{try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);return get(k)===v}catch{return false}};
 const state=()=>{
  const optedIn=!blockedNow&&get(C)==='yes', excluded=test||excludedNow||get(X)==='yes';
  return {configured,optedIn,excluded,privacySignal:privacySignal(),active:configured&&optedIn&&!excluded&&!privacySignal()};
 };
 if(devLink){excludedNow=true;set(X,'yes');set(C,null)}
 // Opt-out deletes this app’s GA analytics cookies when readable and never touches sleep storage.
 function deleteCookies(){
  if(!configured)return;
  const suffix=id.slice(2), names=['_ga','_ga_'+suffix];
  for(const n of names)for(const path of ['/goodnight-button/'])for(const domain of ['', '; Domain='+location.hostname]){
   try{document.cookie=n+'=; Max-Age=0; Path='+path+domain+'; SameSite=Lax'}catch{}
  }
 }
 function stop(){
  if(frame&&ready){try{frame.contentWindow.postMessage({obs55:'stop'},location.origin)}catch{}}
  frame?.remove();frame=null;queue=[];clearTimeout(frameTimeout);ready=false;started=false;failed=false;
 }
 function clearDevQuery(){if(devLink){const u=new URL(location.href);u.searchParams.delete('analytics');history.replaceState(history.state,'',u)}}
 function disable(){blockedNow=true;set(C,null);stop();deleteCookies();return state()}
 function resume(){blockedNow=true;clearDevQuery();set(C,null);if(!test){set(X,null);excludedNow=false}stop();deleteCookies();return state()}
 function enable(){
  if(!configured||test||privacySignal())return state();
  if(!set(X,null)||!set(C,'yes'))return state();
  excludedNow=false;blockedNow=false;clearDevQuery();boot();return state();
 }
 const lang=()=>document.documentElement.lang==='en'?'en':'zh';
 function seen(name,key){
  if(typeof key!=='string'||key.length>160)return false;
  const tag=name+'|'+key;
  if(memory.has(tag))return true;
  let ledger=[];
  try{const records=JSON.parse(get(L)||'[]');if(Array.isArray(records))ledger=records}catch{}
  if(ledger.includes(tag)){memory.add(tag);return true}
  memory.add(tag);
  set(L,JSON.stringify(ledger.slice(1-dedupLimit).concat(tag)));
  return false;
 }
 function send(name,raw){
  const fields=P.sanitize(name,{language:lang(),app_mode:mode,...raw});
  if(!fields||!state().active||failed)return;
  const data={obs55:'event',name,fields};
  if(ready){frame.contentWindow.postMessage(data,location.origin);return}
  if(queue.length<60)queue.push(data);
 }
 function boot(){
  if(started||!state().active||!loaded)return;
  started=true;
  frame=document.createElement('iframe');frame.hidden=true;frame.tabIndex=-1;
  frame.title='Usage Analytics';frame.setAttribute('aria-hidden','true');frame.referrerPolicy='no-referrer';
  frame.src='observatory-collector-v55.html';document.body.append(frame);
  frameTimeout=setTimeout(()=>{failed=true;queue=[];frame?.remove();frame=null;ready=false},7000);
  const earlier=queue;queue=[];send('page_view');
  if(mode==='standalone')send('standalone_open');queue.push(...earlier);
 }
 addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==frame?.contentWindow||e.data?.obs55!=='ready'||!state().active)return;
  ready=true;clearTimeout(frameTimeout);
  frame.contentWindow.postMessage({obs55:'start',campaign:P.campaign(params)},location.origin);for(const item of queue)frame.contentWindow.postMessage(item,location.origin);queue=[];
 });
 addEventListener('storage',e=>{
  if(e.key===C||e.key===X||e.key===null){if(!state().active){stop();deleteCookies()}else boot()}
 });
 function emit(name,fields={},key){
  try{
   if(!state().active||!P.sanitize(name,fields)||failed||seen(name,key))return false;
   boot();send(name,fields);
   if(name==='promise_start'&&get(F)!=='yes'&&set(F,'yes'))send('first_promise_start',{kind:'night',attempt:1});
   if(['share_link_copy','share_native','poster_download'].includes(name))send('share_intent',fields);
   return true;
  }catch{return false}
 }
 globalThis.SleepObservatory=Object.freeze({state,enable,disable,resume,emit});
 dispatchEvent(new Event('sleep-observatory-ready-v55'));
 function setup(){loaded=true;boot()}
 if(document.readyState==='complete')setTimeout(setup,0);
 else addEventListener('load',setup,{once:true});
})();
