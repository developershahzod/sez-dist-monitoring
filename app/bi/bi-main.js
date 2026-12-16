(function () {
  const L = d3.formatLocale({decimal: ',', thousands: ' ', grouping: [3], currency: ['', '']});
  const f0 = L.format(',.0f'), f1 = L.format(',.1f');
  const reduce = !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.SZ = {
    f0, f1, reduce,
    dur: reduce ? 0 : 1000,
    ease: d3.easeCubicOut,
    fmt: (v, d) => (v === null || v === undefined || isNaN(v) ? '—' : (d ? f1(v) : f0(v))),
    region: () => dash.params().region || '',
    setRegion: (r) => dash.setParams({region: (r && r !== SZ.region()) ? r : ''}),
    tip(box) {
      let t = box.querySelector(':scope > .sz-tip');
      if (!t) { t = document.createElement('div'); t.className = 'sz-tip'; t.hidden = true; box.appendChild(t); }
      return {
        show(ev, lines) {
          t.replaceChildren(...lines.map((s) => { const d = document.createElement('div'); d.textContent = s; return d; }));
          t.hidden = false;
          const b = box.getBoundingClientRect();
          let x = ev.clientX - b.left + 14, y = ev.clientY - b.top + 14;
          if (x + 250 > b.width) x = Math.max(0, ev.clientX - b.left - 262);
          t.style.left = x + 'px'; t.style.top = y + 'px';
        },
        hide() { t.hidden = true; }
      };
    },
    animate(st, to, render, dur) {
      cancelAnimationFrame(st.raf);
      if (reduce || st.v === to) { st.v = to; render(to); return; }
      const from = st.v ?? 0, t0 = performance.now(), D = dur || 1500;
      const step = (t) => {
        const p = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - p, 4);
        render(from + (to - from) * e);
        if (p < 1) st.raf = requestAnimationFrame(step); else { st.v = to; render(to); }
      };
      st.raf = requestAnimationFrame(step);
    }
  };
  const root = document.querySelector('.sz');
  if (root && !reduce) {
    root.classList.add('sz-intro');
    document.querySelectorAll('.sz-hs, .sz-k, .sz-sec .sz-card').forEach((c, i) => c.style.setProperty('--i', i));
    setTimeout(() => root.classList.remove('sz-intro'), 3200);
  }
})();

const utilityIcons = {
  'Электричество':'M13 2 4 14h7l-1 8 10-13h-8z',
  'Газ':'M12 2c.8 6-7 8-7 13a7 7 0 0 0 14 0c0-5-2.8-8.7-7-13Zm0 10c0 2-3 3.4-3 6a3 3 0 0 0 6 0c0-2-1-4-3-6Z',
  'Вода':'M12 2C9 7 4.8 10.6 4.8 15a7.2 7.2 0 0 0 14.4 0C19.2 10.6 15 7 12 2ZM8 15a4 4 0 0 0 4 4',
  'Канализация':'M3 5h4v6a6 6 0 0 0 6 6h6v4h-6A10 10 0 0 1 3 11ZM2 5V2h6v3H2Zm17 11h3v6h-3zM13 4v7m-3-3 3 3 3-3'
};
const landDelta = (dir,cad) => Math.round((dir-cad)*100)/100;
const N = (v) => (v === null || v === undefined || v === '' ? 0 : +v);
const share = (part, whole) => Number.isFinite(part) && whole > 0 ? part / whole : null;
const zoneKinds = { 'СЭЗ': 'СЭЗ', 'МПЗ': 'спецпромзоны', 'Малые промзоны': 'малые промзоны', 'Другие': 'другие зоны' };
const zoneTotal = (zones, field) => zones.length && zones.every(z => z[field] !== '' && Number.isFinite(+z[field]))
  ? d3.sum(zones, z => +z[field]) : null;
dash.calc('zone_context', {
  inputs: ['zones'],
  fn: (zones) => {
    const {region, ztype, zone} = dash.params();
    if (!region) return {visible: [], current: null, peers: [], local: false};
    const visible = zones.filter(z => z.region === region && (!ztype || z.type === ztype))
      .sort((a,b) => N(b.tax_paid_bn) - N(a.tax_paid_bn));
    const preferred = visible.filter(z => z.type === 'СЭЗ');
    const current = visible.find(z => z.zone === zone)
      || d3.greatest(preferred.length ? preferred : visible, z => N(z.residents));
    const peers = current ? visible.filter(z => z.type === current.type) : [];
    return {visible, current, peers, local: zone !== ''};
  }
});
const localFields = {
  land: ['lots_ha'], free: ['free_ha'], res: ['residents'], emp: ['employees'],
  tax: ['tax_paid_bn'], trade: ['export_musd', 'Экспорт, млн $', 1],
  mib: ['mib_debtors'], miit: ['miit_cost_bn', 'Проекты МИИТ, млрд сум']
};
dash.calc('kpi', {
  title: 'Сводные показатели',
  description: 'Суммы по выбранной области (или по всем) и производные доли.',
  inputs: ['regions', 'econ', 'zone_context'],
  fn: (regions, econ, context) => {
    const r = dash.params().region || '';
    const rows = regions.filter((x) => !r || x.region === r);
    const s = (k) => d3.sum(rows, (x) => N(x[k]));
    const fact = (block, label) => econ.find(x => x.block === block && x.label === label);
    // A company with sites in two oblasts is one resident of the republic: the whole country takes the platform's count.
    const lots = s('lots_ha'), occ = s('occupied_ha'), res = r ? s('residents') : (N(fact('recon', 'Резиденты')?.value) || s('residents')), imp = s('import_musd');
    const jobs = fact('jobs', 'Факт у предприятий с планом');
    const applications = N(fact('miit_kpi', 'Заявок')?.value);
    const launched = N(fact('miit_status', 'Запущен')?.value);
    const {current, peers, local} = context;
    const levels = {
      land: share(occ, lots), free: share(s('free_ha'), lots),
      res: share(res - s('liquidated'), res), emp: r ? null : share(+jobs?.value, +jobs?.n),
      tax: share(s('tax_debt_bn'), s('tax_paid_bn')), trade: share(s('export_musd'), imp),
      mib: share(s('mib_debtors'), res), miit: r ? null : share(launched, applications)
    };
    const contribution = local ? {} : null;
    if (local) for (const [id, [field, title, dec = 0]] of Object.entries(localFields)) {
      const value = current && current[field] !== '' ? +current[field] : null;
      const total = zoneTotal(peers, field);
      contribution[id] = {value, total, title, dec};
      levels[id] = share(value, total);
    }
    return [{
      levels, contribution,
      job_actual: r ? s('employees') : +jobs?.value, job_plan: r ? null : +jobs?.n,
      registry_cost: r ? s('miit_cost_bn') / 1000 : +fact('miit_kpi', 'Стоимость')?.value,
      applications: r ? null : applications, launched: r ? null : launched,
      sites: s('sites'), lots_ha: lots, occupied_ha: occ, free_ha: s('free_ha'),
      occupancy_pct: lots ? Math.round(occ / lots * 1000) / 10 : null,
      residents: res, liquidated: s('liquidated'), employees: s('employees'),
      emp_per_ha: occ ? Math.round(s('employees') / occ * 10) / 10 : null,
      tax_paid_bn: s('tax_paid_bn'), tax_debt_bn: s('tax_debt_bn'),
      export_musd: s('export_musd'), import_musd: imp, export_bn: s('export_bn'),
      export_cover_pct: imp ? Math.round(s('export_musd') / imp * 100) : null,
      mib_debtors: s('mib_debtors'), mib_debt_bn: s('mib_debt_bn'),
      mib_share_pct: res ? Math.round(s('mib_debtors') / res * 1000) / 10 : null,
      miit_projects: s('miit_projects'), miit_jobs: s('miit_jobs'),
      miit_cost_trn: Math.round(s('miit_cost_bn') / 100) / 10
    }];
  }
});
// В сводке по регионам есть готовые площади и экспорт в сумах.
// Для зон занятая площадь определяется по участкам, экспорт дан в млн долларов.
function comparisonRow(x, regional = false) {
  const number = k => x[k] == null || x[k] === '' ? null : +x[k];
  const lots = number('lots_ha'), free = number('free_ha');
  const occupied = regional ? number('occupied_ha') : lots == null || free == null ? null : Math.max(0, lots - free);
  const tax = number('tax_paid_bn'), staff = number('employees'), res = number('residents'), debtors = number('mib_debtors');
  const ratio = (part, total, factor, decimals) => part == null || !(total > 0) ? null
    : Math.round(part * factor / total * 10 ** decimals) / 10 ** decimals;
  return {
    name: x.zone || x.region, region: x.region, zone:x.zone, residents:res, employees:staff, mib_debtors:debtors,
    lots_ha:lots, occupied_ha:occupied, free_ha:free, tax_paid_bn:tax,
    occupancy_pct:x.zone ? number('occupancy_pct') : ratio(occupied, lots, 100, 1),
    tax_per_ha:ratio(tax, occupied, 1, 2), emp_per_ha:ratio(staff, occupied, 1, 1),
    export_bn:number('export_bn'), export_musd:number('export_musd'),
    mib_share_pct:ratio(debtors, res, 100, 1), readiness_pct:number('readiness_pct')
  };
}

dash.calc('region_metrics', {
  title: 'Сравнение регионов',
  inputs: ['regions','zones'],
  fn: (regions,zones) => {
    const {ztype} = dash.params();
    if (!ztype) return regions.map(r => comparisonRow(r,true));
    const groups = d3.group(zones.filter(z => z.type === ztype), z => z.region);
    const fields = ['lots_ha','free_ha','tax_paid_bn','employees','residents','mib_debtors','export_musd'];
    return Array.from(groups, ([region,items]) => {
      const totals = Object.fromEntries(fields.map(k => [k,zoneTotal(items,k)]));
      return comparisonRow({region,...totals});
    });
  }
});
dash.calc('zone_metrics', {
  title: 'Сравнение зон внутри региона',
  inputs: ['zone_context'],
  fn: ctx => (ctx.local ? ctx.peers : ctx.visible).map(z => comparisonRow(z))
});

(function () {
  const reset = document.getElementById('sz-reset'), zoneType = document.getElementById('sz-ztype');
  reset.addEventListener('click', () => dash.setParams({region: '', ztype: ''}));
  zoneType.addEventListener('change', () => dash.setParams({ztype: zoneType.value}));
  dash.onData(() => {
    const {region, ztype} = dash.params();
    zoneType.value = ztype;
    reset.disabled = !region && !ztype;
  });

  dash.draw('region_select', (s) => {
    const g = dash.data('regions');
    s.replaceChildren(new Option('Вся республика', ''), ...(g.status === 'ok' ? g.data : []).map((r) => new Option(r.region, r.region)));
    s.value = SZ.region();
    s.onchange = () => dash.setParams({region: s.value});
  });

  const kpiRow = () => { const k = dash.data('kpi'); return k.status === 'ok' && k.data && k.data[0] ? k.data[0] : null; };
  dash.draw('zone_scope', box => {
    box.hidden = !SZ.region();
    if (box.hidden) return;
    const {visible, current, local, peers} = dash.data('zone_context').data;
    const s = box.querySelector('select');
    s.replaceChildren(new Option('Вся область', ''), ...visible.map(z => new Option(z.zone, z.zone)));
    if (!current) {
      const prompt = new Option('Нет подходящих зон', '-');
      prompt.disabled = true;
      s.prepend(prompt);
    }
    s.value = local ? current?.zone ?? '-' : '';
    s.onchange = () => dash.setParams(s.value ? {zone: s.value} : {zone: '', ztype: ''});
    box.querySelector('span').textContent = !current ? 'Выберите другой тип зоны или всю область' : local
      ? 'Вклад зоны · ' + zoneKinds[current.type] + ' в регионе (' + peers.length + ')'
      : 'Итоги по всем типам зон';
  });
  dash.draw('k_emp_plan', el => {
    const row = kpiRow();
    el.textContent = row?.job_plan ? 'из ' + SZ.fmt(row.job_plan) + ' по плану МИИТ' : 'всего по области';
  });
  dash.draw('k_miit_status', el => {
    const row = kpiRow();
    el.textContent = row?.applications ? 'запущено ' + SZ.fmt(row.launched) + ' из ' + SZ.fmt(row.applications)
      : 'проектов ' + SZ.fmt(row?.miit_projects) + ', мест по плану ' + SZ.fmt(row?.miit_jobs);
  });
  const waterStyles = {
    staffPlan: ['#4785df', 'Рабочие места относительно плана МИИТ'],
    firmsPlan: ['#22c790', 'Доля предприятий на уровне плана'],
    domesticFund: ['#22c790', 'Доля капитала Узбекистана в уставном фонде'],
    foreignFund: ['#8672ec', 'Доля иностранного капитала в уставном фонде'],
    launches: ['#22c790', 'Доля запущенных проектов в реестре МИИТ'],
    esfVat: ['#22c790', 'Доля НДС в продажах'],
    tradeExport: ['#557df5', 'Покрытие импорта экспортом'],
    taxPaid: ['#4785df', 'Уплачено от начисленных налогов'],
    land: ['#478dec', 'Занято земли'],
    free: ['#22c790', 'Доля доступной земли'],
    res: ['#8b85ed', 'Доля резидентов без отметки о ликвидации'],
    emp: ['#25afd4', 'Выполнение плана по рабочим местам у предприятий с планом МИИТ'],
    tax: ['#f3a347', 'Отношение налогового долга к уплаченным налогам'],
    trade: ['#557df5', 'Покрытие импорта экспортом'],
    mib: ['#f36570', 'Доля должников МИБ среди резидентов'],
    miit: ['#8672ec', 'Доля запущенных проектов в реестре МИИТ'],
    siteAreas: ['#478dec', 'Соотношение площадей площадок'],
    siteGap: ['#f3a347', 'Площадки с отклонением больше 10%'],
    lotContours: ['#f36570', 'Участки с разными контурами'],
    lotAreas: ['#8b85ed', 'Соотношение площадей участков']
  };

  function mountWater(grid) {
    const W = 320, H = 160, n = 40, dx = W / n, tau = Math.PI * 2;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cards = new Map();
    let visible = false, frame = 0, previous = 0, time = 0, activeUntil = 0;

    function disturb(c, x, force) {
      if (reduce.matches) return;
      for (let i = 0; i <= n; i++) {
        const d = (i / n - x) * 13;
        c.speed[i] += force * (1 - d*d) * Math.exp(-d*d / 2);
      }
      activeUntil = performance.now() + 2600;
    }

    function step(c, dt) {
      c.rise += (48 * (c.target - c.level) - 13.5 * c.rise) * dt;
      c.level = Math.max(0, Math.min(1, c.level + c.rise * dt));
      if (Math.abs(c.level - c.target) < 0.0001 && Math.abs(c.rise) < 0.001) {
        c.level = c.target;
        c.rise = 0;
      }
      const h = c.height, v = c.speed, damp = Math.exp(-2.9 * dt);
      for (let i = 0; i <= n; i++) {
        const left = h[i ? i - 1 : 1], right = h[i === n ? n - 1 : i + 1];
        v[i] = (v[i] + 1850 * (left + right - 2 * h[i]) * dt) * damp;
      }
      let mean = 0;
      for (let i = 0; i <= n; i++) {
        h[i] += v[i] * dt;
        mean += (i === 0 || i === n) ? h[i] / 2 : h[i];
      }
      for (let i = 0; i <= n; i++) h[i] -= mean / n;
    }

    function paint(c) {
      const ctx = c.ctx, line = H * (1 - c.level);
      ctx.clearRect(0, 0, W, H);
      if (!c.level) return;
      const phase = c.phase + time * 0.78;
      const swell = Math.min(1, line / 8, (H - line) / 8);
      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let i = 0; i <= n; i++) {
          const a = tau * i / n;
          const wave = layer
            ? 5.2 * Math.sin(a + phase) + 1.3 * Math.sin(2*a - time + c.phase) + c.height[i]
            : 4.4 * Math.sin(a - time * 0.55 + c.phase + 1.9) - 1.4 + c.height[i] * 0.55;
          ctx.lineTo(i * dx, line + swell * wave);
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fillStyle = layer ? c.fill : c.color + '26';
        ctx.fill();
        if (layer && swell) {
          ctx.lineWidth = 1.35;
          ctx.strokeStyle = document.documentElement.dataset.theme === 'dark' ? 'rgba(209,233,255,.28)' : 'rgba(255,255,255,.76)';
          ctx.stroke();
        }
      }
    }

    function tick(now) {
      frame = 0;
      if (!visible || reduce.matches) return;
      frame = requestAnimationFrame(tick);
      if (now > activeUntil && now - previous < 40) return;
      const dt = Math.max(0, Math.min((now - previous) / 1000, 0.065));
      const steps = Math.max(1, Math.ceil(dt * 100));
      previous = now;
      time += dt;
      for (const c of cards.values()) {
        for (let j = 0; j < steps; j++) step(c, dt / steps);
        paint(c);
      }
    }

    function syncMotion() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (reduce.matches) {
        time = 0;
        for (const c of cards.values()) {
          c.height.fill(0);
          c.speed.fill(0);
          c.level = c.target;
          c.rise = 0;
          paint(c);
        }
      } else if (visible) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    const size = new ResizeObserver((entries) => {
      for (const {target, contentRect} of entries) {
        const c = cards.get(target), ratio = Math.min(window.devicePixelRatio || 1, 2);
        target.width = Math.max(1, Math.round(contentRect.width * ratio));
        target.height = Math.max(1, Math.round(contentRect.height * ratio));
        c.ctx.setTransform(target.width / W, 0, 0, target.height / H, 0, 0);
        c.fill = c.ctx.createLinearGradient(0, 0, 0, H);
        c.fill.addColorStop(0, c.color + '20');
        c.fill.addColorStop(0.65, c.color + '32');
        c.fill.addColorStop(1, c.color + '60');
        paint(c);
      }
    });

    grid.querySelectorAll('.sz-k').forEach((box, index) => {
      const key = box.id.slice(4), [color, label] = waterStyles[key];
      box.style.setProperty('--water-color', color);
      const canvas = document.createElement('canvas');
      canvas.className = 'sz-water';
      canvas.setAttribute('role', 'img');
      const title = box.querySelector('.sz-k-l'), fraction = document.createElement('div');
      fraction.className = 'sz-k-s sz-k-share';
      box.append(fraction);
      const c = {key, color, label, title, defaultTitle: title.textContent, fraction, ctx: canvas.getContext('2d'), phase: index * 2.4,
        level: 0, target: 0, rise: 0, height: new Float32Array(n + 1), speed: new Float32Array(n + 1)};
      cards.set(canvas, c);
      box.prepend(canvas);
      size.observe(canvas);
      let lastX = 0;
      const ripple = (ev) => {
        if (reduce.matches || (ev.pointerType === 'touch' && ev.type === 'pointermove')) return;
        if (ev.type === 'pointermove' && Math.abs(ev.clientX - lastX) < 12) return;
        lastX = ev.clientX;
        const rect = box.getBoundingClientRect();
        const x = (lastX - rect.left) / rect.width;
        disturb(c, x, ev.type === 'pointerdown' ? 245 : ev.type === 'pointerenter' ? 125 : 46);
      };
      box.addEventListener('pointerenter', ripple);
      box.addEventListener('pointermove', ripple);
      box.addEventListener('pointerdown', ripple);
    });
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.001;
      syncMotion();
    }, {threshold: 0.001});
    visibility.observe(grid);
    reduce.addEventListener('change', syncMotion);

    return (row) => {
      grid.classList.toggle('is-local', !!row?.contribution);
      grid.classList.toggle('is-empty', !!row?.contribution && !dash.data('zone_context').data.current);
      for (const [canvas, c] of cards) {
        const part = row?.contribution?.[c.key];
        c.title.textContent = c.key === 'emp' && !part && row?.job_plan
          ? 'Штат компаний с планом' : part?.title || c.defaultTitle;
        c.fraction.textContent = part?.total > 0 ? 'из ' + SZ.fmt(part.total, part.dec)
          : part?.total === 0 ? 'всего 0' : '—';
        const value = row?.levels[c.key];
        const valid = Number.isFinite(value);
        const target = valid ? Math.max(0, Math.min(1, value)) : 0;
        const description = part ? 'Вклад зоны в общий показатель · ' + c.title.textContent : c.label;
        canvas.setAttribute('aria-label', description + ' — ' + (valid ? SZ.fmt(value * 100, 1) + '%' : 'нет данных для сравнения'));
        if (target === c.target) continue;
        disturb(c, 0.5 + 0.3 * Math.sin(c.phase), 170 * Math.sign(target - c.target));
        c.target = target;
      }
      if (reduce.matches) syncMotion();
    };
  }
  dash.draw('water_levels', {mount: mountWater, update: (grid, updateLevels) => updateLevels(kpiRow())});

  function mountTaxes(card) {
    const grid = card.querySelector('.tx-totals'), fill = mountWater(grid);
    const table = card.querySelector('table'), body = d3.select(table.tBodies[0]), foot = table.tFoot.rows[0];
    const head = table.tHead.rows[0], buttons = head.querySelectorAll('button');
    const info = document.getElementById('sz-tax-formula');
    const equations = info.querySelector('.tx-equations');
    const funds = dash.data('econ').data;
    // Подписи карточек могут отличаться от названий в исходной выгрузке.
    const readAmount = v => v != null && String(v).trim() && Number.isFinite(+v) ? +v : null;
    function figure(...names) {
      const row = funds.find(r => r.block==='tax_kpi' && names.includes(r.label.trim().toLowerCase()));
      return {value:readAmount(row?.value), n:readAmount(row?.n)};
    }
    const payment = figure('уплачено'), debt = figure('долг','недоимка'), relief = figure('льготы');
    const number = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
    const sumText = v => v==null ? '—' : number.format(v);
    const percent = ratio => ratio==null ? '—' : SZ.fmt(ratio*100,1)+'%';
    const registry = new Map();
    for (const r of funds) {
      if (r.block!=='tax_type' && r.block!=='tax_relief') continue;
      if (!registry.has(r.label)) registry.set(r.label,{name:r.label,tax:null,relief:null});
      registry.get(r.label)[r.block==='tax_type' ? 'tax' : 'relief'] = r.value==='' ? null : +r.value;
    }
    const breakdown = Array.from(registry.values());
    const total = (data,key) => Math.round(d3.sum(data,r => r[key])*100)/100;
    let metric='tax', ascending=false, rows=[], totals, previous;

    function formula(label,numerator,denominator,color) {
      const item = document.createElement('div');
      item.className='sz-formula-calc';
      item.style.setProperty('--tone',color);
      item.append(label);
      const line = document.createElement('strong');
      line.textContent = denominator>0 && numerator!=null
        ? sumText(numerator)+' ÷ '+sumText(denominator)+' × 100 = '+percent(share(numerator,denominator))
        : 'Доля не определена';
      item.append(line);
      equations.append(item);
    }

    function renderTable() {
      card.dataset.sort = metric;
      for (const button of buttons) {
        const active = button.dataset.key===metric;
        if (active) button.parentElement.setAttribute('aria-sort',ascending ? 'ascending' : 'descending');
        else button.parentElement.removeAttribute('aria-sort');
        button.title = active && !ascending ? 'По возрастанию' : 'По убыванию';
      }
      const ordered = rows.slice().sort((a,b) => {
        const x=a[metric], y=b[metric];
        if (x==null || y==null) return (x==null)-(y==null);
        return (ascending ? x-y : y-x) || a.name.localeCompare(b.name,'ru');
      });
      const lines = body.selectAll('tr').data(ordered).join(enter => {
        const tr = enter.append('tr');
        tr.append('th').attr('scope','row');
        for (const key of ['tax','relief']) {
          tr.append('td').attr('class','tx-amount-'+key);
          const bar=tr.append('td').attr('class','tx-part-'+key).append('div').attr('class','tx-share');
          bar.append('i').attr('aria-hidden','true');
          bar.append('span');
        }
        return tr;
      });
      lines.select('th').text(r => r.name);
      for (const key of ['tax','relief']) {
        const missing = r => r[key]==null;
        const fraction = r => share(r[key],totals[key]);
        lines.select('.tx-amount-'+key).classed('tx-missing',missing)
          .attr('title',r => missing(r) ? 'Нет данных в разбивке' : null)
          .text(r => missing(r) ? '—' : SZ.fmt(r[key],1));
        const shares = lines.select('.tx-part-'+key).classed('tx-missing',missing);
        shares.select('i').style('--portion',r => 100*(fraction(r) || 0)+'%');
        shares.select('span').text(r => percent(fraction(r)));
        const col = key==='tax' ? 1 : 3;
        foot.cells[col].textContent=SZ.fmt(totals[key],1);
        foot.cells[col+1].textContent=totals[key]>0 ? '100%' : '—';
      }
    }
    for (const button of buttons) button.onclick = () => {
      ascending = metric===button.dataset.key && !ascending;
      metric=button.dataset.key;
      renderTable();
    };

    return () => {
      const {region,ztype}=dash.params();
      const scope=region+'|'+ztype;
      if (previous===scope) return;
      previous=scope;
      const local=!!(region || ztype);
      const district=region && region.endsWith('ая') ? region+' область' : region;
      const typeName=ztype ? [...document.getElementById('sz-ztype').options].find(o=>o.value===ztype)?.textContent : '';
      const regionTotals=region && !ztype ? dash.data('regions').data.find(r=>r.region===region) : null;
      if (local) {
        const zones=dash.data('zones').data.filter(z => (!ztype || z.type===ztype) && (!region || z.region===region));
        rows=Array.from(d3.group(zones,z=>region ? z.zone : z.region),([name,items]) =>
          ({name,tax:zoneTotal(items,'tax_paid_bn'),relief:null}));
      } else rows=breakdown;
      totals={tax:total(rows,'tax'),relief:total(rows,'relief')};
      const paid=local ? (regionTotals ? readAmount(regionTotals.tax_paid_bn) : totals.tax) : payment.value;
      const arrears=local ? readAmount(regionTotals?.tax_debt_bn) : debt.value;
      const paidShare=local ? null : share(paid,payment.n);
      const paidCard=card.querySelector('#kpi-taxPaid');
      const label=local ? (region ? 'Зона' : 'Регион') : 'Вид налога';
      card.classList.toggle('tx-local',local);
      card.querySelector('h2').textContent=['Налоги, млрд сум',district,typeName].filter(Boolean).join(' · ');
      card.querySelector('.sz-reg-empty').hidden=!!rows.length;
      grid.hidden=!rows.length;
      table.hidden=!rows.length;
      card.querySelector('.sz-explain-btn').hidden=!rows.length;
      head.cells[0].textContent=label;
      buttons[0].textContent=local ? 'Уплачено' : 'Налоги';
      table.setAttribute('aria-label',(local ? 'Уплаченные налоги по '+(region ? 'зонам' : 'регионам') : 'Налоги и льготы по видам')+', млрд сум');
      foot.cells[0].textContent=local ? (region ? 'Итого по зонам' : 'Итого по регионам') : 'Итого по видам';
      fill({levels:{taxPaid:paidShare}});
      paidCard.querySelector('.sz-k-l').textContent=local ? 'Уплачено' : 'Уплачено / начислено';
      paidCard.querySelector('strong').textContent=sumText(paid);
      paidCard.querySelector('.tx-accrued').textContent=sumText(payment.n);
      paidCard.title=paidShare==null ? '' : 'Уплачено '+percent(paidShare)+' начисленной суммы';
      card.querySelector('.tx-debt').hidden=local && arrears==null;
      card.querySelector('.tx-debt .tx-value').textContent=sumText(arrears);
      card.querySelector('.tx-excess .tx-value').textContent=sumText(debt.n);
      card.querySelector('.tx-benefit .tx-value').textContent=sumText(relief.value);
      if (local && metric==='relief') {metric='tax';ascending=false;}
      renderTable();

      const note=info.querySelector('.sz-formula-example'), source=info.querySelector('.tx-source');
      equations.replaceChildren();
      if (!local) {
        note.textContent=['Республика',dash.period('tax_span'),'млрд сум'].filter(Boolean).join(' · ')+'. Вода показывает, какая часть начислений уплачена.';
        formula('Уплачено от начисленного',paid,payment.n,'#4785df');
        const vat=registry.get('НДС');
        formula('Доля НДС в налогах по видам',vat.tax,totals.tax,'#4785df');
        formula('Доля НДС в льготах по видам',vat.relief,totals.relief,'#1eaa7b');
        const gap=paid==null || relief.value==null ? '' : 'Расхождение со сводкой — '+
          sumText(Math.abs(totals.tax-paid))+' млрд сум по налогам и '+sumText(Math.abs(totals.relief-relief.value))+' млрд по льготам. ';
        source.textContent='Доли считаем от итогов по видам. '+gap+'Прочерк означает, что данных нет.';
      } else {
        note.textContent='В региональной выгрузке нет разбивки по видам налогов и льгот. Доля рассчитана от суммы показанных строк.';
        const first=d3.greatest(rows,r=>r.tax);
        if (first) formula(first.name,first.tax,totals.tax,'#4785df');
        source.textContent=regionTotals ? 'Карточки показывают сводку региона. Сумма по зонам может отличаться.' :
          'Для выбранного типа зон есть только данные об уплаченных налогах.';
      }
    };
  }
  dash.draw('tax_kpi',{mount:mountTaxes,update:(card,render)=>render()});

  // Флаги Flagpedia (https://flagcdn.com/w80/), встроены для работы без интернета.
  const tradeFlags = {
    'Нидерланды': ['#b22d43 0%, #d65260 32%, #3563aa 87%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAA1BAMAAAAkBnF3AAAAD1BMVEWuHCj///8hRovIZm5rhLLyO+d3AAAAK0lEQVRIx2NgGAWjYCgCYyIBgyCRYFThqMJBpdCFSMCgRCQYVTiqcDApBADNaJoRWwlNAgAAAABJRU5ErkJggg=='],
    'Турция': ['#d51633 0%, #f75a65 100%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAA1CAMAAADh9px2AAAASFBMVEXjChfoLDf3trrlFCH1oabpN0L+8fH////mHyvsUVr85ebrSlTwcXjxho32q6/72tztXGXzlZv4wcTykJX++PnqRE7weoH6z9HJeFUyAAAA7ElEQVRYw+2W2RKDIAxFAZFFFhG3///TjmBb21JHIY/cF2dk5pjchESEqqqqqq5LuIUSaxQQThK+ayJtOa6x/CiCC3m4jyBmFyUQVrQrS1x0kUfFK+JRlvBifP2Hda3IB0b/ui9Ck81rY76p0uIsKg28IdlLNAfIAjBpmeRue9wruQw8/+eMYUmZvgU0AWhOPkZyLNRJB1mq/Neaxv28V3u3c32zJgN0hMuJh3OOhzN0lcH7EP6mgN9lNAJPG9SsgbiCzcPnhJ3evVM2sQ87xRsZd4orXXsGduttaQ8T5F4OSG29h/tzqKqqqnoAliYK+q/+x14AAAAASUVORK5CYII='],
    'ОАЭ': ['#de2739 0%, #239558 42%, #18955a 70%, #1e2733 100%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoBAMAAACbTmAyAAAAElBMVEUAAAAAhD3////IEC6r1r+qqqqRmeBQAAAALUlEQVQ4y2MwhgNBvIBhVOFIVOiCFyApVMILRhUOJ4WheAGSQgb8YFThiFEIAL/lq1Xv0RoWAAAAAElFTkSuQmCC'],
    'Россия': ['#184aad 0%, #3c67c2 38%, #da3939 96%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAA1BAMAAAAkBnF3AAAAD1BMVEXVKx4AOab///+OMEuqveHhfiP9AAAAKUlEQVRIx2NUYiAOMDGMKhxVOHgUshCbcBkFR8NxVOFwTuGjYBQMSQAASsMAwmh8IyAAAAAASUVORK5CYII='],
    'Вьетнам': ['#dd2c2d 0%, #ef3832 57%, #ffce32 100%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAA1BAMAAAAkBnF3AAAALVBMVEX/AAD/6wD/dgD/BwD/LgD/swD/2wD/ywD/lAD/GQD/TAD/ggD/QQD/5AD/aABQeZ7QAAAA3UlEQVQYGe3BMUoDQRiG4RdHTIyy8Im7BjEgOcEUdiLEKoXVlnZubxEhB0hKuzT28QaKF9DGPniBPYrJEILNzvytsM9D6x9xHpveEpvuDJubH2xez7GZ9zFxVeGxOJY+sehKMywOpAcsvqQL4rLhRinlw42aJoel/sgXNMpW2hnUNHNj7UyJcXNt9T1RvUpBsSTOvSi4J8VXWitIulIwIuVIwRspHQUTUm6lvJROSXmXPq6lE1Ke9AjfOiNhX/kCXKkRcXuDmrVsdUlcZ0ownhB35wncM3GeLUerlfALhNEipD22nCoAAAAASUVORK5CYII='],
    'Афганистан': ['#242835 0%, #d53d35 42%, #d53d35 57%, #0a915b 100%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAA1CAMAAADh9px2AAAAt1BMVEXTIBHVKRrjb2XiaF3gYVfaQjXYOSsAejYAAADeV0zbST3WMCLrmJDld23pjYTfXFHqkYndUUXng3lHXCpICwbmfnToh37soJnzwbvvq6R2uJKNjYz//vvxtK1/f34rkVicnZosLCyDv5xpODRirYKPxKYVFRX2z8mayq4WhUdzc3JDQ0NCnWr429dhc0is0bn86uZhYWBTpXdSUlKOm3uyrKqut6CFXVl1hV+uk49oaGedfXrP2M4IQHNNAAAEAklEQVRYw+3XyW7juhYF0M3WZieJTNQ3lvvejtNXUv//XXfgoHDxgAIiv8Id1RkJHCyIZxPiEca/rXv8tu5Gvy38Bf8bkIBA/EFQaqlFJLlQ8g+AWiqlOE25yGLBlTf/FyiVl94RAZHqGJA8sNiR20Ej4swIA0Bqf92uFkqYW0FPjbr2TPAoVV+xeEn9TeBq7lX4SiEO1IUvXAalTtvh4PTpjQZyPTQAYvHrkaTu+XEyFJzu+k9uAIBEAKA1AKQSAAx/3VSTYeCq6+sfHACQcQ2dCZNyiOS6xF83m2o7CJzWl/oHuQYCaUqvpQ7SmGtPyetysZwMAj/qXf3jGkKac2GVAFdCtva69rqsZosh4H7Xvey+QJdyEoJzgRtpsy+w2syqwwDw8vRSf7z9AmEliHD4BT4vlufHxffBaTfdd/0cEEFLlnHGAABGJCmIU8BpMztMZpNvg/t6NZ52cwDUH536dzFJAZyqyWg7O3wb/Kgv0/F0DtiWRMeiLYqkLApbtG3LSZsDp8loslguvg0+1V23H8/B1w8yKmyUOG8MLUKUWCEf1g6n0aGqzocBPdx1+/091uuGRQWP4msULU+p4M1xjbvHQ1UN6OFl13d1fY91cyzL0jtNiAHgjyzW5UNT4G65rJazAVvuu77u5+GhOSa2VTzObQTAH5WiybFZ09N5uak2jwNS/njpP95s01BpS61EGlEuYRqhqaYPTf6+2JyrASlPp0+XSzf3zQNBXlAmOAlFBNIomsM8NOp9tlg8Tr7fw9VqPB6P5ygaiajInFDEMetJw9MA0xQ4jUaj0Xb7fbC77Pa7T89agK5doO06F1nCGuo40FL/XC2qajYAvLx0ff2ZSQBuneQ2z22pmG2ShAOQ2fPyPDsvvg+Op7uu+/kjEQBoAc0pUzSlrLkOEDp6/TmrFpMBX5vp08uuf0usANoAwzinitN2DQhA2+R5U50fB4F139cvuRWwR6UUU4oqznmqFPfQNj8vN5vlEHC87+v6Jc08hPrfkj5kP5ezzWHYrffUd58lB2JpNADKuAcgjIwBXvaz8+PAa3RV7+cEmrnSamVgjDEwSud5xATI+2E2+KJfje9FUuTrJPGBcQEIzkKcREVeROJutB0K7larNxtsVJZRqxJpCDEy4WWU2cxmyfN2Ww19w/10ntr0GOUhcoF7FvM4hODyaJ3Z9H1yuGVY0j6xwbqM5UVelnmZsOBsmiZev29vGefmBDwE5+AVAUAM03BplnKQ003z4TxyLGZHJzilICbmpfbxmsXMRTeCcQAYkYx6naaRTGMuQSgQ1PtN4CdVipUli1VcpkmS5bHirCyZUvT5xhlbSkDGsYo1AOhY8VgCUv791/sL/mHwH2g+pPlUTYzSAAAAAElFTkSuQmCC'],
    'США': ['#263d70 0%, #405485 34%, #c92647 96%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAAqCAMAAAATdiw4AAAAS1BMVEWzGUL///8KMWHsxtDZjKHGU3IMNGMgQ28nSXQ1VX1xXYBgeZiJnLP//v7CzNhGZIgRN2bl6e9RbY+xvc1wh6Prxc+Zqr709vhyX4F3rzwPAAABHklEQVRIx+2UwW7CMBQEzQD77MYkjgmh//+lvUAhFkplK4dWdA5W5rJStKvn+AFXCzYFUNcJwmSUXh+ofgBiBIZelF4fiBKBlAgkyWzp7Ou4OIBu9ODHDnQ+69lhV8fJgWGelOQNw/ulNwRaP4BiFAy9UfqhEgcxILoOEaJQ4Q2lQJgNbA6gadKz0xb4ai4351iJgw7AB7h9Lr2hlOtjLlej9IbZrA+7IRDyaGBjBs2znr2pFMMPKGkwjBCW3hDo+3wfcu49pTdcm2LYhTcdhxANLD6G/e20lbI27IbATJJ8kBKZlMgkcfeG4/DyDj68oRTvgdsjSq8O/PxYp/qXT7tNOW0feNlvysW9Ib+/5c0DjxvzB1o+bMz/cXgHvgD4OyGtUE286gAAAABJRU5ErkJggg=='],
    'Таджикистан': ['#cc303d 0%, #e0554b 28%, #f2c856 49%, #0b8759 88%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoBAMAAACbTmAyAAAAIVBMVEX///8AZgDMAADlf3+As4D/+N/96Jz72mL///z+8L35zS2iRXeAAAAAoklEQVQ4y+3RIQ7CMBjF8We+tZVcgStwBQ5QtRLUzDqYqulCUDVA56oIwTPCLbkAyfclmIk9/VPvj7VwWOBc4UY4/DOyMlduJyNx1YvsvuGdph1wsYmFzubxAYosVAXRwQQW5oS6hc4stIApALEfTkDVAD37ZYviokHNZ7meP8/3gY9Dk1fB94KK5LvBS2qr4XjvggBqDaQfBbfCYSXcAucKvyjxhySW1toqAAAAAElFTkSuQmCC'],
    'Китай': ['#ffca39 0%, #ee4034 24%, #db242c 100%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAA1CAMAAADh9px2AAAANlBMVEXuHCX//wDwLyHyVBvuIiP5qw3xPx71dRX+5wP3jRL4mRD/9gHzXxnySxz7wQn6tgv7ygj80QdOKUmjAAAAwElEQVQYGe3BSXLDMAwEwBkQBFct+f9nbSVOpORIwYdUsRv/msKTmBS42lvEbYZTZKuKe2TFDytrwl2JgpME3LUy4TcxKIYpueKPHAsGaDgUsoXDghepjQtG9MbTh+FFLcaqGCE7v1VcFMUYReGnHHClGLfxkOBFGw8RXjqZK9kUV0EwKnJTWGbHSUKsQTBEc8KTxoiLQhaMMcOXjgvL2eBpEQlws8CTpFThKnLvcCSZ2wJHoj3BmWCapmmapumtHrOgA8RDdxj4AAAAAElFTkSuQmCC'],
    'Казахстан': ['#00a6bc 0%, #0bb9cf 58%, #f5ce43 100%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoCAMAAABevo0zAAAAPFBMVEUAq8Km1WGz2VmQ0G1JvpcjtKxjxIj/7C18y3kXsbOa0meIznIMrrpXwY5ux4HD3VA8up4yuKTZ4kPt6Dcn/jAtAAABp0lEQVQYGeXBO3LYMAwFwAcQgAD+Jd3/rvEktquIdKEmk138C/QsXfAiTeaEFwlRYbxI2XPGi+YYg/GiSZQZL4riqWOrIip+JFIxw464eqoTP6DmWrAUpw0TS0m8Vuw4DebAinjWaP1Us4ItSWmUioXWetDx4RIRr9hoveRU8Uyt63X80UwaNrpzyYEFa+n4dCtVbFTP4ljod9zHl0YcWAsvPrHQWY9vxbNiLYqXgicngDOObz4BVMWCXEwDT2hCXa/jy7QGNcHCORIRHhAxajY7Po1gQRkmeHZeNBh/F5kOQVyRj9/uyB24mCeeyWAeeFAuZqiOkOs47hTeKuy4h+JZuBfHgxjtdGiMpnFqMzsRLrdgIVIqDQ+CC5rhjOxWRhOBJsy7YaH2PB1PaukwqwiBCAKz15obVrqT54onMSrQuuKDigDBDUvWmVPgkZQAmntycgFQHGtGibliQRVA7RUftAs2PA0ixUbLFcDp3rCjvZwFG+Hduth95YadSMkNW7Ok1CWwF8WT40UzU2G8aDIR4UXKiQgvEmZivEiLecaLdOYu+H/8AsxaEUcm9sUAAAAAAElFTkSuQmCC'],
    'Республика Корея': ['#d22e4b 0%, #dd405a 32%, #174780 90%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAA1CAMAAADh9px2AAAA3lBMVEX///8AR6DNLjoAAADt7e0UFBQODg7p6em3t7fz8vP5+PhXV1egoKBOTk6np6caGhqamppCQkKRkZG8vLzj4+M7OzsJCQm0MEYRRJfAMUNcXFxkZGTHx8evr69xcXGzs7O6y+TRPUjonqRyOWgRU6bV1dVJSUk1NTVtlsnihY2lvt79/P0cRJL0zdDvub4sLCxfX19Gerrca3SQrtZfO3DV4O/XWGGCpNA3QITUcX1cicL21tlUhL/ki5KlMk6/v7+9r8UhX6xxb5+TNVf55edCPn8nTpi2cYnVo7HMzMwEGb/sAAACqUlEQVRYw+2XaXOiQBCGgR5uDUQELxCjxgtjvHJnk72P//+HdoaIjgrMSKVqa6vSVX4Q22d46aH7HUH4iP8imhW+vIrJl3cG4PDkaQBnPHmqDGXDZSId1yiDrHIAcRpqg4dQXhJSPWgjvDSbVwIIfICKppSyk2xFqwD4WHSJxasqYOoWuLoM59lZ51jFECyjeX3JApLUFnjVJijV/GWrAC2dWWkbQHOIYIYY8mCw6FeHUemqB3MiGD/uAXX5qjteLsfdmbFXOsEFSzdBUXMFWzoRXKbS9PGFtImL7hapDn2El28ha2/pY8EOFmufUUK6W1yMnO1UK1qSnwm8vG6R6qq7/aUvpYMYR5ufBmAhomg+zKu0PsfVpQTfSkfxQFfaI5XOf0HlEhYcbL59klKiu3vnA1vWWBsRGTIke+tJSo0rqtKI42X23STrVzrwNqm065/UFqNOQ8q/xVPjawZPGhcE/jwEfev1XuLdWIx3I9ZoWmNdF3H8IBe/FwJ2xDXFq03Ft6jXij7EiSi+HPMwsSHNigLriehaXdxFryDwhtxNj2ydRo/miVPpqVhV+vHf79f34kE0omLARzEjHgruw0kW8PdpHH+4eZejL+m86aZvo+EfDhzdbTrpwM+ndJsg7ofJABil8e6oyVdi9UMdz2OV8izPx7znpHnhjo0/zbyOjWcKHqAmNUSjo3t8jChLYIKsz3PcA5liWHAYUFNv0qdx/RU19cIQ54V5Uy+ey3jlvfFtrLbI/kin5zK2BOX8uUwm2byqtNV9o2Z0VqPFYnHX2Td9gtpWVIZzIJULUSDbAYe3sa0QOUwXSwRzui+Px32R1CafPyRWicMfEjFvhi7fwYbEzIUcDvZEjz3gOQUQU+wyHUZ8ClB4TgHvfk4RBPOdT1If8a/jL1S9MUKKtUGPAAAAAElFTkSuQmCC'],
    'Индия': ['#f68e30 0%, #f3b646 32%, #0a854b 86%', 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAA1CAMAAADh9px2AAAAP1BMVEX///8Eajj/aCBDj2r/jljo6PUOCpDa2u60s92IhslfXLbQz+rEw+RubL2mpdf39/w7OaZ/fcQkIZpST7CVk8+BV7XQAAAA3klEQVRYw+3UyW0EMQxE0bbHxZ3a84/Vh05gAOmoH8ADoYXP7+GeC17wghe84Av+He75JpQ+Zy94DhWDmlmjEWc8pc5ABXfSE15pUhGMAKSVfQ+kzEUkQhxK++fYJ1iKZq4Sjtm3wRYVmlN1pqLG3PUqMcvKJMpcwkz7TwYuSyeR6RLH8O0JnWVljpG5hJ3q7ohDKnSaqpmiyti+FGtwKWqmJZybbYNOnb2ESIijkx/4KcMrgjkAp3Li7xl1BgDuZGe2A7d32zQ+tb8eXmbrS+5zuOfncBe84AUveMG3f5ZgHCG26UDJAAAAAElFTkSuQmCC']
  };

  function setupCountries(table,total,divisor=1) {
    const econ=dash.data('econ').data;
    const amount=n=>fnNumber(n/divisor);
    const percent=fnPercent;
    const data=econ.filter(r=>r.block===table.dataset.flow)
      .map(r=>({name:r.label,value:+r.value})).sort((a,b)=>b.value-a.value);
    const leader=data[0], sum=d3.sum(data,d=>d.value);
    const body=table.tBodies[0], foot=table.tFoot.rows[0];
    const button=table.querySelector('button');
    const rows=d3.select(body).selectAll('tr').data(data).join('tr');
    const country=rows.append('th').attr('scope','row').append('div').attr('class','ft-country');
    country.filter(d=>Object.hasOwn(tradeFlags,d.name)).append('img').attr('alt','')
      .attr('src',d=>'data:image/png;base64,'+tradeFlags[d.name][1]);
    country.append('span').text(d=>d.name);
    const measure=rows.append('td').append('div').attr('class','ft-amount');
    measure.append('span').attr('class','ft-track').attr('aria-hidden','true').append('i')
      .style('--portion',d=>100*(share(d.value,leader.value) || 0)+'%')
      .style('--palette',d=>tradeFlags[d.name] ? 'linear-gradient(90deg,'+tradeFlags[d.name][0]+')' : null);
    measure.append('b').text(d=>amount(d.value));
    rows.append('td').text(d=>percent(d.value,total));
    foot.cells[0].textContent='Итого по '+data.length+'\u00a0'+(table.dataset.unit || 'странам');
    foot.querySelector('b').textContent=amount(Math.round(10*sum)/10);
    foot.cells[2].textContent=percent(sum,total);
    let asc=false;
    function label() {
      button.parentElement.setAttribute('aria-sort',asc ? 'ascending' : 'descending');
      button.title=asc ? 'По убыванию' : 'По возрастанию';
    }
    label();
    button.onclick=()=>{
      asc=!asc;
      label();
      rows.sort((a,b)=>asc ? a.value-b.value : b.value-a.value);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        body.getAnimations().forEach(a=>a.cancel());
        body.animate([{opacity:.62},{opacity:1}],{duration:260,easing:'ease-out'});
      }
    };
    return leader;
  }

  function mountTrade(card) {
    const totals=card.querySelector('.ft-totals'), fill=mountWater(totals);
    const [exp,imp,balance]=totals.querySelectorAll('.tx-tile');
    const rankings=card.querySelector('.ft-rankings');
    const panel=document.getElementById('sz-trade-formula'), equations=panel.querySelector('.ft-equations');
    const econ=dash.data('econ').data;
    const national=label=>+econ.find(r=>r.block==='trade' && r.label===label).value;
    const exports=national('Экспорт'), imports=national('Импорт');
    const amount=n=>n==null ? '—' : SZ.fmt(n,Number.isInteger(n) ? 0 : 1);
    const percent=(v,t)=>t>0 && v!=null ? SZ.fmt(100*v/t,1)+'%' : '—';
    const signed=v=>(v<0 ? '−' : v>0 ? '+' : '')+amount(Math.abs(v));

    const topExport=setupCountries(rankings.querySelector('[data-flow="exp_country"]'),exports);
    const topImport=setupCountries(rankings.querySelector('[data-flow="imp_country"]'),imports);
    const products=card.querySelector('.ft-products');
    setupCountries(products.querySelector('[data-flow="exp_product"]'),exports);
    setupCountries(products.querySelector('[data-flow="imp_product"]'),imports);
    function formula(title,expression,tone) {
      const block=document.createElement('div'), line=document.createElement('strong');
      block.className='sz-formula-calc';
      block.style.setProperty('--tone',tone);
      line.textContent=expression;
      block.append(title,line);
      equations.append(block);
    }
    const ratio=(part,total)=>amount(part)+' ÷ '+amount(total)+' × 100 ≈ '+percent(part,total);
    let previous;
    return ()=>{
      const {region,ztype}=dash.params(), scope=region+'|'+ztype;
      if (scope===previous) return;
      previous=scope;
      const local=!!(region || ztype), unit=local ? 'млн $' : 'млрд сум';
      const kind=ztype && [...document.getElementById('sz-ztype').options].find(o=>o.value===ztype)?.textContent;
      let ex=exports, im=imports;
      if (ztype) {
        const zones=dash.data('zones').data.filter(z=>z.type===ztype && (!region || z.region===region));
        ex=zoneTotal(zones,'export_musd');
        im=null;
      } else if (region) {
        const r=dash.data('regions').data.find(r=>r.region===region);
        ex=r && r.export_musd!=='' ? +r.export_musd : null;
        im=r && r.import_musd!=='' ? +r.import_musd : null;
      }
      const name=region && regionName(region);
      card.querySelector('h2').textContent=['Импорт и экспорт, '+unit,name,kind].filter(Boolean).join(' · ');
      rankings.hidden=local;
      products.hidden=local;
      totals.hidden=ex==null;
      card.querySelector('.sz-reg-empty').hidden=ex!=null;
      card.querySelector('.sz-explain-btn').hidden=ex==null;
      card.classList.toggle('export-only',im==null);
      imp.hidden=balance.hidden=im==null;
      const net=ex!=null && im!=null ? Math.round((ex-im)*10)/10 : null;
      balance.classList.toggle('surplus',net>0);
      balance.classList.toggle('even',net===0);
      exp.querySelector('.tx-value').textContent=amount(ex);
      imp.querySelector('.tx-value').textContent=amount(im);
      balance.querySelector('.tx-value').textContent=net==null ? '—' : signed(net);
      fill({levels:{tradeExport:share(ex,im)}});
      exp.title=im>0 ? 'Экспорт покрывает '+percent(ex,im)+' импорта' : '';
      equations.replaceChildren();
      panel.querySelector('.sz-formula-example').textContent=[name || 'Республика',kind,dash.period('trade_span'),unit].filter(Boolean).join(' · ');
      if (net!=null) formula('Сальдо = экспорт − импорт',amount(ex)+' − '+amount(im)+' = '+signed(net),net<0 ? '#f36570' : '#22c790');
      if (im>0) formula('Уровень воды · покрытие импорта экспортом',ratio(ex,im),'#557df5');
      if (!local) {
        formula('Доля в экспорте · '+topExport.name,ratio(topExport.value,ex),'#4785df');
        formula('Доля в импорте · '+topImport.name,ratio(topImport.value,im),'#8672ec');
      }
      panel.querySelector('.sz-formula-scale').textContent=ztype
        ? 'По типам зон доступен только экспорт. Данные по странам есть для всей республики.'
        : region ? 'Разбивка по странам доступна только для всей республики.'
        : 'Полная полоса соответствует наибольшей сумме в своём списке. Долю считаем от всего экспорта или импорта.';
    };
  }
  dash.draw('trade_kpi',{mount:mountTrade,update:(card,render)=>render()});

  // ЭСФ собраны по республике. Продажи из таблицы регионов относятся к другой сводке.
  function mountInvoices(section) {
    const grid=section.querySelector('.esf-totals'), fill=mountWater(grid);
    const source=dash.data('econ').data, panel=document.getElementById('sz-esf-formula');
    const kpi=label=>source.find(r=>r.block==='esf_kpi' && r.label===label);
    const sales=kpi('Продажи'), purchases=kpi('Закупки'), vat=kpi('НДС в продажах');
    const amount=v=>SZ.fmt(+v,Number.isInteger(+v) ? 0 : 1);
    const pct=r=>SZ.fmt(100*r,1)+'%';
    const vatShare=share(+vat.value,+sales.value);
    for (const [i,r] of [sales,purchases,vat].entries()) {
      const tile=grid.children[i], count=tile.querySelector('.esf-count');
      tile.querySelector('.tx-value').textContent=amount(r.value);
      if (count) count.textContent=SZ.fmt(+r.n)+' ЭСФ';
    }
    fill({levels:{esfVat:vatShare}});
    grid.querySelector('#kpi-esfVat').title='НДС составляет '+pct(vatShare)+' от продаж';

    const months=source.filter(r=>r.block==='esf_month').map(r=>({
      name:r.label, value:+r.value, partial:r.note==='неполный месяц'
    }));
    const full=months.filter(r=>!r.partial);
    const sum=d3.sum(full,r=>r.value), mean=sum/full.length;
    const max=d3.max(months,r=>r.value) || 1;
    const monthName=new Intl.DateTimeFormat('ru-RU',{month:'long'});
    const name=i=>{
      const text=monthName.format(new Date(2026,i,1));
      return text[0].toUpperCase()+text.slice(1);
    };
    section.querySelector('.esf-reference b').textContent=SZ.fmt(mean,1);
    const partial=months.findIndex(r=>r.partial);
    const key=section.querySelector('.esf-partial');
    key.hidden=partial<0;
    if (partial>=0) key.textContent=name(partial)+' неполный';
    panel.querySelector('.esf-vat strong').textContent=amount(vat.value)+' ÷ '+amount(sales.value)+' × 100 ≈ '+pct(vatShare);
    panel.querySelector('.esf-mean strong').textContent=amount(sum)+' ÷ '+full.length+' ≈ '+SZ.fmt(mean,1);
    panel.querySelector('.esf-note').textContent=partial<0 ? '' :
      name(partial)+' входит в общую сумму продаж. В среднем и в сравнении с прошлым месяцем учитываются только полные месяцы.';

    function detail(r,i) {
      const previous=months[i-1];
      if (r.partial) return name(i)+' · неполный месяц';
      const title=name(i)+' · '+pct(share(r.value,+sales.value))+' продаж';
      if (!previous || previous.partial || !previous.value) return title;
      const change=(r.value-previous.value)/previous.value;
      return title+'\nК предыдущему месяцу '+(change>0 ? '+' : '')+pct(change);
    }
    const plot=d3.select(section).select('.esf-plot').style('--mean',mean/max);
    const items=plot.selectAll('.esf-period').data(months).join('div')
      .attr('class','esf-period').attr('tabindex',0).attr('role','listitem')
      .classed('esf-peak',r=>r.value===max && !r.partial).classed('esf-incomplete',r=>r.partial)
      .style('--volume',r=>100*r.value/max+'%').attr('data-detail',detail)
      .attr('aria-label',(r,i)=>name(i)+', '+amount(r.value)+' трлн сум. '+detail(r,i).split(' · ')[1]);
    items.append('b').text(r=>SZ.fmt(r.value,1));
    items.append('span').attr('class','esf-track').attr('aria-hidden','true').append('i');
    items.append('span').attr('class','esf-month').text(r=>r.name);
    items.on('pointerenter focus click',function(){
      items.classed('active',false);
      this.classList.add('active');
    }).on('pointerleave blur',function(){ this.classList.remove('active'); })
      .on('keydown',function(ev){ if (ev.key==='Escape') this.classList.remove('active'); });
  }
  dash.draw('esf_kpi',{mount:mountInvoices,update(section) {
    const {region,ztype}=dash.params();
    section.hidden=!!(region || ztype);
  }});

  // Финансовые сводки. Числа в подписи и доля используют один набор данных.
  const fnFormat = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
  const fnNumber = n => Number.isFinite(n) ? fnFormat.format(n) : '—';
  const fnPercent = (n,total) => n!=null && total>0 ? SZ.fmt(100*n/total,1)+'%' : '—';
  const fnRatio = (n,total) => fnNumber(n)+' ÷ '+fnNumber(total)+' × 100 ≈ '+fnPercent(n,total);

  function setFigure(root,key,value,of) {
    const box=root.querySelector('[data-total="'+key+'"]');
    box.hidden=value==null;
    const number=box.querySelector('.tx-value');
    number.textContent=fnNumber(value);
    if (of!=null) {
      const label=document.createElement('span'), sum=document.createElement('span');
      label.className='tx-of'; label.textContent=' из ';
      sum.className='tx-accrued'; sum.textContent=fnNumber(of);
      number.append(label,sum);
    }
  }

  function financeInfo(id,scope,formulas,note) {
    const box=document.querySelector('#fn-'+id+'-info .fn-content');
    box.replaceChildren();
    const root=d3.select(box);
    root.append('div').attr('class','sz-formula-example').text(scope);
    for (const [label,value,color] of formulas) {
      const item=root.append('div').attr('class','sz-formula-calc').style('--tone',color || '#4785df');
      item.text(label).append('strong').text(value);
    }
    if (note) root.append('p').attr('class','fn-source').text(note);
  }

  function financeBar(cell,value,base,label,ink) {
    const block=cell.append('div').attr('class','fn-measure');
    block.append('span').attr('class','fn-track').attr('aria-hidden','true').append('i')
      .style('--part',100*(share(value,base)||0)+'%').style('--fill',ink || null);
    block.append('b').text(label);
  }

  // Кнопки меняют порядок в пределах своей таблицы. Пропуски всегда внизу.
  function sortable(table,data,initial,draw,ascending=false) {
    const buttons=table.querySelectorAll('thead button'), body=d3.select(table.tBodies[0]);
    let key=initial, asc=ascending;
    function render() {
      for (const button of buttons) {
        const active=key===button.dataset.key;
        if (active) button.parentElement.setAttribute('aria-sort',asc ? 'ascending' : 'descending');
        else button.parentElement.removeAttribute('aria-sort');
        button.title=active && !asc ? 'По возрастанию' : 'По убыванию';
      }
      const sorted=data.slice().sort((a,b)=>{
        if (a[key]==null || b[key]==null) return (a[key]==null)-(b[key]==null);
        return asc ? a[key]-b[key] : b[key]-a[key];
      });
      const rows=body.selectAll('tr').data(sorted).join('tr');
      rows.selectAll('*').remove();
      rows.each(function(row){ draw(d3.select(this),row,key); });
    }
    buttons.forEach(btn=>btn.onclick=()=>{
      asc=btn.dataset.key===key && !asc;
      key=btn.dataset.key;
      render();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const node=body.node();
        node.getAnimations().forEach(animation=>animation.cancel());
        node.animate([{opacity:.62},{opacity:1}],{duration:260,easing:'ease-out'});
      }
    });
    render();
  }

  function mountJobs(section,records) {
    const jobs=new Map(records('jobs').map(r=>[r.label,r]));
    const places=jobs.get('Факт у предприятий с планом'), done=jobs.get('На уровне плана');
    const unverified=jobs.get('Заявили места без сведений');
    const grid=section.querySelector('.fn-totals');
    const fill=mountWater(grid);
    setFigure(grid,'staffPlan',+places.value,+places.n);
    setFigure(grid,'firmsPlan',+done.value,+done.n);
    setFigure(grid,'open',+jobs.get('Вакансии').value);
    setFigure(grid,'unverified',+unverified.value);
    fill({levels:{staffPlan:share(+places.value,+places.n),firmsPlan:share(+done.value,+done.n)}});
    financeInfo('jobs','План МИИТ · вся республика',[
      ['Рабочие места · '+jobs.get('Предприятий с планом').value+' предприятия с планом',fnRatio(+places.value,+places.n)],
      ['Доля предприятий на уровне плана',fnRatio(+done.value,+done.n),'#22c790'],
      ['Без подтверждения занятости',unverified.n+' предприятий · '+fnNumber(+unverified.value)+' мест','#f3a347']
    ],'Уровень воды показывает выполнение плана. В сводке МИИТ для двух показателей указано разное число предприятий.');

    const sizes=dash.data('firm_size').data.map((r,i)=>({band:r.size_band,order:i,firms:+r.firms,employees:+r.employees}));
    const totals={firms:d3.sum(sizes,r=>r.firms),employees:d3.sum(sizes,r=>r.employees)};
    const mix=d3.select(section).select('#staff-mix table');
    const sex=records('jobs_sex'), age=records('jobs_age');
    const count=list=>d3.sum(list,r=>+r.value);
    function group(title,list,base,color) {
      const body=mix.append('tbody');
      list.forEach((r,i)=>{
        const tr=body.append('tr');
        if (!i) tr.append('th').attr('scope','rowgroup').attr('rowspan',list.length).text(title);
        tr.append('th').attr('scope','row').text(r.label);
        tr.append('td').text(fnNumber(+r.value));
        financeBar(tr.append('td'),+r.value,base,fnPercent(+r.value,base),color);
      });
    }
    group('Пол',sex,count(sex),'#4785df');
    group('Возраст',age,count(age),'#20ab81');
    group('Гражданство',[{label:'Иностранные сотрудники',value:jobs.get('Иностранные сотрудники').value}],totals.employees,'#8672ec');
    financeInfo('staff','Доли внутри каждой группы',[
      ['Женщины · среди сотрудников с указанным полом',fnRatio(+sex[0].value,count(sex))],
      ['До 30 лет · среди сотрудников с указанным возрастом',fnRatio(+age[0].value,count(age)),'#22c790'],
      ['Иностранные сотрудники · от общей численности',fnRatio(+jobs.get('Иностранные сотрудники').value,totals.employees),'#8672ec']
    ],'Один сотрудник может входить в разные группы. Их доли не складываются.');

    const size=section.querySelector('#firm-size table');
    size.tFoot.rows[0].cells[1].textContent=fnNumber(totals.firms);
    size.tFoot.rows[0].cells[2].textContent=fnNumber(totals.employees);
    sortable(size,sizes,'order',(tr,row,key)=>{
      tr.append('th').attr('scope','row').classed('fn-focus',key==='order').text(row.band.replace('1000+','1 000+'));
      for (const field of ['firms','employees']) {
        const cell=tr.append('td').classed('fn-focus',key===field).append('div').attr('class','fn-counts');
        cell.append('b').text(fnNumber(row[field]));
        cell.append('span').text(fnPercent(row[field],totals[field]));
        cell.append('i').attr('class','fn-track').attr('aria-hidden','true').append('i')
          .style('--part',100*share(row[field],totals[field])+'%').style('--fill',field==='firms'?'#4785df':'#20ab81');
      }
    });
    financeInfo('size','Пример для предприятий со штатом от 1 до 9 человек',[
      ['Доля предприятий',fnRatio(sizes[0].firms,totals.firms)],
      ['Доля сотрудников',fnRatio(sizes[0].employees,totals.employees),'#22c790']
    ],'В каждой строке показано, сколько предприятий входит в группу и сколько людей там работает.');
  }

  function mountCapital(section,records) {
    const capital=section.querySelector('#capital'), grid=capital.querySelector('.fn-totals');
    const fund=records('cap_kpi').find(r=>r.label==='Уставный фонд');
    const foreign=records('cap_kpi').find(r=>r.label==='Иностранный капитал');
    const fill=mountWater(grid);
    const domestic=+fund.value-Number(foreign.value);
    setFigure(grid,'fund',+fund.value/1000);
    setFigure(grid,'domesticFund',domestic/1000);
    setFigure(grid,'foreignFund',+foreign.value/1000);
    fill({levels:{domesticFund:share(domestic,+fund.value),foreignFund:share(+foreign.value,+fund.value)}});
    const country=setupCountries(capital.querySelector('table'),+foreign.value,1000);
    financeInfo('capital','Уставный фонд в трлн сум · '+fnNumber(+foreign.n)+' предприятие с иностранным капиталом',[
      ['Узбекистан · весь фонд минус иностранный капитал',fnNumber(+fund.value/1000)+' − '+fnNumber(+foreign.value/1000)+' = '+fnNumber(domestic/1000),'#1ba87c'],
      ['Доля Узбекистана',fnRatio(domestic/1000,+fund.value/1000),'#1ba87c'],
      ['Доля иностранного капитала',fnRatio(+foreign.value/1000,+fund.value/1000),'#8672ec'],
      [country.name+' · доля в иностранном капитале',fnRatio(country.value/1000,+foreign.value/1000)]
    ],'Доли рассчитаны по округлённым суммам. В исходной сводке указано '+foreign.note+'. Взносы в других валютах учтены отдельно ('+fund.note.replace(/^.*плюс /,'')+').');
  }

  function mountProjects(section,records) {
    const root=section.querySelector('#miit-card'), grid=root.querySelector('.fn-totals');
    const registry=new Map(records('miit_kpi').map(r=>[r.label,r]));
    const applications=registry.get('Заявок'), total=+applications.value;
    const states=records('miit_status').map(r=>({label:r.label,value:+r.value}));
    const started=states.find(r=>r.label==='Запущен').value;
    const fill=mountWater(grid);
    setFigure(grid,'launches',started,total);
    setFigure(grid,'price',+registry.get('Стоимость').value);
    setFigure(grid,'seats',+registry.get('Рабочих мест по плану').value);
    fill({levels:{launches:share(started,total)}});
    const projects=records('miit_top').map(r=>({name:r.label,details:r.note,cost:+r.value/1000,seats:r.n==='' ? null : +r.n}));
    const costMax=d3.max(projects,r=>r.cost);
    const leaders=root.querySelector('#miit-leaders'), stages=root.querySelector('#miit-stages');
    sortable(leaders,projects,'cost',(tr,r,key)=>{
      const [zone,launch]=(r.details || '').split(' · ');
      const firm=tr.append('th').attr('scope','row').attr('title',r.details);
      firm.append('span').attr('class','fn-firm-name').text(r.name);
      if (zone) firm.append('span').attr('class','fn-firm-zone').text(zone);
      tr.append('td').attr('class','fn-launch-td').text(launch || '—');
      financeBar(tr.append('td').classed('fn-focus',key==='cost'),r.cost,costMax,fnNumber(r.cost),'#8672ec');
      tr.append('td').classed('fn-focus',key==='seats').classed('fn-blank',r.seats==null)
        .attr('title',r.seats==null?'Нет данных о плане':null).text(fnNumber(r.seats));
    });
    const colors={'Запущен':'#1ba87c','На рассмотрении':'#4785df','Проблемный':'#d35259','Строительство':'#ed9d39','Начат':'#8672ec'};
    sortable(stages,states,'value',(tr,r)=>{
      tr.append('th').attr('scope','row').text(r.label);
      financeBar(tr.append('td'),r.value,total,fnNumber(r.value),colors[r.label]);
      tr.append('td').text(fnPercent(r.value,total));
    });
    stages.tFoot.rows[0].cells[1].textContent=fnNumber(total);
    stages.tFoot.rows[0].cells[2].textContent=fnPercent(d3.sum(states,r=>r.value),total);
    // Отрасли: заявки МИИТ по отрасли компании в реестре
    const sectorAll=records('miit_sector').map(r=>({name:r.label,cost:+r.value,n:+r.n}));
    const sectorOther=sectorAll.find(r=>r.name.startsWith('Прочие')), sectorRows=sectorAll.filter(r=>r!==sectorOther);
    const trln=v=>v.toFixed(1).replace('.',',');
    const sectorTable=root.querySelector('#miit-sectors');
    if (sectorRows.length) {
      const sectorCost=d3.sum(sectorAll,r=>r.cost), sectorMax=d3.max(sectorAll,r=>r.cost), sectorN=d3.sum(sectorAll,r=>r.n);
      sortable(sectorTable,sectorRows,'cost',(tr,r,key)=>{
        tr.append('th').attr('scope','row').text(r.name);
        tr.append('td').classed('fn-focus',key==='n').text(fnNumber(r.n));
        financeBar(tr.append('td').classed('fn-focus',key==='cost'),r.cost,sectorMax,trln(r.cost),'#8672ec');
        tr.append('td').text(fnPercent(r.cost,sectorCost));
      });
      if (sectorOther) {
        const other=d3.select(sectorTable.tFoot).insert('tr',':first-child').attr('class','fn-other');
        other.append('th').attr('scope','row').text(sectorOther.name);
        other.append('td').text(fnNumber(sectorOther.n));
        financeBar(other.append('td'),sectorOther.cost,sectorMax,trln(sectorOther.cost),'#b3aee0');
        other.append('td').text(fnPercent(sectorOther.cost,sectorCost));
      }
      const foot=sectorTable.tFoot.rows[sectorTable.tFoot.rows.length-1].cells;
      foot[1].textContent=fnNumber(sectorN);
      foot[2].textContent=trln(sectorCost);
      foot[3].textContent='100%';
    }
    // План по месяцам: блок скрыт, пока МИИТ не передаёт график
    const planRows=records('miit_plan').map(r=>({year:r.label.slice(0,4),month:+r.label.slice(5,7),value:+r.value}));
    const planBox=root.querySelector('#miit-plan');
    if (planRows.length) {
      const monthNames=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
      const years=[...new Set(planRows.map(r=>r.year))];
      const yearButtons=d3.select(planBox).select('.miit-years').selectAll('button').data(['all',...years]).join('button')
        .attr('type','button').text(y=>y==='all' ? 'Все годы' : y);
      const months=d3.select(planBox).select('.miit-months');
      const drawPlan=year=>{
        yearButtons.classed('on',y=>y===year).attr('aria-pressed',y=>String(y===year));
        const data=year==='all'
          ? years.map(y=>({label:y,value:d3.sum(planRows.filter(r=>r.year===y),r=>r.value)}))
          : planRows.filter(r=>r.year===year).map(r=>({label:monthNames[r.month-1],value:r.value}));
        const max=d3.max(data,d=>d.value) || 1, sum=d3.sum(data,d=>d.value);
        months.classed('by-year',year==='all').selectAll('*').remove();
        const items=months.selectAll('.sz-auc-month').data(data).join('div').attr('class','sz-auc-month')
          .classed('sz-auc-peak',d=>d.value===max).attr('role','listitem').attr('tabindex',0)
          .attr('data-count',d=>SZ.fmt(100*d.value/sum,1)+'% плана')
          .attr('aria-label',d=>d.label+', '+SZ.fmt(d.value,1)+' трлн сум');
        const col=items.append('span').attr('class','sz-auc-col').style('--volume',d=>100*d.value/max+'%');
        col.append('i');
        col.append('b').text(d=>SZ.fmt(d.value,1));
        items.append('span').text(d=>d.label);
        planBox.querySelector('.miit-plan-total').innerHTML='';
        const total=planBox.querySelector('.miit-plan-total');
        total.append(year==='all' ? 'План на '+years[0]+'–'+years[years.length-1]+' годы: ' : 'План на '+year+' год: ');
        const b=document.createElement('b'); b.textContent=SZ.fmt(sum,1)+' трлн сум'; total.append(b);
      };
      yearButtons.on('click',(e,y)=>drawPlan(y));
      drawPlan(years[0]);
    }
    const toggles=root.querySelectorAll('.fn-view .sz-seg button');
    toggles.forEach(button=>button.onclick=()=>{
      for (const item of toggles) {
        item.classList.toggle('on',item===button);
        item.setAttribute('aria-pressed',item===button);
        document.getElementById(item.getAttribute('aria-controls')).hidden=item!==button;
      }
    });
    financeInfo('miit','Реестр МИИТ · '+applications.n+' предприятий',[
      ['Доля запущенных проектов',fnRatio(started,total),'#22c790'],
      ['Стоимость проекта · из млрд в трлн сум',fnNumber(costMax*1000)+' ÷ 1 000 = '+fnNumber(costMax),'#8672ec']
    ],'Карточки и статусы охватывают весь реестр. В таблице шесть крупнейших проектов. Прочерк означает, что план по рабочим местам не указан.');
  }

  function overviewIcon(tone) {
    const icon=document.querySelector('#kpi-'+tone+' .sz-ki svg').cloneNode(true);
    icon.removeAttribute('id');
    icon.setAttribute('aria-hidden','true');
    return icon;
  }

  const sectorMetrics=[
    ['residents','Резиденты','','#8672ec','res'],
    ['employees','Сотрудники','чел.','#258ec5','emp'],
    ['tax_paid_bn','Налоги','млрд сум','#447ee0','tax'],
    ['export_musd','Экспорт','млн $','#1ba87c','trade'],
    ['mib_debt_bn','Долг МИБ','млрд сум','#d35259','mib'],
    ['area_ha','Земля','га','#e69a3a','land']
  ];
  // Ключи совпадают с выгрузкой. Короткие названия используются только в рейтинге.
  const sectorIcons={
    'Сельское хозяйство':{hue:'#24aa6a',
      glyph:'M5 21h14m-7 0v-6C12 9 15 4 22 3c0 7-4 10-10 10M12 17C6 17 2 14 2 8c6 0 10 3 10 9Z'},
    'Промышленность строительных материалов':{label:'Стройматериалы',hue:'#e8883c',
      glyph:'M4 4h16a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 4 4ZM2.5 9.3h19m-19 5.4h19M12 4v5.3m0 5.4V20M7.3 9.3v5.4m9.4-5.4v5.4'},
    'Пищевая промышленность':{label:'Продукты питания',hue:'#24aa6a',
      glyph:'M12 8C5 4 1 9 4 16c2.9 7.5 5.2 4.6 8 4.6s5.1 2.9 8-4.6C23 9 19 4 12 8Zm0 0c0-4 2.2-6 6-6-1 3-3 4-6 4M12 8c0-2.5-1-4-3-5'},
    'Текстильная промышленность':{label:'Текстиль',hue:'#9171e6',
      glyph:'m2 6 6-3a4.1 4.1 0 0 0 8 0l6 3-2 6-2.5-1v10h-11V11L4 12Z'},
    'Электротехническая отрасль':{label:'Электротехника',hue:'#e69a26',
      glyph:'M14 2 4 14h7l-1 8 10-12h-7Z'},
    'Химическая промышленность':{label:'Химическое производство',hue:'#8672ec',
      glyph:'M8 3h8m-6 0v6L3.6 18.2A1.8 1.8 0 0 0 5.1 21h13.8a1.8 1.8 0 0 0 1.5-2.8L14 9V3M7 13.5c3-2 7 2 10 0M10 17h.1'},
    'Фармацевтическая отрасль':{label:'Фармацевтика',hue:'#19a898',
      glyph:'M4.4 12.6 12.6 4.4a5 5 0 1 1 7 7l-8.2 8.2a5 5 0 1 1-7-7ZM8.5 8.5l7 7'},
    'Центры логистики':{label:'Логистические центры',hue:'#447ee0',
      glyph:'M4 17H2V5h12v12H9m5-9h4.5l3.5 5v4h-1.5M14 17h1.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm11.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z'},
    'Горно-металлургическая промышленность':{label:'Добыча и металлургия',hue:'#7083a9',
      glyph:'m2 20 8-16 8 16Zm11-10 3-5 6 15h-4M6.5 11l2.5 1 2-2 2 1'},
    'Автомобилестроение':{hue:'#447ee0',
      glyph:'m4 10 2-5a2 2 0 0 1 2-1h8a2 2 0 0 1 2 1l2 5M4 10h16l1.5 2v6h-19v-6ZM5 18v2.5M19 18v2.5M6 14h2m8 0h2'},
    'Машиностроительная промышленность':{label:'Машиностроение',hue:'#258ec5',
      glyph:'M21 6a6.3 6.3 0 0 1-7.8 8.5l-6.3 6.3a2.6 2.6 0 0 1-3.7-3.7l6.3-6.3A6.3 6.3 0 0 1 18 3l-4.2 4.2 3 3Z'},
    'Кожевенно-обувная промышленность':{label:'Кожа и обувь',hue:'#c37a50',
      glyph:'M3 7c3 2 5 2 7-1l5 5 5 2a3 3 0 0 1 2 3v2H2v-4ZM2 15.5h20M12 8l-2 2m5 1-2 2'},
    'Мебельная и бумажная промышленность':{label:'Мебель и бумага',hue:'#c37a50',
      glyph:'M5 10V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M7 14v-1.5a2.5 2.5 0 0 0-5 0V16a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3v-3.5a2.5 2.5 0 0 0-5 0V14ZM6 19v2m12-2v2'},
    'Упаковочная промышленность':{label:'Упаковка',hue:'#e8883c',
      glyph:'m3 7 9-5 9 5v10l-9 5-9-5Zm0 0 9 5 9-5m-9 5v10M7.5 4.5l9 5v3'},
    'Производство мототехники':{label:'Мототехника',hue:'#447ee0',
      glyph:'M8.5 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm14 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM19 16 15 5h-3M5 16l3-7h8l-5 7Zm3-7H4'},
    'Масложировая промышленность':{label:'Масла и жиры',hue:'#e69a26',
      glyph:'M12 2c-2.5 4-7.5 8-7.5 12a7.5 7.5 0 0 0 15 0c0-4-5-8-7.5-12ZM8 14a4 4 0 0 0 4 4'},
    'Прочая готовая промышленность':{label:'Прочая готовая продукция',hue:'#7083a9',
      glyph:'M3 21V3h4l1 10 6-4v4l7-4v12ZM7 17h1m3.5 0h1m3.5 0h1'},
    'Строительная сфера':{label:'Строительство',hue:'#e8883c',
      glyph:'M4 15a8 8 0 0 1 6-8V5h4v2a8 8 0 0 1 6 8M10 7v4m4-4v4M2 15h20v4H2Z'},
    'Деревообрабатывающая и полиграфическая':{label:'Деревообработка и полиграфия',hue:'#24aa6a',
      glyph:'m9 2 5 8h-2l4 7H2l4-7H4ZM9 17v5m8-16h4v15h-8m4-11h1m0 4h.1'},
    'Прочие (6 отраслей)':{hue:'#7083a9',
      glyph:'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z'}
  };
  function mountSectors(root) {
    const data=dash.data('industries').data;
    const known=data.filter(r=>r.industry!=='Не указана').map(r=>({
      ...r,label:r.industry,...(sectorIcons[r.industry] || sectorIcons['Прочие (6 отраслей)'])
    }));
    const rest=data.find(r=>r.industry==='Не указана');
    const table=root.querySelector('table'), body=d3.select(table.tBodies[0]), labels=table.tFoot.rows;
    const heading=table.querySelector('thead button'), more=root.querySelector('.fn-more button');
    const choices=d3.select(root).select('.fn-choices').selectAll('button').data(sectorMetrics).join('button')
      .attr('type','button').attr('data-v',d=>d[0]).style('--accent',d=>d[3]).text(d=>d[1])
      .each(function(d){this.prepend(overviewIcon(d[4]));})
      .on('click',(e,d)=>dash.setParams({imetric:d[0]}));
    const limit=12;
    let metric,asc=false,expanded=false;
    function render(){
      const [key,title,unit,color]=metric;
      const val=r=>+r[key];
      const total=Math.round(d3.sum(data,val)*10)/10;
      const sorted=known.slice().sort((a,b)=>asc ? val(a)-val(b) : val(b)-val(a));
      const leader=d3.greatest(known,val), max=val(leader);
      const format=v=>key==='export_musd' ? SZ.fmt(v,1) : fnNumber(v);
      choices.classed('on',d=>d===metric).attr('aria-pressed',d=>d===metric);
      table.style.setProperty('--tint',color);
      heading.parentElement.setAttribute('aria-sort',asc?'ascending':'descending');
      heading.textContent=title+(unit?', '+unit:'');
      heading.title=asc?'По убыванию':'По возрастанию';
      const rows=body.selectAll('tr').data(expanded ? sorted : sorted.slice(0,limit)).join(enter=>{
        const tr=enter.append('tr');
        tr.append('td');
        const name=tr.append('th').attr('scope','row').append('div').attr('class','fn-sector-name');
        name.append('span').attr('class','sz-ki').attr('aria-hidden','true')
          .append('svg').attr('viewBox','0 0 24 24').append('path');
        name.append('span').attr('class','fn-sector-label');
        financeBar(tr.append('td').attr('class','fn-focus'),0,1,'');
        tr.append('td');
        return tr;
      });
      rows.select('td').text((r,i)=>i+1);
      rows.select('.sz-ki').style('--water-color',r=>r.hue);
      rows.select('.sz-ki path').attr('d',r=>r.glyph);
      rows.select('.fn-sector-label').text(r=>r.label);
      rows.select('th').attr('title',r=>[
        r.industry,
        'Резиденты — '+fnNumber(+r.residents),'Сотрудники — '+fnNumber(+r.employees),
        'Налоги — '+fnNumber(+r.tax_paid_bn)+' млрд сум','Экспорт — '+fnNumber(+r.export_musd)+' млн $',
        'Должники МИБ — '+fnNumber(+r.mib_debtors)
      ].join('\n'));
      rows.select('.fn-track i').style('--part',r=>100*(share(val(r),max)||0)+'%');
      rows.select('b').text(r=>format(val(r)));
      rows.select('td:last-child').text(r=>fnPercent(val(r),total));
      more.closest('tr').hidden=known.length<=limit;
      more.textContent=expanded ? 'Свернуть' : 'Показать все отрасли';
      more.setAttribute('aria-expanded',expanded);
      labels[1].hidden=!rest;
      if (rest) {
        labels[1].cells[1].textContent=format(val(rest));
        labels[1].cells[2].textContent=fnPercent(val(rest),total);
      }
      labels[2].cells[1].textContent=format(total);
      labels[2].cells[2].textContent=fnPercent(total,total);
      financeInfo('industry',heading.textContent+' · вся республика',[
        [leader.label+' · доля в итоге',fnRatio(max,total),color]
      ],'Полоса сравнивает отрасль с лидером. Доли рассчитаны от всей отраслевой сводки, включая строки без отрасли. Её итоги могут отличаться от региональной сводки.');
    }
    heading.onclick=()=>{asc=!asc;render();};
    more.onclick=()=>{
      const before=more.getBoundingClientRect().top;
      expanded=!expanded;
      render();
      if (!expanded) window.scrollBy({top:more.getBoundingClientRect().top-before,behavior:'instant'});
    };
    return ()=>{
      const selected=sectorMetrics.find(d=>d[0]===dash.params().imetric) || sectorMetrics[0];
      if (metric===selected) return;
      metric=selected;
      asc=false;
      render();
    };
  }

  const records=key=>dash.data('econ').data.filter(r=>r.block===key);
  function nationalOnly(section) {
    const {region,ztype}=dash.params();
    section.hidden=!!(region || ztype);
  }
  dash.draw('capital_kpi',{mount:section=>mountCapital(section,records),update:nationalOnly});
  dash.draw('registry',{mount:section=>mountProjects(section,records),update:nationalOnly});
  dash.draw('utility_costs',{
    mount(section) {
      // В econ предусмотрена строка utility_cost_bn на услугу, value — в млрд сум.
      // Отсутствующие платежи не заменяем нулями и не смешиваем со статистикой подключений.
      const payments=new Map(records('utility_cost_bn')
        .filter(r=>r.value.trim()!=='' && Number.isFinite(+r.value)).map(r=>[r.label,+r.value]));
      const costIcons={'Вода и канализация':utilityIcons['Вода'],'Тепло':'M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0ZM12 18.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z'};
      const services=['Электричество','Газ','Вода и канализация','Тепло'];
      const costFormat=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3});
      const amount=value=>value==null ? '—' : costFormat.format(value);
      const tones=['fn-amber','fn-violet','fn-blue','fn-teal'];
      const tiles=d3.select(section).select('.fn-totals').selectAll('.tx-tile').data(services).join('div')
        .attr('class',(name,i)=>'tx-tile '+tones[i]).classed('fn-blank',name=>!payments.has(name));
      tiles.append('div').attr('class','sz-ki').attr('aria-hidden','true').append('svg')
        .attr('viewBox','0 0 24 24').append('path').attr('d',name=>utilityIcons[name]||costIcons[name]);
      tiles.append('div').attr('class','sz-k-l').text(name=>name);
      tiles.append('div').attr('class','tx-value').text(name=>amount(payments.get(name)));
      const provided=services.filter(name=>payments.has(name));
      const state=section.querySelector('.fn-cost-status');
      state.textContent=!provided.length ? 'Нет данных' : provided.length<services.length ?
        'Неполные данные' : 'Всего '+amount(d3.sum(services,name=>payments.get(name)))+' млрд сум';
    },
    update:nationalOnly
  });
  dash.draw('finance_national',{
    mount(section) {
      mountJobs(section,records);
      return mountSectors(section.querySelector('#industry-chart'));
    },
    update(section,render) {
      nationalOnly(section);
      if (!section.hidden) render();
    }
  });

  // Сводки по площадкам и зонам отделены от республиканского реестра заявок МИИТ.
  function localSummary(section,projects) {
    const {region,ztype}=dash.params();
    section.hidden=!region && !ztype;
    if (section.hidden) return;
    const rows=ztype
      ? dash.data('zones').data.filter(z=>z.type===ztype && (!region || z.region===region))
      : dash.data('regions').data.filter(r=>r.region===region);
    const kind=ztype && [...document.getElementById('sz-ztype').options].find(o=>o.value===ztype)?.textContent;
    const scope=[region && regionName(region),kind].filter(Boolean).join(' · ');
    const total=field=>zoneTotal(rows,field);
    const source=ztype?'Сумма по выбранным зонам. ':'Сводка по площадкам региона. ';
    if (!projects) {
      section.hidden=!rows.length;
      if (section.hidden) return;
      section.querySelector('h2').textContent='Занятость · '+scope;
      setFigure(section,'staff',total('employees'));
      financeInfo('local',scope,[],source+'План занятости и состав сотрудников доступны только по республике.');
      return;
    }
    section.querySelector('h2').textContent='Проекты МИИТ · '+scope;
    section.querySelector('.sz-reg-empty').hidden=!!rows.length;
    section.querySelector('.fn-totals').hidden=!rows.length;
    section.querySelector('.sz-explain-btn').hidden=!rows.length;
    if (!rows.length) return;
    setFigure(section,'projects',total('miit_projects'));
    setFigure(section,'cost',total('miit_cost_bn'));
    setFigure(section,'plan',total('miit_jobs'));
    financeInfo('invest',scope,[],source+'Статусы и крупнейшие проекты есть только в реестре заявок по республике. Его итог может отличаться от сводки по площадкам.');
  }
  dash.draw('finance_local',section=>localSummary(section,false));
  dash.draw('invest_local',section=>localSummary(section,true));

  function mountLandWater(grid) {
    const fill = mountWater(grid);
    const panel = document.getElementById('sz-land-formula');
    const formulas = panel.querySelector('.sz-land-equations');
    const cardGroup = grid.closest('#land-compare');
    const fmt = n => n.toLocaleString('ru-RU',{maximumFractionDigits:2});
    const areaText = n => n < 1 ? fmt(n) : SZ.fmt(n);
    const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
    const difference = n => Math.abs(n) < 1 ? signed(n) : signed(Math.sign(n)*Math.round(Math.abs(n)));
    function setCard(key,value,note,delta) {
      const card = grid.querySelector('#kpi-' + key);
      const number = card.querySelector('.sz-k-v');
      number.replaceChildren(...value);
      number.classList.toggle('positive',delta > 0);
      number.classList.toggle('negative',delta < 0);
      if (note) card.querySelector('.sz-k-s').textContent = note;
    }
    return rows => {
      const {landZone} = dash.params();
      document.getElementById('sz-land-water-title').textContent = landZone
        ? 'Кадастр и дирекция · ' + landZone : 'Расхождения площадей по данным кадастра и дирекции';
      cardGroup.hidden = !rows.length;
      formulas.replaceChildren();
      if (!rows.length) { fill(null); return; }
      const sum = field => d3.sum(rows,r => r[field]);
      const doc = sum('doc_ha'), poly = sum('poly_ha'), sites = sum('sites'), big = sum('sites_gap_over10');
      const cad = sum('lots_cad_ha'), dir = sum('lots_dir_ha'), lots = sum('lots'), diff = sum('lots_contour_diff');
      const siteDelta = landDelta(poly,doc), lotDelta = landDelta(dir,cad);
      const of = document.createElement('small');
      of.textContent = ' из ' + SZ.fmt(lots);
      setCard('siteAreas',[areaText(doc) + ' / ' + areaText(poly)]);
      setCard('siteGap',[difference(siteDelta)],'У ' + big + ' из ' + sites + ' отклонение > 10%',siteDelta);
      const totalGap = sum('lots_abs_gap_ha');
      setCard('lotContours',lots ? [SZ.fmt(diff),of] : ['—'],lots ?
        'Сумма расхождений ' + areaText(totalGap) + ' га' : 'Нет участков');
      setCard('lotAreas',[lots ? difference(lotDelta) : '—'],lots ?
        'Кадастр ' + fmt(cad) + ' · дирекция ' + fmt(dir) : 'Нет участков',lotDelta);

      const levels = {};
      function equation(key,a,b,note) {
        const [color,label] = waterStyles[key];
        const ratio = levels[key] = share(a,b);
        const result = ratio == null ? 'Нет данных для сравнения' : fmt(a) + ' ÷ ' + fmt(b) + ' = ' + SZ.fmt(ratio*100,1) + '%';
        const card = grid.querySelector('#kpi-' + key);
        card.title = label + ' · ' + result;
        const line = d3.select(formulas).append('div').attr('class','sz-formula-calc').style('--tone',color);
        line.append('div').text(label);
        line.append('strong').text(result);
        if (note && ratio != null) line.append('small').text(note);
      }
      equation('siteAreas',Math.min(doc,poly),Math.max(doc,poly));
      equation('siteGap',big,sites,'Дирекция − кадастр = ' + signed(siteDelta) + ' га' +
        (doc ? ' (' + signed(Math.round(siteDelta/doc*1000)/10) + '%)' : ''));
      equation('lotContours',diff,lots);
      equation('lotAreas',Math.min(cad,dir),Math.max(cad,dir),'Дирекция − кадастр = ' + signed(lotDelta) + ' га');
      fill({levels});
    };
  }
  dash.draw('land_kpi', {mount:mountLandWater, update:(grid,render) => render(dash.data('land_scope').data || [])});

  // Сводка по регионам включает все типы зон. Выбор области выделяет её в общем списке.
  const regionMeasures = [
    {key:'tax_paid_bn', label:'Уплаченные налоги', short:'Налоги', unit:'млрд сум', dec:1, tone:'tax', part:'налогов'},
    {key:'free_ha', label:'Доступная земля', short:'Доступно', unit:'га', dec:1, tone:'free', part:'доступной земли'},
    {key:'export_bn', label:'Экспорт', unit:'млрд сум', dec:1, tone:'trade', part:'экспорта'},
    {key:'residents', label:'Резиденты', unit:'', tone:'res', part:'резидентов'},
    {key:'employees', label:'Сотрудники', unit:'чел.', tone:'emp', part:'сотрудников'},
    {key:'occupancy_pct', label:'Доля занятой земли', short:'Занято земли', unit:'%', dec:1, tone:'land'},
    {key:'tax_per_ha', label:'Налоги на 1 га', axis:'млрд сум на 1 га', unit:'млрд сум', dec:2, tone:'tax'},
    {key:'emp_per_ha', label:'Сотрудники на 1 га', axis:'чел. на 1 га', unit:'чел.', dec:1, tone:'emp'},
    {key:'mib_share_pct', label:'Доля должников МИБ', short:'Должники МИБ', unit:'%', dec:1, tone:'mib'},
    {key:'readiness_pct', label:'Готовность инфраструктуры', short:'Готовность', unit:'%', tone:'free'}
  ];
  const zoneMeasures = regionMeasures.filter(m => m.key !== 'readiness_pct')
    .map(m => m.key === 'export_bn' ? {...m,key:'export_musd',unit:'млн $'} : m);
  const regionName = name => name + (name.endsWith('ая') ? ' область' : '');
  const regionValue = (v, m) => {
    if (!Number.isFinite(v)) return '—';
    const number = m.dec === 2 ? v.toFixed(2).replace('.', ',') : SZ.fmt(v, m.key === 'free_ha' && Number.isInteger(v) ? 0 : m.dec);
    return number + (m.unit === '%' ? '%' : '');
  };
  const units = m => m.key === 'tax_per_ha' ? 'млрд сум/га' : m.key === 'emp_per_ha' ? 'чел./га' : m.unit;
  const amount = (v,m) => regionValue(v,m) + (v != null && units(m) && m.unit !== '%' ? ' ' + units(m) : '');
  // Подсказка живёт вне прокручиваемых таблиц, чтобы их границы её не обрезали.
  function connectInfo(panel) {
    document.querySelector('.sz').append(panel);
    let trigger = null;
    const closeButton = panel.querySelector('button');
    function close(restore = false) {
      if (!trigger) return;
      const button = trigger;
      trigger = null;
      button.setAttribute('aria-expanded','false');
      panel.hidden = true;
      if (restore) button.focus({preventScroll:true});
    }
    function position() {
      if (!trigger) return;
      const r = trigger.getBoundingClientRect(), anchor = trigger.parentElement.getBoundingClientRect();
      const w = panel.offsetWidth, h = panel.offsetHeight;
      if (!r.width || r.bottom < 0 || r.top > innerHeight) { close(); return; }
      const below = r.bottom + 7;
      const top = below + h < innerHeight - 10 || r.top < h + 18 ? below : r.top - h - 7;
      panel.style.top = Math.max(10,Math.min(top,innerHeight-h-10)) + 'px';
      panel.style.left = Math.max(12,Math.min(anchor.left + (anchor.width-w)/2,innerWidth-w-12)) + 'px';
    }
    function outside(ev) {
      if (trigger && !panel.contains(ev.target) && !trigger.contains(ev.target)) close();
    }
    closeButton.onclick = () => close(true);
    document.addEventListener('pointerdown',outside);
    document.addEventListener('focusin',outside);
    document.addEventListener('keydown',ev => {
      if (trigger && ev.key === 'Escape') { ev.preventDefault(); close(true); }
    });
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,{capture:true,passive:true});
    function bind(button, fill) {
      button.setAttribute('aria-controls',panel.id);
      button.setAttribute('aria-expanded','false');
      button.onclick = () => {
        if (trigger === button) { close(true); return; }
        close();
        trigger = button;
        if (fill) fill();
        button.setAttribute('aria-expanded','true');
        panel.hidden = false;
        position();
        closeButton.focus({preventScroll:true});
      };
    }
    return {bind, close, position};
  }

  function setupChartInfo() {
    const panel = document.getElementById('sz-reg-formula').cloneNode(true);
    panel.id = 'sz-chart-formula';
    const title = panel.querySelector('h3');
    title.id = 'sz-chart-formula-title';
    panel.setAttribute('aria-labelledby',title.id);
    panel.querySelector('.sz-formula-mean').remove();
    panel.querySelector('.sz-formula-scale').remove();
    const popover = connectInfo(panel);
    document.querySelectorAll('.sz-ch h2[data-formula]').forEach(h => {
      const button = document.getElementById('sz-reg-info').cloneNode(true);
      button.removeAttribute('id');
      button.setAttribute('aria-label','Как считается показатель «' + h.textContent + '»');
      const header = document.createElement('div');
      header.className = 'sz-chart-title';
      h.replaceWith(header);
      header.append(h,button);
      const custom = header.parentElement.querySelector('.sz-formula');
      if (custom) {
        button.setAttribute('aria-label',custom.querySelector('h3').textContent);
        button.title = custom.querySelector('h3').textContent;
        connectInfo(custom).bind(button);
        return;
      }
      popover.bind(button, () => {
        title.textContent = h.textContent;
        panel.style.setProperty('--tone',waterStyles[h.dataset.tone][0]);
        panel.querySelector('.sz-formula-example').textContent = h.dataset.scope;
        panel.querySelector('.sz-formula-calc div').textContent = h.dataset.measure;
        panel.querySelector('.sz-formula-calc strong').textContent = h.dataset.formula;
      });
    });
  }
  setupChartInfo();

  function mountFormula(box) {
    const info = box.querySelector('#sz-reg-info'), panel = box.querySelector('#sz-reg-formula');
    const calc = panel.querySelector('.sz-formula-calc'), mean = panel.querySelector('.sz-formula-mean');
    const popover = connectInfo(panel);
    popover.bind(info);
    const fmt = v => v.toLocaleString('ru-RU',{maximumFractionDigits:2});
    function equation(el, label, expression, result) {
      el.hidden = false;
      el.querySelector('div').textContent = label;
      const answer = document.createElement('b');
      answer.textContent = result;
      el.querySelector('strong').replaceChildren(expression + ' = ',answer);
    }
    return (m, row, name, stats) => {
      if (!row) { popover.close(); return; }
      panel.style.setProperty('--tone',waterStyles[m.tone][0]);
      const {local, total, count, average, limit} = stats;
      const value = row[m.key], result = amount(value,m);
      panel.querySelector('h3').textContent = m.label;
      panel.querySelector('.sz-formula-example').textContent = name + ' · ' + (value == null ? 'нет данных' : result);
      calc.hidden = mean.hidden = true;
      if (value != null) {
        if (m.part && total > 0) {
          const label = 'Доля ' + m.part + (local ? ' в группе зон' : ' по всем регионам');
          equation(calc, label, fmt(value) + ' ÷ ' + fmt(total) + ' × 100', SZ.fmt(100*value/total,1) + '%');
        } else if (m.key === 'tax_per_ha' || m.key === 'emp_per_ha') {
          const tax = m.key === 'tax_per_ha';
          equation(calc, (tax ? 'Налоги' : 'Сотрудники') + ' ÷ занятая площадь',
            fmt(tax ? row.tax_paid_bn : row.employees) + ' ÷ ' + fmt(row.occupied_ha),result);
        } else if (m.key === 'mib_share_pct') {
          equation(calc,'Должники ÷ резиденты × 100',fmt(row.mib_debtors) + ' ÷ ' + fmt(row.residents) + ' × 100',result);
        } else if (m.key === 'occupancy_pct' && !local) {
          equation(calc,'Занятая площадь ÷ вся площадь × 100',fmt(row.occupied_ha) + ' ÷ ' + fmt(row.lots_ha) + ' × 100',result);
        } else if (m.key === 'readiness_pct' || m.key === 'occupancy_pct') {
          panel.querySelector('.sz-formula-example').textContent += local ? ' из сводки по зонам' : ' по данным мониторинга';
        }
      }
      if (count > 1) {
        equation(mean,'Среднее по ' + (local ? 'зонам' : 'регионам') + ' с данными',fmt(total) + ' ÷ ' + count,amount(average,m));
      }
      const scale = panel.querySelector('.sz-formula-scale');
      scale.hidden = count < 2 || !limit;
      scale.textContent = 'Полная полоса — ' + amount(limit,m);
      popover.position();
    };
  }

  // В одном ряду собраны связанные показатели, например сумма налогов и налоги на гектар.
  const metricOrder = ['tax_paid_bn','employees','free_ha','residents','export_bn','export_musd',
    'tax_per_ha','emp_per_ha','occupancy_pct','mib_share_pct','readiness_pct'];
  const metricNames = {free_ha:'Доступная земля',readiness_pct:'Инфраструктура'};
  const metricGlyphs = {
    tax_per_ha:'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M8 16l8-8M9 9h.3m5.4 6h.3',
    emp_per_ha:'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M7 17a5 4 0 0 1 10 0M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    readiness_pct:'M3 21V4a1 1 0 0 1 1-1h3l1 10 6-4v4l7-4v12H3ZM7 17h1m3.5 0h1m3.5 0h1'
  };
  function metricIcon(line,m) {
    line.style('--accent',waterStyles[m.tone][0]);
    const icon = line.append('span').attr('class','sz-metric-icon').attr('aria-hidden','true');
    if (metricGlyphs[m.key]) icon.append('svg').attr('viewBox','0 0 24 24').append('path').attr('d',metricGlyphs[m.key]);
    else icon.node().append(overviewIcon(m.tone));
  }
  function drawMetric(node,m,trigger) {
    node.replaceChildren();
    const line = d3.select(node);
    metricIcon(line,m);
    line.append('span').text(metricNames[m.key] || m.short || m.label);
    line.append('span').attr('class','sz-metric-unit').text(m.unit);
    if (trigger) line.append('svg').attr('viewBox','0 0 16 16').attr('aria-hidden','true').append('path').attr('d','M4 6l4 4 4-4');
  }
  function mountMetricPicker(button,choose) {
    const menu = document.getElementById('sz-metric-list');
    button.closest('.sz').append(menu);
    const entries = () => Array.from(menu.children);
    let current, source, active;
    function close() {
      menu.hidden = true;
      button.setAttribute('aria-expanded','false');
      button.removeAttribute('aria-activedescendant');
      active?.classList.remove('active');
      active = null;
    }
    function position() {
      if (menu.hidden) return;
      const r = button.getBoundingClientRect(), group = button.parentElement.getBoundingClientRect();
      const edge = document.documentElement.clientWidth, h = innerHeight;
      if (!r.width || r.bottom < 0 || r.top > h) return close();
      const above = r.top - 18, below = h - r.bottom - 18;
      const up = below < menu.scrollHeight && above > below;
      menu.style.maxHeight = Math.max(90,up ? above : below) + 'px';
      const left = menu.offsetWidth > r.width + 100 ? group.left + (group.width-menu.offsetWidth)/2 : r.left + (r.width-menu.offsetWidth)/2;
      menu.style.left = Math.max(10,Math.min(edge-menu.offsetWidth-10,left)) + 'px';
      menu.style.top = (up ? r.top-menu.offsetHeight-8 : r.bottom+8) + 'px';
    }
    function move(option,keyboard=true) {
      active?.classList.remove('active');
      active = option;
      active.classList.toggle('active',keyboard);
      button.setAttribute('aria-activedescendant',active.id);
      const top = active.offsetTop, bottom = top + active.offsetHeight;
      if (top < menu.scrollTop) menu.scrollTop = top - 8;
      else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight + 8;
    }
    function open(keyboard) {
      button.focus({preventScroll:true});
      menu.hidden = false;
      button.setAttribute('aria-expanded','true');
      position();
      move(menu.querySelector('[aria-selected=true]'),keyboard);
    }
    function commit(item) {
      const metric = item.__data__;
      close();
      button.focus({preventScroll:true});
      if (metric !== current) choose(metric);
    }
    button.onclick = ev => menu.hidden ? open(ev.detail === 0) : close();
    button.onkeydown = ev => {
      const k = ev.key;
      if (k === 'Tab') { close(); return; }
      if (k === 'Escape') { if (!menu.hidden) { ev.preventDefault(); close(); } return; }
      if (!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(k)) return;
      ev.preventDefault();
      if (menu.hidden) { open(true); if (k !== 'Home' && k !== 'End') return; }
      if (k === 'Enter' || k === ' ') { commit(active); return; }
      const items = entries(), i = items.indexOf(active);
      const two = getComputedStyle(menu).gridAutoFlow === 'column';
      const next = {Home:0, End:items.length-1, ArrowDown:i+1, ArrowUp:i-1,
        ArrowLeft:two && i >= 5 ? i-5 : i, ArrowRight:two && i < 5 ? i+5 : i};
      move(items[Math.max(0,Math.min(items.length-1,next[k]))]);
    };
    function outside(ev) {
      if (!menu.hidden && !button.contains(ev.target) && !menu.contains(ev.target)) close();
    }
    document.addEventListener('pointerdown',outside);
    document.addEventListener('focusin',outside);
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,{passive:true});
    return function sync(measures,metric,local) {
      if (!metric) return close();
      if (source !== measures) {
        close();
        source = measures;
        const options = measures.slice().sort((a,b) => metricOrder.indexOf(a.key) - metricOrder.indexOf(b.key));
        d3.select(menu).selectAll('.sz-metric-item').data(options).join('div')
          .attr('class','sz-metric-item').attr('role','option').attr('id',m => 'sz-pick-' + m.key)
          .attr('aria-label',m => [m.label,m.unit].filter(Boolean).join(', '))
          .each(function(m){drawMetric(this,m,false);})
          .on('click',ev => commit(ev.currentTarget));
      }
      if (current !== metric) {
        current = metric;
        drawMetric(button,metric,true);
        d3.select(menu).selectAll('.sz-metric-item').attr('aria-selected',m => String(m === metric));
      }
      button.setAttribute('aria-label','Показатель для сравнения ' + (local ? 'зон' : 'регионов') + ', ' + metric.label + ' ' + metric.unit);
      position();
    };
  }

  function mountRegionComparison(box) {
    const root = d3.select(box), pick = box.querySelector('#sz-reg-metric');
    const ranking = root.select('#sz-reg-ranking'), table = root.select('#sz-reg-table');
    const modes = root.selectAll('.sz-reg-tools .sz-seg button'), emptyNotice = root.select('.sz-reg-empty');
    const back = box.querySelector('#sz-reg-back'), info = box.querySelector('#sz-reg-info');
    const list = ranking.select('.sz-reg-list'), meanLabel = ranking.select('.sz-reg-mean');
    const formula = mountFormula(box);
    let showTable = false, ascending = false, local = false, measures, columns;
    let chosenKey = 'tax_paid_bn';
    const updatePicker = mountMetricPicker(pick,metric => {
      chosenKey = pick.value = metric.key;
      ascending = false;
      render();
      if (showTable) revealColumn();
    });
    function setMeasures(next) {
      if (measures === next) return;
      measures = next;
      table.style('--metrics',measures.length);
      columns = table.select('thead tr').selectAll('th.metric').data(measures).join('th')
        .attr('class','metric').attr('scope','col');
      columns.selectAll('button').data(m => [m]).join('button').attr('type','button')
        .attr('title', m => 'Сортировать по показателю «' + m.label + '»')
        .on('click', (ev,m) => {
          ascending = pick.value === m.key && !ascending;
          chosenKey = pick.value = m.key;
          render();
        }).each(function(m) {
          const heading = d3.select(this);
          this.replaceChildren();
          metricIcon(heading,m);
          const labels = {free_ha:'Доступно',occupancy_pct:'Занято',tax_per_ha:'Налоги/га',emp_per_ha:'Сотрудники/га',mib_share_pct:'Должники'};
          heading.append('span').attr('class','sz-head-name').text(labels[m.key] || m.short || m.label);
          heading.append('span').attr('class','sz-metric-unit').text(m.key === 'mib_share_pct' ? 'по МИБ, %' : m.unit || 'всего');
          heading.attr('aria-label',m.label + (m.unit ? ', ' + m.unit : ''));
        });
      const choice = measures.find(m => m.key === chosenKey || m.key.startsWith('export_') && chosenKey.startsWith('export_'));
      pick.value = (choice || measures[0]).key;
    }

    function selectRow(ev, row) {
      if (local) dash.setParams({zone:row.zone});
      else {
        SZ.setRegion(row.region);
        back.focus({preventScroll:true});
      }
    }
    back.onclick = () => {
      SZ.setRegion('');
      pick.focus({preventScroll:true});
    };

    function renderTable(rows, metric, selected, limit) {
      columns.attr('aria-sort', m => m === metric ? (ascending ? 'ascending' : 'descending') : null);
      const ordered = ascending ? rows.slice().sort((a,b) => (a[metric.key] ?? Infinity) - (b[metric.key] ?? Infinity)) : rows;
      const trs = table.select('tbody').selectAll('tr').data(ordered, d => d.name)
        .join(enter => {
          const tr = enter.append('tr').on('click',selectRow);
          tr.append('td').append('button').attr('type','button');
          return tr;
        }).classed('sel', d => d.name === selected);
      trs.select('button').text(d => d.name).attr('aria-pressed', d => local ? String(d.name === selected) : null)
        .attr('title',d => local ? 'Показать вклад зоны' : 'Показать зоны региона');
      trs.selectAll('td.metric').data(r => measures.map(m => ({m, value:r[m.key]})))
        .join('td').attr('class','metric').classed('sz-reg-sorted', d => d.m === metric)
        .classed('has-value',d => d.m === metric && Number.isFinite(d.value))
        .style('--bar',d => d.m === metric && Number.isFinite(d.value) ? (limit ? d.value/limit*100 : 0) + '%' : null)
        .text(d => regionValue(d.value, d.m));
    }
    function renderRanking(rows, m, selected, stats) {
      const {limit,average,count} = stats;
      const measure = m.axis || (m.short || m.label) + (m.unit ? ', ' + m.unit : '');
      list.attr('aria-label', m.label + (local ? ' по зонам' : ' по регионам') + ', по убыванию');
      ranking.select('.sz-reg-unit').text(measure);
      ranking.classed('no-mean', count < 2 || !limit).classed('single',rows.length===1)
        .style('--mean',limit && count ? average / limit * 100 + '%' : '0%');
      meanLabel.text('Среднее ' + regionValue(average,m))
        .attr('title','Среднее арифметическое по ' + (local ? 'зонам' : 'регионам') + ' с данными');
      const lines = list.selectAll('button').data(rows).join(enter => {
        const item = enter.append('button').attr('type','button').attr('class','sz-reg-grid sz-reg-line').on('click',selectRow);
        item.append('span').attr('class','sz-reg-place');
        item.append('span').attr('class','sz-reg-name');
        item.append('span').attr('class','sz-reg-track').attr('aria-hidden','true').append('i');
        item.append('span').attr('class','sz-reg-value');
        return item;
      });
      lines.attr('aria-pressed', r => local ? String(r.name === selected) : null)
        .attr('title',local ? 'Показать вклад зоны в верхних карточках' : 'Показать зоны региона')
        .attr('aria-label',r => [r.place,r.name,m.label,amount(r[m.key],m),local ? 'Выбрать зону' : 'Открыть зоны региона'].join(' '));
      lines.select('.sz-reg-place').text(r => r.place);
      lines.select('.sz-reg-name').text(r => r.name);
      lines.select('.sz-reg-value').text(r => regionValue(r[m.key],m));
      lines.select('.sz-reg-track i').style('width',r => limit && r[m.key] ? r[m.key] / limit * 100 + '%' : '0%');
    }

    function render() {
      const {region,ztype} = dash.params();
      const switched = !!region !== local;
      local = !!region;
      const source = local || ztype ? zoneMeasures : regionMeasures;
      const changedColumns = source !== measures;
      if (switched || changedColumns) {
        list.selectAll('button').remove();
        table.select('tbody').selectAll('tr').remove();
      }
      setMeasures(source);
      const context = dash.data('zone_context').data;
      const selected = context.local ? context.current?.zone : null;
      const data = dash.data(local ? 'zone_metrics' : 'region_metrics');
      const label = local ? 'Зона' : 'Регион';
      const scopeType = ztype || (selected && context.current.type);
      const type = scopeType ? [...document.getElementById('sz-ztype').options].find(o => o.value === scopeType)?.textContent : '';
      back.hidden = !local;
      root.classed('is-local',local);
      root.select('h2').text(local ? (type || 'Все зоны') + ' · ' + regionName(region) : 'Сравнение регионов' + (type ? ' · ' + type : ''));
      ranking.select('.sz-reg-labels span:nth-child(2)').text(label);
      table.select('.sz-table-label .sz-head-name').text(label);
      table.select('table').attr('aria-label',local ? 'Показатели зон региона' : 'Показатели регионов');
      const empty = data.status !== 'ok' || !data.data.length;
      root.select('.sz-reg-tools').property('hidden',empty);
      info.hidden = empty;
      ranking.property('hidden', empty || showTable);
      table.property('hidden', empty || !showTable);
      emptyNotice.property('hidden',!empty);
      if (empty) {
        updatePicker(null,null);
        list.selectAll('button').remove();
        table.select('tbody').selectAll('tr').remove();
        formula(null,null);
        return;
      }
      const metric = measures.find(m => m.key === pick.value), key = metric.key;
      updatePicker(measures,metric,local);
      root.style('--tone', waterStyles[metric.tone][0]);
      const rows = data.data.map(r => ({...r})).sort((a,b) => (b[key] ?? -Infinity) - (a[key] ?? -Infinity));
      const values = rows.map(r => r[key]).filter(Number.isFinite);
      const count = values.length, total = d3.sum(values);
      const stats = {local, count, total, average:count ? total/count : null, limit:metric.unit === '%' ? 100 : (d3.max(values) || 0)};
      rows.forEach((r,i) => {
        r.place = r[key] == null || count < 2 ? '—' : i && rows[i-1][key] === r[key] ? rows[i-1].place : i + 1;
      });
      const focus = rows.find(r => r.name === selected) || rows[0];
      const name = local ? focus.name : regionName(focus.region);
      formula(metric,focus,name,stats);
      modes.classed('on', (_,i) => i === +showTable).attr('aria-pressed', (_,i) => String(i === +showTable));
      if (showTable) {
        renderTable(rows,metric,selected,stats.limit);
        if (switched || changedColumns) revealColumn();
      } else renderRanking(rows,metric,selected,stats);
    }

    function revealColumn() {
      const cell = table.select('[aria-sort]').node(), wrap = table.node();
      if (!cell || wrap.scrollWidth <= wrap.clientWidth) return;
      const edge = table.select('th').node().getBoundingClientRect().right;
      const bounds = cell.getBoundingClientRect();
      if (bounds.left < edge) wrap.scrollLeft += bounds.left - edge;
      else if (bounds.right > wrap.getBoundingClientRect().right) wrap.scrollLeft += bounds.right - wrap.getBoundingClientRect().right;
    }
    modes.on('click', ev => {
      showTable = ev.currentTarget.getAttribute('aria-controls') === 'sz-reg-table';
      render();
      if (showTable) revealColumn();
    });
    return render;
  }
  dash.draw('region_rows', {mount:mountRegionComparison, update:(box, render) => render()});

  const count = (name, field, dec) => dash.draw(name, {
    mount: (el) => {
      el.textContent = '—';
      return {v: 0, raf: 0, card: el.matches('.sz-k-v') ? el.parentElement.id.slice(4) : null};
    },
    update: (el, st) => {
      const row = kpiRow();
      const part = row?.contribution?.[st.card];
      const value = part ? part.value : row?.[field];
      if (!Number.isFinite(value)) { cancelAnimationFrame(st.raf); el.textContent = '—'; st.v = 0; return; }
      if (part || st.local) st.v = value;
      st.local = !!part;
      SZ.animate(st, value, (v) => { el.textContent = SZ.fmt(v, part?.dec ?? dec); });
    },
    unmount: (el, st) => cancelAnimationFrame(st.raf)
  });
  [['h_lots','lots_ha'],['h_res','residents'],['h_emp','employees'],['h_tax','tax_paid_bn'],
   ['k_lots','lots_ha'],['k_sites','sites'],['k_occ','occupancy_pct',1],['k_free','free_ha'],['k_res','residents'],['k_liq','liquidated'],['k_emp','job_actual'],['k_tax','tax_paid_bn'],['k_debt','tax_debt_bn'],['k_exp','export_bn'],['k_cov','export_cover_pct'],['k_mibn','mib_debtors'],['k_mibsh','mib_share_pct',1],['k_mibbn','mib_debt_bn'],['k_miit','registry_cost',1],
   ['t_occ','occupancy_pct',1],['t_free','free_ha'],['t_tax','tax_paid_bn'],['t_mib','mib_debt_bn']].forEach((a) => count(a[0], a[1], a[2]));
  dash.draw('t_scope', (el) => { el.textContent = SZ.region() || 'вся республика'; });

})();
