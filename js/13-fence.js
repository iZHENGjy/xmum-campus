/* XMUM 校园漫游 · 校界围栏：绿篱、矮石座、黑铁栏杆，连续一圈，开车能撞倒。
 *
 * 一整圈：从南门西头的石柱出发，绕校园一圈，接到南门东边的铁栏杆（js/42-gate.js）。
 *
 * 线怎么走：沿真实边界（CG.edge）每 2 米取一点。旁边有路并排走，就把围栏推到路、车位和行道树外面，不断开；只有路的中线真的穿过边界，才开口，口子两头各一根石墩。
 * 撞倒：围栏切成约 2.6 米一格，每格是网格里的一段索引，撞倒就把这段索引清零（顶点不动，所以不用重传），再放出碎块、栏杆片和叶子。
 *   车速 ≥ RAM 直接冲过去，只掉一点速度，不算撞车；更慢时顶住 PUSH 秒就倒；过了 WIDE 连旁边两格一起倒。只在本机算，不联网、不给钱、不加警戒。
 *   别人的车（联机）从完整的围栏上开过去，本机也会倒。
 * 长回来：倒下满 BACK 秒、玩家离开 AWAY 米、不在镜头里、上面没有车，才悄悄补上。
 * 接口：FENCE.at(x, z, r, whole) 这里有没有围栏挡着（whole：把倒掉的也算上，给寻路用）；FENCE.ram(车, dt, 输入) 由 updateCar 调；FENCE.reset() 全部立起来；
 *       FENCE.stamp(x, z, 半径, 力度) 巨型奶娃踩倒（js/72-giant.js），他看路时先把 FENCE.giant 置真，围栏就不挡他。 */
'use strict';
const FENCE = (() => {
  const RAM = 3, WIDE = 12, PUSH = .3, BACK = 40, AWAY = 70, STEP = 2, GAP = 1.75, LEN = 2.6, HALF = 1.15, HH = 1.15, RH = 2.25;
  const api = {panels:[], ends:[], blocks:[], down:0, over:false, giant:false}, P = api.panels, rr = mkRng(90713);

  /* ---------- the line ---------- */
  /* how far the fence keeps from the edge of a road running beside it: outside the row of trees (they stand 3.4 m off a campus road, 4.4 m off a main one) */
  const CLEAR = {road:4.9, main:5.9}, drive = ROADS_W.filter(r => (r.kind === 'road' || r.kind === 'main') && !r.hide).map(r => ({kind:r.kind, w:r.w, p:r.p}));
  /* roads mapped in pieces, end to end (the two carriageways of the east gate break right on the boundary), are one road here, or no piece would be seen to cross */
  for (let i = 0; i < drive.length; i++) for (let j = 0; j < drive.length; j++){ const a = drive[i], b = drive[j]; if (i === j || !a || !b || a.kind !== b.kind || a.w !== b.w || a.p.length < 2 || b.p.length < 2) continue;
    for (const q of [b.p, b.p.slice().reverse()]){ const e = a.p[a.p.length - 1], d = a.p[a.p.length - 2]; if (Math.hypot(e[0] - q[0][0], e[1] - q[0][1]) > .5 || (e[0] - d[0]) * (q[1][0] - q[0][0]) + (e[1] - d[1]) * (q[1][1] - q[0][1]) < .85 * Math.hypot(e[0] - d[0], e[1] - d[1]) * Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1])) continue; a.p = a.p.concat(q.slice(1)); b.p = []; j = -1; break; } }
  function line(){
    /* from the pillar at the west end of the south gate (js/13-outskirts.js), round the campus, to the railing on the east of it (js/42-gate.js) */
    const E = CG.edge, k0 = 14, W = [[GX - GATE_FRONT.porch - 6.7, 263.3]], S = [];
    for (let k = 0; k < E.length - 7; k++) W.push(E[(k0 + k) % E.length]); W.push(CF.GATE.to(SOUTH_RAIL[0][1] + .45, 263.5));
    for (let i = 1; i < W.length; i++){ const a = W[i - 1], b = W[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(L / STEP)), N = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];   /* N points out of the campus */
      for (let k = 0; k < m + (i === W.length - 1 ? 1 : 0); k++) S.push({x:a[0] + (b[0] - a[0]) * k / m, z:a[1] + (b[1] - a[1]) * k / m, n:N, f:0, lo:-1e9, hi:1e9, tl:-1e9, th:1e9, r:[]}); }
    /* round the corners the normal turns gradually, so a line set off to one side has no step in it */
    const raw = S.map(s => s.n); S.forEach((s, i) => { let x = 0, z = 0; for (let k = -4; k <= 4; k++){ const q = raw[Math.max(0, Math.min(S.length - 1, i + k))]; x += q[0]; z += q[1]; } const l = Math.hypot(x, z); s.n = [x / l, z / l]; });
    /* how far a point is from the middle of a road, right up to 24 m (1e9 beyond): each road keeps its pieces by 24 m squares, or this takes a second on a slow phone */
    const Z = 24, near = (r, x, z) => {
      if (!r.g){ r.g = new Map(); for (let i = 1; i < r.p.length; i++){ const a = r.p[i - 1], b = r.p[i]; for (let u = Math.floor((Math.min(a[0], b[0]) - Z) / Z); u <= (Math.max(a[0], b[0]) + Z) / Z; u++) for (let v = Math.floor((Math.min(a[1], b[1]) - Z) / Z); v <= (Math.max(a[1], b[1]) + Z) / Z; v++){ const k = u * 1e4 + v; if (!r.g.has(k)) r.g.set(k, []); r.g.get(k).push(i); } } }
      const l = r.g.get(Math.floor(x / Z) * 1e4 + Math.floor(z / Z)); let d = 1e9; if (l) for (const i of l) d = Math.min(d, segDist(x, z, r.p[i - 1], r.p[i])); return d; };
    /* where a road's middle meets the line across the boundary at s: metres outward, the closest one */
    const meets = (r, s) => { let best = null; for (let i = 1; i < r.p.length; i++){ const [a, b] = [r.p[i - 1], r.p[i]], u = q => (q[0] - s.x) * -s.n[1] + (q[1] - s.z) * s.n[0], ua = u(a), ub = u(b); if ((ua > 0) === (ub > 0)) continue;
      const t = ua / (ua - ub), o = (a[0] + (b[0] - a[0]) * t - s.x) * s.n[0] + (a[1] + (b[1] - a[1]) * t - s.z) * s.n[1]; if (best == null || Math.abs(o) < Math.abs(best)) best = o; } return best; };
    for (const r of drive){
      const X = r.p.map(q => q[0]), Z = r.p.map(q => q[1]), bx = [Math.min(...X) - 22, Math.max(...X) + 22, Math.min(...Z) - 22, Math.max(...Z) + 22];
      const o = S.map(s => s.x > bx[0] && s.x < bx[1] && s.z > bx[2] && s.z < bx[3] && near(r, s.x, s.z) < 20 ? meets(r, s) : null);
      /* a crossing: the road's middle passes from one side of the boundary to the other (both sides reached properly, not just touching it) */
      const cr = []; for (let i = 1; i < S.length; i++) if (o[i] != null && o[i - 1] != null && (o[i] > 0) !== (o[i - 1] > 0)){ const far = d => { for (let k = 1; k < 30; k++){ const v = o[i + (d > 0 ? k : -k - 1)]; if (v == null) return true; if (Math.abs(v) > r.w / 2 + 2) return true; if ((v > 0) !== (o[d > 0 ? i : i - 1] > 0)) return false; } return false; }; if (far(1) && far(-1)) cr.push(i); }
      /* one that goes straight across is parallel to the lines meets() looks along, so it is found by its segments */
      const [xa, xb, za, zb] = bx; for (let i = 1; i < S.length; i++){ const a = S[i - 1], b = S[i]; if (a.x < xa || a.x > xb || a.z < za || a.z > zb) continue; const ex = b.x - a.x, ez = b.z - a.z, side = q => (q[0] - a.x) * a.n[0] + (q[1] - a.z) * a.n[1];
        for (let j = 1; j < r.p.length; j++){ const p = r.p[j - 1], q = r.p[j]; if ((p[0] < a.x - 4 && q[0] < a.x - 4) || (p[0] > a.x + 4 && q[0] > a.x + 4) || (p[1] < a.z - 4 && q[1] < a.z - 4) || (p[1] > a.z + 4 && q[1] > a.z + 4)) continue; const dx = q[0] - p[0], dz = q[1] - p[1], D = ex * dz - ez * dx, l = Math.hypot(dx, dz); if (Math.abs(D) < .6 * l * Math.hypot(ex, ez)) continue;
          const t = ((p[0] - a.x) * dz - (p[1] - a.z) * dx) / D, u = ((p[0] - a.x) * ez - (p[1] - a.z) * ex) / D; if (t < 0 || t >= 1 || u < 0 || u >= 1) continue; const e = side(r.p[0]), f = side(r.p[r.p.length - 1]); if (e * f < 0 && Math.min(Math.abs(e), Math.abs(f)) > .8 && Math.max(Math.abs(e), Math.abs(f)) > r.w) cr.push(i); } }
      S.forEach((s, i) => { if (o[i] == null || Math.abs(o[i]) > 14) return;
        const dc = Math.min(1e9, ...cr.map(k => Math.abs(k - i) * STEP)); if (dc < 9) return;   /* the last metres to a crossing are free: the line runs straight at the road */
        const want = r.w / 2 + CLEAR[r.kind] * Math.min(1, dc / 24, i / 16), out = o[i] <= 0; let f = o[i];
        for (let k = 0; k < 60;){ const d = near(r, s.x + s.n[0] * f, s.z + s.n[1] * f); if (d >= want) break; const n = Math.min(60 - k, Math.max(1, Math.floor((want - d) * 4 - 1e-6))); k += n; f += (out ? .25 : -.25) * n; }   /* the next .25 m it can be far enough */
        if (out) s.lo = Math.max(s.lo, f); else s.hi = Math.min(s.hi, f); });
      for (const k of cr) for (let i = Math.max(0, k - 12); i < Math.min(S.length, k + 12); i++) S[i].r.push(r);
    }
    /* parking bays stay where they are: the fence goes round behind them */
    for (const s of S){ let f = Math.max(0, s.lo); if (GR.at(s.x + s.n[0] * f, s.z + s.n[1] * f, 1.6, 'bay')){ while (f < 14 && GR.at(s.x + s.n[0] * f, s.z + s.n[1] * f, 1.6, 'bay')) f += .25; s.lo = f; } }
    const tree = (s, f) => Math.max(s.tl, Math.min(s.th, f)), lim = s => tree(s, s.lo > s.hi ? (s.lo + s.hi) / 2 : Math.max(s.lo, Math.min(s.hi, s.f)));   /* tl, th: round a trunk; that comes before the wish to stand well back from a road */
    const relax = n => { for (let q = 0; q < n; q++){ let p = S[0].f; for (let i = 1; i < S.length - 1; i++){ const s = S[i], c = s.f; s.g = (p + 2 * c + S[i + 1].f) / 4; p = c; } for (let i = 1; i < S.length - 1; i++){ S[i].f = S[i].g; S[i].f = lim(S[i]); } } };
    relax(160);
    /* trees and lamps stay where they are, the fence goes round them: a row of them all on the same side */
    const byCell = new Map(); S.forEach((s, i) => { for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++){ const k = (Math.floor(s.x / 15) + u) * 1e4 + Math.floor(s.z / 15) + v; if (!byCell.has(k)) byCell.set(k, []); byCell.get(k).push(i); } });
    const O = []; for (const set of knockSets) if (set.kind !== 'park') for (const o of set.spots){ if (o.hidden) continue; let k = -1, u = 1.3; for (const i of byCell.get(Math.floor(o.x / 15) * 1e4 + Math.floor(o.z / 15)) || []){ const s = S[i], dx = o.x - s.x, dz = o.z - s.z; if (Math.abs(dx) > 15 || Math.abs(dz) > 15) continue; const v = Math.abs(dz * s.n[0] - dx * s.n[1]); if (v < u){ u = v; k = i; } } if (k > 0) O.push({x:o.x, z:o.z, i:k, f:(o.x - S[k].x) * S[k].n[0] + (o.z - S[k].z) * S[k].n[1]}); }
    O.sort((a, b) => a.i - b.i);
    for (let t = 0; t < 6; t++){
      const hit = O.filter(o => !o.side && Math.abs(S[o.i].f - o.f) < GAP); if (!hit.length) break;
      for (let a = 0, b; a < hit.length; a = b){ b = a + 1; while (b < hit.length && hit[b].i - hit[b - 1].i < 16) b++; const G = hit.slice(a, b), cost = d => G.reduce((c, o) => { const w = o.f + d * GAP, s = S[o.i]; return c + Math.abs(w - s.f) + (d > 0 ? w > s.hi : w < s.lo) * 20; }, 0), d = cost(1) <= cost(-1) ? 1 : -1;
        G.forEach((o, q) => { o.side = d; const n = G[q + 1], e = n ? n.i : o.i + 1; for (let k = q ? o.i : Math.max(1, o.i - 1); k <= Math.min(S.length - 2, e); k++){ const w = d * GAP + (n && k > o.i ? o.f + (n.f - o.f) * (k - o.i) / (n.i - o.i) : o.f); if (d > 0) S[k].tl = Math.max(S[k].tl, w); else S[k].th = Math.min(S[k].th, w); } }); }   /* straight from one trunk to the next, not in and out */
      relax(120); }
    /* two rounds of plain smoothing take the last corners off */
    for (let q = 0; q < 6; q++){ const g = S.map((s, i) => i && i < S.length - 1 ? (S[i - 1].f + 2 * s.f + S[i + 1].f) / 4 : 0); S.forEach((s, i) => { s.f = i && i < S.length - 1 ? tree(s, g[i]) : g[i]; }); }
    /* the open stretches cut it into runs; each run becomes points LEN apart */
    const runs = []; let run = [];
    const post = q => O.some(o => Math.hypot(o.x - q[0], o.z - q[1]) < 2.4), flush = () => { for (let k = 0; k < 8 && run.length > 16 && runs.length && post(run[0]); k++) run.shift(); for (let k = 0; k < 8 && run.length > 16 && post(run[run.length - 1]); k++) run.pop(); if (run.length > 16) runs.push(run); run = []; };   /* not the bit between the two carriageways of the east gate */
    /* finer than the samples, so a run stops right at the kerb */
    for (let i = 0; i < S.length; i++){ const a = S[i], b = S[Math.min(S.length - 1, i + 1)]; for (let k = 0; k < (i < S.length - 1 ? 4 : 1); k++){ const t = k / 4, x = (a.x + a.n[0] * a.f) * (1 - t) + (b.x + b.n[0] * b.f) * t, z = (a.z + a.n[1] * a.f) * (1 - t) + (b.z + b.n[1] * b.f) * t;
      if (a.r.some(r => near(r, x, z) < r.w / 2 + 2.3)) flush(); else run.push([x, z]); } }
    flush();
    return runs.map(q => { const cum = [0]; for (let i = 1; i < q.length; i++) cum.push(cum[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); const L = cum[cum.length - 1], n = Math.max(1, Math.round(L / LEN)), out = []; let j = 1;
      for (let k = 0; k <= n; k++){ const s = L * k / n; while (j < q.length - 1 && cum[j] < s) j++; const t = Math.max(0, Math.min(1, (s - cum[j - 1]) / (cum[j] - cum[j - 1] || 1))); out.push([q[j - 1][0] + (q[j][0] - q[j - 1][0]) * t, q[j - 1][1] + (q[j][1] - q[j - 1][1]) * t]); } return out; });
  }

  /* ---------- the models ---------- */
  /* across the line, + = into the campus: stone kerb .87..1.07, hedge -.6...87, the railing on its low stone wall at -.85 */
  const hedgeMat = M('#ffffff', {map:GR.hedgeTex, vertexColors:true, roughness:.95}), stoneMat = M('#ffffff', {vertexColors:true, roughness:.9}), railMat = GR.railMat;
  const Buf = () => ({p:[], u:[], c:[], i:[]}), TILE = 2.4;
  function quad(B, a, b, c, d, uv, k0, k1, tint){ const v = B.p.length / 3; B.p.push(...a, ...b, ...c, ...d); if (uv) B.u.push(...uv); const t = tint || [1, 1, 1]; for (const k of [k0, k0, k1, k1]) B.c.push(k * t[0], k * t[1], k * t[2]); B.i.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  const STONE = [.80, .77, .70], SOIL = [.34, .25, .17], STONE2 = [.88, .85, .79];
  /* CH panels share their meshes, also across an opening: about 100 m of fence is three draws */
  function build(runs){
    let id = 0; const CH = 38; let H, S, R, G, list = [];
    const flush = () => { if (!list.length) return;
      const mesh = (B, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); if (B.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2)); if (mat.vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); g.setIndex(B.i); g.computeVertexNormals(); g.computeBoundingSphere();
        const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m._xpNoSplit = true; m.userData.xpDyn = true;   /* js/98-perf.js: draw this one itself, no copies, its indices change */
        scene.add(m); AZ.meshes.push(m); return m; };
      const M3 = [mesh(H, hedgeMat), mesh(S, stoneMat), mesh(R, railMat)]; M3[2].renderOrder = 6; for (const m of M3) m.geometry.index.full = m.geometry.index.array.slice();
      const soil = mesh(G, soilMat), block = {soil, n:0, m:M3}; soil.visible = false; api.blocks.push(block); for (const p of list){ p.m = M3; p.block = block; } list = []; };
    /* a stone post at either end of a run, part of the stone mesh */
    const post = (x, z, d) => { const y = groundRaw(x, z), g = geoMerge([[1.25, .5, 1.25, .1, '#a9a294'], [1.0, 2.3, 1.0, 1.3, '#cdc6b8'], [1.22, .16, 1.22, 2.5, '#b9b2a4'], [.9, .22, .9, 2.68, '#cdc6b8']].map(([w, h, e, cy, c]) => geoTint(new THREE.BoxGeometry(w, h, e).translate(0, cy, 0), c))).rotateY(Math.atan2(-d[1], d[0])).translate(x, y, z);
      const v = S.p.length / 3, n = g.attributes.position.count, add = (to, from) => { for (let i = 0; i < from.length; i++) to.push(from[i]); }; add(S.p, g.attributes.position.array); add(S.c, g.attributes.color.array); for (let i = 0; i < (g.index ? g.index.count : n); i++) S.i.push(v + (g.index ? g.index.array[i] : i)); return {x, y, z}; };
    const last = runs[runs.length - 1][runs[runs.length - 1].length - 1];   /* the two ends at the south gate stand against its piers and need no post */
    for (const pts of runs){
      const n = pts.length - 1, dir = k => { const a = pts[Math.max(0, k)], b = pts[Math.min(n, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
      /* at each joint: the inward direction halfway between its two panels, longer in a bend so the hedge keeps its width */
      const J = pts.map((q, k) => { const a = dir(Math.max(0, k - 1)), b = dir(Math.min(n - 1, k)), x = -(a[1] + b[1]), z = a[0] + b[0], l = Math.hypot(x, z), m = 1 / Math.max(.6, l / 2); return {x:q[0], z:q[1], nx:x / l * m, nz:z / l * m, hh:HH + (rr() - .5) * .1, tone:.93 + rr() * .14, warm:(rr() - .5) * .08}; });
      const at = (j, o, h) => { const x = j.x + j.nx * o, z = j.z + j.nz * o; return [x, groundRaw(x, z) + h, z]; };
      let run = 0;
      for (let k = 0; k < n; k++){
        if (!list.length){ H = Buf(); S = Buf(); R = Buf(); G = Buf(); }
        const a = J[k], b = J[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), u0 = run, u1 = run + L, p = {id:id++, x:(a.x + b.x) / 2, z:(a.z + b.z) / 2, a:[a.x, a.z], tx:(b.x - a.x) / L, tz:(b.z - a.z) / L, L, down:false, t:0, push:0, cut:[]}; run = u1;
        p.y = groundRaw(p.x, p.z); const h0 = H.i.length, s0 = S.i.length, r0 = R.i.length, I = -.6, O = .87, tn = j => [j.tone * (1 + j.warm), j.tone, j.tone * (1 - j.warm)];
        /* hedge: both sides, the top, and an end each way (seen once the next one is gone) */
        const side = (j, i2, o, uA, uB, d) => d > 0 ? quad(H, at(j, o, -.3), at(i2, o, -.3), at(i2, o, i2.hh), at(j, o, j.hh), [uA / TILE, 0, uB / TILE, 0, uB / TILE, HH / TILE, uA / TILE, HH / TILE], .5, 1.05, tn(j)) : quad(H, at(i2, o, -.3), at(j, o, -.3), at(j, o, j.hh), at(i2, o, i2.hh), [uB / TILE, 0, uA / TILE, 0, uA / TILE, HH / TILE, uB / TILE, HH / TILE], .5, 1.05, tn(j));
        side(a, b, O, u0, u1, 1); side(a, b, I, u0, u1, -1);
        quad(H, at(a, O, a.hh), at(b, O, b.hh), at(b, I, b.hh), at(a, I, a.hh), [u0 / TILE, 0, u1 / TILE, 0, u1 / TILE, .61, u0 / TILE, .61], 1.3, 1.3, tn(a));
        quad(H, at(a, I, -.3), at(a, O, -.3), at(a, O, a.hh), at(a, I, a.hh), [0, 0, .61, 0, .61, .48, 0, .48], .38, .62); quad(H, at(b, O, -.3), at(b, I, -.3), at(b, I, b.hh), at(b, O, b.hh), [0, 0, .61, 0, .61, .48, 0, .48], .38, .62);
        /* stone: the wall under the railing (outer face, top, inner face), the kerb on the campus side, both with ends */
        const bar = (o0, o1, h, c) => { quad(S, at(a, o1, -.2), at(b, o1, -.2), at(b, o1, h), at(a, o1, h), null, .8, .95, c); quad(S, at(b, o0, -.2), at(a, o0, -.2), at(a, o0, h), at(b, o0, h), null, .8, .95, c); quad(S, at(a, o1, h), at(b, o1, h), at(b, o0, h), at(a, o0, h), null, 1.08, 1.08, c);
          quad(S, at(a, o0, -.2), at(a, o1, -.2), at(a, o1, h), at(a, o0, h), null, .8, .9, c); quad(S, at(b, o1, -.2), at(b, o0, -.2), at(b, o0, h), at(b, o1, h), null, .8, .9, c); };
        bar(-1.02, -.68, .34, STONE); bar(.87, 1.07, .13, STONE2);
        quad(R, at(a, -.85, .3), at(b, -.85, .3), at(b, -.85, RH), at(a, -.85, RH), [0, 0, 1, 0, 1, 1, 0, 1], 1, 1);
        quad(G, at(a, .9, .035), at(b, .9, .035), at(b, -.7, .035), at(a, -.7, .035), null, .9, 1.1, SOIL);   /* bare earth, seen where the fence is down */
        for (const [on, q, e] of [[k === 0, pts[0], -1], [k === n - 1, pts[n], 1]]) if (on && !(q === runs[0][0] || q === last)){ const d = dir(e < 0 ? 0 : n - 1), x = q[0] + d[0] * e * .55, z = q[1] + d[1] * e * .55; p.post = post(x, z, d); p.L += 1; if (e < 0) p.a = [p.a[0] - p.tx, p.a[1] - p.tz]; api.ends.push([x, z]); }
        p.cut = [[h0, H.i.length - h0], [s0, S.i.length - s0], [r0, R.i.length - r0]]; list.push(p); P.push(p); if (list.length >= CH) flush();
      }
    }
    flush();
  }
  const soilMat = M('#ffffff', {vertexColors:true, roughness:1, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-8});
  build(api.runs = line());

  /* ---------- what is in the way ---------- */
  const Q = 16, cells = new Map(); for (const p of P){ const e = p.L / 2 + 4; for (let i = Math.floor((p.x - e) / Q); i <= (p.x + e) / Q; i++) for (let j = Math.floor((p.z - e) / Q); j <= (p.z + e) / Q; j++){ const k = i * 1000 + j; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); } }
  const hit = (p, x, z, r) => { const dx = x - p.a[0], dz = z - p.a[1], u = dx * p.tx + dz * p.tz; return Math.abs(dz * p.tx - dx * p.tz) < HALF + r && u > -r * .5 - .1 && u < p.L + r * .5 + .1; };
  const cell = (x, z) => cells.get(Math.floor(x / Q) * 1000 + Math.floor(z / Q));
  api.at = (x, z, r, whole) => { const l = cell(x, z); if (!l) return false; r = Math.min(r || 0, 2.5); for (const p of l) if ((whole || !p.down) && hit(p, x, z, r)) return true; return false; };
  { const wall = MAP.wall; MAP.wall = (x, z, r) => (wall ? wall(x, z, r) : false) || (!api.over && !api.giant && api.at(x, z, r)); }

  /* ---------- pieces that fly: three pools, drawn only while something lies about ---------- */
  const LOW = () => typeof XQ !== 'undefined' && XQ.tier === 0;
  const pool = (geo, mat, n, order) => { const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.visible = false; im.userData.xp = true; im.receiveShadow = true; if (order) im.renderOrder = order; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; scene.add(im); return {im, n, list:[]}; };
  const lumpGeo = (() => { const g = new THREE.BoxGeometry(1.25, 1.0, 1.35, 2, 2, 2), p = g.attributes.position, c = new Float32Array(p.count * 3), seen = new Map();
    for (let i = 0; i < p.count; i++){ const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join(); if (!seen.has(k)) seen.set(k, [(rr() - .5) * .3, (rr() - .5) * .26, (rr() - .5) * .3]); const o = seen.get(k), v = .62 + .5 * (p.getY(i) + .5); p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; }
    const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .55, u.getY(i) * .5); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g; })();
  const railGeo = new THREE.PlaneGeometry(LEN, RH - .3); const bitGeo = new THREE.OctahedronGeometry(1, 0).scale(1, .22, .55);
  const lumps = pool(lumpGeo, hedgeMat.clone(), 42), rails = pool(railGeo, railMat.clone(), 14, 6), bits = pool(bitGeo, M('#ffffff', {flatShading:true, roughness:.9}), 200);
  bits.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(bits.n * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);   /* not setColorAt: r128 sizes the array by .count, which is 0 here */
  const up = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _c = new THREE.Color(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), R = Math.random;
  /* the first piece drawn would make the browser build its shader right at the crash (a hitch of 0.1 s): so whenever new shaders have turned up elsewhere (start, night lights, another quality level), draw one piece of no size for two frames */
  let warm = 0, progs = -1;
  function toss(pl, o){ if (pl.list.length >= pl.n) pl.list.shift(); o.t = 0; o.k = 1; o.rest = false; o.q = o.q || new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)); o.ax = new THREE.Vector3(R() - .5, R() - .5, R() - .5).normalize(); pl.list.push(o); return o; }
  function tickPool(pl, dt, flat){
    const L = pl.list; if (!L.length){ const on = warm > 0 && !AZ.flat; if (on) pl.im.setMatrixAt(0, _m.makeScale(0, 0, 0)), pl.im.instanceMatrix.needsUpdate = true; pl.im.visible = on; pl.im.count = on ? 1 : 0; return; }
    for (let i = L.length - 1; i >= 0; i--){ const o = L[i]; o.t += dt; if (o.t > o.life){ o.k -= dt * 1.4; if (o.k <= 0){ L.splice(i, 1); continue; } }
      if (o.rest){ if (o.to) o.q.slerp(o.to, Math.min(1, dt * 11)); continue; }
      o.vy -= o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.drag){ const f = Math.exp(-o.drag * dt); o.vx *= f; o.vz *= f; o.vy *= f; }
      if (o.spin) o.q.premultiply(_q.setFromAxisAngle(o.ax, o.spin * dt));
      const gy = groundAt(o.x, o.z) + o.low; if (o.y > gy || o.vy > 0) continue; o.y = gy;
      if (o.vy < -5 && !o.bit){ o.vy *= -.28; o.vx *= .6; o.vz *= .6; o.spin *= .6; if (o.y < gy + .1 && !LOW()) spawnPart('dust', o.x, gy, o.z, 1, {grow:1.6, vy:.8, life:.7, op:.4, color:'#a8997c'}); continue; }
      o.rest = true; if (o.bit) continue;
      /* it comes to lie on its nearest flat side */
      let best = null, bd = -1; for (const a of flat){ _v.copy(a).applyQuaternion(o.q); if (Math.abs(_v.y) > bd){ bd = Math.abs(_v.y); best = _v.clone(); } } o.to = new THREE.Quaternion().setFromUnitVectors(best, _w.copy(up).multiplyScalar(Math.sign(best.y) || 1)).multiply(o.q); }
    L.forEach((o, i) => { _s.set(o.s * o.k, (o.sy || o.s) * o.k, o.s * o.k); _m.compose(_v.set(o.x, o.y - (1 - o.k) * o.low, o.z), o.q, _s); pl.im.setMatrixAt(i, _m); if (o.c && pl.im.instanceColor) pl.im.setColorAt(i, o.c); });
    pl.im.count = L.length; pl.im.visible = L.length > 0 && !AZ.flat; pl.im.instanceMatrix.needsUpdate = true; if (pl.im.instanceColor) pl.im.instanceColor.needsUpdate = true;
  }
  const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)], AXR = [AX[2]];
  const GREENS = ['#2f5f27', '#4f8c3c', '#6fae4e', '#3c7431', '#8cbf5a'].map(c => new THREE.Color(c)), GREYS = ['#cfc8b9', '#a9a294', '#2a2d30'].map(c => new THREE.Color(c));

  /* ---------- down and up ---------- */
  function draw(p, on){ p.m.forEach((m, k) => { const ix = m.geometry.index, [s, n] = p.cut[k]; if (on) ix.array.set(ix.full.subarray(s, s + n), s); else ix.array.fill(0, s, s + n); ix.updateRange = {offset:0, count:-1}; ix.needsUpdate = true; }); const b = p.block; b.n += on ? -1 : 1; b.soil.visible = b.n > 0; }
  /* p falls, hit by something moving at (vx, vz) */
  function fell(p, vx, vz, near){
    if (p.down) return; p.down = true; p.t = 0; p.push = 0; api.down++; draw(p, false); if (!near) return;
    const v = Math.min(34, Math.hypot(vx, vz)), l = Math.hypot(vx, vz) || 1, dx = vx / l, dz = vz / l, low = LOW(), k = .35 + v / 34, y = groundAt(p.x, p.z), side = () => (R() - .5) * (2 + v * .28);
    const spot = o => { const u = (R() - .5) * p.L * .8; return [p.x + p.tx * u - p.tz * o, p.z + p.tz * u + p.tx * o]; };
    for (let i = 0; i < 2; i++){ const [x, z] = spot(0), s = side(); toss(lumps, {x, y:y + .7, z, vx:dx * v * (.3 + R() * .45) - dz * s, vz:dz * v * (.3 + R() * .45) + dx * s, vy:2.2 + R() * 2.4 + v * .16, g:20, spin:(3 + R() * 6) * k, low:.4, s:.72 + R() * .36, life:14 + R() * 8}); }
    { const s = side(), yaw = Math.atan2(-p.tz, p.tx); toss(rails, {x:p.x + p.tz * .8, y:y + 1.3, z:p.z - p.tx * .8, vx:dx * v * (.5 + R() * .35) - dz * s, vz:dz * v * (.5 + R() * .35) + dx * s, vy:2.6 + R() * 2 + v * .15, g:19, spin:(2 + R() * 4) * k, low:.09, s:1, life:16 + R() * 6, q:new THREE.Quaternion().setFromAxisAngle(up, yaw)}).ax.set(p.tx + (R() - .5) * .5, (R() - .5) * .6, p.tz + (R() - .5) * .5).normalize(); }
    for (let i = low ? 14 : 30; i > 0; i--){ const [x, z] = spot((R() - .5) * 1.2), a = R() * 6.28, e = 1.5 + R() * 4, stone = R() < .16; toss(bits, {bit:true, x, y:y + .3 + R() * 1.1, z, vx:dx * v * (.2 + R() * .55) + Math.cos(a) * e, vz:dz * v * (.2 + R() * .55) + Math.sin(a) * e, vy:3 + R() * 5 + v * .1, g:stone ? 20 : 8, drag:stone ? 0 : 1.1, spin:6 + R() * 10, low:.05, s:stone ? .07 + R() * .09 : .09 + R() * .13, sy:stone ? .3 : 0, life:1.8 + R() * 3, c:stone ? GREYS[R() * 3 | 0] : GREENS[R() * 5 | 0]}); }
    for (let i = low ? 1 : 3; i > 0; i--){ const [x, z] = spot(0); spawnPart('dust', x, y + .5, z, 1.6, {grow:1.8, vx:dx * v * .2 + (R() - .5) * 2, vy:1 + R(), vz:dz * v * .2 + (R() - .5) * 2, life:.8 + R() * .5, op:.45, color:'#b5a98a'}); }
    if (p.post) for (let i = 0; i < 8; i++) toss(bits, {bit:true, x:p.post.x, y:y + .4 + R() * 2, z:p.post.z, vx:dx * v * .4 + (R() - .5) * 5, vz:dz * v * .4 + (R() - .5) * 5, vy:3 + R() * 4, g:20, spin:8, low:.12, s:.2 + R() * .22, sy:.7, life:9 + R() * 4, c:GREYS[R() * 2 | 0]});
  }
  const back = p => { p.down = false; p.push = 0; api.down--; draw(p, true); };
  api.reset = () => { for (const p of P) if (p.down) back(p); for (const pl of [lumps, rails, bits]) pl.list.length = 0; api.over = false; };
  api.fell = fell;
  /* the giant 奶娃 puts a foot down (or lands): what is under it goes flat, flung away from the foot */
  api.stamp = (x, z, r, v) => { for (const p of P) if (!p.down){ const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < r + p.L / 2) fell(p, dx / (d || 1) * v, dz / (d || 1) * v, true); } };
  function sound(k){ const a = ac(); if (!a) return; noise(.42, .3 * k, 3200, 'highpass'); noise(.28, .3 * k, 700); tone('sine', 120, 45, .2, .3 * k); for (const [f, d, v] of [[640, .5, .05], [1130, .38, .035], [1710, .3, .02]]) tone('triangle', f * (.96 + R() * .08), f * .94, d, v * k, .02 + R() * .05); }

  /* 特技分：同一片围栏五分钟内只算一次，全场 20 秒内只算一次（球场围网 js/13-thin.js 一起算） */
  let told = -1e9; const zone = new Map();
  function tell(z, text, pts){ const t = performance.now(); if (t - told > 20000 && t - (zone.has(z) ? zone.get(z) : -1e9) > 300000){ told = t; zone.set(z, t); addStunt(text, pts); } }
  api.kit = {sound, tell, LOW, RAM, WIDE, PUSH, BACK, AWAY, chip:o => toss(bits, Object.assign({bit:true, low:.05, spin:6 + R() * 10}, o))};
  /* ---------- a car against it: called from updateCar before it looks for walls ---------- */
  let sndT = 0;
  api.ram = (c, dt, inp) => {
    c.fenceT = Math.max(0, (c.fenceT || 0) - dt); api.over = false;
    const v = Math.hypot(c.vx, c.vz), reach = c.T.L / 2 + 1 + v * dt; if (!cell(c.x, c.z) && !cell(c.x + c.vx * dt, c.z + c.vz * dt)) return;
    if (c.air && c.y > groundAt(c.x, c.z) + RH){ api.over = true; return; }   /* over the top */
    const r = c.T.W / 2 + .1, got = new Set(), n = Math.max(1, Math.ceil(v * dt / .7));
    for (let k = 0; k <= n; k++) for (const [x, z] of carCircles(c, c.x + c.vx * dt * k / n, c.z + c.vz * dt * k / n, c.h)){ const l = cell(x, z); if (l) for (const p of l) if (!p.down && !got.has(p) && hit(p, x, z, r)) got.add(p); }
    if (!got.size) return; const mine = c === driving;
    if (v < RAM){
      /* leaning on it: held for a moment, then it goes over */
      const on = Math.abs(inp.thr) > .1; let go = false; for (const p of got){ p.push = on ? p.push + dt : 0; if (p.push > PUSH) go = true; }
      if (!go){ c.vx = c.vz = 0; return; }
    }
    const first = !(c.fenceT > 0), dir = inp.thr < 0 && v < RAM ? -1 : 1, bx = v < RAM ? Math.sin(c.h) * 3 * dir : c.vx, bz = v < RAM ? Math.cos(c.h) * 3 * dir : c.vz, near = Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < 160;
    if (v > WIDE) for (const p of [...got]) for (const q of [P[p.id - 1], P[p.id + 1]]) if (q && !q.down && Math.hypot(q.x - p.x, q.z - p.z) < LEN * 1.5) got.add(q);   /* a hard hit takes the panels next to it along */
    for (const p of got) fell(p, bx, bz, near);
    /* a light car feels it more; scraping along it costs a little per panel */
    const loss = first ? Math.min(.12, .035 + .05 / c.T.mass) : .012; c.vx *= 1 - loss; c.vz *= 1 - loss; c.fenceT = .5;
    if (!near) return; const pw = Math.min(1, .35 + v / 30), t = performance.now();
    if (t - sndT > 110){ sndT = t; sound(mine ? pw : pw * .4); }
    if (mine){ camShake = Math.max(camShake, first ? .3 + v / 45 : .22);
      if (first && v >= 6) tell([...got][0].id / 18 | 0, '撞开围栏', 60); }
  };
  /* ---------- every frame ---------- */
  let chk = 0; const fr = new THREE.Frustum(), sp = new THREE.Sphere(new THREE.Vector3(), 3);
  /* street trees and lamps that stand right on the line step aside, away from the road (once, after js/13-outskirts.js has set them on the ground) */
  let moved = false, see = 1;
  /* far off only the hedge is drawn: the railing and the stone are a few pixels there, and all round the campus they are most of the draws */
  function far(){ see = 0; const R = LOW() ? 200 : 300, c = camera.position; for (const b of api.blocks){ const q = b.m[0].geometry.boundingSphere, on = Math.hypot(q.center.x - c.x, q.center.y - c.y, q.center.z - c.z) - q.radius < R; if (b.m[1].visible !== on) b.m[1].visible = b.m[2].visible = on; } }
  function clear(){
    moved = true; const gap = 1.95;
    for (const set of knockSets) set.spots.forEach((o, i) => { if (o.hidden) return; const l = cell(o.x, o.z); if (!l) return; let q = null, d = 1e9; for (const p of l){ const dx = o.x - p.a[0], dz = o.z - p.a[1], u = dx * p.tx + dz * p.tz, w = dz * p.tx - dx * p.tz; if (u > -.4 && u < p.L + .4 && Math.abs(w) < Math.abs(d)){ d = w; q = p; } }
      if (!q || Math.abs(d) > 1.4) return; const to = d > .6 ? gap : -gap; o.x += -q.tz * (to - d); o.z += q.tx * (to - d); o.y = o.ty = groundAt(o.x, o.z); setKnock(set, i, !!o.down, 0, 1); });
  }
  function tick(dt){
    if (!moved && typeof OUT !== 'undefined' && OUT.ready && !AZ.flat) clear();
    if (mode !== 'naiwa'){ if (api.down) api.reset(); }
    if ((see += dt) > .3 && !AZ.flat) far();
    if (warm > 0) warm--; else if (moved && renderer.info.programs.length !== progs){ progs = renderer.info.programs.length; warm = 2; }
    tickPool(lumps, dt, AX); tickPool(rails, dt, AXR); tickPool(bits, dt, AX);
    /* other players' cars: they broke through on their own screen, so it falls here too */
    if (window.XNet && XNet.peers && mode === 'naiwa') for (const q of XNet.peers().values()){ const G = q.g; if (!G || !G.vis || !G.car) continue; const px = G.fx, pz = G.fz; G.fx = G.x; G.fz = G.z; if (px == null || !cell(G.x, G.z)) continue; const vx = (G.x - px) / Math.max(dt, .008), vz = (G.z - pz) / Math.max(dt, .008); for (const [x, z] of carCircles(G.car, G.x, G.z, G.h)) for (const p of cell(x, z) || []) if (!p.down && hit(p, x, z, G.car.T.W / 2)) fell(p, Math.max(-30, Math.min(30, vx)), Math.max(-30, Math.min(30, vz)), true); }
    if (!api.down) return;
    /* a lump that lies in the way is pushed along */
    if (typeof driving !== 'undefined' && driving){ const c = driving, v = Math.hypot(c.vx, c.vz); if (v > 3) for (const o of lumps.list) if (o.rest && o.t > .8 && Math.hypot(o.x - c.x, o.z - c.z) < c.R + .5){ o.rest = false; o.to = null; o.vx = c.vx * .8 + (R() - .5) * 4; o.vz = c.vz * .8 + (R() - .5) * 4; o.vy = 2 + v * .1; o.spin = 5; } }
    for (const p of P) if (p.down) p.t += dt;
    if ((chk += dt) < .5) return; chk = 0;
    const at = driving || nw; fr.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const p of P) if (p.down && p.t > BACK){ const d = Math.hypot(p.x - at.x, p.z - at.z); if (d < AWAY) continue; sp.center.set(p.x, p.y + 1, p.z); if (d < 400 && fr.intersectsSphere(sp)) continue; if (cars.some(c => Math.hypot(c.x - p.x, c.z - p.z) < c.R + 4)) continue; back(p); }
  }
  api.tick = tick;
  return api;
})();
