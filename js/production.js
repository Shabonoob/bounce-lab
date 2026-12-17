import { validateAutomation } from './save.js';
const $ = id=>document.getElementById(id);

export function bindProduction(game,input,save) {
  for (const count of [5,10]) {
    $('bulk'+count).onclick = ()=>{
      if (game.modifiers.bulk) game.buyCoins(count);
      input.refresh();
      save();
    };
  }
  $('bulk-max').onclick=()=>{
    if (!game.modifiers.maxBuy || !game.canAddCoin) return;
    const cash=game.cash;
    const before=game.normalCount;
    const bought=game.buyCoins(game.config.coinLimit);
    if (bought) input.toast((game.normalCount-before)+'枚を購入 · '+input.money(cash.sub(game.cash)));
    input.refresh();
    save();
  };
  $('merge-chain').onclick = ()=>{
    if (game.chainActive) game.chainActive = false;
    else if (game.modifiers.chain) game.chainActive = Boolean(game.merge || game.startMerge());
    input.refresh();
  };
  let timer, held = false;
  const coin = $('add-coin');
  function stop() {
    clearTimeout(timer);
    timer=null;
  }
  coin.addEventListener('pointerdown',e=>{
    held=false;
    if (!game.modifiers.hold || coin.disabled || e.button!==0) return;
    const repeat = ()=>{
      if (document.hidden || !game.modifiers.hold || document.querySelector('dialog[open]')) return;
      held=true;
      game.buyCoin();
      input.refresh();
      save();
      timer=setTimeout(repeat,160);
    };
    timer=setTimeout(repeat,350);
  });
  for (const event of ['pointerup','pointercancel','blur']) window.addEventListener(event,stop);
  document.addEventListener('visibilitychange',stop);
  coin.addEventListener('click',e=>{
    if (held && e.detail) {
      held=false;
      e.stopImmediatePropagation();
    }
  },true);
  $('auto-config').onclick = ()=>{
    const a = game.permanent.automation;
    $('auto-add').checked = a.add;
    $('auto-merge').checked = a.merge;
    $('auto-priority').value = a.priority;
    $('auto-budget').value = a.budget;
    $('auto-reserve').value = a.reserve;
    $('auto-target').value = a.target;
    $('production').showModal();
  };
  $('production').onchange = ()=>{
    const next = {
      add:$('auto-add').checked,merge:$('auto-merge').checked,priority:$('auto-priority').value,
      budget:$('auto-budget').value.trim() || '0',reserve:$('auto-reserve').value.trim() || '0',
      target:$('auto-target').valueAsNumber
    };
    try { validateAutomation(next); }
    catch { alert('予算と温存額には非負の数値を、目標枚数には1〜100の整数を入力してください。'); return; }
    game.permanent.automation = next;
    save();
  };
  return ()=>{
    const m = game.modifiers;
    $('production-tools').hidden = !(m.bulk || m.chain || m.autoAdd || m.autoMerge);
    $('bulk-max').hidden=!m.maxBuy;
    $('bulk-max').disabled=!game.canAddCoin;
    $('bulk5').hidden = $('bulk10').hidden = !m.bulk;
    $('bulk5').disabled = $('bulk10').disabled = !game.canAddCoin;
    $('merge-chain').hidden = !m.chain;
    $('merge-chain').textContent = game.chainActive ? 'CHAIN 停止' : 'MERGE CHAIN';
    $('auto-config').classList.toggle('running',!!(m.autoAdd && game.permanent.automation.add || m.autoMerge && game.permanent.automation.merge));
    $('merge-chain').classList.toggle('running',!!game.chainActive);
    $('auto-config').hidden = !(m.autoAdd || m.autoMerge);
    $('auto-add-row').hidden = !m.autoAdd;
    $('auto-merge-row').hidden = !m.autoMerge;
    $('smart-options').hidden = !m.smart;
    if ($('production').open) $('auto-spent').textContent = '今周回の自動操作支出 '+input.money(game.autoSpent);
  };
}
