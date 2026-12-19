import { padAnchor } from './pad-geometry.js';
import { cards } from './cards.js';
import * as THREE from '../vendor/three.module.min.js';
import { economy, height, inlet, width } from './config.js';

import { cardColor, cardSymbols, chambers, coinColors, tierColor, tierIndex } from './visual-theme.js';
import { formatMoney } from './money.js';

import { disc, spark, gradient, drawPad, drawBelt, drawFanBlades, paintCabinet } from './cabinet.js';

let seed=14953;
const randomRange=(a,b)=>a+(b-a)*((seed=seed*16807%2147483647)/2147483647);
const faces=coinColors.concat(coinColors);
const faceIndex=tier=>tierIndex(tier)+(tier>coinColors.length?coinColors.length:0);

function mint(index) {
  const c=document.createElement('canvas');
  c.width=c.height=96;
  const ctx=c.getContext('2d'),base=faces[index],late=index>=coinColors.length;
  const metal=gradient(ctx,16,5,78,87,['#fffed7',base,'#fff',base,'#7c4266']);
  disc(ctx,48,48,46,metal,late?'#ffffff':'#fffbd8',4);
  disc(ctx,48,48,36,base,'#50265599',5);
  disc(ctx,48,48,32,null,'#ffffebc9',2);
  const n=late?8:index%3+4;
  spark(ctx,48,51,28,'#53304b99',n);
  spark(ctx,48,46,27,late?'#fff':'#fffbd2',n);
  if(late)spark(ctx,48,46,16,'#31176d');
  return c;
}
function texture(canvas){
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}
function edgeTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=128;canvas.height=16;
  const c=canvas.getContext('2d');
  c.fillStyle=gradient(c,0,0,0,16,['#ffffff','#deb595','#985977','#fff9cc']);
  c.fillRect(0,0,128,16);
  c.fillStyle='#482f675e';
  for(let x=0;x<128;x+=4)c.fillRect(x,1,1.5,14);
  return texture(canvas);
}

class Coins3D {
  constructor(host,stamps) {
    this.renderer = new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    host.append(this.renderer.domElement);
    this.renderer.setClearColor(0x000000,0);
    this.camera = new THREE.OrthographicCamera(0,width,0,-height,0.1,250);
    this.camera.position.z = 120;
    this.scene = new THREE.Scene();
    const key = new THREE.DirectionalLight(0xfff8e9,3.3);
    key.position.set(-110,80,140);
    const fill = new THREE.DirectionalLight(0x9ccaff,1.65);
    fill.position.set(140,-210,90);
    this.scene.add(new THREE.HemisphereLight(0xffffff,0xe9aeaa,2.1),key,fill);
    this.geometry = new THREE.CylinderGeometry(1,1,0.29,48);
    this.geometry.rotateX(Math.PI/2);
    const edge=edgeTexture();
    this.materials = faces.map((color,index) => {
      const cap = new THREE.MeshStandardMaterial({map:texture(stamps[index]),roughness:0.28,metalness:0.18});
      const rim = new THREE.MeshStandardMaterial({color,map:edge,roughness:0.31,metalness:0.3});
      return [rim,cap,cap];
    });
    this.transform = new THREE.Object3D();
    this.meshes = this.materials.map(material => {
      const mesh = new THREE.InstancedMesh(this.geometry,material,economy.coinLimit+2);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.scene.add(mesh);
      return mesh;
    });
  }

  resize(w,h,dpr,worldHeight) {
    this.camera.bottom=-worldHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w,h,false);
  }

  draw(coins,poses,size,alpha) {
    for (const mesh of this.meshes) mesh.count = 0;
    const transform = this.transform;
    for (const coin of coins) {
      if (coin.state === 'queued' || coin.state === 'waiting') continue;
      const mesh = this.meshes[faceIndex(coin.tier)];
      const pose = poses.get(coin.id);
      transform.position.set(coin.prevX+(coin.x-coin.prevX)*alpha,-(coin.prevY+(coin.y-coin.prevY)*alpha),0.05*(coin.id%99)+2);
      transform.rotation.set(pose.x,pose.y,pose.z);
      transform.scale.setScalar(size*pose.scale);
      transform.updateMatrix();
      mesh.setMatrixAt(mesh.count++,transform.matrix);
    }
    for(const mesh of this.meshes){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
    this.renderer.render(this.scene,this.camera);
  }
}

export class View {
  constructor(stage,machine,effects,host,game) {
    this.game = game;
    this.stage = stage;
    this.machine = machine.getContext('2d');
    this.fx = effects.getContext('2d');
    this.poses = new Map();
    this.effects = [];
    this.flashes = new Map();
    this.fallbackStamps=faces.map((_,i)=>mint(i));
    this.cooldowns=new Map();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.mode = 'Three.js / WebGL 2';
    try {
      this.coins3D = new Coins3D(host,this.fallbackStamps);
      this.coins3D.renderer.domElement.addEventListener('webglcontextlost',event => {
        event.preventDefault();
        this.mode = 'Canvas 2D（WebGL停止中）';
        host.hidden = true;
      });
      this.coins3D.renderer.domElement.addEventListener('webglcontextrestored',() => {
        this.mode = 'Three.js / WebGL 2';
        host.hidden = false;
      });
    } catch {
      this.mode = 'Canvas 2D（WebGL非対応）';
      host.hidden = true;
    }
    const arena = stage.parentElement;
    const tabs=arena.parentElement.querySelector('.sections');
    this.resize=()=>{
      const scale=Math.min(arena.clientWidth/386,arena.clientHeight/437);
      if (!scale) return;
      const w=Math.round(width*scale), h=Math.round(height*scale);
      stage.style.width=w+'px';
      stage.style.height=h+'px';
      // Extend only the coin layers. Keep the machine, controls and hit
      // targets on their original grid. The bottom nav occludes both layers.
      const extended=!!this.game.cabinet.returnY;
      const tabY=tabs.getBoundingClientRect().top;
      const bottom=tabY-stage.getBoundingClientRect().top;
      const layerHeight=extended ? Math.max(h,Math.ceil(bottom)) : h;
      this.worldHeight=height*layerHeight/h;
      this.tabY=height*bottom/h;
      arena.toggleAttribute('data-returns',extended);
      arena.style.setProperty('--drop-space',Math.max(0,tabY-arena.getBoundingClientRect().bottom)+'px');
      effects.style.height=host.style.height=layerHeight+'px';
      const dpr=Math.min(2,devicePixelRatio || 1);
      for (const ctx of [this.machine,this.fx]) {
        ctx.canvas.width=Math.round(w*dpr);
        ctx.canvas.height=Math.round((ctx===this.fx ? layerHeight : h)*dpr);
        ctx.setTransform(ctx.canvas.width/width,0,0,ctx.canvas.height/(ctx===this.fx ? this.worldHeight : height),0,0);
      }
      this.coins3D?.resize(w,layerHeight,dpr,this.worldHeight);
      this.drawMachine();
    };
    const layout=new ResizeObserver(this.resize);
    layout.observe(arena);
    layout.observe(tabs);
  }

  // Preserve the physical trajectory for re-entry tests. Beyond the rim,
  // compress lateral overshoot into the visible margin and project the
  // final descent under the tabs, independent of the screen aspect ratio.
  displayCoin(c) {
    const {returnY,outline}=this.game.cabinet;
    if (!returnY || (!c.overRim && c.state!=='falling')) return c;
    const [left,rim]=outline[0];
    const project=(x,y)=>{
      const depth=Math.max(0,y-rim);
      const side=c.state==='falling' ? c.returnSide : (x<width/2 ? -1 : 1);
      const miss=side*(x-width/2)-(width/2-left);
      if (miss>0 || c.state==='falling') {
        const offset=26*(1-Math.exp(-(Math.max(0,miss)+depth*.95)/26));
        x=width/2+side*(width/2-left+offset);
      }
      const t=Math.min(1,depth/(returnY-rim));
      return [x,y+(this.tabY+32-returnY)*t*t];
    };
    const [x,y]=project(c.x,c.y),[prevX,prevY]=project(c.prevX,c.prevY);
    return {...c,x,y,prevX,prevY};
  }

  pose(id) {
    if (!this.poses.has(id)) this.poses.set(id,{
      x:randomRange(-0.45,0.45), y:randomRange(-0.5,0.5), z:randomRange(-0.6,0.6),
      vx:randomRange(-2.8,3.5), vy:randomRange(-5.2,4.0), vz:randomRange(-3,3), scale:1
    });
    return this.poses.get(id);
  }

  event(event) {
    const time=this.game.physics.time;
    if(event.kind==='coinPurchase' && time-(this.cooldowns.get('buy')??-1)>.18){
      this.cooldowns.set('buy',time);
      this.push({x:inlet.start,y:inlet.y,color:'#ffdc54',tag:'+',merge:false,burst:true});
    }
    if(event.kind==='padPurchase')this.flashes.set(event.id,time);
    if (['specialCoinExpired','specialCoinAbilityTriggered','coinTierPromoted','machineAbilityTriggered','specialPadAbilityTriggered'].includes(event.kind)) {
      const card=cards[event.card];
      if (card && time-(this.cooldowns.get(card.id)??-1)>(this.low?1.5:.75)) {
        this.cooldowns.set(card.id,time);
        const slot=this.game.cabinet.slots.find(s=>s.id===event.slot);
        this.push({x:event.coin?.x ?? slot?.x ?? 200,y:event.coin?.y ?? slot?.y ?? 110,
          tag:card.name,color:cardColor(card),merge:true,burst:true});
      }
    }
    if (event.coin) {
      const pose = this.pose(event.coin.id);
      if (event.kind === 'launch') {
        pose.vx = randomRange(-4.4,4.4);
        pose.vy = randomRange(-5.0,5.0);
      }
      if (['wall','pad','fan','pair'].includes(event.kind)) {
        const boost = Math.min(4.8,(event.speed??0)*0.014);
        pose.vx = Math.max(-7,Math.min(7,pose.vx*0.66+boost*(event.ny ?? 0.7)));
        pose.vy = Math.max(-7,Math.min(7,pose.vy*0.64+boost*(event.nx ?? -0.7)+randomRange(-1.8,1.8)));
        pose.vz = pose.vz*0.72+randomRange(-1.5,1.5);
        if (event.other) this.pose(event.other.id).vy -= boost*0.6;
      }
    }
    if (event.kind === 'pad') this.flashes.set(event.id,this.game.physics.time);
    if (event.kind === 'pad' || event.kind === 'mergeFinish') {
      if (event.kind === 'mergeFinish') {
        const pose = this.pose(event.coin.id);
        pose.vx = 6;
        pose.vy = -6;
      }
      const merge = event.kind === 'mergeFinish';
      const individual = !merge && this.game.normalCount <= 15 && event.coin.type === 'normal';
      if(!merge && !individual && event.id!==undefined){
        // Same-pad contacts share a label for part of its lifetime. Only
        // immutable display amounts are added here, never the wallet.
        const recent=this.effects.find(f=>f.pad===event.id && f.age<.34);
        if(recent){
          recent.amount=recent.amount.add(event.amount);
          recent.caption=null;
          return;
        }
      }
      const color=merge||individual?tierColor(event.coin.tier):event.coin.tier>=4?'#ffe688':'#83ffcf';
      this.push({x:event.x,y:event.y,pad:event.id,color,merge,individual,coin:individual?event.coin:null,tier:event.coin.tier,amount:event.amount});
    }
  }

  push(effect) {
    const big=effect.merge && !effect.burst;
    const count=this.reduced||this.low?0:big?18:effect.burst?6:3;
    effect.age=0;
    effect.particles=Array.from({length:count},()=>({
      vx:randomRange(-60,60)*(big?2:1),vy:randomRange(-110,0)*(big?1.6:1),size:randomRange(1.4,3.3)
    }));
    if(this.effects.length>=(this.low?5:14)){
      const regular=this.effects.findIndex(e=>!e.merge);
      this.effects.splice(regular<0?this.effects.length-1:regular,1);
    }
    if(effect.merge)this.effects.unshift(effect);
    else this.effects.push(effect);
  }

  changeCabinet() {
    this.effects.length=0;
    this.flashes.clear();
    this.cooldowns.clear();
    this.resize();
  }

  growth(){
    const tier=this.game.highest;
    return tier>=20?3:tier>=8?2:tier>=3?1:0;
  }

  drawMachine() {
    const ctx=this.machine,{key,cabinet,slots}=this.game;
    ctx.clearRect(0,0,width,height);
    this.phase=this.growth();
    paintCabinet(ctx,key,cabinet,slots,this.game.availablePads(),this.phase,this.game.physics.containment);
  }

  draw(dt,alpha) {
    const ctx = this.fx, game = this.game, time = game.physics.time;
    const ids = new Set(game.coins.map(coin => coin.id));
    for (const id of this.poses.keys()) if (!ids.has(id)) this.poses.delete(id);
    for (const coin of game.coins) {
      const p = this.pose(coin.id), merge = coin.state === 'merging';
      if (coin.state === 'belt') {
        p.x = p.y = p.z = 0;
        continue;
      }
      const scale = game.physics.params.spin*dt*(merge ? 1.8 : 1);
      p.x += p.vx*scale;
      p.y += p.vy*scale;
      p.z += p.vz*scale;
      p.scale = merge ? 1-0.46*game.merge.progress**3 : 1;
    }
    const size = game.physics.params.coinSize+1.8;
    const colors=chambers[game.key];
    if(this.phase!==this.growth())this.drawMachine();
    ctx.clearRect(0,0,width,this.worldHeight??height);
    const visible=game.cabinet.returnY ? game.coins.map(c=>this.displayCoin(c)) : game.coins;
    drawBelt(ctx,time,colors.light);
    for (const fan of game.cabinet.fans) drawFanBlades(ctx,fan,time,colors.light);
    for (const slot of game.cabinet.slots) {
      const flash = Math.max(0,1-(time-(this.flashes.get(slot.id) ?? -10))/0.20);
      if (flash) drawPad(ctx,game.cabinet,slot,true,colors.pad,flash);
    }
    if (this.coins3D && this.mode.startsWith('Three')) {
      this.coins3D.draw(visible,this.poses,size,alpha);
    } else {
      this.drawFallback(ctx,size,alpha,visible);
    }
    if(!this.low && !this.reduced && this.phase){
      let halos=0;
      for (const coin of visible) {
        if (coin.state!=='active'||coin.tier!==game.highest||coin.type==='special')continue;
        const x=coin.prevX+(coin.x-coin.prevX)*alpha,y=coin.prevY+(coin.y-coin.prevY)*alpha;
        const color=tierColor(coin.tier);
        disc(ctx,x,y,size+1.4,null,color+'ac',1.15);
        if(this.phase>=2)spark(ctx,x+7,y-6,3.3+Math.sin(time*4+coin.id),'#fff');
        if(++halos>=8)break;
      }
    }
    for (const special of visible) {
      if (special.type!=='special'||!['belt','active','falling'].includes(special.state)) continue;
      const x=special.prevX+(special.x-special.prevX)*alpha;
      const y=special.prevY+(special.y-special.prevY)*alpha;
      ctx.save();
      ctx.strokeStyle=cardColor(cards[special.cardId]);
      ctx.shadowColor=ctx.strokeStyle;
      ctx.lineWidth=2;ctx.shadowBlur=this.low?0:8;
      ctx.beginPath();
      ctx.moveTo(x-special.vx*0.04,y-special.vy*0.04);
      ctx.lineTo(x,y);
      ctx.stroke();
      disc(ctx,x,y,11,'#131345',ctx.strokeStyle,2.4);
      ctx.fillStyle='#fff1b0';
      ctx.font='bold 11px monospace';
      ctx.textAlign='center';
      ctx.fillText(cardSymbols[special.cardId],x,y+4);
      ctx.restore();
    }
    for (const padCard of game.cardEngine.all('PADS')) {
      const target=game.cabinet.slots.find(slot=>slot.id===game.cardEngine.padFor(padCard.id));
      if (!target) continue;
      ctx.save();
      ctx.strokeStyle=cardColor(padCard);
      ctx.shadowColor=cardColor(padCard);
      ctx.shadowBlur=this.low?0:8;
      const flash=Math.max(0,1-(time-(this.flashes.get(target.id)??-10))/.2);
      drawPad(ctx,game.cabinet,target,true,cardColor(padCard),flash);
      const anchor=padAnchor(game.cabinet,target);
      disc(ctx,anchor.x,anchor.y,8,'#201647',cardColor(padCard),1.5);
      ctx.fillStyle='#fff';ctx.font='bold 11px Arial';ctx.textAlign='center';
      ctx.fillText(cardSymbols[padCard.id],anchor.x,anchor.y+4);
      ctx.restore();
    }
    for (const [index,machine] of game.cardEngine.all('MACHINES').entries()) {
      disc(ctx,145-index*20,29,8,'#171533',cardColor(machine),2);
      ctx.fillStyle=cardColor(machine);
      ctx.font='bold 15px monospace';
      ctx.textAlign='center';
      ctx.fillText(cardSymbols[machine.id],145-index*20,34);
    }
    this.drawEffects(ctx,dt);
  }

  drawFallback(ctx,size,alpha,visible) {
    for (const coin of visible) {
      if (coin.state === 'queued' || coin.state === 'waiting') continue;
      const p = this.poses.get(coin.id);
      const radius = size*p.scale, tilt = 0.21+0.79*Math.abs(Math.cos(p.y)*Math.cos(p.x));
      ctx.save();
      ctx.translate(coin.prevX+(coin.x-coin.prevX)*alpha,coin.prevY+(coin.y-coin.prevY)*alpha);
      ctx.rotate(p.z);
      ctx.scale(tilt,1);
      ctx.lineWidth = 1.7;
      disc(ctx,2.2/tilt,1,radius,'#614173',tierColor(coin.tier),1.4);
      const stamp=this.fallbackStamps[faceIndex(coin.tier)];
      ctx.drawImage(stamp,-radius,-radius,radius*2,radius*2);
      ctx.restore();
    }
  }

  drawEffects(ctx,dt) {
    const merge = this.game.merge;
    if (merge) {
      const t = merge.progress;
      ctx.save();
      ctx.globalAlpha = Math.sin(t*Math.PI)*0.64;
      ctx.lineWidth = 2;
      disc(ctx,merge.x,merge.y,11+27*(1-t),'#a0ffd049','#b9ffdb');
      ctx.restore();
    }
    const drawn=[];
    for (const effect of this.effects) {
      effect.age += dt;
      const t = effect.age;
      const life = effect.merge ? 0.85 : 0.68;
      if (t >= life) continue;
      ctx.save();
      ctx.globalAlpha = 1-t/life;
      ctx.shadowColor = effect.color;
      ctx.shadowBlur = 0;
      ctx.fillStyle = effect.color;
      for (const p of effect.particles) spark(ctx,effect.x+p.vx*t,effect.y+p.vy*t+74*t*t,p.size,effect.color);
      if ((effect.merge || effect.burst) && !this.reduced && !this.low) {
        ctx.lineWidth = 2;
        disc(ctx,effect.x,effect.y,9+(effect.burst?23:62)*t,null,effect.color,1.6);
      }
      ctx.textAlign = 'center';
      ctx.font = '900 '+(effect.merge && !effect.burst ? 19 : 14)+'px Arial, sans-serif';
      if(!effect.caption || effect.scientific!==this.scientific){
        effect.caption=effect.tag ?? (effect.merge?'TIER '+effect.tier:formatMoney(effect.amount,this.scientific));
        effect.half=ctx.measureText(effect.caption).width/2+4;
        effect.scientific=this.scientific;
      }
      if (effect.coin?.state === 'active' && t < .29) {
        disc(ctx,effect.coin.x,effect.coin.y,this.game.physics.params.coinSize+4,null,effect.color,1.35);
      }
      const {half,caption}=effect;
      const x=Math.max(half+10,Math.min(width-half-10,effect.x));
      let y=Math.max(28,effect.y-14-(this.reduced?0:t*47));
      for(const row of drawn){
        if(Math.abs(row.x-x)<row.half+half && Math.abs(row.y-y)<20)y=row.y-21;
      }
      if(y>=24 && !drawn.some(row=>Math.abs(row.x-x)<row.half+half && Math.abs(row.y-y)<20)){
        drawn.push({x,y,half});
        ctx.strokeStyle='#070e2d';ctx.lineWidth=3.5;ctx.lineJoin='round';
        ctx.strokeText(caption,x,y);
        ctx.fillText(caption,x,y);
      }
      ctx.restore();
    }
    this.effects = this.effects.filter(effect => effect.age < (effect.merge ? 0.85 : 0.68));
  }
}
