import { bindInterface, celebrate } from './interface.js';
import { renderInterval } from './power.js';
import { touchOnline } from './offline.js';
import { loadProfile, bindProfile } from './profile.js';
import { Input } from './input.js';
import { View } from './render.js';
import { registerPwa } from './pwa.js';

const localDevelopment = location.protocol === 'file:' ||
  ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
if (localDevelopment && new URLSearchParams(location.search).get('debug') === '1') {
  document.documentElement.dataset.dev = 'true';
}
registerPwa();

const haptics = {
  last: -Infinity,
  play(strong) {
    const now = performance.now();
    if (now-this.last < 95 || !navigator.userActivation?.hasBeenActive) return;
    this.last = now;
    navigator.vibrate?.(strong ? 17 : 8);
  }
};

let view, input, session, lastEffect=0;
const profile = await loadProfile(event => {
  if (['coinPurchase','mergePurchase','mergeCompleted','tierReached','padPurchase','runReset','specialCoinSpawned','specialCoinExpired','freeMergePerformed','freeCoinGenerated','coinTierPromoted'].includes(event.kind)) session?.schedule();
  if (session && !game.offlineContext) session.sound.play(event);
  if (view) {
    const mode=profile.settings.power;
    if (mode==='normal' || mode==='low' && (event.kind!=='pad' || game.normalCount<=15 || performance.now()-lastEffect>=90)) {
      view.event(event);
      if (event.kind==='pad') lastEffect=performance.now();
    }
  }
  if ((event.kind === 'pad' || event.kind === 'mergeFinish') && profile.settings.haptics) haptics.play(event.coin.tier >= 4 || event.kind === 'mergeFinish');
  if (view && event.kind==='tierReached') celebrate('NEW BEST   ·   TIER '+event.tier,'rise');
  if (event.kind === 'minimum') input?.toast('最低Tierが T'+event.tier+' に上昇');
});

const {game} = profile;
const $ = id => document.getElementById(id);
view = new View($('stage'),$('machine'),$('effects'),$('three'),game);
view.poses = profile.poses;
view.scientific = profile.settings.scientific;
const refreshInterface=bindInterface(game);
input = new Input(game,view);
session = bindProfile(profile,input,view);

let previous = performance.now(), lastUI = 0, accumulator = 0, lastDraw = 0, lastPower=null;
const frames = [];
function frame(now) {
  if (session.paused()) {
    previous = now;
    requestAnimationFrame(frame);
    return;
  }
  if (now-lastUI>=180 && session.resumeIfAbsent()) return;
  const delta = Math.max(0,Math.min(0.1,(now-previous)/1000));
  previous = now;
  const step = 1/game.physics.params.hz;
  accumulator += delta;
  while (accumulator >= step) {
    game.step(step);
    accumulator -= step;
  }
  if (now-lastUI>=180) touchOnline(game);
  const mode=profile.settings.power;
  if (mode!==lastPower) {
    frames.length=0;
    view.effects.length=0;
    view.low=mode!=='normal';
    lastPower=mode;
  }
  if (now-lastDraw>=renderInterval(mode)) {
    view.draw(Math.min(0.1,(now-lastDraw)/1000),accumulator/step);
    lastDraw=now;
    frames.push({time:now,coins:game.coins.length});
  }
  while (frames.length > 1 && now-frames[0].time > 10000) frames.shift();
  if (now-lastUI >= 180) {
    session.refresh();
    refreshInterface();
    lastUI = now;
    const start = frames.findIndex(frame => now-frame.time <= 1000);
    const rate = i => frames[i]?.time < now ? 1000*(frames.length-i-1)/(now-frames[i].time) : 0;
    input.measure(now,{short:rate(start),long:rate(0),coins:frames.length ? frames.reduce((sum,f) => sum+f.coins,0)/frames.length : game.coins.length});
  }
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange',() => {
  previous = performance.now();
  accumulator = 0;
  frames.length = 0;
});
requestAnimationFrame(frame);
