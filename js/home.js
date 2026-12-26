// 家园：拾取 / 放进兽栏 / 驯服 / 喂食 / 吃饭 / 睡觉，以及每天早上的结算和夜里的猎食者
(function () {
  'use strict';
  const FH = window.FH, U = FH.U, W = FH.W, A = FH.A, P = FH.P;
  const H = (FH.H = {});
  const G = FH.G;
  const FOOD = A.FOOD_NAME;
  const TAU = Math.PI * 2;

  H.inCompound = (x, y) => U.inRect(x, y, W.home);
  H.inCabin = (x, y) => U.inRect(x, y, W.cabinInner);
  H.inPen = (x, y) => U.inRect(x, y, W.penInner);
  // ---------- 院门 ----------
  function nearGate(p) {
    let g = null, bd = 130;
    for (const gt of W.gates) {
      const d = U.dist(p.x, p.y, gt.cx, gt.cy);
      if (d < bd) { bd = d; g = gt; }
    }
    return g;
  }
  function inDoorway(x, y) {
    for (const gt of W.gates) if (Math.abs(x - gt.cx) < 46 && Math.abs(y - gt.cy) < 58) return true;
    return false;
  }
  function openDoorNear(p) {
    let best = null, bd = 1e9;
    for (const gt of W.gates) {
      if (!gt.door || gt.door.closed) continue;
      const d = U.dist(p.x, p.y, gt.cx, gt.cy);
      if (d < bd) { bd = d; best = gt; }
    }
    return best;
  }
  // 只有站在院门口、木屋里或院子里才能关门（免得把自己关在外面）
  H.canClose = function () {
    const p = G.player;
    return H.inCompound(p.x, p.y) || H.inCabin(p.x, p.y) || inDoorway(p.x, p.y);
  };
  function closeDoor(g) {
    const p = G.player;
    g.door.closed = true;
    W.collide(p, p.r, {});
    if (!H.inCompound(p.x, p.y)) { p.x = g.ix; p.y = g.iy; } // 站在门口关门：人被挤进院子里
    FH.Audio.play('gate');
    FH.UI.toast(g.name + '关上了', 'good');
  }
  // 按 C：走到院子门口时给这个门装上院门；装好之后开关门。关门只限人在门口 / 木屋 / 院子里
  H.gateAction = function () {
    const p = G.player, g = nearGate(p);
    if (!g) {
      if (!H.canClose()) { FH.UI.toast('走到院子门口才能装门、开关门', ''); return; }
      // 人在院子或木屋里：把最近的一扇开着的院门关上
      const best = openDoorNear(p);
      if (!best) { FH.Audio.play('error'); FH.UI.toast('这里没有院门。走到院子门口按 C 装上', ''); return; }
      closeDoor(best);
      return;
    }
    if (!g.door) {
      if (G.inv.door <= 0) { FH.Audio.play('error'); FH.UI.toast('没有院门了（每天早上补到 2 扇）', 'warn'); return; }
      G.inv.door--;
      g.door = { closed: false, hp: W.DOOR_HP, max: W.DOOR_HP, shake: 0 };
      FH.Audio.play('gate');
      FH.UI.toast(g.name + '装上了院门，再按 C 关门', 'good');
      return;
    }
    if (g.door.closed) {
      g.door.closed = false;
      FH.Audio.play('gate');
      FH.UI.toast(g.name + '打开了', '');
      return;
    }
    if (!H.canClose()) { FH.Audio.play('error'); FH.UI.toast('只能从院子里面关门', 'warn'); return; }
    closeDoor(g);
  };
  H.gatePrompt = function () {
    const p = G.player, g = nearGate(p);
    if (g) {
      if (!g.door) return G.inv.door > 0 ? 'C  给' + g.name + '装上院门（还有 ' + G.inv.door + ' 扇）' : '没有院门了（每天早上补到 2 扇）';
      if (g.door.closed) return 'C  打开' + g.name;
      return H.canClose() ? 'C  关上' + g.name : '只能从院子里面关门';
    }
    if (H.canClose()) {
      const best = openDoorNear(p);
      if (best) return 'C  关上' + best.name;
    }
    return '';
  };

  function nearRect(p, r, reach) {
    return U.dist(p.x, p.y, U.clamp(p.x, r.x, r.x + r.w), U.clamp(p.y, r.y, r.y + r.h)) < reach;
  }

  // 玩家按 E 时会做什么
  H.find = function () {
    const p = G.player;
    let best = null, bd = 1e9;
    for (const a of G.animals) {
      if (a.state !== 'netted') continue;
      const d = U.dist(p.x, p.y, a.x, a.y) - A.species(a.sp).r;
      if (d < 44 && d < bd) { best = a; bd = d; }
    }
    if (best) return { kind: 'pickup', a: best };
    if (H.inPen(p.x, p.y)) {
      if (p.carry.length) return { kind: 'release' };
      let near = null;
      bd = 1e9;
      for (const a of G.animals) {
        if (a.state !== 'penned') continue;
        const d = U.dist(p.x, p.y, a.x, a.y) - A.species(a.sp).r;
        if (d < 46 && d < bd) { near = a; bd = d; }
      }
      if (near) return { kind: near.tamed ? 'feed' : 'tame', a: near };
      return null;
    }
    for (const b of W.bushes) if (b.berries > 0 && U.dist(p.x, p.y, b.x, b.y) < 48) return { kind: 'bush', b };
    if (H.inCabin(p.x, p.y)) {
      if (nearRect(p, W.bed, 40)) return { kind: 'sleep' };
      if (nearRect(p, W.table, 40)) return { kind: 'eat' };
    }
    // 池塘：手里有鱼就放进去，没有就捞一条最肥的上来
    const pd = W.pond;
    if ((W.pondD(p.x, p.y) - 1) * pd.ry < 46) {
      const L = FH.L, n = G.lake.pond.length;
      if (G.inv.fish > 0 && n < L.CFG.pondMax) return { kind: 'pond', mode: 'put', n };
      let stage = 0;
      for (const f of G.lake.pond) stage = Math.max(stage, f.stage);
      if (stage) return { kind: 'pond', mode: 'take', stage };
      return { kind: 'pond', mode: 'empty' };
    }
    return null;
  };
  H.promptText = function (it) {
    const p = G.player;
    if (!it) return '';
    const s = A.species(it.a ? it.a.sp : '');
    switch (it.kind) {
      case 'pickup': return p.carry.length >= P.CARRY_MAX ? '背不动了（最多背 3 只）' : 'E  背起' + s.name;
      case 'release': return 'E  把 ' + p.carry.length + ' 只动物放进兽栏';
      case 'tame': return 'E  安抚' + s.name + '（' + it.a.tame + ' / ' + s.tameNeed + '）';
      case 'feed': return 'E  喂食' + s.name + '（' + FOOD[s.diet] + '，饱食 ' + Math.round(it.a.satiety) + '%）';
      case 'bush': return 'E  采摘浆果';
      case 'pond':
        if (it.mode === 'put') return 'E  把鱼放进池塘（' + it.n + ' / ' + FH.L.CFG.pondMax + '）';
        if (it.mode === 'take') return 'E  捞起一条' + FH.L.STAGE_NAME[it.stage] + '（鱼 +' + it.stage + '）';
        return '池塘里还没有鱼，去湖里捕几条回来';
      case 'sleep':
        if (G.phase === 'morning' || G.phase === 'noon') return '天还亮着，天黑以后再睡';
        if (G.phase === 'evening') return '傍晚了，狼群马上就到——天黑后守住院子再睡';
        return H.wolvesOut() ? '狼群还在院子里，先用枪把它们打跑' : 'E  上床睡觉（睡到明天早上）';
      case 'eat': return G.inv.berry + G.inv.meat + G.inv.fish > 0 ? 'E  吃饭' : '没有吃的了，去打猎、捕鱼或采浆果';
    }
    return '';
  };

  H.interact = function () {
    const p = G.player, it = H.find();
    if (!it) {
      if (p.carry.length) FH.UI.toast('把背着的动物带回家，走进兽栏按 E 放下', '');
      return;
    }
    const s = A.species(it.a ? it.a.sp : '');
    switch (it.kind) {
      case 'pickup':
        if (p.carry.length >= P.CARRY_MAX) { FH.UI.toast('背不动了，最多背 3 只', 'warn'); FH.Audio.play('error'); return; }
        A.pickup(it.a);
        FH.Audio.play('pickup');
        FH.UI.toast('背起了' + s.name + '（' + p.carry.length + ' / ' + P.CARRY_MAX + '）', 'good');
        break;
      case 'release': {
        const names = p.carry.map((a) => A.species(a.sp).name);
        p.carry.forEach((a) => A.releaseToPen(a));
        G.stats.penned += p.carry.length;
        p.carry = [];
        FH.Audio.play('catch');
        FH.UI.toast('放进兽栏：' + names.join('、') + '。靠近它按 E 驯服', 'good');
        break;
      }
      case 'tame':
        if (p.actCd > 0) return;
        p.actCd = 0.4;
        it.a.tame++;
        FH.fx.hearts(it.a.x, it.a.y - s.r * 1.6, 2);
        if (it.a.tame >= s.tameNeed) {
          it.a.tamed = true;
          it.a.satiety = 55;
          it.a.starveT = 0;
          G.stats.tamed++;
          G.codex[it.a.sp] = true;
          FH.Audio.play('tame');
          FH.fx.hearts(it.a.x, it.a.y - s.r * 1.6, 6);
          FH.UI.toast('驯服成功！' + s.name + ' 成了你的伙伴，记得喂它', 'good');
          H.checkWin();
        } else FH.Audio.play('pat');
        break;
      case 'feed':
        if (G.inv[s.diet] <= 0) {
          FH.UI.toast('没有' + FOOD[s.diet] + '了，' + s.name + '吃这个', 'warn');
          FH.Audio.play('error');
          return;
        }
        H.feedOne(it.a);
        FH.Audio.play('feed');
        FH.UI.toast('喂了' + s.name + '（' + FOOD[s.diet] + ' -1）', 'good');
        break;
      case 'bush':
        G.inv.berry += it.b.berries;
        FH.UI.toast('+' + it.b.berries + ' 浆果', 'good');
        it.b.berries = 0;
        FH.Audio.play('pickup');
        break;
      case 'sleep': H.sleep(); break;
      case 'eat': H.eatAny(); break;
      case 'pond':
        if (it.mode === 'put') {
          G.inv.fish--;
          G.stats.pondAdded++;
          const n = FH.L.addPondFish();
          FH.Audio.play('splash');
          FH.UI.toast('把一条鱼放进了池塘（' + n + ' / ' + FH.L.CFG.pondMax + '），每天早上长大一圈', 'good');
        } else if (it.mode === 'take') {
          FH.L.takePondFish();
          G.inv.fish += it.stage;
          FH.Audio.play('catch');
          FH.UI.toast('捞起一条' + FH.L.STAGE_NAME[it.stage] + '（鱼 +' + it.stage + '）', 'good');
        } else {
          FH.Audio.play('error');
          FH.UI.toast('池塘里还没有鱼。去湖里捕几条回来', '');
        }
        break;
    }
  };

  H.feedOne = function (a) {
    const s = A.species(a.sp);
    G.inv[s.diet]--;
    a.fed[s.diet]++;
    a.satiety = Math.min(100, a.satiety + 50);
    a.starveT = 0;
    G.stats.fed++;
    FH.fx.hearts(a.x, a.y - s.r * 1.6, 2);
  };
  H.feedAll = function () {
    const p = G.player;
    if (!H.inCompound(p.x, p.y)) { FH.UI.toast('回到家才能喂食', 'warn'); FH.Audio.play('error'); return; }
    let n = 0;
    for (const a of G.animals) {
      if (a.state !== 'penned' || !a.tamed || a.satiety > 70) continue;
      if (G.inv[A.species(a.sp).diet] <= 0) continue;
      H.feedOne(a);
      n++;
    }
    if (n) { FH.Audio.play('feed'); FH.UI.toast('喂了 ' + n + ' 只动物', 'good'); }
    else { FH.UI.toast('没有需要喂的动物，或者饲料不够', ''); FH.Audio.play('error'); }
  };

  H.eat = function (type) {
    const p = G.player;
    if (!H.inCabin(p.x, p.y)) { FH.UI.toast('要回到木屋里才能吃饭', 'warn'); FH.Audio.play('error'); return false; }
    if (G.inv[type] <= 0) { FH.UI.toast('没有' + FOOD[type] + '了', 'warn'); FH.Audio.play('error'); return false; }
    if (p.hunger >= 95) { FH.UI.toast('还不饿', ''); return false; }
    G.inv[type]--;
    const gain = type === 'fish' ? 45 : 40;
    p.hunger = Math.min(100, p.hunger + gain);
    p.hp = Math.min(100, p.hp + 6);
    G.stats.ate = true;
    FH.Audio.play('eat');
    FH.UI.toast('吃了' + FOOD[type] + '，饱食 +' + gain, 'good');
    return true;
  };
  H.eatAny = function () {
    return G.inv.berry > 0 ? H.eat('berry') : G.inv.meat > 0 ? H.eat('meat') : H.eat('fish');
  };
  // 夜里还有狼在（没被打死）
  H.wolvesOut = () => G.animals.some((a) => a.sp === 'wolf' && a.state === 'wild');

  H.sleep = function () {
    const p = G.player;
    if (G.sleeping) return;
    if (!H.inCabin(p.x, p.y)) { FH.UI.toast('要回到木屋里才能睡觉', 'warn'); FH.Audio.play('error'); return; }
    if (G.phase === 'morning' || G.phase === 'noon') { FH.UI.toast('天还亮着，天黑以后再睡', ''); return; }
    if (G.phase === 'evening') { FH.UI.toast('傍晚了，狼群马上就到——天黑后守住院子再睡', 'warn'); FH.Audio.play('error'); return; }
    if (H.wolvesOut()) { FH.UI.toast('狼群还在院子里，先用枪把它们打跑！', 'warn'); FH.Audio.play('error'); return; }
    G.sleeping = true;
    G.sleepDone = false;
    G.stats.slept = true;
    FH.Audio.play('sleep');
  };

  // 新的一天：结算动物产出、浆果重新长出、野生动物补充
  H.newDay = function (slept) {
    const p = G.player;
    G.day++;
    G.time = 0;
    G.raid = null;
    const grown = FH.L.newDay();
    // 夜里的狼：睡醒就消失了；没睡的话它们自己跑回森林
    if (slept) G.animals = G.animals.filter((a) => !(a.sp === 'wolf' && (a.state === 'wild' || a.state === 'leaving')));
    else A.dawn();
    let b = 0, m = 0;
    for (const a of G.animals) {
      if (a.state !== 'penned' || !a.tamed || a.satiety < 30) continue;
      if (A.species(a.sp).diet === 'berry') b++; else m++;
    }
    G.inv.berry += b;
    G.inv.meat += m;
    for (const bush of W.bushes) bush.berries = bush.max;
    A.fill();
    let sub = '该出门捕猎了';
    if (G.inv.door < 2) { G.inv.door = 2; sub = '院门补到 2 扇 · ' + sub; }
    if (slept) {
      if (p.hunger > 0) { p.hp = Math.min(100, p.hp + 45); p.hunger = Math.max(0, p.hunger - 20); }
      else { sub = '饿着肚子没睡好 · ' + sub; }
    }
    if (b + m > 0) {
      const parts = [];
      if (b) parts.push(FOOD.berry + '×' + b);
      if (m) parts.push(FOOD.meat + '×' + m);
      sub = '喂饱的动物产出 ' + parts.join('、') + ' · ' + sub;
    }
    if (grown) sub = '池塘里的鱼长大了 · ' + sub;
    FH.setPhase(0, true);
    FH.UI.banner('第 ' + G.day + ' 天 · 早上', sub, 'morning');
    FH.Audio.play('dawn');
  };

  // 入夜：狼群出现。玩家在院子里的话，狼分批从院门进来抓猎物
  H.startNight = function () {
    const p = G.player;
    const n = Math.min(3 + (G.day - 1), 7);
    G.raid = { left: 0, next: 0, gap: 20, turn: 0 };
    if (H.inCompound(p.x, p.y)) {
      const first = Math.min(2, n);
      for (let i = 0; i < first; i++) H.spawnRaider();
      G.raid.left = n - first;
      G.raid.next = G.raid.gap;
      FH.UI.toast('狼群从院门进来了！用枪守住兽栏和池塘', 'bad');
    } else {
      let made = 0, guard = 0;
      while (made < n && guard++ < 80) {
        const ang = Math.random() * TAU, d = U.rand(560, 760);
        const x = U.clamp(p.x + Math.cos(ang) * d, 60, W.w - 60), y = U.clamp(p.y + Math.sin(ang) * d, 60, W.h - 60);
        if (U.inRect(x, y, W.homeExpanded)) continue;
        if (W.blockedAt(x, y, 14, false)) continue;
        G.animals.push(A.spawn('wolf', x, y));
        made++;
      }
      FH.UI.toast('猎食者来了！快回家！', 'bad');
    }
    FH.Audio.play('howl');
  };
  // 在某个院门外放一只狼，让它从那个门进院子
  H.spawnRaider = function () {
    const r = G.raid;
    for (let tries = 0; tries < 40; tries++) {
      const g = W.gates[r.turn % W.gates.length];
      let x, y;
      if (g.oy > g.cy) { x = g.cx + U.rand(-150, 150); y = g.cy + U.rand(380, 520); }
      else { x = g.cx + U.rand(380, 520); y = g.cy + U.rand(-150, 150); }
      if (x < 60 || y < 60 || x > W.w - 60 || y > W.h - 60) continue;
      if (W.blockedAt(x, y, 16, false)) continue;
      const w = A.spawn('wolf', x, y);
      w.raid = { stage: 0, gate: g, pen: 0, pondT: 0 };
      G.animals.push(w);
      r.turn++;
      return w;
    }
    return null;
  };
  // 夜里每隔一阵再放一只狼进来
  H.raidTick = function (dt) {
    const r = G.raid;
    if (!r || !r.left || G.phase !== 'night') return;
    r.next -= dt;
    if (r.next > 0) return;
    r.next += r.gap;
    r.left--;
    if (H.spawnRaider()) {
      FH.Audio.play('howl');
      FH.UI.toast('又有狼从院门进来了！', 'warn');
    }
  };

  H.checkWin = function () {
    if (G.won) return;
    if (A.ORDER.every((k) => G.codex[k])) {
      G.won = true;
      FH.UI.banner('森林之王', '你驯服了全部 8 种动物！', 'morning');
      FH.Audio.play('win');
    }
  };
})();
