import { chambers } from './visual-theme.js';
import { paintCabinet,drawBelt,drawFanBlades } from './cabinet.js';
import { cabinets, width, height } from './config.js';
import { cards } from './cards.js';
import { skills } from './skills.js';
import { chamberRecord, chamberRules, nextChamber, reserveChamber, surplus } from './milestones.js';

const $=id=>document.getElementById(id);
const time=value=>value===null ? '—' : Math.floor(value/3600)+'時間 '+Math.floor(value%3600/60)+'分 '+Math.floor(value%60)+'秒';

function preview(id,cabinet) {
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  paintCabinet(ctx,id,cabinet,[cabinet.slots[0].id],cabinet.slots);
  drawBelt(ctx,0,chambers[id].light);
  for(const fan of cabinet.fans)drawFanBlades(ctx,fan,0,chambers[id].light);
  return canvas;
}

export function bindChambers(game,view,input,commit) {
  const dialog=$('chambers');
  const test=$('debug-chamber');
  for (const [id,cabinet] of Object.entries(cabinets)) test.add(new Option(cabinet.label,id));
  $('test-chamber').onclick=()=>{
    if (game.switchCabinet(test.value)) {
      view.changeCabinet();
      input.refresh();
    }
  };
  $('test-tier-apply').onclick=()=>{
    const tier=$('test-tier').valueAsNumber;
    if (!game.testing || !Number.isSafeInteger(tier) || tier<1 || tier>10000) return;
    game.finishMerge();
    game.reachTier(tier);
    for (const coin of game.coins) if (coin.type==='normal') coin.tier=Math.max(coin.tier,tier);
    input.refresh();
  };
  function render() {
    const a=game.permanent;
    const planned=nextChamber(a,game.key);
    $('planned-chamber').textContent='次の周回 · '+cabinets[planned].label;
    $('chamber-list').replaceChildren(...Object.entries(cabinets).map(([id,cabinet])=>{
      const box=document.createElement('article'), title=document.createElement('h3'), meta=document.createElement('p');
      const button=document.createElement('button'), row=chamberRecord(a,id), unlocked=a.chambers.includes(id);
      box.className='chamber-row'+(unlocked?'':' locked')+(id===planned?' planned':'')+(id===game.key?' current':'');
      box.style.setProperty('--tint',chambers[id].light);
      title.textContent=cabinet.label+(id===game.key ? ' · 使用中' : '');
      meta.textContent=(unlocked ? '解放済み' : chamberRules[id].label)+' · パッド最大 '+cabinet.slots.length+
        '枚 · 最高 '+(row.tier?'T'+row.tier:'—')+' · アセンション '+row.ends+'回 · 最短 '+time(row.fastest);
      button.textContent=!unlocked?'未解放':id===planned ? '次回選択中' : '次の周回に予約';
      button.disabled=!unlocked || id===planned || game.testing;
      button.dataset.reserve=id;
      button.onclick=async()=>{if (await commit(draft=>reserveChamber(draft,id))) render();};
      const info=document.createElement('div');info.append(title,meta,button);
      box.append(preview(id,cabinet),info);
      return box;
    }));
    const totalFinite=skills.filter(skill=>Number.isFinite(skill.max) && skill.implemented);
    const fastest=a.records.reduce((best,r)=>best===null ? r.seconds : Math.min(best,r.seconds),null);
    const values={
      '最高到達Tier':a.highest,'累計獲得Cash':input.money(a.totalCash),'累計獲得SP':a.earned,'累計獲得Gem':a.gemEarned,
      'アセンション':a.ascensions+'回','最短アセンション':time(fastest),'コイン生成（v0.9以降）':a.endgame.generated,
      '累計合成':a.merges,'パッドヒット':a.padHits,'稼働時間':time(a.seconds),'カード収集':Object.keys(a.cards.owned).length+' / '+Object.keys(cards).length,
      '有限スキル':totalFinite.filter(s=>(a.skills[s.id]??0)>=s.max).length+' / '+totalFinite.length,
      '恒久ミッション達成':Object.keys(a.endgame.milestones).length
    };
    $('long-stats').replaceChildren(...Object.entries(values).flatMap(([label,value])=>{
      const term=document.createElement('dt'), detail=document.createElement('dd');
      term.textContent=label;detail.textContent=value;return [term,detail];
    }));
  }
  $('chambers-tab').onclick=()=>{render();dialog.showModal();};
  $('records-export').onclick=()=>{
    if (game.testing) return;
    const a=game.permanent;
    const url=URL.createObjectURL(new Blob([JSON.stringify({version:9,endgame:a.endgame,records:a.records,best:a.best,
      highest:a.highest,earnedSP:a.earned,earnedGem:a.gemEarned,generated:a.endgame.generated,
      surplus:surplus(a),cabinetStats:Object.fromEntries(Object.keys(cabinets).map(id=>[id,chamberRecord(a,id)]))},null,2)],{type:'application/json'}));
    const aTag=document.createElement('a');
    aTag.href=url;aTag.download='bounce-lab-records-v09.json';aTag.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return ()=>{
    const label=cabinets[game.key].label;
    if($('current-chamber').textContent!==label)$('current-chamber').textContent=label;
    $('debug-chamber-tools').hidden=!game.testing;
    $('records-export').disabled=game.testing;
  };
}
