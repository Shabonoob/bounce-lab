export async function registerPwa() {
  if (location.protocol === 'file:' || !isSecureContext || !navigator.serviceWorker) return;
  const status = document.getElementById('pwa-status');
  function show(message) {
    status.hidden = false;
    status.textContent = message;
  }

  try {
    const workers = navigator.serviceWorker;
    const registration = await workers.register(new URL('./sw.js', document.baseURI), {
      updateViaCache:'none'
    });
    function refresh() {
      if (registration.waiting && registration.active) {
        show('更新を取得しました。BOUNCE LABの画面をすべて閉じて開き直すと適用されます。');
      } else if (workers.controller) {
        show('ネット接続なしでも起動できます。');
      } else if (registration.active?.state === 'activated') {
        show('オフライン起動の準備ができました。この画面を開き直すと利用できます。');
      } else {
        show('オフライン起動の準備中…');
      }
    }
    function watch(worker) {
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'redundant' && !registration.active) {
          show('オフライン用ファイルを取得できませんでした。ネット接続後に開き直してください。');
        } else {
          refresh();
        }
      });
    }
    watch(registration.installing);
    watch(registration.active);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    workers.ready.then(refresh);
    workers.addEventListener('controllerchange', refresh);
    refresh();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && navigator.onLine) registration.update().catch(() => {});
    });
  } catch {
    show('オフライン用ファイルを取得できませんでした。ネット接続後に開き直してください。');
  }
}
