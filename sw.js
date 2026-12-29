// 서비스 워커: 앱 파일을 기기에 저장해 인터넷 없이도, 느린 와이파이에서도 바로 열리게 한다
const CACHE = 'continote-0.10.0-my8zdx9l';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-180.png', './vendor/pdf.min.mjs', './vendor/pdf.worker.min.mjs'];
// PDF 보조 파일: 하나쯤 빠져 있어도 앱은 오프라인으로 열려야 하므로 따로 받는다
const EXTRA = ['./team.min.mjs', './vendor/cmaps/Adobe-Korea1-0.bcmap', './vendor/cmaps/Adobe-Korea1-1.bcmap', './vendor/cmaps/Adobe-Korea1-2.bcmap', './vendor/cmaps/Adobe-Korea1-UCS2.bcmap', './vendor/cmaps/KSC-EUC-H.bcmap', './vendor/cmaps/KSC-EUC-V.bcmap', './vendor/cmaps/KSC-H.bcmap', './vendor/cmaps/KSC-Johab-H.bcmap', './vendor/cmaps/KSC-Johab-V.bcmap', './vendor/cmaps/KSC-V.bcmap', './vendor/cmaps/KSCms-UHC-H.bcmap', './vendor/cmaps/KSCms-UHC-HW-H.bcmap', './vendor/cmaps/KSCms-UHC-HW-V.bcmap', './vendor/cmaps/KSCms-UHC-V.bcmap', './vendor/cmaps/KSCpc-EUC-H.bcmap', './vendor/cmaps/KSCpc-EUC-V.bcmap', './vendor/cmaps/UniKS-UCS2-H.bcmap', './vendor/cmaps/UniKS-UCS2-V.bcmap', './vendor/cmaps/UniKS-UTF16-H.bcmap', './vendor/cmaps/UniKS-UTF16-V.bcmap', './vendor/cmaps/UniKS-UTF32-H.bcmap', './vendor/cmaps/UniKS-UTF32-V.bcmap', './vendor/cmaps/UniKS-UTF8-H.bcmap', './vendor/cmaps/UniKS-UTF8-V.bcmap', './vendor/wasm/jbig2.wasm', './vendor/wasm/openjpeg.wasm', './vendor/wasm/qcms_bg.wasm'];
const fresh = (u) => new Request(u, { cache: 'reload' });          // 브라우저에 남은 예전 파일 말고 새 파일로
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map(fresh)).then(() => Promise.all(EXTRA.map((u) => c.add(fresh(u)).catch(() => {}))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return;              // 새 버전 확인은 항상 인터넷에서
  const nav = req.mode === 'navigate';
  // 새 버전이 있으면 그것을 쓰고 기기에도 저장해 둔다
  const net = fetch(nav ? url.href : req, { cache: 'no-cache' }).then((res) => {
    if (!res || !res.ok) throw new Error('응답 ' + (res && res.status));
    const a = res.clone(), b = nav ? res.clone() : null;
    e.waitUntil(caches.open(CACHE).then((c) => Promise.all([c.put(nav ? './' : req, a), b && c.put('./index.html', b)])).catch(() => {}));
    return res;
  });
  const saved = () => caches.match(nav ? './index.html' : req, { ignoreSearch: true });
  e.respondWith((async () => {
    // 인터넷이 느리면 오래 기다리지 않고 저장해 둔 것으로 연다(새 버전은 열린 뒤에 알려 준다)
    const slow = new Promise((r) => setTimeout(r, nav ? 3000 : 8000, 'slow'));
    const first = await Promise.race([net.catch(() => 'fail'), slow]);
    if (first !== 'slow' && first !== 'fail') return first;
    return (await saved()) || net.catch(() => Response.error());
  })());
});

/* ───────── 알림 ───────── */
self.addEventListener('push', (e) => {
  let n = {}; try { n = e.data.json(); } catch (x) { /* 글이 없으면 짧게만 */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(n.title || '콘티노트', { body: n.body || '새 소식이 있습니다', tag: n.tag || 'note', renotify: true, icon: './icons/icon-192.png', badge: './badge.png', data: { set: n.set || '' } }),
    n.tag !== 'hi' && self.navigator.setAppBadge ? self.navigator.setAppBadge().catch(() => {}) : null]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const set = (e.notification.data || {}).set || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (l) => {
    const c = l.find((x) => x.visibilityState === 'visible') || l[0]; if (!c) return self.clients.openWindow('./' + (set ? '#set=' + encodeURIComponent(set) : ''));
    c.postMessage({ open: set }); return c.focus();
  }));
});
