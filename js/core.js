(() => {
// ---------- shared state, formats and helpers ----------
window.HSM = window.HSM || {};
const HSM = window.HSM;
HSM.metric = HSM.metric || 'fill_rate_2026';
HSM.selected = HSM.selected || null;
HSM.trendSeries = HSM.trendSeries || 'fill';
HSM.workSeries = HSM.workSeries || 'vac';
HSM.compare = HSM.compare || [];
HSM.program = HSM.program || null;
HSM.level = HSM.level || 'county';   // explore map geography: county, state or cd (congressional district)

// ---------- page palette: the nine-step yellow-orange-brown ramp ----------
HSM.PAL = ['#ffffe5', '#fff7bc', '#fee391', '#fec44f', '#fe9929', '#ec7014', '#cc4c02', '#993404', '#662506'];
HSM.colors = ['#993404', '#fe9929', '#662506', '#fec44f', '#cc4c02'];   // series colors, in order of use
HSM.RAMP = d3.interpolateRgbBasis(HSM.PAL);                               // sequential: light = low, dark = high
// diverging, for changes only: browns for losses, muted teals for gains, both darker the bigger the change
HSM.DIV = d3.interpolateRgbBasis(['#662506', '#cc4c02', '#fe9929', '#f6f0e6', '#a9d4cd', '#4f9e95', '#1f6560']);
// places with no Head Start site or no data: a pale hatch, never a color on a scale
HSM.NOSITE = 'url(#hsm-nosite)';
(() => {
  if (document.getElementById('hsm-nosite')) return;
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('width', '0'); s.setAttribute('height', '0'); s.setAttribute('aria-hidden', 'true');
  s.style.position = 'absolute';
  s.innerHTML = '<defs><pattern id="hsm-nosite" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
    + '<rect width="5" height="5" fill="#fbf8f2"/><line x1="0" y1="0" x2="0" y2="5" stroke="#cdbfae" stroke-width="1.3"/></pattern></defs>';
  document.body.appendChild(s);
})();
// legend key for the hatch, to the right of a map's color bar
HSM.noSiteKey = (L, text) => {
  L.append('rect').attr('x', 328).attr('y', 16).attr('width', 16).attr('height', 10).attr('fill', HSM.NOSITE)
    .attr('stroke', '#cdbfae').attr('stroke-width', 0.6);
  L.append('text').attr('x', 349).attr('y', 25).text(text || 'No Head Start site');
};
// a reference value marked on a color bar (the 97% standard, the national figure)
HSM.markKey = (L, x) => L.append('line').attr('x1', x).attr('x2', x).attr('y1', 13).attr('y2', 29)
  .attr('stroke', 'var(--color-fg)').attr('stroke-width', 1.5);

const pct0 = d3.format('.0%');
HSM.fmt = {
  pct: (v) => pct0(v),
  pct1: (v) => d3.format('.1%')(v),
  cents: (v) => Math.round(v * 100) + '¢',   // pay comparisons: cents earned for every $1
  spct: (v) => (v > 0 ? '+' : '') + pct0(v),
  int: (v) => d3.format(',.0f')(v),
  num1: (v) => d3.format('.1f')(v),
  money: (v) => d3.format('$,.0f')(v),
  left100: (v) => d3.format('.0f')((1 + v) * 100),
  moneyabs: (v) => d3.format('$,.0f')(Math.abs(v)),
  bil: (v) => '$' + d3.format('.1f')(v / 1e9) + ' billion',
};
HSM.num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(+v) ? null : +v);
HSM.show = (v, f) => (f === 'text' ? (v || 'n/a') : HSM.num(v) === null ? 'n/a' : HSM.fmt[f](HSM.num(v)));

// map measures: label (tooltip and legend), color scale and number format
HSM.METRICS = {
  fill_rate_2026: { fmt: 'pct', type: 'seq', domain: [0.5, 1], interp: HSM.RAMP, mark: 0.97, legend: 'Enrollment rate, 2026 (line = 97% standard)' },
  share_slots_below_97_2026: { fmt: 'pct', type: 'seq', domain: [0, 1], interp: HSM.RAMP, legend: 'Share of slots in programs under 97% full, 2026' },
  fill_rate_change: { fmt: 'spct', type: 'div', domain: [-0.4, 0, 0.2], interp: HSM.DIV, legend: 'Change in enrollment rate since 2019, points' },
  fill_rate_it_2026: { fmt: 'pct', type: 'seq', domain: [0.5, 1], interp: HSM.RAMP, mark: 0.97, legend: 'Enrollment rate, infants and toddlers, 2026 (line = 97% standard)' },
  fill_rate_pre_2026: { fmt: 'pct', type: 'seq', domain: [0.5, 1], interp: HSM.RAMP, mark: 0.97, legend: 'Enrollment rate, preschool, 2026 (line = 97% standard)' },
  it_per100_poor_2026: { fmt: 'num1', type: 'seq', domain: [0, 30], interp: HSM.RAMP, legend: 'Infant and toddler slots per 100 infants and toddlers in poverty, 2026' },
  pre_per100_poor_2026: { fmt: 'num1', type: 'seq', domain: [0, 100], interp: HSM.RAMP, legend: 'Preschool slots per 100 three- and four-year-olds in poverty, 2026' },
  slot_change_pct: { fmt: 'spct', type: 'div', domain: [-0.7, 0, 0.3], interp: HSM.DIV, legend: 'Change in child slots, 2016-2026' },
  sites_2026: { fmt: 'int', type: 'log', domain: [1, 100], interp: HSM.RAMP, legend: 'Head Start sites listed, Dec 2, 2026 (log scale)' },
  openings_since_2024: { fmt: 'int', type: 'seq', domain: [0, 10], interp: HSM.RAMP, legend: 'New sites opened since Sep 2024 (moves and replacements not counted)' },
  site_change_pct: { fmt: 'spct', type: 'div', domain: [-1, 0, 0.5], interp: HSM.DIV, legend: 'Change in sites listed, Jan 2017 to Dec 2026 (−100% = none left)' },
  closure_rate_since_2024: { fmt: 'pct', type: 'seq', domain: [0, 0.5], interp: HSM.RAMP, legend: 'Share of sites open in Sep 2024 that have since closed' },
  pos_vacant_2022: { fmt: 'pct1', type: 'seq', domain: [0, 0.12], interp: HSM.RAMP, legend: 'Share of staff positions vacant 3+ months, 2022' },
  pos_vacant_2026: { fmt: 'pct1', type: 'seq', domain: [0, 0.12], interp: HSM.RAMP, legend: 'Share of staff positions vacant 3+ months, 2026' },
  local_gap_2026: { fmt: 'cents', type: 'seq', domain: [0.5, 1.0], interp: HSM.RAMP, legend: 'Head Start teacher pay for every $1 of local kindergarten pay, 2026' },
  local_gap_ehs_2026: { fmt: 'cents', type: 'seq', domain: [0.4, 1.0], interp: HSM.RAMP, legend: 'Early Head Start teacher pay for every $1 of local kindergarten pay, 2026' },
  pct_small_town_rural: { fmt: 'pct', type: 'seq', domain: [0, 1], interp: HSM.RAMP, legend: 'Residents living in small towns or rural areas' },
  pct_under6_lt100_2024: { fmt: 'pct', type: 'seq', domain: [0, 0.5], interp: HSM.RAMP, legend: 'Children under 6 living below the federal poverty threshold, 2020-24' },
  pct_hispanic_2024: { fmt: 'pct', type: 'seq', domain: [0, 0.6], interp: HSM.RAMP, legend: 'Share of residents who are Hispanic' },
  pct_nh_black_2024: { fmt: 'pct', type: 'seq', domain: [0, 0.5], interp: HSM.RAMP, legend: 'Share of residents who are Black' },
  pct_nh_aian_2024: { fmt: 'pct', type: 'log', domain: [0.005, 0.5], interp: HSM.RAMP, legend: 'Share of residents who are American Indian or Alaska Native (log scale)' },
  under5_change_pct: { fmt: 'spct', type: 'div', domain: [-0.3, 0, 0.3], interp: HSM.DIV, legend: 'Change in population of children under age 5, 2016 to 2024' },
};
// a measure kept from an earlier version of the page may no longer exist
if (!HSM.METRICS[HSM.metric]) HSM.metric = 'fill_rate_2026';
document.querySelectorAll('.hsm-metric').forEach((s) => { s.value = HSM.metric; });
HSM.scale = (m) => (m.type === 'div' ? d3.scaleDiverging(m.interp).domain(m.domain).clamp(true)
  : m.type === 'log' ? d3.scaleSequentialLog(m.interp).domain(m.domain).clamp(true)
  : d3.scaleSequential(m.interp).domain(m.domain).clamp(true));
HSM.legendPos = (m, v) => {
  const lo = m.domain[0], hi = m.domain[m.domain.length - 1];
  return m.type === 'log' ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo);
};

// explore map geographies; state and district rows (units.json) use county_fips as their id too: st06, cd0612
HSM.UNIT_LEVELS = { county: { word: 'county', plural: 'counties' }, state: { word: 'state', plural: 'states' }, cd: { word: 'district', plural: 'congressional districts' } };
HSM.levelOf = (id) => (/^st/.test(id || '') ? 'state' : /^cd/.test(id || '') ? 'cd' : 'county');
HSM.srcOf = (id) => (HSM.levelOf(id) === 'county' ? 'counties' : 'units');
HSM.byFips = (level) => {
  const lv = level || HSM.level, c = dash.data(lv === 'county' ? 'counties' : 'units');
  if (c.status !== 'ok') return null;
  const rows = Array.isArray(c.data) ? c.data : (c.data && c.data.rows) || [];
  HSM._ix = HSM._ix || {};
  if (!HSM._ix[lv] || HSM._ix[lv].rows !== rows) {
    HSM._ix[lv] = { rows, idx: new Map(rows.filter((r) => lv === 'county' || r.level === lv).map((r) => [r.county_fips, r])) };
  }
  return HSM._ix[lv].idx;
};
// zoom for a map drawing: +, − and Reset buttons inside the drawing, drag to pan, pinch or Ctrl/⌘ + scroll to zoom
// (plain scrolling still scrolls the page). onZoom gets the d3 transform; ext limits panning, in the target's units.
HSM.mapZoom = (el, target, onZoom, ext) => {
  const z = d3.zoom().scaleExtent([1, 12]).filter((e) => (e.type === 'wheel' ? e.ctrlKey || e.metaKey : !e.button))
    .on('zoom', (e) => onZoom(e.transform));
  if (ext) z.translateExtent(ext);
  const sel = d3.select(target).call(z);
  const ctl = d3.select(el).append('div').attr('class', 'hsm-zoomctl');
  [['+', 'Zoom in', () => sel.transition().duration(300).call(z.scaleBy, 1.6)],
    ['−', 'Zoom out', () => sel.transition().duration(300).call(z.scaleBy, 1 / 1.6)],
    ['Reset', 'Reset zoom', () => sel.transition().duration(400).call(z.transform, d3.zoomIdentity)]]
    .forEach(([t, l, f]) => ctl.append('button').attr('type', 'button').attr('class', 'hsm-btn').attr('aria-label', l).text(t).on('click', f));
  return z;
};
HSM.rowById = (id) => { const ix = HSM.byFips(HSM.levelOf(id)); return ix ? ix.get(id) || null : null; };
// measures built from county Census (ACS) data are shown for counties only
const ACS_ONLY = ['ruca_label', 'pct_small_town_rural', 'pct_under6_lt100_2024', 'under5_change_pct', 'pct_hispanic_2024', 'pct_nh_black_2024', 'pct_nh_aian_2024'];
// states and districts now carry tract-built Census measures; only the 2016-2024 change in young children is missing for districts
HSM.COUNTY_ONLY = { county: new Set(), state: new Set(['ruca_label']), cd: new Set() };
// what a place card or comparison shows where a measure is not built for that kind of place
HSM.naText = (field) => (field === 'ruca_label' ? 'counties and districts only' : 'county only');
HSM.isNA = (id, field) => HSM.COUNTY_ONLY[HSM.levelOf(id)].has(field);
HSM.rows = (id) => { const d = dash.data(id); return d.status === 'ok' ? (Array.isArray(d.data) ? d.data : (d.data && d.data.rows) || []) : null; };

HSM.select = (fips, zoom) => {
  HSM.selected = fips;
  HSM.program = null;
  if (zoom && HSM.zoomTo) HSM.zoomTo(fips);
  document.querySelectorAll('.hsm-detail').forEach((d) => { d.hidden = !fips; });
  ['map', 'county-name', 'county-small', 'county-facts', 'county-trend', 'trend-note', 'county-programs', 'program-profile',
    'county-sites', 'county-sites-note'].forEach((n) => dash.draw(n));
};
HSM.addCompare = (fips) => {
  if (!fips || HSM.compare.includes(fips)) return;
  HSM.compare = [...HSM.compare, fips].slice(-6);
  dash.draw('compare-table'); dash.draw('compare-pick');
};

// site counts from the county rows: Jan 2017 and Feb 2026 locator
dash.calc('site_totals', {
  inputs: ['counties'],
  title: 'Head Start sites, 2017 and 2026',
  description: 'Sums of county site counts in the Jan 2017 and Feb 2026 locator files; counties that had a site in 2017 and none in 2026; counties with exactly one site in 2026.',
  fn: (counties) => [{
    sites_2017: d3.sum(counties, (r) => +r.sites_2017 || 0),
    sites_2026: d3.sum(counties, (r) => +r.sites_2026 || 0),
    counties_lost_all: counties.filter((r) => (+r.sites_2017 || 0) > 0 && !(+r.sites_2026 > 0)).length,
    counties_one_site: counties.filter((r) => +r.sites_2026 === 1).length,
  }],
});

// funded child slots lost between 2016 and 2026, nationally
dash.calc('slot_drop', {
  inputs: ['nation'],
  title: 'Funded child slots lost, 2016 to 2026',
  description: 'National funded child slots in 2016 minus 2026, and that loss as a share of 2016 slots.',
  fn: (nation) => {
    const rows = Array.isArray(nation) ? nation : (nation && nation.rows) || [];
    const get = (y) => +((rows.find((r) => +r.pir_year === y) || {}).child_slots) || null;
    const a = get(2016), b = get(2026);
    return [{ fewer_slots: a && b ? a - b : null, fewer_share: a && b ? (a - b) / a : null }];
  },
});

// ---------- single values in sentences: data-where="a=1&b=2" (percent-encoded) or data-row ----------
dash.draw('val', (el) => {
  const rows = HSM.rows(el.dataset.source);
  const d = dash.data(el.dataset.source);
  if (!rows) { el.textContent = '—'; if (d.status !== 'loading') el.classList.remove('dash-skeleton'); return; }
  const where = (el.dataset.where || '').split('&').filter(Boolean).map((p) => p.split('=').map(decodeURIComponent));
  const row = el.dataset.row !== undefined ? rows[+el.dataset.row] : rows.find((r) => where.every(([k, v]) => String(r[k]) === v));
  el.textContent = row ? HSM.show(row[el.dataset.field], el.dataset.fmt || 'pct') : 'n/a';
  el.classList.remove('dash-skeleton');
});

// ---------- chart helpers (used inside drawings) ----------
// line chart: rows [{x, ...}], series [{key, label, color}]; years with no data break the line
HSM.lineChart = (el, rows, series, o = {}) => {
  el.replaceChildren();
  const W = el.clientWidth || 340, H = o.height || 220, mg = { t: 12, r: 16, b: 24, l: o.ml || 44 };
  const vals = rows.flatMap((r) => series.map((s) => HSM.num(r[s.key]))).filter((v) => v !== null);
  const x = d3.scaleLinear().domain(o.xDomain || d3.extent(rows, (r) => r.x)).range([mg.l, W - mg.r]);
  const y = d3.scaleLinear().domain([o.yMin ?? 0, Math.max(o.yFloor ?? 0, d3.max(vals) * 1.1)]).nice().range([H - mg.b, mg.t]);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', o.aria || series.map((s) => s.label).join(', '));
  svg.append('g').attr('class', 'grid').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - mg.l - mg.r)).tickFormat('')).select('.domain').remove();
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).tickValues(o.xTicks || [2016, 2019, 2022, 2026]).tickFormat(d3.format('d')));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(d3.format(o.yFormat || '.0%')));
  if (o.ref !== undefined) {
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y(o.ref)).attr('y2', y(o.ref)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    if (o.refLabel) svg.append('text').attr('class', 'reflabel').attr('x', W - mg.r).attr('y', y(o.ref) - 4).attr('text-anchor', 'end').text(o.refLabel);
  }
  series.forEach((s) => {
    const pts = rows.map((r) => ({ x: r.x, v: HSM.num(r[s.key]) }));
    const runs = []; let cur = [];
    pts.forEach((p, i) => { if (p.v === null || (i && p.x - pts[i - 1].x > 1)) { if (cur.length) runs.push(cur); cur = []; } if (p.v !== null) cur.push(p); });
    if (cur.length) runs.push(cur);
    runs.forEach((run) => svg.append('path').datum(run).attr('fill', 'none').style('stroke', s.color).attr('stroke-width', s.width || 2.2)
      .attr('d', d3.line().x((p) => x(p.x)).y((p) => y(p.v))));
    svg.append('g').selectAll('circle').data(pts.filter((p) => p.v !== null)).join('circle').attr('cx', (p) => x(p.x)).attr('cy', (p) => y(p.v)).attr('r', 3).style('fill', s.color);
  });
  if (series.length > 1 || o.legend) {
    const lg = d3.select(el).append('div').attr('class', 'hsm-legendrow');
    series.forEach((s) => { const it = lg.append('span'); it.append('i').style('background', s.color); it.append('span').text(s.label); });
  }
  const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
  svg.append('rect').attr('x', mg.l).attr('y', mg.t).attr('width', W - mg.l - mg.r).attr('height', H - mg.t - mg.b).attr('fill', 'transparent')
    .on('mousemove', (e) => {
      const [px] = d3.pointer(e); const xv = x.invert(px);
      const r = rows.reduce((a, b) => (Math.abs(b.x - xv) < Math.abs(a.x - xv) ? b : a));
      tip.style('display', null).style('left', Math.min(x(r.x) + 10, W - 230) + 'px').style('top', '6px');
      tip.selectAll('*').remove(); tip.append('b').text(r.x);
      series.forEach((s) => tip.append('div').text(`${s.label}: ${HSM.show(r[s.key], s.fmt || o.tipFmt || 'pct')}`));
    })
    .on('mouseleave', () => tip.style('display', 'none'));
};

// horizontal bars: items [{label, ...}], series [{key, label, color, fmt}]
HSM.barsH = (el, items, series, o = {}) => {
  el.replaceChildren();
  const W = el.clientWidth || 340, band = o.band || (series.length > 1 ? 30 : 24);
  const H = 6 + 8 + items.length * band;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', o.aria || 'Bar chart');
  // left margin from the widest label as drawn, so no label is cut
  const probe = svg.append('g').attr('class', 'barlabel');
  items.forEach((it) => probe.append('text').attr('class', 'barlabel').text(it.label));
  const widest = d3.max(probe.selectAll('text').nodes(), (n) => n.getComputedTextLength()) || items.reduce((m, it) => Math.max(m, it.label.length * 6), 0);
  probe.remove();
  const mg = { t: 6, r: 56, b: 8, l: Math.min(widest + 14, W * 0.55) };
  const vals = items.flatMap((it) => series.map((s) => HSM.num(it[s.key]))).filter((v) => v !== null);
  const lo = Math.min(0, d3.min(vals) ?? 0), hi = Math.max(0, d3.max(vals) ?? 0);
  const x = d3.scaleLinear().domain([lo, hi === lo ? 1 : hi]).nice().range([mg.l + (lo < 0 ? 46 : 0), W - mg.r]);   // room for negative value labels left of the bars
  svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', mg.t).attr('y2', H - mg.b).style('stroke', 'var(--cds-chart-axis)');
  const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
  items.forEach((it, i) => {
    const y0 = mg.t + i * band;
    svg.append('text').attr('class', 'barlabel').attr('x', mg.l - 8).attr('y', y0 + band / 2 + 4).attr('text-anchor', 'end').text(it.label);
    const bh = (band - 8) / series.length;
    series.forEach((s, j) => {
      const v = HSM.num(it[s.key]); if (v === null) return;
      const yb = y0 + 4 + j * bh;
      svg.append('rect').attr('x', Math.min(x(0), x(v))).attr('y', yb).attr('width', Math.abs(x(v) - x(0))).attr('height', bh - 1)
        .attr('rx', Math.min(3, (bh - 1) / 2)).attr('ry', Math.min(3, (bh - 1) / 2)).style('fill', s.color)
        .on('mousemove', (e) => {
          const [px, py] = d3.pointer(e, el);
          tip.style('display', null).style('left', Math.min(px + 10, W - 230) + 'px').style('top', (py + 10) + 'px');
          tip.selectAll('*').remove(); tip.append('b').text(it.label);
          tip.append('div').text(`${s.label}: ${HSM.show(v, s.fmt || o.fmt || 'pct')}`);
          if (it.note) tip.append('span').text(it.note);
        }).on('mouseleave', () => tip.style('display', 'none'));
      svg.append('text').attr('class', 'barval').attr('x', v < 0 ? x(v) - 4 : x(v) + 4).attr('y', yb + bh / 2 + 4)
        .attr('text-anchor', v < 0 ? 'end' : 'start').text(HSM.show(v, s.fmt || o.fmt || 'pct'));
    });
  });
  if (series.length > 1) {
    const lg = d3.select(el).append('div').attr('class', 'hsm-legendrow');
    series.forEach((s) => { const it = lg.append('span'); it.append('i').style('background', s.color); it.append('span').text(s.label); });
  }
};

// ---------- controls (listen only; drawings do the writing) ----------
const toggleGroup = (sel, key, draws) => document.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => {
  HSM[key] = b.dataset.series;
  document.querySelectorAll(sel).forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  draws.forEach((n) => dash.draw(n));
}));
toggleGroup('.hsm-tt', 'trendSeries', ['county-trend', 'trend-note']);
toggleGroup('.hsm-wt', 'workSeries', ['ch-work', 'work-note']);
document.querySelectorAll('.hsm-metric').forEach((sel) => sel.addEventListener('change', () => { HSM.metric = sel.value; dash.draw('map'); }));
document.querySelectorAll('.hsm-cdim, .hsm-cmeas').forEach((sel) => sel.addEventListener('change', () => dash.draw('ch-community')));
document.querySelectorAll('.hsm-reset').forEach((b) => b.addEventListener('click', () => HSM.zoomTo && HSM.zoomTo(null)));
// close the place card: clears the selection (the map keeps its zoom); Esc does the same
document.querySelectorAll('.hsm-close').forEach((b) => b.addEventListener('click', () => HSM.select(null)));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && HSM.selected) HSM.select(null); });
document.querySelectorAll('.hsm-add').forEach((b) => b.addEventListener('click', () => HSM.addCompare(HSM.selected)));
document.querySelectorAll('.hsm-clear').forEach((b) => b.addEventListener('click', () => { HSM.compare = []; dash.draw('compare-table'); dash.draw('compare-pick'); }));
HSM.setLevel = (lv) => {
  document.querySelectorAll('.hsm-lv').forEach((x) => x.setAttribute('aria-pressed', x.dataset.series === lv ? 'true' : 'false'));
  if (HSM.level === lv) return;
  HSM.level = lv; HSM.selected = null; HSM.program = null;
  document.querySelectorAll('.hsm-detail').forEach((d) => { d.hidden = true; });
  if (HSM.zoomTo) HSM.zoomTo(null);
  ['map', 'county-name', 'county-small', 'county-facts', 'county-trend', 'trend-note', 'county-programs', 'program-profile',
    'county-sites', 'county-sites-note', 'compare-pick', 'level-note'].forEach((n) => dash.draw(n));
};
document.querySelectorAll('.hsm-lv').forEach((b) => b.addEventListener('click', () => HSM.setLevel(b.dataset.series)));
// charts draw in as they scroll into view: a class on each chart starts its CSS animation (see "scroll-in" in index.html)
(() => {
  const roots = document.querySelectorAll('.hsm');
  const targets = document.querySelectorAll('.hsm-chart, .hsm-map, .hsm-sitemap');
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('IntersectionObserver' in window) || reduce) return;
  roots.forEach((r) => r.classList.add('hsm-anim'));
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('hsm-in'); io.unobserve(e.target); }
  }), { threshold: 0.2, rootMargin: '0px 0px -8% 0px' });
  targets.forEach((t) => io.observe(t));
})();
// the comparison's "add" list has its own geography choice, independent of the map
HSM.compareLevel = HSM.compareLevel || 'county';
document.querySelectorAll('.hsm-cl').forEach((b) => b.addEventListener('click', () => {
  HSM.compareLevel = b.dataset.series;
  document.querySelectorAll('.hsm-cl').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  dash.draw('compare-pick');
}));
// jump-to cards: scroll smoothly to the section (works inside the dashboard viewer, where plain #links may not)
document.querySelectorAll('.hsm-jump-card').forEach((a) => a.addEventListener('click', (e) => {
  const t = document.querySelector(a.getAttribute('href'));
  if (!t) return;
  e.preventDefault();
  t.scrollIntoView({ behavior: 'smooth', block: 'start' });
}));
document.querySelectorAll('.hsm-go').forEach((b) => b.addEventListener('click', () => {
  HSM.setLevel('county');
  HSM.select(b.dataset.fips, true);
  document.querySelectorAll('#explore-map').forEach((m) => m.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}));

})();
