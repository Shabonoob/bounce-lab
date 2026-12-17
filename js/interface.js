import { buttonArt, icon, wordmark } from './art.js';
import { mountSky } from './sky.js';
import { chambers } from './visual-theme.js';
import { cabinets } from './config.js';

const $=id=>document.getElementById(id);
const pages=['skills','missions',null,'collections','chambers'];
const symbols=['upgrades','missions','play','collections','chambers'];
const labels={ascension:'rise','confirm-ascension':'rise','offline-result':'clock',production:'settings',debug:'settings',opening:'collections'};
let noticeTimer;

export function celebrate(text,mark='star') {
  const dialogs=document.querySelectorAll('dialog[open]');
  const target=dialogs[dialogs.length-1]?.querySelector('header') ?? $('arena');
  const banner=$('celebrate') ?? document.createElement('div');
  banner.id='celebrate';
  banner.setAttribute('role','status');
  banner.innerHTML=icon(mark);
  banner.append(document.createTextNode(text));
  target.append(banner);
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>banner.remove(),2400);
}

export function bindInterface(game) {
  mountSky();
  $('tree-content').after($('skill-history'));
  document.querySelector('h1').innerHTML=wordmark();
  for(const el of document.querySelectorAll('[data-icon]'))el.outerHTML=icon(el.dataset.icon);
  for(const type of ['pad','coin','merge'])document.querySelector('.'+type+'-symbol').innerHTML=buttonArt(type);
  for(const dialog of document.querySelectorAll('dialog')){
    const title=dialog.querySelector('h2');
    title.insertAdjacentHTML('beforebegin',icon(labels[dialog.id] ?? symbols[pages.indexOf(dialog.id)]));
    if(!title.id)title.id=dialog.id+'-title';
    dialog.setAttribute('aria-labelledby',title.id);
    const close=dialog.querySelector('header button');
    if(close){close.setAttribute('aria-label','閉じる');close.innerHTML=icon('close');}
    dialog.addEventListener('close',()=>{
      dialog.scrollTop=0;
      const panel=dialog.querySelector('.panel,.tree-panel');
      if(panel)panel.scrollTop=0;
    });
  }
  const original=document.querySelector('main .sections');
  const tabs=[...original.children];
  tabs.forEach((button,i)=>button.insertAdjacentHTML('afterbegin',icon(symbols[i])));
  const bars=[];
  pages.forEach((id,index)=>{
    if(!id)return;
    const panel=$(id);
    panel.classList.add('page');
    const nav=original.cloneNode(true);
    for(const [i,b] of [...nav.children].entries()){
      b.removeAttribute('id');
      b.removeAttribute('aria-current');
      if(index===i)b.setAttribute('aria-current','page');
      b.onclick=()=>{
        if(index===i)return;
        panel.close();
        if(pages[i])tabs[i].click();
      };
    }
    panel.append(nav);
    bars.push(nav);
  });
  function syncNav() {
    for(const bar of bars)tabs.forEach((tab,i)=>{
      const b=bar.children[i];
      b.disabled=tab.disabled;
      b.className=tab.className;
      b.setAttribute('aria-label',tab.getAttribute('aria-label')||tab.textContent);
    });
  }
  new MutationObserver(syncNav).observe(original,{subtree:true,attributes:true,attributeFilter:['class','disabled']});
  tabs[2].onclick=()=>{ if(!$('slots').hidden)$('cancel').click(); };
  const known=new Set(game.permanent.chambers);
  let key,unlocked;
  function refresh(){
    if(game.key!==key){
      key=game.key;
      $('model').textContent='BL–'+chambers[key].plate;
      document.documentElement.style.setProperty('--light',chambers[key].light);
    }
    const active=game.permanent.features.includes('skillTree');
    if(active!==unlocked) {
      unlocked=active;
      tabs[0].classList.toggle('locked',!active);
      tabs[0].title=active?'スキル銀河':'初回アセンションで解放';
      syncNav();
    }
    for(const id of game.permanent.chambers)if(!known.has(id)){
      known.add(id);
      celebrate(cabinets[id].label+' を解放','chambers');
    }
  }
  refresh();
  return refresh;
}