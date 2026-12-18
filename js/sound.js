// [start, duration, initial Hz, final Hz, amplitude]. All times are seconds.
const cues = {
  pad:          [[0,.052,590,465,.105]],
  coinPurchase: [[0,.098,340,570,.17],[.012,.064,680,855,.035]],
  mergeFinish:  [[0,.096,394,510,.125],[.056,.115,587,784,.12]],
  minimum:      [[0,.095,659,674,.10],[.045,.10,831,855,.085],[.095,.128,988,1046,.075]],
  padPurchase:  [[0,.046,300,155,.17],[.043,.056,632,343,.10]],
  ascension:    [[0,.156,392,392,.105],[.067,.16,494,494,.10],[.135,.17,587,587,.095],[.203,.20,784,784,.09]]
};

export function bindSound(settings,schedule) {
  const toggle=document.getElementById('sound-enabled');
  const slider=document.getElementById('sound-volume');
  const level=document.getElementById('sound-level');
  let context,master,lastPad=-Infinity,away=document.hidden;
  const active=new Set(), last=new Map();
  // Keep pitch variation independent of the game's physics and card draws.
  let seed=(performance.now()*1000)>>>0;
  function pitchVariation() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return 1+(seed/4294967296-.5)*.07;
  }
  const audible=()=>settings.sound && settings.volume>0 && !away && !document.hidden;
  const volume=()=>settings.volume/100;
  function silence() {
    if (!context) return;
    master.gain.value=0;
    for (const oscillator of active) {
      oscillator.stop();
      oscillator.disconnect();
    }
    active.clear();
    context.suspend().catch(()=>{});
  }
  // Create and resume synchronously from a tap/key gesture, including iOS Safari.
  function unlock() {
    if (!audible()) return;
    try {
      if (!context) {
        const Audio=window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        context=new Audio();
        master=context.createGain();
        master.connect(context.destination);
      }
      master.gain.value=volume();
      if (context.state!=='running') context.resume().catch(()=>{});
    } catch { /* Play remains available without audio hardware. */ }
  }
  for (const name of ['pointerup','touchend','click','keydown']) {
    document.addEventListener(name,unlock,{capture:true,passive:true});
  }
  function visibility(hidden) {
    away=hidden;
    if (hidden) silence();
    else if (context) unlock();
  }
  document.addEventListener('visibilitychange',()=>visibility(document.hidden));
  window.addEventListener('pagehide',()=>visibility(true));
  window.addEventListener('pageshow',()=>visibility(document.hidden));

  function synthesize(event) {
    if (!audible() || context?.state!=='running' || event.offline || event.offlineSeconds!==undefined) return false;
    let kind=event.kind;
    if (kind==='coinTierPromoted' && (event.card==='C04' || event.count>1)) kind='minimum';
    if (!Object.hasOwn(cues,kind)) return false;
    const notes=cues[kind], now=context.currentTime;
    if (kind==='pad') {
      if (now-lastPad<.135 || active.size>=2) return false;
      lastPad=now;
    } else {
      if (now-(last.get(kind)??-Infinity)<.09 || active.size+notes.length>6) return false;
      last.set(kind,now);
      lastPad=now;
    }
    const pitch=kind==='pad' ? pitchVariation() : 1;
    for (const [offset,length,from,to,peak] of notes) {
      const start=now+offset,end=start+length;
      const oscillator=context.createOscillator(),env=context.createGain();
      oscillator.type='sine';
      oscillator.frequency.setValueAtTime(from*pitch,start);
      oscillator.frequency.exponentialRampToValueAtTime(to*pitch,end);
      env.gain.setValueAtTime(0,start);
      env.gain.linearRampToValueAtTime(peak,start+.004);
      env.gain.exponentialRampToValueAtTime(.0001,end-.002);
      env.gain.linearRampToValueAtTime(0,end);
      oscillator.connect(env);
      env.connect(master);
      active.add(oscillator);
      oscillator.onended=()=>{
        active.delete(oscillator);
        oscillator.disconnect();
        env.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(end);
    }
    return true;
  }
  function refresh() {
    toggle.checked=settings.sound;
    slider.disabled=!settings.sound;
    slider.value=settings.volume;
    level.value=settings.volume+'%';
    slider.setAttribute('aria-valuetext',level.value);
  }
  function adjust() {
    refresh();
    if (audible()) unlock();
    else silence();
  }
  toggle.onchange=()=>{settings.sound=toggle.checked;adjust();schedule();};
  slider.oninput=()=>{settings.volume=slider.valueAsNumber;adjust();};
  slider.onchange=schedule;
  refresh();
  return {
    play(event) {
      // Interrupted or unavailable audio must never abort a purchase or save.
      try {return synthesize(event);}
      catch {return false;}
    }
  };
}
