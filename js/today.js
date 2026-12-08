(() => {
// ---------- opening: where Head Start is today (animated site map) ----------
const HSM = window.HSM;
HSM.SITE_CATS = [
  { key: 'hs', label: 'Head Start (preschool) only' },
  { key: 'ehs', label: 'Early Head Start (infants and toddlers) only' },
  { key: 'both', label: 'Both Head Start and Early Head Start' },
  { key: 'migrant', label: 'Migrant and Seasonal' },
  { key: 'aian', label: 'American Indian and Alaska Native' },
];
// hs, ehs, both, migrant, aian: spread across the ramp so the five types stay distinct on the map
const SITE_COLOR = (i) => ['#cc4c02', '#662506', '#fe9929', '#fec44f', '#993404'][i % 5];

// same projections as the county map: us-atlas Albers USA, and the Puerto Rico / USVI inset
const albers = d3.geoAlbersUsa().scale(1300).translate([487.5, 305]);
const inset = d3.geoMercator().scale(2044.35).translate([3269.15, 1154.24]);
const project = (lon, lat) => (lat < 19.2 && lon > -68.5 && lon < -64 ? inset([lon, lat]) : albers([lon, lat]));

// the map shows one snapshot: sites listed Open in the Dec 2, 2026 location file
const SITE_VER = 'v2026c';
HSM.siteMode = HSM.siteMode || 'dots';
const SPIKE_MAX = 1200;      // funded slots at one rounded point that draw a full-height spike
const TITLES = {
  dots: 'Open Head Start service sites, by program type',
  spikes: 'Funded slots at open Head Start service sites, by program type',
};

dash.draw('site-map', {
  mount(el) {
    el.replaceChildren();
    const wrap = d3.select(el).append('div').attr('class', 'hsm-sitemap-wrap');
    const svg = wrap.append('svg').attr('viewBox', '0 0 975 610').attr('role', 'img')
      .attr('aria-label', 'Map of open Head Start service sites across the United States as of Dec 2, 2026, colored by program type, with county borders');
    const canvas = wrap.append('canvas').attr('class', 'hsm-sitecanvas');
    const count = d3.select(el).append('p').attr('class', 'hsm-note hsm-sitecount');
    const legend = d3.select(el).append('div').attr('class', 'hsm-legendrow hsm-sitelegend');
    const tip = d3.select(el).append('div').attr('class', 'hsm-tip').style('display', 'none');
    const m = { svg, canvas, count, legend, tip, built: false, shown: 0, raf: null, started: false, t: d3.zoomIdentity, k: 1 };
    // zoom: the land and county shapes move with an SVG transform, the sites are repainted on the canvas at the new scale
    HSM.mapZoom(el, wrap.node(), (t) => {
      m.t = t;
      if (m.g) m.g.attr('transform', `translate(${t.x / m.k},${t.y / m.k}) scale(${t.k})`);
      if (m.redraw) m.redraw();
    });
    m.play = () => {
      if (!m.set || !m.paint) return;
      cancelAnimationFrame(m.raf);
      m.shown = 0; m.f = 0; m.started = true;
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const total = m.set.pts.length, dur = reduce ? 0 : (m.mode === 'spikes' ? 2200 : 4500), t0 = performance.now();
      m.count.text('');
      const step = (t) => {
        const f = dur ? Math.min(1, (t - t0) / dur) : 1;
        m.f = f;
        m.shown = Math.round(total * (1 - Math.pow(1 - f, 2)));   // fast start, gentle finish
        m.redraw();
        if (f < 1) m.raf = requestAnimationFrame(step);
        else m.count.text(m.countText);
      };
      m.raf = requestAnimationFrame(step);
    };
    HSM.replaySites = m.play;
    // start when the map scrolls into view
    if ('IntersectionObserver' in window) {
      m.io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !m.started && m.set) m.play(); }, { threshold: 0.3 });
      m.io.observe(el);
    }
    return m;
  },
  update(el, m) {
    const geo = dash.data('geo'), sh = dash.data('site_history');
    if (geo.status !== 'ok' || sh.status !== 'ok') {
      if (geo.status === 'error' || sh.status === 'error') { el.classList.remove('dash-skeleton'); m.count.text('The site map failed to load.'); }
      return;
    }
    el.classList.remove('dash-skeleton');
    const rows = Array.isArray(sh.data) ? sh.data : sh.data.rows || [];
    if (!m.built) {
      const g = m.svg.append('g');
      m.g = g;
      const nation = geo.data.find((r) => r.fips === 'nation'), states = geo.data.find((r) => r.fips === 'states');
      if (nation) g.append('path').attr('class', 'hsm-land').attr('d', nation.d);
      geo.data.filter((r) => r.inset).forEach((r) => g.append('path').attr('class', 'hsm-land').attr('d', r.d));
      // county borders: they also catch the pointer, for the county tooltip
      m.ctys = g.append('g').selectAll('path').data(geo.data.filter((r) => r.fips.length === 5)).join('path')
        .attr('class', 'hsm-ctyline').attr('d', (d) => d.d);
      if (states) g.append('path').attr('class', 'hsm-statelines').attr('d', states.d);
      g.append('rect').attr('class', 'hsm-insetbox').attr('x', 840).attr('y', 462).attr('width', 130).attr('height', 70);
      g.append('text').attr('class', 'hsm-insetlabel').attr('x', 968).attr('y', 456).attr('text-anchor', 'end').text('Puerto Rico & USVI, not to scale');
      m.built = true;
    }
    if (m.rowsRef !== rows) {
      m.rowsRef = rows; m.hist = {}; m.order = rows.map((r) => r.v);
      rows.forEach((r) => {
        const pts = [];
        for (let i = 0; i < r.p.length; i += 5) {
          const xy = project(r.p[i], r.p[i + 1]);
          if (xy) pts.push({ x: xy[0], y: xy[1], c: r.p[i + 2], n: r.p[i + 3], s: r.p[i + 4] });
        }
        const byY = pts.filter((p) => p.s > 0).sort((a, b) => a.y - b.y);   // spikes drawn back to front
        m.hist[r.v] = { ...r, pts, byY };
      });
    }
    const set = m.hist[SITE_VER] || m.hist[m.order[m.order.length - 1]];
    const prevMode = m.mode;
    m.set = set;
    m.mode = HSM.siteMode === 'spikes' && set.slots != null ? 'spikes' : 'dots';
    const modeChanged = prevMode && prevMode !== m.mode;
    const title = document.getElementById('site-map-title');
    if (title) title.textContent = TITLES[m.mode];

    // ---- canvas ----
    const W = el.clientWidth || 600, H = W * 610 / 975, dpr = window.devicePixelRatio || 1;
    const cv = m.canvas.node();
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const ctx = cv.getContext('2d');
    const k = W / 975;
    m.k = k;
    if (m.g) m.g.attr('transform', `translate(${m.t.x / k},${m.t.y / k}) scale(${m.t.k})`);
    const colors = HSM.SITE_CATS.map((c, i) => {
      // resolve CSS variables to real colors for the canvas
      const probe = document.createElement('span'); probe.style.color = SITE_COLOR(i); el.append(probe);
      const col = getComputedStyle(probe).color; probe.remove(); return col;
    });
    const r0 = Math.max(1.1, 1.6 * Math.sqrt(k));
    const spikeH = 48 * Math.sqrt(k), spikeW = Math.max(1.2, 1.8 * Math.sqrt(k));
    m.paint = () => {
      const t = m.t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.setTransform(dpr * t.k, 0, 0, dpr * t.k, dpr * t.x, dpr * t.y);
      if (m.mode === 'spikes') {
        // funded slots as spikes: height = slots at the point, the same scale at every date
        const pts = m.set.byY, hs = spikeH / t.k, ws = spikeW / t.k, f = m.f == null ? 1 : m.f;
        ctx.lineWidth = 0.7 / t.k;
        for (let i = 0; i < pts.length; i++) {
          // each spike rises over 40% of the animation, starting in the west and sweeping east
          const p = pts[i], x = p.x * k, y = p.y * k;
          const g = Math.max(0, Math.min(1, (f - 0.6 * p.x / 975) / 0.4)), grow = 1 - Math.pow(1 - g, 3);
          if (grow <= 0) continue;
          const h = hs * Math.min(1, p.s / SPIKE_MAX) * grow;
          ctx.beginPath(); ctx.moveTo(x - ws, y); ctx.lineTo(x, y - h); ctx.lineTo(x + ws, y); ctx.closePath();
          ctx.globalAlpha = 0.35; ctx.fillStyle = colors[p.c]; ctx.fill();
          ctx.globalAlpha = 0.9; ctx.strokeStyle = colors[p.c]; ctx.stroke();
        }
        return;
      }
      const r = r0 / Math.sqrt(t.k), pts = m.set.pts, to = Math.min(m.shown, pts.length);
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < to; i++) {
        const p = pts[i];
        ctx.fillStyle = colors[p.c];
        ctx.beginPath(); ctx.arc(p.x * k, p.y * k, r * (p.n > 1 ? 1.25 : 1), 0, 2 * Math.PI); ctx.fill();
      }
    };
    m.redraw = m.paint;

    // ---- count line and legend ----
    const what = set.status === 'listed' ? 'listed' : 'open';
    m.countText = `${set.label}: ${HSM.fmt.int(set.sites)} sites ${what}` + (set.slots != null ? `, ${HSM.fmt.int(set.slots)} funded slots` : '')
      + '.';
    m.legend.selectAll('*').remove();
    HSM.SITE_CATS.forEach((c, i) => {
      const it = m.legend.append('span');
      it.append('i').style('background', SITE_COLOR(i)).style('border-radius', '50%');
      it.append('span').text(c.label + ': ');
      it.append('b').text(HSM.fmt.int(set.by_cat[i]));
      it.append('span').text(' sites');
    });
    if (m.mode === 'spikes') {
      const key = m.legend.append('span').attr('class', 'hsm-spikekey');
      const ks = key.append('svg').attr('width', 120).attr('height', 34).attr('aria-hidden', 'true');
      [[100, 12], [500, 52], [1000, 92]].forEach(([v, x]) => {
        const h = 30 * Math.min(1, v / SPIKE_MAX);
        ks.append('path').attr('d', `M${x - 3},32 L${x},${32 - h} L${x + 3},32 Z`).attr('fill', 'rgba(153,52,4,.35)').attr('stroke', '#993404').attr('stroke-width', 0.8);
        ks.append('text').attr('x', x + 5).attr('y', 31).attr('font-size', 10).attr('fill', 'currentColor').text(HSM.fmt.int(v));
      });
      key.append('span').text('funded slots at a point (sites within about 5 km combined)');
    }

    // ---- draw: animate when the map first comes into view and when the view is switched; otherwise redraw as is ----
    if (modeChanged) { m.play(); }
    else if (m.started) {
      if (m.f == null || m.f >= 1) { m.shown = set.pts.length; m.f = 1; m.paint(); m.count.text(m.countText); }
    } else {
      m.shown = 0; m.f = 0; m.paint(); m.count.text('');
      const rect = el.getBoundingClientRect();
      if (!('IntersectionObserver' in window) || (rect.top < window.innerHeight && rect.bottom > 0)) m.play();
    }

    // ---- county tooltip: open sites in the county ----
    const names = HSM.byFips ? HSM.byFips('county') : null;
    m.ctys.on('mousemove', function (e, d) {
      d3.select(this).classed('hot', true).raise();
      const [x, y] = d3.pointer(e, el);
      m.tip.style('display', null).style('left', Math.min(x + 12, W - 250) + 'px').style('top', (y + 12) + 'px');
      m.tip.selectAll('*').remove();
      const nm = names && names.get(d.fips) ? names.get(d.fips).label : d.name || d.fips;
      m.tip.append('b').text(nm);
      const c = set.county[d.fips];
      const tot = c ? c.slice(0, 5).reduce((a, b) => a + b, 0) : 0;
      m.tip.append('div').text(tot ? `${HSM.fmt.int(tot)} open site${tot === 1 ? '' : 's'}, Dec 2, 2026` : 'No open Head Start site, Dec 2, 2026');
      if (c) HSM.SITE_CATS.forEach((cat, i) => { if (c[i]) m.tip.append('span').text(`${cat.label}: ${HSM.fmt.int(c[i])}`); });
      if (c && c[5] != null) m.tip.append('span').text(`Funded slots at these sites: ${HSM.fmt.int(c[5])}`);
    }).on('mouseleave', function () { d3.select(this).classed('hot', false); m.tip.style('display', 'none'); });
  },
  unmount(el, m) { cancelAnimationFrame(m.raf); if (m.io) m.io.disconnect(); },
});

document.querySelectorAll('.hsm-replay').forEach((b) => b.addEventListener('click', () => HSM.replaySites && HSM.replaySites()));
document.querySelectorAll('.hsm-sm').forEach((b) => b.addEventListener('click', () => {
  if (HSM.siteMode === b.dataset.series) return;
  HSM.siteMode = b.dataset.series;
  document.querySelectorAll('.hsm-sm').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  dash.draw('site-map');
}));

})();
