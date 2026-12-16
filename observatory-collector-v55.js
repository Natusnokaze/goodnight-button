(() => {
 'use strict';
 const P=globalThis.SleepObsProtocol, id=globalThis.SleepObservatoryConfig?.measurementId;
 if(parent===window||!P||!/^G-[A-Z0-9]{6,15}$/.test(id||'')||document.referrer)return;
 let active=false, landing=P.canon;const noAds={ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
 function allowed(){
  try{return localStorage.getItem('sleep-observatory-v1:consent')==='yes'&&localStorage.getItem('sleep-observatory-v1:excluded')!=='yes'&&navigator.globalPrivacyControl!==true&&navigator.doNotTrack!=='1'&&navigator.doNotTrack!=='yes'}catch{return false}
 }
 function noMore(){active=false;window['ga-disable-'+id]=true}
 function init(utm){
  if(active||!allowed())return;
  active=true;window['ga-disable-'+id]=false;
  window.dataLayer=[];window.gtag=function(){window.dataLayer.push(arguments)};
  gtag('consent','default',{...noAds,analytics_storage:'denied'});
  gtag('consent','update',{...noAds,analytics_storage:'granted'});
  const keys=['utm_source','utm_medium','utm_campaign','utm_content'], ga=['campaign_source','campaign_medium','campaign_name','campaign_content'];
  const q=new URLSearchParams();
  if(Array.isArray(utm)&&utm.length===4&&utm.every(x=>typeof x==='string'&&x.length<=48))keys.forEach((k,i)=>q.set(k,utm[i]));
  const c=P.campaign(q);
  landing=c?P.canon+'?'+q.toString():P.canon;
  gtag('set',{send_page_view:false,page_location:landing,page_referrer:'',page_title:'SleepGod Online'});
  const cfg={send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,ignore_referrer:true,page_location:landing,page_referrer:'',page_title:'SleepGod Online',cookie_domain:'none',cookie_path:'/goodnight-button/',cookie_flags:'SameSite=Lax;Secure'};
  if(c)ga.forEach((k,i)=>cfg[k]=c[i]);
  gtag('config',id,cfg);
  gtag('js',new Date());
  const s=document.createElement('script');s.async=true;s.referrerPolicy='no-referrer';
  s.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);
  const timer=setTimeout(()=>{s.remove();noMore()},8000);
  s.addEventListener('load',()=>clearTimeout(timer),{once:true});
  s.addEventListener('error',()=>{clearTimeout(timer);noMore()},{once:true});
  document.head.append(s);
 }
 addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==parent)return;
  if(e.data?.obs55==='stop'){noMore();return}
  if(!allowed()){noMore();return}
  if(e.data?.obs55==='start'){init(e.data.campaign);return}
  if(active&&e.data?.obs55==='event'){
   const f=P.sanitize(e.data.name,e.data.fields);
   if(f){const {language,...rest}=f;gtag('event',e.data.name,{...rest,site_language:language,send_to:id,page_location:landing,page_referrer:'',page_title:'SleepGod Online'});}
  }
 });
 parent.postMessage({obs55:'ready'},location.origin);
})();
