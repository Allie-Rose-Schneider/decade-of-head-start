(() => {
// ---------- workforce detail: staff by role, why education staff left ----------
(() => {
  const H = window.HSM;
  const wdRows = () => {
    const r = H.rows('workforce_detail');
    return r ? r.map((d) => ({ ...d, x: +d.pir_year })).sort((a, b) => a.x - b.x) : null;
  };
  const wait = (el) => {
    const d = dash.data('workforce_detail');
    el.replaceChildren();
    el.textContent = d.status === 'error' ? 'The workforce data failed to load.' : '—';
  };

  // classroom teachers by role, 2016-2026
  dash.draw('ch-roles', (el) => {
    const rows = wdRows();
    if (!rows) { wait(el); return; }
    H.lineChart(el, rows, [
      { key: 'pre_teachers', label: 'Preschool lead teachers', color: '#fe9929', fmt: 'int' },
      { key: 'pre_assistants', label: 'Preschool assistant teachers', color: '#fec44f', fmt: 'int' },
      { key: 'it_teachers', label: 'Infant and toddler teachers', color: '#662506', fmt: 'int' },
    ], { yFormat: '.2s', tipFmt: 'int', aria: 'Head Start teachers by role, 2016-2026' });
  });

  // teacher pay as a share of local kindergarten pay, 2026: one donut each for Head Start and Early Head Start
  dash.draw('ch-pay', (el) => {
    const r = H.rows('nation');
    if (!r) { const d = dash.data('nation'); el.replaceChildren(); el.textContent = d.status === 'error' ? 'The national data failed to load.' : '—'; return; }
    const row = r.find((d) => +d.pir_year === 2026);
    el.replaceChildren();
    const items = [
      { v: +row.hs_pay_vs_k, title: 'Head Start teachers', color: '#993404' },
      { v: +row.ehs_pay_vs_k, title: 'Early Head Start teachers', color: '#fe9929' },
    ];
    const wrap = d3.select(el).append('div').style('display', 'flex').style('flex-wrap', 'wrap').style('gap', '32px').style('justify-content', 'center');
    items.forEach((it) => {
      const S = 200, R = S / 2 - 4, r0 = R * 0.66;
      const v = Math.max(0, Math.min(1, it.v));
      const box = wrap.append('div').style('width', S + 'px').style('text-align', 'center');
      const TOP = 40;   // room above the ring for the gap label
      const svg = box.append('svg').attr('viewBox', `0 0 ${S} ${S + TOP}`).attr('width', S).attr('height', S + TOP).attr('role', 'img')
        .attr('aria-label', `${it.title} earned ${H.fmt.cents(it.v)} for every $1 local kindergarten teachers earned in 2026`);
      const g = svg.append('g').attr('transform', `translate(${S / 2},${S / 2 + TOP})`);
      const arc = d3.arc().innerRadius(r0).outerRadius(R);
      g.append('path').attr('d', arc({ startAngle: 0, endAngle: 2 * Math.PI })).style('fill', 'var(--cds-chart-muted)');
      g.append('path').attr('d', arc({ startAngle: 0, endAngle: 2 * Math.PI * v })).style('fill', it.color);
      // label the grey part: a curved dashed line from the middle of the grey arc up to a short label
      if (v < 1) {
        const m = Math.PI * (1 + v), side = Math.sin(m) < 0 ? -1 : 1;
        const pr = (R + r0) / 2, P = [pr * Math.sin(m), -pr * Math.cos(m)], E = [side * R * 0.45, -R - 22];
        g.append('path').attr('class', 'hsm-gapline').attr('d', `M${P[0]},${P[1]} Q${P[0]},${E[1]} ${E[0]},${E[1]}`)
          .style('fill', 'none').style('stroke', 'var(--cds-text-secondary)').style('stroke-width', 1.2).style('stroke-dasharray', '3 3');
        g.append('circle').attr('class', 'hsm-gapdot').attr('cx', P[0]).attr('cy', P[1]).attr('r', 2).style('fill', 'var(--cds-text-secondary)');
        g.append('text').attr('class', 'barlabel hsm-gaplabel').attr('x', E[0]).attr('y', E[1] - 6).attr('text-anchor', 'middle').text('Gap to pay parity');
      }
      g.append('text').attr('text-anchor', 'middle').attr('dy', '0.1em').style('font-family', 'var(--font-anthropic-serif)').style('font-size', '34px').style('fill', 'var(--color-fg)').text(H.fmt.cents(it.v));
      g.append('text').attr('text-anchor', 'middle').attr('dy', '1.9em').attr('class', 'barval').text('per $1 of');
      g.append('text').attr('text-anchor', 'middle').attr('dy', '3.1em').attr('class', 'barval').text('kindergarten pay');
      box.append('div').style('font-weight', 600).style('margin-top', '6px').text(it.title);
      box.append('div').attr('class', 'hsm-note').text(`${Math.round((1 - v) * 100)}¢ less on the dollar than local kindergarten teachers`);
    });
  });

  // why education staff left: public pre-K, other better-paying jobs, other reasons
  dash.draw('ch-leave', (el) => {
    const all = wdRows();
    if (!all) { wait(el); return; }
    // people chart: for 2022 and 2026, 100 people per year, each 1% of the education staff who left
    const rows = [2022, 2026].map((yr) => all.find((r) => r.x === yr)).filter((r) => r && r.ed_left != null);
    el.replaceChildren();
    const parts = [
      { key: 'prek', label: 'Left for higher pay at state pre-K or another early childhood program', color: '#993404' },
      { key: 'pay', label: 'Left for higher pay elsewhere', color: '#fe9929' },
      { key: 'other', label: 'Left for other reasons, including no reason reported', color: 'var(--cds-chart-muted)' },
    ];
    const wrap = d3.select(el).append('div').style('display', 'flex').style('flex-wrap', 'wrap').style('justify-content', 'center').style('gap', '28px 56px');
    rows.forEach((r) => {
      const payN = Math.round(+r.left_for_pay_share * 100), prekN = Math.min(payN, Math.round(+r.left_to_prek / +r.ed_left * 100));
      const counts = { prek: prekN, pay: payN - prekN, other: 100 - payN };
      const cls = []; parts.forEach((p) => { for (let i = 0; i < counts[p.key]; i++) cls.push(p); });
      const panel = wrap.append('div').style('flex', '0 1 260px');
      panel.append('div').attr('class', 'hsm-leave-year').style('font-family', 'var(--hsm-body)').style('font-size', '2rem').style('line-height', '1.1').style('color', '#7a2a03').text(r.x);
      panel.append('p').attr('class', 'hsm-smult-title').style('font-size', '1rem').style('margin', '2px 0 8px').text(`${H.fmt.int(r.ed_left)} education staff left`);
      const cw = 22, ch = 27, N = 10, SW = cw * N, SH = ch * N;
      // one person: round head over rounded shoulders, as a single path
      const person = (x, y) => `M${x + 7.4},${y + 6} a3.6,3.6 0 1,0 7.2,0 a3.6,3.6 0 1,0 -7.2,0 Z `
        + `M${x + 4.5},${y + 23} V${y + 15.5} Q${x + 4.5},${y + 11} ${x + 9},${y + 11} H${x + 13} Q${x + 17.5},${y + 11} ${x + 17.5},${y + 15.5} V${y + 23} Z`;
      const svg = panel.append('svg').attr('viewBox', `0 0 ${SW} ${SH}`).style('max-width', SW + 'px').attr('role', 'img')
        .attr('aria-label', `${r.x}: of every 100 education staff who left, ${payN} left for higher pay, including ${prekN} who moved to state pre-K or another early childhood program`);
      cls.forEach((p, i) => {
        // each person starts hidden and pops in, row by row, when the chart scrolls into view
        svg.append('path').attr('class', 'hsm-person').attr('d', person((i % N) * cw, Math.floor(i / N) * ch)).style('fill', p.color)
          .attr('data-i', i).style('opacity', 0)
          .style('transform-box', 'fill-box').style('transform-origin', 'center bottom').style('transform', 'scale(.4)');
      });
      const note = panel.append('div').style('margin-top', '10px').style('line-height', '1.35');
      note.append('div').style('font-weight', 600).style('font-size', '1.05rem').text(`${payN}% left for higher pay`);
      note.append('div').attr('class', 'hsm-note').text(`including ${prekN}% who moved to state pre-K or another early childhood program`);
    });
    d3.select(el).append('p').attr('class', 'hsm-note').style('text-align', 'center').style('margin', '14px auto 0').style('max-width', 'none')
      .text('Each person = 1% of education staff who left');
    const lg = d3.select(el).append('div').attr('class', 'hsm-legendrow').style('margin-top', '6px').style('justify-content', 'center');
    parts.forEach((p) => { const s = lg.append('span'); s.append('i').style('background', p.color); s.append('span').text(p.label); });
    // animate on scroll: both years fill in together, one person at a time
    const people = d3.select(el).selectAll('.hsm-person');
    const reveal = () => {
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      people.transition().duration(reduce ? 0 : 320).delay(function () { return reduce ? 0 : +this.dataset.i * 22; })
        .ease(d3.easeBackOut.overshoot(1.6)).style('opacity', 1).style('transform', 'scale(1)');
    };
    if (el._leaveIO) el._leaveIO.disconnect();
    if ('IntersectionObserver' in window) {
      el._leaveIO = new IntersectionObserver((es) => {
        if (es.some((x) => x.isIntersecting)) { el._leaveIO.disconnect(); reveal(); }
      }, { threshold: 0.35 });
      el._leaveIO.observe(el);
    } else reveal();
  });
})();

})();
