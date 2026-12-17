import { Decimal, zero } from './money.js';

export const categories = ['COINS','PADS','MACHINES'];
export const rarities = ['Common','Rare','Epic','Legendary'];
const copyCosts = {
  Common:[3,4,4,5,5,6,6,7,8],
  Rare:[3,4,4,5,5,6,6,7,8],
  Epic:[3,3,4,4,5,5,5,6,6],
  Legendary:[3,3,3,3,4,4,4,5,6]
};
const definitions = [
  ['C01','Spark','発光コインのヒットで追加収益。',l=>({wait:45,hits:12+2*l,bonus:3})],
  ['C02','Seed','寿命を迎えると最低Tier＋1の通常コインを生成。',l=>({wait:60,hits:Math.max(5,12-l),bonus:1})],
  ['C03','Catalyst','一定のヒットごとに低Tierの通常コインを昇格。',l=>({wait:90,hits:16+2*l,interval:4,bonus:1})],
  ['C04','Singularity','寿命を迎えると全通常コインを昇格。',l=>({wait:420,hits:Math.max(15,24-l),bonus:1})],
  ['P01','Amplifier','装着したパッドのヒット報酬を増幅。',l=>({percent:150+10*l})],
  ['P02','Jackpot','装着したパッドのヒットで報酬が確率発動。',l=>({chance:(80+5*l)/1000,bonus:7})],
  ['P03','Recycler','装着したパッドのヒットで次の有料MERGEを割引。',l=>({basis:50+10*l,cap:3000})],
  ['P04','Forge','通常コインのヒットを貯めて低Tierを昇格。',l=>({hits:Math.max(40,80-4*l),wait:30})],
  ['M01','Echo Chamber','有料MERGEを重ねると通常コインを無料生成。',l=>({hits:Math.max(6,12-l)})],
  ['M02','Mint','一定時間ごとに通常コインを無料生成。',l=>({wait:Math.max(20,45-3*l)})],
  ['M03','Refiner','一定時間ごとに最高Tierのペアを無料で合成。',l=>({wait:Math.max(25,60-4*l)})],
  ['M04','Twin Foundry','有料購入1回で複数の通常コインを生成。',l=>({count:2,chance:Math.min(0.5,l*5/100)})]
];
export const cardList = definitions.map(([id,name,description,effect],i)=>{
  const category = categories[Math.floor(i/4)], rank = i%4;
  return {id,name,description,category,rarity:rarities[rank],max:10,copies:copyCosts[rarities[rank]],
    feature:['specialCoins','specialPads','specialMachines'][Math.floor(i/4)],effect:level=>effect(level-1)};
});
export const cards = Object.fromEntries(cardList.map(card=>[card.id,card]));
export const newCollection = ()=>({owned:{},equipment:{},extraSlots:[],classes:[],packs:[],rarities:['Common'],granted:[]});
export const newCardRun = ()=>({byCard:{},gates:{COINS:[0,0],MACHINES:[0,0]},serial:0,counts:{},
  income:'0',incomeByCard:{},promotions:0});
export const cardRuntime = ()=>({due:0,charge:0,pending:false,target:null});
export const slotCount=(deck,category)=>deck.extraSlots?.includes(category) ? 2 : 1;
export function loadout(deck,category) {
  const row=deck.equipment[category];
  return Array.isArray(row) ? row : typeof row==='string' ? [row] : [];
}
export const amount = (value,percent)=>Decimal.from(value).mul(percent).div(100);
export function cardAccess(collection,card) {
  return !!card && collection.classes.includes(card.category) && collection.rarities.includes(card.rarity);
}
export function grantDiscovery(account,id) {
  const starter = cards[{D01:'C01',D02:'P01',D03:'M01'}[id]];
  if (!starter) return null;
  const c = structuredClone(account.cards);
  account.cards = c;
  if (!c.classes.includes(starter.category)) c.classes.push(starter.category);
  if (id==='D01' && !c.packs.includes('Basic')) c.packs.push('Basic');
  if (c.granted.includes(starter.id)) return null;
  c.granted.push(starter.id);
  grantCard(c,starter.id);
  return starter;
}
export function grantCard(collection,id) {
  if (!cardAccess(collection,cards[id])) return false;
  const owned = collection.owned[id];
  if (owned) owned.duplicates++;
  else collection.owned[id]={level:1,duplicates:0};
  return true;
}
export function upgradeCard(collection,id) {
  const card=cards[id], owned=collection.owned[id];
  if (!cardAccess(collection,card) || !owned || owned.level>=card.max) return false;
  const cost=card.copies[owned.level-1];
  if (owned.duplicates<cost) return false;
  owned.duplicates-=cost;
  owned.level++;
  return true;
}
export function equippedCards(collection,category) {
  return loadout(collection,category).flatMap((id,slot)=>{
    const card=cards[id], owned=card && collection.owned[card.id];
    return owned && cardAccess(collection,card) ? [{...card,slot,level:owned.level,values:card.effect(owned.level)}] : [];
  });
}
export const equipped=(collection,category)=>equippedCards(collection,category)[0] ?? null;

export class CardEngine {
  constructor(game) {
    this.game=game;
    this.state=newCardRun();
    this.queue=[];
    this.equipmentCache={};
    this.random=Math.random;
  }

  get collection() { return this.game.debugCards ?? this.game.permanent.cards; }
  get time() { return this.game.elapsed; }
  get specials() { return this.game.coins.filter(c=>c.type==='special'); }
  get special() { return this.specials[0]; }
  findSpecial(id) { return this.game.coins.find(c=>c.type==='special' && c.cardId===id); }
  runtime(id) { return this.state.byCard[id] ??= cardRuntime(); }
  all(category) {
    if (this.game.offlineContext && !this.game.offlineContext[category.toLowerCase().replace(/s$/,'')]) return [];
    const collection=this.collection;
    const row=collection.equipment[category];
    const ids=Array.isArray(row) ? row : [row];
    const first=ids[0], second=ids[1];
    const a=collection.owned[first]?.level, b=collection.owned[second]?.level;
    const cached=this.equipmentCache[category];
    if (cached?.collection===collection && cached.first===first && cached.second===second &&
      cached.a===a && cached.b===b && cached.groups===collection.classes.length && cached.ranks===collection.rarities.length) {
      return cached.cards;
    }
    const active=equippedCards(collection,category);
    this.equipmentCache[category]={collection,first,second,a,b,groups:collection.classes.length,ranks:collection.rarities.length,cards:active};
    return active;
  }
  current(category) { return this.all(category)[0] ?? null; }
  readyAt(card) { return Math.max(this.runtime(card.id).due,this.state.gates[card.category]?.[card.slot] ?? 0); }

  coinWait(card) {
    if (card.id==='C04' && (this.findSpecial('C02') || this.state.byCard.C02?.pending ||
      loadout(this.collection,'COINS').includes('C02'))) return 600;
    return card.values?.wait ?? card.effect(card.level).wait;
  }

  startTimers() {
    for (const category of ['COINS','MACHINES']) for (const card of this.all(category)) {
      const next=this.time+(card.values.wait ?? 0);
      this.runtime(card.id).due=next;
      this.state.gates[category][card.slot]=next;
    }
  }

  countActivation(id,units=1) {
    this.state.counts[id]=(this.state.counts[id] ?? 0)+units;
  }

  emit(kind,card,data={},parent=null) {
    const id=++this.state.serial;
    const event={kind,id,card:card.id,rarity:card.rarity,source:card.id,time:this.time,
      depth:parent ? parent.depth+1 : 0,offline:Boolean(this.game.offlineContext),runId:this.game.runId,debug:this.game.testing || !!this.game.debugCards || !!this.game.debugSkills,...data};
    const units=data.activations ?? 1;
    if (kind.endsWith('Triggered')) this.countActivation(card.id,units);
    if (!event.debug) {
      const mission={specialCoinSpawned:'specialUse',machineAbilityTriggered:'machine',
        specialCoinAbilityTriggered:'specialCoinAbility',specialPadAbilityTriggered:'specialPadAbility',
        cardLevelUp:'cardLevelUp',freeMergePerformed:'freeMerge'}[kind];
      if (mission) this.game.mission(mission,units);
      if (kind==='specialCoinSpawned' || kind.endsWith('AbilityTriggered')) this.game.mission('specialAbility',units);
      if (kind==='freeCoinGenerated') {
        this.game.mission('freeCoin');
        this.game.mission('generated');
      }
    }
    this.game.emit(event);
    return event;
  }

  equip(category,id,slot=0) {
    const deck=this.collection;
    if (!categories.includes(category) || !Number.isInteger(slot) || slot<0 || slot>=slotCount(deck,category)) return false;
    const card=cards[id];
    const row=Array.from({length:slotCount(deck,category)},(_,i)=>loadout(deck,category)[i] ?? null);
    if (id && (!cardAccess(deck,card) || card.category!==category || !deck.owned[id] || row.includes(id))) return false;
    if (row[slot]===(id ?? null)) return false;
    const previous=row[slot];
    row[slot]=id ?? null;
    deck.equipment[category]=row;
    if (id && category==='PADS') {
      const formerTarget=this.padFor(previous);
      if (formerTarget && !this.padFor(id)) this.target(formerTarget,id);
    }
    if (id && category!=='PADS') {
      const active=this.all(category).find(c=>c.id===id);
      const state=this.runtime(id);
      const gate=this.state.gates[category];
      const assigned=Math.max(state.due,gate[slot],this.time+(active.values.wait ?? 0));
      state.due=assigned;
      gate[slot]=assigned;
    }
    this.emit('cardEquipped',card ?? {id:null,rarity:null},{category,slot});
    return true;
  }

  target(id,cardId=this.current('PADS')?.id) {
    const pads=this.all('PADS');
    if (!pads.some(card=>card.id===cardId)) return false;
    if (id===null) {this.runtime(cardId).target=null; return true;}
    if (!this.game.slots.slice(1).includes(id) || pads.some(card=>card.id!==cardId && this.padFor(card.id)===id)) return false;
    for (const [other,state] of Object.entries(this.state.byCard)) {
      if (other!==cardId && state.target?.key===this.game.key && state.target.id===id) state.target=null;
    }
    this.runtime(cardId).target={key:this.game.key,id};
    return true;
  }

  padFor(cardId) {
    const target=this.state.byCard[cardId]?.target;
    return target?.key===this.game.key && this.game.slots.slice(1).includes(target.id) ? target.id : null;
  }

  padCard(id) {
    if (!id || this.game.slots.indexOf(id)<1) return null;
    return this.all('PADS').find(card=>this.padFor(card.id)===id) ?? null;
  }
  get pad() { return this.padFor(this.current('PADS')?.id); }

  enqueue(event,action) {
    if (event.depth<3 && !this.queue.some(job=>job.event.id===event.id)) this.queue.push({event,action});
  }
  flush() {
    for (let n=0;n<128 && this.queue.length;n++) {
      const {event,action}=this.queue.shift();
      action(event);
    }
  }

  spawn(card) {
    if (!card || card.category!=='COINS' || this.findSpecial(card.id)) return false;
    const slot=card.slot ?? 0;
    if (this.specials.length>=slotCount(this.collection,'COINS') || this.specials.some(c=>(c.cardSlot ?? 0)===slot)) return false;
    const coin=this.game.physics.spawn(this.game.minimum,'special');
    coin.cardId=card.id;
    coin.cardSlot=slot;
    coin.cardLevel=card.level;
    coin.hits=0;
    this.emit('specialCoinSpawned',card,{coin});
    return true;
  }

  freeCoin(card,tier,parent) {
    const coin=this.game.generateCoin(card.id,tier);
    if (!coin) return false;
    if (card.id==='C02') this.countActivation(card.id);
    this.emit('freeCoinGenerated',card,{coin,tier},parent);
    return true;
  }

  promote(card,all,parent) {
    const normal=this.game.coins.filter(c=>c.type==='normal' && (all || c.state!=='merging'));
    const eligible=all ? normal : normal.filter(c=>c.tier<this.game.highest).sort((a,b)=>a.tier-b.tier).slice(0,1);
    if (!eligible.length) return false;
    this.game.promoteCoins(eligible);
    this.state.promotions+=eligible.length;
    if (card.id==='C04') this.countActivation(card.id);
    this.emit('coinTierPromoted',card,{count:eligible.length,highest:this.game.highest},parent);
    return true;
  }

  hit(coin,id,pad=this.padCard(id)) {
    const s=this.state, game=this.game;
    const special=coin.type==='special';
    const card=special ? cards[coin.cardId] : null;
    const values=card?.effect(coin.cardLevel);
    if (special && coin.hits>=values.hits) return {base:zero,bonus:zero,padExtra:zero};
    const v=game.modifiers;
    const base=special ? game.value(game.minimum).mul(values.bonus).mul(v.bounce).mul(v.global).mul(v.pad).mul(v.event) : game.reward(coin.tier);
    let reward=base;
    if (pad) {
      const effect=pad.values;
      if (pad.id==='P01') reward=amount(base,effect.percent);
      if (pad.id==='P02' && this.random()<effect.chance) reward=base.mul(effect.bonus);
      if (reward.cmp(base)>0) this.emit('specialPadAbilityTriggered',pad,{slot:id});
      if (pad.id==='P03' && this.runtime(pad.id).charge<effect.cap) {
        this.chargeRecycler(pad,1);
        this.emit('specialPadAbilityTriggered',pad,{slot:id,charge:this.runtime(pad.id).charge});
      }
      if (pad.id==='P04' && !special) {
        const state=this.runtime(pad.id);
        state.charge=Math.min(effect.hits,state.charge+1);
        this.tryForge(pad);
      }
    }
    if (special) {
      coin.hits++;
      if (card.id==='C01') this.countActivation(card.id);
      if (card.id==='C03' && coin.hits%values.interval===0) {
        const event=this.emit('specialCoinAbilityTriggered',card);
        this.enqueue(event,origin=>this.promote(card,false,origin));
      }
      if (coin.hits>=values.hits) {
        const event=this.emit('specialCoinExpired',card,{coin});
        this.enqueue(event,origin=>{
          game.physics.coins=game.coins.filter(item=>item!==coin);
          const state=this.runtime(card.id);
          const active=this.all('COINS').find(item=>item.slot===coin.cardSlot);
          const gate=this.state.gates.COINS;
          const wait=this.coinWait({...card,values});
          state.due=Math.max(state.due,this.time+wait);
          const slot=coin.cardSlot ?? 0;
          gate[slot]=Math.max(gate[slot],this.time+(active ? this.coinWait(active) : wait));
          if (card.id==='C02') {
            if (!state.pending && !this.freeCoin(card,game.minimum+1,origin)) state.pending=true;
          }
          if (card.id==='C04') this.promote(card,true,origin);
        });
      }
    }
    const padExtra=reward.cmp(base)===0 ? zero : reward.sub(base);
    const bonus=special ? reward : padExtra;
    if (!this.game.offlineContext) {
      s.income=Decimal.from(s.income).add(bonus).toString();
      if (special) this.noteIncome(card.id,base);
      if (pad && reward.cmp(base)>0) this.noteIncome(pad.id,reward.sub(base));
    }
    return {base:reward,bonus,padExtra};
  }

  noteIncome(id,amount) {
    const totals=this.state.incomeByCard;
    totals[id]=Decimal.from(totals[id] ?? 0).add(amount).toString();
  }

  chargeRecycler(card,units) {
    const state=this.runtime(card.id);
    state.charge=Math.min(card.values.cap,state.charge+units*card.values.basis);
  }

  modeledPad(card,coin,units,random=Math.random) {
    if (!units) return zero;
    this.game.mission('specialPadHit',units);
    const {values}=card;
    const base=this.game.reward(coin.tier);
    let extra=zero, activations=0;
    if (card.id==='P01') {
      extra=amount(base,values.percent-100).mul(units);
      activations=units;
    }
    if (card.id==='P02') {
      let remaining=units;
      while ((remaining-=1+Math.floor(Math.log1p(-random())/Math.log1p(-values.chance)))>=0) activations++;
      extra=base.mul(values.bonus-1).mul(activations);
    }
    if (card.id==='P03') {
      activations=Math.min(units,Math.ceil((values.cap-this.runtime(card.id).charge)/values.basis));
      if (activations) this.chargeRecycler(card,activations);
    }
    if (activations) this.emit('specialPadAbilityTriggered',card,{slot:this.padFor(card.id),modeled:true,activations});
    if (card.id==='P04') {
      const state=this.runtime(card.id);
      state.charge=Math.min(values.hits,state.charge+units);
      this.tryForge(card);
    }
    return extra;
  }

  tryForge(card) {
    const state=this.runtime(card.id);
    if (state.charge<card.values.hits || this.time<state.due || !this.game.coins.some(c=>
      c.type==='normal' && c.state!=='merging' && c.tier<this.game.highest)) return false;
    state.charge=0;
    state.due=this.time+card.values.wait;
    const event=this.emit('specialPadAbilityTriggered',card,{slot:this.padFor(card.id)});
    this.enqueue(event,origin=>this.promote(card,false,origin));
    return true;
  }

  mergeFinished(merge) {
    if (!merge.paid) return;
    const echo=this.all('MACHINES').find(card=>card.id==='M01');
    if (!echo) return;
    const state=this.runtime(echo.id);
    if (!state.pending && ++state.charge>=echo.values.hits) {
      state.charge=0;
      state.pending=true;
    }
  }
  paidMerge() { if (this.discount()) this.runtime('P03').charge=0; }
  discount() { return this.all('PADS').some(card=>card.id==='P03') ? this.runtime('P03').charge : 0; }

  tick() {
    const seed=this.state.byCard.C02;
    if ((!this.game.offlineContext || this.game.offlineContext.coin) && seed?.pending &&
      this.game.normalCount<this.game.config.coinLimit) {
      seed.pending=false;
      this.freeCoin(cards.C02,this.game.minimum+1);
    }
    for (const coin of this.all('COINS')) if (this.time>=this.readyAt(coin)) this.spawn(coin);
    for (const pad of this.all('PADS')) if (pad.id==='P04' && this.padFor(pad.id)) this.tryForge(pad);
    for (const machine of this.all('MACHINES')) {
      if (this.time<this.readyAt(machine) || !this.actMachine(machine)) continue;
      const next=this.time+(machine.values.wait ?? 0);
      this.runtime(machine.id).due=next;
      this.state.gates.MACHINES[machine.slot]=next;
    }
    this.flush();
  }

  actMachine(machine) {
    const state=this.runtime(machine.id);
    if ((machine.id==='M01' && state.pending || machine.id==='M02') && this.game.normalCount<this.game.config.coinLimit) {
      const origin=this.emit('machineAbilityTriggered',machine);
      if (machine.id==='M01') state.pending=false;
      return this.freeCoin(machine,this.game.minimum,origin);
    }
    if (machine.id==='M03' && this.game.startMerge({free:true,source:machine.id})) {
      const origin=this.emit('machineAbilityTriggered',machine);
      this.emit('freeMergePerformed',machine,{},origin);
      return true;
    }
    return false;
  }

  purchaseSize(roll=false) {
    const m=this.all('MACHINES').find(card=>card.id==='M04');
    const twin=m?.id==='M04' && (!this.game.testing || this.game.debugCards);
    const extra=twin && (roll ? this.random()<m.values.chance : false);
    return Math.min(this.game.config.coinLimit-this.game.normalCount,twin ? m.values.count+Number(extra) : 1);
  }
}
