/* XMUM 校园漫游 · 画面打磨（二）：天气。雨丝在 js/16-ambient.js，积水在 js/21-look.js 的地面着色器里，这里是其余的：
     - 水花：镜头周围地上一朵朵溅起来的小水花，位置和高度都在显卡里算（高度查 lookMap，不写死）
     - 雨幕：只有高清，几十米外飘过的一层层雨帘
     - 雨雾：雨越大看得越近，远楼隐进雾里
     - 闪电：看得见的粗闪电，云层朝着闪电的那边先亮，整个校园亮一下
     - 雨停以后一分多钟：天边一层暖霞；太阳够低时，背对太阳能看到彩虹
   「减少动态效果」时：不闪、没有水花和雨幕，只留雾和湿地。对外 window.LOOKRAIN */
'use strict';
const LOOKRAIN = window.LOOKRAIN = (() => {
  const U = LOOK.U, S = {after:0, peak:0};
  /* ---------- splashes: every one is a small upright crown or a flat ring, reborn somewhere else each cycle ---------- */
  const SN = XQ.touch ? 260 : 520, su = {cam:{value:new THREE.Vector3()}, t:{value:0}, k:{value:0}, gy:{value:0}, col:{value:new THREE.Color()}, lookMap:U.lookMap, box:U.lookBox};
  const sg = (() => {
    const g = new THREE.BufferGeometry(), p = new Float32Array(SN * 12), c = new Float32Array(SN * 8), ix = [], rr = mkRng(911);
    for (let i = 0; i < SN; i++){ const a = rr(), b = rr(), s = rr(); for (let j = 0; j < 4; j++){ p.set([a, b, s + (i & 1)], (i * 4 + j) * 3); c.set([j & 1 ? 1 : -1, j >> 1 ? 1 : -1], (i * 4 + j) * 2); } const o = i * 4; ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(c, 2)); g.setIndex(ix); return g;
  })();
  const splash = new THREE.Mesh(sg, new THREE.ShaderMaterial({uniforms:su, transparent:true, depthWrite:false, side:THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-14, polygonOffsetUnits:-60,
    vertexShader:`attribute vec2 crn; uniform vec3 cam; uniform float t, k, gy; uniform sampler2D lookMap; uniform vec4 box; varying vec4 v;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        float kind = floor(position.z), s = fract(position.z), c = t * 2.6 + s * 17.0, n = floor(c), a = fract(c), R = 17.0;
        vec2 q = vec2(h1(position.xy + n * 0.013), h1(position.yx + n * 0.017)) * R * 2.0; q = mod(q - cam.xz + R, R * 2.0) - R;
        vec2 w = cam.xz + q, uv = (w - box.xy) * box.zw; vec4 m = texture2D(lookMap, uv);
        float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0), y = mix(gy, m.a * 64.0, inside), d = length(vec3(q.x, y - cam.y, q.y));
        float show = 1.0 - inside * step(0.72, m.r), sz = 0.6 + 0.8 * h1(position.xy * 3.1);      /* nothing splashes under a roof */
        vec3 P = vec3(w.x, y + 0.03, w.y);
        if (kind < 0.5){ vec3 side = normalize(vec3(q.y, 0.0, -q.x) + 1e-4); P += side * crn.x * 0.11 * sz * (0.5 + a) + vec3(0.0, (crn.y * 0.5 + 0.5) * 0.17 * sz * sin(a * 3.14159), 0.0); }
        else P += vec3(crn.x, 0.0, crn.y) * 0.24 * sz * (0.15 + 0.85 * a);
        v = vec4(crn, kind, k * show * (1.0 - a) * (1.0 - smoothstep(9.0, 17.0, d)));
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
      }`,
    fragmentShader:`uniform vec3 col; varying vec4 v;
      void main(){ float a;
        if (v.z < 0.5){ float x = abs(v.x), y = v.y * 0.5 + 0.5; a = smoothstep(0.34, 0.0, abs(x - 0.25 - y * 0.6)) * (1.0 - y * 0.55) + smoothstep(0.16, 0.0, x) * 0.4 * (1.0 - y); }
        else { float r = length(v.xy); a = smoothstep(0.22, 0.0, abs(r - 0.76)) * 0.75; }
        gl_FragColor = vec4(col, a * v.w); }`}));
  sg.setAttribute('crn', sg.attributes.uv); sg.deleteAttribute('uv');
  splash.frustumCulled = false; splash.visible = false; splash.renderOrder = 5; splash.userData.xp = true; scene.add(splash);

  /* ---------- rain curtains: two open cylinders round the camera with long soft streaks sliding down ---------- */
  const veilTex = (() => {
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), rr = mkRng(77); g.clearRect(0, 0, N, N);
    for (let i = 0; i < 420; i++){ const x = rr() * N, y = rr() * N, h = 24 + rr() * 80, w = .6 + rr() * 1.6, a = .05 + rr() * .2;
      for (const oy of [0, -N]){ const gr = g.createLinearGradient(0, y + oy, 0, y + oy + h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.7, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, y + oy, w, h); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const vu = {map:{value:veilTex}, noise:{value:LOOK.noisePic}, col:{value:new THREE.Color()}, k:{value:0}, t:{value:0}, sl:{value:0}};
  const veil = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), new THREE.ShaderMaterial({uniforms:vu, transparent:true, depthWrite:false, side:THREE.BackSide,
    vertexShader:'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:`uniform sampler2D map, noise; uniform vec3 col; uniform float k, t, sl; varying vec2 v;
      void main(){ vec2 p = vec2(v.x * 14.0 + v.y * sl, v.y * 1.6); float a = texture2D(map, p + vec2(0.0, t * 1.5)).a * 0.9 + texture2D(map, p * 1.7 + vec2(0.37, t * 2.1)).a * 0.7;
        float g = texture2D(noise, vec2(v.x * 5.0 + t * 0.05, v.y * 0.5 + t * 0.10)).r; a = (a * 0.8 + 0.10) * smoothstep(0.30, 0.72, g) * smoothstep(0.0, 0.25, v.y) * (1.0 - smoothstep(0.6, 1.0, v.y));
        gl_FragColor = vec4(col, a * k); }`}));
  veil.scale.set(46, 60, 46); veil.frustumCulled = false; veil.visible = false; veil.renderOrder = 4; veil.userData.xp = true; scene.add(veil);

  /* ---------- after the rain: warm light along the horizon and, with the sun low enough, a rainbow on the other side ---------- */
  Object.assign(skyU, {bow:{value:0}, flashD:{value:new THREE.Vector4(0, 0, 0, 0)}});
  { const m = sky.material;
    m.fragmentShader = m.fragmentShader.replace('uniform float glow,', 'uniform float bow; uniform vec4 flashD; uniform float glow,')
      .replace('gl_FragColor = vec4(c, 1.0);', `if (bow > 0.01){
        float an = degrees(acos(clamp(-dot(d, sunDir), -1.0, 1.0))), x = (an - 40.2) / 2.3;                    /* red outside at 42.5 degrees, violet inside */
        if (x > -0.5 && x < 1.5){ vec3 r = clamp(vec3(1.5 - abs(x * 4.0 - 3.6), 1.5 - abs(x * 4.0 - 2.2), 1.5 - abs(x * 4.0 - 0.9)), 0.0, 1.0); c += r * bow * smoothstep(-0.4, 0.2, x) * smoothstep(1.4, 0.8, x) * smoothstep(-0.02, 0.10, d.y) * 0.34; }
        c += vec3(0.05) * bow * smoothstep(41.0, 20.0, an);
      }
      if (flashD.w > 0.01){ float f = max(dot(normalize(vec3(d.x, d.y * 0.6, d.z)), flashD.xyz), 0.0); f *= f; f *= f; f *= f; c += vec3(0.62, 0.70, 0.95) * flashD.w * (f * f * 0.34 * (0.3 + c.b) + 0.04); }
      gl_FragColor = vec4(c, 1.0);`);
    m.needsUpdate = true; }

  const AH = new THREE.Color('#d9a266'), AF = new THREE.Color('#ffb98a'), AT = new THREE.Color('#8fa8dc'), AS = new THREE.Color('#ffc78e'), _c = new THREE.Color();
  /* on top of XWeather.sky(), every frame */
  { const base = XWeather.sky; XWeather.sky = () => {
    base(); if (!XWeather.outside()) return;
    if (wx.haze > .01){ const h = wx.haze, bg = scene.background; _c.copy(AH).multiplyScalar(Math.min(1.1, .25 + (bg.r + bg.g + bg.b) * .5)); bg.lerp(_c, .5 * h); scene.fog.color.copy(bg); skyU.hor.value.copy(bg); skyU.top.value.lerp(_c, .3 * h); scene.fog.far *= 1 - .12 * h; }
    const r = wx.rain, s = wx.storm, a = S.after, fog = scene.fog;
    if (r > .01){ const w = 1 - .8 * cur.moon, up = 1 + 1.7 * r * Math.max(0, Math.min(1, (camera.position.y - 25) / 130));   /* rain mist lies low: from up in the air you look down through less of it, and the campus stays readable */
      fog.near *= (1 - .7 * r) * up; fog.far *= (1 - .2 * r * w) * (1 - .1 * s * r * w) * up;   /* by night the lit windows should still show through */ hemi.intensity *= 1 + r * (.16 + .68 * s * (1 - .6 * cur.moon) + .45 * cur.moon); starMat.opacity *= 1 - r; stars.visible = starMat.opacity > .01; moonMat.opacity *= 1 - .9 * r; }
    if (a > .01){
      const day = Math.min(1, sun.intensity * 1.2) * (1 - cur.moon) * a, bg = scene.background;
      bg.lerp(_c.copy(AF).lerp(bg, .35), .55 * day); fog.color.copy(bg); skyU.hor.value.copy(bg); skyU.top.value.lerp(AT, .35 * day); skyU.glow.value += .5 * day;
      sun.color.lerp(AS, .5 * day); skyU.sunCol.value.lerp(AS, .5 * day);
    }
    const f = wx.flash; if (f > .002) sun.intensity += f * .45;
  }; }

  function tick(dt, T){
    const out = XWeather.outside(), r = wx.rain, on = out && r > .05 && !REDUCED && mode !== 'orbit';
    /* rainbow and warm light: builds while it rains hard, spent over about 80 s once it stops */
    if (r > .6 && wx.target > .5) S.peak = Math.min(1, S.peak + dt / 12);
    if (wx.target < .5 && S.peak > 0 && r < .5){ S.after = Math.min(S.peak, S.after + dt / 6); if (S.after >= S.peak) S.peak = 0; }
    else if (S.peak === 0 && S.after > 0) S.after = Math.max(0, S.after - dt / 80);
    if (wx.target > .5 && r > .3) S.after = Math.max(0, S.after - dt / 4);
    skyU.bow.value = out ? S.after * Math.min(1, sun.intensity) * (1 - cur.moon) * Math.max(0, Math.min(1, (.72 - cur.d.y) / .2)) * (1 - Math.max(wx.storm, wx.cloud)) : 0;
    splash.visible = on && camera.position.y < 40; rainLines.visible = rainLines.visible && mode !== 'orbit';
    const lit = .5 + .5 * Math.min(1, hemi.intensity * 1.3);
    if (splash.visible){ su.cam.value.copy(camera.position); su.t.value = T % 1000; su.k.value = Math.min(1, r * 1.2) * (.62 + .3 * wx.storm); su.gy.value = typeof groundAt === 'function' ? Math.max(0, groundAt(camera.position.x, camera.position.z)) : 0;
      su.col.value.copy(scene.background).lerp(_c.setRGB(1, 1, 1), .55).multiplyScalar(lit); sg.setDrawRange(0, Math.floor(SN * XQ.pick(.15, .5, 1)) * 6); }
    veil.visible = on && XQ.tier > 1 && camera.position.y < 60;
    if (veil.visible){ veil.position.copy(camera.position); veil.position.y += 12; vu.k.value = r * (.16 + .30 * wx.storm); vu.t.value = T % 1000; vu.sl.value = .25 + .9 * wx.storm; vu.col.value.copy(scene.background).lerp(_c.setRGB(1, 1, 1), .4).multiplyScalar(lit); }
    if (XQ.tier > 0) puddles.visible = false;   /* 标准 / 高清 have puddles in the ground shader instead of these discs */
    if (wx.flash < .01) skyU.flashD.value.w = 0;
    else { const b = XWeather.state.bolt; if (b) skyU.flashD.value.set(b[0], .12, b[1], wx.flash); }
  }
  XQ.onChange(() => rainGeo.setDrawRange(0, Math.floor(RAIN_N * XQ.pick(.27, .6, 1)) * 6));
  return {S, tick, splash, veil};
})();
{ const base = gfxRender; gfxRender = function(dt, T){ LOOKRAIN.tick(dt, T); base(dt, T); }; }
