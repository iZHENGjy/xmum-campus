/* XMUM 校园漫游 · 地面、道路、湖、所有楼、植物、天空、打卡点、昼夜 */
'use strict';
/* ---------- weather state (driven by js/16-weather.js, applied in applyTime) and the surfaces that look wet after rain ---------- */
const wx = {rain:0, wet:0, target:0, storm:0, haze:0, cloud:0, flash:0};   /* storm / haze / cloud / flash: js/17-weather.js */
const wetMats = [];
function regWet(m, minR){ wetMats.push([m, m.color.clone(), m.roughness, minR]); return m; }

/* ---------- ground ---------- */
function flatPoly(pts, mat, y, smooth){
  const v = pts.map(p => new THREE.Vector2(p[0], -p[1]));
  const s = new THREE.Shape(); s.moveTo(v[0].x, v[0].y);
  if (smooth) s.splineThru(v.slice(1).concat([v[0]])); else v.slice(1).forEach(q => s.lineTo(q.x, q.y));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 14), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; scene.add(m);
  return {mesh:m, poly:s.getPoints(10).map(p => [p.x, -p.y])};
}
const pxPts = arr => arr.map(p => P(p[0], p[1]));
/* the flat land outside, with a hole where the campus height grid lies (js/08-campus.js); campusFlat fills the hole in black-hole mode */
const ground = new THREE.Mesh((() => { const s = new THREE.Shape([[-4000, -4000], [4000, -4000], [4000, 4000], [-4000, 4000]].map(p => new THREE.Vector2(...p))), {x0, x1, z0, z1} = CG;
  s.holes.push(new THREE.Path([[x0, -z0], [x1, -z0], [x1, -z1], [x0, -z1]].map(p => new THREE.Vector2(...p)))); return new THREE.ShapeGeometry(s); })(), regWet(M('#3c5f2e'), .6));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const campusFlat = new THREE.Mesh(new THREE.PlaneGeometry(CG.x1 - CG.x0, CG.z1 - CG.z0).rotateX(-Math.PI / 2).translate((CG.x0 + CG.x1) / 2, 0, (CG.z0 + CG.z1) / 2), regWet(flatMat('#466b33', 1), .55));
campusFlat.visible = false; campusFlat.receiveShadow = true; scene.add(campusFlat);
/* the woods on and round the back hill */
const FOREST = [[-480, -160], [-440, -250], [-300, -290], [-170, -270], [-112, -210], [-100, -130], [-120, -40], [-190, 40], [-265, 58], [-322, 0], [-360, -58], [-410, -112]];
/* the campus ground: the height grid itself. Cells that lie in one plane are joined into squares of 2, 4 or 8 (within 2 cm), what the A zone draws itself is left out, and a
   coarse dark sheet a little lower closes the hair-line gaps between squares of different size. Far away (campusLod, js/08-campus.js) a second set of squares takes over, true to 25 cm */
const campusLand = (() => {
  const {x0, z0, C, nx, nz, Y} = CG, col = new THREE.Color(), cs = ['#5b8f40', '#6a9d49', '#4d8236', '#3a6a2e', '#9c7450', '#4f7a3b', '#3f6f2f', '#2b5124'].map(c => new THREE.Color(c)), T = 32, group = new THREE.Group(), cw = new THREE.Color();
  const own = new Uint8Array(nx * nz), wood = new Float32Array(nx * nz), wild = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++){ const x = x0 + i * C, z = z0 + j * C, k = j * nx + i;
    if (x > -110 && x < 370 && z > -90) own[k] = AZ.cover(...CF.A.from(x, z)) > .03 ? 1 : 0;   /* the zone's own mesh covers all of that, also where the two shapes blend */
    const h = Y[k], hills = smooth01(12, 26, h) * smooth01(-90, -170, x); wood[k] = Math.max(hills, inPoly(x, z, FOREST) ? .8 : 0);
    /* past the hedge the ground takes the tones of the land outside (js/12-terrain.js), so the two meet without a line */
    if (inPoly(x, z, CG.edge)) continue; let d = 1e9; for (let q = 0, p = CG.edge.length - 1; q < CG.edge.length; p = q++) d = Math.min(d, segDist(x, z, CG.edge[p], CG.edge[q])); wild[k] = smooth01(0, 45, d); }
  const shade = (i, j) => { const k = j * nx + i, x = x0 + i * C, z = z0 + j * C, gx = (Y[k + (i < nx - 1 ? 1 : 0)] - Y[k - (i ? 1 : 0)]) / 8, gz = (Y[k + (j < nz - 1 ? nx : 0)] - Y[k - (j ? nx : 0)]) / 8, sl = Math.hypot(gx, gz);
    col.copy(cs[0]).lerp(cs[1], vnoise(x / 60 + 3, z / 60)).lerp(cs[2], vnoise(x / 23, z / 23 + 9) * .5).lerp(cs[3], wood[k] * .8).lerp(cs[4], smooth01(.5, .95, sl) * .35);
    if (wild[k]){ const h = Y[k]; cw.copy(cs[5]).lerp(cs[6], smooth01(.5, 6, h)).lerp(cs[7], smooth01(6, 32, h) * .8 + smooth01(.2, .45, sl) * .2).multiplyScalar(.82 + .32 * vnoise(x / 95 + 9.1, z / 95 - 4.7)); col.lerp(cw, wild[k]); } return [-gx, 1, -gz]; };
  const mat = regWet(M('#b4b4b4', {vertexColors:true, roughness:.95}), .6); group.userData.mat = mat;   /* js/18-gfx.js adds the grass */
  /* colour and slope at any point, for the A zone's own lawn: the same tones and the same light on both sides of the seam -> [r, g, b, gx, gz] */
  { const S = new Float32Array(nx * nz * 5), has = new Uint8Array(nx * nz); group.userData.shade = (x, z) => { const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / C)), fz = Math.max(0, Math.min(nz - 1.001, (z - z0) / C)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = [0, 0, 0, 0, 0];
      for (const [p, q, w] of [[i, j, (1 - u) * (1 - v)], [i + 1, j, u * (1 - v)], [i, j + 1, (1 - u) * v], [i + 1, j + 1, u * v]]){ const k = q * nx + p; if (!has[k]){ has[k] = 1; const n = shade(p, q); S.set([col.r * mat.color.r, col.g * mat.color.g, col.b * mat.color.b, -n[0], -n[2]], k * 5); } for (let e = 0; e < 5; e++) o[e] += S[k * 5 + e] * w; } return o; }; }
  const pos = [], nor = [], cl = [], parts = [];
  for (let tj = 0; tj < nz - 1; tj += T) for (let ti = 0; ti < nx - 1; ti += T){
    const idx = [], map = new Map(), v = (i, j) => { const k = j * nx + i; let q = map.get(k); if (q == null){ q = pos.length / 3; map.set(k, q); const n = shade(i, j), l = Math.hypot(...n); pos.push(x0 + i * C, own[k] ? campusRaw(x0 + i * C, z0 + j * C) - .04 : Y[k], z0 + j * C); nor.push(n[0] / l, n[1] / l, n[2] / l); cl.push(col.r, col.g, col.b); } return q; };
    let tol = .02;
    const quad = (i, j, n) => { const a = v(i, j), b = v(i + n, j), c = v(i, j + n), d = v(i + n, j + n); idx.push(a, c, b, b, c, d); };
    const flat = (i, j, n) => { if (i + n > nx - 1 || j + n > nz - 1) return false; const a = Y[j * nx + i], gx = (Y[j * nx + i + n] - a) / n, gz = (Y[(j + n) * nx + i] - a) / n;
      for (let q = 0; q <= n; q++) for (let p = 0; p <= n; p++){ const k = (j + q) * nx + i + p; if (own[k] || Math.abs(Y[k] - a - gx * p - gz * q) > tol) return false; } return true; };
    const split = (i, j, n) => { if (i >= nx - 1 || j >= nz - 1) return; if (n > 1 && flat(i, j, n)) return quad(i, j, n);
      if (n > 1){ const h = n / 2; split(i, j, h); split(i + h, j, h); split(i, j + h, h); split(i + h, j + h, h); return; }
      const k = j * nx + i; if (!(own[k] && own[k + 1] && own[k + nx] && own[k + nx + 1])) quad(i, j, 1); };
    for (let j = tj; j < tj + T; j += 8) for (let i = ti; i < ti + T; i += 8) split(i, j, 8);
    if (!idx.length) continue;
    const near = idx.length; tol = .25; split(ti, tj, T);
    parts.push({cell:campusCell(x0 + ti * C + 1, z0 + tj * C + 1), near:idx.slice(0, near), far:idx.slice(near)});
  }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); campusBatch(g, parts);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 6; group.add(m); }   /* last of the solid things, roads just before: what stands in front has covered most of it by then */
  { const S = 8, pos = [], idx = [], w = Math.floor((nx - 1) / S) + 1, h = Math.floor((nz - 1) / S) + 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){ let lo = 1e9; for (let q = -S; q <= S; q++) for (let p = -S; p <= S; p++){ const a = i * S + p, b = j * S + q; if (a >= 0 && b >= 0 && a < nx && b < nz) lo = Math.min(lo, Y[b * nx + a]); } pos.push(x0 + i * S * C, lo - 1, z0 + j * S * C); }
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++){ const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); group.add(new THREE.Mesh(g, M('#35552a', {roughness:1}))); }
  scene.add(group); AZ.meshes.push(group); return group;
})();

/* ---------- roads ---------- */
const asphalt = regWet(flatMat('#605e5a', 4), .28), paving = regWet(flatMat('#b9b4a9', 5), .32), pathMat = regWet(flatMat('#92886f', 6), .35), ringRoadMat = regWet(flatMat('#965d4d', 5), .3);
/* the real road network (© OpenStreetMap contributors, js/08-campus-data.js): Jalan and Persiaran Sunsuria round the campus, the campus roads, the drive in front of the
   A row, the paths, the brick path round the lake. The longest campus road comes first (students and pets walk along the others) */
const ROADS_W = CG.roads.map(r => ({id:r.id, kind:r.kind, w:r.w, m:r.kind === 'main' || r.kind === 'road' ? asphalt : r.kind === 'prom' ? paving : r.kind === 'lake' ? ringRoadMat : pathMat, lake:r.kind === 'lake', arc:r.kind === 'prom', p:r.p}))
  .sort((a, b) => (b.kind === 'road') - (a.kind === 'road') || b.p.length - a.p.length);
/* the axis walk from the front road to A3's stair (past the statue): drawn as two narrow paths with grass between them (js/09-azone.js); the bridge: part of the network, drawn by bridgeBuild() */
ROADS_W.push({w:16, m:paving, hide:true, p:[CF.A.to(AZ_AX, 262), CF.A.to(AZ_AX, 196)]}, {w:5.4, m:ringRoadMat, lake:true, hide:true, p:[[FUR.ax, FUR.az], [FUR.ax + FUR.dx * FUR.L, FUR.az + FUR.dz * FUR.L]]});
const ROAD_LATE = [], ROAD_SWAP = [];
const kerbMat = regWet(flatMat('#a39a8b', 3), .4);
const brickKerbMat = regWet(flatMat('#bdb6a8', 4), .4);
const KERBS = ROADS_W.filter(r => r.m === asphalt || (r.m === ringRoadMat && !r.hide)).map(r => ({w:r.w + (r.m === asphalt ? 2.6 : .7), m:r.m === asphalt ? kerbMat : brickKerbMat, deco:r.m !== asphalt, p:r.p}));
for (const r of ROADS_W) LK.paths.push({p:r.p, w:r.w, lake:r.lake || r.m === ringRoadMat, bowl:!r.hide, near:(x, z) => { const b = r.box || (r.box = r.p.reduce((q, [u, v]) => [Math.min(q[0], u), Math.min(q[1], v), Math.max(q[2], u), Math.max(q[3], v)], [1e9, 1e9, -1e9, -1e9])), far = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3])); if (far > 30) return far - r.w / 2;
  let d = 1e9; for (let i = 0; i < r.p.length - 1; i++) d = Math.min(d, segDist(x, z, r.p[i], r.p[i + 1])); return d - r.w / 2; }});   /* where the roads and paths really run (js/09-lakeside.js) */
let roadHidden = () => false;   /* (road, x, z): is this stretch left out because another surface lies there? */
(function buildRoads(){
  /* every road is one ribbon laid on the ground (black-hole mode swaps in a flat copy): a row of points across it every 4 m, mitred at the bends, a disc at each end where
     ways meet. On a side slope a stretch is also cut lengthwise, on lines counted from the middle: asphalt and kerb then share their heights instead of poking through each
     other. Far cells of campusLod() (js/08-campus.js) show a plain ribbon with a row every 12 m; one mesh per material (campusBatch) */
  const byMat = new Map(), cell = (mat, x, z) => { let m = byMat.get(mat); if (!m) byMat.set(mat, m = new Map()); const k = campusCell(x, z); let a = m.get(k); if (!a){ m.set(k, a = []); a.far = []; } return a; };
  /* one surface everywhere: a way is only drawn where nothing above it lies already. Order: carriageways, the drive in front of the A row, the lake walk, the paths; a way stops at the kerb of
     the one it runs into. The slabs, steps and walks of js/09-azone.js come before all of them. (The network itself, roadSegs and ROADS_W, stays whole) */
  const rank = r => r.m === asphalt ? 4 : r.arc ? 3 : r.m === ringRoadMat ? 2 : 1, segs = new Map(), SQ = 16;
  for (const r of ROADS_W) if (!r.hide) for (let i = 1; i < r.p.length; i++){ const s = {a:r.p[i - 1], b:r.p[i], h:r.w / 2, r, k:rank(r)}, e = s.h + 6; for (let v = Math.floor((Math.min(s.a[1], s.b[1]) - e) / SQ); v <= Math.floor((Math.max(s.a[1], s.b[1]) + e) / SQ); v++) for (let u = Math.floor((Math.min(s.a[0], s.b[0]) - e) / SQ); u <= Math.floor((Math.max(s.a[0], s.b[0]) + e) / SQ); u++){ const k = u * 4096 + v; let l = segs.get(k); if (!l) segs.set(k, l = []); l.push(s); } }
  const over = (x, z, r, in_, k0) => (segs.get(Math.floor(x / SQ) * 4096 + Math.floor(z / SQ)) || []).some(s => s.r !== r && s.k >= k0 && segDist(x, z, s.a, s.b) < s.h + in_(s));
  const LEFT_OUT = '590724';   /* the walk along the head of the stands: their own coping takes its place, only two loose ends would be left */
  const arc = ROADS_W.find(r => r.arc), arcEnd = (x, z) => Math.min(...[arc.p[0], arc.p[arc.p.length - 1]].map(q => Math.hypot(x - q[0], z - q[1])));
  const covered = (r, x, z) => { if (r.m === asphalt) return r.kind === 'road' && arcEnd(x, z) < 90 && arcEnd(x, z) > 12 && over(x, z, r, s => s.k === 3 ? -.3 : -99, 3);   /* the two ramps end at the edge of the drive */ if (r.id === LEFT_OUT) return true; if (r.arc && arcEnd(x, z) > 9) return AZ.paved(...CF.A.from(x, z), true); if (AZ.paved(...CF.A.from(x, z), r.arc)) return true; return over(x, z, r, s => s.r.m === asphalt ? .9 : 0, rank(r) + 1); };
  roadHidden = covered;
  const pieces = r => { const out = []; let cur = null, was = null;
    for (let i = 0; i < r.p.length - 1; i++){ const a = r.p[i], b = r.p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .5));
      for (let k = i ? 1 : 0; k <= n; k++){ const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], on = !covered(r, ...q);
        if (on){ if (!cur) out.push(cur = Object.assign({}, r, {p:[q], cut0:was != null || i + k > 0, cut1:false})); else if (k === n) cur.p.push(q); was = q; } else { if (cur){ if (was !== cur.p[cur.p.length - 1]) cur.p.push(was); cur.cut1 = true; cur = null; } was = q; } } }
    return out.filter(q => q.p.length > 1 && q.p.reduce((l, c, i) => i ? l + Math.hypot(c[0] - q.p[i - 1][0], c[1] - q.p[i - 1][1]) : 0, 0) > 1); };
  const overOther = (r, x, z) => (segs.get(Math.floor(x / SQ) * 4096 + Math.floor(z / SQ)) || []).some(s => s.k === 4 && s.r.id !== r.id && segDist(x, z, s.a, s.b) < s.h - .25);   /* a kerb inside another road's asphalt is left out */
  const disc = (mat, x, z, h, r0, r) => { if (r0){ const out = cell(mat, x, z), K = 16; for (let k = 0; k < K; k++){ const a = k / K * 6.28319, b = (k + 1) / K * 6.28319, at = (t, q) => [x + Math.cos(t) * q, z + Math.sin(t) * q], m = at((a + b) / 2, (r0 + h) / 2);
      if ((segs.get(Math.floor(m[0] / SQ) * 4096 + Math.floor(m[1] / SQ)) || []).some(s => s.k === (r.deco ? 2 : 4) && segDist(...m, s.a, s.b) < s.h - .1)) continue; out.push(...at(a, r0), ...at(b, h), ...at(a, h), ...at(a, r0), ...at(b, r0), ...at(b, h)); } return; }
    const out = cell(mat, x, z), y = groundRaw(x, z), K = h < 3 ? 10 : 16, rings = [0, 1, 2, 3].some(k => Math.abs(groundRaw(x + Math.cos(k * 1.57) * h, z + Math.sin(k * 1.57) * h) - y) > .05) ? Math.ceil(h / 2) : 1;
    if (h > 2) for (let k = 0; k < 6; k++){ const a = k * 1.0472, b = a + 1.0472; out.far.push(x, z, x + Math.cos(b) * h, z + Math.sin(b) * h, x + Math.cos(a) * h, z + Math.sin(a) * h); }
    for (let k = 0; k < K; k++){ const c0 = Math.cos(k / K * 6.28319), s0 = Math.sin(k / K * 6.28319), c1 = Math.cos((k + 1) / K * 6.28319), s1 = Math.sin((k + 1) / K * 6.28319);
      for (let q = 0; q < rings; q++){ const r0 = h * q / rings, r1 = h * (q + 1) / rings; out.push(x + c0 * r0, z + s0 * r0, x + c1 * r1, z + s1 * r1, x + c0 * r1, z + s0 * r1); if (q) out.push(x + c0 * r0, z + s0 * r0, x + c1 * r0, z + s1 * r0, x + c1 * r1, z + s1 * r1); } } };
  for (const r of KERBS.concat(ROADS_W)) if (!r.deco) for (let i = 0; i < r.p.length - 1; i++) roadSegs.push({a:r.p[i], b:r.p[i + 1], h:r.w / 2});   /* a kerb under a brick path is only drawn */
  const DRAW = [], SHOWN = ROADS_W.filter(r => !r.hide).flatMap(pieces);
  for (const r of SHOWN) if (r.m === asphalt || r.m === ringRoadMat) DRAW.push(Object.assign({}, r, {kerb:true, of:r, w:r.w + (r.m === asphalt ? 2.6 : .7), m:r.m === asphalt ? kerbMat : brickKerbMat, deco:r.m !== asphalt}));
  for (const r of DRAW.concat(SHOWN)){
    const h = r.w / 2, p = r.p, N = p.length, kerb = !!r.kerb, rim = !kerb ? 0 : r.deco ? h - .42 : h - 1.6, sunk = kerb && !r.deco;
    const dir = i => { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) || 1; return [(p[i + 1][0] - p[i][0]) / l, (p[i + 1][1] - p[i][1]) / l]; }, loop = Math.hypot(p[0][0] - p[N - 1][0], p[0][1] - p[N - 1][1]) < .1;
    /* the normal at each point, for the piece before and the piece after it (two different ones, and a disc, where the bend is too sharp to mitre) */
    const nb = [], na = [];
    for (let i = 0; i < N; i++){ const d0 = i ? dir(i - 1) : loop ? dir(N - 2) : dir(0), d1 = i < N - 1 ? dir(i) : loop ? dir(0) : d0, c = d0[0] * d1[0] + d0[1] * d1[1];
      if (c < .5){ nb.push([-d0[1], d0[0]]); na.push([-d1[1], d1[0]]); disc(r.m, ...p[i], h, rim, r); }
      else { const mx = -d0[1] - d1[1], mz = d0[0] + d1[0], l2 = 2 / (mx * mx + mz * mz); nb.push([mx * l2, mz * l2]); na.push(nb[i]); } }
    const cols = [-h]; for (let o = -Math.floor((h - .3) / 2) * 2; o < h - .3; o += 2) if (!rim || Math.abs(o) > rim) cols.push(o); cols.push(h);
    for (let i = 0; i < N - 1; i++){
      const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), n = Math.max(1, Math.ceil(l / 4)), A = na[i], B = nb[i + 1];
      const pt = (t, o) => [p[i][0] + (p[i + 1][0] - p[i][0]) * t + (A[0] + (B[0] - A[0]) * t) * o, p[i][1] + (p[i + 1][1] - p[i][1]) * t + (A[1] + (B[1] - A[1]) * t) * o];
      for (let k = 0; k < n; k++){ const t0 = k / n, t1 = (k + 1) / n, G = (t, o) => groundRaw(...pt(t, o)), ya = G(t0, h), yb = G(t0, -h), yc = G(t1, h), yd = G(t1, -h);
        const fine = Math.abs(ya + yd - yb - yc) > .06 || Math.abs((ya + yb) / 2 - G(t0, 0)) > .03 || Math.abs((yc + yd) / 2 - G(t1, 0)) > .03, us = fine ? cols : [-h, h], out = cell(r.m, ...pt(t0, 0));
        const strip = (u, v) => sunk && [[t0, u], [t0, v], [t1, u], [t1, v]].every(q => overOther(r, ...pt(...q))) ? 0 : out.push(...pt(t0, v), ...pt(t1, u), ...pt(t0, u), ...pt(t0, v), ...pt(t1, v), ...pt(t1, u));
        if (rim){ strip(-h, -rim); strip(rim, h); } else for (let j = 0; j < us.length - 1; j++) strip(us[j], us[j + 1]); }
    }
    /* the far ribbon: from one kept point to the next, 12 m or a bend apart */
    if (!(rim && r.deco)) for (let i = 0; i < N - 1;){ let e = i + 1, l = Math.hypot(p[e][0] - p[i][0], p[e][1] - p[i][1]); const d0 = dir(i);
      while (e < N - 1 && l < 12 && nb[e] === na[e]){ const d = dir(e); if (d[0] * d0[0] + d[1] * d0[1] < .94) break; l += Math.hypot(p[e + 1][0] - p[e][0], p[e + 1][1] - p[e][1]); e++; }
      { const A = na[i], B = nb[e], n = Math.max(1, Math.round(l / 12)), o = cell(r.m, ...p[i]).far, at = (t, s) => [p[i][0] + (p[e][0] - p[i][0]) * t + (A[0] + (B[0] - A[0]) * t) * s, p[i][1] + (p[e][1] - p[i][1]) * t + (A[1] + (B[1] - A[1]) * t) * s];
        for (let k = 0; k < n; k++){ const a = k / n, b = (k + 1) / n; o.push(...at(a, h), ...at(b, -h), ...at(a, -h), ...at(a, h), ...at(b, h), ...at(b, -h)); } }
      i = e; }
    if (!loop) for (const [q, c] of [[p[0], r.cut0], [p[N - 1], r.cut1]]) if (!c) disc(r.m, ...q, h, rim, r);
  }
  /* two carriageways side by side with hardly any room between their kerbs: no hair of grass, the strip is paved right across (a paved island where they part) */
  for (const r of ROADS_W) if (!r.hide && r.m === asphalt){ let last = null;
    for (let i = 1; i < r.p.length; i++){ const a = r.p[i - 1], b = r.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, n = Math.max(1, Math.round(l / 2));
      for (let k = 0; k < n; k++){ const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; let best = null, bd = 1e9;
        for (const s of segs.get(Math.floor(x / SQ) * 4096 + Math.floor(z / SQ)) || []) if (s.r !== r && s.k === 4 && s.r.id > r.id){ const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], m = Math.hypot(dx, dz) || 1; if (Math.abs(dx * ux + dz * uz) / m < .9) continue; const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (m * m))), q = [s.a[0] + dx * t, s.a[1] + dz * t], d = Math.hypot(x - q[0], z - q[1]), gap = d - s.h - r.w / 2; if (gap > 1.9 && gap < 4.6 && d < bd){ bd = d; best = [q, s, d]; } }
        let cur = null; if (best){ const [q, s, d] = best, vx = (q[0] - x) / d, vz = (q[1] - z) / d, e0 = r.w / 2 + .9, e1 = d - s.h - .9; cur = [x + vx * e0, z + vz * e0, x + vx * e1, z + vz * e1, s.r.id, vx, vz]; }
        if (cur && last && last[4] === cur[4] && last[5] * cur[5] + last[6] * cur[6] > .7){ const o = cell(kerbMat, x, z), q = [last[0], last[1], cur[2], cur[3], cur[0], cur[1], last[0], last[1], last[2], last[3], cur[2], cur[3]]; o.push(...q); o.far.push(...q); }
        last = cur; } } }
  /* where the ground folds under a piece of road the grass would show through: those bits get a patch cut along the squares of the ground grid (and their diagonals), which folds on the same lines.
     The piece itself stays, so no hair-line gap opens beside a patch */
  const MIX = []; for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4 - a; b++) MIX.push([a / 4, b / 4, (4 - a - b) / 4]);
  const cut = (P, a, b, c) => { const out = []; for (let i = 0, j = P.length - 1; i < P.length; j = i++){ const p = P[j], q = P[i], u = a * p[0] + b * p[1] - c, v = a * q[0] + b * q[1] - c; if ((u >= 0) !== (v >= 0)){ const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } if (v >= 0) out.push(q); } return out; };
  const fit = xz => { const out = xz.slice(), C = CG.C;
    for (let t = 0; t < xz.length; t += 6){ const [ax, az, bx, bz, cx, cz] = xz.slice(t, t + 6), ya = groundRaw(ax, az), yb = groundRaw(bx, bz), yc = groundRaw(cx, cz);
      if (!MIX.some(([p, q, r]) => ya * p + yb * q + yc * r < groundRaw(ax * p + bx * q + cx * r, az * p + bz * q + cz * r) - .022)) continue;
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), under = ([x, z]) => { const p = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, q = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det; return groundRaw(x, z) - ya * p - yb * q - yc * (1 - p - q); };
      const T = [[ax, az], [bx, bz], [cx, cz]], i0 = Math.floor((Math.min(ax, bx, cx) - CG.x0) / C), i1 = Math.floor((Math.max(ax, bx, cx) - CG.x0) / C), j0 = Math.floor((Math.min(az, bz, cz) - CG.z0) / C), j1 = Math.floor((Math.max(az, bz, cz) - CG.z0) / C);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++){ const x = CG.x0 + i * C, z = CG.z0 + j * C, sq = cut(cut(cut(cut(T, 1, 0, x), -1, 0, -x - C), 0, 1, z), 0, -1, -z - C); if (sq.length < 3) continue;
        for (const s of [1, -1]){ const P = cut(sq, s, s, s * (x + z + C)); if (P.length < 3 || !P.some(p => under(p) > .02)) continue; for (let k = 1; k < P.length - 1; k++) if (Math.abs((P[k][0] - P[0][0]) * (P[k + 1][1] - P[0][1]) - (P[k][1] - P[0][1]) * (P[k + 1][0] - P[0][0])) > 1e-4) out.push(...P[0], ...P[k], ...P[k + 1]); } } }
    return out; };
  /* a hair of height between the materials, so that nothing flickers where one still runs under another */
  const LIFT = new Map([[pathMat, .03], [kerbMat, .036], [brickKerbMat, .036], [paving, .042], [ringRoadMat, .046], [asphalt, .052]]);
  for (const [mat, cells] of byMat){ const flat = [], lift = [], nor = [], parts = [];
    for (const [cl, near] of cells){ const part = {cell:cl, near:[], far:[]}; parts.push(part);
      for (const kind of [near, near.far]){ const isFar = kind !== near, xz = isFar ? kind : fit(kind), up = isFar ? .28 + LIFT.get(mat) : LIFT.get(mat), map = new Map(), out = isFar ? part.far : part.near;
        for (let i = 0; i < xz.length; i += 2){ const x = xz[i], z = xz[i + 1], key = Math.round(x * 400) * 2097152 + Math.round(z * 400); let v = map.get(key);
          if (v == null){ map.set(key, v = flat.length / 3); const gx = (groundRaw(x + 1.5, z) - groundRaw(x - 1.5, z)) / 3, gz = (groundRaw(x, z + 1.5) - groundRaw(x, z - 1.5)) / 3, l = Math.hypot(gx, 1, gz); flat.push(x, up, z); lift.push(x, groundRaw(x, z) + up, z); nor.push(-gx / l, 1 / l, -gz / l); }
          out.push(v); } } }
    const g = new THREE.BufferGeometry(), attr = new THREE.Float32BufferAttribute(lift, 3); g.setAttribute('position', attr); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); AZ.roads.push({attr, flat:new Float32Array(flat), lift:new Float32Array(lift)}); campusBatch(g, parts);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = mat === asphalt ? 4 : 5; scene.add(m);
  }
})();
function segDist(x, z, a, b){
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}
(function dashes(){
  const spots = [];
  for (const r of ROADS_W){
    if (r.kind !== 'road') continue; let acc = 4;   /* the big roads outside are one-way pairs */
    for (let i = 0; i < r.p.length - 1; i++){
      const [x0, z0] = r.p[i], [x1, z1] = r.p[i + 1], l = Math.hypot(x1 - x0, z1 - z0), h = Math.atan2(x1 - x0, z1 - z0);
      for (; acc < l; acc += 8){ const x = x0 + (x1 - x0) * acc / l, z = z0 + (z1 - z0) * acc / l; if (r.id === '496741' && x > 374 && x < 506) continue;   /* red brick there, js/09-b1.js */
        if (roadHidden(r, x, z)) continue;
        if (r.id === '852032'){ const t = Math.atan2(x + 236.2, z - 8.3), q = Math.hypot(x + 236.2, z - 8.3); if (q < IAEC.RF + 20 && t < Math.max(IAEC.L0, IAEC.L1) + .02 && t > Math.min(IAEC.L0, IAEC.L1) - .02) continue; }   /* the paved court of the exchange centre */
        const ux = (x1 - x0) / l, uz = (z1 - z0) / l; spots.push([x, z, h, Math.atan((groundRaw(x + ux * 1.5, z + uz * 1.5) - groundRaw(x - ux * 1.5, z - uz * 1.5)) / 3)]); } acc -= l;
    }
  }
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(.22, 3).rotateX(-Math.PI / 2), flatMat('#f1ede4', 8), spots.length);
  const E = new THREE.Euler(); spots.forEach(([x, z, h, t], i) => { _cm.compose(_cp.set(x, groundRaw(x, z) + .06, z), _cq2.setFromEuler(E.set(-t, h, 0, 'YXZ')), _cs.set(1, 1, 1)); im.setMatrixAt(i, _cm); });
  im.frustumCulled = false; im.receiveShadow = true; scene.add(im); AZ.meshes.push(im);
})();
/* is this point on a road, or within pad of one? Stretches of road are kept by 32 m squares (there are 5000 of them, and planting asks 30,000 times) */
const onRoad = (() => {
  const Q = 32, M = 12, sq = new Map(); let n = 0;
  return (x, z, pad) => {
    for (; n < roadSegs.length; n++){ const s = roadSegs[n], r = s.h + M; for (let j = Math.floor((Math.min(s.a[1], s.b[1]) - r) / Q); j <= Math.floor((Math.max(s.a[1], s.b[1]) + r) / Q); j++) for (let i = Math.floor((Math.min(s.a[0], s.b[0]) - r) / Q); i <= Math.floor((Math.max(s.a[0], s.b[0]) + r) / Q); i++){ const k = i * 4096 + j; let a = sq.get(k); if (!a) sq.set(k, a = []); a.push(s); } }
    const l = pad > M ? roadSegs : sq.get(Math.floor(x / Q) * 4096 + Math.floor(z / Q)); return !!l && l.some(s => segDist(x, z, s.a, s.b) < s.h + pad); };
})();

/* the apron at the mouth of the underground car park (js/09-azone.js): the drive leaves the sunken floor where the slope's own ground and the campus grid meet, so one sheet is laid over both */
(function apron(){
  const N = AZ.NOTCH, x0 = N.x1 - 3.8, z0 = N.z0 + .7, nx = 13, nz = Math.round((N.z1 - N.z0 - 1.4) / .8), pos = [], idx = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++){ const [x, z] = CF.A.to(x0 + i * .8, z0 + j * .8); let y = -99; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, campusRaw(x + a, z + b), gridY(x + a, z + b)); pos.push(x, y + (i ? .1 : 0), z); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++){ const a = j * (nx + 1) + i, c = a + nx + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, asphalt); m.receiveShadow = true; scene.add(m); AZ.meshes.push(m);
})();

/* ---------- lakes ---------- */
const waterMat = M('#4f877a', {roughness:.18, metalness:.15, polygonOffset:true, polygonOffsetFactor:-9, polygonOffsetUnits:-36, side:THREE.DoubleSide});
const rimMat = flatMat('#b3a791', 7);
const lakeInfo = {name:'中心湖', tag:'景观', desc:'就是芙蓉湖：一大片水，中间横着一座木桥。北边是 LY 宿舍区，南边是教学楼，西头是音乐岛。', spawn:[232, 6, Math.PI]};
const lakeRims = [];
inFrame(CF_HERE, lakeBuild, WATER_Y - .1);   /* js/09-lakeside.js, drawn with the water at .1 */
addLabel('中心湖', 245, 6, -80, true);

/* low-poly helpers for curved stonework and stepped lawns (all end up in one vertex-coloured mesh per feature) */
function quadGeo(a, b, c, e, col){ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...e], 3)); g.computeVertexNormals(); return geoTint(g, col); }
/* ring sector with a flat top at height y1 and a riser on its inner edge from y0 (angles in radians, measured from +x toward +z) */
function arcStep(list, cx, cz, r0, r1, a0, a1, y0, y1, top, riser, seg){
  for (let i = 0; i < seg; i++){
    const b0 = a0 + (a1 - a0) * i / seg, b1 = a0 + (a1 - a0) * (i + 1) / seg, c0 = Math.cos(b0), s0 = Math.sin(b0), c1 = Math.cos(b1), s1 = Math.sin(b1);
    list.push(quadGeo([cx + c0 * r0, y1, cz + s0 * r0], [cx + c0 * r1, y1, cz + s0 * r1], [cx + c1 * r1, y1, cz + s1 * r1], [cx + c1 * r0, y1, cz + s1 * r0], top),
      quadGeo([cx + c0 * r0, y0, cz + s0 * r0], [cx + c0 * r0, y1, cz + s0 * r0], [cx + c1 * r0, y1, cz + s1 * r0], [cx + c1 * r0, y0, cz + s1 * r0], riser));
  }
}

inFrame(CF_HERE, bridgeBuild, WATER_Y - .1);

inFrame(CF_HERE, () => structBlock(islandBuild), WATER_Y - .1);

/* ---------- 一主四从: A1–A5 ---------- */
const sideDesc = '"一主四从"里的"从"楼之一：讲堂、课室、电脑室和实验室都在这几栋。';
inFrame(CF.A, () => {   /* drawn in the A zone's own frame, on the level top */
/* The four side blocks stand on an arc that opens toward the lawn, each one turned to face its centre. Angles, spacing and size are the real ones (OpenStreetMap
   footprints: A1 -18 degrees, A2 -9, A4 +12.5, A5 +20.6 from A3's axis, about 56 m square); fanBlock() is in js/09-ablocks.js. ghost: the box each one had while the
   scenery was scattered, so no tree or lamp elsewhere on the campus moves (LATE_COLS in js/00-core.js). */
fanBlock({name:'A1', tag:'教学', desc:sideDesc + '它在最西端，紧挨陈华春音乐厅。', floors:6, xz:[-56.1, 109.4], rot:-18.5, ghost:{px:900, py:640, wp:95, dp:85, rot:18}});
fanBlock({name:'A2', tag:'教学', desc:sideDesc, floors:6, xz:[15.6, 91.8], rot:-9.5, ghost:{px:1015, py:602, wp:100, dp:85, rot:8}});
const a3Info = {name:'A3 百姓大楼', tag:'主楼', floors:9,
  desc:'九层的百姓大楼，是"一主四从"主楼群正中间的主楼，正对正门。图书馆就在这里，2023 年 5 月试开放，可藏书 100 多万册，座位 2000 多个。上面几层是招生、财务等办公室。'};
const a3s = newStruct(a3Info);
/* A3 as it stands: a two-storey arcaded base, in front of it six tall round columns on a curved porch above the wide steps, and the main block on top */
building({arcade:'deep', portico:{w:36, h:13.4, curve:3.4, r:2.1, steps:false}, flat:true, wash:{}, struct:a3s, px:1155, py:575, wp:140, dp:115, floors:2, info:a3Info, label:false, variant:1, plaque:{text:'百姓大楼', w:5.6, y:15.15, z:43.32}});
/* the seven-storey body with its tall piers and a terrace on top, then the two upper floors set back under the two tiers of eaves; the roof is open in the middle (a court) */
building({struct:a3s, px:1155, py:574.5, wp:124, dp:114, floors:7, flat:true, wallMat:a3Mat, relief:false, info:a3Info, label:false, noCollide:true, wash:{}, extra:a3Piers(74.4, 68.4, 8.4, 27.6)});
const a3t = building({struct:a3s, px:1155, py:574.5, wp:108, dp:98, court:true, floors:9, wallMat:a3Mat, relief:false, info:a3Info, label:'A3 百姓大楼', roofH:9, over:5.4, roofCut:.52, noCollide:true, waist:[8], waistOver:5.6, eaveLight:true, wash:{top:'blue'}});
fanBlock({name:'A4', tag:'教学', desc:sideDesc, floors:6, xz:[193, 97.4], rot:12.5, ghost:{px:1295, py:580, wp:110, dp:85, rot:0}});
fanBlock({name:'A5', tag:'教学', desc:sideDesc + '再往东走就是 B1 和运动场。', floors:6, xz:[262, 119], rot:20.6, ghost:{px:1425, py:585, wp:110, dp:85, rot:-3}});
}, AZ_BASE + AZ.H);
/* 陈华春音乐厅 (Tan Hua Choon Auditorium) is built in js/45-auditorium.js, after the scenery is placed; until then this box keeps trees off its place */
const AUDI_GHOST = inFrame(CF.AUDI, () => addBox(-99, 141.6, 24, 20, -18 * D2R));
const iaec = {name:'国际学术交流中心', tag:'交流', desc:'International Academic Exchange Centre，2024 年启用。五层，有 134 间客房、中餐厅、西餐厅和咖啡吧。'};
inFrame(CF_HERE, () => iaecBuild(iaec), campusRaw(-212, 114));   /* js/09-iaec.js */

/* The A row has no links between its blocks: the one covered walk (连廊) runs from the back of A3 down to the lake, see js/09-azone.js. The only entries in ROW_LINKS are the walk along the front of the exchange centre (js/09-iaec.js). */

/* Phase 2 */
const p2 = {name:'研究生研究中心（二期）', tag:'二期', desc:'平面图上用红色虚线圈出的二期项目，标注为研究生研究中心（Postgraduate Research Centre）。', spawn:[-480, 60, 0]};
[[175,295,-10],[160,392,0],[300,430,15],[392,485,-20],[190,492,10],[440,578,0],[420,668,10]].forEach(([px, py, r], i) =>
  inFrame(CF['P' + i], () => building({arcade:true, px, py, rot:r, wp:80, dp:70, floors:4, roof:'#a8552f', info:p2, label:i === 2 ? '研究生研究中心（二期）' : false, minor:true})));
p2.spawn = [-438, -10, Math.PI];   /* on its service road, in front of the middle block */

/* LY dorm towers + LY3 dining */
const lyDesc = '校内宿舍楼。十字形平面的高层塔楼，房间带独立卫浴。';
[['LY6',820,95],['LY7',945,95],['LY8',1200,90],['LY9',1340,90],['LY2',975,190],['LY4',1200,175],['LY5',1320,178]].forEach(([n, px, py]) =>
  inFrame(CF[n], () => crossB({name:n, tag:'宿舍', desc:lyDesc, px, py, rot:{LY5:45, LY9:45}[n] || 38, placeRot:0, ap:64, tp:22, bp:64, floors:16, variant:2, roof:'#c24d2a', minor:true, brick:4, crown:true, digit:+n.slice(2)})));
inFrame(CF.LY1, () => crossB({name:'LY1', tag:'LY 区', desc:'LY 区的一栋。官网的住宿页没有列出它的用途。', px:870, py:205, rot:24, placeRot:0, ap:64, tp:22, bp:64, floors:16, variant:2, roof:'#c24d2a', minor:true, brick:4, crown:true, digit:1}));
inFrame(CF_HERE, () => { ly3Build(); xmumBuild(); }, campusRaw(60, -292.9));   /* js/09-lakeside.js */

/* D dorms around D6 dining (js/09-dzone.js) */
dzoneBuild(); inFrame(CF.D6, d6Build);

/* B1, courts, field */
inFrame(CF.B1, () => { b1Build({name:'B1 学生活动中心', tag:'活动', floors:5, px:1700, py:400, ghost:{wp:190, dp:88},   /* js/09-b1.js. ghost: the old block, it stands in while the scenery is placed */
  desc:'五层的学生活动中心。三楼有室内运动中心、健身房和游泳池；楼里还有课室、电脑室、学生服务大厅、自习区、中医诊所、超市、面包店和餐厅。'});
b1Ground(); });
[B1.x, B1.z] = [CF.B1.nx, CF.B1.nz];
const courtsInfo = {name:'户外球场', tag:'运动', desc:'Outdoor Courts：五人足球、网球、排球、篮球。'};
/* sports kit shared by the courts and the field: one net material (a see-through mesh texture), white frames and posts merged per place, floodlight heads.
   Posts, poles and hoops collide; they are switched on after the scenery is scattered (LATE_COLS), and js/15-props.js clears any tree or lamp there. */
const SPORT_HEADS = [];
function lateSolid(x, z, r){ const c = addCircle(x, z, r); c.dead = true; LATE_COLS.push([c, undefined, curStruct || {cols:[]}]); LATE_SOLIDS.push([x, z, r + .4]); }
const sportNetMat = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  g.strokeStyle = '#f5f5f0'; g.lineWidth = 5; g.strokeRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  /* translucent rather than alpha-tested: up close the mesh shows, further off the mipmaps blend it into a light veil instead of letting it vanish */
  return new THREE.MeshStandardMaterial({map:t, transparent:true, opacity:.95, depthWrite:false, side:THREE.DoubleSide, roughness:.8});
})();
/* a net panel through four corners (a, b along the top, c, e below them), UVs in 12 cm cells */
function netQuad(list, a, b, c, e){
  const g = new THREE.BufferGeometry(), w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / .12, h = Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) / .12;
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...e, ...c, ...a, ...c, ...b], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, h, 0, 0, w, 0, 0, h, w, 0, w, h], 2)); g.computeVertexNormals(); list.push(g);
}
inFrame(CF.COURTS, function(){
  const [x, z] = P(1700, 512), w = S(190), d = S(85);
  /* the surface, painted in metres: green run-off, a futsal pitch, two basketball courts, two tennis courts and a volleyball court, all running north-south */
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d');
  g.scale(1024 / w, 512 / d); g.fillStyle = '#3a6650'; g.fillRect(0, 0, w, d);
  const cz = d / 2;
  g.strokeStyle = '#f4f1ea'; g.lineWidth = .14;
  const rect = (cx, hw, hl, col) => { g.fillStyle = col; g.fillRect(cx - hw, cz - hl, hw * 2, hl * 2); };
  const out = (cx, hw, hl) => g.strokeRect(cx - hw, cz - hl, hw * 2, hl * 2);
  const hl = (cx, hw, zz) => { g.beginPath(); g.moveTo(cx - hw, zz); g.lineTo(cx + hw, zz); g.stroke(); };
  const arc = (cx, zz, r, a0, a1) => { g.beginPath(); g.arc(cx, zz, r, a0, a1); g.stroke(); };
  const C = {futsal:-45.1, bb1:-24.2, bb2:-4.8, t1:14.2, t2:32.8, vb:49.3};   /* centres, metres east of the middle */
  const X = k => C[k] + w / 2;
  /* futsal 18 x 36, centre circle, penalty arcs */
  rect(X('futsal'), 10.5, 20, '#2c5878'); rect(X('futsal'), 9, 18, '#33668a'); out(X('futsal'), 9, 18); hl(X('futsal'), 9, cz); arc(X('futsal'), cz, 3, 0, 7);
  arc(X('futsal'), cz - 18, 6, 0, Math.PI); arc(X('futsal'), cz + 18, 6, Math.PI, Math.PI * 2);
  /* basketball 15 x 28: key, free-throw circle, three-point line, centre circle */
  for (const k of ['bb1', 'bb2']){
    rect(X(k), 9, 16, '#7f3e2e'); rect(X(k), 7.5, 14, '#934a35'); out(X(k), 7.5, 14); hl(X(k), 7.5, cz); arc(X(k), cz, 1.8, 0, 7);
    for (const s of [-1, 1]){
      const bz = cz + s * 14, kz = s < 0 ? bz : bz - 5.8;
      g.fillStyle = '#763627'; g.fillRect(X(k) - 2.45, kz, 4.9, 5.8); g.strokeRect(X(k) - 2.45, kz, 4.9, 5.8);
      arc(X(k), bz - s * 5.8, 1.8, s < 0 ? 0 : Math.PI, s < 0 ? Math.PI : Math.PI * 2);
      g.beginPath(); g.moveTo(X(k) - 6.6, bz); g.lineTo(X(k) - 6.6, bz - s * 1.6);
      if (s < 0) g.arc(X(k), bz + 1.6, 6.6, Math.PI, 0, true); else g.arc(X(k), bz - 1.6, 6.6, Math.PI, 0, false);
      g.lineTo(X(k) + 6.6, bz); g.stroke();
    }
  }
  /* tennis: doubles 10.97 x 23.77 with singles lines and service boxes, on a green court inside a blue surround */
  for (const k of ['t1', 't2']){
    rect(X(k), 8.6, 17.5, '#284f66'); rect(X(k), 5.49, 11.89, '#33664d'); out(X(k), 5.49, 11.89); out(X(k), 4.11, 11.89);
    hl(X(k), 4.11, cz - 6.4); hl(X(k), 4.11, cz + 6.4); g.beginPath(); g.moveTo(X(k), cz - 6.4); g.lineTo(X(k), cz + 6.4); g.stroke();
    for (const s of [-1, 1]){ g.beginPath(); g.moveTo(X(k), cz + s * 11.89); g.lineTo(X(k), cz + s * 11.6); g.stroke(); }
  }
  /* volleyball 9 x 18 with attack lines */
  rect(X('vb'), 6.5, 12, '#8c5432'); rect(X('vb'), 4.5, 9, '#a3653a'); out(X('vb'), 4.5, 9); hl(X('vb'), 4.5, cz); hl(X('vb'), 4.5, cz - 3); hl(X('vb'), 4.5, cz + 3);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({map:t, roughness:.85, polygonOffset:true, polygonOffsetFactor:-8, polygonOffsetUnits:-32}));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .06, z); m.receiveShadow = true; scene.add(m);
  m.userData.info = courtsInfo; pickables.push(m); footprints.push({t:2, x, z, w, d, rot:0, color:'#3a6650'});
  /* the kit: futsal goals, basketball hoops, tennis and volleyball nets, four floodlight masts */
  const kit = [], nets = [], heads = [], W = '#f2f0ea', STEEL = '#5f666d';
  const post = (px, pz, h, r, col) => kit.push(geoTint(new THREE.CylinderGeometry(r, r * 1.15, h, 8).translate(px, h / 2, pz), col || STEEL));
  const bar = (a, b, r, col) => kit.push(geoTint(rodGeo(r, r, a, b, 6), col || W));
  for (const s of [-1, 1]){
    /* futsal goal 3 x 2, 1 m deep */
    const gz = z + s * 18, fx = x + C.futsal, back = gz + s * 1;
    for (const sx of [-1.5, 1.5]){ bar([fx + sx, 0, gz], [fx + sx, 2, gz], .05); bar([fx + sx, 0, back], [fx + sx, 1.2, back], .03); bar([fx + sx, 2, gz], [fx + sx, 1.2, back], .03); bar([fx + sx, 0, gz], [fx + sx, 0, back], .03); }
    bar([fx - 1.5, 2, gz], [fx + 1.5, 2, gz], .05); bar([fx - 1.5, 1.2, back], [fx + 1.5, 1.2, back], .03); bar([fx - 1.5, 0, back], [fx + 1.5, 0, back], .03);
    netQuad(nets, [fx - 1.5, 1.2, back], [fx + 1.5, 1.2, back], [fx + 1.5, 0, back], [fx - 1.5, 0, back]);
    netQuad(nets, [fx - 1.5, 2, gz], [fx + 1.5, 2, gz], [fx + 1.5, 1.2, back], [fx - 1.5, 1.2, back]);
    for (const sx of [-1.5, 1.5]) netQuad(nets, [fx + sx, 2, gz], [fx + sx, 1.2, back], [fx + sx, 0, back], [fx + sx, 0, gz]);
    /* basketball: pole behind the baseline, arm, backboard with its target square, orange ring */
    for (const k of ['bb1', 'bb2']){
      const bx = x + C[k], pz = z + s * 15.4, bz = z + s * 13.2;
      post(bx, pz, 3.4, .1, '#2d5d8a'); bar([bx, 3.3, pz], [bx, 3.3, bz + s * .05], .07, '#2d5d8a');
      kit.push(geoTint(new THREE.BoxGeometry(1.8, 1.05, .05).translate(bx, 3.55, bz), W), geoTint(new THREE.BoxGeometry(.6, .45, .06).translate(bx, 3.3, bz), '#c0392b'), geoTint(new THREE.BoxGeometry(.5, .35, .07).translate(bx, 3.31, bz), W));
      kit.push(geoTint(new THREE.TorusGeometry(.23, .02, 4, 14).rotateX(Math.PI / 2).translate(bx, 3.05, bz - s * .28), '#e8702a'));
      lateSolid(bx, pz, .18);
    }
  }
  /* nets across the middle: tennis (0.91 m, white band on top) and volleyball (top at 2.43 m) */
  for (const [k, hw, top, h] of [['t1', 6.4, 1.07, .95], ['t2', 6.4, 1.07, .95], ['vb', 5.4, 2.43, 1]]){
    const nx = x + C[k];
    for (const s of [-1, 1]){ post(nx + s * hw, z, top + .05, .05); lateSolid(nx + s * hw, z, .12); }
    netQuad(nets, [nx - hw, top - .06, z], [nx + hw, top - .06, z], [nx + hw, top - h, z], [nx - hw, top - h, z]);
    kit.push(geoTint(new THREE.BoxGeometry(hw * 2, .06, .03).translate(nx, top - .03, z), W));
  }
  /* floodlights on the four corners, heads turned toward the courts (they glow with the street lamps) */
  for (const sx of [-1, 1]) for (const sz of [-1, 1]){
    const px = x + sx * (w / 2 + 1.2), pz = z + sz * (d / 2 + 1.2), ry = Math.atan2(-sx, -sz), fx = Math.sin(ry), fz = Math.cos(ry);
    kit.push(geoTint(new THREE.CylinderGeometry(.12, .2, 11, 8).translate(px, 5.5, pz), STEEL), geoTint(geoAt(new THREE.BoxGeometry(2.2, .12, .12), px + fx * .1, 11, pz + fz * .1, 0, ry, 0), STEEL));
    for (const o of [-.7, 0, .7]) heads.push(geoAt(new THREE.BoxGeometry(.55, .4, .18), px + fx * .25 + fz * o, 11.25, pz + fz * .25 - fx * o, 0, ry, 0));
    lateSolid(px, pz, .3);
  }
  const km = new THREE.Mesh(geoMerge(kit), decoMat); km.castShadow = true; km.receiveShadow = true; scene.add(km);
  const nm = new THREE.Mesh(geoMergeUV(nets), sportNetMat); scene.add(nm);
  const hm = new THREE.Mesh(geoMerge(heads), decoMat); scene.add(hm); SPORT_HEADS.push(hm);   /* switched to bulbMat once it exists (see the lamps below) */
  [km, nm].forEach(o => { o.userData.info = courtsInfo; pickables.push(o); });
  addLabel('户外球场', x, 6, z, true);
});
/* R, a: the outer edge of the track is a stadium curve (straights along z, half-length a; semicircular bends of radius R) inside the old ellipse rx x rz */
const [FX, FZ] = P(1690, 690); const FIELD = {x:FX, z:FZ, rx:46, rz:86, R:43, a:41, lanes:8, lw:1.2};
const fieldInfo = {name:'田径场', tag:'运动', desc:'Field & Track：红色跑道围着足球场，东侧是看台。', spawn:[FX - 52, FZ, -Math.PI / 2]};
/* point on the stadium curve of radius r, u = 0..1 once round (by quarter: east straight, south bend, west straight, north bend),
   so every lane is sampled at the same u and the straights stay straight */
function stadPt(r, u){
  const a = FIELD.a, q = u * 4;
  if (q < 1) return [r, -a + 2 * a * q];
  if (q < 2){ const t = (q - 1) * Math.PI; return [r * Math.cos(t), a + r * Math.sin(t)]; }
  if (q < 3) return [-r, a - 2 * a * (q - 2)];
  const t = Math.PI + (q - 3) * Math.PI; return [r * Math.cos(t), -a + r * Math.sin(t)];
}
inFrame(CF.FIELD, function(){
  /* the 400 m oval was an ellipse: now a stadium shape with eight lanes, inside it a striped pitch with its markings, goals with nets,
     and a covered stand of five tiers of seats along the east straight */
  const {x, z, R} = FIELD, R1 = R - FIELD.lanes * FIELD.lw, N = 160;
  const ring = (r0, r1, list) => {
    const p = [];
    for (let i = 0; i < N; i++){
      const [ax, az] = stadPt(r0, i / N), [bx, bz] = stadPt(r0, (i + 1) / N), [cx, cz] = stadPt(r1, (i + 1) / N), [dx, dz] = stadPt(r1, i / N);
      p.push(x + ax, 0, z + az, x + cx, 0, z + cz, x + bx, 0, z + bz, x + ax, 0, z + az, x + dx, 0, z + dz, x + cx, 0, z + cz);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); list.push(geoTint(g, '#ffffff'));
  };
  const tg = []; ring(R1 - .1, R + .4, tg);
  const track = new THREE.Mesh(tg[0], flatMat('#b9563d', 8)); track.position.y = .07; track.receiveShadow = true; scene.add(track);
  /* white lines: the lane lines, the finish line and staggered starts on the east straight, the pitch markings */
  const ln = [];
  for (let k = 0; k <= FIELD.lanes; k++) ring(R1 + k * FIELD.lw - .05, R1 + k * FIELD.lw + .05, ln);
  const strip = (x0, z0, x1, z1, wd) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * wd / 2, nz = dx / l * wd / 2; ln.push(quadGeo([x + x0 + nx, 0, z + z0 + nz], [x + x0 - nx, 0, z + z0 - nz], [x + x1 - nx, 0, z + z1 - nz], [x + x1 + nx, 0, z + z1 + nz], '#ffffff')); };
  strip(R1, 6, R, 6, .3);
  for (let k = 0; k < FIELD.lanes; k++) strip(R1 + k * FIELD.lw + .15, -6 - k * 2.6, R1 + (k + 1) * FIELD.lw - .15, -6 - k * 2.6, .12);
  const PW = 31, PL = 49;
  const box2 = (hx, z0, z1) => { strip(-hx, z0, hx, z0, .12); strip(-hx, z1, hx, z1, .12); strip(-hx, z0, -hx, z1, .12); strip(hx, z0, hx, z1, .12); };
  box2(PW, -PL, PL); strip(-PW, 0, PW, 0, .12);
  const circ = (cx, cz, r, a0, a1, wd) => { const n = Math.max(6, Math.round((a1 - a0) * r * 1.5)); for (let i = 0; i < n; i++){ const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n; strip(cx + Math.cos(p) * r, cz + Math.sin(p) * r, cx + Math.cos(q) * r, cz + Math.sin(q) * r, wd); } };
  circ(0, 0, 6.4, 0, Math.PI * 2, .12); circ(0, 0, .2, 0, Math.PI * 2, .3);
  for (const s of [-1, 1]){
    const gl = s * PL, ang = Math.acos(3.5 / 6.4);
    box2(14, Math.min(gl, gl - s * 11.5), Math.max(gl, gl - s * 11.5)); box2(6.5, Math.min(gl, gl - s * 4), Math.max(gl, gl - s * 4));
    circ(0, gl - s * 8, .15, 0, Math.PI * 2, .3);
    /* the penalty arc: the part of the 6.4 m circle round the spot that lies outside the box */
    if (s < 0) circ(0, gl + 8, 6.4, ang, Math.PI - ang, .12); else circ(0, gl - 8, 6.4, Math.PI + ang, Math.PI * 2 - ang, .12);
  }
  const lines = new THREE.Mesh(geoMerge(ln), flatMat('#f4efe6', 9)); lines.position.y = .08; lines.receiveShadow = true; scene.add(lines);
  /* the grass inside the track, mown in stripes across the pitch */
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 256; const g = cv.getContext('2d');
  for (let i = 0; i < 12; i++){ g.fillStyle = i % 2 ? '#3d7535' : '#47813e'; g.fillRect(0, i * 256 / 12, 16, 256 / 12); }
  const gp = [], Z0 = -(FIELD.a + R1), ZL = 2 * (FIELD.a + R1);
  for (let i = 0; i < N; i++){ const [ax, az] = stadPt(R1, i / N), [bx, bz] = stadPt(R1, (i + 1) / N); gp.push(x, 0, z, x + bx, 0, z + bz, x + ax, 0, z + az); }
  const guv = []; for (let i = 0; i < gp.length; i += 3) guv.push(.5, 1 - (gp[i + 2] - z - Z0) / ZL);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(guv, 2)); pg.computeVertexNormals();
  const pitch = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(cv), roughness:.95, side:THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-8, polygonOffsetUnits:-32}));
  pitch.position.y = .07; pitch.receiveShadow = true; scene.add(pitch);
  /* goals 7.3 x 2.44 with a sloping net, and corner flags */
  const kit = [], nets = [], W = '#f4f2ec';
  const bar = (p, q, r, col) => kit.push(geoTint(rodGeo(r, r, p, q, 8), col || W));
  for (const s of [-1, 1]){
    const gz = z + s * PL, bk = gz + s * 2.2, hw = 3.66;
    for (const sx of [-hw, hw]){ bar([x + sx, 0, gz], [x + sx, 2.44, gz], .06); bar([x + sx, 2.44, gz], [x + sx, 1.5, bk], .03); bar([x + sx, 1.5, bk], [x + sx, 0, bk], .03); bar([x + sx, 0, gz], [x + sx, 0, bk], .03); }
    bar([x - hw, 2.44, gz], [x + hw, 2.44, gz], .06); bar([x - hw, 1.5, bk], [x + hw, 1.5, bk], .03); bar([x - hw, 0, bk], [x + hw, 0, bk], .03);
    netQuad(nets, [x - hw, 1.5, bk], [x + hw, 1.5, bk], [x + hw, 0, bk], [x - hw, 0, bk]); netQuad(nets, [x - hw, 2.44, gz], [x + hw, 2.44, gz], [x + hw, 1.5, bk], [x - hw, 1.5, bk]);
    for (const sx of [-hw, hw]) netQuad(nets, [x + sx, 2.44, gz], [x + sx, 1.5, bk], [x + sx, 0, bk], [x + sx, 0, gz]);
    for (const sx of [-PW, PW]){ bar([x + sx, 0, gz], [x + sx, 1.5, gz], .02, '#e8e4dc'); kit.push(geoTint(new THREE.BoxGeometry(.02, .35, .45).translate(x + sx, 1.32, gz - s * .24), '#e0b23c')); }
  }
  /* the stand (same footprint and collider as before): a front wall, five tiers of blue seats in three blocks with stairs between them,
     a back wall, and a roof cantilevered from a row of columns with struts */
  const standX = FIELD.x + FIELD.rx + 14, L = 85, st = [], TR = 1.9, TH = .55, X0 = standX - 1.4, BLOCK = [[-L / 2 + 1, -16], [-14, 14], [16, L / 2 - 1]];
  const sb = (w, h, d, px, py, pz, col) => tbox(st, w, h, d, px, py, pz, col);
  sb(.3, 1.2, L, X0, .6, z, '#c9c2b6'); sb(.36, .08, L, X0, 1.24, z, '#b7b0a4');
  for (let i = 0; i < 5; i++){
    const tx = X0 + .15 + TR * i + TR / 2, th = .9 + TH * i;
    sb(TR, th, L, tx, th / 2, z, i % 2 ? '#c7c0b4' : '#d3ccbf');
    for (const [z0, z1] of BLOCK){
      const bl = z1 - z0, bc = z + (z0 + z1) / 2, col = (i + (z0 < 0 ? 0 : 1)) % 2 ? '#2d5d8a' : '#3a6fa3';
      sb(.42, .07, bl, tx - .1, th + .4, bc, col); sb(.06, .38, bl, tx + .14, th + .62, bc, col); sb(.3, .36, bl, tx - .05, th + .18, bc, '#9aa0a6');
    }
    /* the stairs in the two aisles: two half-height steps per tier */
    for (const zc of [-15, 15]) for (let k = 0; k < 2; k++) sb(TR / 2, .28, 1.8, tx - TR / 4 + k * TR / 2, th + .14 - .28 + k * .28, z + zc, '#bdb6aa');
  }
  const XB = X0 + .15 + TR * 5, HB = .9 + TH * 4;
  sb(.4, HB + 1.4, L, XB + .2, (HB + 1.4) / 2, z, '#c9c2b6');
  const RY0 = 8.4, RY1 = 7.2, RX0 = XB + .6, RX1 = X0 - 1.6;
  for (let k = 0; k <= 10; k++){
    const cz = z - L / 2 + 1 + (L - 2) * k / 10;
    sb(.45, RY0, .45, RX0, RY0 / 2, cz, '#e8e4dc');
    kit.push(geoTint(rodGeo(.12, .09, [RX0, RY0, cz], [RX1, RY1, cz], 6), '#d8d4cc'), geoTint(rodGeo(.08, .08, [RX0, RY0 - 2.6, cz], [RX0 - (RX0 - RX1) * .55, RY0 - (RY0 - RY1) * .55, cz], 5), '#d8d4cc'));
  }
  const slope = Math.atan2(RY0 - RY1, RX0 - RX1);
  st.push(geoTint(geoAt(new THREE.BoxGeometry(RX0 - RX1 + .6, .22, L + 1.2), (RX0 + RX1) / 2, (RY0 + RY1) / 2 + .2, z, 0, 0, slope), '#6f4334'), geoTint(geoAt(new THREE.BoxGeometry(.18, .6, L + 1.2), RX1 - .2, RY1 + .1, z, 0, 0, slope), '#5e2f20'));
  const stand = new THREE.Mesh(geoMerge(st.concat(kit)), decoMat); stand.castShadow = stand.receiveShadow = true; scene.add(stand);
  const nm = new THREE.Mesh(geoMergeUV(nets), sportNetMat); scene.add(nm);
  [track, pitch, lines, stand, nm].forEach(m => { m.userData.info = fieldInfo; pickables.push(m); });
  addBox(standX + 3.6, FIELD.z, 5.2, L / 2, 0);
  addLabel('田径场', FIELD.x, 8, FIELD.z);
});
[FIELD.x, FIELD.z] = [CF.FIELD.nx, CF.FIELD.nz]; FIELD.ry = CF.FIELD.ry;

/* ---------- south gate: the name stone on the axis, in front of the gate (as on the real campus, north to south: 陈嘉庚像, the gate, the stone, its fountain pool) ---------- */
/* GX: the axis (AXIS_PX, js/09-azone.js); GXW: where it used to run, 15 m east (the scenery's stand-ins stay there until the first frame).
   FENCE_Z: where the old inner fence ran; scenery is still kept back from it, so the layout stays put */
/* the gate is drawn straight, with its axis at x = GXO, and turned onto the real axis by CF.GATE; GX: where that axis meets Jalan Sunsuria */
const GXO = 105, GX = 128;
/* the gateway (js/42-gate.js), as at the real gate, from the axis outward: the iron gate, closed (z = gz), with the black name stone in front of it (sz) on the back
   of a long granite pool with a row of jets (pz0..pz1, half-width hw); a lane each side of it (centre GX ± lane, width lw: IN on the west, OUT on the east),
   each with a boom; beyond the lanes the two porches (centre GX ± porch): the guard booth under the east one, the way in on foot through the west one. */
const GATE_FRONT = {gz:255.6, sz:258.3, pz0:259.15, pz1:261.9, hw:5.9, lane:11.2, lw:7, porch:21.6};
/* the south boundary (z = 263.5): wrought-iron railing on a granite plinth either side of the gate, the hedge everywhere else, and gaps in the hedge
   where you can drive straight out onto Jalan Sunsuria (opposite the KIP turn-off and the Bell Avenue driveway, and a few more). js/42-gate.js draws
   the railing and the gaps and opens the gaps in MAP.wall. */
const SOUTH_RAIL = [[GXO - 58, GXO - 28.4], [GXO + 28.4, GXO + 32]], SOUTH_OPEN = [];
/* the iron fence that used to run 50 m inside the hedge (it cut across the road at both ends and was in the way everywhere): gone. Its colliders stay
   while the trees and props are scattered, so they land exactly where they did, and js/42-gate.js takes them out afterwards. The same goes for the
   colliders of the name stone and its fountain where they used to stand, in a little plaza west of the gate. */
const FENCE_GHOST = [];
const gateStoneMat = new THREE.MeshStandardMaterial({roughness:.35, emissiveIntensity:0, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-8});   /* the name stone's inscription */
const gateInfo = {name:'南门（正门）', tag:'正门', spawn:[104, 244, 0],
  desc:'学校正门。门外正中是黑色花岗岩校碑，刻着中英文校名，碑脚一池小喷泉；车从两边的车道进出。进门先经过陈嘉庚像，再沿中轴线走上大台阶到 A3。'};
inFrame(CF.GATE, () => structBlock(function(){
  const {sz, pz0, pz1, hw} = GATE_FRONT, x = GXO;
  /* the stone: a block of black granite on a low granite step, its long face to the road; the pool runs along its foot */
  const SP = [], WH = 2.05, WY = .55;
  tbox(SP, 11, .55, 1.9, x, .275, sz, '#b4ad9f'); tbox(SP, 11.2, .06, 2.02, x, .58, sz, '#c8c1b3');
  /* the pool: a light granite rim, a red-brown inner course (as on the real one), a dark floor under the water */
  tbox(SP, hw * 2, .42, .38, x, .21, pz1 - .19, '#c9c2b5'); for (const e of [-1, 1]) tbox(SP, .38, .42, pz1 - pz0, x + e * (hw - .19), .21, (pz0 + pz1) / 2, '#c9c2b5');
  tbox(SP, hw * 2 + .2, .06, .5, x, .45, pz1 - .2, '#d6cfc2');
  tbox(SP, hw * 2 - .76, .32, .26, x, .16, pz1 - .51, '#8a4f36'); tbox(SP, hw * 2 - .76, .06, pz1 - pz0 - .38, x, .03, (pz0 + pz1 - .38) / 2, '#2c3a3c');
  const sp = new THREE.Mesh(geoMerge(SP), decoMat); sp.castShadow = sp.receiveShadow = true; scene.add(sp);
  const wall = box(10.4, WH, 1.1, darkStone, x, WY + .06 + WH / 2, sz);
  /* the inscription in gilded letters, English above, the Chinese name below (in traditional characters, as carved on the real stone); a second copy with only
     the letters, on black, is its glow map: after dark the letters are lit (gateNight, js/42-gate.js) */
  const mk = () => { const c = document.createElement('canvas'); c.width = 1024; c.height = 200; return c; }, cv = mk(), ev = mk();
  const paint = () => {
    for (const [c, bg] of [[cv, '#272b2f'], [ev, '#000000']]){
      const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 200); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#d9b45e';
      g.font = '600 40px Georgia, "Times New Roman", serif'; g.fillText('XIAMEN  UNIVERSITY  MALAYSIA', 512, 52);
      g.font = '700 96px "Noto Serif TC","Noto Serif SC","Songti TC","Songti SC",serif'; g.fillText('厦門大學馬來西亞分校', 512, 136);
    }
  };
  paint();
  const t = new THREE.CanvasTexture(cv), et = new THREE.CanvasTexture(ev); t.anisotropy = et.anisotropy = ANISO;
  Object.assign(gateStoneMat, {map:t, emissiveMap:et}); gateStoneMat.emissive.set('#ffffff');
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(10.1, 10.1 * 200 / 1024), gateStoneMat);
  plaque.position.set(x, WY + .06 + WH / 2, sz + .56); scene.add(plaque);
  document.fonts && document.fonts.ready.then(() => { paint(); t.needsUpdate = et.needsUpdate = true; });
  /* the water, and the fountain: a row of jets along the front of the pool arching back toward the stone, each from a little foaming bubbler (spray: js/09-azone.js) */
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 - .76, pz1 - pz0 - .64), waterMat); pool.rotation.x = -Math.PI / 2; pool.position.set(x, .34, (pz0 + pz1 - .64) / 2); scene.add(pool);
  const waterFx = new THREE.MeshBasicMaterial({color:'#e6f6ff', transparent:true, opacity:.45, depthWrite:false, side:THREE.DoubleSide});
  const jets = [], j0 = pz1 - .75, j1 = pz0 + .35;
  for (let k = 0; k < 9; k++){
    const jx = x + (k - 4) * 1.2, arc = s => [jx, .34 + 1.05 * Math.sin(Math.PI * s), j0 + (j1 - j0) * s];
    for (let i = 0; i < 6; i++) jets.push(rodGeo(.05 - i * .004, .046 - i * .004, arc(i / 6), arc((i + 1) / 6), 5));
    jets.push(new THREE.ConeGeometry(.16, .22, 8, 1, true).translate(jx, .45, j0).toNonIndexed());
  }
  const jet = new THREE.Mesh(geoMerge(jets), waterFx); scene.add(jet);
  [wall, plaque, sp].forEach(m => { m.userData.info = gateInfo; pickables.push(m); });
  /* at night the stone is lit softly from the pool: a warm wash up its face, fading toward the top (dim, so the lit letters still read) */
  { const wq = {p:[], u:[], c:[]}; washQuad(wq, true, x - 5.1, x + 5.1, WY + .1, WY + WH + .1, sz + .58, [.42, .35, .25], .1, .95); washMesh(wq, scene); }
  addLabel('校碑', x, 6, sz, true);
  addLabel('南门（正门）', GXO, 9, 258);
})());
/* Tan Kah Kee statue */
inFrame(CF.A, () => structBlock(function(){
  const x = AZ_AX, z = STATUE_Z;
  const info = {name:'陈嘉庚像', tag:'雕像', desc:'厦门大学创办人陈嘉庚的塑像。从正门进来先经过他，再往北就是"一主四从"的主楼群。', spawn:[x + 5, z + 8, -2.58]};
  const bronze = M('#6d5638', {metalness:.55, roughness:.45});
  /* a moulded granite pedestal (two steps, a base course, the die with a dark inscription panel, a cornice), and on it a standing figure in a long
     Chinese gown (长衫): the gown flares to the ankles over two shoes, a short jacket line at the hips, sleeves with cuffs, the left hand at his side holding a hat,
     the right on a walking cane, a round head with short hair and ears. Facing the gate. */
  const pd = [], G1 = '#b7b0a4', G2 = '#c9c2b4', G3 = '#a39c90';
  tbox(pd, 5.6, .35, 5.6, 0, .175, 0, G3); tbox(pd, 4.9, .35, 4.9, 0, .525, 0, G1); tbox(pd, 4.3, .4, 4.3, 0, .9, 0, G2);
  tbox(pd, 3.8, 1.9, 3.8, 0, 2.05, 0, G1); tbox(pd, 4.25, .25, 4.25, 0, 3.12, 0, G2); tbox(pd, 4.0, .18, 4.0, 0, 3.33, 0, G1);
  const ped = new THREE.Mesh(geoMerge(pd), decoMat); ped.position.set(x, 0, z); ped.castShadow = ped.receiveShadow = true; scene.add(ped);
  const icv = document.createElement('canvas'); icv.width = 256; icv.height = 128; const ig = icv.getContext('2d'), itx = new THREE.CanvasTexture(icv); itx.anisotropy = ANISO;
  const ipaint = () => { ig.fillStyle = '#2f3337'; ig.fillRect(0, 0, 256, 128); ig.fillStyle = '#d9b45a'; ig.textAlign = 'center'; ig.textBaseline = 'middle';
    ig.font = '700 46px "Noto Serif SC","Songti SC",serif'; ig.fillText('陈嘉庚先生', 128, 52); ig.font = '500 17px Georgia, serif'; ig.fillText('TAN KAH KEE  1874 – 1961', 128, 100); itx.needsUpdate = true; };
  ipaint(); document.fonts && document.fonts.ready.then(ipaint);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.5), new THREE.MeshStandardMaterial({map:itx, roughness:.4, metalness:.2})); plate.position.set(x, 2.05, z + 1.91); scene.add(plate);
  const Y = 3.42, gown = new THREE.LatheGeometry([[0, 0], [.5, .02], [.5, .12], [.47, .6], [.42, 1.2], [.38, 1.6], [.37, 1.75], [.4, 1.95], [.45, 2.35], [.47, 2.55], [.38, 2.72], [.15, 2.78], [0, 2.8]].map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(1.12, 1, .78).translate(0, Y + .12, 0);
  const fig = geoMerge([
    gown, new THREE.BoxGeometry(1.4, .14, .9).translate(0, Y + .07, 0),
    geoAt(roundBox(.24, .14, .4, .06, 1), -.17, Y + .2, .26), geoAt(roundBox(.24, .14, .4, .06, 1), .17, Y + .2, .26),
    new THREE.TorusGeometry(.37, .035, 4, 16).rotateX(Math.PI / 2).scale(1.12, 1, .78).translate(0, Y + 1.87, 0),
    new THREE.CylinderGeometry(.12, .14, .22, 10).translate(0, Y + 2.95, 0),
    new THREE.SphereGeometry(.24, 16, 12).scale(1, 1.15, 1.05).translate(0, Y + 3.3, .02), new THREE.SphereGeometry(.245, 16, 8, 0, Math.PI * 2, 0, Math.PI * .45).scale(1, 1.1, 1.06).translate(0, Y + 3.34, -.01),
    new THREE.SphereGeometry(.06, 8, 6).scale(.6, 1, .9).translate(-.24, Y + 3.3, 0), new THREE.SphereGeometry(.06, 8, 6).scale(.6, 1, .9).translate(.24, Y + 3.3, 0),
    new THREE.SphereGeometry(.04, 6, 4).translate(0, Y + 3.27, .26),
    /* left arm down, a brimmed hat in the hand; right forearm forward onto the cane */
    rodGeo(.15, .13, [-.5, Y + 2.62, 0], [-.6, Y + 1.85, .04], 8), rodGeo(.13, .11, [-.6, Y + 1.85, .04], [-.6, Y + 1.25, .12], 8), new THREE.CylinderGeometry(.13, .13, .1, 8).translate(-.6, Y + 1.27, .12),
    new THREE.SphereGeometry(.09, 8, 6).translate(-.6, Y + 1.12, .14), new THREE.CylinderGeometry(.3, .3, .04, 14).rotateZ(Math.PI / 2).translate(-.66, Y + .98, .2), new THREE.CylinderGeometry(.17, .19, .16, 12).rotateZ(Math.PI / 2).translate(-.72, Y + 1.0, .2),
    rodGeo(.15, .13, [.5, Y + 2.62, 0], [.62, Y + 1.9, .1], 8), rodGeo(.13, .11, [.62, Y + 1.9, .1], [.62, Y + 1.55, .55], 8), new THREE.SphereGeometry(.09, 8, 6).translate(.62, Y + 1.5, .62),
    rodGeo(.03, .025, [.62, Y + 1.5, .64], [.66, Y + .02, .78], 6), new THREE.SphereGeometry(.05, 6, 4).translate(.62, Y + 1.53, .64)]);
  const body = new THREE.Mesh(fig, bronze); body.position.set(x, 0, z);
  body.castShadow = true; scene.add(body);
  [ped, plate, body].forEach(m => { m.userData.info = info; pickables.push(m); });
  /* on the axis now; while the scenery is placed, a stand-in where it used to stand (the swap: lateColsSwap, js/42-gate.js) */
  { addCircle(x, z, 3.2); }
  addLabel('陈嘉庚像', x, 9, z, true);
})(), AZ_BASE);
/* East gate: it stood on the ring road itself, with its two posts in the traffic lanes. Now it spans the D-zone road just inside the junction:
   two granite piers on moulded bases, a beam with the name boards, a tiled roof on red brackets, a guard booth and a raised boom on the north side. */
const EGATE = {x:P(1873, 0)[0], z:P(0, 340)[1], solids:[]};
inFrame(CF.EGATE, () => structBlock(function(){
  const {x, z} = EGATE, PZ = 8.4, info = {name:'东门', tag:'校门', desc:'东门，靠近 B1 学生活动中心和 D 区宿舍。', spawn:[x - 16, z, Math.PI / 2]};
  const d = [], STONE = '#d8d0c1', BASE = '#9b958b', RED = '#8e2f1f';
  const bx = (w, h, dd, px, py, pz, col) => tbox(d, w, h, dd, px, py, pz, col);
  for (const s of [-1, 1]){
    const pz = z + s * PZ;
    bx(3.2, .35, 3.2, x, .175, pz, BASE); bx(2.9, .9, 2.9, x, .8, pz, '#b7b0a4'); bx(2.4, 6.2, 2.4, x, 4.35, pz, STONE);
    for (const k of [0, 1, 2, 3]) bx(2.46, .08, 2.46, x, 2.2 + k * 1.3, pz, '#c4bcad');   /* rusticated courses */
    bx(2.8, .35, 2.8, x, 7.6, pz, '#c9c1b2'); bx(3.1, .3, 3.1, x, 7.9, pz, STONE);
    EGATE.solids.push([x, pz, 1.7]);
  }
  /* the beam with a red frieze and brackets under the eaves */
  bx(1.8, 1.3, PZ * 2 + 3.1, x, 8.7, z, STONE); bx(1.9, .22, PZ * 2 + 3.3, x, 8.05, z, '#c9c1b2'); bx(1.95, .35, PZ * 2 + 3.4, x, 9.5, z, RED);
  for (let k = -6; k <= 6; k++) for (const s of [-1, 1]) bx(.5, .3, .22, x + s * 1.05, 9.5, z + k * 1.5, RED);
  /* guard booth on the north verge, with a window band and a flat roof, and a raised boom over the inbound lane */
  const gx = x + 4.2, gz = z - 13.2;
  bx(3.2, .25, 3.2, gx, .125, gz, BASE); bx(2.8, 2.6, 2.8, gx, 1.55, gz, '#efe9de'); bx(2.84, .9, 2.84, gx, 1.95, gz, '#2a3a44'); bx(3.6, .28, 3.6, gx, 3.0, gz, RED); bx(3.7, .1, 3.7, gx, 3.18, gz, '#5b2015');
  EGATE.solids.push([gx, gz, 2]);
  const by = x - 2.2, bzz = z - 6.9;
  bx(.5, 1.1, .5, by, .55, bzz, '#d9d6cf'); bx(.56, .14, .56, by, 1.1, bzz, '#c4502a');
  lateSolid(by, bzz, .3);
  { const A = 1.22, seg = .9;   /* the boom points across the lane, raised (open): red and white bands */
    for (let k = 0; k < 6; k++){ const p0 = [by, 1.2 + Math.sin(A) * seg * k, bzz + Math.cos(A) * seg * k], p1 = [by, 1.2 + Math.sin(A) * seg * (k + 1), bzz + Math.cos(A) * seg * (k + 1)]; d.push(geoTint(rodGeo(.07, .06, p0, p1, 6), k % 2 ? '#f4f1ea' : '#c4502a')); } }
  const m = new THREE.Mesh(geoMerge(d), decoMat); m.castShadow = m.receiveShadow = true; scene.add(m);
  const r = makeRoof(3.4, PZ * 2 + 4.6, 2.2, 1.5, roofMat('#c4502a')); r.position.set(x, 9.68, z); scene.add(r);
  /* name boards: the school's name to the road outside (east), 东门 to the campus */
  const ncv = document.createElement('canvas'); ncv.width = 1024; ncv.height = 108; const ng = ncv.getContext('2d'), nt = new THREE.CanvasTexture(ncv); nt.anisotropy = ANISO;
  const npaint = () => {
    ng.fillStyle = '#6e2614'; ng.fillRect(0, 0, 1024, 108); ng.strokeStyle = '#d6a63a'; ng.lineWidth = 5; ng.strokeRect(7, 7, 1010, 94);
    ng.textAlign = 'center'; ng.textBaseline = 'middle'; ng.fillStyle = '#ecc66e'; ng.font = '700 62px "Noto Serif SC","Songti SC",serif'; ng.fillText('厦门大学马来西亚分校', 512, 57); nt.needsUpdate = true;
  };
  npaint(); document.fonts && document.fonts.ready.then(npaint);
  const out = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.05), new THREE.MeshStandardMaterial({map:nt, roughness:.5})); out.rotation.y = Math.PI / 2; out.position.set(x + .91, 8.72, z); scene.add(out);
  const inn = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .9), plaqueMat('东门')); inn.rotation.y = -Math.PI / 2; inn.position.set(x - .91, 8.72, z); scene.add(inn);
  [m, out, inn].forEach(o => { o.userData.info = info; pickables.push(o); });
  /* at night: warm uplights on every face of the piers and under the name boards (washMat, like the teaching blocks) */
  const wq = {p:[], u:[], c:[]};
  for (const s of [-1, 1]){
    const pz = z + s * PZ;
    for (const f of [-1, 1]){ washQuad(wq, false, pz - 1.15, pz + 1.15, 1.3, 7.4, x + f * 1.24, WASH_WARM, 0, .9); washQuad(wq, true, x - 1.15, x + 1.15, 1.3, 7.4, pz + f * 1.24, WASH_WARM, 0, .9); }
  }
  for (const f of [-1, 1]) washQuad(wq, false, z - PZ + 1.3, z + PZ - 1.3, 8.06, 9.35, x + f * .93, WASH_WARM, .2, .8);
  washMesh(wq, scene);
  r.traverse(o => { if (o.isMesh){ o.userData.info = info; pickables.push(o); } });
  /* the trees and lamps were scattered round the old posts (on the ring road): they stand in until lateColsSwap(), then the piers and the booth take over */
  for (const [cx, cz, h] of EGATE.solids){ const c = addBox(cx, cz, h - .3, h - .3, 0); c.dead = true; LATE_COLS.push([c, undefined, curStruct]); }
  addLabel('东门', x, 15, z, true);
})());
EGATE.solids = EGATE.solids.map(([x, z, r]) => [...CF.EGATE.to(x, z), r]); [EGATE.x, EGATE.z] = CF.EGATE.to(EGATE.x, EGATE.z);

/* ---------- the curve of the promenade, offset toward the gate ---------- */
const LAWN_ARC = {};   /* the smoothed curve of the promenade, shared with js/42-gate.js (lawn lights); in the A zone's frame */
(function(){
  const line = AZ.prom, pts = [];
  for (let i = 0; i < line.length - 1; i++){ const [x0, z0] = line[i], [x1, z1] = line[i + 1], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 5); for (let k = 0; k < n; k++) pts.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]); }
  pts.push(line[line.length - 1]);
  /* smooth the polyline a little, then offset it toward the gate (south = +z) */
  for (let it = 0; it < 6; it++) for (let i = 1; i < pts.length - 1; i++) pts[i] = [(pts[i - 1][0] + pts[i][0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4];
  const nor = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return dz * 0 + 1 && [-dz / l, dx / l]; });
  const off = (i, D) => [pts[i][0] + nor[i][0] * D, pts[i][1] + nor[i][1] * D];
  const ok = (x, z) => x > AZ.FU0 + 6 && x < AZ.FU1 - 6 && Math.abs(x - AZ_AX) > 11.5;
  Object.assign(LAWN_ARC, {pts, off, ok});
})();

/* the hedge follows the real boundary (© OpenStreetMap contributors), open where a road crosses it and where the railing and the gate stand: pieces [a, b], also the wall of the map (js/12-terrain.js) */
const CAMPUS_EDGE = (() => {
  const E = CG.edge, out = [], open = (x, z) => ROADS_W.some(r => (r.kind === 'main' || r.kind === 'road') && r.p.some((p, i) => i && segDist(x, z, r.p[i - 1], p) < r.w / 2 + 2.6)) || (() => { const p = CF.GATE.from(x, z); return p[0] > GXO - 59 && p[0] < GXO + 33 && p[1] > 236 && p[1] < 290; })() || lakes.some(L => inPoly(x, z, L));
  for (let i = 0; i < E.length; i++){ const a = E[i], b = E[(i + 1) % E.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 2)), at = k => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; let s = -1;
    for (let k = 0; k <= n; k++){ const o = k === n || open(...at(k + .5)); if (!o && s < 0) s = k; if (o && s >= 0){ if (k - s > 1) out.push([at(s), at(k)]); s = -1; } } }
  return out;
})();

/* ---------- campus boundary hedge (visible, so the edge never feels like an invisible wall) ---------- */
(function(){
  /* a flat dark-green box got lost against the lawn, so: a leafy texture laid in world space (so it doesn't stretch along 1.2 km), darker at the foot
     and brighter on the clipped top, and a pale stone kerb along both sides that draws a clear line on the ground. Two draw calls, no shadows cast */
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = mkRng(4417);
  g.fillStyle = '#3c7431'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++){
    const v = r(), x = r() * 128, y = r() * 128, s = 2 + r() * 4, a = r() * 3;
    g.fillStyle = v < .4 ? '#2a5724' : v < .8 ? '#4f8c3c' : '#73b351';
    for (const ox of [-128, 0, 128]) for (const oy of [-128, 0, 128]){ g.beginPath(); g.ellipse(x + ox, y + oy, s, s * .7, a, 0, 7); g.fill(); }   /* wrapped, so it tiles */
  }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = ANISO;
  /* along the real boundary (CAMPUS_EDGE, below), 4 m at a time on the ground; both stay upright on a slope */
  const kerb = [], TILE = 2.4, HH = 1.8, pos = [], uv = [], col = [], face = (a, b, c, d, u, k0, k1, top) => { const V = [[a, u[0], k0], [b, u[1], k0], [c, u[2], k1], [a, u[0], k0], [c, u[2], k1], [d, u[3], k1]];
    for (const [p, t, k] of V){ pos.push(...p); uv.push(t[0] / TILE, t[1] / TILE); col.push(k * (top ? 1.08 : 1), k, k * (top ? .85 : 1)); } };
  let run = 0;
  for (const [a, b] of CAMPUS_EDGE){ const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, n = Math.max(1, Math.round(L / 4)), Pt = (s, o, h) => { const x = a[0] + tx * s - tz * o, z = a[1] + tz * s + tx * o; return [x, groundRaw(x, z) + h, z]; };
    for (let k = 0; k < n; k++){ const s0 = L * k / n, s1 = L * (k + 1) / n, u0 = run + s0, u1 = run + s1;
      face(Pt(s0, 1.3, -.3), Pt(s1, 1.3, -.3), Pt(s1, 1.3, HH), Pt(s0, 1.3, HH), [[u0, 0], [u1, 0], [u1, HH], [u0, HH]], .6, 1.1);
      face(Pt(s1, -1.3, -.3), Pt(s0, -1.3, -.3), Pt(s0, -1.3, HH), Pt(s1, -1.3, HH), [[u1, 0], [u0, 0], [u0, HH], [u1, HH]], .6, 1.1);
      face(Pt(s0, 1.3, HH), Pt(s1, 1.3, HH), Pt(s1, -1.3, HH), Pt(s0, -1.3, HH), [[u0, 0], [u1, 0], [u1, 2.6], [u0, 2.6]], 1.35, 1.35, true);
      for (const o of [-1.55, 1.55]) kerb.push(quadGeo(Pt(s0, o + .25, .12), Pt(s1, o + .25, .12), Pt(s1, o - .25, .12), Pt(s0, o - .25, .12), '#d9d3c5')); }
    for (const [s, d] of [[0, -1], [L, 1]]){ const p = [Pt(s, 1.3 * d, -.3), Pt(s, -1.3 * d, -.3), Pt(s, -1.3 * d, HH), Pt(s, 1.3 * d, HH)]; face(...p, [[0, 0], [2.6, 0], [2.6, HH], [0, HH]], .6, 1.1); }
    run += L; }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); hg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); hg.computeVertexNormals();
  const hm = new THREE.Mesh(hg, M('#ffffff', {map:tex, vertexColors:true, roughness:.95, side:THREE.DoubleSide})); hm.receiveShadow = true; scene.add(hm);
  const km = new THREE.Mesh(geoMerge(kerb), M('#ffffff', {vertexColors:true, roughness:.9})); km.receiveShadow = true; scene.add(km); AZ.meshes.push(hm, km);
})();

/* ---------- vegetation ---------- */
/* coconut palm: ringed, gently curving trunk; two layers of drooping, leafleted fronds; a coconut cluster (vertex colours) */
const palmTrunk = (N, seg) => {
  const pts = [], cols = [];
  for (let i = 0; i <= N; i++){
    const y = 8.4 * i / N, t = y / 8.4, r = (.4 + (.22 - .4) * t) * (1 + .35 * Math.max(0, 1 - y / .7) ** 2) * (i % 2 ? .93 : 1.04);
    pts.push(new THREE.Vector2(i === N ? 0 : r, y));
  }
  const g = new THREE.LatheGeometry(pts, seg), p = g.attributes.position, c = new Float32Array(p.count * 3), A = new THREE.Color('#8f7559'), B = new THREE.Color('#6b5643'), C = new THREE.Color();
  for (let i = 0; i < p.count; i++){
    const j = i % pts.length, y = p.getY(i); p.setX(i, p.getX(i) + .018 * y * y);
    C.copy(j % 2 ? B : A).lerp(new THREE.Color('#7d7a5a'), Math.max(0, (y - 7) / 1.4) * .6); c[i * 3] = C.r; c[i * 3 + 1] = C.g; c[i * 3 + 2] = C.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
};
const trunkGeo = palmTrunk(12, 6), trunkFarGeo = palmTrunk(4, 4);
/* n = segments along a frond: 6 for the full model, 2 for the far one (same fronds, no coconuts) */
function crownGeometry(n, lite){
  if (!lite) for (let i = 0; i < 20; i++) rnd(); /* keep the shared random sequence (tree/lamp placement) exactly as before */
  const rr = mkRng(7331), pos = [], col = [], C = new THREE.Color(), base = new THREE.Color('#2d6a2c'), tip = new THREE.Color('#62a043'), old = new THREE.Color('#8a9a40');
  const frond = (a, L, rise, droop, wid, age) => {
    const ca = Math.cos(a), sa = Math.sin(a), pts = [];
    for (let i = 0; i <= n; i++){
      const s = i / n, r = L * s, y = rise * s - droop * s * s, w = (wid * Math.sin(Math.PI * Math.min(1, s * 1.08)) + .04) * (i % 2 ? .72 : 1), fold = .22 * w, ey = y - .12 * w;
      pts.push([ca * r - sa * w, ey, sa * r + ca * w], [ca * r, y + fold, sa * r], [ca * r + sa * w, ey, sa * r - ca * w]);
    }
    for (let i = 0; i < n; i++){
      const [l0, c0, r0] = pts.slice(i * 3, i * 3 + 3), [l1, c1, r1] = pts.slice(i * 3 + 3, i * 3 + 6);
      pos.push(...l0, ...c0, ...c1, ...l0, ...c1, ...l1, ...c0, ...r0, ...r1, ...c0, ...r1, ...c1);
      C.copy(base).lerp(tip, (i + .5) / n).lerp(old, age); for (let k = 0; k < 12; k++) col.push(C.r, C.g, C.b);
    }
  };
  for (let k = 0; k < 8; k++) frond(k / 8 * Math.PI * 2 + rr() * .3, 4.2 + rr() * 1.1, 1.0, 2.4 + rr() * .5, .9, .15 + rr() * .35);
  for (let k = 0; k < 4; k++) frond(k / 4 * Math.PI * 2 + .35 + rr() * .3, 3.2 + rr() * .6, 2.0, 1.6, .7, 0);
  const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g0.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g0.computeVertexNormals();
  if (lite){ g0.translate(.018 * 64, 8.2, 0); return g0; }
  const nuts = [];
  for (let k = 0; k < 4; k++){ const a = k / 4 * Math.PI * 2 + .4; nuts.push(geoTint(new THREE.IcosahedronGeometry(.18, 0).translate(Math.cos(a) * .27, -.3 - (k % 2) * .12, Math.sin(a) * .27), k % 3 ? '#5f7a2a' : '#7a5a2a')); }
  nuts.push(geoTint(new THREE.CylinderGeometry(.17, .23, .55, 6, 1, true).translate(0, -.15, 0), '#56703a'));
  const g = geoMerge([g0, ...nuts]); g.translate(.018 * 64, 8.2, 0); return g;
}
const crownGeo = crownGeometry(6), crownFarGeo = crownGeometry(2, true);
/* rain tree: wide umbrella canopy built from jittered faceted lumps (lighter on top), a trunk that forks into limbs */
const canopyGeo = (() => {
  const lumps = [geoAt(new THREE.IcosahedronGeometry(3.1, 1), 0, 5.6, 0, 0, 0, 0, 1.3, .62, 1.3), geoAt(new THREE.IcosahedronGeometry(1.9, 0), .2, 6.5, -.3, 0, 0, 0, 1, .75, 1)];
  for (let k = 0; k < 3; k++){ const a = k / 3 * Math.PI * 2 + .3; lumps.push(geoAt(new THREE.IcosahedronGeometry(1.75 + (k % 2) * .3, 0), Math.cos(a) * 2.5, 5.15 + (k % 3) * .3, Math.sin(a) * 2.5, 0, 0, 0, 1.1, .66, 1.1)); }
  const g = geoMerge(lumps), p = g.attributes.position, c = new Float32Array(p.count * 3), rr = mkRng(4242);
  for (let i = 0; i < p.count; i++){ const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.sin(x * 3.1 + z * 1.7) * Math.cos(z * 2.3 - y * 1.3); p.setXYZ(i, x + h * .22, y + h * .16, z - h * .2); }
  for (let t = 0; t < p.count; t += 3){
    const y = (p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3, v = Math.min(1.08, .62 + .2 * (y - 4.4) + (rr() - .5) * .12);
    for (let k = 0; k < 3; k++){ c[(t + k) * 3] = v; c[(t + k) * 3 + 1] = v; c[(t + k) * 3 + 2] = v; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
})();
/* far model of the rain tree: two lumps with the same shading, and a bare four-sided trunk */
const canopyFarGeo = (() => {
  const g = geoMerge([geoAt(new THREE.IcosahedronGeometry(3.35, 0), 0, 5.6, 0, 0, 0, 0, 1.3, .62, 1.3), geoAt(new THREE.IcosahedronGeometry(2.05, 0), .2, 6.5, -.3, 0, 0, 0, 1, .75, 1)]);
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let t = 0; t < p.count; t += 3){ const y = (p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3, v = Math.min(1.08, .62 + .2 * (y - 4.4)); for (let k = 0; k < 9; k++) c[t * 3 + k] = v; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
})();
const stumpFarGeo = new THREE.CylinderGeometry(.24, .48, 4.6, 4, 1, true).translate(0, 2.3, 0).toNonIndexed();
const stumpGeo = geoMerge([new THREE.CylinderGeometry(.3, .48, 3.4, 7, 1, true).translate(0, 1.7, 0), rodGeo(.26, .16, [0, 3.0, 0], [1.5, 4.9, .5], 5), rodGeo(.26, .16, [0, 3.0, 0], [-1.2, 5.0, .9], 5),
  rodGeo(.24, .14, [0, 3.1, 0], [-.3, 5.1, -1.5], 5)]);
lateColsSwap();   /* every building stands in its real place from the start: the trees are scattered round the real walls */
function free(x, z, pad){
  if (hitsBuilding(x, z, pad)) return false;
  if (onRoad(x, z, pad)) return false;
  for (const L of lakeRims) if (inPoly(x, z, L)) return false;
  { const p = CF.FIELD.from(x, z); if (Math.abs(p[0] - CF.FIELD.ox) < FIELD.rx + pad && Math.abs(p[1] - CF.FIELD.oz) < FIELD.rz + pad) return false; }
  for (const f of footprints) if (f.t === 2 && Math.abs(x - f.x) < f.w / 2 + pad && Math.abs(z - f.z) < f.d / 2 + pad) return false;
  { const p = CF.A.from(x, z); if (AZ.cover(p[0], p[1]) > 0 || (p[0] > -60 && p[0] < 268 && p[1] > 180)) return false; }   /* the A zone is planted by js/09-azone.js and js/09-green.js; the big lawn is open */
  if (CAMPUS_EDGE.some(e => segDist(x, z, e[0], e[1]) < 2 + pad)) return false;
  return true;
}
const palms = [], trees = [], blooms = [];
const sp = (x, z, s) => ({x, z, r:rnd() * 6.28, s:(s || 1) * (.85 + rnd() * .35)});
/* along a line: one spot every `step` metres on each of the offsets */
function alongPath(pts, step, offsets, out, pad, s0){
  let acc = s0 || 0;
  for (let i = 0; i < pts.length - 1; i++){
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / l, nz = (x1 - x0) / l;
    for (; acc < l; acc += step) for (const o of offsets){ const x = x0 + (x1 - x0) * acc / l + nx * o, z = z0 + (z1 - z0) * acc / l + nz * o; if (free(x, z, pad || 1) && !out.some(q => Math.hypot(q.x - x, q.z - z) < step * .6)) out.push(sp(x, z)); }
    acc -= l;
  }
}
const inEdge = (x, z) => inPoly(x, z, CG.edge);
ROADS_W.forEach((r, i) => { if (r.hide || r.p.length < 3) return; const o = r.w / 2 + 3.4;
  if (r.kind === 'road') alongPath(r.p, i % 3 ? 17 : 15, [-o, o], i % 3 ? trees : palms, 1.6, 8); else if (r.kind === 'main') alongPath(r.p, 26, [-o - 1, o + 1], trees, 2, 12); });
for (let n = 0, tries = 0; n < 620 && tries < 9000; tries++){
  const x = -485 + rnd() * 395, z = -292 + rnd() * 355;
  if (!inPoly(x, z, FOREST) || !free(x, z, 2.5)) continue;
  trees.push(sp(x, z, 1.1 + rnd() * .4)); n++;
}
for (let n = 0, tries = 0; n < 520 && tries < 9000; tries++){
  const x = -640 + rnd() * 1290, z = -560 + rnd() * 800, far = !inEdge(x, z);
  if (inPoly(x, z, FOREST) || !free(x, z, 5) || (!far && rnd() < .35)) continue;
  (!far && rnd() < .18 ? blooms : trees).push(sp(x, z, far ? 1.3 : 1)); n++;
}
/* one instanced model per spot, split by map cell (ChunkIM in js/00-core.js): off-screen cells are culled, and with o.far the distant ones use a low-poly model */
function instanced(geo, mat, spots, o){ return new ChunkIM(geo, mat, spots, o); }
const bark = M('#8a6f55');
const LOD_PALM = far => ({far, dist:130, size:14, shadowFar:true}), LOD_TREE = far => ({far, dist:150, size:12, shadowFar:true});
const knockSets = [
  {kind:'tree', spots:palms,  ims:[instanced(trunkGeo, M('#ffffff', {vertexColors:true, roughness:.95}), palms, LOD_PALM(trunkFarGeo)), instanced(crownGeo, M('#ffffff', {side:THREE.DoubleSide, roughness:.8, vertexColors:true}), palms, LOD_PALM(crownFarGeo))]},
  {kind:'tree', spots:trees,  ims:[instanced(stumpGeo, bark, trees, LOD_TREE(stumpFarGeo)), instanced(canopyGeo, M('#4f8f3c', {flatShading:true, vertexColors:true}), trees, LOD_TREE(canopyFarGeo))]},
  {kind:'tree', spots:blooms, ims:[instanced(stumpGeo, bark, blooms, LOD_TREE(stumpFarGeo)), instanced(canopyGeo, M('#e2662c', {flatShading:true, vertexColors:true}), blooms, LOD_TREE(canopyFarGeo))]}
];

/* no two trees quite the same green: a private random stream tints each one (lighter, darker, yellower, bluer) */
(function(){
  const rr = mkRng(31337), c = new THREE.Color();
  const tint = (set, sat, spread) => set.spots.forEach((o, i) => {
    const v = .86 - spread / 2 + rr() * spread, h = rr() - .5;
    c.setRGB(v * (1 + h * sat), v * (1 + Math.abs(h) * .05), v * (1 - h * sat * .8)); set.ims[1].setColorAt(i, c);
  });
  tint(knockSets[0], .16, .22); tint(knockSets[1], .34, .34); tint(knockSets[2], .2, .26);
})();

/* lamps */
const lampSpots = [];
for (let z = 206; z <= 250; z += 14) for (const sx of [-1, 1]){ const [x, z1] = CF.A.to(AZ_AX + sx * 9.4, z); lampSpots.push({x, z:z1, r:0, s:1}); }
ROADS_W.forEach(r => { if (r.kind === 'path' && r.p.length > 3){ const out = []; alongPath(r.p, 26, [r.w / 2 + 1.2], out, .2, 6); out.forEach(o => { if (!lampSpots.some(q => Math.hypot(q.x - o.x, q.z - o.z) < 16)) lampSpots.push({x:o.x, z:o.z, r:0, s:1}); }); } });
/* lamp: stepped plinth, slim fluted post with collars, and a hexagonal lantern under a cap */
const postGeo = geoMerge([new THREE.CylinderGeometry(.2, .24, .35, 6).translate(0, .175, 0), new THREE.CylinderGeometry(.13, .17, .3, 6).translate(0, .5, 0),
  new THREE.CylinderGeometry(.065, .085, 3.6, 6, 1, true).translate(0, 2.4, 0), new THREE.CylinderGeometry(.1, .1, .08, 6, 1, true).translate(0, 1.4, 0),
  new THREE.CylinderGeometry(.12, .08, .18, 6).translate(0, 4.22, 0), new THREE.CylinderGeometry(.05, .3, .2, 6).translate(0, 4.92, 0), new THREE.ConeGeometry(.06, .22, 6).translate(0, 5.12, 0),
  ...[0, 1, 2, 3, 4, 5].map(k => new THREE.BoxGeometry(.025, .5, .025).translate(Math.cos(k * Math.PI / 3 + Math.PI / 6) * .24, 4.56, Math.sin(k * Math.PI / 3 + Math.PI / 6) * .24))]);
const bulbGeo = new THREE.CylinderGeometry(.26, .2, .48, 6); bulbGeo.translate(0, 4.56, 0);
const postFarGeo = geoMerge([new THREE.CylinderGeometry(.075, .17, 4.3, 3, 1, true).translate(0, 2.15, 0), new THREE.ConeGeometry(.3, .42, 4).translate(0, 5.0, 0)]), bulbFarGeo = new THREE.CylinderGeometry(.26, .2, .48, 4).translate(0, 4.56, 0);
const LOD_LAMP = far => ({far, dist:110, size:6});
const bulbMat = new THREE.MeshStandardMaterial({color:'#fff8ea', emissive:'#ffd59a', emissiveIntensity:0});
SPORT_HEADS.forEach(m => { m.material = bulbMat; });
knockSets.push({kind:'lamp', spots:lampSpots, ims:[instanced(postGeo, M('#3b3f44', {metalness:.4, roughness:.5}), lampSpots, LOD_LAMP(postFarGeo)), instanced(bulbGeo, bulbMat, lampSpots, LOD_LAMP(bulbFarGeo))]});

/* ---------- sky dressing ---------- */
/* gradient dome: horizon colour (same as the fog) rising to the zenith colour, with a glow and a disc where the sun or moon is.
   Drawn after the opaque scene with depth test on, so only the pixels of open sky are shaded. */
const skyU = {top:{value:new THREE.Color('#4a97e0')}, hor:{value:new THREE.Color('#9fd2ef')}, sunCol:{value:new THREE.Color('#fff4e2')}, sunDir:{value:new THREE.Vector3(0, 1, 0)}, glow:{value:1}};
const sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 24, 12), new THREE.ShaderMaterial({uniforms:skyU, side:THREE.BackSide, depthWrite:false, fog:false,
  vertexShader:'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader:`uniform vec3 top, hor, sunCol, sunDir; uniform float glow; varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir); float h = max(d.y, 0.0), k = 1.0 - pow(1.0 - h, 2.6);
      vec3 c = mix(hor, top, k);
      float s = max(dot(d, sunDir), 0.0);
      c += sunCol * glow * (pow(s, 900.0) * 1.6 + pow(s, 40.0) * 0.22 + pow(s, 5.0) * 0.10) * smoothstep(-0.06, 0.04, d.y);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
    }`}));   /* tone mapping like every other material (js/19-light.js), so the sky still meets the fog at the horizon */
sky.renderOrder = 100; sky.frustumCulled = false; scene.add(sky);
const starGeo = new THREE.BufferGeometry(); const sv = [];
for (let i = 0; i < 1400; i++){ const a = rnd() * 6.283, e = Math.asin(.08 + rnd() * .92), R = 4000; sv.push(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R); }
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3));
const starMat = new THREE.PointsMaterial({color:'#ffffff', size:1.7, sizeAttenuation:false, transparent:true, opacity:0, fog:false, depthWrite:false});
const stars = new THREE.Points(starGeo, starMat); scene.add(stars);
const moonMat = new THREE.MeshBasicMaterial({color:'#f4f0da', transparent:true, opacity:0, fog:false});
const moon = new THREE.Mesh(new THREE.SphereGeometry(70, 24, 16), moonMat); scene.add(moon);
/* cumulus: each cloud is one merged mesh of puffs with a flat base, lit top and a cool grey belly (vertex colours, tinted by time of day) */
const cloudMat = new THREE.MeshLambertMaterial({color:'#ffffff', vertexColors:true, transparent:true, opacity:.95, depthWrite:false});
const clouds = [];
(function(){
  const rr = mkRng(5150), top = new THREE.Color('#ffffff'), belly = new THREE.Color('#b9c3cf'), C = new THREE.Color();
  const puffGeo = (s, sx, sy, sz, x, y, z) => {
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
    for (let k = 0; k < p.count; k++){ if (p.getY(k) < -.25) p.setY(k, -.25 - (p.getY(k) + .25) * .12); }
    return g.scale(s * sx, s * sy, s * sz).translate(x, y, z);
  };
  for (let i = 0; i < 16; i++){
    const parts = [];
    /* same rnd() calls as the old per-puff meshes, so everything placed after the clouds stays put */
    for (let j = 0, n = 4 + (rnd() * 4 | 0); j < n; j++){ const s = 18 + rnd() * 18; parts.push(puffGeo(s, 1.4, .55, 1, j * 22 - n * 10 + rnd() * 8, rnd() * 6, rnd() * 18 - 9)); }
    const n2 = 2 + (rr() * 3 | 0);
    for (let j = 0; j < n2; j++){ const s = 12 + rr() * 10; parts.push(puffGeo(s, 1.1, .8, 1, (rr() - .5) * 60, 8 + rr() * 6, (rr() - .5) * 14)); }
    const g = geoMerge(parts), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++){ C.copy(belly).lerp(top, Math.min(1, Math.max(0, (p.getY(k) + 6) / 20))); c[k * 3] = C.r; c[k * 3 + 1] = C.g; c[k * 3 + 2] = C.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, cloudMat); m.renderOrder = -1;
    m.position.set(rnd() * 3000 - 1500, 320 + rnd() * 120, rnd() * 2400 - 1200); scene.add(m); clouds.push(m);
  }
})();

P.moved = true;   /* from here on P() gives real places: a point of the old plan goes through campusNew() (js/08-campus.js) */

/* ---------- checkpoints ---------- */
const CPW = [
  ['南门', ...CF.A.to(96, 252)], ['A3 百姓大楼', ...CF.A.to(103, 127.5)], ['音乐岛', 6, -143], ['中心湖', 236, 8],
  ['LY3 食堂', ...lkLoc(0, 38)], ['D6 食堂', ...P(1545, 175)], ['田径场', FIELD.x, FIELD.z], ['研究生中心', -438, -10]
];
const CPS = CPW.map(([name, x, z]) => ({name, x, z}));
const coinGeo = new THREE.CylinderGeometry(1.5, 1.5, .32, 36); coinGeo.rotateX(Math.PI / 2);
const coinIn = new THREE.TorusGeometry(1, .13, 8, 36);
const coinMat = M('#e0b23c', {metalness:.65, roughness:.3, emissive:'#7a5208', emissiveIntensity:.5});
/* light columns and ground rings (check-in coins, order rings, activity starts, the story's ring) fade out within a few metres of the camera:
   standing in one used to wash the whole screen white, and the story sends you into them all the time. Same material, one more line of shader */
function glowNear(mat){
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <project_vertex>', '#include <project_vertex>\nvNear = -mvPosition.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= smoothstep(5.0, 20.0, vNear);');
  };
  mat.customProgramCacheKey = () => 'glowNear'; return mat;
}
const beamGeo = new THREE.CylinderGeometry(.8, .8, 80, 14, 1, true); beamGeo.translate(0, 40, 0);
const chipsEl = $('#chips');
CPS.forEach(cp => {
  const g = new THREE.Group(); g.position.set(cp.x, 2.4, cp.z);
  const coin = new THREE.Mesh(coinGeo, coinMat); coin.castShadow = true; coin.add(new THREE.Mesh(coinIn, coinMat));
  const bm = glowNear(new THREE.MeshBasicMaterial({color:'#ffd56a', transparent:true, opacity:.24, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide}));
  const beam = new THREE.Mesh(beamGeo, bm); beam.position.y = -2.4;
  g.add(coin, beam); scene.add(g);
  Object.assign(cp, {g, coin, bm, done:false, fade:1, phase:rnd() * 6});
  const chip = document.createElement('span'); chip.textContent = cp.name; chipsEl.appendChild(chip); cp.chip = chip;
});
let collected = 0, walkStart = 0, finished = false;

/* ---------- time of day ---------- */
const P3 = {
  /* bg = horizon and fog colour, top = zenith colour, glow = strength of the halo round the sun or moon */
  day:  {bg:'#a8d8f0', top:'#3f8fe0', glow:.9,  hs:'#e2f0ff', hg:'#5a7040', hi:.68, sc:'#fff3dc', si:1.08, d:[.35,.9,.28],  win:0,   lamp:0,   stars:0,  moon:0, cloud:.95, cc:'#ffffff', water:'#5c7450', fn:900, ff:2600},
  dusk: {bg:'#f2a878', top:'#4f5f9e', glow:1.5, hs:'#ffcfa6', hg:'#4a3d38', hi:.5,  sc:'#ffa860', si:1.02, d:[-.9,.26,.25], win:.8,  lamp:.9,  stars:.1, moon:0, cloud:.8,  cc:'#ffcdb6', water:'#7b6f90', fn:700, ff:2200},
  night:{bg:'#142548', top:'#050b1d', glow:.35, hs:'#3a5385', hg:'#0e1218', hi:.42, sc:'#a9bdf5', si:.34, d:[-.35,.85,-.4],win:1.2, lamp:1.5, stars:1,  moon:1, cloud:.14, cc:'#3a4560', water:'#16263f', fn:550, ff:1900}
};
const P3_COL = ['bg','top','hs','hg','sc','cc','water'], P3_NUM = ['hi','si','win','lamp','stars','moon','cloud','fn','ff','glow'];
for (const k in P3){ const p = P3[k]; P3_COL.forEach(f => p[f] = new THREE.Color(p[f])); p.d = new THREE.Vector3(...p.d).normalize(); }
const cur = {d:P3.day.d.clone()};
P3_COL.forEach(f => cur[f] = P3.day[f].clone()); P3_NUM.forEach(f => cur[f] = P3.day[f]);
let tgt = P3.day;
function applyTime(k){
  const to = typeof clockTarget === 'function' ? clockTarget(tgt) : tgt;   /* outdoors: the sky of the clock's hour (js/17-clock.js) */
  for (const f of P3_COL) cur[f].lerp(to[f], k);
  cur.d.lerp(to.d, k).normalize();
  for (const f of P3_NUM) cur[f] += (to[f] - cur[f]) * k;
  scene.background.copy(cur.bg); scene.fog.color.copy(cur.bg); scene.fog.near = cur.fn; scene.fog.far = cur.ff;
  skyU.hor.value.copy(cur.bg); skyU.top.value.copy(cur.top); skyU.sunCol.value.copy(cur.sc); skyU.sunDir.value.copy(cur.d); skyU.glow.value = cur.glow;
  sky.position.copy(camera.position);
  hemi.color.copy(cur.hs); hemi.groundColor.copy(cur.hg); hemi.intensity = cur.hi;
  sun.color.copy(cur.sc); sun.intensity = cur.si; sun.position.copy(cur.d).multiplyScalar(1000).add(sun.target.position);
  for (const m of wallMats) m.emissiveIntensity = cur.win;
  eaveMat.emissiveIntensity = Math.min(1.6, cur.lamp * 1.3);
  bulbMat.emissiveIntensity = cur.lamp;
  furLampMat.emissiveIntensity = cur.lamp; LY3_GLASS.emissiveIntensity = cur.lamp * .55;
  starMat.opacity = cur.stars; stars.visible = cur.stars > .01;
  moonMat.opacity = cur.moon; moon.visible = cur.moon > .01; moon.position.copy(cur.d).multiplyScalar(3600);
  cloudMat.opacity = cur.cloud; cloudMat.color.copy(cur.cc);
  waterMat.color.copy(cur.water);
  /* afternoon shower: grey the sky, thicken the haze, dim the sun, light the lamps; wet surfaces darken and turn glossy */
  const r = wx.rain;
  if (r > .001){
    const l = (cur.bg.r * .3 + cur.bg.g * .59 + cur.bg.b * .11) * .82;
    _rainC.setRGB(l * .93, l * .98, l * 1.06); scene.background.lerp(_rainC, r * .85); scene.fog.color.copy(scene.background);
    skyU.hor.value.copy(scene.background); skyU.top.value.lerp(_rainC.multiplyScalar(.8), r * .9); skyU.glow.value = cur.glow * (1 - r);
    scene.fog.near = cur.fn * (1 - .6 * r); scene.fog.far = cur.ff * (1 - .45 * r);
    hemi.intensity = cur.hi * (1 - .12 * r); sun.intensity = cur.si * (1 - .7 * r);
    cloudMat.opacity = cur.cloud + (1 - cur.cloud) * r; _rainC.copy(cur.cc).multiplyScalar(.62); cloudMat.color.lerp(_rainC, r);
    waterMat.color.lerp(_rainC.setRGB(l * .55, l * .62, l * .7), r * .6);
    bulbMat.emissiveIntensity = Math.max(cur.lamp, r * .9); furLampMat.emissiveIntensity = bulbMat.emissiveIntensity; LY3_GLASS.emissiveIntensity = bulbMat.emissiveIntensity * .55;
  }
  if (Math.abs(wx.wet - lastWet) > .002 || (wx.wet === 0 && lastWet !== 0)){
    lastWet = wx.wet;
    for (const [m, c, r0, r1] of wetMats){ m.color.copy(c).multiplyScalar(1 - .32 * lastWet); m.roughness = r0 + (r1 - r0) * lastWet; }
  }
}
const _rainC = new THREE.Color(); let lastWet = 0;
document.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => {
  tgt = P3[b.dataset.t];
  document.querySelectorAll('[data-t]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
}));
