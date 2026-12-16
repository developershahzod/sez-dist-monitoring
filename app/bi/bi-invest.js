/* «План и расход» on the Investment tab: the plan (MIIT register's project cost) and the residents' spending in the
   latest period, for the view's oblast and zone type. The platform works the figures out (frontend/src/lib/siteInvestment.ts
   over /analytics/finance, the same as the dashboard, the map and the site cards) and lends them as text. */
(function () {
  var host = window.__SZ_HOST__, section = document.getElementById('invest-pf');
  if (!section) return;
  if (!host || typeof host.investment !== 'function') { section.hidden = true; return; }
  var asked = null;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function figure(key, value, note) {
    var box = section.querySelector('[data-k="' + key + '"]');
    box.hidden = !value;
    box.querySelector('.ip-v').textContent = value || '';
    box.querySelector('.ip-s').textContent = note || '';
  }
  function percent(share) {
    if (share > 0 && share < 0.01) return '<1%';
    return (Math.round(share * 1000) / 10).toLocaleString('ru-RU') + '%';
  }
  function render(d) {
    section.hidden = !d || (!d.plan && !d.fact);
    if (section.hidden) return;
    section.querySelector('.ip-scope').textContent = [d.scope, d.period].filter(Boolean).join(' · ');
    figure('plan', d.plan, d.planNote);
    figure('fact', d.fact, d.period);
    figure('exports', d.exports, '');
    var bar = section.querySelector('.ip-bar'), list = section.querySelector('.ip-parts');
    bar.hidden = list.hidden = !d.parts.length;
    bar.replaceChildren.apply(bar, d.parts.map(function (p) {
      var i = el('i');
      i.style.flexGrow = String(p.share);
      i.style.background = 'var(--ip-' + p.key + ')';
      return i;
    }));
    list.replaceChildren.apply(list, d.parts.map(function (p) {
      var li = el('li'), dot = el('span', 'ip-dot'), text = el('span', 'ip-text');
      dot.style.background = 'var(--ip-' + p.key + ')';
      text.append(el('span', 'ip-n', p.name), el('span', 'ip-x', p.text));
      li.append(dot, text, el('span', 'ip-p', percent(p.share)));
      return li;
    }));
  }

  dash.onData(function () {
    var params = dash.params(), key = (params.region || '') + '|' + (params.ztype || '');
    if (key === asked) return;
    asked = key;
    host.investment(params.region || '', params.ztype || '').then(function (d) {
      if (asked === key) render(d);
    }, function () {
      if (asked === key) section.hidden = true;
    });
  });
})();
