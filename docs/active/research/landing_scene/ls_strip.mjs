// The strip's twelve frames (2 s apart) laid out four across in one picture, each at a quarter size.
//     node ls_strip.mjs <this folder>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome } from '../../../../bench/browser/cdp.mjs';

const dir = path.resolve(process.argv[2] || '.');
const frames = Array.from({ length: 12 }, (_, i) => readFileSync(path.join(dir, `strip_${String(i).padStart(2, '0')}.png`)).toString('base64'));
const chrome = await launchChrome({ width: 800, height: 600 });
try {
    const page = await chrome.newPage();
    const png = await page.evaluate(`(async () => {
        const frames = ${JSON.stringify(frames)};
        const w = 480, h = 270, cols = 4, gap = 6;
        const c = document.createElement('canvas');
        c.width = cols * w + (cols - 1) * gap;
        c.height = 3 * h + 2 * gap;
        const g = c.getContext('2d');
        g.fillStyle = '#111';
        g.fillRect(0, 0, c.width, c.height);
        for (let i = 0; i < frames.length; i++) {
            const img = new Image();
            img.src = 'data:image/png;base64,' + frames[i];
            await img.decode();
            const x = (i % cols) * (w + gap), y = Math.floor(i / cols) * (h + gap);
            g.drawImage(img, x, y, w, h);
            g.fillStyle = 'rgba(0,0,0,0.6)';
            g.fillRect(x, y, 54, 22);
            g.fillStyle = '#fff';
            g.font = '14px monospace';
            g.fillText((i * 2) + ' s', x + 6, y + 16);
        }
        return c.toDataURL('image/png').split(',')[1];
    })()`);
    writeFileSync(path.join(dir, 'strip_24s.png'), Buffer.from(png, 'base64'));
} finally {
    await chrome.close();
}
