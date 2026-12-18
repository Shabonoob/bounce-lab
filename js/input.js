import { padAnchor } from './pad-geometry.js';
import { cabinets, defaults, economy, height, width } from './config.js';

import { formatMoney } from './money.js';

const $ = id => document.getElementById(id);

const controls = [
  ['gravity','重力',120,1050,5],['wall','壁の反発係数',0.40,1.14,0.01],
  ['pad','パッドの反発係数',0.55,1.35,0.01],['fan','ファンの反発力',200,720,5],
  ['bounce','最低跳躍速度',30,260,1],['maxSpeed','最大速度',480,1100,5],
  ['friction','接線方向の摩擦',0,0.30,0.001],['jitter','反射角の変動',0,0.15,0.001],
  ['pairSpeed','コイン間の接近速度',40,440,5],['pairAngle','コイン間の入射条件',0.1,0.95,0.01],
  ['radius','壁・パッド用半径',6,14,0.5],['pairRadius','コイン間の判定半径',5,13,0.5],
  ['coinSize','コインの描画半径',6,19,0.5],['spin','見た目の回転速度',0,3,0.05],
  ['hz','物理ステップ / 秒',60,240,15]
];

function setText(element,value) {
  const label=String(value);
  if (element.textContent!==label) {
    element.textContent=label;
    if(element.id==='cash' || element.id==='lifetime' || element.id.endsWith('-price'))sizeMoney(element,label);
  }
}

// cqw scales along with the available column even after rotation.
const meter=document.createElement('canvas').getContext('2d');
function sizeMoney(el,label){
  const cash=el.id==='cash',rate=el.id==='income',total=el.id==='lifetime';
  meter.font=cash?'900 100px "Arial Black", Arial, sans-serif':'bold 100px Arial, sans-serif';
  const units=meter.measureText(label).width/100+(rate?1:0);
  el.style.setProperty('--fit',( (cash?92:rate||total?73:95)/Math.max(1,units) ).toFixed(2)+'cqw');
}

export class Input {
  constructor(game,view) {
    this.game = game;
    this.view = view;
    this.placing = false;
    this.toastUntil = 0;
    this.debug = $('debug');
    this.padButton = $('add-pad');
    this.coinButton = $('add-coin');
    this.mergeButton = $('merge');

    this.padButton.addEventListener('click',() => this.place(!this.placing));
    $('cancel').addEventListener('click',() => { this.place(false); this.padButton.focus(); });
    this.coinButton.addEventListener('click',() => {
      if (game.buyCoin()) this.refresh();
    });
    this.mergeButton.addEventListener('click',() => {
      if (game.startMerge()) this.refresh();
    });
    $('settings').addEventListener('click',() => { this.place(false); this.debug.showModal(); });
    $('close').addEventListener('click',() => this.debug.close());
    this.initDebug();
    this.refresh();
  }

  place(enabled) {
    if (enabled && !this.game.canAddPad) return;
    this.placing = enabled;
    $('placement').hidden = $('slots').hidden = !enabled;
    this.padButton.setAttribute('aria-pressed',enabled);
    if (!enabled) return;
    $('slots').replaceChildren(...this.game.availablePads().map(slot => {
      const button = document.createElement('button');
      button.className = 'slot-button';
      button.type = 'button';
      button.textContent = '+';
      const anchor=padAnchor(this.game.cabinet,slot);
      button.style.left = (anchor.x/width*100)+'%';
      button.style.top = (anchor.y/height*100)+'%';
      if (slot.side) {
        button.style.left = 'calc(50% + '+(slot.side*34)+'px)';
        button.style.top = ((slot.y+14)/height*100)+'%';
      }
      button.title = slot.label;
      button.setAttribute('aria-label',slot.label+'にパッドを設置');
      button.addEventListener('click',() => {
        if (!this.game.buyPad(slot.id)) return;
        this.place(false);
        this.view.drawMachine();
        const unlocked = !slot.side && this.game.availablePads().some(item => item.side);
        this.toast(unlocked ? '中央ブロックの下側にパッドを設置できます' : slot.label+'にパッドを設置');
        this.refresh();
        if (this.padButton.disabled) this.coinButton.focus();
        else this.padButton.focus();
      });
      return button;
    }));
  }

  toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    this.toastUntil = performance.now()+1700;
  }

  money(value) { return formatMoney(value,this.view.scientific); }

  refresh() {
    const g = this.game;
    setText($('cash'),this.money(g.cash));
    setText($('lifetime'),this.money(g.lifetime));
    setText($('count'),g.normalCount);
    setText($('top-tier'),'T'+g.highest);
    setText($('pad-count'),g.slots.length);
    setText($('minimum'),'T'+g.minimum);
    $('mode-label').hidden=!g.testing;
    setText($('mode-label'),'検証中');
    $('reset-run').disabled = !g.testing;
    $('test-return').disabled = !g.testing || !g.coins.some(c => c.state === 'active' && c.entered);
    if (this.placing && !g.canAddPad) this.place(false);
    this.coinButton.disabled = !g.canAddCoin;
    this.padButton.disabled = !g.canAddPad;
    const pair = g.findPair();
    const price = pair ? g.mergePrice(pair[0].tier) : null;
    this.mergeButton.disabled = !g.canBuy(price,g.testing);
    const mergeTier=pair?.[0].tier;
    const pairLabel=mergeTier && !g.merge ? (mergeTier>=1000 ? '' : 'T'+mergeTier+' ')+'→ T'+(mergeTier+1) : '';
    setText($('merge-tier'),pairLabel);
    setText($('merge-price'),g.merge ? '合成中' : pair ? g.testing ? '無料' : this.money(price) : '同Tier 2枚');
    for(const [id,cost] of [['add-coin',g.coinPrice],['add-pad',g.padPrice],['merge',price]]) {
      const button=$(id);
      const progress=button.disabled && cost && cost.cmp(0)>0 && g.cash.cmp(cost)<0 ?
        Math.min(99,Math.floor(Number(g.cash.div(cost).toString())*100)) : 0;
      const fill=progress+'%';
      if(button.style.getPropertyValue('--fill')!==fill)button.style.setProperty('--fill',fill);
    }
    const pack=g.cardEngine.purchaseSize();
    const possibleThird=pack===2 && g.normalCount+2<economy.coinLimit && g.cardEngine.all('MACHINES').find(card=>card.id==='M04')?.values.chance>0;
    setText($('coin-batch'),pack>1 ? (possibleThird?'2〜3':pack)+'枚' : '');
    setText($('coin-price'),pack===0 ? '枚数上限' : g.testing ? '無料' : this.money(g.coinPrice));
    $('add-coin').title = pack===0 ? '通常コインの上限に達しました' : g.canAddCoin ? 'コインを購入' : 'Cash不足';
    $('merge').title = pair ? g.canBuy(price,g.testing) ? '表示されたペアを合成' : 'Cash不足' : '合成できるペアなし';
    setText($('pad-price'),g.slots.length >= g.cabinet.slots.length ? '設置済み' : g.testing || g.freePad ? '無料' : this.money(g.padPrice));
  }

  initDebug() {
    const game = this.game;
    const params = game.physics.params;
    for (const amount of [1,10,30,50]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = amount;
      button.disabled = true;
      button.addEventListener('click',() => {
        if (!game.testing) return;
        game.finishMerge();
        const specials = game.cardEngine.specials;
        if (specials.length) game.physics.coins = game.coins.filter(coin=>coin.type!=='special');
        const difference = amount-game.coins.length;
        if (difference < 0) game.coins.splice(amount);
        for (let n=0;n<difference;n++) game.spawnFreeCoin('debug');
        game.coins.push(...specials);
        game.resetMetrics();
        this.view.changeCabinet();
        this.refresh();
      });
      $('load-buttons').append(button);
    }

    const notation = $('scientific');
    notation.checked = this.view.scientific;
    notation.addEventListener('change',() => {
      this.view.scientific = notation.checked;
      if (this.lastFPS) this.measure(performance.now(),this.lastFPS);
      else this.refresh();
    });
    $('export-economy').addEventListener('click',() => {
      const blob = new Blob([JSON.stringify(game.telemetry(),null,2)],{type:'application/json'});
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'bounce-lab-economy.json';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    $('reset-run').addEventListener('click',() => {
      if (!game.testing || !confirm('今回の周回をリセットしますか？')) return;
      game.resetRun();
      this.view.poses.clear();
      this.view.changeCabinet();
      this.refresh();
    });

    $('test-return').addEventListener('click',() => {
      const coin = game.coins.find(c => c.state === 'active' && c.entered);
      if (!game.testing || !coin) return;
      game.physics.queue(coin);
      this.debug.close();
      this.refresh();
    });

    $('testing').addEventListener('change',event => {
      game.testing = event.target.checked;
      for (const button of $('load-buttons').children) button.disabled = !game.testing;
      this.refresh();
    });

    for (const [key,label,min,max,step] of controls) {
      const row = document.createElement('div');
      row.className = 'setting';
      const caption = document.createElement('label');
      caption.htmlFor = 'parameter-'+key;
      caption.textContent = label;
      const range = document.createElement('input');
      Object.assign(range,{type:'range',id:caption.htmlFor,min,max,step,value:params[key]});
      const output = document.createElement('output');
      const update = () => { params[key] = +range.value; output.value = range.value; };
      range.addEventListener('input',update);
      output.value = params[key];
      row.append(caption,range,output);
      $('parameters').append(row);
    }

    $('pair-mode').value = params.pairMode;
    $('pair-mode').addEventListener('change',event => { params.pairMode = event.target.value; });
    $('restore').addEventListener('click',() => {
      Object.assign(params,defaults);
      for (const [key] of controls) {
        const range = $('parameter-'+key);
        range.value = params[key];
        range.dispatchEvent(new Event('input'));
      }
      $('pair-mode').value = params.pairMode;
    });
  }

  measure(now,fps) {
    this.lastFPS = fps;
    this.refresh();
    if (now >= this.toastUntil) $('toast').hidden = true;
    const game = this.game, {short,long,minute} = game.rates();
    const income=$('income').firstChild;
    const incomeLabel=this.money(long.income);
    if (income.nodeValue!==incomeLabel) {
      income.nodeValue=incomeLabel;
      sizeMoney($('income'),incomeLabel);
    }
    if (!this.debug.open || document.documentElement.dataset.dev !== 'true') return;
    $('render-mode').textContent = this.view.mode+' · '+cabinets[game.key].label;
    const m = game.metrics;
    $('economy-summary').textContent = '最高T'+game.highest+' · '+Math.floor(game.elapsed)+'秒 · 60秒平均 '+this.money(minute.income)+'/s';
    const rows = [
      ['FPS',fps.short,fps.long,null,0],['コイン枚数',game.coins.length,fps.coins,null,0],
      ['収益 / 秒',this.money(short.income),this.money(long.income),this.money(m.income)],['衝突 / 枚 / 秒',short.perCoin,long.perCoin,null],
      ['パッド衝突 / 秒',short.pad,long.pad,m.pad],
      ...game.cabinet.slots.filter(slot => game.slots.includes(slot.id)).map(slot =>
        ['・'+slot.label,short.slots[slot.id],long.slots[slot.id],m.slots[slot.id] ?? 0]),
      ['ファン衝突 / 秒',short.fan,long.fan,m.fan],['コイン間衝突 / 秒',short.pair,long.pair,m.pair],
      ['停滞復帰 / 秒',short.unstick,long.unstick,m.unstick],['再投入 / 秒',short.reinsert,long.reinsert,m.reinsert]
    ];
    const table=$('metrics');
    while (table.children.length>rows.length) table.lastElementChild.remove();
    for (const [index,[label,a,b,total,places=2]] of rows.entries()) {
      let row=table.children[index];
      if (!row) {
        row=table.insertRow();
        for (let column=0;column<4;column++) row.insertCell();
      }
      const values=[label,typeof a==='number' ? a.toFixed(places) : a,typeof b==='number' ? b.toFixed(places) : b,total ?? '—'];
      for (const [column,value] of values.entries()) setText(row.cells[column],value);
    }
    $('fan-split').textContent = game.key === 'heart' ? 'ファン反射　右 '+(m.right+m.left ?
      Math.round(m.right/(m.right+m.left)*100)+'%（'+m.right+'/'+(m.right+m.left)+' 回）' : '計測中') : '';
  }
}
