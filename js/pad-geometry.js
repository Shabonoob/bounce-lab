// Render and collision use the same usable intervals along each pad mount.
const cache = new WeakMap();
export const fanHousing = 6;

export function padSections(cabinet, slot) {
  let slots = cache.get(cabinet);
  if (!slots) { slots = new Map(); cache.set(cabinet,slots); }
  if (slots.has(slot)) return slots.get(slot);
  if (slot.parts) {
    const sections=slot.parts.flatMap(part=>padSections(cabinet,part));
    slots.set(slot,sections);
    return sections;
  }
  const angle = slot.angle*Math.PI/180;
  const tx = Math.cos(angle), ty = Math.sin(angle);
  const original = [-slot.length/2,slot.length/2];
  const excluded = [];
  for (const fan of cabinet.fans) {
    const dx=fan.x-slot.x, dy=fan.y-slot.y;
    const along=dx*tx+dy*ty, across=-dx*ty+dy*tx;
    // Account for the full pad housing and leave a visible gap at the fan rim.
    const distance=Math.max(0,-9.5-across,across-6.5);
    const radius=fan.r+fanHousing+2.8;
    if (distance>=radius) continue;
    const margin=Math.sqrt(radius*radius-distance*distance)+2.5;
    excluded.push([along-margin,along+margin]);
  }
  function clear(interval) {
    return excluded.reduce((spans,[lo,hi])=>spans.flatMap(([start,end]) => {
      if (hi<=start || lo>=end) return [[start,end]];
      return [[start,Math.min(end,lo)],[Math.max(start,hi),end]].filter(([a,b])=>b>a);
    }),[interval]);
  }
  let intervals = clear(original);
  if (slot.mount.obstacle === undefined && !(intervals.length===1 && intervals[0][0]===original[0] && intervals[0][1]===original[1])) {
    const {wall,along} = slot.mount;
    const [ax,ay] = cabinet.outline[wall], [bx,by] = cabinet.outline[wall+1];
    const wallLength=Math.hypot(bx-ax,by-ay);
    if (slot.length<wallLength-1) {
      // Recenter a shortened pad within the closest usable part of its wall.
      const candidates=clear([3-along,wallLength-3-along]).map(([start,end])=>{
        const half=Math.min(slot.length,end-start)/2;
        const center=Math.max(start+half,Math.min(end-half,0));
        return {interval:[center-half,center+half],half,shift:Math.abs(center)};
      }).sort((a,b)=>b.half-a.half || a.shift-b.shift);
      if (candidates.length) intervals=[candidates[0].interval];
    }
  }
  const sections=intervals.filter(([a,b])=>b-a>=12).map(([start,end]) => {
    const center=(start+end)/2;
    return {...slot,x:slot.x+tx*center,y:slot.y+ty*center,length:end-start,start,end};
  });
  slots.set(slot,sections);
  return sections;
}

export function padAnchor(cabinet, slot) {
  if (slot.parts) {
    const spans=padSections(cabinet,slot);
    let remaining=spans.reduce((n,s)=>n+s.length,0)/2;
    for (const span of spans) {
      if (remaining<=span.length) {
        const a=span.angle*Math.PI/180, d=remaining-span.length/2;
        return {x:span.x+d*Math.cos(a),y:span.y+d*Math.sin(a)};
      }
      remaining-=span.length;
    }
  }
  return padSections(cabinet,slot).reduce((best,span)=>span.length>best.length?span:best,
    {x:slot.x,y:slot.y,length:0});
}
