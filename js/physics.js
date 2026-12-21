import { padInclinedMinNormalSpeed, padMinNormalSpeed, padVerticalExponent, padSpeedScale, pairGraceSeconds, defaults, inlet, width, height } from './config.js';
import { padSections } from './pad-geometry.js';

const dot = (x,y,nx,ny) => x * nx + y * ny;
const tau = Math.PI * 2;

function segment(id, a, b, kind = 'wall') {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  return { id, kind, x:a[0], y:a[1], tx:dx/length, ty:dy/length, length, nx:dy/length, ny:-dx/length };
}

function inside(x, y, outline) {
  let result = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax,ay] = outline[i], [bx,by] = outline[j];
    if ((ay > y) !== (by > y) && x < (bx-ax)*(y-ay)/(by-ay)+ax) result = !result;
  }
  return result;
}

export class Physics {
  constructor(cabinet, emit = () => {}, random = Math.random) {
    this.params = { ...defaults };
    this.pairGrace=pairGraceSeconds;
    this.padMinNormalSpeed=padMinNormalSpeed;
    this.padInclinedMinNormalSpeed=padInclinedMinNormalSpeed;
    this.padVerticalExponent=padVerticalExponent;
    this.containment=false;
    this.emit = emit;
    this.random = random;
    this.coins = [];
    this.nextId = 1;
    this.time = 0;
    this.setCabinet(cabinet);
  }

  setCabinet(cabinet) {
    this.cabinet = cabinet;
    this.padScale=cabinet.padSpeedScale ?? padSpeedScale;
    // The missing edge is not part of the wall list. Its normal points inward.
    this.mouth=segment('field',cabinet.outline.at(-1),cabinet.outline[0],'field');
    this.walls = cabinet.outline.slice(1).map((point,index) => segment('wall'+index,cabinet.outline[index],point));
    const directions=this.walls.map(({x,y,tx,ty})=>({x,y,tx,ty}));
    for (const [i,wall] of this.walls.entries()) {
      wall.before=directions[i-1];
      wall.after=directions[i+1];
    }
    this.circles = cabinet.fans.map((item,index) => ({ ...item, kind:'fan', id:'fan'+index }));
    this.obstacles = cabinet.obstacles.map((points,index) =>
      points.map((point,i) => segment('obstacle'+index,point,points[(i+1)%points.length])));
    this.setPads([cabinet.slots[0].id]);
    for (const coin of this.coins) coin.state = 'reset';
    for (const coin of this.coins) this.launch(coin);
  }

  setPads(ids) {
    this.strips=[];
    for (const wall of this.walls) wall.pads = [];
    for (const edges of this.obstacles) for (const edge of edges) edge.pad = null;
    for (const slot of this.cabinet.slots) {
      if (!ids.includes(slot.id)) continue;
      if (slot.mount.obstacle !== undefined) {
        this.obstacles[slot.mount.obstacle][slot.mount.wall].pad = {kind:'pad',id:slot.id};
        continue;
      }
      const strip=slot.parts ? {id:slot.id, touching:false} : null;
      if (strip) this.strips.push(strip);
      for (const span of padSections(this.cabinet,slot)) {
        this.walls[span.mount.wall].pads.push({
          id:slot.id, kind:'pad', strip,
          start:span.mount.along+span.start,
          end:span.mount.along+span.end
        });
      }
    }
  }

  spawn(tier = 1, type = 'normal', pose = null) {
    const coin = {id:this.nextId++, tier, type, born:this.time, lastHit:-Infinity, pairDelay:0, passing:null, contacts:new Set()};
    this.coins.push(coin);
    if (pose) {
      Object.assign(coin,pose,{state:'active',prevX:pose.x,prevY:pose.y,low:0,outside:0});
    } else this.launch(coin);
    return coin;
  }

  launch(coin) {
    // Reserve a belt position behind the last outstanding coin.
    let startAt = this.time;
    for (const other of this.coins) {
      if (other.state === 'belt' || other.state === 'waiting')
        startAt = Math.max(startAt,other.startAt + inlet.pitch/inlet.speed);
    }
    Object.assign(coin,{startAt,x:inlet.start,y:inlet.y,vx:inlet.speed,vy:0,
      state:startAt > this.time ? 'waiting' : 'belt',entered:false});
    coin.low = 0;
    coin.returnSide=0;
    coin.outside = 0;
    coin.overRim=false;
    coin.contacts.clear();
    coin.pairDelay=0;
    coin.passing=null;
    coin.prevX = coin.x;
    coin.prevY = coin.y;
  }

  feed(coin,now,h) {
    if (now < coin.startAt) return;
    coin.state = 'belt';
    coin.x = inlet.start + (now-coin.startAt)*inlet.speed;
    if (coin.x < inlet.x) return;
    const remaining = Math.min(h,(coin.x-inlet.x)/inlet.speed);
    coin.x = inlet.x;
    coin.state = 'active';
    coin.vx = (this.cabinet.launchVX ?? 32)+(this.random()-0.5)*(this.cabinet.launchSpread ?? 38);
    this.emit({kind:'launch',coin});
    if (remaining > 0) this.advance(coin,remaining);
  }

  // Once a downward crossing has missed the opening, keep the original
  // body on screen but remove it from rails, pairs, rewards and MERGE.
  leaveCabinet(coin) {
    if (!this.cabinet.returnY) return this.queue(coin);
    coin.entered=false;
    coin.overRim=false;
    coin.state='falling';
    coin.returnSide=coin.x<width/2 ? -1 : 1;
    coin.outside=0;
    coin.contacts.clear();
    coin.passing=null;
    coin.pairDelay=0;
  }

  fall(coin,h) {
    coin.vy=Math.min(this.params.maxSpeed,coin.vy+this.params.gravity*h);
    coin.x+=coin.vx*h;
    coin.y+=coin.vy*h;
    if (coin.y>=this.cabinet.returnY) this.queue(coin);
  }

  queue(coin) {
    if (coin.state!=='active' && coin.state!=='falling') return;
    const delay=coin.state==='falling' ? .065 : .30;
    coin.overRim=false;
    coin.entered = false;
    coin.state = 'queued';
    coin.readyAt = this.time + delay;
    this.emit({kind:'reinsert',coin});
  }

  step(dt) {
    this.time += dt;
    const p = this.params;
    const substeps = Math.max(1,Math.ceil(p.maxSpeed * dt / (p.radius * 0.68)));
    const h = dt / substeps;
    for (const coin of this.coins) {
      if (coin.state === 'queued' && this.time >= coin.readyAt) this.launch(coin);
      coin.prevX = coin.x;
      coin.prevY = coin.y;
    }
    for (let n = 0; n < substeps; n++) {
      // Advance on the simulation clock, including fractional physics steps.
      for (const coin of this.coins) {
        if (coin.pairDelay>0 || coin.passing) this.updatePassing(coin,h);
      }
      for (const coin of this.coins) {
        if (coin.state === 'active') this.advance(coin,h);
        else if (coin.state==='falling') this.fall(coin,h);
        else if (coin.state === 'belt' || coin.state === 'waiting')
          this.feed(coin,this.time-(substeps-1-n)*h,h);
      }
      if (p.pairMode !== 'off') this.collideCoins();
    }
  }

  cap(coin) {
    const speed = Math.hypot(coin.vx,coin.vy);
    if (speed <= this.params.maxSpeed) return;
    const scale = this.params.maxSpeed / speed;
    coin.vx *= scale;
    coin.vy *= scale;
  }

  advance(coin,dt) {
    const p = this.params, r = p.radius;
    coin.vy += p.gravity * dt;
    this.cap(coin);
    const gate=this.mouth;
    const previous=dot(coin.x-gate.x,coin.y-gate.y,gate.nx,gate.ny);
    coin.x += coin.vx * dt;
    coin.y += coin.vy * dt;
    const depth=dot(coin.x-gate.x,coin.y-gate.y,gate.nx,gate.ny);
    if (!coin.entered) {
      if (this.cabinet.duct) {
        const left=inlet.left+r,right=inlet.right-r;
        if (coin.x<left || coin.x>right) {
          coin.vx=(coin.x<left ? 1 : -1)*Math.abs(coin.vx)*p.wall;
          coin.x=Math.max(left,Math.min(right,coin.x));
        }
      }
      if (depth<0) return;
      coin.entered=true;
    }
    if (coin.overRim || (previous<0 && this.atMouth(coin) && depth<0)) {
      coin.overRim=true;
      // Remain in free flight above the mouth, including off-screen arcs.
      if (depth<0) return;
      if (previous<0 && this.atMouth(coin)) {
        coin.overRim=false;
        coin.outside=0;
      } else {
        if (this.cabinet.returnY || (coin.outside+=dt)>.11 || coin.y>height+30) this.leaveCabinet(coin);
        return;
      }
    }
    if (previous>=0 && depth<r) this.crossMouth(coin,depth);
    if (coin.overRim) return;
    // End a bent pad contact only after checking all its facets for this coin.
    this.railImpact=null;
    for (const strip of this.strips) strip.touching=false;
    for (const wall of this.walls) this.hitWall(coin,wall,r);
    for (const strip of this.strips) if (!strip.touching) coin.contacts.delete(strip.id);
    for (const obstacle of this.obstacles) this.hitObstacle(coin,obstacle,r);
    for (const circle of this.circles) {
      const dx = coin.x-circle.x, dy = coin.y-circle.y, distance = Math.hypot(dx,dy);
      const target = circle.r+r;
      if (distance >= target) continue;
      const nx = distance > 0.0001 ? dx/distance : 0, ny = distance > 0.0001 ? dy/distance : -1;
      coin.x = circle.x+nx*(target+0.01);
      coin.y = circle.y+ny*(target+0.01);
      this.reflect(coin,nx,ny,circle);
    }
    const speed = Math.hypot(coin.vx,coin.vy);
    if (speed < 57) coin.low += dt;
    else if (speed > 90) coin.low = 0;
    if (coin.low > 0.85) {
      coin.low = 0;
      coin.vy = -Math.max(p.bounce,145);
      coin.vx += (width/2-coin.x)*0.55;
      this.emit({kind:'unstick',coin});
    }
    if (coin.entered && !inside(coin.x,coin.y,this.cabinet.outline)) coin.outside += dt;
    else coin.outside = 0;
    if (coin.outside > 0.11 || coin.y > height+30 || coin.x < -30 || coin.x > width+30) this.leaveCabinet(coin);
  }

  hitWall(coin,wall,r) {
    if (!wall.pads.length) {
      this.hitSegment(coin,wall,r);
      return;
    }
    // The rail is continuous. Its active pad changes the response, not the contact geometry.
    const along = dot(coin.x-wall.x,coin.y-wall.y,wall.tx,wall.ty);
    const pad = wall.pads.find(item => along >= item.start && along <= item.end);
    const hit = this.hitSegment(coin,wall,r,pad);
    for (const item of wall.pads) {
      if (item.strip) {
        if (hit && item===pad) item.strip.touching=true;
      } else if (item.id !== pad?.id || !hit) coin.contacts.delete(item.id);
    }
  }

  hitObstacle(coin,edges,r) {
    let inner = true, nearest = Infinity, contact;
    for (const edge of edges) {
      const x = coin.x-edge.x, y = coin.y-edge.y;
      if (dot(x,y,edge.nx,edge.ny) > 0) inner = false;
      const along = Math.max(0,Math.min(edge.length,dot(x,y,edge.tx,edge.ty)));
      const px = edge.x+edge.tx*along, py = edge.y+edge.ty*along;
      const dx = coin.x-px, dy = coin.y-py;
      const square = dx*dx+dy*dy;
      if (square < nearest) {
        nearest = square;
        contact = {edge,px,py,dx,dy};
      }
    }
    if (!inner && nearest > r*r) {
      if (nearest > (r+0.9)**2) {
        for (const edge of edges) if (edge.pad) coin.contacts.delete(edge.pad.id);
      }
      return;
    }
    const {edge,px,py,dx,dy} = contact;
    const distance = Math.sqrt(nearest);
    const useEdge = inner || distance < 1e-5;
    const nx = useEdge ? edge.nx : dx/distance, ny = useEdge ? edge.ny : dy/distance;
    coin.x = px+nx*(r+0.015);
    coin.y = py+ny*(r+0.015);
    // Treat a continuous touch across the shared vertex as a single reward.
    const pad = ny > 0 ? edge.pad : null;
    const held = pad && edges.some(e => e.pad && coin.contacts.has(e.pad.id));
    if (held) coin.contacts.add(pad.id);
    // Separate using the geometric contact normal, but launch a padded
    // obstacle from the actual face (including next to vertices).
    if (pad && dot(coin.vx,coin.vy,nx,ny)<-.25)
      this.reflect(coin,edge.nx,edge.ny,pad);
    else if (!pad) this.reflect(coin,nx,ny,edge);
  }

  hitSegment(coin,surface,r,response = surface) {
    const dx = coin.x-surface.x, dy = coin.y-surface.y;
    const along = dot(dx,dy,surface.tx,surface.ty);
    if (along < -r-1 || along > surface.length+r+1) return false;
    const normal = dot(dx,dy,surface.nx,surface.ny);
    if (Math.abs(normal) > r+1) return false;
    // An endpoint is exposed only outside both adjoining projections. A
    // neighbouring wall's end cap must not steal the active pad's response.
    if (along<0 && surface.before && dot(dx,dy,surface.before.tx,surface.before.ty)<0) return false;
    if (along>surface.length && surface.after &&
        dot(coin.x-surface.after.x,coin.y-surface.after.y,surface.after.tx,surface.after.ty)>0) return false;
    const clamped = Math.max(0,Math.min(surface.length,along));
    const px = surface.x+surface.tx*clamped, py = surface.y+surface.ty*clamped;
    const ox = coin.x-px, oy = coin.y-py;
    const distance = Math.hypot(ox,oy);
    if (distance > r+0.9) return false;
    if (distance <= r) {
      let nx = surface.nx, ny = surface.ny;
      if (distance > 0.0001 && normal >= 0) {
        nx = ox/distance;
        ny = oy/distance;
      }
      coin.x = px+nx*(r+0.015);
      coin.y = py+ny*(r+0.015);
      // Correct both penetrations at a joint, but do not apply a second
      // impulse for a pad and its neighbouring rail in one substep.
      if (!this.railImpact || (this.railImpact==='wall' && response.kind==='wall')) {
        const isPad = response.kind==='pad';
        if (this.reflect(coin,isPad ? surface.nx : nx,isPad ? surface.ny : ny,response))
          this.railImpact=response.kind;
      }
    }
    return true;
  }

  reflect(coin,nx,ny,surface) {
    const incoming = dot(coin.vx,coin.vy,nx,ny);
    if (incoming >= -0.25) return false;
    const p = this.params;
    const isFan = surface.kind === 'fan';
    const isPad = surface.kind === 'pad';
    if (isPad) {
      coin.pairDelay=this.pairGrace;
      coin.passing=null;
    }
    const tangent = dot(coin.vx,coin.vy,-ny,nx)*(1-p.friction);
    const floor = ny < -0.42 ? p.bounce*(-ny) : 0;
    let normal = Math.max(floor,-incoming*(isPad ? p.pad : p.wall),isFan ? p.fan*0.78 : 0);
    let steep=false;
    const spring=isPad && surface.id==='floor' && this.cabinet.floorDrive;
    if (isPad) {
      if (spring) {
        // Choose a launch energy, not a scripted trajectory. Horizontal
        // speed, wall contacts and subsequent collisions alter the apex.
        // At high density, more climbs end early in a collision.
        const density=Math.max(0,Math.min(1,(this.coins.length-3)/97));
        const crowd=density*(.6+.4*density)*spring.crowd;
        const roll=this.random(), low=roll<spring.lowWeight-crowd;
        steep=!low;
        const target=low ? spring.low-12*crowd : roll<1-spring.highWeight-.42*crowd ? spring.middle : spring.high;
        const lift=coin.y-target+(this.random()-.5)*(low ? 28 : 10);
        normal=Math.sqrt(2*p.gravity*Math.max(0,lift))*p.pad/defaults.pad;
      } else {
        // Let incoming speed affect the bounce without amplifying strong impacts indefinitely.
        const weight=Math.max(0,Math.min(1,(normal-460)/140));
        normal*=1-(1-this.padScale)*weight;
        if (this.padMinNormalSpeed>0)
          normal=Math.min(normal,Math.max(540,-incoming));
        if (surface.id==='floor' && this.cabinet.floorLimit) normal=Math.min(normal,this.cabinet.floorLimit);
      }
    }
    if (surface.kind==='field') normal=-incoming*Math.min(1,p.wall);
    let vx = nx*normal-ny*tangent, vy = ny*normal+nx*tangent;
    if (isFan) {
      vx = vx*(1-surface.steer)+surface.biasX*p.fan*surface.steer;
      vy = vy*(1-surface.steer)+surface.biasY*p.fan*surface.steer;
      const speed = Math.hypot(vx,vy);
      if (speed > 0.0001 && speed < p.fan) {
        vx *= p.fan/speed;
        vy *= p.fan/speed;
      }
      const separation = dot(vx,vy,nx,ny);
      if (separation < 62) {
        vx += nx*(62-separation);
        vy += ny*(62-separation);
      }
    }
    if (spring) {
      // Retain lateral momentum without compounding vertical speed.
      const kick=(this.random()-.5)*2*spring.kick*p.jitter/defaults.jitter;
      coin.vx=Math.max(-335,Math.min(335,vx*.83+kick))*(steep ? spring.steep : 1);
      coin.vy=vy;
    } else {
      const angle=surface.kind==='field' ? 0 : (this.random()-0.5)*p.jitter*2;
      if (isPad && this.padMinNormalSpeed>0) {
        // Apply jitter in the contact frame, then bound both components.
        // A vertical rail can drive a long horizontal crossing. Apply less
        // drive where the same impulse would lift or pin a coin vertically.
        const verticalWeight=nx**this.padVerticalExponent;
        const minimum=Math.min(p.maxSpeed,this.padInclinedMinNormalSpeed+
          (this.padMinNormalSpeed-this.padInclinedMinNormalSpeed)*verticalWeight);
        const drive=Math.max(minimum,normal);
        const normalOut=Math.min(p.maxSpeed,Math.max(minimum,drive*Math.cos(angle)-tangent*Math.sin(angle)));
        const tangentLimit=Math.sqrt(Math.max(0,p.maxSpeed**2-normalOut**2));
        const tangentOut=Math.max(-tangentLimit,Math.min(tangentLimit,drive*Math.sin(angle)+tangent*Math.cos(angle)));
        coin.vx=nx*normalOut-ny*tangentOut;
        coin.vy=ny*normalOut+nx*tangentOut;
      } else {
        coin.vx=vx*Math.cos(angle)-vy*Math.sin(angle);
        coin.vy=vy*Math.cos(angle)+vx*Math.sin(angle);
      }
      // The uncovered ends of the base remain ordinary, unpaid wall.
      // Redirect near-vertical corner bounces gently toward the pad.
      if (this.cabinet.floorDrive && surface.kind==='wall' && ny<-.99 && Math.abs(coin.vx)<38)
        coin.vx=coin.x<width/2 ? 38 : -38;
    }
    this.cap(coin);
    coin.lastHit = this.time;
    if (!isPad || (-incoming >= 28 && !coin.contacts.has(surface.id))) {
      this.emit({kind:surface.kind,coin,id:surface.id,x:coin.x-nx*p.radius,y:coin.y-ny*p.radius,nx,ny,speed:-incoming,
        vx:coin.vx,vy:coin.vy});
      if (isPad) coin.contacts.add(surface.id);
    }
    return true;
  }

  atMouth(coin) {
    const m=this.mouth;
    const along=dot(coin.x-m.x,coin.y-m.y,m.tx,m.ty);
    return along>=0 && along<=m.length;
  }

  crossMouth(coin,depth) {
    if (coin.overRim || !this.atMouth(coin)) return;
    const m=this.mouth;
    if (!this.containment) {
      if (depth<0) coin.overRim=true;
      return;
    }
    const inward=dot(coin.vx,coin.vy,m.nx,m.ny);
    if (inward>=0 && depth>=0) return;
    const push=this.params.radius+.01-depth;
    coin.x+=m.nx*push;
    coin.y+=m.ny*push;
    if (inward<0) this.reflect(coin,m.nx,m.ny,m);
  }

  constrainGate(coin) {
    const m=this.mouth;
    const depth=dot(coin.x-m.x,coin.y-m.y,m.nx,m.ny);
    if (depth<this.params.radius) this.crossMouth(coin,depth);
  }

  updatePassing(coin,h) {
    if (coin.pairDelay>0) {
      coin.pairDelay-=h;
      if (coin.pairDelay>1e-9) return;
      coin.pairDelay=0;
    }
    // Pairs already intersecting at expiry finish passing through. They
    // become solid again on separation, with no sudden positional push.
    const diameter=2*this.params.pairRadius;
    let kept=null;
    for (const other of this.coins) {
      if (other===coin || other.state!=='active' || !other.entered ||
          (coin.passing && !coin.passing.includes(other.id))) continue;
      const dx=other.x-coin.x,dy=other.y-coin.y;
      if (dx*dx+dy*dy < diameter*diameter) (kept??=[]).push(other.id);
    }
    coin.passing=kept;
  }

  collideCoins() {
    const p = this.params, diameter = 2*p.pairRadius;
    for (let i = 0; i < this.coins.length; i++) {
      const a = this.coins[i];
      if (a.state !== 'active' || !a.entered || a.pairDelay>0) continue;
      for (let j = i+1; j < this.coins.length; j++) {
        const b = this.coins[j];
        if (b.state !== 'active' || !b.entered || b.pairDelay>0) continue;
        const dx = b.x-a.x, dy = b.y-a.y;
        if (Math.abs(dx) >= diameter || Math.abs(dy) >= diameter) continue;
        const square = dx*dx+dy*dy;
        if (square >= diameter*diameter || a.passing?.includes(b.id) || b.passing?.includes(a.id)) continue;
        const distance = Math.sqrt(square);
        const angle = (i+j)*tau/13;
        const nx = distance > 0.0001 ? dx/distance : Math.cos(angle);
        const ny = distance > 0.0001 ? dy/distance : Math.sin(angle);
        const rvx = a.vx-b.vx, rvy = a.vy-b.vy;
        const approach = dot(rvx,rvy,nx,ny);
        // Only a catch-up within 60 degrees gets the lower thresholds.
        // Two identical velocities cannot produce a collision impulse.
        let following=false;
        if (p.pairMode==='selective') {
          const factor=this.cabinet.followingFactor ?? 1;
          if (approach<p.pairSpeed*factor) continue;
          if (this.cabinet.followingFactor) {
            const alignment=dot(a.vx,a.vy,b.vx,b.vy);
            following=alignment>0 && 4*alignment*alignment >=
              (a.vx*a.vx+a.vy*a.vy)*(b.vx*b.vx+b.vy*b.vy);
          }
          const threshold=following ? factor : 1;
          if (approach<p.pairSpeed*threshold || approach<Math.hypot(rvx,rvy)*p.pairAngle*threshold) continue;
        }
        const push = (diameter-distance)*0.5+0.01;
        a.x -= push*nx;
        a.y -= push*ny;
        b.x += push*nx;
        b.y += push*ny;
        if (approach <= 0) {
          this.constrainGate(a);
          this.constrainGate(b);
          continue;
        }
        const impulse = approach*0.88;
        a.vx -= impulse*nx;
        a.vy -= impulse*ny;
        b.vx += impulse*nx;
        b.vy += impulse*ny;
        this.cap(a);
        this.cap(b);
        this.constrainGate(a);
        this.constrainGate(b);
        this.emit({kind:'pair',coin:a,other:b,speed:approach,following});
      }
    }
  }
}
