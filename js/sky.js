import { glint, shade, svg } from './art.js';

// Decorative geometry never consumes random draws from the game.
export function stars(width,height,count,seed=95) {
  const roll=()=>((seed=seed*16807%2147483647)/2147483647);
  let out='';
  for(let i=0;i<count;i++){
    const x=Math.round(roll()*width),y=Math.round(roll()*height),size=roll()**4;
    const color=['#fff7cd','#a0dfff','#ffbbee','#dfdeff'][i%4];
    out+=size>.92 ? glint(x,y,.22+.36*roll(),color) :
      '<circle cx="'+x+'" cy="'+y+'" r="'+(.45+size).toFixed(2)+'" fill="'+color+'" opacity="'+(.3+roll()*.65).toFixed(1)+'"/>';
  }
  return out;
}

function planet(id,colors,ring) {
  const sphere='<circle r="58" fill="url(#'+id+')" stroke="'+colors[0]+'" stroke-width="1.4"/><path d="M-53-20Q-9-8 52-24M-57 7Q0 17 57 3M-37 39Q9 44 43 34" stroke="'+colors[0]+'" opacity=".15" stroke-width="6"/><path d="M-52 22A58 58 0 0 1 30-49Q-37-59-52 22" fill="#fffad3" opacity=".58"/><path d="M-50 28Q39 47 44-37A58 58 0 0 1-50 28" fill="#331883" opacity=".34"/>';
  const rings='<ellipse rx="102" ry="16" stroke="'+colors[1]+'" stroke-width="10"/><ellipse rx="113" ry="21" stroke="#ffe6c5" stroke-width="1.7"/><ellipse rx="91" ry="13" stroke="#fff6b4" stroke-width="2"/>';
  return '<defs>'+shade(id,colors,.24,1)+'</defs>'+(ring?rings:'')+sphere+(ring?'<path d="M-102 0a102 16 0 0 0 204 0" stroke="#ffa0ae" stroke-width="10"/><path d="M-103 2a103 15 0 0 0 206 0" stroke="#ffe5a7" stroke-width="3"/><path d="M-113 0a113 21 0 0 0 226 0" stroke="#ffd6c9" stroke-width="1.7"/>':'');
}
function towers(n,y,h,base,seed) {
  let result='';
  const roll=()=>((seed=seed*48271%2147483647)/2147483647);
  for(let x=0;x<1600;){
    const w=Math.round(14+roll()*n),top=Math.round(y-(.18+.82*roll())*h);
    const light=roll()<.5?'#62eaff':'#ff9fe2';
    result+='<g transform="translate('+x+' '+top+')"><path fill="'+base+'" d="M0 200V5L5 0H'+w+'V200Z"/><path stroke="'+light+'" opacity=".5" d="M0 64V5L5 0H'+w+'"/>';
    if(roll()<.44)result+='<path d="M9 1v-21" stroke="'+base+'" stroke-width="3"/><circle cx="9" cy="-20" r="1.8" fill="'+light+'"/>';
    for(let i=0;i<5;i++)if(roll()<.66)result+='<path d="M5 '+(8+i*7)+'h'+Math.round((w-7)*roll())+'" opacity=".65" stroke="'+light+'" stroke-dasharray="4 2" stroke-width="2"/>';
    result+='</g>';x+=w+1;
  }
  return result;
}
export function mountSky() {
  const sky=document.getElementById('sky');
  const sunset='<defs>'+shade('space',['#080e29','#161b50','#473394','#d0629c','#231d57'])+
    '<radialGradient id="cloud"><stop stop-color="#8763ff" stop-opacity=".48"/><stop offset="1" stop-color="#625cf3" stop-opacity="0"/></radialGradient></defs>'+
    '<path fill="url(#space)" d="M0 0h1600v900H0z"/><ellipse cx="790" cy="425" rx="850" ry="236" fill="url(#cloud)" transform="rotate(-18 800 440)"/>'+
    '<g fill="#c08cff" opacity=".13"><path d="M0 400 945 260 0 428ZM480 405 1490 211 1600 226ZM0 633 1600 430 1600 486ZM1600 394 1220 455 1600 437Z"/></g>';
  const skyline='<path fill="#4e3379" d="M0 575 145 531 233 580 362 503 466 580 564 559 698 615 805 522 969 585 1130 548 1243 588 1384 506 1600 585V900H0Z"/>'+
    towers(19,673,98,'#392968',632)+towers(34,730,116,'#211d51',41)+towers(60,806,132,'#111336',73)+
    '<path fill="#0a1028" d="M0 791h1600v109H0z"/>';
  sky.innerHTML=svg(sunset+stars(1600,590,730)+skyline,'0 0 1600 900','class="skyline" preserveAspectRatio="xMidYMid slice"')+
    svg(planet('rose',['#fff9b8','#ff988b','#e756a2','#6034be'],true)+glint(82,11,.6),'-118 -68 236 136','class="planet rose"')+
    svg(planet('cyan',['#b9ffff','#4aafff','#6449d8','#292573'],false),'-62 -62 124 124','class="planet cyan"')+
    svg('<path d="M-54 20 60-20 0 5Z" fill="#baf9ff"/>'+glint(-50,19,.82),'-60 -22 124 54','class="comet"');
}
