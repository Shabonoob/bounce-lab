import { economy } from './config.js';
import { Decimal, zero } from './money.js';

export const unitModifiers = Object.freeze({
  startingCoins:1, startingTier:1, global:1, mastery:1, manufacturing:1, pointFactor:1, automation:false, coin:1, bounce:1, pad:1, event:1, addDiscount:0, mergeDiscount:0, padDiscount:0, startingCash:0
});
const decimal = Decimal.from;
const tierValues = new Map();

export class RunEconomy {
  constructor(config = economy, modifiers = {}, publish = () => {}) {
    this.config = config;
    this.modifiers = {...unitModifiers,...modifiers};
    this.publish = publish;
    this.permanent = {skillPoints:0, gems:0};
    this.resetEconomy();
  }

  resetEconomy() {
    this.cash = decimal(this.config.startingCash).add(this.modifiers.startingCash);
    this.lifetime = zero;
    this.elapsed = 0;
    this.highest = this.minimum = 1;
    this.purchases = this.merges = this.addInBand = this.paidMergesInBand = 0;
    this.firstTierAt = {1:0};
    this.history = [];
    this.revenueByTier = {};
  }

  value(tier) {
    const key = this.config.coinValueFactor+':'+tier;
    if (!tierValues.has(key)) {
      if (tierValues.size>=512) tierValues.delete(tierValues.keys().next().value);
      tierValues.set(key,decimal(this.config.coinValueFactor).pow(tier-1));
    }
    return tierValues.get(key);
  }

  difficulty() {
    if (this.difficultyTier !== this.highest) {
      this.difficultyTier = this.highest;
      this.difficultyValue = decimal(this.config.difficultyFactor).pow(Math.max(0,this.highest-this.config.difficultyStart));
    }
    return this.difficultyValue;
  }

  discounted(base, key) {
    const min = decimal(this.config.minimumPrice);
    const requested = decimal(this.modifiers[key]);
    const discount = requested.cmp(0)<0 ? zero :
      requested.cmp(this.config.maximumDiscount)>0 ? decimal(this.config.maximumDiscount) : requested;
    let multiplier = decimal(1).sub(discount);
    if (key!=='padDiscount') multiplier = multiplier.mul(this.modifiers.manufacturing);
    if (key==='mergeDiscount') multiplier = multiplier.mul(decimal(1).sub(decimal(this.cardEngine?.discount() ?? 0).div(10000)));
    const floor = decimal(1).sub(this.config.maximumDiscount);
    if (multiplier.cmp(floor)<0) multiplier = floor;
    const price = base.ceil().mul(multiplier).ceil();
    return price.cmp(min)<0 ? min : price;
  }

  price(tier, factor, growth, count, discount, premium = 1) {
    const base = this.value(tier).mul(this.config.referenceHits).mul(factor)
      .mul(this.difficulty()).mul(decimal(growth).mul(count).add(1)).mul(premium);
    return this.discounted(base,discount);
  }

  productionFactor(opening, mature = opening) {
    const progress = Math.min(28,Math.max(0,this.highest-22));
    return decimal(opening).sub(decimal(opening-mature).mul(progress).div(28));
  }

  get coinPrice() {
    if (this.minimum === 1 && this.purchases < this.config.openingPrices.length) {
      return this.discounted(decimal(this.config.openingPrices[this.purchases]),'addDiscount');
    }
    const count = Math.max(this.addInBand, Math.floor(Math.min(this.purchases,400)/12));
    const extra = Math.max(0,(this.normalCount ?? 1)-4);
    const maturity = Math.max(0,this.highest-12) + Math.min(8,this.permanent.ascensions ?? 0)*3;
    const early = Math.max(0,28-maturity)/28;
    const premium = decimal((1 + early * (extra/3)**3).toFixed(6));
    const factor = this.productionFactor(this.config.addFactor,this.config.matureAddFactor);
    return this.price(this.minimum,factor,this.config.addGrowth,count,'addDiscount',premium);
  }

  mergePrice(tier) {
    const factor = this.productionFactor(this.config.mergeFactor,this.config.matureMergeFactor);
    return this.price(tier,factor,this.config.mergeGrowth,this.paidMergesInBand,'mergeDiscount');
  }

  padCost(count, table = this.config.padPrices) {
    return count < table.length ? this.discounted(decimal(table[count]),'padDiscount') : null;
  }

  canBuy(price, free = false) {
    return price !== null && (free || this.cash.cmp(price)>=0);
  }

  spend(price, free) {
    if (!this.canBuy(price,free)) return false;
    if (!free) this.cash = this.cash.sub(price);
    return true;
  }

  record(kind, details = {}) {
    const onlineElapsed=this.offlineContext?.onlineElapsed;
    const entry = {kind,time:onlineElapsed ?? this.elapsed,...details};
    if (onlineElapsed!==undefined) entry.offlineSeconds=this.elapsed-onlineElapsed;
    this.history.push(entry);
    const batchLimit=onlineElapsed===undefined ? 5000 : 6000;
    if (this.history.length>batchLimit) this.history.splice(0,1000);
    this.publish(entry);
  }

  purchaseCoin(free, spawn, source=free ? 'debug' : 'paid') {
    const price = this.coinPrice;
    if (!this.spend(price,free)) return false;
    if (!free) {
      this.purchases++;
      this.addInBand++;
    }
    spawn(this.minimum);
    this.record(free ? 'freeCoin' : 'coinPurchase',{tier:this.minimum,price:free ? zero : price,source});
    return true;
  }

  payMerge(tier, free) {
    const price = this.mergePrice(tier);
    if (!this.spend(price,free)) return null;
    this.merges++;
    if (!free) this.paidMergesInBand++;
    return free ? zero : price;
  }

  completeMerge(tier, coins) {
    if (tier <= this.highest) return;
    this.highest = tier;
    this.firstTierAt[tier] ??= this.elapsed;
    const next = Math.max(1,tier-this.config.tierWindow);
    const previous = this.minimum;
    if (next > previous) {
      this.minimum = next;
      for (const coin of coins) if (coin.type === 'normal') coin.tier = Math.max(next,coin.tier);
      this.addInBand = this.paidMergesInBand = 0;
    }
    this.record('tierReached',{tier});
    if (next > previous) this.record('minimum',{tier:next,previous});
  }

  reward(tier) {
    const {coin,bounce,pad,event} = this.modifiers;
    return this.value(tier).mul(coin).mul(bounce).mul(this.modifiers.global).mul(this.modifiers.mastery).mul(pad).mul(event);
  }

  earn(tier, hits = 1, amount = this.reward(tier).mul(hits)) {
    this.cash = this.cash.add(amount);
    this.lifetime = this.lifetime.add(amount);
    this.revenueByTier[tier] = (this.revenueByTier[tier] ?? zero).add(amount);
    return amount;
  }

  rewardStage() {
    const {cash,step,tier,points} = this.config.ascension;
    const base = decimal(cash);
    if (this.highest<tier || this.lifetime.cmp(base)<0) return {points:0,next:base};
    const factor = decimal(step);
    let extra = Math.max(0,Math.floor((this.lifetime.log10()-base.log10())/factor.log10()));
    let threshold = base.mul(factor.pow(extra));
    while (extra>0 && this.lifetime.cmp(threshold)<0) threshold = base.mul(factor.pow(--extra));
    let next = threshold.mul(factor);
    while (this.lifetime.cmp(next)>=0) {
      extra++;
      next = next.mul(factor);
    }
    const reward = decimal(points+extra).mul(this.modifiers.pointFactor).div(1,0);
    return {points:Number(reward.toString()),next};
  }

  ascensionEstimate() { return this.rewardStage().points; }
  nextBoundary() { return this.rewardStage().next; }
}

export function highestPair(coins) {
  const first = new Map();
  let pair = null;
  for (const coin of coins) {
    if (coin.type !== 'normal' || coin.state !== 'active') continue;
    const other = first.get(coin.tier);
    if (!other) first.set(coin.tier,coin);
    else if (!pair || pair[0].tier < coin.tier) pair = [other,coin];
  }
  return pair;
}
