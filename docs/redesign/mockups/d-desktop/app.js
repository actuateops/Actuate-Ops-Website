/* Mockup D, "The desktop". Renders everything from window.AO. */
(() => {
  'use strict';
  const AO = window.AO;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const phoneMQ = matchMedia('(max-width: 860px)');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  const APPS = [...AO.nav, AO.cta].map((n) => ({ id: n.id, label: n.label }));
  const appIndex = (id) => APPS.findIndex((a) => a.id === id);
  const STATUS = {
    home: 'Welcome',
    services: AO.services.groups.length + ' groups',
    'ai-os': 'Interactive · Sample',
    how: AO.how.stages.length + ' stages',
    work: AO.work.items.length + ' case study',
    about: AO.about.people.length + ' people',
    talk: 'New message',
  };

  const ICON_PATHS = {
    home: '<path d="M3.5 11 12 4l8.5 7v8.5a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
    services: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="3.5"/>',
    'ai-os': '<path d="M12 3.5 13.9 9 19.5 11 13.9 13 12 18.5 10.1 13 4.5 11 10.1 9z"/><path d="M18.5 16.5v3m-1.5-1.5h3"/>',
    how: '<path d="M4 19h5v-5h5V9h6"/><circle cx="20" cy="6" r="1.6"/>',
    work: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.5 10.5h17"/>',
    about: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c0-3.2 2.5-5.2 5.5-5.2s5.5 2 5.5 5.2"/><circle cx="17" cy="9.5" r="2.3"/><path d="M15.8 14c2.6 0 4.7 1.5 4.7 4.4"/>',
    talk: '<path d="M4.5 5.5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-5.5 4v-4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z"/><path d="M8.5 10.5h7M8.5 13h4"/>',
  };
  const icon = (id, size = 24) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[id]}</svg>`;
  const tile = (id, cls = '') => `<span class="tile tile--${id} ${cls}">${icon(id)}</span>`;
  const arrow = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>';
  const sample = (t = 'Sample') => `<span class="sample">${t}</span>`;

  /* ---------- Window chrome ---------- */
  function chrome(id, title) {
    return `<div class="win__bar">
      <span class="win__lights" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="win__app">${tile(id, 'tile--xs')}<span>${esc(title)}</span></span>
      <span class="win__status">${esc(STATUS[id])}</span>
    </div>`;
  }
  function endBar(id) {
    const i = appIndex(id);
    const next = APPS[(i + 1) % APPS.length];
    const label = APPS[i].label;
    return `<div class="win__end">
      <span class="win__end-note">End of ${esc(label)}</span>
      <a class="next" href="#${next.id}" data-open="${next.id}">${tile(next.id, 'tile--xs')}<span>Next app: <strong>${esc(next.label)}</strong></span>${arrow}</a>
    </div>`;
  }
  const head = (sec, id) => `<header class="win__head">
      <p class="eyebrow">${esc(sec.eyebrow)}</p>
      <h2 id="${id}-title">${esc(sec.title)}</h2>
      <p class="lede">${esc(sec.lede)}</p>
    </header>`;

  /* ---------- Menu, sheet, dock ---------- */
  const menuItems = APPS.filter((a) => a.id !== 'talk');
  $('#menu-list').innerHTML = menuItems.map((a) => `<li><a href="#${a.id}" data-open="${a.id}" data-nav="${a.id}">${esc(a.label)}</a></li>`).join('');
  $('#sheet-list').innerHTML = APPS.map((a) => `<li><a href="#${a.id}" data-open="${a.id}" data-nav="${a.id}">${tile(a.id, 'tile--xs')}<span>${esc(a.label)}</span></a></li>`).join('') +
    `<li><button type="button" class="sheet__search" id="sheet-search">${icon('services', 18)}<span>Search sections and services</span></button></li>`;
  const cta = $('#menubar-cta');
  cta.textContent = AO.cta.label;
  cta.dataset.nav = 'talk';

  const dock = $('#dock');
  dock.innerHTML = APPS.map((a) => `${a.id === 'talk' ? '<span class="dock__sep" aria-hidden="true"></span>' : ''}<a class="dock__item" href="#${a.id}" data-open="${a.id}" data-nav="${a.id}">${tile(a.id)}<span class="dock__tip">${esc(a.label)}</span><span class="dock__dot" aria-hidden="true"></span></a>`).join('');

  const kbd = isMac ? '⌘K' : 'Ctrl K';
  $('#kbd-hint').textContent = kbd;
  $('#kbd-hint-2').textContent = kbd;

  // Live clock
  const clock = $('#clock');
  const tick = () => {
    const d = new Date();
    clock.textContent = d.toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    clock.dateTime = d.toISOString();
  };
  tick();
  setInterval(tick, 15000);

  /* ---------- Hero / desktop ---------- */
  const H = AO.hero;
  const heroQueue = ['support', 'bookings', 'billing'].map((id) => {
    const m = AO.aiOs.modules.find((x) => x.id === id);
    const q = m.queue.find((x) => x.value === 'Needs you');
    return { agent: m.agent, text: q.text.replace(/\{customers\}/g, 'customers').replace(/\{customer\}/g, 'customer') };
  });
  $('#home').innerHTML = `
    <div class="desk__grid">
      <article class="win win--welcome" id="welcome">
        ${chrome('home', AO.brand.name)}
        <div class="win__body welcome">
          <p class="eyebrow">${esc(H.kicker)}</p>
          <h1 id="hero-title">${esc(H.title)}</h1>
          <p class="lede">${esc(H.lede)}</p>
          <div class="actions">
            <a class="btn btn--primary" href="#talk" data-open="talk">${esc(H.primary)}${arrow}</a>
            <a class="btn btn--ghost" href="#try" data-open="ai-os" data-target="try">${tile('ai-os', 'tile--xxs')}${esc(H.secondary)}</a>
          </div>
        </div>
        ${endBar('home')}
      </article>
      <div class="desk__widgets">
        <article class="widget widget--launch" aria-labelledby="w-launch">
          <div class="widget__bar"><p class="widget__title" id="w-launch">${tile('services', 'tile--xxs')} ${esc(AO.services.eyebrow)}</p><span class="widget__meta">Launcher</span></div>
          <ul class="launch">
            ${H.doors.map((d) => `<li><a class="launch__item" href="#${d.id}" data-open="${d.id}">${tile(d.id, 'tile--sm')}<span class="launch__text"><strong>${esc(d.label)}</strong><span>${esc(d.note)}</span></span><span class="pill">Open ↗</span></a></li>`).join('')}
          </ul>
        </article>
        <article class="widget widget--queue" aria-labelledby="w-queue">
          <div class="widget__bar"><p class="widget__title" id="w-queue">${tile('ai-os', 'tile--xxs')} ${esc(AO.aiOs.queueTitle)}</p>${sample()}</div>
          <p class="widget__count"><strong>${heroQueue.length}</strong> waiting</p>
          <ul class="wq">
            ${heroQueue.map((q) => `<li><span class="wq__agent">${esc(q.agent)}</span><span class="wq__text">${esc(q.text)}</span></li>`).join('')}
          </ul>
          <a class="widget__link" href="#try" data-open="ai-os" data-target="try">${esc(H.secondary)} ${arrow}</a>
        </article>
      </div>
    </div>`;

  /* ---------- Services ---------- */
  const S = AO.services;
  $('#services').innerHTML = `${chrome('services', S.eyebrow)}
    <div class="win__body">
      ${head(S, 'services')}
      <div class="svc">
        <div class="svc__side" role="tablist" aria-label="Service groups" aria-orientation="vertical">
          ${S.groups.map((g, i) => `<button class="svc__tab" role="tab" id="tab-${g.id}" aria-controls="panel-svc" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-group="${g.id}">
            <span class="svc__tab-name">${esc(g.name)} <span class="svc__count">${g.items.length}</span></span>
            <span class="svc__tab-line">${esc(g.line)}</span></button>`).join('')}
        </div>
        <div class="svc__panel" id="panel-svc" role="tabpanel" tabindex="0"></div>
      </div>
    </div>${endBar('services')}`;

  function showGroup(id, focusItem) {
    const g = S.groups.find((x) => x.id === id);
    $$('.svc__tab').forEach((t) => {
      const on = t.dataset.group === id;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
    });
    const panel = $('#panel-svc');
    panel.setAttribute('aria-labelledby', 'tab-' + id);
    const cols = g.items.length % 3 === 1 ? 2 : 3;
    panel.innerHTML = `<div class="svc__path" aria-hidden="true">${esc(S.eyebrow)} › ${esc(g.name)}</div>
      <h3>${esc(g.name)}</h3>
      <p class="svc__line">${esc(g.line)}</p>
      <ul class="svc__items" style="--cols:${cols}">
        ${g.items.map((it, i) => `<li class="svc__item" data-item="${esc(it.name)}"><span class="svc__file" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><strong>${esc(it.name)}</strong><span>${esc(it.line)}</span></li>`).join('')}
      </ul>
      <p class="svc__ai"><span class="ai-badge">AI</span><span>${esc(g.ai)}</span></p>`;
    if (!reduce.matches) panel.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
    if (focusItem) {
      const el = $$('.svc__item', panel).find((x) => x.dataset.item === focusItem);
      if (el) { el.classList.add('is-found'); setTimeout(() => el.classList.remove('is-found'), 2200); }
    }
  }
  showGroup(S.groups[0].id);
  const tabs = $$('.svc__tab');
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => showGroup(t.dataset.group));
    t.addEventListener('keydown', (e) => {
      let j = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = (i + 1) % tabs.length;
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
      if (e.key === 'Home') j = 0;
      if (e.key === 'End') j = tabs.length - 1;
      if (j !== null) { e.preventDefault(); tabs[j].focus(); showGroup(tabs[j].dataset.group); }
    });
  });

  /* ---------- Your AI OS ---------- */
  const A = AO.aiOs;
  $('#ai-os').innerHTML = `${chrome('ai-os', A.eyebrow)}
    <div class="win__body">
      ${head(A, 'ai-os')}
      <div class="os-intro">
        <div class="os-mods">
          <h3 class="h-sm">Modules</h3>
          <ul class="mods">
            ${A.modules.map((m) => `<li class="mod" id="mod-${m.id}"><strong>${esc(m.name)}</strong><span>${esc(m.line)}</span><em>${esc(m.agent)}</em></li>`).join('')}
          </ul>
        </div>
        <div class="os-modes">
          <h3 class="h-sm">Modes</h3>
          <ol class="modes">
            ${A.modes.map((m, i) => `<li class="mode"><span class="mode__step" aria-hidden="true">${i + 1}</span><strong>${esc(m.name)}</strong><span>${esc(m.line)}</span></li>`).join('')}
          </ol>
          <p class="note">${esc(A.modesNote)}</p>
        </div>
      </div>

      <div class="try" id="try" tabindex="-1">
        <div class="try__head">
          <h3>${esc(A.tryTitle)}</h3>
          <p>${esc(A.tryLede)}</p>
        </div>
        <div class="try__app">
          <div class="try__titlebar" aria-hidden="true"><span class="win__lights"><i></i><i></i><i></i></span><span id="try-wintitle"></span><span class="sample">Sample</span></div>
          <div class="try__cols">
            <div class="try__ctrl" aria-label="Settings" role="group">
              <fieldset class="ctrl">
                <legend>Business</legend>
                <div class="chips" id="biz"></div>
              </fieldset>
              <fieldset class="ctrl">
                <legend>Mode</legend>
                <div class="seg" id="modes"></div>
                <p class="ctrl__mode" id="mode-line"></p>
                <p class="note note--sm">${esc(A.modesNote)}</p>
              </fieldset>
              <fieldset class="ctrl">
                <legend>Modules <span class="ctrl__hint">pick one or more</span></legend>
                <div class="toggles" id="modtoggles"></div>
                <p class="ctrl__warn" id="mod-warn" aria-live="polite"></p>
              </fieldset>
            </div>
            <div class="screen" id="screen" aria-label="Sample AI OS screen" role="region" tabindex="-1">
              <aside class="screen__side" id="screen-side"></aside>
              <div class="screen__main">
                <div class="screen__top"><p class="screen__today">Today <span id="screen-mode" class="mode-badge"></span></p>${sample()}</div>
                <p class="screen__banner" id="screen-banner"></p>
                <div class="kpis" id="kpis"></div>
                <div class="queue">
                  <h4 class="queue__h">${esc(A.queueTitle)} <span class="count" id="q-count"></span></h4>
                  <ul class="qlist" id="q-wait"></ul>
                  <div class="queue__split">
                    <div><h4 class="queue__h queue__h--sm">Done <span class="count" id="d-count"></span></h4><ul class="qlist qlist--small" id="q-done"></ul></div>
                    <div><h4 class="queue__h queue__h--sm">Sent back <span class="count" id="b-count"></span></h4><ul class="qlist qlist--small" id="q-back"></ul></div>
                  </div>
                </div>
                <p class="screen__note">${esc(A.sampleNote)}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>${endBar('ai-os')}`;

  const tryState = { biz: 'clinic', mods: new Set(['support', 'bookings']), mode: 'assisted', items: [] };
  $('#biz').innerHTML = A.businessTypes.map((b) => `<button type="button" class="chip" data-biz="${b.id}" aria-pressed="${b.id === tryState.biz}">${esc(b.label)}</button>`).join('');
  $('#modtoggles').innerHTML = A.modules.map((m) => `<button type="button" class="tog" data-mod="${m.id}" aria-pressed="${tryState.mods.has(m.id)}"><span class="tog__box" aria-hidden="true"></span>${esc(m.name)}</button>`).join('');
  $('#modes').innerHTML = A.modes.map((m) => `<button type="button" class="seg__btn" data-mode="${m.id}" aria-pressed="${m.id === tryState.mode}">${esc(m.name)}</button>`).join('');

  const bizOf = () => A.businessTypes.find((b) => b.id === tryState.biz);
  const fill = (t) => { const b = bizOf(); return t.replace(/\{customers\}/g, b.customers).replace(/\{customer\}/g, b.customer); };

  function buildItems() {
    tryState.items = [];
    A.modules.filter((m) => tryState.mods.has(m.id)).forEach((m) => {
      m.queue.forEach((q, i) => {
        const big = q.value === 'Needs you';
        let status = 'wait';
        if (tryState.mode === 'shadow') status = 'draft';
        if (tryState.mode === 'auto' && !big) status = 'auto';
        tryState.items.push({ key: m.id + '-' + i, mod: m, text: q.text, big, status });
      });
    });
  }

  function kpiCols(t) {
    if (t <= 4) return t;
    for (const c of [4, 3]) if (t % c !== 1) return c;
    return 2;
  }

  function renderScreen(animate = true) {
    const b = bizOf();
    const mods = A.modules.filter((m) => tryState.mods.has(m.id));
    const modeObj = A.modes.find((m) => m.id === tryState.mode);
    $('#try-wintitle').textContent = b.company + ' · AI OS';
    $('#screen-mode').textContent = modeObj.name;
    $('#screen-mode').dataset.mode = modeObj.id;
    $('#mode-line').textContent = modeObj.line;
    $('#screen-banner').textContent = modeObj.line;
    $('#screen-banner').dataset.mode = modeObj.id;
    const initials = b.company.replace(/Sample\s*/, '').replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || 'S';
    const waitingBy = (id) => tryState.items.filter((x) => x.mod.id === id && (x.status === 'wait' || x.status === 'draft')).length;
    $('#screen-side').innerHTML = `<p class="org"><span class="org__mark" aria-hidden="true">${esc(initials)}</span><span><strong>${esc(b.company)}</strong><span>${esc(b.label)}</span></span></p>
      <p class="screen__label">Modules</p>
      <ul class="side-mods">${mods.map((m) => `<li><span class="side-mods__dot" aria-hidden="true"></span><span><strong>${esc(m.name)}</strong><span>${esc(m.agent)}</span></span>${waitingBy(m.id) ? `<span class="side-mods__n" aria-label="${waitingBy(m.id)} waiting">${waitingBy(m.id)}</span>` : ''}</li>`).join('')}</ul>`;

    const waiting = tryState.items.filter((x) => x.status === 'wait' || x.status === 'draft').length;
    const kpis = mods.map((m) => ({ label: m.kpi.label, value: m.kpi.value }));
    kpis.push({ label: 'Waiting for a person', value: String(waiting), accent: true });
    const k = $('#kpis');
    k.style.setProperty('--cols', kpiCols(kpis.length));
    k.innerHTML = kpis.map((x) => `<div class="kpi${x.accent ? ' kpi--accent' : ''}"><span class="kpi__v">${esc(x.value)}</span><span class="kpi__l">${esc(x.label)}</span></div>`).join('');
    renderQueue();
    if (animate && !reduce.matches) $('#screen').animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
  }

  function itemHTML(it) {
    let tag = '', actions = '';
    if (it.status === 'draft') { tag = '<span class="tag tag--draft">Draft · not sent</span>'; }
    else if (it.status === 'wait') {
      tag = it.big ? '<span class="tag tag--need">Needs you</span>' : '<span class="tag tag--routine">Routine</span>';
      actions = `<div class="qitem__act"><button type="button" class="btn btn--primary btn--xs" data-act="approve" data-key="${it.key}">Approve</button><button type="button" class="btn btn--line btn--xs" data-act="back" data-key="${it.key}">Send back</button></div>`;
    }
    else if (it.status === 'auto') tag = '<span class="tag tag--done">Done on its own</span>';
    else if (it.status === 'done') tag = '<span class="tag tag--done">Approved</span>';
    else if (it.status === 'back') tag = '<span class="tag tag--back">Sent back</span>';
    const small = it.status === 'done' || it.status === 'auto' || it.status === 'back';
    return `<li class="qitem${small ? ' qitem--small' : ''}" data-key="${it.key}">
      <div class="qitem__top"><span class="qitem__agent">${esc(it.mod.agent)}</span>${tag}</div>
      <p class="qitem__text">${esc(fill(it.text))}</p>${actions}</li>`;
  }
  function renderQueue() {
    const wait = tryState.items.filter((x) => x.status === 'wait' || x.status === 'draft');
    const done = tryState.items.filter((x) => x.status === 'done' || x.status === 'auto');
    const back = tryState.items.filter((x) => x.status === 'back');
    $('#q-wait').innerHTML = wait.length ? wait.map(itemHTML).join('') : '<li class="qempty">Nothing waiting. All clear.</li>';
    $('#q-done').innerHTML = done.length ? done.map(itemHTML).join('') : `<li class="qempty">${tryState.mode === 'shadow' ? 'Nothing is sent in Shadow.' : 'Nothing yet'}</li>`;
    $('#q-back').innerHTML = back.length ? back.map(itemHTML).join('') : '<li class="qempty">Nothing yet</li>';
    $('#q-count').textContent = wait.length;
    $('#d-count').textContent = done.length;
    $('#b-count').textContent = back.length;
  }
  function refreshCounts() {
    // Update side counts and the waiting KPI without rebuilding everything.
    renderScreen(false);
  }

  $('#q-wait').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const it = tryState.items.find((x) => x.key === btn.dataset.key);
    if (!it || it.busy) return;
    it.busy = true;
    const li = btn.closest('.qitem');
    const act = li.querySelector('.qitem__act');
    const approve = btn.dataset.act === 'approve';
    act.innerHTML = `<p class="confirm ${approve ? 'confirm--ok' : 'confirm--back'}" role="status">${approve ? '✓ Approved. Moved to Done.' : '↩ Sent back to the agent.'}</p>`;
    li.classList.add(approve ? 'is-approved' : 'is-back');
    setTimeout(() => {
      it.status = approve ? 'done' : 'back';
      it.busy = false;
      refreshCounts();
      const next = $('#q-wait button[data-act]');
      (next || $('#q-count')).focus?.();
      if (!next) $('#screen').focus?.();
    }, 1100);
  });

  $('#biz').addEventListener('click', (e) => {
    const b = e.target.closest('[data-biz]');
    if (!b) return;
    tryState.biz = b.dataset.biz;
    $$('#biz .chip').forEach((c) => c.setAttribute('aria-pressed', c === b));
    buildItems();
    renderScreen();
  });
  $('#modtoggles').addEventListener('click', (e) => {
    const t = e.target.closest('[data-mod]');
    if (!t) return;
    const id = t.dataset.mod;
    const warn = $('#mod-warn');
    if (tryState.mods.has(id)) {
      if (tryState.mods.size === 1) {
        warn.textContent = 'Keep at least one module.';
        if (!reduce.matches) t.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 240 });
        return;
      }
      tryState.mods.delete(id);
    } else tryState.mods.add(id);
    warn.textContent = '';
    t.setAttribute('aria-pressed', tryState.mods.has(id));
    buildItems();
    renderScreen();
  });
  $('#modes').addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (!m) return;
    tryState.mode = m.dataset.mode;
    $$('#modes .seg__btn').forEach((c) => c.setAttribute('aria-pressed', c === m));
    buildItems();
    renderScreen();
  });
  buildItems();
  renderScreen(false);

  /* ---------- How we work ---------- */
  const HW = AO.how;
  const stateLabel = { done: 'Done', active: 'Now', todo: 'Next', up: 'Up', down: 'Down' };
  $('#how').innerHTML = `${chrome('how', HW.eyebrow)}
    <div class="win__body">
      ${head(HW, 'how')}
      <div class="how">
        <ol class="stages">
          ${HW.stages.map((s) => `<li class="stage" id="stage-${s.id}" data-stage="${s.id}">
            <p class="stage__meta"><span class="stage__num">${s.number}</span><span class="stage__name">${esc(s.name)}</span><span class="stage__when">${esc(s.when)}</span></p>
            <h3>${esc(s.title)}</h3>
            <p>${esc(s.body)}</p>
            <ul class="points">${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
          </li>`).join('')}
        </ol>
        <div class="dash-col">
          <div class="dash" id="dash">
            <div class="dash__bar"><span class="win__lights" aria-hidden="true"><i></i><i></i><i></i></span><span class="dash__app">Project board</span><span class="sample">${esc(HW.sampleNote)}</span></div>
            <div class="dash__markers" role="group" aria-label="Stages">
              ${HW.stages.map((s) => `<button type="button" class="marker" data-stage="${s.id}"><span class="marker__n">${s.number}</span><span>${esc(s.name)}</span></button>`).join('')}
            </div>
            <div class="dash__body">
              <h3 class="dash__title" id="dash-title">&nbsp;</h3>
              <div class="dash__stat"><span class="dash__num" id="dash-num">0</span><span class="dash__of" id="dash-of"></span></div>
              <p class="dash__label" id="dash-label">&nbsp;</p>
              <div class="dash__progress" id="dash-progress" hidden><span></span></div>
              <div class="chart" id="chart" hidden></div>
              <ul class="dash__list" id="dash-list"></ul>
            </div>
          </div>
        </div>
      </div>
    </div>${endBar('how')}`;

  let stageIdx = -1, countRAF = 0, listTimers = [];
  const fmt = (n) => n.toLocaleString('en-GB');
  function chartSVG(series) {
    const W = 340, Hh = 150, L = 30, R = 8, T = 10, B = 24, max = 60;
    const x = (i) => L + (i * (W - L - R)) / (series.length - 1);
    const y = (v) => T + (1 - v / max) * (Hh - T - B);
    const line = series.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
    const area = `${line} L${x(series.length - 1)} ${Hh - B} L${L} ${Hh - B}Z`;
    const yt = [0, 20, 40, 60].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${v}</text>`).join('');
    const xt = series.map((_, i) => (i % 3 === 0 || i === series.length - 1) ? `<text x="${x(i)}" y="${Hh - 8}" text-anchor="middle">${i + 1}</text>` : '').join('');
    return `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Sample chart: tasks handled by agents rising from ${series[0]} to ${series[series.length - 1]}">
      <defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b4cf0" stop-opacity=".35"/><stop offset="1" stop-color="#5b4cf0" stop-opacity="0"/></linearGradient></defs>
      ${yt}
      <line x1="${L}" x2="${W - R}" y1="${Hh - B}" y2="${Hh - B}" class="axis"/><line x1="${L}" x2="${L}" y1="${T}" y2="${Hh - B}" class="axis"/>
      ${xt}
      <path class="chart__area" d="${area}" fill="url(#area)"/>
      <path class="chart__line" d="${line}" fill="none"/>
      <line class="chart__guide" id="c-guide" x1="0" x2="0" y1="${T}" y2="${Hh - B}"/>
      <circle class="chart__dot" id="c-dot" r="4.5" cx="-10" cy="-10"/>
      <rect class="chart__hit" x="${L}" y="${T}" width="${W - L - R}" height="${Hh - T - B}" fill="transparent"/>
    </svg><div class="chart__tip" id="c-tip" hidden></div>
    <p class="chart__axis" aria-hidden="true">Tasks per point · sample trend</p>`;
  }
  function wireChart(series) {
    const box = $('#chart'), svg = $('svg', box), tip = $('#c-tip');
    const W = 340, L = 30, R = 8, T = 10, B = 24, Hh = 150, max = 60;
    const x = (i) => L + (i * (W - L - R)) / (series.length - 1);
    const y = (v) => T + (1 - v / max) * (Hh - T - B);
    let cur = series.length - 1;
    const show = (i) => {
      cur = i;
      const g = $('#c-guide'), d = $('#c-dot');
      g.setAttribute('x1', x(i)); g.setAttribute('x2', x(i));
      d.setAttribute('cx', x(i)); d.setAttribute('cy', y(series[i]));
      const r = svg.getBoundingClientRect(), sx = r.width / W;
      tip.hidden = false;
      tip.innerHTML = `<strong>${series[i]}</strong> tasks · point ${i + 1} <span class="sample sample--xs">Sample</span>`;
      tip.style.left = Math.min(Math.max(x(i) * sx, 70), r.width - 70) + 'px';
      tip.style.top = (y(series[i]) * sx - 12) + 'px';
      box.classList.add('is-hover');
    };
    const hide = () => { tip.hidden = true; box.classList.remove('is-hover'); };
    svg.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      const i = Math.round(((px - L) / (W - L - R)) * (series.length - 1));
      show(Math.max(0, Math.min(series.length - 1, i)));
    });
    svg.addEventListener('pointerleave', hide);
    svg.setAttribute('tabindex', '0');
    svg.addEventListener('focus', () => show(cur));
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(Math.min(series.length - 1, cur + 1)); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(Math.max(0, cur - 1)); }
    });
  }

  function setStage(i) {
    if (i === stageIdx) return;
    stageIdx = i;
    const s = HW.stages[i], d = s.dash, rm = reduce.matches;
    $$('.marker').forEach((m, j) => { m.classList.toggle('is-on', j === i); m.setAttribute('aria-pressed', j === i); });
    $$('.stage').forEach((st, j) => st.classList.toggle('is-on', j === i));
    const dash = $('#dash');
    dash.classList.remove('is-swap'); void dash.offsetWidth; if (!rm) dash.classList.add('is-swap');
    const title = $('#dash-title');
    title.textContent = d.title;
    $('#dash-label').textContent = d.stat.label;
    $('#dash-of').textContent = d.stat.of ? 'of ' + d.stat.of : '';
    const prog = $('#dash-progress');
    prog.hidden = !d.stat.of;
    // count up, slowly
    cancelAnimationFrame(countRAF);
    const num = $('#dash-num'), dur = 2200, t0 = performance.now();
    const pbar = $('span', prog);
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      const v = Math.round(d.stat.from + (d.stat.to - d.stat.from) * e);
      num.textContent = fmt(v);
      if (d.stat.of) pbar.style.width = (v / d.stat.of) * 100 + '%';
      if (p < 1) countRAF = requestAnimationFrame(step);
    };
    if (rm) { num.textContent = fmt(d.stat.to); if (d.stat.of) pbar.style.width = (d.stat.to / d.stat.of) * 100 + '%'; }
    else countRAF = requestAnimationFrame(step);
    // chart
    const chart = $('#chart');
    if (d.series) {
      chart.hidden = false;
      chart.innerHTML = chartSVG(d.series);
      wireChart(d.series);
      if (!rm) { chart.classList.remove('is-draw'); void chart.offsetWidth; chart.classList.add('is-draw'); }
    } else { chart.hidden = true; chart.innerHTML = ''; }
    // list ticks one after another
    listTimers.forEach(clearTimeout); listTimers = [];
    const list = $('#dash-list');
    list.innerHTML = d.list.map((it) => `<li class="ditem ditem--${it.state}${rm ? ' is-in' : ''}"><span class="ditem__icon" aria-hidden="true"></span><span class="ditem__label">${esc(it.label)}</span><span class="ditem__state">${stateLabel[it.state]}</span></li>`).join('');
    if (!rm) $$('.ditem', list).forEach((li, j) => listTimers.push(setTimeout(() => li.classList.add('is-in'), 500 + j * 520)));
  }
  $$('.marker').forEach((m) => m.addEventListener('click', () => {
    const el = $('#stage-' + m.dataset.stage);
    const top = el.getBoundingClientRect().top + scrollY - (phoneMQ.matches ? 120 : 140);
    scrollTo({ top, behavior: reduce.matches ? 'auto' : 'smooth' });
    setStage(HW.stages.findIndex((s) => s.id === m.dataset.stage));
  }));
  setStage(0);

  /* ---------- Work ---------- */
  const Wk = AO.work;
  $('#work').innerHTML = `${chrome('work', Wk.eyebrow)}
    <div class="win__body">
      ${head(Wk, 'work')}
      <div class="files">
        <div class="files__side" aria-hidden="true"><p class="screen__label">Folders</p><p class="files__folder is-on">${icon('work', 16)} ${esc(Wk.items[0].tag)}</p></div>
        <ul class="files__list">
          ${Wk.items.map((w) => `<li><a class="case" href="${esc(w.href)}">
            <span class="case__preview" aria-hidden="true">
              <span class="case__doc"><i></i><i></i><i></i><i class="short"></i><b></b></span>
              <span class="case__doc case__doc--back"></span>
            </span>
            <span class="case__info"><span class="tag tag--case">${esc(w.tag)}</span><h3>${esc(w.name)}</h3><span class="case__line">${esc(w.line)}</span><span class="pill">Open case study ↗</span></span>
          </a></li>`).join('')}
        </ul>
      </div>
    </div>${endBar('work')}`;

  /* ---------- About ---------- */
  const Ab = AO.about;
  $('#about').innerHTML = `${chrome('about', Ab.eyebrow)}
    <div class="win__body">
      ${head(Ab, 'about')}
      <ul class="people">
        ${Ab.people.map((p) => `<li class="person"><img src="${esc(p.photo)}" alt="Portrait of ${esc(p.name)}" width="96" height="96" loading="lazy"><h3>${esc(p.name)}</h3><p class="person__role">${esc(p.role)}</p><p class="person__line">${esc(p.line)}</p></li>`).join('')}
      </ul>
    </div>${endBar('about')}`;

  /* ---------- Talk ---------- */
  const Tk = AO.talk;
  const fieldId = (f, i) => 'f' + i;
  $('#talk').innerHTML = `${chrome('talk', Tk.eyebrow)}
    <div class="win__body talk">
      <div class="talk__intro">
        ${head(Tk, 'talk')}
        <dl class="contact">
          <div><dt>Email</dt><dd><a href="mailto:${esc(AO.brand.email)}">${esc(AO.brand.email)}</a></dd></div>
          <div><dt>WhatsApp</dt><dd>${esc(AO.brand.whatsapp)}</dd></div>
          <div><dt>Where</dt><dd>${esc(AO.brand.where)}</dd></div>
        </dl>
      </div>
      <form class="mail" id="mail" novalidate>
        <div class="mail__bar" aria-hidden="true">${tile('talk', 'tile--xxs')}<span>To: ${esc(AO.brand.email)}</span></div>
        ${Tk.fields.map((f, i) => {
          const last = i === Tk.fields.length - 1;
          const type = /email/i.test(f) ? 'email' : 'text';
          const ac = i === 0 ? 'name' : type === 'email' ? 'email' : i === 2 ? 'organization' : 'off';
          return `<div class="field"><label for="${fieldId(f, i)}">${esc(f)}</label>${last ? `<textarea id="${fieldId(f, i)}" name="${fieldId(f, i)}" rows="4"></textarea>` : `<input id="${fieldId(f, i)}" name="${fieldId(f, i)}" type="${type}" autocomplete="${ac}">`}</div>`;
        }).join('')}
        <div class="mail__actions">
          <button class="btn btn--primary" type="submit">${esc(Tk.submit)}${arrow}</button>
          <a class="btn btn--line" href="${esc(AO.brand.whatsappHref)}" target="_blank" rel="noopener">${esc(Tk.whatsapp)} ↗</a>
        </div>
        <p class="mail__status" id="mail-status" role="status" aria-live="polite"></p>
      </form>
    </div>${endBar('talk')}`;
  $('#mail').addEventListener('submit', (e) => {
    e.preventDefault();
    $('#mail-status').textContent = 'Mockup only: nothing was sent.';
  });

  /* ---------- Footer ---------- */
  $('#foot').innerHTML = `<p>${esc(AO.footer.line)}</p><p class="foot__note">${esc(AO.footer.note)}</p>`;

  /* ---------- Open an app ---------- */
  const menubar = $('#menubar');
  const hint = $('#dock-hint');
  const hideHint = () => hint.classList.add('is-gone');

  function openApp(id, targetId, fromEl) {
    const sec = document.getElementById(id);
    if (!sec) return;
    const target = (targetId && document.getElementById(targetId)) || sec;
    const off = menubar.offsetHeight + (target === sec ? 14 : 70);
    const top = id === 'home' ? 0 : target.getBoundingClientRect().top + scrollY - off;
    window.scrollTo({ top, behavior: 'instant' });
    history.replaceState(null, '', '#' + (targetId || id));
    updateActive(true);
    const win = id === 'home' ? $('#welcome') : sec;
    const dockItem = $(`.dock__item[data-open="${id}"]`);
    if (!reduce.matches) {
      const src = (fromEl && fromEl.closest('.dock__item')) ? fromEl : dockItem;
      const ir = src.getBoundingClientRect(), wr = win.getBoundingClientRect();
      const ox = ir.left + ir.width / 2 - wr.left;
      const oy = Math.min(ir.top - wr.top, wr.height);
      win.animate([
        { transform: 'scale(.86)', opacity: 0, transformOrigin: `${ox}px ${oy}px`, filter: 'blur(4px)' },
        { transform: 'none', opacity: 1, transformOrigin: `${ox}px ${oy}px`, filter: 'blur(0)' },
      ], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
      const t = $('.tile', dockItem);
      t.animate([{ translate: '0 0' }, { translate: '0 -12px' }, { translate: '0 0' }, { translate: '0 -5px' }, { translate: '0 0' }], { duration: 620, easing: 'ease-out' });
    }
    (target === sec ? sec : target).focus({ preventScroll: true });
    hideHint();
    closeSheet();
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-open]');
    if (!a) return;
    e.preventDefault();
    openApp(a.dataset.open, a.dataset.target, a);
  });
  // The case study link points at #work in this mockup.
  $$('.case').forEach((c) => c.addEventListener('click', (e) => e.preventDefault()));

  /* ---------- Active app tracking ---------- */
  const sections = APPS.map((a) => document.getElementById(a.id));
  let activeId = '';
  function updateActive(force) {
    const line = innerHeight * 0.4;
    let id = 'home';
    for (const s of sections) if (s.getBoundingClientRect().top <= line) id = s.id;
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) id = 'talk';
    if (id !== activeId || force) {
      activeId = id;
      const label = APPS[appIndex(id)].label;
      $('#crumb').textContent = label;
      $$('[data-nav]').forEach((n) => {
        if (n.dataset.nav === id) n.setAttribute('aria-current', id === 'home' ? 'page' : 'location');
        else n.removeAttribute('aria-current');
      });
      $$('.win, #welcome').forEach((w) => w.classList.remove('is-front'));
      (id === 'home' ? $('#welcome') : document.getElementById(id)).classList.add('is-front');
      if (phoneMQ.matches) {
        const di = $(`.dock__item[data-open="${id}"]`);
        const d = $('#dock');
        d.scrollTo({ left: di.offsetLeft - d.clientWidth / 2 + di.offsetWidth / 2, behavior: reduce.matches ? 'auto' : 'smooth' });
      }
    }
    if (scrollY > innerHeight * 0.6) hideHint();
    // How we work stage
    const how = $('#how').getBoundingClientRect();
    if (how.top < innerHeight && how.bottom > 0) {
      let si = 0;
      $$('.stage').forEach((st, j) => { if (st.getBoundingClientRect().top < innerHeight * 0.55) si = j; });
      setStage(si);
    }
  }
  let raf = 0;
  addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => updateActive(false)); }, { passive: true });
  addEventListener('resize', () => updateActive(true));
  updateActive(true);

  /* ---------- Dock magnification ---------- */
  const dockItems = $$('.dock__item');
  dock.addEventListener('pointermove', (e) => {
    if (phoneMQ.matches || e.pointerType === 'touch') return;
    dockItems.forEach((it) => {
      const r = it.getBoundingClientRect();
      const d = Math.abs(e.clientX - (r.left + r.width / 2));
      const s = 1 + 0.26 * Math.max(0, 1 - d / 130);
      it.style.setProperty('--s', s.toFixed(3));
    });
  });
  dock.addEventListener('pointerleave', () => dockItems.forEach((it) => it.style.removeProperty('--s')));

  /* ---------- Phone sheet ---------- */
  const sheet = $('#sheet'), menuBtn = $('#menu-btn');
  function closeSheet() { sheet.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', () => {
    const open = sheet.hidden;
    sheet.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
    if (open) $('a', sheet).focus();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) { closeSheet(); menuBtn.focus(); } });

  /* ---------- Command palette ---------- */
  const pal = $('#palette'), pin = $('#palette-input'), plist = $('#palette-list');
  const entries = [
    ...APPS.map((a) => ({ kind: 'App', label: a.label, sub: a.id === 'home' ? AO.hero.kicker : (AO[a.id === 'ai-os' ? 'aiOs' : a.id]?.title || ''), app: a.id, run: () => openApp(a.id) })),
    { kind: 'Your AI OS', label: A.tryTitle, sub: A.tryLede, app: 'ai-os', run: () => openApp('ai-os', 'try') },
    ...S.groups.flatMap((g) => [
      { kind: 'Services', label: g.name, sub: g.line, app: 'services', run: () => { showGroup(g.id); openApp('services'); } },
      ...g.items.map((it) => ({ kind: 'Services › ' + g.name, label: it.name, sub: it.line, app: 'services', run: () => { showGroup(g.id, it.name); openApp('services'); } })),
    ]),
    ...A.modules.map((m) => ({ kind: 'AI OS module', label: m.name, sub: m.line, app: 'ai-os', run: () => { openApp('ai-os', 'mod-' + m.id); const el = $('#mod-' + m.id); el.classList.add('is-found'); setTimeout(() => el.classList.remove('is-found'), 2200); } })),
    ...HW.stages.map((s) => ({ kind: 'How we work', label: s.number + ' ' + s.name, sub: s.title, app: 'how', run: () => openApp('how', 'stage-' + s.id) })),
  ];
  let shown = [], sel = 0;
  function renderPalette() {
    const q = pin.value.trim().toLowerCase();
    shown = entries.filter((x) => !q || (x.label + ' ' + x.sub + ' ' + x.kind).toLowerCase().includes(q));
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    plist.innerHTML = shown.length ? shown.map((x, i) => `<li role="option" id="opt-${i}" aria-selected="${i === sel}" data-i="${i}">${tile(x.app, 'tile--xs')}<span class="opt__text"><strong>${esc(x.label)}</strong><span>${esc(x.sub)}</span></span><span class="opt__kind">${esc(x.kind)}</span></li>`).join('') : '<li class="palette__empty">No matches</li>';
    pin.setAttribute('aria-activedescendant', shown.length ? 'opt-' + sel : '');
    const on = $('#opt-' + sel);
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function openPalette() { pin.value = ''; sel = 0; renderPalette(); pal.showModal(); pin.focus(); }
  function runSel(i) { const x = shown[i]; if (!x) return; pal.close(); x.run(); }
  $('#search-btn').addEventListener('click', openPalette);
  $('#sheet-search').addEventListener('click', () => { closeSheet(); openPalette(); });
  $('#palette-close').addEventListener('click', () => pal.close());
  pal.addEventListener('click', (e) => { if (e.target === pal) pal.close(); });
  pin.addEventListener('input', () => { sel = 0; renderPalette(); });
  pin.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); renderPalette(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); renderPalette(); }
    if (e.key === 'Enter') { e.preventDefault(); runSel(sel); }
  });
  plist.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) runSel(Number(li.dataset.i)); });
  plist.addEventListener('pointermove', (e) => {
    const li = e.target.closest('[data-i]');
    if (li && Number(li.dataset.i) !== sel) { sel = Number(li.dataset.i); $$('[role=option]', plist).forEach((o) => o.setAttribute('aria-selected', o === li)); pin.setAttribute('aria-activedescendant', li.id); }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (pal.open) pal.close(); else openPalette();
    }
  });

  // Deep link on load
  if (location.hash && location.hash.length > 1) {
    const h = location.hash.slice(1);
    const sec = document.getElementById(h)?.closest('section');
    if (sec && sec.id !== 'home') requestAnimationFrame(() => openApp(sec.id, h !== sec.id ? h : undefined));
  }
})();
