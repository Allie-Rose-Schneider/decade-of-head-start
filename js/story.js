(() => {
// ---------- story charts: national trends and community types ----------
const HSM = window.HSM;
const nationRows = () => {
  const r = window.HSM.rows('nation');
  return r ? r.map((d) => ({ ...d, x: +d.pir_year })).sort((a, b) => a.x - b.x) : null;
};
const failed = (el, id, what) => {
  const d = dash.data(id);
  el.replaceChildren();
  el.textContent = d.status === 'error' ? `The ${what} failed to load.` : '—';
};

// 1. funded child slots by year, Early Head Start stacked under preschool
dash.draw('ch-slots', (el) => {
  const rows = nationRows();
  if (!rows) { failed(el, 'nation', 'national data'); return; }
  el.replaceChildren();
  const W = el.clientWidth || 340, H = 220, mg = { t: 12, r: 12, b: 24, l: 52 };
  const x = d3.scaleBand().domain(rows.map((r) => r.x)).range([mg.l, W - mg.r]).padding(0.25);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.slots_it + r.slots_pre)]).nice().range([H - mg.b, mg.t]);
  const c = [HSM.colors[1], HSM.colors[0]];
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
    .attr('aria-label', 'Funded Head Start child slots by year, Early Head Start and preschool');
  svg.append('g').attr('class', 'grid').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - mg.l - mg.r)).tickFormat('')).select('.domain').remove();
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).tickValues(W < 420 ? [2016, 2019, 2022, 2026] : rows.map((r) => r.x)));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(d3.format('.2s')));
  const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
  rows.forEach((r) => {
    const g = svg.append('g');
    g.append('rect').attr('x', x(r.x)).attr('width', x.bandwidth()).attr('y', y(r.slots_it)).attr('height', y(0) - y(r.slots_it)).style('fill', c[0]);
    g.append('rect').attr('x', x(r.x)).attr('width', x.bandwidth()).attr('y', y(r.slots_it + r.slots_pre)).attr('height', y(r.slots_it) - y(r.slots_it + r.slots_pre)).style('fill', c[1]);
    g.on('mousemove', (e) => {
      const [px, py] = d3.pointer(e, el);
      tip.style('display', null).style('left', Math.min(px + 10, W - 230) + 'px').style('top', (py + 10) + 'px');
      tip.selectAll('*').remove(); tip.append('b').text(`PIR ${r.x}`);
      tip.append('div').text(`Preschool slots: ${HSM.fmt.int(r.slots_pre)}`);
      tip.append('div').text(`Early Head Start slots: ${HSM.fmt.int(r.slots_it)}`);
    }).on('mouseleave', () => tip.style('display', 'none'));
  });
  const lg = d3.select(el).append('div').attr('class', 'hsm-legendrow');
  [['Preschool (Head Start)', c[1]], ['Infants and toddlers (Early Head Start)', c[0]]].forEach(([t, col]) => {
    const s = lg.append('span'); s.append('i').style('background', col); s.append('span').text(t);
  });
});

// 2. enrollment rate and share of slots under 97% full
dash.draw('ch-97', (el) => {
  const rows = nationRows();
  if (!rows) { failed(el, 'nation', 'national data'); return; }
  HSM.lineChart(el, rows, [
    { key: 'enroll_rate', label: 'Enrollment rate at year end', color: HSM.colors[0] },
    { key: 'share_slots_below_97', label: 'Share of slots in programs under 97% full', color: '#fe9929' },
  ], { ref: 0.97, refLabel: '97% standard', yFloor: 1, aria: 'Enrollment rate and share of slots in programs under 97% full, 2016-2026' });
});

// 3. who Head Start serves: race/ethnicity of children served, 2016 vs 2026
dash.draw('ch-served', (el) => {
  const rows = nationRows();
  if (!rows) { failed(el, 'nation', 'national data'); return; }
  const a = rows.find((r) => r.x === 2016), b = rows.find((r) => r.x === 2026);
  const cats = [['served_hispanic', 'Hispanic (any race)'], ['served_black', 'Black'], ['served_white', 'White'],
    ['served_aian', 'Am. Indian / Alaska Native'], ['served_asian', 'Asian'], ['served_nhpi', 'Pacific Islander'],
    ['served_other_multi', 'Multiracial or other']];
  // 2026 only (the mix barely changed since 2016), largest group first
  const items = cats.map(([k, l]) => ({ label: l, v: +b[k] })).sort((p, q) => q.v - p.v);
  HSM.barsH(el, items, [{ key: 'v', label: 'Share of children enrolled, 2026', color: HSM.colors[0], fmt: 'pct' }],
    { aria: 'Children enrolled in Head Start by race/ethnicity, FY2026' });
});

// 4. which communities lost the most: one measure across groups of counties
const CMEAS = {
  slot_change_pct: { label: 'Change in child slots, 2016-2026', fmt: 'spct' },
  site_change_pct: { label: 'Change in sites, 2017-2026', fmt: 'spct' },
  closure_rate_since_2024: { label: 'Share of Sep 2024 sites closed since', fmt: 'pct' },
  enroll_rate_2026: { label: 'Enrollment rate, 2026', fmt: 'pct' },
  share_slots_below_97_2026: { label: 'Share of slots in programs under 97% full, 2026', fmt: 'pct' },
};
// small multiples: share of 2016 child slots lost by 2026, by rurality and by change in young children
const CPANELS = [
  { dim: 'rurality', title: 'By how rural the county is', rename: { 'Micropolitan (large town)': 'Micropolitan' } },
  { dim: 'child_change', title: 'By change in children under 5, 2016–2024', rename: { 'Down 15%+': 'Down 15% or more', 'Down 5-15%': 'Down 5–15%', 'Up 5%+': 'Up 5% or more' } },
];
dash.draw('ch-community', (el) => {
  const rows = window.HSM.rows('community');
  if (!rows) { failed(el, 'community', 'community data'); return; }
  el.replaceChildren();
  const base = rows.filter((r) => r.dimension === 'rurality');
  const nat = 1 - d3.sum(base, (r) => +r.slots_2026) / d3.sum(base, (r) => +r.slots_2016);
  const wrap = d3.select(el).append('div').attr('class', 'hsm-smult');
  const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
  CPANELS.forEach((P) => {
    const items = rows.filter((r) => r.dimension === P.dim).sort((a, b) => a.order - b.order)
      .map((r) => ({ r, label: P.rename[r.group] || r.group, loss: -(+r.slot_change_pct) }));
    const worst = d3.max(items, (d) => d.loss);
    const panel = wrap.append('div').attr('class', 'hsm-smult-panel');
    panel.append('p').attr('class', 'hsm-smult-title').text(P.title);
    // each row: 10 seats, each standing for 10 of every 100 seats in 2016; the filled part is what remained in 2026
    const W = Math.max(320, panel.node().clientWidth || 640), narrow = W < 560;
    const lab = narrow ? 112 : 150, seat = narrow ? 18 : 24, gap = narrow ? 4 : 6, band = seat + 18, top = 4;
    const H = top + items.length * band;
    const svg = panel.append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', `Of every 100 Head Start seats in 2016, how many remained in 2026, ${P.title.toLowerCase()}`);
    const defs = svg.append('defs');
    items.forEach((d, i) => {
      const y = top + i * band + 6, hi = d.loss === worst, keep = (1 - d.loss) * 10, id = `seatclip-${P.dim}-${i}`;
      const g = svg.append('g');
      g.append('text').attr('class', 'barlabel').attr('x', lab - 10).attr('y', y + seat / 2 + 4).attr('text-anchor', 'end').style('font-weight', hi ? 600 : 400).text(d.label);
      const fullW = keep * (seat + gap);
      defs.append('clipPath').attr('id', id).append('rect').attr('x', lab).attr('y', y).attr('width', Math.max(0, fullW - (keep % 1 ? 0 : gap))).attr('height', seat);
      const seats = g.append('g');
      d3.range(10).forEach((k) => {
        const sx = lab + k * (seat + gap);
        seats.append('rect').attr('x', sx).attr('y', y).attr('width', seat).attr('height', seat).attr('rx', 4)
          .style('fill', 'none').style('stroke', hi ? '#993404' : '#cc4c02').style('stroke-width', 1.2).style('stroke-dasharray', '3 2').style('opacity', 0.7);
        seats.append('rect').attr('x', sx).attr('y', y).attr('width', seat).attr('height', seat).attr('rx', 4)
          .attr('clip-path', `url(#${id})`).style('fill', hi ? '#993404' : '#fe9929');
      });
      const tx = lab + 10 * (seat + gap) + 8;
      const t = g.append('text').attr('class', 'barval').attr('x', tx).attr('y', y + seat / 2 + 4);
      t.append('tspan').style('font-weight', 600).style('fill', 'var(--color-fg)').text(`${Math.round(keep * 10)} of 100 remain`);
      if (!narrow) t.append('tspan').text(`  ·  ${HSM.fmt.int(d.r.slots_2016 - d.r.slots_2026)} fewer seats`);
      g.on('mousemove', (e) => {
        const [px, py] = d3.pointer(e, el);
        tip.style('display', null).style('left', Math.min(px + 10, el.clientWidth - 240) + 'px').style('top', (py + 10) + 'px');
        tip.selectAll('*').remove(); tip.append('b').text(d.label);
        tip.append('div').text(`${HSM.fmt.int(d.r.slots_2016)} seats in 2016 → ${HSM.fmt.int(d.r.slots_2026)} in 2026`);
        tip.append('div').text(`${HSM.fmt.int(d.r.slots_2016 - d.r.slots_2026)} fewer seats; ${Math.round(keep * 10)} of every 100 remain`);
        tip.append('span').text(`${HSM.fmt.int(d.r.counties)} counties; enrollment rate ${HSM.fmt.pct(d.r.enroll_rate_2026)} in 2026`);
      }).on('mouseleave', () => tip.style('display', 'none'));
    });
  });
  const lg = d3.select(el).append('div').attr('class', 'hsm-legendrow');
  const a = lg.append('span'); a.append('i').style('background', '#fe9929'); a.append('span').text('Seats still funded in 2026');
  const b = lg.append('span'); b.append('i').style('background', 'transparent').style('border', '1px dashed #cc4c02'); b.append('span').text('Seats lost since 2016 (each square = 10 of every 100 seats in 2016)');
  lg.append('span').text(`Nationally, ${Math.round((1 - nat) * 100)} of every 100 seats remain.`);
});

// staffing strain by how underenrolled a program is: 2022 and 2026, two stacked panels
dash.draw('ch-staff-enroll', (el) => {
  const rows = window.HSM.rows('staffing_enrollment');
  if (!rows) { failed(el, 'staffing_enrollment', 'staffing data'); return; }
  el.replaceChildren();
  const label = { 'Under 80%': 'Under 80% enrolled', '80–90%': '80–90% enrolled', '90–97%': '90–97% enrolled', '97% or more': '97% or more (full)' };
  const panels = [
    { key: 'share_any_long_vacancy', title: 'Share of programs with a position vacant 3+ months' },
    { key: 'teacher_turnover', title: 'Average teacher turnover' },
  ];
  panels.forEach((P) => {
    const box = d3.select(el).append('div').attr('class', 'hsm-smult-panel');
    box.append('p').attr('class', 'hsm-smult-title').text(P.title);
    const div = box.append('div').node();
    const by = (y) => new Map(rows.filter((r) => +r.pir_year === y).map((r) => [r.band, r]));
    const a = by(2022), b = by(2026);
    const items = Object.keys(label).map((k) => ({
      label: label[k], y2022: a.get(k) ? +a.get(k)[P.key] : null, y2026: b.get(k) ? +b.get(k)[P.key] : null,
      note: `${HSM.fmt.int((b.get(k) || {}).programs || 0)} programs in 2026, ${HSM.fmt.int((a.get(k) || {}).programs || 0)} in 2022`,
    }));
    HSM.barsH(div, items, [
      { key: 'y2022', label: '2022', color: '#fdbf85', fmt: 'pct' },
      { key: 'y2026', label: '2026', color: '#993404', fmt: 'pct' },
    ], { aria: `${P.title} by program enrollment rate, 2022 and 2026` });
  });
});

// 5. access by age: slots per 100 children in poverty
dash.draw('ch-ages', (el) => {
  const rows = nationRows();
  if (!rows) { failed(el, 'nation', 'national data'); return; }
  HSM.lineChart(el, rows, [
    { key: 'pre_per100_poor', label: 'HS Preschool slots per 100 3-4-year-olds in poverty', color: HSM.colors[0], fmt: 'num1' },
    { key: 'it_per100_poor', label: 'EHS slots per 100 infants and toddlers in poverty', color: HSM.colors[1], fmt: 'num1' },
  ], { yFormat: '.0f', tipFmt: 'num1', aria: 'Slots per 100 children in poverty by age group, 2016-2026' });
});

// 6. the workforce: pay vs kindergarten, positions vacant, teacher turnover
const WORK = {
  pay: { series: [{ key: 'hs_pay_vs_k', label: 'Head Start teacher pay ÷ local kindergarten pay' }, { key: 'ehs_pay_vs_k', label: 'Early Head Start teacher pay ÷ local kindergarten pay' }],
    o: { yFloor: 1, ref: 1, refLabel: 'Pay parity' },
    note: 'State-average Head Start and Early Head Start teacher pay (PIR) ÷ local kindergarten teacher pay (BLS OEWS), weighted by slots.' },
  vac: { series: [{ key: 'pos_vacant', label: 'Positions vacant 3+ months', fmt: 'pct1' }], o: { yFloor: 0.05, tipFmt: 'pct1' },
    note: 'Vacancies open 3+ months ÷ (staff + those vacancies). Before 2021 PIR counted teacher vacancies only. No PIR in 2020.' },
  vacprog: { series: [{ key: 'share_programs_long_vac', label: 'Programs with a position vacant 3+ months' }], o: { yFloor: 0.5 },
    note: 'Share of programs with at least one position open 3+ months. Before 2021 PIR counted teacher vacancies only, so earlier years are not directly comparable. No PIR in 2020.' },
  turn: { series: [{ key: 'teacher_turnover', label: 'Teacher turnover' }], o: { yFloor: 0.3 },
    note: 'Classroom teachers who left during the year ÷ classroom teachers. Not asked in 2021; no PIR in 2020.' },
};
dash.draw('ch-work', (el) => {
  const wd = new Map((window.HSM.rows('workforce_detail') || []).map((r) => [+r.pir_year, r]));
  const rows = (nationRows() || null) && nationRows().map((r) => ({ ...(wd.get(r.x) || {}), ...r }));
  if (!rows) { failed(el, 'nation', 'national data'); return; }
  const W = WORK[window.HSM.workSeries] || WORK.vac;
  HSM.lineChart(el, rows, W.series.map((s, i) => ({ ...s, color: HSM.colors[i] })), { ...W.o, legend: true, aria: W.series.map((s) => s.label).join(' and ') + ', 2016-2026' });
});
dash.draw('work-note', (el) => { el.textContent = (WORK[window.HSM.workSeries] || WORK.vac).note; });

// change in funded child slots, 2016 to 2026, by state, county or congressional district (all, infant-toddler or preschool)
HSM.slotKind = HSM.slotKind || 'all';
HSM.slotGeo = HSM.slotGeo || 'state';
const SLOT_COLS = { all: ['child_slots_2016', 'child_slots_2026', 'child slots'], it: ['slots_it_2016', 'slots_it_2026', 'infant and toddler slots'],
  pre: ['slots_pre_2016', 'slots_pre_2026', 'preschool slots'] };
dash.draw('slotchg-map', {
  mount(el) {
    el.replaceChildren();
    const svg = d3.select(el).append('svg').attr('viewBox', '0 0 975 610').attr('role', 'img')
      .attr('aria-label', 'Map of the change in Head Start funded child slots from 2016 to 2026');
    const g = svg.append('g');
    HSM.mapZoom(el, svg.node(), (t) => g.attr('transform', t), [[0, 0], [975, 610]]);
    const legend = d3.select(el).append('svg').attr('class', 'hsm-legend').attr('viewBox', '0 0 460 46');
    const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
    return { svg, g, legend, tip, level: null };
  },
  update(el, m) {
    const need = ['geo', 'units_geo', 'counties', 'units'].map((id) => dash.data(id));
    if (need.some((d) => d.status !== 'ok')) {
      if (need.some((d) => d.status === 'error')) { el.classList.remove('dash-skeleton'); m.g.selectAll('*').remove(); m.g.append('text').attr('x', 20).attr('y', 40).text('The map data failed to load.'); }
      return;
    }
    el.classList.remove('dash-skeleton');
    const [geo, ug] = need, lv = HSM.slotGeo, [c16, c26, what] = SLOT_COLS[HSM.slotKind];
    const idx = HSM.byFips(lv);
    if (m.level !== lv) {
      m.g.selectAll('*').remove();
      const shapes = lv === 'county' ? geo.data.filter((r) => r.fips.length === 5) : ug.data.filter((r) => r.fips.startsWith(lv === 'state' ? 'st' : 'cd'));
      m.g.selectAll('path.cty').data(shapes, (d) => d.fips).join('path').attr('class', 'cty').attr('d', (d) => d.d);
      const states = geo.data.find((r) => r.fips === 'states');
      if (states && lv !== 'state') m.g.append('path').attr('class', 'states').attr('d', states.d);
      m.g.append('rect').attr('class', 'inset-box').attr('x', 840).attr('y', 462).attr('width', 130).attr('height', 70);
      m.g.append('text').attr('class', 'inset-label').attr('x', 968).attr('y', 456).attr('text-anchor', 'end').text('Puerto Rico & USVI, not to scale');
      m.level = lv;
    }
    const lo = -0.6, hi = 0.6, scale = d3.scaleDiverging(HSM.DIV).domain([lo, 0, hi]).clamp(true);
    // change from 2016: null where there were no slots of this kind in either year; 'new' where there were none in 2016
    const chg = (r) => {
      if (!r) return null;
      const a = +r[c16] || 0, b = +r[c26] || 0;
      if (!a && !b) return null;
      return a ? (b - a) / a : 'new';
    };
    m.g.selectAll('path.cty')
      .attr('fill', (d) => { const v = chg(idx.get(d.fips)); return v === null ? HSM.NOSITE : v === 'new' ? scale(hi) : scale(v); })
      .on('mousemove', (e, d) => {
        const r = idx.get(d.fips), v = chg(r);
        const [x, y] = d3.pointer(e, el);
        m.tip.style('display', null).style('left', Math.min(x + 12, el.clientWidth - 250) + 'px').style('top', (y + 12) + 'px');
        m.tip.selectAll('*').remove();
        m.tip.append('b').text(r ? r.label : d.name || d.fips);
        if (v === null) { m.tip.append('div').text(`No ${what} in 2016 or 2026`); return; }
        m.tip.append('div').text(v === 'new' ? `New: no ${what} in 2016` : `${HSM.fmt.spct(v)} ${what}, 2016 to 2026`);
        m.tip.append('span').text(`${HSM.fmt.int(Math.round(+r[c16] || 0))} in 2016 → ${HSM.fmt.int(Math.round(+r[c26] || 0))} in 2026`);
      })
      .on('mouseleave', () => m.tip.style('display', 'none'));
    m.g.select('path.states').raise();
    const L = m.legend; L.selectAll('*').remove();
    const w = 300, x0 = 10, steps = 60;
    d3.range(steps).forEach((i) => L.append('rect').attr('x', x0 + (w * i) / steps).attr('y', 16).attr('width', w / steps + 0.5).attr('height', 10)
      .attr('fill', scale(lo + (hi - lo) * i / (steps - 1))));
    L.append('text').attr('x', x0).attr('y', 11).text(`Change in funded ${what}, 2016 to 2026`);
    [[lo, '−60% or more', 'start'], [0, 'No change', 'middle'], [hi, '+60% or more, or new', 'end']]
      .forEach(([v, t, a]) => L.append('text').attr('x', x0 + w * (v - lo) / (hi - lo)).attr('y', 40).attr('text-anchor', a).text(t));
    HSM.noSiteKey(L, 'No slots either year');
  },
});
document.querySelectorAll('.hsm-sc').forEach((b) => b.addEventListener('click', () => {
  HSM.slotKind = b.dataset.series;
  document.querySelectorAll('.hsm-sc').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  dash.draw('slotchg-map');
}));
document.querySelectorAll('.hsm-sg').forEach((b) => b.addEventListener('click', () => {
  HSM.slotGeo = b.dataset.series;
  document.querySelectorAll('.hsm-sg').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  dash.draw('slotchg-map');
}));

})();
