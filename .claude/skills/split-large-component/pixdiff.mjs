// Exact pixel diff of two directories of same-named PNGs, using Chromium (no image
// library needed). Usage: node pixdiff.mjs <before-dir> <after-dir>

import { chromium } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
const [base, after] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage();
for (const name of readdirSync(base)) {
  const a = readFileSync(`${base}/${name}`).toString('base64');
  const b = readFileSync(`${after}/${name}`).toString('base64');
  const r = await page.evaluate(async ([a, b]) => {
    const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/png;base64,' + s; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return `size ${ia.width}x${ia.height} vs ${ib.width}x${ib.height}`;
    const px = (img) => { const c = new OffscreenCanvas(img.width, img.height); const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
    const da = px(ia), db = px(ib); let diff = 0, minY = 1e9, maxY = -1;
    for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i+1] !== db[i+1] || da[i+2] !== db[i+2]) { diff++; const y = Math.floor(i / 4 / ia.width); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    return diff ? `${diff} px differ, rows ${minY}-${maxY} of ${ia.height}` : 'identical';
  }, [a, b]);
  console.log(name.padEnd(48), r);
}
await browser.close();
