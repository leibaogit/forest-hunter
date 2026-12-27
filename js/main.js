// 主循环：输入、时间与昼夜、镜头、绘制
(function () {
  'use strict';
  const FH = window.FH, U = FH.U, W = FH.W, A = FH.A, P = FH.P, H = FH.H, UI = FH.UI;
  const G = FH.G, PHASES = FH.PHASES, TAU = Math.PI * 2;
  const $ = (id) => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const dl = document.createElement('canvas');
  let dpr = 1, last = 0;

  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  // 按键名：有的输入法 / 虚拟键盘不给 e.code，这时退回用 e.key
  function keyName(e) {
    if (e.code) return e.code;
    const k = (e.key || '').toLowerCase();
    if (k.length === 1 && k >= 'a' && k <= 'z') return 'Key' + k.toUpperCase();
    if (k.length === 1 && k >= '0' && k <= '9') return 'Digit' + k;
    if (k === ' ') return 'Space';
    if (k === 'esc') return 'Escape';
    if (k === 'enter') return 'Enter';
    if (k === 'tab') return 'Tab';
    if (k.indexOf('arrow') === 0) return 'Arrow' + k.charAt(5).toUpperCase() + k.slice(6);
    return e.key || '';
  }
  // 把键盘焦点交还给游戏（点过按钮、或者浏览器把焦点拿走之后）
  function grabFocus() {
    const a = document.activeElement;
    if (a && a !== document.body && a.blur) a.blur();
    try { window.focus(); } catch (e) { /* 忽略 */ }
    document.body.classList.remove('nofocus');
  }
  FH.clockString = function () {
    let t = G.time;
    for (const ph of PHASES) {
      if (t < ph.dur) {
        const h = U.lerp(ph.h0, ph.h1, t / ph.dur) % 24, hh = Math.floor(h);
        return pad(hh) + ':' + pad(Math.floor((h - hh) * 60));
      }
      t -= ph.dur;
    }
    return '06:00';
  };

  FH.setPhase = function (idx, silent) {
    G.phaseIdx = idx;
    G.phase = PHASES[idx].key;
    if (silent) return;
    const key = G.phase, p = G.player;
    if (key === 'noon') UI.banner('中午', '抓紧时间捕猎', 'noon');
    else if (key === 'evening') {
      UI.banner('傍晚', '天快黑了，该回家了', 'evening');
      FH.Audio.play('dusk');
      if (!H.inCompound(p.x, p.y)) UI.toast('天快黑了，夜里猎食者会来吃你', 'warn');
    } else if (key === 'night') {
      UI.banner('夜晚', '狼群会从院门进院子，用枪守住兽栏和池塘', 'night');
      H.startNight();
    }
  };

  G.reset = function () {
    G.day = 1; G.time = 0; G.clock = 0;
    G.over = false; G.won = false; G.paused = false; G.mapOpen = false; G.sleeping = false; G.sleepDone = false; G.fade = 0;
    G.animals = []; G.pickups = []; G.nets = []; G.tracers = []; G.pickAcc = { berry: 0, meat: 0, fish: 0 };
    G.inv = { berry: 2, meat: 0, fish: 0 };
    G.stats = { caught: 0, penned: 0, tamed: 0, fed: 0, kills: 0, refunds: 0, ate: false, slept: false, octoKills: 0, fishCaught: 0, pondAdded: 0, lost: 0, doorsLost: 0 };
    G.codex = {};
    A.ORDER.forEach((k) => (G.codex[k] = false));
    G.keys = {}; G.mouse.down = false; G.shake = 0; G.hurtFlash = 0;
    G.raid = null;
    W.build();
    FH.L.reset();
    G.player = P.create(1800, 1490); // 出生在南门里的路上，一眼能看到院门
    A.fill();
    FH.setPhase(0, true);
    centerCamera(true);
  };

  FH.gameOver = function (reason) {
    if (G.over) return;
    G.over = true;
    G.player.hp = 0;
    G.mouse.down = false;
    FH.Audio.play('over');
    UI.showGameOver(reason);
  };

  function viewSize() { return { w: window.innerWidth / G.zoom, h: window.innerHeight / G.zoom }; }
  function centerCamera(snap) {
    const p = G.player, v = viewSize();
    const tx = v.w >= W.w ? -(v.w - W.w) / 2 : U.clamp(p.x - v.w / 2, 0, W.w - v.w);
    const ty = v.h >= W.h ? -(v.h - W.h) / 2 : U.clamp(p.y - v.h / 2, 0, W.h - v.h);
    if (snap) { G.cam.x = tx; G.cam.y = ty; }
    else {
      const k = Math.min(1, 0.016 * 10);
      G.cam.x += (tx - G.cam.x) * k;
      G.cam.y += (ty - G.cam.y) * k;
    }
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    // 高分屏上画布的实际像素更大，必须把显示尺寸固定为窗口大小，否则只会显示左上角一小块
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    G.zoom = U.clamp(Math.min(window.innerWidth / 1300, window.innerHeight / 760), 0.8, 1.7);
    if (G.player) centerCamera(true);
  }

  // ---------- 输入 ----------
  function setPaused(on) {
    if (!G.running || G.over) return;
    G.paused = on;
    G.mouse.down = false;
    G.keys = {};
    $('pause').classList.toggle('hidden', !on);
  }
  function setMap(on) {
    if (!G.running || G.over) return;
    G.mapOpen = on;
    G.paused = on;
    G.mouse.down = false;
    G.keys = {};
    $('mapview').classList.toggle('hidden', !on);
    if (on) UI.drawBigMap();
  }
  // 一键全屏：收起所有卡片，地图上什么也不挡；再按一次恢复。
  // 只收卡片，不请求浏览器全屏：请求全屏会改变窗口和键盘焦点，之后按键就收不到了。
  function setClean(on) {
    G.clean = on;
    document.body.classList.toggle('clean', on);
    grabFocus();
  }

  function start() {
    FH.Audio.init();
    grabFocus();
    G.running = true;
    G.paused = false;
    $('start').classList.add('hidden');
    $('gameover').classList.add('hidden');
    $('pause').classList.add('hidden');
    $('mapview').classList.add('hidden');
    $('hud').classList.remove('hidden');
    UI.banner('第 1 天 · 早上', '院门是关着的：走到门口按 C 开门，出门捕猎', 'morning');
  }
  function restart() { G.reset(); start(); }

  window.addEventListener('keydown', (e) => {
    const c = keyName(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
    if (!G.running) { if (c === 'Enter' || c === 'Space') start(); return; }
    if (e.repeat) return;
    if (c === 'KeyM') { setMap(!G.mapOpen); return; }
    if (c === 'KeyP' || c === 'Escape' || c === 'KeyH') {
      if (G.mapOpen) setMap(false); else if (c !== 'KeyH' || !G.paused) setPaused(!G.paused);
      return;
    }
    if (c === 'KeyN') { UI.toggleMute(); return; }
    if (c === 'KeyV') { setClean(!G.clean); return; }
    if (G.paused || G.over || G.sleeping) return;
    G.keys[c] = true;
    switch (c) {
      case 'Digit1': P.setTool('gun'); break;
      case 'Digit2': P.setTool('net'); break;
      case 'KeyQ': P.setTool(G.player.tool === 'gun' ? 'net' : 'gun'); break;
      case 'KeyR': P.reload(); break;
      case 'KeyE': H.interact(); break;
      case 'KeyF': H.eatAny(); break;
      case 'KeyG': H.feedAll(); break;
      case 'KeyZ': H.sleep(); break;
      case 'KeyC': H.gateAction(); break;
      case 'Space': P.use(); break;
    }
  });
  window.addEventListener('keyup', (e) => { G.keys[keyName(e)] = false; });
  window.addEventListener('blur', () => {
    G.keys = {}; G.mouse.down = false;
    // 焦点被别的窗口 / 输入框拿走：提醒点一下游戏画面
    if (G.running && !G.over) document.body.classList.add('nofocus');
  });
  window.addEventListener('focus', () => document.body.classList.remove('nofocus'));
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.running && !G.over && !G.paused) setPaused(true); });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', resize);
  canvas.addEventListener('mousemove', (e) => { G.mouse.x = e.clientX; G.mouse.y = e.clientY; });
  canvas.addEventListener('mousedown', (e) => {
    e.preventDefault();
    if (!G.running || G.paused || G.over || G.sleeping) return;
    grabFocus();
    FH.Audio.init();
    G.mouse.x = e.clientX; G.mouse.y = e.clientY;
    G.mouse.wx = G.cam.x + G.mouse.x / G.zoom; G.mouse.wy = G.cam.y + G.mouse.y / G.zoom;
    if (e.button === 0) { G.mouse.down = true; P.use(); }
    else if (e.button === 2) P.throwNet();
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) G.mouse.down = false; });
  $('btn-start').addEventListener('click', start);
  $('btn-resume').addEventListener('click', () => setPaused(false));
  $('btn-restart').addEventListener('click', restart);
  $('btn-restart-p').addEventListener('click', restart);

  // ---------- 更新 ----------
  function update(dt) {
    G.clock += dt;
    if (G.sleeping) {
      // 睡觉：画面变黑 → 跳到第二天早上 → 变亮
      if (!G.sleepDone) {
        G.fade = Math.min(1, G.fade + dt * 1.5);
        if (G.fade >= 1) { G.sleepDone = true; H.newDay(true); }
      } else {
        G.fade = Math.max(0, G.fade - dt * 1.1);
        if (G.fade <= 0) G.sleeping = false;
      }
      return;
    }
    // 和章鱼搏斗的时候时间不走
    const fighting = !!(G.lake && G.lake.fight);
    if (!fighting) G.time += dt;
    if (G.time >= FH.DAY_LEN) H.newDay(false);
    else {
      let idx = 0, t = G.time;
      while (idx < PHASES.length - 1 && t >= PHASES[idx].dur) { t -= PHASES[idx].dur; idx++; }
      if (idx !== G.phaseIdx) FH.setPhase(idx);
    }
    G.mouse.wx = G.cam.x + G.mouse.x / G.zoom;
    G.mouse.wy = G.cam.y + G.mouse.y / G.zoom;
    if (G.mouse.down) P.use();
    P.update(dt);
    if (G.over) return;
    P.updateNets(dt);
    for (const a of G.animals) if (!a.dead) A.update(a, dt);
    G.animals = G.animals.filter((a) => !a.dead);
    H.raidTick(dt);
    for (const g of W.gates) if (g.door && g.door.shake > 0) g.door.shake -= dt;
    FH.L.update(dt);
    if (G.over) return;
    P.updatePickups(dt);
    FH.fx.update(dt);
    for (const t of G.tracers) t.t += dt;
    G.tracers = G.tracers.filter((t) => t.t < 0.09);
    if (G.shake > 0) G.shake -= dt;
    if (G.hurtFlash > 0) G.hurtFlash -= dt;
    const p = G.player, v = viewSize();
    const tx = v.w >= W.w ? -(v.w - W.w) / 2 : U.clamp(p.x - v.w / 2, 0, W.w - v.w);
    const ty = v.h >= W.h ? -(v.h - W.h) / 2 : U.clamp(p.y - v.h / 2, 0, W.h - v.h);
    const k = Math.min(1, dt * 10);
    G.cam.x += (tx - G.cam.x) * k;
    G.cam.y += (ty - G.cam.y) * k;
  }

  // ---------- 绘制 ----------
  function light() {
    const t = G.time;
    if (t < 60) return { dark: 0.3 * (1 - U.smooth(0, 10, t)), warm: 0.07 * (1 - U.smooth(0, 20, t)) };
    if (t < 120) return { dark: 0, warm: 0 };
    if (t < 165) {
      const k = (t - 120) / 45;
      return { dark: 0.34 * U.smooth(0.35, 1, k), warm: 0.2 * U.smooth(0, 0.7, k) };
    }
    const k = (t - 165) / 75;
    return { dark: U.lerp(0.34, 0.66, U.smooth(0, 0.12, k)) - 0.36 * U.smooth(0.88, 1, k), warm: 0.2 * (1 - U.smooth(0, 0.1, k)) };
  }
  function drawLighting(cx, cy) {
    const L = light(), vw = window.innerWidth, vh = window.innerHeight, z = G.zoom, p = G.player;
    if (L.warm > 0.003) { ctx.fillStyle = 'rgba(255,132,48,' + L.warm.toFixed(3) + ')'; ctx.fillRect(0, 0, vw, vh); }
    if (L.dark <= 0.003) return;
    if (dl.width !== vw || dl.height !== vh) { dl.width = vw; dl.height = vh; }
    const d = dl.getContext('2d');
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, vw, vh);
    d.fillStyle = 'rgba(8,12,42,' + L.dark.toFixed(3) + ')';
    d.fillRect(0, 0, vw, vh);
    d.globalCompositeOperation = 'destination-out';
    const hole = (wx, wy, r, strength) => {
      const sx = (wx - cx) * z, sy = (wy - cy) * z, sr = r * z;
      if (sx < -sr || sy < -sr || sx > vw + sr || sy > vh + sr) return;
      const g = d.createRadialGradient(sx, sy, 0, sx, sy, sr);
      g.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
      g.addColorStop(0.6, 'rgba(0,0,0,' + strength * 0.5 + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g;
      d.beginPath(); d.arc(sx, sy, sr, 0, TAU); d.fill();
    };
    hole(p.x, p.y - 16, 210, 0.92);
    const cb = W.cabin;
    hole(cb.x + cb.w / 2, cb.y + cb.h / 2, 240, 0.95);
    ctx.drawImage(dl, 0, 0, vw, vh);
    // 家的暖光
    const sx = (cb.x + cb.w / 2 - cx) * z, sy = (cb.y + cb.h / 2 - cy) * z, sr = 240 * z;
    if (sx > -sr && sy > -sr && sx < vw + sr && sy < vh + sr) {
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      g.addColorStop(0, 'rgba(255,196,110,0.2)');
      g.addColorStop(1, 'rgba(255,196,110,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    }
  }

  function render() {
    const p = G.player, vw = window.innerWidth, vh = window.innerHeight, z = G.zoom;
    let cx = G.cam.x, cy = G.cam.y;
    if (G.shake > 0 && !G.paused) { cx += U.rand(-4, 4); cy += U.rand(-4, 4); }
    const vw2 = vw / z, vh2 = vh / z;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1c2a1e';
    ctx.fillRect(0, 0, vw, vh);
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-cx, -cy);
    W.drawGround(ctx, cx, cy, vw2, vh2);
    W.drawWater(ctx, cx, cy, vw2, vh2, G.clock);
    FH.L.drawWater(ctx, cx, cy, vw2, vh2, G.clock);
    const vis = (x, y) => x > cx - 90 && x < cx + vw2 + 90 && y > cy - 110 && y < cy + vh2 + 90;
    const list = [];
    W.addDrawables(list, cx, cy, vw2, vh2);
    for (const a of G.animals) if (a.state !== 'carried' && vis(a.x, a.y)) list.push({ y: a.y, draw: () => A.draw(ctx, a) });
    for (const k of G.pickups) list.push({ y: k.y, draw: () => P.drawPickup(ctx, k) });
    list.push({ y: p.y, draw: () => P.draw(ctx) });
    for (const n of G.nets) list.push({ y: n.y + 60, draw: () => P.drawNet(ctx, n) });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.draw();
    FH.L.drawOver(ctx, G.clock);
    for (const t of G.tracers) {
      ctx.strokeStyle = 'rgba(255,240,180,' + (1 - t.t / 0.09).toFixed(2) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,220,120,' + (1 - t.t / 0.09).toFixed(2) + ')';
      U.circ(ctx, t.x1, t.y1, 7);
    }
    FH.fx.draw(ctx);
    ctx.restore();
    drawLighting(cx, cy);
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-cx, -cy);
    for (const a of G.animals) if (a.state !== 'carried' && vis(a.x, a.y)) A.drawStatus(ctx, a);
    for (const g of W.gates) if (vis(g.cx, g.cy)) W.drawGateStatus(ctx, g);
    ctx.restore();
    if (G.hurtFlash > 0) {
      ctx.fillStyle = 'rgba(220,40,30,' + (G.hurtFlash * 0.9).toFixed(3) + ')';
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  // 某一帧出了错：记一次日志，然后继续跑下一帧（否则整个游戏会卡死、人物动不了）
  let lastErr = '';
  function guard(fn) {
    try { fn(); } catch (e) {
      const m = String((e && e.stack) || e);
      if (m !== lastErr) { lastErr = m; console.error(e); }
    }
  }
  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    if (G.running && !G.paused && !G.over) guard(() => update(dt));
    if (G.player) {
      guard(() => render());
      if (G.running) guard(() => UI.update());
    }
    requestAnimationFrame(frame);
  }

  // 调试 / 自动化测试用：手动推进一帧
  FH.debug = { update, render };

  UI.init();
  G.reset();
  W.setCtx(ctx);
  resize();
  requestAnimationFrame(frame);
})();
