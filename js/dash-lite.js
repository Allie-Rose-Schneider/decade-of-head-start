// dash-lite: a small stand-in for the dashboard viewer, so the page runs as a plain static site.
// It loads each dataset from data/, runs the calculations, and calls every drawing on the
// elements that name it (data-draw="..."), again whenever data arrives or the window is resized.
(() => {
  // dataset id -> file in data/ (the ids the page's data-source attributes and scripts use)
  const SOURCES = {
    nation: 'national.json', counties: 'counties.json', geo: 'counties_geo.json', units: 'units.json',
    unit_trends: 'unit_trends.json', units_geo: 'units_geo.json', sites: 'sites_2026_12_cd.json',
    site_points: 'site_points.json', site_history: 'site_points_history.json', serving_now: 'serving_now.json', eligibility: 'eligibility.json',
    county_served: 'county_served.json', ruca_served: 'ruca_served.json', community: 'community.json',
    funding_trend: 'funding_trend.json', funding_mix: 'funding_mix.json', funding_black: 'funding_black.json',
    county_funding: 'county_funding.json', state_funding: 'state_funding.json', region_funding: 'region_funding.json',
    staffing_enrollment: 'staffing_enrollment.json', county_staff: 'county_staff.json', state_staff: 'state_staff.json',
    workforce_detail: 'workforce_detail.json', programs: 'programs_2026.json', profiles: 'program_profiles.json',
    trends: 'trends.csv',
  };
  const store = {};      // id -> { status, data }
  const calcs = {};      // id -> { inputs, fn }
  const draws = {};      // name -> function(el) or { mount, update, unmount }
  const mounted = new WeakMap();
  const rowsOf = (d) => (Array.isArray(d) ? d : (d && d.rows) || []);

  // CSV: numbers become numbers, except ids (FIPS codes keep their leading zeros)
  const parseCsv = (text) => d3.csvParse(text, (r) => {
    for (const k in r) if (!/fips|_id$|^geo_id$/.test(k) && r[k] !== '' && !isNaN(+r[k])) r[k] = +r[k];
    else if (r[k] === '') r[k] = null;
    return r;
  });

  const runCalcs = () => {
    for (const [id, c] of Object.entries(calcs)) {
      const ins = c.inputs.map((i) => store[i]);
      if (ins.some((d) => !d || d.status === 'error')) { if (ins.some((d) => d && d.status === 'error')) store[id] = { status: 'error' }; continue; }
      if (ins.some((d) => d.status !== 'ok')) continue;
      try { store[id] = { status: 'ok', data: c.fn(...ins.map((d) => rowsOf(d.data))) }; }
      catch (e) { console.error('calc', id, e); store[id] = { status: 'error' }; }
    }
  };

  const render = (name) => {
    const d = draws[name]; if (!d) return;
    document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
      try {
        if (typeof d === 'function') d(el);
        else {
          if (!mounted.has(el)) mounted.set(el, d.mount ? d.mount(el) : {});
          d.update(el, mounted.get(el));
        }
      } catch (e) { console.error('draw', name, e); }
    });
  };
  let queued = false;
  const renderAll = () => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => { queued = false; runCalcs(); Object.keys(draws).forEach(render); });
  };

  window.dash = {
    data: (id) => store[id] || { status: 'loading' },
    calc: (id, def) => { calcs[id] = def; store[id] = store[id] || { status: 'loading' }; renderAll(); },
    draw: (name, def) => { if (def) draws[name] = def; renderAll(); },
  };

  // load every dataset
  Object.entries(SOURCES).forEach(([id, file]) => {
    store[id] = { status: 'loading' };
    fetch('data/' + file)
      .then((r) => { if (!r.ok) throw new Error(r.status + ' ' + file); return file.endsWith('.csv') ? r.text().then(parseCsv) : r.json(); })
      .then((data) => { store[id] = { status: 'ok', data }; })
      .catch((e) => { console.error('data', id, e); store[id] = { status: 'error' }; })
      .finally(renderAll);
  });

  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(renderAll, 150); });
})();
