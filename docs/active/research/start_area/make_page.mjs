// Start area (brief 1230 A1): writes pick.html, the owner's pick page, from candidates.json.
//
//     node docs/active/research/start_area/make_page.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { candidates } = JSON.parse(readFileSync(path.join(here, 'candidates.json'), 'utf8'));
const SIDE = { W: 'west', E: 'east', N: 'north', S: 'south' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pct = (v) => `${String(v).replace(/\.0$/, '')} %`;

const bar = (s) => {
    const parts = [['Meadow', s.meadow, '#8fbf4a'], ['Forest', s.forest, '#3f7a3a'], ['Water', s.water, '#3f86a8'], ['Stone', s.stone, '#9c968c']];
    return `<div class="bar">${parts.map(([, v, c]) => `<span style="width:${v}%;background:${c}"></span>`).join('')}</div>
      <ul class="shares">${parts.map(([name, v, c]) => `<li><i style="background:${c}"></i>${name} ${pct(v)}</li>`).join('')}</ul>`;
};

const card = (c) => `
  <section class="card${c.recommended ? ' best' : ''}">
    <h2><span class="letter">${c.letter}</span>${c.recommended ? '<span class="tag">Recommended</span>' : ''}</h2>
    ${c.recommended ? `<p class="why">Why first: ${esc(c.why)}</p>` : ''}
    <p class="desc">${esc(c.description)}</p>
    <img src="candidate_${c.letter}.png" width="1920" height="1040" alt="Candidate ${c.letter}">
    ${bar(c.shares)}
    <details><summary>The same ground without the Forest edge (what the game draws from these settings today)</summary>
      <img class="today" src="today_${c.letter}.png" width="1920" height="1040" alt="Candidate ${c.letter} without the Forest edge">
    </details>
    <p class="seed">Remake: ${c.ground.recipe} shapes, seed ${c.ground.seed}, drawn with seed ${c.drawSeed};
      Forest edge on the ${SIDE[c.forest.side]}, ${c.forest.depth} deep, wandering ${c.forest.wander}, seed ${c.forest.salt}. Mat ${c.mat.w} × ${c.mat.h}.</p>
  </section>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Pick the start place</title>
<style>
  body { margin: 0; background: #1d2027; color: #e8e4da; font: 16px/1.5 system-ui, sans-serif; }
  main { max-width: 1960px; margin: 0 auto; padding: 24px 20px 60px; }
  h1 { font-size: 28px; margin: 0 0 6px; }
  .intro { max-width: 900px; color: #c9c4b8; }
  .intro li { margin: 4px 0; }
  .card { margin: 36px 0; padding: 18px; background: #262a33; border-radius: 10px; }
  .card.best { outline: 3px solid #d8b24a; }
  h2 { margin: 0 0 6px; display: flex; align-items: center; gap: 12px; }
  .letter { font-size: 40px; font-weight: 800; }
  .tag { background: #d8b24a; color: #1d2027; font-size: 14px; font-weight: 700; padding: 2px 10px; border-radius: 99px; }
  .why { margin: 0 0 6px; color: #f0d98c; }
  .desc { font-size: 20px; margin: 0 0 12px; }
  img { display: block; width: 100%; height: auto; image-rendering: pixelated; border-radius: 6px; }
  .bar { display: flex; height: 14px; margin: 12px 0 6px; border-radius: 4px; overflow: hidden; }
  .shares { display: flex; gap: 22px; list-style: none; padding: 0; margin: 0; font-size: 17px; }
  .shares i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
  details { margin-top: 12px; color: #c9c4b8; }
  details img { margin-top: 8px; width: 50%; }
  .seed { font-size: 12px; color: #8d8879; margin: 10px 0 0; }
</style>
</head>
<body>
<main>
  <h1>Pick the start place</h1>
  <div class="intro">
    <p>Six grounds for the place every new game opens on: mostly meadow, a Forest edge on one side, water, and a Stone patch. No Tokens yet: once you pick one, you place the Tokens on it yourself.</p>
    <ul>
      <li>Each picture is the whole mat at its real size, drawn by the game's own ground painter.</li>
      <li>Every candidate keeps at least a tenth of the mat as Water and a tenth as Stone (and far more as grass), so it meets the 10 % floor every place meets.</li>
      <li>One thing to know: today the game can draw only one kind of grass in a place, so the darker forest floor along one side is a sketch made by a small extra step. Building that step into the game is part of the next phase. Under each picture you can open the same ground without it.</li>
      <li>The recommended one is first. Tell the planning agent or the director the letter you like, or what to change.</li>
    </ul>
  </div>
${candidates.map(card).join('\n')}
</main>
</body>
</html>
`;
writeFileSync(path.join(here, 'pick.html'), html);
console.log(`pick.html: ${candidates.length} candidates`);
