/* Налоги и льготы на 1 га занятой земли, по регионам и по отраслям: уплаченные налоги и налоговые льготы резидентов
   (одно налоговое окно), занятая земля — заявленная площадь участков. */
(function () {
  const D = window.__SZ_DATA__, csv = d3.dsvFormat(';');
  const regions = csv.parse(D.regions), industries = csv.parse(D.industries);
  const short = {"Промышленность строительных материалов":"Стройматериалы","Пищевая промышленность":"Продукты питания","Текстильная промышленность":"Текстиль","Электротехническая отрасль":"Электротехника","Химическая промышленность":"Химия","Фармацевтическая отрасль":"Фармацевтика","Центры логистики":"Логистика","Горно-металлургическая промышленность":"Добыча и металлургия","Машиностроительная промышленность":"Машиностроение","Кожевенно-обувная промышленность":"Кожа и обувь","Мебельная и бумажная промышленность":"Мебель и бумага","Упаковочная промышленность":"Упаковка","Производство мототехники":"Мототехника","Масложировая промышленность":"Масла и жиры","Прочая готовая промышленность":"Прочая продукция","Строительная сфера":"Строительство","Деревообрабатывающая и полиграфическая":"Деревообработка","Не указана":"Отрасль не указана"};
  const per = (bn, ha) => ha > 0 ? bn * 1000 / ha : null;   // млрд сум / га → млн сум / га
  const row = (name, area, tax, relief, extra) => ({name, area, tax, relief, inc: per(tax, area), out: per(relief, area), net: per(tax - relief, area), ...extra});
  const totalArea = d3.sum(regions, r => +r.occupied_ha), totalTax = d3.sum(regions, r => +r.tax_paid_bn), totalRelief = d3.sum(regions, r => +r.relief_bn);
  const views = {
    region: {first: 'Регион', rows: regions.map(r => row(r.region, +r.occupied_ha, +r.tax_paid_bn, +r.relief_bn))},
    sector: {first: 'Отрасль', rows: industries.map(r => row(short[r.industry] || r.industry, +r.area_ha, +r.tax_paid_bn, +r.relief_bn, {last: r.industry === 'Не указана'}))}
  };
  const card = document.querySelector('#state-ha'), table = card.querySelector('.sh-table');
  const nf = (v, d=1) => v == null ? '—' : v.toLocaleString('ru-RU', {minimumFractionDigits: d, maximumFractionDigits: d});
  const signed = v => v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v));
  const nat = row('Республика', totalArea, totalTax, totalRelief);
  const tiles = card.querySelectorAll('.sh-tile');
  tiles[0].querySelector('strong').textContent = nf(nat.inc); tiles[0].querySelector('small').textContent = nf(totalTax,0)+' млрд сум налогов ÷ '+nf(totalArea,0)+' га';
  tiles[1].querySelector('strong').textContent = nf(nat.out); tiles[1].querySelector('small').textContent = nf(totalRelief,0)+' млрд сум льгот ÷ '+nf(totalArea,0)+' га';
  tiles[2].querySelector('strong').textContent = signed(nat.net); tiles[2].querySelector('small').textContent = 'налоги за вычетом льгот';
  tiles[2].classList.toggle('neg', nat.net < 0);
  let view = 'region', key = 'net', asc = false;
  function render() {
    const v = views[view];
    table.querySelector('.sh-first').textContent = v.first;
    const max = d3.max(v.rows, r => Math.max(r.inc || 0, r.out || 0)) || 1;
    const netMax = d3.max(v.rows, r => Math.abs(r.net || 0)) || 1;
    const rows = v.rows.slice().sort((a, b) => (a.last - b.last) || ((a[key] ?? -Infinity) - (b[key] ?? -Infinity)) * (asc ? 1 : -1));
    for (const btn of table.querySelectorAll('thead button')) {
      const on = btn.dataset.key === key;
      if (on) btn.parentElement.setAttribute('aria-sort', asc ? 'ascending' : 'descending'); else btn.parentElement.removeAttribute('aria-sort');
    }
    const tr = d3.select(table.tBodies[0]).selectAll('tr').data(rows).join('tr').classed('sh-last', r => !!r.last);
    tr.selectAll('*').remove();
    tr.append('th').attr('scope', 'row').text(r => r.name);
    tr.append('td').attr('class', 'sh-num').text(r => nf(r.area, 0));
    const bar = (cls, k) => tr.append('td').attr('class', 'sh-cell '+cls).each(function (r) {
      const c = d3.select(this).append('div').attr('class', 'sh-measure');
      c.append('span').attr('class', 'sh-track').append('i').style('width', (r[k] == null ? 0 : 100 * r[k] / max) + '%');
      c.append('b').text(nf(r[k]));
    });
    bar('sh-inc', 'inc'); bar('sh-out', 'out');
    tr.append('td').attr('class', r => 'sh-net-td ' + (r.net >= 0 ? 'pos' : 'neg')).each(function (r) {
      const c = d3.select(this).append('div').attr('class', 'sh-diverge');
      const t = c.append('span').attr('class', 'sh-dtrack');
      t.append('i').style('width', 50 * Math.abs(r.net || 0) / netMax + '%');
      c.append('b').text(signed(r.net));
    }).attr('title', r => 'Налоги '+nf(r.tax)+' − льготы '+nf(r.relief)+' = '+signed(r.tax - r.relief)+' млрд сум');
    const sum = k => d3.sum(v.rows, r => r[k]);
    const t = row('Итого', sum('area'), sum('tax'), sum('relief'));
    const ft = d3.select(table.tFoot).selectAll('tr').data([t]).join('tr');
    ft.selectAll('*').remove();
    ft.append('th').attr('scope', 'row').text('Итого');
    ft.append('td').text(nf(t.area, 0));
    ft.append('td').text(nf(t.inc)); ft.append('td').text(nf(t.out));
    ft.append('td').attr('class', t.net >= 0 ? 'pos' : 'neg').text(signed(t.net));
  }
  table.querySelectorAll('thead button').forEach(b => b.onclick = () => { asc = b.dataset.key === key && !asc; key = b.dataset.key; render(); });
  card.querySelectorAll('.sh-views button').forEach(b => b.onclick = () => {
    view = b.dataset.view;
    card.querySelectorAll('.sh-views button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    render();
  });
  render();
})();
