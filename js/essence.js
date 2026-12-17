import { cards, cardList, categories, cardAccess, grantCard } from './cards.js';

export const conversion={Common:1,Rare:3,Epic:6,Legendary:12};
export const exchangePrices={Common:4,Rare:10,Epic:22,Legendary:44};
export const slotRules=Object.fromEntries(categories.map(id=>[id,{maxed:1,price:60}]));
// Existing transactions retain their booked prices when the shop is rebalanced.
const previousExchangePrices={Common:5,Rare:15,Epic:36,Legendary:84};
export const validExchangePrice=(rarity,price)=>price===exchangePrices[rarity] || price===previousExchangePrices[rarity];
export const validSlotPrice=(category,price)=>price===slotRules[category].price || price===600;
export const essenceOpen=account=>Object.entries(account.cards.owned).some(([id,owned])=>owned.level===cards[id]?.max);

export function quoteConversion(account,request) {
  if (!essenceOpen(account)) return null;
  const lines=[];
  let gain=0;
  for(const [id,count] of Object.entries(request)) {
    const card=Object.hasOwn(cards,id) && cards[id];
    const owned=account.cards.owned[id];
    if (!cardAccess(account.cards,card) || owned?.level!==card.max || !Number.isSafeInteger(count) || count<1 || count>owned.duplicates) return null;
    const value=count*conversion[card.rarity];
    gain+=value;
    lines.push({id,count,value});
  }
  const ledger=account.endgame.essence;
  if (!lines.length || !Number.isSafeInteger(gain+ledger.balance) || !Number.isSafeInteger(gain+ledger.earned)) return null;
  return {lines,gain};
}
export function convertEssence(account,request,now=Date.now()) {
  const quote=quoteConversion(account,request);
  if (!quote) return false;
  const ledger=account.endgame.essence;
  for(const line of quote.lines) account.cards.owned[line.id].duplicates-=line.count;
  ledger.balance+=quote.gain;
  ledger.earned+=quote.gain;
  ledger.conversionLog.push({...quote,time:now});
  return true;
}
export function exchangeAvailable(account,id) {
  const card=Object.hasOwn(cards,id) && cards[id];
  return essenceOpen(account) && cardAccess(account.cards,card) && account.cards.owned[id]?.level!==card.max;
}
export function exchangeCard(account,id,now=Date.now()) {
  if (!exchangeAvailable(account,id)) return false;
  const ledger=account.endgame.essence;
  const price=exchangePrices[cards[id].rarity];
  if (ledger.balance<price || !grantCard(account.cards,id)) return false;
  ledger.balance-=price;
  ledger.spent+=price;
  ledger.exchangeLog.push({id,price,time:now});
  return true;
}
export function slotProgress(account,category) {
  const rule=Object.hasOwn(slotRules,category) && slotRules[category];
  if (!rule) return null;
  const deck=account.cards, list=cardList.filter(card=>card.category===category);
  const owned=list.filter(card=>deck.owned[card.id]).length;
  const maxed=list.filter(card=>deck.owned[card.id]?.level===card.max).length;
  const legendary=deck.packs.includes('Legendary');
  const unlocked=deck.extraSlots.includes(category);
  return {...rule,owned,total:list.length,maxedCount:maxed,legendary,unlocked,
    available:!unlocked && legendary && owned===list.length && maxed>=rule.maxed && account.endgame.essence.balance>=rule.price};
}
export function buySlot(account,category,now=Date.now()) {
  const result=slotProgress(account,category);
  if (!result?.available) return false;
  const ledger=account.endgame.essence;
  ledger.balance-=result.price;
  ledger.spent+=result.price;
  ledger.slotLog.push({category,price:result.price,time:now});
  account.cards.extraSlots.push(category);
  return true;
}
