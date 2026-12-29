/* The living figure.
   It starts as identical squares and learns only from how one visitor moves.
   Nothing is sent anywhere, and nothing is kept unless the visitor asks. */
(() => {
  'use strict';
  if (document.documentElement.classList.contains('still')) return; // an older browser keeps the fixed picture

  // The three pictures, one character for each square.
  const CENTAUR = [
    '............................#####...........',
    '..........................#########.........',
    '..........................#########.........',
    '.........................###########........',
    '.........................###########........',
    '.........................###########........',
    '.........................###########........',
    '.........................###########........',
    '..........................#########.........',
    '..........................#########.........',
    '............................#####...........',
    '............................................',
    '............................................',
    '............................################',
    '..........................#################.',
    '.........................#################..',
    '.........................################...',
    '........................###########.........',
    '........................###########.........',
    '........................##########..........',
    '........................##########..........',
    '........................##########..........',
    '........................##########..........',
    '.......######...........##########..........',
    '....#######################################.',
    '...#########################################',
    '..##########################################',
    '.#####....##################################',
    '#####......################################.',
    '####........########################..#####.',
    '####........########################..#####.',
    '####.........#######################..#####.',
    '####.........#######################..#####.',
    '####........#########.##############.#####..',
    '####........#########....###########.#####..',
    '####........########.........#######.#####..',
    '.###.......########...........######.####...',
    '.###.......########...........######........',
    '..#........#######............######........',
    '..........#######.............######........',
    '..........#######.............######........',
    '.........#######..............######........',
    '.........#######..............######........',
    '........#######...............######........',
    '........#######...............######........',
    '.......########...............#######.......',
    '.......########...............#######.......'
  ];
  const MACHINE = [
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '..........########################..........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##################....####.........',
    '.........##################.oo.####.........',
    '.........##################.oo.####.........',
    '.........##################....####.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '.........##########################.........',
    '..................########..................',
    '..................########..................',
    '..................########..................',
    '############################################',
    '############################################',
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '............................................',
    '............................................'
  ];
  const SMALL = [
    '.........##...',
    '........####..',
    '........####..',
    '.........##...',
    '..............',
    '.........#####',
    '........####..',
    '........###...',
    '..##...####...',
    '.#############',
    '##..##########',
    '#...##########',
    '#...##...#.##.',
    '...##....#..#.',
    '...##....##...',
    '..##.....##...'
  ];

  const COLS = CENTAUR[0].length;
  const ROWS = CENTAUR.length;
  const PAD = 1.2; // room for shapes that grow past the edge

  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const blend = (a, b, t) => a + (b - a) * t;

  // Fixed, repeatable values, so the same movements always give the same figure.
  const grain = (i) => {
    const n = Math.sin((i + 1) * 127.1) * 43758.5453;
    return n - Math.floor(n);
  };

  const squares = (rows) => rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === '.' ? [] : [{ x: x + .5, y: y + .5, light: c === 'o' }])));

  /* ---------- one figure ---------- */

  class Figure {
    constructor() {
      this.cells = squares(CENTAUR).map(({ x, y }, i) => ({ x, y, g: grain(i), shown: 0 }));
      this.reset();
    }

    reset() {
      for (const c of this.cells) {
        c.know = 0;   // how much this square has learned, 0 to 1
        c.care = 0;   // how much attention it has had, 0 to 1
        c.pace = 0;   // slow 0, quick 1
        c.ax = 0;     // direction, held as a doubled angle so that
        c.ay = 0;     // left and right count as the same line
      }
    }

    // One small movement at x, y (in squares) towards dx, dy.
    learn(x, y, dx, dy, pace, reach, strength) {
      const a = 2 * Math.atan2(dy, dx);
      const cx = Math.cos(a), cy = Math.sin(a);
      for (const c of this.cells) {
        const d = ((c.x - x) ** 2 + (c.y - y) ** 2) / (reach * reach);
        if (d >= 1) continue;
        const k = strength * (1 - d) * (1 - d);
        const mix = c.know < .02 ? 1 : clamp(k * 1.6, 0, 1) * (1 - .85 * c.know);
        c.pace += (pace - c.pace) * mix;
        c.ax += (cx - c.ax) * mix;
        c.ay += (cy - c.ay) * mix;
        c.know += (1 - c.know) * clamp(k, 0, 1);
        c.care = clamp(c.care + k * .09, 0, 1);
      }
    }

    get learned() {
      return this.cells.reduce((n, c) => n + c.know, 0) / this.cells.length;
    }

    // Ease what is shown towards what is known. Returns true while moving.
    settle(rate) {
      let moving = false;
      for (const c of this.cells) {
        const gap = c.know - c.shown;
        if (Math.abs(gap) > .004) { c.shown += gap * rate; moving = true; } else c.shown = c.know;
      }
      return moving;
    }
  }

  // Draw a list of squares. Each one is square until it has learned something.
  const drawAll = (ctx, list, u, left, top, { base, blooms }) => {
    ctx.fillStyle = base;
    ctx.beginPath();
    for (const c of list) {
      const s = .43 * u * (c.s ?? 1) * (1 - c.shown * .85);
      if (s < .2) continue;
      ctx.roundRect(left + (c.x + PAD) * u - s, top + (c.y + PAD) * u - s, s * 2, s * 2, s * c.shown);
    }
    ctx.fill();
    const home = ctx.getTransform();
    for (const c of list) {
      const e = clamp((c.shown - .08) / .6, 0, 1), size = .46 * u * (c.s ?? 1);
      if (e <= 0 || size < .2) continue;
      const grow = e * (2 - e);
      const line = Math.hypot(c.ax, c.ay);
      const long = size * grow * (1 + c.pace * line * 1.7 + c.care * .45);
      const wide = size * grow * (1 - c.pace * line * .28 + c.care * .45) * (.8 + c.g * .35);
      ctx.fillStyle = blooms[clamp(Math.floor((c.pace + (c.g - .5) * .2) * blooms.length), 0, blooms.length - 1)];
      ctx.translate(left + (c.x + PAD) * u, top + (c.y + PAD) * u);
      ctx.rotate(Math.atan2(c.ay, c.ax) / 2);
      ctx.beginPath();
      ctx.roundRect(-long, -wide, long * 2, wide * 2, Math.min(long, wide));
      ctx.fill();
      ctx.setTransform(home);
    }
  };

  const figure = new Figure();

  /* ---------- other people, each with a way of moving of their own ---------- */

  const person = (n) => {
    const f = new Figure();
    let k = n * 31;
    const any = () => grain(++k);
    const pace = (n * .37) % 1; // from slow to quick
    let x = any() * COLS, y = any() * ROWS;
    for (let s = 0; s < 9; s++) {
      const tx = any() * COLS, ty = any() * ROWS, bend = (any() - .5) * 20;
      const p = clamp(pace + (any() - .5) * .5, 0, 1);
      let px = x, py = y;
      for (let i = 1; i <= 18; i++) {
        const t = i / 18;
        const nx = blend(x, tx, t) + Math.sin(t * Math.PI) * bend, ny = blend(y, ty, t) - Math.sin(t * Math.PI) * bend;
        f.learn(nx, ny, nx - px, ny - py, p, 6.5, .5);
        px = nx; py = ny;
      }
      x = tx; y = ty;
    }
    f.settle(1);
    return f;
  };

  /* ---------- a machine, then a centaur, then a community ---------- */

  // The same squares make all three pictures. Each square is given a place in
  // each picture, matched from left to right so that they travel together.
  const places = (() => {
    const along = (p) => p.x + p.y * .35;
    const total = figure.cells.length;
    const rank = figure.cells.map((c, i) => [along(c), i]).sort((a, b) => a[0] - b[0]).map((r) => r[1]);
    const seat = (spots) => {
      const list = [...spots].sort((a, b) => along(a) - along(b)), out = [];
      let was = -1;
      rank.forEach((cell, r) => {
        const n = Math.floor(r * list.length / total);
        out[cell] = { ...list[n], s: n === was ? 0 : list[n].s ?? 1 };
        was = n;
      });
      return out;
    };

    const small = squares(SMALL), p = .86, w = 14 * p, h = 16 * p;
    const seats = [[.5, 0], [1.5, 0], [0, 1], [1, 1], [2, 1], [.5, 2], [1.5, 2]].map(([i, j]) => [i * (COLS - w) / 2, j * (ROWS - h) / 2]);
    const many = seats.flatMap(([x, y], who) => small.map((c) => ({ x: x + c.x * p, y: y + c.y * p, s: p, who })));
    // what they choose to share travels between neighbours
    const links = [];
    seats.forEach(([ax, ay], i) => seats.forEach(([bx, by], j) => {
      const far = Math.hypot(bx - ax, by - ay);
      if (j <= i || far > 20) return;
      for (let d = 0; d < far; d += 1.5) {
        const x = ax + w * .55 + (bx - ax) * d / far, y = ay + h * .62 + (by - ay) * d / far;
        if (many.every((c) => Math.hypot(c.x - x, c.y - y) > 1.15)) links.push({ x, y, s: .5, who: -1 });
      }
    }));
    return { machine: seat(squares(MACHINE)), community: seat([...many, ...links]) };
  })();

  const people = [...Array(7)].map((_, i) => ({ pace: [.1, .95, .5, 0, .85, .45, .05][i], a: grain(i + 40) * 6.28 }));
  const stagelook = figure.cells.map((c) => ({ g: c.g }));

  const drawStages = (v) => {
    const from = Math.min(1, Math.floor(v.q)), t = v.q - from;
    figure.cells.forEach((c, i) => {
      const k = clamp(t * 1.55 - c.g * .55, 0, 1), e = k * k * (3 - 2 * k), o = stagelook[i];
      const m = places.machine[i], n = places.community[i];
      const mine = n.who === 3, them = people[n.who];
      const lone = m.light ? { shown: 1, pace: 0, ax: 0, ay: 0, care: 0 } : { shown: 0, pace: c.pace, ax: c.ax, ay: c.ay, care: 0 };
      const all = mine ? { shown: c.shown, pace: c.pace, ax: c.ax * .3, ay: c.ay * .3, care: 0 }
        : n.who === -1 ? { shown: 1, pace: .5, ax: 0, ay: 0, care: .3 }
          : { shown: .95, pace: clamp(them.pace + (c.g - .5) * .3, 0, 1), ax: Math.cos(them.a) * .3, ay: Math.sin(them.a) * .3, care: 0 };
      const [a, b] = from ? [{ ...c, s: 1 }, { ...all, x: n.x, y: n.y, s: n.s }] : [{ ...lone, x: m.x, y: m.y, s: m.s }, { ...c, s: 1 }];
      for (const key of ['x', 'y', 's', 'shown', 'pace', 'ax', 'ay', 'care']) o[key] = blend(a[key], b[key], e);
      const lift = Math.sin(e * Math.PI) * (c.g - .5) * 9;
      o.x += lift; o.y -= Math.abs(lift);
    });
    drawAll(v.ctx, stagelook, v.unit, 0, 0, v.colours);
  };

  /* ---------- needles that come to point the same way ---------- */

  const heading = { x: 1, y: 0, tx: 1, ty: 0 };
  const drawNeedles = (v) => {
    const { ctx, unit: u } = v;
    const start = [-2.3, 2.6, 1.35][v.set];
    const to = Math.atan2(heading.y, heading.x);
    for (let j = 0; j < v.rows; j++) for (let i = 0; i < v.cols; i++) {
      const g = grain(v.set * 97 + j * v.cols + i);
      const k = clamp(v.q * 1.6 - (i / v.cols) * .4 - g * .2, 0, 1), e = k * k * (3 - 2 * k);
      const a0 = start + (g - .5) * 1.7;
      let turn = (to - a0) % (2 * Math.PI);
      if (turn > Math.PI) turn -= 2 * Math.PI; else if (turn < -Math.PI) turn += 2 * Math.PI;
      ctx.save();
      ctx.translate((i + .5) * u, (j + .5) * u);
      ctx.rotate(a0 + turn * e);
      ctx.fillStyle = v.colours.base;
      ctx.beginPath(); ctx.moveTo(-.4 * u, 0); ctx.lineTo(0, -.17 * u); ctx.lineTo(0, .17 * u); ctx.fill();
      ctx.fillStyle = v.colours.blooms[0];
      ctx.beginPath(); ctx.moveTo(.44 * u, 0); ctx.lineTo(0, -.17 * u); ctx.lineTo(0, .17 * u); ctx.fill();
      ctx.restore();
    }
  };

  /* ---------- the page ---------- */

  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // Every canvas on the page shows the same visitor.
  const views = [...document.querySelectorAll('canvas[data-show]')].map((canvas) => ({
    canvas, ctx: canvas.getContext('2d'), kind: canvas.dataset.show, set: +canvas.dataset.set || 0, near: false, stale: true, q: 0
  }));
  const steps = [...document.querySelectorAll('[data-step]')];

  const measure = (v) => {
    const width = v.canvas.clientWidth;
    if (!width) return;
    const sharp = Math.min(devicePixelRatio || 1, 2);
    let height;
    if (v.kind === 'needles') {
      v.cols = 9; v.rows = 6; v.unit = width / v.cols; height = v.unit * v.rows;
    } else if (v.kind === 'people') {
      v.count = width > 700 ? 8 : 4; v.unit = width / v.count / (COLS + 2 * PAD + 3); height = v.unit * (ROWS + 2 * PAD);
      v.crowd = null;
    } else {
      v.unit = width / (COLS + 2 * PAD); height = v.unit * (ROWS + 2 * PAD);
    }
    v.canvas.width = Math.round(width * sharp);
    v.canvas.height = Math.round(height * sharp);
    v.sharp = sharp;
    const css = getComputedStyle(v.canvas);
    const colour = (name) => css.getPropertyValue(name).trim();
    v.colours = { base: colour('--square'), blooms: [colour('--slow'), colour('--steady'), colour('--quick')] };
    v.stale = true;
  };

  const drawPeople = (v) => {
    const { ctx, unit: u, count } = v, each = (COLS + 2 * PAD + 3) * u, mine = Math.round(count * .6);
    if (!v.crowd) {
      const c = v.crowd = document.createElement('canvas');
      c.width = v.canvas.width; c.height = v.canvas.height;
      const x = c.getContext('2d');
      x.scale(v.sharp, v.sharp);
      for (let i = 0; i < count; i++) if (i !== mine) drawAll(x, person(i + 1).cells, u, i * each + 1.5 * u, 0, v.colours);
    }
    ctx.drawImage(v.crowd, 0, 0, v.canvas.width / v.sharp, v.canvas.height / v.sharp);
    drawAll(ctx, figure.cells, u, mine * each + 1.5 * u, 0, v.colours);
  };

  const paint = (v) => {
    if (!v.colours) return;
    v.ctx.setTransform(1, 0, 0, 1, 0, 0);
    v.ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
    v.ctx.scale(v.sharp, v.sharp);
    if (v.kind === 'stages') drawStages(v);
    else if (v.kind === 'needles') drawNeedles(v);
    else if (v.kind === 'people') drawPeople(v);
    else drawAll(v.ctx, figure.cells, v.unit, 0, 0, v.colours);
    v.stale = false;
  };

  // Where the page has been read to, for the pictures that change with it.
  const place = (v) => {
    if (v.kind === 'needles') {
      const r = v.canvas.getBoundingClientRect();
      const q = clamp((innerHeight * .92 - r.top) / (innerHeight * .5), 0, 1);
      return calm.matches ? 1 : q;
    }
    if (v.kind === 'stages') {
      const box = v.canvas.getBoundingClientRect();
      const wide = matchMedia('(min-width: 761px)').matches;
      const line = wide ? innerHeight / 2 : (Math.max(0, box.bottom) + innerHeight) / 2;
      const mids = steps.map((s) => { const r = s.getBoundingClientRect(); return r.top + r.height / 2; });
      let q = 0;
      for (let i = 0; i < mids.length - 1; i++) q += clamp((line - mids[i]) / (mids[i + 1] - mids[i]) * 1.7 - .35, 0, 1);
      return calm.matches ? Math.round(q) : q;
    }
    return 0;
  };

  // The word "yours" takes its shape from five bands of the figure.
  const word = document.querySelector('[data-yours]');
  const letters = [];
  if (word) {
    const title = word.closest('h1');
    title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
    const text = word.textContent;
    word.textContent = '';
    for (const l of text) {
      const s = document.createElement('span');
      s.textContent = l;
      word.append(s);
      letters.push(s);
    }
  }

  const reflect = () => {
    let total = 0;
    const bands = letters.map(() => ({ n: 0, know: 0, pace: 0 }));
    for (const c of figure.cells) {
      total += c.shown;
      const b = bands[Math.min(bands.length - 1, Math.floor(c.x / COLS * bands.length))];
      if (b) { b.n++; b.know += c.shown; b.pace += c.pace * c.shown; }
    }
    bands.forEach((b, i) => {
      const know = Math.min(1, b.know / b.n * 1.5);
      const pace = b.know ? b.pace / b.know : 0;
      const width = clamp(Math.round(74 + know * (pace * 76 - 14)), 58, 126);
      if (letters[i].w !== width) { letters[i].w = width; letters[i].style.fontStretch = width + '%'; }
    });
    const learned = clamp(total / figure.cells.length * 1.6, 0, 1).toFixed(2);
    if (learned !== reflect.was) root.style.setProperty('--learned', reflect.was = learned);
  };

  let running = false;
  const frame = () => {
    const learning = figure.settle(calm.matches ? 1 : .14);
    const hx = heading.tx - heading.x, hy = heading.ty - heading.y;
    const turning = Math.hypot(hx, hy) > .01;
    if (turning) { heading.x += hx * (calm.matches ? 1 : .09); heading.y += hy * (calm.matches ? 1 : .09); }
    let moving = learning;
    for (const v of views) {
      if (!v.near) { v.stale = v.stale || learning || turning; continue; }
      const gap = place(v) - v.q;
      const going = Math.abs(gap) > .002;
      if (going) v.q += gap * (calm.matches ? 1 : .16);
      const needles = v.kind === 'needles';
      if (v.stale || going || (needles ? turning : learning)) paint(v);
      moving = moving || going || (needles && turning);
    }
    if (learning || !reflect.was) reflect();
    if (moving) requestAnimationFrame(frame); else running = false;
  };
  const wake = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

  /* ---------- learning from the visitor ---------- */

  let last = null;   // the last point, on the figure
  let at = { x: .5, y: .5 };
  let pace = 0;

  // Walk from the last point to this one in short steps.
  const follow = (x, y, speed, reach, strength) => {
    pace += (clamp(speed, 0, 1) - pace) * .35;
    if (last) {
      const dx = x - last.x, dy = y - last.y;
      const far = Math.hypot(dx, dy);
      const count = Math.min(60, Math.ceil(far / .8));
      if (far > .05) for (let i = 1; i <= count; i++) {
        figure.learn(last.x + dx * i / count, last.y + dy * i / count, dx, dy, pace, reach, strength * Math.min(1, far / count / .8));
      }
    }
    last = { x, y };
    wake();
  };

  let seen = 0;
  const point = (px, py, time) => {
    const fx = px / innerWidth, fy = py / innerHeight;
    const gap = Math.max(4, time - seen);
    const dx = (fx - at.x) * innerWidth, dy = (fy - at.y) * innerHeight, far = Math.hypot(dx, dy);
    at = { x: fx, y: fy };
    if (gap > 400) last = null;
    else if (far > 2) {
      const k = Math.min(.5, far / 60), n = Math.hypot(blend(heading.tx, dx / far, k), blend(heading.ty, dy / far, k)) || 1;
      heading.tx = blend(heading.tx, dx / far, k) / n; heading.ty = blend(heading.ty, dy / far, k) / n;
    }
    seen = time;
    const over = views.find((v) => {
      if (!v.near || v.kind === 'people' || v.kind === 'needles') return false;
      const r = v.box = v.canvas.getBoundingClientRect();
      return px > r.left && px < r.right && py > r.top && py < r.bottom;
    });
    if (over) follow((px - over.box.left) / over.unit - PAD, (py - over.box.top) / over.unit - PAD, far / gap / 2.4, 5, .32);
    else follow(fx * COLS, fy * ROWS, far / gap / 2.4, 7, .1);
  };

  addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') point(e.clientX, e.clientY, e.timeStamp); }, { passive: true });
  addEventListener('touchstart', (e) => { last = null; seen = e.timeStamp; at = { x: e.touches[0].clientX / innerWidth, y: e.touches[0].clientY / innerHeight }; }, { passive: true });
  addEventListener('touchmove', (e) => point(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp), { passive: true });

  // Reading counts too. Each scroll draws down the figure, and each pause
  // sends the next stroke somewhere new.
  let top = scrollY, stopped = 0, sway = 0;
  addEventListener('scroll', (e) => {
    const gap = Math.max(8, e.timeStamp - stopped);
    const far = scrollY - top;
    if (gap > 250) { sway += Math.min(gap, 4000) / 900; last = null; }
    sway += Math.abs(far) / 900;
    const room = Math.max(1, root.scrollHeight - innerHeight);
    follow((.5 + .5 * Math.sin(sway)) * COLS, ((scrollY / room * 5) % 1) * ROWS, Math.abs(far) / gap / 3.2, 5.4, .1);
    top = scrollY; stopped = e.timeStamp;
  }, { passive: true });

  addEventListener('focusin', (e) => {
    const r = e.target.getBoundingClientRect();
    point(r.left + r.width / 2, r.top + r.height / 2, e.timeStamp);
  });

  /* ---------- what the visitor can do with it ---------- */

  const KEY = 'sentaural_figure_a';
  const status = document.querySelector('[data-status]');
  const button = (name) => document.querySelector(`[data-do="${name}"]`);
  const say = (text) => { if (status) status.textContent = text; };
  const store = {
    read() { try { return localStorage.getItem(KEY); } catch { return null; } },
    write(text) { try { localStorage.setItem(KEY, text); return true; } catch { return false; } },
    clear() { try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } }
  };

  // Each square becomes five characters.
  const pack = () => figure.cells.map((c) => [c.know, c.care, c.pace, (c.ax + 1) / 2, (c.ay + 1) / 2]
    .map((n) => String.fromCharCode(48 + Math.round(clamp(n, 0, 1) * 70))).join('')).join('');
  const unpack = (text) => {
    if (!text || text.length !== figure.cells.length * 5) return false;
    const n = (i) => clamp((text.charCodeAt(i) - 48) / 70, 0, 1);
    figure.cells.forEach((c, i) => {
      i *= 5;
      c.know = n(i); c.care = n(i + 1); c.pace = n(i + 2); c.ax = n(i + 3) * 2 - 1; c.ay = n(i + 4) * 2 - 1;
    });
    return true;
  };

  let remembered = false;
  const remember = (on) => {
    remembered = on;
    if (button('remember')) button('remember').textContent = on ? 'Forget me' : 'Remember me on this device';
  };

  const save = async () => {
    await document.fonts.ready;
    const w = 2000, h = 2400, c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = w; c.height = h;
    const css = getComputedStyle(root), colour = (name) => css.getPropertyValue(name).trim();
    x.fillStyle = colour('--paper'); x.fillRect(0, 0, w, h);
    const u = 1800 / (COLS + 2 * PAD);
    drawAll(x, figure.cells, u, 100, 110, { base: colour('--square'), blooms: [colour('--slow'), colour('--steady'), colour('--quick')] });
    x.save();
    x.translate(130, 2172); x.scale(.62, .62);
    document.querySelectorAll('.logo svg > *').forEach((el) => {
      x.fillStyle = getComputedStyle(el).fill;
      if (el.tagName === 'circle') { x.beginPath(); x.arc(+el.getAttribute('cx'), +el.getAttribute('cy'), +el.getAttribute('r'), 0, 7); x.fill(); } else x.fill(new Path2D(el.getAttribute('d')));
    });
    x.restore();
    x.fillStyle = colour('--ink'); x.font = '800 84px Anybody, sans-serif'; x.fontStretch = 'semi-condensed'; x.textBaseline = 'alphabetic';
    x.fillText('Sentaural', 282, 2266);
    x.font = '500 46px Anybody, sans-serif'; x.textAlign = 'right';
    x.fillText('AI that becomes yours', w - 130, 2266);
    c.toBlob((blob) => {
      if (!blob) return say('Your browser could not make the picture.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'my_sentaural.png';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 20000);
      say('Your picture is ready. Look in your downloads.');
    }, 'image/png');
  };

  button('save')?.addEventListener('click', save);
  button('remember')?.addEventListener('click', () => {
    if (remembered) { store.clear(); remember(false); say('Forgotten. Nothing is kept on this device.'); }
    else if (store.write(pack())) { remember(true); say('Kept in this browser only. Your figure will be here when you come back.'); }
    else say('This browser does not allow pages to remember anything.');
  });
  button('again')?.addEventListener('click', () => {
    figure.reset(); last = null; store.clear(); remember(false);
    say('A fresh start. Everything it had learned is gone.');
    wake();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && remembered) store.write(pack()); });

  if (unpack(store.read())) {
    remember(true);
    const hint = document.querySelector('[data-hint]');
    if (hint) hint.textContent = 'Welcome back. It still knows you.';
  }

  /* ---------- start ---------- */

  const seenBy = new IntersectionObserver((list) => {
    for (const entry of list) views.find((v) => v.canvas === entry.target).near = entry.isIntersecting;
    wake();
  }, { rootMargin: '100px' });
  const sized = new ResizeObserver((list) => {
    for (const entry of list) measure(views.find((v) => v.canvas === entry.target));
    wake();
  });
  for (const v of views) { measure(v); seenBy.observe(v.canvas); sized.observe(v.canvas); }
  reflect();
})();
