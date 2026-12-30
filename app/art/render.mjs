// render.mjs — transforma os SVGs em PNG: node art/render.mjs (precisa do Playwright)
import { readFileSync, mkdirSync } from 'node:fs';
const { default: pw } = await import(process.env.PLAYWRIGHT || 'playwright');
const D = new URL('.', import.meta.url).pathname, RES = `${D}../android/app/src/main/res`, b = await pw.chromium.launch();
/** @param {string} svg @param {number} size @param {string} file @param {string} [extra] */
async function png(svg, size, file, extra = '') { const p = await b.newPage({ viewport: { width: size, height: size } }); await p.setContent(`<style>body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px;${extra}}</style>${readFileSync(D + svg, 'utf8')}`); await p.screenshot({ path: file, omitBackground: true }); await p.close(); }
mkdirSync(`${D}../store`, { recursive: true }); await png('icon.svg', 512, `${D}../store/icone-512.png`);
for (const [n, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  mkdirSync(`${RES}/mipmap-${n}`, { recursive: true });
  await png('icon.svg', 48 * k, `${RES}/mipmap-${n}/ic_launcher.png`, 'border-radius:22%'); await png('icon.svg', 48 * k, `${RES}/mipmap-${n}/ic_launcher_round.png`, 'border-radius:50%');
  await png('front.svg', 108 * k, `${RES}/mipmap-${n}/ic_launcher_foreground.png`); await png('back.svg', 108 * k, `${RES}/mipmap-${n}/ic_launcher_background.png`);
}
await b.close();
