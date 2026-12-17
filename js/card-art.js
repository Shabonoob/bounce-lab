import { svg, shade, glint } from './art.js';
import { rarityColors } from './visual-theme.js';

const ranks=Object.keys(rarityColors);
const palettes={
  C01:['#ffec62','#eb722a','#762d64'], C02:['#89ffbc','#1aa792','#233574'],
  C03:['#cbbcff','#9149ee','#301489'], C04:['#ffb362','#e04394','#46178f'],
  P01:['#31ffeb','#146dda','#23397a'], P02:['#ffdf69','#ff5654','#662081'],
  P03:['#cdff70','#13bb8e','#19518a'], P04:['#ffd557','#ff592f','#942255'],
  M01:['#67ecff','#3566d4','#442298'], M02:['#ffed67','#15c5c4','#11549d'],
  M03:['#fe8dff','#a548ff','#283ca8'], M04:['#ffe560','#fa7931','#66269e']
};
const circle=(x,y,r,fill,stroke='none',w=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const p=(d,fill='none',stroke='none',w=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const group=(transform,body)=>'<g transform="'+transform+'">'+body+'</g>';
const ring=(rx,ry,color,w=2)=>'<ellipse rx="'+rx+'" ry="'+ry+'" stroke="'+color+'" stroke-width="'+w+'"/>';
const multi=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const gold='#ffe672',steel='#263761',white='#f8ffff',dark='#100f38';

function illustration(id,a,b){
  const coin=mark=>circle(4,5,29,'#b85920',dark,3)+circle(0,0,29,'url(#'+a+'coin)',white,2.4)+
    circle(0,0,22,'#fda622','#bb6419',2)+circle(0,0,20,'none',gold,1.5)+mark;
  const bolt=p('M4-21-15 4H-3L-7 22 16-5H3Z','#fff9b8','#d87915',1.2);
  const crystal=(color,deep)=>p('M0-36 24-6 0 34-24-6Z',color,white,2.2)+p('M0-36 0-6H-24Z',white)+
    p('M0-6H24L0 34Z',deep)+p('M0-6-24-6 0 34Z','#ffffff5a')+p('M0-6 15-17 0-36Z','#ffffff77');
  const pad=p('M-54 20-36 7H54V27L36 42H-54Z',steel,dark,3)+
    p('M-54 20H36L54 7H-36Z',b,white,2)+p('M36 20V42L54 27V7Z','#0e183c',dark,2)+
    p('M-47 26H29V36H-47Z',dark)+multi(7,i=>group('translate('+(-42+10*i)+' 0)',p('M0 34 3 28H9L6 34Z',b)))+p('M-45 17 25 17 34 10H-36Z',white);
  const base=p('M-38 31V-14L-27-25H27L38-14V31L25 41H-25Z',steel,dark,3)+
    p('M-38-14H38V-3H-38ZM-37 22H37V30H-37Z','url(#'+a+'metal)')+
    p('M-29-3H29V22H-29Z',dark)+multi(4,i=>p('M'+(-16+10*i)+' 32v5', 'none',b,4));
  const vent=multi(3,i=>group('translate(0 '+(i*10)+')',p('M-14 0H14','none',b,3)));
  const chip=coin(glint(0,0,1.6,'#fff9b8'));
  switch(id){
    case 'C01':return p('M-80 25-29-12-44-9-7-49-13-8 75-36 32-3 55-8 12 40 14 12-42 45-28 22Z',gold)+
      p('M-70 13-24-22M32 21 67-9M-39 37-23 28','none',white,2)+group('rotate(14) scale(1.1)',coin(bolt));
    case 'C02':return group('translate(0 11) scale(1 .88)',chip)+p('M1 11Q-5-11 4-23','none','#123d59',6)+
      p('M1-9Q-26-1-34-29Q-4-33 1-9ZM0-15Q-2-44 36-43Q33-15 0-15Z','#84ff9c','#edffb7',2)+p('M0 13V-14L23-35M0-6-24-23','none','#12887d',3);
    case 'C03':return group('rotate(30)',ring(57,17,'#bfe6ff',2)+circle(-51,-8,6,white))+
      group('rotate(-30)',ring(57,17,'#ff92f1',3)+circle(52,7,6,white))+
      group('rotate(10)',crystal('#8eeaff','#7755fd'))+glint(-12,-13,1.2);
    case 'C04':return group('rotate(-21)',ring(68,14,'#ff9588',5)+ring(61,18,gold)+circle(0,0,32,'#ff6849',gold,3)+circle(0,0,26,'#100928',white,3)+
      p('M-68 0Q0 22 68 0Q0 9-68 0Z','#ffb83e',gold,2)+p('M-69 0Q0 15 69 0','none',white,3)+glint(26,-16,.96));
    case 'P01':return pad+multi(3,i=>group('translate(0 '+(-34+i*17)+')',p('M-28 10 0-4 28 10V20L0 6-28 20Z',i===0?white:b,'#1a5dc5',2)));
    case 'P02':return pad+group('rotate(-8)',p('M-41 6V-22H41V6Z','#eb373a','#ffe55c',4)+
      multi(3,i=>group('translate('+(-26+26*i)+' -8)',p('M-10-11H10V11H-10Z',white)+p('M-7-8H7V-4L0 9H-6L1-3H-7Z','#fc3867')))+
      p('M-25-24-31-39-10-31 0-46 10-31 31-39 25-24Z',gold,white,1.5));
    case 'P03':return pad+group('translate(0 -9)',circle(0,0,28,'#073e50',white,2)+multi(3,i=>group('rotate('+(i*120)+')',
      p('M-23-6Q-19-27 5-23L6-29 18-15 0-10 3-16Q-12-20-16-4Z',b))));
    case 'P04':return pad+p('M-23 14Q-42 2-21-32L-15-14Q1-25-4-49Q23-34 21-12L29-23Q41 2 19 14Z','#ff732a',gold,2)+
      p('M-12 14Q-24 3-10-12L-8-4 5-25Q6-10 14-7L18-12Q24 8 10 14Z',gold)+glint(1,0,1.15);
    case 'M01':return base+group('translate(0 -4)',circle(0,0,31,'#0f1b52','#88aaff',3)+circle(0,0,23,'#5d34a9',b,3)+
      circle(0,0,15,'#10306b','#c3efff',3)+circle(0,0,7,b)+multi(2,i=>group('rotate('+(i*180)+')',p('M40-21Q58 0 40 21 M50-25Q71 0 50 25','none',b,3))));
    case 'M02':return base+group('translate(0 -19) scale(.80)',chip)+p('M-32-12H32V-4H-32Z','#7defff',dark,2)+
      group('translate(0 10)',p('M-23-6H23V7H-23Z','#096ca1')+p('M-16-2H16V3H-16Z',dark))+
      group('translate(18 22) scale(.56)',chip)+glint(27,12,.9);
    case 'M03':return base+group('translate(0 -22) scale(.67)',crystal('#fac2ff','#8038ff'))+
      p('M-25 2-9 10-25 18ZM25 2 9 10 25 18Z',b,white,1.5)+glint(0,10,1.5);
    case 'M04':return multi(2,i=>group('translate('+(i?25:-25)+' 3) scale(.72)',base+group('translate(0 -24) scale(.83)',coin(bolt))+vent))+
      group('translate(0 2) scale(.57)',crystal('#ff9d46','#fd5264'))+glint(0,-26,1);
  }
}

export function cardArt(card,prefix) {
  const id=card.id,k=prefix+id,[light,mid,deep]=palettes[id];
  const beams=multi(16,i=>group('rotate('+(i*22.5)+')',p('M0 0 110-10 110 3Z','#ffffff10')));
  const dots=multi(24,i=>circle((i*137%156)-78,(i*61%96)-48,i%4===0?1.5:.65,'#ffffffa5'));
  return svg('<defs>'+shade(k+'field',[deep,mid,deep],.28,1)+shade(k+'coin',['#ffffc3','#ffcb21','#ff7927'],.3,1)+shade(k+'metal',[white,'#6674c6',white],.6,1)+'</defs>'+
    p('M-80-50H80V50H-80Z','url(#'+k+'field)')+beams+dots+
    group('rotate(-25)',ring(84,31,light+'55',1.2)+ring(89,36,light+'77',1))+
    illustration(id,k,light)+glint(-55,-26,.78)+glint(51,21,.74)+glint(59,-17,.44)+glint(-60,14,.36),
    '-80 -50 160 100','class="artwork" preserveAspectRatio="xMidYMid slice" stroke-linejoin="round"');
}

export function packArt(pack,prefix='store') {
  const rank=Math.max(0,ranks.indexOf(pack)),color=rarityColors[ranks[rank]];
  const k=prefix+pack;
  return svg('<defs>'+shade(k,['#172248',color,'#3e366c',color,'#253669'],1,.72)+
    shade(k+'seal',[white,color,'#8e70ff',white],1,.3)+'</defs>'+
    p('M12 3H128V178H12Z','url(#'+k+')',color,2)+
    p('M15 18H125L118 144 125 163H15L22 144Z','#0b1243cc')+
    multi(17,i=>group('translate('+(15+i*6.6)+' 0)',p('M0 4v10m0 153v10','none','#ffffffaa',2)))+
    multi(3+rank,i=>group('translate(70 83) rotate(45) scale('+(1-i*.1)+')',p('M-35-35H35V35H-35Z','none',color,1.5)))+
    group('translate(70 83) rotate(-22)',ring(56,13,color,2)+circle(0,0,27,'url(#'+k+'seal)',white,1.5)+circle(0,0,21,dark)+glint(0,0,1.93,color))+
    multi(1+rank,i=>glint(70+(i-rank/2)*14,26,.6,color))+
    '<text x="70" y="151" fill="'+white+'" text-anchor="middle" font-size="12" font-weight="900" font-family="Arial, sans-serif">BOUNCE LAB</text>'+
    p('M12 13 128 65V87L12 35ZM12 41 128 93V99L12 47Z','#ffffff20')+glint(112,53,1.12)+glint(33,109,.76),
    '0 0 140 181','class="pack-face"');
}
