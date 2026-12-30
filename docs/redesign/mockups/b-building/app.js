/* Mockup B, "The building": every section is a floor, a lift moves between them.
   All words come from window.AO (../shared/content.js). */
(() => {
  'use strict';
  const AO = window.AO;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  let RM = mq.matches;
  mq.addEventListener('change', (e) => { RM = e.matches; });
  const live = (msg) => { const l = $('#live'); l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 30); };

  const navLabel = (id) => (AO.nav.find((n) => n.id === id) || {}).label;
  // Lobby = home, floors 1 to 5, rooftop = talk.
  const FLOORS = [
    { id: 'home', key: 'L', code: 'L', place: 'Lobby', name: navLabel('home') },
    { id: 'services', key: '1', code: '01', place: 'Floor 1', name: navLabel('services') },
    { id: 'ai-os', key: '2', code: '02', place: 'Floor 2', name: navLabel('ai-os') },
    { id: 'how', key: '3', code: '03', place: 'Floor 3', name: navLabel('how') },
    { id: 'work', key: '4', code: '04', place: 'Floor 4', name: navLabel('work') },
    { id: 'about', key: '5', code: '05', place: 'Floor 5', name: navLabel('about') },
    { id: 'talk', key: 'R', code: 'R', place: 'Rooftop', name: AO.cta.label },
  ];
  const floorOf = (id) => FLOORS.find((f) => f.id === id);
  const ARROW_UP = '▲';
  const ARROW_DOWN = '▼';

  /* ---------- shared bits ---------- */
  const stackHTML = (id) => `<ol class="stack" aria-hidden="true">${FLOORS.slice().reverse().map((f) => `<li class="${f.id === id ? 'is-here' : ''}"><span>${f.key}</span></li>`).join('')}</ol>`;

  function plate(id, eyebrow) {
    const f = floorOf(id);
    return `<div class="plate">
      <div class="slab" aria-hidden="true"></div>
      <div class="wrap plate-row">
        <span class="plate-big" aria-hidden="true">${f.key === 'L' || f.key === 'R' ? f.key : f.code}</span>
        <p class="plate-label"><span class="plate-place">${f.place}</span><span class="dot" aria-hidden="true">·</span><span>${esc(eyebrow || f.name)}</span></p>
        <div class="plate-here">${stackHTML(id)}<span>You are here</span></div>
      </div>
    </div>`;
  }

  function nextCue(fromId) {
    const i = FLOORS.findIndex((f) => f.id === fromId);
    const n = FLOORS[i + 1];
    if (!n) {
      return `<div class="wrap floor-end"><a class="next" href="#home" data-ride="home">
        <span class="next-k">Back to the lobby</span><span class="next-f">Lobby ${ARROW_DOWN}</span></a></div>`;
    }
    return `<div class="wrap floor-end"><a class="next" href="#${n.id}" data-ride="${n.id}">
      <span class="next-k">Next floor: ${esc(n.name)}</span><span class="next-f">${n.place} ${ARROW_UP}</span></a></div>`;
  }

  /* ---------- header menu + lift buttons ---------- */
  const menuItems = AO.nav.map((n) => `<li><a href="#${n.id}" data-ride="${n.id}" data-nav="${n.id}">${esc(n.label)}</a></li>`).join('');
  $('#menu-list').innerHTML = menuItems;
  const cta = $('#top-cta');
  cta.textContent = AO.cta.label;
  cta.dataset.nav = AO.cta.id;

  $('#lift-buttons').innerHTML = FLOORS.slice().reverse().map((f) => `<li>
    <a class="lift-btn" href="#${f.id}" data-ride="${f.id}" data-lift="${f.id}">
      <span class="lb-name"><span class="lb-place">${f.place}</span>${esc(f.name)}</span>
      <span class="lb-key" aria-hidden="true">${f.key}</span>
      <span class="sr-only">${f.place}: </span>
    </a></li>`).join('');
  // Accessible names read "Floor 2: Your AI OS"
  $$('.lift-btn').forEach((a) => { const f = floorOf(a.dataset.lift); a.setAttribute('aria-label', `${f.place}: ${f.name}`); });

  /* ---------- Lobby (hero) ---------- */
  const BANDS = { talk: [60, 140], about: [140, 232], work: [232, 324], how: [324, 416], 'ai-os': [416, 508], services: [508, 600], home: [600, 740] };
  const VB_H = 800;

  function panes(y0, y1, seed, lobby) {
    const zones = [[52, 290, lobby ? 4 : 7], [342, 408, lobby ? 1 : 2]];
    let out = '';
    zones.forEach(([a, b, n], zi) => {
      const gap = 4;
      const w = (b - a - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) {
        const x = a + i * (w + gap);
        const lit = lobby || ((seed * 7 + i * 3 + zi * 5) % 5) < 3;
        const top = y0 + 9;
        const h = y1 - y0 - 15;
        out += `<rect class="pane${lit ? ' lit' : ''}" x="${x.toFixed(1)}" y="${top}" width="${w.toFixed(1)}" height="${h}"/>`;
        if (!lit) out += `<path class="refl" d="M${(x + 5).toFixed(1)} ${y1 - 12} L${(x + w - 5).toFixed(1)} ${top + 10}"/>`;
        if (lit && !lobby && (i + seed) % 2 === 0) {
          const cx = x + w / 2;
          out += `<g class="ppl"><rect x="${(x + 4).toFixed(1)}" y="${y1 - 22}" width="${(w - 8).toFixed(1)}" height="2"/>`;
          if ((i + seed) % 4 === 0) out += `<circle cx="${cx.toFixed(1)}" cy="${y1 - 36}" r="3.2"/><path d="M${(cx - 5).toFixed(1)} ${y1 - 22} q5 -11 10 0z"/>`;
          out += '</g>';
        }
        if (lit && !lobby) out += `<path class="lamp" d="M${(x + w / 2 - 6).toFixed(1)} ${top + 2}h12"/>`;
      }
    });
    return out;
  }

  function buildingSVG() {
    let s = `<svg class="bld-svg" viewBox="0 0 600 800" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="warm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9c2"/><stop offset="1" stop-color="#f1bd6c"/></linearGradient>
      <linearGradient id="warmHi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3da"/><stop offset="1" stop-color="#f6c97f"/></linearGradient>
      <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e3e8e8"/><stop offset="1" stop-color="#bcc6c8"/></linearGradient>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f2ec" stop-opacity="0"/><stop offset="1" stop-color="#e2ddd2"/></linearGradient>
      <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#d8d3c8"/><path d="M0 0V6" stroke="#9b958a" stroke-width="1"/></pattern>
      <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#1a1f1d" stroke-opacity=".05"/></pattern>
    </defs>
    <rect width="600" height="800" fill="url(#grid)"/>
    <rect x="0" y="560" width="600" height="180" fill="url(#sky)"/>`;
    // level lines to the label column
    [140, 232, 324, 416, 508, 600, 740].forEach((y) => {
      s += `<path class="lvl-line" d="M432 ${y}H596"/><path class="lvl" d="M8 ${y - 7}l7 7 7-7z"/>`;
    });
    s += '<path class="dim" d="M24 140V740M20 140h8M20 740h8"/>';
    // lift core (behind floors)
    s += '<rect class="core" x="296" y="88" width="40" height="652"/><path class="cable" d="M316 92V700"/>';
    // floors
    const order = ['about', 'work', 'how', 'ai-os', 'services'];
    order.forEach((id, k) => {
      const [y0, y1] = BANDS[id];
      s += `<g class="fl" data-id="${id}"><rect class="room-bg" x="44" y="${y0}" width="372" height="${y1 - y0}"/>${panes(y0, y1, k + 2, false)}</g>`;
    });
    // lobby
    {
      const [y0, y1] = BANDS.home;
      s += `<g class="fl fl-lobby" data-id="home"><rect class="room-bg" x="44" y="${y0}" width="372" height="${y1 - y0}"/>${panes(y0, y1, 1, true)}
        <rect class="canopy" x="96" y="652" width="168" height="7"/>
        <text class="fascia" x="180" y="646" text-anchor="middle">ACTUATE OPS</text>
        <rect class="entry" x="150" y="672" width="60" height="68"/><path class="entry-l" d="M180 672V740M150 706h60"/>
      </g>`;
    }
    // rooftop
    s += `<g class="fl fl-roof" data-id="talk">
      <rect class="roof-hit" x="36" y="60" width="388" height="80"/>
      <path class="pergola" d="M70 128V84M140 128V84M210 128V84M60 84H252M60 90H252"/>
      <path class="slats" d="${Array.from({ length: 13 }, (_, i) => `M${66 + i * 15} 80v14`).join('')}"/>
      <rect class="planter" x="84" y="116" width="40" height="12"/><rect class="planter" x="160" y="116" width="40" height="12"/>
      <circle class="shrub" cx="94" cy="110" r="8"/><circle class="shrub" cx="108" cy="106" r="10"/><circle class="shrub" cx="176" cy="108" r="9"/><circle class="shrub" cx="190" cy="111" r="7"/>
      <rect class="machine" x="288" y="92" width="56" height="36"/><path class="louvre" d="M296 100h40M296 106h40M296 112h40M296 118h40"/>
      <circle class="tree" cx="384" cy="96" r="16"/><path class="trunk" d="M384 112v16"/>
      <path class="rail" d="M36 116H424M36 116V128M424 116V128${Array.from({ length: 25 }, (_, i) => `M${40 + i * 16} 116v12`).join('')}"/>
    </g>`;
    s += '<rect class="parapet" x="34" y="128" width="392" height="10"/>';
    // slabs (section cut)
    [232, 324, 416, 508, 600].forEach((y) => { s += `<rect class="slab-cut" x="30" y="${y - 4}" width="400" height="8"/>`; });
    s += '<rect class="frame" x="40" y="138" width="380" height="602"/>';
    s += '<path class="mull" d="M292 138V740M340 138V740"/>';
    // lift car
    s += '<g class="car" id="car"><rect x="299" y="0" width="34" height="58" rx="1.5"/><path d="M316 0V58M302 10h28"/></g>';
    // ground
    s += `<rect class="plinth" x="26" y="740" width="408" height="10"/><path class="ground" d="M0 750H600"/>
      <g class="street"><circle cx="470" cy="722" r="18"/><path d="M470 740v10"/><circle cx="528" cy="728" r="12"/><path d="M528 740v10"/><path class="kerb" d="M0 770H600" /></g>`;
    // highlight overlays
    Object.entries(BANDS).forEach(([id, [y0, y1]]) => {
      s += `<rect class="hl" data-hl="${id}" x="34" y="${y0}" width="392" height="${y1 - y0}"/>`;
    });
    s += '</svg>';
    return s;
  }

  function carY(id) { const [, y1] = BANDS[id]; return id === 'talk' ? 70 : y1 - 64; }

  const H = AO.hero;
  const doorFloor = (id) => floorOf(id);
  $('#home').innerHTML = `
    <div class="wrap lobby">
      <div class="lobby-text">
        <p class="lobby-plate"><span class="plate-place">Lobby</span><span class="dot" aria-hidden="true">·</span><span>${esc(navLabel('home'))}</span><span class="here-pill">You are here</span></p>
        <p class="kicker">${esc(H.kicker)}</p>
        <h1 id="home-title" tabindex="-1">${esc(H.title)}</h1>
        <p class="lede">${esc(H.lede)}</p>
        <div class="btns">
          <a class="btn btn-primary btn-lg" href="#talk" data-ride="talk">${esc(H.primary)}</a>
          <a class="btn btn-ghost btn-lg" href="#try" data-ride="try">${esc(H.secondary)}</a>
        </div>
        <div class="directory">
          <p class="dir-h"><span>Lobby directory</span><span>Floor</span></p>
          <ul>${H.doors.map((d) => { const f = doorFloor(d.id); return `<li><a href="#${d.id}" data-ride="${d.id}">
            <span class="dir-k">${f.code}</span><span class="dir-t"><strong>${esc(d.label)}</strong><span>${esc(d.note)}</span></span><span class="dir-go" aria-hidden="true">Open ↗</span></a></li>`; }).join('')}</ul>
        </div>
      </div>
      <div class="lobby-bld">
        <p class="bld-hint"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2v8l2-2 2 4 1.5-.7-2-4H11z"/></svg>Point at a floor to see what is there. Click to ride the lift.</p>
        <div class="bld" id="bld">
          ${buildingSVG()}
          <ul class="bld-floors" aria-label="Floors of the building">
            ${FLOORS.slice().reverse().map((f) => { const [y0, y1] = BANDS[f.id]; return `<li style="top:${(y0 / VB_H) * 100}%;height:${((y1 - y0) / VB_H) * 100}%">
              <a href="#${f.id}" data-ride="${f.id}" data-floor="${f.id}" aria-label="${f.place}: ${esc(f.name)}">
                <span class="bf-label"><span class="bf-num">${f.code}</span><span class="bf-name">${esc(f.name)}</span></span>
              </a></li>`; }).join('')}
          </ul>
          <div class="tip" id="tip" aria-hidden="true"><span class="tip-t"></span><span class="tip-n"></span><span class="pill">Open ↗</span></div>
        </div>
      </div>
    </div>
    ${nextCue('home')}`;

  const bld = $('#bld');
  const car = $('#car');
  const tip = $('#tip');
  function moveCar(id) { car.style.transform = `translateY(${carY(id)}px)`; }
  moveCar('home');
  function showFloor(id) {
    $$('.fl, .hl', bld).forEach((g) => g.classList.toggle('on', (g.dataset.id || g.dataset.hl) === id));
    bld.classList.add('hovering');
    const f = floorOf(id);
    const door = H.doors.find((d) => d.id === id);
    $('.tip-t', tip).textContent = `${f.place} · ${f.name}`;
    $('.tip-n', tip).textContent = door ? door.note : '';
    $('.tip-n', tip).hidden = !door;
    const [y0, y1] = BANDS[id];
    const below = id === 'talk' || id === 'about';
    tip.classList.toggle('below', below);
    tip.style.top = `${((below ? y1 : y0) / VB_H) * 100}%`;
    tip.classList.add('show');
    moveCar(id);
  }
  function hideFloor() {
    $$('.fl, .hl', bld).forEach((g) => g.classList.remove('on'));
    bld.classList.remove('hovering');
    tip.classList.remove('show');
    moveCar('home');
  }
  $$('.bld-floors a').forEach((a) => {
    a.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') showFloor(a.dataset.floor); });
    a.addEventListener('pointerleave', hideFloor);
    a.addEventListener('focus', () => showFloor(a.dataset.floor));
    a.addEventListener('blur', hideFloor);
  });

  /* ---------- Floor 1: Services (five rooms) ---------- */
  const S = AO.services;
  $('#services').innerHTML = `${plate('services', S.eyebrow)}
    <div class="wrap">
      <header class="floor-head">
        <h2 id="services-title" tabindex="-1">${esc(S.title)}</h2>
        <p class="lede">${esc(S.lede)}</p>
      </header>
      <p class="plan-note"><span class="plan-sym" aria-hidden="true"></span>Floor plan · five rooms</p>
      <div class="plan">
        ${S.groups.map((g, i) => `<article class="room room-${g.id}" aria-labelledby="room-${g.id}">
          <span class="door-swing" aria-hidden="true"></span>
          <p class="room-no">Room 1.${i + 1}</p>
          <h3 id="room-${g.id}">${esc(g.name)}</h3>
          <p class="room-line">${esc(g.line)}</p>
          <ul class="room-items">${g.items.map((it) => `<li><strong>${esc(it.name)}</strong><span>${esc(it.line)}</span></li>`).join('')}</ul>
          <p class="room-ai"><span class="ai-tag">AI</span>${esc(g.ai)}</p>
        </article>`).join('')}
      </div>
    </div>
    ${nextCue('services')}`;

  /* ---------- Floor 2: Your AI OS ---------- */
  const A = AO.aiOs;
  $('#ai-os').innerHTML = `${plate('ai-os', A.eyebrow)}
    <div class="wrap">
      <header class="floor-head">
        <h2 id="ai-os-title" tabindex="-1">${esc(A.title)}</h2>
        <p class="lede">${esc(A.lede)}</p>
      </header>
      <div class="os-grid">
        <div class="tenants">
          <h3 class="mini-h">Modules</h3>
          <ul class="tenant-list">${A.modules.map((m, i) => `<li><span class="t-no">2.${String(i + 1).padStart(2, '0')}</span><strong>${esc(m.name)}</strong><span class="t-line">${esc(m.line)}</span><span class="t-agent">${esc(m.agent)}</span></li>`).join('')}</ul>
        </div>
        <div class="modes-box">
          <h3 class="mini-h">Modes</h3>
          <ol class="modes-list">${A.modes.map((m, i) => `<li><span class="m-step">${i + 1}</span><strong>${esc(m.name)}</strong><span>${esc(m.line)}</span></li>`).join('')}</ol>
          <p class="modes-note">${esc(A.modesNote)}</p>
        </div>
      </div>

      <div class="try" id="try" tabindex="-1">
        <div class="try-head">
          <h3>${esc(A.tryTitle)}</h3>
          <p>${esc(A.tryLede)}</p>
        </div>
        <div class="try-body">
          <div class="try-controls">
            <fieldset class="ctl"><legend><span class="ctl-n">1</span>Your business</legend>
              <div class="chips" id="biz">${A.businessTypes.map((b) => `<button type="button" class="chip" data-biz="${b.id}" aria-pressed="false">${esc(b.label)}</button>`).join('')}</div>
            </fieldset>
            <fieldset class="ctl"><legend><span class="ctl-n">2</span>Modules <span class="ctl-hint">pick one or more</span></legend>
              <div class="toggles" id="mods">${A.modules.map((m) => `<button type="button" class="tog" data-mod="${m.id}" aria-pressed="false"><span class="tog-box" aria-hidden="true"></span>${esc(m.name)}</button>`).join('')}</div>
              <p class="ctl-warn" id="mods-warn" aria-live="polite"></p>
            </fieldset>
            <fieldset class="ctl"><legend><span class="ctl-n">3</span>Mode</legend>
              <div class="seg" id="modes">${A.modes.map((m) => `<button type="button" data-mode="${m.id}" aria-pressed="false">${esc(m.name)}</button>`).join('')}</div>
              <p class="mode-line" id="mode-line"></p>
              <p class="modes-note small">${esc(A.modesNote)}</p>
            </fieldset>
          </div>
          <div class="screen" id="screen" aria-label="Sample AI OS screen" role="region">
            <div class="scr-bar">
              <span class="scr-dots" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="scr-co" id="scr-co"></span>
              <span class="scr-mode" id="scr-mode"></span>
            </div>
            <p class="scr-sample"><span class="sample">Sample</span>${esc(A.sampleNote)}</p>
            <div class="scr-in">
              <nav class="scr-side" aria-label="Sample modules"><p class="scr-side-h">Modules</p><ul id="scr-mods"></ul></nav>
              <div class="scr-main">
                <div class="kpis" id="kpis"></div>
                <div class="queue">
                  <div class="q-col q-need"><h4>${esc(A.queueTitle)} <span class="q-count" id="q-need-n"></span></h4><ul id="q-need"></ul></div>
                  <div class="q-col q-done"><h4>Done <span class="q-count" id="q-done-n"></span></h4><ul id="q-done"></ul>
                    <h4 class="q-back-h">Sent back <span class="q-count" id="q-back-n"></span></h4><ul id="q-back"></ul></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    ${nextCue('ai-os')}`;

  const os = { biz: A.businessTypes[0].id, mods: new Set(['support', 'bookings']), mode: 'assisted', status: {}, fresh: {} };
  const words = (t) => { const b = A.businessTypes.find((x) => x.id === os.biz); return t.replace(/\{customers\}/g, b.customers).replace(/\{customer\}/g, b.customer); };

  function kpiCols(n) {
    const phone = innerWidth < 640;
    if (n <= 1) return { c: 1 };
    const cands = phone ? [2, 3] : [3, 2, 4];
    for (const c of cands) if (c <= n && n % c !== 1) return { c };
    return { c: 2, wideFirst: true };
  }

  function renderOS() {
    const b = A.businessTypes.find((x) => x.id === os.biz);
    $$('#biz .chip').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.biz === os.biz)));
    $$('#mods .tog').forEach((el) => el.setAttribute('aria-pressed', String(os.mods.has(el.dataset.mod))));
    $$('#modes button').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.mode === os.mode)));
    const mode = A.modes.find((m) => m.id === os.mode);
    $('#mode-line').textContent = mode.line;
    $('#scr-co').textContent = b.company;
    $('#scr-mode').textContent = `${mode.name} mode`;
    $('#scr-mode').dataset.mode = os.mode;
    const mods = A.modules.filter((m) => os.mods.has(m.id));
    $('#scr-mods').innerHTML = mods.map((m, i) => `<li class="${i === 0 ? 'is-on' : ''}"><span class="sm-dot" aria-hidden="true"></span><span><strong>${esc(m.name)}</strong><em>${esc(m.agent)}</em></span></li>`).join('');
    const { c, wideFirst } = kpiCols(mods.length);
    const k = $('#kpis');
    k.style.setProperty('--cols', c);
    k.classList.toggle('wide-first', !!wideFirst);
    k.innerHTML = mods.map((m) => `<div class="kpi"><span class="kpi-v">${esc(m.kpi.value)}</span><span class="kpi-l">${esc(m.kpi.label)}</span><span class="sample sm">Sample</span></div>`).join('');

    const need = []; const done = []; const back = [];
    mods.forEach((m) => m.queue.forEach((q, i) => {
      const key = `${m.id}-${i}`;
      const big = q.value === 'Needs you';
      const item = { key, m, text: words(q.text), big };
      const st = os.status[key];
      if (os.mode === 'shadow') { need.push({ ...item, shadow: true }); return; }
      if (st === 'done') { done.push({ ...item, how: 'approved' }); return; }
      if (st === 'back') { back.push(item); return; }
      if (os.mode === 'auto' && !big) { done.push({ ...item, how: 'auto' }); return; }
      need.push(item);
    }));
    const tagFor = (it) => (it.big ? '<span class="q-tag big">Big item</span>' : '<span class="q-tag">Routine</span>');
    $('#q-need').innerHTML = need.length ? need.map((it) => `<li class="q-item${it.shadow ? ' is-draft' : ''}" data-key="${it.key}">
      <p class="q-agent">${esc(it.m.agent)} ${tagFor(it)}</p>
      <p class="q-text">${esc(it.text)}</p>
      ${it.shadow ? '<p class="q-draft"><span aria-hidden="true">✎</span> Draft only · nothing sent</p>'
        : `<div class="q-act"><button type="button" class="btn btn-sm btn-primary" data-act="done">Approve</button><button type="button" class="btn btn-sm btn-ghost" data-act="back">Send back</button></div>`}
    </li>`).join('') : '<li class="q-empty">Nothing waiting. All clear.</li>';
    $('#q-done').innerHTML = done.length ? done.map((it) => `<li class="q-item is-done${os.fresh[it.key] ? ' is-fresh' : ''}"><p class="q-agent">${esc(it.m.agent)}</p><p class="q-text">${esc(it.text)}</p>
      <p class="q-state">${it.how === 'auto' ? '✓ Done on its own · logged' : '✓ Approved by you'}</p></li>`).join('')
      : `<li class="q-empty">${os.mode === 'shadow' ? 'Nothing is sent in Shadow mode.' : 'Nothing yet.'}</li>`;
    $('#q-back').innerHTML = back.length ? back.map((it) => `<li class="q-item is-back${os.fresh[it.key] ? ' is-fresh' : ''}"><p class="q-agent">${esc(it.m.agent)}</p><p class="q-text">${esc(it.text)}</p><p class="q-state">↩ Sent back to the agent</p></li>`).join('') : '<li class="q-empty">Nothing yet.</li>';
    $('#q-need-n').textContent = os.mode === 'shadow' ? `${need.length} drafts` : need.length;
    $('#q-done-n').textContent = done.length;
    $('#q-back-n').textContent = back.length;
    os.fresh = {};
  }

  $('#biz').addEventListener('click', (e) => { const b = e.target.closest('[data-biz]'); if (!b) return; os.biz = b.dataset.biz; renderOS(); });
  $('#mods').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mod]'); if (!b) return;
    const id = b.dataset.mod;
    if (os.mods.has(id)) {
      if (os.mods.size === 1) { $('#mods-warn').textContent = 'Keep at least one module.'; return; }
      os.mods.delete(id);
    } else os.mods.add(id);
    $('#mods-warn').textContent = '';
    renderOS();
  });
  $('#modes').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (!b) return; os.mode = b.dataset.mode; os.status = {}; renderOS(); });
  $('#q-need').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const li = btn.closest('.q-item'); const key = li.dataset.key; const act = btn.dataset.act;
    const msg = act === 'done' ? 'Approved · moving to Done' : 'Sent back · the agent will redo it';
    const actBox = $('.q-act', li);
    actBox.innerHTML = `<p class="q-confirm" role="status">${act === 'done' ? '✓' : '↩'} ${msg}</p>`;
    li.classList.add('is-leaving');
    live(act === 'done' ? 'Approved. Moved to Done.' : 'Sent back to the agent.');
    setTimeout(() => { os.status[key] = act; os.fresh[key] = true; renderOS(); }, RM ? 600 : 900);
  });
  renderOS();
  let lastPhone = innerWidth < 640;
  addEventListener('resize', () => { const p = innerWidth < 640; if (p !== lastPhone) { lastPhone = p; renderOS(); } });

  /* ---------- Floor 3: How we work ---------- */
  const W = AO.how;
  $('#how').innerHTML = `${plate('how', W.eyebrow)}
    <div class="wrap">
      <header class="floor-head">
        <h2 id="how-title" tabindex="-1">${esc(W.title)}</h2>
        <p class="lede">${esc(W.lede)}</p>
      </header>
      <div class="how-grid">
        <div class="stages">
          ${W.stages.map((s, i) => `<article class="stage${i === 0 ? ' is-active' : ''}" id="stage-${s.id}" data-i="${i}" aria-labelledby="st-${s.id}">
            <p class="st-meta"><span class="st-num">${s.number}</span><span class="st-when">${esc(s.when)}</span></p>
            <h3 id="st-${s.id}"><span class="st-name">${esc(s.name)}</span>${esc(s.title)}</h3>
            <p class="st-body">${esc(s.body)}</p>
            <ul class="st-points">${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
          </article>`).join('')}
        </div>
        <aside class="dash-wrap" aria-label="Stage dashboard (sample data)">
          <div class="dash" id="dash">
            <div class="dash-top">
              <span class="sample">${esc(W.sampleNote)}</span>
              <div class="markers" role="group" aria-label="Jump to a stage">${W.stages.map((s, i) => `<button type="button" data-stage="${i}" aria-pressed="${i === 0}"><span>${s.number}</span><em>${esc(s.name)}</em></button>`).join('')}</div>
            </div>
            <p class="dash-k" id="dash-k"></p>
            <p class="dash-title" id="dash-title"></p>
            <div class="dash-stat"><span class="ds-num" id="ds-num">0</span><span class="ds-of" id="ds-of"></span><span class="ds-l" id="ds-l"></span></div>
            <div class="dash-chart" id="dash-chart" hidden></div>
            <ul class="dash-list" id="dash-list"></ul>
          </div>
        </aside>
      </div>
    </div>
    ${nextCue('how')}`;

  const STATE_LBL = { done: 'Done', active: 'In progress', todo: 'To do', up: 'Going up', down: 'Going down' };
  const STATE_ICO = { done: '✓', active: '', todo: '', up: '▲', down: '▼' };
  let stageNow = -1; let dashTimers = []; let raf = 0;
  const fmt = (n) => n.toLocaleString('en-GB');
  function clearDash() { dashTimers.forEach(clearTimeout); dashTimers = []; cancelAnimationFrame(raf); }
  function later(fn, ms) { dashTimers.push(setTimeout(fn, ms)); }

  function chartSVG(series) {
    const w = 320; const h = 150; const pl = 30; const pr = 8; const pt = 10; const pb = 24; const max = 60;
    const xs = (i) => pl + (i * (w - pl - pr)) / (series.length - 1);
    const ys = (v) => pt + (1 - v / max) * (h - pt - pb);
    const pts = series.map((v, i) => `${xs(i).toFixed(1)},${ys(v).toFixed(1)}`);
    const line = `M${pts.join(' L')}`;
    const area = `${line} L${xs(series.length - 1)},${h - pb} L${pl},${h - pb} Z`;
    let ax = '';
    [0, 20, 40, 60].forEach((t) => { ax += `<path class="c-grid" d="M${pl} ${ys(t)}H${w - pr}"/><text class="c-t" x="${pl - 6}" y="${ys(t) + 3}" text-anchor="end">${t}</text>`; });
    [0, 3, 7, 11].forEach((i) => { ax += `<text class="c-t" x="${xs(i)}" y="${h - 8}" text-anchor="middle">${i + 1}</text>`; });
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Sample chart: tasks handled by agents rising from ${series[0]} to ${series[series.length - 1]} over 12 points">
      ${ax}<path class="c-axis" d="M${pl} ${pt}V${h - pb}H${w - pr}"/>
      <path class="c-area" d="${area}"/><path class="c-line" d="${line}" pathLength="1"/>
      <circle class="c-dot" r="4" cx="-20" cy="-20"/><path class="c-rule" d="M0 ${pt}V${h - pb}" transform="translate(-20 0)"/>
      <rect class="c-hit" x="${pl}" y="${pt}" width="${w - pl - pr}" height="${h - pt - pb}" tabindex="0" aria-label="Move along the chart with the arrow keys"/>
    </svg><div class="c-card" id="c-card" hidden></div><p class="c-cap">Sample · 12 points</p>`;
  }

  function wireChart(series) {
    const box = $('#dash-chart'); const svg = $('svg', box); const hit = $('.c-hit', svg); const dot = $('.c-dot', svg); const rule = $('.c-rule', svg); const card = $('#c-card');
    const w = 320; const pl = 30; const pr = 8; const pt = 10; const h = 150; const pb = 24; const max = 60;
    const xs = (i) => pl + (i * (w - pl - pr)) / (series.length - 1);
    const ys = (v) => pt + (1 - v / max) * (h - pt - pb);
    let cur = series.length - 1;
    const show = (i) => {
      cur = i; dot.setAttribute('cx', xs(i)); dot.setAttribute('cy', ys(series[i])); rule.setAttribute('transform', `translate(${xs(i)} 0)`);
      card.hidden = false; card.innerHTML = `<span class="sample sm">Sample</span> Point ${i + 1} of 12 · <strong>${series[i]}</strong>`;
      const r = svg.getBoundingClientRect(); const scale = r.width / w;
      card.style.left = `${Math.min(Math.max(xs(i) * scale, 70), r.width - 70)}px`; card.style.top = `${ys(series[i]) * scale - 12}px`;
    };
    const hide = () => { card.hidden = true; dot.setAttribute('cx', -20); rule.setAttribute('transform', 'translate(-20 0)'); };
    hit.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * w; const i = Math.round(((x - pl) / (w - pl - pr)) * (series.length - 1)); show(Math.max(0, Math.min(series.length - 1, i))); });
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('focus', () => show(cur));
    hit.addEventListener('blur', hide);
    hit.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); show(Math.min(series.length - 1, cur + 1)); } if (e.key === 'ArrowLeft') { e.preventDefault(); show(Math.max(0, cur - 1)); } });
  }

  function setStage(i) {
    if (i === stageNow) return;
    stageNow = i; clearDash();
    const s = W.stages[i]; const d = s.dash;
    $$('.markers button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.stage) === i)));
    $$('.stage').forEach((el) => el.classList.toggle('is-active', Number(el.dataset.i) === i));
    const dash = $('#dash');
    dash.dataset.stage = s.id;
    const apply = () => {
      $('#dash-k').textContent = `Stage ${s.number} · ${s.name}`;
      $('#dash-title').textContent = d.title;
      $('#ds-l').textContent = d.stat.label;
      $('#ds-of').textContent = d.stat.of ? `of ${d.stat.of}` : '';
      const list = $('#dash-list');
      list.innerHTML = d.list.map((it) => `<li class="st-pending" data-state="${it.state}"><span class="li-ico" aria-hidden="true">${STATE_ICO[it.state]}</span><span class="li-t">${esc(it.label)}</span><span class="li-s">${STATE_LBL[it.state]}</span></li>`).join('');
      const chart = $('#dash-chart');
      if (d.series) { chart.hidden = false; chart.innerHTML = chartSVG(d.series); wireChart(d.series); } else { chart.hidden = true; chart.innerHTML = ''; }
      const num = $('#ds-num');
      if (RM) {
        num.textContent = fmt(d.stat.to);
        $$('li', list).forEach((li) => li.classList.remove('st-pending'));
        if (d.series) chart.classList.add('drawn');
        return;
      }
      const t0 = performance.now(); const dur = 1800;
      const tick = (t) => { const p = Math.min(1, (t - t0) / dur); const e = 1 - (1 - p) ** 3; num.textContent = fmt(Math.round(d.stat.from + (d.stat.to - d.stat.from) * e)); if (p < 1) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
      $$('li', list).forEach((li, k) => later(() => li.classList.remove('st-pending'), 500 + k * 480));
      if (d.series) later(() => chart.classList.add('drawn'), 300);
    };
    if (RM || !dash.dataset.ready) { dash.dataset.ready = '1'; apply(); return; }
    dash.classList.add('swap');
    later(() => { apply(); dash.classList.remove('swap'); }, 320);
  }
  setStage(0);
  const stIO = new IntersectionObserver((ents) => { ents.forEach((en) => { if (en.isIntersecting) setStage(Number(en.target.dataset.i)); }); }, { rootMargin: '-45% 0px -45% 0px' });
  $$('.stage').forEach((el) => stIO.observe(el));
  $('.markers').addEventListener('click', (e) => {
    const b = e.target.closest('[data-stage]'); if (!b) return;
    const el = $$('.stage')[Number(b.dataset.stage)];
    const y = el.getBoundingClientRect().top + scrollY - innerHeight * 0.3;
    scrollTo({ top: y, behavior: RM ? 'auto' : 'smooth' });
  });

  /* ---------- Floor 4: Work ---------- */
  const K = AO.work;
  $('#work').innerHTML = `${plate('work', K.eyebrow)}
    <div class="wrap">
      <header class="floor-head">
        <h2 id="work-title" tabindex="-1">${esc(K.title)}</h2>
        <p class="lede">${esc(K.lede)}</p>
      </header>
      <div class="gallery">${K.items.map((it) => `<a class="exhibit" href="${esc(it.href)}">
        <div class="ex-art" aria-hidden="true">
          <svg viewBox="0 0 400 240"><defs><pattern id="g2" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="currentColor" stroke-opacity=".12"/></pattern></defs>
          <rect width="400" height="240" fill="url(#g2)"/>
          <g class="ex-lines"><rect x="70" y="50" width="150" height="140" rx="3"/><path d="M90 84h110M90 104h110M90 124h80M90 144h96M90 164h60"/>
          <rect x="236" y="96" width="96" height="94" rx="6"/><path d="M256 96V78a28 28 0 0 1 56 0v18"/><circle cx="284" cy="136" r="9"/><path d="M284 145v18"/></g>
          <path class="ex-dim" d="M70 210H332M70 205v10M332 205v10"/></svg>
        </div>
        <div class="ex-text">
          <p class="ex-tag">${esc(it.tag)}</p>
          <h3>${esc(it.name)}</h3>
          <p>${esc(it.line)}</p>
          <span class="pill">Open ↗</span>
        </div>
      </a>`).join('')}</div>
    </div>
    ${nextCue('work')}`;

  /* ---------- Floor 5: About us ---------- */
  const U = AO.about;
  $('#about').innerHTML = `${plate('about', U.eyebrow)}
    <div class="wrap">
      <header class="floor-head">
        <h2 id="about-title" tabindex="-1">${esc(U.title)}</h2>
        <p class="lede">${esc(U.lede)}</p>
      </header>
      <ul class="people">${U.people.map((p, i) => `<li class="person">
        <img src="${esc(p.photo)}" alt="Portrait of ${esc(p.name)}" width="112" height="112" loading="lazy">
        <div class="nameplate"><p class="np-office">Office 5.0${i + 1}</p><h3>${esc(p.name)}</h3><p class="np-role">${esc(p.role)}</p></div>
        <p class="p-line">${esc(p.line)}</p>
      </li>`).join('')}</ul>
    </div>
    ${nextCue('about')}`;

  /* ---------- Rooftop: Talk to us ---------- */
  const T = AO.talk; const B = AO.brand;
  const fid = (i) => `f-${i}`;
  $('#talk').innerHTML = `${plate('talk', T.eyebrow)}
    <div class="wrap roof">
      <header class="floor-head">
        <h2 id="talk-title" tabindex="-1">${esc(T.title)}</h2>
        <p class="lede">${esc(T.lede)}</p>
        <ul class="contact">
          <li><a class="wa" href="${esc(B.whatsappHref)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"/><path d="M9 8.5c0 3.5 2.6 6.5 6.4 6.6l1-1.3-1.8-1-1 .8a4.6 4.6 0 0 1-2.6-2.7l.8-1-1-1.8z"/></svg>${esc(T.whatsapp)} <span>${esc(B.whatsapp)}</span></a></li>
          <li><a href="mailto:${esc(B.email)}">${esc(B.email)}</a></li>
          <li><span>${esc(B.where)}</span></li>
        </ul>
      </header>
      <form class="form" id="form" novalidate>
        ${T.fields.map((f, i) => `<div class="field${i === 3 ? ' field-wide' : ''}"><label for="${fid(i)}">${esc(f)}</label>${i === 3 ? `<textarea id="${fid(i)}" name="need" rows="4"></textarea>` : `<input id="${fid(i)}" name="f${i}" type="${i === 1 ? 'email' : 'text'}" autocomplete="${['name', 'email', 'organization'][i]}">`}</div>`).join('')}
        <div class="form-foot">
          <button class="btn btn-primary btn-lg" type="submit">${esc(T.submit)}</button>
          <p class="form-msg" id="form-msg" role="status"></p>
        </div>
      </form>
    </div>
    ${nextCue('talk')}`;
  $('#form').addEventListener('submit', (e) => { e.preventDefault(); $('#form-msg').textContent = 'This is a mockup, so nothing was sent.'; });

  $('#foot').innerHTML = `<div class="wrap foot-in"><p>${esc(AO.footer.line)}</p><p class="foot-note">${esc(AO.footer.note)}</p></div>`;

  /* ---------- The lift: ride between floors ---------- */
  const doors = $('#doors');
  let riding = false;
  const headerH = () => $('#top').offsetHeight;
  function jumpTo(id) {
    const el = document.getElementById(id);
    const y = id === 'home' ? 0 : el.getBoundingClientRect().top + scrollY - headerH() + 1;
    document.documentElement.style.scrollBehavior = 'auto';
    scrollTo(0, y);
    history.replaceState(null, '', `#${id}`);
    const focusEl = id === 'try' ? el : (el.querySelector('h1, h2') || el);
    focusEl.focus({ preventScroll: true });
    updateHere();
  }
  function ride(id) {
    const target = document.getElementById(id);
    if (!target) return;
    const sec = target.closest('section');
    const f = floorOf(sec.id);
    hideHint(true);
    closeSheet();
    if (RM) { jumpTo(id); return; }
    if (riding) return;
    riding = true;
    $('#doors-floor').textContent = `${f.place}`;
    $('#doors-name').textContent = f.name;
    doors.classList.add('on');
    requestAnimationFrame(() => requestAnimationFrame(() => doors.classList.add('shut')));
    setTimeout(() => {
      jumpTo(id);
      setTimeout(() => {
        doors.classList.remove('shut');
        setTimeout(() => { doors.classList.remove('on'); riding = false; }, 620);
      }, 260);
    }, 620);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-ride]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    ride(a.dataset.ride);
  });

  /* where am I */
  const disp = { num: $('#ld-num'), arrow: $('#ld-arrow'), name: $('#ld-name') };
  let here = null; let lastY = scrollY; let dir = ARROW_UP; let idleT = 0;
  function updateHere() {
    const line = innerHeight * 0.4;
    let cur = FLOORS[0];
    for (const f of FLOORS) { if (document.getElementById(f.id).getBoundingClientRect().top - line <= 0) cur = f; }
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = FLOORS[FLOORS.length - 1];
    if (scrollY !== lastY) { dir = scrollY > lastY ? ARROW_UP : ARROW_DOWN; lastY = scrollY; $('#lift').classList.add('moving'); clearTimeout(idleT); idleT = setTimeout(() => $('#lift').classList.remove('moving'), 700); }
    disp.arrow.textContent = dir;
    if (cur === here) return;
    here = cur;
    disp.num.textContent = cur.code;
    disp.name.textContent = cur.name;
    $$('[data-lift]').forEach((a) => { const on = a.dataset.lift === cur.id; a.classList.toggle('is-here', on); if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    $$('[data-nav]').forEach((a) => { const on = a.dataset.nav === cur.id; a.classList.toggle('is-here', on); if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    $('#lift-toggle span').textContent = 'Floors';
    // keep the phone menu strip showing the current item
    const strip = $('.menu'); const curA = $(`.menu [data-nav="${cur.id}"]`);
    if (strip && curA && strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: curA.offsetLeft - 16, behavior: RM ? 'auto' : 'smooth' });
  }
  addEventListener('scroll', updateHere, { passive: true });
  addEventListener('resize', updateHere);
  updateHere();

  /* phone: floor list sheet */
  const tog = $('#lift-toggle');
  function closeSheet() { $('#lift').classList.remove('open'); tog.setAttribute('aria-expanded', 'false'); }
  tog.addEventListener('click', () => { const open = !$('#lift').classList.contains('open'); $('#lift').classList.toggle('open', open); tog.setAttribute('aria-expanded', String(open)); hideHint(true); });
  $('#lift-display').addEventListener('click', () => { if (getComputedStyle(tog).display !== 'none') tog.click(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

  /* first-visit hint */
  const HINT_KEY = 'ao-b-lift-hint';
  const hint = $('#lift-hint');
  function hideHint(remember) { hint.hidden = true; if (remember) { try { localStorage.setItem(HINT_KEY, '1'); } catch (_) { /* private mode */ } } }
  let seen = false; try { seen = localStorage.getItem(HINT_KEY) === '1'; } catch (_) { /* ignore */ }
  if (!seen) setTimeout(() => { hint.hidden = false; }, 900);
  $('#lift-hint-close').addEventListener('click', () => hideHint(true));
  // On phones the hint sits over the content, so it leaves once you have scrolled past the lobby.
  addEventListener('scroll', () => { if (!hint.hidden && innerWidth <= 760 && scrollY > innerHeight * 1.2) hideHint(false); }, { passive: true });

  /* arriving with a hash */
  if (location.hash && document.getElementById(location.hash.slice(1))) setTimeout(() => jumpTo(location.hash.slice(1)), 60);

  /* windows switch on gently */
  document.body.classList.add('ready');
})();
