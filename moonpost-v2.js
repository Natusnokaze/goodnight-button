/* Moon Post: local-only data helpers, no network, no migration on read. */
(function(root, factory) {
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.MoonPost=api;
})(globalThis,function(){
 'use strict';
 const MAX_NOTES=5000;
 const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const stamp=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
 const offset=v=>Number.isInteger(v)&&Math.abs(v)<=840;
 const localDay=d=>[String(d.getFullYear()).padStart(4,'0'),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const hm=(h,m)=>String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');
 function timeParts(at,off){
  const fixed=offset(off),d=new Date(at+(fixed?off*60000:0));
  if(!stamp(at)||!Number.isFinite(+d))return null;
  return fixed?{day:d.toISOString().slice(0,10),h:d.getUTCHours(),m:d.getUTCMinutes()}:{day:localDay(d),h:d.getHours(),m:d.getMinutes()};
 }
 function parts(n){
  if(stamp(n.at))return timeParts(n.at,n.createdOffsetMinutes);
  const day=validDay(n.date)?n.date:validDay(n.at)?n.at:null;
  return day?{day}:null;
 }
 function validNote(n){
  if(!n||typeof n!=='object'||Array.isArray(n)||typeof n.id!=='string'||!n.id||n.id.length>80||typeof n.title!=='string'||n.title.length>80||typeof n.body!=='string'||n.body.length>4000||!(n.when===''||validDay(n.when))||!parts(n))return false;
  if(!(stamp(n.at)||validDay(n.at)||((n.at==null)&&validDay(n.date))))return false;
  for(const key of ['createdOffsetMinutes','modifiedOffsetMinutes'])if(n[key]!==undefined&&!offset(n[key]))return false;
  if(n.modifiedAt!==undefined&&!stamp(n.modifiedAt))return false;
  if(n.createdTimeZone!==undefined&&(typeof n.createdTimeZone!=='string'||n.createdTimeZone.length>100))return false;
  if(n.modifiedTimeZone!==undefined&&(typeof n.modifiedTimeZone!=='string'||n.modifiedTimeZone.length>100))return false;
  return true;
 }
 function mark(at=Date.now()){
  const d=new Date(at);let zone='';try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch{}
  return {at,createdOffsetMinutes:-d.getTimezoneOffset(),createdTimeZone:zone};
 }
 function revision(at=Date.now()){
  const m=mark(at);return {modifiedAt:m.at,modifiedOffsetMinutes:m.createdOffsetMinutes,modifiedTimeZone:m.createdTimeZone};
 }
 const locked=(n,day)=>!!n.when&&n.when>day;
 const dayLabel=(p,en=false,year=false)=>{const [y,m,d]=p.day.split('-').map(Number);return en?(year?y+'-':'')+p.day.slice(5):(year?y+'年':'')+m+'月'+d+'日'};
 function label(n,en=false,year=false){
  const p=parts(n);if(!p)return '';
  const d=dayLabel(p,en,year);if(p.h===undefined)return d;
  const segment=p.h<5?'凌晨':p.h<8?'清晨':p.h<11?'上午':p.h<13?'中午':p.h<17?'下午':p.h<19?'傍晚':'晚上';
  return d+' · '+(en?'':segment+' ')+hm(p.h,p.m);
 }
 function modified(n,en=false){
  if(!stamp(n.modifiedAt))return '';
  const p=timeParts(n.modifiedAt,n.modifiedOffsetMinutes);if(!p)return '';
  return (en?'Edited ':'修改于 ')+dayLabel(p,en,true)+' '+hm(p.h,p.m);
 }
 function sorted(rows){
  return rows.map((n,i)=>({n,i,p:parts(n)})).sort((a,b)=>b.p.day.localeCompare(a.p.day)||(stamp(b.n.at)?b.n.at:-1)-(stamp(a.n.at)?a.n.at:-1)||b.i-a.i).map(x=>x.n);
 }
 function groups(rows){
  const g=new Map();for(const n of sorted(rows)){const k=parts(n).day.slice(0,7);if(!g.has(k))g.set(k,[]);g.get(k).push(n)}return g;
 }
 function search(rows,q,day){
  q=q.trim().toLocaleLowerCase();return sorted(rows.filter(n=>!locked(n,day)&&(!q||n.title.toLocaleLowerCase().includes(q)||n.body.toLocaleLowerCase().includes(q))));
 }
 function readable(rows,day,en=false){
  return sorted(rows.filter(n=>!locked(n,day))).map(n=>[label(n,en,true),n.title,n.body].filter((v,i)=>i!==1||v).join('\n')).join('\n\n────────────────\n\n');
 }
 const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 function parse(value){
  if(!value||value.format!=='sleep-god-moonpost'||value.version!==2||!Array.isArray(value.notes)||value.notes.length>MAX_NOTES||!value.notes.every(validNote))throw Error('Invalid letter backup');
  return value.notes;
 }
 function plan(existing,incoming){
  const by=new Map(existing.map(n=>[n.id,n])),added=[];let duplicate=0,conflict=0;
  for(const n of incoming){if(by.has(n.id)){if(canonical(by.get(n.id))===canonical(n))duplicate++;else conflict++;continue}by.set(n.id,n);added.push(n)}
  if(existing.length+added.length>MAX_NOTES)throw Error('Too many letters');
  return {added,duplicate,conflict};
 }
 return {MAX_NOTES,validNote,validDay,stamp,parts,mark,revision,locked,label,modified,sorted,groups,search,readable,parse,plan};
});
