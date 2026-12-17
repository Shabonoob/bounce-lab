const modes={normal:0,low:1000/24,off:Infinity};
export const renderInterval=mode=>modes[mode] ?? 0;

export function bindPower(settings,save) {
  const power=document.getElementById('power');
  const wake=document.getElementById('wake');
  const status=document.getElementById('wake-status');
  const supported=Boolean(navigator.wakeLock && isSecureContext);
  let sentinel=null, waiting=false;
  power.value=settings.power;
  wake.checked=settings.wake;
  wake.disabled=!supported;
  function setPower() { document.documentElement.dataset.power=settings.power; }
  function label(text) { status.textContent=text; }
  async function updateWake() {
    if (!supported) {label('この環境では画面消灯防止を利用できません。');return;}
    if (!settings.wake || document.hidden) {
      const current=sentinel;
      sentinel=null;
      if (current) await current.release().catch(()=>{});
      label('有効にするとバッテリーの消費が増える場合があります。');
      return;
    }
    if (sentinel || waiting) return;
    waiting=true;
    try {
      const lock=await navigator.wakeLock.request('screen');
      if (!settings.wake || document.hidden) await lock.release();
      else {
        sentinel=lock;
        label('画面消灯防止中 · バッテリーの消費が増える場合があります。');
        lock.addEventListener('release',()=>{
          if (sentinel===lock) {sentinel=null;label('消灯防止は一時解除されています。');}
        },{once:true});
      }
    } catch {
      label('この状態では消灯防止を開始できませんでした。');
    } finally {waiting=false;}
  }
  power.onchange=()=>{settings.power=power.value;setPower();save();};
  wake.onchange=()=>{settings.wake=wake.checked;updateWake();save();};
  document.addEventListener('visibilitychange',updateWake);
  setPower();
  updateWake();
}
