// 湖泊与池塘：大章鱼、湖里的鱼、池塘养鱼
(function () {
  'use strict';
  const FH = window.FH, U = FH.U, W = FH.W;
  const L = (FH.L = {});
  const G = FH.G, TAU = Math.PI * 2;

  const CFG = (L.CFG = {
    trigger: 1.34,   // 离湖这么近（按湖岸系数算）章鱼就会冒出来
    fightTime: 34,   // 限时：这么多秒内没击毙就被拖进水里
    octoHp: 15,      // 章鱼要挨多少枪
    shotHunger: 2.5, // 战斗中每开一枪消耗的饱食
    pullHunger: 1,   // 被缠住时每秒消耗的饱食
    respawnDays: 3,  // 击毙后过几天章鱼又回来
    fishMax: 10,     // 湖里最多有几条鱼
    fishUp: 16,      // 鱼浮上水面后能待几秒
    pondMax: 8,      // 池塘最多养几条
    stageMax: 3,     // 鱼在池塘里最多长到第 3 圈
  });
  const FISH_COL = ['#f08a3c', '#c9d3da', '#e8c14a', '#7fb8d8', '#d97b6a'];
  const STAGE_NAME = (L.STAGE_NAME = ['', '小鱼', '大鱼', '肥鱼']);

  function lakePt(k) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * k;
    return { x: W.lake.x + Math.cos(a) * W.lake.rx * r, y: W.lake.y + Math.sin(a) * W.lake.ry * r };
  }
  function makeFish(x, y) {
    return {
      x, y, a: Math.random() * TAU, sp: U.rand(20, 42), state: 'deep', surfT: 0, alpha: 0,
      tx: x, ty: y, ph: Math.random() * TAU, col: U.pick(FISH_COL),
    };
  }

  L.reset = function () {
    G.lake = { octo: null, octoDead: false, respawnDay: 0, fight: null, fish: [], pond: [], hintDay: 0, quietT: 0 };
    L.fillFish();
  };
  L.fillFish = function () {
    const S = G.lake;
    while (S.fish.length < CFG.fishMax) {
      const pt = lakePt(0.8);
      S.fish.push(makeFish(pt.x, pt.y));
    }
  };
  // 新的一天：湖里的鱼补满，池塘里的鱼长大一圈，章鱼到日子就回来
  L.newDay = function () {
    const S = G.lake;
    L.fillFish();
    let grown = 0;
    for (const f of S.pond) if (f.stage < CFG.stageMax) { f.stage++; grown++; }
    return grown;
  };
  // 往池塘里放一条鱼
  L.addPondFish = function () {
    const S = G.lake;
    S.pond.push({ a: Math.random() * TAU, sp: U.rand(0.35, 0.7) * (Math.random() < 0.5 ? -1 : 1), rad: Math.random(), stage: 1, ph: Math.random() * TAU, col: U.pick(FISH_COL) });
    return S.pond.length;
  };
  // 捞起最肥的那条，返回它的圈数
  L.takePondFish = function () {
    const S = G.lake;
    let bi = 0;
    for (let i = 1; i < S.pond.length; i++) if (S.pond[i].stage > S.pond[bi].stage) bi = i;
    const f = S.pond.splice(bi, 1)[0];
    return f ? f.stage : 0;
  };
  L.pondGrown = function () {
    let n = 0;
    for (const f of G.lake.pond) if (f.stage >= CFG.stageMax) n++;
    return n;
  };

  // ---------- 大章鱼 ----------
  function appear() {
    const S = G.lake, p = G.player, lk = W.lake;
    const nx = (p.x - lk.x) / lk.rx, ny = (p.y - lk.y) / lk.ry, nd = Math.hypot(nx, ny) || 1;
    const ux = nx / nd, uy = ny / nd;                 // 从湖心指向玩家的方向（归一化）
    const R = U.dist(p.x, p.y, lk.x, lk.y) / nd;      // 这个方向上湖心到岸边的距离
    const o = { x: lk.x + ux * lk.rx * 0.5, y: lk.y + uy * lk.ry * 0.5, hp: CFG.octoHp, maxHp: CFG.octoHp, rise: 0, hitT: 0, ph: Math.random() * TAU };
    S.octo = o;
    S.fight = { t: 0, limit: CFG.fightTime, leash0: U.dist(o.x, o.y, p.x, p.y) + 30, leash1: 0.34 * R };
    G.shake = 0.5;
    FH.Audio.play('roar');
    FH.fx.burst(o.x, o.y, '#cfefff', 18);
    FH.UI.banner('大章鱼！', '只能用枪！按住方向键往后退，瞄准章鱼开枪', 'evening');
    FH.UI.toast('被触角缠住了！限时 ' + CFG.fightTime + ' 秒内击毙它，否则会被拖进水里', 'bad');
  }
  function gameOver(reason) { FH.gameOver(reason); }

  function killOcto() {
    const S = G.lake, o = S.octo;
    S.octo = null; S.octoDead = true; S.respawnDay = G.day + CFG.respawnDays; S.fight = null;
    G.stats.octoKills++;
    G.shake = 0.6;
    FH.fx.burst(o.x, o.y - 10, '#6c5bd6', 26);
    FH.fx.burst(o.x, o.y - 10, '#cfefff', 18);
    FH.Audio.play('splash');
    FH.Audio.play('win');
    FH.UI.banner('章鱼被击毙！', '湖里安全了：下湖撒网，鱼会浮上水面', 'morning');
    // 章鱼肉掉在玩家附近的岸上
    const p = G.player;
    for (let i = 0; i < 3; i++) {
      const a = Math.atan2(p.y - o.y, p.x - o.x) + U.rand(-0.5, 0.5);
      const x = o.x + Math.cos(a) * 60, y = o.y + Math.sin(a) * 60;
      const sp = W.shorePoint(x, y) || { x, y };
      G.pickups.push({ type: 'meat', x: sp.x + U.rand(-14, 14), y: sp.y + U.rand(-14, 14), t: 0 });
    }
    FH.UI.toast('章鱼掉下 3 块肉。现在可以走进湖里捕鱼了', 'good');
  }
  function hitOcto() {
    const o = G.lake.octo;
    if (!o) return;
    o.hp--; o.hitT = 0.16;
    FH.fx.burst(o.x + U.rand(-20, 20), o.y - 18, '#6c5bd6', 7);
    FH.Audio.play('octoHit');
    if (o.hp <= 0) killOcto();
  }

  function updateFight(dt) {
    const S = G.lake, f = S.fight, o = S.octo, p = G.player;
    f.t += dt;
    const k = U.clamp(f.t / f.limit, 0, 1);
    o.rise = Math.min(1, o.rise + dt * 2.4);
    // 触角往水里拽
    const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1;
    const pull = (3 + 14 * k) * dt;
    p.x += (dx / d) * pull; p.y += (dy / d) * pull;
    // 触角越收越紧：能活动的范围越来越小，最后被拖进水里
    const maxD = U.lerp(f.leash0, f.leash1, Math.pow(k, 1.5));
    if (d > maxD) { p.x = o.x - (dx / d) * maxD; p.y = o.y - (dy / d) * maxD; }
    W.collide(p, p.r, { swim: true });
    p.hunger -= CFG.pullHunger * dt;
    if (W.lakeD(p.x, p.y) < 0.99) return gameOver('被大章鱼拖进了湖里');
    if (p.hunger <= 0) { p.hunger = 0; return gameOver('体力耗尽，被大章鱼拖进了湖里'); }
    if (f.t >= f.limit) return gameOver('没能在限时内击毙章鱼，被拖进了湖里');
  }

  // 子弹能打到什么：章鱼和浮上水面的鱼
  L.ray = function (x1, y1, x2, y2) {
    const S = G.lake;
    if (!S) return null;
    let best = null;
    const o = S.octo;
    if (o && o.rise > 0.5) {
      const t = U.segCircle(x1, y1, x2, y2, o.x, o.y - 22, 44);
      if (t >= 0) best = { t, kind: 'octo' };
    }
    for (const f of S.fish) {
      if (f.state !== 'surfaced' || f.alpha < 0.5) continue;
      const t = U.segCircle(x1, y1, x2, y2, f.x, f.y, 15);
      if (t >= 0 && (!best || t < best.t)) best = { t, kind: 'fish', f };
    }
    return best;
  };
  L.hit = function (h) {
    if (h.kind === 'octo') hitOcto();
    else if (h.kind === 'fish') takeFish(h.f, 'gun');
  };

  // ---------- 湖里的鱼 ----------
  // 捕到的鱼：网住的在网兜里扑腾（net），打中的翻了肚皮；走过去就收进背包
  function takeFish(f, how) {
    const S = G.lake, i = S.fish.indexOf(f);
    if (i >= 0) S.fish.splice(i, 1);
    G.pickups.push({ type: 'fish', x: f.x, y: f.y, t: 0, net: how === 'net', a: f.a, col: f.col });
    G.stats.fishCaught++;
    FH.fx.burst(f.x, f.y, '#cfefff', 8);
    FH.Audio.play(how === 'net' ? 'catch' : 'hit');
    FH.UI.toast(how === 'net' ? '网住了一条鱼！走过去收进背包' : '打中一条鱼！走过去捡起来', 'good');
  }
  // 网落在湖里：附近的鱼被惊动，浮上水面
  L.netLand = function (n) {
    const S = G.lake;
    if (!S || W.lakeD(n.tx, n.ty) > 0.97) return false;
    if (!S.octoDead) {
      if (S.quietT <= 0) { S.quietT = 6; FH.UI.toast('湖面一片死寂——水里有东西，鱼都不敢露头', 'warn'); }
      return false;
    }
    const deep = S.fish.filter((f) => f.state === 'deep').sort((a, b) => U.dist(a.x, a.y, n.tx, n.ty) - U.dist(b.x, b.y, n.tx, n.ty));
    const up = deep.slice(0, 4);
    if (!up.length) return false;
    const lk = W.lake;
    for (const f of up) {
      const a = Math.random() * TAU, d = U.rand(36, 150);
      let tx = n.tx + Math.cos(a) * d, ty = n.ty + Math.sin(a) * d;
      const ld = W.lakeD(tx, ty);
      if (ld > 0.88) { tx = lk.x + (tx - lk.x) * (0.88 / ld); ty = lk.y + (ty - lk.y) * (0.88 / ld); }
      f.state = 'surfaced'; f.surfT = CFG.fishUp; f.tx = tx; f.ty = ty;
    }
    FH.Audio.play('splash');
    FH.UI.toast('鱼浮上水面了！撒网或者开枪', 'good');
    return true;
  };
  // 网从水面上扫过：网住浮着的鱼
  L.netSweep = function (n) {
    const S = G.lake;
    if (!S) return false;
    for (const f of S.fish) {
      if (f.state !== 'surfaced' || f.alpha < 0.4) continue;
      if (U.dist(n.x, n.y, f.x, f.y) < 26) { takeFish(f, 'net'); return true; }
    }
    return false;
  };
  function updateFish(dt) {
    const S = G.lake, lk = W.lake;
    for (const f of S.fish) {
      if (f.state === 'deep') {
        f.a += Math.sin(G.clock * 0.6 + f.ph) * 0.6 * dt;
        f.x += Math.cos(f.a) * f.sp * 0.5 * dt; f.y += Math.sin(f.a) * f.sp * 0.5 * dt;
        if (W.lakeD(f.x, f.y) > 0.84) {
          f.a = Math.atan2(lk.y - f.y, lk.x - f.x);
          f.x += Math.cos(f.a) * f.sp * dt; f.y += Math.sin(f.a) * f.sp * dt;
        }
        f.alpha = 0;
        continue;
      }
      f.surfT -= dt;
      const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy);
      if (d > 3) {
        const st = Math.min(d, 70 * dt);
        f.x += (dx / d) * st; f.y += (dy / d) * st;
        f.a = Math.atan2(dy, dx);
      } else f.a += Math.sin(G.clock * 3 + f.ph) * 1.6 * dt;
      f.alpha = U.clamp(Math.min(f.alpha + dt * 2.5, f.surfT / 2.5), 0, 1);
      if (f.surfT <= 0) f.state = 'deep';
    }
  }

  // ---------- 每帧 ----------
  L.update = function (dt) {
    const S = G.lake;
    if (!S) return;
    const p = G.player;
    if (S.quietT > 0) S.quietT -= dt;
    if (S.octo && S.octo.hitT > 0) S.octo.hitT -= dt;
    // 到日子了章鱼就回来（玩家还在湖里的话，等他上岸再说）
    if (S.octoDead && S.respawnDay && G.day >= S.respawnDay && W.lakeD(p.x, p.y) > 1.2) {
      S.respawnDay = 0;
      S.octoDead = false;
      FH.UI.toast('湖里的水又翻滚起来……大章鱼回来了', 'warn');
    }
    if (S.fight) { if (!G.over) updateFight(dt); }
    else if (!S.octoDead && !G.over && !G.sleeping) {
      const ld = W.lakeD(p.x, p.y);
      if (ld < CFG.trigger) appear();
      else if (ld < CFG.trigger + 0.3 && S.hintDay !== G.day) {
        S.hintDay = G.day;
        FH.UI.toast('湖里有个巨大的影子在游……吃饱了再靠近', 'warn');
      }
    }
    updateFish(dt);
    for (const f of S.pond) f.a += f.sp * dt;
  };

  // ---------- 绘制 ----------
  function drawFish(ctx, x, y, s, col, ang, alpha, ripple, t) {
    ctx.save();
    if (ripple) {
      const k = (t * 0.6) % 1;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - k)).toFixed(3) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(x, y, 10 + 16 * k, (10 + 16 * k) * 0.45, 0, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(ang + Math.sin(t * 7) * 0.2);
    ctx.scale(s, s);
    ctx.fillStyle = col;
    U.ell(ctx, 0, 0, 11, 5.5);
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-17, -6); ctx.lineTo(-17, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; U.ell(ctx, 1, -2, 5, 1.6);
    ctx.fillStyle = '#1c1c1c'; U.circ(ctx, 6.5, -1, 1.2);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  function arm(ctx, x0, y0, a, len, t, w, flat) {
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len * flat;
    const wob = Math.sin(t * 2.2) * len * 0.22;
    const mx = (x0 + x1) / 2 + Math.cos(a + 1.57) * wob, my = (y0 + y1) / 2 + Math.sin(a + 1.57) * wob * flat;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#9c3f37'; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    ctx.strokeStyle = '#c2564a'; ctx.lineWidth = w * 0.62;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    ctx.strokeStyle = '#f0b9ae'; ctx.lineWidth = w * 0.28; ctx.setLineDash([1, w * 0.75]);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    ctx.setLineDash([]);
  }
  function drawOcto(ctx, o, t) {
    const k = o.rise, x = o.x, y = o.y, hit = o.hitT > 0;
    ctx.fillStyle = 'rgba(16,26,66,0.32)'; U.ell(ctx, x, y + 8, 74, 42);
    ctx.save();
    ctx.globalAlpha = U.clamp(k * 1.3, 0, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.35 + Math.sin(t * 0.7 + i) * 0.3;
      arm(ctx, x + Math.cos(a) * 20, y + Math.sin(a) * 10, a, 96 + Math.sin(t * 1.3 + i * 2) * 18, t + i * 1.7, 14, 0.55);
    }
    const hy = y - 24 * k;
    ctx.fillStyle = hit ? '#ffffff' : '#b94a40'; U.ell(ctx, x, hy - 10, 48, 42);
    ctx.fillStyle = hit ? '#ffffff' : '#d4685b'; U.ell(ctx, x - 12, hy - 22, 22, 16);
    const look = Math.sign(G.player.x - x) || 1;
    for (const sg of [-1, 1]) {
      ctx.fillStyle = '#fff3c4'; U.circ(ctx, x + sg * 18, hy + 4, 9.5);
      ctx.fillStyle = '#1c1c1c'; U.ell(ctx, x + sg * 18 + look * 2.6, hy + 5, 3, 5.6);
    }
    ctx.strokeStyle = '#6e2822'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, hy + 20, 9, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 水面一层：章鱼、浮上来的鱼、池塘里的鱼
  L.drawWater = function (ctx, vx, vy, vw, vh, time) {
    const S = G.lake;
    if (!S) return;
    const pd = W.pond;
    for (const f of S.pond) {
      const k = 0.3 + 0.42 * f.rad;
      const x = pd.x + Math.cos(f.a) * pd.rx * k, y = pd.y + Math.sin(f.a) * pd.ry * k;
      drawFish(ctx, x, y, 0.5 + 0.28 * f.stage, f.col, f.a + (f.sp > 0 ? Math.PI / 2 : -Math.PI / 2), 1, false, time + f.ph);
    }
    for (const f of S.fish) {
      if (f.state !== 'surfaced' || f.alpha <= 0.02) continue;
      drawFish(ctx, f.x, f.y, 1.1, f.col, f.a, f.alpha, true, time + f.ph);
    }
    const o = S.octo;
    if (o) drawOcto(ctx, o, time);
    else if (!S.octoDead) {
      // 还没被惊动：湖心水下有个影子，偶尔冒几个泡
      const lk = W.lake, a = time * 0.12;
      const x = lk.x + Math.cos(a) * lk.rx * 0.3, y = lk.y + Math.sin(a * 1.3) * lk.ry * 0.3;
      ctx.fillStyle = 'rgba(16,26,66,0.28)'; U.ell(ctx, x, y, 52, 30);
      for (let i = 0; i < 3; i++) {
        const b = (time * 0.5 + i * 0.37) % 1;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * (1 - b)).toFixed(3) + ')'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.4 + time) * 26, y - b * 16, 2 + b * 5, 0, TAU); ctx.stroke();
      }
    }
  };
  // 人物之上：缠住玩家的那根触角，以及玩家下水时的水花
  L.drawOver = function (ctx, time) {
    const S = G.lake;
    if (!S) return;
    const p = G.player;
    if (W.lakeD(p.x, p.y) < 1) {
      const k = (time * 0.9) % 1;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 12 + 14 * k, (12 + 14 * k) * 0.4, 0, 0, TAU); ctx.stroke();
    }
    const o = S.octo;
    if (!o || !S.fight) return;
    const x0 = o.x, y0 = o.y - 2, x1 = p.x, y1 = p.y - 18;
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1;
    const wob = Math.sin(time * 5) * Math.min(26, d * 0.12);
    const mx = (x0 + x1) / 2 + (-dy / d) * wob, my = (y0 + y1) / 2 + (dx / d) * wob;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#9c3f37'; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    ctx.strokeStyle = '#c2564a'; ctx.lineWidth = 9.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    ctx.strokeStyle = '#f0b9ae'; ctx.lineWidth = 4; ctx.setLineDash([1, 11]);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    ctx.setLineDash([]);
    // 缠在腰上的一圈
    ctx.strokeStyle = '#9c3f37'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 22, 13, 7, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#c2564a'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 22, 13, 7, 0, 0, TAU); ctx.stroke();
  };
})();
