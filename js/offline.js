import { Decimal, zero } from './money.js';
import { estimateHits } from './hit-model.js';
import { runAutomation, intervals } from './automation.js';
import { offlineOptions } from './transcendence.js';
import { rotateMissions, trackMission } from './missions.js';

const d=Decimal.from;
const SECOND=1000;
export const minimumAbsence=60;
export const newOffline=(now=Date.now())=>({activeAt:now,through:now,last:null,sample:[],sampleKey:null});
const choices=new Set(['paidBuy','generated','mergeAll','paidMerge','freeCoin','freeMerge','runTier','recordTier',
  'specialUse','specialCoinAbility','specialPadAbility','specialPadHit','machine','specialAbility']);
export function touchOnline(game,now=Date.now()) {
  if (!game.testing) game.offline.activeAt=Math.max(game.offline.activeAt,now);
}
function cohort(game) {
  const counts=new Map();
  for (const coin of game.coins) if (coin.type==='normal') counts.set(coin.tier,(counts.get(coin.tier) ?? 0)+1);
  return counts;
}
function signature(game,counts=cohort(game)) {
  return JSON.stringify([5,game.physics.containment,game.key,game.slots,Array.from(counts).sort((a,b)=>a[0]-b[0]),game.reward(1).toString()]);
}
export function sampleOnline(game,previousSecond) {
  if (game.testing || game.debugCards || game.debugSkills || Math.floor(game.elapsed)<=previousSecond) return;
  const state=game.offline, key=signature(game);
  if (state.sampleKey!==key) {
    state.sampleKey=key;
    state.sample=[];
    game.offlineGross=zero;
    return;
  }
  state.sample.push(game.offlineGross.toString());
  if (state.sample.length>60) state.sample.shift();
  game.offlineGross=zero;
}
function modeledRate(counts,perCoin,game) {
  return Array.from(counts).reduce((sum,[tier,n])=>sum.add(game.reward(tier).mul(n)),zero)
    .mul(perCoin);
}
export function incomeBaseline(game) {
  const counts=cohort(game);
  const predicted=modeledRate(counts,estimateHits(game.key,game.slots,game.normalCount,game.cardEngine.specials.length,game.physics.containment).perCoin,game);
  const state=game.offline;
  if (state.sampleKey!==signature(game,counts) || state.sample.length<20) return predicted;
  return state.sample.reduce((sum,value)=>sum.add(value),zero).div(state.sample.length);
}
function deposit(game,amount) {
  game.cash=game.cash.add(amount);
  game.lifetime=game.lifetime.add(amount);
  game.permanent.totalCash=game.permanent.totalCash.add(amount);
}
function rng(seed) {
  let s=seed>>>0;
  return ()=>((s=(Math.imul(1664525,s)+1013904223)>>>0)/4294967296);
}

function project(game,opts,seconds,base,start,settings) {
  const factor=d(opts.efficiency).div(100);
  const deck=game.cardEngine;
  const offline={...opts,add:opts.add && settings.offlineAdd!==false && game.permanent.automation.add,
    merge:opts.merge && settings.offlineMerge!==false && game.permanent.automation.merge,
    date:start,tracked:0};
  const total={earned:zero,spent:zero,steps:0,events:0,missions:0};
  if (!(offline.add || offline.merge || opts.coin || opts.pad || opts.machine)) {
    total.earned=base.mul(seconds).mul(factor);
    deposit(game,total.earned);
    return total;
  }
  game.offlineContext=offline;
  const oldElapsed=game.elapsed, oldAuto=game.autoAt, previousMerge=game.merge;
  offline.onlineElapsed=oldElapsed;
  const tierBefore={...game.firstTierAt}, changesAt=game.minimumChanges.length;
  const initialized=new Map();
  const random=rng(Math.floor(start/SECOND)+game.highest);
  const originalRandom=deck.random;
  deck.random=random;
  let nextCredit=0, cardIncome=zero;
  const fractions=new Map();
  const starter=game.slots[0];
  const initial=cohort(game);
  const installed=game.slots;
  const hitModels=new Map();
  const pendingSources=game.normalCount;
  const advancing=new Set(['COINS','PADS','MACHINES'].flatMap(category=>deck.all(category).map(card=>card.id)));
  const advancingLanes=Object.fromEntries(['COINS','MACHINES'].map(category=>[
    category,new Set(deck.all(category).map(card=>card.slot))
  ]));
  if (opts.coin) for (const coin of deck.specials) {
    advancing.add(coin.cardId);
    advancingLanes.COINS.add(coin.cardSlot);
  }
  const startCounts=Object.values(deck.state.counts).reduce((x,y)=>x+y,0);
  // Keep the online merge in flight until an enabled whole-board operation changes its Tier.
  const makeAvailable=()=>{
    for (const coin of game.coins) if (coin.type==='normal' && coin.state!=='active' && coin.state!=='merging') {
      initialized.set(coin,coin.state);
      coin.state='active';
    }
  };
  let offset=0;
  const autoInterval=game.modifiers.overdrive ? intervals.overdrive : intervals.normal;
  try {
    if (previousMerge && (offline.merge || opts.machine)) game.finishMerge();
    while (offset<seconds) {
      const wait=['COINS','PADS','MACHINES'].flatMap(category=>deck.all(category).map(card=>deck.readyAt(card)))
        .map(at=>Math.ceil(at-oldElapsed-offset)).filter(left=>left>0);
      const span=Math.min(seconds-offset,offset<360 ? 3 : offset<3600 ? 10 : 30,...wait);
      offset+=span;
      total.steps++;
      game.elapsed=oldElapsed+offset;
      offline.date=start+offset*SECOND;
      makeAvailable();
      const populations=cohort(game);
      const count=game.normalCount;
      const specialCount = deck.specials.length;
      const modelKey = count + ':' + specialCount;
      if (!hitModels.has(modelKey)) hitModels.set(modelKey,estimateHits(game.key,installed,count,specialCount,game.physics.containment));
      const {perCoin,shares,specialPerCoin,specialShares}=hitModels.get(modelKey);
      const allHits=perCoin*span;
      const same=populations.size===initial.size && [...populations].every(([tier,n])=>initial.get(tier)===n);
      let gain=(same ? base : modeledRate(populations,perCoin,game)).mul(span);
      for (const pad of deck.all('PADS')) {
        const target=deck.padFor(pad.id);
        if (!target) continue;
        const share=shares.get(target) ?? 0;
        for (const [tier,n] of populations) {
          const expected=allHits*share*n;
          const units=Math.floor(expected+random());
          const extra=deck.modeledPad(pad,{tier},units,random);
          gain=gain.add(extra);
          if (extra.cmp(0)>0) {
            deck.noteIncome(pad.id,extra.mul(factor));
            cardIncome=cardIncome.add(extra.mul(factor));
          }
        }
      }
      if (opts.coin) for (const coin of deck.specials) {
        const credit=(fractions.get(coin.id) ?? 0)+specialPerCoin*span;
        const count=Math.floor(credit);
        fractions.set(coin.id,credit-count);
        for (let k=0;k<count;k++) {
          let roll=random(), target=starter;
          // No pad effect is applied when the PAD ability is still locked.
          if (opts.pad) for (const [pad,share] of specialShares) {
            if ((roll-=share)<0) {target=pad;break;}
          }
          const applied=deck.padCard(target);
          const result=deck.hit(coin,target,applied);
          if (applied) game.mission('specialPadHit');
          gain=gain.add(result.base);
          if (result.base.cmp(0)>0) {
            deck.noteIncome(coin.cardId,result.base.sub(result.padExtra).mul(factor));
            if (applied && result.padExtra.cmp(0)>0) deck.noteIncome(applied.id,result.padExtra.mul(factor));
            cardIncome=cardIncome.add(result.base.mul(factor));
          }
          deck.flush();
          if (!deck.findSpecial(coin.cardId)) {fractions.delete(coin.id);break;}
        }
      }
      gain=gain.mul(factor);
      deposit(game,gain);
      total.earned=total.earned.add(gain);
      deck.tick();
      if (game.merge && game.merge!==previousMerge) game.finishMerge();
      if (offline.add || offline.merge) {
        const opportunities=Math.floor((span+nextCredit)/autoInterval);
        nextCredit=(span+nextCredit)%autoInterval;
        for (let i=0;i<opportunities;i++) {
          makeAvailable();
          const previous=game.cash;
          game.autoAt=0;
          const actions=runAutomation(game,offline);
          if (!actions) break;
          total.spent=total.spent.add(previous.sub(game.cash));
          if (game.merge && game.merge!==previousMerge) game.finishMerge();
        }
      }
    }
    deck.state.income=d(deck.state.income).add(cardIncome).toString();
    total.events=Object.values(deck.state.counts).reduce((x,y)=>x+y,0)-startCounts;
    total.missions=offline.tracked;
    total.netCoins=game.normalCount-pendingSources;
  } finally {
    for (const coin of game.coins) if (initialized.has(coin) && coin.state==='active') coin.state=initialized.get(coin);
    for (const id of advancing) {
      const state=deck.runtime(id);
      state.due=Math.max(oldElapsed,state.due-seconds);
    }
    for (const [category,slots] of Object.entries(advancingLanes)) {
      for (const slot of slots) {
        const gates=deck.state.gates[category];
        gates[slot]=Math.max(oldElapsed,gates[slot]-seconds);
      }
    }
    for (const key of Object.keys(game.firstTierAt)) if (!Object.hasOwn(tierBefore,key)) game.firstTierAt[key]=oldElapsed;
    for (const entry of game.minimumChanges.slice(changesAt)) entry.time=oldElapsed;
    if (game.history.length>5000) game.history.splice(0,game.history.length-5000);
    game.autoAt=oldAuto;
    game.elapsed=oldElapsed;
    deck.random=originalRandom;
    delete game.offlineContext;
  }
  return total;
}
export function recordOfflineMission(game,key,count) {
  const ctx=game.offlineContext;
  if (ctx.missions && choices.has(key)) {
    trackMission(game.permanent,key,count,ctx.date);
    ctx.tracked+=count;
  }
}

// The caller must save this complete result and the checkpoint in one transaction.
export function recoverOffline(game,settings,now=Date.now(),override=null) {
  const state=game.offline;
  const since=Math.max(state.activeAt,state.through);
  const elapsed=Math.max(0,Math.floor((now-since)/SECOND));
  if (elapsed<minimumAbsence) return null;
  const opts=override ?? offlineOptions(game.modifiers);
  state.activeAt=state.through=Math.max(since,now);
  if (!opts.efficiency) return null;
  const seconds=Math.min(elapsed,opts.hours*3600);
  const before={coins:game.permanent.endgame.generated,purchases:game.purchases,merges:game.merges,tier:game.highest};
  const baseline=incomeBaseline(game);
  const total=project(game,opts,seconds,baseline,since,settings);
  rotateMissions(game.permanent,now);
  if (before.coins!==game.permanent.endgame.generated || before.tier!==game.highest || before.merges!==game.merges) {
    state.sample=[];state.sampleKey=null;
  }
  state.last={id:game.runId+':'+since+':'+now,start:since,end:now,elapsed,seconds,efficiency:opts.efficiency,
    baseline:baseline.toString(),earned:total.earned.toString(),spent:total.spent.toString(),steps:total.steps,
    production:opts.add || opts.merge || opts.machine || opts.coin,cards:opts.coin || opts.pad || opts.machine,
    missionTracking:opts.missions,generated:game.permanent.endgame.generated-before.coins,purchases:game.purchases-before.purchases,
    merges:game.merges-before.merges,tier:game.highest,events:total.events,missions:total.missions,seen:false};
  return state.last;
}
