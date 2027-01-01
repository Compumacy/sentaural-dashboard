/* Lines that bend to you.
   Straight lines, the same for everyone, that keep the shape of one visitor's
   movement. Nothing is sent anywhere, and nothing is kept unless the visitor asks. */
(() => {
  'use strict';
  if (document.documentElement.classList.contains('still')) return; // an older browser keeps the fixed picture

  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const blend = (a, b, t) => a + (b - a) * t;
  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const grain = (i) => { const n = Math.sin((i + 1) * 127.1) * 43758.5453; return n - Math.floor(n); };

  /* ---------- the drawings ---------- */

  const outline = (text) => (text ? text.split('|').map((line) => {
    const n = line.split(' ').map(Number), out = [];
    let x = 0, y = 0;
    for (let i = 0; i < n.length; i += 2) { x += n[i]; y += n[i + 1]; out.push([x / 10, y / 10]); }
    return out;
  }) : []);
  const SHAPES = Object.fromEntries(Object.entries(window.SentauralShapes).map(([name, s]) => [name, {
    edge: outline(s.edge), ridges: outline(s.ridges), rings: outline(s.rings), skin: outline(s.skin),
    lift: s.lift.map((r) => [...r].map((c) => (c.charCodeAt(0) - 48) / 60))
  }]));

  // How far a straight line rises as it passes a drawing.
  const rise = (grid, x, y) => {
    const gx = (x + 60) / 10, gy = (y + 60) / 10, i = Math.floor(gx), j = Math.floor(gy);
    if (i < 0 || j < 0 || j + 1 >= grid.length || i + 1 >= grid[0].length) return 0;
    const a = ease(gx - i), b = ease(gy - j);
    return blend(blend(grid[j][i], grid[j][i + 1], a), blend(grid[j + 1][i], grid[j + 1][i + 1], a), b);
  };

  /* ---------- what a visitor leaves behind ---------- */

  const CELL = 5, X0 = -420, Y0 = -90, NX = 173, NY = 78;

  class Print {
    constructor() {
      const n = NX * NY;
      this.u = new Float32Array(n); this.v = new Float32Array(n);   // where each point was moved
      this.su = new Float32Array(n); this.sv = new Float32Array(n); // the same, eased for drawing
      this.know = new Float32Array(n);
      this.live = new Uint8Array(n);                                 // only the parts someone has touched
      this.list = [];
    }

    touch(q) {
      if (this.live[q] === 2) return;
      this.live[q] = 2; this.list.push(q);
      for (const n of [q - 1, q + 1, q - NX, q + NX, q - NX - 1, q - NX + 1, q + NX - 1, q + NX + 1]) this.live[n] = this.live[n] || 1;
    }

    // Drag, like a finger through wet paint. Slow movement also turns the lines.
    // Early impressions last: the more a place knows, the less it changes.
    learn(x, y, dx, dy, pace, turn, reach, strength) {
      const far = Math.hypot(dx, dy) || 1, ux = dx / far, uy = dy / far, slow = 1 - pace, room = reach + 40;
      const from = Math.max(1, Math.floor((x - room - X0) / CELL)), to = Math.min(NX - 1, Math.ceil((x + room - X0) / CELL));
      for (let j = 1; j < NY - 1; j++) {
        const ny = Y0 + j * CELL;
        if (Math.abs(ny - y) > room) continue;
        for (let i = from; i < to; i++) {
          const q = j * NX + i;
          const px = X0 + i * CELL + this.u[q] - x, py = ny + this.v[q] - y;
          const d = (px * px + py * py) / (reach * reach);
          if (d >= 1) continue;
          const f = (1 - d) * (1 - d) * strength * (1 - .6 * this.know[q]);
          const held = Math.hypot(this.u[q], this.v[q]);
          const outward = held > .1 ? (this.u[q] * ux + this.v[q] * uy) / held : 0;
          const give = outward > 0 ? clamp(1 - held / 26, 0, 1) : 1;
          this.u[q] += (ux * far * f * (.35 + pace * .5) - py * turn * slow * f * .05) * give;
          this.v[q] += (uy * far * f * (.35 + pace * .5) + px * turn * slow * f * .05) * give;
          this.know[q] = Math.min(1, this.know[q] + f * .16);
          this.touch(q);
        }
      }
    }

    // Ease what is shown towards what is known. Returns true while moving.
    settle(rate) {
      let most = 0;
      for (const q of this.list) {
        const a = this.u[q] - this.su[q], b = this.v[q] - this.sv[q];
        this.su[q] += a * rate; this.sv[q] += b * rate;
        most = Math.max(most, Math.abs(a), Math.abs(b));
      }
      return most > .02;
    }

    forget() {
      this.u.fill(0); this.v.fill(0); this.know.fill(0);
    }

    // Smooth reading between the points of the grid.
    at(x, y, out, hold = 1) {
      const gx = clamp((x - X0) / CELL, 1, NX - 2.01), gy = clamp((y - Y0) / CELL, 1, NY - 2.01);
      const i = Math.round(gx), j = Math.round(gy), a = gx - i, b = gy - j, q = j * NX + i;
      if (!this.live[q]) { out.x = x; out.y = y; out.k = 0; return out; }
      const wx0 = .5 * (.5 - a) ** 2, wx1 = .75 - a * a, wx2 = .5 * (.5 + a) ** 2;
      const wy0 = .5 * (.5 - b) ** 2, wy1 = .75 - b * b, wy2 = .5 * (.5 + b) ** 2;
      const r = q - NX, s = q + NX;
      const mix = (f) => (f[r - 1] * wx0 + f[r] * wx1 + f[r + 1] * wx2) * wy0 + (f[q - 1] * wx0 + f[q] * wx1 + f[q + 1] * wx2) * wy1 + (f[s - 1] * wx0 + f[s] * wx1 + f[s + 1] * wx2) * wy2;
      out.x = x + mix(this.su) * hold; out.y = y + mix(this.sv) * hold; out.k = mix(this.know);
      return out;
    }
  }

  const print = new Print();
  const nobody = new Print(); // for pictures that have not met anyone

  // Other people, each with a way of moving of their own.
  const person = (n) => {
    const p = new Print();
    let k = n * 53;
    const any = () => grain(++k);
    const pace = any();
    let x = 20 + any() * 170, y = any() * 200;
    for (let s = 0; s < 6; s++) {
      const tx = 20 + any() * 170, ty = any() * 200, bend = (any() - .5) * 110, turn = any() * 2 - 1;
      let px = x, py = y;
      for (let i = 1; i <= 26; i++) {
        const t = i / 26, nx = blend(x, tx, t) + Math.sin(t * Math.PI) * bend, ny = blend(y, ty, t) - Math.sin(t * Math.PI) * bend;
        p.learn(nx, ny, nx - px, ny - py, pace, turn, 34, .9);
        px = nx; py = ny;
      }
      x = tx; y = ty;
    }
    p.settle(1);
    return p;
  };

  /* ---------- drawing ---------- */

  const o = { x: 0, y: 0, k: 0 };

  // Even, straight lines from side to side, bent where someone has moved.
  const straight = (ctx, v, who, { from, to, pitch, grid = null, up = 0, meet = false }) => {
    const step = Math.max(2, 6 / v.unit);
    const left = -v.x / v.unit - (meet ? 0 : 30), right = (v.w - v.x) / v.unit + (meet ? 0 : 30);
    const trail = [new Path2D(), new Path2D(), new Path2D()];
    ctx.beginPath();
    for (let y = from; y <= to; y += pitch) {
      let on = -1, bx = 0, by = 0, x = left, first = true;
      for (;;) {
        // where two pictures meet, the lines come back to level so that they join
        const hold = meet ? ease(Math.min(x - left, right - x) / 26) : 1;
        who.at(x, y - (grid ? rise(grid, x, y) * up * hold : 0), o, hold);
        if (first) ctx.moveTo(o.x, o.y); else ctx.lineTo(o.x, o.y);
        const k = o.k * hold, now = k < .05 ? -1 : k < .13 ? 0 : k < .24 ? 1 : 2;
        if (now >= 0 && !first) { if (now !== on) trail[now].moveTo(bx, by); trail[now].lineTo(o.x, o.y); }
        on = now; bx = o.x; by = o.y; first = false;
        if (x >= right) break;
        x = Math.min(right, x + step);
      }
    }
    ctx.stroke();
    ctx.strokeStyle = v.c.known;
    trail.forEach((p, i) => { ctx.globalAlpha = [.34, .68, 1][i]; ctx.stroke(p); });
    ctx.globalAlpha = 1;
  };

  const trace = (list, hold) => {
    const p = new Path2D();
    for (const l of list) { l.forEach(([x, y], i) => { print.at(x, y, o, hold); if (i) p.lineTo(o.x, o.y); else p.moveTo(o.x, o.y); }); p.closePath(); }
    return p;
  };

  // A drawing made of ridges, with straight lines parting around it.
  // Only the centaur takes on the visitor's movement, at half its strength.
  const GIVE = { centaur: .5, machine: 0, community: 0, places: 0 };
  const drawShape = (v, grown) => {
    const { ctx } = v, s = SHAPES[v.shape], hold = GIVE[v.shape];
    ctx.lineWidth = v.thin / v.unit; ctx.strokeStyle = v.c.line;
    straight(ctx, v, hold ? print : nobody, { from: v.level, to: (v.h - v.y) / v.unit + 12, pitch: 3.2, grid: s.lift, up: 7 * grown, meet: v.meet });
    ctx.lineJoin = 'round';
    if (s.skin.length) {
      ctx.fillStyle = v.c.field; ctx.fill(trace(s.skin, hold));
      ctx.strokeStyle = v.c.touched; ctx.lineWidth = 1; ctx.stroke(trace(s.rings, hold));
    }
    const edge = trace(s.edge, hold);
    ctx.strokeStyle = v.c.field; ctx.lineWidth = 2.6 * grown; ctx.stroke(edge);
    ctx.fillStyle = v.c.ridge; ctx.globalAlpha = grown; ctx.fill(edge, 'evenodd'); ctx.globalAlpha = 1;
    ctx.lineWidth = (v.shape === 'community' ? 1 : 1.35) * grown; ctx.strokeStyle = v.c.groove; ctx.stroke(trace(s.ridges, hold));
    if (v.shape !== 'centaur') return;
    // the ridges this visitor has touched
    const near = new Path2D(), close = new Path2D();
    for (const l of s.ridges) {
      let [x, y] = l[l.length - 1];
      print.at(x, y, o, hold);
      let px = o.x, py = o.y, was = null;
      for ([x, y] of l) {
        print.at(x, y, o, hold);
        const p = o.k > .3 ? close : o.k > .1 ? near : null;
        if (p) { if (p !== was) p.moveTo(px, py); p.lineTo(o.x, o.y); }
        was = p; px = o.x; py = o.y;
      }
    }
    ctx.lineCap = 'round'; ctx.strokeStyle = v.c.touched;
    ctx.lineWidth = 1.35; ctx.stroke(near);
    ctx.lineWidth = 1.75; ctx.stroke(close);
  };

  // A print: straight lines in an oval, the same as every other until someone moves.
  const OVAL = { rx: 84, ry: 104, cx: 104, cy: 98 };
  const drawPrint = (ctx, v, who) => {
    ctx.beginPath(); ctx.ellipse(OVAL.cx, OVAL.cy, OVAL.rx, OVAL.ry, 0, 0, 7); ctx.clip();
    ctx.lineWidth = 3.4; ctx.strokeStyle = v.c.line;
    straight(ctx, v, who, { from: OVAL.cy - OVAL.ry - 40, to: OVAL.cy + OVAL.ry + 40, pitch: 9 });
  };

  // A row of prints, every one different, with the visitor's among them.
  const drawPeople = (v) => {
    const { ctx, count, unit } = v, mine = Math.round(count * .6), each = v.w / count;
    const one = (c, i, who) => {
      const x = i * each + each / 2 - OVAL.cx * unit, y = v.h / 2 - OVAL.cy * unit;
      c.save();
      c.setTransform(v.sharp * unit, 0, 0, v.sharp * unit, x * v.sharp, y * v.sharp);
      drawPrint(c, { ...v, x: 0, y: 0, w: OVAL.cx * 2 * unit, c: { ...v.c, line: i === mine ? v.c.line : v.c.known, known: i === mine ? v.c.touched : v.c.known } }, who);
      c.restore();
    };
    if (!v.crowd) {
      v.crowd = document.createElement('canvas');
      v.crowd.width = v.canvas.width; v.crowd.height = v.canvas.height;
      const c = v.crowd.getContext('2d');
      for (let i = 0; i < count; i++) if (i !== mine) one(c, i, person(i + 2));
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(v.crowd, 0, 0);
    one(ctx, mine, print);
  };

  // Three bundles of lines that set out from different places and end up level.
  const drawStreams = (v) => {
    const { ctx, unit } = v, starts = v.starts, colours = [v.c.known, v.c.line, v.c.touched];
    const px = (x, y) => { print.at((x - v.x) / unit, (y - v.y) / unit, o); return o; };
    ctx.lineWidth = v.thin / unit; ctx.lineCap = 'round';
    starts.forEach((s, b) => {
      ctx.strokeStyle = colours[b];
      ctx.beginPath();
      for (let i = 0; i < v.count; i++) {
        const lane = b * v.count + i, off = (i - (v.count - 1) / 2) * v.gap;
        if (v.w > v.h * .5) {
          // wide: from each statement on the left to one level band on the right
          const end = v.h / 2 + (lane - (v.count * 3 - 1) / 2) * v.gap, y0 = s + off;
          for (let x = 0; x <= v.w + 90; x += 8) {
            const t = clamp((x / v.w - .06) / .66, 0, 1), e = t * t * t * (t * (6 * t - 15) + 10);
            const p = px(x, blend(y0, end, e));
            if (x) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
          }
        } else {
          // tall: each one enters from the edge beside its statement and turns down
          const x1 = v.w - 6 - lane * v.gap, y0 = s + (i + .5) * v.gap, r = Math.max(6, x1 - 1);
          let p = px(-4, y0); ctx.moveTo(p.x, p.y);
          for (let a = 0; a <= 10; a++) { const t = a / 10 * Math.PI / 2; p = px(x1 - r + Math.sin(t) * r, y0 + r - Math.cos(t) * r); ctx.lineTo(p.x, p.y); }
          for (let y = y0 + r + 8; y <= v.h + 8; y += 8) { p = px(x1, y); ctx.lineTo(p.x, p.y); }
        }
      }
      ctx.stroke();
    });
  };

  /* ---------- the page ---------- */

  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const views = [...document.querySelectorAll('canvas[data-show]')].map((canvas) => {
    const [kind, shape] = canvas.dataset.show.split(' ');
    return { canvas, ctx: canvas.getContext('2d'), kind, shape, near: false, stale: true };
  });

  const colours = (el) => {
    const css = getComputedStyle(el), c = (n) => css.getPropertyValue(n).trim();
    return { field: c('--field'), line: c('--line'), known: c('--known'), ridge: c('--ridge'), groove: c('--groove'), touched: c('--touched') };
  };

  const measure = (v) => {
    const w = v.canvas.clientWidth, h = v.canvas.clientHeight;
    v.ready = w > 0 && h > 0;
    if (!v.ready) return;
    v.w = w; v.h = h; v.sharp = Math.min(devicePixelRatio || 1, 2);
    v.canvas.width = Math.round(w * v.sharp); v.canvas.height = Math.round(h * v.sharp);
    v.c = colours(v.canvas);
    v.thin = innerWidth > 760 ? 1.5 : 1.2;
    if (v.kind === 'hero') {
      v.unit = Math.min(h * .9 / 186, w * .9 / 201);
      v.x = w > 760 ? Math.min(w * .64 - 104 * v.unit, w - 206 * v.unit) : (w - 206 * v.unit) / 2;
      v.y = h * .5 - 100 * v.unit;
    } else if (v.kind === 'stage') {
      v.meet = true;
      v.unit = Math.min(h * .8 / 196, w * .82 / 210);
      v.x = w / 2 - 104 * v.unit; v.y = h * .5 - 98 * v.unit;
    } else if (v.kind === 'streams') {
      v.unit = Math.max(w / 230, h / 260); v.x = 0; v.y = h / 2 - 98 * v.unit;
      const box = v.canvas.getBoundingClientRect(), wide = w > h * .5;
      v.starts = [...document.querySelectorAll('[data-stream]')].map((el) => { const r = el.getBoundingClientRect(); return (wide ? r.top + r.height / 2 : r.top + 6) - box.top; });
      v.count = wide ? 9 : 5; v.gap = wide ? clamp(h / 62, 6, 12) : 4.6;
      v.thin = wide ? 2 : 1.7;
    } else if (v.kind === 'people') {
      v.count = w > 700 ? 8 : 4; v.crowd = null;
      v.unit = Math.min(w / v.count * .86 / (2 * OVAL.rx), h / (2 * OVAL.ry));
    } else {
      v.unit = Math.min(w / (2 * OVAL.rx), h / (2 * OVAL.ry));
      v.x = w / 2 - OVAL.cx * v.unit; v.y = h / 2 - OVAL.cy * v.unit;
    }
    // the first straight line, counted from the same height in every picture
    v.level = -Math.ceil((v.y / v.unit + 8) / 3.2) * 3.2;
    v.stale = true;
  };

  const paint = (v, grown) => {
    const { ctx } = v;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, v.canvas.width, v.canvas.height);
    ctx.save();
    if (v.kind === 'people') drawPeople(v);
    else {
      ctx.setTransform(v.sharp * v.unit, 0, 0, v.sharp * v.unit, v.x * v.sharp, v.y * v.sharp);
      if (v.shape) drawShape(v, grown);
      else if (v.kind === 'streams') drawStreams(v);
      else drawPrint(ctx, v, print);
    }
    ctx.restore();
    v.stale = false;
  };

  // The opening starts as plain straight lines. Then the centaur rises out of them.
  let born = 0, running = false;
  const frame = (now) => {
    born = born || now;
    const t = calm.matches ? 1 : clamp((now - born - 350) / 1500, 0, 1);
    const moving = print.settle(calm.matches ? 1 : .22);
    for (const v of views) {
      if (!v.ready) continue;
      const growing = v.kind === 'hero' && t < 1;
      const changed = moving && !(v.shape && !GIVE[v.shape]);
      if (v.near && (changed || v.stale || growing)) paint(v, v.kind === 'hero' ? 1 - (1 - t) ** 3 : 1); else if (changed) v.stale = true;
    }
    if (moving || t < 1) requestAnimationFrame(frame); else running = false;
  };
  const wake = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

  /* ---------- learning from the visitor ---------- */

  let last = null, before = null, pace = 0, turn = 0;
  const follow = (x, y, speed, reach, strength) => {
    pace += (clamp(speed, 0, 1) - pace) * .35;
    if (last) {
      const dx = x - last.x, dy = y - last.y, far = Math.hypot(dx, dy);
      if (far > .05) {
        if (before) turn += (clamp((before.x * dy - before.y * dx) / (Math.hypot(before.x, before.y) * far || 1) * 6, -1, 1) - turn) * .25;
        before = { x: dx, y: dy };
        const steps = Math.min(16, Math.ceil(far / 5));
        for (let i = 1; i <= steps; i++) print.learn(last.x + dx * i / steps, last.y + dy * i / steps, dx / steps, dy / steps, pace, turn, reach, strength);
      }
    }
    last = { x, y };
    wake();
  };

  const seen = { x: 0, y: 0, t: 0 };
  const point = (px, py, time) => {
    const gap = Math.max(4, time - seen.t), speed = Math.hypot(px - seen.x, py - seen.y) / gap / 2.4;
    if (gap > 400) { last = null; before = null; }
    seen.x = px; seen.y = py; seen.t = time;
    let over = null, r;
    for (const v of views) {
      if (!v.near || !v.ready || v.kind === 'people') continue;
      r = v.canvas.getBoundingClientRect();
      if (px > r.left && px < r.right && py > r.top && py < r.bottom) { over = v; break; }
    }
    if (over !== point.over) { last = null; before = null; point.over = over; }
    if (over) follow((px - r.left - over.x) / over.unit, (py - r.top - over.y) / over.unit, speed, 26, 1);
    else follow(px / innerWidth * 210, py / innerHeight * 190, speed, 30, .22);
  };
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') point(e.clientX, e.clientY, e.timeStamp); }, { passive: true });
  addEventListener('touchstart', (e) => { last = null; Object.assign(seen, { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp }); }, { passive: true });
  addEventListener('touchmove', (e) => point(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp), { passive: true });

  // Reading counts too. Each scroll draws down the figure, and each pause
  // sends the next stroke somewhere new.
  let top = scrollY, stopped = 0, sway = 0;
  addEventListener('scroll', (e) => {
    const gap = Math.max(8, e.timeStamp - stopped), far = scrollY - top;
    if (gap > 250) { sway += Math.min(gap, 4000) / 900; last = null; }
    sway += Math.abs(far) / 900;
    const room = Math.max(1, root.scrollHeight - innerHeight);
    follow(104 + 92 * Math.sin(sway), ((scrollY / room * 5) % 1) * 190, Math.abs(far) / gap / 3.2, 26, .3);
    top = scrollY; stopped = e.timeStamp;
  }, { passive: true });

  addEventListener('focusin', (e) => {
    const r = e.target.getBoundingClientRect();
    point(r.left + r.width / 2, r.top + r.height / 2, e.timeStamp);
  });

  /* ---------- what the visitor can do with it ---------- */

  const KEY = 'sentaural_figure_d';
  const status = document.querySelector('[data-status]');
  const button = (name) => document.querySelector(`[data-do="${name}"]`);
  const say = (text) => { if (status) status.textContent = text; };
  const store = {
    read() { try { return localStorage.getItem(KEY); } catch { return null; } },
    write(text) { try { localStorage.setItem(KEY, text); return true; } catch { return false; } },
    clear() { try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } }
  };

  // Each touched point becomes five bytes: its place, how far it moved, and how well it is known.
  const pack = () => {
    let text = '';
    const byte = (n) => String.fromCharCode(clamp(Math.round(n), 0, 255));
    for (const q of print.list) if (print.know[q] > .002) text += byte(q >> 8) + byte(q & 255) + byte(print.u[q] * 2.5 + 128) + byte(print.v[q] * 2.5 + 128) + byte(print.know[q] * 255);
    return btoa(text);
  };
  const unpack = (kept) => {
    let text;
    try { text = atob(kept); } catch { return false; }
    if (!text || text.length % 5) return false;
    for (let i = 0; i < text.length; i += 5) {
      const n = (k) => text.charCodeAt(i + k), q = (n(0) << 8) + n(1), col = q % NX, row = Math.floor(q / NX);
      if (col < 1 || row < 1 || col > NX - 2 || row > NY - 2) continue;
      print.u[q] = (n(2) - 128) / 2.5; print.v[q] = (n(3) - 128) / 2.5; print.know[q] = n(4) / 255;
      print.touch(q);
    }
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
    const mood = colours(root), ink = getComputedStyle(root).getPropertyValue('--ink').trim();
    x.fillStyle = mood.field; x.fillRect(0, 0, w, h);
    const v = { ctx: x, w, h: 2080, x: 0, y: 0, unit: 8.8, thin: 4.4, shape: 'centaur', c: mood };
    v.x = w / 2 - 104 * v.unit; v.y = v.h / 2 - 100 * v.unit; v.level = -Math.ceil((v.y / v.unit + 8) / 3.2) * 3.2;
    x.save(); x.beginPath(); x.rect(0, 0, w, v.h); x.clip();
    x.translate(v.x, v.y); x.scale(v.unit, v.unit);
    drawShape(v, 1);
    x.restore(); x.save();
    x.translate(110, 2166); x.scale(.72, .72);
    document.querySelectorAll('.logo svg > *').forEach((el) => {
      x.fillStyle = getComputedStyle(el).fill;
      if (el.tagName === 'circle') { x.beginPath(); x.arc(+el.getAttribute('cx'), +el.getAttribute('cy'), +el.getAttribute('r'), 0, 7); x.fill(); } else x.fill(new Path2D(el.getAttribute('d')));
    });
    x.restore();
    x.fillStyle = ink; x.font = '500 88px Flex, sans-serif';
    x.fillText('Sentaural', 285, 2276);
    x.font = '400 48px Flex, sans-serif'; x.textAlign = 'right';
    x.fillText('AI that is yours to grow', w - 114, 2276);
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
    print.forget(); last = null; before = null; store.clear(); remember(false);
    say('A fresh start. Everything it had learned is gone.');
    wake();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && remembered) store.write(pack()); });

  const kept = store.read();
  if (kept && unpack(kept)) {
    remember(true);
    const hint = document.querySelector('[data-hint]');
    if (hint) hint.textContent = 'Welcome back. It still knows you.';
  }

  /* ---------- start ---------- */

  const nearby = new IntersectionObserver((list) => { for (const e of list) views.find((v) => v.canvas === e.target).near = e.isIntersecting; wake(); }, { rootMargin: '80px' });
  const sized = new ResizeObserver((list) => { for (const e of list) measure(views.find((v) => v.canvas === e.target)); wake(); });
  for (const v of views) { measure(v); nearby.observe(v.canvas); sized.observe(v.canvas); }
  document.fonts?.ready.then(() => { views.forEach(measure); wake(); });
  wake();
})();
