/* Hayalat Sen — çizim, animasyon, kontroller, ses, arayüz */
(function () {
  'use strict';

  const DATA = HS_LEVELS;
  const LV = DATA.levels.map(HS.parseLevel);
  const WORLDS = DATA.worlds;
  // Boss'ta rakibin hamle sayısı sürpriz: yalnızca bu uyarı gösterilir.
  LV.forEach((L) => { if (L.boss) L.hint = 'Rakipten önce, daha az adımla bitir!'; });
  const $ = (id) => document.getElementById(id);
  const canvas = $('c');
  let ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const mainCtx = ctx;

  // ------------------------------------------------------------------ ayarlar
  const STEP_MS = 120;      // iki hamle arası en kısa süre (basılı tutunca akıcı yürür)
  const MOVE_DUR = 150;     // bir hamlenin animasyon süresi
  const TP_DUR = 260;       // ışınlanma animasyonu
  const REWIND_DUR = 420;   // tur başına dönüş animasyonu
  const SAVE_KEY = 'hayaletsen.v3';
  const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

  // Renk paleti: çam yeşili masa, krem karolar, mürekkep çizgisi, toprak tonlu vurgular
  const C = {
    bg: '#15302B', bgDeep: '#0E211D', plus: '#1B3B35',
    paper: '#EBE0C6', paper2: '#E3D6B7', edge: '#B6A37C', shadow: '#0C1C19',
    ink: '#1B1916', cream: '#F3EAD3', sage: '#92B3A6', mustard: '#EFA81B', tomato: '#E2562B',
  };
  const DOOR_COL = { A: '#E2562B', B: '#EFA81B', C: '#3B6FD4', D: '#509A52', F: '#DE6C97', G: '#1E9C99' };
  const PORTAL_COL = { 1: '#7D4A8E', 2: '#C9783A', 3: '#4A7C9C', 4: '#8C9A2E' };
  const GHOST_COL = ['#8EC5F0', '#F4A3BD', '#A8DB98', '#F6D26B', '#C2B0EA'];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInCubic = (t) => t * t * t;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const shadeMemo = new Map(), rgbaMemo = new Map();
  function shade(hex, f) {
    const mk = hex + f, hit = shadeMemo.get(mk);
    if (hit) return hit;
    const v = shadeRaw(hex, f); shadeMemo.set(mk, v); return v;
  }
  function shadeRaw(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(clamp((n >> 16) * f, 0, 255)), g = Math.round(clamp(((n >> 8) & 255) * f, 0, 255)), b = Math.round(clamp((n & 255) * f, 0, 255));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function rgba(hex, a) {
    a = Math.round(a * 50) / 50; // dilimli alfa: dizge önbelleği etkili çalışsın
    const mk = hex + a, hit = rgbaMemo.get(mk);
    if (hit) return hit;
    const n = parseInt(hex.slice(1), 16);
    const v = 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    rgbaMemo.set(mk, v); return v;
  }

  // ------------------------------------------------------------------ kayıt
  let save = { done: {}, sound: true };
  try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY)) || {}); } catch (e) { /* yoksay */ }
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* yoksay */ } };
  const starsOf = (i) => (save.done[i] == null ? 0 : HS.starsFor(LV[i].par, save.done[i]));
  const isUnlocked = (i) => i === 0 || save.done[i - 1] != null;
  function firstUnfinished() { for (let i = 0; i < LV.length; i++) if (save.done[i] == null) return i; return -1; }

  // ------------------------------------------------------------------ ses
  const Snd = {
    ctx: null,
    init() {
      if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    },
    tone(f, d, o) {
      if (!save.sound || !this.ctx) return;
      o = o || {};
      const t = this.ctx.currentTime + (o.delay || 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f * o.slide), t + d);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.vol || 0.1, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(t); osc.stop(t + d + 0.03);
    },
    step(n) { this.tone(240 + (n % 2) * 40, 0.08, { type: 'triangle', vol: 0.07, slide: 1.2 }); },
    bump() { this.tone(110, 0.1, { type: 'square', vol: 0.035, slide: 0.7 }); },
    plate() { this.tone(500, 0.12, { type: 'triangle', vol: 0.09 }); this.tone(750, 0.16, { type: 'triangle', vol: 0.08, delay: 0.07 }); },
    door() { this.tone(170, 0.22, { type: 'sawtooth', vol: 0.04, slide: 2.2 }); this.tone(620, 0.12, { type: 'triangle', vol: 0.05, delay: 0.1 }); },
    tele() { this.tone(300, 0.16, { type: 'sine', vol: 0.09, slide: 3 }); this.tone(900, 0.2, { type: 'sine', vol: 0.07, slide: 0.5, delay: 0.1 }); },
    drop() { this.tone(660, 0.4, { type: 'triangle', vol: 0.1, slide: 0.35 }); this.tone(330, 0.45, { type: 'triangle', vol: 0.06, slide: 2, delay: 0.08 }); },
    undo() { this.tone(400, 0.09, { type: 'triangle', vol: 0.06, slide: 0.7 }); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', vol: 0.09, delay: i * 0.09 })); },
    lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.08, delay: i * 0.13 })); },
  };
  const buzz = (p) => {
    try {
      const active = !navigator.userActivation || navigator.userActivation.hasBeenActive;
      if (active && navigator.vibrate) navigator.vibrate(p);
    } catch (e) { /* yoksay */ }
  };

  // ------------------------------------------------------------------ durum
  const S = {
    screen: 'home', inGame: false, state: 'menu', li: 0, L: null, recs: [], sim: null, vis: [],
    queue: [], lastStep: 0, introT: 0, winT: 0, bump: null, shake: 0, wasOver: false,
    doorAnim: {}, plateAnim: {}, particles: [], rings: [],
    hintPulse: 0, hintTimer: 0, toastTimer: 0, W: 0, H: 0, dpr: 1, tile: 40, ox: 0, oy: 0, labelY: 0,
    now: 0, steps: 0, bot: null, lostToBot: false, divY: 0,
  };

  // ------------------------------------------------------------------ yerleşim
  function layout() {
    S.dpr = Math.min(window.devicePixelRatio || 1, 2);
    S.tileCache = null; S.bgCache = null;
    S.W = window.innerWidth; S.H = window.innerHeight;
    canvas.width = Math.round(S.W * S.dpr); canvas.height = Math.round(S.H * S.dpr);
    if (!S.inGame || !S.L) return;
    const hud = $('hud').getBoundingClientRect();
    const ctl = $('controls').getBoundingClientRect();
    const hb = $('hintBar');
    hb.style.top = Math.round(hud.bottom + 2) + 'px';
    const hintH = S.L.hint ? hb.offsetHeight + 8 : 0;
    const top = hud.bottom + hintH + 6;
    const bottom = ctl.top - 26;
    S.labelY = ctl.top - 10;
    const availH = Math.max(80, bottom - top);
    const availW = S.W - 30;
    // Duvarlar çizilmediği için yalnızca görünen karelerin sınır kutusuna göre ölçekle
    let x0 = 99, y0 = 99, x1 = -1, y1 = -1;
    for (let y = 0; y < S.L.h; y++) for (let x = 0; x < S.L.w; x++) {
      if (S.L.wall[y][x]) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (S.L.boss && S.bot) {
      // Ekran ikiye bölünür: üstte rakip (daha küçük), altta sen.
      const gap = 40;
      const botH = Math.floor((availH - gap) * 0.4), plH = availH - gap - botH;
      const bt = Math.floor(Math.min(availW / bw, botH / bh, 60));
      S.bot.tile = bt;
      S.bot.ox = Math.round((S.W - bt * bw) / 2 - bt * x0);
      S.bot.oy = Math.round(top + (botH - bt * bh) / 2 - bt * y0);
      S.tile = Math.floor(Math.min(availW / bw, plH / bh, 84));
      S.ox = Math.round((S.W - S.tile * bw) / 2 - S.tile * x0);
      const plTop = top + botH + gap;
      S.oy = Math.round(plTop + (plH - S.tile * bh) / 2 - S.tile * y0);
      S.divY = top + botH + gap / 2;
      return;
    }
    S.tile = Math.floor(Math.min(availW / bw, availH / bh, 84));
    S.ox = Math.round((S.W - S.tile * bw) / 2 - S.tile * x0);
    S.oy = Math.round(top + (availH - S.tile * bh) / 2 - S.tile * y0);
  }

  // ------------------------------------------------------------------ rakip bot (boss)
  // Rakibin panosu, oyuncununkiyle aynı çizim kodunu kullanır: çizimden önce S üzerindeki pano alanları geçici olarak değiştirilir.
  const BOARD_KEYS = ['sim', 'recs', 'vis', 'doorAnim', 'plateAnim', 'ox', 'oy', 'tile', 'winT', 'bump', 'hintPulse', 'tileCache'];
  function withBoard(b, fn) {
    const saved = {};
    for (const k of BOARD_KEYS) { saved[k] = S[k]; S[k] = b[k]; }
    try { fn(); } finally { for (const k of BOARD_KEYS) { b[k] = S[k]; S[k] = saved[k]; } }
  }
  function makeBot(now) {
    const b = { sim: null, recs: [], vis: null, doorAnim: {}, plateAnim: {}, ox: 0, oy: 0, tile: 20, winT: 0, bump: null, hintPulse: 0, tileCache: null, n: 0, dropAt: 0 };
    b.sim = new HS.Sim(S.L, b.recs);
    b.vis = [makeVis(S.L.start, now, true)];
    b.vis[0].appear = now + 420;
    return b;
  }
  const botTarget = () => Math.min(totalMoves(), S.L.botMoves);
  function botDrop(now) {
    const old = S.vis[0];
    S.recs.push(S.sim.moves.slice());
    S.sim = new HS.Sim(S.L, S.recs);
    const fresh = makeVis(S.L.start, now, true);
    S.vis = [fresh].concat(S.vis.slice(1), [old]);
    retarget(now, REWIND_DUR, easeInOut);
    S.vis[0].px = S.L.start[0]; S.vis[0].py = S.L.start[1]; S.vis[0].t0 = -1e9;
    S.vis[0].appear = now + REWIND_DUR * 0.55;
    syncAnimToSim();
  }
  function botSync(now) {
    const b = S.bot;
    if (!b || !S.L.boss) return;
    const n = botTarget();
    if (b.n === n) return;
    const rounds = S.L.bot, last = rounds.length - 1;
    withBoard(b, () => {
      if (n === b.n + 1) {
        if (b.dropAt) { botDrop(now); b.dropAt = 0; }
        const r = S.recs.length, dir = rounds[r][S.sim.moves.length];
        const info = S.sim.step(dir);
        if (info) retarget(now, MOVE_DUR, easeOutCubic, info.tele);
        if (S.sim.won) S.winT = now;
        else if (r < last && S.sim.moves.length >= rounds[r].length) b.dropAt = now + MOVE_DUR + 80;
      } else {
        // geri alma ya da sıfırlama: n. hamleye kadar baştan oynat
        let rem = n, r = 0;
        const recs = [];
        while (r < last && rem >= rounds[r].length) { recs.push(rounds[r].split('')); rem -= rounds[r].length; r++; }
        S.recs = recs;
        S.sim = HS.replay(S.L, recs, rounds[r].slice(0, rem).split(''));
        S.winT = 0; b.dropAt = 0;
        retarget(now, REWIND_DUR, easeInOut);
        syncAnimToSim();
      }
    });
    b.n = n;
  }

  // ------------------------------------------------------------------ görsel varlıklar
  function makeVis(pos, now, appear) {
    return { px: pos[0], py: pos[1], cx: pos[0], cy: pos[1], t0: -1e9, dur: MOVE_DUR, ease: easeOutCubic, tp: null, appear: appear ? now : -1e9, face: [0, 1], fs: [0, 1], trail: [] };
  }
  // Döner: [x, y, ilerleme, ölçek çarpanı]
  function renderedPos(i, now) {
    const v = S.vis[i];
    const o = v.rp || (v.rp = [0, 0, 0, 1]);
    const p = clamp((now - v.t0) / v.dur, 0, 1);
    o[2] = p; o[3] = 1;
    if (v.tp && p < 1) {
      if (p < 0.5) {
        const q = easeInCubic(p * 2);
        o[0] = lerp(v.px, v.tp.x, q); o[1] = lerp(v.py, v.tp.y, q); o[3] = 1 - q;
      } else { o[0] = v.cx; o[1] = v.cy; o[3] = easeOutBack((p - 0.5) * 2); }
      return o;
    }
    const e = v.ease(p);
    o[0] = lerp(v.px, v.cx, e); o[1] = lerp(v.py, v.cy, e);
    return o;
  }
  // Tüm varlıkları simülasyondaki konumlara, şu anki görünür konumlarından başlayarak kaydır.
  function retarget(now, dur, ease, tele) {
    const pos = S.sim.positions();
    while (S.vis.length < pos.length) S.vis.push(makeVis(S.L.start, now, true));
    S.vis.length = pos.length;
    for (let i = 0; i < pos.length; i++) {
      const v = S.vis[i];
      const r = renderedPos(i, now);
      const dx = pos[i][0] - v.cx, dy = pos[i][1] - v.cy;
      if (dx || dy) v.face = [Math.sign(dx), Math.sign(dy)];
      const t = tele && tele[i];
      v.tp = t ? { x: t[0], y: t[1] } : null;
      if (t) v.face = [Math.sign(t[0] - v.cx), Math.sign(t[1] - v.cy)];
      v.px = r[0]; v.py = r[1]; v.cx = pos[i][0]; v.cy = pos[i][1];
      v.t0 = now; v.dur = t ? TP_DUR : (dur || MOVE_DUR); v.ease = ease || easeOutCubic;
    }
  }
  function openDoorKeys(positions) {
    const occ = HS.occupancy(S.L, positions);
    const set = {};
    for (const d of S.L.doors) if (HS.doorOpen(S.L, d, occ)) set[HS.key(d.x, d.y)] = true;
    return set;
  }
  function pressedPlateKeys(positions) {
    const set = {};
    for (const p of positions) { const k = HS.key(p[0], p[1]); if (S.L.plateAt[k]) set[k] = true; }
    return set;
  }
  function syncAnimToSim() {
    const pos = S.sim.positions();
    const od = openDoorKeys(pos), pp = pressedPlateKeys(pos);
    for (const d of S.L.doors) S.doorAnim[HS.key(d.x, d.y)] = od[HS.key(d.x, d.y)] ? 1 : 0;
    for (const p of S.L.plates) S.plateAnim[HS.key(p.x, p.y)] = pp[HS.key(p.x, p.y)] ? 1 : 0;
  }
  const cellCenter = (x, y) => [S.ox + (x + 0.5) * S.tile, S.oy + (y + 0.5) * S.tile];

  // ------------------------------------------------------------------ efektler
  function confetti(x, y, colors, n, speed, life, size) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.7);
      S.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - speed * 0.25, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, life, max: life, size: size * (0.6 + Math.random() * 0.8), color: colors[i % colors.length] });
    }
  }
  function ring(x, y, r0, r1, dur, color, width) { S.rings.push({ x, y, r0, r1, t0: S.now, dur, color, width: width || 3 }); }

  // ------------------------------------------------------------------ ekranlar
  function setScreen(name) {
    S.screen = name;
    S.inGame = name === 'game';
    $('home').classList.toggle('hidden', name !== 'home');
    $('levels').classList.toggle('hidden', name !== 'levels');
    $('game').classList.toggle('hidden', name !== 'game');
    $('win').classList.add('hidden');
    if (name !== 'game') S.state = 'menu';
  }
  function showHome() {
    setScreen('home');
    const total = LV.reduce((a, _, i) => a + starsOf(i), 0);
    const nxt = firstUnfinished();
    $('btnPlay').textContent = nxt === 0 && !Object.keys(save.done).length ? 'Başla' : (nxt < 0 ? 'Baştan oyna' : 'Devam et · ' + (nxt + 1));
    $('homeStars').innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-star"/></svg>' + total + ' / ' + LV.length * 3;
    $('btnSound').textContent = save.sound ? 'Ses açık' : 'Ses kapalı';
  }
  function showLevels() {
    setScreen('levels');
    buildLevels();
    const cur = firstUnfinished();
    const w = document.getElementById('world-' + Math.floor(Math.max(0, cur) / 20));
    const list = $('worldList');
    list.scrollTop = w ? Math.max(0, w.offsetTop - 80) : 0;
  }
  function buildLevels() {
    const cur = firstUnfinished();
    let total = 0;
    const list = $('worldList');
    list.innerHTML = '';
    WORLDS.forEach((W, wi) => {
      let wStars = 0;
      const cells = [];
      for (let j = 0; j < 20; j++) {
        const i = wi * 20 + j;
        const st = starsOf(i);
        wStars += st;
        const unlocked = isUnlocked(i);
        const done = save.done[i] != null;
        let html = '<button class="lvl' + (LV[i].boss ? ' boss' : '') + (i === cur ? ' current' : '') + (!unlocked ? ' locked' : '') + '" data-i="' + i + '">';
        if (!unlocked) html += '<svg class="lk" viewBox="0 0 24 24"><use href="#i-lock"/></svg>';
        else {
          html += '<span>' + (i + 1) + '</span>' + (LV[i].boss ? '<em class="bt">BOSS</em>' : '') + '<span class="st">';
          for (let s = 0; s < 3; s++) html += '<svg viewBox="0 0 24 24" class="' + (done && s < st ? 'on' : '') + '"><use href="#i-star"/></svg>';
          html += '</span>';
        }
        html += '</button>';
        cells.push(html);
      }
      total += wStars;
      const open = isUnlocked(wi * 20);
      const sec = document.createElement('section');
      sec.className = 'world' + (open ? '' : ' locked');
      sec.id = 'world-' + wi;
      sec.innerHTML = '<div class="w-head"><div class="w-num">' + (wi + 1) + '</div><div class="w-title"><b>' + W.name + '</b><span>' + W.desc + '</span></div>' +
        '<div class="w-stars"><svg viewBox="0 0 24 24"><use href="#i-star"/></svg>' + wStars + '/60</div></div><div class="grid">' + cells.join('') + '</div>';
      list.appendChild(sec);
    });
    $('starTotal').textContent = total;
    list.querySelectorAll('.lvl').forEach((b) => {
      const i = +b.dataset.i;
      if (isUnlocked(i)) b.onclick = () => startLevel(i);
    });
  }

  // ------------------------------------------------------------------ seviye akışı
  function loadLevel(i, now) {
    now = now || performance.now();
    S.li = i; S.L = LV[i]; S.recs = []; S.sim = new HS.Sim(S.L, S.recs);
    S.lostToBot = false; S.tileCache = null;
    S.bot = S.L.boss ? makeBot(now) : null;
    S.queue = []; S.state = 'play'; S.introT = now; S.bump = null; S.winT = 0; S.hintPulse = 0; S.wasOver = false; S.steps = 0;
    S.particles = []; S.rings = [];
    S.vis = [makeVis(S.L.start, now, true)];
    S.vis[0].appear = now + 260;
    syncAnimToSim();
    if (S.bot) withBoard(S.bot, syncAnimToSim);
    $('game').classList.toggle('boss', !!S.L.boss);
    $('win').classList.add('hidden');
    $('lvlName').textContent = (S.L.boss ? 'Boss · ' : 'Seviye ') + (i + 1);
    hideToast();
    const hb = $('hintBar');
    hb.textContent = S.L.hint || '';
    hb.classList.remove('show');
    clearTimeout(S.hintTimer);
    layout();
    if (S.L.hint) { void hb.offsetWidth; hb.classList.add('show'); S.hintTimer = setTimeout(hideHint, save.done[i] != null ? 4500 : 12000); }
    updateHUD();
  }
  function startLevel(i) {
    Snd.init();
    setScreen('game');
    loadLevel(i);
  }
  const totalMoves = () => S.recs.reduce((a, r) => a + r.length, 0) + S.sim.moves.length;

  // ------------------------------------------------------------------ eylemler
  function doMove(dir, now) {
    if (S.state !== 'play') return;
    const before = S.sim.positions().map((p) => p.slice());
    const od0 = openDoorKeys(before), pp0 = pressedPlateKeys(before);
    const info = S.sim.step(dir);
    if (!info) {
      const d = HS.DIRS[dir];
      S.bump = { t0: now, dx: d[0], dy: d[1] };
      S.lastStep = now - 50;
      Snd.bump(); buzz(8);
      return;
    }
    S.steps++;
    retarget(now, MOVE_DUR, easeOutCubic, info.tele);
    S.lastStep = now;
    const od1 = openDoorKeys(info.after), pp1 = pressedPlateKeys(info.after);
    let plateOn = false, doorOn = false, teled = false;
    for (let i = 0; i < info.tele.length; i++) {
      const t = info.tele[i];
      if (!t) continue;
      teled = true;
      const col = PORTAL_COL[S.L.portalAt[HS.key(t[0], t[1])]];
      const a = cellCenter(t[0], t[1]), b = cellCenter(info.after[i][0], info.after[i][1]);
      ring(a[0], a[1], S.tile * 0.2, S.tile * 0.75, 380, col, 3);
      ring(b[0], b[1], S.tile * 0.75, S.tile * 0.2, 380, col, 3);
      confetti(a[0], a[1], [col, C.cream], 7, S.tile * 2.4, 0.5, S.tile * 0.07);
      confetti(b[0], b[1], [col, C.cream], 7, S.tile * 2.4, 0.5, S.tile * 0.07);
    }
    for (const k in pp1) if (!pp0[k]) {
      plateOn = true;
      const p = S.L.plates.find((q) => HS.key(q.x, q.y) === +k);
      const c = cellCenter(p.x, p.y);
      ring(c[0], c[1], S.tile * 0.2, S.tile * 0.7, 420, DOOR_COL[p.id], 3);
      confetti(c[0], c[1], [DOOR_COL[p.id], C.cream], 8, S.tile * 2.2, 0.5, S.tile * 0.07);
    }
    for (const k in od1) if (!od0[k]) {
      doorOn = true;
      const d = S.L.doors.find((q) => HS.key(q.x, q.y) === +k);
      const c = cellCenter(d.x, d.y);
      confetti(c[0], c[1], [DOOR_COL[d.id], C.cream], 10, S.tile * 3, 0.6, S.tile * 0.08);
    }
    if (teled) Snd.tele(); else if (plateOn) Snd.plate(); else if (doorOn) Snd.door(); else Snd.step(S.steps);
    if (plateOn && teled) Snd.plate();
    if (S.L.boss) {
      botSync(now);
      const tot = totalMoves();
      if (S.sim.won && tot <= S.L.limit) onWin(now);
      else if (tot >= S.L.botMoves) onBotWin(now);
    } else if (S.sim.won) onWin(now);
    updateHUD();
  }

  function dropGhost(now) {
    if (S.state !== 'play') return;
    if (S.sim.moves.length === 0 || S.recs.length >= S.L.maxGhosts) { shakeBtn('btnDrop'); Snd.bump(); buzz(12); return; }
    const c = cellCenter(S.sim.player[0], S.sim.player[1]);
    const col = GHOST_COL[S.recs.length % GHOST_COL.length];
    const oldPlayerVis = S.vis[0];
    S.recs.push(S.sim.moves.slice());
    S.sim = new HS.Sim(S.L, S.recs);
    const fresh = makeVis(S.L.start, now, true);
    S.vis = [fresh].concat(S.vis.slice(1), [oldPlayerVis]);
    retarget(now, REWIND_DUR, easeInOut);
    S.vis[0].px = S.L.start[0]; S.vis[0].py = S.L.start[1]; S.vis[0].t0 = -1e9;
    S.vis[0].appear = now + REWIND_DUR * 0.55;
    syncAnimToSim();
    confetti(c[0], c[1], [col, C.cream, C.ink], 24, S.tile * 4, 0.8, S.tile * 0.1);
    ring(c[0], c[1], S.tile * 0.2, S.tile * 1.4, 520, col, 4);
    const s = cellCenter(S.L.start[0], S.L.start[1]);
    ring(s[0], s[1], S.tile * 1.2, S.tile * 0.2, 520, C.ink, 2);
    S.lastStep = now + 260;
    Snd.drop(); buzz(18);
    hideHint();
    updateHUD();
  }

  function undo(now) {
    if (S.state !== 'play') return;
    if (S.sim.moves.length > 0) {
      S.sim = HS.replay(S.L, S.recs, S.sim.moves.slice(0, -1));
      retarget(now, MOVE_DUR, easeOutCubic);
    } else if (S.recs.length > 0) {
      const last = S.recs.pop();
      const c = cellCenter(S.sim.player[0], S.sim.player[1]);
      confetti(c[0], c[1], [C.cream, C.ink], 10, S.tile * 2, 0.5, S.tile * 0.06);
      S.sim = HS.replay(S.L, S.recs, last);
      const ghostVis = S.vis[S.vis.length - 1];
      S.vis = [ghostVis].concat(S.vis.slice(1, S.vis.length - 1));
      retarget(now, REWIND_DUR, easeInOut);
    } else { shakeBtn('btnUndo'); return; }
    S.lastStep = now;
    Snd.undo();
    updateHUD();
  }

  function resetRound(now) {
    if (S.state !== 'play' || S.sim.moves.length === 0) return;
    S.sim = new HS.Sim(S.L, S.recs);
    retarget(now, REWIND_DUR, easeInOut);
    const c = cellCenter(S.L.start[0], S.L.start[1]);
    ring(c[0], c[1], S.tile * 1.2, S.tile * 0.2, 420, C.ink, 2);
    S.lastStep = now + 120;
    Snd.undo();
    updateHUD();
  }
  function restartLevel(now) {
    if (S.state === 'won' || S.state === 'done') { loadLevel(S.li, now); return; }
    if (S.recs.length === 0 && S.sim.moves.length === 0) return;
    S.recs = []; S.sim = new HS.Sim(S.L, S.recs);
    S.vis.length = 1;
    retarget(now, REWIND_DUR, easeInOut);
    const c = cellCenter(S.L.start[0], S.L.start[1]);
    ring(c[0], c[1], S.tile * 1.4, S.tile * 0.2, 480, C.ink, 2);
    S.lastStep = now + 120;
    Snd.undo();
    updateHUD();
  }

  function onWin(now) {
    S.state = 'won'; S.winT = now; S.queue = [];
    const moves = totalMoves();
    const ok = moves <= S.L.limit;
    const e = cellCenter(S.L.exit[0], S.L.exit[1]);
    if (ok) {
      confetti(e[0], e[1], [C.mustard, C.tomato, C.cream, '#3B6FD4', '#509A52'], 44, S.tile * 5.5, 1.2, S.tile * 0.1);
      ring(e[0], e[1], S.tile * 0.3, S.tile * 2.4, 700, C.mustard, 4);
      ring(e[0], e[1], S.tile * 0.3, S.tile * 3.4, 950, C.ink, 2);
      S.shake = 4;
      Snd.win(); buzz([20, 40, 30]);
      const prev = save.done[S.li];
      if (prev == null || moves < prev) save.done[S.li] = moves;
      persist();
      setTimeout(() => showEnd(true, moves, prev), 850);
    } else {
      ring(e[0], e[1], S.tile * 0.3, S.tile * 1.8, 600, C.tomato, 4);
      Snd.lose(); buzz([40, 30, 40]);
      setTimeout(() => showEnd(false, moves), 800);
    }
  }

  function onBotWin(now) {
    S.state = 'won'; S.winT = 0; S.queue = []; S.lostToBot = true;
    const e = S.bot ? S.bot : null;
    if (e) { const c = [e.ox + (S.L.exit[0] + 0.5) * e.tile, e.oy + (S.L.exit[1] + 0.5) * e.tile]; ring(c[0], c[1], e.tile * 0.3, e.tile * 2.2, 600, C.tomato, 4); confetti(c[0], c[1], [C.tomato, C.cream, C.ink], 26, e.tile * 5, 1, e.tile * 0.12); }
    Snd.lose(); buzz([40, 30, 40]);
    setTimeout(() => showEnd(false, totalMoves()), 950);
  }

  function showEnd(ok, moves, prev) {
    if (S.state !== 'won') return;
    S.state = 'done';
    hideToast();
    const L = S.L, last = S.li === LV.length - 1;
    const card = $('winCard');
    card.classList.toggle('fail', !ok);
    $('btnNext').classList.toggle('hidden', !ok);
    $('btnAgain').classList.toggle('primary', !ok);
    $('btnAgain').textContent = ok ? 'Tekrar' : 'Tekrar dene';
    if (ok) {
      const stars = HS.starsFor(L.par, moves);
      $('winTitle').textContent = last ? 'Hepsini bitirdin' : (L.boss ? 'Rakibi geçtin' : (stars === 3 ? 'Kusursuz' : 'Seviye geçildi'));
      let txt = moves + ' hamle · ' + (L.boss ? 'rakip ' + L.botMoves + ' hamle gerektiriyordu' : 'sınır ' + L.limit);
      if (L.boss && !last) txt += '\nYeni bölüm açıldı: ' + (WORLDS[Math.floor((S.li + 1) / 20)] || {}).name;
      if (stars < 3) txt += '\n' + (stars === 2 ? '3 yıldız' : '2 yıldız') + ' için en fazla ' + (stars === 2 ? L.par : HS.star2For(L.par)) + ' hamle';
      if (prev != null && moves > prev) txt += '\nRekorun: ' + prev + ' hamle';
      else if (prev != null && moves < prev) txt += '\nYeni rekor (önceki ' + prev + ')';
      if (last) txt += '\n200 seviyeyi de bitirdin. Yeni seviyeler yolda.';
      $('winStats').textContent = txt;
      $('btnNext').textContent = last ? 'Seviyeler' : 'Sonraki';
      let h = '';
      for (let s = 0; s < 3; s++) h += '<svg viewBox="0 0 24 24" class="' + (s < stars ? 'on' : 'off') + '"><use href="#i-star"/></svg>';
      $('winStars').innerHTML = h;
    } else if (S.lostToBot) {
      $('winTitle').textContent = 'Rakip önce bitirdi';
      $('winStats').textContent = 'Rakip çıkışa senden önce ulaştı.\nDaha az adımla bitirmen gerekiyor.';
      $('winStars').innerHTML = '';
    } else {
      $('winTitle').textContent = 'Hamle sınırı aşıldı';
      $('winStats').textContent = moves + ' hamle yaptın, sınır ' + L.limit + '.\nBu seviye sayılmadı. Hayaletleri daha kısa yoldan gönder.';
      $('winStars').innerHTML = '';
    }
    $('win').classList.remove('hidden');
  }

  // ------------------------------------------------------------------ HUD
  const hudCache = {};
  const hudSet = (k, v, fn) => { if (hudCache[k] !== v) { hudCache[k] = v; fn(v); } };
  function updateHUD() {
    const L = S.L; if (!L) return;
    hudSet('pips', S.li + ':' + L.maxGhosts + ':' + S.recs.length, () => {
      const pips = $('pips'); pips.innerHTML = '';
      for (let i = 0; i < L.maxGhosts; i++) {
        const s = document.createElement('span');
        s.className = 'pip' + (i < S.recs.length ? ' used' : '');
        if (i < S.recs.length) s.style.setProperty('--pipc', GHOST_COL[i % GHOST_COL.length]);
        pips.appendChild(s);
      }
    });
    const total = totalMoves(), over = total > L.limit;
    if (L.boss && S.state === 'play') botSync(S.now);
    const mi = $('moveInfo');
    hudSet('mi', S.li + ':' + total, () => { mi.innerHTML = L.boss ? 'Hamle <b>' + total + '</b>' : 'Hamle <b>' + total + '</b>/' + L.limit; });
    hudSet('over', over, (v) => { mi.classList.toggle('over', v); $('meterFill').classList.toggle('over', v); });
    hudSet('fill', S.li + ':' + Math.min(100, Math.round(total / L.limit * 100)), () => { $('meterFill').style.transform = 'scaleX(' + Math.min(1, total / L.limit).toFixed(3) + ')'; });
    hudSet('par', S.li, () => { $('meterPar').style.left = 'calc(' + (L.par / L.limit * 100) + '% - 1px)'; });
    if (over && !S.wasOver && !L.boss) { showToast('Hamle sınırını aştın. Geri al ya da baştan başla.', true, 3600); buzz(30); }
    S.wasOver = over;
    hudSet('undo', S.sim.moves.length === 0 && S.recs.length === 0, (v) => { $('btnUndo').disabled = v; });
    hudSet('drop', S.sim.moves.length === 0 || S.recs.length >= L.maxGhosts, (v) => { $('btnDrop').disabled = v; });
    hudSet('round', S.sim.moves.length === 0, (v) => { $('btnRound').disabled = v; });
    hudSet('wait', S.state !== 'play', (v) => { $('btnWait').disabled = v; });
  }
  function shakeBtn(id) { const b = $(id); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
  function showHint(text, ms) {
    const h = $('hintBar'); h.textContent = text; h.classList.add('show');
    clearTimeout(S.hintTimer);
    if (ms) S.hintTimer = setTimeout(hideHint, ms);
  }
  function hideHint() { $('hintBar').classList.remove('show'); }
  function showToast(text, bad, ms) {
    const t = $('toast'); t.textContent = text; t.classList.toggle('bad', !!bad);
    void t.offsetWidth; t.classList.add('show');
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(hideToast, ms || 2600);
  }
  function hideToast() { $('toast').classList.remove('show'); }

  // ------------------------------------------------------------------ girdi
  function enqueue(a) {
    if (S.state !== 'play') return;
    if (S.queue.length >= 2 && 'UDLRW'.indexOf(a) >= 0) return;
    S.queue.push(a);
  }
  function runAction(a, now) {
    if ('UDLRW'.indexOf(a) >= 0) doMove(a, now);
    else if (a === 'drop') dropGhost(now);
    else if (a === 'undo') undo(now);
    else if (a === 'round') resetRound(now);
  }

  const KEYS = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', w: 'U', s: 'D', a: 'L', d: 'R', W: 'U', S: 'D', A: 'L', D: 'R', ' ': 'W', x: 'W' };
  window.addEventListener('keydown', (e) => {
    Snd.init();
    if (!S.inGame) return;
    if (e.key === 'Escape') { showLevels(); return; }
    if (e.repeat && (e.key === 'Enter' || e.key === 'g' || e.key === 'z' || e.key === 'r')) return;
    if (KEYS[e.key]) { e.preventDefault(); enqueue(KEYS[e.key]); }
    else if (e.key === 'Enter' || e.key === 'g' || e.key === 'G') enqueue('drop');
    else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') enqueue('undo');
    else if (e.key === 'r' || e.key === 'R') enqueue('round');
  });

  let ptr = null;
  canvas.addEventListener('pointerdown', (e) => {
    Snd.init();
    if (!S.inGame) return;
    canvas.setPointerCapture(e.pointerId);
    ptr = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), swiped: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!ptr) return;
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
    const thr = Math.max(22, S.tile * 0.55);
    if (Math.max(Math.abs(dx), Math.abs(dy)) > thr) {
      enqueue(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.swiped = true;
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!ptr) return;
    const moved = Math.hypot(e.clientX - ptr.sx, e.clientY - ptr.sy);
    if (!ptr.swiped && moved < 14 && performance.now() - ptr.t < 450 && S.state === 'play') {
      const r = renderedPos(0, S.now);
      const px = S.ox + (r[0] + 0.5) * S.tile, py = S.oy + (r[1] + 0.5) * S.tile;
      const dx = e.clientX - px, dy = e.clientY - py;
      if (Math.hypot(dx, dy) < S.tile * 0.5) enqueue('W');
      else enqueue(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
    }
    ptr = null;
  });
  canvas.addEventListener('pointercancel', () => { ptr = null; });

  $('btnUndo').onclick = () => enqueue('undo');
  $('btnWait').onclick = () => enqueue('W');
  $('btnDrop').onclick = () => enqueue('drop');
  $('btnRound').onclick = () => enqueue('round');
  $('btnRestart').onclick = () => restartLevel(performance.now());
  $('btnMenu').onclick = showLevels;
  $('btnHint').onclick = () => {
    const g = S.L.plan[Math.min(S.recs.length, S.L.plan.length - 1)];
    const txt = g === 'E'
      ? 'Bu tur hedefin çıkış. Parlayan kareye ulaş.'
      : 'Bu tur bir hayalet bırak: parlayan plakada dursun, sonra Hayalet Bırak.';
    S.hintPulse = S.now + 5000;
    if (S.L.hint) showHint(S.L.hint, 6000); else showToast(txt, false, 3600);
  };
  $('btnPlay').onclick = () => { Snd.init(); const n = firstUnfinished(); startLevel(n < 0 ? 0 : n); };
  $('btnLevels').onclick = () => { Snd.init(); showLevels(); };
  $('btnHome').onclick = showHome;
  $('btnToLevels').onclick = showLevels;
  $('btnSound').onclick = () => { save.sound = !save.sound; persist(); $('btnSound').textContent = save.sound ? 'Ses açık' : 'Ses kapalı'; Snd.init(); Snd.plate(); };
  $('btnAgain').onclick = () => loadLevel(S.li);
  $('btnNext').onclick = () => { if (S.li < LV.length - 1) loadLevel(S.li + 1); else showLevels(); };
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 120));

  // ------------------------------------------------------------------ çizim yardımcıları
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function ghostPath(c, r) {
    const bot = r * 0.95, n = 3, seg = (2 * r) / n;
    c.beginPath();
    c.moveTo(-r, bot);
    c.lineTo(-r, 0);
    c.arc(0, 0, r, Math.PI, 0, false);
    c.lineTo(r, bot);
    for (let i = 0; i < n; i++) {
      const x1 = r - seg * (i + 1), xm = r - seg * (i + 0.5);
      c.quadraticCurveTo(xm, bot + r * 0.42, x1, bot);
    }
    c.closePath();
  }
  function starPath(c, R, r) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? r : R;
      c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad);
    }
    c.closePath();
  }

  // ------------------------------------------------------------------ güncelle
  function update(now, dt) {
    if (S.queue.length && now - S.lastStep >= STEP_MS && S.state === 'play') runAction(S.queue.shift(), now);
    if (S.sim && S.L && S.inGame) tickBoard(now, dt);
    if (S.bot && S.inGame) {
      if (S.bot.dropAt && now >= S.bot.dropAt) { S.bot.dropAt = 0; withBoard(S.bot, () => botDrop(now)); }
      withBoard(S.bot, () => tickBoard(now, dt));
    }
    for (let i = S.particles.length - 1; i >= 0; i--) {
      const p = S.particles[i];
      p.life -= dt / 1000;
      if (p.life <= 0) { S.particles.splice(i, 1); continue; }
      p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.rot += p.vr * dt / 1000;
      p.vx *= 0.97; p.vy = p.vy * 0.97 + 520 * dt / 1000;
    }
    for (let i = S.rings.length - 1; i >= 0; i--) if (now - S.rings[i].t0 > S.rings[i].dur) S.rings.splice(i, 1);
    S.shake *= Math.exp(-dt * 0.012);
    if (S.shake < 0.1) S.shake = 0;
  }
  // Bir panonun kapı/plaka animasyonları ve varlık izleri
  function tickBoard(now, dt) {
    const sg = S.sim.t + ':' + S.sim.moves.length + ':' + S.recs.length + ':' + S.L.w + S.L.h + ':' + S.li;
    let tg = S.sim.__tg;
    if (!tg || tg.sg !== sg) {
      const pos = S.sim.positions();
      tg = S.sim.__tg = { sg, od: openDoorKeys(pos), pp: pressedPlateKeys(pos) };
    }
    const od = tg.od, pp = tg.pp;
    const k = 1 - Math.exp(-dt * 16);
    for (const d of S.L.doors) { const kk = d.__k || (d.__k = HS.key(d.x, d.y)); const a = S.doorAnim[kk] || 0, t2 = od[kk] ? 1 : 0; S.doorAnim[kk] = Math.abs(a - t2) < 0.002 ? t2 : lerp(a, t2, k); }
    for (const p of S.L.plates) { const kk = p.__k || (p.__k = HS.key(p.x, p.y)); const a = S.plateAnim[kk] || 0, t2 = pp[kk] ? 1 : 0; S.plateAnim[kk] = Math.abs(a - t2) < 0.002 ? t2 : lerp(a, t2, k); }
    for (let i = 0; i < S.vis.length; i++) {
      const v = S.vis[i];
      const r = renderedPos(i, now);
      const lastT = v.trail[v.trail.length - 1];
      if (lastT && Math.hypot(lastT.x - r[0], lastT.y - r[1]) > 1.6) v.trail.length = 0; // ışınlanınca iz kopar
      const l2 = v.trail[v.trail.length - 1];
      if (r[3] > 0.98 && (!l2 || Math.hypot(l2.x - r[0], l2.y - r[1]) > 0.02)) v.trail.push({ x: r[0], y: r[1], t: now });
      while (v.trail.length && now - v.trail[0].t > 240) v.trail.shift();
      v.fs[0] = lerp(v.fs[0], v.face[0], 1 - Math.exp(-dt * 14));
      v.fs[1] = lerp(v.fs[1], v.face[1], 1 - Math.exp(-dt * 14));
    }
  }

  // ------------------------------------------------------------------ çizim
  function drawBackground() {
    const key = S.W + 'x' + S.H + '@' + S.dpr;
    if (!S.bgCache || S.bgCache.key !== key) {
      const oc = document.createElement('canvas');
      oc.width = Math.round(S.W * S.dpr); oc.height = Math.round(S.H * S.dpr);
      const real = ctx; ctx = oc.getContext('2d'); ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
      paintBackground(); ctx = real;
      S.bgCache = { key, canvas: oc };
    }
    ctx.drawImage(S.bgCache.canvas, 0, 0, S.W, S.H);
  }
  function paintBackground() {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, S.W, S.H);
    ctx.fillStyle = C.plus;
    const step = 46;
    for (let y = 0, r = 0; y < S.H + step; y += step, r++) {
      for (let x = (r % 2) * (step / 2); x < S.W + step; x += step) {
        ctx.fillRect(x - 5, y - 1, 10, 2); ctx.fillRect(x - 1, y - 5, 2, 10);
      }
    }
  }

  function introScale(x, y, now) {
    const t = (now - S.introT - (x + y) * 26) / 330;
    return t <= 0 ? 0 : easeOutBack(clamp(t, 0, 1));
  }

  function drawBoard(now) {
    const L = S.L, tile = S.tile, t = now / 1000;
    const half = tile * 0.5 - tile * 0.03, th = tile * 0.1, rad = tile * 0.16;
    // zemin: giriş animasyonu bitince karolar bir kez çizilip önbelleğe alınır
    const introDone = now - S.introT > 330 + (L.w + L.h) * 26 + 60;
    if (introDone) {
      const key = S.W + 'x' + S.H + '@' + S.dpr + '|' + tile + '|' + S.ox + '|' + S.oy;
      if (!S.tileCache || S.tileCache.key !== key) {
        const oc = document.createElement('canvas');
        oc.width = Math.round(S.W * S.dpr); oc.height = Math.round(S.H * S.dpr);
        const real = ctx; ctx = oc.getContext('2d'); ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
        drawTiles(now, half, th, rad); ctx = real;
        S.tileCache = { key, canvas: oc };
      }
      ctx.drawImage(S.tileCache.canvas, 0, 0, S.W, S.H);
    } else drawTiles(now, half, th, rad);
    drawBoardRest(now, t);
  }
  function drawTiles(now, half, th, rad) {
    const L = S.L;
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < L.h; y++) {
        for (let x = 0; x < L.w; x++) {
          if (L.wall[y][x]) continue;
          const s = introScale(x, y, now); if (s <= 0) continue;
          const c = cellCenter(x, y);
          ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(s, s);
          if (pass === 0) {
            ctx.fillStyle = C.shadow; rr(ctx, -half + th * 0.6, -half + th * 1.9, half * 2, half * 2, rad); ctx.fill();
          } else {
            ctx.fillStyle = C.edge; rr(ctx, -half, -half + th, half * 2, half * 2, rad); ctx.fill();
            ctx.fillStyle = (x + y) & 1 ? C.paper2 : C.paper; rr(ctx, -half, -half, half * 2, half * 2, rad); ctx.fill();
          }
          ctx.restore();
        }
      }
    }
  }
  function drawBoardRest(now, t) {
    const L = S.L, tile = S.tile;
    // başlangıç işareti
    {
      const s = cellCenter(L.start[0], L.start[1]);
      ctx.strokeStyle = rgba(C.ink, 0.22); ctx.lineWidth = 2; ctx.setLineDash([5, 6]);
      ctx.beginPath(); ctx.arc(s[0], s[1], tile * 0.3, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    }
    // plakalar
    for (const p of L.plates) {
      const s = introScale(p.x, p.y, now); if (s <= 0) continue;
      const a = S.plateAnim[HS.key(p.x, p.y)] || 0, col = DOOR_COL[p.id], c = cellCenter(p.x, p.y);
      const r = tile * 0.3, drop = a * tile * 0.045;
      ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(s, s);
      ctx.fillStyle = shade(col, 0.62); ctx.beginPath(); ctx.arc(0, tile * 0.075, r, 0, 6.283); ctx.fill();
      ctx.fillStyle = col; ctx.strokeStyle = C.ink; ctx.lineWidth = tile * 0.045;
      ctx.beginPath(); ctx.arc(0, tile * 0.075 - tile * 0.075 * (1 - a) + 0 - drop * 0, r, 0, 6.283); ctx.fill(); ctx.stroke();
      if (a < 0.95) {
        ctx.fillStyle = rgba(C.cream, 1 - a); ctx.beginPath(); ctx.arc(0, tile * 0.075 * a, r * 0.5, 0, 6.283); ctx.fill();
      }
      ctx.restore();
    }
    // kapılar
    for (const d of L.doors) {
      const s = introScale(d.x, d.y, now); if (s <= 0) continue;
      const o = S.doorAnim[HS.key(d.x, d.y)] || 0, col = DOOR_COL[d.id], c = cellCenter(d.x, d.y);
      const vertPassage = L.wall[d.y][d.x - 1] && L.wall[d.y][d.x + 1];
      ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(s, s);
      if (!vertPassage) ctx.rotate(Math.PI / 2);
      const hw = tile * 0.5 - tile * 0.05, th2 = tile * 0.34, post = tile * 0.12, lw = tile * 0.045;
      ctx.lineWidth = lw; ctx.strokeStyle = C.ink; ctx.lineJoin = 'round';
      const pw = (hw - post * 0.6) * (1 - easeInOut(o));
      if (pw > 1) {
        const yoff = tile * 0.05 * (1 - o);
        for (const side of [-1, 1]) {
          const x0 = side < 0 ? -hw + post * 0.6 : hw - post * 0.6 - pw;
          ctx.fillStyle = shade(col, 0.62); rr(ctx, x0, -th2 / 2 + tile * 0.06, pw, th2, th2 * 0.28); ctx.fill();
          ctx.fillStyle = col; rr(ctx, x0, -th2 / 2 - yoff * 0, pw, th2, th2 * 0.28); ctx.fill(); ctx.stroke();
          if (pw > tile * 0.16) { // çizgi dokusu
            ctx.save(); rr(ctx, x0, -th2 / 2, pw, th2, th2 * 0.28); ctx.clip();
            ctx.strokeStyle = rgba(C.ink, 0.28); ctx.lineWidth = tile * 0.035;
            for (let k = -2; k < 8; k++) { ctx.beginPath(); ctx.moveTo(x0 + k * tile * 0.16, th2 / 2); ctx.lineTo(x0 + k * tile * 0.16 + th2, -th2 / 2); ctx.stroke(); }
            ctx.restore();
          }
        }
      }
      // direkler
      ctx.lineWidth = lw; ctx.strokeStyle = C.ink; ctx.fillStyle = C.ink;
      rr(ctx, -hw, -tile * 0.24, post, tile * 0.48, post * 0.35); ctx.fill();
      rr(ctx, hw - post, -tile * 0.24, post, tile * 0.48, post * 0.35); ctx.fill();
      ctx.fillStyle = col;
      rr(ctx, -hw + post * 0.28, -tile * 0.17, post * 0.44, tile * 0.1, 1.5); ctx.fill();
      rr(ctx, hw - post * 0.72, -tile * 0.17, post * 0.44, tile * 0.1, 1.5); ctx.fill();
      ctx.restore();
    }
    // ışınlanma halkaları
    for (const p of L.portals) {
      const s = introScale(p.x, p.y, now); if (s <= 0) continue;
      const col = PORTAL_COL[p.id], c = cellCenter(p.x, p.y), R = tile * 0.35 * (1 + 0.04 * Math.sin(t * 3 + +p.id));
      ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(s, s);
      ctx.fillStyle = shade(col, 0.6); ctx.beginPath(); ctx.arc(0, tile * 0.06, R, 0, 6.283); ctx.fill();
      ctx.fillStyle = col; ctx.strokeStyle = C.ink; ctx.lineWidth = tile * 0.05;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fill(); ctx.stroke();
      // spiral
      ctx.strokeStyle = C.cream; ctx.lineWidth = tile * 0.045; ctx.lineCap = 'round';
      const dir = +p.id % 2 ? 1 : -1, ph = t * 2.2 * dir;
      ctx.beginPath();
      for (let a = 0; a <= 12.5; a += 0.25) {
        const rr2 = (a / 12.5) * R * 0.78, ang = a + ph;
        ctx[a ? 'lineTo' : 'moveTo'](Math.cos(ang) * rr2, Math.sin(ang) * rr2);
      }
      ctx.stroke(); ctx.lineCap = 'butt';
      ctx.restore();
    }
    // çıkış
    {
      const e = L.exit, s = introScale(e[0], e[1], now);
      if (s > 0) {
        const c = cellCenter(e[0], e[1]), R = tile * 0.36;
        ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(s, s);
        ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fill();
        ctx.strokeStyle = C.mustard; ctx.lineWidth = tile * 0.05; ctx.setLineDash([R * 0.5, R * 0.34]);
        ctx.save(); ctx.rotate(t * 0.8); ctx.beginPath(); ctx.arc(0, 0, R * 0.8, 0, 6.283); ctx.stroke(); ctx.restore();
        ctx.setLineDash([]);
        ctx.save(); ctx.rotate(-t * 0.6); ctx.fillStyle = C.mustard; starPath(ctx, R * 0.48, R * 0.17); ctx.fill(); ctx.restore();
        ctx.restore();
      }
    }
    // ipucu: hedef kare nabzı
    if (now < S.hintPulse) {
      const g = L.plan[Math.min(S.recs.length, L.plan.length - 1)];
      const cell = g === 'E' ? L.exit : g;
      const c = cellCenter(cell[0], cell[1]), k = (now % 900) / 900;
      ctx.strokeStyle = rgba(C.tomato, 1 - k); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(c[0], c[1], tile * (0.38 + 0.45 * k), 0, 6.283); ctx.stroke();
    }
  }

  function drawTrail(i, col, now) {
    const v = S.vis[i], tile = S.tile;
    for (const p of v.trail) {
      const age = (now - p.t) / 240, a = (1 - age) * (i === 0 ? 0.16 : 0.34);
      if (a <= 0) continue;
      ctx.fillStyle = i === 0 ? rgba(S.rivalDraw ? C.tomato : C.ink, a) : rgba(col, a);
      ctx.beginPath(); ctx.arc(S.ox + (p.x + 0.5) * tile, S.oy + (p.y + 0.5) * tile, tile * 0.27 * (1 - age * 0.45), 0, 6.283); ctx.fill();
    }
  }

  function drawEntity(i, now) {
    const v = S.vis[i], tile = S.tile, t = now / 1000;
    const isPlayer = i === 0;
    const r = renderedPos(i, now);
    let x = S.ox + (r[0] + 0.5) * tile, y = S.oy + (r[1] + 0.5) * tile;
    let sc = (v.appear > now ? 0 : easeOutBack(clamp((now - v.appear) / 360, 0, 1))) * r[3];
    if (sc <= 0.01) return;
    if (isPlayer && S.winT) {
      const pw = clamp((now - S.winT) / 520, 0, 1);
      sc *= 1 - easeInCubic(pw);
      const ec = cellCenter(S.L.exit[0], S.L.exit[1]);
      x = lerp(x, ec[0], easeInCubic(pw)); y = lerp(y, ec[1], easeInCubic(pw));
    }
    const dx = v.cx - v.px, dy = v.cy - v.py;
    let sx = 1, sy = 1, hop = 0;
    if (r[2] < 1 && (dx || dy) && !v.tp) {
      const k = Math.sin(Math.PI * r[2]);
      if (dx) { sx = 1 + 0.16 * k; sy = 1 - 0.12 * k; } else { sx = 1 - 0.12 * k; sy = 1 + 0.16 * k; }
      hop = k * tile * 0.07;
    }
    if (isPlayer && S.bump) {
      const bp = (now - S.bump.t0) / 190;
      if (bp >= 1) S.bump = null;
      else { const o = Math.sin(Math.PI * bp) * tile * 0.11; x += S.bump.dx * o; y += S.bump.dy * o; }
    }
    const bob = Math.sin(t * 2.3 + i * 1.7) * tile * (isPlayer ? 0.012 : 0.028);
    const rad = tile * 0.31;
    const col = isPlayer ? C.ink : GHOST_COL[(i - 1) % GHOST_COL.length];
    drawTrail(i, col, now);

    ctx.save();
    ctx.translate(x, y - hop + bob);
    ctx.scale(sc * sx, sc * sy);
    // gölge
    ctx.fillStyle = rgba(C.ink, 0.2);
    ctx.beginPath(); ctx.ellipse(tile * 0.03, rad * 1.04 + hop / Math.max(sc, 0.2) + bob * -1, rad * 0.85, rad * 0.24, 0, 0, 6.283); ctx.fill();
    ctx.lineWidth = tile * 0.05; ctx.strokeStyle = C.ink; ctx.lineJoin = 'round';
    if (isPlayer) {
      ctx.fillStyle = S.rivalDraw ? C.tomato : C.ink; ctx.beginPath(); ctx.arc(0, 0, rad, 0, 6.283); ctx.fill();
      if (S.rivalDraw) ctx.stroke();
    } else {
      ctx.fillStyle = col; ghostPath(ctx, rad); ctx.fill(); ctx.stroke();
      ctx.fillStyle = rgba('#ffffff', 0.45); ctx.beginPath(); ctx.ellipse(-rad * 0.42, -rad * 0.55, rad * 0.2, rad * 0.12, -0.6, 0, 6.283); ctx.fill();
    }
    // gözler
    const blink = (t + i * 1.3) % 3.6 < 0.12 ? 0.15 : 1;
    const ex = rad * 0.38, ey = isPlayer ? -rad * 0.06 : -rad * 0.1, er = rad * 0.2;
    const lx = v.fs[0] * rad * 0.13, ly = v.fs[1] * rad * 0.1;
    for (const sgn of [-1, 1]) {
      if (isPlayer) {
        ctx.fillStyle = C.cream; ctx.beginPath(); ctx.ellipse(sgn * ex, ey, er * 1.15, er * 1.35 * blink, 0, 0, 6.283); ctx.fill();
        ctx.fillStyle = C.ink; ctx.beginPath(); ctx.ellipse(sgn * ex + lx, ey + ly, er * 0.6, er * 0.75 * blink, 0, 0, 6.283); ctx.fill();
      } else {
        ctx.fillStyle = C.ink; ctx.beginPath(); ctx.ellipse(sgn * ex + lx, ey + ly, er * 0.8, er * 1.05 * blink, 0, 0, 6.283); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFX(now) {
    for (const r of S.rings) {
      const k = (now - r.t0) / r.dur;
      ctx.strokeStyle = rgba(r.color, 1 - k);
      ctx.lineWidth = r.width * (1 - k * 0.6);
      ctx.beginPath(); ctx.arc(r.x, r.y, lerp(r.r0, r.r1, easeOutCubic(k)), 0, 6.283); ctx.stroke();
    }
    for (const p of S.particles) {
      const a = clamp(p.life / p.max * 1.6, 0, 1);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = a;
      ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawRival(now) {
    // rakibin panosu (üst yarı) ve ortadaki ayraç
    withBoard(S.bot, () => {
      S.rivalDraw = true;
      ctx.save();
      drawBoard(now);
      for (let i = S.vis.length - 1; i >= 1; i--) drawEntity(i, now);
      if (S.vis.length) drawEntity(0, now);
      ctx.restore();
      S.rivalDraw = false;
    });
    const y = S.divY, W = S.W;
    ctx.fillStyle = C.ink; ctx.fillRect(14, y - 1, W - 28, 2);
    const total = totalMoves();
    ctx.font = '800 12px ' + SANS; ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const l1 = 'RAKİP';
    ctx.fillStyle = C.ink; rr(ctx, 14, y - 11, ctx.measureText(l1).width + 16, 22, 11); ctx.fill();
    ctx.fillStyle = C.tomato; ctx.fillText(l1, 22, y + 0.5);
    ctx.textAlign = 'right';
    const l2 = 'SEN  ' + total;
    const w2 = ctx.measureText(l2).width + 16;
    ctx.fillStyle = C.ink; rr(ctx, W - 14 - w2, y - 11, w2, 22, 11); ctx.fill();
    ctx.fillStyle = C.mustard; ctx.fillText(l2, W - 22, y + 0.5);
    ctx.textAlign = 'center'; ctx.font = '700 11px ' + SANS; ctx.fillStyle = C.sage;
    const tw = ctx.measureText('az adımla bitir').width + 12;
    ctx.fillStyle = C.bg; ctx.fillRect(W / 2 - tw / 2, y - 8, tw, 16);
    ctx.fillStyle = C.sage; ctx.fillText('az adımla bitir', W / 2, y + 0.5);
    ctx.textBaseline = 'alphabetic';
  }

  function draw(now) {
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    drawBackground();
    if (S.inGame && S.L) {
      ctx.save();
      if (S.shake) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
      if (S.bot) drawRival(now);
      drawBoard(now);
      for (let i = S.vis.length - 1; i >= 1; i--) drawEntity(i, now);
      if (S.vis.length) drawEntity(0, now);
      drawFX(now);
      ctx.restore();
      ctx.font = '700 13px ' + SANS; ctx.textAlign = 'center'; ctx.fillStyle = C.sage;
      ctx.fillText('Adım ' + S.sim.t, S.W / 2, S.labelY);
    }
  }

  // ------------------------------------------------------------------ ana döngü
  let last = performance.now(), lastDraw = 0;
  // Hareket yokken (yalnızca hayaletlerin hafif sallanması) 30 fps yeter: pil ve ısınma için
  function isBusy(now) {
    if (!S.inGame || !S.L) return false;
    if (S.queue.length || S.particles.length || S.rings.length || S.bump || S.shake || S.winT) return true;
    if (now - S.introT < 1400 || now < S.hintPulse) return true;
    for (let i = 0; i < S.vis.length; i++) if (now - S.vis[i].t0 < S.vis[i].dur + 60 || S.vis[i].appear > now - 400) return true;
    if (S.bot) { const b = S.bot; if (b.dropAt) return true; for (let i = 0; i < b.vis.length; i++) if (now - b.vis[i].t0 < b.vis[i].dur + 60 || b.vis[i].appear > now - 400) return true; }
    return false;
  }
  function frame(now) {
    const dt = Math.min(50, now - last); last = now; S.now = now;
    update(now, dt);
    if (isBusy(now) || now - lastDraw >= 30) { draw(now); lastDraw = now; }
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ başlat
  layout();
  showHome();
  requestAnimationFrame(frame);

  // Hata ayıklama / otomatik test için
  window.__hs = {
    S, LV, save, enqueue, loadLevel, startLevel, showHome, showLevels,
    bench(n) { const t0 = performance.now(); for (let i = 0; i < n; i++) { const t = performance.now(); update(t, 16); draw(t); } return (performance.now() - t0) / n; },
    autoplay(li) {
      if (li != null) startLevel(li);
      const sol = HS.solvePlan(S.L, S.L.plan);
      sol.rounds.forEach((moves, r) => {
        moves.forEach((m) => S.queue.push(m));
        if (r < sol.rounds.length - 1) S.queue.push('drop');
      });
      return sol.rounds.map((r) => r.length);
    },
  };
})();
