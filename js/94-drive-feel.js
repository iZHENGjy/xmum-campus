/* XMUM 校园漫游 · 开车手感：换挡声、弹簧镜头、车身点头 / 抬头 / 侧倾、速度线和边缘模糊、奶娃开车时的反应
 *
 * 只动画面和声音，不动物理：车速、加速、抓地、碰撞一个数都没改，所以排行榜和影线跟以前可比。
 *   1. 引擎声（盖掉 js/20-fx.js 的 engineStart / engineUpdate / engineStop）：按车速算挡位和转速，升挡顿一下；松油门声音闷下去；快了有风声。
 *      高尔夫球车、小推车这类没有挡位，还是老声音。
 *   2. 车身（c.body.rotation，物理用的是 c.root）：油门抬头、刹车点头、过弯往外倒。轮子反着补回来，所以轮子贴地、只有车身在动。
 *   3. 镜头：加速时车往前窜、镜头被甩在后面，刹车时贴上来；开氮气视野再张开。每帧先把上一帧加的量减掉，再让原来的镜头算，最后重新加。
 *   4. 速度线（标准、高清）和边缘模糊（只有电脑的标准、高清）：一次全屏绘制，慢下来就不画。借 js/18-gfx.js 的 gfxPost。
 *   5. 奶娃：加速往后仰、急刹往前栽、过弯往外甩、快了脸被风吹扁张着嘴、飞起来举手瞪眼、落地压扁弹一下。
 *      以车顶那圈胶边为支点转，所以不会从车顶穿出来。
 * 「暂停」面板里能关掉（开车特效）；系统开了「减少动态效果」时镜头和速度线默认就是关的。
 * 存档：localStorage「xmum-feel-v1」= {fx}。
 * 对外：window.XFeel = {st 当前状态（回放 js/94-replay.js 往里写）, fx, setFx(on), tap() 引擎声的录音流, reset()} */
'use strict';
(() => {
  if (typeof updateNaiwaMode !== 'function' || typeof engineUpdate !== 'function' || typeof gfxPost === 'undefined') return;
  const KEY = 'xmum-feel-v1', clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let fx = !REDUCED;
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && typeof d.fx === 'boolean') fx = d.fx; } catch(e){}
  /* what the car is doing right now, read by the sound, the lines and 奶娃 */
  const S = {car:null, v:0, vf:0, acc:0, lat:0, thr:0, air:false, vy:0, land:0, nos:0, rate:1, replay:false};
  const GEARLESS = {cart:1, patrol:1, trolley:1, kart:1};
  const nosNow = c => typeof ND !== 'undefined' && c === driving ? clamp(ND.mult * 3, 0, 1) : 0;

  /* ---------- 1. engine sound ---------- */
  let bus = null, tapNode = null;
  function busOf(a){ if (!bus){ bus = a.createGain(); bus.connect(a.destination); } return bus; }
  engineStart = function(kind){
    const a = ac(); if (!a || engine) return;
    const o = a.createOscillator(), o2 = a.createOscillator(), mix = a.createGain(), sh = a.createWaveShaper(), f = a.createBiquadFilter(), g = a.createGain();
    const cv = new Float32Array(257); for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i / 128 - 1) * 1.8); sh.curve = cv;
    o.type = 'sawtooth'; o2.type = 'square'; mix.gain.value = .55; f.type = 'lowpass'; f.frequency.value = 400; f.Q.value = 1.6; g.gain.value = 0;
    o.connect(mix); o2.connect(mix); mix.connect(sh).connect(f).connect(g).connect(busOf(a)); o.start(); o2.start();
    const loop = (type, hz, q) => { const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = a.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.Q.value = q; const gg = a.createGain(); gg.gain.value = 0; s.connect(b).connect(gg).connect(busOf(a)); s.start(); return [s, gg]; };
    const [sk, sg] = loop('bandpass', 1800, 3), [wd, wg] = loop('bandpass', 620, .5);
    engine = {o, o2, f, g, sk, sg, wd, wg, kind, lt:0, still:0, gear:1, cut:0,
      base:({bus:38, cart:90, patrol:85, rr:40, mase:58, p911:66, lambo:72, myvi:62, gwag:44, moto:96})[kind] || 55};
  };
  engineStop = function(){ if (!engine) return; try { engine.o.stop(); engine.o2.stop(); engine.sk.stop(); if (engine.wd) engine.wd.stop(); } catch(e){} engine = null; };
  const TOPS = [.2, .39, .59, .8, 9], TOPS_BUS = [.24, .48, .74, 9];
  engineUpdate = function(speed, slip, on){
    if (!engine || !AC) return;
    const E = engine, t = AC.currentTime, dt = E.lt ? clamp(t - E.lt, 0, .25) : 0; E.lt = t;
    E.still = speed < 1.5 ? E.still + dt : 0;
    const T = driving ? driving.T : CAR_T[E.kind], top = (T && T.maxV || 44) * (1 + (typeof ND !== 'undefined' && driving ? Math.max(0, ND.mult) : 0)), u = speed / top;
    const pedal = driving || S.replay ? S.thr : .6;          /* a passenger can't feel the pedal: call it half */
    let rk;
    if (GEARLESS[E.kind]) rk = clamp(u, 0, 1);
    else {
      const G = E.kind === 'bus' ? TOPS_BUS : TOPS, n = G.length, lim = i => i >= n ? 1 : G[i - 1];
      if (E.gear < n && u > lim(E.gear)){ E.gear++; if (dt && on){ E.cut = .11; S.kick = 1; } }
      else if (E.gear > 1 && u < lim(E.gear - 1) * .86) E.gear--;
      const lo = E.gear > 1 ? lim(E.gear - 1) : 0;
      rk = E.gear === 1 ? clamp(u / lim(1), 0, 1) : .42 + .58 * clamp((u - lo) / (lim(E.gear) - lo), 0, 1);
    }
    E.cut = Math.max(0, E.cut - dt);
    const load = pedal > 0 ? 1 : pedal < 0 ? .35 : .5, slow = .55 + .45 * S.rate;
    const hz = E.base * (1 + 2.15 * rk) * (E.cut > 0 ? .8 : 1) * slow, k = E.cut > 0 ? .02 : .045;
    E.o.frequency.setTargetAtTime(hz, t, k); E.o2.frequency.setTargetAtTime(hz * .5, t, k);
    E.f.frequency.setTargetAtTime((230 + rk * 780 + S.nos * 500) * (.6 + .4 * load), t, .06);
    const rest = clamp((E.still - 2.5) / 3, 0, 1), live = soundOn && on;
    const run = Math.min(1, speed / 5) * (.022 + .034 * rk) * (.45 + .55 * load) * (E.cut > 0 ? .3 : 1);
    E.g.gain.setTargetAtTime(live ? ENG_IDLE + (ENG_REST - ENG_IDLE) * rest + run : 0, t, E.cut > 0 ? .015 : .07);
    E.sg.gain.setTargetAtTime(live && slip > 3 ? Math.min(.16, slip * .012) : 0, t, .05);
    if (E.wg) E.wg.gain.setTargetAtTime(live ? .07 * smooth(18, 70, speed) : 0, t, .15);
  };
  /* the same sound as a stream, for saving a replay as a video */
  function tap(){ const a = ac(); if (!a || !a.createMediaStreamDestination) return null; if (!tapNode){ tapNode = a.createMediaStreamDestination(); busOf(a).connect(tapNode); } return tapNode.stream; }

  /* ---------- 2. the body on its springs ---------- */
  const B = {car:null, p:0, pv:0, r:0, rv:0};
  function poseBody(c, p, r){
    c.body.rotation.x = p; c.body.rotation.z = r;
    const roll = r + (c.T.lean ? 0 : c.root.rotation.z);
    for (const w of c.wheels){ const piv = w.parent; if (piv) w.position.y = c.T.lean ? piv.position.z * p : piv.position.z * p - piv.position.x * roll; }
  }
  function relax(c){ if (!c || !c.body) return; c.body.rotation.x = c.body.rotation.z = 0; for (const w of c.wheels) w.position.y = 0; }
  function sense(c, dt){
    if (c !== S.car){ relax(S.car); S.car = c; S.acc = S.lat = S.land = 0; S.fresh = true; B.p = B.pv = B.r = B.rv = 0; }
    if (!c){ S.v = S.vf = S.nos = S.thr = 0; S.air = false; return; }
    const fx2 = Math.sin(c.h), fz2 = Math.cos(c.h), vf = c.vx * fx2 + c.vz * fz2, dh = Math.atan2(Math.sin(c.h - S.h), Math.cos(c.h - S.h));
    if (dt > 1e-4 && !S.fresh){
      const a = clamp((vf - S.vf) / dt, -60, 40), l = clamp(vf * dh / dt, -60, 60), e = 1 - Math.exp(-dt * 12);
      S.acc += ((c.air ? 0 : a) - S.acc) * e; S.lat += ((c.air ? 0 : l) - S.lat) * e;
    }
    S.fresh = false; S.h = c.h; S.vf = vf; S.v = Math.hypot(c.vx, c.vz); S.nos = nosNow(c);
    if (S.air && !c.air) S.land = clamp((c.airT || 0) * .9, .15, 1);
    S.air = !!c.air; S.vy = c.vy;
    const thr = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y; S.thr = Math.abs(thr) < .1 ? 0 : clamp(thr, -1, 1);
  }
  function bodyTick(c, dt){
    if (!c || c.loopRide || dt <= 0){ if (c && c.loopRide) relax(c); return; }
    const wantP = S.acc >= 0 ? -.05 * Math.tanh(S.acc / 16) : .062 * Math.tanh(-S.acc / 26);
    /* js/40-vehicles.js rolls the root into the corner; take that out and lean outward like a real car on springs */
    const wantR = c.T.lean ? 0 : -c.root.rotation.z + .06 * Math.tanh(S.lat / 32);
    if (S.kick){ B.pv += .35; S.kick = 0; }
    if (S.land && !S.landed){ B.pv += .9 * S.land; S.landed = true; } if (!S.land) S.landed = false;
    for (let left = Math.min(dt, .05); left > 0; left -= .008){
      const h = Math.min(.008, left);
      B.pv += ((wantP - B.p) * 150 - B.pv * 13) * h; B.p += B.pv * h;
      B.rv += ((wantR - B.r) * 130 - B.rv * 14) * h; B.r += B.rv * h;
    }
    B.p = clamp(B.p, -.09, .11); B.r = clamp(B.r, -.16, .16);
    poseBody(c, B.p, B.r);
  }

  /* ---------- 3. the camera on a spring ---------- */
  const C = {off:new THREE.Vector3(), at:new THREE.Vector3(), used:false, back:0, bv:0, fov:0, fovAt:null, t:0};
  function camUndo(){
    if (C.used && camera.position.distanceToSquared(C.at) < 1e-8) camera.position.sub(C.off);
    if (C.fov && C.fovAt != null && Math.abs(camera.fov - C.fovAt) < 1e-6) camera.fov -= C.fov; else C.fov = 0;
    C.used = false; C.fovAt = null;
  }
  function camAdd(c, dt){
    const other = !c || (window.XJumps && XJumps.cam) || c.loopRide;
    if (!fx || other){ C.back = C.bv = 0; C.fov = 0; return; }
    C.t += dt;
    const want = clamp(S.acc * .045, -1.5, 1.3) + S.nos * .8, h = Math.min(dt, .05);
    C.bv += ((want - C.back) * 42 - C.bv * 10) * h; C.back = clamp(C.back + C.bv * h, -2, 2.6);
    const dx = camera.position.x - camLook.x, dz = camera.position.z - camLook.z, d = Math.hypot(dx, dz) || 1, fast = smooth(22, 75, S.v);
    /* js/90-main.js trails further and further behind the faster you go (24 m at 288 km/h, the car a dot): pull most of that back in */
    let b = C.back - .1 * S.v * smooth(12, 45, S.v); if (d + b < 4) b = Math.min(0, 4 - d);
    if (b > 0 && hitsBuilding(camera.position.x + dx / d * (b + .5), camera.position.z + dz / d * (b + .5), .6)) b = 0;
    const j = .028 * fast + S.nos * .03;                       /* a light buzz at speed */
    C.off.set(dx / d * b + Math.sin(C.t * 41) * j, -fast * 1.1 + Math.sin(C.t * 53 + 1) * j, dz / d * b + Math.sin(C.t * 47 + 2) * j);
    const gy = groundAt(camera.position.x + C.off.x, camera.position.z + C.off.z) + .7; if (camera.position.y + C.off.y < gy) C.off.y = gy - camera.position.y;
    camera.position.add(C.off); C.at.copy(camera.position); C.used = true;
    C.fov += (S.nos * 9 - C.fov) * Math.min(1, dt * (S.nos > .3 ? 9 : 3));
    if (C.fov > .02){ camera.fov += C.fov; camera.updateProjectionMatrix(); C.fovAt = camera.fov; } else C.fov = 0;
    camera.rotateZ(-.028 * Math.tanh(S.lat / 40) * smooth(8, 30, S.v));
  }

  /* ---------- everything that needs the physics of this frame ---------- */
  { const u0 = updateNaiwaMode;
    updateNaiwaMode = function(dt, T){ camUndo(); u0(dt, T); sense(driving, dt); bodyTick(driving, dt); camAdd(driving, dt); }; }

  /* ---------- 4. speed lines and edge blur ---------- */
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const LINES = `float lines(vec2 p, float t){
      float a = atan(p.y, p.x) / 6.2831853 + .5, q = a * 96.0, id = floor(q), h = fract(sin(id * 91.7 + floor(t * 15.0) * 37.3) * 4375.85), r = length(p);
      float s = .5 + .4 * fract(h * 77.0);
      return step(.8, h) * smoothstep(.55, .0, abs(fract(q) - .5) * 2.0) * smoothstep(s, s + .4, r);
    }`;
  const uni = () => ({t:{value:null}, k:{value:0}, b:{value:0}, time:{value:0}, asp:{value:1}, c:{value:new THREE.Vector2(.5, .5)}});
  const matBlur = n => new THREE.ShaderMaterial({uniforms:uni(), vertexShader:vs, depthTest:false, depthWrite:false, fragmentShader:`
    uniform sampler2D t; uniform float k, b, time, asp; uniform vec2 c; varying vec2 vUv; ${LINES}
    void main(){
      vec2 d = vUv - c, p = d * vec2(asp, 1.0); float w = smoothstep(.34, 1.05, length(p) * (d.y < 0.0 ? .9 : 1.0)) * b;
      float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); vec3 s = vec3(0.0);
      for (int i = 0; i < ${n}; i++) s += texture2D(t, vUv - d * w * .13 * (float(i) + j) / ${n}.0).rgb;
      gl_FragColor = vec4(s / ${n}.0 + lines(p, time) * k * .55, 1.0);
    }`});
  const mBlur = {mid:matBlur(6), high:matBlur(10)};
  const mLine = new THREE.ShaderMaterial({uniforms:uni(), vertexShader:vs, depthTest:false, depthWrite:false, transparent:true, blending:THREE.AdditiveBlending,
    fragmentShader:`uniform float k, time, asp; uniform vec2 c; varying vec2 vUv; ${LINES} void main(){ gl_FragColor = vec4(vec3(lines((vUv - c) * vec2(asp, 1.0), time) * k * .5), 1.0); }`});
  const _v = new THREE.Vector3(), L = {k:0};
  { const g0 = gfxRender;
    gfxRender = function(dt, T){
      g0(dt, T);
      const c = driving, on = fx && c && mode === 'naiwa' && !gx.paused && !S.replay && XQ.level !== 'low' && !(window.XJumps && XJumps.cam) && !(typeof indoorNow === 'function' && indoorNow());
      const want = on ? smooth(15, 52, S.v) + S.nos * .5 : 0; L.k += (want - L.k) * Math.min(1, dt * 5);
      if (!on || L.k < .03) return;
      const blur = !XQ.touch, m = blur ? mBlur[XQ.level] || mBlur.mid : mLine, u = m.uniforms;
      _v.set(c.x, c.y + c.T.H * .7, c.z).project(camera);
      u.k.value = L.k; u.time.value = T; u.asp.value = camera.aspect; u.c.value.set(clamp(_v.x * .5 + .5, .3, .7), clamp(_v.y * .5 + .56, .35, .7));
      if (blur){
        const P = gfxPost; renderer.getDrawingBufferSize(P.size); if (P.size.x !== P.w || P.size.y !== P.h) P.resize(P.size.x, P.size.y);
        renderer.copyFramebufferToTexture(P.zero, P.copy); u.t.value = P.copy; u.b.value = L.k;
      }
      const a0 = renderer.autoClear; renderer.autoClear = false; gfxPost.pass(m, null); renderer.autoClear = a0;
    }; }

  /* ---------- 5. 奶娃 at the wheel ---------- */
  const N = {on:false, s0:new THREE.Vector3(), p:0, pv:0, r:0, rv:0, q:0, qv:0, air:0, wind:0}, _e = new THREE.Euler(), _p = new THREE.Vector3();
  { const a0 = animNaiwa;
    animNaiwa = function(dt, T){
      const b = NW.body;
      if (N.on){ if (N.body === b){ b.scale.copy(N.s0); b.position.x = b.position.z = 0; } for (const e of N.eyes) e.scale.set(1, 1, 1); N.on = false; }
      a0(dt, T);
      const c = driving;
      if (!c || nw.state !== 'sit' || mode !== 'naiwa' || (gx.paused && !S.replay && !(window.XPhoto && XPhoto.on)) || c.loopRide){ N.p = N.pv = N.r = N.rv = N.q = N.qv = N.air = N.wind = 0; S.land = 0; return; }
      const d = gx.paused && !S.replay ? 0 : Math.min(dt, .05) * S.rate;      /* photo mode holds the pose */
      const wantP = (S.acc >= 0 ? -.24 * Math.tanh(S.acc / 14) : .36 * Math.tanh(-S.acc / 28)) - .06 * N.wind, wantR = .3 * Math.tanh(S.lat / 34);
      if (S.land){ N.qv -= 3.2 * S.land; N.pv += 2.2 * S.land; S.land = 0; }
      for (let left = d; left > 0; left -= .008){
        const h = Math.min(.008, left);
        N.pv += ((wantP - N.p) * 95 - N.pv * 8.5) * h; N.p += N.pv * h; N.rv += ((wantR - N.r) * 95 - N.rv * 8.5) * h; N.r += N.rv * h;
        N.qv += (-N.q * 260 - N.qv * 11) * h; N.q += N.qv * h;
      }
      N.p = clamp(N.p, -.34, .46); N.r = clamp(N.r, -.4, .4); N.q = clamp(N.q, -.24, .2);
      N.air += ((S.air ? 1 : 0) - N.air) * Math.min(1, d * (S.air ? 7 : 9)); N.wind += (smooth(16, 38, S.v) - N.wind) * Math.min(1, d * 4);
      N.on = true; N.body = b; N.eyes = NW.eyes; N.s0.copy(b.scale);
      const flap = Math.sin(T * 43) * N.wind;
      /* lean about the rubber ring in the roof, so the body never cuts through the roof */
      _e.set(b.rotation.x + N.p + flap * .008, 0, b.rotation.z + N.r); b.rotation.copy(_e);
      const hr = NW_SIT_DROP + (c.T.bike ? 0 : clamp((c.T.H - c.T.seat[1]) / NAI_S, 0, 1.2));
      _p.set(0, hr, 0).applyEuler(_e); b.position.x = -_p.x; b.position.z = -_p.z; b.position.y += hr - _p.y;
      const s = N.s0; b.scale.set(s.x * (1 - N.q * .35 + .03 * N.wind + flap * .008), s.y * (1 + N.q), s.z * (1 - N.q * .35 - .08 * N.wind));
      /* the face: squinting into the wind with the mouth blown open; wide eyes in the air */
      const o = Math.max(N.air * .13, N.wind * (.052 + .02 * Math.sin(T * 31))); NW.mouth.scale.y = Math.max(NW.mouth.scale.y, o);
      for (const e of NW.eyes){ const k = 1 + .28 * N.air; e.scale.set(k, e.scale.y * (1 - .5 * N.wind * (1 - N.air)) * k, k); }
      if (N.air > .02){
        const [aL, aR] = NW.arms, [eL, eR] = NW.elbows || [], k = N.air, wv = Math.sin(T * 19) * .16, m = (a, z) => a + (z - a) * k;
        aL.rotation.set(m(aL.rotation.x, -.1), 0, m(aL.rotation.z, 2.75 + wv)); aR.rotation.set(m(aR.rotation.x, -.1), 0, m(aR.rotation.z, -2.75 + wv));
        if (eL){ eL.rotation.x = m(eL.rotation.x, -.25); eR.rotation.x = m(eR.rotation.x, -.25); eL.rotation.z = m(eL.rotation.z, 0); eR.rotation.z = m(eR.rotation.z, 0); }
      }
    }; }

  /* ---------- the switch, in the pause panel ---------- */
  function setFx(on){ fx = !!on; try { localStorage.setItem(KEY, JSON.stringify({fx})); } catch(e){} }
  if (typeof gxRenderPause === 'function'){
    const r0 = gxRenderPause;
    gxRenderPause = function(){
      r0.apply(this, arguments);
      const b = $('#gxpBody'); if (!b) return;
      const d = document.createElement('div'); d.className = 'gxp-sj'; d.id = 'gxpFeel'; d.innerHTML = '<span>开车特效（镜头晃动、速度线）</span>';
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn'; const put = () => { btn.textContent = fx ? '开' : '关'; btn.setAttribute('aria-pressed', String(fx)); }; put();
      btn.addEventListener('click', () => { setFx(!fx); put(); }); d.appendChild(btn);
      const h = b.querySelector('h3'); h ? b.insertBefore(d, h) : b.appendChild(d);
    };
  }
  window.XFeel = {st:S, get fx(){ return fx; }, setFx, tap, poseBody, relax, reset(){ relax(S.car); S.car = null; }};
})();
