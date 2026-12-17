// Original vector stamps. Only trusted drawing constants go into SVG markup.
export const svg=(body,box='0 0 24 24',attrs='')=>'<svg viewBox="'+box+'" aria-hidden="true" fill="none" xmlns="http://www.w3.org/2000/svg" '+attrs+'>'+body+'</svg>';
export const star='M0-10Q1-1 9 0Q1 1 0 10Q-1 1-9 0Q-1-1 0-10Z';
export const glint=(x,y,s=1,color='#fff')=>'<path transform="translate('+x+' '+y+') scale('+s+')" d="'+star+'" fill="'+color+'"/>';
export function shade(id,colors,x=0,y=1) {
  return '<linearGradient id="'+id+'" x2="'+x+'" y2="'+y+'">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
}
const icons={
  alert:'<path d="M12 3 2 21h20ZM12 10v4m0 3v.2"/>',
  settings:'<path d="M9.7 2h4.6l.7 2.6 2.1 1.2 2.6-.7 2.2 4-1.9 2v2l1.9 2-2.2 4-2.6-.8-2.1 1.2-.7 2.5H9.7L9 19.5l-2.1-1.2-2.6.8-2.2-4 1.9-2v-2l-1.9-2 2.2-4 2.6.7L9 4.6Z"/><circle cx="12" cy="12" r="3.8"/>',
  rise:'<path d="m3 17 9-7 9 7M5 9l7-6 7 6M9 21l3-2 3 2"/>',
  upgrades:'<circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="m10 7-4 8m8-8 4 8M8 18h8"/><path d="m12 10 2 3-2 2-2-2Z" fill="currentColor" stroke="none"/>',
  missions:'<rect x="4" y="4" width="16" height="18" rx="3"/><path d="M9 2h6v4H9z" fill="currentColor"/><path d="m8 13 3 3 5-6"/>',
  play:'<path stroke="none" fill="currentColor" d="M6 4Q6 1 9 3l12 8q1 1 0 2L9 21q-3 2-3-1Z"/>',
  collections:'<path d="M5 19 1.7 6.3 12 3.5M10 5l12 2-2.5 15-12-2Z"/><path d="m15 9 2.5 4.6L14 17l-2.5-4.6Z" fill="currentColor" stroke="none"/>',
  chambers:'<path d="m12 1.8 9 5.3v10L12 22l-9-5V7Zm-9 5.3 9 5.2 9-5.2m-9 5.2V22M8 5l9 5.2v4"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="3" fill="currentColor"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/><path stroke="#17203e" d="M12 15v2"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  rate:'<path d="M2 18 9 11 13 15 22 5M15 5h7v7"/>',
  total:'<path d="M4 20v-5m5 5V9m5 11V5m5 15V2" stroke-width="3"/>',
  coin:'<circle cx="12" cy="12" r="9"/><path d="m12 7 3.5 5-3.5 5-3.5-5Z" fill="currentColor" stroke="none"/>',
  pad:'<path d="m3 14 4-5h14l-4 5H3v4h14l4-5V9m-4 5v4M8 5l4-3 4 3"/>',
  floor:'<path d="M4 20h16M6 12l6-6 6 6m-6-6v10"/>',
  star:'<path d="m12 2 3.2 6.4 7 1-5.1 4.9 1.2 7L12 18l-6.3 3.3 1.2-7-5.1-4.9 7-1Z"/>',
  gem:'<path d="M2 9 7 3h10l5 6-10 12Zm0 0h20M9 4 7 9l5 12 5-12-2-5"/>',
  check:'<path d="m4 12 5 5L20 6" stroke-width="3"/>',
  orbit:'<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="12" ry="3" transform="rotate(-27 12 12)"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  energy:'<path d="M14 2 4 14h7l-1 8 10-12h-7Z"/>',
  repeat:'<path d="M12 12C1-5-3 28 12 12S27 28 12 12Z"/>',
  crown:'<path d="m3 5 5 5 4-7 4 7 5-5-2 12H5Zm3 16h12"/>',
  start:'<path fill="currentColor" d="'+star+'" transform="translate(12 12)"/>',
  P:'<circle cx="12" cy="12" r="9"/><path d="M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-10v2m0 8v2"/>',
  H:'<path d="M7 15C7 9 13 3 21 3c0 8-6 14-12 14Zm0-3H3l2-4 6-2m1 11v4l4-2 2-6M3 21l3-3"/><circle cx="15" cy="9" r="1"/>'
};
Object.assign(icons,{R:icons.start,E:icons.energy,A:icons.settings,D:icons.collections,T:icons.orbit});
export function icon(id) {
  return svg(icons[id],'0 0 24 24','class="ico" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"');
}
export function wordmark(){
  // A slanted, cut-corner alphabet with a minted star as its O.
  const letters={
    B:'M0 0H19L23 4V11L20 14 23 17V24L19 28H0ZM8 6V11H15V6ZM8 17V22H15V17Z',
    O:'M6 0H19L25 6V22L19 28H6L0 22V6ZM12.5 3Q13 13 22 14Q13 15 12.5 25Q12 15 3 14Q12 13 12.5 3Z',
    U:'M0 0H8V21H15V0H23V23L18 28H5L0 23Z',
    N:'M0 0H8L16 14V0H23V28H15L7 14V28H0Z',
    C:'M5 0H18L23 5V11H15V7H8V21H15V17H23V23L18 28H5L0 23V5Z',
    E:'M0 0H21V7H8V11H19V17H8V21H21V28H0Z',
    L:'M0 0H8V21H20V28H0Z',
    A:'M0 28 7 0H20L27 28H19L18 23H9L8 28ZM10 17H17L13.5 5Z'
  };
  const type=Array.from('BOUNCELAB',(l,i)=>'<path fill-rule="evenodd" fill="url(#'+(i<6?'ice':'solar')+')" transform="translate('+[0,25,52,77,102,127,158,179,208][i]+' 0)" d="'+letters[l]+'"/>').join('');
  return svg('<defs>'+shade('ice',['#ffffff','#effaff','#add7ff'])+shade('solar',['#fffc9f','#ffdf40','#ff952e'])+'</defs><g transform="translate(9 4) skewX(-11)">'+type+'</g>'+glint(59,4,.54,'#fffda3')+glint(237,28,.48,'#ffcd46'),'0 0 244 38');
}
export function buttonArt(type) {
  const defs=shade(type+'Gold',['#ffffaa','#ffcb22','#ff8424'],.35,1)+shade(type+'Blue',['#edffff','#61faff','#027aff'],.18,1)+shade(type+'Pink',['#fff6ff','#e6a0ff','#8950ff'],.15,1);
  const gold='url(#'+type+'Gold)',blue='url(#'+type+'Blue)',pink='url(#'+type+'Pink)';
  const token='<circle cx="31" cy="23" r="18" fill="#cb6819" stroke="#8c4419" stroke-width="2"/><circle cx="29" cy="20" r="18" fill="'+gold+'" stroke="#fff6a9" stroke-width="2"/><circle cx="29" cy="20" r="13.5" stroke="#e88908" stroke-width="2" fill="#ffaf18"/><path fill="#bf6316" d="m29 9 3.4 7.5 7.6 1-5.5 5.5 1.4 7.7-6.9-3.6-6.9 3.6 1.4-7.7L18 17.5l7.6-1Z"/><path fill="#fff28b" d="m29 7 3.4 7.5 7.6 1-5.5 5.5 1.4 7.7-6.9-3.6-6.9 3.6 1.4-7.7L18 15.5l7.6-1Z"/>';
  const tray='<path d="M5 28 16 18H52V29L41 40H5Z" fill="#1665be" stroke="#8af6ff" stroke-width="2"/><path d="M5 28 16 18H52L41 29H5Z" fill="'+blue+'"/><path stroke="#ecffff" stroke-width="2.5" d="M8 29H40L51 18"/><path stroke="#65edff" stroke-width="3" d="M11 34h14m3 0h5"/><path fill="'+blue+'" d="m19 20 4-10h-5L32 0l7 10h-5l-4 10Z"/>';
  const plus='<g stroke-linecap="round" stroke-width="10"><path d="M48 23v15m-7.5-7.5h15" stroke="#162044"/><path d="M48 23v15m-7.5-7.5h15" stroke="#fff" stroke-width="5"/></g>';
  const merge='<g fill="'+pink+'" stroke="#ffefff" stroke-width="1.4"><path d="m6 29 9-9 9 9-9 11Z"/><path d="m36 29 9-9 9 9-9 11Z"/><path d="M18 12 30 0l12 12-12 14Z"/></g><path fill="#8d46eb" d="M30 24V12h10ZM15 38v-9h7Zm30 0v-9h7Z"/><path fill="#fff" d="m30 2-1 10H20ZM15 22v7H8Zm30 0v7h-7Z"/><path d="M8 16 16 8m-7 0h7v7M52 16l-8-8m0 7V8h7" stroke="#e1bcff" stroke-width="3"/>';
  return svg('<defs>'+defs+'</defs>'+(type==='coin'?token+plus+glint(11,8,.75):type==='pad'?tray+plus:merge)+glint(50,5,.36),'0 -2 60 46');
}