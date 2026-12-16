(function () {
  const el = (t, cls, txt) => { const e = document.createElement(t); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const E = (b) => { const d = dash.data('econ'); return d.status === 'ok' ? d.data.filter((r) => r.block === b) : null; };
  // В выгрузке по инфраструктуре и аукционам есть только сводки по республике.
  dash.draw('national_land', el => {
    const {region,ztype} = dash.params();
    el.hidden = !!(region || ztype);
  });
  const auctionNumber = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const money = n => auctionNumber.format(+n);
  const plotPlural = new Intl.PluralRules('ru-RU');
  const plotCount = n => SZ.fmt(+n)+' '+({one:'участок',few:'участка',many:'участков'}[plotPlural.select(+n)] || 'участка');
  dash.draw('auc_kpi',{mount(b) {
    const totals = E('auc_kpi');
    const keys = ['Продано','Объявлено','Средняя цена гектара'];
    b.querySelectorAll('.sz-auc-total').forEach((tile,i) => {
      const r=totals.find(x => x.label===keys[i]);
      tile.querySelector('strong').textContent=money(r.value);
      if (r.n) tile.querySelector('.sz-auc-note').textContent=plotCount(r.n)+' · '+r.note.replace(', ',' · ');
    });
  }});
  dash.draw('auc_month',{mount(b) {
    const months = E('auc_month');
    const sold = E('auc_kpi').find(r => r.label === 'Продано');
    const max = d3.max(months,r => +r.value) || 1;
    const total = d3.sum(months,r => +r.value), count = d3.sum(months,r => +r.n);
    const group = b.closest('#auc-months'), heading = group.querySelector('h2');
    const diff = +sold.value-total;
    heading.dataset.scope = ['Республика',dash.period('auction_months')].filter(Boolean).join(' · ')+'. По месяцам указано '+plotCount(count)+', в общей сводке за все торги — '+plotCount(sold.n)+'.';
    heading.dataset.measure = 'Расхождение со сводкой, млрд сум';
    heading.dataset.formula = money(sold.value)+' − '+money(total)+' = '+money(diff);
    const items = d3.select(b).selectAll('.sz-auc-month').data(months).join('div')
      .attr('class','sz-auc-month').classed('sz-auc-peak',r => +r.value===max)
      .attr('role','listitem').attr('tabindex',0).attr('data-count',r => plotCount(r.n)+(r.note ? ' · '+money(r.note)+' га' : ''))
      .attr('aria-label',r => [r.label,plotCount(r.n),r.note ? money(r.note)+' га' : null,money(r.value)+' млрд сум'].filter(Boolean).join(', '));
    const column = items.append('span').attr('class','sz-auc-col').style('--volume',r => 100*r.value/max+'%');
    column.append('i');
    column.append('b').text(r => money(r.value));
    items.append('span').text(r => r.label);
    items.append('span').attr('class','sz-auc-ha').text(r => r.note ? money(r.note)+' га' : '');
    const area = d3.sum(months,r => +r.note || 0);
    const coverage = group.querySelector('.sz-auc-coverage');
    coverage.appendChild(el('b','',count+' из '+sold.n));
    coverage.append(' участков · ');
    coverage.appendChild(el('b','',money(area)+' га'));
    coverage.append(' на ');
    coverage.appendChild(el('b','',money(total)+' млрд сум'));
  }});
  const areaOf = r => r.ha != null ? +r.ha : r.note !== '' && r.note != null ? +r.note : null;
  function auctionMeasures(rows) {
    const limits = {n:d3.max(rows,r => +r.n), value:d3.max(rows,r => +r.value)};
    return (tr,r,summary=false) => {
      for (const key of ['n','value']) {
        const cell = tr.select(key==='n' ? 'td:first-of-type' : 'td:last-of-type');
        let measure = cell.select('.ac-measure');
        if (measure.empty()) {
          measure = cell.append('div').attr('class','ac-measure ac-'+key);
          if (!summary) measure.append('span').attr('class','ac-track').attr('aria-hidden','true').append('i');
          measure.append('b');
        }
        measure.select('b').text(key==='n' ? SZ.fmt(+r.n) : SZ.fmt(+r.value,1));
        if (!summary) measure.select('i').style('--fill',(limits[key] ? 100*r[key]/limits[key] : 0)+'%');
      }
      const area = tr.select('td.ac-ha-td'), ha = areaOf(r);
      if (!area.empty()) area.text(ha == null ? '—' : SZ.fmt(ha, Number.isInteger(ha) ? 0 : 1));
    };
  }

  dash.draw('auc_site',{mount(node) {
    const sites = E('auc_site').map(r => ({...r,n:+r.n,value:+r.value,ha:+r.note}));
    const table = d3.select(node), head = table.selectAll('thead button');
    const display = auctionMeasures(sites);
    const rows = table.select('tbody').selectAll('tr').data(sites).join('tr');
    const names = rows.append('th').attr('scope','row').append('div').attr('class','ac-name');
    names.append('span');
    names.append('span');
    rows.append('td');
    rows.append('td').attr('class','ac-ha-td');
    rows.append('td');
    let key = 'value', ascending = false;
    function render() {
      const ordered = sites.slice().sort((a,b) => (ascending ? 1 : -1)*(a[key]-b[key]));
      table.attr('data-sort',key);
      head.each(function() {
        const active = this.dataset.key===key;
        if (active) this.parentElement.setAttribute('aria-sort',ascending ? 'ascending' : 'descending');
        else this.parentElement.removeAttribute('aria-sort');
        this.title = active && !ascending ? 'Сначала меньшие значения' : 'Сначала большие значения';
      });
      rows.data(ordered).each(function(r) {
        const tr = d3.select(this);
        const [name,number] = r.label.split(/\s+(?=№)/);
        tr.select('.ac-name span:first-child').text(name);
        tr.select('.ac-name span:last-child').text(number || '');
        display(tr,r);
      });
    }
    head.on('click',function() {
      ascending = key===this.dataset.key && !ascending;
      key = this.dataset.key;
      render();
    });
    render();
    const total = {n:d3.sum(sites,r=>r.n),value:d3.sum(sites,r=>r.value),ha:Math.round(10*d3.sum(sites,r=>r.ha))/10};
    const foot = table.select('tfoot tr');
    foot.select('th').text('По '+sites.length+' площадкам');
    display(foot,total,true);
    const sold = E('auc_kpi').find(r=>r.label==='Продано');
    const h = node.closest('#auc-sites').querySelector('h2');
    h.dataset.scope = 'По площадкам — '+plotCount(total.n)+', в сводке — '+plotCount(sold.n)+
      '. Полосы сравнивают значения внутри каждого столбца.';
    h.dataset.formula = money(sold.value)+' − '+money(total.value)+' = '+money(sold.value-total.value);
  }});

  dash.draw('auc_kind',{mount(node) {
    const kinds = E('auc_kind'), table = d3.select(node), display = auctionMeasures(kinds);
    const header = node.closest('#auc-kinds').querySelector('h2');
    for (const [status,label] of [['Продано','Завершены'],['Объявлено','Объявлены']]) {
      const group = table.append('tbody');
      const entries = kinds.filter(r=>r.label.endsWith(': '+status.toLowerCase()));
      entries.forEach((r,i) => {
        const kind = r.label.split(':')[0];
        const tr = group.append('tr').attr('class',kind==='Продажа' ? 'ac-sale' : 'ac-rent');
        if (!i) tr.append('th').attr('scope','rowgroup').attr('rowspan',entries.length).text(label);
        tr.append('th').attr('scope','row').text(kind);
        tr.append('td');
        tr.append('td').attr('class','ac-ha-td');
        tr.append('td');
        display(tr,r);
      });
      const sum = entries.map(r => money(r.value)).join(' + ')+' = '+money(d3.sum(entries,r=>+r.value));
      if (status==='Продано') node.closest('#eauksion').querySelector('h2').dataset.formula=sum;
      else {
        const start = E('auc_kpi').find(r => r.label===status);
        header.dataset.scope = 'У завершённых торгов указана сумма сделок, у объявленных — стартовая цена. В сводке по объявлениям '+money(start.value)+' млрд сум.';
        header.dataset.formula = sum;
      }
    }
  }});

  // Вкладки
  const tabs = document.querySelectorAll('.sz-tab'), panes = document.querySelectorAll('.sz-pane');
  const show = (id) => {
    if (![...panes].some((p) => p.id === 'p-' + id)) id = 'overview';
    tabs.forEach((t) => {
      const active = t.dataset.tab === id;
      t.classList.toggle('on', active);
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
    });
    panes.forEach((p) => p.classList.toggle('on', p.id === 'p-' + id));
    // A sticky tab bar stays visible even far down a long table. Start the new section at its first card.
    if (window.scrollY > 0) {
      const hero = document.getElementById('top');
      const top = id === 'overview' || getComputedStyle(hero).visibility === 'hidden'
        ? 0 : window.scrollY + hero.getBoundingClientRect().bottom;
      window.scrollTo({top, behavior: 'instant'});
    }
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t.dataset.tab));
    t.addEventListener('keydown', (e) => {
      const next = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1}[e.key];
      if (next === undefined) return;
      e.preventDefault();
      const tab = tabs[(next + tabs.length) % tabs.length];
      tab.focus();
      show(tab.dataset.tab);
    });
  });
  show('overview');
})();
