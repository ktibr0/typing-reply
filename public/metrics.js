// This document is sandboxed without allow-same-origin. It cannot read the editor or its storage.
(() => {
  const site = 'https://ministry.ktibr.ru';
  if (window.parent === window || window.origin !== 'null' || location.origin !== site) return;
  const id = 115233450;
  let started = false;

  function start() {
    window.ym = function () { (window.ym.a ||= []).push(arguments); };
    window.ym.l = Date.now();
    window.ym(id, 'init', {
      defer: true, url: site + '/', referrer: '', sendTitle: false, disableYtm: true,
      webvisor: false, clickmap: false, trackLinks: false, trackHash: false,
      accurateTrackBounce: false, ecommerce: false,
    });
    window.ym(id, 'hit', site + '/', { referer: '' });
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + id;
    document.head.append(script);
  }

  window.addEventListener('message', event => {
    if (event.source !== window.parent || event.origin !== site) return;
    if (event.data === 'view' && !started) {
      started = true;
      start();
    } else if (event.data === 'video_created' && started) {
      window.ym(id, 'reachGoal', 'video_created');
    }
  });
})();
