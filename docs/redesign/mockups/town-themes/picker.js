/* Look picker: a review tool, not part of the final site. Loaded after app.js.
   Lists every registered theme; choosing one applies it at once, sets ?theme=<id>
   and remembers it for the visit. */
(() => {
  'use strict';
  const TT = window.TownThemes, app = window.TownApp;
  if (!TT || !app) return;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = document.createElement('div');
  root.className = 'lookpick';
  root.innerHTML = `
    <button type="button" class="lookpick-btn" id="lookpickBtn" aria-expanded="false" aria-controls="lookpickPanel">Look: <strong id="lookpickName"></strong></button>
    <div class="lookpick-panel" id="lookpickPanel" role="dialog" aria-labelledby="lookpickTitle" aria-describedby="lookpickNote" hidden>
      <div class="lookpick-head"><h2 id="lookpickTitle">Pick a look</h2><button type="button" class="lookpick-close" id="lookpickClose">Close</button></div>
      <p class="lookpick-note" id="lookpickNote">Review tool. Only the look changes; the content stays the same.</p>
      <fieldset class="lookpick-list" role="radiogroup" aria-labelledby="lookpickTitle">
        ${TT.list().map((t) => `<label class="lookpick-opt"><input type="radio" name="lookpick" value="${esc(t.id)}"><span class="lookpick-name">${esc(t.name)}</span><span class="lookpick-line">${esc(t.line || '')}</span><span class="lookpick-cur" aria-hidden="true">Current</span></label>`).join('')}
      </fieldset>
    </div>`;
  document.body.appendChild(root);
  const btn = root.querySelector('#lookpickBtn'), panel = root.querySelector('#lookpickPanel');
  const radios = [...root.querySelectorAll('input[name="lookpick"]')];

  function sync(id) {
    const t = TT.get(id);
    root.querySelector('#lookpickName').textContent = t ? t.name : id;
    radios.forEach((r) => { r.checked = r.value === id; });
  }
  function open() {
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    (radios.find((r) => r.checked) || radios[0]).focus();
  }
  function close(focusBtn = true) {
    if (panel.hidden) return;
    panel.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (focusBtn) btn.focus();
  }
  btn.addEventListener('click', () => (panel.hidden ? open() : close()));
  root.querySelector('#lookpickClose').addEventListener('click', () => close());
  radios.forEach((r) => r.addEventListener('change', () => {
    if (!r.checked) return;
    app.setTheme(r.value);
    TT.remember(r.value);
  }));
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target)) close(false); });
  document.addEventListener('townthemechange', (e) => sync(e.detail.id));

  // Start: reflect the active theme and keep the URL and the visit in step with it
  sync(app.theme);
  TT.remember(app.theme);
})();
