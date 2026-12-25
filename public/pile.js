// A small physics toy: tags fall into a box, pile up, and can be grabbed and thrown. Every tag is four corner
// points held together by sticks (Verlet integration), so spin and bounce come for free, and overlapping tags
// are pushed apart along the shallowest axis. Loaded by app.js when it's first needed, for the backlog in the
// Nodly game and for the box of things I shipped.
export const createPile = box => {
  const GRAVITY = 0.42;
  const DRAG = 0.992;
  const GRIP = 0.35; // how much of its slide a corner loses per step on the floor
  const PASSES = 10;
  const bodies = [];
  let width = box.clientWidth;
  let height = box.clientHeight;
  let floor = true;
  let held = null;
  let raf = 0;
  let still = 0;

  const render = b => {
    const [p0, p1, p2, p3] = b.points;
    const x = (p0.x + p1.x + p2.x + p3.x) / 4;
    const y = (p0.y + p1.y + p2.y + p3.y) / 4;
    const angle = Math.atan2(p1.y - p0.y + p2.y - p3.y, p1.x - p0.x + p2.x - p3.x);
    b.el.style.transform = `translate(${(x - b.w / 2).toFixed(2)}px, ${(y - b.h / 2).toFixed(2)}px) rotate(${angle.toFixed(4)}rad)`;
  };

  // Keep each corner at its own distance from the other three.
  const holdShape = b => {
    for (const [i, j, length] of b.sticks) {
      const a = b.points[i];
      const c = b.points[j];
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const f = (d - length) / d / 2;
      a.x += dx * f; a.y += dy * f;
      c.x -= dx * f; c.y -= dy * f;
    }
  };

  const holdInside = b => {
    for (const p of b.points) {
      if (p.x < 0) p.x = 0;
      else if (p.x > width) p.x = width;
      if (floor && p.y > height) {
        p.y = height;
        p.ox += (p.x - p.ox) * GRIP;
      }
    }
  };

  const span = (b, nx, ny) => {
    let min = Infinity;
    let max = -Infinity;
    for (const p of b.points) {
      const d = p.x * nx + p.y * ny;
      if (d < min) min = d;
      if (d > max) max = d;
    }
    return [min, max];
  };
  const middle = b => ({
    x: (b.points[0].x + b.points[2].x) / 2,
    y: (b.points[0].y + b.points[2].y) / 2,
  });

  const separate = (a, b) => {
    let depth = Infinity;
    let hit = null;
    for (const owner of [a, b]) {
      for (let i = 0; i < 4; i += 1) {
        const e1 = owner.points[i];
        const e2 = owner.points[(i + 1) % 4];
        const length = Math.hypot(e2.x - e1.x, e2.y - e1.y) || 1e-6;
        const nx = (e1.y - e2.y) / length;
        const ny = (e2.x - e1.x) / length;
        const [aMin, aMax] = span(a, nx, ny);
        const [bMin, bMax] = span(b, nx, ny);
        const overlap = Math.min(aMax, bMax) - Math.max(aMin, bMin);
        if (overlap <= 0) return;
        if (overlap < depth) { depth = overlap; hit = { owner, e1, e2, nx, ny }; }
      }
    }
    // The edge belongs to one tag; the corner of the other that's furthest in gets pushed out of it.
    const { owner, e1, e2 } = hit;
    const other = owner === a ? b : a;
    const mo = middle(owner);
    const mt = middle(other);
    const sign = (mt.x - mo.x) * hit.nx + (mt.y - mo.y) * hit.ny < 0 ? -1 : 1;
    const nx = hit.nx * sign;
    const ny = hit.ny * sign;
    let corner = other.points[0];
    let least = Infinity;
    for (const p of other.points) {
      const d = p.x * nx + p.y * ny;
      if (d < least) { least = d; corner = p; }
    }
    const cx = nx * depth;
    const cy = ny * depth;
    const along = Math.abs(e2.x - e1.x) > Math.abs(e2.y - e1.y)
      ? (corner.x + cx - e1.x) / (e2.x - e1.x)
      : (corner.y + cy - e1.y) / (e2.y - e1.y);
    const t = Math.max(0, Math.min(1, along));
    const share = 1 / (t * t + (1 - t) * (1 - t));
    corner.x += cx / 2; corner.y += cy / 2;
    e1.x -= cx * (1 - t) * 0.5 * share; e1.y -= cy * (1 - t) * 0.5 * share;
    e2.x -= cx * t * 0.5 * share; e2.y -= cy * t * 0.5 * share;
    // Touching tags rub against each other, or the pile would never settle.
    for (const p of [corner, e1, e2]) {
      p.ox += (p.x - p.ox) * 0.06;
      p.oy += (p.y - p.oy) * 0.06;
    }
  };

  const pull = () => {
    if (!held) return;
    const { body, weights, x, y } = held;
    let gx = 0;
    let gy = 0;
    let sum = 0;
    body.points.forEach((p, i) => { gx += p.x * weights[i]; gy += p.y * weights[i]; sum += weights[i] ** 2; });
    body.points.forEach((p, i) => {
      p.x += (x - gx) * weights[i] / sum * 0.35;
      p.y += (y - gy) * weights[i] / sum * 0.35;
    });
  };

  const step = () => {
    let moved = 0;
    for (const b of bodies) {
      for (const p of b.points) {
        const vx = Math.max(-26, Math.min(26, (p.x - p.ox) * DRAG));
        const vy = Math.max(-26, Math.min(26, (p.y - p.oy) * DRAG));
        p.ox = p.x; p.oy = p.y;
        p.x += vx;
        p.y += vy + GRAVITY;
      }
    }
    for (let i = 0; i < PASSES; i += 1) {
      pull();
      for (const b of bodies) { holdShape(b); holdInside(b); }
      for (let m = 0; m < bodies.length; m += 1) {
        for (let n = m + 1; n < bodies.length; n += 1) separate(bodies[m], bodies[n]);
      }
    }
    for (const b of bodies) for (const p of b.points) moved = Math.max(moved, Math.abs(p.x - p.ox) + Math.abs(p.y - p.oy));
    return moved;
  };

  // Runs at 60 steps a second whatever the screen does, and goes to sleep once the pile has settled.
  let last = 0;
  let debt = 0;
  const frame = now => {
    debt = Math.min(5, debt + (now - (last || now)) / (1000 / 60));
    last = now;
    let moved = 1;
    for (; debt >= 1; debt -= 1) moved = step();
    bodies.forEach(render);
    still = moved < 0.55 && !held ? still + 1 : 0;
    for (let i = bodies.length - 1; i >= 0; i -= 1) {
      if (bodies[i].points.every(p => p.y > height + 200)) { bodies[i].el.remove(); bodies.splice(i, 1); }
    }
    if (still < 40 && bodies.length) raf = requestAnimationFrame(frame);
    else { raf = 0; last = 0; debt = 0; }
  };
  const wake = () => {
    still = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  };

  const drop = el => {
    el.classList.add('loose');
    box.appendChild(el);
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const n = bodies.length;
    const x = 8 + ((n * 0.382 + 0.12) % 1) * Math.max(0, width - w - 16);
    const tilt = (n % 2 ? -1 : 1) * (0.18 + (n % 3) * 0.12);
    const mx = x + w / 2;
    const my = -h - 14;
    const points = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([px, py]) => {
      const X = mx + px * Math.cos(tilt) - py * Math.sin(tilt);
      const Y = my + px * Math.sin(tilt) + py * Math.cos(tilt);
      return { x: X, y: Y, ox: X, oy: Y - 5 };
    });
    const diagonal = Math.hypot(w, h);
    const body = { el, w, h, points, sticks: [[0, 1, w], [1, 2, h], [2, 3, w], [3, 0, h], [0, 2, diagonal], [1, 3, diagonal]] };
    bodies.push(body);
    render(body);
    wake();
    return body;
  };

  const at = e => {
    const r = box.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  box.addEventListener('pointerdown', e => {
    const body = bodies.find(b => b.el.contains(e.target));
    if (!body) return;
    // Where on the tag it was grabbed decides how it swings: the nearest corners take most of the pull.
    const { x, y } = at(e);
    const [p0, p1, , p3] = body.points;
    const across = ((x - p0.x) * (p1.x - p0.x) + (y - p0.y) * (p1.y - p0.y)) / body.w ** 2;
    const down = ((x - p0.x) * (p3.x - p0.x) + (y - p0.y) * (p3.y - p0.y)) / body.h ** 2;
    const u = Math.max(0, Math.min(1, across));
    const v = Math.max(0, Math.min(1, down));
    held = { body, x, y, weights: [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v] };
    body.el.classList.add('held');
    body.el.setPointerCapture(e.pointerId);
    e.preventDefault();
    wake();
  });
  box.addEventListener('pointermove', e => { if (held) { Object.assign(held, at(e)); wake(); } });
  const release = () => {
    if (!held) return;
    held.body.el.classList.remove('held');
    held = null;
    wake();
  };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => box.addEventListener(ev, release));
  window.addEventListener('resize', () => {
    if (!box.clientWidth) return;
    width = box.clientWidth;
    height = box.clientHeight;
    wake();
  }, { passive: true });

  return {
    drop,
    // Everything jumps: when the stamp lands, or when someone shakes the box.
    jolt: (power = 1) => {
      bodies.forEach((b, i) => b.points.forEach((p, j) => { p.oy += (7 + ((i + j) % 3)) * power; p.ox += (i % 2 ? 2 : -2) * power; }));
      wake();
    },
    // The floor opens and the whole backlog falls out.
    empty: () => { floor = false; bodies.forEach(b => b.points.forEach((p, j) => { p.oy += j % 2 ? 4 : 1; })); wake(); },
    clear: () => {
      release();
      bodies.splice(0).forEach(b => b.el.remove());
      floor = true;
      width = box.clientWidth;
      height = box.clientHeight;
    },
  };
};
