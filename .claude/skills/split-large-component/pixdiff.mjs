// Exact pixel diff of two directories of same-named PNGs, using Chromium (no image
// library needed). Usage: node pixdiff.mjs <before-dir> <after-dir>
// Clear <after-dir> before taking the "after" shots, or an old shot of a page the
// new run failed on gets compared instead. Exits 1 on any difference or missing file.

import { chromium } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';

const [before, after] = process.argv.slice(2);
if (!before || !after) {
    console.error('usage: node pixdiff.mjs <before-dir> <after-dir>');
    process.exit(2);
}
const pngs = (dir) => new Set(readdirSync(dir).filter((f) => f.endsWith('.png')));
const beforeSet = pngs(before);
const afterSet = pngs(after);
let failed = false;

for (const name of beforeSet) if (!afterSet.has(name)) { console.log(name.padEnd(48), 'MISSING after'); failed = true; }
for (const name of afterSet) if (!beforeSet.has(name)) { console.log(name.padEnd(48), 'MISSING before'); failed = true; }

const browser = await chromium.launch();
const page = await browser.newPage();
for (const name of [...beforeSet].filter((n) => afterSet.has(n)).sort()) {
    const a = readFileSync(`${before}/${name}`).toString('base64');
    const b = readFileSync(`${after}/${name}`).toString('base64');
    const result = await page.evaluate(async ([a, b]) => {
        const load = (s) =>
            new Promise((ok, fail) => {
                const img = new Image();
                img.onload = () => ok(img);
                img.onerror = () => fail(new Error('unreadable image'));
                img.src = 'data:image/png;base64,' + s;
            });
        let ia, ib;
        try {
            [ia, ib] = await Promise.all([load(a), load(b)]);
        } catch (e) {
            return String(e.message);
        }
        if (ia.width !== ib.width || ia.height !== ib.height) {
            return `size ${ia.width}x${ia.height} vs ${ib.width}x${ib.height}`;
        }
        const pixels = (img) => {
            const c = new OffscreenCanvas(img.width, img.height);
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0);
            return ctx.getImageData(0, 0, img.width, img.height).data;
        };
        const da = pixels(ia);
        const db = pixels(ib);
        let diff = 0;
        let minY = Infinity;
        let maxY = -1;
        for (let i = 0; i < da.length; i += 4) {
            if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) {
                diff++;
                const y = Math.floor(i / 4 / ia.width);
                minY = Math.min(minY, y);
                maxY = Math.max(maxY, y);
            }
        }
        return diff ? `${diff} px differ, rows ${minY}-${maxY} of ${ia.height}` : 'identical';
    }, [a, b]);
    if (result !== 'identical') failed = true;
    console.log(name.padEnd(48), result);
}
await browser.close();
process.exit(failed ? 1 : 0);
