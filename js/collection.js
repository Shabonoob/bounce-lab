import { cardArt } from './card-art.js';
import { icon } from './art.js';
import { celebrate } from './interface.js';
import { cardColor, cardSymbols } from './visual-theme.js';
import { bindEssence } from './essence-ui.js';
import { surplus } from './milestones.js';
import { bindPacks } from './pack-ui.js';
import { cardList, cards, categories, newCollection, cardAccess, grantCard, upgradeCard, slotCount, loadout } from './cards.js';
import { Decimal } from './money.js';

const $=id=>document.getElementById(id);
const names={wait:'待機（秒）',hits:'ヒット・回数',bonus:'報酬倍率',interval:'発動間隔（ヒット）',percent:'報酬（%）',
  chance:'確率',basis:'1回の蓄積',cap:'蓄積上限',count:'生成枚数'};
const describe=values=>Object.entries(values).map(([key,value])=>names[key]+' '+(
  key==='chance' ? Decimal.from(value).mul(100)+'%' : ['basis','cap'].includes(key) ? Decimal.from(value).div(100)+'%' : value
)).join(' ・ ');

export function bindCollection(game,input,view,{save,enterSandbox,commit}) {
  let group='COINS', selected=null;
  const engine=()=>game.cardEngine;
  const collection=()=>engine().collection;
  const sandbox=()=>Boolean(game.debugCards);
  const packView=bindPacks(game,commit);
  let testEssence;
  const account=()=>sandbox() ? {...game.permanent,cards:game.debugCards,endgame:testEssence} : game.permanent;
  const essence=bindEssence(account,async action=>sandbox() ? action(account()) : commit(action),()=>changed());
  function refresh() {
    const c=collection();
    const upgrade=Object.entries(c.owned).some(([id,own])=>own.level<10 && own.duplicates>=cards[id].copies[own.level-1]);
    $('collections-tab').classList.toggle('mission-ready',upgrade);
    $('collections-tab').setAttribute('aria-label',upgrade ? 'COLLECTIONS · 強化可能' : 'COLLECTIONS');
    if($('collections-tab').disabled!==!c.classes.length)$('collections-tab').disabled=!c.classes.length;
    const status=[],active=[];
    for (const category of categories) for (const card of engine().all(category)) {
      active.push(card);
      const s=engine().runtime(card.id);
      if (category==='COINS') {
        const coin=engine().findSpecial(card.id);
        status.push(coin ? cards[coin.cardId].name+' · 残り '+(cards[coin.cardId].effect(coin.cardLevel).hits-coin.hits)+' ヒット' :
          card.name+' · '+Math.max(0,Math.ceil(engine().readyAt(card)-game.elapsed))+'秒');
      } else if (category==='PADS') {
        const hasPad=!!engine().padFor(card.id);
        const charge=card.id==='P03' ? ' · '+Decimal.from(s.charge).div(100)+'%' : card.id==='P04' ? ' · '+s.charge+'/'+card.values.hits : '';
        status.push(card.name+(hasPad ? charge : ' · 設置先を選択'));
      } else {
        const progress=card.id==='M01' ? (s.pending ? '待機中' : s.charge+'/'+card.values.hits) :
          card.values.wait ? Math.max(0,Math.ceil(engine().readyAt(card)-game.elapsed))+'秒' : '装備中';
        status.push(card.name+' · '+progress);
      }
    }
    $('card-hud').hidden=!status.length;
    const hud=$('card-hud');
    while(hud.children.length>status.length)hud.lastElementChild.remove();
    status.forEach((label,i)=>{
      const el=hud.children[i]??document.createElement('span');
      const card=active[i];
      const compact=label.replace('残り ','').replace(' ヒット',' HIT').replace('設置先を選択','未設置').replace(' · 装備中','');
      if(el.title!==label){
        el.title=label;
        el.setAttribute('aria-label',label);
        el.textContent=compact;
        el.style.color=cardColor(card);
      }
      if(!el.parentNode)hud.append(el);
    });
    $('card-sandbox').hidden=!game.testing && !sandbox();
    if (sandbox()) {
      const s=engine().state;
      const total=game.lifetime.cmp(0)>0 ? Decimal.from(s.income).div(game.lifetime).mul(100) : Decimal.from(0);
      $('card-test-stats').textContent='カード収益 '+input.money(s.income)+' · '+total.toString().slice(0,7)+'% · 昇格 '+s.promotions+' · '+
        Object.entries(s.counts).map(([id,count])=>id+' '+count).join(' / ');
    }
  }

  function render() {
    const c=collection();
    $('equipment').replaceChildren(...categories.filter(cat=>c.classes.includes(cat)).map(cat=>{
      const strip=document.createElement('span');
      strip.innerHTML=icon({COINS:'coin',PADS:'pad',MACHINES:'settings'}[cat]);
      const row=loadout(c,cat);
      strip.append(document.createTextNode(Array.from({length:slotCount(c,cat)},(_,i)=>cards[row[i]]?.name ?? '空き').join(' / ')));
      strip.title=cat;
      return strip;
    }));
    for (const tab of $('card-categories').children) {
      tab.setAttribute('aria-pressed',String(tab.dataset.category===group));
      tab.disabled=tab.dataset.category==='ESSENCE' ? false : tab.dataset.category==='PACKS' ? !c.packs.length : !c.classes.includes(tab.dataset.category);
    }
    const viewingPacks=group==='PACKS', viewingEssence=group==='ESSENCE';
    const extras=surplus({cards:c}).filter(entry=>cards[entry.id].category===group);
    $('surplus-summary').hidden=!extras.length;
    $('surplus-summary').textContent='最大Lv後の保有重複 · '+extras.map(entry=>cards[entry.id].name+' '+entry.duplicates+'枚').join(' / ');
    $('card-grid').hidden=viewingPacks || viewingEssence;
    $('essence-panel').hidden=!viewingEssence;
    $('pack-panel').hidden=!viewingPacks;
    if (viewingEssence) {
      $('card-detail').hidden=true;
      essence();
      return;
    }
    if (viewingPacks) {
      $('card-detail').hidden=true;
      packView();
      return;
    }
    $('card-grid').replaceChildren(...cardList.filter(card=>card.category===group).map(card=>{
      const owned=c.owned[card.id];
      const visible=owned && cardAccess(c,card);
      const tile=document.createElement('button');
      tile.className='card-tile';
      tile.disabled=!visible;
      tile.dataset.card=card.id;
      tile.style.setProperty('--card',visible ? cardColor(card) : '#74878b');
      if(visible) {
        const slot=loadout(c,group).indexOf(card.id),cost=card.copies[owned.level-1];
        const count=owned.duplicates;
        const progress=cost ? Math.min(100,100*count/cost) : 100;
        const rank=['Common','Rare','Epic','Legendary'].indexOf(card.rarity);
        tile.dataset.rank=rank;
        tile.classList.toggle('equipped',slot>=0);
        tile.innerHTML='<span class="art">'+cardArt(card,'card')+
          '<span class="rank">'+('◆'.repeat(rank+1))+' '+card.rarity+'</span>'+
          (slot>=0?'<span class="equipped-mark">'+icon('check')+'装備 '+(slot+1)+'</span>':'')+'</span>'+
          '<strong>'+card.name+'</strong><small>Lv.'+owned.level+
          '<em>'+(cost? (count>=cost?'↑ ':'')+count+' / '+cost:'MAX · '+count+'枚')+'</em></small>'+
          '<span class="growth"><i style="width:'+progress+'%"></i></span>';
      }else{
        tile.innerHTML='<span class="back">'+icon('lock')+'</span><strong>未入手</strong>';
      }
      tile.onclick=()=>{selected=card.id;renderDetail();$('collections').querySelector('.panel').scrollTop=0;};
      return tile;
    }));
    renderDetail();
  }

  function renderDetail() {
    const c=collection(),card=cards[selected],owned=c.owned[selected];
    $('card-detail').hidden=!owned || !cardAccess(c,card);
    $('card-grid').hidden=!$('card-detail').hidden;
    if ($('card-detail').hidden) return;
    const detail=$('card-detail');
    detail.style.setProperty('--card',cardColor(card));
    detail.querySelector('svg.artwork')?.remove();
    detail.insertAdjacentHTML('afterbegin',cardArt(card,'detail'));
    const row=loadout(c,card.category);
    const worn=row.indexOf(card.id);
    const wearing=worn>=0;
    const count=slotCount(c,card.category);
    const slot=$('card-slot');
    slot.replaceChildren(...Array.from({length:2},(_,i)=>{
      const option=new Option('第'+(i+1)+'枠 · '+(i>=count ? '未解放' : cards[row[i]]?.name ?? '空き'),i);
      option.disabled=i>=count;
      return option;
    }));
    slot.value=String(wearing ? worn : Math.max(0,Array.from({length:count},(_,i)=>i).find(i=>!row[i]) ?? 0));
    slot.disabled=wearing;
    $('card-name').textContent=cardSymbols[card.id]+' '+card.name+' · '+card.rarity+' · Lv.'+owned.level;
    $('card-description').textContent=card.description;
    const values=card.effect(owned.level);
    const paired=card.id==='C04' && loadout(c,'COINS').includes('C02');
    $('card-current').textContent=describe(values)+(paired ? ' ／ 現在の組み合わせでは再生成まで '+engine().coinWait({...card,values})+'秒' : '');
    const cost=card.copies[owned.level-1];
    $('card-next').textContent=cost ? '次Lv '+describe(card.effect(owned.level+1))+' ／ 重複 '+owned.duplicates+' / '+cost+'枚' :
      '最大Lv ／ 重複 '+owned.duplicates+'枚';
    $('card-equip').disabled=wearing;
    $('card-remove').disabled=!wearing;
    $('card-level').disabled=!cost || owned.duplicates<cost;
    $('pad-select-label').hidden=!(wearing && card.category==='PADS');
    $('pad-select').replaceChildren(new Option(game.slots.length>1 ? '設置先を選択' : '追加パッドを設置してください',''));
    for (const id of game.slots.slice(1)) {
      const option=new Option(game.cabinet.slots.find(s=>s.id===id).label,id);
      const other=engine().padCard(id);
      if (other && other.id!==selected) {
        option.disabled=true;
        option.textContent+=' · '+other.name;
      }
      $('pad-select').add(option);
    }
    $('pad-select').value=engine().padFor(card.id) ?? '';
  }

  function changed() { save(); view.drawMachine(); input.refresh(); refresh(); render(); }
  $('detail-back').onclick=()=>{selected=null;render();};
  $('collections-tab').onclick=()=>{
    selected=null;
    group=['PACKS','ESSENCE'].includes(group) || collection().classes.includes(group) ? group : collection().classes[0];
    render();
    $('collections').showModal();
  };
  for (const tab of $('card-categories').children) tab.onclick=()=>{group=tab.dataset.category;selected=null;render();$('collections').querySelector('.panel').scrollTop=0;};
  $('card-equip').onclick=()=>{if(engine().equip(cards[selected].category,selected,Number($('card-slot').value))) changed();};
  $('card-remove').onclick=()=>{if(engine().equip(cards[selected].category,null,Number($('card-slot').value))) changed();};
  $('card-level').onclick=()=>{
    if (upgradeCard(collection(),selected)) {engine().emit('cardLevelUp',cards[selected],{level:collection().owned[selected].level});changed();celebrate(cards[selected].name+' · Lv.'+collection().owned[selected].level,'rise');}
  };
  $('pad-select').onchange=()=>{engine().target($('pad-select').value || null,selected);changed();};
  for (const card of cardList) $('card-test-select').add(new Option(card.name,card.id));
  $('start-card-test').onclick=async()=>{
    if (!game.testing || sandbox() || !await enterSandbox()) return;
    game.debugCards=newCollection();
    game.debugCards.classes=[...categories];
    game.debugCards.packs=['Basic','Rare','Epic','Legendary'];
    game.debugGems=10000;
    game.debugCards.rarities=['Common','Rare','Epic','Legendary'];
    testEssence=structuredClone(game.permanent.endgame);
    for (const card of cardList) grantCard(game.debugCards,card.id);
    $('test-card-tools').hidden=false;
    refresh();
  };
  $('end-card-test').onclick=()=>{ if(sandbox()) location.reload(); };
  const cardForTest=()=>cards[$('card-test-select').value];
  $('test-card-grant').onclick=()=>{
    if (sandbox()) {
      const card=cardForTest();
      grantCard(collection(),card.id);
      $('card-test-stats').textContent=card.name+' の重複 '+collection().owned[card.id].duplicates+' 枚';
    }
  };
  $('test-card-equip').onclick=()=>{
    if (!sandbox()) return;
    const card=cardForTest();
    collection().owned[card.id].level=Math.max(1,Math.min(10,Math.trunc(Number($('test-card-level').value)||1)));
    const slot=Number($('test-card-slot').value);
    engine().equip(card.category,card.id,slot);
    if (card.category==='PADS' && !engine().padFor(card.id)) {
      const open=game.slots.slice(1).find(id=>!engine().padCard(id));
      if (open) engine().target(open,card.id);
    }
    changed();
  };
  $('test-essence-set').onclick=()=>{
    if (!sandbox()) return;
    const value=Number($('test-essence-value').value);
    if (!Number.isSafeInteger(value) || value<0) return;
    const ledger=testEssence.essence;
    ledger.balance=value;
    ledger.earned=value+ledger.spent;
    changed();
  };
  $('test-slot-open').onclick=()=>{ if (sandbox()) {collection().extraSlots=[...categories];changed();} };
  $('test-card-trigger').onclick=()=>{
    if (!sandbox()) return;
    const card=cardForTest(), deck=engine();
    const active=deck.all(card.category).find(own=>own.id===card.id);
    if (!active) return;
    const state=deck.runtime(card.id);
    const delay=Math.max(0,Number($('test-card-delay').value)||0);
    if (card.category==='COINS' || card.category==='MACHINES') {
      state.due=deck.state.gates[card.category][active.slot]=game.elapsed+delay;
      if (card.id==='M01') state.pending=true;
    }
    if (card.category==='PADS' && deck.padFor(card.id)) {
      if (card.id==='P04') {state.charge=active.values.hits;state.due=game.elapsed+delay;}
      else {
        const coin=game.coins.find(c=>c.type==='normal');
        const original=deck.random;
        deck.random=()=>0;
        try {game.onPhysics({kind:'pad',id:deck.padFor(card.id),coin,x:coin.x,y:coin.y,nx:0,ny:-1});}
        finally {deck.random=original;}
      }
    }
    if (card.id==='M04' && delay===0) game.buyCoin('debug');
    deck.tick();
    if (card.category==='COINS' && delay===0) {
      const coin=deck.findSpecial(card.id);
      if (coin) {
        const values=card.effect(coin.cardLevel);
        if (card.id==='C03') coin.hits=Math.min(values.hits-1,(Math.floor(coin.hits/values.interval)+1)*values.interval-1);
        if (card.id==='C02' || card.id==='C04') coin.hits=values.hits-1;
        game.onPhysics({kind:'pad',id:game.slots[0],coin,x:coin.x,y:coin.y,nx:0,ny:-1});
        deck.flush();
      }
    }
    refresh();
  };
  refresh();
  return refresh;
}
