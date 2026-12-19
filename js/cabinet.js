import { padSections, fanHousing } from './pad-geometry.js';
import { inlet } from './config.js';
import { chambers } from './visual-theme.js';

const turn=Math.PI*2;
export function gradient(ctx,x,y,X,Y,colors) {
  const g=ctx.createLinearGradient(x,y,X,Y);
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
  return g;
}
function shade(c,fill,line,w=1) {
  if(fill){c.fillStyle=fill;c.fill();}
  if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke();}
}
function box(c,x,y,w,h,r,...paint) {
  c.beginPath();c.roundRect(x,y,w,h,r);shade(c,...paint);
}
export function disc(c,x,y,r,...paint) {
  c.beginPath();c.arc(x,y,r,0,turn);shade(c,...paint);
}
function path(c,points,closed=false){
  c.beginPath();
  for(const [i,[x,y]] of points.entries())i?c.lineTo(x,y):c.moveTo(x,y);
  if(closed)c.closePath();
}
export function spark(c,x,y,r,color,n=4) {
  const points=[];
  for(let i=0;i<2*n;i++){
    const a=i*Math.PI/n,d=i%2?r*(n===4?.30:.52):r;
    points.push([x+Math.sin(a)*d,y-Math.cos(a)*d]);
  }
  path(c,points,true);shade(c,color);
}
function glow(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
  disc(c,x,y,r,g);
}
function bolt(c,x,y){
  disc(c,x,y,3.7,'#101b3d','#94abdf');
  disc(c,x,y,2,'#5672aa');
  path(c,[[x-1.3,y+1.3],[x+1.3,y-1.3]]);shade(c,null,'#171b42');
}
function stripe(c,x,y,n,color){
  c.save();c.translate(x,y);c.transform(1,0,-.46,1,0,0);
  for(let i=0;i<n;i++)box(c,i*7,0,4.4,7,1,color);
  c.restore();
}

export function drawPad(c,cabinet,slot,on,light,flash=0) {
  const spans=padSections(cabinet,slot);
  if (!slot.parts) {
    for (const span of spans) drawPadSection(c,span,on,light,flash);
    return;
  }
  // Offset the same wall polyline for each band of the casing. Intersect
  // neighbouring offsets at the corner so the face is continuous across it.
  const vertices=spans.map(({mount:{wall,along},start},i)=>{
    const [x,y]=cabinet.outline[wall], a=spans[i].angle*Math.PI/180;
    return [x+Math.cos(a)*(along+start),y+Math.sin(a)*(along+start)];
  });
  const last=spans.at(-1), a=last.angle*Math.PI/180;
  vertices.push([last.x+Math.cos(a)*last.length/2,last.y+Math.sin(a)*last.length/2]);
  const normals=spans.map(s=>[-Math.sin(s.angle*Math.PI/180),Math.cos(s.angle*Math.PI/180)]);
  c.save();c.lineJoin='round';c.lineCap='butt';
  function band(offset,width,color) {
    const points=vertices.map(([x,y],i)=>{
      const [u,v]=normals[i-1] || normals[0], [s,t]=normals[i] || normals.at(-1);
      const k=offset/(1+u*s+v*t);
      return [x+k*(u+s),y+k*(v+t)];
    });
    path(c,points);shade(c,null,color,width);
  }
  if (on) {
    band(-1.5,16,'#91a8ec');band(-1.5,14,'#091330');
    band(1,5,'#1a2447');c.setLineDash([3,3]);band(1,3,light+'9c');c.setLineDash([]);
    c.shadowColor=light;c.shadowBlur=flash?16:9;band(-5,8,light);c.shadowBlur=0;
    band(-7,2,'#ffffffce');band(-2,1,'#1182ab');
    for (const [i,angle] of [[0,spans[0].angle],[vertices.length-1,last.angle+180]]) {
      c.save();c.translate(...vertices[i]);c.rotate(angle*Math.PI/180);
      box(c,0,i===0?-9:0,4,9,1,'#eef8ff');c.restore();
    }
    if (flash) {c.globalAlpha=flash;band(-5,10,'white');}
  } else {
    band(-2,8,'#091233');c.setLineDash([4,4]);band(-2,1,'#96b8efaa');
  }
  c.restore();
}

function drawPadSection(c,slot,on,light,flash) {
  c.save();c.translate(slot.x,slot.y);c.rotate(slot.angle*Math.PI/180);
  if(slot.mount)c.translate(0,-4);
  if(slot.side)c.scale(.89,.73);
  const w=slot.length,x=-w/2;
  if(on){
    box(c,x-2,-5,w+4,15,4,'#091330','#91a8ec',1);
    box(c,x+1,2,w-2,6,2,'#1a2447');
    for(let i=x+6;i<w/2-5;i+=6)box(c,i,4,3,3,1,light+'9c');
    c.shadowBlur=flash?16:9;c.shadowColor=light;
    box(c,x,-5,w,8,3,gradient(c,0,-5,0,4,['#ffffff',light,'#1182ab']),light,1);
    c.shadowBlur=0;
    box(c,x+3,-4,w-6,2,1,'#ffffffce');
    for(const s of [-1,1])box(c,s*(w/2-3)-2,-4,4,9,1,'#eef8ff');
    if(flash){c.globalAlpha=flash;box(c,x,-6,w,11,3,'#fff');}
  }else{
    box(c,x,-2,w,8,3,'#091233','#678bc477',1);
    c.setLineDash([4,4]);box(c,x+3,0,w-6,4,2,null,'#96b8efaa',1);c.setLineDash([]);
  }
  c.restore();
}

function fan(c,{x,y,r},light){
  disc(c,x,y,r+fanHousing,'#050c25','#7293dd',1.6);
  disc(c,x,y,r+3,gradient(c,x,y-r,x,y+r,['#edfbff','#6c86cc','#29366c']),'#13173a',1.4);
  disc(c,x,y,r+.5,'#091537',light,1.8);
  disc(c,x,y,r-2,'#182963','#030b2b',2);
  for(let i=0;i<4;i++) {
    const a=(.5+i)*turn/4;
    disc(c,x+Math.cos(a)*(r+4),y+Math.sin(a)*(r+4),1,'#11204c');
  }
}
export function drawFanBlades(c,{x,y,r},time,light) {
  c.save();c.translate(x,y);c.rotate(time*4.1);
  for(let i=0;i<6;i++){
    c.rotate(turn/6);c.beginPath();c.moveTo(1,-1);
    c.quadraticCurveTo(.26*r,-.78*r,.73*r,-.4*r);
    c.quadraticCurveTo(.69*r,-.06*r,2,2);
    shade(c,i%2?light:'#c4edff');
  }
  disc(c,0,0,r*.25,'#18336d',light,1.2);disc(c,0,0,1.5,'#fff');c.restore();
}
function intake(c,{light,foil},duct){
  const x=inlet.start-18;
  if(duct){
    box(c,166,23,68,108,10,gradient(c,166,0,234,0,['#394578','#829adb','#273866','#152452','#93b6ef','#394578']),'#090e2a',4);
    box(c,171,27,58,100,6,gradient(c,171,0,229,0,['#050c26','#162759','#213a78','#0b1432']),'#172657',2);
    box(c,173,37,2,84,1,light+'aa');box(c,225,36,2,85,1,light+'aa');
    box(c,164,34,7,15,2,'#273766');
    box(c,229,34,7,15,2,'#273766');
    box(c,177,20,46,10,3,'#141c47','#748ecd');
    stripe(c,187,22,4,'#ffcd5e');
    for(let i=0;i<3;i++){
      const y=78+i*11;
      path(c,[[190,y],[200,y+5],[210,y]]);shade(c,null,light+['48','83','cb'][i],3);
    }
  }
  box(c,x,23,142,52,10,gradient(c,0,22,0,75,['#a5c5fc','#4e65af','#25366e','#151c43']),'#070f2d',4);
  box(c,x+1,24,140,48,9,null,'#98b5ff',1.4);
  box(c,x+6,30,137,22,4,'#081535','#3d5594',2);
  box(c,x+14,24,104,3,1.5,light);
  for(let i=0;i<6;i++){
    const a=63+i*17;
    path(c,[[a,37],[a+4,41],[a,45]]);shade(c,null,light+'77',2);
  }
  bolt(c,x+6,27);bolt(c,x+133,27);
  if(duct)for(const x of [168,232])box(c,x-6,106,12,21,4,foil,'#16224c',2);
}
export function drawBelt(c,time,light) {
  const y=inlet.y+6.5,x=inlet.start-10,end=inlet.x;
  c.save();
  box(c,x,y,end-x,18,9,'#080f27','#819bea',1.7);
  c.clip();
  for(let a=x+time*inlet.speed%10;a<end;a+=10){
    c.fillStyle=light;c.fillRect(a,y,6,2.5);
    c.fillStyle='#6582ce';c.fillRect(end-(a-x),y+15.5,6,2);
  }
  for(let a=x+11;a<end-6;a+=20){
    disc(c,a,y+9,5.1,'#2c417d','#6c8bd1',1);
    disc(c,a,y+9,2,light);
  }
  c.restore();
}

function field(c,key,outline,{deep,foil,light},phase) {
  path(c,outline,true);shade(c,gradient(c,90,125,310,411,[deep,'#0e1537','#111f49',deep]));
  c.save();c.clip();
  glow(c,153,152,205,foil+'44');glow(c,235,405,143,light+'24');
  c.fillStyle='#b4cffc32';
  for(let x=36;x<380;x+=14)for(let y=110;y<432;y+=14)c.fillRect(x,y,1.2,1.2);
  c.save();c.translate(200,257);
  const r=key==='hourglass'?31:53;
  c.globalAlpha=.14;
  if(key==='flat'){
    for(let j=0;j<2;j++){
      c.beginPath();c.ellipse(0,0,r+21,r*.27,-.42,j?3.46:.34,j?5.93:2.8);shade(c,null,light,3);
    }
    disc(c,0,0,r,null,light,2);disc(c,0,0,r-6,null,light);
    spark(c,0,0,34,light);spark(c,24,-24,8,light);
  }else if(key==='heart'){
    for(let i=0;i<4;i++){c.scale(.8,.8);c.translate(0,2);c.beginPath();c.moveTo(0,66);c.bezierCurveTo(175,-60,32,-115,0,-48);c.bezierCurveTo(-32,-115,-175,-60,0,66);shade(c,null,light,3);}
  }else if(key==='hourglass'){
    for(let i=0;i<2;i++){path(c,[[-56,-83],[56,-83],[0,0]],true);shade(c,null,light,3);stripe(c,-20,-62,6,light);c.rotate(Math.PI);}
  }else if(key==='drift'){
    c.rotate(-.58);
    for(let i=-2;i<=2;i++){path(c,[[-94,i*19],[0,i*19-12],[89,i*19+4]]);shade(c,null,light,5);}
  }else{
    for(let i=0;i<8;i++){c.rotate(turn/8);path(c,[[0,-78],[42,-42],[0,0],[-13,-40]],true);shade(c,null,light,1.8);}
  }
  c.restore();
  if(phase){
    for(let i=0;i<phase*11;i++)spark(c,50+i*89%304,128+i*53%268,1.4+i%4,light+'69');
    if(phase>=2)glow(c,200,265,152,foil+'44');
    if(phase>=3)for(let i=0;i<3;i++)disc(c,200,257,98+i*15,null,light+'32',.8);
  }
  path(c,outline,false);c.shadowColor='#02051f';c.shadowBlur=25;shade(c,null,'#03081c',21);
  c.restore();
}

function drawContainment(c,outline) {
  const [x,y]=outline[0], [u,v]=outline.at(-1), length=Math.hypot(u-x,v-y);
  c.save();
  c.translate(x,y);
  c.rotate(Math.atan2(v-y,u-x));
  c.fillStyle=gradient(c,0,-6,0,10,['#38efff00','#53fbffa3','#33e6ff46','#15daf900']);
  c.fillRect(0,-6,length,16);
  c.shadowColor='#00eaff';c.shadowBlur=8;
  path(c,[[0,0],[length,0]]);shade(c,null,'#baffffed',1.8);
  c.setLineDash([6,5]);
  path(c,[[5,4],[length-5,4]]);shade(c,null,'#76f9ffad',1.2);
  c.setLineDash([]);
  for (const end of [0,length]) {
    disc(c,end,0,5,'#0b345c','#7bffff',1.7);
    disc(c,end,0,2.4,'#d3ffff');
  }
  c.restore();
}

// The inner rail follows the authored wall path, including the open inlet.
export function paintCabinet(c,key,cabinet,slots,available,phase=0,containment=false) {
  const style=chambers[key],{foil,light,pad}=style,outline=cabinet.outline;
  c.save();c.lineCap=c.lineJoin='round';
  const bottom=Math.max(...outline.map(p=>p[1]));
  if(key!=='heart'){
    box(c,86,bottom+4,228,19,6,'#0b102d','#52639f',2);
    box(c,115,bottom+10,170,8,4,'#060922');
    for(let i=0;i<18;i++)box(c,121+i*9,bottom+12,5,3,1,i%6<phase+1?light:'#2c426e');
    for(const x of [95,305])bolt(c,x,bottom+14);
  }
  c.save();c.translate(0,7);path(c,outline);c.shadowBlur=16;c.shadowColor='#030626';shade(c,null,'#040720',30);c.restore();
  field(c,key,outline,style,phase);
  intake(c,style,cabinet.duct);
  path(c,outline);
  const metal=gradient(c,30,120,358,409,['#5d78cc','#e2faff','#7086cc','#364688','#899dec','#283665','#a0baff']);
  shade(c,null,'#0a1132',29);shade(c,null,metal,25);shade(c,null,'#213164',21);
  shade(c,null,gradient(c,0,95,0,402,['#879def','#3b5196','#25326b',foil,'#1b2c61']),17);
  shade(c,null,'#0b143a',10);
  c.shadowColor=light;c.shadowBlur=8;shade(c,null,light,4);c.shadowBlur=0;
  shade(c,null,'#f1ffff',1.35);
  for(const [i,[x,y]] of outline.entries())if(!i || i===outline.length-1 || (key==='heart'?i%4===2:i%2)){
    disc(c,x,y,6,'#26376d','#afc5ff');bolt(c,x,y);
  }
  if(key==='hourglass'){
    for(const x of [94,263]){
      box(c,x-3,114,50,16,4,'#182755','#8294d9');stripe(c,x+6,118,5,'#ffcc50');
    }
  }
  if(containment)drawContainment(c,outline);
  for(const pts of cabinet.obstacles){
    path(c,pts,true);shade(c,gradient(c,184,157,211,188,['#fff7c8',light,foil,'#892945']),'#13112d',2);
    path(c,pts.map(([x,y])=>[200+(x-200)*.7,173+(y-173)*.7]),true);shade(c,'#4d2857',light);
    spark(c,200,173,8,'#fff8be');
  }
  for(const slot of cabinet.slots)if(slots.includes(slot.id)||available.includes(slot))drawPad(c,cabinet,slot,slots.includes(slot.id),pad);
  for(const item of cabinet.fans)fan(c,item,light);
  c.restore();
}
