// Paymory · PWA：正式域名自动注册；本地默认不注册，?pwa=test 才启用，避免 SW 缓存干扰开发与最坏数据注入。
window.PM = window.PM || {};
PM.pwa = (function () {
  const bar = document.getElementById('pwaUpdate');
  const button = document.getElementById('pwaRefresh');
  const local = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
  const testMode = new URLSearchParams(location.search).get('pwa') === 'test';
  // SW 按路径接管，查询参数不会限定作用域；本地测试过后，无查询的开发页要主动摘掉测试 SW，避免读到旧 data.js
  if (local && !testMode && 'serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .then(() => ('caches' in window ? caches.keys() : []))
      .then((names) => Promise.all(names.filter((n) => n.startsWith('paymory-')).map((n) => caches.delete(n))))
      .catch(() => {});
  }
  const enabled = (!local || testMode) && ('serviceWorker' in navigator) && window.isSecureContext;
  let waiting = null;
  let hadController = !!navigator.serviceWorker.controller;
  let reloading = false;

  function show(worker) {
    waiting = worker || null;
    if (bar) bar.hidden = false;
  }

  function cacheResources() {
    const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(location.origin));
    if (urls.length && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'CACHE_URLS', urls });
  }

  function init() {
    if (!enabled || !bar || !button) return;
    button.addEventListener('click', () => {
      if (waiting) waiting.postMessage('SKIP_WAITING');
      else location.reload();
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // 首次安装也会 claim，但那时没有旧 controller：不刷新，只把页面已经取过的资源补进离线缓存
      if (!hadController) {
        hadController = true;
        if (document.readyState === 'complete') cacheResources();
        else addEventListener('load', cacheResources, { once: true });
        return;
      }
      if (reloading) return;
      reloading = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js', { scope: './' }).then((reg) => {
      if (reg.waiting) show(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) show(worker);
        });
      });
    }).catch(() => { /* PWA 是增强，注册失败不阻塞本子 */ });
  }

  return { init, enabled, show };
})();
PM.pwa.init();
