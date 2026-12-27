// 猎人：移动、枪、网、背猎物、受伤与饥饿；以及地上的掉落物和特效
(function () {
  'use strict';
  const FH = window.FH, U = FH.U, W = FH.W, TAU = Math.PI * 2;
  const P = (FH.P = {});
  const G = FH.G;
  P.MAG = 6;
  P.SPEED = 215;
  P.CARRY_MAX = 3;
  P.FOOD_LIFE = 10; // 掉在地上的食物多少秒后消失
  const BUNDLE_COL = { rabbit: '#c9b8a4', deer: '#b5835a', boar: '#5a4636', fox: '#d9772b', duck: '#2f6b4a', eagle: '#5a3d28', wolf: '#7d8590', bear: '#5b3d28' };

  P.create = function (x, y) {
    return {
      x, y, r: 14, hp: 100, hunger: 80, dir: 1, face: 'down', aim: 0, tool: 'gun', ammo: P.MAG, reloadT: 0, fireCd: 0,
      netCd: 0, hurtT: 0, actCd: 0, moving: false, anim: 0, carry: [], hungerWarn: 0,
    };
  };

  P.update = function (dt) {
    const p = G.player, k = G.keys;
    let mx = 0, my = 0;
    if (k.KeyW || k.ArrowUp) my -= 1;
    if (k.KeyS || k.ArrowDown) my += 1;
    if (k.KeyA || k.ArrowLeft) mx -= 1;
    if (k.KeyD || k.ArrowRight) mx += 1;
    const l = Math.hypot(mx, my);
    if (l > 0) { mx /= l; my /= l; }
    let sp = P.SPEED * (1 - 0.07 * p.carry.length);
    const lake = G.lake;
    if (lake && lake.fight) sp *= 0.4;               // 被章鱼缠住：使不上劲
    else if (W.lakeD(p.x, p.y) < 1) sp *= 0.62;      // 下水：走不快
    p.x += mx * sp * dt;
    p.y += my * sp * dt;
    W.collide(p, p.r, { swim: !!(lake && (lake.fight || lake.octoDead)) });
    p.moving = l > 0;
    if (p.moving) p.anim += dt;
    p.aim = Math.atan2(G.mouse.wy - (p.y - 16), G.mouse.wx - p.x);
    // 走动时身体朝向跟着走的方向：左右走是侧面，向上走是背影，向下走是正面；站住后保持最后的朝向
    if (p.moving) {
      if (Math.abs(mx) >= Math.abs(my)) { p.face = mx > 0 ? 'right' : 'left'; p.dir = mx > 0 ? 1 : -1; }
      else p.face = my > 0 ? 'down' : 'up';
    }

    if (p.fireCd > 0) p.fireCd -= dt;
    if (p.netCd > 0) p.netCd -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    if (p.actCd > 0) p.actCd -= dt;
    if (p.reloadT > 0) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) { p.ammo = P.MAG; }
    }

    // 饥饿：会慢慢饿，饿空了会掉血
    p.hunger = Math.max(0, p.hunger - 0.33 * dt);
    if (p.hunger <= 0) {
      p.hp -= 2.5 * dt;
      if (p.hp <= 0) { FH.gameOver('饿倒了'); return; }
    } else if (p.hunger > 50 && p.hp < 100) p.hp = Math.min(100, p.hp + 0.6 * dt);
    if (p.hunger < 25 && p.hungerWarn < 1) { p.hungerWarn = 1; FH.UI.toast('肚子饿了，回家吃点东西', 'warn'); }
    else if (p.hunger < 10 && p.hungerWarn < 2) { p.hungerWarn = 2; FH.UI.toast('快饿坏了！马上回家吃饭', 'bad'); }
    else if (p.hunger > 40) p.hungerWarn = 0;
  };

  P.setTool = function (t) { G.player.tool = t; };
  P.use = function () {
    if (G.player.tool === 'gun') P.shoot(); else P.throwNet();
  };
  // 被章鱼缠住的时候只能用枪
  function netBlocked() {
    if (!(G.lake && G.lake.fight)) return false;
    G.player.tool = 'gun';
    FH.UI.toast('被章鱼缠住了，只能用枪！', 'warn');
    FH.Audio.play('error');
    return true;
  }
  P.reload = function () {
    const p = G.player;
    if (p.reloadT > 0 || p.ammo >= P.MAG) return;
    p.reloadT = 1.3;
    FH.Audio.play('reload');
  };

  // 枪：沿准星方向打一发，命中最近的动物；树干、岩石、墙会挡子弹
  P.shoot = function () {
    const p = G.player;
    if (p.reloadT > 0 || p.fireCd > 0) return;
    if (p.ammo <= 0) { P.reload(); return; }
    p.ammo--;
    p.fireCd = 0.32;
    const ox = p.x, oy = p.y - 16, RANGE = 640;
    const dx = Math.cos(p.aim), dy = Math.sin(p.aim);
    const ex = ox + dx * RANGE, ey = oy + dy * RANGE;
    let t = 1, hit = null;
    const tb = W.rayBlock(ox, oy, ex, ey);
    if (tb >= 0) t = tb;
    for (const a of G.animals) {
      if (a.state === 'carried' || a.dead) continue;
      const s = FH.A.species(a.sp);
      const h = U.segCircle(ox, oy, ex, ey, a.x, a.y - a.alt - s.r * 0.6, s.r + 5);
      if (h >= 0 && h < t) { t = h; hit = a; }
    }
    // 章鱼和浮上水面的鱼
    let lhit = null;
    const lh = FH.L.ray(ox, oy, ex, ey);
    if (lh && lh.t < t) { t = lh.t; hit = null; lhit = lh; }
    const hx = ox + dx * RANGE * t, hy = oy + dy * RANGE * t;
    G.tracers.push({ x1: ox + dx * 26, y1: oy + dy * 26, x2: hx, y2: hy, t: 0 });
    if (hit) FH.A.hit(hit, 1, 'gun');
    else if (lhit) FH.L.hit(lhit);
    else if (tb >= 0) FH.fx.burst(hx, hy, '#d9c9a0', 4);
    // 和章鱼搏斗时每一枪都很耗体力
    if (G.lake && G.lake.fight) p.hunger = Math.max(0, p.hunger - FH.L.CFG.shotHunger);
    // 枪声惊动附近的猎物
    for (const a of G.animals) {
      if (a.state !== 'wild' || a === hit) continue;
      const s = FH.A.species(a.sp);
      if (s.predator || s.behavior === 'boar') continue;
      if (U.dist(a.x, a.y, p.x, p.y) < 430) { a.fleeT = Math.max(a.fleeT, 2.6); a.jit = U.rand(-90, 90); }
    }
    FH.Audio.play('shoot');
    G.shake = 0.14;
    if (p.ammo === 0) P.reload();
  };

  // 网：抛物线飞向鼠标位置，什么都能网住（包括天上的飞禽和猎食者）
  P.throwNet = function () {
    const p = G.player;
    if (p.netCd > 0 || netBlocked()) return;
    const ox = p.x, oy = p.y - 16, RANGE = 340;
    let dx = G.mouse.wx - ox, dy = G.mouse.wy - oy, d = Math.hypot(dx, dy);
    if (d < 1) { dx = Math.cos(p.aim); dy = Math.sin(p.aim); d = 1; }
    const dd = U.clamp(d, 40, RANGE);
    const tx = ox + (dx / d) * dd, ty = oy + (dy / d) * dd;
    G.nets.push({ x0: ox, y0: oy, tx, ty, t: 0, dur: Math.max(0.28, dd / 620), x: ox, y: oy, h: 0, rot: 0, peak: 18 + dd * 0.14, done: false });
    p.netCd = 0.9;
    FH.Audio.play('net');
  };
  P.updateNets = function (dt) {
    for (const n of G.nets) {
      n.t += dt / n.dur;
      const k = Math.min(1, n.t);
      n.x = U.lerp(n.x0, n.tx, k);
      n.y = U.lerp(n.y0, n.ty, k);
      n.h = 4 * n.peak * k * (1 - k);
      n.rot += dt * 9;
      if (n.t >= 1) { n.done = true; FH.fx.burst(n.tx, n.ty, '#e8e0c0', 4); FH.L.netLand(n); continue; }
      if (FH.L.netSweep(n)) { n.done = true; continue; }
      for (const a of G.animals) {
        if (a.state !== 'wild' && a.state !== 'leaving') continue;
        const s = FH.A.species(a.sp);
        // 地上的动物：网从它身边扫过就算网住；天上的动物：要比高度
        const ny = s.flying ? n.y - n.h : n.y;
        if (U.dist(n.x, ny, a.x, a.y - a.alt - s.r * 0.5) < s.r + 26) {
          FH.A.net(a);
          n.done = true;
          break;
        }
      }
    }
    G.nets = G.nets.filter((n) => !n.done);
  };

  P.hurt = function (dmg, sx, sy, name) {
    const p = G.player;
    if (p.hurtT > 0 || G.over || G.sleeping) return;
    p.hp -= dmg;
    p.hurtT = 0.9;
    G.hurtFlash = 0.35;
    const dx = p.x - sx, dy = p.y - sy, d = Math.hypot(dx, dy) || 1;
    p.x += (dx / d) * 18;
    p.y += (dy / d) * 18;
    W.collide(p, p.r, {});
    FH.Audio.play('hurt');
    FH.fx.burst(p.x, p.y - 16, '#e74c3c', 8);
    if (p.hp <= 0) FH.gameOver(name ? '被' + name + '吃掉了' : '受伤太重');
  };

  P.updatePickups = function (dt) {
    const p = G.player;
    let got = false;
    for (const k of G.pickups) {
      k.t += dt;
      if (k.t > P.FOOD_LIFE) { k.done = true; continue; } // 食物放不了多久就会消失
      if (k.t > 0.3 && U.dist(k.x, k.y, p.x, p.y) < p.r + 20) {
        G.inv[k.type]++;
        G.pickAcc[k.type] = (G.pickAcc[k.type] || 0) + 1;
        k.done = true;
        got = true;
      }
    }
    if (got) FH.Audio.play('pickup');
    G.pickups = G.pickups.filter((k) => !k.done);
  };

  // ---------- 绘制 ----------
  function rr(ctx, x, y, w, h, rad) {
    ctx.beginPath();
    ctx.moveTo(x + rad, y); ctx.lineTo(x + w - rad, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad); ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad); ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }
  P.draw = function (ctx) {
    const p = G.player;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    U.ell(ctx, p.x, p.y + 2, 14, 6);
    const up = p.face === 'up', down = p.face === 'down';
    // 背上的猎物：一个个网兜（背影时背在背中间，画在身体上面；其余时候挂在身后一侧）
    const bundles = () => p.carry.forEach((a, i) => {
      const bx = up ? p.x : p.x - p.dir * 14, by = p.y - 22 - i * 14;
      ctx.fillStyle = BUNDLE_COL[a.sp];
      U.ell(ctx, bx, by, 11, 8.5);
      ctx.strokeStyle = 'rgba(244,238,214,0.95)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(bx, by, 11, 8.5, 0, 0, TAU);
      for (let d = -14; d <= 14; d += 6) { ctx.moveTo(bx + d, by - 9); ctx.lineTo(bx + d + 6, by + 9); ctx.moveTo(bx + d, by - 9); ctx.lineTo(bx + d - 6, by + 9); }
      ctx.stroke();
    });
    if (!up) bundles();
    ctx.save();
    ctx.translate(p.x, p.y);
    const sw = p.moving ? Math.sin(p.anim * 11) * 5 : 0;
    ctx.fillStyle = '#3b4a5a';
    ctx.fillRect(-7 + sw, -13, 6, 13); ctx.fillRect(1 - sw, -13, 6, 13);
    ctx.fillStyle = '#2a2018';
    ctx.fillRect(-8 + sw, -2, 8, 4); ctx.fillRect(0 - sw, -2, 8, 4);
    ctx.fillStyle = '#5f7a45';
    rr(ctx, -10, -33, 20, 23, 6); ctx.fill();
    ctx.fillStyle = '#6b4226';
    ctx.fillRect(-10, -16, 20, 3);
    if (up) {
      // 背影：两条背带
      ctx.fillStyle = '#6b4226'; ctx.fillRect(-7, -32, 2.5, 15); ctx.fillRect(4.5, -32, 2.5, 15);
    } else if (down) {
      // 正面：衣襟
      ctx.fillStyle = '#4c6638'; ctx.fillRect(-1, -32, 2, 15);
    }
    ctx.fillStyle = '#f0c9a0';
    U.circ(ctx, 0, -40, 8);
    if (up) { ctx.fillStyle = '#5a3d28'; U.ell(ctx, 0, -39.5, 7.6, 6.5); } // 后脑勺的头发
    ctx.fillStyle = '#7a5230';
    U.ell(ctx, 0, -46, 13, 3.5);
    rr(ctx, -7, -55, 14, 10, 4); ctx.fill();
    ctx.fillStyle = '#c9a15a';
    ctx.fillRect(-7, -48, 14, 2);
    ctx.fillStyle = '#1c1c1c';
    if (p.face === 'right') U.circ(ctx, 4, -40, 1.3);
    else if (p.face === 'left') U.circ(ctx, -4, -40, 1.3);
    else if (down) { U.circ(ctx, -3, -40, 1.3); U.circ(ctx, 3, -40, 1.3); }
    if (p.hurtT > 0.3) { ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff4b3e'; rr(ctx, -11, -56, 22, 58, 8); ctx.fill(); }
    ctx.restore();
    if (up) bundles();
    // 手里的装备：始终指向准星
    ctx.save();
    ctx.translate(p.x, p.y - 24);
    ctx.rotate(p.aim);
    if (p.tool === 'gun') {
      ctx.fillStyle = '#6b4226'; ctx.fillRect(-6, -3, 12, 6);
      ctx.fillStyle = '#2e3338'; ctx.fillRect(4, -2.5, 28, 4.5);
      ctx.fillStyle = '#f0c9a0'; U.circ(ctx, 3, 1, 4);
    } else {
      ctx.strokeStyle = '#6b4226'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(16, 0); ctx.stroke();
      ctx.strokeStyle = '#f1ead2'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(24, 0, 10, 7, 0, 0, TAU);
      for (let d = -8; d <= 8; d += 5) { ctx.moveTo(24 + d, -7); ctx.lineTo(24 + d + 4, 7); ctx.moveTo(24 + d, -7); ctx.lineTo(24 + d - 4, 7); }
      ctx.stroke();
      ctx.fillStyle = '#f0c9a0'; U.circ(ctx, 3, 1, 4);
    }
    ctx.restore();
    if (p.reloadT > 0) {
      const f = 1 - p.reloadT / 1.3;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(p.x - 17, p.y - 70, 34, 5);
      ctx.fillStyle = '#ffd98a'; ctx.fillRect(p.x - 17, p.y - 70, 34 * f, 5);
    }
  };
  P.drawNet = function (ctx, n) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    U.ell(ctx, n.x, n.y, 12, 5);
    ctx.save();
    ctx.translate(n.x, n.y - n.h);
    ctx.rotate(n.rot);
    ctx.strokeStyle = '#f4eed6'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, 0, 16, 11, 0, 0, TAU);
    for (let d = -14; d <= 14; d += 7) { ctx.moveTo(d, -11); ctx.lineTo(d + 8, 11); ctx.moveTo(d, -11); ctx.lineTo(d - 8, 11); }
    ctx.stroke();
    ctx.restore();
  };
  P.drawPickup = function (ctx, k) {
    if (k.t > P.FOOD_LIFE - 3 && Math.floor(k.t * 6) % 2 === 0) return; // 快消失时闪烁
    const bob = -Math.abs(Math.sin(k.t * 3)) * 4;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    U.ell(ctx, k.x, k.y + 3, 9, 4);
    if (k.type === 'meat') {
      ctx.fillStyle = '#f4efe0';
      ctx.fillRect(k.x + 2, k.y - 4 + bob, 11, 4);
      U.circ(ctx, k.x + 14, k.y - 3 + bob, 3); U.circ(ctx, k.x + 13, k.y + 0 + bob, 3);
      ctx.fillStyle = '#b4483c';
      U.ell(ctx, k.x - 2, k.y - 3 + bob, 9, 7, -0.3);
      ctx.fillStyle = '#d9736a';
      U.ell(ctx, k.x - 4, k.y - 6 + bob, 4, 2.5, -0.3);
    } else if (k.type === 'fish') {
      if (k.net) {
        // 被网兜罩着：还在扑腾
        const sh = Math.sin(k.t * 22) * 1.6;
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        U.ell(ctx, k.x, k.y + 4, 13, 5);
        ctx.save();
        ctx.translate(k.x + sh, k.y - 1);
        ctx.rotate(k.a + Math.sin(k.t * 9) * 0.3);
        ctx.fillStyle = k.col || '#f08a3c';
        U.ell(ctx, 0, 0, 12, 6);
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-18, -6); ctx.lineTo(-18, 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; U.ell(ctx, 1, -2, 5, 1.6);
        ctx.fillStyle = '#1c1c1c'; U.circ(ctx, 7, -1, 1.3);
        ctx.restore();
        FH.A.drawNetOn(ctx, k.x, k.y + 3, 11, sh);
      } else {
        // 打死的：翻了肚皮
        ctx.save();
        ctx.translate(k.x, k.y - 4 + bob);
        ctx.rotate(-0.35);
        ctx.fillStyle = '#f08a3c';
        U.ell(ctx, 0, 0, 11, 5.5);
        ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-17, -6); ctx.lineTo(-17, 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff'; U.circ(ctx, 6, -1.5, 2.4);
        ctx.fillStyle = '#1c1c1c'; U.circ(ctx, 6.6, -1.5, 1.1);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#7b3fb0';
      U.circ(ctx, k.x - 4, k.y - 3 + bob, 5); U.circ(ctx, k.x + 4, k.y - 3 + bob, 5); U.circ(ctx, k.x, k.y - 8 + bob, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      U.circ(ctx, k.x - 5, k.y - 5 + bob, 1.4); U.circ(ctx, k.x + 3, k.y - 5 + bob, 1.4); U.circ(ctx, k.x - 1, k.y - 10 + bob, 1.4);
    }
  };

  // 粒子特效
  const fx = (FH.fx = { list: [] });
  fx.burst = function (x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = U.rand(40, 150);
      fx.list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: U.rand(0.25, 0.55), max: 0.55, color, size: U.rand(2, 4), heart: false });
    }
  };
  fx.hearts = function (x, y, n) {
    for (let i = 0; i < n; i++) fx.list.push({ x: x + U.rand(-12, 12), y, vx: U.rand(-12, 12), vy: U.rand(-60, -35), life: 0.9, max: 0.9, color: '#ff7fa8', size: 12, heart: true });
  };
  fx.update = function (dt) {
    for (const f of fx.list) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; if (!f.heart) f.vy += 300 * dt; }
    fx.list = fx.list.filter((f) => f.life > 0);
  };
  fx.draw = function (ctx) {
    for (const f of fx.list) {
      ctx.globalAlpha = U.clamp(f.life / f.max, 0, 1);
      if (f.heart) {
        ctx.fillStyle = f.color; ctx.font = f.size + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('♥', f.x, f.y);
      } else {
        ctx.fillStyle = f.color; U.circ(ctx, f.x, f.y, f.size);
      }
    }
    ctx.globalAlpha = 1;
  };
})();
