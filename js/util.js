// 通用工具：数学、随机数、碰撞
(function () {
  'use strict';
  const FH = (window.FH = window.FH || {});
  const U = (FH.U = {});
  // 全局游戏状态（所有模块共用）
  FH.G = {
    running: false, paused: false, mapOpen: false, over: false, won: false, sleeping: false, sleepDone: false, fade: 0,
    day: 1, time: 0, clock: 0, phase: 'morning', phaseIdx: 0,
    animals: [], pickups: [], nets: [], tracers: [], pickAcc: { berry: 0, meat: 0 },
    inv: { berry: 2, meat: 0 }, stats: {}, codex: {},
    cam: { x: 0, y: 0 }, zoom: 1, keys: {}, mouse: { x: 0, y: 0, wx: 0, wy: 0, down: false }, shake: 0, hurtFlash: 0,
    player: null,
  };
  // 一天的四个时段：dur 是现实秒数，h0..h1 是对应的钟点
  FH.PHASES = [
    { key: 'morning', name: '早上', dur: 60, h0: 6, h1: 11 },
    { key: 'noon', name: '中午', dur: 60, h0: 11, h1: 16 },
    { key: 'evening', name: '傍晚', dur: 45, h0: 16, h1: 19 },
    { key: 'night', name: '夜晚', dur: 75, h0: 19, h1: 30 },
  ];
  FH.DAY_LEN = FH.PHASES.reduce((s, p) => s + p.dur, 0);
  U.TAU = Math.PI * 2;
  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  // 0..1 的平滑过渡；e0 > e1 时方向相反
  U.smooth = (e0, e1, x) => {
    const t = U.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // 可复现的随机数（生成地图用，保证每次地图一样）
  U.rng = function (seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  U.rectCenter = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

  // 把圆 (o.x,o.y,rad) 推出矩形；返回是否发生了碰撞
  U.pushOutRect = function (o, rad, rect) {
    const nx = U.clamp(o.x, rect.x, rect.x + rect.w);
    const ny = U.clamp(o.y, rect.y, rect.y + rect.h);
    const dx = o.x - nx, dy = o.y - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 >= rad * rad) return false;
    if (d2 > 1e-6) {
      const d = Math.sqrt(d2);
      o.x = nx + (dx / d) * rad;
      o.y = ny + (dy / d) * rad;
    } else {
      const l = o.x - rect.x, r = rect.x + rect.w - o.x, t = o.y - rect.y, b = rect.y + rect.h - o.y;
      const m = Math.min(l, r, t, b);
      if (m === l) o.x = rect.x - rad;
      else if (m === r) o.x = rect.x + rect.w + rad;
      else if (m === t) o.y = rect.y - rad;
      else o.y = rect.y + rect.h + rad;
    }
    return true;
  };
  U.pushOutCircle = function (o, rad, cx, cy, cr) {
    const dx = o.x - cx, dy = o.y - cy, rr = rad + cr, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return false;
    const d = Math.sqrt(d2) || 0.001;
    o.x = cx + (dx / d) * rr;
    o.y = cy + (dy / d) * rr;
    return true;
  };
  // 把圆推出椭圆（按椭圆放大 rad 近似）
  U.pushOutEllipse = function (o, rad, ex, ey, rx, ry) {
    const gx = rx + rad, gy = ry + rad;
    const nx = (o.x - ex) / gx, ny = (o.y - ey) / gy;
    const d = Math.hypot(nx, ny);
    if (d >= 1) return false;
    if (d < 1e-4) { o.x = ex + gx; return true; }
    o.x = ex + (nx / d) * gx;
    o.y = ey + (ny / d) * gy;
    return true;
  };
  // 线段与圆：返回第一次相交时在线段上的比例 t(0..1)，不相交返回 -1
  U.segCircle = function (x1, y1, x2, y2, cx, cy, r) {
    const dx = x2 - x1, dy = y2 - y1, fx = x1 - cx, fy = y1 - cy;
    const c = fx * fx + fy * fy - r * r;
    if (c <= 0) return 0;
    const a = dx * dx + dy * dy;
    if (a === 0) return -1;
    const b = 2 * (fx * dx + fy * dy);
    let disc = b * b - 4 * a * c;
    if (disc < 0) return -1;
    disc = Math.sqrt(disc);
    const t = (-b - disc) / (2 * a);
    return t >= 0 && t <= 1 ? t : -1;
  };
  // 线段与矩形：返回进入时的 t，不相交返回 -1
  U.segRect = function (x1, y1, x2, y2, rect) {
    const dx = x2 - x1, dy = y2 - y1;
    let t0 = 0, t1 = 1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - rect.x, rect.x + rect.w - x1, y1 - rect.y, rect.y + rect.h - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) {
        if (q[i] < 0) return -1;
      } else {
        const t = q[i] / p[i];
        if (p[i] < 0) { if (t > t1) return -1; if (t > t0) t0 = t; }
        else { if (t < t0) return -1; if (t < t1) t1 = t; }
      }
    }
    return t0;
  };
  U.ell = function (ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
    ctx.fill();
  };
  U.circ = function (ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
})();
