/*
 * Hayalet Sen — seviye üretici.   Çalıştır: node tools/gen_levels.js
 * 100 seviyeyi (elle yapılmış 5 + üretilmiş 95) üretir, her birini çözücüyle doğrular
 * ve www/levels.js dosyasına yazar. Aynı tohumla her zaman aynı seviyeler çıkar.
 */
const fs = require('fs');
const path = require('path');
const HS = require('../www/sim.js');

// ---------------------------------------------------------------- rastgele
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeRng(seed) {
  const r = mulberry32(seed);
  return {
    f: r,
    int: (a, b) => a + Math.floor(r() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    chance: (p) => r() < p,
    shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  };
}

// ---------------------------------------------------------------- bölümler (her biri 20 seviye, sonuncusu boss)
const WORLDS = [
  { name: 'Kapılar I', kind: 'doors', desc: 'Plaka, kapı ve ilk hayaletlerin.' },
  { name: 'Işınlanma I', kind: 'portals', desc: 'Duvarlar kapalı, halkalar açık.' },
  { name: 'Ağlar I', kind: 'nets', desc: 'Kapılar ve halkalar iç içe.' },
  { name: 'Kapılar II', kind: 'doors', desc: 'Saklı odalar, zincirleme kapılar.' },
  { name: 'Işınlanma II', kind: 'portals', desc: 'Birden fazla halka çifti.' },
  { name: 'Ağlar II', kind: 'nets', desc: 'Her yol bir başkasına bağlı.' },
  { name: 'Kapılar III', kind: 'doors', desc: 'Beş hayalet, tek hata payı yok.' },
  { name: 'Işınlanma III', kind: 'portals', desc: 'Halkalar labirenti.' },
  { name: 'Ağlar III', kind: 'nets', desc: 'Ağın tam kalbi.' },
  { name: 'Büyük Final', kind: 'final', desc: 'Her şey bir arada.' },
];

// ---------------------------------------------------------------- elle yapılmış seviyeler
const HAND = {
  1: {
    hint: 'Plakaya yürü, sonra Hayalet Bırak\'a bas. Hayaletin plakada kalıp kapıyı senin için açık tutar.',
    map: ['#######', '#..E..#', '###A###', '#.....#', '#S.a..#', '#######'],
  },
  2: {
    hint: 'Plaka kapıya bitişikse tek başına geçebilirsin. İkinci kapı için hayalet ileride beklemeli. Bekle düğmesi işine yarar.',
    map: ['#######', '#..E..#', '###B###', '#....b#', '###A###', '#..a..#', '#S....#', '#######'],
  },
  8: {
    hint: 'Hayaletler sırayla çalışır: biri alttaki plakada kalır, öteki onun açtığı kapıdan geçip üsttekine gider.',
    map: ['#######', '#..E..#', '###B###', '#b....#', '###A###', '#.....#', '#S..a.#', '#######'],
  },
  12: {
    hint: 'Aynı renkli kapılar aynı plakayla açılır. Küçük oda da bir kapının arkasında.',
    map: ['#######', '#..E..#', '###B###', '#bA...#', '###A###', '#.....#', '#S...a#', '#######'],
  },
  17: {
    hint: 'Üç kapı, üç hayalet. Her biri bir öncekinin açtığı yoldan geçer.',
    map: ['#######', '#..E..#', '###C###', '#c....#', '###B###', '#bA...#', '###A###', '#.....#', '#S..a.#', '#######'],
  },
};

const HINTS = {
  20: 'BOSS: Rakip bot aynı seviyeyi oynuyor. Sen her hamle yaptıkça o da yapar. Onu geçmek için daha az hamle kullan.',
  21: 'Halkalar ışınlar: birine gir, eşinden çık. Hayaletler de ışınlanır. Duvarlar kapalıyken bile yol var.',
  41: 'Ağlar: kapılar ve halkalar iç içe. Önce hangi hayaletin nereye gideceğini planla.',
};

// ---------------------------------------------------------------- zorluk eğrisi
// Her bölümün a (ilk seviye) ve b (19. seviye) değerleri arasında ara değer alınır; 20. seviye (boss) ayrı tanımlıdır.
// d: kapı zinciri, s: yan kapı (ek hayalet), c: mevcut harfe bağlı saklı oda, p: ışınlanma çifti.
const T = (d, s, c, p, cols, wMax, hMax, obst) => ({ d, s, c, p, cols, wMax, hMax, obst });
const TIERS = [
  /* 1 Kapılar I   */ { a: T(1, 0, 0, 0, 1, 5, 1, 0.08), b: T(3, 0, 0, 0, 1, 6, 2, 0.18), boss: T(3, 0, 1, 0, 1, 6, 2, 0.16) },
  /* 2 Işınlanma I */ { a: T(1, 0, 0, 1, 1, 5, 2, 0.15), b: T(2, 0, 1, 2, 1, 6, 2, 0.18), boss: T(2, 1, 1, 2, 1, 6, 2, 0.15) },
  /* 3 Ağlar I     */ { a: T(2, 0, 1, 1, 1, 5, 2, 0.15), b: T(3, 1, 1, 1, 2, 6, 2, 0.12), boss: T(3, 1, 1, 2, 2, 6, 2, 0.12) },
  /* 4 Kapılar II  */ { a: T(3, 0, 1, 0, 1, 6, 2, 0.18), b: T(4, 1, 1, 0, 2, 6, 2, 0.14), boss: T(4, 1, 2, 0, 2, 6, 2, 0.12) },
  /* 5 Işınlanma II*/ { a: T(2, 0, 1, 2, 1, 5, 2, 0.15), b: T(3, 1, 1, 3, 2, 6, 2, 0.12), boss: T(3, 1, 1, 3, 2, 6, 2, 0.12) },
  /* 6 Ağlar II    */ { a: T(3, 1, 1, 2, 2, 6, 2, 0.12), b: T(4, 1, 2, 2, 2, 6, 2, 0.12), boss: T(4, 1, 2, 3, 2, 6, 2, 0.1) },
  /* 7 Kapılar III */ { a: T(4, 1, 1, 0, 2, 6, 2, 0.12), b: T(5, 1, 2, 0, 2, 6, 2, 0.1), boss: T(5, 1, 2, 0, 2, 6, 2, 0.1) },
  /* 8 Işınlanma III*/{ a: T(3, 1, 1, 3, 2, 6, 2, 0.12), b: T(4, 1, 2, 3, 2, 6, 2, 0.1), boss: T(4, 1, 2, 3, 2, 6, 2, 0.1) },
  /* 9 Ağlar III   */ { a: T(4, 1, 1, 2, 2, 6, 2, 0.1), b: T(5, 1, 2, 2, 2, 6, 2, 0.1), boss: T(5, 1, 2, 2, 2, 6, 2, 0.08) },
  /*10 Büyük Final */ { a: T(5, 1, 1, 2, 2, 6, 2, 0.1), b: T(5, 1, 2, 2, 2, 6, 2, 0.08), boss: T(4, 2, 1, 2, 2, 6, 2, 0.08) },
];
const lerp = (a, b, t) => a + (b - a) * t;

function specFor(n) {
  const ch = Math.floor((n - 1) / 20), k = (n - 1) % 20, boss = k === 19;
  const tier = TIERS[ch];
  const f = k / 18;
  const get = (key) => (boss ? tier.boss[key] : lerp(tier.a[key], tier.b[key], f));
  const s = {
    doors: Math.round(get('d')), gates: Math.round(get('s')), pockets: Math.round(get('c')), portals: Math.round(get('p')),
    cols: boss ? tier.boss.cols : (f < 0.5 ? tier.a.cols : tier.b.cols),
    wMax: Math.round(get('wMax')), hMax: Math.round(get('hMax')), obst: get('obst'),
    boss, chapter: ch, rowCap: boss ? 9 : 11,
  };
  s.wMin = Math.max(4, s.wMax - 1);
  s.back = 0.25 + 0.05 * ch + (boss ? 0.1 : 0); // plakanın daha önceki bir odaya konma olasılığı
  s.far = Math.min(0.97, 0.45 + 0.055 * ch + (boss ? 0.15 : 0)); // plakanın kapıdan uzağa konma olasılığı
  if (s.doors + s.gates > 6) s.gates = 6 - s.doors;
  return s;
}

// ---------------------------------------------------------------- yardımcılar
const K = (x, y) => x + ',' + y;
const N4 = [[0, -1], [0, 1], [-1, 0], [1, 0]];

function connected(G) {
  const h = G.length, w = G[0].length;
  const portal = {};
  let first = null, total = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = G[y][x];
    if (c === '#') continue;
    total++;
    if (!first) first = [x, y];
    if (c >= '1' && c <= '4') (portal[c] = portal[c] || []).push([x, y]);
  }
  const seen = new Set([K(first[0], first[1])]);
  const q = [first];
  while (q.length) {
    const [x, y] = q.pop();
    const nb = N4.map((d) => [x + d[0], y + d[1]]);
    const c = G[y][x];
    if (c >= '1' && c <= '4') for (const p of portal[c]) nb.push(p);
    for (const [nx, ny] of nb) {
      if (ny < 0 || nx < 0 || ny >= h || nx >= w || G[ny][nx] === '#') continue;
      const kk = K(nx, ny);
      if (!seen.has(kk)) { seen.add(kk); q.push([nx, ny]); }
    }
  }
  return seen.size === total;
}

// ---------------------------------------------------------------- tek aday üret
function buildCandidate(spec, rng) {
  const nConn = spec.doors + spec.portals;
  const nRooms = nConn + 1;
  const types = rng.shuffle([].concat(Array(spec.doors).fill('door'), Array(spec.portals).fill('portal')));

  // ---- yuva ızgarası
  const C = spec.cols;
  const R = C === 1 ? nRooms : Math.ceil(nRooms / 2);
  const sw = C === 1 ? rng.int(spec.wMin, spec.wMax) : 3;
  let rh = [];
  for (let r = 0; r < R; r++) rh.push(C === 2 ? (rng.chance(0.65) ? spec.hMax : 1) : rng.int(1, spec.hMax));
  const cap = spec.rowCap || 11;
  while (rh.reduce((a, b) => a + b, 0) + R - 1 > cap) {
    const i = rh.findIndex((v) => v > 1);
    if (i < 0) return null;
    rh[i]--;
  }
  const slots = [];
  let yy = 1;
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) slots.push({ c, r, x0: 1 + c * (sw + 1), y0: yy, w: sw, h: rh[r] });
    yy += rh[r] + 1;
  }
  const gridW = C * (sw + 1) + 1;
  const gridH = yy + 1;
  const G = [];
  for (let y = 0; y < gridH; y++) G.push(Array(gridW).fill('#'));

  // ---- odaları yuvalara sırala (kapı bağlantısı = komşu yuva, halka = herhangi bir yuva)
  const adj = (a, b) => (a.c === b.c && Math.abs(a.r - b.r) === 1) || (a.r === b.r && Math.abs(a.c - b.c) === 1);
  const used = new Set();
  const seq = [];
  let cur = rng.int(0, slots.length - 1);
  seq.push(cur); used.add(cur);
  for (const t of types) {
    const cand = [];
    for (let i = 0; i < slots.length; i++) {
      if (used.has(i)) continue;
      if (t === 'door' && !adj(slots[cur], slots[i])) continue;
      cand.push(i);
    }
    if (!cand.length) return null;
    cur = rng.pick(cand);
    seq.push(cur); used.add(cur);
  }
  const rooms = seq.map((si, idx) => {
    const s = slots[si];
    let w = s.w, x0 = s.x0;
    if (C === 1) { w = rng.int(Math.max(3, s.w - 2), s.w); x0 = s.x0 + rng.int(0, s.w - w); }
    for (let y = s.y0; y < s.y0 + s.h; y++) for (let x = x0; x < x0 + w; x++) G[y][x] = '.';
    return { idx, slot: s, x0, y0: s.y0, w, h: s.h };
  });
  const inRoom = (r, x, y) => x >= r.x0 && x < r.x0 + r.w && y >= r.y0 && y < r.y0 + r.h;

  // ---- harf havuzu
  const pool = rng.shuffle(HS.LETTERS.split(''));
  const doorLetters = pool.slice(0, spec.doors);
  const gateLetters = pool.slice(spec.doors, spec.doors + spec.gates);

  const reserved = new Set();
  const doorTiles = [];
  const portalConn = [];
  const doorConn = []; // {k, conn, letter, tile}
  let portalDigit = 0;

  // ---- bağlantılar
  let dk = 0;
  for (let i = 0; i < nConn; i++) {
    const a = rooms[i], b = rooms[i + 1];
    if (types[i] === 'door') {
      let tile = null;
      if (a.slot.c === b.slot.c) {
        const upper = a.slot.r < b.slot.r ? a : b;
        const lo = Math.max(a.x0, b.x0), hi = Math.min(a.x0 + a.w - 1, b.x0 + b.w - 1);
        if (lo > hi) return null;
        tile = [rng.int(lo, hi), upper.slot.y0 + upper.slot.h];
      } else {
        const left = a.slot.c < b.slot.c ? a : b;
        const lo = Math.max(a.y0, b.y0), hi = Math.min(a.y0 + a.h - 1, b.y0 + b.h - 1);
        if (lo > hi) return null;
        tile = [left.slot.x0 + left.slot.w, rng.int(lo, hi)];
        // yatay kapının iki yanı da zemin olmalı
        if (G[tile[1]][tile[0] - 1] !== '.' || G[tile[1]][tile[0] + 1] !== '.') return null;
      }
      const letter = doorLetters[dk];
      G[tile[1]][tile[0]] = letter;
      doorTiles.push(tile);
      doorConn.push({ k: dk, conn: i, letter, tile });
      dk++;
    } else {
      portalDigit++;
      portalConn.push({ conn: i, digit: String(portalDigit) });
    }
  }
  for (const t of doorTiles) for (const d of N4) { const x = t[0] + d[0], y = t[1] + d[1]; if (G[y] && G[y][x] === '.') reserved.add(K(x, y)); }

  const freeCells = (room, opt) => {
    opt = opt || {};
    const out = [];
    for (let y = room.y0; y < room.y0 + room.h; y++) for (let x = room.x0; x < room.x0 + room.w; x++) {
      if (G[y][x] !== '.' || reserved.has(K(x, y))) continue;
      out.push([x, y]);
    }
    return out;
  };
  const take = (room, ch, pickFn) => {
    const cells = freeCells(room);
    if (!cells.length) return null;
    const c = pickFn ? pickFn(cells) : rng.pick(cells);
    G[c[1]][c[0]] = ch;
    reserved.add(K(c[0], c[1]));
    for (const d of N4) { const x = c[0] + d[0], y = c[1] + d[1]; if (G[y] && G[y][x] === '.') { /* komşuyu serbest bırak */ } }
    return c;
  };

  // ---- plaka odaları
  const plateRoom = doorConn.map((dc) => (rng.chance(spec.back) ? rng.int(0, dc.conn) : dc.conn));

  // ---- cepler (kapının ardına saklı plakalar)
  const pocketOf = {}; // k -> {p, q, gate}
  const pocketJobs = [];
  for (let i = 0; i < spec.gates; i++) pocketJobs.push({ type: 'gate', letter: gateLetters[i] });
  for (let i = 0; i < spec.pockets; i++) pocketJobs.push({ type: 'exist' });
  const usedPocketRooms = new Set();
  const sideLetterPlateRoom = {};
  for (const job of pocketJobs) {
    const ks = rng.shuffle(doorConn.map((d) => d.k)).filter((k) => !pocketOf[k] && !usedPocketRooms.has(plateRoom[k]) && (job.type === 'gate' || k > 0));
    let done = false;
    for (const k of ks) {
      const room = rooms[plateRoom[k]];
      if (room.w < 3) continue;
      // cep konumu: oda satırının sol veya sağ ucu
      const opts = [];
      for (let y = room.y0; y < room.y0 + room.h; y++) for (const side of [-1, 1]) {
        const px = side < 0 ? room.x0 : room.x0 + room.w - 1;
        const qx = px - side;
        const ox = px + side;
        if (G[y][px] !== '.' || G[y][qx] !== '.' || reserved.has(K(px, y)) || reserved.has(K(qx, y))) continue;
        if (G[y][ox] !== '#') continue;
        let ok = true;
        for (const dy of [-1, 1]) {
          const ny = y + dy;
          const c = G[ny] ? G[ny][px] : '#';
          if (c === '#') continue;
          if (inRoom(room, px, ny) && c === '.' && !reserved.has(K(px, ny))) continue;
          ok = false;
        }
        if (ok) opts.push({ y, px, qx });
      }
      if (!opts.length) continue;
      const o = rng.pick(opts);
      const gate = job.type === 'gate' ? job.letter : doorConn[rng.int(0, k - 1)].letter;
      for (const dy of [-1, 1]) if (G[o.y + dy] && G[o.y + dy][o.px] === '.') G[o.y + dy][o.px] = '#';
      G[o.y][o.qx] = gate;
      reserved.add(K(o.px, o.y)); reserved.add(K(o.qx, o.y));
      for (const d of N4) { const x = o.qx + d[0], y = o.y + d[1]; if (G[y] && G[y][x] === '.') reserved.add(K(x, y)); }
      pocketOf[k] = { p: [o.px, o.y], q: [o.qx, o.y], gate, type: job.type };
      usedPocketRooms.add(plateRoom[k]);
      if (job.type === 'gate') sideLetterPlateRoom[job.letter] = rng.int(0, plateRoom[k]);
      done = true;
      break;
    }
    if (!done) return null;
  }

  // ---- halkalar
  for (const pc of portalConn) {
    const a = take(rooms[pc.conn], pc.digit);
    const b = take(rooms[pc.conn + 1], pc.digit);
    if (!a || !b) return null;
  }
  // ---- başlangıç ve çıkış
  const sCell = take(rooms[0], 'S');
  const eCell = take(rooms[nRooms - 1], 'E');
  if (!sCell || !eCell) return null;

  // ---- plakalar
  const plateCells = {};
  for (const dc of doorConn) {
    const ch = dc.letter.toLowerCase();
    if (pocketOf[dc.k]) {
      const p = pocketOf[dc.k].p;
      G[p[1]][p[0]] = ch;
      plateCells[dc.k] = p;
    } else {
      const room = rooms[plateRoom[dc.k]];
      const far = rng.chance(spec.far);
      const c = take(room, ch, far ? (cells) => {
        let best = cells[0], bd = -1;
        for (const q of cells) { const d = Math.abs(q[0] - dc.tile[0]) + Math.abs(q[1] - dc.tile[1]) + rng.f() * 2; if (d > bd) { bd = d; best = q; } }
        return best;
      } : null);
      if (!c) return null;
      plateCells[dc.k] = c;
    }
  }
  const gatePlates = {};
  for (const gl of gateLetters) {
    const c = take(rooms[sideLetterPlateRoom[gl]], gl.toLowerCase());
    if (!c) return null;
    gatePlates[gl] = c;
  }

  // ---- engeller (bağlantıyı bozmayacak şekilde)
  if (!connected(G)) return null;
  for (const room of rooms) {
    for (const c of rng.shuffle(freeCells(room))) {
      if (!rng.chance(spec.obst)) continue;
      G[c[1]][c[0]] = '#';
      if (!connected(G)) G[c[1]][c[0]] = '.';
    }
  }

  // ---- amaçlanan hayalet sırası
  const order = [];
  for (const dc of doorConn) {
    const pk = pocketOf[dc.k];
    if (pk && pk.type === 'gate') order.push(gatePlates[pk.gate]);
    order.push(plateCells[dc.k]);
  }
  const map = G.map((row) => row.join(''));
  return { map, order };
}

// ---------------------------------------------------------------- rakip bot (boss)
// Bot, ideal çözümü 2-3 fazla hamleyle oynar (15 -> 17-18): son turun bir yerine bekleme ekler.
function makeBot(L, rounds, rng) {
  const extra = rng.int(2, 3);
  const last = rounds.length - 1;
  const len = rounds[last].length;
  const order = [Math.floor(len / 2), 0, Math.floor(len / 3), len - 1];
  for (let i = 1; i < len; i++) order.push(i);
  for (const pos of order) {
    const cand = rounds.map((r) => r.slice());
    cand[last] = rounds[last].slice(0, pos).concat(Array(extra).fill('W'), rounds[last].slice(pos));
    try {
      const s = HS.replay(L, cand.slice(0, last), cand[last]);
      if (s.won) return { extra, rounds: cand.map((r) => r.join('')) };
    } catch (e) { /* bu konumda olmadı */ }
  }
  return null;
}

// ---------------------------------------------------------------- seviye üret (doğrulayarak)
function makeLevel(n, seenMaps) {
  const spec = specFor(n);
  const lo0 = Math.round((6 + 0.64 * n) * (spec.boss ? 1.06 : 1));
  const hi0 = Math.round(lo0 * 2.1 + 14);
  const need = spec.doors + spec.gates;
  const t0 = Date.now();
  for (let attempt = 0; attempt < 9000; attempt++) {
    const relax = Math.floor(attempt / 700);
    const lo = Math.round(lo0 * Math.pow(spec.chapter >= 6 ? 0.93 : 0.88, relax));
    const hi = Math.round(hi0 * Math.pow(1.15, relax));
    const rng = makeRng(n * 100003 + attempt * 7919 + 17);
    const cand = buildCandidate(spec, rng);
    if (!cand) continue;
    const key = cand.map.join('\n');
    if (seenMaps.has(key)) continue;
    let L;
    try { L = HS.parseLevel({ map: cand.map, maxGhosts: need }); } catch (e) { continue; }
    const plan = cand.order.concat(['E']);
    const sol = HS.solvePlan(L, plan, 110);
    if (!sol.ok) continue;
    if (sol.total < lo || sol.total > hi) continue;
    // Daha az hayaletle çözülüyorsa seviye amaçlanandan kolaydır.
    if (need > 0 && HS.solveMin(L, { maxG: need - 1, maxT: 110 })) continue;
    const best = HS.solveMin(L, { minG: need, maxG: need, maxT: 110 });
    if (!best) continue;
    let bot = null;
    if (spec.boss) {
      bot = makeBot(L, best.rounds, rng);
      if (!bot) continue;
    }
    seenMaps.add(key);
    return {
      map: cand.map, maxGhosts: need, par: best.total, plan: best.goals.concat(['E']), bot,
      info: { attempts: attempt + 1, ms: Date.now() - t0, relax },
    };
  }
  throw new Error('Seviye ' + n + ' üretilemedi');
}

function makeHand(n) {
  const h = HAND[n];
  const L = HS.parseLevel({ map: h.map, maxGhosts: 0 });
  const best = HS.solveMin(L, { maxG: 5 });
  if (!best) throw new Error('El yapımı seviye ' + n + ' çözülemiyor');
  return { map: h.map, maxGhosts: best.ghosts, par: best.total, plan: best.goals.concat(['E']), info: { hand: true } };
}

// ---------------------------------------------------------------- ana akış
const TOTAL = 200;
const only = process.argv[2] ? parseInt(process.argv[2], 10) : 0;
const seen = new Set();
const levels = [];
const t0 = Date.now();
for (let n = 1; n <= TOTAL; n++) {
  if (only && n !== only) { levels.push(null); continue; }
  const lv = HAND[n] ? makeHand(n) : makeLevel(n, seen);
  if (HAND[n]) seen.add(HAND[n].map.join('\n'));
  const rec = {
    world: Math.ceil(n / 20),
    hint: (HAND[n] && HAND[n].hint) || HINTS[n] || '',
    maxGhosts: lv.maxGhosts, par: lv.par, plan: lv.plan, map: lv.map,
  };
  if (lv.bot) {
    rec.boss = true;
    rec.bot = lv.bot.rounds;
    rec.botMoves = lv.par + lv.bot.extra;
    rec.limit = rec.botMoves - 1; // botu geçmek = botun hamle sayısından az hamle
  }
  levels.push(rec);
  const i = lv.info || {};
  process.stdout.write(`#${String(n).padStart(3)} hayalet=${lv.maxGhosts} par=${String(lv.par).padStart(3)}${lv.bot ? ' BOSS bot=' + rec.botMoves : ''} ${i.hand ? '(el yapımı)' : `deneme=${i.attempts}${i.relax ? ' gevşetme=' + i.relax : ''} ${i.ms}ms`}\n`);
}
if (!only) {
  const out = `/* Bu dosya tools/gen_levels.js tarafından üretilir. Elle düzenleme. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HS_LEVELS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return ${JSON.stringify({ worlds: WORLDS, levels }, null, 1).replace(/\n\s+/g, (m) => (m.length > 40 ? m : ' ')).replace(/\n\s*\]/g, ' ]')};
});
`;
  fs.writeFileSync(path.join(__dirname, '..', 'www', 'levels.js'), out);
  console.log(`\nYazıldı: www/levels.js  (${levels.length} seviye, ${((Date.now() - t0) / 1000).toFixed(1)} sn)`);
}
