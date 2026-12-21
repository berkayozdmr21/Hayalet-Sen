/*
 * Hayalat Sen — oyun motoru (çizimden bağımsız, saf mantık)
 *
 * Kurallar
 *  - Sıra tabanlı: oyuncu her hamle yaptığında zaman 1 adım ilerler.
 *  - "Hayalet Bırak" ile o turdaki hamleler bir hayalete dönüşür. Hayalet sonraki
 *    turlarda aynı hamleleri aynı adımlarda tekrar eder, kayıt bitince karesinde kalır.
 *  - Küçük harf = basınç plakası, büyük harf = aynı harfli kapı. Plakanın üstünde
 *    biri (oyuncu ya da hayalet) varsa o harfin tüm kapıları açıktır. Kapı karesinin
 *    içinde biri varsa o kapı da açık kalır (kimse kapıda ezilmez).
 *  - Rakamlar (1-4) ışınlanma halkalarıdır; her rakam tam iki kez geçer. Birine
 *    girince aynı hamlede eşine ışınlanırsın. Hayaletler de ışınlanır.
 *  - Hayaletler birbirine ve oyuncuya engel olmaz.
 *  - Oyuncu çıkışa (E) ulaşınca seviye biter. Toplam hamle (tüm turlar) sınırı
 *    aşmamışsa seviye sayılır.
 *
 * Harita:  # duvar   . zemin   S başlangıç   E çıkış   a-d,f,g plaka   A-D,F,G kapı   1-4 halka
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0], W: [0, 0] };
  const ORDER = ['W', 'U', 'D', 'L', 'R'];
  const LETTERS = 'ABCDFG';
  const key = (x, y) => y * 1000 + x;

  // Hamle sınırı: ideal hamlenin üçte biri kadar pay. (15 -> 20)
  const limitFor = (par) => par + Math.ceil(par / 3);
  const star2For = (par) => par + Math.ceil(par / 6);
  function starsFor(par, moves) {
    if (moves <= par) return 3;
    if (moves <= star2For(par)) return 2;
    if (moves <= limitFor(par)) return 1;
    return 0;
  }

  function parseLevel(def) {
    const rows = def.map;
    const h = rows.length;
    const w = Math.max.apply(null, rows.map((r) => r.length));
    const wall = [];
    const plateAt = {};
    const doorAt = {};
    const portalAt = {};
    const portalDest = {};
    const portalCells = {};
    const plates = [];
    const doors = [];
    const portals = [];
    let start = null;
    let exit = null;
    for (let y = 0; y < h; y++) {
      const row = [];
      for (let x = 0; x < w; x++) {
        const c = rows[y][x] || '#';
        let isWall = false;
        if (c === '#') isWall = true;
        else if (c === 'S') start = [x, y];
        else if (c === 'E') exit = [x, y];
        else if (c >= '1' && c <= '4') (portalCells[c] = portalCells[c] || []).push([x, y]);
        else if (LETTERS.toLowerCase().indexOf(c) >= 0) {
          const id = c.toUpperCase();
          plateAt[key(x, y)] = id;
          plates.push({ x, y, id });
        } else if (LETTERS.indexOf(c) >= 0) {
          doorAt[key(x, y)] = c;
          doors.push({ x, y, id: c });
        }
        row.push(isWall);
      }
      wall.push(row);
    }
    if (!start || !exit) throw new Error('Seviyede S veya E yok');
    for (const d in portalCells) {
      const cells = portalCells[d];
      if (cells.length !== 2) throw new Error('Halka ' + d + ' tam iki kez geçmeli');
      const [a, b] = cells;
      portalAt[key(a[0], a[1])] = d; portalAt[key(b[0], b[1])] = d;
      portalDest[key(a[0], a[1])] = b; portalDest[key(b[0], b[1])] = a;
      portals.push({ x: a[0], y: a[1], id: d, to: b }, { x: b[0], y: b[1], id: d, to: a });
    }
    const par = def.par || 0;
    return {
      name: def.name, hint: def.hint, world: def.world, maxGhosts: def.maxGhosts,
      plan: def.plan, boss: !!def.boss, bot: def.bot, botMoves: def.botMoves, par, limit: def.limit || limitFor(par),
      w, h, wall, plateAt, doorAt, portalAt, portalDest, plates, doors, portals, start, exit,
    };
  }

  function occupancy(L, positions) {
    const held = {};
    const inDoor = {};
    for (let i = 0; i < positions.length; i++) {
      const k = key(positions[i][0], positions[i][1]);
      const p = L.plateAt[k];
      if (p) held[p] = true;
      if (L.doorAt[k]) inDoor[k] = true;
    }
    return { held, inDoor };
  }

  function doorOpen(L, d, occ) {
    return !!(occ.held[d.id] || occ.inDoor[key(d.x, d.y)]);
  }

  function canEnter(L, x, y, occ) {
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) return false;
    if (L.wall[y][x]) return false;
    const d = L.doorAt[key(x, y)];
    if (d) return !!(occ.held[d] || occ.inDoor[key(x, y)]);
    return true;
  }

  class Sim {
    constructor(L, recs) {
      this.L = L;
      this.recs = recs.map((r) => r.slice());
      this.reset();
    }

    reset() {
      this.t = 0;
      this.player = this.L.start.slice();
      this.ghosts = this.recs.map(() => this.L.start.slice());
      this.moves = [];
      this.won = false;
    }

    positions() {
      return [this.player].concat(this.ghosts);
    }

    // Geçersiz hamlede (duvar / kapalı kapı) null döner ve zaman ilerlemez.
    step(dir) {
      if (this.won) return null;
      const L = this.L;
      const occ = occupancy(L, this.positions());
      const d = DIRS[dir];
      let np = [this.player[0] + d[0], this.player[1] + d[1]];
      if (dir !== 'W' && !canEnter(L, np[0], np[1], occ)) return null;
      const before = this.positions().map((p) => p.slice());
      const tele = new Array(before.length).fill(null); // ışınlanılan girişin karesi
      for (let i = 0; i < this.ghosts.length; i++) {
        const m = this.recs[i][this.t] || 'W';
        if (m === 'W') continue;
        const gd = DIRS[m];
        const g = this.ghosts[i];
        const tx = g[0] + gd[0];
        const ty = g[1] + gd[1];
        if (!canEnter(L, tx, ty, occ)) continue;
        const dest = L.portalDest[key(tx, ty)];
        if (dest) { tele[i + 1] = [tx, ty]; this.ghosts[i] = dest.slice(); } else this.ghosts[i] = [tx, ty];
      }
      const pd = L.portalDest[key(np[0], np[1])];
      if (pd && dir !== 'W') { tele[0] = np.slice(); np = pd.slice(); }
      this.player = np;
      this.t++;
      this.moves.push(dir);
      this.won = np[0] === L.exit[0] && np[1] === L.exit[1];
      return { before, after: this.positions().map((p) => p.slice()), dir, tele };
    }
  }

  function replay(L, recs, moves) {
    const s = new Sim(L, recs);
    for (const m of moves) {
      if (!s.step(m)) throw new Error('Geçersiz tekrar: ' + m);
    }
    return s;
  }

  // Oyuncu olmadan hayaletlerin zaman içindeki konumları.
  function ghostTracks(L, recs, T) {
    const pos = recs.map(() => L.start.slice());
    const tracks = [pos.map((p) => p.slice())];
    for (let t = 0; t < T; t++) {
      const occ = occupancy(L, pos);
      for (let i = 0; i < pos.length; i++) {
        const m = recs[i][t] || 'W';
        if (m === 'W') continue;
        const d = DIRS[m];
        const tx = pos[i][0] + d[0];
        const ty = pos[i][1] + d[1];
        if (!canEnter(L, tx, ty, occ)) continue;
        const dest = L.portalDest[key(tx, ty)];
        pos[i] = dest ? dest.slice() : [tx, ty];
      }
      tracks.push(pos.map((p) => p.slice()));
    }
    return tracks;
  }

  // Hedef kareye giden en kısa hamle listesi (zamanı da hesaba katar).
  function findPath(L, recs, goal, maxT) {
    maxT = maxT || 100;
    const tracks = ghostTracks(L, recs, maxT);
    let frontier = [L.start.slice()];
    const layers = [new Map([[key(L.start[0], L.start[1]), null]])];
    for (let t = 0; t <= maxT; t++) {
      for (const p of frontier) {
        if (p[0] === goal[0] && p[1] === goal[1]) {
          const moves = [];
          let k = key(p[0], p[1]);
          for (let tt = t; tt > 0; tt--) {
            const info = layers[tt].get(k);
            moves.push(info.dir);
            k = info.prev;
          }
          return moves.reverse();
        }
      }
      if (t === maxT) break;
      const next = new Map();
      const nextFrontier = [];
      for (const p of frontier) {
        const occ = occupancy(L, [p].concat(tracks[t]));
        for (const dir of ORDER) {
          const d = DIRS[dir];
          let nx = p[0] + d[0];
          let ny = p[1] + d[1];
          if (dir !== 'W' && !canEnter(L, nx, ny, occ)) continue;
          if (dir !== 'W') {
            const dest = L.portalDest[key(nx, ny)];
            if (dest) { nx = dest[0]; ny = dest[1]; }
          }
          const nk = key(nx, ny);
          if (!next.has(nk)) {
            next.set(nk, { prev: key(p[0], p[1]), dir });
            nextFrontier.push([nx, ny]);
          }
        }
      }
      layers.push(next);
      frontier = nextFrontier;
    }
    return null;
  }

  // Planı (hayalet hedefleri + çıkış) uçtan uca çözer.
  function solvePlan(L, plan, maxT) {
    plan = plan || L.plan;
    const recs = [];
    const rounds = [];
    for (let i = 0; i < plan.length; i++) {
      const g = plan[i] === 'E' ? L.exit : plan[i];
      const path = findPath(L, recs, g, maxT);
      if (!path) return { ok: false, failedRound: i, rounds };
      rounds.push(path);
      if (i < plan.length - 1) recs.push(path);
    }
    return { ok: true, rounds, total: rounds.reduce((a, r) => a + r.length, 0) };
  }

  // En az hayaletle çözümü arar (hayalet sayısını 0'dan artırarak), eşitlikte en az toplam hamle.
  // Hayaletler yalnızca plakalara gidip orada kalır. Bu, makul bir "ideal" (par) verir.
  function solveMin(L, opts) {
    opts = opts || {};
    const maxG = opts.maxG == null ? 6 : opts.maxG;
    const minG = opts.minG || 0;
    const maxT = opts.maxT || 100;
    const cells = [];
    const seen = {};
    for (const p of L.plates) { const k = key(p.x, p.y); if (!seen[k]) { seen[k] = 1; cells.push([p.x, p.y]); } }
    const memo = new Map();
    const path = (recs, goal) => {
      const mk = recs.map((r) => r.join('')).join('|') + '>' + goal[0] + ',' + goal[1];
      if (!memo.has(mk)) memo.set(mk, findPath(L, recs, goal, maxT));
      return memo.get(mk);
    };
    for (let g = minG; g <= maxG; g++) {
      let best = null;
      const rec = (recs, goals, total) => {
        if (best && total >= best.total) return;
        if (recs.length === g) {
          const p = path(recs, L.exit);
          if (p && (!best || total + p.length < best.total)) {
            best = { ghosts: g, total: total + p.length, goals: goals.slice(), rounds: recs.concat([p]) };
          }
          return;
        }
        for (const c of cells) {
          if (goals.some((q) => q[0] === c[0] && q[1] === c[1])) continue;
          const p = path(recs, c);
          if (!p || !p.length) continue;
          goals.push(c);
          rec(recs.concat([p]), goals, total + p.length);
          goals.pop();
        }
      };
      rec([], [], 0);
      if (best) return best;
    }
    return null;
  }

  return {
    DIRS, LETTERS, parseLevel, occupancy, doorOpen, canEnter, Sim, replay, ghostTracks,
    findPath, solvePlan, solveMin, key, limitFor, star2For, starsFor,
  };
});
