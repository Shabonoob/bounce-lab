import { celebrate } from './interface.js';
import { bindCamera, drawNode } from './tree-map.js';
import { missingRoute, requirementsFor, skills, byId, level, skillCost, skillStatus, purchaseSkill, skillEffects } from './skills.js';
import { cabinets } from './config.js';
import { formatMoney } from './money.js';

const $ = id=>document.getElementById(id);
const labels = {hidden:'未発見',locked:'未解放',available:'取得可能',unaffordable:'SP不足',acquired:'取得済み',upgradeable:'強化可能',coming:'今後解放'};
const points = (amount,scientific)=>formatMoney(amount,scientific).replace('$','')+' SP';

export function bindTree(game,settings,commit) {
  const viewport = $('tree-viewport'), map = $('tree-map');
  let selected = 'R00', pending = false, last = null;
  function select(id) {
    selected=id;
    for (const item of map.querySelectorAll('button')) item.setAttribute('aria-pressed',String(item.dataset.skill===id));
    details();
  }
  const camera=bindCamera(viewport,map,settings,select);

  const account = ()=>game.debugSkills ? {...game.permanent,sandboxSkills:game.debugSkills} : game.permanent;
  function condition(node,a) {
    const conditions = [];
    const parents = node.parents.map(id=>(level(a,id) ? '✓ ' : '○ ')+id+' '+byId[id].name);
    if (parents.length) conditions.push('前提 '+parents.join(node.mode==='or' ? ' OR ' : ' AND '));
    const gaps = missingRoute(a,node).filter(id=>!node.parents.includes(id));
    if (gaps.length && !level(a,node.id)) conditions.push('メインルート '+gaps.join(' → '));
    if (a.ascensions<node.ascensions) conditions.push('アセンション'+node.ascensions+'回');
    if (a.highest<node.tier) conditions.push('最高Tier '+node.tier);
    if (a.spent<node.spent) conditions.push('累計消費'+node.spent+' SP');
    conditions.push(...requirementsFor(a,node));
    return conditions.join(' ／ ');
  }
  function details() {
    const a=account(), node=byId[selected], status=skillStatus(a,node), n=level(a,node.id);
    const hidden=status==='hidden';
    $('node-name').parentElement.style.setProperty('--accent',map.querySelector('[data-skill="'+selected+'"]')?.style.getPropertyValue('--branch') || '#ffde77');
    $('node-name').textContent = hidden ? '未発見' : node.name;
    $('node-level').textContent = hidden ? '' : 'Lv '+n+' / '+(Number.isFinite(node.max) ? node.max : '∞')+' · '+labels[status];
    $('node-effect').textContent = hidden ? '' : node.description+' · '+(node.timing==='next' ? '次の周回から' : '取得後すぐ');
    const numeric = ['coin','bounce','global','mastery','addDiscount','mergeDiscount','padDiscount','startingCoins','startingTier'].includes(node.key);
    const show = value => typeof value==='number' ? String(value) : value.toString().replace(/^(\d+(?:\.\d{0,5})?).{5,}$/,'$1…');
    const before = numeric ? skillEffects(a)[node.key] : null;
    const after = numeric && n<node.max ? skillEffects({...a,skills:{...a.skills,[node.id]:n+1},sandboxSkills:undefined})[node.key] : null;
    $('node-condition').textContent = hidden ? '' : [numeric ? '現在 '+show(before)+(after===null ? '' : ' → 取得後 '+show(after)) : '',
      condition(node,a),status==='coming' ? '関連機能の実装後に取得できます' : ''].filter(Boolean).join(' ／ ');
    $('node-buy').disabled = pending || !!game.debugSkills || !['available','upgradeable'].includes(status);
    $('node-buy').textContent = hidden || n>=node.max || status==='coming' ? labels[status] : points(skillCost(node,n),settings.scientific)+' で取得';
  }
  function render() {
    const a = account();
    const finite = skills.filter(s=>s.implemented && Number.isFinite(s.max));
    $('balance').textContent = a.skillPoints;
    $('tree-progress').textContent = (game.debugSkills ? '検証用の構成 · ' : '')+
      '取得 '+skills.filter(s=>level(a,s.id)>0).length+'種 · 有限スキル '+finite.filter(s=>level(a,s.id)>=s.max).length+' / '+finite.length;
    map.replaceChildren();
    for (const node of skills) drawNode(map,node,a,selected,last,id=>{
      select(id);
      camera.focus(id);
    });
    last=null;
    details();
  }
  $('node-buy').onclick = async ()=>{
    const proposed=purchaseSkill(game.permanent,selected);
    if (!proposed || pending || game.debugSkills) return;
    pending=true;
    details();
    const id = selected;
    if (await commit(proposed,id)) {
      last=id;
      const node=byId[id];
      const primary=node.branch==='D'||node.branch==='T'||node.branch==='A'||node.prices[0]>=8;
      if(primary)celebrate(node.branch==='D'?node.description+' を解放':node.name+' を取得',node.branch);
    }
    pending=false;
    render();
    map.querySelector('[data-skill="'+id+'"]')?.focus({preventScroll:true});
  };
  return ()=>{
    const unlocked = game.permanent.features.includes('skillTree');
    $('tree-content').hidden = !unlocked;
    $('skill-status').hidden = unlocked;
    $('skill-history').hidden = !unlocked;
    $('balance').textContent = game.permanent.skillPoints;
    $('skill-status').textContent = '初回アセンションでスキルツリーを解放';
    if (unlocked) {
      $('records').replaceChildren(...game.permanent.records.slice(-10).reverse().map(record=>{
        const row = document.createElement('p');
        row.textContent = new Date(record.endedAt).toLocaleDateString('ja-JP')+'　'+cabinets[record.cabinet].label+
          '　T'+record.highest+'　'+formatMoney(record.lifetime,settings.scientific)+'　+'+record.points+' SP';
        return row;
      }));
      render();
      camera.open();
    }
  };
}
