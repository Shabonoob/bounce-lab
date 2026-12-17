import { Decimal, zero } from './money.js';

export const intervals = {normal:2,overdrive:0.5};

export function investment(game,tier) {
  const next = Math.max(game.minimum,tier+1-game.config.tierWindow);
  return game.coins.reduce((gain,coin)=>gain.add(
    coin.type==='normal' && coin.tier<next ? game.reward(next).sub(game.reward(coin.tier)) : zero
  ),game.reward(tier+1).sub(game.reward(tier).mul(2)));
}

export function runAutomation(game,offline=null) {
  const options = game.permanent.automation;
  const {overdrive,smart} = game.modifiers;
  const autoAdd=game.modifiers.autoAdd && (!offline || offline.add);
  const autoMerge=game.modifiers.autoMerge && (!offline || offline.merge);
  let done=0;
  if (game.testing || (!autoAdd || !options.add) && (!autoMerge || !options.merge)) return;
  if (game.elapsed<game.autoAt) return;
  game.autoAt = game.elapsed+(overdrive ? intervals.overdrive : intervals.normal);
  const pair = game.findPair();
  const eligible = [];
  if (options.merge && autoMerge && pair) eligible.push({kind:'merge',tier:pair[0].tier});
  if (options.add && autoAdd && game.normalCount<(smart ? options.target : game.config.coinLimit)) eligible.push({kind:'add'});
  if (smart && eligible.length===2 && (
    options.priority==='add' || options.priority==='roi' &&
    game.reward(game.minimum).mul(game.mergePrice(pair[0].tier))
      .cmp(investment(game,pair[0].tier).mul(game.coinPrice))>0
  )) eligible.reverse();
  for (const {kind,tier} of eligible) {
    const price = kind==='add' ? game.coinPrice : game.mergePrice(tier);
    if (game.cash.cmp(price)<0) continue;
    if (smart) {
      if (game.cash.sub(price).cmp(options.reserve)<0) continue;
      if (Decimal.from(options.budget).cmp(0)>0 && game.autoSpent.add(price).cmp(options.budget)>0) continue;
    }
    if (kind==='add' ? game.buyCoin(offline ? 'offline-auto' : 'auto') : game.startMerge({source:offline ? 'offline-auto' : 'auto'})) {
      done++;
      game.autoSpent = game.autoSpent.add(price);
      game.record('automationActionExecuted',{action:kind,price});
    }
  }
  return done;
}
