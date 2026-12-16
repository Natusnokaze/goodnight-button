/* Only these event names and bounded campaign/surface labels can leave this site. */
(() => {
 'use strict';
 const names=new Set((
 'page_view onboarding_view onboarding_complete trial_start bedtime_set promise_start first_promise_start retry_start ritual_complete blessing_view retry_first retry_second sleepgod_offline checkin_view promise_kept promise_broken nap_start nap_complete tree_view tree_growth milestone_7 milestone_30 milestone_100 milestone_365 lucky_star_click moon_click moon_post_open moon_chest_open journal_save share_open poster_generate share_link_copy poster_download share_native share_intent language_change standalone_open').split(' '));
 const social=new Set('douyin xiaohongshu wechat weibo bilibili zhihu tiktok instagram youtube facebook x reddit threads'.split(' '));
 const natural={friend_share:'friend',tree_share:'tree',growth_poster:'poster'};
 const canon='https://natusnokaze.github.io/goodnight-button/';
 const enumFields={kind:['night','nap','trial','retry'],surface:['home','settings','tree','poster','gift','site','blessing'],language:['zh','en'],app_mode:['browser','standalone']};
 function campaign(q){
  const unique=k=>q.getAll(k).length===1?q.get(k):null;
  const src=unique('utm_source'),medium=unique('utm_medium'),camp=unique('utm_campaign'),content=unique('utm_content');
  if(social.has(src)&&medium==='social'&&camp==='launch'&&['story90','story45','trailer15','offline30','profile','image','post'].includes(content))return [src,medium,camp,content];
  if(Object.hasOwn(natural,src)&&medium==='referral'&&camp==='sharing'&&content===natural[src])return [src,medium,camp,content];return null;
 }
 function sanitize(name,input={}){
  if(!names.has(name))return null;
  const out={};for(const [k,v] of Object.entries(enumFields))if(v.includes(input?.[k]))out[k]=input[k];
  if([1,2,3].includes(input?.attempt))out.attempt=input.attempt;return out;
 }
 globalThis.SleepObsProtocol=Object.freeze({canon,campaign,sanitize});
})();
