/* XMUM 校园漫游 · 校园的地面和边界（重建第二步）：红砖车道、停车位、台阶、挡土墙、护栏、校界栏杆、行道树、东门、球场、东南环岛的岛心
   位置照 OpenStreetMap（(c) OpenStreetMap contributors, ODbL）；车位的疏密、砖路和沥青的分法照学校航拍的印象，数量是估的。
   这里只有数据和函数：js/10-world.js 在铺路、建楼、种树的各步里调用（grParking、grWalls、grSteps 在楼建好之后、树种下之前，好让树避开）。
   停着的车只是摆设，开不走；它们各占一小格（GR.hit），不进 colliders，免得每次碰撞都多查几百个盒子。 */
'use strict';
const GR = {
  /* campus roads paved with red brick (the rest are asphalt): the LY blocks, the inside of the D zone, D6's ring, and their drop-off loops */
  BRICK:new Set('986021 986022 986023 986024 986025 986026 986027 986028 986029 986030 986031 986032 986033 986034 696691 694676 694674 495478 495479 518698 495481 495482 318564 517396'.split(' ')),
  LOT:new Set('491441 491442 491443 491444 491445 491446 491447 491448 491449 590738'.split(' ')),   /* the aisles of the north-east car park: no kerb, no centre line */
  thin:[], boxes:new Map(), cars:[], solid:[], hedge:[], Q:12,   /* solid: rails, walls and kerbs, all drawn as one mesh (grSolid) */
  /* oriented boxes on the ground, kept by 12 m squares. k: 'bay' (nothing grows there), 'car' (solid) */
  put(k, x, z, hx, hz, h, o){ const b = {k, x, z, hx, hz, c:Math.cos(h), s:Math.sin(h), o}, r = Math.hypot(hx, hz); for (let j = Math.floor((z - r) / this.Q); j <= (z + r) / this.Q; j++) for (let i = Math.floor((x - r) / this.Q); i <= (x + r) / this.Q; i++){ const q = i * 4096 + j; let a = this.boxes.get(q); if (!a) this.boxes.set(q, a = []); a.push(b); } return b; },
  at(x, z, R, k){ const q = this.Q; for (let j = Math.floor((z - R) / q); j <= (z + R) / q; j++) for (let i = Math.floor((x - R) / q); i <= (x + R) / q; i++) for (const b of this.boxes.get(i * 4096 + j) || []){
      if (k && b.k !== k || b.o && (b.o.down || b.o.hidden)) continue; const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * b.c - dz * b.s) < b.hx + R && Math.abs(dx * b.s + dz * b.c) < b.hz + R) return true; } return false; },
  hit(x, z, R){ return this.at(x, z, R, 'car'); },
  /* the parked cars within R, as boxes like the ones in colliders (js/40-vehicles.js slides along them) */
  near(x, z, R, out){ const q = this.Q; for (let j = Math.floor((z - R) / q); j <= (z + R) / q; j++) for (let i = Math.floor((x - R) / q); i <= (x + R) / q; i++) for (const b of this.boxes.get(i * 4096 + j) || []) if (b.k === 'car' && !(b.o && (b.o.down || b.o.hidden))){ const k = b.col || (b.col = {t:0, cx:b.x, cz:b.z, hx:b.hx, hz:b.hz, c:b.c, s:b.s}); if (!out.includes(k)) out.push(k); } }
};

/* ---------- sheets laid on the ground: triangles [x, z, x, z, x, z, ...] cut along the squares of the height grid, so they fold exactly where the ground folds ---------- */
function grCut(xz){
  const out = [], C = CG.C, clip = (P, a, b, c) => { const o = []; for (let i = 0, j = P.length - 1; i < P.length; j = i++){ const p = P[j], q = P[i], u = a * p[0] + b * p[1] - c, v = a * q[0] + b * q[1] - c; if ((u >= 0) !== (v >= 0)){ const t = u / (u - v); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } if (v >= 0) o.push(q); } return o; };
  for (let t = 0; t < xz.length; t += 6){ const T = [[xz[t], xz[t + 1]], [xz[t + 2], xz[t + 3]], [xz[t + 4], xz[t + 5]]], X = T.map(p => p[0]), Z = T.map(p => p[1]);
    const i0 = Math.floor((Math.min(...X) - CG.x0) / C), i1 = Math.floor((Math.max(...X) - CG.x0) / C), j0 = Math.floor((Math.min(...Z) - CG.z0) / C), j1 = Math.floor((Math.max(...Z) - CG.z0) / C);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++){ const x = CG.x0 + i * C, z = CG.z0 + j * C, sq = clip(clip(clip(clip(T, 1, 0, x), -1, 0, -x - C), 0, 1, z), 0, -1, -z - C); if (sq.length < 3) continue;
      for (const s of [1, -1]){ const P = clip(sq, s, s, s * (x + z + C)); for (let k = 1; k < P.length - 1; k++) if (Math.abs((P[k][0] - P[0][0]) * (P[k + 1][1] - P[0][1]) - (P[k][1] - P[0][1]) * (P[k + 1][0] - P[0][0])) > 1e-3) out.push(...P[0], ...P[k], ...P[k + 1]); } } }
  return out;
}
/* one mesh per material, shown cell by cell like the roads (campusBatch, js/08-campus.js); black-hole mode swaps in the flat copy. noFar: too fine to see from far away. wall: metres one picture covers, for a steep face (the picture stands upright: along x or z, and up) */
function grLay(mat, up, xz, order, noFar, wall){
  const uv = [], cells = new Map(), flat = [], lift = [], nor = [], parts = [];
  for (let t = 0; t < xz.length; t += 6){ const T = xz.slice(t, t + 6), c = campusCell((T[0] + T[2] + T[4]) / 3, (T[1] + T[3] + T[5]) / 3); if ((T[2] - T[0]) * (T[5] - T[1]) - (T[3] - T[1]) * (T[4] - T[0]) > 0) T.push(...T.splice(2, 2)); let a = cells.get(c); if (!a) cells.set(c, a = []); a.push(...T); }
  for (const [cell, list] of cells){ const part = {cell, near:[], far:[]}; parts.push(part);
    for (const far of noFar ? [false] : [false, true]){ const u = up + (far ? .28 : 0), map = new Map(), out = far ? part.far : part.near;
      let ax = 0; for (let i = 0; i < list.length; i += 2){ if (wall && i % 6 === 0){ const Y = [0, 2, 4].map(q => groundRaw(list[i + q], list[i + q + 1])), a = list[i + 2] - list[i], b = list[i + 3] - list[i + 1], c = list[i + 4] - list[i], d = list[i + 5] - list[i + 1], e = Y[1] - Y[0], f = Y[2] - Y[0]; ax = Math.abs(e * d - f * b) > Math.abs(a * f - c * e) ? 1 : 0; }
        const x = list[i], z = list[i + 1], key = (Math.round(x * 200) * 2097152 + Math.round(z * 200)) * 2 + ax; let v = map.get(key);
        if (v == null){ map.set(key, v = flat.length / 3); const gx = (groundRaw(x + 1.5, z) - groundRaw(x - 1.5, z)) / 3, gz = (groundRaw(x, z + 1.5) - groundRaw(x, z - 1.5)) / 3, l = Math.hypot(gx, 1, gz); flat.push(x, u, z); lift.push(x, groundRaw(x, z) + u, z); if (wall) uv.push((ax ? z : x) / wall, groundRaw(x, z) * 1.25 / wall); nor.push(-gx / l, 1 / l, -gz / l); }
        out.push(v); } } }
  const g = new THREE.BufferGeometry(), attr = new THREE.Float32BufferAttribute(lift, 3); g.setAttribute('position', attr); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (wall) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  AZ.roads.push({attr, flat:new Float32Array(flat), lift:new Float32Array(lift)}); campusBatch(g, parts);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = order || 5; scene.add(m); return m;
}
const grQuad = (out, a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
/* walk along a line: f(s, x, z, ux, uz) every `step` metres */
function grWalk(p, step, f, s0){
  let s = 0, next = s0 || 0; for (let i = 1; i < p.length; i++){ const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az) || 1e-6, ux = (bx - ax) / l, uz = (bz - az) / l; for (; next < s + l; next += step) f(next, ax + ux * (next - s), az + uz * (next - s), ux, uz); s += l; }
}
const grRoad = id => ROADS_W.find(r => r.id === id);
const grOther = (own, x, z, pad) => ROADS_W.some(r => r !== own && !r.hide && (() => { const b = r.bb || (r.bb = r.p.reduce((q, [u, v]) => [Math.min(q[0], u), Math.min(q[1], v), Math.max(q[2], u), Math.max(q[3], v)], [1e9, 1e9, -1e9, -1e9])), m = r.w / 2 + pad; return x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m && r.p.some((p, i) => i && segDist(x, z, r.p[i - 1], p) < m); })());

/* ---------- parking bays along the roads. [road, side (1 / -1: right or left of the way it was drawn, 0 both), kind, share taken, keep(x, z)] ---------- */
const GR_BAYS = [
  ['491442', 0, 'perp', .62], ['491443', 0, 'perp', .55], ['491445', 1, 'perp', .5], ['491446', 0, 'perp', .6], ['491447', 0, 'perp', .55], ['491448', 0, 'perp', .45], ['491449', 0, 'perp', .35], ['590738', 0, 'perp', .55],
  ['495472', 0, 'perp', .72, (x, z) => x > 275 && z < -185],
  ['517396', -1, 'perp', .7], ['517396', 1, 'perp', .7, (x, z) => z > -262 ? false : true],
  ['534895', 0, 'perp', .7, (x, z) => z < -121.5],
  ['496741', 0, 'perp', .66, (x, z) => z < -46 && x < 364],
  ['134071', 0, 'perp', .55, (x, z) => x > 495 && z > -95 && z < 225],
  ['694675', 0, 'par', .8, (x, z) => z < -366], ['694677', 0, 'par', .75, (x, z) => z < -366 && x > -105], ['353768', 0, 'par', .6, (x, z) => x < 262 && x > 40 && z > -350]
];
function grParking(){
  const tar = [], brick = [], line = [], stops = [], rr = mkRng(20261), COL = ['#e9e9e6', '#e9e9e6', '#e9e9e6', '#b9bdc0', '#b9bdc0', '#33363c', '#33363c', '#7b8187', '#8d2a24', '#27466b', '#c9b99a', '#7d2f33'].map(c => new THREE.Color(c));
  for (const [id, side, kind, share, keep] of GR_BAYS){ const r = grRoad(id); if (!r) continue; const perp = kind === 'perp', W = perp ? 2.6 : 6.2, D = perp ? 5.1 : 2.4, e0 = r.w / 2 - .08, red = GR.BRICK.has(id);
    for (const sd of side ? [side] : [1, -1]){ let last = -9;
      grWalk(r.p, W, (s, x0, z0, ux, uz) => {
        const nx = -uz * sd, nz = ux * sd, P = (a, o) => [x0 + ux * a + nx * o, z0 + uz * a + nz * o], [cx, cz] = P(W / 2, e0 + D / 2); if (keep && !keep(cx, cz)) return;
        const pts = [[.1, e0 + .8], [W - .1, e0 + .8], [.1, e0 + D], [W - .1, e0 + D], [W / 2, e0 + D * .6]].map(q => P(...q));
        if (pts.some(([x, z]) => grOther(r, x, z, 1.5) || hitsBuilding(x, z, .6) || GR.at(x, z, -.25, 'bay') || CAMPUS_EDGE.some(e => segDist(x, z, e[0], e[1]) < 2) || lakes.some(L => inPoly(x, z, L)) || AZ.cover(...CF.A.from(x, z)) > 0)) return;
        const Y = pts.map(([x, z]) => groundRaw(x, z)); if (Math.max(...Y) - Math.min(...Y) > (perp ? .75 : .7)) return;
        if (infos.some(i => i.spawn && Math.hypot(i.spawn[0] - cx, i.spawn[1] - cz) < 5)) return;
        const h = Math.atan2(nx, nz); GR.put('bay', cx, cz, W / 2, D / 2 + .3, h); grQuad(red ? brick : tar, P(0, e0), P(W, e0), P(W, e0 + D), P(0, e0 + D));
        const ln = (a, b, c, d) => grQuad(line, P(a, b), P(c, b), P(c, d), P(a, d)); if (s - last > W * 1.5) ln(-.06, e0 + .3, .06, e0 + D); ln(W - .06, e0 + .3, W + .06, e0 + D); if (!perp) ln(0, e0 + D - .1, W, e0 + D); last = s;
        if (perp){ const [sx, sz] = P(W / 2, e0 + D - .55); stops.push({x:sx, z:sz, y:groundRaw(sx, sz), r:h, s:1}); }
        if (rr() < share){ const back = rr() < .4, o = P(W / 2 + (rr() - .5) * .3, e0 + D / 2 - (perp ? .05 : 0) + (rr() - .5) * .3), hd = perp ? h + (back ? Math.PI : 0) : Math.atan2(ux, uz); GR.cars.push({x:o[0], z:o[1], r:hd + (rr() - .5) * .06, s:1, t:rr() < .45 ? 1 : 0, col:COL[rr() * COL.length | 0]}); }
      }, 4); } }
  if (tar.length) grLay(regWet(flatMat('#686660', 5), .28), .056, grCut(tar), 5);
  if (brick.length) grLay(GR.bayMat = regWet(flatMat('#7a4a3c', 5), .3), .056, grCut(brick), 5);
  if (line.length) grLay(flatMat('#efece4', 8), .068, grCut(line), 6, true);
  /* wheel stops */
  { const im = instanced(new THREE.BoxGeometry(1.7, .13, .2).translate(0, .065, 0), M('#c6c0b4', {roughness:.9}), stops, {dist:60, cell:90, size:3, shadow:false}); AZ.meshes.push(im); }
  /* the cars: a hatchback and a saloon, body colour per car. Knocked about and swallowed like the benches (knockSets), but solid until then */
  for (const t of [0, 1]){ const list = GR.cars.filter(c => c.t === t); if (!list.length) continue; const [geo, far] = grCarGeo(t), im = instanced(geo, M('#ffffff', {vertexColors:true, roughness:.38, metalness:.15}), list, {far, dist:45, cell:60, size:5, shadow:false});
    list.forEach((c, i) => { im.setColorAt(i, c.col); GR.put('car', c.x, c.z, .92, t ? 2.2 : 1.88, c.r, c); }); GR.sets = (GR.sets || []).concat({kind:'park', spots:list, ims:[im]}); }
}
/* a parked car, low-poly: the side drawn as an outline and pushed across the width, tapered toward the roof. White where the paint goes (tinted per car) */
function grCarGeo(saloon){
  const L = saloon ? 2.2 : 1.84, W = .88, parts = [], pos = [], col = [], tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) col.push(...k); }, quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
  const body = saloon ? [[-L, .3], [-L, .82], [-L + .12, .93], [-1.25, .98], [1.02, .93], [L - .16, .76], [L, .6], [L, .3]] : [[-L, .3], [-L, .8], [-L + .06, .98], [-1.3, 1.0], [.86, .96], [L - .16, .78], [L, .6], [L, .3]];
  const cab = saloon ? [[-1.5, .97], [-.86, 1.42], [.1, 1.45], [.98, .94]] : [[-L + .1, .98], [-1.4, 1.5], [.12, 1.52], [.92, .96]];
  const P = (o, w) => [w, o[1], o[0]], wh = [1, 1, 1], gl = [.23, .28, .33], sk = [.12, .12, .13], K = 0.76, sh = [.95, .95, .96];
  for (let i = 0; i < body.length - 1; i++) quad(P(body[i], W), P(body[i], -W), P(body[i + 1], -W), P(body[i + 1], W), i === 0 || i === 6 ? sh : wh);
  for (const s of [1, -1]){ for (let i = 1; i < body.length - 1; i++) s > 0 ? tri(P(body[0], W), P(body[i], W), P(body[i + 1], W), sh) : tri(P(body[0], -W), P(body[i + 1], -W), P(body[i], -W), sh); }
  const up = i => i === 1 || i === 2 ? K : W * .97; for (let i = 0; i < 3; i++) quad(P(cab[i], up(i)), P(cab[i], -up(i)), P(cab[i + 1], -up(i + 1)), P(cab[i + 1], up(i + 1)), i === 1 ? wh : gl);
  for (const s of [1, -1]){ const Q = cab.map((q, i) => P(q, s * up(i))); s > 0 ? quad(Q[0], Q[1], Q[2], Q[3], gl) : quad(Q[3], Q[2], Q[1], Q[0], gl);
    const m = (cab[1][0] + cab[2][0]) / 2, a = [s * (W * .97 + .012), .97, m], b = [s * (K + .012), 1.46, m], c = [s * (K + .012), 1.46, m + .09], d = [s * (W * .97 + .012), .97, m + .09]; s > 0 ? quad(a, b, c, d, wh) : quad(d, c, b, a, wh); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); parts.push(g);
  const bx = (w, h, d, x, y, z, c) => parts.push(geoTint(new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z), c));
  for (const s of [1, -1]) for (const z of [-L * .6, L * .6]) parts.push(geoTint(new THREE.CylinderGeometry(.31, .31, .2, 8).rotateZ(Math.PI / 2).translate(s * (W - .07), .31, z).toNonIndexed(), '#1c1c1e'), geoTint(new THREE.CylinderGeometry(.18, .18, .02, 6).rotateZ(Math.PI / 2).translate(s * (W + .035), .31, z).toNonIndexed(), '#a7abb0'));
  bx(W * 2 + .02, .16, .1, 0, .38, L, '#2a2b2e'); bx(W * 2 + .02, .16, .1, 0, .38, -L, '#2a2b2e');
  for (const s of [1, -1]){ bx(.36, .13, .06, s * .62, .68, L - .04, '#f3f3ea'); bx(.3, .16, .05, s * .66, .8, -L - .005, '#b0201c'); }
  bx(.46, .12, .03, 0, .5, L + .05, '#101012'); bx(.46, .12, .03, 0, .56, -L - .03, '#101012');
  /* far: two boxes */
  const far = geoMerge([geoTint(new THREE.BoxGeometry(W * 2, .66, L * 2).translate(0, .64, 0).toNonIndexed(), '#f0f0f0'), geoTint(new THREE.BoxGeometry(K * 2, .5, saloon ? 1.9 : 2.3).translate(0, 1.2, saloon ? -.25 : -.45).toNonIndexed(), '#4c5358')]);
  return [geoMerge(parts), far];
}

/* ---------- steep paths: broad granite steps with a handrail each side. The ground under them stays a smooth slope, so walkers, scooters and cars all get up ---------- */
/* r.stairs: the points (one a metre) of a path that are steps; the brick is left out there (js/10-world.js) */
function grStairs(){
  for (const r of ROADS_W){ if (r.kind !== 'path' || r.hide || !r.p) continue; const pt = []; grWalk(r.p, 1, (s, x, z, ux, uz) => pt.push([x, z, ux, uz, groundRaw(x, z)]));
    const n = pt.length, sl = pt.map((_, i) => { const a = pt[Math.max(0, i - 2)], b = pt[Math.min(n - 1, i + 2)]; return Math.abs(b[4] - a[4]) / Math.max(1, Math.min(n - 1, i + 2) - Math.max(0, i - 2)); });
    const on = pt.map((p, i) => sl[i] > .125 && !(AZ.cover(...CF.A.from(p[0], p[1])) > 0) && !grOther(r, p[0], p[1], .4));
    for (let i = 0; i < n;){ if (!on[i]){ i++; continue; } let e = i; while (e < n - 1 && on[e + 1]) e++; if (e - i >= 5){ (r.stairs = r.stairs || []).push(...pt.slice(i, e + 1)); (r.flights = r.flights || []).push({pt, sl, i, e}); } i = e + 1; } }
}
function grSteps(){
  const treads = [], rail = [], S = '#5b6066';
  for (const r of ROADS_W) for (const {pt, sl, i, e} of r.flights || []){ const n = pt.length; {
        const at = s => { const k = Math.min(n - 2, Math.max(0, Math.floor(s))), t = s - k, a = pt[k], b = pt[k + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2], a[3]]; };
        for (let s = i; s < e;){ const d = Math.max(.42, Math.min(1, .13 / sl[Math.round(s)])), [x, z, ux, uz] = at(s + d / 2); treads.push({x, z, y:groundRaw(x, z) + .075, r:Math.atan2(ux, uz), s:1, d, w:r.w}); s += d; }
        for (const sd of [1, -1]){ let was = null; const m = Math.max(2, Math.round((e - i) / 1.9)); for (let k = 0; k <= m; k++){ const [x, z, ux, uz] = at(i + (e - i) * k / m), px = x - uz * sd * (r.w / 2 + .12), pz = z + ux * sd * (r.w / 2 + .12), y = groundRaw(px, pz); rail.push(geoTint(new THREE.CylinderGeometry(.03, .03, 1.1, 5).toNonIndexed().translate(px, y + .45, pz), S));
            if (was) for (const h of [.98, .55]) rail.push(geoTint(rodGeo(h > .9 ? .035 : .02, h > .9 ? .035 : .02, [was[0], was[1] + h, was[2]], [px, y + h, pz], 5).toNonIndexed(), S)); was = [px, y, pz]; } } } }
  GR.treads = treads; if (!treads.length) return;
  for (const t of treads) for (const [w, h, d, y, z, c] of [[t.w, .3, t.d, -.15, 0, '#b3aa9a'], [t.w + .01, .05, .07, -.02, t.d / 2 - .03, '#8f8779'], [t.w + .01, .05, .07, -.02, .03 - t.d / 2, '#8f8779']]) GR.solid.push(geoAt(geoTint(new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(0, y, z), c), t.x, t.y, t.z, 0, t.r, 0));
  GR.solid.push(...rail);
}

/* ---------- banks beside the campus roads: where the land climbs more than about 2 m right behind the kerb, a granite wall with a planted shelf behind it; where it falls away as fast, a rail ---------- */
function grWalls(){
  const deco = [], hedge = [], ST = ['#a79f91', '#b0a89a', '#9d9587', '#a39a8a'], D = mkRng(7717), info = [];
  const quad = (a, b, c, e, col) => deco.push(quadGeo(a, b, c, e, col));
  for (const r of ROADS_W){ if ((r.kind !== 'road' && r.kind !== 'path') || r.hide || /^grad/.test(r.id) || r.id === 'garage') continue; const o0 = r.w / 2 + (r.kind === 'road' ? 1.75 : 1), STEP = 2.5;
    for (const sd of [1, -1]){ const pt = []; grWalk(r.p, STEP, (s, x, z, ux, uz) => { const nx = -uz * sd, nz = ux * sd, G = o => groundRaw(x + nx * o, z + nz * o), g0 = G(o0), rise = G(o0 + 4) - g0; let ok = x > -330 && !(AZ.cover(...CF.A.from(x, z)) > 0) && !roadHidden(r, x, z);
          for (const o of [o0 - .2, o0 + 1.2, o0 + 2.6]){ const qx = x + nx * o, qz = z + nz * o; if (ok && (hitsBuilding(qx, qz, .5) || onRoad(qx, qz, r.kind === 'road' ? 1.35 : .6) || GR.at(qx, qz, .3) || lakes.some(L => inPoly(qx, qz, L)))) ok = false; }
          if (ok && infos.some(i => i.spawn && Math.hypot(i.spawn[0] - x - nx * o0, i.spawn[1] - z - nz * o0) < 6)) ok = false;
          pt.push({x, z, nx, nz, g0, rise, k:!ok ? 0 : rise > 1.9 ? 1 : rise < -2.1 ? -1 : 0}); }, STEP / 2);
      for (let i = 1; i < pt.length - 1; i++) if (!pt[i].k && pt[i - 1].k && pt[i - 1].k === pt[i + 1].k && Math.abs(pt[i].rise) > 1.2) pt[i].k = pt[i - 1].k;
      for (let i = 0; i < pt.length;){ const k = pt[i].k; let e = i; while (e < pt.length - 1 && pt[e + 1].k === k && Math.hypot(pt[e + 1].x - pt[e].x, pt[e + 1].z - pt[e].z) < STEP * 1.3) e++;
        if (k && e - i >= 6){ const R = pt.slice(i, e + 1); info.push([r.id, k, (e - i) * STEP, Math.round(R[0].x), Math.round(R[0].z)]); const at = (q, o) => [q.x + q.nx * o, q.z + q.nz * o];
          if (k > 0){ /* the wall's top: level with the ground 2.6 m behind its face, at most 2.4 m, smoothed, low at the two ends */
            let top = R.map((q, j) => { const [x, z] = at(q, o0 + 2.6), f = Math.min(1, (Math.min(j, R.length - 1 - j) + .6) / 2); return Math.max(.45, Math.min(2.4, groundRaw(x, z) - q.g0) * f); }); for (let t = 0; t < 12; t++) top = top.map((v, j) => (top[Math.max(0, j - 1)] + 2 * v + top[Math.min(top.length - 1, j + 1)]) / 4);
            const back = R.map((q, j) => { for (let o = o0 + .6; o < o0 + 5; o += .2) if (groundRaw(...at(q, o)) > q.g0 + top[j] - .08) return o; return o0 + 5; });
            for (let j = 0; j < R.length - 1; j++){ const a = R[j], b = R[j + 1], A = at(a, o0), B = at(b, o0), A1 = at(a, o0 + .42), B1 = at(b, o0 + .42), A2 = at(a, back[j] + .3), B2 = at(b, back[j + 1] + .3), ya = a.g0 + top[j], yb = b.g0 + top[j + 1], fl = (p, q, u, v, col) => sd > 0 ? quad(q, p, v, u, col) : quad(p, q, u, v, col);
              const n = Math.max(1, Math.round(Math.max(top[j], top[j + 1]) / .48)); for (let c = 0; c < n; c++){ const y = (g, t, f) => g - .35 + (t + .35) * f; fl([A[0], y(a.g0, top[j], c / n), A[1]], [B[0], y(b.g0, top[j + 1], c / n), B[1]], [B[0], y(b.g0, top[j + 1], (c + 1) / n) , B[1]], [A[0], y(a.g0, top[j], (c + 1) / n), A[1]], ST[(D() * 4) | 0]); }
              const oA = at(a, o0 - .06), oB = at(b, o0 - .06); fl([oA[0], ya - .02, oA[1]], [oB[0], yb - .02, oB[1]], [oB[0], yb + .12, oB[1]], [oA[0], ya + .12, oA[1]], '#cfc8b9'); fl([oA[0], ya + .12, oA[1]], [oB[0], yb + .12, oB[1]], [B1[0], yb + .12, B1[1]], [A1[0], ya + .12, A1[1]], '#d6cfc1');
              fl([A1[0], ya + .1, A1[1]], [B1[0], yb + .1, B1[1]], [B2[0], yb - .02, B2[1]], [A2[0], ya - .02, A2[1]], D() < .5 ? '#5b7a3c' : '#64843f');
              if (top[j] > .9){ const h = at(a, o0 + 1), h2 = at(b, o0 + 1); hedge.push({x:(h[0] + h2[0]) / 2, z:(h[1] + h2[1]) / 2, y:(ya + yb) / 2 + .02, r:Math.atan2(h2[0] - h[0], h2[1] - h[1]) + Math.PI / 2, s:.95}); }
              const c = addBox((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, .3, Math.hypot(B[0] - A[0], B[1] - A[1]) / 2 + .1, Math.atan2(B[0] - A[0], B[1] - A[1])); if (Math.max(top[j], top[j + 1]) > .7) AZ.cols.push(c); else colliders.splice(colliders.indexOf(c), 1); }
            for (const j of [0, R.length - 1]){ const q = R[j], A = at(q, o0 - .06), B = at(q, back[j] + .3), y = q.g0 + top[j]; quad([A[0], q.g0 - .35, A[1]], [B[0], q.g0 - .35, B[1]], [B[0], y, B[1]], [A[0], y + .12, A[1]], ST[0]); quad([B[0], q.g0 - .35, B[1]], [A[0], q.g0 - .35, A[1]], [A[0], y + .12, A[1]], [B[0], y, B[1]], ST[0]); }
          } else { let was = null; for (const q of R){ const [x, z] = at(q, o0 - .3), y = groundRaw(x, z); deco.push(geoTint(new THREE.BoxGeometry(.1, 1.15, .1).toNonIndexed().translate(x, y + .5, z), '#e9e6df')); if (was){ for (const h of [1, .55]) deco.push(geoTint(rodGeo(.045, .045, [was[0], was[1] + h, was[2]], [x, y + h, z], 5).toNonIndexed(), '#e9e6df')); const c = addBox((was[0] + x) / 2, (was[2] + z) / 2, .08, Math.hypot(x - was[0], z - was[2]) / 2, Math.atan2(x - was[0], z - was[2])); AZ.cols.push(c); } was = [x, y, z]; } } }
        i = e + 1; } } }
  GR.walls = info; if (!deco.length) return;
  GR.solid.push(...deco);
  if (hedge.length){ const im = instanced(GREEN.box(), GREEN.mat('#4d8a3a'), hedge, {cell:100, size:4, shadow:false}); AZ.meshes.push(im); }
}

/* rough stones set in mortar, 5 m a side, tiling */
function grStone(){
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), rr = mkRng(515), K = 11, S = N / K, P = []; g.fillStyle = '#5d594f'; g.fillRect(0, 0, N, N);
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) P.push([(i + .5 + (j % 2) * .5 + (rr() - .5) * .45) * S, (j + .5 + (rr() - .5) * .4) * S, rr(), rr()]);
  for (const [x, z, a, b] of P){ const n = 7, t0 = rr() * 6, R = Array.from({length:n}, () => S * (.5 + rr() * .1)), l = 92 + a * 34, col = `rgb(${l + 8 + b * 8 | 0},${l + 3 + b * 3 | 0},${l - 8 | 0})`; for (const ox of [-N, 0, N]) for (const oz of [-N, 0, N]){ if (x + ox < -S || x + ox > N + S || z + oz < -S || z + oz > N + S) continue; const path = (k, dx, dz) => { g.beginPath(); for (let q = 0; q < n; q++){ const t = t0 + q / n * 6.283, X = x + ox + dx + Math.cos(t) * R[q] * k * 1.08, Z = z + oz + dz + Math.sin(t) * R[q] * k * .92; q ? g.lineTo(X, Z) : g.moveTo(X, Z); } g.closePath(); g.fill(); }; g.fillStyle = 'rgba(40,38,32,.55)'; path(1, 1.5, 3); g.fillStyle = col; path(.97, 0, 0); g.fillStyle = 'rgba(255,250,235,.10)'; path(.72, -2, -3); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t;
}
/* banks too steep for grass (the drops between the LY towers, behind the running track, round the lake): pitched stone with a kerb round it. Cut along the line where the slope passes `lim`, so the edge is smooth, not the squares of the height grid */
function grPitch(){
  const C = CG.C, nx = CG.nx, nz = CG.nz, V = new Float32Array(nx * nz), lim = .68, tris = [], G = (i, j) => groundRaw(CG.x0 + i * C, CG.z0 + j * C), sl = (a, b, c) => Math.hypot(a, b) / C;
  const H = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = G(i, j); const h = (i, j) => H[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++){ const o = h(i, j), e = h(i + 1, j) - o, w = o - h(i - 1, j), s = h(i, j + 1) - o, n = o - h(i, j - 1); V[j * nx + i] = (sl(e, s) + sl(w, n) + sl(e, n) + sl(w, s)) / 4; }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) for (const T of [[[i, j], [i, j + 1], [i + 1, j]], [[i + 1, j], [i, j + 1], [i + 1, j + 1]]]){ const v = T.map(([a, b]) => V[b * nx + a] - lim); if (Math.max(...v) <= 0) continue; const cx = CG.x0 + (T[0][0] + T[1][0] + T[2][0]) / 3 * C, cz = CG.z0 + (T[0][1] + T[1][1] + T[2][1]) / 3 * C;
      if (cx < -326 || AZ.cover(...CF.A.from(cx, cz)) > 0 || lakes.some(L => inPoly(cx, cz, L)) || onRoad(cx, cz, .3)) continue;
      const P = [], cut = []; for (let k = 0; k < 3; k++){ const a = T[k], b = T[(k + 1) % 3], u = v[k], w = v[(k + 1) % 3], A = [CG.x0 + a[0] * C, CG.z0 + a[1] * C], B = [CG.x0 + b[0] * C, CG.z0 + b[1] * C]; if (u > 0) P.push(A); if ((u > 0) !== (w > 0)){ const t = u / (u - w), q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; P.push(q); cut.push(q); } }
      tris.push({P, cut, k:[i, j].join(), i, j}); }
  /* patches smaller than a room stay grass */
  const by = new Map(); for (const t of tris){ let a = by.get(t.k); if (!a) by.set(t.k, a = []); a.push(t); } const keep = []; for (const t of tris){ if (t.seen) continue; const st = [t], got = []; t.seen = true; while (st.length){ const q = st.pop(); got.push(q); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) for (const n of by.get([q.i + a, q.j + b].join()) || []) if (!n.seen){ n.seen = true; st.push(n); } } if (got.length >= 18) keep.push(...got); }
  const xz = [], rim = []; for (const {P, cut} of keep){ for (let k = 1; k < P.length - 1; k++) xz.push(...P[0], ...P[k], ...P[k + 1]); if (cut.length === 2 && !hitsBuilding((cut[0][0] + cut[1][0]) / 2, (cut[0][1] + cut[1][1]) / 2, 0)){ const [a, b] = cut; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > .15) rim.push(geoTint(rodGeo(.16, .16, [a[0], groundRaw(...a) + .02, a[1]], [b[0], groundRaw(...b) + .02, b[1]], 5).toNonIndexed(), '#c9c2b3')); } }
  GR.pitched = keep.length; if (!xz.length) return; grLay(new THREE.MeshStandardMaterial({map:grStone(), roughness:.95}), .03, xz, 3, false, 5);
  GR.solid.push(...rim); GR.steep = (x, z) => { const i = Math.floor((x - CG.x0) / C), j = Math.floor((z - CG.z0) / C); return GR.steepSet.has([i, j].join()); }; GR.steepSet = new Set(keep.map(t => t.k));
}

/* ---------- the boundary: black railings behind the hedge (one strip with the bars painted on it, like the nets: up close bars, far off a veil) ---------- */
function grFence(){
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#1d2023';
  for (let k = 0; k < 16; k++) g.fillRect(k * 16 + 5, 6, 3.4, 122); g.fillRect(0, 14, 256, 5); g.fillRect(0, 104, 256, 5); g.fillRect(0, 0, 11, 128); g.fillStyle = '#c9982e'; for (let k = 0; k < 16; k++) g.fillRect(k * 16 + 5, 2, 3.4, 5);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = ANISO;
  GR.railMat = new THREE.MeshStandardMaterial({map:t, transparent:true, depthWrite:false, side:THREE.DoubleSide, roughness:.7, metalness:.2});
}

/* ---------- planting ---------- */
/* rows of trees as mapped (simplified): [kind, step, line]. t: shade trees, p: palms */
const GR_ROWS = [
  ['t', 11, [-372, 202, -204, 236]], ['t', 11, [-180, 236, 13, 261]], ['t', 10, [-156, 133, -134, 107, -87, 67]], ['t', 10, [-121, 79, -96, 61, -80, 53, -49, 38, 28, 12]], ['t', 9, [-116, 177, -98, 192, -56, 169]],
  ['t', 8, [-109, -270, -55, -275]], ['t', 8, [-42, -276, 18, -284]], ['t', 9, [-62, 55, -13, 35]], ['t', 9, [-19, 151, 16, 137]], ['t', 9, [32, 152, 10, 159, -20, 172]],
  ['p', 8, [113, 10, 150, 8]], ['p', 8, [117, -2, 156, -4, 201, -2, 260, 10, 298, 21, 318, 28, 343, 40, 359, 42]], ['p', 8, [206, 10, 260, 21]],
  ['t', 9, [315, 239, 323, 211, 316, 194, 306, 189]], ['t', 12, [219, 265, 399, 269, 527, 269]], ['t', 11, [186, 256, 318, 261]], ['t', 11, [322, 258, 439, 258, 494, 252, 515, 245]], ['t', 9, [381, 243, 435, 244]], ['t', 9, [447, 243, 499, 237, 519, 219, 521, 150]],
  ['t', 9, [346, 236, 370, 142]], ['t', 9, [363, 143, 341, 233]], ['t', 8, [376, 58, 369, 118]], ['t', 9, [441, 52, 382, 54, 374, 123]], ['t', 9, [520, 137, 517, 50, 456, 52]], ['t', 9, [265, 137, 283, 142]],
  ['t', 9, [224, -179, 233, -172, 248, -168, 265, -165, 281, -158]], ['t', 8, [248, -257, 241, -222, 263, -211, 312, -182]], ['t', 8, [248, -257, 303, -261]], ['t', 8, [237, -211, 253, -206]], ['t', 8, [258, -204, 308, -175]],
  ['p', 7.5, [364, -116, 433, -114]], ['p', 7.5, [468, -114, 504, -114]], ['t', 8, [354, -216, 329, -185]], ['t', 8, [340, -243, 351, -226]], ['t', 8, [365, -213, 386, -210]], ['t', 8, [381, -202, 357, -205, 329, -169]], ['t', 8, [389, -200, 431, -192, 420, -175]], ['t', 8, [397, -208, 452, -195]], ['t', 8, [485, -184, 441, -191, 398, -132]], ['t', 8, [492, -244, 506, -211, 510, -191]],
  ['p', 8, [426, -314, 389, -329, 345, -338, 276, -344]], ['p', 8, [443, -325, 415, -339, 395, -345]], ['p', 8, [438, -288, 462, -264, 472, -252]], ['p', 8, [446, -302, 469, -283, 490, -256]], ['p', 8, [455, -317, 479, -298, 506, -261]], ['p', 8, [466, -332, 495, -306, 520, -272]], ['p', 8, [452, -343, 417, -359, 405, -359]], ['p', 8, [477, -346, 512, -313]], ['p', 8, [487, -360, 524, -325]], ['t', 9, [325, -356, 279, -357]], ['t', 9, [338, -357, 386, -353]],
  ['t', 8, [543, -375, 273, -375]], ['t', 8, [273, -379, 60, -380, -125, -380]], ['t', 11, [563, 229, 552, -21]], ['t', 11, [576, 229, 570, 154]], ['t', 9, [550, -97, 551, -69]]
];
/* thick groups of trees seen from the air: [x0, z0, x1, z1, how many, room round each] (the yards of the D blocks, the lake's east shore, west of the track, round the courts) */
const GR_GROVES = [[252, -330, 345, -190, 15, 3], [345, -210, 500, -128, 19, 3], [405, -300, 500, -188, 8, 3], [338, -108, 372, -48, 9, 2], [330, 60, 382, 235, 34, 2.4], [376, 44, 520, 52, 14, 1.6], [446.5, -30, 455, 40, 7, 1], [512, -28, 519, 44, 8, 1], [-120, -262, -98, -205, 8, 2.4], [30, -258, 98, -226, 8, 3], [168, -330, 200, -285, 6, 2.6]];
/* fills the lists js/10-world.js plants, before its own scattered trees (those keep their distance) */
function grRows(trees, palms){
  const rr = mkRng(90217), near = (l, x, z, r) => l.some(q => Math.hypot(q.x - x, q.z - z) < r), add = (kind, x, z, pad, gap) => { if (!free(x, z, pad) || near(trees, x, z, gap) || near(palms, x, z, gap)) return false; (kind === 'p' ? palms : trees).push({x, z, r:rr() * 6.28, s:kind === 'p' ? .82 + rr() * .3 : .85 + rr() * .4}); return true; };
  for (const [k, step, l] of GR_ROWS){ const p = []; for (let i = 0; i < l.length; i += 2) p.push([l[i], l[i + 1]]); grWalk(p, step, (s, x, z) => { if (x > 40 && x < 165 && z > 170) return; add(k, x + (rr() - .5) * .8, z + (rr() - .5) * .8, k === 'p' ? .5 : .9, step * .62); }, step / 2); }   /* x 40-165, z > 170: the way from the south gate to A3 is left as it is */
  for (const [x0, z0, x1, z1, n, pad] of GR_GROVES) for (let k = 0, t = 0; k < n && t < n * 30; t++) if (add('t', x0 + rr() * (x1 - x0), z0 + rr() * (z1 - z0), pad, 6.5)) k++;
}

/* ---------- the east gate: no arch, a small guard house under an orange roof on the island between the two carriageways, booms on both sides ---------- */
function grEastGate(E){
  const {x, z} = E, info = {name:'东门', tag:'校门', desc:'东门：路中间一个小岗亭，进出各走一边。靠近 B1 学生活动中心和 D 区宿舍。', spawn:[x - 16, z, Math.PI / 2]};
  const d = [], bx = (w, h, dd, px, py, pz, col) => tbox(d, w, h, dd, px, py, pz, col), G = [], X = x + 3.6;
  curStruct.eatR = 14;
  /* the island: kerb and paving, rounded ends */
  const pl = (a, b, y, col) => d.push(geoTint(new THREE.ShapeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-a + b, -b); s.lineTo(a - b, -b); s.absarc(a - b, 0, b, -Math.PI / 2, Math.PI / 2); s.lineTo(-a + b, b); s.absarc(-a + b, 0, b, Math.PI / 2, Math.PI * 1.5); return s; })(), 8).rotateX(-Math.PI / 2).translate(X, y, z).toNonIndexed(), col));
  d.push(geoTint(new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(), a = 4.9, b = 2.4; s.moveTo(-a + b, -b); s.lineTo(a - b, -b); s.absarc(a - b, 0, b, -Math.PI / 2, Math.PI / 2); s.lineTo(-a + b, b); s.absarc(-a + b, 0, b, Math.PI / 2, Math.PI * 1.5); return s; })(), {depth:.5, bevelEnabled:false, curveSegments:8}).rotateX(-Math.PI / 2).translate(X, -.32, z).toNonIndexed(), '#cfc9bd')); pl(4.65, 2.15, .19, '#9a6552');
  /* the house: brick foot, cream walls, a band of dark glass all round, a door on the campus side */
  bx(6, .6, 3, X, .48, z, '#a5523c'); bx(5.8, 2.7, 2.8, X, 1.9, z, '#efe9de'); bx(6, .12, 3, X, .84, z, '#d9d2c4'); bx(6.1, .3, 3.1, X, 3.35, z, '#e3dccd');
  for (const s of [-1, 1]){ G.push(new THREE.BoxGeometry(4.6, 1.15, .06).translate(X + .3, 2.05, z + s * 1.41)); for (const k of [-1.1, .3, 1.7]) bx(.09, 1.2, .1, X + k, 2.05, z + s * 1.42, '#e9e4da'); bx(4.8, .1, .3, X + .3, 1.42, z + s * 1.5, '#d9d2c4'); }
  G.push(new THREE.BoxGeometry(.06, 1.15, 2).translate(X + 2.91, 2.05, z)); bx(.08, 2.2, .95, X - 2.92, 1.3, z, '#6f4a34');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(.26, 3.1, .26, X + sx * 3.7, 1.7, z + sz * 1.75, '#e4ddd0');
  /* a boom each side, raised, on its post with a card reader; "stop" boards and two cones */
  const by = [];
  for (const s of [-1, 1]){ const px = X + s * 1.4, pz = z + s * 2.05; bx(.42, 1.05, .42, px, .7, pz, '#e9e6df'); bx(.46, .12, .46, px, 1.25, pz, '#c4502a'); by.push([px, pz]); const A = 1.2, seg = .85; for (let k = 0; k < 6; k++){ const q = j => [px, 1.15 + Math.sin(A) * seg * j, pz + s * Math.cos(A) * seg * j]; d.push(geoTint(rodGeo(.065, .055, q(k), q(k + 1), 6).toNonIndexed(), k % 2 ? '#f4f1ea' : '#c4502a')); }
    bx(.22, .5, .16, px - s * 4.2, 1.15, z + s * 2.05, '#2e3338'); bx(.08, .9, .08, px - s * 4.2, .65, z + s * 2.05, '#8a9096'); }
  const m = new THREE.Mesh(geoMerge(d.map(g => g.index ? g.toNonIndexed() : g)), decoMat); m.castShadow = m.receiveShadow = true; scene.add(m);
  const gm = new THREE.Mesh(geoMerge(G), gateHouseGlass); wallMats.push(gateHouseGlass); scene.add(gm);
  const r = new THREE.Mesh(roofGeometry(6.4, 3.6, 1.55, 1.1), roofMat('#d65f33')); r.position.set(X, 3.5, z); r.castShadow = true; scene.add(r);
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .62), plaqueMat('东门')); sg.rotation.y = Math.PI / 2; sg.position.set(X + 3.12, 3.02, z); scene.add(sg);
  [m, gm, sg].forEach(o => { o.userData.info = info; pickables.push(o); }); r.traverse(o => { if (o.isMesh){ o.userData.info = info; pickables.push(o); } });
  const wq = {p:[], u:[], c:[]}; for (const s of [-1, 1]) washQuad(wq, true, X - 2.8, X + 2.8, .8, 3.3, z + s * 1.47, WASH_WARM, 0, .7); washMesh(wq, scene);
  E.solids.push([X, z, 3.4]); const c = addBox(X, z, 3.1, 1.55, 0); c.dead = true; LATE_COLS.push([c, undefined, curStruct]); for (const [px, pz] of by) lateSolid(px, pz, .3);
  addLabel('东门', X, 8, z, true);
}
const gateHouseGlass = new THREE.MeshStandardMaterial({color:'#2a3a44', emissive:'#ffdca6', emissiveIntensity:0, roughness:.12, metalness:.2});

/* ---------- the open courts, at their mapped places and sizes (centre of the frame: 447.5, 5.5): tennis and volleyball on the north side, five-a-side and basketball on the south. Old grey-green ground, white lines ---------- */
function grCourts(x, z, info, netMat){
  /* [kind, x0, z0, x1, z1] of each pitch from the middle, and what is laid out on it */
  const A = [['tennis', -60.5, -36.1, -2, 1], ['volley', 8.4, -36.7, 63.3, .4], ['futsal', -63.2, 5.3, -23.6, 36.5], ['hoop', -23.4, 5.4, -1.3, 36.6], ['hoop', 7.5, 5.1, 62.2, 36.6]];
  const Wd = 132, Dp = 78, PX = 15.5, cv = document.createElement('canvas'); cv.width = 2048; cv.height = 1209; const g = cv.getContext('2d'); g.scale(PX, PX); g.translate(Wd / 2, Dp / 2); const rr = mkRng(4801);
  const kit = [], kitB = [], nets = [], heads = [], uvp = [], W = '#f2f0ea', STEEL = '#5f666d', posts = [];
  /* what a car can knock over goes in kitB (and nets, heads); thin() notes which pieces belong to one thing, js/13-thin.js takes them down */
  let K = kit; const own = [], thin = (kind, fn) => { const T = {kind, cols:[], k:[kitB.length], n:[nets.length], h:[heads.length]}, was = K; K = kitB; fn(T); K = was; T.k[1] = kitB.length; T.n[1] = nets.length; T.h[1] = heads.length; own.push(T); return T; };
  const post = (px, pz, h, r, col) => K.push(geoTint(new THREE.CylinderGeometry(r, r * 1.15, h, 7).toNonIndexed().translate(x + px, h / 2, z + pz), col || STEEL)), bar = (a, b, r, col) => K.push(geoTint(rodGeo(r, r, [x + a[0], a[1], z + a[2]], [x + b[0], b[1], z + b[2]], 5).toNonIndexed(), col || W)), nq = (...q) => netQuad(nets, ...q.map(p => [x + p[0], p[1], z + p[2]]));
  g.lineWidth = .12; g.strokeStyle = 'rgba(240,238,228,.92)';
  const L = (a, b, c, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }, R = (cx, cz, hw, hl) => g.strokeRect(cx - hw, cz - hl, hw * 2, hl * 2), O = (cx, cz, r, a, b) => { g.beginPath(); g.arc(cx, cz, r, a, b); g.stroke(); };
  for (const [kind, x0, z0, x1, z1] of A){ const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, base = {tennis:'#4a5c50', volley:'#515e53', futsal:'#456150', hoop:'#585c56'}[kind];
    g.fillStyle = base; g.fillRect(x0, z0, x1 - x0, z1 - z0);
    /* worn and stained: soft patches, streaks, joints between the slabs */
    for (let k = 0; k < 90; k++){ const px = x0 + rr() * (x1 - x0), pz = z0 + rr() * (z1 - z0), r = 1 + rr() * 4.5, gr = g.createRadialGradient(px, pz, 0, px, pz, r), c = rr() < .5 ? '30,34,30' : '158,160,146'; gr.addColorStop(0, `rgba(${c},${.05 + rr() * .1})`); gr.addColorStop(1, `rgba(${c},0)`); g.save(); g.beginPath(); g.rect(x0, z0, x1 - x0, z1 - z0); g.clip(); g.fillStyle = gr; g.fillRect(px - r, pz - r, r * 2, r * 2); g.restore(); }
    g.save(); g.strokeStyle = 'rgba(30,32,30,.28)'; g.lineWidth = .06; for (let k = x0 + 6; k < x1 - 2; k += 6) L(k, z0, k, z1); for (let k = z0 + 6; k < z1 - 2; k += 6) L(x0, k, x1, k); g.restore();
    uvp.push([x0, z0, x1, z1]);
    if (kind === 'tennis') for (const o of [-18.9, 0, 18.9]){ const c = cx + o; g.fillStyle = '#5a7566'; g.fillRect(c - 5.49, cz - 11.89, 10.98, 23.78); R(c, cz, 5.49, 11.89); R(c, cz, 4.11, 11.89); L(c - 4.11, cz - 6.4, c + 4.11, cz - 6.4); L(c - 4.11, cz + 6.4, c + 4.11, cz + 6.4); L(c, cz - 6.4, c, cz + 6.4); for (const s of [-1, 1]) L(c, cz + s * 11.89, c, cz + s * 11.55);
      thin('net', T => { for (const s of [-1, 1]){ post(c + s * 6.4, cz, 1.12, .05); posts.push([c + s * 6.4, cz, .12, T]); } nq([c - 6.4, 1.01, cz], [c + 6.4, 1.01, cz], [c + 6.4, .1, cz], [c - 6.4, .1, cz]); bar([c - 6.4, 1.04, cz], [c + 6.4, 1.04, cz], .03); }); }
    if (kind === 'volley') for (const o of [-17.8, 0, 17.8]){ const c = cx + o; g.fillStyle = '#6a7567'; g.fillRect(c - 4.5, cz - 9, 9, 18); R(c, cz, 4.5, 9); for (const s of [-3, 0, 3]) L(c - 4.5, cz + s, c + 4.5, cz + s);
      thin('net', T => { for (const s of [-1, 1]){ post(c + s * 5.4, cz, 2.5, .06); posts.push([c + s * 5.4, cz, .12, T]); } nq([c - 5.4, 2.4, cz], [c + 5.4, 2.4, cz], [c + 5.4, 1.45, cz], [c - 5.4, 1.45, cz]); bar([c - 5.4, 2.42, cz], [c + 5.4, 2.42, cz], .03); }); }
    if (kind === 'futsal'){ R(cx, cz, 18, 9.5); L(cx, cz - 9.5, cx, cz + 9.5); O(cx, cz, 3, 0, 7); for (const s of [-1, 1]){ const gx = cx + s * 18, bk = gx + s; O(gx, cz, 6, s < 0 ? -Math.PI / 2 : Math.PI / 2, s < 0 ? Math.PI / 2 : Math.PI * 1.5);
        for (const q of [-1.5, 1.5]){ bar([gx, 0, cz + q], [gx, 2, cz + q], .05); bar([bk, 0, cz + q], [bk, 1.2, cz + q], .03); bar([gx, 2, cz + q], [bk, 1.2, cz + q], .03); nq([gx, 2, cz + q], [bk, 1.2, cz + q], [bk, 0, cz + q], [gx, 0, cz + q]); }
        bar([gx, 2, cz - 1.5], [gx, 2, cz + 1.5], .05); bar([bk, 1.2, cz - 1.5], [bk, 1.2, cz + 1.5], .03); nq([bk, 1.2, cz - 1.5], [bk, 1.2, cz + 1.5], [bk, 0, cz + 1.5], [bk, 0, cz - 1.5]); nq([gx, 2, cz - 1.5], [gx, 2, cz + 1.5], [bk, 1.2, cz + 1.5], [bk, 1.2, cz - 1.5]); } }
    if (kind === 'hoop') for (const o of x1 - x0 > 40 ? [-18, 0, 18] : [0]) grHoop(cx + o, cz, g, {R, L, O, post, bar, kit:kitB, posts, x, z, thin});
    /* chain-link fence round the pitch, 3 m high, with a gap in the middle of the side toward the walk between the two rows */
    const F = 3, gz = z0 < 0 ? z1 : z0, far = z0 < 0 ? z0 : z1, side = (a, b, c, d) => { const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 4)), at = k => [a + (c - a) * k / n, b + (d - b) * k / n]; let was = null;
      /* bay by bay; a post stands as long as one of the bays beside it does (bays: the ones it holds) */
      for (let k = 0; k <= n; k++){ const p = at(k), q = at(k + 1), P = thin('post', () => post(p[0], p[1], F, .045, '#3f5a48')), T = k < n ? thin('fence', T => { bar([p[0], F, p[1]], [q[0], F, q[1]], .035, '#3f5a48'); nq([p[0], F, p[1]], [q[0], F, q[1]], [q[0], .05, q[1]], [p[0], .05, p[1]]); posts.push([p[0], p[1], q[0], q[1], T]); }) : null; P.bays = [was, T].filter(Boolean); for (const t of P.bays) (t.posts = t.posts || []).push(P); if (was && T){ was.next = T; T.prev = was; } was = T; } };
    side(x0, far, x1, far); side(x0, z0, x0, z1); side(x1, z0, x1, z1); side(x0, gz, cx - 3, gz); side(cx + 3, gz, x1, gz);
  }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO; const sheet = (list, y, mat) => { const p = [], u = []; for (const [x0, z0, x1, z1] of list) for (const [a, b] of [[x0, z1], [x1, z1], [x1, z0], [x0, z1], [x1, z0], [x0, z0]]){ p.push(x + a, y, z + b); u.push((a + Wd / 2) / Wd * (Wd * PX / 2048), 1 - (b + Dp / 2) / Dp * (Dp * PX / 1209)); } const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); ge.computeVertexNormals(); const m = new THREE.Mesh(ge, mat); m.receiveShadow = true; scene.add(m); return m; };
  const m = sheet(uvp, .06, new THREE.MeshStandardMaterial({map:t, roughness:.92, polygonOffset:true, polygonOffsetFactor:-8, polygonOffsetUnits:-32}));
  /* the walk between the two rows, and between the pitches */
  const wk = sheet([[-63.2, 1.4, 63.3, 5], [-1.2, -36.5, 7.5, 1.4], [-1.2, 5, 7.4, 36.5]], .045, regWet(flatMat('#9a6552', 6), .35)); GR.walkMat = wk.material;
  /* floodlights: four tall masts and two in the middle */
  for (const [px, pz, a] of [[-61.8, -37.4, .78], [63.9, -37.6, -.78], [-64, 37.6, 2.36], [63, 37.6, -2.36], [3, -34, 0], [3, 34.5, Math.PI]]){ const ry = a, fx = Math.sin(ry), fz = Math.cos(ry);
    thin('mast', T => { K.push(geoTint(new THREE.CylinderGeometry(.11, .2, 11, 8).toNonIndexed().translate(x + px, 5.5, z + pz), STEEL), geoTint(geoAt(new THREE.BoxGeometry(2.2, .12, .12), x + px + fx * .1, 11, z + pz + fz * .1, 0, ry, 0).toNonIndexed(), STEEL)); for (const o of [-.7, 0, .7]) heads.push(geoAt(new THREE.BoxGeometry(.55, .4, .18), x + px + fx * .25 + fz * o, 11.25, z + pz + fz * .25 - fx * o, 0, ry, 0)); T.cols.push(lateSolid(x + px, z + pz, .3)); }); }
  /* two benches with a little roof on the middle walk */
  for (const pz of [-24, -8, 18, 30]){ for (const [w, h, dd, px, py, c] of [[1.2, .08, 3.2, 3, .46, '#8a5a3c'], [.9, .42, .2, 3, .21, '#b0a89a']]) kit.push(geoTint(new THREE.BoxGeometry(w, h, dd).toNonIndexed().translate(x + px, py, z + pz), c)); }
  for (const p of posts) if (p.length === 4) p[3].cols.push(lateSolid(x + p[0], z + p[1], p[2])); else { const [a, b, c, e, T] = p, q = addBox(x + (a + c) / 2, z + (b + e) / 2, .08, Math.hypot(c - a, e - b) / 2, Math.atan2(c - a, e - b)); T.cols.push(q); q.dead = true; LATE_COLS.push([q, undefined, curStruct || {cols:[]}]); }
  footprints.push({t:2, x, z:z - .1, w:128, d:74, rot:0, color:'#55675a'});
  const km = new THREE.Mesh(geoMerge(kit), decoMat); km.castShadow = true; km.receiveShadow = true; scene.add(km); const kb = new THREE.Mesh(geoMerge(kitB), decoMat); kb.castShadow = kb.receiveShadow = true; scene.add(kb); const green = netMat.clone(); green.color.set('#6f8276'); green.opacity = .8; const nm = new THREE.Mesh(geoMergeUV(nets), green); scene.add(nm); const hm = new THREE.Mesh(geoMerge(heads), decoMat); scene.add(hm); SPORT_HEADS.push(hm); GR.thin.push({own, k:[kb, kitB], n:[nm, nets], h:[hm, heads]});
  [m, km, kb, nm].forEach(o => { o.userData.info = info; pickables.push(o); }); addLabel('户外球场', x, 6, z, true);
}
/* one basketball court, long way north-south: lines on the canvas, two baskets */
function grHoop(c, cz, g, {R, L, O, post, bar, kit, posts, x, z, thin}, paint){
  g.fillStyle = paint || '#62665f'; g.fillRect(c - 7.5, cz - 14, 15, 28); R(c, cz, 7.5, 14); L(c - 7.5, cz, c + 7.5, cz); O(c, cz, 1.8, 0, 7);
  for (const s of [-1, 1]) thin('hoop', T => { const b = cz + s * 14; g.strokeRect(c - 2.45, s < 0 ? b : b - 5.8, 4.9, 5.8); O(c, b - s * 5.8, 1.8, s < 0 ? 0 : Math.PI, s < 0 ? Math.PI : Math.PI * 2); g.beginPath(); g.moveTo(c - 6.6, b); g.lineTo(c - 6.6, b - s * 1.6); if (s < 0) g.arc(c, b + 1.6, 6.6, Math.PI, 0, true); else g.arc(c, b - 1.6, 6.6, Math.PI, 0, false); g.lineTo(c + 6.6, b); g.stroke();
    const pz = cz + s * 14.9, bz = cz + s * 12.8, add = (ge, col) => kit.push(geoTint((ge.index ? ge.toNonIndexed() : ge).translate(x, 0, z), col)); post(c, pz, 3.4, .1, '#2d5d8a'); bar([c, 3.3, pz], [c, 3.3, bz + s * .05], .07, '#2d5d8a');
    add(new THREE.BoxGeometry(1.8, 1.05, .05).translate(c, 3.55, bz), '#f2f0ea'); add(new THREE.BoxGeometry(.6, .45, .06).translate(c, 3.3, bz), '#c0392b'); add(new THREE.BoxGeometry(.5, .35, .07).translate(c, 3.31, bz), '#f2f0ea'); add(new THREE.TorusGeometry(.23, .02, 4, 14).rotateX(Math.PI / 2).translate(c, 3.05, bz - s * .28), '#e8702a'); posts.push([c, pz, .18, T]); });
}
/* the ball court between LY8 and LY9: red and green, seen from the air (not mapped, so the exact place is a guess). Level pad in tools/campus-terrain.py */
function grLyCourt(){
  const x = 186, z = -332.5; inFrame(campusFrame(x, z, x, z, 0), () => { const cv = document.createElement('canvas'); cv.width = 620; cv.height = 380; const g = cv.getContext('2d'); g.scale(19, 19); g.translate(16.3, 10); g.fillStyle = '#3f7a58'; g.fillRect(-17, -11, 34, 22); g.lineWidth = .12; g.strokeStyle = '#efece2';
    const kit = [], posts = [], own = [], thin = (kind, fn) => { const T = {kind, cols:[], k:[kit.length], n:[0, 0], h:[0, 0]}; fn(T); T.k[1] = kit.length; own.push(T); }, S = '#3f5a48'; g.save(); g.rotate(Math.PI / 2);   /* drawn north-south, turned east-west */
    const R = (cx, cz, hw, hl) => g.strokeRect(cx - hw, cz - hl, hw * 2, hl * 2), L = (a, b, c, d) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }, O = (cx, cz, r, a, b) => { g.beginPath(); g.arc(cx, cz, r, a, b); g.stroke(); };
    const post = (px, pz, h, r, col) => kit.push(geoTint(new THREE.CylinderGeometry(r, r * 1.15, h, 7).toNonIndexed().translate(px, h / 2, pz), col)), bar = (a, b, r, col) => kit.push(geoTint(rodGeo(r, r, a, b, 5).toNonIndexed(), col));
    grHoop(0, 0, g, {R, L, O, post, bar, kit, posts, x:0, z:0, thin}, '#a5493a'); g.restore();
    const gk = geoMerge(kit).rotateY(-Math.PI / 2).translate(x, 0, z), t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO; const m = new THREE.Mesh(new THREE.PlaneGeometry(32.6, 20).rotateX(-Math.PI / 2).translate(x, .06, z), new THREE.MeshStandardMaterial({map:t, roughness:.9, polygonOffset:true, polygonOffsetFactor:-8, polygonOffsetUnits:-32})); m.receiveShadow = true; scene.add(m);
    const km = new THREE.Mesh(gk, decoMat); km.castShadow = true; scene.add(km); footprints.push({t:2, x, z, w:32.6, d:20, rot:0, color:'#3f7a58'}); for (const s of [-1, 1]) own[s < 0 ? 1 : 0].cols.push(lateSolid(x + s * 14.9, z, .2)); GR.thin.push({own, k:[km, kit]}); });   /* turned a quarter: the south hoop (the second) stands in the west */
}

/* the wide avenue into the D zone: a clipped hedge down the strip between its two carriageways; and the mouth of the east gate is one sheet of asphalt */
function grAvenue(){
  const a = grRoad('495479'), b = grRoad('518698'), hedge = []; grWalk(a.p, 2.15, (s, x, z, ux, uz) => { let q = null, d = 1e9; grWalk(b.p, .5, (t, u, v) => { const l = Math.hypot(u - x, v - z); if (l < d){ d = l; q = [u, v]; } }); if (d < 7.6 || d > 13) return; const m = [(x + q[0]) / 2, (z + q[1]) / 2]; if (grOther(a, m[0], m[1], 1.6) && !(segDist(m[0], m[1], [x, z], q) > 0 && grOther(b, m[0], m[1], 1.6) === false)) return; hedge.push({x:m[0], z:m[1], r:Math.atan2(ux, uz) + Math.PI / 2, s:1, keep:true}); }, 6);
  GR.hedge.push(...hedge);
  const xz = []; grQuad(xz, [541, -109.8], [568, -109.8], [568, -129.3], [541, -129.3]); grLay(asphalt, .054, grCut(xz), 4);
}

/* ---------- a low brick wall on the lawn north of the lake (about 45 m, hedges at both ends) ---------- */
function grLawnWall(){
  const D = [], a = [258, -170.5], b = [299, -153], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, n = 15, ry = Math.atan2(ux, uz), hedge = [];
  for (let k = 0; k < n; k++){ const s = (k + .5) * L / n, bow = Math.sin((k + .5) / n * Math.PI) * 2.2, x = a[0] + ux * s - uz * bow, z = a[1] + uz * s + ux * bow, y = groundRaw(x, z), t = ry + Math.cos((k + .5) / n * Math.PI) * -.15; if (onRoad(x, z, .8) || hitsBuilding(x, z, .4)) continue;
    for (const [w, h, dd, py, c] of [[.42, 1.5, L / n + .12, .45, '#a5583f'], [.56, .12, L / n + .16, 1.25, '#d6cfc1'], [.5, .2, L / n + .14, .02, '#8f4a36']]) D.push(geoAt(geoTint(new THREE.BoxGeometry(w, h, dd).toNonIndexed(), c), x, y + py, z, 0, t, 0)); AZ.cols.push(addBox(x, z, .3, L / n / 2, t)); }
  for (const [p, s] of [[a, -1], [b, 1]]) for (let k = 0; k < 4; k++){ const x = p[0] + ux * s * (1.6 + k * 2.1), z = p[1] + uz * s * (1.6 + k * 2.1); if (!onRoad(x, z, 2.6)) hedge.push({x, z, r:ry + Math.PI / 2, s:1, keep:true}); }
  GR.solid.push(...D); GR.hedge.push(...hedge);
}
function grSolid(){
  const m = new THREE.Mesh(geoMerge(GR.solid.map(g => g.index ? g.toNonIndexed() : g)), M('#ffffff', {vertexColors:true, roughness:.92, side:THREE.DoubleSide})); m.receiveShadow = true; scene.add(m); AZ.meshes.push(m); GR.solid = null;
}

/* ---------- the island of the south-east roundabout: grass over a low mound, a ring of shrubs, palms in the middle (js/13-outskirts.js calls it: it lies outside the campus grid) ---------- */
function grIsland(){
  const {x, z, R} = RBT, r0 = R - 4.5, pos = [], col = [], rr = mkRng(3407), c = new THREE.Color(), H = r => 1.5 * (1 - smooth01(6, r0 - 1, r)) + .1, N = 40, rings = [0, 7, 13, 19, 25, r0 - .3];
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < N; k++){ const V = (r, j) => { const t = j / N * Math.PI * 2; return [x + Math.cos(t) * r, H(r), z + Math.sin(t) * r]; }, a = V(rings[i], k), b = V(rings[i + 1], k), d = V(rings[i + 1], k + 1), e = V(rings[i], k + 1); c.set('#56863f').multiplyScalar(.97 + rr() * .06); for (const q of [a, d, b, a, e, d]){ pos.push(...q); col.push(c.r, c.g, c.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const kb = []; for (let k = 0; k < 48; k++){ const V = (r, j, y) => { const t = j / 48 * Math.PI * 2; return [x + Math.cos(t) * r, y, z + Math.sin(t) * r]; }; kb.push(quadGeo(V(r0, k, .02), V(r0, k + 1, .02), V(r0, k + 1, .22), V(r0, k, .22), '#cfc9bd'), quadGeo(V(r0 - .4, k, .22), V(r0 - .4, k + 1, .22), V(r0, k + 1, .22), V(r0, k, .22), '#dad4c8')); }
  const m = new THREE.Mesh(g, terrMat), km = new THREE.Mesh(geoMerge(kb), M('#ffffff', {vertexColors:true, roughness:.9, side:THREE.DoubleSide})); m.receiveShadow = km.receiveShadow = true; scene.add(m, km);
  const up = (l, r, t, s) => { const px = x + Math.cos(t) * r, pz = z + Math.sin(t) * r; l.push({x:px, z:pz, y:H(r) - .08, ty:H(r) - .08, r:rr() * 6.28, s}); }, palm = [], bush = [], fl = [];
  for (let k = 0; k < 7; k++) up(palm, k ? 7.5 : 0, k * 1.047, 1 + rr() * .25); for (let k = 0; k < 44; k++) up(bush, 24.5 + (k % 2) * 1.2, k / 44 * 6.283, .8 + rr() * .4); for (let k = 0; k < 30; k++) up(fl, 14 + rr() * 1.5, k / 30 * 6.283, .8 + rr() * .4);
  outSet('tree', palm, [[trunkGeo, M('#ffffff', {vertexColors:true, roughness:.95})], [crownGeo, M('#ffffff', {side:THREE.DoubleSide, roughness:.8, vertexColors:true})]], true);
  outSet('tree', bush, [[GREEN.lump(0), GREEN.mat('#6d9a45')]], false); outSet('tree', fl, [[GREEN.bloom(), GREEN.mat('#ffffff')]], false);
}
