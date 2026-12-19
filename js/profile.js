import { recoverOffline, touchOnline, minimumAbsence } from './offline.js';
import { offlineOptions } from './transcendence.js';
import { celebrate } from './interface.js';
import { bindSound } from './sound.js';
import { bindPower } from './power.js';
import { bindChambers } from './chamber-ui.js';
import { nextChamber, startingChamber, syncMilestones } from './milestones.js';
import { bindMissions } from './mission-ui.js';
import { rotateMissions } from './missions.js';
import { syncCollectionUnlocks } from './packs.js';
import { bindCollection } from './collection.js';
import { grantDiscovery } from './cards.js';
import { Game } from './game.js';
import { award } from './account.js';
import { economy, cabinets } from './config.js';
import { openStore, preferences, restore, snapshot, validateEffects } from './save.js';

import { bindTree } from './tree.js';
import { bindProduction } from './production.js';
import { byId, combinedEffects, skills } from './skills.js';

const $ = id=>document.getElementById(id);
function warn(message) {
  $('save-warning').hidden = false;
  const close = document.createElement('button');
  close.textContent = '閉じる';
  close.onclick = () => { $('save-warning').hidden = true; };
  $('save-warning').replaceChildren(message,close);
}

export async function loadProfile(emit) {
  const settings = {...preferences};
  try { settings.scientific = localStorage.getItem('bounce-lab.scientific')!=='off'; } catch {}
  const fresh = {game:new Game(startingChamber,emit),poses:new Map(),settings};
  let store;
  try {
    store = await openStore();
    const saved = await store.read();
    if (!saved) return {...fresh,store};
    let result,source=saved.text;
    try { result=restore(source,undefined,{deferMissions:true}); }
    catch {
      source=saved.backup;
      result=restore(source,undefined,{deferMissions:true});
      await store.write(source,'recover');
      warn('直前のバックアップから復元しました。');
    }
    if (!document.hidden) {
      try {
        if (recoverOffline(result.game,result.settings)) {
          await store.write(snapshot(result.game,result.poses,result.settings),'atomic');
        }
        rotateMissions(result.game.permanent);
      } catch (error) {
        const original=restore(source,emit);
        warn('復帰結果の保存ができませんでした。再読み込みすると再試行できます。 '+error.message);
        return {...original,store,offlineBlocked:true};
      }
    }
    result.game.emit=result.game.publish=emit;
    return {...result,store};
  } catch {
    warn('保存領域を読み込めません。自動保存を停止しました。設定からセーブを読み込むか、書き出してください。');
    return {...fresh,store,blocked:true};
  }
}

export function bindProfile(profile,input,view) {
  const {game,settings,store} = profile;
  let busy = false, pending = false, confirming = null;
  if (profile.offlineBlocked) {
    document.querySelector('main').inert=true;
    const notice=$('save-warning');
    notice.querySelector('button')?.remove();
    const retry=document.createElement('button');
    retry.textContent='再読み込み';
    retry.onclick=()=>location.reload();
    notice.append(retry);
  }
  const capture = ()=>snapshot(game,view.poses,settings);
  const notify = error=>{
    warn(error.message);
    if(document.querySelector('dialog[open]'))celebrate(error.message,'alert');
    $('saved').textContent = error.message;
  };
  async function save() {
    if (busy || profile.blocked || profile.offlineBlocked || !store || game.testing || game.debugSkills || game.debugCards) return;
    try {
      if (!document.hidden) touchOnline(game);
      await store.write(capture());
      $('saved').textContent = '保存済み　'+new Date().toLocaleTimeString('ja-JP');
    } catch (error) { notify(error); }
  }
  function schedule() {
    if (busy || pending) return;
    pending = true;
    queueMicrotask(()=>{ pending = false; save(); });
  }
  const sound=bindSound(settings,schedule);
  async function commitEconomy(change) {
    if (busy || !store || profile.blocked || game.testing || game.debugSkills || game.debugCards) return false;
    busy=true;
    document.body.inert=true;
    try {
      const current=game.permanent;
      const draft={...current,cards:structuredClone(current.cards),missionBook:structuredClone(current.missionBook),
        packBook:structuredClone(current.packBook),endgame:structuredClone(current.endgame),chambers:[...current.chambers]};
      if (!change(draft)) return false;
      syncMilestones(draft);
      await store.write(snapshot(game,view.poses,settings,draft),'atomic');
      game.permanent=draft;
      return true;
    } catch (error) { notify(error); return false; }
    finally { busy=false; document.body.inert=false; }
  }
  async function replace(text) {
    if (busy) return;
    busy = true;
    document.body.inert = true;
    try {
      if (!store) throw new Error('保存領域を利用できません。');
      restore(text);
      await store.write(text,'replace');
      if(confirming){
        // A successful transition reloads this page. Let its short cue finish first.
        if (sound.play({kind:'ascension'})) await new Promise(resolve=>setTimeout(resolve,420));
        try{ sessionStorage.setItem('bounce-lab.arrival',JSON.stringify({run:JSON.parse(text).runId,prior:game.permanent.chambers,points:$('award').textContent})); }catch{}
      }
      location.reload();
    } catch (error) {
      busy = false;
      document.body.inert = false;
      notify(error);
      alert(error.message);
    }
  }

  for (const button of document.querySelectorAll('[data-close]')) {
    button.onclick = ()=>button.closest('dialog').close();
  }
  $('ascend').onclick = ()=>{
    input.place(false);
    $('ascension').showModal();
    refresh();
  };
  $('start-ascension').onclick = ()=>{
    if (busy || game.testing || game.debugSkills || !game.ascensionEstimate()) return;
    confirming = game.runId;
    $('award').textContent = game.ascensionEstimate();
    $('next-on-ascend').textContent='次の周回 · '+cabinets[nextChamber(game.permanent,game.key)].label;
    $('confirm-ascension').showModal();
  };
  $('confirm-ascension').onclose = ()=>{ confirming=null; };
  $('confirm').onclick = ()=>{
    if (busy || !confirming || game.testing || game.debugSkills || game.debugCards) return;
    const account = award(game,confirming);
    if (!account) return;
    const key=nextChamber(account,game.key);
    const next = new Game(key,undefined,Math.random,combinedEffects(account));
    account.endgame.generated+=next.permanent.endgame.generated;
    next.permanent = account;
    next.startCardTimers();
    account.highest = Math.max(account.highest,next.highest);
    account.best[key] = Math.max(account.best[key] ?? 1,next.highest);
    next.physics.params = {...game.physics.params};
    replace(snapshot(next,new Map(),settings));
  };
  const tree = bindTree(game,settings,async (proposed,id)=>{
    if (busy || !store || profile.blocked || game.testing || game.debugCards) return false;
    busy = true;
    try {
      const starter=grantDiscovery(proposed,id);
      syncCollectionUnlocks(proposed);
      proposed.missionBook=structuredClone(game.permanent.missionBook);
      rotateMissions(proposed);
      proposed.endgame=structuredClone(game.permanent.endgame);
      proposed.chambers=[...game.permanent.chambers];
      syncMilestones(proposed);
      touchOnline(game);
      await store.write(snapshot(game,view.poses,settings,proposed),'atomic');
      const previous = game.permanent;
      game.permanent = proposed;
      updateEffects();
      const node = byId[id];
      if (starter) {
        game.cardEngine.emit('cardAcquired',starter,{source:id});
        game.cardEngine.emit('cardCategoryUnlocked',starter,{category:starter.category});
      }
      game.record('skillPurchased',{id,level:proposed.skills[id]});
      game.emit({kind:'skillLevelChanged',id,level:proposed.skills[id]});
      if (node.branch==='A') game.emit({kind:'automationUnlocked',id});
      for (const feature of proposed.features.filter(f=>!previous.features.includes(f))) {
        game.emit({kind:'featureUnlocked',id:feature});
        if (feature.endsWith('Pack')) game.emit({kind:'cardPackUnlocked',id:feature});
        if (feature.endsWith('Rarity') || feature.endsWith('Category')) game.emit({kind:'cardCategoryUnlocked',id:feature});
      }
      const branch = skills.filter(s=>s.branch===node.branch && s.implemented && Number.isFinite(s.max));
      if (proposed.skills[id]===node.max && branch.every(s=>proposed.skills[s.id]>=s.max)) game.emit({kind:'skillBranchCompleted',branch:node.branch});
      if (settings.haptics) navigator.vibrate?.(node.prices[0]>=8 ? 45 : 18);
      return true;
    } catch (error) { notify(error); return false; }
    finally { busy = false; }
  });
  $('upgrades').onclick = ()=>{
    $('skills').showModal();
    tree();
  };
  $('skills').addEventListener('close',schedule);
  const production = bindProduction(game,input,schedule);
  function updateEffects() {
    game.modifiers = combinedEffects({...game.permanent,sandboxSkills:game.debugSkills});
    syncField();
    input.refresh();
    production();
  }
  const collections=bindCollection(game,input,view,{save:schedule,commit:commitEconomy,enterSandbox:async ()=>game.testing && !game.debugSkills});
  const chambers=bindChambers(game,view,input,commitEconomy);
  let testSave=null;
  $('testing').addEventListener('change',event=>{
    if (event.target.checked) {
      if (!store || profile.blocked || busy) {
        event.target.checked=false;
        event.stopImmediatePropagation();
        return;
      }
      busy=true;
      testSave=store.write(capture(),'atomic').catch(error=>{
        event.target.checked=false;
        game.testing=false;
        notify(error);
        input.refresh();
      }).finally(()=>{busy=false;});
    } else if (testSave) {
      event.stopImmediatePropagation();
      testSave.then(()=>location.reload());
    }
  },true);
  $('test-legendary').onclick=()=>{
    if (!game.testing) return;
    const a=game.permanent;
    const n=a.records.filter(row=>row.highest>=50).length;
    for (let i=n;i<3;i++) {
      a.records.push({runId:crypto.randomUUID(),cabinet:game.key,highest:50,seconds:3600,endedAt:new Date().toISOString(),
        lifetime:'0',points:0,purchases:0,merges:0});
      a.ascensions++;
    }
    a.skills.D01=a.skills.D04=1;
    if (!a.cards.classes.includes('COINS')) a.cards.classes.push('COINS');
    syncMilestones(a);
    refresh();
    input.toast('検証用の条件を設定しました。通常セーブには保存されません');
  };
  const missionView=bindMissions(game,commitEconomy,schedule);
  function refresh() {
    chambers();
    const offlineState=offlineOptions(game.modifiers);
    $('offline-settings').hidden=!(offlineState.add || offlineState.merge);
    $('offline-add-label').hidden=!offlineState.add;
    $('offline-merge-label').hidden=!offlineState.merge;
    $('offline-test-tools').hidden=!game.testing;
    missionView();
    collections();
    production();
    const {points,next} = game.rewardStage();
    $('ascend').classList.toggle('ready',points>0);
    const label=points ? '+'+points+' SP' : 'ASCEND';
    if($('asc-label').textContent!==label)$('asc-label').textContent=label;
    if (!$('ascension').open) return;
    $('points').textContent = points;
    $('asc-tier').textContent = 'T'+game.highest+' / T'+economy.ascension.tier;
    $('asc-cash').textContent = input.money(game.lifetime)+' / '+input.money(economy.ascension.cash);
    $('asc-time').textContent = Math.floor(game.elapsed/60)+'分 '+Math.floor(game.elapsed%60)+'秒';
    $('times').textContent = game.permanent.ascensions+'回';
    $('threshold').textContent = points ? '次の報酬まで　'+input.money(next.sub(game.lifetime)) :
      'T'+economy.ascension.tier+' 到達と累計 '+input.money(next)+' で解放';
    $('progress').value = game.lifetime.cmp(next)>=0 ? 1 : Number(game.lifetime.div(next).toString());
    $('start-ascension').disabled = !points || busy || !!profile.blocked || game.testing || !!game.debugSkills || !!game.debugCards;
  }

  function syncField() {
    game.setContainment(settings.fieldEnabled);
    $('field-setting').hidden=!game.modifiers.containment;
    $('field-enabled').checked=game.physics.containment;
    view.drawMachine();
  }
  $('field-enabled').onchange=()=>{
    if (!game.modifiers.containment) return;
    settings.fieldEnabled=$('field-enabled').checked;
    syncField();
    schedule();
  };
  syncField();
  $('haptics').checked = settings.haptics;
  $('haptics').onchange = ()=>{ settings.haptics = $('haptics').checked; };
  $('scientific').addEventListener('change',()=>{ settings.scientific = view.scientific; });
  $('save-export').onclick = ()=>{
    if (game.testing || game.debugSkills || game.debugCards) { alert('通常構成に戻してから書き出してください。'); return; }
    const url = URL.createObjectURL(new Blob([capture()],{type:'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bounce-lab-save-v1.0-RC6.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  $('save-import').onclick = ()=>$('save-file').click();
  $('save-file').onchange = async event=>{
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    try {
      const imported = restore(await file.text());
      const {game:g,poses,settings:prefs} = imported;
      if (confirm('現在の全データを、選択したセーブ（最高T'+g.highest+' / '+g.permanent.skillPoints+' SP）で上書きしますか？')) {
        touchOnline(g);
        g.offline.through=g.offline.activeAt;
        await replace(snapshot(g,poses,prefs));
      }
    } catch { alert('セーブデータを検証できません。読み込みを中止しました。'); }
  };
  $('erase').onclick = ()=>{
    if (confirm('全周回の記録、SP、設定、バックアップを消去して最初から始めますか？')) {
      replace(snapshot(new Game(),new Map(),preferences));
    }
  };
  $('testing').addEventListener('change',()=>{ $('effects-editor').hidden = !game.testing; });
  const form = $('modifiers');
  const names = {coin:'コイン倍率',bounce:'衝突倍率',addDiscount:'コイン割引率',mergeDiscount:'合成割引率',
    padDiscount:'パッド割引率',startingCoins:'初期コイン枚数',pointFactor:'SP倍率',automation:'自動化解放'};
  for (const [key,title] of Object.entries(names)) {
    const label = document.createElement('label');
    label.textContent = title;
    const field = document.createElement('input');
    field.name = key;
    field.type = key==='automation' ? 'checkbox' : key==='startingCash' ? 'text' : 'number';
    if (field.type==='checkbox') field.checked = game.modifiers[key];
    else {
      field.value = game.modifiers[key];
      field.required = true;
      if (field.type==='number') field.step = 'any';
    }
    label.append(field);
    form.append(label);
  }
  const submit = document.createElement('button');
  submit.textContent = '検証値を保存';
  form.append(submit);
  form.onsubmit = event=>{
    event.preventDefault();
    if (!game.testing) return;
    const effects = {};
    for (const key of Object.keys(names)) {
      const field = form.elements.namedItem(key);
      effects[key] = field.type==='checkbox' ? field.checked : field.type==='text' ? field.value : field.valueAsNumber;
    }
    try { validateEffects(effects); }
    catch { alert('倍率は1以上、割引率は0〜1、初期枚数は1〜100の整数で入力してください。'); return; }
    game.permanent.effects = effects;
    updateEffects();
    schedule();
  };
  $('apply-sandbox').onclick = async ()=>{
    if (!game.testing || busy || !store || profile.blocked || game.debugCards) return;
    const draft = {};
    for (const entry of $('skill-sandbox').value.trim().split(/\s+/).filter(Boolean)) {
      const [id,n] = entry.split('=');
      if (!Object.hasOwn(byId,id) || !byId[id].implemented || !Number.isSafeInteger(+n) || +n<0 || +n>byId[id].max) {
        alert('スキルIDとレベルを確認してください。');
        return;
      }
      draft[id] = +n;
    }
    game.debugSkills = Object.fromEntries(skills.map(s=>[s.id,draft[s.id] ?? 0]));
    updateEffects();
  };
  $('clear-sandbox').onclick = ()=>{ if (game.debugSkills) location.reload(); };
  $('testing').addEventListener('change',()=>{ if (!game.testing && game.debugSkills) $('clear-sandbox').click(); });
  document.addEventListener('change',schedule);
  document.addEventListener('click',event=>{
    if (event.target.closest('.action,.slot-button,[data-cabinet],#reset-run,#restore,#load-buttons,#test-return')) schedule();
  });
  const offlineDialog=$('offline-result');
  function showOffline(row,preview=false) {
    $('offline-heading').textContent=preview ? 'オフライン試算' : 'オフラインから復帰';
    const time=seconds=>Math.floor(seconds/3600)+'時間 '+Math.floor(seconds%3600/60)+'分';
    const stats={'不在時間':time(row.elapsed),'対象時間':time(row.seconds),'収益効率':row.efficiency+'%',
      '獲得Cash':input.money(row.earned)};
    if (row.production) Object.assign(stats,{'支出Cash':input.money(row.spent),
      '生成コイン':row.generated+'枚','合成':row.merges+'回','最高Tier':'T'+row.tier});
    if (row.cards) stats['能力発動']=row.events+'回';
    if (row.missionTracking) stats['対象ミッションイベント']=row.missions;
    $('offline-summary').replaceChildren(...Object.entries(stats).flatMap(([key,value])=>{
      const label=document.createElement('dt'), metric=document.createElement('dd');
      label.textContent=key;metric.textContent=value;return [label,metric];
    }));
    offlineDialog.dataset.preview=String(preview);
    if (!offlineDialog.open) offlineDialog.showModal();
  }
  offlineDialog.addEventListener('close',()=>{
    const last=game.offline.last;
    if (offlineDialog.dataset.preview!=='true' && last) {
      last.seen=true;
      schedule();
    }
  });
  $('offline-add').checked=settings.offlineAdd;
  $('offline-merge').checked=settings.offlineMerge;
  for (const [id,key] of [['offline-add','offlineAdd'],['offline-merge','offlineMerge']]) {
    $(id).onchange=()=>{settings[key]=$(id).checked;schedule();};
  }
  $('preview-offline').onclick=()=>{
    if (!game.testing) return;
    const hours=$('test-hours').valueAsNumber, stage=$('test-offline-stage').valueAsNumber;
    if (!(hours>=1/60 && hours<=720) || !Number.isInteger(stage) || stage<0 || stage>6) return;
    // Round-trip the normal snapshot, keeping debug-only state outside the save file.
    let preview;
    try { preview=restore(capture()).game; }
    catch {
      preview=new Game(game.key,undefined,Math.random,game.modifiers);
      preview.cash=game.cash;preview.highest=game.highest;preview.minimum=game.minimum;
      preview.physics.coins=game.coins.filter(c=>c.type==='normal').map(c=>({...c,contacts:new Set(c.contacts)}));
      preview.permanent.automation={...game.permanent.automation};
    }
    preview.modifiers={...game.modifiers,autoAdd:true,autoMerge:true};
    if (game.debugCards) {
      preview.permanent.cards=structuredClone(game.debugCards);
      preview.elapsed=game.elapsed;
      preview.cardEngine.state=structuredClone(game.cardEngine.state);
      preview.padSets=structuredClone(game.padSets);
      preview.physics.setPads(preview.slots);
      preview.physics.coins=structuredClone(game.coins);
      preview.physics.nextId=game.physics.nextId;
      if (game.merge) preview.merge={...game.merge,origin:game.merge.origin.map(origin=>({
        ...origin,coin:preview.coins.find(coin=>coin.id===origin.coin.id)
      }))};
    }
    preview.permanent.automation={...preview.permanent.automation,add:true,merge:true};
    const now=Date.now();
    preview.offline.activeAt=preview.offline.through=now-hours*3600000;
    const options={efficiency:[0,10,25,25,50,50,100][stage],hours:[1,1,4,8,24,24,72][stage],
      add:stage>=3,merge:stage>=4,coin:stage>=5,pad:stage>=5,machine:stage>=5,missions:stage===6};
    const started=performance.now();
    const result=recoverOffline(preview,{offlineAdd:true,offlineMerge:true},now,options);
    $('offline-preview-time').textContent=(performance.now()-started).toFixed(1)+' ms'+(result ? '' : ' · 進行なし');
    if (result) showOffline(result,true);
  };
  bindPower(settings,schedule);
  function resumeIfAbsent() {
    const absence=(Date.now()-Math.max(game.offline.activeAt,game.offline.through))/1000;
    if (!busy && !confirming && !game.testing && !profile.blocked && !profile.offlineBlocked &&
        absence>=minimumAbsence && offlineOptions(game.modifiers).efficiency) {
      busy=true;
      location.reload();
      return true;
    }
    return false;
  }
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) {touchOnline(game);save();return;}
    if (resumeIfAbsent() || busy || confirming) return;
    touchOnline(game);
    rotateMissions(game.permanent);
  });
  if (game.offline.last && !game.offline.last.seen && !document.hidden) showOffline(game.offline.last);
  addEventListener('pagehide',()=>{ if (!document.hidden) touchOnline(game); save(); });
  setInterval(save,10000);
  if (!document.hidden) {save();refresh();}
  try{
    const arrival=JSON.parse(sessionStorage.getItem('bounce-lab.arrival'));
    if(arrival){
      sessionStorage.removeItem('bounce-lab.arrival');
      if(arrival.run===game.runId){
        document.querySelector('main').classList.add('arrival');
        const unlocked=game.permanent.chambers.filter(id=>!arrival.prior.includes(id)).map(id=>cabinets[id].label);
        celebrate('ASCENSION  ·  +'+arrival.points+' SP'+(unlocked.length?'  ·  '+unlocked.join('・')+' を解放':''),'rise');
      }
    }
  }catch{} 
  return {refresh,sound,schedule,resumeIfAbsent,paused:()=>busy || !!confirming || !!profile.offlineBlocked || document.hidden};
}
