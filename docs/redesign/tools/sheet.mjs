// Contact sheet of screenshots, for reviewing many screens at once.
// Usage: node docs/redesign/tools/sheet.mjs <out-name> <shot.jpg> [<shot.jpg> ...]
// Paths are relative to docs/redesign/shots. Output: docs/redesign/shots/<out-name>.png
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const [name, ...files] = process.argv.slice(2);
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shots');
const cols = 3;
const TW = 620;
const TH = Math.round(TW * 900 / 1440);
const cells = files.map((f) => `<figure><img src="file://${path.join(dir, f)}"><figcaption>${f}</figcaption></figure>`).join('');
const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:8px;background:#1c1c1c;color:#bbb;font:13px -apple-system,sans-serif}
main{display:grid;grid-template-columns:repeat(${cols},${TW}px);gap:10px}
figure{margin:0} img{width:${TW}px;height:${TH}px;object-fit:cover;object-position:top;display:block;border:1px solid #444}
figcaption{padding:2px 0 4px}</style><main>${cells}</main>`;
const htmlFile = path.join(dir, `${name}.html`);
writeFileSync(htmlFile, html);
const rows = Math.ceil(files.length / cols);
execFileSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--hide-scrollbars',
  '--allow-file-access-from-files', `--screenshot=${path.join(dir, `${name}.png`)}`,
  `--window-size=${cols * TW + 40},${rows * (TH + 24) + 20}`, `file://${htmlFile}`], { stdio: 'ignore' });
console.log(path.join(dir, `${name}.png`));
