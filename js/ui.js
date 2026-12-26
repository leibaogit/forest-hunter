// 界面：时间与状态栏、目标、装备栏、提示、提示消息、小地图 / 大地图
(function () {
  'use strict';
  const FH = window.FH, U = FH.U, W = FH.W, A = FH.A, P = FH.P, H = FH.H;
  const UI = (FH.UI = {});
  const G = FH.G;
  const TAU = Math.PI * 2;
  const $ = (id) => document.getElementById(id);
  const el = {};
  const IDS = ['hud', 'day-label', 'phase-label', 'clock', 'daybar-now', 'hp-fill', 'hp-text', 'hunger-fill', 'hunger-text',
    'quest-list', 'codex-line', 'home-panel', 'pen-summary', 'btn-eat-berry', 'btn-eat-meat', 'btn-feed-all', 'btn-sleep',
    'prompt', 'tool-gun', 'tool-net', 'ammo-text', 'net-text', 'inv-berry', 'inv-meat', 'inv-fish', 'inv-door', 'carry-slots', 'toasts', 'banner',
    'banner-title', 'banner-sub', 'home-arrow', 'home-dist', 'btn-mute', 'minimap', 'bigmap', 'codex-list', 'fade',
    'btn-eat-fish', 'pond-summary', 'boss', 'boss-hp', 'boss-hp-text', 'boss-time', 'boss-time-text'];

  function setText(e, t) { if (e._t !== t) { e._t = t; e.textContent = t; } }
  function setW(e, pct) { const v = pct.toFixed(1) + '%'; if (e._w !== v) { e._w = v; e.style.width = v; } }
  function show(e, on) { if (e._s !== on) { e._s = on; e.classList.toggle('hidden', !on); } }
  function setDis(e, on) { if (e._d !== on) { e._d = on; e.disabled = on; } }

  UI.init = function () {
    IDS.forEach((id) => (el[id] = $(id)));
    const bind = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); fn(); });
    bind('btn-eat-berry', () => H.eat('berry'));
    bind('btn-eat-meat', () => H.eat('meat'));
    bind('btn-eat-fish', () => H.eat('fish'));
    bind('btn-feed-all', () => H.feedAll());
    bind('btn-sleep', () => H.sleep());
    bind('btn-mute', () => UI.toggleMute());
  };
  UI.toggleMute = function () {
    FH.Audio.setMuted(!FH.Audio.muted);
    el['btn-mute'].textContent = FH.Audio.muted ? '声音：关' : '声音：开';
  };

  function quests() {
    const s = G.stats;
    const kinds = A.ORDER.filter((k) => G.codex[k]).length;
    return [
      { t: '用网网住一只动物', d: s.caught > 0 },
      { t: '背回家，放进兽栏', d: s.penned > 0 },
      { t: '驯服它', d: s.tamed > 0 },
      { t: '给驯服的动物喂食', d: s.fed > 0 },
      { t: '用枪打死动物，得到肉', d: s.kills > 0 },
      { t: '击毙湖里的大章鱼', d: s.octoKills > 0 },
      { t: '下湖捕鱼', d: s.fishCaught > 0 },
      { t: '把鱼放进池塘养大', d: s.pondAdded > 0 },
      { t: '在木屋里吃饭', d: s.ate },
      { t: '天黑前回家，上床睡觉', d: s.slept },
      { t: '驯服全部 8 种动物（' + kinds + ' / 8）', d: kinds >= 8 },
    ];
  }

  let lastToast = '', lastToastAt = 0, bannerTimer = 0;
  UI.toast = function (msg, cls) {
    const now = performance.now();
    if (msg === lastToast && now - lastToastAt < 1500) return;
    lastToast = msg; lastToastAt = now;
    const d = document.createElement('div');
    d.className = 'toast ' + (cls || '');
    d.textContent = msg;
    el.toasts.appendChild(d);
    while (el.toasts.children.length > 3) el.toasts.removeChild(el.toasts.firstChild);
    setTimeout(() => d.classList.add('out'), 2600);
    setTimeout(() => d.remove(), 3100);
  };
  UI.banner = function (title, sub, cls) {
    el.banner.className = cls || '';
    el['banner-title'].textContent = title;
    el['banner-sub'].textContent = sub || '';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.banner.classList.add('hidden'), 3400);
  };

  UI.update = function () {
    const p = G.player, ph = FH.PHASES[G.phaseIdx];
    setText(el['day-label'], '第 ' + G.day + ' 天');
    setText(el['phase-label'], ph.name);
    if (el['phase-label']._k !== ph.key) { el['phase-label']._k = ph.key; el['phase-label'].className = 'phase ' + ph.key; }
    setText(el['clock'], FH.clockString());
    const pos = ((G.time / FH.DAY_LEN) * 100).toFixed(2) + '%';
    if (el['daybar-now']._l !== pos) { el['daybar-now']._l = pos; el['daybar-now'].style.left = pos; }
    setW(el['hp-fill'], U.clamp(p.hp, 0, 100));
    setText(el['hp-text'], String(Math.ceil(Math.max(0, p.hp))));
    setW(el['hunger-fill'], p.hunger);
    setText(el['hunger-text'], String(Math.round(p.hunger)));

    // 装备
    if (el['tool-gun']._a !== (p.tool === 'gun')) { el['tool-gun']._a = p.tool === 'gun'; el['tool-gun'].classList.toggle('active', p.tool === 'gun'); }
    if (el['tool-net']._a !== (p.tool === 'net')) { el['tool-net']._a = p.tool === 'net'; el['tool-net'].classList.toggle('active', p.tool === 'net'); }
    setText(el['ammo-text'], p.reloadT > 0 ? '装弹中…' : p.ammo + ' / ' + P.MAG + ' 发');
    setText(el['net-text'], p.netCd > 0 ? '收回中…' : '就绪');
    setText(el['inv-berry'], String(G.inv.berry));
    setText(el['inv-meat'], String(G.inv.meat));
    setText(el['inv-fish'], String(G.inv.fish));
    setText(el['inv-door'], String(G.inv.door));
    const sig = p.carry.map((a) => a.sp).join(',');
    if (el['carry-slots']._sig !== sig) {
      el['carry-slots']._sig = sig;
      let html = '';
      for (let i = 0; i < P.CARRY_MAX; i++) {
        const a = p.carry[i];
        html += a ? '<div class="carry-slot full">' + A.species(a.sp).name + '</div>' : '<div class="carry-slot"></div>';
      }
      el['carry-slots'].innerHTML = html;
    }

    // 目标
    const qs = quests(), qsig = qs.map((q) => (q.d ? 1 : 0)).join('');
    if (el['quest-list']._sig !== qsig) {
      el['quest-list']._sig = qsig;
      el['quest-list'].innerHTML = qs.map((q) => '<li class="' + (q.d ? 'done' : '') + '">' + q.t + '</li>').join('');
      setText(el['codex-line'], '驯服图鉴 ' + A.ORDER.filter((k) => G.codex[k]).length + ' / ' + A.ORDER.length);
    }

    // 家园面板
    const inHome = H.inCompound(p.x, p.y), inCabin = H.inCabin(p.x, p.y);
    show(el['home-panel'], inHome);
    if (inHome) {
      const groups = {};
      let hungry = 0, tamedN = 0;
      for (const a of G.animals) {
        if (a.state !== 'penned') continue;
        const g = (groups[a.sp] = groups[a.sp] || { n: 0, t: 0 });
        g.n++;
        if (a.tamed) { g.t++; tamedN++; if (a.satiety < 25) hungry++; }
      }
      const keys = Object.keys(groups);
      let txt = keys.length
        ? '兽栏：' + keys.map((k) => A.species(k).name + ' ' + groups[k].n + ' 只' + (groups[k].t ? '（' + groups[k].t + ' 已驯服）' : '（未驯服）')).join(' · ')
        : '兽栏里还没有动物';
      if (hungry) txt += '\n有 ' + hungry + ' 只动物饿了，快喂食！';
      if (el['pen-summary']._t !== txt) { el['pen-summary']._t = txt; el['pen-summary'].textContent = txt; el['pen-summary'].style.whiteSpace = 'pre-line'; }
      setDis(el['btn-eat-berry'], !inCabin || G.inv.berry <= 0 || p.hunger >= 95);
      setDis(el['btn-eat-meat'], !inCabin || G.inv.meat <= 0 || p.hunger >= 95);
      setDis(el['btn-eat-fish'], !inCabin || G.inv.fish <= 0 || p.hunger >= 95);
      setDis(el['btn-feed-all'], tamedN === 0);
      setDis(el['btn-sleep'], !inCabin || G.phase !== 'night' || H.wolvesOut());
      // 池塘
      const pond = G.lake.pond, grown = FH.L.pondGrown();
      let ptxt = pond.length
        ? '池塘：' + pond.length + ' / ' + FH.L.CFG.pondMax + ' 条鱼' + (grown ? '（' + grown + ' 条已长大）' : '（每天早上长大一圈）')
        : '池塘里还没有鱼：去湖里捕几条回来';
      if (el['pond-summary']._t !== ptxt) { el['pond-summary']._t = ptxt; el['pond-summary'].textContent = ptxt; }
    }

    // 交互提示
    const it = G.over || G.sleeping ? null : H.find();
    const ptxt = [H.promptText(it), G.over || G.sleeping ? '' : H.gatePrompt()].filter(Boolean).join('　·　');
    show(el.prompt, !!ptxt);
    if (ptxt) setText(el.prompt, ptxt);

    // 回家方向指示
    const hc = W.homeCenter, vw = window.innerWidth, vh = window.innerHeight;
    const hx = (hc.x - G.cam.x) * G.zoom, hy = (hc.y - G.cam.y) * G.zoom;
    const off = !inHome && (hx < 90 || hx > vw - 90 || hy < 90 || hy > vh - 110);
    show(el['home-arrow'], off);
    if (off) {
      // 放在屏幕中心朝家方向的一个椭圆上，避开四周的面板
      const ang = Math.atan2(hy - vh / 2, hx - vw / 2);
      const rx = Math.max(120, vw / 2 - 330), ry = Math.max(100, vh / 2 - 150);
      const ax = vw / 2 + Math.cos(ang) * rx, ay = vh / 2 + Math.sin(ang) * ry;
      el['home-arrow'].style.transform = 'translate(' + ax.toFixed(0) + 'px,' + ay.toFixed(0) + 'px)';
      el['home-arrow'].firstElementChild.style.transform = 'rotate(' + (ang + Math.PI / 2).toFixed(3) + 'rad)';
      setText(el['home-dist'], '家 ' + Math.round(U.dist(p.x, p.y, hc.x, hc.y) / 10) + ' 米');
    }

    // 拾取提示合并
    const acc = G.pickAcc;
    if (acc.berry || acc.meat || acc.fish) {
      const parts = [];
      if (acc.berry) parts.push(A.FOOD_NAME.berry + ' +' + acc.berry);
      if (acc.meat) parts.push(A.FOOD_NAME.meat + ' +' + acc.meat);
      if (acc.fish) parts.push(A.FOOD_NAME.fish + ' +' + acc.fish);
      UI.toast('拾取：' + parts.join('、'), 'good');
      acc.berry = 0; acc.meat = 0; acc.fish = 0;
    }

    // 大章鱼：血量、限时
    const fight = G.lake.fight, octo = G.lake.octo;
    show(el.boss, !!fight);
    if (fight && octo) {
      setW(el['boss-hp'], (octo.hp / octo.maxHp) * 100);
      setText(el['boss-hp-text'], String(Math.max(0, octo.hp)));
      setW(el['boss-time'], (1 - fight.t / fight.limit) * 100);
      setText(el['boss-time-text'], String(Math.max(0, Math.ceil(fight.limit - fight.t))));
    }

    el.fade.style.opacity = G.fade.toFixed(2);
    drawMap(el.minimap, false);
  };

  function drawMap(cv, big) {
    const c = cv.getContext('2d'), w = cv.width, h = cv.height, sx = w / W.w, sy = h / W.h;
    c.clearRect(0, 0, w, h);
    c.drawImage(W.ground, 0, 0, w, h);
    if (G.phase === 'night') { c.fillStyle = 'rgba(10,14,50,0.38)'; c.fillRect(0, 0, w, h); }
    // 地名
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold ' + (big ? 26 : 22) + 'px sans-serif';
    c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,0.55)'; c.fillStyle = 'rgba(255,255,255,0.92)';
    const labels = [['森林', 1250, 420], ['草原', 1500, 2220], ['山地', 3180, 1250], ['湖泊', 620, 1000]];
    for (const l of labels) { c.strokeText(l[0], l[1] * sx, l[2] * sy); c.fillText(l[0], l[1] * sx, l[2] * sy); }
    // 家园
    const hm = W.home;
    c.lineWidth = big ? 4 : 3; c.strokeStyle = '#ffd98a';
    c.strokeRect(hm.x * sx, hm.y * sy, hm.w * sx, hm.h * sy);
    c.fillStyle = '#ffd98a';
    const cb = W.cabin, hx = (cb.x + cb.w / 2) * sx, hy = (cb.y + cb.h / 2) * sy, hs = big ? 9 : 7;
    c.fillRect(hx - hs * 0.7, hy, hs * 1.4, hs * 0.9);
    c.fillStyle = '#c8553d';
    c.beginPath(); c.moveTo(hx - hs, hy); c.lineTo(hx, hy - hs); c.lineTo(hx + hs, hy); c.closePath(); c.fill();
    c.font = 'bold ' + (big ? 22 : 20) + 'px sans-serif';
    c.strokeText('家园', hx, hm.y * sy - (big ? 20 : 16)); c.fillText('家园', hx, hm.y * sy - (big ? 20 : 16));
    // 湖里的大章鱼
    const lk = W.lake, S = G.lake;
    if (S.octo || !S.octoDead) {
      const ox = (S.octo ? S.octo.x : lk.x) * sx, oy = (S.octo ? S.octo.y : lk.y) * sy;
      c.fillStyle = '#b04ad6'; c.strokeStyle = '#ffffff'; c.lineWidth = big ? 3 : 2;
      c.beginPath(); c.arc(ox, oy, big ? 10 : 7, 0, TAU); c.fill(); c.stroke();
      if (big) { c.font = 'bold 18px sans-serif'; c.strokeText('章鱼', ox, oy - 18); c.fillText('章鱼', ox, oy - 18); }
    }
    // 动物
    const blink = Math.floor(G.clock * 3) % 2 === 0;
    for (const a of G.animals) {
      if (a.state === 'carried') continue;
      const s = A.species(a.sp);
      let col = '#ffffff';
      if (a.state === 'netted') col = '#ffe14a';
      else if (s.predator) col = '#ff4b3e';
      else if (s.flying) col = '#9fd8ff';
      c.fillStyle = col;
      const r = (big ? 5 : 4) + (s.predator ? 1 : 0) + (a.state === 'penned' ? -1.5 : 0);
      c.globalAlpha = s.predator && !big && G.phase === 'night' && !blink ? 0.35 : 1;
      c.beginPath(); c.arc(a.x * sx, a.y * sy, r, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // 玩家
    const p = G.player;
    if (!big) {
      c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2;
      c.strokeRect(G.cam.x * sx, G.cam.y * sy, (window.innerWidth / G.zoom) * sx, (window.innerHeight / G.zoom) * sy);
    }
    c.fillStyle = '#5df07a'; c.strokeStyle = '#ffffff'; c.lineWidth = big ? 4 : 3;
    c.beginPath(); c.arc(p.x * sx, p.y * sy, big ? 9 : 7, 0, TAU); c.fill(); c.stroke();
  }

  // 大地图（打开时游戏暂停）
  UI.drawBigMap = function () {
    drawMap(el.bigmap, true);
    el['codex-list'].innerHTML = A.ORDER.map((k) => {
      const got = G.codex[k];
      return '<li class="' + (got ? 'got' : '') + '"><span>' + A.species(k).name + '</span><span>' + (got ? '已驯服' : '未驯服') + '</span></li>';
    }).join('');
  };

  UI.showGameOver = function (reason) {
    const kinds = A.ORDER.filter((k) => G.codex[k]).length;
    $('go-title').textContent = '你' + reason;
    $('go-stats').textContent = '存活 ' + G.day + ' 天 · 驯服 ' + G.stats.tamed + ' 只 · 猎杀 ' + G.stats.kills + ' 只 · 图鉴 ' + kinds + ' / ' + A.ORDER.length;
    $('gameover').classList.remove('hidden');
  };
})();
