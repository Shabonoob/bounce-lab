import { newOffline, sampleOnline, recordOfflineMission } from './offline.js';
import { startingChamber, syncChambers } from './milestones.js';
import { trackMission } from './missions.js';
import { CardEngine } from './cards.js';
import { RunEconomy, highestPair } from './economy.js';
import { zero } from './money.js';
import { cabinets, economy } from './config.js';
import { runAutomation } from './automation.js';
import { newAccount } from './account.js';
import { Physics } from './physics.js';

const mergeTime = 0.49;
const clamp = value => Math.max(0,Math.min(1,value));

export class Game extends RunEconomy {
  constructor(key = startingChamber, emit = () => {}, random = Math.random, modifiers = {}) {
    super(economy,modifiers,emit);
    this.permanent = newAccount();
    if (key!==startingChamber) this.permanent.chambers.push(key);
    this.emit = emit;
    this.testing = false;
    this.resetRecords = [];
    this.resetBoard(key,random);
  }

  mission(event,count=1) {
    if (this.offlineContext) { recordOfflineMission(this,event,count);return; }
    if (!this.testing && !this.debugCards && !this.debugSkills) trackMission(this.permanent,event,count);
  }

  setContainment(enabled) {
    this.fieldEnabled=enabled;
    this.physics.containment=!!this.modifiers.containment && enabled;
  }

  resetBoard(key,random = this.physics?.random) {
    this.runId = crypto.randomUUID();
    this.initialCash = this.cash;
    this.offline=newOffline();
    this.offlineGross=zero;
    this.freePad = Boolean(this.modifiers.freePad);
    this.autoAt = this.modifiers.overdrive ? 0.5 : 2;
    this.autoSpent = zero;
    this.chainActive = false;
    const params = this.physics?.params;
    this.merge = null;
    this.coinCounts = [];
    this.minimumChanges = [];
    this.padSets = Object.fromEntries(Object.entries(cabinets).map(([id,cabinet]) => [id,[cabinet.slots[0].id]]));
    this.key = key;
    this.resetMetrics();
    this.cardEngine = new CardEngine(this);
    this.physics = new Physics(cabinets[key],event => this.onPhysics(event),random);
    this.setContainment(this.fieldEnabled ?? true);
    if (params) this.physics.params = params;
    const tier = this.modifiers.startingTier;
    this.highest = tier;
    this.minimum = Math.max(1,tier-economy.tierWindow);
    this.firstTierAt[tier] = 0;
    for (let i=0;i<this.modifiers.startingCoins;i++) this.spawnFreeCoin('start',tier);
    this.permanent.highest = Math.max(tier,this.permanent.highest);
    this.permanent.best[key] = Math.max(tier,this.permanent.best[key] ?? 1);
    this.noteCoinCount();
    this.startCardTimers();
  }

  startCardTimers() { this.cardEngine.startTimers(); }

  resetRun() {
    if (!this.testing) return false;
    const summary = {kind:'runReset',time:this.elapsed,highest:this.highest,lifetime:this.lifetime};
    this.resetRecords.push(summary);
    this.resetEconomy();
    this.resetBoard(this.key);
    this.emit(summary);
    return true;
  }

  spawnFreeCoin(source,tier=this.minimum) {
    this.physics.spawn(tier);
    this.permanent.endgame.generated++;
    this.record('freeCoin',{source,tier,count:this.coins.length});
  }

  generateCoin(source,tier=this.minimum) {
    if (this.normalCount>=economy.coinLimit) return null;
    const coin=this.physics.spawn(tier);
    this.permanent.endgame.generated++;
    this.reachTier(tier);
    this.record('freeCoin',{source,tier,count:this.normalCount});
    return coin;
  }

  promoteCoins(coins) {
    for (const coin of coins) coin.tier++;
    this.reachTier(Math.max(this.highest,...coins.map(c=>c.tier)));
  }

  resetMetrics() {
    this.metrics = { pad:0, fan:0, pair:0, unstick:0, reinsert:0, right:0, left:0, slots:{}, income:zero, coinTime:0 };
    this.samples = [];
  }

  get coins() { return this.physics.coins; }
  get normalCount() { return this.coins.reduce((n,coin)=>n+Number(coin.type==='normal'),0); }
  get slots() { return this.padSets[this.key]; }
  get padPrice() { return this.padCost(this.slots.length-1,this.cabinet.padPrices); }
  get cabinet() { return cabinets[this.key]; }
  get canAddCoin() { return this.normalCount < economy.coinLimit && this.canBuy(this.coinPrice,this.testing); }
  get canAddPad() { return this.availablePads().length > 0 && this.canBuy(this.padPrice,this.testing || this.freePad); }

  switchCabinet(key) {
    if (!this.testing || !Object.hasOwn(cabinets,key) || key === this.key) return false;
    this.finishMerge();
    this.key = key;
    this.resetMetrics();
    this.physics.setCabinet(cabinets[key]);
    this.physics.setPads(this.slots);
    return true;
  }

  onPhysics(event) {
    const m = this.metrics;
    if (event.kind in m) m[event.kind]++;
    if (event.kind === 'pad') {
      const engine=this.cardEngine;
      if (event.coin.type==='normal' && this.modifiers.offlineIncome && !this.testing) {
        this.offlineGross=this.offlineGross.add(this.reward(event.coin.tier));
      }
      const specialPad=engine.padCard(event.id);
      const cardHit=event.coin.type==='special' || specialPad;
      const amount = cardHit ? this.earn(event.coin.type==='special' ? this.minimum : event.coin.tier,1,engine.hit(event.coin,event.id,specialPad).base) :
        this.earn(event.coin.tier);
      m.slots[event.id] = (m.slots[event.id] || 0)+1;
      m.income = m.income.add(amount);
      this.permanent.totalCash = this.permanent.totalCash.add(amount);
      this.permanent.padHits++;
      this.mission('pad');
      if (specialPad) this.mission('specialPadHit');
      event.amount = amount;
    }
    if (event.kind === 'fan' && this.key === 'heart') m[event.vx >= 0 ? 'right' : 'left']++;
    this.emit(event);
    if (event.kind === 'pad') this.emit({kind:'cashEarned',amount:event.amount,tier:event.coin.tier,pad:event.id});
  }

  buyCoin(source=this.testing ? 'debug' : 'paid') {
    if (!this.canAddCoin) return false;
    let generated=0;
    const bought = this.purchaseCoin(this.testing,tier=>{
      const size=this.cardEngine.purchaseSize(true);
      generated=size;
      this.permanent.endgame.generated+=size;
      for (let i=0;i<size;i++) this.physics.spawn(tier);
      if (size>1) this.cardEngine.emit('machineAbilityTriggered',this.cardEngine.all('MACHINES').find(card=>card.id==='M04'),{count:size,operation:source});
    },source);
    if (bought && !this.testing) {
      this.permanent.purchases++;
      this.mission('paidBuy');
      this.mission('generated',generated);
    }
    return bought;
  }

  buyCoins(count) {
    let purchased = 0;
    while (purchased<count && this.buyCoin()) purchased++;
    return purchased;
  }

  availablePads() {
    const remaining = this.cabinet.slots.filter(slot => !this.slots.includes(slot.id));
    const walls = remaining.filter(slot => slot.mount.obstacle === undefined);
    return walls.length ? walls : remaining;
  }

  buyPad(id) {
    if (!this.canAddPad || !this.availablePads().some(slot => slot.id === id)) return false;
    const price = this.padPrice;
    const free = this.testing || this.freePad;
    if (!this.spend(price,free)) return false;
    this.freePad = false;
    this.slots.push(id);
    this.physics.setPads(this.slots);
    this.record('padPurchase',{cabinet:this.key,id,price:free ? zero : price});
    return true;
  }

  findPair() { return this.merge ? null : highestPair(this.coins); }

  startMerge({free=this.testing,source=free ? 'debug' : 'paid'}={}) {
    const pair = this.findPair();
    if (!pair) return false;
    const price = this.payMerge(pair[0].tier,free);
    if (price === null) return false;
    if (!free) this.cardEngine.paidMerge();
    this.permanent.merges++;
    const origin = pair.map(coin => ({
      coin, x:coin.x, y:coin.y, vx:Math.max(-130,Math.min(130,coin.vx)), vy:Math.max(-130,Math.min(130,coin.vy))
    }));
    // Interpolate toward a clear region shared by the three cabinet shapes.
    const x = 200+Math.max(-45,Math.min(45,((pair[0].x+pair[1].x)/2-200)*0.75));
    const y = this.key === 'hourglass' ? 236 : 221;
    this.merge = { origin, x, y, age:0, progress:0, paid:!free, source };
    for (const coin of pair) coin.state = 'merging';
    this.record('mergePurchase',{tier:pair[0].tier,price,source});
    this.emit({kind:'mergeStart',x,y});
    return true;
  }

  finishMerge() {
    if (!this.merge) return;
    const completed=this.merge;
    const {origin,x,y} = completed;
    const [{coin:a},{coin:b}] = origin;
    const tier = a.tier+1;
    this.merge = null;
    this.physics.coins = this.coins.filter(coin => coin !== a && coin !== b);
    const result = this.physics.spawn(tier,a.type,{x,y,entered:true,vx:(a.vx+b.vx)*0.17,vy:-322});
    this.reachTier(tier);
    this.cardEngine.mergeFinished(completed);
    if (completed.paid || completed.source==='M03') this.mission('mergeAll');
    if (completed.paid) this.mission('paidMerge');
    this.noteCoinCount();
    this.record('mergeCompleted',{tier,count:this.coins.length,source:completed.source});
    this.emit({kind:'mergeFinish',coin:result,x,y,source:completed.source});
  }

  reachTier(tier) {
    if (tier<=this.highest) return;
    const previous = this.minimum;
    const before = this.rates().long.income;
    this.completeMerge(tier,this.coins);
    if (tier>=18) this.mission('runTier');
    if (tier>this.permanent.highest) this.mission('recordTier');
    this.permanent.highest = Math.max(this.permanent.highest,tier);
    this.permanent.best[this.key] = Math.max(this.permanent.best[this.key] ?? 1,tier);
    if (!this.testing && !this.debugCards && !this.debugSkills) syncChambers(this.permanent);
    if (this.minimum > previous) {
      this.minimumChanges.push({time:this.elapsed,previous,minimum:this.minimum,before,lifetime:this.lifetime,after:null});
    }
  }

  noteCoinCount() {
    const count = this.coins.length;
    if (this.coinCounts.at(-1)?.count !== count) this.coinCounts.push({time:this.offlineContext?.onlineElapsed ?? this.elapsed,count});
    if (this.coinCounts.length>5000) this.coinCounts.splice(0,1000);
  }

  step(dt) {
    const priorSecond=Math.floor(this.elapsed);
    this.elapsed += dt;
    if (Math.floor(this.elapsed)>priorSecond) this.mission('active',Math.floor(this.elapsed)-priorSecond);
    this.permanent.seconds += dt;
    this.physics.step(dt);
    if (this.modifiers.offlineIncome) sampleOnline(this,priorSecond);
    const wasMerging = Boolean(this.merge);
    if (this.merge) {
      const merge = this.merge;
      merge.age += dt;
      merge.progress = clamp(merge.age/mergeTime);
      const t = merge.progress, ease = t*t*(3-2*t);
      for (const {coin,x,y,vx,vy} of merge.origin) {
        const lead = 0.23*t*(1-t);
        coin.x = x+(merge.x-x)*ease+vx*lead;
        coin.y = y+(merge.y-y)*ease+vy*lead;
      }
      if (t >= 1) this.finishMerge();
    }
    if (wasMerging && !this.merge && this.chainActive && !this.startMerge()) this.chainActive = false;
    this.cardEngine.tick();
    runAutomation(this);
    this.noteCoinCount();
    for (let i=this.minimumChanges.length-1;i>=0;i--) {
      const entry = this.minimumChanges[i];
      if (entry.after !== null) break;
      if (this.elapsed-entry.time>=10) entry.after = this.lifetime.sub(entry.lifetime).div(this.elapsed-entry.time);
    }
    this.metrics.coinTime += this.coins.filter(coin => coin.state === 'active' && coin.entered).length*dt;
    const time = this.physics.time;
    if (!this.samples.length || time-this.samples.at(-1).time >= 0.24) {
      this.samples.push({...this.metrics,slots:{...this.metrics.slots},count:this.coins.length,time});
      while (this.samples.length > 2 && this.samples[1].time <= time-60) this.samples.shift();
    }
  }

  rates() {
    const time = this.physics.time;
    const first = this.samples[0] ?? this.metrics;
    const sampleAt = seconds => this.samples.findLast(sample=>sample.time<=time-seconds) ?? first;
    const measure = sample => {
      const seconds = this.physics.time-(sample.time ?? this.physics.time);
      const coinSeconds = this.metrics.coinTime-sample.coinTime;
      const result = {income:seconds>0 ? this.metrics.income.sub(sample.income).div(seconds) : zero};
      for (const key of ['pad','fan','pair','unstick','reinsert']) {
        result[key] = seconds > 0 ? (this.metrics[key]-sample[key])/seconds : 0;
      }
      result.perCoin = coinSeconds > 0 ? (this.metrics.pad-sample.pad)/coinSeconds : 0;
      result.slots = Object.fromEntries(this.slots.map(id => [id,seconds > 0 ?
        ((this.metrics.slots[id] ?? 0)-(sample.slots[id] ?? 0))/seconds : 0]));
      return result;
    };
    return { short:measure(sampleAt(1)), long:measure(sampleAt(10)), minute:measure(sampleAt(60)) };
  }
  telemetry() {
    const rates = this.rates();
    const pair = this.findPair();
    const eta = price => {
      if (!price) return null;
      if (this.cash.cmp(price)>=0) return zero;
      return rates.long.income.cmp(0)>0 ? price.sub(this.cash).div(rates.long.income) : null;
    };
    return {
      elapsed:this.elapsed,cash:this.cash,lifetime:this.lifetime,highest:this.highest,minimum:this.minimum,
      purchases:this.purchases,merges:this.merges,addInBand:this.addInBand,paidMergesInBand:this.paidMergesInBand,
      pads:this.padSets,permanent:this.permanent,firstTierAt:this.firstTierAt,rates,
      revenueByTier:Object.fromEntries(Object.entries(this.revenueByTier).map(([tier,amount])=>[
        tier,{amount,share:this.lifetime.cmp(0)>0 ? amount.div(this.lifetime) : zero}
      ])),
      estimatedSeconds:{
        add:this.normalCount<economy.coinLimit ? eta(this.coinPrice) : null,
        merge:pair ? eta(this.mergePrice(pair[0].tier)) : null,
        pad:this.availablePads().length ? eta(this.padPrice) : null
      },
      cardAbilities:this.cardEngine.state,
      ascensionEstimate:this.ascensionEstimate(),events:this.history,
      coinCounts:this.coinCounts,minimumChanges:this.minimumChanges,resetRecords:this.resetRecords
    };
  }
}
