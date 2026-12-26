/* XMUM 校园漫游 · 球场的细东西：围网、篮球架、网球和排球的网、灯杆，开车撞得倒。
 *
 * 东西在 js/09-grounds.js 里做（grCourts、grHoop、grLyCourt）：能撞倒的单独合成一个网格，GR.thin 记着每件用了哪几段、挡路的是哪几个碰撞体。
 * 撞倒：把那几段从大网格里抠掉（索引清零，顶点不动），换成一份会倒的，朝车开的方向倒下（撞得快就先被撞飞一段），躺着不动，人和车都能过。围网 4 米一格，两边都倒了柱子才倒。
 *   车速、顶一下、复原的规矩都跟校界围栏一样（js/13-fence.js 的 FENCE.kit），碎片、声音、特技分的冷却也共用它的。只在本机算，不联网、不给钱、不加警戒。
 * 接口：THIN.ram(车, dt, 输入, 附近的碰撞体) 由 updateCar 调，返回还挡着车的；THIN.tick(dt) 每帧；THIN.reset() 全部立起来；THIN.list 所有东西。 */
'use strict';
const THIN = (() => {
  const {sound, tell, chip, LOW, RAM, WIDE, PUSH, BACK, AWAY} = FENCE.kit, R = Math.random, api = {list:[], down:0};
  const TALL = {fence:3, net:1.2, hoop:3.6, mast:11}, HEAVY = {mast:.1, hoop:.07}, up = new THREE.Vector3(0, 1, 0);
  const COL = {fence:['#3f5a48', '#6f8276'], net:['#f2f0ea', '#5f666d'], hoop:['#2d5d8a', '#f2f0ea', '#c0392b'], mast:['#5f666d', '#8a9096']};
  for (const k in COL) COL[k] = COL[k].map(c => new THREE.Color(c));
  /* ---------- the pieces: index ranges in the big meshes ---------- */
  for (const S of GR.thin){
    const M3 = ['k', 'n', 'h'].filter(q => S[q]).map(q => { const [m, list] = S[q], at = [0]; for (const g of list) at.push(at[at.length - 1] + (g.index ? g.index.count : g.attributes.position.count));
      const n = at[at.length - 1], ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; m.geometry.setIndex(new THREE.BufferAttribute(ix, 1)); m._xpNoSplit = true; m.userData.xpDyn = true;   /* js/98-perf.js: draw it itself, its indices change */
      return {q, m, at}; });
    for (const T of S.own){ T.cut = M3.map(({q, m, at}) => [m, at[T[q][0]], at[T[q][1]]]).filter(c => c[2] > c[1]); T.down = false; T.t = T.push = 0; if (T.kind === 'post') continue;
      const a = T.cols[0], b = T.cols[1]; T.id = api.list.length; api.list.push(T); for (const c of T.cols) c.thin = T;
      T.x = b ? (a.cx + b.cx) / 2 : a.cx; T.z = b ? (a.cz + b.cz) / 2 : a.cz; T.zone = 'court' + S.own.length + (T.kind === 'mast' ? 'm' : Math.round(T.x / 40));
      if (T.kind === 'fence'){ T.tx = a.s; T.tz = a.c; T.half = a.hz; }
      if (T.kind === 'net'){ const l = Math.hypot(b.cx - a.cx, b.cz - a.cz); T.half = l / 2; T.tx = (b.cx - a.cx) / l; T.tz = (b.cz - a.cz) / l; T.sense = {t:0, cx:T.x, cz:T.z, hx:.05, hz:T.half, c:T.tz, s:T.tx}; }   /* the net itself stops nobody, but it comes down too */
    }
  }
  /* the court's surface is drawn with a depth offset, so what lies on it needs a bigger one or it sinks in */
  const mats = new Map(), lying = m => { let q = mats.get(m); if (!q){ q = m.clone(); q.onBeforeCompile = m.onBeforeCompile; q.customProgramCacheKey = m.customProgramCacheKey; q.polygonOffset = true; q.polygonOffsetFactor = -10; q.polygonOffsetUnits = -48; mats.set(m, q); } return q; };
  const nets = api.list.filter(T => T.kind === 'net');
  const draw = (T, on) => { for (const [m, s, e] of T.cut){ const ix = m.geometry.index; for (let i = s; i < e; i++) ix.array[i] = on ? i : 0; ix.needsUpdate = true; } };
  const parts = T => T.kind === 'fence' ? [T, ...T.posts.filter(p => !p.down && p.bays.every(b => b.down))] : [T];
  /* ---------- going over ---------- */
  function fell(T, vx, vz, near){
    if (T.down) return; T.down = true; T.t = T.push = 0; api.down++; for (const c of T.cols) c.dead = true;
    const v = Math.min(34, Math.hypot(vx, vz)), l = Math.hypot(vx, vz) || 1; let dx = vx / l, dz = vz / l; const px = dx, pz = dz;
    if (T.tx != null){ const s = vx * -T.tz + vz * T.tx < 0 ? -1 : 1; dx = -T.tz * s; dz = T.tx * s; }   /* a fence or a net falls flat, to the side the car is going */
    const y = groundAt(T.x, T.z), H = TALL[T.kind], tip = groundAt(T.x + dx * H, T.z + dz * H) - y, g = new THREE.Group(), P = parts(T); T.gone = P;
    for (const p of P){ p.down = true; draw(p, false); for (const [m, s, e] of p.cut){ const G = m.geometry, q = new THREE.BufferGeometry(); for (const k in G.attributes) q.setAttribute(k, G.attributes[k]); const ix = new Uint32Array(e - s); for (let i = s; i < e; i++) ix[i - s] = i; q.setIndex(new THREE.BufferAttribute(ix, 1));
      const o = new THREE.Mesh(q, lying(m.material)); m.updateMatrixWorld(); o.matrixAutoUpdate = false; o.matrix.makeTranslation(-T.x, -y, -T.z).multiply(m.matrixWorld); o.castShadow = m.castShadow; o.receiveShadow = true; o.frustumCulled = false; o._xpNoSplit = true; g.add(o); } }
    g.userData.xpDyn = true; g.position.set(T.x, y, T.z); scene.add(g);
    /* a bay or a net hit hard is torn off its feet and flies ahead of the car before it comes down flat; hit slowly it just goes over. A mast or a hoop breaks at the foot and stays */
    const flat = T.tx != null, free = !flat ? 0 : v > 7 ? .55 + R() * .35 : .2, side = flat && v > 7 ? (R() - .5) * v * .16 : 0;
    T.fall = {g, ax:new THREE.Vector3(dz, 0, -dx), a:0, w:flat && v > 7 ? 2 + v * .05 + R() : 1.2 + v * .1, end:Math.PI / 2 - Math.atan2(tip, H) - (T.kind === 'hoop' ? .28 : T.kind === 'mast' ? .04 : .02), x:T.x, y, z:T.z, h:0, vy:flat && v > 7 ? 2.6 + v * .13 + R() * 1.5 : 0, vx:px * v * free - pz * side, vz:pz * v * free + px * side, H, dx, dz, flat, live:true};
    renderer.shadowMap.needsUpdate = true; if (!near) return;
    for (let i = (LOW() ? 5 : 12) * (T.kind === 'fence' ? .6 : 1); i > 0; i--){ const u = T.tx != null ? (R() - .5) * 2 * T.half : 0, c = COL[T.kind], a = R() * 6.28, e = 1 + R() * 3; chip({x:T.x + (T.tx || 0) * u, y:y + .2 + R() * Math.min(H, 2), z:T.z + (T.tz || 0) * u, vx:px * v * (.2 + R() * .5) + Math.cos(a) * e, vz:pz * v * (.2 + R() * .5) + Math.sin(a) * e, vy:2 + R() * 4 + v * .08, g:20, s:.05 + R() * .07, sy:.2, life:1.5 + R() * 2, c:c[R() * c.length | 0]}); }
    spawnPart('dust', T.x, y + .4, T.z, 1.4, {grow:1.6, vx:px * v * .15, vy:.9, vz:pz * v * .15, life:.8, op:.4, color:'#b5a98a'});
  }
  function back(T){ T.down = false; T.push = 0; api.down--; for (const p of T.gone){ p.down = false; draw(p, true); }
    if (T.posts) for (const p of T.posts) if (p.down){ p.down = false; for (const b of p.bays) if (b !== T && b.gone && b.gone.includes(p)){ b.gone.splice(b.gone.indexOf(p), 1); const k = b.fall.g.children.find(o => o.geometry.index.array[0] === p.cut[0][1]); if (k){ b.fall.g.remove(k); k.geometry.dispose(); } } draw(p, true); }   /* the post lay with the next bay: it stands again */
    for (const c of T.cols) c.dead = false; for (const o of T.fall.g.children) o.geometry.dispose(); scene.remove(T.fall.g); T.fall = T.gone = null; renderer.shadowMap.needsUpdate = true; }
  api.reset = () => { for (const T of api.list) if (T.down) back(T); };
  api.fell = fell;
  /* ---------- a car against them: called from updateCar with what is about ---------- */
  let sndT = 0; const one = [], got = new Set();
  api.ram = (c, dt, inp, near) => {
    c.thinT = Math.max(0, (c.thinT || 0) - dt); let list = null;
    for (const k of near) if (k.thin && !k.thin.down) (list = list || []).push(k);
    for (const T of nets) if (!T.down && Math.abs(T.x - c.x) < 16 && Math.abs(T.z - c.z) < 16) (list = list || []).push(T.sense);
    if (!list) return near;
    if (c.air) list = list.filter(k => c.y < groundAt(c.x, c.z) + TALL[(k.thin || nets.find(T => T.sense === k)).kind]);   /* over the top */
    const v = Math.hypot(c.vx, c.vz), n = Math.max(1, Math.ceil(v * dt / .45)); got.clear();
    for (const k of list){ one[0] = k; const T = k.thin || nets.find(q => q.sense === k); if (got.has(T)) continue; for (let i = 0; i <= n; i++) if (carTouch(c, c.x + c.vx * dt * i / n, c.z + c.vz * dt * i / n, c.h, one)){ got.add(T); break; } }
    if (c.air) near = near.filter(k => !k.thin || list.includes(k));
    if (!got.size) return near;
    if (v < RAM){ const on = Math.abs(inp.thr) > .1; for (const T of got){ T.push = on ? T.push + dt : 0; if (T.push <= PUSH) got.delete(T); } if (!got.size) return near; }   /* leaning on it: held for a moment, then it goes over */
    const mine = c === driving, first = !(c.thinT > 0), dir = inp.thr < 0 ? -1 : 1, bx = v < RAM ? Math.sin(c.h) * 3 * dir : c.vx, bz = v < RAM ? Math.cos(c.h) * 3 * dir : c.vz, seen = Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < 160;
    if (v > WIDE) for (const T of [...got]) for (const q of [T.prev, T.next]) if (q && !q.down) got.add(q);   /* a hard hit takes the bays next to it along */
    let loss = first ? Math.min(.12, .035 + .05 / c.T.mass) : .012; for (const T of got) loss = Math.max(loss, HEAVY[T.kind] || 0);
    const T0 = [...got][0]; for (const T of got) fell(T, bx, bz, seen);
    c.vx *= 1 - loss; c.vz *= 1 - loss; c.thinT = .5; if (!seen) return near;
    const pw = Math.min(1, .35 + v / 30), t = performance.now(); if (t - sndT > 110){ sndT = t; sound((mine ? .8 : .3) * pw); if (HEAVY[T0.kind]) sfx.thud(mine ? pw : pw * .4); }
    if (mine){ camShake = Math.max(camShake, first ? .25 + v / 50 : .2); if (first && v >= 6) tell(T0.zone, T0.kind === 'fence' ? '撞开围栏' : '撞倒', T0.kind === 'fence' ? 60 : 30); }
    return near;
  };
  /* ---------- every frame ---------- */
  let chk = 0; const fr = new THREE.Frustum(), m4 = new THREE.Matrix4(), sp = new THREE.Sphere(new THREE.Vector3(), 4);
  api.tick = dt => {
    if (mode !== 'naiwa'){ if (api.down) api.reset(); return; }
    /* other players' cars (as in js/13-fence.js): they broke through on their own screen, so it falls here too */
    if (window.XNet && XNet.peers) for (const q of XNet.peers().values()){ const G = q.g; if (!G || !G.vis || !G.car) continue; const px = G.thX, pz = G.thZ; G.thX = G.x; G.thZ = G.z; if (px == null) continue; const vx = (G.x - px) / Math.max(dt, .008), vz = (G.z - pz) / Math.max(dt, .008), v = Math.hypot(vx, vz); if (v < 1 || v > 90) continue;
      for (const T of api.list) if (!T.down && Math.abs(T.x - G.x) < 14 && Math.abs(T.z - G.z) < 14 && carTouch(G.car, G.x, G.z, G.h, T.sense ? [T.sense] : T.cols)) fell(T, vx, vz, true); }
    if (!api.down) return;
    for (const T of api.list){ if (!T.down) continue; T.t += dt; const f = T.fall; if (!f.live) continue;
      f.w += (2 + 11 * Math.sin(f.a)) * dt; f.a += f.w * dt; if (f.a >= f.end){ f.a = f.end; if (f.w > 2.4){ if (T.kind !== 'fence' && Math.hypot(T.x - camera.position.x, T.z - camera.position.z) < 90) sfx.thud(.35); f.w *= -.16; } else f.w = 0; }
      if (f.flat){ f.x += f.vx * dt; f.z += f.vz * dt; if (f.h > 0 || f.vy > 0){ f.vy -= 20 * dt; f.h += f.vy * dt; if (f.h <= 0){ f.h = f.vy = 0; spawnPart('dust', f.x, groundAt(f.x, f.z) + .3, f.z, 1.4, {grow:1.6, vy:.6, life:.7, op:.35, color:'#b5a98a'}); } } else { const k = Math.exp(-3 * dt); f.vx *= k; f.vz *= k; }
        f.y = groundAt(f.x, f.z); f.end = Math.PI / 2 - Math.atan2(groundAt(f.x + f.dx * f.H, f.z + f.dz * f.H) - f.y, f.H) - .02; if (f.a > f.end) f.a = f.end; }
      if (f.a >= f.end && !f.w && !(f.h > 0) && Math.hypot(f.vx, f.vz) < .15) f.live = false;
      f.g.position.set(f.x, f.y + f.h + .1 * Math.min(1, f.a), f.z); f.g.quaternion.setFromAxisAngle(f.ax, f.a); renderer.shadowMap.needsUpdate = true; }
    if ((chk += dt) < .5) return; chk = 0;
    const at = driving || nw; fr.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const T of api.list){ if (!T.down || T.t < BACK) continue; const d = Math.hypot(T.x - at.x, T.z - at.z); if (d < AWAY) continue; sp.center.set(T.x, T.fall.y + 2, T.z); if (d < 400 && fr.intersectsSphere(sp)) continue;
      const w = (T.half || .5) + 2; if (cars.some(c => Math.hypot(c.x - T.x, c.z - T.z) < c.R + w) || npcs.some(n => Math.hypot(n.x - T.x, n.z - T.z) < w)) continue; back(T); }
  };
  return api;
})();
