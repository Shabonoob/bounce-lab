import { conversion } from './essence.js';
import { cabinets } from './config.js';
import { baseSkills } from './skills.js';
import { cards, categories, rarities } from './cards.js';
import { openPack } from './packs.js';

export const startingChamber='flat';
export const legacyChambers=['flat','heart','hourglass'];
export const chamberRules={
  flat:{label:'初期解放',test:()=>true},
  heart:{label:'初回アセンション',test:a=>a.ascensions>=1},
  hourglass:{label:'最高Tier 20',test:a=>a.highest>=20},
  drift:{label:'最高Tier 30',test:a=>a.highest>=30},
  prism:{label:'最高Tier 40',test:a=>a.highest>=40}
};
export const newEssence=()=>({
  balance:0,earned:0,spent:0,values:{...conversion},conversionLog:[],exchangeLog:[],slotLog:[]
});
export const newEndgame=()=>({milestones:{},nextChamber:null,issuedTier:200,generated:0,legendaryOrder:null,essence:newEssence()});
export const milestoneGroups=['Growth','Ascension','Mastery','Collection','Exploration'];
const condition=(kind,target,key)=>({kind,target,key});
const gem=n=>({kind:'gem',count:n});
const chamberSet=()=>Object.keys(cabinets);
const finiteSkills=baseSkills.filter(s=>Number.isFinite(s.max) && s.implemented);
const owned=(a,predicate)=>Object.keys(a.cards.owned).filter(id=>predicate(cards[id],a.cards.owned[id])).length;
const tierEnds=(a,tier)=>new Set(a.records.filter(row=>row.highest>=tier).map(row=>row.runId)).size;
const measurable={
  tier:a=>a.highest,
  ascensions:a=>a.ascensions,
  ends:(a,c)=>tierEnds(a,c.key),
  skillCount:a=>finiteSkills.filter(s=>a.skills[s.id]>=s.max).length,
  skill:(a,c)=>a.skills[c.key] ?? 0,
  major:a=>['P07','E09','H05','A06','D03'].some(id=>a.skills[id]) ? 1 : 0,
  automation:a=>['A04','A05'].some(id=>a.skills[id]) ? 1 : 0,
  branch:a=>['P','E','H','A','D'].some(branch=>finiteSkills.filter(s=>s.branch===branch).every(s=>a.skills[s.id]>=s.max)) ? 1 : 0,
  packs:a=>a.packBook.orders.length,
  cards:a=>owned(a,()=>true),
  classes:a=>categories.filter(category=>owned(a,c=>c.category===category)>0).length,
  class:(a,c)=>owned(a,card=>card.category===c.key),
  rarity:(a,c)=>owned(a,card=>card.rarity===c.key),
  level:a=>Math.max(0,...Object.values(a.cards.owned).map(card=>card.level)),
  chambers:a=>a.chambers.length,
  chambersEnded:a=>new Set(a.records.map(r=>r.cabinet)).size,
  chamberTier:(a,c)=>a.best[c.key] ?? 0,
  chamberHigh:a=>chamberSet().filter(id=>(a.best[id] ?? 0)>=30).length
};
const m=(id,group,title,conditions,rewards,options={})=>({id,group,title,conditions,rewards,mode:'and',...options});
const tiers=[[10,20],[20,30],[30,50],[40,75],[50,100],[75,150],[100,200],[150,300],[200,400]];
const growth=(tier,reward)=>m('tier-'+tier,'Growth','Tier '+tier+' に到達',[condition('tier',tier)],[gem(reward)]);
export const fixedMilestones=[
  ...tiers.map(([tier,reward])=>growth(tier,reward)),
  ...[[1,20],[5,40],[10,60],[25,100],[50,150]].map(([count,reward])=>
    m('asc-'+count,'Ascension','累計 '+count+' 回アセンション',[condition('ascensions',count)],[gem(reward)])),
  ...[[30,50],[40,75]].map(([tier,reward])=>
    m('end-'+tier,'Ascension','Tier '+tier+' 以上でアセンション',[condition('ends',1,tier)],[gem(reward)])),
  m('legendary','Ascension','Legendaryへの道',[condition('skill',1,'D04'),condition('ends',3,50)],
    [{kind:'pack',id:'Legendary',rank:'Legendary'}],{description:'D04を取得し、Tier 50以上の周回を3回終了'}),
  m('skill-5','Mastery','有限スキルを5種取得',[condition('skillCount',5)],[gem(20)]),
  m('skill-10','Mastery','有限スキルを10種取得',[condition('skillCount',10)],[gem(35)]),
  m('major','Mastery','大型スキルを取得',[condition('major',1)],[gem(30)]),
  m('auto','Mastery','自動購入か自動MERGEを解放',[condition('skill',1,'A04'),condition('skill',1,'A05')],[gem(30)],{mode:'or'}),
  m('discovery','Mastery','Discoveryの主要機能を解放',[condition('skill',1,'D03')],[gem(40)]),
  m('branch','Mastery','1系統の有限スキルをすべて取得',[condition('branch',1)],[gem(50)]),
  m('all-skills','Mastery','全有限スキルを取得',[condition('skillCount',finiteSkills.length)],[gem(120)],{parents:['branch']}),
  m('first-pack','Collection','初めてパックを開封',[condition('packs',1)],[gem(15)]),
  m('cards-6','Collection','カードを6種入手',[condition('cards',6)],[gem(30)]),
  m('classes','Collection','3分類すべてのカードを入手',[condition('classes',3)],[gem(25)]),
  ...categories.map(category=>m('class-'+category,'Collection',category+' の全カードを入手',[condition('class',4,category)],[gem(50)])),
  ...rarities.map(rank=>m('rank-'+rank,'Collection',rank+' の全カードを入手',[condition('rarity',3,rank)],[gem(35)])),
  m('lv-5','Collection','いずれかのカードをLv.5に強化',[condition('level',5)],[gem(40)]),
  m('lv-10','Collection','初めてカードを最大Lvに強化',[condition('level',10)],[gem(80)]),
  m('all-cards','Collection','全カードを入手',[condition('cards',Object.keys(cards).length)],[gem(120)],{parents:['cards-6']}),
  m('chamber-unlock','Exploration','新しい筐体を解放',[condition('chambers',2)],[gem(20)]),
  m('chamber-ends','Exploration','2種類の筐体でアセンション',[condition('chambersEnded',2)],[gem(45)]),
  ...chamberSet().map(id=>m('chamber-'+id,'Exploration',cabinets[id].label+'でTier 30',[condition('chamberTier',30,id)],[gem(35)])),
  m('chambers-high','Exploration','3種類の筐体でTier 30',[condition('chamberHigh',3)],[gem(75)])
];
const fixed=Object.fromEntries(fixedMilestones.map(row=>[row.id,row]));
export function milestoneDefinition(id,account) {
  if (Object.hasOwn(fixed,id)) return fixed[id];
  if (!/^tier-[0-9]+$/.test(id)) return null;
  const tier=Number(id.slice(5));
  return tier>=250 && tier%50===0 && tier<=account.endgame.issuedTier ? growth(tier,100) : null;
}
export function syncChambers(a) {
  let changed=false;
  for (const [id,rule] of Object.entries(chamberRules)) {
    if (!a.chambers.includes(id) && rule.test(a)) { a.chambers.push(id); changed=true; }
  }
  return changed;
}
export function reserveChamber(a,id) {
  if (!a.chambers.includes(id) || !Object.hasOwn(cabinets,id)) return false;
  a.endgame.nextChamber=id;
  return true;
}
export function nextChamber(a,current) {
  return a.chambers.includes(a.endgame.nextChamber) ? a.endgame.nextChamber : current;
}
export function chamberRecord(a,id) {
  const records=a.records.filter(record=>record.cabinet===id);
  return {tier:records.reduce((best,r)=>Math.max(best,r.highest),a.best[id] ?? 0),ends:records.length,
    fastest:records.reduce((best,row)=>best===null ? row.seconds : Math.min(best,row.seconds),null)};
}
export function assess(a,def) {
  const progress=def.conditions.map(c=>({...c,value:measurable[c.kind](a,c)}));
  const prerequisites=(def.parents ?? []).every(id=>Boolean(a.endgame.milestones[id]));
  const tests=progress.map(c=>c.value>=c.target);
  return {progress,prerequisites,met:prerequisites && (def.mode==='or' ? tests.some(Boolean) : tests.every(Boolean))};
}
export function syncMilestones(a,now=Date.now()) {
  const book=a.endgame;
  let changed=syncChambers(a);
  const update=def=>{
    if (!book.milestones[def.id] && assess(a,def).met) {
      book.milestones[def.id]={at:now,claimed:false};
      changed=true;
    }
  };
  for (const def of fixedMilestones) update(def);
  if (a.highest>=200) {
    const next=(Math.floor(a.highest/50)+1)*50;
    if (next>book.issuedTier) { book.issuedTier=next;changed=true; }
    for (let tier=250;tier<=a.highest;tier+=50) update(growth(tier,100));
  }
  return changed;
}
export function visibleMilestones(a,group) {
  const source=fixedMilestones.filter(def=>def.group===group);
  if (group==='Growth') for (let tier=250;tier<=a.endgame.issuedTier;tier+=50) source.push(growth(tier,100));
  let future=0;
  return source.filter(def=>a.endgame.milestones[def.id] || (group==='Growth' ? future++<2 : assess(a,def).prerequisites));
}
export const pendingMilestones=a=>Object.entries(a.endgame.milestones).filter(([,row])=>!row.claimed).map(([id])=>id);

export function claimMilestone(a,id,random=Math.random,now=Date.now()) {
  if (!a.skills.D01) return false;
  syncMilestones(a,now);
  const mark=a.endgame.milestones[id];
  const def=milestoneDefinition(id,a);
  if (!def || !mark || mark.claimed) return false;
  for (const reward of def.rewards) {
    if (reward.kind==='gem') {
      a.gems+=reward.count;
      a.gemEarned+=reward.count;
    } else if (reward.kind==='pack') {
      const {cards:deck}=a;
      if (a.endgame.legendaryOrder!==null || !deck.classes.length) return false;
      if (!deck.packs.includes(reward.id)) deck.packs.push(reward.id);
      if (!deck.rarities.includes(reward.rank)) deck.rarities.push(reward.rank);
      const order=openPack(a,reward.id,random,now,null,id);
      if (!order) return false;
      a.endgame.legendaryOrder=order.id;
    }
  }
  mark.claimed=true;
  mark.claimedAt=now;
  return true;
}

export function surplus(a) {
  return Object.entries(a.cards.owned).filter(([id,c])=>c.level===cards[id].max && c.duplicates>0)
    .map(([id,c])=>({id,rarity:cards[id].rarity,duplicates:c.duplicates}));
}
