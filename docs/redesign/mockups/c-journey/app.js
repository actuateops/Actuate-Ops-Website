/* Concept C: Journey path. Vanilla JS, renders all words from window.AO. */
(() => {
  'use strict';
  const A = window.AO;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phoneMQ = window.matchMedia('(max-width: 760px)');

  /* ---------- The seven stops ---------- */
  const STOPS = [
    { id: 'home', name: 'Home', line: A.hero.kicker },
    { id: 'services', name: 'Services', line: A.hero.doors[0].note },
    { id: 'ai-os', name: 'Your AI OS', line: A.hero.doors[1].note },
    { id: 'how', name: 'How we work', line: A.hero.doors[2].note },
    { id: 'work', name: 'Work', line: A.work.lede },
    { id: 'about', name: 'About us', line: A.about.title },
    { id: 'talk', name: A.cta.label, line: A.talk.lede },
  ];
  const N = STOPS.length;

  const tip = (name, line, go = 'Go ↗') =>
    `<span class="tip" aria-hidden="true"><b>${esc(name)}</b><span>${esc(line)}</span><em>${go}</em></span>`;

  const marker = (i, extra = '') => {
    const s = STOPS[i];
    const flag = i === N - 1;
    return `<a class="marker${flag ? ' marker-flag' : ''} ${extra}" href="#${s.id}" data-wp data-marker="${i}" aria-label="Stop ${i + 1} of ${N}: ${esc(s.name)}">
      <span class="marker-dot">${flag ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4m0 0h11l-2.5 4L17 12H6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>' : i + 1}</span>
      ${tip(s.name, s.line)}
    </a>`;
  };

  const stopHead = (i, sec, titleId) => `
    <header class="stop-head">
      ${marker(i)}
      <p class="stop-chip"><span>Stop ${i + 1} of ${N}</span><span class="stop-chip-sep" aria-hidden="true"></span><span>${esc(sec.eyebrow)}</span></p>
      <h2 id="${titleId}">${esc(sec.title)}</h2>
      <p class="lede">${esc(sec.lede)}</p>
    </header>`;

  const stopEnd = (i) => {
    const here = STOPS[i];
    const next = STOPS[i + 1];
    if (!next) {
      return `<div class="stop-end">
        <a class="next-cue" href="#home"><span class="next-k">End of the route</span><span class="next-v">Back to the start <span aria-hidden="true">↑</span></span></a></div>`;
    }
    return `<div class="stop-end"><span class="wp" data-wp aria-hidden="true"></span>
      <a class="next-cue" href="#${next.id}"><span class="next-k">End of ${esc(here.name)}</span><span class="next-v">Next stop: <b>${esc(next.name)}</b> <span aria-hidden="true">↓</span></span></a></div>`;
  };

  /* ---------- Header menu and HUD ---------- */
  const menuItems = A.nav.map((n) => `<li><a href="#${n.id}" data-nav="${n.id}">${esc(n.label)}</a></li>`).join('');
  $('#menu-list').innerHTML = menuItems + `<li class="menu-cta"><a class="btn btn-primary" href="#talk" data-nav="talk">${esc(A.cta.label)}</a></li>`;
  $('#top-cta').textContent = A.cta.label;

  $('#hud-route').innerHTML = STOPS.map((s, i) =>
    `<li><a class="hud-dot" href="#${s.id}" data-hud="${i}" aria-label="Stop ${i + 1}: ${esc(s.name)}"><span class="hud-dot-tip" aria-hidden="true">${esc(s.name)}</span></a></li>`).join('');

  const menuBtn = $('#menu-btn');
  const topEl = $('#top');
  menuBtn.addEventListener('click', () => {
    const open = menuBtn.getAttribute('aria-expanded') !== 'true';
    menuBtn.setAttribute('aria-expanded', String(open));
    topEl.classList.toggle('open', open);
  });
  $('#menu').addEventListener('click', (e) => {
    if (e.target.closest('a')) { menuBtn.setAttribute('aria-expanded', 'false'); topEl.classList.remove('open'); }
  });

  /* ---------- Path helpers ---------- */
  const crPath = (p, closed = false) => {
    const n = p.length;
    const at = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
    let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
    const end = closed ? n : n - 1;
    for (let i = 0; i < end; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return closed ? d + 'Z' : d;
  };
  const rng = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const contours = (w, h, seed, density = 1) => {
    const r = rng(seed);
    const hills = Math.max(3, Math.round((w * h) / 260000 * density));
    let out = '';
    for (let k = 0; k < hills; k++) {
      const cx = r() * w, cy = r() * h;
      const base = 70 + r() * 150;
      const rings = 5 + Math.floor(r() * 5);
      const ph1 = r() * 6.28, ph2 = r() * 6.28, sx = 0.8 + r() * 0.7, sy = 0.6 + r() * 0.5;
      for (let j = 0; j < rings; j++) {
        const rad = 14 + j * (base / 3.2);
        const pts = [];
        for (let a = 0; a < 36; a++) {
          const t = (a / 36) * Math.PI * 2;
          const m = 1 + 0.16 * Math.sin(3 * t + ph1 + j * 0.25) + 0.08 * Math.sin(5 * t + ph2 - j * 0.3);
          pts.push([cx + Math.cos(t) * rad * m * sx, cy + Math.sin(t) * rad * m * sy]);
        }
        out += `<path class="${j % 4 === 3 ? 'c-idx' : 'c'}" d="${crPath(pts, true)}"/>`;
      }
    }
    return out;
  };

  /* ---------- Hero ---------- */
  const MM = [[58, 48], [250, 86], [456, 150], [300, 214], [92, 256], [210, 318], [456, 372]];
  const mmPath = crPath(MM);
  $('#home').innerHTML = `
    <div class="hero-grid">
      <div class="hero-copy">
        <p class="kicker"><span class="kicker-dot" aria-hidden="true"></span>${esc(A.hero.kicker)}</p>
        <h1 id="hero-title">${esc(A.hero.title)}</h1>
        <p class="lede">${esc(A.hero.lede)}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="#talk">${esc(A.hero.primary)} <span aria-hidden="true">→</span></a>
          <a class="btn btn-ghost" href="#ai-os-try">${esc(A.hero.secondary)}</a>
        </div>
      </div>
      <div class="route-card" role="group" aria-labelledby="rc-title">
        <div class="rc-head">
          <p class="rc-title" id="rc-title">Your route through Actuate Ops</p>
          <p class="rc-hint"><span class="rc-hint-ico" aria-hidden="true"></span>Scroll to travel, or pick a stop</p>
        </div>
        <div class="minimap">
          <svg viewBox="0 0 520 400" aria-hidden="true" preserveAspectRatio="none">
            <g class="mm-contours">${contours(520, 400, 7, 2.2)}</g>
            <path class="mm-base" d="${mmPath}"/>
            <path class="mm-line" id="mm-line" d="${mmPath}"/>
          </svg>
          <ol class="mm-stops">
            ${STOPS.map((s, i) => {
              const [x, y] = MM[i];
              const side = x > 300 ? 'l' : 'r';
              return `<li style="left:${(x / 520) * 100}%;top:${(y / 400) * 100}%"><a class="mm-stop side-${side}${i === N - 1 ? ' is-flag' : ''}" href="#${s.id}" data-mm="${i}">
                <span class="mm-dot" aria-hidden="true">${i + 1}</span>
                <span class="mm-label">${esc(s.name)}</span>
                <span class="mm-here" aria-hidden="true">You are here</span>
                ${tip(s.name, s.line)}
              </a></li>`;
            }).join('')}
          </ol>
        </div>
        <p class="rc-foot"><span>7 stops</span><span aria-hidden="true">·</span><span>You are at <b id="mm-here">Home</b></span></p>
      </div>
    </div>
    <div class="hero-start">
      ${marker(0)}
      <p class="start-label"><b>Start</b><span>Scroll to travel, or pick a stop</span></p>
      <a class="next-cue" href="#services"><span class="next-k">End of Home</span><span class="next-v">Next stop: <b>Services</b> <span aria-hidden="true">↓</span></span></a>
    </div>`;

  /* ---------- Services ---------- */
  const S = A.services;
  const station = (g, i) => `
    <article class="station" id="svc-${g.id}" style="--o:${i}">
      <span class="st-marker" data-wp aria-hidden="true"><span>${i + 1}</span></span>
      <p class="st-k">Station ${i + 1} of ${S.groups.length}</p>
      <h3>${esc(g.name)}</h3>
      <p class="st-line">${esc(g.line)}</p>
      <ul class="st-items">${g.items.map((it) => `<li><b>${esc(it.name)}</b><span>${esc(it.line)}</span></li>`).join('')}</ul>
      <p class="st-ai"><span class="ai-tag">AI</span><span>${esc(g.ai)}</span></p>
    </article>`;
  $('#services').innerHTML = `
    ${stopHead(1, S, 'services-title')}
    <span class="wp wp-headend" data-wp aria-hidden="true"></span>
    <p class="st-hint">Five stations along the path</p>
    <div class="stations">
      <div class="st-col st-left">${S.groups.map((g, i) => (i % 2 === 0 ? station(g, i) : '')).join('')}</div>
      <div class="st-col st-right">${S.groups.map((g, i) => (i % 2 === 1 ? station(g, i) : '')).join('')}</div>
    </div>
    ${stopEnd(1)}`;

  /* ---------- Your AI OS ---------- */
  const O = A.aiOs;
  $('#ai-os').innerHTML = `
    ${stopHead(2, O, 'ai-os-title')}
    <ul class="mods">${O.modules.map((m) => `
      <li class="mod"><h3>${esc(m.name)}</h3><p>${esc(m.line)}</p><span class="agent-tag"><span aria-hidden="true"></span>${esc(m.agent)}</span></li>`).join('')}
    </ul>
    <ol class="modes">${O.modes.map((m, i) => `
      <li class="mode-card"><span class="mode-step" aria-hidden="true">${i + 1}</span><h3>${esc(m.name)}</h3><p>${esc(m.line)}</p></li>`).join('')}
    </ol>
    <p class="modes-note">${esc(O.modesNote)}</p>

    <div class="try" id="ai-os-try">
      <div class="try-head"><p class="try-k">Try it</p><h3>${esc(O.tryTitle)}</h3><p>${esc(O.tryLede)}</p></div>
      <div class="try-grid">
        <div class="try-controls">
          <fieldset><legend>1 · Your business</legend>
            <div class="chips" id="try-types">${O.businessTypes.map((b) => `<button type="button" class="chip" data-type="${b.id}" aria-pressed="false">${esc(b.label)}</button>`).join('')}</div>
          </fieldset>
          <fieldset><legend>2 · Modules <span class="legend-note">pick at least one</span></legend>
            <div class="toggles" id="try-mods">${O.modules.map((m) => `<label class="toggle"><input type="checkbox" value="${m.id}"><span class="toggle-ui" aria-hidden="true"></span><span>${esc(m.name)}</span></label>`).join('')}</div>
            <p class="try-warn" id="try-warn" aria-live="polite"></p>
          </fieldset>
          <fieldset><legend>3 · Mode</legend>
            <div class="seg" id="try-modes">${O.modes.map((m) => `<label class="seg-opt"><input type="radio" name="mode" value="${m.id}"><span>${esc(m.name)}</span></label>`).join('')}</div>
            <p class="mode-line" id="mode-line"></p>
            <p class="mode-note">${esc(O.modesNote)}</p>
          </fieldset>
        </div>
        <div class="screen" id="screen">
          <div class="scr-bar"><span class="scr-lights" aria-hidden="true"><i></i><i></i><i></i></span><span class="scr-title" id="scr-title"></span><span class="sample-tag">Sample</span></div>
          <div class="scr-body">
            <div class="scr-side">
              <p class="scr-co" id="scr-co"></p>
              <p class="scr-side-k">Modules</p>
              <ul id="scr-mods"></ul>
            </div>
            <div class="scr-main">
              <p class="scr-mode" id="scr-mode"></p>
              <p class="scr-k">Today <span class="sample-tag sm">Sample</span></p>
              <div class="kpis" id="kpis"></div>
              <div class="queue">
                <p class="scr-k"><span>${esc(O.queueTitle)}</span> <span class="q-count" id="q-count"></span></p>
                <ul class="q-list" id="q-list"></ul>
              </div>
              <div class="q-done" id="q-done"></div>
              <p class="sr-only" id="q-live" aria-live="polite"></p>
            </div>
          </div>
          <p class="scr-note">${esc(O.sampleNote)}</p>
        </div>
      </div>
    </div>
    ${stopEnd(2)}`;

  /* ---------- How we work ---------- */
  const H = A.how;
  $('#how').innerHTML = `
    ${stopHead(3, H, 'how-title')}
    <div class="how-grid">
      <div class="stages">${H.stages.map((s, i) => `
        <article class="stage" id="stage-${s.id}" data-stage="${i}">
          <a class="milestone" href="#stage-${s.id}" data-wp data-ms="${i}" aria-label="Stage ${s.number}: ${esc(s.name)}"><span class="ms-box" aria-hidden="true"></span><span class="ms-n" aria-hidden="true">${s.number}</span>${tip(s.name, s.when)}</a>
          <p class="stage-when"><span class="stage-num">${s.number}</span><b>${esc(s.name)}</b><span aria-hidden="true">·</span><span>${esc(s.when)}</span></p>
          <h3>${esc(s.title)}</h3>
          <p>${esc(s.body)}</p>
          <ul class="points">${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        </article>`).join('')}
      </div>
      <div class="dash-wrap">
        <div class="dash" id="dash">
          <div class="dash-top">
            <div class="dash-tabs" role="group" aria-label="Stages">${H.stages.map((s, i) => `<button type="button" class="dash-tab" data-go="${i}"><span>${s.number}</span> ${esc(s.name)}</button>`).join('')}</div>
            <span class="sample-tag">${esc(H.sampleNote)}</span>
          </div>
          <p class="dash-k" id="dash-k"></p>
          <h3 class="dash-title" id="dash-title"></h3>
          <div class="dash-stat"><span class="dash-num" id="dash-num">0</span><span class="dash-of" id="dash-of"></span></div>
          <p class="dash-label" id="dash-label"></p>
          <div class="dash-meter" id="dash-meter-wrap"><span id="dash-meter"></span></div>
          <ul class="dash-list" id="dash-list"></ul>
          <div class="dash-chart" id="dash-chart">
            <svg viewBox="0 0 360 160" id="chart-svg" role="img" aria-label="Sample area chart for the Partner stage"></svg>
            <div class="chart-card" id="chart-card" hidden></div>
            <p class="chart-empty" id="chart-empty">Chart appears at stage 03 · Partner</p>
          </div>
        </div>
      </div>
    </div>
    ${stopEnd(3)}`;

  /* ---------- Work ---------- */
  const Wk = A.work;
  $('#work').innerHTML = `
    ${stopHead(4, Wk, 'work-title')}
    <ul class="cases">${Wk.items.map((c) => `
      <li><a class="case" href="${esc(c.href)}">
        <span class="case-art" aria-hidden="true"><svg viewBox="0 0 200 120"><g class="case-c">${contours(200, 120, 31, 6)}</g><path d="M14 98 C60 92 70 40 110 46 S170 24 188 18" class="case-path"/><circle cx="188" cy="18" r="5" class="case-pin"/></svg></span>
        <span class="case-body"><span class="case-tag">${esc(c.tag)}</span><h3>${esc(c.name)}</h3><span class="case-line">${esc(c.line)}</span></span>
        <span class="pill" aria-hidden="true">Open ↗</span>
      </a></li>`).join('')}
    </ul>
    ${stopEnd(4)}`;

  /* ---------- About ---------- */
  const Ab = A.about;
  $('#about').innerHTML = `
    ${stopHead(5, Ab, 'about-title')}
    <ul class="people">${Ab.people.map((p) => `
      <li class="person"><img src="${esc(p.photo)}" alt="Portrait of ${esc(p.name)}" width="112" height="112" loading="lazy"><h3>${esc(p.name)}</h3><p class="role">${esc(p.role)}</p><p>${esc(p.line)}</p></li>`).join('')}
    </ul>
    ${stopEnd(5)}`;

  /* ---------- Talk ---------- */
  const T = A.talk;
  const fid = ['f-name', 'f-email', 'f-biz', 'f-need'];
  const ftype = ['text', 'email', 'text'];
  const fauto = ['name', 'email', 'organization'];
  $('#talk').innerHTML = `
    ${stopHead(6, T, 'talk-title')}
    <form class="talk-form" id="talk-form" novalidate>
      ${T.fields.slice(0, 3).map((f, i) => `<label class="field"><span>${esc(f)}</span><input id="${fid[i]}" name="${fid[i]}" type="${ftype[i]}" autocomplete="${fauto[i]}" required></label>`).join('')}
      <label class="field field-wide"><span>${esc(T.fields[3])}</span><textarea id="f-need" name="f-need" rows="4" required></textarea></label>
      <div class="talk-actions">
        <button class="btn btn-primary" type="submit" id="talk-send"><span class="btn-label">${esc(T.submit)}</span></button>
        <a class="btn btn-ghost" href="${esc(A.brand.whatsappHref)}" target="_blank" rel="noopener">${esc(T.whatsapp)} <span aria-hidden="true">↗</span></a>
        <p class="talk-status" id="talk-status" aria-live="polite"></p>
      </div>
      <p class="talk-meta">${esc(A.brand.email)} · ${esc(A.brand.whatsapp)} · ${esc(A.brand.where)}</p>
    </form>
    ${stopEnd(6)}`;

  $('#talk-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const missing = [...f.querySelectorAll('[required]')].filter((el) => !el.value.trim());
    const st = $('#talk-status');
    if (missing.length) { st.textContent = 'Please fill in every field.'; missing[0].focus(); return; }
    st.textContent = 'This is a mockup, so nothing was sent.';
  });

  $('#foot').innerHTML = `<p>${esc(A.footer.line)}</p><p class="foot-note">${esc(A.footer.note)}</p>`;

  /* ---------- Try your AI OS ---------- */
  const tryState = { type: 'clinic', mods: new Set(['support', 'bookings']), mode: 'assisted', items: {} };
  const words = (txt) => {
    const b = O.businessTypes.find((x) => x.id === tryState.type);
    return txt.replace(/\{customers\}/g, b.customers).replace(/\{customer\}/g, b.customer);
  };
  const kpiCols = (n) => (n <= 3 ? n : n % 3 !== 1 ? 3 : n % 4 !== 1 ? 4 : 2);

  const renderTry = () => {
    const b = O.businessTypes.find((x) => x.id === tryState.type);
    const mods = O.modules.filter((m) => tryState.mods.has(m.id));
    const mode = O.modes.find((m) => m.id === tryState.mode);
    $$('#try-types .chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.type === tryState.type)));
    $$('#try-mods input').forEach((c) => { c.checked = tryState.mods.has(c.value); });
    $$('#try-modes input').forEach((c) => { c.checked = c.value === tryState.mode; });
    $('#mode-line').textContent = mode.line;
    $('#scr-title').textContent = `${b.company} · Your AI OS`;
    $('#scr-co').textContent = b.company;
    $('#scr-mods').innerHTML = mods.map((m) => `<li><span class="dot" aria-hidden="true"></span><span>${esc(m.name)}<small>${esc(m.agent)}</small></span></li>`).join('');
    const modeTxt = { shadow: 'Shadow mode: drafts only, nothing is sent', assisted: 'Assisted mode: a person approves each action', auto: 'Auto mode: routine work is done, big items wait' };
    $('#scr-mode').innerHTML = `<span class="mode-pill mode-${mode.id}">${esc(mode.name)}</span>${esc(modeTxt[mode.id])}`;
    const kp = $('#kpis');
    kp.style.setProperty('--cols', kpiCols(mods.length));
    kp.innerHTML = mods.map((m) => `<div class="kpi"><span class="kpi-v">${esc(m.kpi.value)}</span><span class="kpi-l">${esc(m.kpi.label)}</span></div>`).join('');

    const items = [];
    mods.forEach((m) => m.queue.forEach((q, j) => items.push({ key: `${m.id}-${j}`, text: words(q.text), routine: q.value === 'Done', m })));
    const list = $('#q-list');
    const done = [], back = [];
    let pending = [];
    if (tryState.mode === 'shadow') {
      pending = items;
      list.innerHTML = items.map((it) => `<li class="q-item is-draft"><span class="q-agent">${esc(it.m.agent)}</span><p>${esc(it.text)}</p><span class="q-badge">Draft only · not sent</span></li>`).join('');
    } else {
      items.forEach((it) => {
        const st = tryState.items[it.key];
        if (st === 'done') done.push({ ...it, how: 'Approved' });
        else if (st === 'back') back.push(it);
        else if (tryState.mode === 'auto' && it.routine) done.push({ ...it, how: 'Done by agent' });
        else pending.push(it);
      });
      list.innerHTML = pending.length ? pending.map((it) => `<li class="q-item" data-key="${it.key}"><span class="q-agent">${esc(it.m.agent)}</span><p>${esc(it.text)}</p>
        <div class="q-btns"><button type="button" class="btn btn-sm btn-approve" data-act="done">Approve</button><button type="button" class="btn btn-sm btn-back" data-act="back">Send back</button></div></li>`).join('')
        : '<li class="q-empty">Nothing waiting for a person.</li>';
    }
    $('#q-count').textContent = String(pending.length);
    $('#q-done').innerHTML = tryState.mode === 'shadow'
      ? '<p class="q-shadow">Nothing goes out in Shadow mode. We compare these drafts with what your team did.</p>'
      : `<div class="q-col"><p class="scr-k">Done <span class="q-count">${done.length}</span></p><ul>${done.map((d) => `<li><span class="ok" aria-hidden="true">✓</span>${esc(d.text)}<small>${esc(d.how)}</small></li>`).join('') || '<li class="q-empty">None yet</li>'}</ul></div>
         <div class="q-col"><p class="scr-k">Sent back <span class="q-count">${back.length}</span></p><ul>${back.map((d) => `<li><span class="bk" aria-hidden="true">↩</span>${esc(d.text)}</li>`).join('') || '<li class="q-empty">None yet</li>'}</ul></div>`;
  };

  $('#try-types').addEventListener('click', (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    tryState.type = c.dataset.type; renderTry();
  });
  $('#try-mods').addEventListener('change', (e) => {
    const c = e.target; const w = $('#try-warn');
    if (!c.checked && tryState.mods.size === 1) { c.checked = true; w.textContent = 'Keep at least one module.'; return; }
    w.textContent = '';
    if (c.checked) tryState.mods.add(c.value); else tryState.mods.delete(c.value);
    renderTry();
  });
  $('#try-modes').addEventListener('change', (e) => { tryState.mode = e.target.value; tryState.items = {}; renderTry(); });
  $('#q-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const li = b.closest('.q-item'); const key = li.dataset.key; const act = b.dataset.act;
    tryState.items[key] = act;
    const msg = act === 'done' ? 'Approved. Moved to Done.' : 'Sent back to the agent.';
    li.classList.add('is-confirm', act === 'done' ? 'c-done' : 'c-back');
    li.innerHTML = `<p class="q-confirm"><span aria-hidden="true">${act === 'done' ? '✓' : '↩'}</span> ${msg}</p>`;
    $('#q-live').textContent = msg;
    setTimeout(renderTry, RM ? 900 : 1300);
  });
  renderTry();

  /* ---------- How we work dashboard ---------- */
  let dashStage = -1, dashRun = 0;
  const fmt = (n) => Math.round(n).toLocaleString('en-GB');
  const countUp = (el, from, to, ms, run) => {
    if (RM) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = (t) => {
      if (run !== dashRun) return;
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const stateIcon = { done: '✓', active: '●', todo: '○', up: '↑', down: '↓' };
  const stateWord = { done: 'Done', active: 'In progress', todo: 'To do', up: 'Going up', down: 'Going down' };

  const CH = { w: 360, h: 160, l: 34, r: 10, t: 12, b: 26, max: 60 };
  const chartGeo = (series) => {
    const iw = CH.w - CH.l - CH.r, ih = CH.h - CH.t - CH.b;
    return series.map((v, i) => [CH.l + (i / (series.length - 1)) * iw, CH.t + ih - (v / CH.max) * ih]);
  };
  const drawChart = (series, run) => {
    const svg = $('#chart-svg');
    const pts = chartGeo(series);
    const base = CH.h - CH.b;
    let grid = '';
    [0, 20, 40, 60].forEach((v) => {
      const y = CH.t + (CH.h - CH.t - CH.b) * (1 - v / CH.max);
      grid += `<line class="ch-grid" x1="${CH.l}" x2="${CH.w - CH.r}" y1="${y}" y2="${y}"/><text class="ch-tick" x="${CH.l - 6}" y="${y + 3}" text-anchor="end">${v}</text>`;
    });
    pts.forEach((p, i) => { if (i % 2 === 0 || i === pts.length - 1) grid += `<text class="ch-tick" x="${p[0]}" y="${base + 14}" text-anchor="middle">${i + 1}</text>`; });
    const line = 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L');
    const area = `${line}L${pts[pts.length - 1][0]} ${base}L${pts[0][0]} ${base}Z`;
    svg.innerHTML = `<defs><linearGradient id="ch-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fe3c8" stop-opacity=".42"/><stop offset="1" stop-color="#7fe3c8" stop-opacity="0"/></linearGradient></defs>
      ${grid}<line class="ch-axis" x1="${CH.l}" x2="${CH.w - CH.r}" y1="${base}" y2="${base}"/><line class="ch-axis" x1="${CH.l}" x2="${CH.l}" y1="${CH.t}" y2="${base}"/>
      <text class="ch-tick ch-axl" x="${CH.w - CH.r}" y="${CH.h - 1}" text-anchor="end">Month</text>
      <path class="ch-area" d="${area}"/><path class="ch-line" id="ch-line" d="${line}"/>
      <line class="ch-cursor" id="ch-cursor" y1="${CH.t}" y2="${base}" x1="0" x2="0"/><circle class="ch-dot" id="ch-dot" r="4" cx="-10" cy="-10"/>
      <rect class="ch-hit" x="${CH.l}" y="0" width="${CH.w - CH.l - CH.r}" height="${CH.h}"/>`;
    const ln = $('#ch-line');
    if (!RM) {
      const L = ln.getTotalLength();
      ln.style.strokeDasharray = `${L} ${L}`; ln.style.strokeDashoffset = L;
      svg.classList.remove('drawn');
      requestAnimationFrame(() => requestAnimationFrame(() => { if (run === dashRun) { svg.classList.add('drawn'); ln.style.strokeDashoffset = 0; } }));
    } else svg.classList.add('drawn');
    svg.dataset.series = JSON.stringify(series);
  };
  const chart = $('#dash-chart');
  let chIdx = -1;
  const showPoint = (i) => {
    const svg = $('#chart-svg'); if (!svg.dataset.series) return;
    const series = JSON.parse(svg.dataset.series);
    const card = $('#chart-card');
    chart.classList.toggle('hovering', i >= 0);
    if (i < 0) { card.hidden = true; $('#ch-dot')?.setAttribute('cx', -10); $('#ch-cursor')?.setAttribute('x1', -10); $('#ch-cursor')?.setAttribute('x2', -10); return; }
    chIdx = i;
    const [x, y] = chartGeo(series)[i];
    $('#ch-dot').setAttribute('cx', x); $('#ch-dot').setAttribute('cy', y);
    $('#ch-cursor').setAttribute('x1', x); $('#ch-cursor').setAttribute('x2', x);
    card.hidden = false;
    card.innerHTML = `<b>Month ${i + 1}</b><span>${series[i]}</span><em>Sample</em>`;
    const rect = svg.getBoundingClientRect();
    const px = (x / CH.w) * rect.width, py = (y / CH.h) * rect.height;
    card.style.left = `${Math.min(rect.width - 90, Math.max(0, px - 45))}px`;
    card.style.top = `${Math.max(0, py - 58)}px`;
  };
  chart.addEventListener('pointermove', (e) => {
    if (dashStage !== 2) return;
    const svg = $('#chart-svg'); const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * CH.w;
    const n = H.stages[2].dash.series.length;
    const i = Math.round(((x - CH.l) / (CH.w - CH.l - CH.r)) * (n - 1));
    showPoint(Math.max(0, Math.min(n - 1, i)));
  });
  chart.addEventListener('pointerleave', () => showPoint(-1));
  chart.addEventListener('keydown', (e) => {
    if (dashStage !== 2) return;
    const n = H.stages[2].dash.series.length;
    if (e.key === 'ArrowRight') { showPoint(Math.min(n - 1, chIdx + 1)); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { showPoint(Math.max(0, chIdx - 1)); e.preventDefault(); }
  });
  chart.addEventListener('blur', () => showPoint(-1));

  const setStage = (i) => {
    if (i === dashStage) return;
    dashStage = i; const run = ++dashRun;
    const s = H.stages[i]; const d = s.dash;
    $$('.dash-tab').forEach((t, k) => t.setAttribute('aria-current', k === i ? 'step' : 'false'));
    $$('.stage').forEach((t, k) => t.classList.toggle('is-active', k === i));
    $$('.milestone').forEach((t, k) => t.classList.toggle('is-active', k === i));
    const dash = $('#dash');
    dash.dataset.stage = s.id;
    dash.classList.add('swapping');
    setTimeout(() => {
      if (run !== dashRun) return;
      $('#dash-k').textContent = `Stage ${s.number} · ${s.name} · ${s.when}`;
      $('#dash-title').textContent = d.title;
      $('#dash-label').textContent = d.stat.label;
      $('#dash-of').textContent = d.stat.of ? `of ${d.stat.of}` : '';
      const mw = $('#dash-meter-wrap');
      mw.classList.toggle('off', !d.stat.of);
      $('#dash-meter').style.width = '0%';
      if (d.stat.of) setTimeout(() => { if (run === dashRun) $('#dash-meter').style.width = `${(d.stat.to / d.stat.of) * 100}%`; }, 60);
      $('#dash-num').textContent = fmt(d.stat.from);
      countUp($('#dash-num'), d.stat.from, d.stat.to, 1800, run);
      const ul = $('#dash-list');
      ul.innerHTML = d.list.map((it) => `<li class="dl pending s-${it.state}"><span class="dl-ico" aria-hidden="true">${stateIcon[it.state]}</span><span class="dl-t">${esc(it.label)}</span><span class="dl-s">${stateWord[it.state]}</span></li>`).join('');
      $$('.dl', ul).forEach((li, k) => {
        if (RM) li.classList.remove('pending');
        else setTimeout(() => { if (run === dashRun) li.classList.remove('pending'); }, 500 + k * 520);
      });
      chart.classList.toggle('has-chart', Boolean(d.series));
      chart.tabIndex = d.series ? 0 : -1;
      if (d.series) { drawChart(d.series, run); $('#chart-svg').setAttribute('aria-label', `Sample area chart, months 1 to ${d.series.length}: ${d.series.join(', ')}`); }
      else { $('#chart-svg').innerHTML = ''; delete $('#chart-svg').dataset.series; showPoint(-1); }
      dash.classList.remove('swapping');
    }, RM ? 0 : 280);
  };
  $$('.dash-tab').forEach((t) => t.addEventListener('click', () => {
    const st = $(`#stage-${H.stages[+t.dataset.go].id}`);
    st.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' });
    setStage(+t.dataset.go);
  }));
  const stageIO = new IntersectionObserver((ents) => {
    ents.forEach((en) => { if (en.isIntersecting) setStage(+en.target.dataset.stage); });
  }, { rootMargin: '-42% 0px -42% 0px' });
  $$('.stage').forEach((s) => stageIO.observe(s));
  setStage(0);

  /* ---------- The route: path, token, markers, HUD ---------- */
  const main = $('#main');
  const svg = $('#route');
  const pBase = $('#route-base'), pGlow = $('#route-glow'), pLine = $('#route-line');
  const token = $('#token');
  let R = { L: 0, sx: [], sy: [], sl: [], wps: [] };
  let cur = 0, target = 0, raf = 0;

  const layoutRoute = () => {
    const mr = main.getBoundingClientRect();
    const W = main.clientWidth, Hh = main.scrollHeight;
    svg.setAttribute('width', W); svg.setAttribute('height', Hh);
    svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    const wps = $$('[data-wp]', main).filter((el) => el.offsetParent !== null).map((el) => {
      const r = el.getBoundingClientRect();
      const tr = el.classList.contains('marker') || el.classList.contains('milestone') ? el.querySelector('span') : el;
      const rr = tr ? tr.getBoundingClientRect() : r;
      return { el, x: rr.left + rr.width / 2 - mr.left, y: rr.top + rr.height / 2 - mr.top };
    }).sort((a, b) => a.y - b.y);
    if (wps.length < 2) return;
    let d = `M${wps[0].x.toFixed(1)} ${wps[0].y.toFixed(1)}`;
    for (let i = 1; i < wps.length; i++) {
      const p = wps[i - 1], q = wps[i];
      const c = (q.y - p.y) * 0.55;
      d += `C${p.x.toFixed(1)} ${(p.y + c).toFixed(1)} ${q.x.toFixed(1)} ${(q.y - c).toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
    }
    [pBase, pGlow, pLine].forEach((p) => p.setAttribute('d', d));
    const L = pLine.getTotalLength();
    const sx = [], sy = [], sl = [];
    let maxY = -Infinity;
    for (let l = 0; l <= L; l += 6) {
      const pt = pLine.getPointAtLength(l);
      sx.push(pt.x); sl.push(l);
      maxY = Math.max(maxY, pt.y); sy.push(maxY); // monotonic for lookups
    }
    wps.forEach((w) => {
      let best = 0, bd = Infinity;
      for (let i = 0; i < sl.length; i++) {
        const pt = pLine.getPointAtLength(sl[i]);
        const dd = (pt.x - w.x) ** 2 + (pt.y - w.y) ** 2;
        if (dd < bd) { bd = dd; best = sl[i]; }
        if (sy[i] > w.y + 400) break;
      }
      w.len = best;
    });
    R = { L, sx, sy, sl, wps, top: mr.top + window.scrollY };
    [pLine, pGlow].forEach((p) => { p.style.strokeDasharray = `${L} ${L}`; });
    if (RM) { [pLine, pGlow].forEach((p) => { p.style.strokeDashoffset = 0; }); }
    computeTarget(); cur = target; paint();
  };

  const lenAtY = (y) => {
    const { sy, sl } = R;
    if (!sy.length) return 0;
    if (y <= sy[0]) return 0;
    let lo = 0, hi = sy.length - 1;
    if (y >= sy[hi]) return R.L;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sy[m] < y) lo = m + 1; else hi = m; }
    return sl[lo];
  };
  const computeTarget = () => {
    const vh = window.innerHeight;
    const atBottom = window.scrollY + vh >= document.documentElement.scrollHeight - 4;
    target = atBottom ? R.L : lenAtY(window.scrollY + vh * 0.62 - R.top);
  };
  const pointAt = (l) => {
    const i = Math.min(R.sl.length - 1, Math.max(0, Math.round(l / 6)));
    const pt = pLine.getPointAtLength(R.sl[i]);
    return pt;
  };
  const paint = () => {
    if (!R.L) return;
    if (!RM) [pLine, pGlow].forEach((p) => { p.style.strokeDashoffset = R.L - cur; });
    const pt = pointAt(RM ? target : cur);
    token.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
    const now = RM ? R.L : cur;
    R.wps.forEach((w) => w.el.classList.toggle('lit', now >= w.len - 3));
  };
  const tick = () => {
    raf = 0;
    const diff = target - cur;
    cur = Math.abs(diff) < 0.5 ? target : cur + diff * 0.14;
    paint();
    if (cur !== target) raf = requestAnimationFrame(tick);
  };

  /* Current section, menu, HUD, minimap */
  const sections = STOPS.map((s) => document.getElementById(s.id));
  let curStop = -1;
  const setCurrent = (i) => {
    if (i === curStop) return;
    curStop = i;
    const s = STOPS[i], next = STOPS[i + 1];
    $$('[data-nav]').forEach((a) => {
      const on = a.dataset.nav === s.id;
      if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
    $('#hud-count').textContent = `Stop ${i + 1} of ${N}`;
    $('#hud-name').textContent = s.name;
    const nx = $('#hud-next');
    if (next) { nx.href = `#${next.id}`; $('.hud-next-k', nx).textContent = 'Next'; $('#hud-next-name').textContent = next.name; $('span[aria-hidden]', nx).textContent = '↓'; }
    else { nx.href = '#home'; $('.hud-next-k', nx).textContent = 'Back to'; $('#hud-next-name').textContent = 'Start'; $('span[aria-hidden]', nx).textContent = '↑'; }
    $$('.hud-dot').forEach((d, k) => {
      d.classList.toggle('passed', k < i);
      if (k === i) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current');
    });
    $('#hud-bar-fill').style.width = `${(i / (N - 1)) * 100}%`;
    $$('.mm-stop').forEach((d, k) => {
      d.classList.toggle('passed', k < i);
      d.classList.toggle('is-here', k === i);
      if (k === i) d.setAttribute('aria-current', 'location'); else d.removeAttribute('aria-current');
    });
    $('#mm-here').textContent = s.name;
    const mm = $('#mm-line');
    const ML = mm.getTotalLength();
    mm.style.strokeDasharray = `${ML} ${ML + 20}`;
    mm.style.strokeDashoffset = ML * (1 - i / (N - 1));
  };
  const onScroll = () => {
    const y = window.scrollY + window.innerHeight * 0.38;
    let i = 0;
    sections.forEach((s, k) => { if (s.getBoundingClientRect().top + window.scrollY <= y) i = k; });
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) i = N - 1;
    setCurrent(i);
    computeTarget();
    if (RM) paint(); else if (!raf) raf = requestAnimationFrame(tick);
    if (!RM) terrain.style.transform = `translate3d(0, ${(-window.scrollY * 0.16).toFixed(1)}px, 0)`;
    topEl.classList.toggle('scrolled', window.scrollY > 10);
  };

  /* Terrain background (parallax contours) */
  const terrain = $('#terrain-svg');
  let terrW = 0;
  const drawTerrain = () => {
    const w = window.innerWidth;
    if (Math.abs(w - terrW) < 40 && terrain.innerHTML) return;
    terrW = w;
    const docH = document.documentElement.scrollHeight;
    const h = Math.round(window.innerHeight + (docH - window.innerHeight) * 0.16 + 200);
    terrain.setAttribute('width', w); terrain.setAttribute('height', h);
    terrain.setAttribute('viewBox', `0 0 ${w} ${h}`);
    terrain.innerHTML = contours(w, h, 2026, w < 700 ? 1.6 : 0.85);
  };

  let rto = 0;
  const relayout = () => { clearTimeout(rto); rto = setTimeout(() => { drawTerrain(); layoutRoute(); onScroll(); }, 120); };
  new ResizeObserver(relayout).observe(main);
  window.addEventListener('resize', relayout);
  window.addEventListener('scroll', onScroll, { passive: true });
  document.fonts?.ready.then(relayout);
  window.addEventListener('load', relayout);
  drawTerrain(); layoutRoute(); onScroll();
})();
