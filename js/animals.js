// 动物：物种表、行为（游荡 / 逃跑 / 冲撞 / 捕猎）、被网住 / 背走 / 圈养状态、绘制
(function () {
  'use strict';
  const FH = window.FH, U = FH.U, W = FH.W, TAU = Math.PI * 2;
  const A = (FH.A = {});
  const G = FH.G;
  const FOOD_NAME = (A.FOOD_NAME = { berry: '浆果', meat: '肉', fish: '鱼' });

  // diet: 吃什么；meat: 被打死掉几块肉；netHold: 被网住能撑几秒；tameNeed: 驯服要安抚几次
  const SPECIES = (A.SPECIES = {
    rabbit: { name: '兔子', r: 11, hp: 1, speed: 60, flee: 235, alert: 200, diet: 'berry', meat: 1, zones: ['meadow', 'lake', 'woodland'], cap: 10, netHold: 45, behavior: 'prey', tameNeed: 4 },
    deer: { name: '鹿', r: 17, hp: 2, speed: 55, flee: 215, alert: 250, diet: 'berry', meat: 3, zones: ['forest'], cap: 8, netHold: 45, behavior: 'prey', tameNeed: 4 },
    boar: { name: '野猪', r: 18, hp: 3, speed: 50, flee: 170, alert: 170, diet: 'berry', meat: 3, zones: ['forest', 'hills'], cap: 6, netHold: 40, behavior: 'boar', dmg: 8, tameNeed: 4 },
    fox: { name: '狐狸', r: 13, hp: 1, speed: 75, flee: 245, alert: 230, diet: 'meat', meat: 1, zones: ['forest', 'woodland'], cap: 6, netHold: 40, behavior: 'prey', tameNeed: 4 },
    duck: { name: '野鸭', r: 11, hp: 1, speed: 105, flee: 215, alert: 170, diet: 'berry', meat: 1, zones: ['lake', 'meadow'], cap: 7, netHold: 45, behavior: 'prey', flying: true, alt: 34, tameNeed: 3 },
    eagle: { name: '鹰', r: 14, hp: 1, speed: 135, flee: 265, alert: 210, diet: 'meat', meat: 1, zones: ['hills', 'forest'], cap: 4, netHold: 35, behavior: 'prey', flying: true, alt: 62, tameNeed: 4 },
    wolf: { name: '狼', r: 16, hp: 3, speed: 70, flee: 210, chase: 196, alert: 900, diet: 'meat', meat: 2, zones: [], cap: 0, netHold: 22, behavior: 'wolf', predator: true, dmg: 12, tameNeed: 5 },
    bear: { name: '熊', r: 26, hp: 6, speed: 42, flee: 150, chase: 165, alert: 190, diet: 'meat', meat: 5, zones: ['hills'], cap: 2, netHold: 16, behavior: 'bear', predator: true, dmg: 20, tameNeed: 6 },
  });
  A.ORDER = ['rabbit', 'deer', 'boar', 'fox', 'duck', 'eagle', 'wolf', 'bear'];

  let nextId = 1;
  A.spawn = function (sp, x, y) {
    const s = SPECIES[sp];
    return {
      id: nextId++, sp, x, y, dir: Math.random() < 0.5 ? -1 : 1, hp: s.hp, state: 'wild',
      tame: 0, tamed: false, satiety: 0, fed: { berry: 0, meat: 0 }, starveT: 0,
      netT: 0, netMax: 1, fleeT: 0, jit: 0, wanderT: Math.random() * 3, tx: x, ty: y, moving: false,
      anim: Math.random() * 10, hitT: 0, atkCd: 0, angryT: 0, coolT: 0, prowlPh: Math.random() * TAU,
      alt: s.flying ? s.alt : 0, leaveT: 0, alpha: 1, dead: false,
      raid: null, eatT: 0, route: null, trapped: false,
    };
  };

  function pointInZone(zone, flying) {
    const p = G.player;
    for (let i = 0; i < 80; i++) {
      let x, y, ring = false;
      if (zone === 'lake' && !flying) {
        // 湖岸（陆生动物不下水）
        const a = Math.random() * TAU, k = U.rand(1.1, 1.34);
        x = W.lake.x + Math.cos(a) * W.lake.rx * k;
        y = W.lake.y + Math.sin(a) * W.lake.ry * k;
        ring = true;
      } else {
        x = U.rand(70, W.w - 70);
        y = U.rand(70, W.h - 70);
      }
      if (!ring && W.zoneAt(x, y) !== zone) continue;
      if (U.dist(x, y, W.homeCenter.x, W.homeCenter.y) < 600) continue;
      if (p && U.dist(x, y, p.x, p.y) < 460) continue;
      if (W.blockedAt(x, y, 16, flying)) continue;
      return { x, y };
    }
    return null;
  }
  // 把野外动物补到各物种的上限（开局和每天早上调用）
  A.fill = function () {
    for (const sp of A.ORDER) {
      const s = SPECIES[sp];
      let n = 0;
      for (const a of G.animals) if (a.sp === sp && a.state === 'wild') n++;
      let guard = 0;
      while (n < s.cap && guard++ < 40) {
        const pt = pointInZone(U.pick(s.zones), !!s.flying);
        if (!pt) continue;
        G.animals.push(A.spawn(sp, pt.x, pt.y));
        n++;
      }
    }
  };

  // 朝目标走一步；到达返回 true
  function moveToward(a, tx, ty, speed, dt, fly, noHome, noCabin) {
    const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
    if (d < 2 || speed <= 0) { a.moving = false; return true; }
    const step = Math.min(d, speed * dt);
    a.x += (dx / d) * step;
    a.y += (dy / d) * step;
    if (Math.abs(dx) > 1) a.dir = dx > 0 ? 1 : -1;
    a.moving = true;
    W.collide(a, SPECIES[a.sp].r, { fly, noHome, noCabin });
    return d - step < 2;
  }
  function wander(a, dt, s) {
    a.wanderT -= dt;
    if (a.wanderT <= 0) {
      a.moving = Math.random() < 0.6;
      a.wanderT = U.rand(2, 5);
      if (a.moving) {
        const ang = Math.random() * TAU, dist = U.rand(60, 200);
        a.tx = a.x + Math.cos(ang) * dist;
        a.ty = a.y + Math.sin(ang) * dist;
      }
    }
    if (a.moving && moveToward(a, a.tx, a.ty, s.speed * 0.6, dt, !!s.flying, false)) a.moving = false;
  }
  function bite(a, s) {
    if (a.atkCd > 0) return;
    a.atkCd = 1.2;
    FH.P.hurt(s.dmg, a.x, a.y, s.name);
  }
  // 夜里玩家在家：猎食者在围栏外徘徊
  function prowl(a, dt, s, time) {
    const p = G.player, c = W.homeCenter;
    const base = Math.atan2(p.y - c.y, p.x - c.x);
    const ang = base + Math.sin(time * 0.45 + a.prowlPh) * 0.95;
    const tx = c.x + Math.cos(ang) * (W.home.w / 2 + 64), ty = c.y + Math.sin(ang) * (W.home.h / 2 + 64);
    moveToward(a, tx, ty, s.speed * 1.5, dt, false, true);
  }

  function nearestGate(x, y) {
    let best = W.gates[0], bd = 1e9;
    for (const g of W.gates) {
      const d = U.dist(x, y, g.ox, g.oy);
      if (d < bd) { bd = d; best = g; }
    }
    return best;
  }
  // 狼咬兽栏里的动物：每口 1 点血，咬死之后当场吃掉（什么也不剩），吃完再找下一个
  function wolfBite(a, t, ts) {
    if (a.atkCd > 0) return;
    a.atkCd = 1.5;
    t.hp -= 1; t.hitT = 0.18;
    FH.fx.burst(t.x, t.y - ts.r * 0.6, '#c0392b', 5);
    FH.Audio.play('growl');
    if (t.hp > 0) return;
    t.dead = true;
    G.stats.lost++;
    a.eatT = 3.5;
    FH.fx.burst(t.x, t.y - ts.r * 0.6, '#7d2b22', 10);
    FH.UI.toast('一只' + ts.name + '被狼吃掉了！', 'bad');
  }
  // 院门关着：狼在门外抓门，抓坏了才能进去
  function doorAttack(a, dt, s, g) {
    const d = g.door;
    if (U.dist(a.x, a.y, g.cx, g.cy) > 64) {
      moveToward(a, g.ox, g.oy, s.chase * 0.62, dt, false, true);
      return;
    }
    a.moving = false;
    a.dir = g.cx > a.x ? 1 : -1;
    if (a.atkCd > 0) return;
    a.atkCd = 1.5;
    d.hp -= 1; d.shake = 0.25;
    FH.fx.burst(g.cx + U.rand(-14, 14), g.cy - 8, '#c9a36a', 5);
    FH.Audio.play('growl');
    if (d.hp <= 0) {
      // 抓坏了：这一夜再也关不上，明早修好
      d.hp = 0; d.broken = true; d.closed = false;
      G.stats.doorsLost++;
      FH.fx.burst(g.cx, g.cy - 8, '#a8743e', 16);
      FH.Audio.play('crash');
      FH.UI.toast('狼把' + g.name + '抓坏了！明早才能修好', 'bad');
    }
  }
  // 夜里玩家在院子里：狼从院门进来，抓兽栏里的动物和池塘里的鱼，够得着就咬人
  function raid(a, dt, s) {
    const p = G.player;
    const r = a.raid || (a.raid = { stage: 0, gate: nearestGate(a.x, a.y), pen: 0, pondT: 0 });
    if (a.eatT > 0) { a.eatT -= dt; a.moving = false; return; }
    if (r.stage < 2 && U.inRect(a.x, a.y, W.home)) r.stage = 2; // 已经进院子了
    if (r.stage < 2 && r.gate.door && r.gate.door.closed) { doorAttack(a, dt, s, r.gate); return; }
    if (r.stage === 0) {
      // 还在门外：先走到门口
      if (moveToward(a, r.gate.ox, r.gate.oy, s.chase * 0.62, dt, false, true)) r.stage = 1;
      return;
    }
    if (r.stage === 1) {
      // 穿过院门
      if (moveToward(a, r.gate.ix, r.gate.iy, s.chase * 0.62, dt, false, false)) r.stage = 2;
      return;
    }
    const inPen = U.inRect(a.x, a.y, W.pen), pg = W.penGate;
    const playerOpen = FH.H.inCompound(p.x, p.y) && !FH.H.inCabin(p.x, p.y);
    const dp = U.dist(a.x, a.y, p.x, p.y);
    let prey = null, bd = 1e9;
    for (const t of G.animals) {
      if (t.state !== 'penned' || t.dead) continue;
      const d = U.dist(a.x, a.y, t.x, t.y);
      if (d < bd) { bd = d; prey = t; }
    }
    const pond = G.lake ? G.lake.pond : [];
    if (playerOpen && (dp < 130 || (!prey && !pond.length))) {
      moveToward(a, p.x, p.y, s.chase, dt, false, false, true);
      if (dp < s.r + p.r + 8) bite(a, s);
      return;
    }
    if (prey) {
      if (!inPen) {
        // 先到兽栏门口，再进去
        if (U.dist(a.x, a.y, pg.cx, pg.oy) > 36) r.pen = 0;
        if (r.pen === 0) { if (moveToward(a, pg.cx, pg.oy, s.chase * 0.62, dt, false, false, true)) r.pen = 1; }
        else moveToward(a, pg.cx, pg.iy, s.chase * 0.62, dt, false, false, true);
        return;
      }
      r.pen = 1;
      const ts = SPECIES[prey.sp];
      moveToward(a, prey.x, prey.y, s.chase * 0.7, dt, false, false, true);
      if (U.dist(a.x, a.y, prey.x, prey.y) < s.r + ts.r + 6) wolfBite(a, prey, ts);
      return;
    }
    if (inPen) {
      // 兽栏里没东西可抓了：出来
      moveToward(a, pg.cx, pg.oy, s.chase * 0.62, dt, false, false, true);
      return;
    }
    if (pond.length) {
      const pd = W.pond;
      if (U.dist(a.x, a.y, pd.x, pd.y) > pd.rx + 30) {
        moveToward(a, pd.x, pd.y - pd.ry - 20, s.chase * 0.62, dt, false, false, true);
        return;
      }
      a.moving = false;
      r.pondT += dt;
      if (r.pondT > 2.4) {
        r.pondT = 0;
        pond.shift();
        G.stats.lost++;
        FH.fx.burst(pd.x, pd.y, '#cfefff', 8);
        FH.Audio.play('growl');
        FH.UI.toast('狼叼走了一条池塘里的鱼！', 'bad');
      }
      return;
    }
    // 没东西可抓：在院子里转悠
    const ang = G.clock * 0.5 + a.prowlPh;
    moveToward(a, 1700 + Math.cos(ang) * 170, 1430 + Math.sin(ang) * 70, s.speed * 1.2, dt, false, false, true);
  }

  function updateWild(a, dt) {
    const s = SPECIES[a.sp], p = G.player;
    const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy) || 0.001;
    const safe = FH.H.inCompound(p.x, p.y);
    const night = G.phase === 'night';
    const hunter = s.behavior === 'wolf' || (s.behavior === 'bear' && night);
    if (hunter || (s.behavior === 'bear' && a.angryT > 0)) {
      if (s.behavior === 'bear' && !night) {
        if (a.angryT <= 0) { a.coolT -= dt; if (a.coolT <= 0 && d < s.alert && !safe) { a.angryT = 4; FH.Audio.play('growl'); FH.UI.toast('熊被惹毛了，快跑！', 'bad'); } wander(a, dt, s); return; }
        a.angryT -= dt;
        if (d > 460 || safe) { a.angryT = 0; a.coolT = 3; return; }
      }
      if (!safe) {
        a.raid = null;
        moveToward(a, p.x, p.y, s.chase, dt, false, true);
        if (d < s.r + p.r + 8) bite(a, s);
      } else if (night && s.behavior === 'wolf') raid(a, dt, s);
      else if (night) prowl(a, dt, s, G.clock);
      else wander(a, dt, s);
      return;
    }
    if (s.behavior === 'boar' && a.angryT > 0) {
      a.angryT -= dt;
      moveToward(a, p.x, p.y, s.flee * 1.1, dt, false, false);
      if (d < s.r + p.r + 6) bite(a, s);
      if (d > 520 || safe) a.angryT = 0;
      return;
    }
    if (a.fleeT > 0) {
      a.fleeT -= dt;
      const tx = a.x - (dx / d) * 220 - (dy / d) * a.jit, ty = a.y - (dy / d) * 220 + (dx / d) * a.jit;
      moveToward(a, tx, ty, s.flee, dt, !!s.flying, false);
      if (a.fleeT <= 0) a.jit = 0;
      return;
    }
    if (d < s.alert && !safe) { a.fleeT = 2.4; a.jit = U.rand(-90, 90); return; }
    wander(a, dt, s);
  }

  function updatePenned(a, dt) {
    const s = SPECIES[a.sp], pi = W.penInner;
    if (a.tamed) {
      a.satiety = Math.max(0, a.satiety - 0.22 * dt);
      if (a.satiety <= 0) {
        a.starveT += dt;
        if (a.starveT > 25) { A.escape(a); return; }
      } else a.starveT = 0;
    }
    a.wanderT -= dt;
    if (a.wanderT <= 0) {
      a.moving = Math.random() < 0.55;
      a.wanderT = U.rand(1.5, 4);
      if (a.moving) {
        a.tx = U.rand(pi.x + s.r, pi.x + pi.w - s.r);
        a.ty = U.rand(pi.y + s.r, pi.y + pi.h - s.r);
      }
    }
    if (a.moving && moveToward(a, a.tx, a.ty, s.speed * 0.45, dt, false, false)) a.moving = false;
    const m = s.r + 2;
    a.x = U.clamp(a.x, pi.x + m, pi.x + pi.w - m);
    a.y = U.clamp(a.y, pi.y + m, pi.y + pi.h - m);
  }

  // 驯服的动物饿坏了：跳出围栏跑回野外（仍然记得你，以后再抓回来不用重新驯服）
  A.escape = function (a) {
    const s = SPECIES[a.sp];
    a.state = 'wild'; a.starveT = 0; a.fleeT = 6; a.jit = 0;
    a.x = W.home.x + W.home.w / 2 + U.rand(-40, 40);
    a.y = W.home.y + W.home.h + 50;
    FH.UI.toast('一只' + s.name + '饿坏了，跳出兽栏跑了！', 'bad');
  };

  A.update = function (a, dt) {
    const s = SPECIES[a.sp];
    a.anim += dt * (a.moving ? 1 : 0.3);
    if (a.hitT > 0) a.hitT -= dt;
    if (a.atkCd > 0) a.atkCd -= dt;
    // 飞行高度：被网住或圈养时落地
    if (s.flying) {
      const target = a.state === 'wild' || a.state === 'leaving' ? s.alt + Math.sin(a.anim * 0.7) * 7 + (a.fleeT > 0 ? 16 : 0) : 0;
      a.alt += (target - a.alt) * Math.min(1, dt * 5);
    }
    switch (a.state) {
      case 'carried': a.x = G.player.x; a.y = G.player.y; a.moving = false; break;
      case 'netted':
        a.netT -= dt; a.moving = false;
        // 被网住时如果在水面上，会慢慢漂到岸边，否则玩家够不着
        {
          const sp = W.shorePoint(a.x, a.y);
          if (sp) {
            const dx = sp.x - a.x, dy = sp.y - a.y, d = Math.hypot(dx, dy);
            if (d > 0.5) { const st = Math.min(d, 110 * dt); a.x += (dx / d) * st; a.y += (dy / d) * st; }
          }
        }
        if (a.netT <= 0) {
          a.state = 'wild'; a.fleeT = 4; a.jit = U.rand(-120, 120);
          if (s.behavior === 'boar') a.angryT = 3;
          FH.UI.toast(s.name + '挣脱了网！', 'warn');
        }
        break;
      case 'penned': updatePenned(a, dt); break;
      case 'leaving':
        // 天亮了，夜里的猎食者撤回森林（在院子里的话先从院门出去）
        if (a.trapped) {
          // 院门全关着出不去：慢慢消失
          a.leaveT += dt * 2.5; a.moving = false;
          if (a.leaveT > 26) a.dead = true;
        } else if (a.route && a.route.length) {
          const w = a.route[0];
          if (moveToward(a, w.x, w.y, s.flee, dt, false, false)) a.route.shift();
        } else {
          a.leaveT += dt;
          moveToward(a, a.tx, a.ty, s.flee, dt, false, true);
          if (a.y < 46 || a.leaveT > 26) a.dead = true;
        }
        a.alpha = U.clamp((26 - a.leaveT) / 3, 0, 1);
        break;
      default: updateWild(a, dt);
    }
  };

  // 枪击中
  A.hit = function (a, dmg, src) {
    if (a.state === 'carried') return;
    const s = SPECIES[a.sp];
    a.hp -= dmg;
    a.hitT = 0.18;
    FH.fx.burst(a.x, a.y - a.alt - s.r * 0.5, '#c0392b', 6);
    FH.Audio.play('hit');
    if (a.hp <= 0) { A.kill(a, src); return; }
    if (a.state !== 'wild') return;
    if (s.behavior === 'boar') a.angryT = 4.5;
    else if (s.behavior === 'bear') { a.angryT = 5; FH.Audio.play('growl'); }
    else if (s.behavior === 'wolf') a.fleeT = 0;
    else { a.fleeT = 4; a.jit = U.rand(-120, 120); }
  };
  A.kill = function (a, src) {
    const s = SPECIES[a.sp];
    a.dead = true;
    const drop = (type, x, y, refund) => {
      const sp = W.shorePoint(x, y); // 掉进水里的东西直接落在岸上
      G.pickups.push({ type, x: sp ? sp.x : x, y: sp ? sp.y : y, t: 0, refund: !!refund });
    };
    for (let i = 0; i < s.meat; i++) drop('meat', a.x + U.rand(-16, 16), a.y + U.rand(-12, 12));
    // 规则：用枪打死喂过的动物，喂给它的饲料全部还回来
    const fb = a.fed.berry, fm = a.fed.meat;
    if (src === 'gun' && fb + fm > 0) {
      for (let i = 0; i < fb; i++) drop('berry', a.x + U.rand(-26, 26), a.y + U.rand(-18, 18), true);
      for (let i = 0; i < fm; i++) drop('meat', a.x + U.rand(-26, 26), a.y + U.rand(-18, 18), true);
      G.stats.refunds += fb + fm;
      const parts = [];
      if (fb) parts.push(FOOD_NAME.berry + '×' + fb);
      if (fm) parts.push(FOOD_NAME.meat + '×' + fm);
      FH.UI.toast('饲料还给你了：' + parts.join('、'), 'good');
    }
    G.stats.kills++;
    FH.fx.burst(a.x, a.y - a.alt - s.r * 0.4, '#7d2b22', 12);
  };
  // 网住
  A.net = function (a) {
    const s = SPECIES[a.sp];
    a.state = 'netted'; a.netT = a.netMax = s.netHold; a.moving = false; a.fleeT = 0; a.angryT = 0;
    G.stats.caught++;
    FH.Audio.play('catch');
    FH.UI.toast('网住了' + s.name + '！走过去按 E 背起来' + (s.predator ? '（它很快会挣脱）' : ''), 'good');
  };
  A.pickup = function (a) { a.state = 'carried'; G.player.carry.push(a); };
  A.releaseToPen = function (a) {
    const pi = W.penInner, s = SPECIES[a.sp];
    a.state = 'penned'; a.wanderT = 0; a.moving = false;
    a.x = U.rand(pi.x + s.r, pi.x + pi.w - s.r);
    a.y = U.rand(pi.y + s.r, pi.y + pi.h - s.r);
  };
  // 天亮：夜行猎食者离开
  A.dawn = function () {
    for (const a of G.animals) {
      if (a.state !== 'wild' || a.sp !== 'wolf') continue;
      a.state = 'leaving'; a.leaveT = 0; a.raid = null;
      a.route = []; a.trapped = false;
      if (U.inRect(a.x, a.y, W.pen)) a.route.push({ x: W.penGate.cx, y: W.penGate.oy });
      if (U.inRect(a.x, a.y, W.home)) {
        // 找一个没关门的院门出去；都关着就被关在院子里
        let g = null, bd = 1e9;
        for (const gt of W.gates) {
          if (gt.door && gt.door.closed) continue;
          const d = U.dist(a.x, a.y, gt.ox, gt.oy);
          if (d < bd) { bd = d; g = gt; }
        }
        if (g) a.route.push({ x: g.ix, y: g.iy }, { x: g.ox, y: g.oy });
        else a.trapped = true;
      }
      a.tx = a.x + U.rand(-200, 200); a.ty = -80;
      // 往北的路被家园挡住：先绕到侧面再回森林（否则会顶着南边的围栏出不去）
      if (a.y > W.home.y - 40 && a.x > W.home.x - 40 && a.x < W.home.x + W.home.w + 40) {
        a.tx = a.x < W.homeCenter.x ? W.home.x - 260 : W.home.x + W.home.w + 260;
      }
    }
  };

  // ---------- 绘制 ----------
  function legs(ctx, xs, y, w, len, col, sw) {
    ctx.fillStyle = col;
    for (let i = 0; i < xs.length; i++) ctx.fillRect(xs[i] + (i % 2 === 0 ? sw : -sw) - w / 2, y, w, len);
  }
  function tri(ctx, x1, y1, x2, y2, x3, y3) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill();
  }
  function eye(ctx, x, y, r, col) { ctx.fillStyle = col || '#1c1c1c'; U.circ(ctx, x, y, r); }

  const DRAW = {
    rabbit(ctx, a, sw) {
      const hop = a.moving ? -Math.abs(Math.sin(a.anim * 8)) * 6 : 0;
      ctx.translate(0, hop);
      ctx.fillStyle = '#b9a58c'; U.ell(ctx, -3, -1, 5, 2.5); U.ell(ctx, 5, -1, 4, 2);
      ctx.fillStyle = '#ffffff'; U.circ(ctx, -11, -8, 4);
      ctx.fillStyle = '#c9b8a4'; U.ell(ctx, 0, -8, 11, 8);
      ctx.fillStyle = '#d9cbb9'; U.ell(ctx, 2, -5, 7, 4);
      ctx.fillStyle = '#c9b8a4'; U.circ(ctx, 9, -15, 6);
      U.ell(ctx, 6, -25, 2.6, 7, -0.25); U.ell(ctx, 11, -25, 2.6, 7, 0.2);
      ctx.fillStyle = '#e7a9a0'; U.ell(ctx, 6, -25, 1.2, 5, -0.25); U.ell(ctx, 11, -25, 1.2, 5, 0.2);
      eye(ctx, 11.5, -16, 1.3);
    },
    deer(ctx, a, sw) {
      legs(ctx, [-12, -7, 7, 12], -6, 4, 12, '#8a6240', sw * 0.6);
      ctx.fillStyle = '#ffffff'; U.ell(ctx, -19, -25, 4, 5, 0.4);
      ctx.fillStyle = '#b5835a'; U.ell(ctx, 0, -18, 19, 11);
      ctx.fillStyle = '#d2a77c'; U.ell(ctx, 0, -13, 15, 6);
      ctx.fillStyle = '#f3e3c8'; [[-8, -22], [0, -19], [7, -23]].forEach((p) => U.circ(ctx, p[0], p[1], 1.8));
      ctx.strokeStyle = '#b5835a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(12, -24); ctx.lineTo(20, -40); ctx.stroke();
      ctx.fillStyle = '#b5835a'; U.ell(ctx, 24, -43, 8, 6, 0.25);
      ctx.fillStyle = '#d2a77c'; U.ell(ctx, 30, -41, 4, 3, 0.25);
      ctx.fillStyle = '#8a6240'; U.ell(ctx, 18, -49, 4, 2.2, -0.7);
      ctx.strokeStyle = '#7a5636'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(22, -48); ctx.lineTo(19, -60); ctx.moveTo(20.5, -54); ctx.lineTo(15, -57);
      ctx.moveTo(24, -48); ctx.lineTo(28, -60); ctx.moveTo(26, -54); ctx.lineTo(31, -57); ctx.stroke();
      eye(ctx, 26, -44.5, 1.4);
    },
    boar(ctx, a, sw) {
      legs(ctx, [-13, -7, 7, 13], -8, 5, 9, '#3a2c22', sw * 0.5);
      ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-21, -18); ctx.lineTo(-26, -22); ctx.stroke();
      ctx.fillStyle = '#5a4636'; U.ell(ctx, 0, -17, 21, 14);
      ctx.fillStyle = '#3a2c22'; U.ell(ctx, -2, -29, 14, 3.5);
      ctx.fillStyle = '#4c3a2c'; U.ell(ctx, 18, -15, 11, 10);
      ctx.fillStyle = '#8a6f5a'; U.ell(ctx, 28, -12, 5.5, 4.5);
      ctx.fillStyle = '#2a1e16'; U.circ(ctx, 30, -12.5, 1); U.circ(ctx, 30, -10.5, 1);
      ctx.fillStyle = '#f4efe0'; tri(ctx, 25, -8, 27, -8, 27.5, -14);
      ctx.fillStyle = '#3a2c22'; tri(ctx, 13, -22, 17, -30, 20, -22);
      eye(ctx, 22, -18, 1.5);
    },
    fox(ctx, a, sw) {
      legs(ctx, [-10, -5, 6, 10], -6, 3.4, 8, '#4a2c17', sw * 0.6);
      ctx.fillStyle = '#d9772b'; U.ell(ctx, -19, -14, 11, 6, -0.5);
      ctx.fillStyle = '#ffffff'; U.circ(ctx, -27, -9, 4);
      ctx.fillStyle = '#d9772b'; U.ell(ctx, 0, -12, 15, 8);
      ctx.fillStyle = '#ffffff'; U.ell(ctx, 3, -8, 11, 4);
      ctx.fillStyle = '#e08636'; U.circ(ctx, 14, -19, 7);
      tri(ctx, 18, -21, 26, -17, 18, -14);
      ctx.fillStyle = '#ffffff'; tri(ctx, 20, -17.5, 26, -17, 20, -14);
      ctx.fillStyle = '#4a2c17'; tri(ctx, 9, -23, 11, -32, 15, -25); tri(ctx, 15, -25, 18, -32, 20, -23);
      eye(ctx, 16, -20.5, 1.3);
    },
    duck(ctx, a) {
      const fl = a.alt > 8;
      if (!fl) { ctx.fillStyle = '#e0a030'; ctx.fillRect(-3, -3, 2, 4); ctx.fillRect(3, -3, 2, 4); }
      ctx.fillStyle = '#8a6a4a'; U.ell(ctx, 0, -8, 11, 6.5);
      ctx.fillStyle = '#6b4f36'; tri(ctx, -9, -10, -16, -7, -9, -5);
      ctx.fillStyle = '#2f6b4a'; U.circ(ctx, 9, -14, 5);
      ctx.fillStyle = '#ffffff'; U.ell(ctx, 8, -11.5, 4, 1.4);
      ctx.fillStyle = '#f0c040'; U.ell(ctx, 15, -13, 4, 2);
      if (fl) {
        const ang = Math.sin(a.anim * 15) * 0.9;
        ctx.fillStyle = '#6b4f36';
        U.ell(ctx, -1, -10 - Math.sin(ang) * 7, 9, 4, ang * 0.6);
        ctx.fillStyle = '#9c7a56'; U.ell(ctx, -1, -10 + Math.sin(ang) * 4, 8, 3.4, -ang * 0.6);
      }
      eye(ctx, 10.5, -15, 1.1);
    },
    eagle(ctx, a) {
      const fl = a.alt > 8;
      const ang = fl ? Math.sin(a.anim * 11) * 0.75 : 0;
      ctx.fillStyle = '#3f2a1b'; tri(ctx, -10, -9, -20, -13, -10, -5);
      ctx.fillStyle = '#5a3d28'; U.ell(ctx, 0, -9, 13, 7);
      ctx.fillStyle = '#3f2a1b';
      if (fl) { U.ell(ctx, -2, -12 - Math.sin(ang) * 11, 15, 5, ang * 0.7); U.ell(ctx, -2, -12 + Math.sin(ang) * 7, 14, 4.5, -ang * 0.7); }
      else { U.ell(ctx, -2, -10, 13, 5, 0.2); }
      ctx.fillStyle = '#f4f1e8'; U.circ(ctx, 11, -12, 5.5);
      ctx.fillStyle = '#f0b030'; tri(ctx, 15, -13, 21, -11, 15, -9);
      eye(ctx, 12.5, -13, 1.2);
    },
    wolf(ctx, a, sw) {
      const hunt = G.phase === 'night' && a.state === 'wild';
      legs(ctx, [-13, -7, 8, 13], -8, 4, 11, '#5d646e', sw * 0.7);
      ctx.fillStyle = '#6b727c'; U.ell(ctx, -22, -19, 10, 4.2, 0.45);
      ctx.fillStyle = '#7d8590'; U.ell(ctx, 0, -18, 19, 10);
      ctx.fillStyle = '#a9b0b9'; U.ell(ctx, 2, -13, 15, 5);
      ctx.fillStyle = '#7d8590'; U.circ(ctx, 18, -25, 8);
      ctx.fillStyle = '#9aa2ab'; U.ell(ctx, 26, -23, 7, 4);
      ctx.fillStyle = '#2a2d33'; U.circ(ctx, 31.5, -23.5, 1.6);
      ctx.fillStyle = '#5d646e'; tri(ctx, 12, -30, 14, -39, 18, -32); tri(ctx, 18, -32, 22, -39, 24, -30);
      eye(ctx, 20.5, -27, 1.7, hunt ? '#ff3b2f' : '#e8c84a');
    },
    bear(ctx, a, sw) {
      legs(ctx, [-19, -10, 10, 19], -10, 9, 12, '#3f2a1b', sw * 0.6);
      ctx.fillStyle = '#4a3120'; U.circ(ctx, -29, -26, 5);
      ctx.fillStyle = '#5b3d28'; U.ell(ctx, 0, -25, 30, 20);
      ctx.fillStyle = '#6b4a31'; U.ell(ctx, 4, -17, 22, 10);
      ctx.fillStyle = '#5b3d28'; U.circ(ctx, 26, -31, 13);
      ctx.fillStyle = '#4a3120'; U.circ(ctx, 18, -42, 5); U.circ(ctx, 32, -43, 5);
      ctx.fillStyle = '#9a7352'; U.ell(ctx, 37, -27, 8, 6);
      ctx.fillStyle = '#2a1a10'; U.ell(ctx, 42, -28, 2.6, 2);
      eye(ctx, 30, -34, 1.8, a.angryT > 0 || G.phase === 'night' ? '#ff3b2f' : '#1c1c1c');
    },
  };

  A.drawNetOn = function (ctx, x, y, r, shake) {
    const rx = r + 9, ry = r * 0.95 + 7, cy = y - r * 0.55;
    ctx.save();
    ctx.translate(x + shake, cy);
    ctx.strokeStyle = 'rgba(244,238,214,0.95)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.clip();
    ctx.beginPath();
    for (let d = -3 * rx; d <= 3 * rx; d += 9) {
      ctx.moveTo(d, -2 * ry); ctx.lineTo(d + 2 * rx, 2 * ry);
      ctx.moveTo(d, -2 * ry); ctx.lineTo(d - 2 * rx, 2 * ry);
    }
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#6b5a3a';
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; U.circ(ctx, Math.cos(a) * rx, Math.sin(a) * ry, 2.2); }
    ctx.restore();
  };

  A.draw = function (ctx, a) {
    const s = SPECIES[a.sp];
    // 地面影子
    const k = 1 / (1 + a.alt / 60);
    ctx.fillStyle = 'rgba(0,0,0,' + (0.22 * k * a.alpha).toFixed(3) + ')';
    U.ell(ctx, a.x, a.y + 2, s.r * 1.15 * k, s.r * 0.42 * k);
    ctx.save();
    ctx.globalAlpha = a.alpha;
    const shake = a.state === 'netted' ? Math.sin(a.anim * 40) * 1.6 : 0;
    ctx.translate(a.x + shake, a.y - a.alt);
    ctx.scale(a.dir, 1);
    const sw = a.moving ? Math.sin(a.anim * 9) * 5 : 0;
    DRAW[a.sp](ctx, a, sw);
    if (a.hitT > 0) { ctx.globalAlpha = 0.55; ctx.fillStyle = '#ffffff'; U.ell(ctx, 0, -s.r, s.r * 1.1, s.r * 0.9); }
    ctx.restore();
    if (a.state === 'netted') A.drawNetOn(ctx, a.x, a.y, s.r, shake);
  };

  // 头顶状态（照明之后绘制，夜里也看得清）
  A.drawStatus = function (ctx, a) {
    const s = SPECIES[a.sp];
    if (a.state === 'netted') {
      const f = U.clamp(a.netT / a.netMax, 0, 1), y = a.y - a.alt - s.r * 1.9 - 12;
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.arc(a.x, y, 9, 0, TAU); ctx.stroke();
      ctx.strokeStyle = f > 0.35 ? '#ffe14a' : '#ff5a3c';
      ctx.beginPath(); ctx.arc(a.x, y, 9, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('网', a.x, y + 0.5);
    } else if (a.state === 'penned') {
      const y = a.y - s.r * 1.7 - 20;
      if (!a.tamed) {
        const n = s.tameNeed, w = 30, x0 = a.x - w / 2;
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x0 - 1, y - 1, w + 2, 7);
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = i < a.tame ? '#ff7fa8' : 'rgba(255,255,255,0.18)';
          ctx.fillRect(x0 + (i * w) / n + 0.5, y, w / n - 1, 5);
        }
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText('未驯服', a.x, y - 4);
      } else {
        const w = 34, x0 = a.x - w / 2, f = U.clamp(a.satiety / 100, 0, 1);
        const blink = a.satiety < 20 && Math.floor(G.clock * 4) % 2 === 0;
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x0 - 1, y - 1, w + 2, 7);
        ctx.fillStyle = blink ? '#ff4b3e' : f > 0.4 ? '#f0b03a' : '#f06a3a';
        ctx.fillRect(x0, y, w * f, 5);
        ctx.fillStyle = '#ff7fa8'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText('♥', a.x, y - 3);
      }
    }
  };

  A.species = (sp) => SPECIES[sp];
})();
