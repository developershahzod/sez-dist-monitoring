(function () {
  const SZ_PANEL = () => getComputedStyle(document.querySelector('.sz')).getPropertyValue('--panel').trim() || '#fff';
  const C = {blue: '#2a78d6', blue2: '#7aa7e8', green: '#1baf7a', orange: '#eb6834', red: '#d03b3b', indigo: '#4f46e5', yellow: '#fab219', pink: '#e87ba4', mute: '#d9dbe3', track: '#f1f2f7'};
  const STC = {'Занят': C.blue, 'Продан': C.indigo, 'В аренде': C.blue2, 'Свободен': C.green, 'На аукционе': C.yellow, 'Аннулирован': C.pink};
  const landLabels = {'Занят':'Занято','Продан':'Продано','Свободен':'Свободно','Аннулирован':'Аннулировано'};
  const landArea = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:2});
  const landLots = n => SZ.fmt(n) + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'участок'
    : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'участка' : 'участков');

  function landBreakdown(region) {
    if (!region) {
      const rows = dash.data('lot_status').data.map(d => ({status:d.status, area:+d.area_ha, lots:+d.lots}));
      return {rows, area:d3.sum(rows, d => d.area), lots:d3.sum(rows, d => d.lots)};
    }
    // В сводке области есть лишь две группы. Масштаб кольца задаёт общая площадь.
    const {lots_ha:area, occupied_ha, free_ha} = dash.data('kpi').data[0];
    const rows = [{status:'Занят',area:occupied_ha}, {status:'Доступно',area:free_ha,color:C.green}];
    return {rows,area};
  }

  dash.draw('h_ring', el => {
    const region = SZ.region(), {rows,area,lots} = landBreakdown(region);
    const w = el.clientWidth, vertical = w <= 490;
    const compact = !vertical && window.innerHeight < 760;
    const h = vertical ? (region ? 302 : 386) : compact ? 210 : 240;
    const radius = vertical ? 86 : Math.min(compact ? 92 : 106, w * .18);
    const offset = vertical ? h / 2 - (region ? 23 : 33) : Math.min(w / 2 - 116, 204);
    const step = vertical ? w / 3 : h / 3;
    const ring = d3.select(el).style('height',h + 'px');
    ring.selectAll('*').remove();
    const svg = ring.append('svg').attr('viewBox',[-w/2,-h/2,w,h].join(' ')).attr('aria-hidden','true')
      .append('g').attr('transform',vertical ? 'matrix(0 1 1 0 0 0)' : null);
    const center = ring.append('div').attr('class','sz-ring-c');
    center.append('span').text(region || 'Вся республика');
    center.append('strong').text(landArea.format(area) + ' га');
    if (lots != null) center.append('span').text(landLots(lots));
    if (dash.params().ztype) center.append('span').text('Все типы зон');

    // Порядок и точки выносок раздвигают узкие сектора, сохраняя реальные площади.
    const order = ['Занят','На аукционе','Аннулирован','Продан','Свободен','В аренде'];
    if (!region) rows.sort((a,b) => order.indexOf(a.status) - order.indexOf(b.status));
    const start = region ? Math.PI : -125 * Math.PI / 180;
    const covered = area ? Math.min(1, d3.sum(rows, d => d.area) / area) : 0;
    const pieces = d3.pie().sort(null).value(d => d.area).startAngle(start).endAngle(start + 2*Math.PI*covered)(rows);
    const arc = d3.arc().innerRadius(radius * .77).outerRadius(radius).cornerRadius(2);
    const wheel = svg.append('g').attr('class','sz-ring-wheel');
    const guides = svg.append('g').attr('fill','none').attr('stroke-width',1.5);
    const layout = {
      'Занят':[-1,-1,.31], 'В аренде':[-1,0,.5], 'Свободен':[-1,1,.78],
      'На аукционе':[1,-1,.23], 'Аннулирован':[1,0,.5], 'Продан':[1,1,.72]
    };
    const local = {'Занят':[-1,0,.5], 'Доступно':[1,0,.5]};
    for (const p of pieces) {
      const d = p.data, color = d.color || STC[d.status];
      const [side, line, point] = (region ? local : layout)[d.status];
      const a = region && p.endAngle-p.startAngle > Math.PI
        ? (side < 0 ? 1.5 : 2.5) * Math.PI : p.startAngle + (p.endAngle - p.startAngle) * point;
      const x = side * offset, y = line * step;
      if (d.area > 0) {
        // На малых секторах отступ уменьшается пропорционально длине дуги.
        const gap = d.area === area ? 0 : Math.min(.012,(p.endAngle-p.startAngle)*.08);
        wheel.append('path').attr('data-status',d.status).attr('fill',color)
          .attr('d',arc({...p,startAngle:p.startAngle+gap/2,endAngle:p.endAngle-gap/2}));
        const x0 = radius*Math.sin(a), y0 = -radius*Math.cos(a);
        const end = x - side*(vertical ? (region ? 26 : 36) : 10), bend = side*(radius + 13);
        const g = guides.append('g').attr('data-status',d.status);
        g.append('path').attr('stroke',color).attr('d',
          'M' + x0 + ',' + y0 + ' C' + bend + ',' + y0 + ' ' + bend + ',' + y + ' ' + end + ',' + y);
        g.append('circle').attr('cx',x0).attr('cy',y0).attr('r',3.5).attr('stroke',color).attr('stroke-width',2).attr('fill',SZ_PANEL());
        g.append('circle').attr('cx',end).attr('cy',y).attr('r',3.5).attr('fill',color);
      }
      const note = ring.append('div').attr('class','sz-land-note').attr('data-status',d.status)
        .style('top',h/2 + (vertical ? x : y) + 'px');
      if (vertical) note.style('left',w/2 + y + 'px');
      else note.style(side < 0 ? 'right' : 'left',w/2 + offset + 'px').style('text-align',side < 0 ? 'right' : 'left');
      note.append('b').text(landLabels[d.status] || d.status);
      note.append('strong').text(landArea.format(d.area) + ' га');
      if (d.lots != null) note.append('span').text(landLots(d.lots));
    }
    const parts = ring.selectAll('[data-status]');
    const highlight = status => parts.classed('muted',function(){return status && this.dataset.status !== status;});
    parts.on('pointerenter',ev => highlight(ev.currentTarget.dataset.status)).on('pointerleave',() => highlight(null));
  });

  // Региональная сводка даёт занятую площадь напрямую. У зон есть только процент
  // занятости. Не считаем весь остаток за вычетом доступной земли занятым.
  dash.calc('land_reserve', {
    inputs:['regions','zones','zone_context'],
    fn: (regions,zones,context) => {
      const {region,ztype} = dash.params();
      const summarize = (name,items) => ({
        name, sites:zoneTotal(items,'sites'), total:zoneTotal(items,'lots_ha'),
        area:zoneTotal(items,'free_ha'), occupied:zoneTotal(items,'occupied_ha')
      });
      const withArea = z => ({...z, occupied_ha: !+z.lots_ha ? 0 :
        z.occupancy_pct === '' ? '' : +z.lots_ha * +z.occupancy_pct / 100});
      if (region) return context.visible.map(z => summarize(z.zone,[withArea(z)]));
      if (!ztype) return regions.map(r => summarize(r.region,[r]));
      const groups = d3.group(zones.filter(z => z.type === ztype),z => z.region);
      return Array.from(groups,([name,items]) => summarize(name,items.map(withArea)));
    }
  });

  function mountStatusBand(root) {
    // Шесть статусов есть только в национальной выгрузке по участкам.
    const {rows,area,lots}=landBreakdown('');
    const order=['Свободен','На аукционе','Занят','Продан','В аренде','Аннулирован'];
    rows.sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status));
    const areaLabel=d=>landArea.format(d.area)+' га';
    const statusLabel=d=>landLabels[d.status] || d.status;
    const values=root.select('.sz-status-values');
    const total=values.append('div').attr('class','sz-status-item').attr('title',landLots(lots));
    total.append('span').text('Вся республика');
    total.append('strong').text(landArea.format(area)+' га');
    const items=values.selectAll('[data-status]').data(rows).join('div').attr('class','sz-status-item');
    items.append('span').text(statusLabel);
    items.append('strong').text(areaLabel);
    const bands=root.select('.sz-status-band').selectAll('i').data(rows).join('i').style('flex-grow',d=>d.area);
    const focus=status=>root.selectAll('[data-status]').classed('muted',d=>!!status && status!==d.status);
    for (const group of [items,bands]) {
      group.attr('data-status',d=>d.status).style('--status-color',d=>STC[d.status])
        .attr('title',d=>[statusLabel(d),landLots(d.lots),areaLabel(d),SZ.fmt(100*d.area/area,1)+'%'].join(' · '))
        .on('pointerenter',(e,d)=>focus(d.status)).on('pointerleave pointercancel',()=>focus(null));
    }
  }

  // Категории земли по регионам. Источник: карта приложения sgm.uzspace.uz, панель региона
  // (Band / Bo'sh / Auksionda / Bekor qilingan), срез окт-2026. Здесь хранится аукцион и
  // аннулировано; свободно = доступно (free_ha) − на аукционе. Продано и в аренде
  // по регионам приложение не делит: они входят в «Занято».
  const REGION_STATUS = {
    'Каракалпакстан':{auction:36,void:0}, 'Андижанская':{auction:3.7,void:0},
    'Бухарская':{auction:206,void:0}, 'Джизакская':{auction:0,void:0},
    'Кашкадарьинская':{auction:0,void:0}, 'Навоийская':{auction:0,void:1},
    'Наманганская':{auction:0,void:2}, 'Самаркандская':{auction:43,void:0},
    'Сырдарьинская':{auction:42,void:23}, 'Сурхандарьинская':{auction:0,void:0.4},
    'Ташкентская':{auction:50,void:0}, 'Ферганская':{auction:2.3,void:0},
    'Хорезмская':{auction:11,void:0}, 'г. Ташкент':{auction:81,void:0}
  };
  function mountReserve(el) {
    const box = d3.select(el), list = box.select('.sz-reserve-list');
    const back = el.querySelector('.sz-reg-return'), title = el.querySelector('h2');
    const statusBand=box.select('.sz-land-status');
    mountStatusBand(statusBand);
    const buttons = box.selectAll('[data-metric]');
    const area = v => v == null ? '—' : SZ.fmt(v, !Number.isInteger(v));
    let metric = 'area', ascending = false, previousRegion;
    buttons.on('click',ev => {
      const next = ev.currentTarget.dataset.metric;
      ascending = next === metric && !ascending;
      metric = next;
      render();
    });
    back.onclick = () => {
      const region = SZ.region();
      dash.setParams({region:''},el);
      list.selectAll('button').filter(d => d.name === region).node()?.focus({preventScroll:true});
    };
    function openRegion(ev,d) {
      dash.setParams({region:d.name},el);
      back.focus({preventScroll:true});
    }
    function render() {
      const {region,ztype} = dash.params(), estimate = !!(region || ztype);
      const rows = dash.data('land_reserve').data;
      const relative = metric === 'share';
      statusBand.property('hidden',estimate);
      const unit=relative ? '%' : 'га';
      const withStatus = !estimate && rows.every(r => REGION_STATUS[r.name]);
      box.attr('data-st',withStatus ? 'on' : 'off');
      box.select('.sz-reserve-labels .sz-st-free').text('Свободно, '+unit);
      box.select('.sz-reserve-labels .sz-st-auc').text('На аукционе, '+unit);
      box.select('.sz-reserve-labels .sz-st-void').text('Аннулировано, '+unit);
      box.select('.sz-reserve-labels .sz-occupied').text('Занято, '+unit);
      box.select('.sz-reserve-labels .sz-space').attr('data-metric',metric).text('Доступно, '+unit);
      const name = region && region.endsWith('ая') ? region + ' область' : region;
      title.textContent = region ? 'Земля · ' + name : 'Земля по регионам';
      el.querySelector('.sz-explain-btn').setAttribute('aria-label','Как считаем площади и доли земли');
      back.hidden = !region;
      const order = ascending ? 'по возрастанию' : 'по убыванию';
      box.attr('data-mode',metric).attr('data-order',ascending ? 'ascending' : 'descending');
      buttons.each(function() {
        const active = this.dataset.metric === metric;
        const action = active && !ascending ? 'Сортировать по возрастанию' : 'Сортировать по убыванию';
        this.classList.toggle('on',active);
        this.setAttribute('aria-pressed',String(active));
        this.setAttribute('aria-label',this.textContent.trim() + (active ? ', ' + order : '') + '. ' + action);
        this.title = action;
      });
      box.select('.sz-reserve-labels .sz-place').text(region ? 'Зона' : 'Регион');
      box.selectAll('.sz-reg-tools,.sz-reserve-labels').property('hidden',!rows.length);
      box.select('.sz-reg-empty').property('hidden',!!rows.length);
      list.attr('aria-label',title.textContent + (relative ? ' по доле доступной земли' : ' по доступной площади') + ', ' + order);
      if (previousRegion !== region) list.selectAll('.sz-reserve-row').remove();
      previousRegion = region;

      const sorted = rows.map(r => ({...r,share:share(r.area,r.total)}))
        .sort((a,b) => (b[metric] ?? -1) - (a[metric] ?? -1) || b.total-a.total);
      const max = d3.max(sorted,d => d.total) || 1;
      title.dataset.scope = (estimate ? '≈ означает расчёт по доле занятой земли в зоне.' :
        'Шесть статусов указаны по республике. По регионам — свободно, на аукционе, занято и аннулировано (карта приложения, окт-2026); проданные и сданные в аренду участки входят в занятую площадь.') +
        ' Доступно — свободно и на аукционе.' + (rows.length ? ' Полная полоса — ' + (relative ? '100%' : area(max) + ' га') + '.' : '');
      const percent=ratio=>ratio==null ? '—' : SZ.fmt(100*ratio,1)+'%';
      sorted.forEach((d,i) => {
        d.rank = d[metric] == null ? '—' : i && sorted[i-1][metric] === d[metric] ? sorted[i-1].rank : i+1;
        d.pct = percent(d.share);
        d.usedPct = percent(share(d.occupied,d.total));
        d.used = estimate && d.occupied > 0 ? '≈' + area(Math.round(d.occupied*10)/10) : area(d.occupied);
        const st = withStatus ? REGION_STATUS[d.name] : null;
        d.st = st ? {free:Math.max(0,Math.round((d.area - st.auction)*10)/10), auction:st.auction, occupied:d.occupied, void:st.void} : null;
      });
      // Места в рейтинге сохраняются при развороте, пропуски остаются в конце.
      const ordered = ascending
        ? sorted.filter(d => d[metric] != null).reverse().concat(sorted.filter(d => d[metric] == null))
        : sorted;
      const lines = list.selectAll('.sz-reserve-row').data(ordered,d => d.name).join(enter => {
        const row = enter.append(region ? 'div' : 'button').attr('class','sz-reserve-grid sz-reserve-row');
        if (!region) row.attr('type','button').on('click',openRegion);
        row.append('span').attr('class','sz-rank');
        row.append('span').attr('class','sz-place');
        const summary = row.append('span').attr('class','sz-summary');
        summary.append('span').attr('class','sz-sites');
        summary.append('span').attr('class','sz-total');
        summary.append('span').attr('class','sz-occupied');
        summary.append('span').attr('class','sz-st sz-st-free');
        summary.append('span').attr('class','sz-st sz-st-auc');
        summary.append('span').attr('class','sz-st sz-st-void');
        row.append('span').attr('class','sz-bar').attr('aria-hidden','true').append('i');
        row.append('span').attr('class','sz-space');
        return row;
      });
      lines.attr('aria-label',d => d.name + ', площадок ' + d.sites + ', всего ' + area(d.total) +
        ' га, занято ' + d.used + ' га, доступно ' + area(d.area) + ' га, доля ' + d.pct + (region ? '' : '. Показать зоны'));
      lines.select('.sz-rank').text(d => d.rank);
      lines.select('.sz-place').text(d => d.name);
      lines.select('.sz-sites').text(d => d.sites);
      lines.select('.sz-total').text(d => area(d.total));
      lines.select('.sz-occupied').text(d => relative ? d.usedPct : d.used);
      lines.select('.sz-space').text(d => relative ? d.pct : area(d.area));
      const stText = key => d => !d.st ? '' : relative ? percent(share(d.st[key],d.total)) : area(d.st[key]);
      lines.select('.sz-st-free').text(stText('free'));
      lines.select('.sz-st-auc').text(stText('auction'));
      lines.select('.sz-st-void').text(stText('void'));
      if (withStatus) lines.attr('aria-label',d => d.name + ', площадок ' + d.sites + ', всего ' + area(d.total) +
        ' га: свободно ' + area(d.st.free) + ', на аукционе ' + area(d.st.auction) + ', занято ' + d.used +
        ', аннулировано ' + area(d.st.void) + ' га. Показать зоны');
      const segments = [['free','Свободно',STC['Свободен']],['auction','На аукционе',STC['На аукционе']],
        ['occupied','Занято (вкл. продано и аренду)',STC['Занят']],['void','Аннулировано',STC['Аннулирован']]];
      lines.select('.sz-bar i').classed('st',d => !!d.st).each(function(d) {
        const parts = d3.select(this).selectAll('b').data(d.st && d.total ? segments : []).join('b');
        parts.style('background',s => s[2]).style('width',s => 100*d.st[s[0]]/d.total + '%');
        d3.select(this.parentNode).attr('title',d.st ? segments.map(s => s[1] + ': ' + area(d.st[s[0]]) + ' га').join(' · ') : null);
      });
      lines.selectAll('.sz-occupied,.sz-space').each(function() {
        const missing=this.textContent==='—';
        this.classList.toggle('missing',missing);
        this.title=missing ? 'Недостаточно данных для расчёта' : '';
      });
      lines.select('.sz-bar i').style('width',d => (relative ? (d.total ? 100 : 0) : 100*d.total/max) + '%')
        .style('--free',d => 100*(d.share || 0) + '%')
        .style('--occupied',d => 100*(share(d.occupied,d.total) || 0) + '%');
    }
    return render;
  }
  dash.draw('region_land', {mount:mountReserve, update:(el,render) => render()});


  // Сводки доступны по всем зонам, а пообъектные строки — только в двух выборках.
  const ZT = {'СЭЗ':'SEZ', 'МПЗ':'SIZ', 'Малые промзоны':'KSZ', 'Другие':'OTHER'};
  dash.calc('land_view', {
    inputs:['land_zones'],
    fn: source => {
      const {region,ztype} = dash.params();
      return source.filter(z => (!region || z.region === region) && (!ztype || z.category === ZT[ztype]));
    }
  });
  dash.calc('land_scope', {
    inputs:['land_view'],
    fn: zones => {
      const {region,landZone} = dash.params();
      return region && landZone ? zones.filter(z => z.zone === landZone) : zones;
    }
  });

  function mountLandComparison(el) {
    const box = d3.select(el), title = el.querySelector('h2');
    const back = el.querySelector('.sz-reg-return'), picker = el.querySelector('#sz-land-zone');
    const body = el.querySelector('.sz-diff-body'), ranking = box.select('.sz-diff-ranking');
    const labels = box.select('.sz-diff-labels'), list = box.select('.sz-diff-list');
    const empty = box.select('.sz-reg-empty'), sample = box.select('.sz-diff-sample');
    const views = box.selectAll('[data-view]'), bins = box.select('.sz-diff-bins');
    const types = {sites:'Площадки',lots:'Участки',object:'Объект'};
    const numbers = new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
    const sign = n => n > 0 ? '+' : n < 0 ? '−' : '';
    const area = n => n == null ? '—' : numbers.format(n);
    const signed = n => n == null ? '—' : sign(n) + area(Math.abs(n));
    const hint = 'Площадка — территория внутри зоны. Участок — отдельная часть площадки. Их площади не складываем.';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let view = 'rank', by = 'sites', asc = false, lastScope, lastView, resize, fade;
    function go(params) {
      dash.setParams(params,el);
      const target = back.hidden ? el.querySelector('[data-view].on:not([hidden])') : back;
      (target?.offsetWidth ? target : el.querySelector('.sz-explain-btn')).focus({preventScroll:true});
    }
    back.onclick = () => go(dash.params().landZone ? {landZone:''} : {region:''});
    picker.onchange = () => dash.setParams({landZone:picker.value},el);
    views.on('click',e => { view = e.currentTarget.dataset.view; render(); });
    labels.on('click', e => {
      const button = e.target.closest('button[data-key]');
      if (!button) return;
      const group = button.parentElement.dataset.series;
      asc = (group === 'object' || group === by) && !asc;
      if (group !== 'object') by = group;
      render();
    });

    function comparison(count,cad,dir) {
      const gap = count ? landDelta(dir,cad) : null;
      return {count,cad:count ? cad : null,dir:count ? dir : null,gap};
    }
    function summary(name,zones) {
      const sum = field => d3.sum(zones,z => +z[field]);
      return {name,sites:comparison(sum('sites'),sum('doc_ha'),sum('poly_ha')),
        lots:comparison(sum('lots'),sum('lots_cad_ha'),sum('lots_dir_ha'))};
    }
    function details(zone) {
      const sites = dash.data('land_sites_top').data, lots = dash.data('land_lots_top').data;
      const a = sites.filter(r => r.zone === zone.zone && r.region === zone.region);
      const b = lots.filter(r => r.zone === zone.zone);
      sample.text('В выборке по республике ' + sites.length + ' площадок и ' + lots.length + ' участков с наибольшими расхождениями.');
      empty.text('Объекты этой зоны не вошли в выборку крупнейших расхождений по республике.');
      return [
        ...a.map(r => ({name:'Площадка №' + r.site_id, object:comparison(1,+r.doc_ha,+r.poly_ha)})),
        ...b.map(r => ({name:r.org || 'Участок №' + r.lot_id, sub:'Участок №' + r.lot_id + ' · площадка №' + r.site_id,
          object:comparison(1,+r.cad_ha,+r.dir_ha)}))
      ];
    }
    function distribution() {
      const data = dash.data('land_hist').data;
      title.textContent = 'Распределение расхождений';
      title.dataset.scope = hint + ' Диапазоны доступны только по республике.';
      title.dataset.measure = 'Доля объектов в диапазоне';
      title.dataset.formula = 'Число в диапазоне ÷ общее число этого вида × 100%';
      if (bins.node().childElementCount) return;
      for (const type of ['sites','lots']) {
        const name = types[type], items = data.filter(r => r.level.startsWith(name));
        const total = d3.sum(items,r => +r.count);
        const group = bins.append('div');
        group.append('h3').text(name + ' · ' + SZ.fmt(total));
        group.append('div').attr('class','sz-bin-grid sz-bin-head').selectAll('span')
          .data([type === 'sites' ? 'Разница, %' : 'Разница, га','',type === 'sites' ? 'Площадок' : 'Участков','Доля, %'])
          .join('span').text(t => t);
        const rows = group.selectAll('.sz-bin-row').data(items).join('div').attr('class','sz-bin-grid sz-bin-row');
        rows.append('span').text(r => r.bin);
        rows.append('span').append('i').attr('class','sz-bin-track').append('i').style('transform',r => 'scaleX('+ r.count/total +')');
        rows.append('span').text(r => SZ.fmt(+r.count));
        rows.append('span').text(r => SZ.fmt(100*r.count/total,1) + '%');
      }
    }
    const fields = [['cad','Кадастр'],['dir','Дирекция'],['gap','Разница']];
    function buildColumns(groups) {
      labels.selectAll('.dg-block').remove();
      for (const k of groups) {
        const head = labels.append('span').attr('class','dg-block').attr('data-series',k);
        if (k !== 'object') head.append('span').attr('class','dg-caption').text(types[k]);
        for (const [field,label] of fields) {
          const cell = head.append(field==='gap' ? 'button' : 'span').attr('class','dg-'+field);
          if (field==='gap') cell.attr('type','button').attr('data-key',field);
          cell.text(label+', га');
        }
      }
    }
    function buildRows(enter,groups,detail) {
      const rows = enter.append(detail ? 'div' : 'button').attr('class','sz-diff-grid sz-diff-row');
      if (!detail) rows.attr('type','button').on('click',(e,r) => go(dash.params().region ? {landZone:r.name} : {region:r.name}));
      rows.append('span').attr('class','dg-rank');
      rows.append('span').attr('class','dg-name');
      for (const k of groups) {
        const block = rows.append('span').attr('class','dg-block').attr('data-series',k).attr('data-label',types[k]);
        for (const [key,label] of fields) block.append('span').attr('class','dg-'+key).attr('data-column',label);
      }
      return rows;
    }
    function rank(rows,scope) {
      const detail = scope === 'detail', groups = detail ? ['object'] : ['sites','lots'];
      const active = detail ? 'object' : by;
      if (!lastScope || detail !== (lastScope === 'detail')) {
        list.selectAll('*').remove();
        buildColumns(groups);
      }
      labels.select('.dg-name').text(detail ? 'Объект' : scope === 'zones' ? 'Зона' : 'Регион');
      labels.selectAll('button').each(function() {
        const group = this.parentElement.dataset.series, selected = group === active;
        this.classList.toggle('on',selected);
        this.setAttribute('aria-pressed',String(selected));
        this.title = selected && !asc ? 'Сначала меньшие расхождения' : 'Сначала большие расхождения';
        this.setAttribute('aria-label',types[group] + ', разница в гектарах' +
          (selected ? (asc ? ', по возрастанию' : ', по убыванию') : '') + '. ' + this.title);
      });
      const magnitude = r => r[active].gap == null ? -1 : Math.abs(r[active].gap);
      rows.sort((a,b) => magnitude(b)-magnitude(a) || a.name.localeCompare(b.name,'ru'));
      rows.forEach((r,i) => {
        r.rank = r[active].gap == null ? '—' : i && magnitude(r) === magnitude(rows[i-1]) ? rows[i-1].rank : i+1;
      });
      const ordered = asc ? rows.filter(r => r.rank!=='—').reverse().concat(rows.filter(r => r.rank==='—')) : rows;
      list.attr('aria-label',title.textContent + (asc ? ', по возрастанию' : ', по убыванию'));
      const lines = list.selectAll('.sz-diff-row').data(ordered).join(enter => buildRows(enter,groups,detail));
      lines.attr('aria-label',r => [r.name,r.sub,...groups.map(k => {
        const x = r[k];
        return x.count ? [types[k],detail ? '' : x.count,'Кадастр ' + area(x.cad) + ' га','Дирекция ' + area(x.dir) + ' га',
          'Разница ' + signed(x.gap) + ' га'].filter(Boolean).join(', ') : types[k] + ', нет данных';
      }),detail ? '' : scope === 'zones' ? 'Открыть зону' : 'Открыть регион'].filter(Boolean).join(', '));
      lines.select('.dg-rank').text(r => r.rank);
      lines.select('.dg-name').text(r => r.name).filter(r => !!r.sub).append('small').text(r => r.sub);
      for (const k of groups) {
        const blocks = lines.select('[data-series="'+k+'"]').attr('data-sign',r => r[k].gap>0 ? 'plus' : r[k].gap<0 ? 'minus' : null);
        blocks.attr('title',r => detail ? null : types[k]+' · '+SZ.fmt(r[k].count));
        blocks.select('.dg-cad').text(r => area(r[k].cad));
        blocks.select('.dg-dir').text(r => area(r[k].dir));
        blocks.select('.dg-gap').classed('on',k===active).text(r => signed(r[k].gap));
      }
    }
    function render() {
      const {region,ztype,landZone} = dash.params(), zones = dash.data('land_view').data;
      const district = region && region.endsWith('ая') ? region + ' область' : region;
      const zone = region && zones.find(z => z.zone === landZone);
      const scope = zone ? 'detail' : region ? 'zones' : 'regions';
      const country = !region && !ztype;
      if (!country) view = 'rank';
      const state = [region,ztype,landZone,view,by,asc].join('|');
      if (state === lastView?.state) return;
      const moving = lastView && !reduced.matches && el.closest('.sz-pane.on') && body.animate;
      const swap = moving && country && lastView.country && lastView.view !== view;
      const from = swap && body.getBoundingClientRect().height;
      resize?.cancel();
      fade?.cancel();
      box.attr('data-order',asc ? 'ascending' : 'descending').classed('is-detail',!!zone);
      back.hidden = !region;
      back.querySelector('span').textContent = zone ? 'К зонам' : 'Все регионы';
      box.select('.sz-diff-filter').property('hidden',!region || !zones.length);
      if (lastView?.region !== region || lastView?.ztype !== ztype) {
        picker.replaceChildren();
        if (region && zones.length) {
          picker.append(new Option('Все зоны',''),...zones.map(z => z.zone)
            .sort((a,b) => a.localeCompare(b,'ru')).map(name => new Option(name,name)));
        }
      }
      picker.value = zone ? zone.zone : '';
      box.select('.sz-diff-views').property('hidden',!country);
      box.select('.sz-reg-tools').property('hidden',!country && (!region || !zones.length));
      views.classed('on',function(){return this.dataset.view===view;})
        .attr('aria-pressed',function(){return String(this.dataset.view===view);});
      bins.property('hidden',view !== 'bins');
      el.querySelector('.sz-explain-btn').setAttribute('aria-label','Как считаем расхождения');
      if (view === 'bins') {
        ranking.property('hidden',true);
        empty.property('hidden',true);
        distribution();
      } else {
        title.textContent = !region ? 'Расхождения по регионам' :
          zone ? 'Крупнейшие расхождения · ' + district : 'Расхождения по зонам · ' + district;
        title.dataset.scope = hint + ' Сортировка по величине разницы без учёта знака.';
        title.dataset.measure = 'Разница в гектарах';
        title.dataset.formula = 'Площадь дирекции − площадь кадастра';
        empty.text('Для выбранных фильтров нет данных о площадях.');
        const rows = zone ? details(zone) : region ? zones.map(z => summary(z.zone,[z]))
          : Array.from(d3.group(zones,z => z.region),([name,items]) => summary(name,items));
        sample.property('hidden',!zone || !rows.length);
        empty.property('hidden',!!rows.length);
        ranking.property('hidden',!rows.length);
        rank(rows,scope);
      }
      if (moving) {
        if (swap) resize = body.animate({height:[from+'px',body.offsetHeight+'px']},
          {duration:360,easing:'cubic-bezier(.33,0,.18,1)'});
        const sameGrid = scope === lastScope && lastView.view === view;
        const target = sameGrid ? list.node() : body;
        fade = target.animate({opacity:[sameGrid ? .78 : .38,1]},{duration:260,easing:'ease-out'});
      }
      lastScope = scope;
      lastView = {state,region,ztype,country,view};
    }
    return render;
  }
  dash.draw('land_comparison',{mount:mountLandComparison,update:(el,render) => render()});

  dash.draw('util_rows',{mount(el) {
    const icons=utilityIcons;
    const fields = [
      ['provided','Подведено','Есть'],['partial','Частично'],['not_provided','Нет'],
      ['not_required','Не требуется','Не нужно'],['unknown','Нет данных'],['total','Нет или частично']
    ];
    const statuses = fields.slice(0,-1);
    const data = dash.data('utilities').data.filter(r => Object.hasOwn(icons,r.utility)).map(r => {
      const values = Object.fromEntries(statuses.map(([k]) => [k,+r[k]]));
      return {name:r.utility,...values,total:values.partial+values.not_provided,
        count:d3.sum(statuses,([k]) => values[k])};
    });
    if (!data.length) { el.textContent = 'Нет сведений об инженерных сетях.'; return; }
    const head = d3.select(el).select('.sz-util-head'), list = d3.select(el).select('.sz-util-list');
    const className = key => key === 'total' ? 'u-total' : 'u-status u-'+key;
    const all = SZ.fmt(data[0].count)+' площадок';
    head.append('span').attr('class','u-name').attr('data-count',all).text('Сеть');
    head.append('span').attr('class','u-track').text(all);
    let metric='total', asc=false;
    const buttons = head.selectAll('button').data(fields).join('button').attr('type','button')
      .attr('class',([k]) => className(k)).attr('data-key',([k]) => k)
      .on('click',(e,[key]) => {asc=metric===key && !asc;metric=key;render();});
    buttons.each(function([key,label,short]) {
      if (!short) this.textContent=label;
      else {
        d3.select(this).append('span').attr('class','u-long').text(label);
        d3.select(this).append('span').attr('class','u-short').text(short);
      }
    });
    const top = d3.greatest(data,r => r.total);
    const title = el.closest('#utilities').querySelector('h2');
    title.dataset.formula = top.name+' · '+top.not_provided+' + '+top.partial+' = '+top.total;
    const tip = SZ.tip(el);
    function render() {
      tip.hide();
      buttons.each(function([key,label]) {
        const active=key===metric;
        this.classList.toggle('on',active);
        this.dataset.order=active && asc ? 'asc' : 'desc';
        this.setAttribute('aria-pressed',String(active));
        this.title=active && !asc ? 'По возрастанию' : 'По убыванию';
        this.setAttribute('aria-label',label+(active ? (asc ? ', по возрастанию' : ', по убыванию') : '')+'. '+this.title);
      });
      const ordered = data.slice().sort((a,b) => (asc ? 1 : -1)*(a[metric]-b[metric]) || a.name.localeCompare(b.name,'ru'));
      const rows = list.selectAll('.sz-util-row').data(ordered).join(enter => {
        const row = enter.append('div').attr('class','sz-util-grid sz-util-row').attr('role','listitem');
        const name = row.append('span').attr('class','u-name');
        name.append('svg').attr('viewBox','0 0 24 24').attr('aria-hidden','true').append('path');
        name.append('span');
        const bar = row.append('span').attr('class','u-track').attr('aria-hidden','true')
          .on('mousemove',(e,r) => tip.show(e,[r.name,...statuses.map(([k,text]) =>
            text+' · '+r[k]+' ('+SZ.fmt(r[k]*100/r.count,1)+'%)')])).on('mouseleave',tip.hide);
        for (const [k] of statuses) bar.append('i').attr('class','u-'+k);
        for (const [k] of fields) row.append('span').attr('class',className(k));
        return row;
      });
      rows.attr('aria-label',r => [r.name,...fields.map(([k,label]) => label+' '+r[k])].join(', '));
      rows.select('.u-name path').attr('d',r => icons[r.name]);
      rows.select('.u-name span').text(r => r.name);
      const tracks = rows.select('.u-track');
      for (const [key] of statuses) tracks.select('i.u-'+key).style('flex-grow',r => r[key]);
      for (const [key] of fields) rows.select('span.u-'+key).classed('on',key===metric).text(r => SZ.fmt(r[key]));
    }
    render();
  }});

})();
