import { celebrate } from './interface.js';
import { cards, cardList, categories } from './cards.js';
import { convertEssence, essenceOpen, quoteConversion, exchangeAvailable, exchangeCard, exchangePrices, buySlot, slotProgress, conversion } from './essence.js';

const $=id=>document.getElementById(id);
const text=(tag,content)=>{const el=document.createElement(tag);el.textContent=content;return el;};

export function bindEssence(account,commit,changed) {
  let source='',destination='',count=1,busy=false;
  async function apply(action) {
    if (busy) return;
    busy=true;
    const before=account().endgame.essence.balance;
    try {
      if(await commit(action)){
        changed();
        const delta=account().endgame.essence.balance-before;
        celebrate((delta>0?'+':'')+delta+' CE   ·   取引完了','gem');
      }
    }
    finally {busy=false;render();}
  }
  function render() {
    const a=account(), ledger=a.endgame.essence;
    const available=essenceOpen(a);
    $('essence-ready').hidden=!available;
    $('essence-locked').hidden=available;
    $('essence-balance').textContent=ledger.balance.toLocaleString('ja-JP')+' Card Essence';
    const surpluses=cardList.filter(card=>a.cards.owned[card.id]?.level===card.max && a.cards.owned[card.id].duplicates>0);
    if (!surpluses.some(card=>card.id===source)) {source=surpluses[0]?.id ?? '';count=1;}
    $('essence-source').replaceChildren(...surpluses.map(card=>new Option(
      card.name+' · '+a.cards.owned[card.id].duplicates+'枚 · 1枚 '+conversion[card.rarity]+' CE',card.id)));
    $('essence-source').value=source;
    const remaining=a.cards.owned[source]?.duplicates ?? 0;
    $('essence-count').max=remaining;
    if (!Number.isSafeInteger(count) || count<1) count=1;
    count=Math.min(count,Math.max(1,remaining));
    $('essence-count').value=count;
    $('essence-count').disabled=!source;
    const quoted=source ? quoteConversion(a,{[source]:count}) : null;
    $('essence-quote').textContent=quoted ? count+'枚 → '+quoted.gain+' CE' : '変換できる余剰カードがありません。';
    for (const id of ['convert-one','convert-count','convert-card','convert-all']) $(id).disabled=busy || !source;
    const wishlist=cardList.filter(card=>exchangeAvailable(a,card.id));
    if (!wishlist.some(card=>card.id===destination)) destination=wishlist[0]?.id ?? '';
    $('essence-destination').replaceChildren(...wishlist.map(card=>new Option(
      card.name+' · '+(a.cards.owned[card.id] ? '重複1枚' : '新規入手')+' · '+exchangePrices[card.rarity]+' CE',card.id)));
    $('essence-destination').value=destination;
    $('exchange-card').textContent=destination ? exchangePrices[cards[destination].rarity]+' CE で1枚入手' : '交換できるカードがありません';
    $('exchange-card').disabled=busy || !destination || ledger.balance<exchangePrices[cards[destination].rarity];
    $('essence-slots').replaceChildren(...categories.map(category=>{
      const rule=slotProgress(a,category);
      const row=document.createElement('article');
      const title=text('strong',category+' · '+(rule.unlocked ? '2 / 2 解放済み' : '1 / 2'));
      const status=text('p',rule.unlocked ? '2枚目は任意で装備できます。' :
        'Legendary解放 '+(rule.legendary?'済み':'未達')+' · 所持 '+rule.owned+'/'+rule.total+' · 最大Lv '+rule.maxedCount+'/'+rule.maxed);
      const button=text('button',rule.unlocked ? '解放済み' : rule.price+' CEで2枠目を解放');
      button.disabled=busy || !rule.available;
      button.dataset.unlockSlot=category;
      button.onclick=()=>{
        if (confirm(category+'の装備枠を'+rule.price+' CEで解放しますか？')) apply(draft=>buySlot(draft,category));
      };
      row.append(title,status,button);
      return row;
    }));
  }
  function convert(request) {
    const quote=quoteConversion(account(),request);
    if (!quote) return;
    const labels=quote.lines.map(line=>cards[line.id].name+' '+line.count+'枚');
    if (confirm(labels.join('、')+' を '+quote.gain+' Card Essenceに変換しますか？')) apply(draft=>convertEssence(draft,request));
  }
  $('essence-source').onchange=()=>{source=$('essence-source').value;count=1;render();};
  $('essence-count').oninput=()=>{
    count=$('essence-count').valueAsNumber;
    const quote=source && quoteConversion(account(),{[source]:count});
    $('essence-quote').textContent=quote ? count+'枚 → '+quote.gain+' CE' : '余剰の範囲内で枚数を入力してください。';
    $('convert-count').disabled=busy || !quote;
  };
  $('convert-one').onclick=()=>convert({[source]:1});
  $('convert-count').onclick=()=>convert({[source]:count});
  $('convert-card').onclick=()=>convert({[source]:account().cards.owned[source]?.duplicates ?? 0});
  $('convert-all').onclick=()=>convert(Object.fromEntries(cardList.flatMap(card=>{
    const own=account().cards.owned[card.id];
    return own?.level===card.max && own.duplicates ? [[card.id,own.duplicates]] : [];
  })));
  $('essence-destination').onchange=()=>{destination=$('essence-destination').value;render();};
  $('exchange-card').onclick=()=>{
    if (!exchangeAvailable(account(),destination)) return;
    const card=cards[destination];
    if (confirm(card.name+'を '+exchangePrices[card.rarity]+' CEで1枚入手しますか？')) apply(draft=>exchangeCard(draft,card.id));
  };
  return render;
}
