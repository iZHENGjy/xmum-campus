/* XMUM 校园漫游 · 画面打磨（四）：植物。必须在 js/98-perf.js 之前加载。
   树冠、灌木、花球原来是一块块切面分明的多面体。这里不增不减、不挪位置、不动碰撞，只改模型本身的样子：
     - 叶团：法线改成圆的，顶上亮而暖、底下和缝里暗而凉（所有档位，不多一个三角形）
     - 标准 / 高清：着色器里再铺一层叶片，逆光时透出黄绿；轮廓啃成毛边只在高清（很费显卡）（js/21-look.js 的 LOOK_LEAF）
     - 棕榈叶：每片大叶改成一根根小叶，三角形数和原来一样
     - 花坛：一颗颗小球改成一簇叶子上开几朵花，三角形数和原来一样
     - A3 前的矮绿篱：从装饰大网格里拆出来，换上叶片材质
   别的文件以后加的植物，只要用同样的二十面体叶团，会自动处理。对外 window.LOOKPLANTS */
'use strict';
const LOOKPLANTS = window.LOOKPLANTS = (() => {
  const done = new WeakSet(), st = {blocks:0, flowers:0, sets:0, ms:0};
  /* ---------- the leafy picture: rg which way a leaf tilts, b how light it is, a how high it lies ---------- */
  LOOK.U.lookLeaf.value = LOOK.share((() => {
    const N = 256, d = new Uint8Array(N * N * 4), rr = mkRng(7717), n = 900;
    for (let i = 0; i < N * N; i++){ d[i * 4] = d[i * 4 + 1] = 128; d[i * 4 + 2] = 40; d[i * 4 + 3] = 0; }
    for (let k = 0; k < n; k++){
      const h = k / n, x = rr() * N, y = rr() * N, a = rr() * 6.283, L = 9 + rr() * 8, W = L * (.36 + rr() * .14), ca = Math.cos(a), sa = Math.sin(a), tx = (rr() - .5) * 1.5, ty = (rr() - .5) * 1.5, b = .28 + .52 * h + (rr() - .5) * .28, R = Math.ceil(L);
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++){
        const u = (i * ca + j * sa) / L, v = (-i * sa + j * ca) / W; if (Math.abs(u) > 1 || Math.abs(v) > 1 - u * u) continue;   /* pointed at both ends */
        const o = ((((y + j) | 0) + N) % N * N + (((x + i) | 0) + N) % N) * 4, f = v * .5, m = b * (Math.abs(v) < .12 ? 1.12 : 1) * (1 - .22 * Math.abs(v));
        d[o] = 127 + 120 * Math.max(-1, Math.min(1, tx - sa * f)); d[o + 1] = 127 + 120 * Math.max(-1, Math.min(1, ty + ca * f)); d[o + 2] = 255 * Math.max(0, Math.min(1, m)); d[o + 3] = 255 * Math.min(1, .25 + .75 * h);
      }
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })());

  /* ---------- find the round lumps: 60 (or 240, 540) vertices in a row that sit on only 12 (or 42, 92) points spread evenly over an ellipsoid ---------- */
  const ux = new Float32Array(92), uy = new Float32Array(92), uz = new Float32Array(92);
  function lumpAt(a, i, n, most){
    /* the first two triangles of such a ball share one fixed corner: this throws out nearly everything else at once */
    const e = i * 3 + (n > 60 ? 0 : 6); if (Math.abs(a[e] - a[e + 9]) > 1e-4 || Math.abs(a[e + 1] - a[e + 10]) > 1e-4 || Math.abs(a[e + 2] - a[e + 11]) > 1e-4) return null;
    let m = 0;
    for (let k = i; k < i + n; k++){ const x = a[k * 3], y = a[k * 3 + 1], z = a[k * 3 + 2]; let j = 0; while (j < m && (Math.abs(ux[j] - x) > 1e-3 || Math.abs(uy[j] - y) > 1e-3 || Math.abs(uz[j] - z) > 1e-3)) j++; if (j === m){ if (m === most) return null; ux[m] = x; uy[m] = y; uz[m] = z; m++; } }
    if (m !== most) return null;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let j = 0; j < m; j++){ x0 = Math.min(x0, ux[j]); x1 = Math.max(x1, ux[j]); y0 = Math.min(y0, uy[j]); y1 = Math.max(y1, uy[j]); z0 = Math.min(z0, uz[j]); z1 = Math.max(z1, uz[j]); }
    const b = {i, n, c:[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h:[(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]}; if (Math.min(...b.h) < .02) return null;
    for (let j = 0; j < m; j++){ const q = Math.hypot((ux[j] - b.c[0]) / b.h[0], (uy[j] - b.c[1]) / b.h[1], (uz[j] - b.c[2]) / b.h[2]); if (q < (n > 60 ? .66 : .78) || q > 1.36) return null; }
    return b;
  }
  function lumps(g, test){
    const p = g.attributes.position, a = p.array, out = []; if (g.index || p.isInterleavedBufferAttribute || p.itemSize !== 3) return out;
    for (let i = 0; i + 60 <= p.count;){ let b = null; if (!test || test(i)) b = lumpAt(a, i, 60, 12) || (i + 240 <= p.count && lumpAt(a, i, 240, 42)) || (i + 540 <= p.count && lumpAt(a, i, 540, 92)); if (b){ out.push(b); i += b.n; } else i += 3; }
    return out;
  }
  /* round normals and soft shading for a heap of lumps. alone: the heap is one plant, so it also gets a shape of its own; else every lump stands by itself */
  function soften(g, L, alone){
    const p = g.attributes.position.array, cnt = g.attributes.position.count, N = new Float32Array(g.attributes.normal ? g.attributes.normal.array : cnt * 3), col = g.attributes.color, K = new Float32Array(col ? col.array : new Float32Array(cnt * 3).fill(1));
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const b of L) for (let k = 0; k < 3; k++){ lo[k] = Math.min(lo[k], b.c[k] - b.h[k]); hi[k] = Math.max(hi[k], b.c[k] + b.h[k]); }
    const C = lo.map((v, k) => (v + hi[k]) / 2), H = lo.map((v, k) => (hi[k] - v) / 2);
    for (const b of L){
      let r = 0, gg = 0, bb = 0; for (let k = b.i; k < b.i + b.n; k++){ r += K[k * 3]; gg += K[k * 3 + 1]; bb += K[k * 3 + 2]; } r /= b.n; gg /= b.n; bb /= b.n;
      const grey = Math.max(r, gg, bb) - Math.min(r, gg, bb) < .02; if (grey) r = gg = bb = .96;
      for (let k = b.i * 3; k < (b.i + b.n) * 3; k += 3){
        const v = [p[k], p[k + 1], p[k + 2]], u = v.map((x, j) => (x - b.c[j]) / (b.h[j] * b.h[j])), l = Math.hypot(...u) || 1, w = v.map((x, j) => (x - C[j]) / (H[j] * H[j])), m = Math.hypot(...w) || 1, f = alone ? .4 : 0;
        let x = u[0] / l * (1 - f) + w[0] / m * f, y = u[1] / l * (1 - f) + w[1] / m * f + .10, z = u[2] / l * (1 - f) + w[2] / m * f; const q = Math.hypot(x, y, z) || 1; N[k] = x / q; N[k + 1] = y / q; N[k + 2] = z / q;
        const t1 = (v[1] - b.c[1]) / b.h[1] * .5 + .5, t = alone ? .45 * t1 + .55 * (v[1] - lo[1]) / (hi[1] - lo[1]) : t1; let ao = 1;
        if (alone) for (const o of L) if (o !== b){ const d = Math.hypot((v[0] - o.c[0]) / o.h[0], (v[1] - o.c[1]) / o.h[1], (v[2] - o.c[2]) / o.h[2]); ao = Math.min(ao, .62 + .38 * Math.max(0, Math.min(1, (d - .8) / .5))); }
        const s = t * t * (3 - 2 * t), v1 = (.66 + .42 * s) * ao; K[k] = r * v1 * (.90 + .16 * s); K[k + 1] = gg * v1; K[k + 2] = bb * v1 * (1.10 - .24 * s);
      }
      st.blocks++;
    }
    const put = (k, v) => { const a = g.attributes[k]; if (a && a.array.length === v.length && a.array instanceof Float32Array){ a.array.set(v); a.needsUpdate = true; } else g.attributes[k] = new THREE.BufferAttribute(v, 3); }; put('normal', N); put('color', K);
  }
  /* a ball in a flower bed (20 triangles) becomes a tuft: green ones 20 blades of leaf, coloured ones 5 leaves with 3 five-petalled flowers over them */
  const LEAFC = [new THREE.Color('#4c8a3a'), new THREE.Color('#3c7433')], rf = mkRng(4099);
  function tuft(p, N, K, b, cnt){
    const [cx, cy, cz] = b.c, r = b.h[0], y0 = cy - b.h[1] - .06, base = [K[b.i * 3], K[b.i * 3 + 1], K[b.i * 3 + 2]], green = base[1] > base[0] && base[1] > base[2]; let o = b.i * 3;
    const tri = (A, B, C, n, ca, cb, cc) => { const ax = B[0] - A[0], ay = B[1] - A[1], az = B[2] - A[2], bx = C[0] - A[0], by = C[1] - A[1], bz = C[2] - A[2], ny = az * bx - ax * bz; if (ny < 0){ [B, C] = [C, B]; [cb, cc] = [cc, cb]; }
      for (const [v, c] of [[A, ca], [B, cb], [C, cc]]){ p[o] = v[0]; p[o + 1] = v[1]; p[o + 2] = v[2]; N[o] = n[0]; N[o + 1] = n[1]; N[o + 2] = n[2]; K[o] = c[0]; K[o + 1] = c[1]; K[o + 2] = c[2]; o += 3; } };
    const nn = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
    const blade = (a, R, up, w) => { const c = Math.cos(a), s = Math.sin(a), G = LEAFC[rf() * 2 | 0], k = .85 + rf() * .35, dk = [G.r * .55, G.g * .55, G.b * .55], lt = [G.r * k * 1.15, G.g * k * 1.1, G.b * k * .9]; tri([cx + c * .03 - s * w, y0 + .02, cz + s * .03 + c * w], [cx + c * .03 + s * w, y0 + .02, cz + s * .03 - c * w], [cx + c * R, y0 + up, cz + s * R], nn(c * .5, 1, s * .5), dk, dk, lt); };
    if (green){ for (let k = 0; k < cnt; k++) blade(k * 2.4 + rf() * .5, r * (1.1 + 1.0 * (k % 3) / 2 + rf() * .3), .36 - .11 * (k % 3) + rf() * .08, .10 + rf() * .04); }
    else {
      for (let k = 0; k < 5; k++) blade(k * 1.2566 + rf(), r * 2.3, .12 + rf() * .08, .20);
      const a0 = rf() * 6.28, mid = base[0] > .9 && base[1] > .9 ? [.98, .80, .25] : [Math.min(1, base[0] * .6 + .4), Math.min(1, base[1] * .6 + .32), base[2] * .5 + .1];
      for (let f = 0; f < 3; f++){ const a = a0 + f * 2.094, d = r * .88, fx = cx + Math.cos(a) * d, fz = cz + Math.sin(a) * d, fy = y0 + .26 + rf() * .10, R = r * (.78 + rf() * .22), k = .86 + rf() * .2, pc = base.map(v => Math.min(1, v * k)), pd = pc.map(v => v * .86), t = rf() * 6;
        for (let q = 0; q < 5; q++){ const e = t + q * 1.2566, w = .52; tri([fx, fy, fz], [fx + Math.cos(e - w) * R, fy + .035, fz + Math.sin(e - w) * R], [fx + Math.cos(e + w) * R, fy + .035, fz + Math.sin(e + w) * R], nn(Math.cos(e) * .3 + Math.cos(a) * .25, 1, Math.sin(e) * .3 + Math.sin(a) * .25), mid, pc, pd); } }
    }
    st.flowers++;
  }

  /* the balls of the beds, and low leaves between neighbours (half-way between two balls is always inside the bed) so less bare soil shows */
  function beds(g, f){
    if (!f.length) return; const A = g.attributes, extra = [], n0 = A.position.count;
    f.forEach((b, i) => { const near = f.map((o, j) => [Math.hypot(o.c[0] - b.c[0], o.c[2] - b.c[2]), j]).filter(e => e[1] !== i && e[0] < 1.7).sort((p, q) => p[0] - q[0]); for (const e of [near[1], near[4]]) if (e){ const o = f[e[1]]; extra.push({i:0, n:36, c:[(b.c[0] + o.c[0]) / 2, b.c[1], (b.c[2] + o.c[2]) / 2], h:[.2, .15, .2]}); } });
    const grow = {}; for (const k of ['position', 'normal', 'color']){ grow[k] = new Float32Array((n0 + extra.length * 36) * 3); grow[k].set(A[k].array); }
    for (const b of f) tuft(grow.position, grow.normal, grow.color, b, 20);
    extra.forEach((b, i) => { b.i = n0 + i * 36; grow.color.set([0, 1, 0], b.i * 3); tuft(grow.position, grow.normal, grow.color, b, 12); });
    for (const k in grow) A[k] = new THREE.BufferAttribute(grow[k], 3);
  }

  /* ---------- palm crown: the same 12 fronds (same private random numbers), each one 12 pairs of narrow drooping leaflets instead of a plain blade ---------- */
  function feather(){
    const g = crownGeo, P = g.attributes.position.array, N = g.attributes.normal.array, K = g.attributes.color.array, rr = mkRng(7331), ox = .018 * 64, A = new THREE.Color('#2b6430'), B = new THREE.Color('#79ac48'), O = new THREE.Color('#a3a24a'), c0 = new THREE.Color(), c1 = new THREE.Color(); let o = 0;
    const frond = (a, L, rise, droop, wid, age) => {
      const ca = Math.cos(a), sa = Math.sin(a), at = s => [L * s, rise * s - droop * s * s];
      for (let i = 0; i < 12; i++) for (const sd of [-1, 1]){
        const s = (i + .2) / 12.4, s1 = Math.min(1, s + 1.55 / 12.4), [r0, y0] = at(s), [r1, y1] = at(s1), len = (wid * 1.5) * Math.pow(Math.sin(Math.PI * Math.min(1, .14 + s * .82)), .7) + .1, fw = .30 + .75 * s, rt = r0 + fw * len + .12, yt = (y0 + y1) / 2 - .30 * len - .05 + (i % 2) * .05, sw = sd * len;
        let V = [[ca * r0, y0, sa * r0], [ca * r1, y1, sa * r1], [ca * rt - sa * sw, yt, sa * rt + ca * sw]]; const n = [-sa * sd * .45 + ca * .15, 1, ca * sd * .45 + sa * .15], l = Math.hypot(...n);
        const ax = V[1][0] - V[0][0], az = V[1][2] - V[0][2], bx = V[2][0] - V[0][0], bz = V[2][2] - V[0][2], flip = az * bx - ax * bz < 0; c0.copy(A).lerp(B, .15 + .35 * s).lerp(O, age * .5); c1.copy(A).lerp(B, .55 + .45 * s).lerp(O, age); const T = [c0, c0, c1]; if (flip) V = [V[0], V[2], V[1]], T.splice(1, 2, c1, c0);
        V.forEach((v, k) => { P[o] = v[0] + ox; P[o + 1] = v[1] + 8.2; P[o + 2] = v[2]; N[o] = n[0] / l; N[o + 1] = n[1] / l; N[o + 2] = n[2] / l; K[o] = T[k].r; K[o + 1] = T[k].g; K[o + 2] = T[k].b; o += 3; });
      }
    };
    for (let k = 0; k < 8; k++) frond(k / 8 * Math.PI * 2 + rr() * .3, 4.2 + rr() * 1.1, 1.0, 2.4 + rr() * .5, .9, .15 + rr() * .35);
    for (let k = 0; k < 4; k++) frond(k / 4 * Math.PI * 2 + .35 + rr() * .3, 3.2 + rr() * .6, 2.0, 1.6, .7, 0);
    for (const k of ['position', 'normal', 'color']) g.attributes[k].needsUpdate = true;
  }

  const setDef = (m, o) => { m.defines = m.defines || {}; Object.assign(m.defines, o); m.needsUpdate = true; };
  const leafMat = (m, kind, size, sway) => { if (done.has(m)) return; done.add(m); m.flatShading = false; const d = {LOOK_LEAF:kind, LOOK_LEAF_S:(1 / size).toFixed(4)}; if (sway && gfxWindMats.indexOf(m) < 0 && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) d.LOOK_SWAY = sway; setDef(m, d); if (kind < 3) XQ.onChange(() => { const on = XQ.tier > 1; if (on === ('LOOK_RAG' in m.defines)) return; if (on) m.defines.LOOK_RAG = 1; else delete m.defines.LOOK_RAG; m.needsUpdate = true; }); };
  function geoPlant(g){   /* returns the share of the model that is foliage */
    if (!g || !g.attributes.normal) return 0; if (done.has(g.attributes)) return g.attributes._leaf || 0; done.add(g.attributes);
    const L = lumps(g).filter(b => Math.min(...b.h) > .3), s = L.reduce((n, b) => n + b.n, 0) / g.attributes.position.count; if (L.length) soften(g, L, true); Object.defineProperty(g.attributes, '_leaf', {value:s, enumerable:false}); return s;
  }
  let nSets = 0;
  function sets(){
    for (; nSets < lodSets.length; nSets++){
      const s = lodSets[nSets], im = s.chunks[0] && s.chunks[0].im; if (!im) continue; const m = im.material;
      if (im.geometry.attributes === crownGeo.attributes){ if (gfxWindMats.indexOf(m) < 0 && !done.has(m)){ done.add(m); setDef(m, {LOOK_SWAY:2}); } continue; }
      if (!m.isMeshStandardMaterial || !m.vertexColors || !m.flatShading) continue;
      const near = geoPlant(im.geometry), big = im.geometry.boundingBox || (im.geometry.computeBoundingBox(), im.geometry.boundingBox); if (s.far) geoPlant(s.far);
      const tall = big.max.y > 3.5; if (near > .95) leafMat(m, 1, tall ? 2.7 : 1.35, tall ? 2 : 1); else if (near > .3) leafMat(m, 2, tall ? 2.0 : 1.35, tall ? 2 : 1); else if (m.color.g > m.color.r * 1.2) leafMat(m, 3, 1.5);
      if (s.all.material !== m && s.all.material.flatShading) leafMat(s.all.material, 1, 3.2, 0); st.sets++;
    }
  }
  /* lumps baked into bigger models: planters, hedges, flower beds, the far hill trees */
  const HEDGE = ['#3e7a35', '#43803a'].map(c => new THREE.Color(c));
  function sweep(){
    const t0 = performance.now(), jobs = [];
    scene.traverse(o => { const g = o.geometry, m = o.material; if (!o.isMesh || !g || !m || Array.isArray(m) || !m.isMeshStandardMaterial || !m.vertexColors || m.map || g.index || !g.attributes.color || !g.attributes.normal || g.morphAttributes.position || done.has(g.attributes) || (o.userData && (o.userData.xp || o.userData.xpKid))) return; jobs.push(o); });
    for (const o of jobs){
      const g = o.geometry, m = o.material, K = g.attributes.color.array, bed = m === decoMat; if (done.has(g.attributes)) continue; done.add(g.attributes);
      const same = i => { const a = i * 3, b = (i + 59) * 3; return (bed || Math.max(K[a], K[a + 1], K[a + 2]) - Math.min(K[a], K[a + 1], K[a + 2]) > .1) && Math.abs(K[a] - K[b]) + Math.abs(K[a + 1] - K[b + 1]) + Math.abs(K[a + 2] - K[b + 2]) < .001; };
      if (m.flatShading && !o.isInstancedMesh){ const L = lumps(g, same), sh = L.reduce((s, b) => s + b.n, 0) / g.attributes.position.count; if (sh > .3 && Math.min(...L[0].h) > .22){ soften(g, L, false); leafMat(m, sh > .95 ? 1 : 2, 1.35, 0); } continue; }
      if (o.isInstancedMesh){ if (!m.flatShading) continue; const L = lumps(g).filter(b => Math.min(...b.h) > .3); if (!L.length) continue; soften(g, L, true); leafMat(m, 2, 3.2, 0); continue; }
      const L = lumps(g, same); if (!L.length) continue;
      if (bed){ const f = L.filter(b => b.n === 60 && b.h[0] < .34 && b.h[0] > .15 && Math.abs(b.h[1] / b.h[0] - .75) < .16); beds(g, f); }
      const big = L.filter(b => Math.min(...b.h) > .22 && (k => K[k + 1] > K[k] && K[k + 1] > K[k + 2])(b.i * 3)); if (big.length) soften(g, big, false);
      for (const k of ['position', 'normal', 'color']) g.attributes[k].needsUpdate = true;
      if (bed) hedge(o);
    }
    st.ms += Math.round(performance.now() - t0);
  }
  let hedgeMat = null;
  function hedge(o){
    const g = o.geometry, A = g.attributes, K = A.color.array, n = A.position.count, pick = []; const is = i => HEDGE.some(c => Math.abs(K[i * 3] - c.r) + Math.abs(K[i * 3 + 1] - c.g) + Math.abs(K[i * 3 + 2] - c.b) < .004);
    for (let i = 0; i < n; i += 3) if (is(i)) pick.push(i); if (pick.length < 20) return;
    const out = {}, keep = {}, set = new Set(pick); for (const k of ['position', 'normal', 'color']){ const a = A[k].array, p = new Float32Array(pick.length * 9), q = new Float32Array((n - pick.length * 3) * 3); let u = 0, v = 0; for (let i = 0; i < n; i += 3) if (set.has(i)){ p.set(a.subarray(i * 3, i * 3 + 9), u); u += 9; } else { q.set(a.subarray(i * 3, i * 3 + 9), v); v += 9; } out[k] = p; keep[k] = q; }
    let top = -1e9; for (let i = 1; i < out.position.length; i += 3) top = Math.max(top, out.position[i]);
    for (let i = 0; i < out.position.length; i += 3){ const s = .62 + .5 * Math.max(0, Math.min(1, out.position[i + 1] / .72)); for (let j = 0; j < 3; j++) out.color[i + j] *= s; }
    const h = new THREE.BufferGeometry(); for (const k in out){ h.setAttribute(k, new THREE.BufferAttribute(out[k], 3)); A[k] = new THREE.BufferAttribute(keep[k], 3); }
    hedgeMat = hedgeMat || M('#ffffff', {vertexColors:true, roughness:.9}); setDef(hedgeMat, {LOOK_LEAF:3, LOOK_LEAF_S:(1 / 1.5).toFixed(4)}); const m = new THREE.Mesh(h, hedgeMat); m.castShadow = m.receiveShadow = true; o.parent.add(m); done.add(h.attributes); g.boundingSphere = g.boundingBox = null;
  }
  /* outside the gate every set has its own copy of the model: the coconut palms take the feathered crown; the oil palms get feathered fronds on 标准 / 高清 */
  function outside(){
    const same = (g, src) => g.attributes.position.count === src.attributes.position.count, oil = [], hill = [], hm = new Set();
    for (const s of OUT_SETS) for (const im of s.ims){ const g = im.geometry; if (!g || !g.attributes.position) continue; if (same(g, crownGeo) && im.material.side === THREE.DoubleSide && im.material.vertexColors){ for (const k of ['position', 'normal', 'color']) g.attributes[k] = crownGeo.attributes[k]; } else if (same(g, jungleGeo) && im.material.flatShading){ hill.push(g); hm.add(im.material); done.add(g.attributes); } else if (same(g, oilPalmGeo) && im.material.side === THREE.DoubleSide) oil.push(g); }
    /* hill trees: one ball on a stick becomes two or three soft lumps (流畅 keeps one). Each tree is tinted green as a whole, so the trunk colour is set to come out brown after the tint */
    const crown = L => { const v = 60, g = geoMerge(L.map(e => new THREE.IcosahedronGeometry(1, 0).rotateY(e[6] || 0).scale(e[3], e[4], e[5]).translate(e[0], e[1], e[2]))), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); soften(g, lumps(g), true);
      const t = jungleGeo.attributes, T = t.position.count - v, out = {}; for (const k of ['position', 'normal', 'color']){ const a = new Float32Array((T + n) * 3); a.set(t[k].array.subarray(0, T * 3)); a.set(g.attributes[k].array, T * 3); if (k === 'color') for (let i = 0; i < T * 3; i += 3){ a[i] *= 1.75; a[i + 1] *= .8; a[i + 2] *= 1.1; } out[k] = new THREE.BufferAttribute(a, 3); } return out; };
    const H = [crown([[0, 6.2, 0, 3.4, 2.4, 3.4]]), crown([[-.7, 5.9, .4, 2.9, 2.1, 2.9], [1, 6.9, -.5, 2.5, 2.0, 2.5, 1]]), crown([[-1.1, 5.7, .5, 2.6, 1.9, 2.6], [1.4, 5.9, -.6, 2.3, 1.8, 2.4, 1], [.1, 7.2, .1, 2.4, 1.8, 2.4, 2]])];
    if (hill.length){ for (const m of hm) leafMat(m, 2, 3.0, 0); XQ.onChange(() => { for (const g of hill) for (const k in H[0]) g.attributes[k] = H[XQ.tier][k]; }); }
    if (!oil.length) return;
    const pos = [], nor = [], col = [], rr = mkRng(919), A = new THREE.Color('#2c5a26'), B = new THREE.Color('#6b9a42'), C = new THREE.Color(), src = oilPalmGeo.attributes, tr = src.position.count - 54;
    for (let i = 0; i < tr * 3; i++){ pos.push(src.position.array[i]); nor.push(src.normal.array[i]); col.push(src.color.array[i]); }
    for (let k = 0; k < 9; k++){
      const a = k / 9 * Math.PI * 2 + rr() * .3, ca = Math.cos(a), sa = Math.sin(a), L = 4 + rr() * .8, up = 1.5 + rr() * .7, dn = 2.6 + rr() * .5, at = s => [L * s, 5.1 + up * 1.6 * s - (up * .6 + dn) * s * s];
      for (let i = 0; i < 4; i++) for (const sd of [-1, 1]){
        const s = i * .22 + .03, [r0, y0] = at(s), [r1, y1] = at(Math.min(1, s + .30)), w = sd * [.75, 1.05, .95, .55][i], [r2, y2] = at(Math.min(1.08, s + .42)), V = [[r0, y0, 0], [r1, y1, 0], [r2, y2 - .35, w]];
        if (sd > 0) V.reverse(); for (const [r, y, o] of V){ pos.push(ca * r - sa * o, y, sa * r + ca * o); const n = [ca * .25 - sa * sd * .4, 1, sa * .25 + ca * sd * .4], l = Math.hypot(...n); nor.push(n[0] / l, n[1] / l, n[2] / l); C.copy(A).lerp(B, Math.min(1, r / L * .7 + Math.abs(o) * .4)); col.push(C.r, C.g, C.b); }
      }
    }
    const fine = {position:new THREE.Float32BufferAttribute(pos, 3), normal:new THREE.Float32BufferAttribute(nor, 3), color:new THREE.Float32BufferAttribute(col, 3)}, plain = {position:src.position, normal:src.normal, color:src.color};
    XQ.onChange(() => { const u = XQ.tier ? fine : plain; for (const g of oil) for (const k in u) g.attributes[k] = u[k]; });
  }
  /* the flowering shrub of js/15-props.js was one lump with whole facets painted as blossom; now two full leafy lumps with small star flowers sitting on them */
  function shrubs(){
    const ks = knockSets.find(k => k.spots === shrubSpots); if (!ks) return;
    const E = [[0, .7, 0, 1.08, .72, .9], [.7, .55, .3, .65, .52, .65]], leaf = geoMerge(E.map(e => new THREE.IcosahedronGeometry(1, 1).scale(e[3], e[4], e[5]).translate(e[0], e[1], e[2]))), n = leaf.attributes.position.count, c = new Float32Array(n * 3), g = new THREE.Color('#4a8a3a');
    for (let i = 0; i < n; i++) c.set([g.r, g.g, g.b], i * 3); leaf.setAttribute('color', new THREE.BufferAttribute(c, 3)); soften(leaf, lumps(leaf), true);
    const pos = [], nor = [], col = [], rr = mkRng(5150);
    for (let k = 0; k < 30; k++){
      const e = E[k % 3 === 2 ? 1 : 0], a = k * 2.4 + rr() * .6, v = .12 + rr() * .84, q = Math.sqrt(1 - v * v), d = [Math.cos(a) * q, v, Math.sin(a) * q], P = [e[0] + d[0] * e[3] * 1.03, e[1] + d[1] * e[4] * 1.03, e[2] + d[2] * e[5] * 1.03]; if (E.some(o => o !== e && Math.hypot((P[0] - o[0]) / o[3], (P[1] - o[1]) / o[4], (P[2] - o[2]) / o[5]) < 1)) continue;
      const N = new THREE.Vector3(d[0] / e[3], d[1] / e[4], d[2] / e[5]).normalize(), U = new THREE.Vector3(N.z, 0, -N.x).normalize(), V = new THREE.Vector3().crossVectors(N, U), R = .11 + rr() * .07, t0 = rr() * 6, lit = .8 + rr() * .3;
      for (let h = 0; h < 2; h++) for (let j = 0; j < 3; j++){ const t = t0 + h * 1.0472 + j * 2.0944, x = Math.cos(t) * R, y = Math.sin(t) * R; for (const [w, i] of [[pos, 0], [pos, 1], [pos, 2]]) w.push(P[i] + U.getComponent(i) * x + V.getComponent(i) * y + N.getComponent(i) * h * .02); nor.push(N.x, N.y, N.z); const m = lit * (h ? 1 : .82); col.push(m, m, m); }
    }
    const fl = {position:new THREE.Float32BufferAttribute(pos, 3), normal:new THREE.Float32BufferAttribute(nor, 3), color:new THREE.Float32BufferAttribute(col, 3)};
    ks.ims.forEach((s, w) => { const A = s.chunks[0].im.geometry.attributes, F = w ? fl : leaf.attributes, m = s.chunks[0].im.material; done.add(A); for (const k of ['position', 'normal', 'color']) A[k] = F[k]; m.vertexColors = true; m.needsUpdate = true; if (!w) leafMat(m, 1, 1.35, 1); else if (!done.has(m)){ done.add(m); m.side = THREE.DoubleSide; setDef(m, {LOOK_SWAY:1}); } });
  }
  /* lamp posts and benches, 高清 only (the far models stay as they were): a turned post with rings, a ladder bar and a ball on top; feet, rails, scrolled arms and bolts */
  function furniture(){
    const cyl = (a, b, h, y, n, open) => new THREE.CylinderGeometry(a, b, h, n, 1, !!open).translate(0, y, 0), ball = (r, x, y, z) => new THREE.SphereGeometry(r, 8, 6).translate(x, y, z);
    const lamp = geoMerge([cyl(.27, .29, .1, .05, 10), cyl(.2, .25, .28, .24, 10), cyl(.21, .21, .04, .40, 10), cyl(.12, .18, .26, .55, 10), cyl(.066, .086, 3.6, 2.4, 10, true), cyl(.125, .125, .05, .70, 10), cyl(.1, .1, .07, 1.4, 10), cyl(.115, .115, .025, 1.4, 10), cyl(.085, .085, .05, 3.35, 10),
      new THREE.CylinderGeometry(.017, .017, .62, 5, 1, true).rotateZ(Math.PI / 2).translate(0, 3.78, 0), ball(.034, .32, 3.78, 0), ball(.034, -.32, 3.78, 0), cyl(.09, .09, .05, 3.78, 10), cyl(.13, .075, .16, 4.2, 10), cyl(.215, .19, .04, 4.31, 6),
      cyl(.27, .31, .035, 4.815, 6), cyl(.055, .3, .2, 4.93, 6), cyl(.075, .075, .03, 5.04, 8), ball(.045, 0, 5.1, 0), new THREE.ConeGeometry(.024, .12, 6).translate(0, 5.19, 0),
      ...[0, 1, 2, 3, 4, 5].map(k => new THREE.BoxGeometry(.025, .5, .025).translate(Math.cos(k * Math.PI / 3 + Math.PI / 6) * .24, 4.56, Math.sin(k * Math.PI / 3 + Math.PI / 6) * .24))]);
    const iron = '#2c2e30', P = [benchGeo], rod = (x0, x1, y, z) => geoTint(new THREE.CylinderGeometry(.018, .018, x1 - x0, 6, 1, true).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z), iron);
    P.push(rod(-.8, .8, .16, .1), rod(-.8, .8, .16, -.14));
    for (const x of [-.8, .8]){ P.push(geoTint(new THREE.BoxGeometry(.1, .025, .12).translate(x, .0125, .19), iron), geoTint(new THREE.BoxGeometry(.1, .025, .12).translate(x, .0125, -.3), iron), geoTint(new THREE.BoxGeometry(.04, .035, .46).translate(x, .16, -.03), iron),
        geoTint(new THREE.TorusGeometry(.055, .02, 5, 10, 4.6).rotateY(Math.PI / 2).translate(x, .625, .245), iron), geoTint(new THREE.TorusGeometry(.15, .016, 4, 8, Math.PI / 2).rotateY(Math.PI / 2).translate(x, .26, .02), iron));
      for (const z of [-.17, -.057, .057, .17]) P.push(geoTint(new THREE.CylinderGeometry(.014, .014, .01, 6).translate(x, .487, z), '#b9bcc0')); }
    const bench = geoMerge(P), pair = [[postGeo, lamp], [benchGeo, bench]].map(([g, f]) => [g.attributes, {position:g.attributes.position, normal:g.attributes.normal, color:g.attributes.color}, f.attributes]);
    XQ.onChange(() => { for (const [A, plain, fine] of pair) for (const k of ['position', 'normal', 'color']) if (plain[k]) A[k] = (XQ.tier > 1 ? fine : plain)[k]; });
  }
  /* the shared tree and palm models first, then whatever is there already, then what the first frames build (lakeside, B1, D) */
  feather(); sets(); shrubs(); outside(); sweep(); if (typeof benchGeo !== 'undefined') furniture();   /* before js/98-perf.js cuts the big models into pieces */
  let f = 0;
  return {st, tick(){ f++; if (nSets < lodSets.length) sets(); if (f === 1 || f === 40 || f === 100 || f === 600) sweep(); }};
})();
{ const base = gfxRender; gfxRender = function(dt, T){ LOOKPLANTS.tick(); base(dt, T); }; }
