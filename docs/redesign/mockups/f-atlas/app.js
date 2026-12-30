/* Mockup F, "The atlas". Renders every word from window.AO. */
(() => {
  const AO = window.AO;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  // Plates: Home + nav items + Talk to us.
  const PLATES = [...AO.nav, AO.cta].map((p, i) => ({ ...p, no: ROMAN[i], idx: i }));
  const plate = (id) => PLATES.find((p) => p.id === id);
  const next = (id) => PLATES[plate(id).idx + 1];

  // Italic emphasis: the same words, one phrase set in italics.
  const em = (text, phrase) => esc(text).replace(esc(phrase), `<em>${esc(phrase)}</em>`);

  const head = (id, title, phrase, lede) => {
    const p = plate(id);
    return `<header class="plate-head">
      <p class="plate-no"><span>Plate ${p.no}</span><span class="pn-rule" aria-hidden="true"></span><span>${esc(p.label)}</span></p>
      <h2 id="h-${id}">${em(title, phrase)}</h2>
      ${lede ? `<p class="lede">${esc(lede)}</p>` : ''}
    </header>`;
  };
  const hand = `<svg class="hand" viewBox="0 0 34 16" width="34" height="16" aria-hidden="true"><path d="M1 8h22M18 2.5 25 8l-7 5.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1 5.5h9M1 10.5h9" stroke="currentColor" stroke-width=".7"/><circle cx="29" cy="8" r="2.4" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>`;
  const turn = (id) => {
    const n = next(id);
    if (!n) return `<footer class="turn-wrap"><a class="turn" href="#home">${hand}<span>Back to Plate I: <em>Home</em> ↑</span></a></footer>`;
    return `<footer class="turn-wrap"><a class="turn" href="#${n.id}">${hand}<span>Turn to Plate ${n.no}: <em>${esc(n.label)}</em></span><span class="turn-arrow" aria-hidden="true">→</span></a></footer>`;
  };

  /* ---------- Index (left) and top menu ---------- */
  $('.brand-name').textContent = AO.brand.name;
  $('.ix-list').innerHTML = PLATES.map((p) => `<li><a href="#${p.id}" data-sec="${p.id}"><span class="ix-no">${p.no}</span><span class="ix-name">${esc(p.label)}</span><span class="ix-open" aria-hidden="true">Open ↗</span></a></li>`).join('');
  $('.ix-cta').textContent = AO.cta.label;
  $('.tb-list').innerHTML = AO.nav.map((n) => `<li><a href="#${n.id}" data-sec="${n.id}">${esc(n.label)}</a></li>`).join('');
  $('.tb-cta').textContent = AO.cta.label;

  /* ---------- Plate I: hero ---------- */
  const SVC_ICONS = {
    build: '<rect x="-17" y="-13" width="34" height="26" rx="1.5"/><path d="M-17 -6.5h34M-12.5 -10h0M-9 -10h0M-5.5 -10h0"/><path d="M-12 -1h13M-12 3.5h9M-12 8h11"/><rect x="5" y="-1" width="7" height="9"/>',
    grow: '<path d="M0 15V-13"/><path d="M0 4c-8 0-12-5-13-10 6 0 11 3 13 10zM0 -3c7-1 11-6 11-11-6 1-10 4-11 11zM0 9c6 0 10-3 11-7-5 0-9 2-11 7z"/><path d="M-12 15h24"/>',
    design: '<circle cx="0" cy="-12" r="2.5"/><path d="M-1.5 -10 -10 14M1.5 -10 10 14"/><path d="M-13 6a16 16 0 0 0 26 0" stroke-dasharray="2 2"/><path d="M-6 3h12"/>',
    data: '<path d="M-15 -14V14H16"/><rect x="-10" y="2" width="5" height="10"/><rect x="-2" y="-5" width="5" height="17"/><rect x="6" y="-10" width="5" height="22"/><path d="M-11 -2 0 -10 9 -15" stroke-dasharray="1.5 2"/>',
    care: '<path d="M0 -15 13 -10v8c0 9-6 14-13 17-7-3-13-8-13-17v-8z"/><path d="M-6 0l4.5 4.5L7 -5"/>',
  };
  const heroSvg = () => {
    const C = 260, R = 150, r = 42;
    const groups = AO.services.groups;
    const angles = [-90, -18, 54, 126, 198];
    let ticks = '';
    for (let i = 0; i < 72; i++) {
      const a = (i * 5 * Math.PI) / 180, long = i % 6 === 0;
      const r1 = 222, r2 = long ? 211 : 216;
      ticks += `M${(C + r1 * Math.cos(a)).toFixed(1)} ${(C + r1 * Math.sin(a)).toFixed(1)}L${(C + r2 * Math.cos(a)).toFixed(1)} ${(C + r2 * Math.sin(a)).toFixed(1)}`;
    }
    const nodes = groups.map((g, i) => {
      const a = (angles[i] * Math.PI) / 180;
      const x = C + R * Math.cos(a), y = C + R * Math.sin(a);
      const lx1 = C + 78 * Math.cos(a), ly1 = C + 78 * Math.sin(a), lx2 = C + (R - r - 4) * Math.cos(a), ly2 = C + (R - r - 4) * Math.sin(a);
      return `<path class="route" d="M${lx1.toFixed(1)} ${ly1.toFixed(1)}L${lx2.toFixed(1)} ${ly2.toFixed(1)}"/>
      <a class="node" href="#svc-${g.id}" data-plate="II" data-plate-name="${esc(AO.services.eyebrow)}" data-part="${esc(g.name)}" aria-label="${esc(g.name)}: ${esc(g.line)} Open Plate II, Services">
        <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
          <circle class="hit" r="${r + 18}"/>
          <circle class="band" r="${r}"/>
          <circle class="ring" r="${r}"/>
          <circle class="face" r="${r - 10}"/>
          <circle class="ring thin" r="${r - 10}"/>
          <g class="icon">${SVC_ICONS[g.id]}</g>
          <text class="lbl" y="${r + 19}">${esc(g.name)}</text>
          <text class="num" y="${-r - 9}">II.${i + 1}</text>
        </g>
      </a>`;
    }).join('');
    return `<svg class="hero-map" viewBox="0 0 520 520" role="group" aria-labelledby="map-title">
      <title id="map-title">A plate of Actuate Ops: five service groups around your AI OS</title>
      <defs>
        <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V4" stroke="#1a2238" stroke-width=".7" stroke-opacity=".55"/></pattern>
        <pattern id="hatchA" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V3" stroke="#9a2b1f" stroke-width="1"/></pattern>
        <pattern id="hatchD" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><path d="M0 0V2.6" stroke="#1a2238" stroke-width=".6" stroke-opacity=".7"/></pattern>
        <mask id="shade"><rect width="520" height="520" fill="#000"/><circle cx="${C}" cy="${C}" r="72" fill="#fff"/><circle cx="${C - 22}" cy="${C - 24}" r="70" fill="#000"/></mask>
        <path id="ring-text" d="M${C} ${C}m-236 0a236 236 0 1 1 472 0a236 236 0 1 1-472 0"/>
      </defs>
      <circle class="frame" cx="${C}" cy="${C}" r="252"/>
      <circle class="frame thin" cx="${C}" cy="${C}" r="247"/>
      <circle class="frame thin" cx="${C}" cy="${C}" r="224"/>
      <path class="ticks" d="${ticks}"/>
      <text class="ring-txt"><textPath href="#ring-text" startOffset="0">${[AO.brand.name, ...groups.map((g) => g.name), AO.aiOs.eyebrow].map(esc).join('  ·  ').toUpperCase()}  ·  ${esc(AO.brand.city).toUpperCase()}  ·</textPath></text>
      <circle class="orbit" cx="${C}" cy="${C}" r="${R}"/>
      ${nodes}
      <a class="node node-os" href="#ai-os" data-plate="III" data-plate-name="${esc(AO.aiOs.eyebrow)}" data-part="" aria-label="${esc(AO.aiOs.eyebrow)}. Open Plate III">
        <g transform="translate(${C} ${C})">
          <circle class="hit" r="84"/>
          <circle class="face" r="72"/>
          <g class="globe">
            <ellipse rx="72" ry="20"/><ellipse rx="64" ry="14" cy="-36"/><ellipse rx="64" ry="14" cy="36"/>
            <ellipse rx="26" ry="72"/><ellipse rx="52" ry="72"/><path d="M0 -72V72"/>
          </g>
          <circle class="ring" r="72"/>
        </g>
        <rect class="os-shade" width="520" height="520" fill="url(#hatchD)" mask="url(#shade)"/>
        <g transform="translate(${C} ${C})">
          <rect class="os-plaque" x="-50" y="-14" width="100" height="28" rx="1"/>
          <text class="os-lbl" y="5">${esc(AO.aiOs.eyebrow)}</text>
        </g>
      </a>
    </svg>`;
  };

  $('#home').innerHTML = `
    <div class="guil hero-frame">
      <div class="hero-inner">
        <p class="plate-no hero-no"><span>Plate I</span><span class="pn-rule" aria-hidden="true"></span><span>Home</span></p>
        <div class="hero-grid">
          <div class="hero-copy">
            <p class="kicker">${esc(AO.hero.kicker)}</p>
            <h1 id="h-home">${em(AO.hero.title, 'built with AI.')}</h1>
            <p class="lede">${esc(AO.hero.lede)}</p>
            <div class="btns">
              <a class="btn btn-ink" href="#talk">${esc(AO.hero.primary)}</a>
              <a class="btn btn-line" href="#ai-os">${esc(AO.hero.secondary)}</a>
            </div>
          </div>
          <figure class="hero-fig">
            ${heroSvg()}
            <figcaption><span class="fig-no">Fig. I</span> <span class="hint-desk">Point at a part of the drawing, then click to open its plate.</span><span class="hint-touch">Tap a part of the drawing to open its plate.</span></figcaption>
          </figure>
        </div>
        <ol class="doors" aria-label="Where to go">
          ${AO.hero.doors.map((d) => `<li><a class="door" href="#${d.id}"><span class="door-no">Plate ${plate(d.id).no}</span><span class="door-label">${esc(d.label)}</span><span class="door-note">${esc(d.note)}</span><span class="pill" aria-hidden="true">Open ↗</span></a></li>`).join('')}
        </ol>
      </div>
    </div>
    ${turn('home')}`;

  /* ---------- Plate II: services ---------- */
  const S = AO.services;
  $('#services').innerHTML = `${head('services', S.title, 'everything digital.', S.lede)}
    <ol class="svc-list">
      ${S.groups.map((g, i) => `<li class="svc" id="svc-${g.id}">
        <div class="svc-side">
          <svg class="svc-icon" viewBox="-30 -30 60 60" aria-hidden="true"><circle r="27" class="band"/><circle r="27" class="ring"/><circle r="20" class="face"/><g class="icon">${SVC_ICONS[g.id]}</g></svg>
          <p class="svc-no">II.${i + 1}</p>
          <h3>${esc(g.name)}</h3>
          <p class="svc-line">${esc(g.line)}</p>
        </div>
        <ul class="svc-items">${g.items.map((it) => `<li><strong>${esc(it.name)}</strong><span>${esc(it.line)}</span></li>`).join('')}</ul>
        <p class="svc-ai"><span class="ai-mark" aria-hidden="true">AI</span><span><span class="sr">AI: </span>${esc(g.ai)}</span></p>
      </li>`).join('')}
    </ol>
    ${turn('services')}`;

  /* ---------- Plate III: AI OS ---------- */
  const O = AO.aiOs;
  const CALLOUTS = ['Your modules', 'Agents propose', 'People decide', 'Done and logged'];
  $('#ai-os').innerHTML = `${head('ai-os', O.title, 'one module at a time.', O.lede)}
    <ol class="mod-grid">${O.modules.map((m, i) => `<li class="mod"><span class="mod-no">III.${i + 1}</span><h3>${esc(m.name)}</h3><p>${esc(m.line)}</p><p class="mod-agent">${esc(m.agent)}</p></li>`).join('')}</ol>
    <div class="modes">
      ${O.modes.map((m, i) => `<div class="mode-card"><p class="mode-no">${['i', 'ii', 'iii'][i]}</p><h3>${esc(m.name)}</h3><p>${esc(m.line)}</p></div>`).join('')}
    </div>

    <div class="try" id="try">
      <div class="try-head">
        <p class="fig-no">Fig. III</p>
        <h3>${esc(O.tryTitle)}</h3>
        <p class="lede">${esc(O.tryLede)}</p>
      </div>
      <div class="try-controls">
        <fieldset class="ctl"><legend>Business</legend><div class="chips" id="ctl-type">${O.businessTypes.map((b) => `<button type="button" class="chip" data-type="${b.id}" aria-pressed="false">${esc(b.label)}</button>`).join('')}</div></fieldset>
        <fieldset class="ctl"><legend>Modules</legend><div class="chips" id="ctl-mods">${O.modules.map((m) => `<button type="button" class="chip chip-mod" data-mod="${m.id}" aria-pressed="false"><span class="tick" aria-hidden="true"></span>${esc(m.name)}</button>`).join('')}</div><p class="ctl-msg" id="mods-msg" aria-live="polite"></p></fieldset>
        <fieldset class="ctl ctl-mode"><legend>Mode</legend><div class="seg" id="ctl-mode">${O.modes.map((m) => `<button type="button" data-mode="${m.id}" aria-pressed="false">${esc(m.name)}</button>`).join('')}</div><p class="mode-line" id="mode-line" aria-live="polite"></p><p class="mode-note">${esc(O.modesNote)}</p></fieldset>
      </div>
      <div class="try-stage">
        <div class="guil os-frame"><div class="os" id="os" aria-live="polite"></div></div>
        <ol class="callouts" aria-label="How to read the screen">${CALLOUTS.map((c, i) => `<li><button type="button" class="co" data-co="${i + 1}"><span class="co-num">${i + 1}</span>${c}</button></li>`).join('')}</ol>
        <svg class="leaders" aria-hidden="true"></svg>
      </div>
    </div>
    ${turn('ai-os')}`;

  /* ---------- Plate IV: How we work ---------- */
  const HW = AO.how;
  $('#how').innerHTML = `${head('how', HW.title, 'Then grow together.', HW.lede)}
    <div class="how-grid">
      <ol class="stages">${HW.stages.map((s) => `<li class="stage" id="stage-${s.id}" data-stage="${s.id}">
        <p class="st-no" aria-hidden="true">${s.number}</p>
        <p class="st-meta"><span>${esc(s.name)}</span><span class="dot" aria-hidden="true">·</span><span>${esc(s.when)}</span></p>
        <h3><span class="sr">${s.number} ${esc(s.name)}: </span>${esc(s.title)}</h3>
        <p>${esc(s.body)}</p>
        <ul class="st-points">${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      </li>`).join('')}</ol>
      <div class="dash-col">
        <aside class="dash guil-thin" aria-label="Sample dashboard">
          <div class="dash-top">
            <div class="markers" role="group" aria-label="Stages">${HW.stages.map((s) => `<button type="button" class="marker" data-stage="${s.id}" aria-pressed="false"><span>${s.number}</span>${esc(s.name)}</button>`).join('')}</div>
            <span class="sample-tag">${esc(HW.sampleNote)}</span>
          </div>
          <h3 class="dash-title" id="dash-title"></h3>
          <div class="dash-stat"><p><span class="dash-num" id="dash-num">0</span><span class="dash-of" id="dash-of"></span></p><p class="dash-lbl" id="dash-lbl"></p></div>
          <div class="dash-chart" id="dash-chart" hidden></div>
          <ul class="dash-list" id="dash-list"></ul>
        </aside>
      </div>
    </div>
    ${turn('how')}`;

  /* ---------- Plate V: Work ---------- */
  const WK = AO.work;
  $('#work').innerHTML = `${head('work', WK.title, 'work.', WK.lede)}
    ${WK.items.map((w) => `<a class="case guil" href="${esc(w.href)}">
      <span class="case-inner">
        <span class="case-tag">${esc(w.tag)}</span>
        <span class="case-body"><span class="case-name" role="heading" aria-level="3">${esc(w.name)}</span><span class="case-line">${esc(w.line)}</span></span>
        <span class="case-seal" aria-hidden="true"><svg viewBox="-40 -40 80 80" width="92" height="92"><circle r="36" fill="none" stroke="currentColor" stroke-width=".8"/><circle r="31" fill="none" stroke="currentColor" stroke-width=".5" stroke-dasharray="1.5 2"/><circle r="22" fill="url(#hatch)"/><text y="4" text-anchor="middle">V</text></svg></span>
        <span class="pill" aria-hidden="true">Open ↗</span>
      </span>
    </a>`).join('')}
    ${turn('work')}`;

  /* ---------- Plate VI: About ---------- */
  const AB = AO.about;
  $('#about').innerHTML = `${head('about', AB.title, 'directly.', AB.lede)}
    <ul class="people">${AB.people.map((p) => `<li class="person">
      <span class="portrait"><img src="${esc(p.photo)}" alt="Portrait of ${esc(p.name)}" width="160" height="160" loading="lazy"></span>
      <p class="p-role">${esc(p.role)}</p>
      <h3>${esc(p.name)}</h3>
      <p class="p-line">${esc(p.line)}</p>
    </li>`).join('')}</ul>
    ${turn('about')}`;

  /* ---------- Plate VII: Talk ---------- */
  const T = AO.talk, B = AO.brand;
  const fid = ['f-name', 'f-email', 'f-biz', 'f-need'];
  $('#talk').innerHTML = `${head('talk', T.title, 'what you want to build.', T.lede)}
    <div class="talk-grid">
      <dl class="talk-facts">
        <div><dt>Email</dt><dd><a href="mailto:${esc(B.email)}">${esc(B.email)}</a></dd></div>
        <div><dt>WhatsApp</dt><dd><a href="${esc(B.whatsappHref)}" target="_blank" rel="noopener">${esc(B.whatsapp)}</a></dd></div>
        <div><dt>Where</dt><dd>${esc(B.where)}</dd></div>
      </dl>
      <form class="talk-form" id="talk-form" novalidate>
        ${T.fields.map((f, i) => `<p class="field"><label for="${fid[i]}">${esc(f)}</label>${i === 3 ? `<textarea id="${fid[i]}" name="${fid[i]}" rows="4"></textarea>` : `<input id="${fid[i]}" name="${fid[i]}" type="${i === 1 ? 'email' : 'text'}" autocomplete="${['name', 'email', 'organization'][i]}">`}</p>`).join('')}
        <div class="form-actions">
          <button class="btn btn-ink btn-send" type="submit">${esc(T.submit)}</button>
          <a class="btn btn-line" href="${esc(B.whatsappHref)}" target="_blank" rel="noopener">${esc(T.whatsapp)} ↗</a>
        </div>
        <p class="form-msg" id="form-msg" role="status"></p>
      </form>
    </div>
    ${turn('talk')}`;

  $('#foot').innerHTML = `<div class="foot-rule" aria-hidden="true"></div><p class="foot-line">${esc(AO.footer.line)}</p><p class="foot-note">${esc(AO.footer.note)}</p>`;

  /* ---------- Way-finding: current plate, progress, pointer ---------- */
  const sections = PLATES.map((p) => document.getElementById(p.id));
  const ixLinks = $$('.ix-list a');
  const tbLinks = $$('.tb-list a');
  let current = null;
  const setCurrent = (id) => {
    if (id === current) return;
    current = id;
    const p = plate(id);
    ixLinks.forEach((a) => { if (a.dataset.sec === id) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    tbLinks.forEach((a) => { if (a.dataset.sec === id) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    $('.tb-cta').classList.toggle('is-current', id === 'talk');
    $('.tb-name').textContent = `Plate ${p.no} · ${p.label}`;
    $('.ix-count b').textContent = p.no;
    $('.pb-no').textContent = `Plate ${p.no}`;
    $('.pb-name').textContent = p.label;
    placePointer();
  };
  const placePointer = () => {
    const a = ixLinks.find((x) => x.dataset.sec === current);
    if (!a) return;
    const nav = $('.ix-nav');
    const y = a.getBoundingClientRect().top - nav.getBoundingClientRect().top + a.offsetHeight / 2;
    $('.ix-pointer').style.transform = `translateY(${y - 6}px)`;
  };
  const onScroll = () => {
    const line = window.innerHeight * 0.38;
    let id = sections[0].id;
    for (const s of sections) if (s.getBoundingClientRect().top <= line) id = s.id;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) id = sections[sections.length - 1].id;
    setCurrent(id);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const pct = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    $('.ix-fill').style.transform = `scaleY(${pct})`;
    document.documentElement.style.setProperty('--progress', pct);
    howScroll();
  };

  // Phone: index sheet
  const pbBtn = $('.pb-btn'), ix = $('#index');
  const closeIndex = () => { ix.classList.remove('open'); pbBtn.setAttribute('aria-expanded', 'false'); pbBtn.textContent = 'Index'; };
  pbBtn.addEventListener('click', () => {
    const open = !ix.classList.contains('open');
    ix.classList.toggle('open', open);
    pbBtn.setAttribute('aria-expanded', String(open));
    pbBtn.textContent = open ? 'Close' : 'Index';
    if (open) { placePointer(); ix.querySelector('[aria-current]')?.focus(); }
  });
  ix.addEventListener('click', (e) => { if (e.target.closest('a')) closeIndex(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ix.classList.contains('open')) { closeIndex(); pbBtn.focus(); } });

  /* ---------- Hero tips ---------- */
  const tip = $('#tip');
  const showTip = (el) => {
    const part = el.dataset.part;
    tip.innerHTML = `<span>Plate ${el.dataset.plate} · ${esc(el.dataset.plateName)}${part ? ` · <em>${esc(part)}</em>` : ''}</span><b>Open ↗</b>`;
    tip.hidden = false;
    const r = (el.querySelector('.ring') || el).getBoundingClientRect();
    const tw = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2))}px`;
    tip.style.top = `${Math.max(8, r.top - tip.offsetHeight - 10)}px`;
  };
  const hideTip = () => { tip.hidden = true; };
  $$('.node').forEach((n) => {
    n.addEventListener('mouseenter', () => showTip(n));
    n.addEventListener('focus', () => showTip(n));
    n.addEventListener('mouseleave', hideTip);
    n.addEventListener('blur', hideTip);
  });
  window.addEventListener('scroll', hideTip, { passive: true });

  // Flash the target of a jump (service groups, plates)
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#svc-"]');
    if (!a) return;
    const t = document.getElementById(a.getAttribute('href').slice(1));
    if (!t) return;
    t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash');
  });

  /* ---------- Try your AI OS ---------- */
  const BIG = new Set(['support', 'leads', 'billing', 'payments', 'stock', 'accounts']);
  const st = { type: 'clinic', mods: ['support', 'bookings'], mode: 'assisted', status: {} };
  const os = $('#os');
  let toast = '';
  const words = (t) => {
    const b = O.businessTypes.find((x) => x.id === st.type);
    return t.replace(/\{customers\}/g, b.customers).replace(/\{customer\}/g, b.customer);
  };
  const kpiCols = (count, width) => {
    const max = width < 460 ? 2 : width < 620 ? 3 : 4;
    for (let c = Math.min(max, count); c >= 2; c--) if (count % c !== 1) return { cols: c, span: false };
    return { cols: 2, span: true };
  };
  const renderOS = () => {
    const b = O.businessTypes.find((x) => x.id === st.type);
    const mods = O.modules.filter((m) => st.mods.includes(m.id));
    const mode = O.modes.find((m) => m.id === st.mode);
    const waiting = [], done = [], back = [];
    mods.forEach((m) => m.queue.forEach((q, i) => {
      const key = `${st.type}-${m.id}-${i}`;
      const item = { key, m, text: words(q.text) };
      if (q.value === 'Done') {
        done.push({ ...item, tag: st.mode === 'shadow' ? 'Draft only, not sent' : st.mode === 'auto' ? 'Done on its own · logged' : 'Done' });
      } else if (st.mode === 'shadow') {
        waiting.push({ ...item, draft: true });
      } else if (st.mode === 'auto' && !BIG.has(m.id)) {
        done.push({ ...item, tag: 'Done on its own · logged' });
      } else if (st.status[key] === 'approved') {
        done.unshift({ ...item, tag: 'Approved by you' });
      } else if (st.status[key] === 'sent') {
        back.push({ ...item, tag: 'Sent back to the agent' });
      } else waiting.push(item);
    }));
    const cards = [...mods.map((m) => ({ label: m.kpi.label, value: m.kpi.value, agent: m.agent })), { label: O.queueTitle, value: String(waiting.length), agent: mode.name, q: true }];
    const width = os.clientWidth - (window.innerWidth < 700 ? 0 : 190);
    const { cols, span } = kpiCols(cards.length, width);
    const row = (it, buttons) => `<li class="q-item${it.draft ? ' is-draft' : ''}" data-key="${it.key}">
        <p class="q-agent">${esc(it.m.agent)}${it.draft ? ' <span class="q-flag">Draft only · nothing sent</span>' : ''}</p>
        <p class="q-text">${esc(it.text)}</p>
        ${buttons ? `<div class="q-btns"><button type="button" class="qb qb-ok" data-act="approved" data-key="${it.key}">Approve</button><button type="button" class="qb qb-back" data-act="sent" data-key="${it.key}">Send back</button></div>` : ''}
      </li>`;
    os.innerHTML = `
      <div class="os-top"><p class="os-co"><span class="os-logo" aria-hidden="true">${esc(b.company[0])}</span>${esc(b.company)}</p><p class="os-mode">Mode: <b>${esc(mode.name)}</b></p><span class="sample-tag">Sample</span></div>
      <div class="os-body">
        <div class="os-side" data-region="1"><span class="co-mark" aria-hidden="true">1</span>
          <p class="os-h">Modules</p>
          <ul>${mods.map((m) => `<li><b>${esc(m.name)}</b><small>${esc(m.agent)}</small></li>`).join('')}</ul>
        </div>
        <div class="os-main">
          <div class="os-kpis" data-region="2" style="--cols:${cols}"><span class="co-mark" aria-hidden="true">2</span>
            ${cards.map((c, i) => `<div class="kpi${c.q ? ' kpi-q' : ''}${span && i === 0 ? ' span2' : ''}"><p class="kpi-v">${esc(c.value)}</p><p class="kpi-l">${esc(c.label)}</p><p class="kpi-a">${esc(c.agent)}</p></div>`).join('')}
          </div>
          <div class="os-queue" data-region="3"><span class="co-mark" aria-hidden="true">3</span>
            <h4>${esc(O.queueTitle)} <span class="count">${waiting.length}</span></h4>
            <p class="os-toast" aria-live="polite">${esc(toast)}</p>
            ${waiting.length ? `<ul>${waiting.map((w) => row(w, !w.draft)).join('')}</ul>` : `<p class="os-empty">Nothing waiting.</p>`}
          </div>
          <div class="os-done" data-region="4"><span class="co-mark" aria-hidden="true">4</span>
            <h4>Done <span class="count">${done.length}</span></h4>
            <ul>${done.map((d) => `<li><span class="d-tag">${esc(d.tag)}</span>${esc(d.text)}</li>`).join('')}</ul>
            ${back.length ? `<h4>Sent back <span class="count">${back.length}</span></h4><ul>${back.map((d) => `<li class="is-back"><span class="d-tag">${esc(d.tag)}</span>${esc(d.text)}</li>`).join('')}</ul>` : ''}
          </div>
        </div>
      </div>
      <p class="os-note">${esc(O.sampleNote)}</p>`;
    $$('#ctl-type .chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.type === st.type)));
    $$('#ctl-mods .chip').forEach((c) => c.setAttribute('aria-pressed', String(st.mods.includes(c.dataset.mod))));
    $$('#ctl-mode button').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.mode === st.mode)));
    $('#mode-line').innerHTML = `<b>${esc(mode.name)}.</b> ${esc(mode.line)}`;
    requestAnimationFrame(drawLeaders);
  };
  $('#ctl-type').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (!c) return; st.type = c.dataset.type; toast = ''; renderOS(); });
  $('#ctl-mods').addEventListener('click', (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    const id = c.dataset.mod, msg = $('#mods-msg');
    if (st.mods.includes(id)) {
      if (st.mods.length === 1) { msg.textContent = 'Keep at least one module.'; return; }
      st.mods = st.mods.filter((x) => x !== id);
    } else st.mods = O.modules.map((m) => m.id).filter((x) => x === id || st.mods.includes(x));
    msg.textContent = ''; toast = ''; renderOS();
  });
  $('#ctl-mode').addEventListener('click', (e) => { const c = e.target.closest('button'); if (!c) return; st.mode = c.dataset.mode; toast = ''; renderOS(); });
  os.addEventListener('click', (e) => {
    const b = e.target.closest('.qb'); if (!b) return;
    const li = b.closest('.q-item');
    st.status[b.dataset.key] = b.dataset.act;
    toast = b.dataset.act === 'approved' ? 'Approved. Moved to Done.' : 'Sent back to the agent.';
    const finish = () => { renderOS(); $('#os .os-queue .qb, #os .os-queue')?.focus?.(); };
    if (reduce.matches) return finish();
    li.classList.add(b.dataset.act === 'approved' ? 'leaving-ok' : 'leaving-back');
    setTimeout(finish, 420);
  });

  // Callout legend: highlight a region, draw leader lines
  const stage = $('.try-stage'), leaders = $('.leaders');
  const drawLeaders = () => {
    const cos = $$('.callouts li', stage);
    if (window.innerWidth < 1100) { leaders.innerHTML = ''; cos.forEach((li) => { li.style.top = ''; }); return; }
    const sr = stage.getBoundingClientRect();
    leaders.setAttribute('viewBox', `0 0 ${sr.width} ${sr.height}`);
    leaders.setAttribute('width', sr.width); leaders.setAttribute('height', sr.height);
    const frame = $('.os-frame').getBoundingClientRect();
    // Place each label level with its marker, keeping a minimum gap.
    let prev = -Infinity;
    const ys = cos.map((li) => {
      const mark = $(`#os [data-region="${li.querySelector('.co').dataset.co}"] .co-mark`);
      const m = mark.getBoundingClientRect();
      let y = m.top + m.height / 2 - sr.top;
      y = Math.max(y, prev + 46); prev = y;
      return { y, m };
    });
    let d = '', dots = '';
    cos.forEach((li, i) => {
      const { y, m } = ys[i];
      li.style.top = `${y - li.offsetHeight / 2}px`;
      let x1 = m.right - sr.left; const y1 = m.top + m.height / 2 - sr.top;
      if (x1 < frame.right - sr.left - 120) x1 = m.left + m.width / 2 - sr.left;
      const xe = frame.right - sr.left + 12, x2 = li.getBoundingClientRect().left - sr.left + 2;
      // Markers away from the right edge route over the top of the frame, like a printed diagram.
      if (x1 < frame.right - sr.left - 120) {
        const yt = frame.top - sr.top - 12;
        d += `M${x1} ${y1 - 12}V${yt}H${xe + 32}V${y}H${x2}`;
      } else d += `M${x1} ${y1}H${xe}L${xe + 14} ${y}H${x2}`;
      dots += `<circle cx="${x2}" cy="${y}" r="2"/>`;
    });
    leaders.innerHTML = `<path d="${d}"/>${dots}`;
  };
  const hl = (n, on) => { const r = $(`#os [data-region="${n}"]`); if (r) r.classList.toggle('hl', on); };
  $$('.co').forEach((co) => {
    ['mouseenter', 'focus'].forEach((ev) => co.addEventListener(ev, () => hl(co.dataset.co, true)));
    ['mouseleave', 'blur'].forEach((ev) => co.addEventListener(ev, () => hl(co.dataset.co, false)));
    co.addEventListener('click', () => { const r = $(`#os [data-region="${co.dataset.co}"]`); r?.classList.remove('flash'); void r?.offsetWidth; r?.classList.add('flash'); });
  });

  /* ---------- How we work: sticky dashboard ---------- */
  const stages = $$('.stage');
  let activeStage = null, runId = 0;
  const STATE_LABEL = { done: 'Done', active: 'In progress', todo: 'To do', up: 'Going up', down: 'Going down' };
  const fmt = (n) => n.toLocaleString('en-GB');
  const chartSvg = (series) => {
    const W = 340, H = 150, L = 30, Rr = 8, T = 10, Bt = 24, max = 60;
    const x = (i) => L + (i * (W - L - Rr)) / (series.length - 1), y = (v) => T + (1 - v / max) * (H - T - Bt);
    const line = series.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    const area = `${line}L${x(series.length - 1)} ${H - Bt}L${L} ${H - Bt}Z`;
    const grid = [0, 20, 40, 60].map((v) => `<path class="gl" d="M${L} ${y(v)}H${W - Rr}"/><text class="ax" x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('');
    const xl = [0, 3, 7, 11].map((i) => `<text class="ax" x="${x(i)}" y="${H - 8}" text-anchor="middle">W${i + 1}</text>`).join('');
    const hits = series.map((v, i) => `<rect class="hitbar" x="${x(i) - 12}" y="${T}" width="24" height="${H - T - Bt}" data-i="${i}" data-v="${v}" tabindex="0" aria-label="Week ${i + 1}: ${v}"/>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Sample area chart, 12 weeks, rising from ${series[0]} to ${series[series.length - 1]}">
      ${grid}<path class="axis" d="M${L} ${T}V${H - Bt}H${W - Rr}"/>${xl}
      <path class="area" d="${area}" fill="url(#hatchA)"/><path class="area-tint" d="${area}"/>
      <path class="line" d="${line}" pathLength="1"/>
      <circle class="hov-dot" r="3.5" cx="0" cy="0" style="opacity:0"/>${hits}</svg>
      <div class="chart-card" hidden></div>`;
  };
  const showStage = (id) => {
    if (id === activeStage) return;
    activeStage = id;
    const s = HW.stages.find((x) => x.id === id), d = s.dash, my = ++runId;
    $$('.marker').forEach((m) => m.setAttribute('aria-pressed', String(m.dataset.stage === id)));
    stages.forEach((el) => el.classList.toggle('is-active', el.dataset.stage === id));
    const dash = $('.dash');
    const title = $('#dash-title'), num = $('#dash-num'), list = $('#dash-list'), chart = $('#dash-chart');
    const apply = () => {
      if (my !== runId) return;
      title.textContent = d.title;
      $('#dash-lbl').textContent = d.stat.label;
      $('#dash-of').textContent = d.stat.of ? ` of ${d.stat.of}` : '';
      list.innerHTML = d.list.map((it) => `<li class="dl s-${it.state}"><span class="dl-ic" aria-hidden="true"></span><span class="dl-t">${esc(it.label)}</span><span class="dl-s">${STATE_LABEL[it.state]}</span></li>`).join('');
      if (d.series) { chart.hidden = false; chart.innerHTML = chartSvg(d.series); bindChart(chart, d.series); } else { chart.hidden = true; chart.innerHTML = ''; }
      dash.classList.remove('swap');
      if (reduce.matches) { num.textContent = fmt(d.stat.to); $$('.dl', list).forEach((li) => li.classList.add('in')); chart.classList.add('drawn'); return; }
      const t0 = performance.now(), dur = 1800;
      const tick = (t) => {
        if (my !== runId) return;
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        num.textContent = fmt(Math.round(d.stat.from + (d.stat.to - d.stat.from) * e));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      $$('.dl', list).forEach((li, i) => setTimeout(() => { if (my === runId) li.classList.add('in'); }, 450 + i * 520));
      requestAnimationFrame(() => requestAnimationFrame(() => chart.classList.add('drawn')));
    };
    if (reduce.matches || !title.textContent) apply();
    else { dash.classList.add('swap'); setTimeout(apply, 380); }
  };
  const bindChart = (chart, series) => {
    const svg = chart.querySelector('svg'), card = chart.querySelector('.chart-card'), dot = chart.querySelector('.hov-dot');
    const on = (r) => {
      const i = +r.dataset.i, v = +r.dataset.v;
      const W = 340, H = 150, L = 30, T = 10, Bt = 24;
      const cx = L + (i * (W - L - 8)) / (series.length - 1), cy = T + (1 - v / 60) * (H - T - Bt);
      dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.style.opacity = 1;
      card.hidden = false;
      card.innerHTML = `<b>Week ${i + 1}</b> ${v} tasks <span>Sample</span>`;
      const sw = svg.getBoundingClientRect().width / W;
      card.style.left = `${Math.min(cx * sw, svg.getBoundingClientRect().width - 120)}px`;
      card.style.top = `${cy * sw - 44}px`;
    };
    const off = () => { card.hidden = true; dot.style.opacity = 0; };
    $$('.hitbar', svg).forEach((r) => { r.addEventListener('mouseenter', () => on(r)); r.addEventListener('focus', () => on(r)); r.addEventListener('mouseleave', off); r.addEventListener('blur', off); });
  };
  const howScroll = () => {
    const mid = window.innerHeight * 0.5;
    let id = HW.stages[0].id;
    for (const el of stages) if (el.getBoundingClientRect().top < mid) id = el.dataset.stage;
    showStage(id);
  };
  $$('.marker').forEach((m) => m.addEventListener('click', () => {
    const el = document.getElementById(`stage-${m.dataset.stage}`);
    const y = el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3;
    window.scrollTo({ top: y, behavior: reduce.matches ? 'auto' : 'smooth' });
  }));

  /* ---------- Form ---------- */
  $('#talk-form').addEventListener('submit', (e) => {
    e.preventDefault();
    $('#form-msg').textContent = 'Mockup: nothing was sent.';
  });

  /* ---------- Start ---------- */
  renderOS();
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  let rz;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { renderOS(); placePointer(); }, 120); });
  document.fonts?.ready.then(() => { placePointer(); drawLeaders(); });
})();
