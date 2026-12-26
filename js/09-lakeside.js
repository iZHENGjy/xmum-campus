/* XMUM 校园漫游 · 湖边：芙蓉湖的真实岸线、芙蓉桥、音乐岛（水上音乐厅）和草坪看台、LY3 食堂、XMUM 绿篱字、湖边的树。
   形状和尺寸来自 OpenStreetMap（© OpenStreetMap contributors, ODbL），样子对照学校官方全景。这里只有数据和函数，由 js/10-world.js 按顺序调用；
   lakeSwap() 在 js/42-gate.js 里调用：树和灯撒完以后，清掉水里和岸边的，再种岸边的植物。 */
'use strict';
const LK = (() => {
  /* the real shore line, in world metres (js/08-campus-data.js) */
  const pts = CG.lake, N = pts.length, shore = [];
  /* rounded through the points (Catmull–Rom), about 2 m between samples */
  for (let i = 0; i < N; i++){
    const a = pts[(i + N - 1) % N], b = pts[i], c = pts[(i + 1) % N], d = pts[(i + 2) % N], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 2));
    for (let k = 0; k < n; k++){ const t = k / n, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); shore.push([f(0), f(1)]); }
  }
  /* outward normals (the line runs clockwise seen from above) */
  const M = shore.length; let area = 0; for (let i = 0; i < M; i++){ const p = shore[i], q = shore[(i + 1) % M]; area += p[0] * q[1] - q[0] * p[1]; }
  const sg = area > 0 ? 1 : -1, nrm = shore.map((_, i) => { const p = shore[(i + M - 1) % M], q = shore[(i + 1) % M], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; return [dz / l * sg, -dx / l * sg]; });
  return {shore, nrm, IS:{x:26.8, z:-162.1, r:12.6, T0:17.5, T1:33.5, A0:1.88, A1:3.66, rise:1.7}, LY3:{x:60, z:-292.9, w:56, d:62, rot:-7.7 * Math.PI / -180}, paths:[]};
})();
/* 芙蓉桥: a long, straight, flat footbridge with a dark timber deck and dark railings, from the point between the two halves of the lake to the north bank (cars fit too).
   (nx, nz): across the deck, toward the south lake */
const FUR = (() => {
  const A = [172, -117], B = [212, -155], L = Math.hypot(B[0] - A[0], B[1] - A[1]), dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L;
  return {ax:A[0], az:A[1], dx, dz, nx:-dz, nz:dx, L, hw:2.7, rise:.75, ry:Math.atan2(-dz, dx)};
})();
/* height of the deck above the water's base (WATER_Y - .1): from the bank at each end over the first 12 m to a level stretch in the middle */
const FUR_END = [[FUR.ax, FUR.az], [FUR.ax + FUR.dx * FUR.L, FUR.az + FUR.dz * FUR.L]].map(p => Math.max(.3, campusRaw(p[0], p[1]) - WATER_Y + .16));
const furDeck = t => { const e = FUR_END[t < .5 ? 0 : 1], s = Math.max(0, Math.min(1, Math.min(t, 1 - t) * FUR.L / 12)); return e + (1.5 - e) * s * s * (3 - 2 * s); };
/* deck height at a world position, or 0 when it is not on the bridge */
function bridgeY(x, z){
  const px = x - FUR.ax, pz = z - FUR.az, u = px * FUR.dx + pz * FUR.dz, v = px * FUR.nx + pz * FUR.nz;
  return u < 0 || u > FUR.L || Math.abs(v) > FUR.hw + .25 ? 0 : furDeck(u / FUR.L) + (AZ.flat ? 0 : WATER_Y - .1);
}
/* the grass amphitheatre behind 音乐岛: height of the bowl (0 outside it). It rises away from the stage and rolls off at its edges, so the lake race still drives over it */
LK.reach = (() => {   /* how far the bowl goes in each direction: it stops short of the lake road and the ring path */
  let t = null;
  return a => { const {IS} = LK;
    if (!t) t = Array.from({length:61}, (_, i) => { const b = IS.A0 + (IS.A1 - IS.A0) * i / 60; let r = IS.T0; while (r < IS.T1 && !LK.paths.some(p => p.bowl !== false && p.near(IS.x + Math.cos(b) * (r + 5), IS.z + Math.sin(b) * (r + 5)) < 0)) r += .5; return r; });
    const k = Math.max(0, Math.min(59.999, (a - IS.A0) / (IS.A1 - IS.A0) * 60)), i = k | 0; return t[i] + (t[i + 1] - t[i]) * (k - i); };
})();
/* on the amphitheatre? (its height is the land's own: the ground there really climbs 7 m from the stage) */
function lkOnTier(x, z){
  const {IS} = LK, dx = x - IS.x, dz = z - IS.z, r = Math.hypot(dx, dz); if (r < IS.T0 || r > IS.T1 + 4) return false;
  let a = Math.atan2(dz, dx); if (a < 0) a += Math.PI * 2; return a > IS.A0 && a < IS.A1 && r < LK.reach(a) + 4;
}

/* ---------- the water, the planted bank, and the old outline that stands in while the scenery is scattered ---------- */
function lakeBuild(){
  lakes.push(...lakeHalves()); lakeRims.push(LK.shore.map((p, i) => [p[0] + LK.nrm[i][0] * 3.4, p[1] + LK.nrm[i][1] * 3.4]).filter((_, i) => i % 2 === 0));
  /* no water right under the deck: water is drawn with a strong depth offset (it has to win against the ground just below it) and would cover a low deck from afar */
  for (const h of lakeHalves(FUR.hw - .35)){ const w = flatPoly(h, waterMat, .1, false); w.mesh.userData.info = lakeInfo; pickables.push(w.mesh); }
  { const W = (u, v) => [FUR.ax + FUR.dx * u + FUR.nx * v, .06, FUR.az + FUR.dz * u + FUR.nz * v], g = quadGeo(W(8, -3), W(8, 3), W(FUR.L - 3, 3), W(FUR.L - 3, -3), '#26362f'), m = new THREE.Mesh(g, flatMat('#ffffff', 4, {vertexColors:true, depthWrite:false})); m.renderOrder = 1; scene.add(m); }   /* the shade under the deck: painted before the bridge (renderOrder 2) and never in front of it */
  /* the bank: a strip of dark soil under the shrubs, then grass; its inner edge dips under the water */
  const P2 = [], M = LK.shore.length, at = (i, d, y) => { const p = LK.shore[i % M], q = LK.nrm[i % M]; return [p[0] + q[0] * d, y, p[1] + q[1] * d]; };
  for (let i = 0; i < M; i++) for (const [a, b, col] of [[-.6, 1.5, i % 3 ? '#4a5230' : '#525a36'], [1.5, 2.5, '#5b7a3a']]){ const Y = (k, d) => { const p = at(k, d, 0); return d < 0 ? .13 : Math.max(.1, groundRaw(p[0], p[2]) - WATER_Y + .1) + .04; }, g = quadGeo(at(i, a, Y(i, a)), at(i + 1, a, Y(i + 1, a)), at(i + 1, b, Y(i + 1, b)), at(i, b, Y(i, b)), col), nn = g.attributes.normal; if (nn.getY(0) < 0){ const p = g.attributes.position, c = p.array.slice(); for (let t = 0; t < 2; t++) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) p.array[(t * 3 + k) * 3 + j] = c[(t * 3 + 2 - k) * 3 + j]; g.computeVertexNormals(); } P2.push(g); }
  const bank = new THREE.Mesh(geoMerge(P2), flatMat('#ffffff', 3, {vertexColors:true})); bank.receiveShadow = true; scene.add(bank); azFlatAs(bank, (x, y) => Math.min(y, .14));
}
/* the two halves of the water, either side of the deck: what counts as lake for walking, driving, spawning and the minimap */
function lakeHalves(w){
  const S2 = LK.shore, M = S2.length, side = i => { const p = S2[i % M]; return (p[0] - FUR.ax) * FUR.nx + (p[1] - FUR.az) * FUR.nz; }, cut = [];
  for (let i = 0; i < M; i++){ const a = side(i), b = side(i + 1), p = S2[i], u = (p[0] - FUR.ax) * FUR.dx + (p[1] - FUR.az) * FUR.dz; if (a * b <= 0 && a !== b && u > -5 && u < FUR.L + 5) cut.push(i); }
  if (cut.length !== 2) return [S2.slice()];
  w = w || FUR.hw + .25; const edge = (u, s) => [FUR.ax + FUR.dx * u + FUR.nx * s * w, FUR.az + FUR.dz * u + FUR.nz * s * w], uOf = i => { const p = S2[i % M]; return (p[0] - FUR.ax) * FUR.dx + (p[1] - FUR.az) * FUR.dz; };
  const run = (i0, i1) => { const o = []; for (let i = i0 + 1; i !== (i1 + 1 + M) % M; i = (i + 1) % M) if (Math.abs(side(i)) > w) o.push(S2[i]); return o; };
  return [[cut[0], cut[1]], [cut[1], cut[0]]].map(([i0, i1]) => { const o = run(i0, i1), mid = o[o.length >> 1], s = Math.sign((mid[0] - FUR.ax) * FUR.nx + (mid[1] - FUR.az) * FUR.nz); return o.concat([edge(uOf(i1), s), edge(uOf(i0), s)]); });
}
/* called from js/42-gate.js once every tree, lamp and prop is placed: what stands in the water or on the shore goes, the planting of the bank comes */
function lakeSwap(){
  const near = (x, z, m) => LK.shore.some(p => Math.abs(p[0] - x) < m && Math.abs(p[1] - z) < m);
  for (const set of knockSets) set.spots.forEach((o, i) => {
    if (o.hidden || o.keep || o.x < -90 || o.x > 380 || o.z < -250 || o.z > 40) return;
    const tree = set.kind === 'tree';
    if (lakes.some(L => inPoly(o.x, o.z, L)) || near(o.x, o.z, 2.2) || bridgeY(o.x, o.z) || lkOnTier(o.x, o.z)
      || LK.paths.some(p => p.lake && p.near(o.x, o.z) < (tree ? 1 : .3)) || lkFront(o.x, o.z) || Math.hypot(o.x - LK.IS.x, o.z - LK.IS.z) < 18){ o.down = true; o.hidden = true; o.s = 0; setKnock(set, i, false, 0, 0); }
  });
  lakePlant();
}
/* LY3's forecourt and the XMUM bed, in LY3's own frame: x across, z to the south; world position of a point, and whether a world position is on it */
function lkLoc(lx, lz){ const {x, z, rot} = LK.LY3; return [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)]; }
function lkFront(x, z){ const L = LK.LY3, dx = x - L.x, dz = z - L.z, lx = dx * Math.cos(L.rot) - dz * Math.sin(L.rot), lz = dx * Math.sin(L.rot) + dz * Math.cos(L.rot); return Math.abs(lx) < 35 && lz > 25 && lz < 74; }

/* ---------- 芙蓉桥 ---------- */
const furLampMat = new THREE.MeshStandardMaterial({color:'#fff3da', emissive:'#ffcf8f', emissiveIntensity:0});   /* lanterns on the end posts, lit with the street lamps (applyTime) */
function bridgeBuild(){
  const {ax, az, dx, dz, nx, nz, L, hw, ry} = FUR;
  const info = {name:'芙蓉桥', tag:'景观', desc:'横在芙蓉湖中间的木桥：深色木板桥面，两边是深色栏杆，又长又直。人和车都能过，过了桥就是宿舍区。', spawn:[ax - dx * 9, az - dz * 9, Math.atan2(dx, dz)]};
  const W3 = (u, y, v) => [ax + dx * u + nx * v, y, az + dz * u + nz * v], dk = u => furDeck(u / L), parts = [], rr = mkRng(5251);
  const DECK = ['#5b4a42', '#54443d', '#614f46', '#4e3f39'], RAILC = '#3d322e', BEAM = '#453833', both = (a, b, c, e, col) => { parts.push(quadGeo(a, b, c, e, col), quadGeo(e, c, b, a, col)); };
  const boxAt = (w, h, d, u, y, v, col) => { const p = W3(u, y, v); parts.push(geoTint(geoAt(new THREE.BoxGeometry(w, h, d), p[0], p[1], p[2], 0, ry, 0), col)); };
  for (let u = 0; u < L; u += .5){ const u1 = Math.min(L, u + .46), y0 = dk(u), y1 = dk(u1); parts.push(quadGeo(W3(u, y0, -hw), W3(u, y0, hw), W3(u1, y1, hw), W3(u1, y1, -hw), DECK[(rr() * 4) | 0])); }
  const NS = 40;
  for (let i = 0; i < NS; i++){
    const u0 = L * i / NS, u1 = L * (i + 1) / NS, y0 = dk(u0), y1 = dk(u1);
    both(W3(u0, y0 - .04, -hw), W3(u0, y0 - .04, hw), W3(u1, y1 - .04, hw), W3(u1, y1 - .04, -hw), '#2e2623');
    for (const s of [-1, 1]){
      both(W3(u0, y0 - .5, s * (hw + .12)), W3(u0, y0 + .12, s * (hw + .12)), W3(u1, y1 + .12, s * (hw + .12)), W3(u1, y1 - .5, s * (hw + .12)), BEAM);
      for (const [h, r] of [[1.12, .06], [.78, .035], [.44, .035]]) parts.push(geoTint(rodGeo(r, r, W3(u0, y0 + h, s * (hw + .1)), W3(u1, y1 + h, s * (hw + .1)), 5).toNonIndexed(), RAILC));
    }
  }
  const lamps = [], np = Math.round(L / 2);
  for (let k = 0; k <= np; k++){ const u = .2 + (L - .4) * k / np, y = dk(u), end = k === 0 || k === np;
    for (const s of [-1, 1]){ boxAt(end ? .3 : .12, end ? 1.7 : 1.2, end ? .3 : .12, u, y + (end ? .85 : .6), s * (hw + .1), RAILC);
      if (end){ const p = W3(u, y + 1.86, s * (hw + .1)); lamps.push(new THREE.BoxGeometry(.3, .3, .3).translate(p[0], p[1], p[2])); boxAt(.42, .07, .42, u, y + 2.05, s * (hw + .1), RAILC); } } }
  /* pairs of timber piles, and a brick landing at each end */
  for (let u = 6; u < L - 3; u += 5.8){ for (const s of [-1, 1]) boxAt(.34, dk(u) + .7, .34, u, dk(u) / 2 - .4, s * (hw - .5), '#3a302c'); boxAt(.3, .3, hw * 2, u, dk(u) - .3, 0, '#3a302c'); }
  for (const [u0, e] of [[0, -1], [L, 1]]){ const u1 = u0 + e * 3; const y0 = dk(u0) + .005, p = W3(u1, 0, 0), y1 = groundRaw(p[0], p[2]) - WATER_Y + .16; both(W3(u0, y0, -hw - .3), W3(u0, y0, hw + .3), W3(u1, y1, hw + .6), W3(u1, y1, -hw - .6), '#8f5848'); }
  const m = new THREE.Mesh(geoMerge(parts), decoMat); m.renderOrder = 2; m.castShadow = m.receiveShadow = true; m.userData.info = info; pickables.push(m); scene.add(m);
  scene.add(new THREE.Mesh(geoMerge(lamps), furLampMat));
  /* the railings stop people and cars from going over the side */
  for (const s of [-1, 1]) addBox(ax + dx * L / 2 + nx * s * (hw + .2), az + dz * L / 2 + nz * s * (hw + .2), L / 2, .22, ry).low = 1.2;   /* waist high: the camera looks over them (js/90-main.js) */
  addLabel('芙蓉桥', ax + dx * L / 2, 8, az + dz * L / 2, true);
}

/* ---------- 音乐岛: the stage on the water under a red-ribbed shell that opens toward the lake, and the grass amphitheatre behind it ---------- */
function islandBuild(){
  const {IS} = LK, {x, z, r} = IS, P2 = [], info = {name:'音乐岛', tag:'景观', desc:'湖西端的水上音乐厅，同学叫它「小巨蛋」：红色拱肋、白色顶棚，开口朝着湖。背后是一圈一圈的草坪看台。', spawn:[-4, -138, 0.6]};
  const at = (R, a, y) => [x + Math.cos(a) * R, y, z + Math.sin(a) * R], both = (a, b, c, e, col) => P2.push(quadGeo(a, b, c, e, col), quadGeo(e, c, b, a, col));
  /* the drum: a white skirt with dark openings, a pale rim, the dark stage floor */
  const cyl = (r0, r1, h, y, col) => P2.push(geoTint(new THREE.CylinderGeometry(r0, r1, h, 56).translate(x, y, z).toNonIndexed(), col));
  cyl(r, r, 1.5, .55, '#ece8df'); cyl(r + .35, r + .35, .22, 1.36, '#f7f4ec'); cyl(r - 1.5, r - 1.5, .06, 1.5, '#5d3d34'); cyl(r - 4.6, r - 4.6, .05, 1.53, '#6d4a3e');
  for (let k = -9; k <= 9; k++){ const a = k * .155; both(at(r + .03, a - .058, .3), at(r + .03, a + .058, .3), at(r + .03, a + .058, 1.02), at(r + .03, a - .058, 1.02), '#2b2f33'); }
  /* the white balustrade round the open front, the jetty with its steps, a landing on each side */
  for (let k = -22; k <= 22; k++){ const a = k * .07; if (Math.abs(k) < 2) continue; const p = at(r, a, 1.95); P2.push(geoTint(new THREE.BoxGeometry(.16, .95, .16).translate(p[0], p[1], p[2]), '#f4f1e9')); if (k < 22 && k !== -2) for (const h of [1.75, 2.42]) P2.push(geoTint(rodGeo(.06, .06, at(r, a, h), at(r, a + .07, h), 4).toNonIndexed(), '#f4f1e9')); }
  { const J = []; tbox(J, 7, .25, 2.4, x + r + 3.2, .72, z, '#e9e5dc'); for (const s of [-1, 1]) tbox(J, 7, .7, .12, x + r + 3.2, 1.15, z + s * 1.15, '#f4f1e9');
    const j = new THREE.Mesh(geoMerge(J), new THREE.MeshStandardMaterial({vertexColors:true, roughness:.88, polygonOffset:true, polygonOffsetFactor:-11, polygonOffsetUnits:-60})); j.castShadow = j.receiveShadow = true; scene.add(j); }   /* over the water, which is drawn with a strong depth offset: the same offset, or the lake covers it from afar */
  for (const s of [-1, 1]){ const a = s * 1.72, p = at(r + 1.5, a, .7); P2.push(geoTint(geoAt(new THREE.BoxGeometry(5, 1.3, 3.2), p[0], p[1], p[2], 0, -a, 0), '#e4e0d6')); }
  /* the shell: ribs run from one side of the stage to the other, over the back and forward past the top (front = +x) */
  const SH = {a:12.2, h:9.2, b:9.6, y:1.4}, pt = (th, ph, k) => [x + 1.4 - Math.cos(ph) * Math.sin(th) * SH.b * k, SH.y + Math.sin(ph) * Math.sin(th) * SH.h * k, z - Math.cos(th) * SH.a * k];
  const NP = 8, NT = 18, F0 = .12, F1 = 2.25, ph = i => F0 + (F1 - F0) * i / NP, th = j => .06 + (Math.PI - .12) * j / NT, skin = [];
  for (let i = 0; i < NP; i++) for (let j = 0; j < NT; j++) skin.push(quadGeo(pt(th(j), ph(i), 1), pt(th(j + 1), ph(i), 1), pt(th(j + 1), ph(i + 1), 1), pt(th(j), ph(i + 1), 1), (i + j) % 2 ? '#f3eeea' : '#ebe3df'));
  for (let i = 0; i <= NP; i++) for (let j = 0; j < NT; j++) P2.push(geoTint(rodGeo(i === NP || i === 0 ? .24 : .15, i === NP || i === 0 ? .24 : .15, pt(th(j), ph(i), 1.015), pt(th(j + 1), ph(i), 1.015), 5).toNonIndexed(), '#c93a2e'));
  for (let j = 2; j < NT - 1; j += 2) for (let i = 0; i < NP; i++) P2.push(geoTint(rodGeo(.09, .09, pt(th(j), ph(i), 1.012), pt(th(j), ph(i + 1), 1.012), 4).toNonIndexed(), '#d2463a'));
  const shell = new THREE.Mesh(geoMerge(skin), new THREE.MeshStandardMaterial({vertexColors:true, roughness:.5, side:THREE.DoubleSide, emissive:'#6b4038', emissiveIntensity:.18})); shell.castShadow = shell.receiveShadow = true; scene.add(shell);
  /* the amphitheatre: the bowl, white kerbs along the tiers, brick stairs running up through it */
  const Y = (R, a) => { const p = at(R, a, 0); return Math.max(0, groundRaw(p[0], p[2]) - WATER_Y + .1); }, NA = 64, NR = 14, A = i => IS.A0 + (IS.A1 - IS.A0) * i / NA, grass = [];
  for (let i = 0; i < NA; i++){ const a0 = A(i), a1 = A(i + 1), R0 = LK.reach(a0) + 4, R1 = LK.reach(a1) + 4;
    for (let k = 0; k < NR; k++){ const f0 = k / NR, f1 = (k + 1) / NR, q = (R, a, f) => { const s = IS.T0 + (R - IS.T0) * f, p = at(s, a, Y(s, a) + .07); return p; }; grass.push(quadGeo(q(R0, a0, f0), q(R1, a1, f0), q(R1, a1, f1), q(R0, a0, f1), (k >> 1) % 2 ? '#5c8f35' : '#55872f')); } }
  for (let R = IS.T0 + 1.5; R < IS.T1; R += 2) for (let i = 0; i < NA; i++){ const a0 = A(i), a1 = A(i + 1); if (R > LK.reach(a0) || R > LK.reach(a1)) continue;
    const y0 = Y(R, a0), y1 = Y(R, a1); if (y0 < .05 || y1 < .05) continue; both(at(R, a0, y0 - .05), at(R, a1, y1 - .05), at(R, a1, y1 + .26), at(R, a0, y0 + .26), '#d9d5ca'); P2.push(quadGeo(at(R, a1, y1 + .26), at(R + .3, a1, y1 + .26), at(R + .3, a0, y0 + .26), at(R, a0, y0 + .26), '#e4e0d6'), quadGeo(at(R, a0, y0 + .26), at(R + .3, a0, y0 + .26), at(R + .3, a1, y1 + .26), at(R, a1, y1 + .26), '#e4e0d6')); }
  for (const k of [.17, .4, .63, .86]){ const a = IS.A0 + (IS.A1 - IS.A0) * k, R9 = LK.reach(a) + 2.5; for (let R = IS.T0 - 2; R < R9; R += .8){ const w = 1.1 / R, y = Y(R + .4, a) + .3; both(at(R, a - w, y), at(R + .76, a - w, y), at(R + .76, a + w, y), at(R, a + w, y), ((R / .8) | 0) % 2 ? '#a9604a' : '#9c5743'); } }
  const gm = new THREE.Mesh(geoMerge(grass), new THREE.MeshStandardMaterial({vertexColors:true, roughness:1, side:THREE.DoubleSide})); gm.receiveShadow = true; scene.add(gm);
  /* pale paving between the stage and the first tier */
  for (let i = 0; i < 40; i++){ const a0 = IS.A0 - .25 + (IS.A1 - IS.A0 + .5) * i / 40, a1 = IS.A0 - .25 + (IS.A1 - IS.A0 + .5) * (i + 1) / 40; for (let k = 0; k < 3; k++){ const q0 = r + (IS.T0 - r) * k / 3, q1 = r + (IS.T0 - r) * (k + 1) / 3, h = (R, a) => at(R, a, Y(R, a) + .09); both(h(q0, a0), h(q1, a0), h(q1, a1), h(q0, a1), i % 2 ? '#c9c4b8' : '#c1bcb0'); } }
  const m = new THREE.Mesh(geoMerge(P2), decoMat); m.castShadow = m.receiveShadow = true; scene.add(m);
  [m, shell, gm].forEach(o => { o.userData.info = info; pickables.push(o); });
  addCircle(x, z, r + .5);
  addFp({t:1, x, z, r:r + .4}); addLabel('音乐岛', x, 14, z, true);
}

/* ---------- LY3 食堂: white terraces stepping down to the south under a dark brown hipped roof, with a skylight band, rows of small white dormers and a lantern on top ---------- */
function ly3Build(){
  const {x, z, w, d, rot} = LK.LY3, hw = w / 2, hd = d / 2;
  const o = {name:'LY3 食堂', tag:'食堂', desc:'LY 宿舍区的食堂。深棕色大屋顶，南面是一层层退下去的白色露台，再往南是红砖广场和 XMUM 绿篱字。', floors:3};
  const st = newStruct(o), prev = curStruct; curStruct = st; st.roofColor = '#58362c';
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g); regGroup(st, g);
  const D = [], G2 = [], W = '#eeebe3', W2 = '#dcd8ce', GR = '#8d9194', LEAF = ['#4c7a34', '#41702f', '#578639'], rr = mkRng(3103);
  /* four decks; each one's south edge steps back. [height of the deck, half width, north edge, south edge] */
  const K = [[4.9, hw, -hd, hd], [7.6, hw - 1.5, -hd + 1.5, hd - 6], [10.3, hw - 3, -hd + 3, hd - 12], [12.9, hw - 4.5, -hd + 4.5, hd - 18]];
  let y0 = .35; tbox(D, w + 2.4, .35, d + 2.4, 0, .175, 0, '#b9b4a9');
  K.forEach(([y, hx, za, zb], k) => {
    const h = y - y0, cz = (za + zb) / 2, dz = zb - za, bx = hx - (k ? .8 : 2.6), bz = dz - (k ? 1.6 : 5.2);
    tbox(G2, bx * 2, h, bz, 0, y0 + h / 2, cz, k ? '#43535d' : '#3a4851');                        /* the glazed rooms, set back under the deck */
    const nb = Math.round(bx * 2 / 3.6), nd = Math.round(bz / 3.6);
    for (let i = 0; i <= nb; i++) for (const s of [-1, 1]) tbox(D, .22, h, .2, -bx + bx * 2 * i / nb, y0 + h / 2, cz + s * bz / 2, W2);
    for (let i = 1; i < nd; i++) for (const s of [-1, 1]) tbox(D, .2, h, .22, s * bx, y0 + h / 2, cz - bz / 2 + bz * i / nd, W2);
    if (!k){ for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) tbox(D, .8, h, .8, -hx + 1 + (hx * 2 - 2) * i / 8, y0 + h / 2, s * (hd - .9), W); for (let i = 1; i < 8; i++) for (const s of [-1, 1]) tbox(D, .8, h, .8, s * (hx - .9), y0 + h / 2, -hd + .9 + (d - 1.8) * i / 8, W); }
    else for (const s of [0, 1]) tbox(D, hx * 2 + .6, .16, 1.1, 0, y0 + h * (.42 + s * .3), zb + .1, W2);      /* white sun louvres along the south side */
    tbox(D, hx * 2 + .8, .5, dz + .8, 0, y + .05, cz, W);
    for (const s of [-1, 1]){ tbox(D, hx * 2 + .8, .85, .22, 0, y + .7, cz + s * (dz / 2 + .29), W); tbox(D, .22, .85, dz + .8, s * (hx + .29), y + .7, cz, W); }
    if (k < 3){ tbox(D, hx * 2 - .6, .55, .9, 0, y + .55, zb - .6, '#cfcabf'); for (let u = -hx + .8; u < hx - .8; u += 1.05) tbox(D, 1.2, .55 + rr() * .35, .8, u, y + 1.05, zb - .6, LEAF[(rr() * 3) | 0]); tbox(D, hx * 2 - 1, .04, 4.4, 0, y + .33, zb - 3.4, '#aeb0ae'); }
    y0 = y + .3;
  });
  /* the roof: brown courses up to a flat top, a sloping band of skylights along the eaves, dormers half way up */
  const E = {x:hw - 2, za:-hd + 2, zb:hd - 15.5, y:13.3}, T = {x:10, za:-13, zb:-1, y:21.6}, R = f => { const m = (a, b) => a + (b - a) * f; return [m(E.x, T.x), m(E.za, T.za), m(E.zb, T.zb), m(E.y, T.y) - Math.sin(f * Math.PI) * .7]; };
  tbox(D, E.x * 2 + .4, .4, E.zb - E.za + .4, 0, E.y - .15, (E.za + E.zb) / 2, W);
  const ring = (f0, f1, col, list) => { const a = R(f0), b = R(f1), C = r => [[-r[0], r[3], r[2]], [r[0], r[3], r[2]], [r[0], r[3], r[1]], [-r[0], r[3], r[1]]], p = C(a), q = C(b); for (let i = 0; i < 4; i++){ const j = (i + 1) % 4; list.push(quadGeo(p[i], p[j], q[j], q[i], col)); } };
  ring(0, .04, '#46291f', D); ring(.04, .13, '#8ea3ae', G2); for (let i = 0; i < 18; i++) ring(.13 + .87 * i / 18, .13 + .87 * (i + 1) / 18, ['#5c392f', '#533229', '#58362c'][i % 3], D);
  { const r0 = R(.02), r1 = R(.13); for (let i = 0; i <= 14; i++) for (const s of [0, 1]){ const f = -1 + 2 * i / 14, A3 = [f * r0[0], r0[3] + .05, s ? r0[2] : r0[1]], B3 = [f * r1[0], r1[3] + .05, s ? r1[2] : r1[1]]; D.push(geoTint(rodGeo(.07, .07, A3, B3, 4).toNonIndexed(), W)); } }
  for (const f of [.42]){ const q = R(f); for (let i = -3; i <= 3; i++) for (const s of [0, 1]){ const u = i * q[0] * .24, zz = s ? q[2] : q[1], o2 = s ? 1 : -1; D.push(tri3([u - 1.1, q[3], zz + o2 * .9], [u + 1.1, q[3], zz + o2 * .9], [u, q[3] + 1.8, zz + o2 * .3], W), tri3([u - 1.1, q[3], zz + o2 * .9], [u, q[3] + 1.8, zz + o2 * .3], [u, q[3] + 1.6, zz - o2 * 1.8], '#4c2f27'), tri3([u + 1.1, q[3], zz + o2 * .9], [u, q[3] + 1.8, zz + o2 * .3], [u, q[3] + 1.6, zz - o2 * 1.8], '#4c2f27')); }
    for (let i = -2; i <= 2; i++) for (const s of [-1, 1]){ const zc = (q[1] + q[2]) / 2 + i * (q[2] - q[1]) * .17, xx = s * q[0]; D.push(tri3([xx + s * .9, q[3], zc - 1.1], [xx + s * .9, q[3], zc + 1.1], [xx + s * .3, q[3] + 1.8, zc], W), tri3([xx + s * .9, q[3], zc - 1.1], [xx + s * .3, q[3] + 1.8, zc], [xx - s * 1.8, q[3] + 1.6, zc], '#4c2f27'), tri3([xx + s * .9, q[3], zc + 1.1], [xx + s * .3, q[3] + 1.8, zc], [xx - s * 1.8, q[3] + 1.6, zc], '#4c2f27')); } }
  { const cz = (T.za + T.zb) / 2, dz = T.zb - T.za; tbox(D, T.x * 2 + .8, .35, dz + .8, 0, T.y, cz, W); tbox(G2, T.x * 2 - 2, 1.7, dz - 2, 0, T.y + 1, cz, '#4b5d68'); tbox(D, T.x * 2 - .6, .35, dz - .6, 0, T.y + 2, cz, W); for (let i = -4; i <= 4; i++) tbox(D, .16, 1.7, dz - 1.9, i * (T.x - 1.1) / 4, T.y + 1, cz, W2); tbox(D, 6, 1.1, 4.4, 0, T.y + 2.7, cz, GR); }
  /* grey steps along the whole south side */
  for (let k = 0; k < 3; k++) tbox(D, w - 4, .12 * (3 - k), 1, 0, .06 * (3 - k), hd + 1.6 + k, k % 2 ? '#a3a6a6' : '#94989a');
  const parts = [], mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); parts.push(m); };
  mk(geoMerge(D), LY3_MAT); mk(geoMerge(G2), LY3_GLASS);
  const pq = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), plaqueMat('LY3 食堂')); pq.position.set(0, 5.6, hd + .62); g.add(pq); parts.push(pq);
  parts.forEach(m => { m.userData.info = o; pickables.push(m); });
  infos.push(o); Object.assign(o, {wx:x, wz:z, wd:w, wrot:rot, _reg:true});
  const c = addBox(x, z, hw - .2, hd - .2, rot); c.dead = true; LATE_COLS.push([c, undefined, st]);
  addFp({t:0, x, z, w, d, rot}); addLabel(o.name, x, 30, z);
  curStruct = prev;
}
/* the dining halls' glass: dark by day, warm light behind it after dark (with the street lamps, applyTime) */
const LY3_GLASS = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.25, metalness:.1, emissive:'#ffd9a0', emissiveIntensity:0});
const LY3_MAT = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.85, side:THREE.DoubleSide});
function tri3(a, b, c, col){ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.computeVertexNormals(); return geoTint(g, col); }

/* ---------- south of LY3: the brick square, a lawn, the long hedge wall, and XMUM in clipped hedges on a brick bed with stairs at both ends ---------- */
function xmumBuild(){
  const L = LK.LY3, F = L.d / 2, H2 = [], flat = [], rr = mkRng(888), GREENS = ['#3f7d36', '#4a8a3c', '#37702f'], up = (x0, x1, z0, z1, y, col) => { const c = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]].map(p => { const q = lkLoc(p[0], p[1]); return [q[0], y, q[1]]; }); flat.push(quadGeo(...c, col)); };
  const BR = ['#9c6455', '#955e50', '#a16858', '#905b4d'], brick = (x0, x1, z0, z1, y) => { const nx = Math.round((x1 - x0) / 3), nz = Math.round((z1 - z0) / 3); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) up(x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx, z0 + (z1 - z0) * j / nz, z0 + (z1 - z0) * (j + 1) / nz, y, BR[(rr() * 4) | 0]); };
  brick(-34, 34, F + .5, F + 13, .065);
  up(-26, 26, F + 13, F + 17.4, .066, '#5a8c34');
  brick(-32, 32, F + 18.8, F + 38.5, .065);
  const box = (w, h, d, lx, y, lz, col, ry) => { const q = lkLoc(lx, lz); H2.push(geoTint(geoAt(new THREE.BoxGeometry(w, h, d), q[0], y, q[1], 0, L.rot + (ry || 0), 0), col)); };
  /* the hedge wall (gaps at both ends), white stair heads beside it */
  for (let u = -25; u < 25; u += 1.6) box(1.7, 1.5 + rr() * .25, 1.2, u + .8, .8, F + 18.1, GREENS[(rr() * 3) | 0]);
  for (const s of [-1, 1]){ box(3, 2.2, 2.6, s * 27.4, 1.1, F + 18, '#e9e6de'); box(3.4, .25, 3, s * 27.4, 2.3, F + 18, '#f5f2ea'); box(1.4, 1.7, .1, s * 27.4, .85, F + 19.36, '#3a4348'); }
  /* the letters, read from the lake; a stroke runs from (u0, v0) to (u1, v1): u to the east, v to the north */
  const zc = F + 29, stroke = (cu, u0, v0, u1, v1) => { const a = [cu + u0 + v0 * .22, zc - v0], b = [cu + u1 + v1 * .22, zc - v1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), q = lkLoc((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); H2.push(geoTint(geoAt(roundBox(len + 1.3, 1, 1.5, .3, 1), q[0], .5, q[1], 0, L.rot + Math.atan2(-(b[1] - a[1]), b[0] - a[0]), 0), GREENS[(rr() * 3) | 0])); };
  const LET = {X:[[-2.9, -4, 2.9, 4], [-2.9, 4, 2.9, -4]], M:[[-3.4, -4, -2.8, 4], [3.4, -4, 2.8, 4], [-2.8, 4, 0, -2], [2.8, 4, 0, -2]], U:[[-2.9, 4, -2.9, -2.6], [2.9, 4, 2.9, -2.6], [-2.6, -3.6, 2.6, -3.6]]};
  'XMUM'.split('').forEach((ch, i) => LET[ch].forEach(s => stroke(-15.6 + i * 10.4, ...s)));
  /* a block of hedge and a flight of brick steps at each end of the bed, a pale kerb round it */
  for (const s of [-1, 1]){ for (let k = 0; k < 8; k++) box(3.6, .9 + rr() * .25, 2.3, s * 24.8, .5, F + 20.6 + k * 2.25, ['#4d6b34', '#5c7a3c', '#496432'][(rr() * 3) | 0]);
    for (let k = 0; k < 20; k++) box(3, .05, .3, s * 29.3, .09, F + 19.6 + k * .95, '#d6b3a4'); box(.3, .16, 19.7, s * 32.1, .08, F + 28.6, '#cfc9bd'); }
  box(64.4, .16, .3, 0, .08, F + 38.6, '#cfc9bd');
  /* the real roads pass 34 m either side and 38 m south of the hall's front: the whole square is drawn in to the room between their kerbs */
  const SX = .855, SZ = .86, o = lkLoc(0, F), fitIn = new THREE.Matrix4().makeTranslation(o[0], 0, o[1]).multiply(new THREE.Matrix4().makeRotationY(L.rot)).multiply(new THREE.Matrix4().makeScale(SX, 1, SZ)).multiply(new THREE.Matrix4().makeRotationY(-L.rot)).multiply(new THREE.Matrix4().makeTranslation(-o[0], 0, -o[1]));
  const fm = new THREE.Mesh(geoMerge(flat).applyMatrix4(fitIn), regWet(flatMat('#ffffff', 2, {vertexColors:true}), .4)); fm.receiveShadow = true; scene.add(fm);
  const hm = new THREE.Mesh(geoMerge(H2).applyMatrix4(fitIn), decoMat); hm.castShadow = hm.receiveShadow = true; scene.add(hm);
  { const q = lkLoc(0, F + 18.1 * SZ), c = addBox(q[0], q[1], 28.9 * SX, .7, L.rot); c.dead = true; LATE_COLS.push([c, undefined, {cols:[]}]); }
}

/* ---------- planting: willowy shrubs along the water, big trees behind them, date palms on the park lawn, lamps along the brick paths ---------- */
function lakePlant(){
  const rr = mkRng(41077), {shore, nrm, IS} = LK, bush = [], tree = [], palm = [], lamps = [], NP = shore.length;
  /* kept open: the swing and its landing lawn, the picnic lawn, the pavilions, the check-in and viewing spots */
  const SPOTS = [[-3, -56, 13], [57, -122, 9], [228, 34, 6]].map(([x, z, r]) => [...campusNew(x, z), r]).concat([[-9, -136, 13], [10, -117, 13], [-4, -138, 7], [6, -143, 7], [236, 8, 6]], AZ_PAVS.map(p => [...CF.A.to(p[0], p[1]), 8]));
  const ok = (x, z, r, road) => !hitsBuilding(x, z, r) && !lakes.some(L => inPoly(x, z, L)) && !LK.paths.some(p => p.near(x, z) < (road == null ? r : road)) && !SPOTS.some(s => Math.hypot(x - s[0], z - s[1]) < s[2]) && !lkOnTier(x, z) && !lkFront(x, z) && Math.hypot(x - IS.x, z - IS.z) > 19 && !AZ.cover(...CF.A.from(x, z)) && inPoly(x, z, CG.edge);
  const furEnd = (x, z) => Math.min(Math.hypot(x - FUR.ax, z - FUR.az), Math.hypot(x - FUR.ax - FUR.dx * FUR.L, z - FUR.az - FUR.dz * FUR.L));
  for (let i = 0; i < NP; i++){
    const open = Math.sin(i * .071 + 1.3) + Math.sin(i * .19) * .6 > 1.15;   /* here and there a gap to see the water through */
    if (open || rr() < .1) continue;
    const d = .7 + rr() * 1.5, x = shore[i][0] + nrm[i][0] * d, z = shore[i][1] + nrm[i][1] * d;
    if (furEnd(x, z) > 7 && Math.hypot(x - IS.x, z - IS.z) > 17 && ok(x, z, .4, .6)) bush.push({x, z, r:rr() * 6.28, s:.8 + rr() * .75, keep:true});
  }
  const far = (list, x, z, r) => !list.some(o => Math.hypot(o.x - x, o.z - z) < r);
  const grow = (list, n, box, r, s, test) => { for (let k = 0, t = 0; k < n && t < n * 40; t++){ const x = box[0] + rr() * (box[2] - box[0]), z = box[1] + rr() * (box[3] - box[1]); if ((test && !test(x, z)) || !ok(x, z, r) || !far(tree, x, z, 5.2) || !far(palm, x, z, 3.6) || furEnd(x, z) < 10) continue; list.push({x, z, r:rr() * 6.28, s:s * (.85 + rr() * .35), keep:true}); k++; } };
  grow(palm, 26, [20, -118, 96, -70], 1.2, 1); grow(palm, 14, [-20, -205, 24, -178], 1, .95);
  grow(tree, 44, [-75, -130, 122, -20], 2.2, 1.15); grow(tree, 22, [40, -128, 190, -60], 2, 1.1); grow(tree, 18, [120, -90, 250, 8], 2, 1.1);
  grow(tree, 34, [190, -200, 362, -120], 2, 1.05); grow(tree, 26, [20, -226, 230, -186], 2.4, 1.1); grow(tree, 16, [-66, -200, -14, -140], 2, 1.1);
  for (const p of LK.paths) if (p.lake) for (let i = 0, s = 7; i < p.p.length - 1; i++){ const [ax, az] = p.p[i], [bx, bz] = p.p[i + 1], l = Math.hypot(bx - ax, bz - az); for (; s < l; s += 21){ const o = p.w / 2 + 1, x = ax + (bx - ax) * s / l - (bz - az) / l * o, z = az + (bz - az) * s / l + (bx - ax) / l * o; if (ok(x, z, .4, .5)) lamps.push({x, z, r:0, s:1, keep:true}); } s -= l; }
  /* the shrub: three soft lumps, grey-green like the willows on the real bank */
  const lump = n => { const g = geoMerge([[0, .95, 0, 1.25], [.85, .7, .35, .9], [-.7, .75, -.4, .95]].map(([x, y, z, s]) => new THREE.IcosahedronGeometry(s, n).scale(1, .95, 1).translate(x, y, z))), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++){ const v = .55 + .32 * Math.min(1, p.getY(i) / 1.9); c[i * 3] = v; c[i * 3 + 1] = v; c[i * 3 + 2] = v; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g; };
  const bi = instanced(lump(1), M_('#75924c'), bush, {far:lump(0), dist:90, size:5, shadowFar:true}), col = new THREE.Color();
  bush.forEach((o, i) => bi.setColorAt(i, col.setRGB(.85 + rr() * .3, .88 + rr() * .24, .75 + rr() * .3)));
  knockSets.push({kind:'tree', spots:bush, ims:[bi]});
  const ti = instanced(canopyGeo, M_('#477f36'), tree, LOD_TREE(canopyFarGeo)); tree.forEach((o, i) => { const v = .8 + rr() * .36, h = rr() - .5; ti.setColorAt(i, col.setRGB(v * (1 + h * .3), v, v * (1 - h * .3))); });
  knockSets.push({kind:'tree', spots:tree, ims:[instanced(stumpGeo, bark, tree, LOD_TREE(stumpFarGeo)), ti]});
  knockSets.push({kind:'tree', spots:palm, ims:[instanced(trunkGeo, M('#ffffff', {vertexColors:true, roughness:.95}), palm, LOD_PALM(trunkFarGeo)), instanced(crownGeo, M('#ffffff', {side:THREE.DoubleSide, roughness:.8, vertexColors:true}), palm, LOD_PALM(crownFarGeo))]});
  knockSets.push({kind:'lamp', spots:lamps, ims:[instanced(postGeo, M('#3b3f44', {metalness:.4, roughness:.5}), lamps, LOD_LAMP(postFarGeo)), instanced(bulbGeo, bulbMat, lamps, LOD_LAMP(bulbFarGeo))]});
}
const M_ = col => M(col, {vertexColors:true, flatShading:true, roughness:.9});
