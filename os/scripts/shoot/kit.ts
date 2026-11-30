// What scripts/shoot.ts needs to know about one product's demo: where it
// runs, who signs in, which pages to visit and how to find records to open.

export interface ShootProduct {
  id: string;
  /** The demo's dev server port (npm run dev:<id>). */
  port: number;
  /** The role the one-click demo sign-in uses unless --role= says otherwise. */
  role: string;
  /** [name, path]; {key} in a path is filled from what `find` returns. */
  pages: [string, string][];
  /** A script run inside the signed-in page that resolves to { key: value } for the paths. */
  find?: string;
  /** What set-up's "Import" link opens on a new local install of this product. */
  importEntity: string;
}

/**
 * The client website's pages (src/site/): its home, a second screen, the
 * home in black and white and in another brand colour (amber, a light one),
 * a customer's own page ({meToken} from ME_TOKEN in the finder), and
 * Settings → Website in the back office. ?clean hides the demo controls and
 * keeps the board still. Shoot them with
 * --only=site-home,site-<second>,site-mono,site-brand,site-me,site-settings
 * (add --phone).
 */
export const sitePages = (second: string): [string, string][] => [
  ["site-home", "/site?clean"],
  [`site-${second}`, `/site/${second}?clean`],
  ["site-mono", "/site?theme=mono&clean"],
  ["site-brand", "/site?brand=f59e0b&clean"],
  ["site-me", "/p/me/{meToken}?clean"],
  // The back office's Settings → Website, where the owner edits it.
  ["site-settings", "/settings/website"],
];

/**
 * For a finder: defines `meToken(phone)`, the token of a link to that
 * customer's own page. It reuses the link already sent to their WhatsApp
 * chat (links are rate limited: a few an hour, three a day for a number),
 * else asks for one (POST /api/public/me/link; demos return the link).
 */
export const ME_TOKEN = `const meToken = async (phone) => {
      const digits = String(phone).replace(/\\D/g, '').slice(-10);
      const tokenIn = (text) => (String(text || '').match(/\\/p\\/me\\/([a-z0-9_]+_x[0-9a-z]+\\.[0-9a-f]{24})/i) || [])[1];
      const convs = await fetch('/api/conversations?q=' + digits).then(r => r.ok ? r.json() : null);
      const conv = convs?.items?.find(c => String(c.phone).endsWith(digits));
      if (conv) {
        const chat = await fetch('/api/conversations/' + conv.id).then(r => r.ok ? r.json() : null);
        const sent = [...(chat?.messages ?? [])].reverse().find(m => m.meta?.link === 'me' && tokenIn(m.body));
        if (sent) return tokenIn(sent.body);
      }
      const r = await fetch('/api/public/me/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone }) }).then(r => r.ok ? r.json() : null);
      return tokenIn(r?.link) ?? 'none';
    };`;

/** Pages every product has, for products still being built. */
export const BASIC_PAGES: [string, string][] = [
  ["today", "/"],
  ["queue", "/queue"],
  ["inbox", "/messages"],
  ["billing", "/billing"],
  ["settings", "/settings"],
];
