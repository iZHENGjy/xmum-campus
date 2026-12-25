/* XMUM 校园漫游 · 绿化。
   greenA()：A 楼台地的侧面和后坡。学校航拍里，A1 西头、A5 东边、楼后面那片坡都是一丛丛灌木和树，不是光草地和光墙：
   西头挡土墙加石柱、压顶、墙脚绿篱和从墙头垂下来的藤；四栋从楼的两侧和背后沿石柱脚种一圈矮绿篱；东坡、东北坡和后坡成片种灌木和树。
   只加植物和贴在墙上的石条，不改台地的高度、路和碰撞墙。由 js/09-azone.js 的 azBuild() 调用（全局函数，在它之前加载）。 */
'use strict';
/* shared plants: a clipped hedge piece (2.2 m), a shrub, and the campus tree and palm. list items: {x, z, r, s, keep:true}, col: optional tint per item */
const GREEN = {
  tint(im, list, rr, lo, hi, warm){ const c = new THREE.Color(); list.forEach((o, i) => { const v = lo + rr() * (hi - lo), h = (rr() - .5) * (warm || .3); c.setRGB(v * (1 + h), v, v * (1 - h)); im.setColorAt(i, c); }); },
  lump(n){ const g = geoMerge([[0, .8, 0, 1.15], [.85, .6, .35, .85], [-.75, .65, -.4, .9]].map(([x, y, z, s]) => new THREE.IcosahedronGeometry(s, n).scale(1, .9, 1).translate(x, y, z))), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++){ const v = .5 + .42 * Math.max(0, Math.min(1, p.getY(i) / 1.7)); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g; },
  box(){ const g = new THREE.BoxGeometry(2.24, .95, .95, 3, 1, 1).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++){ const top = p.getY(i) > 0, v = top ? .98 : .6; if (top) p.setXYZ(i, p.getX(i), p.getY(i) + Math.sin(p.getX(i) * 4.1) * .035, p.getZ(i) * .9); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g.translate(0, .42, 0); },
  /* a flowering shrub (bougainvillea, ixora): the green lump with small blossoms sitting on it */
  bloom(){ const D = mkRng(515), leaf = GREEN.lump(1), parts = [geoTint(leaf.index ? leaf.toNonIndexed() : leaf, '#4f8237')], p = leaf.attributes.position;
    for (let k = 0; k < 60; k++){ const i = D() * p.count | 0; if (p.getY(i) < .55) continue; parts.push(geoTint(new THREE.OctahedronGeometry(.09 + D() * .07, 0).translate(p.getX(i) * 1.03, p.getY(i) * 1.03, p.getZ(i) * 1.03), ['#d8437f', '#e8659a', '#c8326c'][k % 3])); }
    return geoMerge(parts.map(g => g.index ? g.toNonIndexed() : g)); },
  mat:col => M(col, {vertexColors:true, flatShading:true, roughness:.9}),
  add({hedge, bush, bloom, tree, palm}, rr){
    if (bloom && bloom.length) knockSets.push({kind:'tree', spots:bloom, ims:[instanced(GREEN.bloom(), GREEN.mat('#ffffff'), bloom, {far:geoTint(GREEN.lump(0), '#8a5a4c'), dist:80, size:5, shadowFar:true})]});
    if (hedge && hedge.length){ const im = instanced(GREEN.box(), GREEN.mat('#4d8a3a'), hedge, {far:geoTint(new THREE.BoxGeometry(2.24, .95, .9).translate(0, .42, 0), '#d8d8d8'), dist:90, size:5, shadowFar:true}); GREEN.tint(im, hedge, rr, .9, 1.08, .12); knockSets.push({kind:'tree', spots:hedge, ims:[im]}); }
    if (bush && bush.length){ const im = instanced(GREEN.lump(1), GREEN.mat('#6d9a45'), bush, {far:GREEN.lump(0), dist:80, size:5, shadowFar:true}); GREEN.tint(im, bush, rr, .78, 1.12, .34); knockSets.push({kind:'tree', spots:bush, ims:[im]}); }
    if (tree && tree.length){ const im = instanced(canopyGeo, GREEN.mat('#477f36'), tree, LOD_TREE(canopyFarGeo)); GREEN.tint(im, tree, rr, .8, 1.16, .3); knockSets.push({kind:'tree', spots:tree, ims:[instanced(stumpGeo, bark, tree, LOD_TREE(stumpFarGeo)), im]}); }
    if (palm && palm.length) knockSets.push({kind:'tree', spots:palm, ims:[instanced(trunkGeo, M('#ffffff', {vertexColors:true, roughness:.95}), palm, LOD_PALM(trunkFarGeo)), instanced(crownGeo, M('#ffffff', {side:THREE.DoubleSide, roughness:.8, vertexColors:true}), palm, LOD_PALM(crownFarGeo))]});
  }
};
function greenA(){
  const rr = mkRng(60211), {H, E, NOTCH:N, CORR:C, PATHS} = AZ, hedge = [], bush = [], bloom = [], tree = [], palm = [], deco = [], UPV = [0, 1, 0];
  /* kept open: the stairs down the east slope, the garage drive, the strip behind A3, the brick paths, every road, the run-ups and landings near here */
  const F6 = AZ.FLIGHTS[5], free2 = (x, z, r) => { const [a, b] = CF.A.to(x, z); return !hitsBuilding(a, b, r) && !onRoad(a, b, r + 1.2) && !lakes.some(L => inPoly(a, b, L)); };
  const ok = (x, z, r) => free2(x, z, r) && !(x > 300 && Math.abs(z - F6.z) < 9.5) && !(x > N.x0 - 4 && x < N.x1 + 14 && z > N.z0 - 4 && z < N.z1 + 4)
    && !(Math.abs(x - C.x) < C.w / 2 + 2.4 && z < C.z0 + 2 && z > C.z1 - 3) && !PATHS.some(p => p.some((a, i) => i && segDist(x, z, p[i - 1], a) < r + 2.6)) && !AZ_PAVS.some(p => Math.hypot(x - p[0], z - p[1]) < 7);
  const put = (L, x, z, s, o) => L.push(Object.assign({x, z, r:rr() * 6.28, s:s * (.85 + rr() * .3), keep:true}, o));
  /* ---- a clipped hedge round the foot of the four side blocks: both sides and the back, open in the middle of each side ---- */
  for (const st of structures){ const f = st.info; if (!f || !/^A[1245]$/.test(f.name)) continue;
    const hw = f.wd / 2, wrot = f.wrot - CF.A.ry, [fx, fz] = CF.A.from(f.wx, f.wz), c = Math.cos(wrot), s = Math.sin(wrot), loc = (lx, lz) => [fx + lx * c + lz * s, fz - lx * s + lz * c];
    for (const [ax, sg] of [[1, -1], [1, 1], [0, -1]]) for (let t = -hw + 2; t <= hw - 2; t += 2.2){
      if (Math.abs(t) < 4) continue; const o = sg * (hw + 2.9), [x, z] = ax ? loc(o, t) : loc(t, o);
      if (AZ.raw(x, z) < H - .5 || !ok(x, z, .5)) continue; hedge.push({x, z, r:wrot + (ax ? Math.PI / 2 : 0), s:1, keep:true}); }
    /* taller shrubs at the two back corners */
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++){ const [x, z] = loc(sx * (hw + 3.6 + rr() * 2.4), -hw - 3 - rr() * 3); if (ok(x, z, .9)) put(rr() < .3 ? bloom : bush, x, z, 1.05); }
  }
  /* ---- drifts of shrubs with a tree or two in them, on the slopes ---- */
  const drift = (n, box, on, trees) => { for (let k = 0, t = 0; k < n && t < n * 30; t++){
    const cx = box[0] + rr() * (box[2] - box[0]), cz = box[1] + rr() * (box[3] - box[1]); if (!on(cx, cz) || !ok(cx, cz, 2)) continue; k++;
    const a = rr() * 3.14, L = 3 + rr() * 5, m = 5 + (rr() * 7 | 0), red = rr() < .16;
    for (let i = 0; i < m; i++){ const u = (i / (m - 1) - .5) * 2 * L, v = (rr() - .5) * 3.6, x = cx + Math.cos(a) * u - Math.sin(a) * v, z = cz + Math.sin(a) * u + Math.cos(a) * v; if (on(x, z) && ok(x, z, .8) && ![...bush, ...bloom].some(b => Math.hypot(b.x - x, b.z - z) < 1.3)) put(red ? bloom : bush, x, z, .95 + rr() * .35); }
    if (rr() < trees && ok(cx, cz, 2.6) && ![...tree, ...palm].some(b => Math.hypot(b.x - cx, b.z - cz) < 7)) put(rr() < .3 ? palm : tree, cx, cz, 1.05);
  } };
  const slope = (lo, hi) => (x, z) => { const y = AZ.raw(x, z); return y > lo && y < hi && AZ.cover(x, z) > .5; };
  drift(20, [324, 60, 344, 176], slope(.3, H - .2), .75);        /* the east slope */
  drift(9, [276, 150, 340, 184], slope(.3, H - .2), .6);         /* the south-east corner */
  drift(13, [270, 44, 340, 74], slope(.3, H - .1), .7);          /* behind A5 */
  drift(20, [152, 36, 262, 68], slope(.3, H - .1), .55);         /* behind A4 */
  drift(20, [-70, 58, 54, 112], slope(.3, H - .1), .55);         /* behind A1 and A2 */
  drift(4, [112, 20, 150, 42], slope(.3, H - .1), .3); drift(4, [60, 20, 98, 42], slope(.3, H - .1), .3);   /* either side of the strip behind A3 */
  drift(7, [292, 76, 322, 160], (x, z) => AZ.raw(x, z) > H - .1, .5);   /* the lawn between A5 and the slope */
  /* ---- the retaining wall at the west end: granite piers and a darker foot, a hedge along it, creeper hanging over the parapet ---- */
  const tri = (a, b, c, col, n) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], d = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute((d >= 0 ? [a, b, c] : [a, c, b]).flat(), 3)); g.computeVertexNormals(); return geoTint(g, col); }, quad = (a, b, c, d, col, n) => deco.push(tri(a, b, c, col, n), tri(a, c, d, col, n));
  const vines = [];
  for (const w of AZ.WALLS) for (let i = 0; i < w.pts.length - 1; i++){
    const a = w.pts[i], b = w.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, nx = tz * w.inside, nz = -tx * w.inside, ry = Math.atan2(-tz, tx);   /* (nx, nz): away from the raised side */
    const top = u => AZ.raw(a[0] + tx * u - nx * 2.4, a[1] + tz * u - nz * 2.4), at = (u, o) => [a[0] + tx * u + nx * o, a[1] + tz * u + nz * o];
    const n = Math.max(1, Math.round(l / 5.2));
    for (let k = 0; k <= n; k++){ const u = Math.min(l - .4, Math.max(.4, l * k / n)), y = top(u); if (y < .9) continue; const [x, z] = at(u, .74), h = y + 1.5;
      deco.push(geoTint(new THREE.BoxGeometry(.95, h, .5).rotateY(ry).translate(x, h / 2 - .1, z), '#c3bbab'), geoTint(new THREE.BoxGeometry(1.25, .28, .8).rotateY(ry).translate(x, h - .02, z), '#dcd6c9'), geoTint(new THREE.BoxGeometry(1.15, .6, .66).rotateY(ry).translate(x, .3, z), '#8a8377')); }
    /* the panels between the piers: a lighter render, coursed */
    for (let u = 0; u < l - .1; u += 1.5){ const u1 = Math.min(l, u + 1.5), y0 = top(u), y1 = top(u1); if (y0 < .5 && y1 < .5) continue; const p = (v, o, y) => { const q = at(v, o); return [q[0], y, q[1]]; }, O = [nx, 0, nz];
      quad(p(u, .64, -.2), p(u1, .64, -.2), p(u1, .64, y1 + .1), p(u, .64, y0 + .1), ((u / 1.5) | 0) % 2 ? '#aaa294' : '#a69e90', O);
      for (let y = 1.1; y < Math.max(y0, y1) - .3; y += 1.1){ if (y > Math.min(y0, y1)) continue; quad(p(u, .655, y), p(u1, .655, y), p(u1, .655, y + .07), p(u, .655, y + .07), '#8f887b', O); }
      quad(p(u, .8, y0 + .1), p(u1, .8, y1 + .1), p(u1, .8, y1 + .36), p(u, .8, y0 + .36), '#d6cfc1', O); quad(p(u, .6, y0 + .36), p(u1, .6, y1 + .36), p(u1, .8, y1 + .36), p(u, .8, y0 + .36), '#e0dacd', UPV); }
    for (let u = 1; u < l - 1; u += .95){ const y = top(u); if (y < 2 || Math.sin(u * .55 + i * 2) + rr() * .7 < .25) continue; const m = 1 + (rr() * 3 | 0); for (let k = 0; k < m; k++){ const [x, z] = at(u + (rr() - .5) * .6, .78), s = .42 + rr() * .3; vines.push(new THREE.IcosahedronGeometry(s, 0).scale(1.15, 1.25, .55).rotateY(ry).translate(x, y + .95 - k * .62 - rr() * .2, z)); } }
    for (let u = 1.2; u < l - .6; u += 2.2){ const [x, z] = at(u, 1.75); if (top(u) > 1 && !hitsBuilding(x, z, .25) && !onRoad(x, z, 1)) hedge.push({x, z, r:ry, s:1.05, keep:true}); }
  }
  if (deco.length){ const m = new THREE.Mesh(geoMerge(deco.map(g => g.index ? g.toNonIndexed() : g)), decoMat); m.castShadow = m.receiveShadow = true; scene.add(m); AZ.meshes.push(m); }
  if (vines.length){ const m = new THREE.Mesh(geoMerge(vines.map((g, i) => geoTint(g, ['#4f8238', '#5f9443', '#477632'][i % 3]))), M('#ffffff', {vertexColors:true, flatShading:true, roughness:.9})); m.castShadow = true; m.receiveShadow = true; scene.add(m); AZ.meshes.push(m); }
  /* off the court, the walk and the covered walks behind A3 (filtered here, so the rest of the planting stays exactly where it was), then the date palms either side of the court */
  for (const L of [hedge, bush, bloom, tree, palm]) for (let i = L.length - 1; i >= 0; i--) if (AZ.back(L[i].x, L[i].z, L === tree || L === palm ? 2 : .9)) L.splice(i, 1);
  for (const [x, z, s, r] of [[86, 35.5, 1, .4], [79, 37.2, .92, 2.1], [71.5, 36, 1.04, 4], [124, 35.5, .96, 1.2], [131, 37.2, 1.05, 3.3], [138.5, 36, .93, 5.2]]) if (free2(x, z, 1)) palm.push({x, z, r, s, keep:true});
  /* the beds behind A1 and A2: a clipped row along the wall, flowering shrubs behind it */
  for (const b of AZ.backs()) for (const w of b.sides || []){ const L = Math.abs(w.xb - w.xa), s = Math.sign(w.xb - w.xa), r2 = mkRng(4400 + (b.x | 0) + s);
    for (let t = 1.7; t < L - 1.2; t += 2.2){ const [x, z] = b.to(w.xa + s * t, w.d + 1.2); hedge.push({x, z, r:b.wr, s:.9, keep:true}); }
    for (let t = 2; t < L - 1.4; t += 2.7){ const [x, z] = b.to(w.xa + s * (t + r2() * .8), w.d + 2.9 + r2() * .8); (r2() < .45 ? bloom : bush).push({x, z, r:r2() * 6.28, s:.8 + r2() * .3, keep:true}); } }
  GREEN.add({hedge, bush, bloom, tree, palm}, rr);
  GREEN.n = {hedge:hedge.length, bush:bush.length, bloom:bloom.length, tree:tree.length, palm:palm.length};
}
