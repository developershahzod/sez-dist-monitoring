(function () {
  const RAW = window.__SZ_DATA__;
  const csv = d3.dsvFormat(';');
  const sets = {};
  Object.keys(RAW).forEach((k) => { sets[k] = csv.parse(RAW[k]); });
  let params = {imetric: 'residents', region: '', ztype: ''};
  const calcs = {}, draws = {}, listeners = [];
  let cache = {};
  const data = (name) => {
    if (name in cache) return cache[name];
    let out;
    if (sets[name]) out = {status: 'ok', data: sets[name]};
    else if (calcs[name]) {
      try {
        const ins = calcs[name].inputs.map((n) => data(n));
        out = ins.every((x) => x.status === 'ok') ? {status: 'ok', data: calcs[name].fn(...ins.map((x) => x.data))} : {status: 'loading'};
      } catch (e) { console.error(name, e); out = {status: 'error', error: e}; }
    } else out = {status: 'loading'};
    cache[name] = out; return out;
  };
  const states = new Map();
  const render = () => {
    cache = {};
    document.querySelectorAll('[data-draw]').forEach((el) => {
      const d = draws[el.getAttribute('data-draw')]; if (!d) return;
      try {
        if (typeof d === 'function') d(el);
        else {
          if (!states.has(el)) states.set(el, d.mount ? d.mount(el) : {});
          d.update && d.update(el, states.get(el));
        }
      } catch (e) { console.error(el.getAttribute('data-draw'), e); }
    });
    listeners.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  };
  let queued = false;
  const schedule = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; render(); }); };
  function renderLandSelection(anchor) {
    const pane = document.getElementById('p-land');
    if (!pane.classList.contains('on')) {
      pane.style.removeProperty('--land-tail');
      return render();
    }
    const chart = anchor || document.getElementById('land-diff');
    const before = chart.getBoundingClientRect();
    const inset = document.getElementById('filters').getBoundingClientRect().bottom + 10;
    pane.style.removeProperty('--land-tail');
    if (before.top >= innerHeight || before.bottom <= inset || (!anchor && before.top > innerHeight * .6)) return render();
    const top = Math.max(before.top,inset);
    render();
    const after = chart.getBoundingClientRect();
    const destination = scrollY + after.top - top;
    const bottom = pane.getBoundingClientRect().bottom + parseFloat(getComputedStyle(pane.parentElement).paddingBottom);
    const shortfall = Math.ceil(innerHeight - top - (bottom - after.top));
    if (shortfall > 0) pane.style.setProperty('--land-tail', shortfall + 'px');
    window.scrollTo({top:destination,behavior:'instant'});
  }
  window.dash = {
    params: () => ({...params}),
    setParams: (p,anchor) => {
      const changed = ['region','ztype'].some(k => k in p && p[k] !== params[k]);
      params = {...params, ...(changed ? {zone: null,landZone: null} : {}), ...p};
      if (changed || 'landZone' in p) renderLandSelection(anchor);
      else render();
    },
    calc: (name, def) => { calcs[name] = def; },
    draw: (name, def) => { draws[name] = def; },
    data,
    onData: (f) => listeners.push(f)
  };
  // Headings and notes that name a period or a count take it from the data (periods of frontend/src/lib/biData.ts),
  // never a year written into the report. Named before the report's scripts build their info buttons from the headings.
  window.dash.period = (key) => { const p = data('periods'); return p.status === 'ok' ? ((p.data.find(r => r.key === key) || {}).text || '') : ''; };
  (function namePeriods() {
    const period = window.dash.period, through = period('auction_through');
    const auction = document.querySelector('#eauksion h2');
    if (auction) {
      auction.textContent = 'Земля на E-auksion' + (through ? ' · по ' + through.replace(/ года$/, '') : '');
      auction.dataset.scope = 'СЭЗ по республике' + (through ? ', все торги по ' + through : '') +
        '. По объявленным торгам указана стартовая стоимость. Средняя цена гектара приведена в сводке только для продажи в собственность.';
    }
    const esf = document.getElementById('esf-chart-title');
    if (esf) esf.textContent = 'Продажи по месяцам' + (period('esf_year') ? ' · ' + period('esf_year') : '');
    const esfNote = document.querySelector('#sz-esf-formula .sz-formula-example');
    if (esfNote) esfNote.textContent = ['Вся республика', period('esf_span'), 'трлн сум'].filter(Boolean).join(' · ');
    const zones = data('zones'), n = zones.status === 'ok' ? zones.data.filter(z => z.type === 'МПЗ').length : 0;
    const noun = n % 10 === 1 && n % 100 !== 11 ? 'зона' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'зоны' : 'зон';
    const option = (value) => document.querySelector('#sz-ztype option[value="' + value + '"]');
    if (option('МПЗ')) option('МПЗ').title = 'Специальные промышленные зоны и технопарки (MSZ/MIZ)' + (n ? ' · ' + n + ' ' + noun : '');
    if (option('Малые промзоны')) option('Малые промзоны').title = 'Малые промышленные зоны (KSZ), одной строкой на область';
  })();
  let rw = 0;
  window.addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(render, 200); });
  document.addEventListener('DOMContentLoaded', render);
})();
