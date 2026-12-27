// 世界：地图分区、家园（围栏 / 木屋 / 兽栏）、树木岩石、碰撞与地面绘制
(function () {
  'use strict';
  const FH = window.FH, U = FH.U, TAU = Math.PI * 2;
  const W = (FH.W = { w: 3600, h: 2600 });

  const HOME = (W.home = { x: 1480, y: 1040, w: 640, h: 520 });
  const CABIN = (W.cabin = { x: 1530, y: 1090, w: 270, h: 210, t: 14, doorX1: 1635, doorX2: 1695 });
  const PEN = (W.pen = { x: 1840, y: 1090, w: 250, h: 290, t: 8, gateX1: 1935, gateX2: 1995 });
  const LAKE = (W.lake = { x: 620, y: 1320, rx: 330, ry: 430 });
  const GATE_S = { x1: 1770, x2: 1830 };
  const GATE_E = { y1: 1420, y2: 1480 };
  W.bed = { x: 1552, y: 1112, w: 84, h: 50 };
  W.table = { x: 1700, y: 1112, w: 70, h: 46 };
  W.chest = { x: 1552, y: 1240, w: 44, h: 32 };
  W.cabinInner = { x: CABIN.x + CABIN.t, y: CABIN.y + CABIN.t, w: CABIN.w - CABIN.t * 2, h: CABIN.h - CABIN.t * 2 };
  W.penInner = { x: PEN.x + 14, y: PEN.y + 14, w: PEN.w - 28, h: PEN.h - 28 };
  W.homeExpanded = { x: HOME.x - 26, y: HOME.y - 26, w: HOME.w + 52, h: HOME.h + 52 };
  W.homeCenter = U.rectCenter(HOME);
  W.ZONE_NAME = { home: '家园', forest: '森林', meadow: '草原', hills: '山地', lake: '湖泊', woodland: '林地' };
  // 院门：ox/oy 是门外落脚点，ix/iy 是门里落脚点（夜里狼群从这里进来）
  W.gates = [
    { name: '南门', cx: (GATE_S.x1 + GATE_S.x2) / 2, cy: HOME.y + HOME.h, ox: (GATE_S.x1 + GATE_S.x2) / 2, oy: HOME.y + HOME.h + 50, ix: (GATE_S.x1 + GATE_S.x2) / 2, iy: HOME.y + HOME.h - 40 },
    { name: '东门', cx: HOME.x + HOME.w, cy: (GATE_E.y1 + GATE_E.y2) / 2, ox: HOME.x + HOME.w + 50, oy: (GATE_E.y1 + GATE_E.y2) / 2, ix: HOME.x + HOME.w - 40, iy: (GATE_E.y1 + GATE_E.y2) / 2 },
  ];
  // 院门：开局就装好并且关着（g.door），不是道具。关着的时候挡人挡狼，狼进不来只能在门外抓门。
  // DOOR_HP 是耐久：现在设得很大，狼抓不坏；想让它能被狼抓坏（抓坏后明早修好）就改小，比如 8
  W.DOOR_HP = 800000000000000;
  const T = 10; // 围栏厚度
  W.gates[0].doorRect = { x: GATE_S.x1, y: HOME.y + HOME.h - T, w: GATE_S.x2 - GATE_S.x1, h: T };
  W.gates[1].doorRect = { x: HOME.x + HOME.w - T, y: GATE_E.y1, w: T, h: GATE_E.y2 - GATE_E.y1 };
  W.gates[0].sortY = HOME.y + HOME.h;
  W.gates[1].sortY = GATE_E.y2;
  // 兽栏门（南面）：oy 在栏外，iy 在栏里
  W.penGate = { cx: (PEN.gateX1 + PEN.gateX2) / 2, oy: PEN.y + PEN.h + 26, iy: PEN.y + PEN.h - 30 };
  // 池塘：把捕回来的鱼放在这里养大
  W.pond = { x: 1575, y: 1478, rx: 72, ry: 46 };
  W.pondD = (x, y) => Math.hypot((x - W.pond.x) / W.pond.rx, (y - W.pond.y) / W.pond.ry);
  W.cabinExpanded = { x: CABIN.x - 22, y: CABIN.y - 22, w: CABIN.w + 44, h: CABIN.h + 44 };

  W.wave = (x, k) => (k === 0 ? 60 * Math.sin(x * 0.004) + 35 * Math.sin(x * 0.011 + 1.3) : 50 * Math.sin(x * 0.005 + 2) + 30 * Math.sin(x * 0.013));
  W.waveY = (y) => 55 * Math.sin(y * 0.006) + 30 * Math.sin(y * 0.015 + 0.7);
  W.lakeD = (x, y) => Math.hypot((x - LAKE.x) / LAKE.rx, (y - LAKE.y) / LAKE.ry);

  W.zoneAt = function (x, y) {
    if (U.inRect(x, y, HOME)) return 'home';
    if (W.lakeD(x, y) < 1) return 'lake';
    if (y + W.wave(x, 0) < 840) return 'forest';
    if (y + W.wave(x, 1) > 1790) return 'meadow';
    if (x + W.waveY(y) > 2760) return 'hills';
    return 'woodland';
  };
  function zoneWeights(x, y) {
    const ld = W.lakeD(x, y);
    return {
      fw: U.smooth(40, -40, y + W.wave(x, 0) - 840),
      mw: U.smooth(-40, 40, y + W.wave(x, 1) - 1790),
      hw: U.smooth(-40, 40, x + W.waveY(y) - 2760),
      sw: U.smooth(1.2, 1.03, ld),
    };
  }

  function makeRects() {
    const R = [];
    const add = (x, y, w, h, kind) => R.push({ x, y, w, h, kind });
    const T = 10;
    // 家园围栏：南门、东门留出口
    add(HOME.x, HOME.y, HOME.w, T, 'fence');
    add(HOME.x, HOME.y + HOME.h - T, GATE_S.x1 - HOME.x, T, 'fence');
    add(GATE_S.x2, HOME.y + HOME.h - T, HOME.x + HOME.w - GATE_S.x2, T, 'fence');
    add(HOME.x, HOME.y, T, HOME.h, 'fence');
    add(HOME.x + HOME.w - T, HOME.y, T, GATE_E.y1 - HOME.y, 'fence');
    add(HOME.x + HOME.w - T, GATE_E.y2, T, HOME.y + HOME.h - GATE_E.y2, 'fence');
    // 木屋墙：南面留门
    const t = CABIN.t;
    add(CABIN.x, CABIN.y, CABIN.w, t, 'wall');
    add(CABIN.x, CABIN.y, t, CABIN.h, 'wall');
    add(CABIN.x + CABIN.w - t, CABIN.y, t, CABIN.h, 'wall');
    add(CABIN.x, CABIN.y + CABIN.h - t, CABIN.doorX1 - CABIN.x, t, 'wall');
    add(CABIN.doorX2, CABIN.y + CABIN.h - t, CABIN.x + CABIN.w - CABIN.doorX2, t, 'wall');
    add(W.bed.x, W.bed.y, W.bed.w, W.bed.h, 'furn');
    add(W.table.x, W.table.y, W.table.w, W.table.h, 'furn');
    add(W.chest.x, W.chest.y, W.chest.w, W.chest.h, 'furn');
    // 兽栏：南面留门
    const pt = PEN.t;
    add(PEN.x, PEN.y, PEN.w, pt, 'pen');
    add(PEN.x, PEN.y, pt, PEN.h, 'pen');
    add(PEN.x + PEN.w - pt, PEN.y, pt, PEN.h, 'pen');
    add(PEN.x, PEN.y + PEN.h - pt, PEN.gateX1 - PEN.x, pt, 'pen');
    add(PEN.gateX2, PEN.y + PEN.h - pt, PEN.x + PEN.w - PEN.gateX2, pt, 'pen');
    return R;
  }

  // 某点是否不适宜放置障碍物
  function freeFor(x, y, pad) {
    const m = 44;
    if (x < m || y < m || x > W.w - m || y > W.h - m) return false;
    const e = 90;
    if (x > HOME.x - e && x < HOME.x + HOME.w + e && y > HOME.y - e && y < HOME.y + HOME.h + e) return false;
    // 两个门口外的通道保持畅通
    if (x > GATE_S.x1 - 50 && x < GATE_S.x2 + 50 && y > HOME.y + HOME.h - 10 && y < HOME.y + HOME.h + 230) return false;
    if (x > HOME.x + HOME.w - 10 && x < HOME.x + HOME.w + 240 && y > GATE_E.y1 - 50 && y < GATE_E.y2 + 50) return false;
    if (W.lakeD(x, y) < 1.1 + pad / 300) return false;
    return true;
  }
  W.blockedAt = function (x, y, pad, fly) {
    if (!fly && W.lakeD(x, y) < 1.04) return true;
    if (U.inRect(x, y, { x: HOME.x - 50, y: HOME.y - 50, w: HOME.w + 100, h: HOME.h + 100 })) return true;
    for (const t of W.trees) if (U.dist(x, y, t.x, t.y) < t.tr + pad) return true;
    for (const k of W.rocks) if (U.dist(x, y, k.x, k.y) < k.r + pad) return true;
    return false;
  };

  W.build = function () {
    W.rects = makeRects();
    for (const g of W.gates) g.door = { closed: true, hp: W.DOOR_HP, max: W.DOOR_HP, shake: 0, broken: false };
    W.trees = []; W.rocks = []; W.bushes = []; W.ripples = [];
    const r = U.rng(20251226);
    const cell = 60;
    for (let gy = 0; gy < Math.ceil(W.h / cell); gy++) {
      for (let gx = 0; gx < Math.ceil(W.w / cell); gx++) {
        const x = (gx + 0.2 + r() * 0.6) * cell, y = (gy + 0.2 + r() * 0.6) * cell;
        if (!freeFor(x, y, 0)) continue;
        const z = W.zoneAt(x, y);
        const pr = { forest: 0.46, woodland: 0.11, meadow: 0.035, hills: 0.06 }[z] || 0;
        const prRock = { forest: 0.03, woodland: 0.02, meadow: 0.012, hills: 0.2 }[z] || 0;
        const roll = r();
        if (roll < pr) addTree(x, y, z, r);
        else if (roll < pr + prRock) addRock(x, y, r);
      }
    }
    // 浆果丛
    let tries = 0;
    while (W.bushes.length < 34 && tries++ < 4000) {
      const x = U.rand(90, W.w - 90), y = U.rand(90, W.h - 90);
      const z = W.zoneAt(x, y);
      if (z === 'hills' || z === 'lake' || z === 'home') continue;
      if (!freeFor(x, y, 20)) continue;
      if (U.dist(x, y, W.homeCenter.x, W.homeCenter.y) < 560) continue;
      if (W.bushes.some((b) => U.dist(x, y, b.x, b.y) < 150)) continue;
      W.bushes.push({ x, y, berries: 3, max: 3 });
    }
    // 湖面波纹位置
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU, k = Math.sqrt(r()) * 0.86;
      W.ripples.push({ x: LAKE.x + Math.cos(a) * LAKE.rx * k, y: LAKE.y + Math.sin(a) * LAKE.ry * k, ph: r() * TAU, s: 10 + r() * 14 });
    }
    buildZoneMap();
    buildGround();
  };

  function addTree(x, y, zone, r) {
    let kind;
    if (zone === 'forest') kind = r() < 0.7 ? 'pine' : 'round';
    else if (zone === 'hills') kind = r() < 0.85 ? 'pine' : 'round';
    else if (zone === 'woodland') kind = r() < 0.22 ? 'pine' : r() < 0.45 ? 'birch' : 'round';
    else kind = 'round';
    const s = 0.8 + r() * 0.55;
    W.trees.push({ x, y, kind, s, tr: 8 * s, cr: (kind === 'pine' ? 30 : 34) * s, shade: r() });
  }
  function addRock(x, y, r) {
    const rad = 13 + r() * 17, pts = [], n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, rr = rad * (0.8 + r() * 0.35);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.72]);
    }
    W.rocks.push({ x, y, r: rad, pts, tone: r() });
  }

  // ---------- 地面 ----------
  function buildZoneMap() {
    const ZS = 10;
    const c = document.createElement('canvas');
    c.width = W.w / ZS; c.height = W.h / ZS;
    const g = c.getContext('2d');
    const img = g.createImageData(c.width, c.height), d = img.data;
    const rnd = U.rng(1234);
    const mix = (v, t, w) => v + (t - v) * w;
    for (let j = 0; j < c.height; j++) {
      for (let i = 0; i < c.width; i++) {
        const x = (i + 0.5) * ZS, y = (j + 0.5) * ZS;
        const w = zoneWeights(x, y);
        let r = 104, gg = 152, b = 78; // 林地
        r = mix(r, 56, w.fw); gg = mix(gg, 106, w.fw); b = mix(b, 64, w.fw); // 森林
        r = mix(r, 146, w.mw); gg = mix(gg, 188, w.mw); b = mix(b, 92, w.mw); // 草原
        r = mix(r, 132, w.hw); gg = mix(gg, 128, w.hw); b = mix(b, 106, w.hw); // 山地
        r = mix(r, 202, w.sw); gg = mix(gg, 190, w.sw); b = mix(b, 140, w.sw); // 湖岸沙滩
        const n = (rnd() - 0.5) * 12 + 5 * Math.sin(x * 0.021) * Math.sin(y * 0.017);
        const k = (j * c.width + i) * 4;
        d[k] = r + n; d[k + 1] = gg + n; d[k + 2] = b + n; d[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    W.zoneCanvas = c;
  }

  const GS = 0.5; // 地面画布缩放
  function buildGround() {
    const c = document.createElement('canvas');
    c.width = W.w * GS; c.height = W.h * GS;
    const g = c.getContext('2d');
    g.save();
    g.scale(GS, GS);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(W.zoneCanvas, 0, 0, W.w, W.h);
    const r = U.rng(777);

    // 草丛：按区域分颜色，一次描边
    const tuftCols = { forest: '#3d7a46', woodland: '#5c9a4a', meadow: '#a7cc66', hills: '#8e8b6a', lake: '#86aa6c', home: '#8fb565' };
    const buckets = {};
    for (const k in tuftCols) buckets[k] = [];
    for (let i = 0; i < 30000; i++) {
      const x = r() * W.w, y = r() * W.h, z = W.zoneAt(x, y);
      const h = 5 + r() * 6;
      buckets[z].push(x, y, h, r() * TAU);
    }
    g.lineWidth = 2; g.lineCap = 'round';
    for (const k in buckets) {
      g.strokeStyle = tuftCols[k];
      g.beginPath();
      const b = buckets[k];
      for (let i = 0; i < b.length; i += 4) {
        const x = b[i], y = b[i + 1], h = b[i + 2], a = b[i + 3];
        g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 3, y - h);
        g.moveTo(x, y); g.lineTo(x + Math.cos(a + 2.1) * 4, y - h * 0.75);
      }
      g.stroke();
    }
    // 草原野花
    const fl = ['#ffffff', '#ffe066', '#ff9fb8', '#c9a8ff'];
    for (let i = 0; i < 1500; i++) {
      const x = r() * W.w, y = r() * W.h;
      if (W.zoneAt(x, y) !== 'meadow') continue;
      g.fillStyle = fl[Math.floor(r() * fl.length)];
      U.circ(g, x, y, 2.2 + r() * 2);
    }
    // 森林落叶
    for (let i = 0; i < 2600; i++) {
      const x = r() * W.w, y = r() * W.h;
      if (W.zoneAt(x, y) !== 'forest') continue;
      g.fillStyle = r() < 0.5 ? 'rgba(120,88,40,0.55)' : 'rgba(40,74,46,0.6)';
      U.ell(g, x, y, 3 + r() * 3, 1.6 + r() * 1.4, r() * 3);
    }
    // 山地碎石
    for (let i = 0; i < 1500; i++) {
      const x = r() * W.w, y = r() * W.h;
      if (W.zoneAt(x, y) !== 'hills') continue;
      g.fillStyle = r() < 0.5 ? 'rgba(170,166,150,0.7)' : 'rgba(92,88,74,0.6)';
      U.ell(g, x, y, 2 + r() * 4, 1.5 + r() * 2.5, r() * 3);
    }

    // 湖
    g.save();
    g.beginPath();
    g.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, TAU);
    const wg = g.createRadialGradient(LAKE.x - 70, LAKE.y - 110, 30, LAKE.x, LAKE.y, LAKE.ry);
    wg.addColorStop(0, '#86c6e2');
    wg.addColorStop(0.7, '#4f97c2');
    wg.addColorStop(1, '#3a7da8');
    g.fillStyle = wg; g.fill();
    g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.4)'; g.stroke();
    g.restore();
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU, k = Math.sqrt(r()) * 0.82;
      const x = LAKE.x + Math.cos(a) * LAKE.rx * k, y = LAKE.y + Math.sin(a) * LAKE.ry * k, s = 7 + r() * 7;
      g.fillStyle = '#4f9a52'; U.ell(g, x, y, s, s * 0.7);
      if (r() < 0.3) { g.fillStyle = '#ffb3cf'; U.circ(g, x + 2, y - 2, 3); }
    }

    // 家园地面
    g.fillStyle = 'rgba(160,196,110,0.5)';
    g.fillRect(HOME.x, HOME.y, HOME.w, HOME.h);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const path = (pts, w, a) => {
      g.globalAlpha = a; g.strokeStyle = '#c9ad7c'; g.lineWidth = w;
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke(); g.globalAlpha = 1;
    };
    path([[1665, 1300], [1665, 1335], [1800, 1430], [1800, 1560]], 46, 0.95);
    path([[1800, 1560], [1800, 1690]], 40, 0.55);
    path([[1800, 1450], [1965, 1450], [1965, 1382]], 40, 0.95);
    path([[1965, 1450], [2120, 1450]], 40, 0.95);
    path([[2120, 1450], [2300, 1450]], 36, 0.5);
    // 池塘：石沿 + 水
    g.save();
    g.beginPath(); g.ellipse(W.pond.x, W.pond.y, W.pond.rx + 8, W.pond.ry + 8, 0, 0, TAU);
    g.fillStyle = '#7d7868'; g.fill();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      g.fillStyle = i % 2 ? '#a8a290' : '#8f8a7a';
      U.ell(g, W.pond.x + Math.cos(a) * (W.pond.rx + 4), W.pond.y + Math.sin(a) * (W.pond.ry + 4), 8, 5.5, a);
    }
    g.beginPath(); g.ellipse(W.pond.x, W.pond.y, W.pond.rx, W.pond.ry, 0, 0, TAU);
    const pg = g.createRadialGradient(W.pond.x - 18, W.pond.y - 14, 4, W.pond.x, W.pond.y, W.pond.rx);
    pg.addColorStop(0, '#8fd0e6'); pg.addColorStop(1, '#3f86ad');
    g.fillStyle = pg; g.fill();
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke();
    for (let i = 0; i < 6; i++) {
      const a = r() * TAU, k = 0.25 + r() * 0.55;
      g.fillStyle = '#4f9a52';
      U.ell(g, W.pond.x + Math.cos(a) * W.pond.rx * k, W.pond.y + Math.sin(a) * W.pond.ry * k, 6, 4.5);
    }
    g.fillStyle = '#3f2613'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('池塘', W.pond.x, W.pond.y + W.pond.ry + 22);
    g.restore();
    // 兽栏：踩实的泥地
    g.fillStyle = 'rgba(176,150,100,0.75)';
    g.fillRect(PEN.x, PEN.y, PEN.w, PEN.h);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(214,190,120,0.7)' : 'rgba(120,96,60,0.5)';
      const x = PEN.x + 12 + r() * (PEN.w - 24), y = PEN.y + 12 + r() * (PEN.h - 24);
      g.fillRect(x, y, 5 + r() * 5, 2);
    }
    // 木屋地板
    g.fillStyle = '#c79f6a';
    g.fillRect(CABIN.x, CABIN.y, CABIN.w, CABIN.h);
    g.strokeStyle = 'rgba(110,74,40,0.45)'; g.lineWidth = 1.5;
    for (let y = CABIN.y + 18; y < CABIN.y + CABIN.h; y += 18) {
      g.beginPath(); g.moveTo(CABIN.x, y); g.lineTo(CABIN.x + CABIN.w, y); g.stroke();
    }
    g.fillStyle = '#a8483c'; U.ell(g, 1665, 1205, 50, 28);
    g.strokeStyle = '#e9c98a'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(1665, 1205, 43, 22, 0, 0, TAU); g.stroke();
    g.fillStyle = '#7a5a3a'; // 门垫
    g.fillRect(CABIN.doorX1 + 6, CABIN.y + CABIN.h + 2, CABIN.doorX2 - CABIN.doorX1 - 12, 12);

    g.restore();
    W.ground = c;
  }

  // 落在湖里的东西：算出最近的岸边落点（沿离湖心的方向推到岸上）
  W.shorePoint = function (x, y) {
    const ld = W.lakeD(x, y);
    if (ld >= 1.07) return null;
    const f = 1.09 / Math.max(ld, 0.05);
    return { x: LAKE.x + (x - LAKE.x) * f, y: LAKE.y + (y - LAKE.y) * f };
  };

  // ---------- 碰撞 ----------
  // 把圆推出所有障碍物。opt.fly: 飞行（忽略树石湖水）；opt.noHome: 猎食者不能进家园；
  // opt.noCabin: 进不了木屋；opt.swim: 可以下水（章鱼被打死之后，或者正被章鱼往水里拖）
  W.collide = function (o, rad, opt) {
    opt = opt || {};
    const m = rad + 6;
    if (o.x < m) o.x = m; else if (o.x > W.w - m) o.x = W.w - m;
    if (o.y < m) o.y = m; else if (o.y > W.h - m) o.y = W.h - m;
    if (!opt.fly) {
      const T = W.trees;
      for (let i = 0; i < T.length; i++) {
        const t = T[i], dx = o.x - t.x, dy = o.y - t.y, rr = rad + t.tr;
        if (dx * dx + dy * dy < rr * rr) U.pushOutCircle(o, rad, t.x, t.y, t.tr);
      }
      const K = W.rocks;
      for (let i = 0; i < K.length; i++) {
        const k = K[i], dx = o.x - k.x, dy = o.y - k.y, rr = rad + k.r * 0.85;
        if (dx * dx + dy * dy < rr * rr) U.pushOutCircle(o, rad, k.x, k.y, k.r * 0.85);
      }
      if (!opt.swim) U.pushOutEllipse(o, rad, LAKE.x, LAKE.y, LAKE.rx, LAKE.ry);
      U.pushOutEllipse(o, rad, W.pond.x, W.pond.y, W.pond.rx, W.pond.ry);
      for (const g of W.gates) if (g.door && g.door.closed) U.pushOutRect(o, rad, g.doorRect);
    }
    const Q = W.rects;
    for (let i = 0; i < Q.length; i++) U.pushOutRect(o, rad, Q[i]);
    if (opt.noHome) U.pushOutRect(o, rad, W.homeExpanded);
    if (opt.noCabin) U.pushOutRect(o, rad, W.cabinExpanded);
  };
  // 子弹被挡住的位置（树干、岩石、墙），返回 t 或 -1
  W.rayBlock = function (x1, y1, x2, y2) {
    let best = 2;
    for (const t of W.trees) {
      const h = U.segCircle(x1, y1, x2, y2, t.x, t.y - 4, t.tr);
      if (h >= 0 && h < best) best = h;
    }
    for (const k of W.rocks) {
      const h = U.segCircle(x1, y1, x2, y2, k.x, k.y - 4, k.r * 0.8);
      if (h >= 0 && h < best) best = h;
    }
    for (const q of W.rects) {
      if (q.kind !== 'wall' && q.kind !== 'furn') continue;
      const h = U.segRect(x1, y1, x2, y2, q);
      if (h >= 0 && h < best) best = h;
    }
    return best <= 1 ? best : -1;
  };

  // ---------- 绘制 ----------
  W.drawGround = function (ctx, vx, vy, vw, vh) {
    ctx.drawImage(W.ground, vx * GS, vy * GS, vw * GS, vh * GS, vx, vy, vw, vh);
  };
  W.drawWater = function (ctx, vx, vy, vw, vh, time) {
    ctx.lineWidth = 2;
    for (const rp of W.ripples) {
      if (rp.x < vx - 60 || rp.x > vx + vw + 60 || rp.y < vy - 60 || rp.y > vy + vh + 60) continue;
      const k = (time * 0.35 + rp.ph) % 1;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * (1 - k)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.s * (0.5 + k), rp.s * 0.35 * (0.5 + k), 0, 0, TAU);
      ctx.stroke();
    }
  };

  function drawTree(ctx, t) {
    const x = t.x, y = t.y, s = t.s, cr = t.cr;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    U.ell(ctx, x + 8 * s, y + 3, cr * 0.85, cr * 0.36);
    if (t.kind === 'pine') {
      ctx.fillStyle = '#6a4a2e';
      ctx.fillRect(x - 5 * s, y - 16 * s, 10 * s, 18 * s);
      const greens = ['#1f4d32', '#275c3a', '#2f6b42'];
      for (let i = 0; i < 3; i++) {
        const w = cr * (1 - i * 0.25), y0 = y - 12 * s - i * cr * 0.5;
        ctx.fillStyle = greens[i];
        ctx.beginPath(); ctx.moveTo(x - w, y0); ctx.lineTo(x + w, y0); ctx.lineTo(x, y0 - cr); ctx.closePath(); ctx.fill();
      }
    } else if (t.kind === 'birch') {
      ctx.fillStyle = '#e8e4d6';
      ctx.fillRect(x - 5 * s, y - 14 * s, 10 * s, 16 * s);
      ctx.fillStyle = '#3d3a34';
      ctx.fillRect(x - 5 * s, y - 5 * s, 6 * s, 2); ctx.fillRect(x + 1 * s, y - 10 * s, 4 * s, 2);
      ctx.fillStyle = '#5c8c34';
      U.circ(ctx, x - cr * 0.42, y - cr * 0.8, cr * 0.6); U.circ(ctx, x + cr * 0.45, y - cr * 0.76, cr * 0.58);
      U.circ(ctx, x, y - cr * 1.2, cr * 0.72);
      ctx.fillStyle = '#7fae44';
      U.circ(ctx, x - cr * 0.12, y - cr * 1.38, cr * 0.42); U.circ(ctx, x + cr * 0.3, y - cr * 0.95, cr * 0.32);
    } else {
      ctx.fillStyle = '#6f4e2f';
      ctx.fillRect(x - 6 * s, y - 20 * s, 12 * s, 22 * s);
      ctx.fillStyle = t.shade > 0.5 ? '#3f7d3a' : '#37733a';
      U.circ(ctx, x - cr * 0.4, y - cr * 0.95, cr * 0.62); U.circ(ctx, x + cr * 0.45, y - cr * 0.9, cr * 0.6);
      U.circ(ctx, x, y - cr * 1.35, cr * 0.72);
      ctx.fillStyle = t.shade > 0.5 ? '#4f9145' : '#468a44';
      U.circ(ctx, x - cr * 0.15, y - cr * 1.5, cr * 0.42); U.circ(ctx, x + cr * 0.3, y - cr * 1.05, cr * 0.32);
    }
  }
  function drawRock(ctx, k) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    U.ell(ctx, k.x + 5, k.y + 3, k.r * 1.05, k.r * 0.6);
    const base = k.tone > 0.5 ? '#8d8a80' : '#7b7970';
    ctx.fillStyle = base;
    ctx.beginPath();
    k.pts.forEach((p, i) => (i ? ctx.lineTo(k.x + p[0], k.y + p[1]) : ctx.moveTo(k.x + p[0], k.y + p[1])));
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    k.pts.forEach((p, i) => (i ? ctx.lineTo(k.x + p[0] * 0.55 - 2, k.y + p[1] * 0.55 - k.r * 0.22) : ctx.moveTo(k.x + p[0] * 0.55 - 2, k.y + p[1] * 0.55 - k.r * 0.22)));
    ctx.closePath(); ctx.fill();
  }
  function drawBush(ctx, b) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    U.ell(ctx, b.x + 4, b.y + 3, 22, 9);
    ctx.fillStyle = '#3f7f3c';
    U.circ(ctx, b.x - 11, b.y - 9, 12); U.circ(ctx, b.x + 11, b.y - 9, 12); U.circ(ctx, b.x, b.y - 15, 14);
    ctx.fillStyle = '#55994a';
    U.circ(ctx, b.x - 4, b.y - 18, 8); U.circ(ctx, b.x + 9, b.y - 11, 6);
    for (let i = 0; i < b.berries; i++) {
      ctx.fillStyle = '#7b3fb0';
      U.circ(ctx, b.x - 10 + i * 10, b.y - (i % 2 ? 17 : 9), 3.6);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      U.circ(ctx, b.x - 11 + i * 10, b.y - (i % 2 ? 18 : 10), 1.1);
    }
  }
  function drawFence(ctx, r, pen) {
    ctx.fillStyle = pen ? '#b08a58' : '#a97c50';
    ctx.fillRect(r.x, r.y - 6, r.w, r.h + 6);
    ctx.strokeStyle = '#6e4c2c'; ctx.lineWidth = 1.5;
    ctx.strokeRect(r.x + 0.75, r.y - 5.25, r.w - 1.5, r.h + 4.5);
    ctx.fillStyle = '#8a623c';
    if (r.w > r.h) { for (let x = r.x; x <= r.x + r.w - 6; x += 26) ctx.fillRect(x, r.y - 10, 6, r.h + 10); }
    else { for (let y = r.y; y <= r.y + r.h - 6; y += 26) ctx.fillRect(r.x - 2, y - 10, r.w + 4, 6); }
  }
  function drawWall(ctx, r) {
    ctx.fillStyle = '#8a5a34';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#5f3b20';
    ctx.fillRect(r.x, r.y - 16, r.w, r.h);
    ctx.strokeStyle = '#3f2613'; ctx.lineWidth = 1.5;
    ctx.strokeRect(r.x + 0.75, r.y - 15.25, r.w - 1.5, r.h - 1.5);
  }
  function roundRect(ctx, x, y, w, h, rad) {
    ctx.beginPath();
    ctx.moveTo(x + rad, y); ctx.lineTo(x + w - rad, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad); ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad); ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }
  function drawBed(ctx) {
    const b = W.bed;
    ctx.fillStyle = '#6b4226'; roundRect(ctx, b.x, b.y - 12, b.w, b.h + 12, 6); ctx.fill();
    ctx.fillStyle = '#f1ead8'; ctx.fillRect(b.x + 4, b.y - 8, b.w - 8, b.h - 2);
    ctx.fillStyle = '#c8553d'; ctx.fillRect(b.x + 34, b.y - 8, b.w - 38, b.h - 2);
    ctx.fillStyle = '#ffffff'; roundRect(ctx, b.x + 7, b.y - 4, 22, b.h - 10, 5); ctx.fill();
  }
  function drawTable(ctx) {
    const t = W.table;
    ctx.fillStyle = '#7a4e2c'; roundRect(ctx, t.x, t.y - 12, t.w, t.h + 12, 5); ctx.fill();
    ctx.fillStyle = '#9a6a3e'; ctx.fillRect(t.x + 3, t.y - 9, t.w - 6, t.h - 6);
    ctx.fillStyle = '#f4f0e4'; U.ell(ctx, t.x + 22, t.y + 8, 11, 8);
    ctx.fillStyle = '#b4483c'; U.ell(ctx, t.x + 22, t.y + 7, 7, 5);
    ctx.fillStyle = '#7b3fb0'; U.circ(ctx, t.x + 48, t.y + 5, 4); U.circ(ctx, t.x + 54, t.y + 9, 4);
  }
  function drawChest(ctx) {
    const c = W.chest;
    ctx.fillStyle = '#6e4a2a'; roundRect(ctx, c.x, c.y - 10, c.w, c.h + 10, 4); ctx.fill();
    ctx.fillStyle = '#d8b24a'; ctx.fillRect(c.x + c.w / 2 - 4, c.y - 10, 8, c.h + 10);
    ctx.strokeStyle = '#3f2613'; ctx.lineWidth = 1.5; ctx.strokeRect(c.x + 0.75, c.y - 9.25, c.w - 1.5, c.h + 8.5);
  }
  function drawSign(ctx) {
    const x = PEN.gateX2 + 16, y = PEN.y + PEN.h + 26;
    ctx.fillStyle = '#6e4c2c'; ctx.fillRect(x - 3, y - 26, 6, 28);
    ctx.fillStyle = '#c79f6a'; roundRect(ctx, x - 26, y - 44, 52, 24, 4); ctx.fill();
    ctx.strokeStyle = '#6e4c2c'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#3f2613'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('兽栏', x, y - 31);
  }

  // 把视野内的静态物体加入绘制列表（按 y 排序，和角色一起画）
  // 院门：关着是一排横木板，开着（或者被狼抓坏）是两扇板向院内打开
  function drawGate(ctx, g) {
    const d = g.door;
    if (!d) return;
    ctx.globalAlpha = d.broken ? 0.55 : 1;
    const sh = d.shake > 0 ? Math.sin(d.shake * 70) * 2.5 : 0;
    ctx.save();
    ctx.translate(sh, 0);
    ctx.strokeStyle = '#3f2613'; ctx.lineWidth = 1.5;
    if (g.oy > g.cy) {
      // 南门：门板沿东西方向横在缺口上
      if (d.closed) {
        ctx.fillStyle = '#6e4a2a'; ctx.fillRect(g.cx - 30, g.cy - 24, 60, 6);
        ctx.fillStyle = '#a8743e'; ctx.fillRect(g.cx - 30, g.cy - 18, 60, 18);
        ctx.strokeRect(g.cx - 29.25, g.cy - 17.25, 58.5, 16.5);
        ctx.fillStyle = '#8a5c30';
        for (let x = g.cx - 18; x < g.cx + 30; x += 12) ctx.fillRect(x - 0.75, g.cy - 18, 1.5, 18);
        ctx.fillStyle = '#5f3b20'; ctx.fillRect(g.cx - 30, g.cy - 11, 60, 4);
      } else {
        for (const sx of [-1, 1]) {
          const x = g.cx + sx * 30 - (sx > 0 ? 8 : 0);
          ctx.fillStyle = '#a8743e'; ctx.fillRect(x, g.cy - 62, 8, 56);
          ctx.strokeRect(x + 0.75, g.cy - 61.25, 6.5, 54.5);
        }
      }
    } else {
      // 东门：门板沿南北方向横在缺口上
      if (d.closed) {
        ctx.fillStyle = '#6e4a2a'; ctx.fillRect(g.cx - 22, g.cy - 30, 6, 60);
        ctx.fillStyle = '#a8743e'; ctx.fillRect(g.cx - 16, g.cy - 30, 16, 60);
        ctx.strokeRect(g.cx - 15.25, g.cy - 29.25, 14.5, 58.5);
        ctx.fillStyle = '#8a5c30';
        for (let y = g.cy - 18; y < g.cy + 30; y += 12) ctx.fillRect(g.cx - 16, y - 0.75, 16, 1.5);
        ctx.fillStyle = '#5f3b20'; ctx.fillRect(g.cx - 9, g.cy - 30, 4, 60);
      } else {
        for (const sy of [-1, 1]) {
          const y = g.cy + sy * 30 - (sy > 0 ? 8 : 0);
          ctx.fillStyle = '#a8743e'; ctx.fillRect(g.cx - 62, y, 56, 8);
          ctx.strokeRect(g.cx - 61.25, y + 0.75, 54.5, 6.5);
        }
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  // 院门的耐久条（照明之后绘制）
  W.drawGateStatus = function (ctx, g) {
    const d = g.door;
    if (!d || (!d.closed && !d.broken && d.hp >= d.max)) return;
    const f = U.clamp(d.hp / d.max, 0, 1), w = 44;
    const x = g.cx - w / 2, y = (g.oy > g.cy ? g.cy : g.cy - 30) - 44;
    // 耐久条只在门受损或被抓住的时候显示
    if (d.broken || d.hp < d.max) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x - 1, y - 1, w + 2, 7);
      ctx.fillStyle = f > 0.35 ? '#f0b03a' : '#ff4b3e'; ctx.fillRect(x, y, w * f, 5);
    }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(g.name + (d.broken ? '（坏）' : d.closed ? '（关）' : '（开）'), g.cx, y - 4);
  };

  W.addDrawables = function (list, vx, vy, vw, vh) {
    const pad = 70;
    const vis = (x, y) => x > vx - pad && x < vx + vw + pad && y > vy - pad && y < vy + vh + pad;
    for (const t of W.trees) if (vis(t.x, t.y)) list.push({ y: t.y, draw: () => drawTree(ctxRef, t) });
    for (const k of W.rocks) if (vis(k.x, k.y)) list.push({ y: k.y, draw: () => drawRock(ctxRef, k) });
    for (const b of W.bushes) if (vis(b.x, b.y)) list.push({ y: b.y, draw: () => drawBush(ctxRef, b) });
    for (const q of W.rects) {
      if (q.kind === 'furn') continue;
      if (q.x + q.w < vx - 20 || q.x > vx + vw + 20 || q.y + q.h < vy - 30 || q.y > vy + vh + 30) continue;
      if (q.kind === 'wall') list.push({ y: q.y + q.h, draw: () => drawWall(ctxRef, q) });
      else list.push({ y: q.y + q.h, draw: () => drawFence(ctxRef, q, q.kind === 'pen') });
    }
    if (vis(W.bed.x + 40, W.bed.y + 25)) list.push({ y: W.bed.y + W.bed.h, draw: () => drawBed(ctxRef) });
    if (vis(W.table.x + 35, W.table.y + 23)) list.push({ y: W.table.y + W.table.h, draw: () => drawTable(ctxRef) });
    if (vis(W.chest.x + 22, W.chest.y + 16)) list.push({ y: W.chest.y + W.chest.h, draw: () => drawChest(ctxRef) });
    if (vis(PEN.gateX2 + 16, PEN.y + PEN.h + 26)) list.push({ y: PEN.y + PEN.h + 28, draw: () => drawSign(ctxRef) });
    for (const g of W.gates) if (g.door && vis(g.cx, g.cy)) list.push({ y: g.sortY, draw: () => drawGate(ctxRef, g) });
  };
  let ctxRef = null;
  W.setCtx = (c) => { ctxRef = c; };
})();
