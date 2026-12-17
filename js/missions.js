import { cards } from './cards.js';

const DAY=86400000;
const formatters=new Map();
export function deviceZone() { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; }
function dayAt(now,zone) {
  if (!formatters.has(zone)) formatters.set(zone,new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'numeric',day:'numeric'}));
  const parts=Object.fromEntries(formatters.get(zone).formatToParts(now).map(p=>[p.type,Number(p.value)]));
  return Math.floor(Date.UTC(parts.year,parts.month-1,parts.day)/DAY);
}
function midnight(day,zone) {
  let lo=(day-2)*DAY, hi=(day+2)*DAY;
  while (hi-lo>1) {
    const mid=Math.floor((hi+lo)/2);
    if (dayAt(mid,zone)<day) lo=mid;
    else hi=mid;
  }
  return hi;
}
export const missionRewards={daily:15,weekly:60};
const ownAny=(account,...ids)=>ids.some(id=>Object.hasOwn(account.cards.owned,id));
const any=()=>true;
const freeCoin=a=>ownAny(a,'C02','M01','M02');
const upgradable=a=>Object.entries(a.cards.owned).some(([id,c])=>c.level<cards[id].max && c.duplicates>=cards[id].copies[c.level-1]);
const task=(id,period,slot,event,target,title,eligible=any)=>({id,period,slot,event,target,title,eligible});
export const missionList=[
  task('d-buy','daily',0,'paidBuy',25,'通常コインを購入'),
  task('d-hit','daily',0,'pad',500,'パッドにヒット'),
  task('d-merge','daily',1,'mergeAll',20,'コインを合成（無料を含む）'),
  task('d-mint','daily',1,'generated',40,'通常コインを生成（有料・カード）'),
  task('d-free','daily',2,'freeCoin',5,'カードで通常コインを無料生成',freeCoin),
  task('d-special','daily',2,'specialUse',3,'特殊コインを使う',a=>ownAny(a,'C01','C02','C03','C04')),
  task('d-pad','daily',2,'specialPadHit',150,'特殊パッドにヒット',a=>ownAny(a,'P01','P02','P03','P04')),
  task('d-machine','daily',2,'machine',3,'特殊マシンの能力を発動',a=>ownAny(a,'M01','M02','M03','M04')),
  task('d-paid-merge','daily',2,'paidMerge',15,'有料MERGEを実行'),
  task('d-hit-extra','daily',2,'pad',350,'パッドにヒット'),
  {...task('d-play','daily',2,'active',600,'10分プレイ'),replacement:true},
  {...task('w-play','weekly',2,'active',2700,'45分プレイ'),replacement:true},
  task('d-buy-extra','daily',2,'paidBuy',18,'通常コインを購入'),
  task('w-buy','weekly',0,'paidBuy',250,'通常コインを購入'),
  task('w-hit','weekly',0,'pad',8000,'パッドにヒット'),
  task('w-merge','weekly',1,'mergeAll',200,'コインを合成（無料を含む）'),
  task('w-free','weekly',1,'freeCoin',40,'カードで通常コインを無料生成',freeCoin),
  task('w-free-merge','weekly',1,'freeMerge',20,'カードで無料MERGEを実行',a=>ownAny(a,'M03')),
  task('w-special','weekly',2,'specialAbility',30,'カードの特殊能力を発動',a=>Object.keys(a.cards.owned).length>0),
  task('w-level','weekly',2,'cardLevelUp',1,'カードをレベルアップ',upgradable),
  task('w-ascend','weekly',2,'ascension',2,'アセンションを実行'),
  task('w-tier','weekly',2,'runTier',1,'周回内でTier 18以上へ到達'),
  task('w-buy-extra','weekly',2,'paidBuy',180,'通常コインを購入'),
  task('w-hit-extra','weekly',2,'pad',6000,'パッドにヒット')
];
export const missionsById=Object.fromEntries(missionList.map(row=>[row.id,row]));
export const newMissionBook=(zone=deviceZone())=>({zone,daily:null,weekly:null,backlog:[],claimed:{},completed:0,
  lifetime:{},milestones:{},next:0});
export const missionAccess=account=>Boolean(account.skills.D01);
const family=event=>['paidBuy','generated'].includes(event)?'mint':['paidMerge','mergeAll','freeMerge'].includes(event)?'merge':event;
function choose(pool,seed) {
  if (!pool.length) return null;
  let hash=2166136261;
  for (const ch of seed) hash=Math.imul(hash ^ ch.charCodeAt(0),16777619);
  return pool[(hash>>>0)%pool.length];
}
function create(def,period,start,end,slot,change=0) {
  return {id:def.period+':'+period+':'+slot+':'+change,def:def.id,slot,start,end,target:def.target,reward:missionRewards[def.period],progress:0,received:false};
}
export function rotateMissions(account,now=Date.now()) {
  if (!missionAccess(account)) return false;
  const book=account.missionBook;
  if (book.daily && book.weekly && now<book.next) return false;
  const day=dayAt(now,book.zone);
  const monday=day-(((day+3)%7+7)%7);
  let changed=false;
  for (const [kind,period,length] of [['daily',day,1],['weekly',monday,7]]) {
    const old=book[kind];
    if (old && period<=old.period) continue;
    if (old) book.backlog.push(...old.items.filter(row=>!row.received && row.progress>=row.target));
    const eligible=missionList.filter(row=>row.period===kind && row.eligible(account));
    const start=midnight(period,book.zone), end=midnight(period+length,book.zone);
    const items=[];
    for (let slot=0;slot<3;slot++) {
      const used=items.map(row=>family(missionsById[row.def].event));
      const def=choose(eligible.filter(row=>!row.replacement && row.slot===slot && !used.includes(family(row.event))),kind+':'+period+':'+slot);
      items.push(create(def,period,start,end,slot));
    }
    book[kind]={period,start,end,changed:false,pool:eligible.map(def=>def.id),items};
    changed=true;
  }
  book.next=Math.min(book.daily.end,book.weekly.end);
  return changed;
}
export function refreshUnavailableMission(account) {
  const group=account.missionBook.weekly;
  const row=group?.items.find(item=>item.def==='w-free' && item.progress<item.target);
  if (!row || freeCoin(account)) return false;
  const occupied=group.items.filter(item=>item!==row).map(item=>family(missionsById[item.def].event));
  const fallback=occupied.includes('merge') ? missionsById['w-play'] : missionsById['w-merge'];
  Object.assign(row,{def:fallback.id,target:fallback.target,progress:0});
  if (!group.pool.includes(fallback.id)) group.pool.push(fallback.id);
  return true;
}

export function reroll(account,kind,id,now=Date.now()) {
  rotateMissions(account,now);
  if (!['daily','weekly'].includes(kind)) return false;
  const group=account.missionBook[kind];
  const row=group?.items.find(row=>row.id===id);
  if (!row || group.changed || row.received || row.progress>=row.target) return false;
  const used=group.items.filter(other=>other!==row).map(other=>family(missionsById[other.def].event));
  const matches=group.pool.map(id=>missionsById[id]).filter(def=>def.id!==row.def && !used.includes(family(def.event)) && def.eligible(account));
  // A general fallback can replace a specialist or a different slot.
  const def=choose(matches.filter(def=>def.slot===row.slot && !def.replacement),row.id) ?? choose(matches,row.id);
  if (!def) return false;
  group.items[row.slot]=create(def,group.period,group.start,group.end,row.slot,1);
  group.changed=true;
  return true;
}
export function trackMission(account,event,count=1,now=Date.now()) {
  if (!missionAccess(account)) return;
  rotateMissions(account,now);
  const book=account.missionBook;
  book.lifetime[event]=(book.lifetime[event] ?? 0)+count;
  for (const kind of ['daily','weekly']) for (const row of book[kind].items) {
    if (row.progress>=row.target || missionsById[row.def].event!==event) continue;
    row.progress=Math.min(row.target,row.progress+count);
    if (row.progress===row.target) book.completed++;
  }
}
export function claims(account) {
  const b=account.missionBook;
  return [...b.backlog,...(b.daily?.items ?? []),...(b.weekly?.items ?? [])]
    .filter(r=>!r.received && !Object.hasOwn(b.claimed,r.id) && r.progress>=r.target);
}
export function claimRewards(account,id=null,now=Date.now()) {
  rotateMissions(account,now);
  const due=claims(account).filter(row=>!id || row.id===id);
  let sum=0;
  for (const row of due) {
    row.received=true;
    account.missionBook.claimed[row.id]=row.reward;
    sum+=row.reward;
  }
  account.missionBook.backlog=account.missionBook.backlog.filter(row=>!row.received);
  account.gems+=sum;
  account.gemEarned+=sum;
  return sum;
}

// Permanent objectives can use these account and event aggregates independently of rotation.
export const milestoneValues=account=>({
  highest:account.highest,tierAscensions:account.tierCounts,earnedSP:account.earned,
  skills:Object.keys(account.skills).length,cards:account.cards.owned,cabinets:account.best,
  completed:account.missionBook.completed,events:account.missionBook.lifetime
});
