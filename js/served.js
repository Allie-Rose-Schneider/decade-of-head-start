(() => {
// ---------- children served by county, and by rural-urban type ----------
const HSM = window.HSM;
HSM.servedSeries = HSM.servedSeries || 'served_all';
// nine-step yellow-orange-brown ramp, light to dark
HSM.SERVED_RAMP = d3.interpolateRgbBasis(['#ffffe5', '#fff7bc', '#fee391', '#fec44f', '#fe9929', '#ec7014', '#cc4c02', '#993404', '#662506']);
HSM.SERVED = {
  served_all: { label: 'Children served, all ages', short: 'children served', share: 'share_all', interp: d3.interpolateYlGnBu },
  served_it: { label: 'Infants and toddlers served (Early Head Start)', short: 'infants and toddlers served', share: 'share_it', interp: d3.interpolatePuBu },
  served_pre: { label: 'Preschoolers served (Head Start)', short: 'preschoolers served', share: 'share_pre', interp: d3.interpolateGnBu },
  served_pregnant: { label: 'Pregnant women served (Early Head Start)', short: 'pregnant women served', share: 'share_pregnant', interp: d3.interpolateRdPu },
};

dash.draw('served-map', {
  mount(el) {
    el.replaceChildren();
    const svg = d3.select(el).append('svg').attr('viewBox', '0 0 975 610').attr('role', 'img')
      .attr('aria-label', 'Map of US counties shaded by the number of children Head Start served in 2026');
    const g = svg.append('g');
    HSM.mapZoom(el, svg.node(), (t) => g.attr('transform', t), [[0, 0], [975, 610]]);
    const legend = d3.select(el).append('svg').attr('class', 'hsm-legend').attr('viewBox', '0 0 460 46');
    const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
    return { svg, g, legend, tip, built: false };
  },
  update(el, m) {
    const geo = dash.data('geo'), cs = dash.data('county_served');
    if (geo.status !== 'ok' || cs.status !== 'ok') {
      if (geo.status === 'error' || cs.status === 'error') { el.classList.remove('dash-skeleton'); m.g.selectAll('*').remove(); m.svg.append('text').attr('x', 20).attr('y', 40).text('The map data failed to load.'); }
      return;
    }
    el.classList.remove('dash-skeleton');
    const rows = Array.isArray(cs.data) ? cs.data : cs.data.rows || [];
    if (m.rowsRef !== rows) { m.rowsRef = rows; m.idx = new Map(rows.map((r) => [r.county_fips, r])); }
    if (!m.built) {
      m.g.selectAll('path.cty').data(geo.data.filter((r) => r.fips.length === 5), (d) => d.fips).join('path')
        .attr('class', 'cty').attr('d', (d) => d.d);
      const states = geo.data.find((r) => r.fips === 'states');
      if (states) m.g.append('path').attr('class', 'states').attr('d', states.d);
      m.g.append('rect').attr('class', 'inset-box').attr('x', 840).attr('y', 462).attr('width', 130).attr('height', 70);
      m.g.append('text').attr('class', 'inset-label').attr('x', 968).attr('y', 456).attr('text-anchor', 'end').text('Puerto Rico & USVI, not to scale');
      m.built = true;
    }
    const col = HSM.servedSeries, S = HSM.SERVED[col];
    const vals = rows.map((r) => +r[col]).filter((v) => v > 0);
    const hi = Math.max(10, d3.max(vals) || 10);
    // one color ramp for every toggle, so shading reads the same way whichever group is shown
    const scale = d3.scaleSequentialLog(HSM.SERVED_RAMP).domain([1, hi]).clamp(true);
    const names = HSM.byFips ? HSM.byFips('county') : null;
    m.g.selectAll('path.cty')
      .attr('fill', (d) => { const r = m.idx.get(d.fips); const v = r ? +r[col] : 0; return v >= 1 ? scale(v) : HSM.NOSITE; })
      .on('mousemove', (e, d) => {
        const r = m.idx.get(d.fips);
        const [x, y] = d3.pointer(e, el);
        m.tip.style('display', null).style('left', Math.min(x + 12, el.clientWidth - 250) + 'px').style('top', (y + 12) + 'px');
        m.tip.selectAll('*').remove();
        const label = names && names.get(d.fips) ? names.get(d.fips).label : d.name;
        m.tip.append('b').text(label);
        if (!r) { m.tip.append('div').text('No Head Start site in this county'); return; }
        Object.entries(HSM.SERVED).forEach(([k, s]) => {
          const line = m.tip.append(k === col ? 'div' : 'span');
          line.text(`${s.label}: ${HSM.fmt.int(+r[k] || 0)}`);
        });
      })
      .on('mouseleave', () => m.tip.style('display', 'none'));
    m.g.select('path.states').raise();
    // legend
    const L = m.legend; L.selectAll('*').remove();
    const w = 300, x0 = 10, steps = 60;
    d3.range(steps).forEach((i) => {
      const v = Math.pow(hi, i / (steps - 1));
      L.append('rect').attr('x', x0 + (w * i) / steps).attr('y', 16).attr('width', w / steps + 0.5).attr('height', 10).attr('fill', scale(v));
    });
    L.append('text').attr('x', x0).attr('y', 11).text(`${S.label}, 2026 (log scale)`);
    [1, Math.round(Math.sqrt(hi)), hi].forEach((t, i) => L.append('text').attr('x', x0 + w * (Math.log(t) / Math.log(hi)))
      .attr('y', 40).attr('text-anchor', i === 0 ? 'start' : i === 2 ? 'end' : 'middle').text(HSM.fmt.int(t)));
    HSM.noSiteKey(L);
  },
});

// rural-urban breakdown: share of those served vs share of residents, for the selected group
dash.draw('ch-ruca-served', (el) => {
  const rows = HSM.rows('ruca_served');
  if (!rows) { el.replaceChildren(); el.textContent = dash.data('ruca_served').status === 'error' ? 'The rural-urban data failed to load.' : '—'; return; }
  const S = HSM.SERVED[HSM.servedSeries];
  // only the two broad groups: metro + micropolitan, and rural + small town
  const items = rows.filter((r) => r.set === 'combined').sort((a, b) => a.order - b.order);
  // dot chart: one row per group, a dot for share served and a dot for share of residents
  el.replaceChildren();
  const W = Math.max(320, el.clientWidth || 640), narrow = W < 520;
  const labW = narrow ? 128 : 200, valW = narrow ? 64 : 96, rowH = 44, top = 34;
  const H = top + items.length * rowH + 24;
  const x = d3.scaleLinear().domain([0, 1]).range([labW, W - valW - 8]);
  const cServed = '#cc4c02', cPop = '#8c8c8c';
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'hsm-dots')
    .attr('role', 'img').attr('aria-label', `Dot chart: share of ${S.short} and share of U.S. residents, by rural-urban county type`);
  // legend
  const lg = svg.append('g').attr('transform', `translate(${labW},12)`);
  [[cServed, `Share of ${S.short}`], [cPop, 'Share of U.S. residents']].forEach(([c, t], i) => {
    const g = lg.append('g').attr('transform', `translate(${i * (narrow ? 150 : 210)},0)`);
    g.append('circle').attr('r', 5).attr('cy', 0).attr('fill', c);
    g.append('text').attr('x', 10).attr('dy', '0.35em').attr('class', 'hsm-dots-legend').text(t);
  });
  // grid
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const gy = svg.append('g');
  ticks.forEach((t) => {
    gy.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', top - 6).attr('y2', H - 20).attr('class', 'hsm-dots-grid');
    gy.append('text').attr('x', x(t)).attr('y', H - 6).attr('text-anchor', 'middle').attr('class', 'hsm-dots-tick').text(HSM.fmt.pct(t));
  });
  const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
  items.forEach((r, i) => {
    const y = top + i * rowH + rowH / 2, comb = r.set === 'combined';
    const sv = +r[S.share], pv = +r.share_population;
    const g = svg.append('g').attr('class', comb ? 'hsm-dots-row is-combined' : 'hsm-dots-row');
    if (comb && i > 0 && items.some((o) => o.set !== 'combined')) g.append('line').attr('x1', 0).attr('x2', W).attr('y1', y - rowH / 2).attr('y2', y - rowH / 2).attr('class', 'hsm-dots-sep');
    g.append('rect').attr('x', 0).attr('y', y - rowH / 2).attr('width', W).attr('height', rowH).attr('fill', 'transparent');
    const lab = comb ? r.group : r.group.replace(' (large town)', '');
    g.append('text').attr('x', comb ? 0 : 14).attr('y', y).attr('dy', '0.35em').attr('class', 'hsm-dots-label').text(lab);
    g.append('line').attr('x1', x(Math.min(sv, pv))).attr('x2', x(Math.max(sv, pv))).attr('y1', y).attr('y2', y).attr('class', 'hsm-dots-link');
    g.append('circle').attr('cx', x(pv)).attr('cy', y).attr('r', comb ? 6 : 5).attr('fill', cPop);
    g.append('circle').attr('cx', x(sv)).attr('cy', y).attr('r', comb ? 6 : 5).attr('fill', cServed);
    const vt = g.append('text').attr('x', W - valW).attr('y', y).attr('dy', '0.35em').attr('class', 'hsm-dots-val');
    vt.append('tspan').attr('fill', cServed).text(HSM.fmt.pct(sv));
    vt.append('tspan').attr('class', 'hsm-dots-vs').text(' vs ');
    vt.append('tspan').attr('fill', cPop).text(HSM.fmt.pct(pv));
    g.on('mousemove', (e) => {
      const [px, py] = d3.pointer(e, el);
      tip.style('display', null).style('left', Math.min(px + 12, el.clientWidth - 250) + 'px').style('top', (py + 12) + 'px');
      tip.selectAll('*').remove();
      tip.append('b').text(r.group);
      tip.append('div').text(`${HSM.fmt.int(r[HSM.servedSeries])} ${S.short} (${HSM.fmt.pct(sv)} of the U.S. total)`);
      tip.append('div').text(`${HSM.fmt.pct(pv)} of U.S. residents; ${HSM.fmt.int(r.counties)} counties`);
    }).on('mouseleave', () => tip.style('display', 'none'));
  });
});

// national staff totals by role, summed over states
dash.calc('staff_totals', {
  inputs: ['state_staff'],
  title: 'Head Start staff by role, United States, 2026',
  description: 'PIR 2026 staff counts by role summed over all states and territories.',
  fn: (st) => {
    const rows = Array.isArray(st) ? st : (st && st.rows) || [];
    const s = (k) => d3.sum(rows, (r) => +r[k] || 0);
    return [{ staff_all: s('staff_all'), staff_teachers: s('staff_teachers'), staff_home_visitors: s('staff_home_visitors'),
      staff_family: s('staff_family'), staff_fcc: s('staff_fcc'), staff_cds: s('staff_cds'), children: s('children') }];
  },
});

// where Head Start staff are: county map, one role at a time
HSM.staffRole = HSM.staffRole || 'staff_all';
HSM.STAFF = {
  staff_all: { label: 'All Head Start staff' },
  staff_teachers: { label: 'Teachers and assistant teachers' },
  staff_home_visitors: { label: 'Home visitors' },
  staff_family: { label: 'Family services staff' },
  staff_cds: { label: 'Child development specialists' },
};
dash.draw('staff-map', {
  mount(el) {
    el.replaceChildren();
    const svg = d3.select(el).append('svg').attr('viewBox', '0 0 975 610').attr('role', 'img')
      .attr('aria-label', 'Map of US counties shaded by the number of Head Start staff in 2026');
    const g = svg.append('g');
    HSM.mapZoom(el, svg.node(), (t) => g.attr('transform', t), [[0, 0], [975, 610]]);
    const legend = d3.select(el).append('svg').attr('class', 'hsm-legend').attr('viewBox', '0 0 460 46');
    const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
    return { svg, g, legend, tip, built: false };
  },
  update(el, m) {
    const geo = dash.data('geo'), cs = dash.data('county_staff');
    if (geo.status === 'error' || cs.status === 'error') { el.classList.remove('dash-skeleton'); m.g.selectAll('*').remove(); m.g.append('text').attr('x', 20).attr('y', 40).text('The staff map data failed to load.'); return; }
    if (geo.status !== 'ok' || cs.status !== 'ok') return;
    el.classList.remove('dash-skeleton');
    const rows = HSM.rows('county_staff');
    if (m.rowsRef !== rows) { m.rowsRef = rows; m.idx = new Map(rows.map((r) => [r.county_fips, r])); }
    if (!m.built) {
      m.g.selectAll('path.cty').data(geo.data.filter((r) => r.fips.length === 5), (d) => d.fips).join('path').attr('class', 'cty').attr('d', (d) => d.d);
      const states = geo.data.find((r) => r.fips === 'states');
      if (states) m.g.append('path').attr('class', 'states').attr('d', states.d);
      m.g.append('rect').attr('class', 'inset-box').attr('x', 840).attr('y', 462).attr('width', 130).attr('height', 70);
      m.g.append('text').attr('class', 'inset-label').attr('x', 968).attr('y', 456).attr('text-anchor', 'end').text('Puerto Rico & USVI, not to scale');
      m.built = true;
    }
    const col = HSM.staffRole, S = HSM.STAFF[col];
    const hi = Math.max(10, d3.max(rows, (r) => +r[col] || 0));
    const scale = d3.scaleSequentialLog(HSM.RAMP).domain([1, hi]).clamp(true);
    const names = HSM.byFips ? HSM.byFips('county') : null;
    m.g.selectAll('path.cty')
      .attr('fill', (d) => { const r = m.idx.get(d.fips); const v = r ? +r[col] : 0; return v >= 0.5 ? scale(Math.max(1, v)) : HSM.NOSITE; })
      .on('mousemove', (e, d) => {
        const r = m.idx.get(d.fips);
        const [x, y] = d3.pointer(e, el);
        m.tip.style('display', null).style('left', Math.min(x + 12, el.clientWidth - 250) + 'px').style('top', (y + 12) + 'px');
        m.tip.selectAll('*').remove();
        m.tip.append('b').text(names && names.get(d.fips) ? names.get(d.fips).label : d.name || d.fips);
        if (!r) { m.tip.append('div').text('No Head Start site in this county'); return; }
        Object.entries(HSM.STAFF).forEach(([k, s]) => m.tip.append(k === col ? 'div' : 'span').text(`${s.label}: ${HSM.fmt.int(+r[k] || 0)}`));
        if (r.staff_per100_children) m.tip.append('span').text(`${HSM.fmt.num1(r.staff_per100_children)} staff per 100 children served`);
      })
      .on('mouseleave', () => m.tip.style('display', 'none'));
    m.g.select('path.states').raise();
    const L = m.legend; L.selectAll('*').remove();
    const w = 300, x0 = 10, steps = 60;
    d3.range(steps).forEach((i) => { const v = Math.pow(hi, i / (steps - 1)); L.append('rect').attr('x', x0 + w * i / steps).attr('y', 16).attr('width', w / steps + 0.5).attr('height', 10).attr('fill', scale(v)); });
    L.append('text').attr('x', x0).attr('y', 11).text(`${S.label}, 2026 (log scale)`);
    [1, Math.round(Math.sqrt(hi)), hi].forEach((t, i) => L.append('text').attr('x', x0 + w * (Math.log(t) / Math.log(hi))).attr('y', 40)
      .attr('text-anchor', i === 0 ? 'start' : i === 2 ? 'end' : 'middle').text(HSM.fmt.int(t)));
  },
});
document.querySelectorAll('.hsm-sr').forEach((b) => b.addEventListener('click', () => {
  HSM.staffRole = b.dataset.series;
  document.querySelectorAll('.hsm-sr').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  dash.draw('staff-map');
}));

// federal funding per funded slot, 2016-2026, nominal and 2025 dollars
dash.draw('ch-fps-trend', (el) => {
  const rows = HSM.rows('funding_trend');
  if (!rows) { el.replaceChildren(); el.textContent = dash.data('funding_trend').status === 'error' ? 'The funding data failed to load.' : '—'; return; }
  HSM.lineChart(el, rows.map((r) => ({ ...r, x: +r.pir_year })), [
    { key: 'funding_per_slot_real2025', label: 'Funding per slot, 2025 dollars', color: '#cc4c02', fmt: 'money' },
    { key: 'funding_per_slot', label: 'Funding per slot, dollars of each year', color: '#fec44f', fmt: 'money' },
  ], { yFormat: '$,.0f', tipFmt: 'money', ml: 62, aria: 'Federal funding per funded slot, 2016 to 2026' });
});

// funding per slot map, 2026: by county, or each county shaded by its state's figure
HSM.fundLevel = HSM.fundLevel || 'state';
dash.draw('fps-map', {
  mount(el) {
    el.replaceChildren();
    const svg = d3.select(el).append('svg').attr('viewBox', '0 0 975 610').attr('role', 'img')
      .attr('aria-label', 'Map of federal Head Start funding per slot in 2026, by county or state');
    const g = svg.append('g');
    HSM.mapZoom(el, svg.node(), (t) => g.attr('transform', t), [[0, 0], [975, 610]]);
    const legend = d3.select(el).append('svg').attr('class', 'hsm-legend').attr('viewBox', '0 0 460 46');
    const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
    return { svg, g, legend, tip, built: false };
  },
  update(el, m) {
    const geo = dash.data('geo'), cf = dash.data('county_funding'), sf = dash.data('state_funding');
    if ([geo, cf, sf].some((d) => d.status === 'error')) { el.classList.remove('dash-skeleton'); m.g.selectAll('*').remove(); m.g.append('text').attr('x', 20).attr('y', 40).text('The funding map data failed to load.'); return; }
    if ([geo, cf, sf].some((d) => d.status !== 'ok')) return;
    el.classList.remove('dash-skeleton');
    const crow = HSM.rows('county_funding'), srow = HSM.rows('state_funding');
    const cIdx = new Map(crow.map((r) => [r.county_fips, r])), sIdx = new Map(srow.map((r) => [r.state_fips, r]));
    if (!m.built) {
      m.g.selectAll('path.cty').data(geo.data.filter((r) => r.fips.length === 5), (d) => d.fips).join('path').attr('class', 'cty').attr('d', (d) => d.d);
      const states = geo.data.find((r) => r.fips === 'states');
      if (states) m.g.append('path').attr('class', 'states').attr('d', states.d);
      m.g.append('rect').attr('class', 'inset-box').attr('x', 840).attr('y', 462).attr('width', 130).attr('height', 70);
      m.g.append('text').attr('class', 'inset-label').attr('x', 968).attr('y', 456).attr('text-anchor', 'end').text('Puerto Rico & USVI, not to scale');
      m.built = true;
    }
    const lvl = HSM.fundLevel;
    const nat = d3.sum(srow, (r) => +r.funding) / d3.sum(srow, (r) => +r.funded_slots);
    const scale = d3.scaleSequential(HSM.RAMP).domain([11000, 25000]).clamp(true);   // darker = more funding per slot
    const valOf = (f) => { const r = lvl === 'state' ? sIdx.get(f.slice(0, 2)) : cIdx.get(f); return r ? +r.funding_per_slot : null; };
    const names = HSM.byFips ? HSM.byFips('county') : null;
    m.g.selectAll('path.cty')
      .attr('fill', (d) => { const v = valOf(d.fips); return v ? scale(v) : HSM.NOSITE; })
      // by state: each county's outline takes its fill color, so only state borders show
      .style('stroke', (d) => { if (lvl !== 'state') return null; const v = valOf(d.fips); return v ? scale(v) : null; })
      .style('stroke-width', lvl === 'state' ? 1.2 : null)
      .on('mousemove', (e, d) => {
        const [x, y] = d3.pointer(e, el);
        m.tip.style('display', null).style('left', Math.min(x + 12, el.clientWidth - 250) + 'px').style('top', (y + 12) + 'px');
        m.tip.selectAll('*').remove();
        if (lvl === 'state') {
          const r = sIdx.get(d.fips.slice(0, 2));
          if (!r) { m.tip.append('b').text('No data'); return; }
          m.tip.append('b').text(r.state);
          m.tip.append('div').text(`${HSM.fmt.money(r.funding_per_slot)} per slot in 2026 (rank ${HSM.fmt.int(r.rank)} of ${srow.length})`);
          m.tip.append('span').text(`${HSM.fmt.spct(r.vs_national)} vs national; ${HSM.fmt.money(r.funding_per_slot_2016_real2025)} in 2016 (2025 dollars); ${HSM.fmt.int(r.grantees)} grantees, ${HSM.fmt.int(r.funded_slots)} slots`);
        } else {
          const r = cIdx.get(d.fips);
          m.tip.append('b').text(names && names.get(d.fips) ? names.get(d.fips).label : d.name || d.fips);
          if (!r) { m.tip.append('div').text('No Head Start site in this county'); return; }
          m.tip.append('div').text(`${HSM.fmt.money(r.funding_per_slot)} per slot in 2026`);
          m.tip.append('span').text(`${HSM.fmt.int(r.slots_fed)} federally funded slots placed here`);
        }
      })
      .on('mouseleave', () => m.tip.style('display', 'none'));
    m.g.select('path.states').raise();
    const L = m.legend; L.selectAll('*').remove();
    const w = 300, x0 = 10, lo = 11000, hi = 25000, steps = 60;
    d3.range(steps).forEach((i) => { const v = lo + (hi - lo) * i / (steps - 1); L.append('rect').attr('x', x0 + w * i / steps).attr('y', 16).attr('width', w / steps + 0.5).attr('height', 10).attr('fill', scale(v)); });
    L.append('text').attr('x', x0).attr('y', 11).text(`Federal funding per slot, 2026 (${lvl === 'state' ? 'by state' : 'by county'})`);
    [[lo, '≤ ' + HSM.fmt.money(lo), 'start'], [nat, 'U.S. ' + HSM.fmt.money(nat), 'middle'], [hi, HSM.fmt.money(hi) + '+', 'end']]
      .forEach(([v, t, a]) => L.append('text').attr('x', x0 + w * (v - lo) / (hi - lo)).attr('y', 40).attr('text-anchor', a).text(t));
    HSM.markKey(L, x0 + w * (nat - lo) / (hi - lo));
    if (lvl !== 'state') HSM.noSiteKey(L);
  },
});
document.querySelectorAll('.hsm-ft').forEach((b) => b.addEventListener('click', () => {
  HSM.fundLevel = b.dataset.series;
  document.querySelectorAll('.hsm-ft').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  dash.draw('fps-map');
}));

// funding per slot by share of children served who are Black, 2026
dash.draw('ch-fps-black', (el) => {
  const rows = HSM.rows('funding_black');
  if (!rows) { el.replaceChildren(); el.textContent = dash.data('funding_black').status === 'error' ? 'The funding data failed to load.' : '—'; return; }
  const items = rows.filter((r) => +r.pir_year === 2026).sort((a, b) => a.order - b.order).map((r) => ({
    label: r.band, v: +r.funding_per_slot,
    note: `${HSM.fmt.int(r.grantees)} grantees, ${HSM.fmt.int(r.funded_slots)} slots; ${HSM.fmt.pct(r.share_infant_toddler)} infant-toddler slots. Largest states: ${r.top_states}.`
      + (r.order > 1 ? ` Gap vs under 10%: ${HSM.fmt.money(r.gap_raw)} raw, ${HSM.fmt.money(r.gap_same_mix_state)} within the same state and program mix.` : ''),
  }));
  HSM.barsH(el, items, [{ key: 'v', label: 'Funding per slot, 2026', color: '#993404', fmt: 'money' }],
    { aria: 'Federal funding per slot in 2026, by share of children served who are Black' });
});

// how enrollees qualified: primary eligibility, PIR 2026
dash.draw('ch-elig', (el) => {
  const rows = HSM.rows('eligibility');
  if (!rows) { el.replaceChildren(); el.textContent = dash.data('eligibility').status === 'error' ? 'The eligibility data failed to load.' : '—'; return; }
  const items = rows.filter((r) => r.key !== 'total').sort((a, b) => b.share - a.share).map((r) => ({
    label: r.label.replace(/ \(.*\)$/, ''), v: r.share,
    note: r.key === 'public_assistance'
      ? `${HSM.fmt.int(r.enrollees)} enrollees: SNAP ${HSM.fmt.int(r.snap)}, TANF ${HSM.fmt.int(r.tanf)}, SSI ${HSM.fmt.int(r.ssi)}`
      : `${HSM.fmt.int(r.enrollees)} enrollees${r.key === 'other' ? ' (farmworker family, tribal service area, housing-adjusted income)' : ''}`,
  }));
  HSM.barsH(el, items, [{ key: 'v', label: 'Share of enrollees', color: HSM.colors[1] || HSM.colors[0], fmt: 'pct' }],
    { aria: 'Share of Head Start enrollees by how they qualified, 2026' });
});

document.querySelectorAll('.hsm-st').forEach((b) => b.addEventListener('click', () => {
  HSM.servedSeries = b.dataset.series;
  document.querySelectorAll('.hsm-st').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  dash.draw('served-map'); dash.draw('ch-ruca-served');
}));

})();
