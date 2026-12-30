/* Mockup E, "Control room". All words come from window.AO (../shared/content.js). */
(() => {
  'use strict';
  const AO = window.AO;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const el = (tag, attrs = {}, kids = []) => {
    const n = tag === 'svg' ? document.createElementNS('http://www.w3.org/2000/svg', 'svg') : document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(kids)) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
    return n;
  };
  const txt = (id, t) => { const n = document.getElementById(id); if (n) n.textContent = t; };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- Chapters ---------- */
  const chapters = [...AO.nav, AO.cta].map((c, i) => ({ ...c, num: pad(i + 1) }));
  const byId = Object.fromEntries(chapters.map((c) => [c.id, c]));
  const nextOf = (id) => {
    const i = chapters.findIndex((c) => c.id === id);
    return chapters[i + 1] || null;
  };

  function chapterItems(list, withBar) {
    list.replaceChildren(...chapters.map((c) => el('li', { class: 'mp-item' + (c.id === 'talk' ? ' is-cta' : ''), 'data-ch': c.id }, [
      el('a', { href: '#' + c.id, 'data-jump': c.id }, [
        el('span', { class: 'mono mp-num', text: c.num }),
        el('span', { class: 'mp-name', text: c.label }),
        el('span', { class: 'mono mp-here', text: 'You are here' }),
        withBar ? el('span', { class: 'mp-mini', 'aria-hidden': 'true' }, el('span')) : null,
      ]),
    ])));
  }
  chapterItems($('#mp-list'), true);
  chapterItems($('#sheet-list'), false);

  $$('[data-strip]').forEach((n) => {
    const c = byId[n.dataset.strip];
    n.textContent = `CH ${c.num} · ${c.label.toUpperCase()}`;
  });
  $$('[data-next]').forEach((n) => {
    const c = byId[n.dataset.next];
    const nx = nextOf(c.id);
    n.append(
      el('span', { class: 'mono next-end', text: nx ? `End of CH ${c.num} · ${c.label}` : 'End of the page' }),
      el('span', { class: 'next-rule', 'aria-hidden': 'true' }),
      el('a', { class: 'next-btn', href: '#' + (nx ? nx.id : 'home'), 'data-jump': nx ? nx.id : 'home' }, [
        el('span', { class: 'mono', text: nx ? `Next chapter · CH ${nx.num}` : 'Back to the start' }),
        el('strong', { text: nx ? nx.label : 'Home' }),
        el('span', { class: 'next-arrow', 'aria-hidden': 'true', text: nx ? '↓' : '↑' }),
      ]),
    );
  });

  /* ---------- Hero ---------- */
  const H = AO.hero;
  txt('hero-kicker', H.kicker);
  txt('hero-title', H.title);
  txt('hero-lede', H.lede);
  txt('hero-primary', H.primary);
  txt('hero-secondary', H.secondary);
  $('#doors').replaceChildren(...H.doors.map((d) => {
    const c = byId[d.id];
    return el('li', {}, el('a', { class: 'door', href: '#' + (d.id === 'ai-os' ? 'try' : d.id), 'data-jump': d.id }, [
      el('span', { class: 'mono door-num', text: 'CH ' + c.num }),
      el('span', { class: 'door-label', text: d.label }),
      el('span', { class: 'door-note', text: d.note }),
      el('span', { class: 'pill', 'aria-hidden': 'true', text: 'Open ↗' }),
    ]));
  }));

  const support = AO.aiOs.modules.find((m) => m.id === 'support');
  txt('g1-label', support.kpi.label);
  txt('g1-num', support.kpi.value);
  txt('g2-label', AO.how.stages[1].dash.stat.label);
  txt('g3-title', AO.aiOs.queueTitle);
  txt('g3-line', support.queue[0].text.replace('{customer}', 'customer'));

  // Flowing line through six icons: five service groups + the AI OS.
  const icons = {
    build: '<path d="M4 6h16v12H4z M4 9h16 M7 7.5h.01 M9.5 7.5h.01"/>',
    grow: '<path d="M4 18 10 12l3 3 7-7 M15 8h5v5"/>',
    design: '<path d="M12 4a8 8 0 1 0 0 16c1.2 0 1.6-1 1-2s0-2 1.4-2H17a3 3 0 0 0 3-3c0-5-3.6-9-8-9Z M8 11h.01 M11 8h.01 M15 9h.01"/>',
    data: '<path d="M5 19V11 M10 19V6 M15 19v-5 M20 19V9"/>',
    care: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
    os: '<path d="M5 5h6v6H5z M13 5h6v6h-6z M5 13h6v6H5z M16 13v6 M13 16h6"/>',
  };
  const nodes = [
    ...AO.services.groups.map((g) => ({ key: g.id, label: g.name, tip: `${AO.services.eyebrow} · ${g.name}`, href: '#svc-' + g.id, jump: 'services' })),
    { key: 'os', label: 'AI OS', tip: byId['ai-os'].label, href: '#ai-os', jump: 'ai-os' },
  ];
  const ys = [150, 98, 132, 74, 104, 46];
  const pts = nodes.map((_, i) => [50 + i * 100, ys[i]]);
  let d = `M0,182 C25,182 25,${pts[0][1]} ${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    d += ` C${x0 + 50},${y0} ${x1 - 50},${y1} ${x1},${y1}`;
  }
  d += ` C575,${pts[5][1]} 575,20 600,20`;
  $('#flow-path').setAttribute('d', d);
  $('#flow-path-bg').setAttribute('d', d);
  $('#flow-nodes').replaceChildren(...nodes.map((n, i) => el('li', { style: `left:${(pts[i][0] / 600) * 100}%;top:${(pts[i][1] / 200) * 100}%` },
    el('a', { class: 'node' + (n.key === 'os' ? ' node-os' : ''), href: n.href, 'data-jump': n.jump, 'aria-label': `${n.tip}. Open` }, [
      el('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', html: icons[n.key] }),
      el('span', { class: 'node-name', text: n.label }),
      el('span', { class: 'tip', 'aria-hidden': 'true', text: `${n.tip} · Open ↗` }),
    ]))));

  /* ---------- Services ---------- */
  const S = AO.services;
  txt('svc-eyebrow', S.eyebrow);
  txt('svc-title', S.title);
  txt('svc-lede', S.lede);
  $('#svc-grid').replaceChildren(...S.groups.map((g, i) => el('article', { class: 'svc', id: 'svc-' + g.id, tabindex: '-1' }, [
    el('div', { class: 'svc-top' }, [
      el('span', { class: 'mono', text: `${pad(i + 1)} / ${pad(S.groups.length)}` }),
      el('span', { class: 'svc-ico', 'aria-hidden': 'true' }, el('svg', { viewBox: '0 0 24 24', html: icons[g.id] })),
    ]),
    el('h3', { text: g.name }),
    el('p', { class: 'svc-line', text: g.line }),
    el('ul', { class: 'svc-items' }, g.items.map((it) => el('li', {}, [el('strong', { text: it.name }), el('span', { text: it.line })]))),
    el('p', { class: 'svc-ai' }, [el('span', { class: 'mono ai-tag', text: 'AI' }), g.ai]),
  ])));

  /* ---------- AI OS ---------- */
  const O = AO.aiOs;
  txt('os-eyebrow', O.eyebrow);
  txt('os-title', O.title);
  txt('os-lede', O.lede);
  $('#mod-grid').replaceChildren(...O.modules.map((m, i) => el('li', { class: 'mod' }, [
    el('span', { class: 'mono mod-num', text: 'M' + pad(i + 1) }),
    el('strong', { text: m.name }),
    el('span', { class: 'mod-line', text: m.line }),
    el('span', { class: 'mono mod-agent', text: m.agent }),
  ])));
  $('#modes').replaceChildren(...O.modes.map((m, i) => el('li', { class: 'mode mode-' + m.id }, [
    el('span', { class: 'mono mode-num', text: pad(i + 1) }),
    el('span', { class: 'mode-gauge', 'aria-hidden': 'true' }, [el('i'), el('i'), el('i')]),
    el('strong', { text: m.name }),
    el('span', { text: m.line }),
  ])));
  txt('try-title', O.tryTitle);
  txt('try-lede', O.tryLede);
  txt('modes-note', O.modesNote);
  txt('scr-note', O.sampleNote);
  txt('q-title', O.queueTitle);

  const st = { biz: O.businessTypes[0].id, mods: new Set(['support', 'bookings']), mode: 'assisted', acted: {}, busy: new Map() };

  const bizChips = $('#biz-chips');
  O.businessTypes.forEach((b) => bizChips.append(el('button', {
    type: 'button', class: 'chip-btn', 'data-biz': b.id, 'aria-pressed': String(b.id === st.biz),
    onclick: () => { st.biz = b.id; render(); },
  }, b.label)));

  const toggles = $('#mod-toggles');
  O.modules.forEach((m) => toggles.append(el('button', {
    type: 'button', class: 'tog', 'data-mod': m.id, 'aria-pressed': String(st.mods.has(m.id)),
    onclick: (e) => {
      if (st.mods.has(m.id)) {
        if (st.mods.size === 1) { flashNote(e.currentTarget); return; }
        st.mods.delete(m.id);
      } else st.mods.add(m.id);
      render();
    },
  }, [el('span', { class: 'tog-sw', 'aria-hidden': 'true' }), el('span', { class: 'tog-name', text: m.name })])));
  const keepNote = el('p', { class: 'mono keep-note', role: 'status' });
  toggles.after(keepNote);
  function flashNote() {
    keepNote.textContent = 'Keep at least one module on.';
    clearTimeout(flashNote.t);
    flashNote.t = setTimeout(() => { keepNote.textContent = ''; }, 2200);
  }

  const seg = $('#mode-seg');
  O.modes.forEach((m) => seg.append(el('button', {
    type: 'button', class: 'seg-btn', 'data-mode': m.id, 'aria-pressed': String(m.id === st.mode),
    onclick: () => { st.mode = m.id; render(); },
  }, m.name)));

  function render() {
    const biz = O.businessTypes.find((b) => b.id === st.biz);
    const mods = O.modules.filter((m) => st.mods.has(m.id));
    const mode = O.modes.find((m) => m.id === st.mode);
    $$('[data-biz]', bizChips).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.biz === st.biz)));
    $$('[data-mod]', toggles).forEach((b) => b.setAttribute('aria-pressed', String(st.mods.has(b.dataset.mod))));
    $$('[data-mode]', seg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === st.mode)));

    txt('scr-title', `AI OS · ${biz.company}`);
    txt('scr-company', biz.company);
    $('#scr-mods').replaceChildren(...mods.map((m) => el('li', {}, [el('span', { class: 'sm-dot', 'aria-hidden': 'true' }), el('span', {}, [m.name, el('small', { text: m.agent })])])));
    const sm = $('#scr-mode');
    sm.replaceChildren(el('span', { class: 'mono mode-badge mb-' + mode.id, text: mode.name }), mode.line);

    const k = $('#kpis');
    const n = mods.length;
    k.replaceChildren(...mods.map((m, i) => {
      let span = 2;
      if (n === 1) span = 6;
      else if (n === 2 || (n % 3 === 2 && i >= n - 2) || (n % 3 === 1 && i >= n - 4)) span = 3;
      return el('div', { class: 'kpi', style: `grid-column: span ${span}` }, [
        el('span', { class: 'kpi-top' }, [el('span', { class: 'mono', text: m.agent }), el('span', { class: 'sample', text: 'Sample' })]),
        el('strong', { text: m.kpi.value }),
        el('span', { class: 'kpi-label', text: m.kpi.label }),
      ]);
    }));

    const words = (t) => t.replace(/\{customers\}/g, biz.customers).replace(/\{customer\}/g, biz.customer);
    const items = [];
    mods.forEach((m) => m.queue.forEach((q, qi) => items.push({ key: `${m.id}:${qi}`, mod: m, text: words(q.text), big: q.value === 'Needs you' })));
    const waiting = [];
    const done = [];
    const back = [];
    items.forEach((it) => {
      const a = st.acted[it.key];
      if (a === 'done') done.push({ ...it, how: 'Approved by a person' });
      else if (a === 'back') back.push({ ...it, how: 'Sent back to the agent' });
      else if (st.mode === 'auto' && !it.big) done.push({ ...it, how: 'Done on its own · logged' });
      else waiting.push(it);
    });

    const ql = $('#q-list');
    ql.replaceChildren(...waiting.map((it) => {
      const li = el('li', { class: 'q-item' + (it.big ? ' is-big' : '') + (st.busy.has(it.key) ? ' is-confirm' : ''), 'data-key': it.key }, [
        el('span', { class: 'mono q-mod', text: it.mod.agent }),
        el('p', { class: 'q-text', text: it.text }),
      ]);
      const act = el('div', { class: 'q-act' });
      if (st.mode === 'shadow') {
        act.append(el('span', { class: 'mono q-draft', text: 'Draft only · not sent' }));
      } else if (st.busy.has(it.key)) {
        act.append(el('span', { class: 'q-ok', role: 'status', text: st.busy.get(it.key) === 'done' ? '✓ Approved. Moved to Done.' : '↩ Sent back to the agent.' }));
      } else {
        act.append(
          el('button', { type: 'button', class: 'mini mini-yes', onclick: () => act_(it.key, 'done') }, 'Approve'),
          el('button', { type: 'button', class: 'mini mini-no', onclick: () => act_(it.key, 'back') }, 'Send back'),
        );
      }
      li.append(act);
      return li;
    }));
    if (!waiting.length) ql.append(el('li', { class: 'q-empty', text: 'Nothing waiting for a person.' }));
    txt('q-count', String(waiting.length));
    const mini = (arr) => arr.map((it) => el('li', { class: 'q-item q-small' }, [el('p', { class: 'q-text', text: it.text }), el('span', { class: 'mono q-how', text: it.how })]));
    $('#done-list').replaceChildren(...mini(done));
    $('#back-list').replaceChildren(...mini(back));
    txt('done-count', String(done.length));
    txt('back-count', String(back.length));
  }
  function act_(key, what) {
    if (st.busy.has(key)) return;
    st.busy.set(key, what);
    render();
    const wasKeyboard = document.activeElement === document.body;
    setTimeout(() => {
      st.acted[key] = what;
      st.busy.delete(key);
      render();
      if (wasKeyboard && document.activeElement === document.body) {
        const first = $('#q-list .mini');
        if (first) first.focus(); else { const t = $('.queue .q-title'); t.tabIndex = -1; t.focus(); }
      }
    }, 1100);
  }
  render();

  /* ---------- How we work ---------- */
  const W = AO.how;
  txt('how-eyebrow', W.eyebrow);
  txt('how-title', W.title);
  txt('how-lede', W.lede);
  txt('dash-sample', W.sampleNote);
  $('#stages').replaceChildren(...W.stages.map((s) => el('li', { class: 'stage', id: 'stage-' + s.id, 'data-stage': s.id, tabindex: '-1' }, [
    el('div', { class: 'stage-head' }, [
      el('span', { class: 'stage-num', text: s.number }),
      el('div', {}, [el('h3', { text: s.name }), el('span', { class: 'mono stage-when', text: s.when })]),
    ]),
    el('p', { class: 'stage-title', text: s.title }),
    el('p', { class: 'stage-body', text: s.body }),
    el('ul', { class: 'stage-points' }, s.points.map((p) => el('li', { text: p }))),
  ])));
  const markers = $('#markers');
  W.stages.forEach((s, i) => markers.append(el('button', {
    type: 'button', class: 'marker', 'data-i': i, 'aria-pressed': 'false',
    onclick: () => {
      const t = document.getElementById('stage-' + s.id);
      t.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'center' });
      t.focus({ preventScroll: true });
    },
  }, [el('span', { class: 'mono', text: s.number }), el('span', { text: s.name })])));

  const stateLabel = { done: 'Done', active: 'In progress', todo: 'To do', up: 'Up', down: 'Down' };
  const stateIcon = { done: '✓', active: '●', todo: '○', up: '↑', down: '↓' };
  let activeStage = -1;
  let timers = [];
  let raf = 0;
  const clearT = () => { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf); };
  const fmt = (v) => v.toLocaleString('en-GB');

  function setStage(i) {
    if (i === activeStage) return;
    activeStage = i;
    clearT();
    const s = W.stages[i];
    const dsh = s.dash;
    $$('.marker', markers).forEach((m, j) => {
      m.setAttribute('aria-pressed', String(j === i));
      m.classList.toggle('is-past', j < i);
    });
    $$('.stage').forEach((n, j) => n.classList.toggle('is-active', j === i));
    const body = $('.dash-body');
    body.classList.add('is-swapping');
    const go = () => {
      body.classList.remove('is-swapping');
      txt('dash-kicker', `Stage ${s.number} · ${s.name} · ${s.when}`);
      txt('dash-title', dsh.title);
      txt('dash-stat-label', dsh.stat.label);
      txt('dash-of', dsh.stat.of ? `of ${dsh.stat.of}` : '');
      // Count up slowly.
      const num = $('#dash-num');
      if (reduce.matches) num.textContent = fmt(dsh.stat.to);
      else {
        const t0 = performance.now();
        const dur = 1800;
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / dur);
          const e = 1 - Math.pow(1 - p, 3);
          num.textContent = fmt(Math.round(dsh.stat.from + (dsh.stat.to - dsh.stat.from) * e));
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }
      // List ticks one after another.
      const list = $('#dash-list');
      list.replaceChildren(...dsh.list.map((it) => el('li', { class: 'dl-item is-wait' }, [
        el('span', { class: 'dl-ico', 'aria-hidden': 'true', text: '·' }),
        el('span', { class: 'dl-label', text: it.label }),
        el('span', { class: 'mono dl-state', text: '' }),
      ])));
      dsh.list.forEach((it, j) => {
        const apply = () => {
          const li = list.children[j];
          li.className = 'dl-item s-' + it.state;
          li.querySelector('.dl-ico').textContent = stateIcon[it.state];
          li.querySelector('.dl-state').textContent = stateLabel[it.state];
        };
        if (reduce.matches) apply();
        else timers.push(setTimeout(apply, 500 + j * 520));
      });
      // Chart for Partner.
      const chart = $('#chart');
      if (dsh.series) { chart.hidden = false; drawChart(dsh.series); } else chart.hidden = true;
    };
    if (reduce.matches) go(); else timers.push(setTimeout(go, 320));
  }

  function drawChart(series) {
    const svg = $('#chart-svg');
    const L = 30, R = 312, T = 10, B = 124, max = 60;
    const x = (i) => L + (i * (R - L)) / (series.length - 1);
    const y = (v) => B - (v / max) * (B - T);
    const ns = 'http://www.w3.org/2000/svg';
    const mk = (tag, a) => { const n = document.createElementNS(ns, tag); for (const k in a) n.setAttribute(k, a[k]); return n; };
    svg.replaceChildren();
    [0, 20, 40, 60].forEach((v) => {
      svg.append(mk('line', { x1: L, x2: R, y1: y(v), y2: y(v), class: 'grid' }));
      const t = mk('text', { x: L - 6, y: y(v) + 3, class: 'ax', 'text-anchor': 'end' }); t.textContent = v; svg.append(t);
    });
    series.forEach((_, i) => {
      if (i % 2 === 0 || i === series.length - 1) {
        const t = mk('text', { x: x(i), y: B + 14, class: 'ax', 'text-anchor': 'middle' }); t.textContent = i + 1; svg.append(t);
      }
    });
    const cap = mk('text', { x: R, y: B + 26, class: 'ax', 'text-anchor': 'end' }); cap.textContent = 'Month'; svg.append(cap);
    svg.append(mk('line', { x1: L, x2: R, y1: B, y2: B, class: 'axis' }));
    svg.append(mk('line', { x1: L, x2: L, y1: T, y2: B, class: 'axis' }));
    const line = series.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const area = mk('path', { d: `${line} L${R},${B} L${L},${B} Z`, class: 'area' });
    const path = mk('path', { d: line, class: 'line', pathLength: '100' });
    svg.append(area, path);
    const hl = mk('line', { x1: 0, x2: 0, y1: T, y2: B, class: 'hl', opacity: '0' });
    const dot = mk('circle', { r: 4.5, cx: 0, cy: 0, class: 'dot', opacity: '0' });
    svg.append(hl, dot);
    if (!reduce.matches) {
      path.style.strokeDashoffset = '100';
      area.style.opacity = '0';
      requestAnimationFrame(() => requestAnimationFrame(() => { path.classList.add('draw'); area.classList.add('draw'); }));
    }
    const tip = $('#chart-tip');
    const chart = $('#chart');
    const show = (i) => {
      hl.setAttribute('x1', x(i)); hl.setAttribute('x2', x(i)); hl.setAttribute('opacity', '1');
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(series[i])); dot.setAttribute('opacity', '1');
      tip.hidden = false;
      tip.replaceChildren(el('span', { class: 'mono', text: `Month ${i + 1} · Sample` }), el('strong', { text: String(series[i]) }));
      const box = chart.getBoundingClientRect();
      tip.style.left = `${(x(i) / 320) * box.width}px`;
      tip.style.top = `${(y(series[i]) / 150) * box.width * (150 / 320)}px`;
      chart.dataset.i = i;
    };
    const hide = () => { tip.hidden = true; hl.setAttribute('opacity', '0'); dot.setAttribute('opacity', '0'); };
    chart.onmousemove = (e) => {
      const b = svg.getBoundingClientRect();
      const px = ((e.clientX - b.left) / b.width) * 320;
      show(Math.max(0, Math.min(series.length - 1, Math.round(((px - L) / (R - L)) * (series.length - 1)))));
    };
    chart.onmouseleave = hide;
    chart.onblur = hide;
    chart.onfocus = () => show(series.length - 1);
    chart.onkeydown = (e) => {
      const i = Number(chart.dataset.i ?? series.length - 1);
      if (e.key === 'ArrowRight') { show(Math.min(series.length - 1, i + 1)); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { show(Math.max(0, i - 1)); e.preventDefault(); }
    };
  }
  const chartBox = $('#chart');
  chartBox.tabIndex = 0;
  chartBox.setAttribute('role', 'img');
  chartBox.setAttribute('aria-label', 'Sample chart: ' + W.stages[2].dash.series.join(', ') + '. Use left and right arrows to read each month.');

  const stageEls = $$('.stage');
  const sio = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) setStage(stageEls.indexOf(en.target)); });
  }, { rootMargin: '-42% 0px -42% 0px' });
  stageEls.forEach((s) => sio.observe(s));
  setStage(0);

  /* ---------- Work, About, Talk, Footer ---------- */
  txt('work-eyebrow', AO.work.eyebrow);
  txt('work-title', AO.work.title);
  txt('work-lede', AO.work.lede);
  $('#work-items').replaceChildren(...AO.work.items.map((w) => el('a', { class: 'case', href: w.href }, [
    el('div', { class: 'case-art', 'aria-hidden': 'true' }, [el('span'), el('span'), el('span'), el('span'), el('span'), el('span')]),
    el('div', { class: 'case-copy' }, [
      el('span', { class: 'mono case-tag', text: w.tag }),
      el('h3', { text: w.name }),
      el('p', { text: w.line }),
      el('span', { class: 'pill pill-solid', text: 'Open case study ↗' }),
    ]),
  ])));

  txt('about-eyebrow', AO.about.eyebrow);
  txt('about-title', AO.about.title);
  txt('about-lede', AO.about.lede);
  $('#people').replaceChildren(...AO.about.people.map((p) => el('li', { class: 'person' }, [
    el('img', { src: p.photo, alt: `Portrait of ${p.name}`, width: '96', height: '96', loading: 'lazy' }),
    el('div', {}, [
      el('span', { class: 'mono person-role', text: p.role }),
      el('h3', { text: p.name }),
      el('p', { text: p.line }),
    ]),
  ])));

  const T = AO.talk;
  txt('talk-eyebrow', T.eyebrow);
  txt('talk-title', T.title);
  txt('talk-lede', T.lede);
  const wa = $('#talk-wa');
  wa.href = AO.brand.whatsappHref;
  wa.replaceChildren(el('span', { class: 'wa-dot', 'aria-hidden': 'true' }), `${T.whatsapp} · ${AO.brand.whatsapp}`);
  $('#talk-meta').replaceChildren(el('a', { href: 'mailto:' + AO.brand.email, text: AO.brand.email }), ` · ${AO.brand.where}`);
  const types = ['text', 'email', 'text', 'textarea'];
  const autoc = ['name', 'email', 'organization', 'off'];
  $('#fields').replaceChildren(...T.fields.map((f, i) => {
    const id = 'f' + i;
    const input = types[i] === 'textarea'
      ? el('textarea', { id, name: id, rows: '4' })
      : el('input', { id, name: id, type: types[i], autocomplete: autoc[i] });
    return el('div', { class: 'field' + (types[i] === 'textarea' ? ' field-wide' : '') }, [el('label', { for: id, class: 'mono', text: f }), input]);
  }));
  txt('form-send', T.submit);
  $('#form').addEventListener('submit', (e) => {
    e.preventDefault();
    txt('form-msg', 'Mockup only. Nothing was sent.');
  });
  txt('foot-line', AO.footer.line);
  txt('foot-note', AO.footer.note);

  /* ---------- Mission panel: where am I ---------- */
  const secs = chapters.map((c) => document.getElementById(c.id));
  const ringFill = $('.ring-fill');
  let cur = null;
  function track() {
    const y = window.scrollY;
    const vh = window.innerHeight;
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    const pct = Math.round((y / max) * 100);
    let idx = 0;
    secs.forEach((s, i) => { if (s.getBoundingClientRect().top <= vh * 0.38) idx = i; });
    if (y >= max - 2) idx = secs.length - 1;
    const s = secs[idx];
    const r = s.getBoundingClientRect();
    const within = Math.max(0, Math.min(1, (vh * 0.38 - r.top) / Math.max(1, r.height)));
    ringFill.style.strokeDashoffset = String(100 - pct);
    txt('mp-pct', String(pct));
    $('#pb-fill').style.transform = `scaleX(${pct / 100})`;
    $$('.mp-mini > span').forEach((b, i) => { b.style.transform = `scaleX(${i < idx ? 1 : i === idx ? within : 0})`; });
    const c = chapters[idx];
    if (cur !== c.id) {
      cur = c.id;
      $$('.mp-item').forEach((li) => {
        const on = li.dataset.ch === c.id;
        li.classList.toggle('is-current', on);
        li.classList.toggle('is-past', chapters.findIndex((x) => x.id === li.dataset.ch) < idx);
        const a = li.querySelector('a');
        if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
      });
      txt('mp-current', `${c.num} · ${c.label}`);
      txt('pb-num', 'CH ' + c.num);
      txt('pb-name', c.label);
      txt('sheet-cur', c.label);
      const nx = nextOf(c.id);
      const nb = $('#mp-next');
      nb.href = '#' + (nx ? nx.id : 'home');
      nb.classList.toggle('is-top', !nx);
      nb.querySelector('.mono').textContent = nx ? `Next · CH ${nx.num}` : 'Back to the start';
      txt('mp-next-label', nx ? nx.label : 'Home');
      nb.querySelector('.mp-next-arrow').textContent = nx ? '↓' : '↑';
    }
  }
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; track(); }); }
  }, { passive: true });
  window.addEventListener('resize', track);
  track();

  /* ---------- Phone chapter sheet ---------- */
  const sheet = $('#sheet');
  const openBtn = $('#pb-open');
  const openSheet = () => { sheet.hidden = false; openBtn.setAttribute('aria-expanded', 'true'); ($('#sheet-list .is-current a') || $('#sheet-list a')).focus(); };
  const closeSheet = (refocus = true) => { sheet.hidden = true; openBtn.setAttribute('aria-expanded', 'false'); if (refocus) openBtn.focus(); };
  openBtn.addEventListener('click', openSheet);
  $('#sheet-close').addEventListener('click', () => closeSheet());
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); if (e.target.closest('a')) closeSheet(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

  // A service icon in the hero lights up its card when you arrive.
  window.addEventListener('hashchange', () => {
    const t = document.getElementById(location.hash.slice(1));
    if (t && t.classList.contains('svc')) {
      t.classList.remove('is-arrived'); void t.offsetWidth; t.classList.add('is-arrived');
    }
  });
})();
