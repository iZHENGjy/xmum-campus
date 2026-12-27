/* XMUM 校园漫游 · 画面打磨（三）：材质。墙面雨痕、旧瓦、玻璃映天写在 js/21-look.js 的公共着色器片段里（按材质上的 LOOK_WALL / LOOK_ROOF / LOOK_GLASS 开关），这里是另外两样：
     - 环湖红砖路：人字砖纹，一块块深浅不一（标准 / 高清，和其它路面用同一套贴图办法）
     - 湖面：两层流动的小波纹，近处看见水色，远处映出天空、云和岸边楼、树的影子，靠岸变浅变清
   贴图都是开局画出来的。 */
'use strict';
(() => {
  const U = LOOK.U;
  /* ---------- herringbone brick: 8 x 8 half-bricks to a tile, 1.6 m ---------- */
  const brick = (() => {
    const N = 256, n = 8, s = N / n, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), rr = mkRng(3131);
    g.fillStyle = 'rgb(86,82,80)'; g.fillRect(0, 0, N, N);
    const one = (x, y, w, h) => { const v = 110 + rr() * 34, warm = rr(), r = v * (1 + .07 * warm), b = v * (1.02 - .10 * warm), j = 1.7, a = [rr(), rr(), rr(), rr(), rr(), rr()];
      for (const ox of [0, -N]) for (const oy of [0, -N]){ const X = x + ox + j, Y = y + oy + j, Wd = w - 2 * j, Hd = h - 2 * j; if (X > N || Y > N || X + Wd < 0 || Y + Hd < 0) continue;
        g.fillStyle = `rgb(${r | 0},${v | 0},${b | 0})`; g.fillRect(X, Y, Wd, Hd);
        g.fillStyle = 'rgba(255,240,225,.16)'; g.fillRect(X, Y, Wd, 1.6); g.fillRect(X, Y, 1.6, Hd); g.fillStyle = 'rgba(30,20,20,.20)'; g.fillRect(X, Y + Hd - 1.8, Wd, 1.8); g.fillRect(X + Wd - 1.8, Y, 1.8, Hd);
        for (let k = 0; k < 3; k++){ g.fillStyle = k & 1 ? 'rgba(255,245,235,.10)' : 'rgba(40,24,20,.14)'; g.fillRect(X + a[k] * (Wd - 9), Y + a[k + 3] * (Hd - 6), 9, 6); } } };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++){ const k = ((i - j) % 4 + 4) % 4; if (k === 0) one(i * s, j * s, s * 2, s); else if (k === 3) one(i * s, j * s, s, s * 2); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t;
  })();
  gfxDetail(ringRoadMat, brick, 1 / 1.6, 1 / 23, 1.02); for (const m of [pathMat, brickRoad, GR.bayMat, GR.walkMat]) gfxDetail(m, brick, 1 / 1.6, 1 / 23, 1.02);
  for (const m of [ringRoadMat, pathMat, brickRoad, GR.bayMat, GR.walkMat]) if (m) gfxDefine(m, 'XQ_DETAIL', XQ.cfg.detail);

  /* ---------- the lake ---------- */
  /* which way little waves lean: the slope of a tiling noise, so far away (small mips) it goes flat by itself */
  const wave = (() => {
    const N = 128, h = new Float32Array(N * N), rr = mkRng(5151);
    for (const [f, amp] of [[6, .5], [12, .34], [24, .2], [48, .08]]){ const G = Float32Array.from({length:f * f}, () => rr()), s = t => t * t * (3 - 2 * t);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0, p = s(u - i), q = s(v - j), at = (m, n) => G[(n % f) * f + m % f];
        h[y * N + x] += amp * ((at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q); } }
    const d = new Uint8Array(N * N * 4), H = (x, y) => h[((y + N) % N) * N + (x + N) % N], cl = v => Math.max(0, Math.min(255, Math.round(127.5 + v * 900)));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const o = (y * N + x) * 4; d[o] = cl(H(x + 1, y) - H(x - 1, y)); d[o + 1] = cl(H(x, y + 1) - H(x, y - 1)); d[o + 2] = h[y * N + x] * 255; d[o + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, ANISO); t.needsUpdate = true; return t;
  })();
  waterMat.defines = waterMat.defines || {}; XQ.onChange(() => { const n = XQ.tier > 1 ? 2 : 1; if (waterMat.defines.LOOK_WATER !== n){ waterMat.defines.LOOK_WATER = n; waterMat.needsUpdate = true; } }); waterMat.defines.LOOK_GROUND = 1;
  waterMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = gfxU.time; sh.uniforms.uWave = {value:wave};
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; uniform float uTime; uniform sampler2D uWave;')
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n#ifdef LOOK_MAP\nuniform sampler2D lookCloud; uniform vec4 lookCld;\n#endif')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef XQ_WATER
          vec2 lwg = vec2(0.0); float lwDist = length(vViewPosition);
          #ifdef LOOK_MAP
            lwg = (texture2D(uWave, vWPos.xz * 0.055 + uTime * vec2(0.010, 0.006)).rg + texture2D(uWave, vWPos.zx * 0.13 - uTime * vec2(0.012, 0.017)).gr * 0.8 + texture2D(uWave, vWPos.xz * 0.37 + uTime * vec2(-0.03, 0.022)).rg * 0.5 - 1.15) * (1.0 + 1.1 * lookTime.y);
            lwg += lookRings(vWPos.xz, lwDist) * 1.6;
          #endif
          normal = normalize((viewMatrix * vec4(normalize(vec3(-lwg.x * 0.22, 1.0, -lwg.y * 0.22)), 0.0)).xyz);
        #endif`)
      .replace('#include <tonemapping_fragment>', `
        #ifdef LOOK_MAP
        {
          vec3 V = normalize(vWPos - cameraPosition); float shore = texture2D(lookHgt, (vWPos.xz - lookBox.xy) * lookBox.zw).b; shore = shore < 0.1 ? 1.0 : shore;   /* pools are not on the picture: treat them as deep */
          float deep = smoothstep(0.52, 0.93, shore);
          gl_FragColor.rgb *= mix(vec3(1.32, 1.24, 1.02), vec3(0.62, 0.78, 0.80), deep);
          #ifdef XQ_WATER
            vec3 m = normalize(vec3(-lwg.x * 0.085, 1.0, -lwg.y * 0.085)), R = reflect(V, m); R.y = abs(R.y);
            vec3 c = lookMirror(vWPos, R);
            if (lookCld.w > 0.01){ vec4 t = texture2D(lookCloud, vec2(atan(R.z, R.x) * 0.15915494 + lookTime.w, asin(clamp(R.y, 0.0, 1.0)) * CLOUD_V)); float sk = smoothstep(0.10, 0.0, distance(c, mix(lookHor.rgb, lookTop.rgb, 1.0 - pow(1.0 - R.y, 2.5)))); c = mix(c, lookCld.rgb, t.a * lookCld.w * 0.75 * sk); }
            float f = 1.0 - max(-dot(V, m), 0.0); f = 0.10 + 0.76 * f * f * f;
            gl_FragColor.rgb = mix(gl_FragColor.rgb, c, f * (0.55 + 0.45 * deep));
            float lap = smoothstep(0.600, 0.545, shore + (texture2D(uWave, vWPos.xz * 0.11 + uTime * 0.01).b - 0.5) * 0.10 + sin(uTime * 0.7 + vWPos.x * 0.2) * 0.008);   /* a pale line where it laps the bank */
            gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.86, 0.90, 0.86) * lookLit.rgb, lap * 0.34);
          #else
            float f = 1.0 - abs(V.y); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(lookHor.rgb, lookTop.rgb, 0.4), 0.10 + 0.60 * f * f * f);
          #endif
        }
        #endif
        #include <tonemapping_fragment>`.replace('CLOUD_V', LOOK.cloudV.toFixed(5)));
  };
  waterMat.needsUpdate = true;
})();
