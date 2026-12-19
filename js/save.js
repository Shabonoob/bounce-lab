import { conversion, validExchangePrice, validSlotPrice, slotRules } from './essence.js';
import { newOffline } from './offline.js';
import { newEndgame, milestoneDefinition, syncMilestones, legacyChambers } from './milestones.js';
import { newMissionBook, missionsById, missionRewards, rotateMissions, refreshUnavailableMission } from './missions.js';
import { newPackBook, packById, syncCollectionUnlocks } from './packs.js';
import { cards, categories, rarities, cardAccess, cardRuntime, slotCount, loadout, grantDiscovery, newCollection, newCardRun } from './cards.js';
import { cabinets, economy, defaults } from './config.js';
import { Decimal } from './money.js';
import { Game } from './game.js';
import { byId, combinedEffects } from './skills.js';
import { unitModifiers } from './economy.js';

export const preferences = {fieldEnabled:true,scientific:true,haptics:true,sound:true,volume:20,render:'auto',power:'normal',wake:false,offlineAdd:true,offlineMerge:true};
const fields = ['elapsed','highest','minimum','purchases','merges','addInBand','paidMergesInBand',
  'padSets','firstTierAt','revenueByTier','history','coinCounts','minimumChanges'];
const counters = ['purchases','merges','addInBand','paidMergesInBand'];
const unique = values => new Set(values).size === values.length;
const integer = x => Number.isSafeInteger(x) && x>=0;
const finite = x => Number.isFinite(x) && x>=0;
const uuid = x => typeof x==='string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
function check(ok) {
  if (!ok) throw new Error('セーブデータの形式または内容が不正です');
}
function amount(x) {
  check(typeof x==='string' && /^\d+(\.\d+)?$/.test(x));
  return Decimal.from(x);
}

export function snapshot(game,poses,settings,account=game.permanent) {
  const {physics,merge} = game;
  const now = new Date().toISOString();
  return JSON.stringify({
    schema:11,physicsRevision:2,format:'bounce-lab',savedAt:now,lastActiveAt:new Date(game.offline.activeAt).toISOString(),runId:game.runId,
    account:{...account,cards:{...account.cards,equipment:Object.fromEntries(Object.keys(account.cards.equipment)
      .map(category=>[category,loadout(account.cards,category)]))}},settings,
    run:{
      offline:game.offline,
      cardState:game.cardEngine.state,
      ...Object.fromEntries(fields.map(key=>[key,game[key]])),
      cash:game.cash,lifetime:game.lifetime,key:game.key,initialCash:game.initialCash,freePad:game.freePad,autoSpent:game.autoSpent,
      params:physics.params,time:physics.time,nextId:physics.nextId,
      coins:game.coins.map(c=>({...c,contacts:[...c.contacts],pose:poses.get(c.id)})),
      merge:merge && {...merge,origin:merge.origin.map(({coin,...rest})=>({...rest,id:coin.id}))}
    }
  });
}

export function migrate(data) {
  if (data.schema===4 && data.format==='bounce-lab' && typeof data.scientific==='boolean') {
    const fresh = new Game();
    return JSON.parse(snapshot(fresh,new Map(),{...preferences,scientific:data.scientific}));
  }
  if (data.format==='bounce-lab' && data.schema===5) {
    data.schema = 6;
    data.account.skillSpending = {};
    data.account.automation = {add:false,merge:false,priority:'merge',budget:'0',reserve:'0',target:100};
    data.run.freePad = false;
    data.run.autoSpent = '0';
  }
  if (data.format==='bounce-lab' && data.schema===6) {
    data.schema=7;
    data.account.cards=newCollection();
    data.run.cardState=newCardRun();
  }
  if (data.format==='bounce-lab' && data.schema===7) {
    data.schema=8;
    const a=data.account;
    a.gemEarned=a.gems;
    a.gemSpent=0;
    a.packBook=newPackBook();
    a.missionBook=newMissionBook();
    for (const id of ['D01','D02','D03']) if (a.skills[id]) grantDiscovery(a,id);
    syncCollectionUnlocks(a);
  }
  if (data.format==='bounce-lab' && data.schema===8) {
    data.schema=9;
    const a=data.account;
    a.endgame=newEndgame();
    a.packBook.pending=[];
    for (const order of a.packBook.orders) order.reward=null;
    for (const id of legacyChambers) if (!a.chambers.includes(id)) a.chambers.push(id);
    for (const row of a.records) a.best[row.cabinet]=Math.max(a.best[row.cabinet] ?? 0,row.highest);
    for (const [id,cabinet] of Object.entries(cabinets)) data.run.padSets[id] ??= [cabinet.slots[0].id];
  }
  if (data.format==='bounce-lab' && data.schema===9) {
    data.schema=10;
    data.run.offline=newOffline(Math.max(0,Date.parse(data.lastActiveAt ?? data.savedAt) || 0));
    data.settings={...preferences,...data.settings};
  }
  if (data.format==='bounce-lab' && data.schema===10) {
    data.schema=11;
    const a=data.account,r=data.run,old=r.cardState;
    a.cards.extraSlots=[];
    const former=a.cards.equipment;
    a.cards.equipment={};
    for (const category of categories) if (former[category]) {
      const id=Array.isArray(former[category]) ? former[category][0] : former[category];
      if (id) a.cards.equipment[category]=[id];
    }
    const essence=a.endgame.essence;
    essence.values={...conversion};
    essence.exchangeLog ??= [];
    essence.slotLog ??= [];
    if (!old.byCard) {
      const next=newCardRun();
      for (const key of ['serial','counts','income','incomeByCard','promotions']) next[key]=old[key];
      const set=id=>next.byCard[id] ??= cardRuntime();
      next.gates.COINS[0]=old.coinAt;
      next.gates.MACHINES[0]=old.machineAt;
      if (old.target && former.PADS) set(a.cards.equipment.PADS[0]).target=old.target;
      if (old.recycler) set('P03').charge=old.recycler;
      if (old.forge || old.forgeAt) Object.assign(set('P04'),{charge:old.forge,due:old.forgeAt});
      if (old.echo || old.pendingEcho) Object.assign(set('M01'),{charge:old.echo,pending:old.pendingEcho});
      if (old.pendingSeed) set('C02').pending=true;
      for (const category of ['COINS','MACHINES']) {
        const id=a.cards.equipment[category]?.[0];
        if (id) set(id).due=next.gates[category][0];
      }
      r.cardState=next;
    }
    for (const coin of r.coins) if (coin.type==='special') coin.cardSlot=0;
  }
  check(data.format==='bounce-lab' && data.schema===11);
  data.settings.fieldEnabled ??= preferences.fieldEnabled;
  data.settings.sound ??= preferences.sound;
  data.settings.volume ??= preferences.volume;
  const params = data.run.params;
  if (data.physicsRevision === undefined && params?.pairMode === 'selective') {
    // Upgrade legacy presets while retaining deliberately tuned values.
    for (const [key,old] of Object.entries({pairSpeed:215,pairAngle:0.56,pairRadius:8.5})) {
      if (params[key] === old) params[key] = defaults[key];
    }
  }
  return data;
}

export function validateEffects(effects) {
  check(effects && typeof effects==='object' && !Array.isArray(effects));
  for (const [key,value] of Object.entries(effects)) {
    check(Object.hasOwn(unitModifiers,key));
    if (key==='automation') check(typeof value==='boolean');
    else if (key==='startingCoins') check(integer(value) && value>=1 && value<=economy.coinLimit);
    else if (key==='startingCash') check(/^\d{1,5000}$/.test(String(value)));
    else {
      const n = Number(value);
      check(typeof value==='number' && finite(n) && n<=1000000);
      if (key.endsWith('Discount')) check(n<=1);
      else check(n>=1);
    }
  }
}

export function validateAutomation(settings) {
  check(typeof settings.add==='boolean' && typeof settings.merge==='boolean' && ['add','merge','roi'].includes(settings.priority));
  check(integer(settings.target) && settings.target>=1 && settings.target<=economy.coinLimit);
  amount(settings.reserve);
  amount(settings.budget);
}

function validateCollectionEconomy(a) {
  check(integer(a.gemEarned) && integer(a.gemSpent) && a.gemEarned-a.gemSpent===a.gems);
  const {missionBook:b,packBook:p}=a;
  check(b && p && typeof b.zone==='string' && b.zone.length<100);
  new Intl.DateTimeFormat('en',{timeZone:b.zone});
  check(integer(b.completed) && finite(b.next) && Array.isArray(b.backlog) && b.milestones &&
    Object.values(b.claimed).every(n=>Object.values(missionRewards).includes(n)) && Object.values(b.lifetime).every(integer));
  const rows=[...b.backlog];
  for (const kind of ['daily','weekly']) {
    const group=b[kind];
    if (!group) continue;
    check(integer(group.period) && group.start<group.end && finite(group.start) && finite(group.end) &&
      typeof group.changed==='boolean' && Array.isArray(group.items) && group.items.length===3 &&
      group.pool.every(id=>missionsById[id]?.period===kind));
    check(group.items.every((row,i)=>row.slot===i && row.start===group.start && row.end===group.end &&
      [0,1].some(change=>row.id===kind+':'+group.period+':'+i+':'+change)));
    rows.push(...group.items);
  }
  check(unique(rows.map(row=>row.id)));
  if (b.daily && b.weekly) check(b.next===Math.min(b.daily.end,b.weekly.end));
  for (const row of rows) {
    const def=Object.hasOwn(missionsById,row.def) && missionsById[row.def];
    check(def && typeof row.id==='string' && row.id.startsWith(def.period+':') &&
      row.target===def.target && row.reward===missionRewards[def.period] && integer(row.progress) &&
      row.progress<=row.target && row.received===Object.hasOwn(b.claimed,row.id));
  }
  check(b.backlog.every(row=>!row.received && row.progress===row.target));
  check(Array.isArray(p.orders) && integer(p.next) && p.next===p.orders.length+1);
  let packSpend=0;
  for (const [i,order] of p.orders.entries()) {
    const pack=Object.hasOwn(packById,order.pack) && packById[order.pack];
    check(pack && order.id===i+1 && finite(order.time) && order.results.length===pack.count);
    for (const [j,result] of order.results.entries()) {
      check(Object.hasOwn(cards,result.card) && typeof result.fresh==='boolean' && result.guaranteed===(j<pack.guaranteed) &&
        Object.hasOwn(pack.weights,cards[result.card].rarity) && (!result.guaranteed || cards[result.card].rarity===pack.rank));
    }
    check(integer(order.price) && (order.price>0 && order.reward===null ||
      order.price===0 && order.reward==='legendary' && order.pack==='Legendary' && a.endgame.legendaryOrder===order.id));
    packSpend+=order.price;
  }
  const pending=[...(p.unseen===null ? [] : [p.unseen]),...p.pending];
  check(Array.isArray(p.pending) && unique(pending) && pending.every(id=>integer(id) && id>0 && id<p.next) &&
    (p.unseen!==null || !p.pending.length) && packSpend===a.gemSpent);
}

export function restore(text,emit=()=>{},{deferMissions=false}={}) {
  const data = migrate(JSON.parse(text));
  const {run:r,account:a,settings,runId} = data;
  check(uuid(runId) && Object.hasOwn(cabinets,r.key) && Number.isFinite(Date.parse(data.savedAt)));
  if (settings.tree) check(Number.isFinite(settings.tree.zoom) && settings.tree.zoom>=0.05 &&
    settings.tree.zoom<=2 && Number.isFinite(settings.tree.x) && finite(settings.tree.y));
  check(['normal','low','off'].includes(settings.power) && ['fieldEnabled','wake','offlineAdd','offlineMerge'].every(key=>typeof settings[key]==='boolean'));
  const offline=r.offline;
  check(offline && finite(offline.activeAt) && finite(offline.through) && Array.isArray(offline.sample) &&
      offline.sample.length<=60 && (offline.sampleKey===null || typeof offline.sampleKey==='string'));
  for (const row of offline.sample) amount(row);
  if (offline.last) {
    const row=offline.last;
    check(row.id===runId+':'+row.start+':'+row.end && finite(row.start) && finite(row.end) && row.start<row.end &&
      row.end<=offline.through && integer(row.seconds) && row.seconds<=259200 && integer(row.elapsed) && row.elapsed>=row.seconds &&
      typeof row.seen==='boolean' && [10,25,50,100].includes(row.efficiency));
    for (const key of ['baseline','earned','spent']) amount(row[key]);
  }
  check(typeof settings.sound==='boolean' && integer(settings.volume) && settings.volume<=100);
  check(typeof settings.scientific==='boolean' && typeof settings.haptics==='boolean' && settings.render==='auto');
  check(['skillPoints','spent','earned','gems','ascensions','highest','padHits','purchases','merges'].every(k=>integer(a[k])));
  check(a.earned===a.skillPoints+a.spent && finite(a.seconds) && a.highest>=r.highest);
  check(Array.isArray(a.records) && a.records.length===a.ascensions && unique([...a.records.map(item=>item.runId),runId]));
  let points = 0;
  for (const entry of a.records) {
    check(uuid(entry.runId) && Object.hasOwn(cabinets,entry.cabinet) && integer(entry.points) &&
      integer(entry.highest) && finite(entry.seconds) && integer(entry.purchases) && integer(entry.merges) &&
      Number.isFinite(Date.parse(entry.endedAt)));
    entry.lifetime = amount(entry.lifetime);
    points += entry.points;
  }
  check(points===a.earned);
  check(Object.values(a.tierCounts).reduce((sum,count)=>sum+count,0)===a.ascensions);
  check(a.records.every(entry=>entry.highest>=economy.ascension.tier && entry.points>0));
  check(Array.isArray(a.features) && Array.isArray(a.missions) && Array.isArray(a.chambers) &&
    a.chambers.includes(r.key) && a.chambers.every(id=>Object.hasOwn(cabinets,id)));
  const end=a.endgame;
  check(end && integer(end.generated) && integer(end.issuedTier) && end.issuedTier>=200 &&
    end.issuedTier%50===0 && end.issuedTier<=Math.max(200,(Math.floor(a.highest/50)+1)*50));
  check(end.nextChamber===null || a.chambers.includes(end.nextChamber));
  const essence=end.essence;
  check(essence && ['balance','earned','spent'].every(key=>integer(essence[key])) &&
    essence.earned-essence.spent===essence.balance && Array.isArray(essence.conversionLog) &&
    rarities.every(rank=>essence.values[rank]===conversion[rank]));
  check(Array.isArray(essence.exchangeLog) && Array.isArray(essence.slotLog) &&
    unique(essence.slotLog.map(row=>row.category)));
  for (const row of essence.conversionLog) {
    check(finite(row.time) && Array.isArray(row.lines) && unique(row.lines.map(line=>line.id)) && row.lines.length>0);
    for (const line of row.lines) check(Object.hasOwn(cards,line.id) && integer(line.count) && line.count>0 &&
      integer(line.value) && line.value===line.count*conversion[cards[line.id].rarity]);
    check(integer(row.gain) && row.gain===row.lines.reduce((sum,line)=>sum+line.value,0));
  }
  for (const row of essence.exchangeLog) check(finite(row.time) && Object.hasOwn(cards,row.id) && validExchangePrice(cards[row.id].rarity,row.price));
  for (const row of essence.slotLog) check(finite(row.time) && Object.hasOwn(slotRules,row.category) && validSlotPrice(row.category,row.price));
  check(essence.earned>=essence.conversionLog.reduce((sum,row)=>sum+row.gain,0) &&
    essence.spent>=essence.exchangeLog.concat(essence.slotLog).reduce((sum,row)=>sum+row.price,0));
  for (const [id,status] of Object.entries(end.milestones)) {
    check(milestoneDefinition(id,a) && finite(status.at) && typeof status.claimed==='boolean' &&
      (!status.claimed || finite(status.claimedAt)));
  }
  check(end.legendaryOrder===null ? !end.milestones.legendary?.claimed :
    integer(end.legendaryOrder) && end.milestones.legendary?.claimed && a.cards.packs.includes('Legendary') &&
    a.cards.rarities.includes('Legendary') && a.packBook.orders.some(o=>o.id===end.legendaryOrder && o.reward==='legendary'));
  validateCollectionEconomy(a);
  check(a.skills && a.cards && a.best && a.tierCounts && Object.values(a.tierCounts).every(integer));
  validateEffects(a.effects);
  a.totalCash = amount(a.totalCash);
  check(integer(r.highest) && r.highest>=1 &&
    r.minimum===Math.max(1,r.highest-economy.tierWindow));
  check(counters.every(k=>integer(r[k])) && r.addInBand<=r.purchases && r.paidMergesInBand<=r.merges);
  check(finite(r.elapsed) && finite(r.time) && integer(r.nextId));
  check(Object.values(r.firstTierAt).every(finite));
  check(r.history.every(entry=>typeof entry.kind==='string' && finite(entry.time)));
  check(r.coinCounts.every(entry=>integer(entry.count) && finite(entry.time)));
  check(Array.isArray(r.coins) && r.coins.length>0 && r.coins.filter(c=>c.type==='normal').length<=economy.coinLimit && r.coins.filter(c=>c.type==='special').length<=slotCount(a.cards,'COINS') && unique(r.coins.map(c=>c.id)));
  check(Array.isArray(r.history) && Array.isArray(r.minimumChanges) && Array.isArray(r.coinCounts) && r.firstTierAt);
  for (const [key,value] of Object.entries(defaults)) {
    if (key==='pairMode') check(['off','selective','normal'].includes(r.params[key]));
    else check(finite(r.params[key]) && r.params[key]<=2000 && (r.params[key]>0 || ['spin','friction','jitter'].includes(key)));
  }
  check(r.params.radius>=6 && r.params.hz>=60 && r.params.hz<=240);
  for (const [key,cabinet] of Object.entries(cabinets)) {
    const ids = r.padSets[key];
    check(Array.isArray(ids) && unique(ids) && ids[0]===cabinet.slots[0].id);
    for (const [i,id] of ids.entries()) {
      const slot = cabinet.slots.find(s=>s.id===id);
      check(slot && (!slot.side || i>=5));
    }
  }
  check(a.skills && a.skillSpending && !a.sandboxSkills);
  let recordedSpend = Decimal.from(0);
  for (const [id,n] of Object.entries(a.skills)) {
    const node = Object.hasOwn(byId,id) && byId[id];
    check(node && node.implemented && integer(n) && n>0 && n<=node.max);
    recordedSpend = recordedSpend.add(amount(a.skillSpending[id]));
  }
  check(Object.keys(a.skills).length===Object.keys(a.skillSpending).length && recordedSpend.cmp(a.spent)===0);
  validateAutomation(a.automation);
  const collection=a.cards;
  check(collection.classes.every(id=>categories.includes(id)) && unique(collection.classes) &&
    collection.rarities.every(id=>rarities.includes(id)) && unique(collection.rarities) &&
    collection.granted.every(id=>['C01','P01','M01'].includes(id)) && unique(collection.granted));
  for (const [id,owned] of Object.entries(collection.owned)) {
    const card=Object.hasOwn(cards,id) && cards[id];
    check(cardAccess(collection,card) && integer(owned.level) && owned.level>=1 && owned.level<=card.max && integer(owned.duplicates));
  }
  check(Array.isArray(collection.extraSlots) && unique(collection.extraSlots) &&
    collection.extraSlots.every(id=>categories.includes(id)) &&
    collection.extraSlots.length===essence.slotLog.length && essence.slotLog.every(row=>collection.extraSlots.includes(row.category)));
  for (const [category,row] of Object.entries(collection.equipment)) {
    check(categories.includes(category) && Array.isArray(row) && row.length<=slotCount(collection,category) &&
      unique(row.filter(Boolean)) && row.every(id=>id===null || (Object.hasOwn(cards,id) && collection.owned[id] && cards[id].category===category)));
  }
  const state=r.cardState;
  check(state.byCard && state.gates && ['COINS','MACHINES'].every(id=>Array.isArray(state.gates[id]) &&
    state.gates[id].length===2 && state.gates[id].every(finite)));
  check(integer(state.serial) && integer(state.promotions) && Object.values(state.counts).every(integer) &&
    Object.keys(state.counts).every(id=>Object.hasOwn(cards,id)));
  amount(state.income);
  for (const [id,income] of Object.entries(state.incomeByCard)) { check(Object.hasOwn(cards,id)); amount(income); }
  const targets=[];
  for (const [id,status] of Object.entries(state.byCard)) {
    check(Object.hasOwn(cards,id) && collection.owned[id] && finite(status.due) && integer(status.charge) &&
      status.charge<=({P03:3000,P04:80,M01:12}[id] ?? 0) && typeof status.pending==='boolean' &&
      (!status.pending || ['C02','M01'].includes(id)));
    if (status.target) {
      check(cards[id].category==='PADS' && Object.hasOwn(cabinets,status.target.key) &&
        r.padSets[status.target.key].slice(1).includes(status.target.id));
      targets.push(status.target.key+':'+status.target.id);
    }
  }
  check(unique(targets));
  const bodies=r.coins.filter(coin=>coin.type==='special');
  check(unique(bodies.map(c=>c.cardId)) && unique(bodies.map(c=>c.cardSlot)) &&
    bodies.every(c=>integer(c.cardSlot) && c.cardSlot<slotCount(collection,'COINS')));
  const game = new Game(r.key,()=>{},Math.random,combinedEffects(a));
  game.setContainment(settings.fieldEnabled);
  game.freePad = r.freePad;
  game.autoSpent = amount(r.autoSpent);
  game.autoAt = r.elapsed+2;
  game.runId = runId;
  game.permanent = a;
  refreshUnavailableMission(a);
  if (!deferMissions) rotateMissions(a);
  syncMilestones(a);
  game.cardEngine.state=state;
  game.offline=offline;
  game.initialCash = amount(r.initialCash);
  game.cash = amount(r.cash);
  game.lifetime = amount(r.lifetime);
  check(game.lifetime.cmp(a.totalCash)<=0);
  check(game.cash.cmp(game.lifetime.add(game.initialCash))<=0);
  for (const key of fields) game[key] = r[key];
  for (const key of Object.keys(game.revenueByTier)) game.revenueByTier[key] = amount(game.revenueByTier[key]);
  for (const change of game.minimumChanges) change.lifetime = amount(change.lifetime);
  const poses = new Map();
  for (const c of r.coins) {
    check(integer(c.id) && c.id>0 && c.id<r.nextId && ['normal','special'].includes(c.type) &&
      integer(c.tier) && c.tier<=r.highest && c.tier>=(c.type==='normal' ? r.minimum : 1));
    if (c.type==='special') {
      const card=Object.hasOwn(cards,c.cardId) && cards[c.cardId];
      check(card && card.category==='COINS' && cardAccess(a.cards,card) && a.cards.owned[card.id] &&
        integer(c.cardLevel) && c.cardLevel>=1 && c.cardLevel<=card.max && integer(c.hits) && c.hits<card.effect(c.cardLevel).hits);
    }
    check((['active','queued','waiting','belt','merging'].includes(c.state) ||
      (c.state==='falling' && !!cabinets[r.key].returnY && [-1,1].includes(c.returnSide) && !c.entered && !c.overRim)) && typeof c.entered==='boolean');
    check(['x','y','vx','vy','prevX','prevY','low','outside'].every(k=>Number.isFinite(c[k])));
    if (c.state==='queued') check(finite(c.readyAt));
    if (['waiting','belt'].includes(c.state)) check(finite(c.startAt));
    check(Array.isArray(c.contacts) && c.contacts.every(id=>game.slots.includes(id)));
    c.overRim ??= false;
    check(typeof c.overRim==='boolean');
    c.pairDelay ??= 0;
    c.passing ??= null;
    check(finite(c.pairDelay) && c.pairDelay<=1);
    check(c.passing===null || (Array.isArray(c.passing) && c.passing.length<=economy.coinLimit+1 &&
      unique(c.passing) && c.passing.every(id=>integer(id) && id>0 && id<r.nextId && id!==c.id)));
    c.contacts = new Set(c.contacts);
    c.lastHit ??= -Infinity;
    if (c.pose) {
      check(['x','y','z','vx','vy','vz','scale'].every(k=>Number.isFinite(c.pose[k])));
      poses.set(c.id,c.pose);
      delete c.pose;
    }
  }
  Object.assign(game.physics,{coins:r.coins,nextId:r.nextId,time:r.time,params:r.params});
  game.physics.setPads(game.slots);
  const merging = game.coins.filter(c=>c.state==='merging');
  check(merging.length===(r.merge ? 2 : 0));
  if (r.merge) {
    const m = r.merge;
    check(m.origin.length===2 && unique(m.origin.map(o=>o.id)) && merging[0].tier===merging[1].tier &&
      [m.age,m.progress,m.x,m.y].every(finite) && m.progress<=1);
    for (const o of m.origin) {
      o.coin = merging.find(c=>c.id===o.id);
      check(o.coin?.type==='normal' && [o.x,o.y,o.vx,o.vy].every(Number.isFinite));
    }
    game.merge = m;
  }
  game.publish = game.emit = emit;
  return {game,poses,settings};
}

// A single IndexedDB transaction commits the run and account together.
// A stale tab cannot overwrite a newer revision.
export async function openStore() {
  const db = await new Promise((resolve,reject)=>{
    const request = indexedDB.open('bounce-lab',1);
    request.onupgradeneeded = ()=>request.result.createObjectStore('saves');
    request.onsuccess = ()=>resolve(request.result);
    request.onerror = ()=>reject(request.error);
  });
  let revision = 0;
  const journal = 'bounce-lab.pending-v5';
  let sequence = 0;
  return {
    read() {
      return new Promise((resolve,reject)=>{
        const request = db.transaction('saves').objectStore('saves').get('profile');
        request.onsuccess = ()=>{
          revision = request.result?.revision ?? 0;
          let pending;
          try {
            pending = JSON.parse(sessionStorage.getItem(journal));
            sessionStorage.removeItem(journal);
          } catch {}
          if (pending && pending.revision===revision && pending.text) {
            resolve({text:pending.text,backup:request.result?.text});
          } else resolve(request.result);
        };
        request.onerror = ()=>reject(request.error);
      });
    },
    write(text,mode='normal') {
      const ticket = ++sequence;
      // Preserve the latest synchronous frame across immediate reloads.
      if (mode==='normal') {
        try { sessionStorage.setItem(journal,JSON.stringify({revision,text})); } catch {}
      }
      return new Promise((resolve,reject)=>{
        const tx = db.transaction('saves','readwrite');
        const store = tx.objectStore('saves');
        const request = store.get('profile');
        let conflict = false;
        request.onsuccess = ()=>{
          const current = request.result;
          if ((current?.revision ?? 0)!==revision) {
            conflict = true;
            tx.abort();
            return;
          }
          const backup = mode==='replace' ? text : mode==='recover' ? current.backup : current?.text ?? text;
          store.put({revision:revision+1,text,backup},'profile');
        };
        tx.oncomplete = ()=>{
          revision++;
          try {
            if (ticket===sequence) sessionStorage.removeItem(journal);
            else {
              const pending = JSON.parse(sessionStorage.getItem(journal));
              if (pending) sessionStorage.setItem(journal,JSON.stringify({...pending,revision}));
            }
          } catch {}
          resolve();
        };
        tx.onabort = ()=>reject(new Error(conflict ? '別の画面で更新されました。再読み込みしてください。' : '保存に失敗しました。'));
      });
    }
  };
}
