/* Theme registry for the town page. Loaded in <head>, before any theme file and app.js.
   A theme: { id, name, line, palette, art, fonts, mount }. See THEMES.md. */
(() => {
  'use strict';
  const KEY = 'town-theme';
  const themes = new Map();
  const order = [];
  const TownThemes = {
    register(theme) {
      if (!theme || !/^[a-z][a-z0-9-]*$/.test(theme.id || '')) throw new Error('TownThemes.register: theme needs an id like "night"');
      if (!themes.has(theme.id)) order.push(theme.id);
      themes.set(theme.id, { palette: {}, art: {}, fonts: [], ...theme });
      return theme;
    },
    list() { return order.map((id) => themes.get(id)); },
    get(id) { return themes.get(id); },
    has(id) { return themes.has(id); },
    // ?theme=<id> wins, then the one chosen earlier in this visit, then "today"
    initialId() {
      const q = new URLSearchParams(location.search).get('theme');
      if (q) return q;
      try { return sessionStorage.getItem(KEY) || 'today'; } catch { return 'today'; }
    },
    // Remember for the visit and reflect in the URL (no reload, no history entry)
    remember(id) {
      try { sessionStorage.setItem(KEY, id); } catch { /* private mode */ }
      const u = new URL(location.href);
      u.searchParams.set('theme', id);
      history.replaceState(history.state, '', u);
    },
  };
  window.TownThemes = TownThemes;
  // Set early so the theme's CSS applies before the first paint
  document.documentElement.dataset.theme = TownThemes.initialId();
})();
