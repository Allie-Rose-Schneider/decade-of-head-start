(() => {
// ---------- explore: county map, county panel, program profiles, comparison ----------
const HSM = window.HSM;

dash.draw('map', {
  mount(el) {
    el.replaceChildren();
    const svg = d3.select(el).append('svg').attr('viewBox', '0 0 975 610').attr('role', 'img')
      .attr('aria-label', 'Map of US counties colored by the selected Head Start measure');
    const g = svg.append('g');
    // swipe comparison: a second copy of the shapes, colored by the second measure, shown right of the bar
    const clipId = 'hsm-swipe-clip';
    const clipRect = svg.append('defs').append('clipPath').attr('id', clipId).append('rect').attr('y', 0).attr('height', 610);
    const g2wrap = svg.append('g').attr('class', 'hsm-swipe-layer').attr('clip-path', `url(#${clipId})`).style('pointer-events', 'none');
    const g2 = g2wrap.append('g');
    const bar = svg.append('g').attr('class', 'hsm-swipe-bar').style('display', 'none');
    bar.append('line').attr('y1', 0).attr('y2', 610).attr('class', 'hsm-swipe-line');
    bar.append('rect').attr('class', 'hsm-swipe-hit').attr('x', -14).attr('width', 28).attr('y', 0).attr('height', 610);
    const knob = bar.append('g').attr('class', 'hsm-swipe-knob').attr('transform', 'translate(0,305)')
      .attr('tabindex', 0).attr('role', 'slider').attr('aria-label', 'Slide to compare the two measures')
      .attr('aria-valuemin', 0).attr('aria-valuemax', 100);
    knob.append('circle').attr('r', 17);
    knob.append('path').attr('d', 'M-5,-6 L-11,0 L-5,6 M5,-6 L11,0 L5,6');
    const lab = svg.append('g').attr('class', 'hsm-swipe-labels').style('display', 'none');
    lab.append('text').attr('class', 'l').attr('x', 10).attr('y', 22);
    lab.append('text').attr('class', 'r').attr('x', 965).attr('y', 22).attr('text-anchor', 'end');
    const legend = d3.select(el).append('svg').attr('class', 'hsm-legend').attr('viewBox', '0 0 460 46');
    const legend2 = d3.select(el).append('svg').attr('class', 'hsm-legend hsm-legend2').attr('viewBox', '0 0 460 46').style('display', 'none');
    const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
    const zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[0, 0], [975, 610]])
      .on('zoom', (e) => { g.attr('transform', e.transform); g2.attr('transform', e.transform); });
    svg.call(zoom);
    HSM.swipeX = HSM.swipeX == null ? 487.5 : HSM.swipeX;
    const setSplit = (x) => {
      HSM.swipeX = Math.max(0, Math.min(975, x));
      clipRect.attr('x', HSM.swipeX).attr('width', 975 - HSM.swipeX);
      bar.attr('transform', `translate(${HSM.swipeX},0)`);
      knob.attr('aria-valuenow', Math.round(HSM.swipeX / 9.75));
    };
    setSplit(HSM.swipeX);
    bar.call(d3.drag().container(svg.node()).on('drag', (e) => setSplit(e.x)));
    knob.on('keydown', (e) => {
      const step = e.shiftKey ? 97.5 : 24.4;
      if (e.key === 'ArrowLeft') { setSplit(HSM.swipeX - step); e.preventDefault(); }
      if (e.key === 'ArrowRight') { setSplit(HSM.swipeX + step); e.preventDefault(); }
    });
    HSM.zoomTo = (fips) => {
      if (!fips) { svg.transition().duration(600).call(zoom.transform, d3.zoomIdentity); return; }
      const node = g.select(`path.cty[data-fips="${fips}"]`).node();
      if (!node) return;
      const b = node.getBBox();
      const k = Math.min(10, 0.35 / Math.max(b.width / 975, b.height / 610));
      svg.transition().duration(750).call(zoom.transform,
        d3.zoomIdentity.translate(975 / 2, 610 / 2).scale(k).translate(-(b.x + b.width / 2), -(b.y + b.height / 2)));
    };
    return { svg, g, g2, bar, lab, legend, legend2, tip, built: false };
  },
  update(el, m) {
    const lv = HSM.level, geo = dash.data('geo'), ug = dash.data('units_geo'), cs = dash.data(lv === 'county' ? 'counties' : 'units');
    const need = lv === 'county' ? [geo, cs] : [geo, ug, cs];
    if (need.some((d) => d.status !== 'ok')) {
      if (need.some((d) => d.status === 'error')) { el.classList.remove('dash-skeleton'); m.g.selectAll('*').remove(); m.g.append('text').attr('x', 20).attr('y', 40).text('The map data failed to load.'); m.level = null; }
      return;
    }
    el.classList.remove('dash-skeleton');
    const idx = HSM.byFips(), metric = HSM.METRICS[HSM.metric], col = HSM.metric, scale = HSM.scale(metric);
    const na = HSM.COUNTY_ONLY[lv].has(col);
    if (m.level !== lv) {
      // shapes for the chosen geography: counties, states, or 120th Congress districts
      m.g.selectAll('*').remove(); m.g2.selectAll('*').remove();
      const shapes = lv === 'county' ? geo.data.filter((r) => r.fips.length === 5)
        : ug.data.filter((r) => r.fips.startsWith(lv === 'state' ? 'st' : 'cd'));
      m.g.selectAll('path.cty').data(shapes, (d) => d.fips).join('path')
        .attr('class', 'cty').attr('data-fips', (d) => d.fips).attr('d', (d) => d.d);
      const states = geo.data.find((r) => r.fips === 'states');
      if (states) m.g.append('path').attr('class', 'states').attr('d', states.d);
      m.g2.selectAll('path.cty').data(shapes, (d) => d.fips).join('path').attr('class', 'cty').attr('d', (d) => d.d);
      if (states) m.g2.append('path').attr('class', 'states').attr('d', states.d);
      m.g.append('rect').attr('class', 'inset-box').attr('x', 840).attr('y', 462).attr('width', 130).attr('height', 70);
      m.g.append('text').attr('class', 'inset-label').attr('x', 968).attr('y', 456).attr('text-anchor', 'end').text('Puerto Rico & USVI, not to scale');
      m.level = lv;
    }
    const tip = m.tip;
    // optional second measure for the swipe comparison
    const col2 = HSM.metric2 && HSM.METRICS[HSM.metric2] && HSM.metric2 !== col ? HSM.metric2 : null;
    const metric2 = col2 ? HSM.METRICS[col2] : null, scale2 = col2 ? HSM.scale(metric2) : null;
    const na2 = col2 ? HSM.COUNTY_ONLY[lv].has(col2) : false;
    const valText = (mt, c, isNa, r) => { const v = r ? HSM.num(r[c]) : null; return isNa ? 'county view only' : v === null ? 'no data' : HSM.fmt[mt.fmt](v); };
    m.g.selectAll('path.cty')
      .attr('fill', (d) => { const r = idx.get(d.fips); const v = r && !na ? HSM.num(r[col]) : null; return v === null ? HSM.NOSITE : scale(v); })
      .classed('sel', (d) => d.fips === HSM.selected)
      .on('mousemove', (e, d) => {
        const r = idx.get(d.fips);
        const [x, y] = d3.pointer(e, el);
        tip.style('display', null).style('left', Math.min(x + 12, el.clientWidth - 250) + 'px').style('top', (y + 12) + 'px');
        tip.selectAll('*').remove();
        tip.append('b').text(r ? r.label : d.name);
        tip.append('div').text(`${metric.legend}: ${valText(metric, col, na, r)}`);
        if (col2) tip.append('div').text(`${metric2.legend}: ${valText(metric2, col2, na2, r)}`);
        if (r && r.child_slots_2026 !== null) tip.append('span').text(`Child slots, 2026: ${HSM.fmt.int(r.child_slots_2026)}`);
        if (r && r.small) tip.append('span').text('Fewer than 50 child slots: rates swing on a few children');
        tip.append('span').text('Click for details');
      })
      .on('mouseleave', () => tip.style('display', 'none'))
      .on('click', (e, d) => HSM.select(d.fips, false));
    m.g.select('path.states').raise();
    m.g2.selectAll('path.cty')
      .attr('fill', (d) => { if (!col2) return 'none'; const r = idx.get(d.fips); const v = r && !na2 ? HSM.num(r[col2]) : null; return v === null ? HSM.NOSITE : scale2(v); })
      .classed('sel', (d) => d.fips === HSM.selected);
    m.g2.select('path.states').raise();
    const on2 = !!col2;
    m.g2.style('display', on2 ? null : 'none');
    m.bar.style('display', on2 ? null : 'none');
    m.lab.style('display', on2 ? null : 'none');
    m.legend2.style('display', on2 ? null : 'none');
    m.lab.select('text.l').text('◀ ' + HSM.shortName(col));
    m.lab.select('text.r').text(on2 ? HSM.shortName(col2) + ' ▶' : '');
    HSM.drawLegend(m.legend, metric, na, on2 ? 'Left: ' : '');
    if (on2) HSM.drawLegend(m.legend2, metric2, na2, 'Right: ');
  },
});

// a color legend for one map measure; prefix says which side of the swipe bar it belongs to
HSM.drawLegend = (L, metric, na, prefix) => {
  L.selectAll('*').remove();
  if (na) { L.append('text').attr('x', 10).attr('y', 24).text(`${prefix}${metric.legend}: county view only (county Census data)`); return; }
  const w = 300, x0 = 10, steps = 60, lo = metric.domain[0], hi = metric.domain[metric.domain.length - 1];
  const scale = HSM.scale(metric);
  d3.range(steps).forEach((i) => {
    const f = i / (steps - 1), v = metric.type === 'log' ? lo * Math.pow(hi / lo, f) : lo + (hi - lo) * f;
    L.append('rect').attr('x', x0 + (w * i) / steps).attr('y', 16).attr('width', w / steps + 0.5).attr('height', 10).attr('fill', scale(v));
  });
  const t = L.append('text').attr('x', x0).attr('y', 11);
  if (prefix) t.append('tspan').style('font-weight', 700).text(prefix);
  t.append('tspan').text(metric.legend);
  const ticks = metric.type === 'div' ? metric.domain : metric.type === 'log' ? [lo, Math.sqrt(lo * hi), hi] : [lo, (lo + hi) / 2, hi];
  ticks.forEach((tk, i) => L.append('text').attr('x', x0 + w * HSM.legendPos(metric, tk)).attr('y', 40)
    .attr('text-anchor', i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle').text(HSM.fmt[metric.fmt](tk)));
  if (metric.mark != null) HSM.markKey(L, x0 + w * HSM.legendPos(metric, metric.mark));
  HSM.noSiteKey(L, 'No Head Start data');
};
// short side labels on the map itself: the measure's name from the menu, cut before any comma or colon
HSM.shortName = (col) => {
  const o = document.querySelector(`.hsm-metric option[value="${col}"]`);
  const t = o ? o.textContent : (HSM.METRICS[col] || {}).legend || col;
  const s = t.split(/[:,(]/)[0].trim();
  return s.length > 44 ? s.slice(0, 42) + '…' : s;
};
document.querySelectorAll('.hsm-metric2').forEach((sel) => {
  // the second menu offers the same measures as the first
  const first = document.querySelector('.hsm-metric');
  if (first && sel.options.length <= 1) first.querySelectorAll('optgroup').forEach((og) => sel.append(og.cloneNode(true)));
  sel.value = HSM.metric2 || '';
  sel.addEventListener('change', () => { HSM.metric2 = sel.value || null; dash.draw('map'); });
});

// ---------- find a place by typing: any county, state or district, whatever the map shows ----------
// the suggestion list is a drawing; the box itself is plain HTML that a listener reads
dash.draw('place-list', (list) => {
  const c = HSM.rows('counties'), u = HSM.rows('units');
  if (!c || !u) { list.replaceChildren(); return; }
  if (HSM._placeRows !== c || HSM._placeUnits !== u) {
    const abbr = new Map(c.map((r) => [r.county_fips.slice(0, 2), r.state]));
    const names = new Map();
    c.filter((r) => r.label).forEach((r) => names.set(r.label, r.county_fips));
    u.forEach((r) => {
      if (r.level === 'state') names.set(r.label, r.county_fips);
      else {
        const d = r.county_fips.slice(4), ab = abbr.get(r.county_fips.slice(2, 4)) || '';
        names.set(`${r.label} (${ab}-${d === '00' || d === '98' ? 'AL' : +d})`, r.county_fips);
      }
    });
    HSM._placeNames = names; HSM._placeRows = c; HSM._placeUnits = u;
  }
  list.replaceChildren(...[...HSM._placeNames.keys()].sort().map((n) => new Option(n)));
});
dash.draw('place-msg', (el) => { el.textContent = HSM._placeMsg || ''; });
document.querySelectorAll('.hsm-place').forEach((input) => {
  const go = () => {
    const v = input.value.trim(); if (!v || !HSM._placeNames) return;
    const n = HSM._placeNames, low = v.toLowerCase();
    // exact name, then a district code like "CA-12" or "ca12", then the first name that starts with or contains what was typed
    let id = n.get(v);
    if (!id) {
      const code = low.replace(/\s+/g, '').match(/^([a-z]{2})-?(\d{1,2}|al)$/);
      const keys = [...n.keys()];
      const hit = code ? keys.find((k) => k.toLowerCase().endsWith(`(${code[1]}-${code[2] === 'al' ? 'al' : +code[2]})`))
        : keys.find((k) => k.toLowerCase().startsWith(low)) || keys.find((k) => k.toLowerCase().includes(low));
      id = hit && n.get(hit);
    }
    HSM._placeMsg = id ? '' : `No county, state, or district matches “${v}”.`;
    dash.draw('place-msg');
    if (!id) return;
    const switching = HSM.level !== HSM.levelOf(id);
    HSM.setLevel(HSM.levelOf(id));
    // give the map a moment to draw the new shapes before zooming to one
    if (switching) setTimeout(() => HSM.select(id, true), 120); else HSM.select(id, true);
  };
  input.addEventListener('change', go);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
});

// ---------- the selected county ----------
const selRow = () => (HSM.selected ? HSM.rowById(HSM.selected) : null);

dash.draw('county-name', (el) => { const r = selRow(); el.textContent = r ? r.label : `Click a ${HSM.UNIT_LEVELS[HSM.level].word} on the map`; });
dash.draw('level-note', (el) => {
  el.textContent = HSM.level === 'cd'
    ? 'Congressional districts in effect for the 2026 elections (120th Congress, Census TIGER/Line 2026). Nine states redrew their maps for 2026; Missouri uses its 2022 map. Sites are placed in districts by their own location; Census measures are built from census tracts. For the change in children under 5, the 2016 estimates are moved from 2010 tracts onto 2020 tracts by area first.'
    : HSM.level === 'state' ? 'States add up the same program, site, and Census tract data as the county map.' : '';
});
dash.draw('county-small', (el) => { const r = selRow(); el.textContent = r && r.small ? 'Fewer than 50 child slots: rates move a lot with a few children.' : ''; });

const GROUPS = {
  access: [
    ['fill_rate_2026', 'pct', 'Enrollment rate, 2026'],
    ['fill_rate_it_2026', 'pct', 'Enrollment rate, infants and toddlers'],
    ['fill_rate_pre_2026', 'pct', 'Enrollment rate, preschool'],
    ['child_slots_2026', 'int', 'Child slots, 2026'],
    ['slot_change_pct', 'spct', 'Slots vs 2016'],
    ['it_per100_poor_2026', 'num1', 'EHS slots per 100 infants/toddlers in poverty'],
    ['pre_per100_poor_2026', 'num1', 'HS Preschool slots per 100 3-4-year-olds in poverty'],
  ],
  community: [
    ['children_under6_2024', 'int', 'Population of children under 6'],
    ['children_under3_2024', 'int', 'Population of infants/toddlers (under 3)'],
    ['children_3_4_2024', 'int', 'Population of preschool-age children (3-4)'],
    ['ruca_label', 'text', 'Rural-urban type (USDA RUCA)'],
    ['pct_small_town_rural', 'pct', 'Residents in small-town or rural areas'],
    ['pct_under6_lt100_2024', 'pct', 'Children under 6 in poverty'],
    ['under5_change_pct', 'spct', 'Change in population of children under age 5, 2016–2024'],
    ['pct_hispanic_2024', 'pct', 'Share of residents who are Hispanic'],
    ['pct_nh_black_2024', 'pct', 'Share of residents who are Black'],
    ['pct_nh_aian_2024', 'pct', 'Share of residents who are American Indian or Alaska Native'],
  ],
  sites: [
    ['sites_sep_2024', 'int', 'Open sites listed, Sep 2024'],
    ['closures_since_2024', 'int', 'Closed since Sep 2024'],
    ['openings_since_2024', 'int', 'New sites opened since Sep 2024'],
    ['sites_open_dec2026', 'int', 'Sites open, Dec 2, 2026'],
    ['closure_rate_since_2024', 'pct', 'Share of Sep 2024 sites closed'],
    ['site_change_pct', 'spct', 'Change in sites listed since Jan 2017'],
  ],
  workforce: [
    ['hs_teacher_pay_2026', 'money', 'Head Start teacher annual salary (state average)'],
    ['ehs_teacher_pay_2026', 'money', 'Early Head Start teacher annual salary (state average)'],
    ['kindergarten_teacher_wage_2026', 'money', 'Local kindergarten teacher annual salary'],
    ['childcare_worker_wage_2026', 'money', 'Local child care worker annual salary'],
    ['local_gap_2026', 'cents', 'HS pay for every $1 of local kindergarten pay'],
    ['local_gap_ehs_2026', 'cents', 'EHS pay for every $1 of local kindergarten pay'],
    ['pos_vacant_2026', 'pct1', 'Positions vacant 3+ months, 2026'],
    ['teacher_turnover_2026', 'pct', 'Teacher turnover, 2026'],
  ],
};
HSM.GROUPS = GROUPS;

dash.draw('county-facts', (el) => {
  el.replaceChildren();
  const r = selRow();
  if (!r) return;
  (GROUPS[el.dataset.group] || []).forEach(([field, fmt, label]) => {
    const box = d3.select(el).append('div').attr('class', 'hsm-fact');
    box.append('div').attr('class', 'v').attr('data-source', HSM.srcOf(r.county_fips)).attr('data-field', field)
      .attr('data-where', 'county_fips=' + r.county_fips).text(HSM.isNA(r.county_fips, field) ? HSM.naText(field) : HSM.show(r[field], fmt));
    box.append('div').attr('class', 'l').text(label);
  });
});

HSM.SERIES = {
  fill: { col: 'fill_rate', label: 'Enrollment rate', floor: 1.1, ref: 0.97, fmt: 'pct',
    note: 'Children enrolled at year end ÷ child slots. Dashed line: the 97% full-enrollment standard. No PIR in 2020.' },
  vac: { col: 'staffing_pressure', label: 'Positions vacant 3+ months', floor: 0.1, fmt: 'pct1',
    note: 'Vacancies open 3+ months ÷ (staff + those vacancies). Before 2021 PIR counted teacher vacancies only. No PIR in 2020.' },
  turn: { col: 'teacher_turnover', label: 'Teacher turnover', floor: 0.3, fmt: 'pct',
    note: 'Classroom teachers who left during the year ÷ classroom teachers. Not asked in 2021; no PIR in 2020.' },
};
dash.draw('trend-note', (el) => { el.textContent = HSM.selected ? HSM.SERIES[HSM.trendSeries].note : ''; });
dash.draw('county-trend', (el) => {
  el.replaceChildren();
  if (!HSM.selected) return;
  const tsrc = HSM.levelOf(HSM.selected) === 'county' ? 'trends' : 'unit_trends', tkey = tsrc === 'trends' ? 'county_fips' : 'geo_id';
  const t = HSM.rows(tsrc);
  if (!t) { el.textContent = dash.data(tsrc).status === 'error' ? 'The trend data failed to load.' : '—'; return; }
  const S = HSM.SERIES[HSM.trendSeries];
  const rows = t.filter((r) => r[tkey] === HSM.selected).map((r) => ({ x: +r.pir_year, v: HSM.num(r[S.col]) })).sort((a, b) => a.x - b.x);
  if (!rows.some((d) => d.v !== null)) { el.textContent = `No ${S.label.toLowerCase()} data for this ${HSM.UNIT_LEVELS[HSM.levelOf(HSM.selected)].word}.`; return; }
  HSM.lineChart(el, rows, [{ key: 'v', label: S.label, color: HSM.colors[0], fmt: S.fmt }],
    { height: 170, yFloor: S.floor, ref: S.ref, xDomain: [2016, 2026], aria: S.label + ' by year' });
});

// programs based in the county; click a row for who it serves
dash.draw('county-programs', (tb) => {
  tb.replaceChildren();
  if (!HSM.selected) return;
  const p = HSM.rows('programs');
  const msg = (t) => { const td = tb.insertRow().insertCell(); td.colSpan = 4; td.className = 'hsm-muted'; td.textContent = t; };
  if (!p) { msg(dash.data('programs').status === 'error' ? 'Program data failed to load.' : '—'); return; }
  // a state or district lists the programs whose slots sit mostly there (program_keys in units.json)
  const u = HSM.levelOf(HSM.selected) === 'county' ? null : selRow();
  const keys = u ? new Set((u.program_keys || '').split('|')) : null;
  const rows = p.filter((r) => (keys ? keys.has(r.program_key) : r.main_county === HSM.selected)).sort((a, b) => (b.child_slots || 0) - (a.child_slots || 0));
  const word = HSM.UNIT_LEVELS[HSM.levelOf(HSM.selected)].word;
  if (!rows.length) { msg(`No program is based mainly in this ${word}; programs from neighboring areas serve it.`); return; }
  rows.forEach((r) => {
    const tr = tb.insertRow(); tr.dataset.key = r.program_key; tr.className = 'hsm-click' + (r.program_key === HSM.program ? ' sel' : '');
    tr.tabIndex = 0;
    const name = r.program_name && r.program_name !== r.grantee ? `${r.grantee} — ${r.program_name}` : r.grantee;
    tr.insertCell().textContent = name;
    tr.insertCell().textContent = r.program_type;
    const s = tr.insertCell(); s.className = 'n'; s.textContent = HSM.show(r.child_slots, 'int');
    const fr = tr.insertCell(); fr.className = 'n'; fr.textContent = HSM.show(r.fill_rate, 'pct');
    const pick = () => { HSM.program = r.program_key; dash.draw('county-programs'); dash.draw('program-profile'); };
    tr.onclick = pick; tr.onkeydown = (e) => { if (e.key === 'Enter') pick(); };
  });
});

dash.draw('program-profile', (el) => {
  el.replaceChildren();
  if (!HSM.selected || !HSM.program) return;
  const pr = HSM.rows('profiles'), pg = HSM.rows('programs');
  if (!pr || !pg) { el.textContent = dash.data('profiles').status === 'error' ? 'Program profiles failed to load.' : '—'; return; }
  const r = pr.find((x) => x.program_key === HSM.program), info = pg.find((x) => x.program_key === HSM.program);
  const box = d3.select(el);
  box.append('div').attr('class', 'hsm-ptitle').text(info ? `${info.grantee}${info.program_name && info.program_name !== info.grantee ? ' — ' + info.program_name : ''} (${info.program_type})` : HSM.program);
  if (!r) { box.append('p').attr('class', 'hsm-note').text('This program did not report who it serves in the 2026 PIR.'); return; }
  const mark = (sel, field, fmt) => sel.attr('data-source', 'profiles').attr('data-field', field).attr('data-where', 'program_key=' + r.program_key).text(HSM.show(r[field], fmt));
  const p1 = box.append('p').attr('class', 'hsm-note'); p1.append('span').text('Children served in program year 2026: ');
  mark(p1.append('b'), 'children_served', 'int');
  box.append('div').attr('class', 'hsm-plabel').text('Race and ethnicity of children served');
  const races = [['pct_hispanic', 'Hispanic (any race)'], ['pct_black', 'Black'], ['pct_white', 'White'], ['pct_aian', 'American Indian / Alaska Native'],
    ['pct_asian', 'Asian'], ['pct_nhpi', 'Native Hawaiian / Pacific Islander'], ['pct_other_multi', 'Multiracial or other']];
  const bars = box.append('div').attr('class', 'hsm-pbars');
  races.forEach(([f, l]) => {
    const v = HSM.num(r[f]); const row = bars.append('div').attr('class', 'hsm-pbar');
    row.append('span').attr('class', 'k').text(l);
    row.append('span').attr('class', 't').append('i').style('width', `${Math.max(0, Math.min(1, v || 0)) * 100}%`).style('background', HSM.colors[0]);
    mark(row.append('span').attr('class', 'n'), f, 'pct');
  });
  const facts = [['pct_dll', 'Dual language learners'], ['pct_spanish_home', 'Spanish spoken at home'], ['pct_disability', 'With a disability (IEP or IFSP)'],
    ['pct_homeless_served', 'Experienced homelessness'], ['pct_foster', 'In foster care']];
  const elig = [['share_income_below_100fpl', 'Income below the poverty line'], ['share_public_assistance', 'Public assistance (TANF, SSI, SNAP)'],
    ['share_foster_care', 'Foster care'], ['share_homeless', 'Homelessness'], ['share_income_100_130fpl', 'Income 100-130% of poverty'],
    ['share_other_need_over_income', 'Over income, other need']];
  [['Children', facts], ['How families qualified (share of enrollees)', elig]].forEach(([title, list]) => {
    box.append('div').attr('class', 'hsm-plabel').text(title);
    const g = box.append('div').attr('class', 'hsm-facts hsm-small');
    list.forEach(([f, l]) => { const b = g.append('div').attr('class', 'hsm-fact'); mark(b.append('div').attr('class', 'v'), f, 'pct'); b.append('div').attr('class', 'l').text(l); });
  });
});

// service sites physically in the county, whoever runs them
const countySites = () => {
  const s = HSM.rows('sites');
  if (!HSM.selected || !s) return null;
  const order = { Open: 0, 'Not Reported': 1, Closed: 2 };
  const lv = HSM.levelOf(HSM.selected), id = HSM.selected;
  const inUnit = lv === 'county' ? (r) => r.county_fips === id : lv === 'state' ? (r) => (r.county_fips || '').slice(0, 2) === id.slice(2) : (r) => r.cd === id;
  return s.filter(inUnit).sort((a, b) => (order[a.status] - order[b.status]) || ((b.slots || 0) - (a.slots || 0)));
};
dash.draw('county-sites-note', (el) => {
  if (!HSM.selected) { el.textContent = ''; return; }
  const rows = countySites();
  if (!rows) { el.textContent = dash.data('sites').status === 'error' ? 'Site data failed to load.' : '—'; return; }
  const open = rows.filter((r) => r.status === 'Open').length, ops = new Set(rows.map((r) => r.operator)).size;
  const word = HSM.UNIT_LEVELS[HSM.levelOf(HSM.selected)].word;
  el.textContent = rows.length
    ? `${rows.length} site${rows.length === 1 ? '' : 's'} (${open} open) run by ${ops} organization${ops === 1 ? '' : 's'}. Some may belong to programs based in another ${word}.`
    : `No Head Start service site is located in this ${word}; children here may be served by home visitors or by sites nearby.`;
});
dash.draw('county-sites', (tb) => {
  tb.replaceChildren();
  const rows = countySites();
  if (!rows) return;
  rows.forEach((r) => {
    const tr = tb.insertRow(); tr.dataset.key = r.site_key;
    tr.insertCell().textContent = r.city ? `${r.site_name} (${r.city})` : r.site_name;
    tr.insertCell().textContent = r.operator || '';
    tr.insertCell().textContent = r.types || '';
    const s = tr.insertCell(); s.className = 'n'; s.textContent = HSM.show(r.slots, 'int');
    const st = tr.insertCell(); st.textContent = r.status;
    st.className = r.status === 'Closed' ? 'hsm-status-closed' : r.status === 'Not Reported' ? 'hsm-status-nr' : '';
  });
});

// ---------- compare counties ----------
dash.draw('compare-pick', (sel) => {
  const lv = HSM.compareLevel || 'county', L = HSM.UNIT_LEVELS[lv], c = HSM.rows(lv === 'county' ? 'counties' : 'units');
  if (!c) { sel.replaceChildren(new Option(`Loading ${L.plural}…`, '')); return; }
  if (sel._built !== c || sel._level !== lv) {
    const opts = c.filter((r) => (lv === 'county' || r.level === lv) && r.child_slots_2026 !== null)
      .sort((a, b) => (lv === 'county' ? a.state + a.label : a.county_fips).localeCompare(lv === 'county' ? b.state + b.label : b.county_fips));
    sel.replaceChildren(new Option(`Add a ${L.word}…`, ''), ...opts.map((r) => new Option(r.label, r.county_fips)));
    sel._built = c; sel._level = lv;
  }
  sel.value = '';
  sel.onchange = () => { if (sel.value) HSM.addCompare(sel.value); };
});

dash.draw('compare-table', (el) => {
  el.replaceChildren();
  if (!HSM.byFips('county')) { el.textContent = '—'; return; }
  // counties, states and districts can sit side by side
  const cols = HSM.compare.map((f) => HSM.rowById(f)).filter(Boolean);
  if (!cols.length) { const p = document.createElement('p'); p.className = 'hsm-note'; p.textContent = 'Nothing added yet. Use “Add to comparison” in the panel beside the map, or pick a place above.'; el.append(p); return; }
  const t = d3.select(el).append('table').attr('class', 'hsm-table hsm-ctable');
  const hr = t.append('thead').append('tr');
  hr.append('th').text('');
  cols.forEach((r) => {
    const th = hr.append('th').attr('class', 'n');
    th.append('div').text(r.label);
    th.append('button').attr('type', 'button').attr('class', 'hsm-x').attr('aria-label', `Remove ${r.label}`).text('Remove')
      .on('click', () => { HSM.compare = HSM.compare.filter((f) => f !== r.county_fips); dash.draw('compare-table'); });
  });
  const body = t.append('tbody');
  [['Access for children', [...GROUPS.access]], ['Community', GROUPS.community], ['Sites and availability', GROUPS.sites], ['Teacher salaries, vacancies, and turnover', GROUPS.workforce]]
    .forEach(([title, list]) => {
      body.append('tr').attr('class', 'grp').append('td').attr('colspan', cols.length + 1).text(title);
      list.forEach(([field, fmt, label]) => {
        const tr = body.append('tr');
        tr.append('td').text(label);
        const vals = cols.map((r) => (HSM.isNA(r.county_fips, field) ? null : HSM.num(r[field])));
        const hi = d3.max(vals), lo = d3.min(vals);
        cols.forEach((r, i) => {
          tr.append('td').attr('class', 'n' + (cols.length > 1 && vals[i] !== null && hi !== lo ? (vals[i] === hi ? ' hi' : vals[i] === lo ? ' lo' : '') : ''))
            .attr('data-source', HSM.srcOf(r.county_fips)).attr('data-field', field).attr('data-where', 'county_fips=' + r.county_fips)
            .text(HSM.isNA(r.county_fips, field) ? HSM.naText(field) : HSM.show(r[field], fmt));
        });
      });
    });
});

})();
