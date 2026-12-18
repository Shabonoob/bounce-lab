/* The release builder inserts a content hash for every precached file. */
const assets = {
  "./icons/apple-touch-icon.png": "f40bcafad371330c0a8f72bcdab98d2f85e13aa1e4a17eec0b97f8f95835f07a",
  "./icons/favicon.png": "30c8d9d09b852295000697b3aba4e3d42fea7c2f02d10cb917590e1a63d71964",
  "./icons/icon-192.png": "0690eab15576e31e29e0a32d38bac513fad07ab55429622af27045abebd6b3e4",
  "./icons/icon-512.png": "02e1d5714d8be0bc933d62590b292c3b5582ce06a2f32c7cf885b491d0f2372e",
  "./icons/maskable-512.png": "02e1d5714d8be0bc933d62590b292c3b5582ce06a2f32c7cf885b491d0f2372e",
  "./index.html": "67adf6d31a3f83d4f0367d64ec0e85c325e33e67466d4fb9c77e47cfa59ce385",
  "./js/account.js": "2454099de251cc13da38ad28bfe58daa03e5a34039d6268e029bc67772474f46",
  "./js/art.js": "4ade1e774f0f6f2e58939f76526b554aec10007be0657c4847f62ccc1833ffb6",
  "./js/automation.js": "0b1d72a08562abf772354e0b25c9879d8b9c807d10c593796f56ca7beff60f74",
  "./js/cabinet.js": "ca78234e188a865ad5b7c5bf7a99232f1d651d75eee05c4e777ae48d5fa2a4df",
  "./js/card-art.js": "cb6fdf3e97e5e77116c9e9ab52d742830de3aba4a86efab9b38cc867c7933db3",
  "./js/cards.js": "1e9c6ac2c175eb000960f5edf48c5473859b9368c84160839235fb09819c8943",
  "./js/chamber-ui.js": "682770631eb4eb3b4e2b977470363a2f61157f3db23cfb865ac2060554be7de3",
  "./js/collection.js": "49d55832fe4fc8bac1d8e972f691f56f702872013ee2923c80045a4485a86d15",
  "./js/config.js": "835a9925217fbff716ed8e4ec216765ce70b18fc1bcd75f25da2b45da591bf8b",
  "./js/economy.js": "8ed7355ef6e5845a428db391e26222dbc53e76990e5d5be16faca173b4be47ef",
  "./js/essence-ui.js": "644a59382e163b56e4a84530c425ee11b026809a940f7b939b7bf7910e7d7e81",
  "./js/essence.js": "71928b653732baac23b95b9890f074f3dc17a14b96b981fcf35128e757c6dede",
  "./js/game.js": "a71af2c3d904fbbbe48b829a99ec7defd7b75ce521687fa4a9375c47d8dd1a27",
  "./js/hit-model.js": "384df76f878d37e0288c41ae19cff293a9ae1cdd3c626e28d3e234e1e259c7db",
  "./js/hit-samples.js": "c6875801d12ae319c755dcb6e119a73f919d60b8a259323a8e0cb461155b83f5",
  "./js/input.js": "292d3f3ca2f114d3ead2999b651cd70e76b475a2cc9041f1d17d9a26b4dd4263",
  "./js/interface.js": "8be133f509cf4d8b2a2146d62c107afa098a479e34cca63bbddd41961bb34245",
  "./js/main.js": "88573dd0c7ef807fe73676e4e6a278bcc11306d9e32fa0eefac2d211b3940801",
  "./js/milestones.js": "17c0ba35d871be85302a39203c3c0c0de2db9e3fe91098040f7c2afef688f73c",
  "./js/mission-ui.js": "3b2c81e40ee342dc37536458a4c9261ec5241d000237ad7cfe510a761d763c4a",
  "./js/missions.js": "ea0b26970c74b1e23760f09e9b0044858e2bd1fb4ccb7727a5c692952b780d6f",
  "./js/money.js": "c3294437d8b7abc902d7aa591c76dbae790c4b8d5f35e9f69030e6ff66045e49",
  "./js/offline.js": "b10ed8aad9d3b762f5097332cca2600aed3c809812333bc6b7426e4fb0d75360",
  "./js/pack-ui.js": "f301b32d5c45d03291e6c4afe3d9b9881debdbf13b985e4ddacbec95d6bd6b51",
  "./js/packs.js": "ff708017826ae6ce37c44292dc4f731643c6c6e3a775b8554b940705d0c8b954",
  "./js/pad-geometry.js": "efbbc2ab69ad246442b85bf6c4b1ad00e34c5c7b4f634d5472e321323ee011c2",
  "./js/physics.js": "2a88702be4f620ed0d7dcd76eaa77098576f15ec11e195e4dcbb009e6db5a655",
  "./js/power.js": "fbbe115fb6e50c4bce51f116006ec122d1ad29d5cb0849b70b7ce263b75c8376",
  "./js/production.js": "4ab8040ba7d05dec753cadba95270d71a933f55574f3262816ccfa4e074b109a",
  "./js/profile.js": "5d7f36fb6e5ed671c99b70905cbc5ff7581e5af2cb16b4414aa852cf447beba5",
  "./js/pwa.js": "d602391131f5973329541f424b61d18e35247ca76f0608d7a4530bff022c992c",
  "./js/render.js": "0bf41c61df6b069a42fe75a15598c1a1bc1171cb43aa01fb137cbfd615467854",
  "./js/save.js": "b79917acbc4b1117e01d830cb195bbcf3c14f1d9b87fcaa11e9de2dbe13775d1",
  "./js/skills.js": "3006c1f1bef9023a1f9de93dbc92b1615cd329906dddb7c41f683fa9160f487a",
  "./js/sky.js": "fcaa7599f36c5a2c6558fab3f1cd59df4f44f25f9d798cb1165be8af8e71f6f0",
  "./js/sound.js": "bf0e5ee4a4472cfc18e6cd72b5d17cf25c7fbaa02061a6130430af450dfd6404",
  "./js/transcendence.js": "60fe1c451e6ceb83e3cdb2d44489dceeb8bfb25efce611f02b924f72e07b0773",
  "./js/tree-map.js": "55c456897838f23e3a3ae9ee12e0eaf2098d28be03cd7b362ce1d1c08528f74c",
  "./js/tree.js": "34a05dfc2910a798af13ade206f5184207c7cebc23675393a05bf0c230c78c8a",
  "./js/visual-theme.js": "010fd861f2fdca821de2bf4d6c2a65fe0c722281402ab327cd51d575600512f8",
  "./manifest.webmanifest": "d98ec42efcbf90ee11ca733e57dda4838e2949ec73b0ed18ad470e8069620555",
  "./style.css": "7f9228e14cf6d293a8a12a206eee92a14b715e2188e4cd64fdd37ee2e434b0c0",
  "./vendor/LICENSE": "bfe119ea4fd413f5f7ca3fcd63adb0c4a073ed39daa2fe7d3e6b769e21272601",
  "./vendor/three.core.min.js": "61ba0df005b05991361d040d8ff670e1aadfd0ce7aeebd1fdb0725957a8957de",
  "./vendor/three.module.min.js": "e2b5ee6bccd38fd6d8a2428546b83c5f2426d84b152ef82be8055556e3b40eb6"
};
const scope = new URL(self.registration.scope);
const cachePrefix = 'bounce-lab-shell:' + encodeURIComponent(scope.pathname) + ':';
const cacheName = cachePrefix + "1.0-rc4-f78f8a8916fe23c5";
const assetURLs = new Map(Object.entries(assets).map(([path, hash]) =>
  [new URL(path, scope).href, hash]));
const indexURL = new URL('index.html', scope).href;

function digest(bytes) {
  return crypto.subtle.digest('SHA-256', bytes).then(hash =>
    Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join(''));
}

async function installRelease() {
  const cache = await caches.open(cacheName);
  const results = await Promise.allSettled(Array.from(assetURLs, async ([url, expected]) => {
    const response = await fetch(url, {cache:'reload', redirect:'error'});
    if (!response.ok || await digest(await response.clone().arrayBuffer()) !== expected) {
      throw new Error('Release asset unavailable or changed: ' + url);
    }
    await cache.put(url, response);
  }));
  const failure = results.find(result => result.status === 'rejected');
  if (failure) {
    await caches.delete(cacheName);
    throw failure.reason;
  }
}

self.addEventListener('install', event => {
  event.waitUntil(installRelease());
});

// The browser activates after the previous release's windows have closed.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const key = request.mode === 'navigate' && url.origin === scope.origin &&
    (url.pathname === scope.pathname || url.pathname === new URL(indexURL).pathname)
    ? indexURL : url.href;
  if (!assetURLs.has(key)) return;

  event.respondWith((async () => {
    const response = await caches.match(key, {cacheName});
    if (response) return response;
    // Repair an evicted response only when the server still has this release.
    const fresh = await fetch(key, {cache:'reload', redirect:'error'});
    if (!fresh.ok || await digest(await fresh.clone().arrayBuffer()) !== assetURLs.get(key)) {
      return Response.error();
    }
    await (await caches.open(cacheName)).put(key, fresh.clone());
    return fresh;
  })());
});
