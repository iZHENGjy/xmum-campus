/* XMUM 校园漫游 · 精彩回放：飞跃、漂移之后，用电影镜头重看刚才几秒，还能存成视频发出去
 *
 * 一直记着自己开车最近 12 秒的样子（每秒 40 次：自己的车、奶娃用得到的几个数、150 米内别的车），只在内存里，不存盘、不上传。
 * 飞够 0.8 秒或者一口气漂 1.6 秒以上，右边出一个「回放」按钮，7 秒后自己消失；按 B 也行（没有精彩片段就放最近 7 秒）。
 * 回放时游戏暂停（跟拍照模式一样），只摆模型、不动车的真实位置，看完原样放回去接着开。
 *   - 三段镜头：车头前面回头拍奶娃 → 路边固定机位慢动作 → 贴着车头的脸部近景。机位挡住了就换边或退回跟车镜头。
 *   - 「存成视频」：重放一遍，用浏览器自带的 MediaRecorder 录，带引擎声和水印，长边 1280。浏览器不支持就不显示这个按钮。
 * 不能回放的时候：竞速 / 挑战进行中、剧情说话、室内、过场、没在开车。
 * 联机：别人的幽灵照常走，自己的位置照常发（车停着）。
 * 对外：window.XReplay = {open(), close(), get on(), get ready(), state}（测试用） */
'use strict';
(() => {
  if (!window.XFeel || typeof gx === 'undefined') return;
  const F = XFeel.st, HZ = 40, KEEP = 12, MAXF = HZ * KEEP, NEAR = 150, OFFER_S = 7;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ang = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  const g = (f, d) => { try { return f(); } catch(e){ return d; } };

  /* ---------- recording ---------- */
  const ring = []; let head = 0, count = 0, clock = 0, car = null, wasAir = false, airAt = 0, driftAt = -1, driftEnd = 0, ev = null;
  const at = i => ring[(head - count + i + MAXF * 2) % MAXF];
  function clear(){ count = 0; head = 0; ev = null; wasAir = false; driftAt = -1; offer(false); }
  function record(dt){
    const c = driving;
    if (c !== car){ car = c; clear(); }
    if (!c || !(dt > 0)) return;
    clock += dt;
    /* a teleport (the story, a reset, a race grid) cuts the clip */
    if (count){ const l = at(count - 1); if (Math.hypot(l.x - c.x, l.z - c.z) > 12 + Math.hypot(c.vx, c.vz) * .2) clear(); }
    if (!count || clock - at(count - 1).t >= 1 / HZ - 1e-4){
      const f = ring[head] || (ring[head] = {o:[]}), r = c.root, b = c.body; head = (head + 1) % MAXF; count = Math.min(MAXF, count + 1);
      f.t = clock; f.x = r.position.x; f.y = r.position.y; f.z = r.position.z; f.rx = r.rotation.x; f.h = r.rotation.y; f.rz = r.rotation.z; f.bx = b.rotation.x; f.bz = b.rotation.z;
      f.steer = c.steer; f.slip = c.slip; f.v = F.v; f.vf = F.vf; f.acc = F.acc; f.lat = F.lat; f.thr = F.thr; f.nos = F.nos; f.air = c.air;
      let n = 0;
      for (const o of cars){ if (o === c || !o.root.visible || Math.abs(o.x - c.x) > NEAR || Math.abs(o.z - c.z) > NEAR) continue;
        const q = f.o[n] || (f.o[n] = {}); n++; q.c = o; q.x = o.root.position.x; q.y = o.root.position.y; q.z = o.root.position.z; q.rx = o.root.rotation.x; q.h = o.root.rotation.y; q.rz = o.root.rotation.z; }
      f.n = n;
    }
    /* what was worth seeing */
    if (c.air && !wasAir) airAt = clock;
    if (!c.air && wasAir && clock - airAt >= .8) found({kind:'air', a:airAt, b:clock, ramp:window.XJumps && XJumps.lastRamp && Math.hypot(XJumps.lastRamp.position.x - c.x, XJumps.lastRamp.position.z - c.z) < 160 ? XJumps.lastRamp : null});
    wasAir = c.air;
    if (!c.air && c.slip > 5 && F.v > 9){ if (driftAt < 0) driftAt = clock; driftEnd = clock; }
    else if (driftAt >= 0 && clock - driftEnd > .45){ if (driftEnd - driftAt >= 1.6) found({kind:'drift', a:driftAt, b:driftEnd}); driftAt = -1; }
    if (left > 0 && (left -= dt) <= 0) offer(false);
  }
  function found(e){ if (ev && ev.kind === 'air' && e.kind === 'drift' && clock - ev.b < 4) return; ev = e; if (!blocked()) offer(true); }
  function blocked(){
    return mode !== 'naiwa' || !driving || document.hidden || g(() => indoorNow(), false) || g(() => gx.extBusy(), false) || g(() => !!gxA.act, false) || g(() => typeof RC !== 'undefined' && !!RC.st && RC.st !== 'off' && RC.st !== 'idle', false)
      || !!(window.XQuest && XQuest.talking) || !!(window.XCine && XCine.busy) || !!(window.XPhoto && XPhoto.on) || g(() => spray.run, false) || g(() => ward.on, false) || !!driving.loopRide || document.body.classList.contains('titled');
  }

  /* ---------- page parts ---------- */
  const css = document.createElement('style');
  css.textContent = `
#rpOffer{position:fixed;z-index:6;left:calc(var(--safe-l,0px) + 16px);top:52%;display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:999px;font:700 14px/1 var(--body,inherit);color:var(--ink);cursor:pointer;animation:rpIn .25s ease-out}
#rpOffer[hidden]{display:none}
#rpOffer i{width:0;height:0;border:6px solid transparent;border-left:10px solid var(--tile);border-right:0}
#rpOffer kbd{font-size:10px}
@keyframes rpIn{from{opacity:0;transform:translateX(-16px)}}
@media (pointer:coarse){#rpOffer kbd{display:none}}
@media (pointer:coarse) and (orientation:portrait){#rpOffer{top:46%}}
@media (pointer:coarse) and (orientation:landscape){#rpOffer{top:38%}}
@media (prefers-reduced-motion:reduce){#rpOffer{animation:none}}
body.rp-on > *:not(#c):not(.rp):not(script):not(style):not(dialog){opacity:0 !important;pointer-events:none !important}
.rp{position:fixed;z-index:60}.rp[hidden]{display:none !important}
#rpTouch{inset:0;z-index:58}
#rpTop{top:max(12px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right))}
#rpTop button{padding:8px 14px;border-radius:999px}
#rpTag{left:max(14px,env(safe-area-inset-left));top:max(14px,env(safe-area-inset-top));padding:7px 12px;border-radius:999px;font:700 13px/1 var(--body,inherit);display:flex;gap:7px;align-items:center}
#rpTag i{width:9px;height:9px;border-radius:50%;background:var(--tile)}
#rpTag.rec i{background:#e02d2d;animation:rpBlink 1s steps(2) infinite}
@keyframes rpBlink{50%{opacity:.2}}
#rpEnd{left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:8px;padding:10px;max-width:calc(100% - 20px)}
#rpEnd .btn{white-space:nowrap}
#rpOut{inset:0;z-index:80;display:grid;place-items:center;background:rgba(10,12,16,.72);padding:16px}
#rpOut .rp-card{max-width:min(620px,100%);max-height:100%;display:grid;gap:10px;padding:12px;justify-items:center}
#rpOut video{max-width:100%;max-height:62vh;border-radius:8px;display:block;background:#000}
#rpOut p{margin:0;color:var(--muted);font-size:12.5px;text-align:center}
#rpOut .hrow{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}`;
  document.head.appendChild(css);
  const el = (tag, id, cls, html) => { const e = document.createElement(tag); e.id = id; e.className = cls; e.innerHTML = html || ''; e.hidden = true; document.body.appendChild(e); return e; };
  const offEl = el('button', 'rpOffer', 'panel', '<i aria-hidden="true"></i><span>回放</span><kbd>B</kbd>'); offEl.type = 'button';
  const touchEl = el('div', 'rpTouch', 'rp'), tagEl = el('div', 'rpTag', 'rp panel', '<i></i><span>回放</span>');
  const topEl = el('div', 'rpTop', 'rp', '<button type="button" class="btn">退出回放</button>');
  const endEl = el('div', 'rpEnd', 'rp panel', '<button type="button" class="btn primary" data-a="go">继续开车</button><button type="button" class="btn" data-a="again">再看一遍</button><button type="button" class="btn" data-a="save" hidden>存成视频</button>');
  const outEl = el('div', 'rpOut', 'rp');
  let left = 0;
  function offer(on){ left = on ? OFFER_S : 0; if (offEl.hidden === on) offEl.hidden = !on; }

  /* ---------- playing it back ---------- */
  const P = {on:false, play:false, clip:[], i:0, t:0, a:0, b:0, shots:[], shot:null, rec:null, save:null, ev:null, ramp:null}, A = {}, _p = new THREE.Vector3(), _l = new THREE.Vector3(), cam = new THREE.Vector3(), look = new THREE.Vector3();
  function sample(t, o){   /* the pose at time t, between two recorded frames */
    const L = P.clip, n = L.length; let i = clamp(P.i, 0, n - 2);
    while (i > 0 && L[i].t > t) i--; while (i < n - 2 && L[i + 1].t < t) i++;
    if (o === A) P.i = i;
    const p = L[i], q = L[i + 1], k = clamp((t - p.t) / Math.max(1e-4, q.t - p.t), 0, 1);
    for (const f of ['x', 'y', 'z', 'bx', 'bz', 'rz', 'steer', 'slip', 'v', 'vf', 'acc', 'lat', 'nos']) o[f] = lerp(p[f], q[f], k);
    o.h = ang(p.h, q.h, k); o.rx = ang(p.rx, q.rx, k); o.thr = p.thr; o.air = p.air; o.p = p; o.q = q; o.k = k; return o;
  }
  const treeSets = () => (typeof knockSets !== 'undefined' ? knockSets : []).concat(typeof OUT_SETS !== 'undefined' ? OUT_SETS : []);
  function seen(x, z, y, tx, tz, ty){   /* 0 = clear, n = trees in the way, 99 = a building */
    if (hitsBuilding(x, z, 1.2) || outOfMap(x, z, 1) || (typeof sightBlocked === 'function' && sightBlocked(x, z, tx, tz))) return 99;
    let n = 0; const vx = tx - x, vz = tz - z, vv = vx * vx + vz * vz || 1;
    for (const s of treeSets()) for (const o of s.spots){ if (o.hidden || o.down) continue; const k = ((o.x - x) * vx + (o.z - z) * vz) / vv; if (k < -.05 || k > 1) continue;
      if (Math.hypot(x + vx * k - o.x, z + vz * k - o.z) < 3 && y + (ty - y) * k < (o.y || 0) + 9 * (o.s || 1)) n++; }
    return n;
  }
  /* is there something solid between the spot and the car? The cheap tests above know buildings and trees, not fences and stands */
  const ray = new THREE.Raycaster(), rd = new THREE.Vector3(); ray.layers.mask = 1 | 1 << 2 | 1 << 30;   /* 2, 30: js/98-perf.js moves meshes there */
  function hidden(p, q){
    rd.set(q.x - p.x, q.y + 1.1 - p.y, q.z - p.z); const D = rd.length(); if (D < 3) return true; ray.set(p, rd.normalize()); ray.camera = camera; ray.near = .1; ray.far = D - 3;
    const list = scene.children.filter(o => o.visible && !o.isSprite && !o.isPoints && !cars.some(c => c.root === o) && o !== NW.root);
    return g(() => ray.intersectObjects(list, true), []).some(h => { const m = Array.isArray(h.object.material) ? h.object.material[0] : h.object.material; if (!m || m.transparent || m.visible === false) return false;
      for (let o = h.object; o; o = o.parent) if (!o.visible) return false; return true; });
  }
  function roadside(a, b){   /* a fixed spot beside the path that sees the car at the start, the middle and the end */
    const m = sample((a + b) / 2, {}), s0 = sample(a, {}), s1 = sample(b, {}), dx = s1.x - s0.x, dz = s1.z - s0.z, D = Math.hypot(dx, dz), fx = D > 3 ? dx / D : Math.sin(m.h), fz = D > 3 ? dz / D : Math.cos(m.h);
    const list = [];
    for (const lift of [1.4, 3.2, 6.5]) for (const off of [7 + D * .12, 11 + D * .2, 17 + D * .2]) for (const along of [.12, -.1]) for (const s of [1, -1]){
      const x = m.x + fx * D * along + fz * off * s, z = m.z + fz * D * along - fx * off * s, y = groundAt(x, z) + lift;
      let n = 0; for (const q of [s0, m, s1]){ n += seen(x, z, y, q.x, q.z, q.y + 1); if (n >= 90) break; }
      if (n < 90) list.push({n, p:new THREE.Vector3(x, y, z)});
    }
    list.sort((u, v) => u.n - v.n);   /* stable: among equals the low, near spots come first */
    for (const c of list.slice(0, 8)) if (![s0, m, s1].some(q => hidden(c.p, q))) return c.p;
    return null;
  }
  function plan(){
    const e = P.ev, a = P.a, b = P.b;
    /* the slow, wide one is the take-off (or the heart of the drift); the face before and after it */
    let c0, c1; if (e && e.kind === 'air'){ c0 = Math.max(a, e.a - .45); c1 = Math.min(b, e.b + .15); } else { const m = e ? (e.a + e.b) / 2 : (a + b) / 2, w = Math.min(1.6, (b - a) * .28); c0 = m - w; c1 = m + w; }
    const spot = roadside(c0, c1), S = [];
    if (c0 - a > .5) S.push({a, b:c0, k:'front', r:1}); else c0 = a;
    S.push({a:c0, b:c1, k:spot ? 'side' : 'chase', at:spot, r:e && e.kind === 'air' ? .38 : .55});
    if (b - c1 > .35) S.push({a:c1, b, k:'face', r:.6});
    S[S.length - 1].b = b; return S;
  }
  function shotCam(s, dt, cut){
    const T = P.car.T, fx = Math.sin(A.h), fz = Math.cos(A.h), port = camera.aspect < 1 ? 1.35 : 1, top = T.seat[1] + 1.35; let fov = 50;
    if (s.k === 'side'){ cam.copy(s.at); look.set(A.x, A.y + 1, A.z); fov = clamp(2 * Math.atan(5.2 * port / Math.max(6, cam.distanceTo(look))) * 57.3, 18, 62); }
    else {
      const sd = s.sd || (s.sd = Math.sign(A.lat || A.steer || 1) || 1); let f, r, y;
      if (s.k === 'front'){ f = T.L / 2 + 4.2 * port; r = 2.5 * sd; y = 1.25; fov = 52; look.set(A.x, A.y + top * .62, A.z); }
      else if (s.k === 'face'){ f = T.L / 2 + 2.6 * port; r = -1.5 * sd; y = top + .25; fov = 40; look.set(A.x + fx * T.seat[2], A.y + top, A.z + fz * T.seat[2]); }
      else { f = -T.L / 2 - 6; r = 2.4 * sd; y = 2.2; fov = 56; look.set(A.x + fx * 3, A.y + 1, A.z + fz * 3); }
      cam.set(A.x + fx * f + fz * r, A.y + y, A.z + fz * f - fx * r);
      if (hitsBuilding(cam.x, cam.z, .5)){ cam.set(A.x - fx * (T.L / 2 + 5), A.y + 2.6, A.z - fz * (T.L / 2 + 5)); }
    }
    cam.y = Math.max(cam.y, groundAt(cam.x, cam.z) + .45);
    /* smoothed relative to the car: at 80 m/s a camera that lags in world space loses its subject */
    cam.x -= A.x; cam.y -= A.y; cam.z -= A.z; look.x -= A.x; look.y -= A.y; look.z -= A.z;
    if (cut || s.k === 'side') _p.copy(cam); else _p.lerp(cam, 1 - Math.exp(-dt * 12));
    if (cut || s.k === 'side') _l.copy(look); else _l.lerp(look, 1 - Math.exp(-dt * 12));
    camera.position.set(_p.x + A.x, _p.y + A.y, _p.z + A.z); camera.up.set(0, 1, 0); camera.lookAt(_l.x + A.x, _l.y + A.y, _l.z + A.z);
    if (cut || Math.abs(camera.fov - fov) > .05){ camera.fov = cut ? fov : camera.fov + (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
  }
  let smokeT = 0;
  function pose(dt){   /* dt: seconds of the recording that went by */
    sample(P.t, A); const c = P.car;
    c.root.position.set(A.x, A.y, A.z); c.root.rotation.set(A.rx, A.h, A.rz); XFeel.poseBody(c, A.bx, A.bz); c.steer = A.steer;
    for (const w of c.wheels) w.rotation.x += A.vf / c.T.r * dt; for (const f of c.fronts) f.rotation.y = A.steer;
    for (let i = 0; i < A.p.n; i++){ const u = A.p.o[i]; let w = null; for (let j = 0; j < A.q.n; j++) if (A.q.o[j].c === u.c){ w = A.q.o[j]; break; } w = w || u;
      u.c.root.position.set(lerp(u.x, w.x, A.k), lerp(u.y, w.y, A.k), lerp(u.z, w.z, A.k)); u.c.root.rotation.set(ang(u.rx, w.rx, A.k), ang(u.h, w.h, A.k), ang(u.rz, w.rz, A.k)); }
    for (const k of ['v', 'vf', 'acc', 'lat', 'thr', 'nos']) F[k] = A[k]; if (F.air && !A.air) F.land = .8; F.air = A.air;
    if (A.slip > 3.5 && !A.air && (smokeT -= dt) <= 0){ smokeT = .035; const fx = Math.sin(A.h), fz = Math.cos(A.h); for (const s of [-1, 1]) spawnPart('dust', A.x - fx * c.T.wb / 2 + fz * s * c.T.W * .4, A.y + .3, A.z - fz * c.T.wb / 2 - fx * s * c.T.W * .4, .9, {vx:(Math.random() - .5), vy:.8, vz:(Math.random() - .5), grow:2.4, life:.9, op:.4, color:'#e4e0d8'}); }
  }
  function tick(dt){
    if (!P.on) return;
    if (!P.play){ return; }
    let s = P.shots.find(q => P.t < q.b) || P.shots[P.shots.length - 1]; const cut = s !== P.shot; P.shot = s;
    F.rate += (s.r - F.rate) * (cut && s.r > F.rate ? 1 : Math.min(1, dt * 9));
    const d = dt * F.rate; P.t = Math.min(P.b, P.t + d); pose(d); shotCam(s, dt, cut);
    fitShadow(Math.round(A.x / 20) * 20, Math.round(A.z / 20) * 20, 150);
    engineUpdate(Math.abs(A.vf), A.slip, true);
    if (P.t >= P.b - 1e-3) finish();
  }
  function start(rec){
    P.t = P.a; P.i = 0; P.shot = null; P.play = true; F.rate = 1; F.air = false; endEl.hidden = true; outEl.hidden = true; tagEl.hidden = topEl.hidden = false;
    tagEl.classList.toggle('rec', !!rec); tagEl.lastChild.textContent = rec ? '正在录，别切走' : '回放';
    if (rec && !recStart()){ toast('这个浏览器录不了视频', '可以用手机自带的录屏', 2600); finish(); }
  }
  function finish(){ P.play = false; engineUpdate(0, 0, false); if (P.rec) recStop(); else { tagEl.hidden = topEl.hidden = true; endEl.hidden = false; const b = endEl.querySelector('[data-a="go"]'); b.focus({preventScroll:true}); } }
  function open(){
    if (P.on) return true;
    if (blocked() || count < HZ){ if (mode === 'naiwa' && !gx.paused) toast('现在放不了回放', driving ? '再开几秒，或者等比赛、对话结束' : '开着车的时候才有回放', 1800); return false; }
    if (gx.paused) g(() => gxSetPause(false)); if (gx.paused) return false;
    const c = driving, e = ev && clock - ev.b < KEEP - 5 ? ev : null, first = at(0).t, end = at(count - 1).t;
    P.a = Math.max(first, e ? e.a - (e.kind === 'air' ? 2 : 1) : end - 7); P.b = Math.min(end, e ? e.b + 1.5 : end); if (P.b - P.a > 9) P.a = P.b - 9;
    P.clip = []; for (let i = 0; i < count; i++) P.clip.push(at(i));
    P.car = c; P.ev = e; P.i = 0; offer(false);
    P.save = {pos:camera.position.clone(), quat:camera.quaternion.clone(), fov:camera.fov, steer:c.steer, f:Object.assign({}, F), rx:c.root.rotation.x, rz:c.root.rotation.z, bx:c.body.rotation.x, bz:c.body.rotation.z,
      o:cars.filter(o => o !== c).map(o => [o, o.root.position.clone(), o.root.rotation.clone()])};
    P.ramp = e && e.ramp ? {m:e.ramp, v:e.ramp.visible, y:e.ramp.position.y} : null; if (P.ramp){ P.ramp.m.visible = true; P.ramp.m.position.y = 0; }
    P.on = true; F.replay = true; gx.paused = true; for (const k in keys) keys[k] = false;
    document.body.classList.add('rp-on'); touchEl.hidden = false; endEl.querySelector('[data-a="save"]').hidden = !canRec();
    { const t0 = performance.now(); P.shots = plan(); P.planMs = performance.now() - t0; } start(false); return true;
  }
  function close(){
    if (!P.on) return;
    P.on = P.play = false; if (P.rec) recStop(true);
    if (outEl.firstChild){ const v = outEl.querySelector('video'); if (v) URL.revokeObjectURL(v.src); outEl.innerHTML = ''; }
    for (const e of [touchEl, tagEl, topEl, endEl, outEl]) e.hidden = true; document.body.classList.remove('rp-on');
    const S = P.save, c = P.car;
    c.root.position.set(c.x, c.y, c.z); c.root.rotation.set(S.rx, c.h, S.rz); c.steer = S.steer; for (const f of c.fronts) f.rotation.y = S.steer; XFeel.poseBody(c, S.bx, S.bz);
    for (const [o, p, r] of S.o){ o.root.position.copy(p); o.root.rotation.copy(r); }
    if (P.ramp){ P.ramp.m.visible = P.ramp.v; P.ramp.m.position.y = P.ramp.y; }
    Object.assign(F, S.f, {replay:false, rate:1, land:0});
    camera.position.copy(S.pos); camera.quaternion.copy(S.quat); camera.fov = S.fov; camera.updateProjectionMatrix();
    P.clip = []; ev = null; gx.paused = false; engineUpdate(0, 0, false);
    g(() => renderer.domElement.focus({preventScroll:true}));
  }

  /* ---------- saving it as a video ---------- */
  const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const typeOf = () => typeof MediaRecorder === 'undefined' ? '' : TYPES.find(t => g(() => MediaRecorder.isTypeSupported(t), false)) || '';
  const canRec = () => !!(HTMLCanvasElement.prototype.captureStream && typeOf());
  function recStart(){
    try {
      const src = renderer.domElement, k = Math.min(1, 1280 / Math.max(src.width, src.height)), cv = document.createElement('canvas'); cv.width = Math.round(src.width * k / 2) * 2; cv.height = Math.round(src.height * k / 2) * 2;
      const x = cv.getContext('2d', {alpha:false}), st = cv.captureStream(30), au = soundOn ? XFeel.tap() : null; if (au) for (const t of au.getAudioTracks()) st.addTrack(t);
      const type = typeOf(), mr = new MediaRecorder(st, {mimeType:type, videoBitsPerSecond:7e6}), R = P.rec = {cv, x, mr, type, parts:[], drop:false, st};
      mr.ondataavailable = e => { if (e.data && e.data.size) R.parts.push(e.data); };
      mr.onstop = () => { for (const t of st.getVideoTracks()) t.stop(); if (P.rec === R) P.rec = null; if (R.drop) return; const b = new Blob(R.parts, {type:type.split(';')[0]}); b.size > 2000 ? result(b) : failed(); };
      mr.onerror = () => { R.drop = true; if (P.rec === R) P.rec = null; failed(); };
      mr.start(500); return true;
    } catch(e){ P.rec = null; return false; }
  }
  function recStop(drop){ const R = P.rec; if (!R) return; R.drop = R.drop || !!drop; setTimeout(() => { if (R.mr.state !== 'inactive') R.mr.stop(); }, drop ? 0 : 250); }
  function failed(){ if (!P.on) return; toast('视频没录成', '可以再试一次，或者用系统自带的录屏', 2600); P.play = false; tagEl.hidden = topEl.hidden = true; endEl.hidden = false; }
  function stamp(x, W, H){
    const s = Math.max(.7, Math.min(W, H) / 720), f = getComputedStyle(document.body).fontFamily, t = 'XMUM 校园漫游', u = 'izhengjy.github.io/xmum-campus';
    x.save(); x.textAlign = 'right'; x.textBaseline = 'alphabetic'; x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 6 * s; x.fillStyle = '#fff';
    x.font = `700 ${Math.round(20 * s)}px ${f}`; x.fillText(t, W - 18 * s, H - 36 * s); x.font = `500 ${Math.round(12 * s)}px ${f}`; x.fillText(u, W - 18 * s, H - 18 * s); x.restore();
  }
  { const g0 = gfxRender; gfxRender = function(dt, T){ g0(dt, T); const R = P.rec; if (R){ R.x.drawImage(renderer.domElement, 0, 0, R.cv.width, R.cv.height); stamp(R.x, R.cv.width, R.cv.height); } }; }
  function result(blob){
    if (!P.on) return;
    const mp4 = /mp4/.test(blob.type), name = 'xmum-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + (mp4 ? '.mp4' : '.webm'), url = URL.createObjectURL(blob), file = new File([blob], name, {type:blob.type});
    const old = outEl.querySelector('video'); if (old) URL.revokeObjectURL(old.src);
    tagEl.hidden = topEl.hidden = true;
    outEl.innerHTML = `<div class="panel rp-card"><video controls autoplay loop playsinline></video><p>${mp4 ? '发抖音、小红书记得带上 #XMUM校园漫游' : '这个浏览器存的是 webm 格式，有的 App 不认；用新版 Chrome 或 Edge 能存 mp4'}</p>
      <div class="hrow"><button type="button" class="btn primary" data-a="share" hidden>分享</button><button type="button" class="btn primary" data-a="down">${TOUCH ? '保存' : '下载视频'}</button><button type="button" class="btn" data-a="go">继续开车</button></div></div>`;
    outEl.querySelector('video').src = url; outEl.hidden = false;
    if (g(() => navigator.canShare({files:[file]}), false)) outEl.querySelector('[data-a="share"]').hidden = false;
    outEl.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'go') close();
      else if (b.dataset.a === 'share') navigator.share({files:[file], title:'XMUM 校园漫游', text:'#XMUM校园漫游'}).catch(() => {});
      else { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); } };
  }

  /* ---------- hooks ---------- */
  { const u0 = updateNaiwaMode; updateNaiwaMode = function(dt, T){ u0(dt, T); if (!P.on) record(dt); }; }
  { const f0 = gx.frame; gx.frame = function(dt, T){ if (f0) f0.call(this, dt, T); if (P.on){ try { tick(dt); } catch(e){ console.error(e); close(); } } else if (!offEl.hidden && (mode !== 'naiwa' || blocked())) offer(false); }; }
  { const l0 = gx.leave; gx.leave = function(){ close(); clear(); return l0.apply(this, arguments); }; }
  offEl.addEventListener('click', () => { ac(); open(); });
  topEl.addEventListener('click', close);
  endEl.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a; if (a === 'go') close(); else start(a === 'save'); });
  window.addEventListener('keydown', e => {
    if (P.on){
      if (e.code === 'Escape' || e.code === 'KeyB'){ e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) close(); }
      else if (!/^(Tab|Enter|Space)$/.test(e.code)) e.stopImmediatePropagation();
      return;
    }
    if (e.code !== 'KeyB' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || mode !== 'naiwa' || gx.paused || !driving) return;
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
    e.preventDefault(); ac(); open();
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden && P.rec){ P.rec.drop = true; recStop(true); P.rec = null; failed(); } });
  window.XReplay = {open, close, get on(){ return P.on; }, get ready(){ return count >= HZ && !blocked(); }, get event(){ return ev; }, state:P};
})();
