export const width = 400;
export const height = 458;
export const inlet = { x: 184, y: 42, start: 52, speed: 180, pitch: 22, gateY: 122, left: 171, right: 229 };

export const defaults = {
  gravity: 565,
  wall: 0.84,
  pad: 1.09,
  fan: 470,
  bounce: 136,
  maxSpeed: 860,
  friction: 0.022,
  jitter: 0.042,
  pairSpeed: 215,
  pairAngle: 0.56,
  radius: 10,
  pairRadius: 8.5,
  coinSize: 6.5,
  spin: 1,
  hz: 120,
  pairMode: 'selective'
};

export const economy = {
  startingCash: 0,
  openingPrices: [4,6,8],
  coinValueFactor: 3,
  tierWindow: 4,
  difficultyStart: 5,
  difficultyFactor: '1.18',
  referenceHits: '0.9',
  addFactor: 8,
  addGrowth: '0.08',
  mergeFactor: 12,
  mergeGrowth: '0.035',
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

const heart = [[170,122],[145,105],[113,94],[80,97],[54,113],[37,144],[32,180],[38,221],[57,261],[84,301],[160,387],[200,425],[240,387],[316,301],[343,261],[362,221],[368,180],[363,144],[346,113],[320,97],[287,94],[255,105],[230,122]];
const flat = [[170,122],[78,122],[48,149],[48,366],[68,397],[332,397],[352,366],[352,149],[322,122],[230,122]];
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

const drift = [[170,122],[105,116],[52,145],[45,296],[85,367],[150,409],[305,409],
  [360,358],[366,215],[325,144],[269,122],[230,122]];
const prism = [[170,122],[115,122],[64,156],[48,228],[85,302],[76,346],[143,404],[257,404],
  [324,346],[315,302],[352,228],[336,156],[285,122],[230,122]];

export const cabinets = {
  flat: {
    label: '基本型',
    padPrices:[350,...economy.padPrices.slice(1)],
    outline: flat,
    fans: [fan(75,389,15,0.83,-0.67,0.55),fan(325,389,15,-0.83,-0.67,0.55)],
    obstacles: [],
    slots: [
      mount(flat,4,'floor','底面中央',105),
      mount(flat,2,'left-low','左壁下部',68,0.75),
      mount(flat,6,'right-low','右壁下部',68,0.25),
      mount(flat,2,'left-high','左壁上部',68,0.25),
      mount(flat,6,'right-high','右壁上部',68,0.75)
    ]
  },
  heart: {
    label: 'ハート型',
    launchVX: 56,
    launchSpread: 12,
    outline: heart,
    fans: [fan(198,400,23,0.68,-0.83,0.36)],
    obstacles: [],
    slots: [
      mount(heart,12,'right','右下の斜面',106),
      mount(heart,9,'left','左下の斜面',106),
      mount(heart,13,'right-low','右壁下部',43),
      mount(heart,15,'right-high','右壁上部',37),
      mount(heart,6,'left-high','左壁上部',37)
    ]
  },
  hourglass: {
    label: '砂時計型',
    padPrices: [...economy.padPrices, 100000000, 2000000000],
    outline: hourglass,
    fans: [fan(69,390,17,0.85,-0.66,0.60),fan(331,390,17,-0.85,-0.66,0.60)],
    obstacles: [diamond],
    slots: [
      mount(hourglass,6,'floor','底面中央',112),
      mount(hourglass,4,'left-low','左壁下部',64),
      mount(hourglass,8,'right-low','右壁下部',64),
      mount(hourglass,2,'left-high','左壁上部',64),
      mount(hourglass,10,'right-high','右壁上部',64),
      diamondPad(2,'diamond-left','中央ブロック左下',-1),
      diamondPad(1,'diamond-right','中央ブロック右下',1)
    ]
  },
  drift: {
    label:'偏流型',
    outline:drift,
    launchVX:35,
    fans:[fan(135,386,19,0.83,-0.63,0.52),fan(329,377,15,-0.74,-0.70,0.44)],
    obstacles:[],
    slots:[
      mount(drift,5,'floor','底面',114),
      mount(drift,2,'left-high','左の縦壁',74),
      mount(drift,4,'left-low','左下の斜面',60),
      mount(drift,7,'right-low','右の縦壁',84),
      mount(drift,8,'right-high','右上の斜面',60)
    ]
  },
  prism: {
    label:'多面型',
    outline:prism,
    fans:[fan(124,377,15,0.77,-0.72,0.55),fan(277,377,15,-0.77,-0.72,0.55)],
    obstacles:[],
    slots:[
      mount(prism,6,'floor','底面',96),
      mount(prism,2,'left-high','左上の斜面',59),
      mount(prism,5,'left-low','左下の斜面',68),
      mount(prism,7,'right-low','右下の斜面',68),
      mount(prism,10,'right-high','右上の斜面',59)
    ]
  }
};
