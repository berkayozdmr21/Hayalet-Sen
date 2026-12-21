// 200 seviyenin tamamını doğrular.  Çalıştır: node tests/verify.js
// Her seviye için: çözüm var, par doğru, hayaletsiz/eksik hayaletle geçilemiyor,
// çözüm gerçek motorda hamle sınırı içinde kazanılıyor, harita ekrana sığıyor.
const HS = require('../www/sim.js');
const DATA = require('../www/levels.js');

let failed = 0;
const problems = [];
const fail = (n, msg) => { failed++; problems.push(`Seviye ${n}: ${msg}`); };

if (DATA.levels.length !== 200) fail(0, 'seviye sayısı 200 değil: ' + DATA.levels.length);
const seen = new Set();
let prevWorld = 0;
const worldPar = {};

DATA.levels.forEach((def, i) => {
  const n = i + 1;
  let L;
  try { L = HS.parseLevel(def); } catch (e) { fail(n, 'harita okunamadı: ' + e.message); return; }

  if (seen.has(def.map.join('\n'))) fail(n, 'aynı harita iki kez var');
  seen.add(def.map.join('\n'));
  if (def.world !== Math.ceil(n / 20)) fail(n, 'dünya numarası yanlış');
  if (def.world < prevWorld) fail(n, 'dünya sırası bozuk');
  prevWorld = def.world;

  // Ekrana sığma: görünen karelerin sınır kutusu
  let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (!L.wall[y][x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 - x0 + 1 > 7) fail(n, `çok geniş: ${x1 - x0 + 1}`);
  if (y1 - y0 + 1 > (n % 20 === 0 ? 9 : 11)) fail(n, `çok yüksek: ${y1 - y0 + 1}`);
  if (def.maxGhosts > 6) fail(n, 'altıdan fazla hayalet');
  if (!!def.boss !== (n % 20 === 0)) fail(n, 'boss yalnızca her bölümün 20. seviyesi olmalı');

  // Plan çözülüyor mu, par doğru mu?
  const sol = HS.solvePlan(L, def.plan, 100);
  if (!sol.ok) { fail(n, 'plan çözülemedi'); return; }
  if (sol.total !== def.par) fail(n, `par ${def.par} ama plan ${sol.total} hamle`);
  if (def.plan.length - 1 !== def.maxGhosts) fail(n, `maxGhosts=${def.maxGhosts} ama plan ${def.plan.length - 1} hayalet`);

  // Gerçek motorda oyna, sınır içinde kazanılıyor mu?
  const recs = [];
  let won = false;
  let total = 0;
  sol.rounds.forEach((moves, r) => {
    total += moves.length;
    const s = HS.replay(L, recs, moves);
    if (r === sol.rounds.length - 1) won = s.won; else recs.push(moves);
  });
  if (!won) fail(n, 'çözüm motorda kazanılamadı');
  if (total > L.limit) fail(n, `çözüm sınırı aşıyor: ${total} > ${L.limit}`);
  if (HS.starsFor(def.par, total) !== 3) fail(n, 'par ile 3 yıldız alınamıyor');

  // En az bu kadar hayalet gerekiyor mu?
  const fewer = HS.solveMin(L, { maxG: def.maxGhosts - 1, maxT: 100 });
  if (fewer) fail(n, `daha az hayaletle (${fewer.ghosts}) çözülüyor`);

  // Boss: bot çözümü geçerli mi, par'dan 2-3 fazla mı, sınır botun bir eksiği mi?
  if (def.boss) {
    const rounds = def.bot.map((r) => r.split(''));
    const brecs = [];
    let bwon = false, btotal = 0;
    rounds.forEach((moves, r) => {
      btotal += moves.length;
      let s;
      try { s = HS.replay(L, brecs, moves); } catch (e) { fail(n, 'bot hamlesi geçersiz'); return; }
      if (r === rounds.length - 1) bwon = s.won; else brecs.push(moves);
    });
    if (!bwon) fail(n, 'bot çıkışa ulaşamıyor');
    if (btotal !== def.botMoves) fail(n, `botMoves=${def.botMoves} ama bot ${btotal} hamle yapıyor`);
    if (def.botMoves - def.par < 2 || def.botMoves - def.par > 3) fail(n, `bot par+${def.botMoves - def.par} (2-3 olmalı)`);
    if (def.limit !== def.botMoves - 1) fail(n, 'boss sınırı botun bir eksiği olmalı');
    if (rounds.length - 1 !== def.maxGhosts) fail(n, 'bot hayalet sayısı farklı');
  }

  (worldPar[def.world] = worldPar[def.world] || []).push(def.par);
});

console.log('Bölüm  Ortalama par   En düşük-en yüksek');
Object.keys(worldPar).forEach((w) => {
  const a = worldPar[w];
  console.log(String(w).padStart(5), String(Math.round(a.reduce((x, y) => x + y, 0) / a.length)).padStart(13), `${Math.min(...a)}-${Math.max(...a)}`.padStart(16));
});
if (failed) { console.log('\n' + problems.join('\n')); console.log(`\n${failed} HATA`); process.exit(1); }
console.log('\nTüm seviyeler geçti ✔  (' + DATA.levels.length + ' seviye, ' + DATA.levels.filter((l) => l.boss).length + ' boss)');
