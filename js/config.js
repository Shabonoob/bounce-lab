export const width = 400;
export const height = 458;
export const inlet = { x: 184, y: 42, start: 52, speed: 180, pitch: 22, gateY: 122, left: 171, right: 229 };

export const padSpeedScale = .90;
export const padMinNormalSpeed = 500;
export const padInclinedMinNormalSpeed = 180;
export const padVerticalExponent = 12;
export const pairGraceSeconds = 0.4;

export const defaults = {
  gravity: 565,
  wall: 0.84,
  pad: 1.09,
  fan: 470,
  bounce: 136,
  maxSpeed: 860,
  friction: 0.022,
  jitter: 0.042,
  pairSpeed: 345,
  pairAngle: 0.84,
  radius: 10,
  pairRadius: 7,
  coinSize: 6.5,
  spin: 1,
  hz: 120,
  pairMode: 'selective'
};

export const economy = {
  startingCash: 0,
  openingPrices: [6,15,28],
  coinValueFactor: 3,
  tierWindow: 4,
  difficultyStart: 5,
  difficultyFactor: '1.18',
  referenceHits: '0.9',
  addFactor: 38,
  matureAddFactor: 8,
  addGrowth: '0.05',
  mergeFactor: 36,
  matureMergeFactor: 12,
  mergeGrowth: '0.06',
  padPrices: [500, 12000, 250000, 5000000],
  coinLimit: 100,
  minimumPrice: 1,
  maximumDiscount: '0.90',
  ascension: { cash: '300000000000', tier: 6, points: 3, step: 3 }
};

const slot = (id, label, x, y, length, angle) => ({ id, label, x, y, length, angle });
const fan = (x, y, r, biasX, biasY, steer) => ({ x, y, r, biasX, biasY, steer });

function mount(outline, wall, id, label, length, at = 0.5) {
  const [x,y] = outline[wall], [endX,endY] = outline[wall+1];
  const dx = endX-x, dy = endY-y;
  const distance = Math.hypot(dx,dy);
  return {
    ...slot(id,label,x+dx*at,y+dy*at,length,Math.atan2(dy,dx)*180/Math.PI),
    mount:{ wall, along:distance*at }
  };
}

// A single purchase can cover a continuous strip of the original polygon.
// Only the two outside ends are inset. Interior joints have no dead zone.
function strip(outline, first, last, id, label, inset) {
  const parts = [];
  for (let i=first;i<=last;i++) {
    const [x,y]=outline[i], [u,v]=outline[i+1];
    const length=Math.hypot(u-x,v-y);
    const start=i===first ? inset : 0, end=length-(i===last ? inset : 0);
    parts.push(mount(outline,i,id,label,end-start,(start+end)/(2*length)));
  }
  return {...parts[Math.floor(parts.length/2)],parts};
}

const extendedPrices = [...economy.padPrices,100000000,2000000000];
const heart = [[170,122],[145,105],[113,94],[80,97],[54,113],[37,144],[32,180],[38,221],[57,261],[84,301],[160,387],[200,425],[240,387],[316,301],[343,261],[362,221],[368,180],[363,144],[346,113],[320,97],[287,94],[255,105],[230,122]];
const flat = [[48,122],[48,397],[352,397],[352,122]];
// Positions are in cabinet space, measured to the centre of the contact strip.
const flatOffset = y => (y-flat[0][1])/(flat[1][1]-flat[0][1]);
const diamond = [[200,154],[218,173],[200,192],[182,173]];
function diamondPad(edge,id,label,side) {
  const pad = mount(diamond,edge,id,label,Math.hypot(18,19));
  pad.mount.obstacle = 0;
  pad.side = side;
  return pad;
}
const hourglass = [
  [170,122],[48,122],[48,150],[158,260],[158,270],[48,380],[48,404],
  [352,404],[352,380],[242,270],[242,260],[352,150],[352,122],[230,122]
];

const drift = [[52,145],[45,296],[85,367],[150,409],[305,409],
  [360,358],[366,215],[325,144]];
const prism = [[64,156],[48,228],[85,302],[76,346],[143,404],[257,404],
  [324,346],[315,302],[352,228],[336,156]];

export const cabinets = {
  flat: {
    label: '基本型',
    padPrices:[460,...economy.padPrices.slice(1)],
    outline: flat,
    launchVX:94, launchSpread:92,
    floorDrive:{low:158,middle:111,high:93,lowWeight:.685,highWeight:.10,kick:175,steep:.27,crowd:.40},
    followingFactor:.5,
    returnY:660,
    fans: [],
    obstacles: [],
    slots: [
      mount(flat,1,'floor','底面',240),
      mount(flat,0,'left-low','左壁下部',100,flatOffset(313)),
      mount(flat,2,'right-low','右壁下部',100,1-flatOffset(313)),
      mount(flat,0,'left-high','左壁上部',100,flatOffset(188)),
      mount(flat,2,'right-high','右壁上部',100,1-flatOffset(188))
    ]
  },
  heart: {
    label: 'ハート型',
    launchVX: 56,
    launchSpread: 12,
    outline: heart, duct:true,
    padPrices: extendedPrices.slice(0,5),
    fans: [fan(198,400,23,0.68,-0.83,0.36)],
    obstacles: [],
    slots: [
      mount(heart,12,'right','右下の斜面',106),
      mount(heart,9,'left','左下の斜面',106),
      strip(heart,13,14,'right-low','右壁中段',8),
      strip(heart,16,19,'right-high','右壁上部',8),
      strip(heart,2,5,'left-high','左壁上部',8),
      strip(heart,7,8,'left-low','左壁中段',8)
    ]
  },
  hourglass: {
    label: '砂時計型',
    padPrices: extendedPrices,
    outline: hourglass, duct:true,
    padSpeedScale:.95, floorLimit:840,
    fans: [fan(69,390,17,0.85,-0.66,0.60),fan(331,390,17,-0.85,-0.66,0.60)],
    obstacles: [diamond],
    slots: [
      mount(hourglass,6,'floor','底面中央',304),
      mount(hourglass,4,'left-low','左壁下部',110,0.43),
      mount(hourglass,8,'right-low','右壁下部',110,0.57),
      mount(hourglass,2,'left-high','左壁上部',128),
      mount(hourglass,10,'right-high','右壁上部',128),
      diamondPad(2,'diamond-left','中央ブロック左下',-1),
      diamondPad(1,'diamond-right','中央ブロック右下',1)
    ]
  },
  drift: {
    label:'偏流型',
    outline:drift,
    launchVX:61, launchSpread:56,
    fans:[fan(135,386,19,0.83,-0.63,0.52),fan(329,377,15,-0.74,-0.70,0.44)],
    obstacles:[],
    slots:[
      mount(drift,3,'floor','底面',114),
      mount(drift,0,'left-high','左の縦壁',124),
      mount(drift,1,'left-low','左下の斜面',66),
      mount(drift,5,'right-low','右の縦壁',124),
      mount(drift,6,'right-high','右上の斜面',68)
    ]
  },
  prism: {
    label:'多面型',
    outline:prism,
    launchVX:32, launchSpread:38,
    padPrices:extendedPrices,
    fans:[fan(124,377,15,0.77,-0.72,0.55),fan(277,377,15,-0.77,-0.72,0.55)],
    obstacles:[],
    slots:[
      mount(prism,4,'floor','底面',96),
      mount(prism,0,'left-high','左上の斜面',59),
      mount(prism,2,'left-low','左下の斜面',30,0.47),
      mount(prism,6,'right-low','右下の斜面',30,0.53),
      mount(prism,8,'right-high','右上の斜面',59),
      mount(prism,1,'left-mid','左中段の斜面',68),
      mount(prism,7,'right-mid','右中段の斜面',68)
    ]
  }
};
