/* BI аналитика inside the platform (frontend/src/components/BiReport.tsx). The page that frames this view lends it the
   data (the platform's API client, signed in with the portal user's token, frontend/src/lib/biData.ts) and its theme;
   then the report's own scripts run as delivered and draw it. Opened on its own, the view has no data and says so. */
(function () {
  var SCRIPTS = ['d3.v7.min.js', 'bi-core.js', 'bi-main.js', 'bi-land.js', 'bi-auction.js', 'bi-invest.js', 'bi-state.js'];
  var version = location.search;
  var host = null;
  try { host = window.parent !== window ? window.parent.sezBi : null; } catch (e) { host = null; }
  var root = document.documentElement;

  function enableFullscreen() {
    var button = document.getElementById('sz-fullscreen');
    if (!button || !document.fullscreenEnabled) return;
    button.hidden = false;
    button.addEventListener('click', function () {
      var change = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
      change.catch(function () { button.hidden = true; });
    });
    document.addEventListener('fullscreenchange', function () {
      var label = document.fullscreenElement ? 'Выйти из полноэкранного режима' : 'На весь экран';
      button.title = label;
      button.setAttribute('aria-label', label);
    });
  }

  // The scripts download at once, while the platform's figures are still on their way, and then run in their order:
  // a script added with async = false keeps its place in the queue however soon it arrives.
  function preload() {
    SCRIPTS.forEach(function (src) {
      var link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'script';
      link.href = src + version;
      document.head.appendChild(link);
    });
  }

  function loadAll() {
    return Promise.all(SCRIPTS.map(function (src) {
      return new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = src + version;
        s.async = false;
        s.onload = resolve;
        s.onerror = function () { reject(new Error('BI script ' + src)); };
        document.body.appendChild(s);
      });
    }));
  }

  function start() {
    if (!host) {
      document.body.setAttribute('data-state', 'standalone');
      return;
    }
    preload();
    enableFullscreen();
    root.setAttribute('data-theme', host.theme());
    host.onTheme(function (theme) {
      root.setAttribute('data-theme', theme);
      if (window.dash) window.dash.setParams({});
    });
    Promise.resolve(host.data()).then(function (data) {
      window.__SZ_DATA__ = data;
      window.__SZ_HOST__ = host;
      return loadAll();
    }).then(function () {
      window.dash.setParams({});
      document.body.setAttribute('data-state', 'ready');
      host.ready();
    }).catch(function (error) {
      document.body.setAttribute('data-state', 'error');
      host.failed(String(error && error.message || error));
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
