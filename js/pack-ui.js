import { packArt,cardArt } from './card-art.js';
import { cardColor,rarityColors } from './visual-theme.js';
import { packs, packById, packAvailable, packPool, openPack, openingResult, dismissOpening } from './packs.js';
import { cards } from './cards.js';

const $=id=>document.getElementById(id);
const pct=p=>Number((p*100).toFixed(2))+'%';
export function bindPacks(game,commit) {
  let selected='Basic', busy=false;
  const account=()=>game.debugCards ? {cards:game.debugCards,gems:game.debugGems} : game.permanent;
  function render() {
    const a=account(), pack=packById[selected], pool=packPool(a.cards,pack);
    $('pack-gems').textContent=a.gems+' Gem'+(game.debugCards ? ' · 検証' : '');
    for (const tab of $('pack-types').children) tab.setAttribute('aria-pressed',String(tab.dataset.pack===selected));
    const available=packAvailable(a.cards,pack,pool);
    const locked={Basic:'Discoveryの進行で解放',Rare:'Discoveryの進行で解放',Epic:'UPGRADESのDiscoveryで解放',
      Legendary:'MILESTONESのアセンション目標で解放'};
    $('pack-panel').style.setProperty('--accent',rarityColors[pack.id]??rarityColors.Common);
    if($('pack-art').dataset.art!==pack.id){
      $('pack-art').dataset.art=pack.id;
      $('pack-art').innerHTML=packArt(pack.id);
    }
    $('pack-art').classList.toggle('locked',!available);
    $('pack-title').textContent=pack.id+' Pack';
    $('pack-spec').textContent=pack.count+'枚 · '+pack.price+' Gem';
    $('pack-gate').textContent=available ? (a.gems<pack.price ? 'Gemが不足しています' : '') : locked[selected];
    $('pack-odds').hidden=!available;
    $('pack-odds').replaceChildren();
    if (available) {
      for (const g of pool) {
        const element=document.createElement('li');
        element.textContent=g.rarity+' '+pct(g.probability)+' · '+g.ids.map(id=>cards[id].name).join('、')+
          '（各 '+pct(g.probability/g.ids.length)+'）';
        $('pack-odds').append(element);
      }
    }
    $('pack-odds-note').textContent=available ?
      (pack.guaranteed ? pack.guaranteed+'枠 '+pack.rank+' 確定（対象内で均等） · 残り'+(pack.count-pack.guaranteed)+'枠の確率' : '全5枠の通常抽選') : '';
    $('pack-buy').disabled=busy || !available || a.gems<pack.price;
    $('pack-buy').textContent=pack.price+' Gemで開封';
    $('resume-opening').hidden=Boolean(game.debugCards) || !openingResult(game.permanent);
  }
  function show(order) {
    const dialog=$('opening');
    $('opening-title').textContent=order.pack+' Pack';
    $('opening-wrap').innerHTML=packArt(order.pack,'open');
    $('opening-results').replaceChildren(...order.results.map((row,i)=>{
      const card=cards[row.card], owned=account().cards.owned[row.card], tile=document.createElement('li');
      const icon=document.createElement('b'), label=document.createElement('span'), info=document.createElement('small');
      icon.innerHTML=cardArt(card,'draw'+i);
      tile.style.setProperty('--card',cardColor(card));
      tile.style.setProperty('--i',i);
      tile.classList.toggle('fresh',row.fresh);
      tile.classList.toggle('high',['Epic','Legendary'].includes(card.rarity));
      tile.classList.toggle('maxed',owned.level===card.max);
      label.textContent=card.name+' · '+card.rarity;
      const next=card.copies[owned.level-1];
      info.textContent=[row.guaranteed ? '確定枠' : '',row.fresh ? 'NEW' : '', (next?'重複 ':'MAX · 余剰 ')+owned.duplicates+'枚',
        next && owned.duplicates>=next ? 'Lvアップ可能' : ''].filter(Boolean).join(' · ');
      tile.append(icon,label,info);
      return tile;
    }));
    dialog.dataset.order=order.id ?? "";
    dialog.scrollTop=0;
    $('opening-results').classList.add('revealed');
    if (!dialog.open) dialog.showModal();
  }
  for (const p of packs) {
    const button=document.createElement('button');
    button.textContent=p.id;
    button.dataset.pack=p.id;
    button.onclick=()=>{selected=p.id;render();};
    $('pack-types').append(button);
  }
  $('pack-buy').onclick=async()=>{
    if (busy) return;
    busy=true;
    render();
    let order;
    try {
      if (game.debugCards) {
        const trial={cards:game.debugCards,gems:game.debugGems,gemSpent:0};
        order=openPack(trial,selected);
        game.debugGems=trial.gems;
      } else {
        const ok=await commit(a=>Boolean(order=openPack(a,selected)));
        if (!ok) order=null;
      }
      if (order) {
        for (const row of order.results) game.cardEngine.emit('cardAcquired',cards[row.card],{source:'pack',fresh:row.fresh});
        show(order);
      }
    } finally { busy=false;render(); }
  };
  $('resume-opening').onclick=()=>{
    const order=openingResult(game.permanent);
    if (order) show(order);
  };
  $('opening-skip').onclick=()=>$('opening-results').classList.add('revealed','skip');
  $('opening').addEventListener('close',async()=>{
    $('opening-results').classList.remove('skip');
    if (!game.debugCards && openingResult(game.permanent)) {
      await commit(a=>dismissOpening(a,Number($('opening').dataset.order)));
    }
    render();
  });
  return render;
}
