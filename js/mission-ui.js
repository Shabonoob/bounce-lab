import { icon } from './art.js';
import { celebrate } from './interface.js';
import { cards } from './cards.js';
import { assess, claimMilestone, milestoneGroups, pendingMilestones, syncMilestones, visibleMilestones } from './milestones.js';
import { missionsById, missionAccess, rotateMissions, claimRewards, claims, reroll } from './missions.js';

const $=id=>document.getElementById(id);
const duration=ms=>{
  const minutes=Math.max(0,Math.ceil(ms/60000));
  const hours=Math.floor(minutes/60);
  return hours>=24 ? Math.floor(hours/24)+'日 '+hours%24+'時間' :
    hours>=1 ? hours+'時間 '+minutes%60+'分' : minutes+'分';
};
export function bindMissions(game,commit,save) {
  let tab='daily', groupName='Growth', signature='', busy=false;
  const enabled=()=>missionAccess(game.permanent);
  const tabs=$('mission-tabs'), groups=$('milestone-groups');
  for (const group of milestoneGroups) {
    const button=document.createElement('button');
    button.textContent=group;
    button.dataset.group=group;
    button.onclick=()=>{groupName=group;draw(true);};
    groups.append(button);
  }
  function draw(force=false) {
    const account=game.permanent;
    const button=$('missions-tab');
    if(button.disabled!==!enabled())button.disabled=!enabled();
    if (!enabled()) return;
    if (rotateMissions(account)) save();
    if (syncMilestones(account)) save();
    const due=claims(account);
    const anyDue=due.length>0 || pendingMilestones(account).length>0;
    button.classList.toggle('mission-ready',anyDue);
    button.setAttribute('aria-label',anyDue ? 'MISSIONS · 未受取あり' : 'MISSIONS');
    if (!$('missions').open && !force) return;
    $('mission-gems').textContent=account.gems+' Gem';
    const permanent=tab==='milestones';
    $('claim-all').hidden=permanent;
    $('claim-all').disabled=busy || game.testing || !due.length;
    $('claim-all').textContent=due.length ? '一括受取 · '+due.reduce((sum,row)=>sum+row.reward,0)+' Gem' : '一括受取';
    for (const item of tabs.children) item.setAttribute('aria-pressed',String(item.dataset.period===tab));
    groups.hidden=!permanent;
    if (permanent) {
      $('mission-window').textContent='達成 '+Object.keys(account.endgame.milestones).length+'件';
      $('mission-backlog').hidden=true;
      for (const button of groups.children) button.setAttribute('aria-pressed',String(button.dataset.group===groupName));
      const rows=visibleMilestones(account,groupName).map(def=>({def,state:account.endgame.milestones[def.id],result:assess(account,def)}));
      const key=JSON.stringify([groupName,rows,busy,game.testing]);
      if (key!==signature || force) {
        signature=key;
        $('mission-list').replaceChildren(...rows.map(row=>milestoneRow(row)));
      }
      return;
    }
    const group=account.missionBook[tab];
    $('mission-window').textContent=group ? '更新まで '+duration(group.end-Date.now())+
      (group.changed ? ' · 変更済み' : ' · 無料変更 1回') : '恒久ミッションは準備中です。';
    const backlog=account.missionBook.backlog;
    const key=JSON.stringify([tab,group,backlog,busy]);
    if (key===signature && !force) return;
    signature=key;
    $('mission-list').replaceChildren(...(group?.items ?? []).map(row=>missionRow(row,tab,group.changed)));
    $('mission-backlog').hidden=!backlog.length;
    $('backlog-list').replaceChildren(...backlog.map(row=>missionRow(row,null,true)));
  }
  async function change(action) {
    if (busy) return;
    busy=true;
    const before=game.permanent.gems;
    try {
      if(await commit(action) && game.permanent.gems>before)celebrate('+'+(game.permanent.gems-before)+' Gem','gem');
    }
    finally { busy=false; draw(true); }
  }
  function missionRow(row,kind,changed) {
    const box=document.createElement('article'), title=document.createElement('strong');
    const bar=document.createElement('progress'), status=document.createElement('small');
    const actions=document.createElement('div');
    const claim=document.createElement('button');
    box.className='mission-row';
    title.textContent=missionsById[row.def].title;
    bar.max=row.target;
    bar.value=row.progress;
    bar.setAttribute('aria-label',title.textContent+'の進捗');
    status.textContent=row.progress.toLocaleString('ja-JP')+' / '+row.target.toLocaleString('ja-JP')+' · '+row.reward+' Gem';
    claim.disabled=busy || game.testing || row.received || row.progress<row.target;
    claim.textContent=row.received ? '受取済み' : '受け取る';
    claim.onclick=()=>change(a=>claimRewards(a,row.id)>0);
    actions.append(claim);
    if (kind && !row.received && row.progress<row.target) {
      const swap=document.createElement('button');
      swap.textContent='変更';
      swap.disabled=busy || game.testing || changed;
      swap.onclick=()=>change(a=>reroll(a,kind,row.id));
      actions.append(swap);
    }
    const done=row.progress>=row.target;
    box.classList.add(row.received?'claimed':done?'earned':'active');
    title.insertAdjacentHTML('afterbegin',icon(done?'check':'missions'));
    if(!done)claim.textContent='進行中';
    box.append(title,bar,status,actions);
    return box;
  }
  function milestoneRow({def,state,result}) {
    const box=document.createElement('article'), title=document.createElement('strong');
    const progress=document.createElement('small'), reward=document.createElement('small'), button=document.createElement('button');
    box.className='mission-row';
    title.textContent=def.title;
    progress.textContent=[def.description,result.progress.map(c=>Math.min(c.value,c.target)+' / '+c.target).join(def.mode==='or' ? ' または ' : ' ・ '),
      state ? new Date(state.at).toLocaleDateString('ja-JP')+' 達成確認' : ''].filter(Boolean).join(' · ');
    reward.textContent=def.rewards.map(r=>r.kind==='gem' ? r.count+' Gem' :
      r.id+' Packの解放＋初回パック').join(' ・ ');
    button.disabled=busy || game.testing || !state || state.claimed;
    button.textContent=state?.claimed ? '受取済み' : game.testing ? '検証中' : '受け取る';
    button.dataset.milestone=def.id;
    button.onclick=async()=>{
      const prior=game.permanent.endgame.legendaryOrder;
      await change(a=>claimMilestone(a,def.id));
      const orderId=game.permanent.endgame.legendaryOrder;
      if (!prior && orderId) {
        const order=game.permanent.packBook.orders.find(order=>order.id===orderId);
        game.emit({kind:'cardPackUnlocked',id:order.pack});
        celebrate(order.pack+' Pack を解放','collections');
        for (const row of order.results) game.cardEngine.emit('cardAcquired',cards[row.card],{source:def.id,fresh:row.fresh});
      }
    };
    box.classList.add('milestone',state?.claimed?'claimed':state?'earned':'active');
    title.insertAdjacentHTML('afterbegin',icon(state?.claimed?'check':'crown'));
    if(!state && !game.testing)button.textContent='進行中';
    const bar=document.createElement('progress');
    const fractions=result.progress.map(c=>Math.min(1,c.value/c.target));
    bar.value=def.mode==='or'?Math.max(...fractions):fractions.reduce((s,v)=>s+v,0)/fractions.length;
    bar.setAttribute('aria-label',def.title+'の進捗');
    box.append(title,bar,progress,reward,button);
    return box;
  }
  $('missions-tab').onclick=()=>{ $('missions').showModal(); draw(true); };
  for (const item of tabs.children) item.onclick=()=>{tab=item.dataset.period;draw(true);};
  $('claim-all').onclick=()=>change(a=>claimRewards(a)>0);
  return draw;
}
