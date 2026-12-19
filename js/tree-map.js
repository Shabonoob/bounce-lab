import { icon as emblem, svg } from './art.js';
import { stars } from './sky.js';
import { mainRoute, branches, level, skillStatus } from './skills.js';

export const positions = {
  R00:[691,83],
  P01:[623,231], P02:[492,335], P03:[484,135], P04:[338,383],
  P05:[329,105], P06:[194,329], P07:[166,136], P08:[69,245],
  E01:[763,370], E02:[872,215], E03:[956,362], E04:[1003,112],
  E05:[906,495], E06:[1073,467], E07:[1120,308], E08:[1167,92], E09:[1291,228], E10:[824,94],
  H01:[689,540], H02:[848,624], H03:[992,739], H04:[1157,819],
  H05:[1134,602], H06:[1294,711], H07:[1294,500],
  A01:[556,679], A02:[405,565], A03:[425,797], A04:[237,536],
  A05:[279,868], A06:[139,717], A07:[95,933],
  A08:[413,447], T01:[1470,525], T02:[1608,463], T03:[1500,668], T04:[1600,747],
  T05:[1727,450], T06:[1843,521], T07:[1740,743], T08:[1810,305], T09:[1960,208],
  T10:[1983,334], T11:[1980,553], T12:[2112,273], T13:[2150,640],
  D01:[690,845], D02:[827,949], D03:[989,934], D04:[1150,1003]
};
// Waypoints keep long cross-branch links clear of unrelated hit targets.
const detours={
  'P07-T01':[[166,18],[1388,18],[1388,478]],
  'A06-T01':[[24,754],[24,1062],[1385,1062],[1385,585]],
  'A04-T05':[[333,499],[465,499],[535,438],[835,438],[1001,408],[1658,408]],
  'A05-T06':[[365,973],[610,973],[720,1017],[1052,1017],[1110,920],[1308,920],[1470,850],[1832,850]],
  'D01-T09':[[970,845],[1084,730],[1202,640],[1342,614],[1430,405],[1550,300],[1720,234]],
  'D02-T10':[[907,882],[1010,879],[1240,876],[1380,800],[1544,827],[1690,823],[1676,607],[1750,555],[1810,408]],
  'D03-T11':[[1110,940],[1308,940],[1450,871],[1840,871]],
  'T09-T13':[[2029,230],[2050,346],[2113,423]]
};
export function edgePath(parent,id) {
  return [positions[parent],...(detours[parent+'-'+id] ?? []),positions[id]];
}
const width = 2250, height = 1100;
const large = new Set(['T01','T06','T13','P07','E09','H05','H07','A04','A05','A06','A07','D04']);
const colors = Object.fromEntries(branches.map(([id,name,icon,color])=>[id,{name,icon,color}]));
colors.R = {name:'START',icon:'✦',color:'#d9fff3'};

export function bindCamera(viewport,map,settings,select) {
  const space = map.parentElement;
  // One quiet star field stays registered to the graph through camera changes.
  const dust=svg(stars(width,height,1700,3071),'0 0 '+width+' '+height);
  map.style.setProperty('--dust','url("data:image/svg+xml,'+encodeURIComponent(dust)+'")');
  // Coordinates from the former column layout use a different origin.
  if (settings.tree?.layout!==2) settings.tree = {layout:2,zoom:1,x:0,y:0,home:true};
  const prefs = settings.tree;
  const fit = ()=>Math.max(0.05,Math.min(viewport.clientWidth/width,viewport.clientHeight/height));
  let scale = prefs.zoom;
  function apply(value,x,y,anchorX=viewport.clientWidth/2,anchorY=viewport.clientHeight/2) {
    scale = Math.max(fit(),Math.min(2,value));
    prefs.zoom = scale;
    map.style.transform = 'scale('+scale+')';
    map.classList.toggle('atlas',scale<0.55);
    space.style.marginTop = Math.max(0,(viewport.clientHeight-height*scale)/2)+'px';
    space.style.width = Math.ceil(width*scale)+'px';
    space.style.height = Math.ceil(height*scale)+'px';
    viewport.scrollTo(x*scale-anchorX,y*scale-anchorY);
    remember();
  }
  function remember() {
    if (!viewport.clientWidth) return;
    prefs.x=viewport.scrollLeft;
    prefs.y=Math.max(0,viewport.scrollTop);
  }
  function home() {
    select('R00');
    apply(Math.min(1,viewport.clientWidth/435),680,0,viewport.clientWidth/2,0);
  }
  function zoom(factor) {
    apply(scale*factor,(viewport.scrollLeft+viewport.clientWidth/2)/scale,(viewport.scrollTop+viewport.clientHeight/2)/scale);
  }
  document.getElementById('tree-home').onclick = home;
  document.getElementById('tree-fit').onclick = ()=>apply(fit(),width/2,height/2);
  document.getElementById('tree-in').onclick = ()=>zoom(1.32);
  document.getElementById('tree-out').onclick = ()=>zoom(1/1.32);
  viewport.onscroll = remember;
  const fingers = new Map();
  let dragged=false, pinch;
  function pair() {
    const [a,b] = fingers.values();
    const box = viewport.getBoundingClientRect();
    return {x:(a.x+b.x)/2-box.left,y:(a.y+b.y)/2-box.top,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  viewport.onpointerdown = e=>{
    if (e.button!==0 || fingers.size>=2) return;
    if (!fingers.size) dragged=false;
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    e.target.setPointerCapture(e.pointerId);
    if (fingers.size===2) {
      dragged=true;
      const center=pair();
      const offset = space.getBoundingClientRect();
      pinch={scale,d:center.d,x:((e.clientX+[...fingers.values()][0].x)/2-offset.left)/scale,
        y:((e.clientY+[...fingers.values()][0].y)/2-offset.top)/scale};
    }
  };
  viewport.onpointermove = e=>{
    const old=fingers.get(e.pointerId);
    if (!old) return;
    const dx=old.x-e.clientX, dy=old.y-e.clientY;
    if (!dragged && Math.hypot(dx,dy)<6) return;
    dragged=true;
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (fingers.size===2) {
      const center=pair();
      apply(pinch.scale*center.d/pinch.d,pinch.x,pinch.y,center.x,center.y);
    } else viewport.scrollBy(dx,dy);
  };
  viewport.onpointerup=viewport.onpointercancel=viewport.onlostpointercapture=e=>fingers.delete(e.pointerId);
  viewport.addEventListener('click',e=>{
    if (dragged && e.detail) e.stopImmediatePropagation();
  },true);
  return {
    open() {
      if (prefs.home) {
        prefs.home=false;
        home();
      } else apply(prefs.zoom,prefs.x/prefs.zoom,prefs.y/prefs.zoom,0,0);
    },
    focus(id) {
      const [x,y] = positions[id];
      if (scale<0.55) apply(0.92,x,y);
    }
  };
}

export function drawNode(map,node,account,selected,last,select) {
  const {id,branch} = node;
  const [x,y] = positions[id];
  const {name,color} = colors[branch];
  const status = skillStatus(account,node);
  const route = mainRoute.includes(id);
  for (const parent of node.parents) {
    const path=edgePath(parent,id);
    const from = level(account,parent)>0;
    const state = !node.implemented ? 'future' : from && level(account,id) ? 'lit' :
      from && ['available','upgradeable','unaffordable'].includes(status) ? 'next' : 'closed';
    const bridge=path.length>2;
    for (let i=1;i<path.length;i++) {
    const [fromX,fromY]=path[i-1], [toX,toY]=path[i];
    const line = document.createElement('span');
    line.className = 'skill-edge '+state+(route ? ' trunk' : '')+(id===last && state==='lit' ? ' ignite' : '');
    if(bridge)line.classList.add('bridge');
    line.dataset.from=parent;
    line.dataset.to=id;
    Object.assign(line.style,{left:fromX+'px',top:fromY+'px',color,width:Math.hypot(toX-fromX,toY-fromY)+'px',
      transform:'rotate('+Math.atan2(toY-fromY,toX-fromX)+'rad)'});
    map.append(line);
    }
  }
  const button = document.createElement('button');
  const shape = route ? 'gate' : node.max===Infinity ? 'repeat' : large.has(id) ? 'major' : 'minor';
  button.className='skill-node '+shape+' '+status+(id===last ? ' new-node' : '');
  button.dataset.skill=id;
  button.style.setProperty('--branch',color);
  button.style.left=x+'px';
  button.style.top=y+'px';
  button.setAttribute('aria-pressed',String(id===selected));
  const title = status==='hidden' ? '未発見' : node.name;
  button.setAttribute('aria-label',title+' '+(route ? name : id));
  const mark=document.createElement('b'), label=document.createElement('span');
  const owned=level(account,id);
  if(status==='hidden')mark.textContent='?';
  else mark.innerHTML=emblem(shape==='repeat'?'repeat':shape==='major'?'crown':branch);
  if(owned)button.classList.add('owned');
  if(branch==='T')button.classList.add('transcendent');
  label.textContent = route ? name : status==='hidden' ? '???' : id;
  button.append(mark,label);
  if (route || shape==='major') {
    const caption=document.createElement('small');
    caption.textContent=route ? id : title;
    button.append(caption);
  }
  button.onclick=()=>select(id);
  map.append(button);
}
