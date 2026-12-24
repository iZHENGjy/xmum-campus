/* XMUM 校园漫游 · 校园的真实布局：每栋楼从旧平面图搬到真实位置的“框架”，旧坐标换新坐标的函数，和全校的地面高度。
   坐标：x 向东、z 向南，单位米；y = 0 是南门外 Jalan Sunsuria 的路面（海拔约 25 m）。
   地形、道路、湖和边界的数据在 js/08-campus-data.js（由 tools/campus-terrain.py 生成）。
   Contains modified Copernicus DEM GLO-30 data; map data © OpenStreetMap contributors (ODbL). */
'use strict';
const AZ_BASE = -1;   /* the big lawn, the zero of the A zone's own heights (js/09-azone.js) */
/* ---------- frames ----------
   A frame carries a rigid piece of the campus from where it was drawn on the old plan (ox, oz) to where it really stands (nx, nz), turned by `deg`
   (clockwise seen from above, like the rot of building()). box: the ground it covers on the old plan, [x0, z0, x1, z1]; inside it campusNew() is exactly this frame. */
function campusFrame(ox, oz, nx, nz, deg, box){
  const a = (deg || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return {ox, oz, nx, nz, deg:deg || 0, ry:-a, c, s, box,
    to:(x, z) => [nx + (x - ox) * c - (z - oz) * s, nz + (x - ox) * s + (z - oz) * c],
    from:(x, z) => [ox + (x - nx) * c + (z - nz) * s, oz - (x - nx) * s + (z - nz) * c]};
}
const CF = (() => {
  const at = (ox, oz, nx, nz, deg, hx, hz) => campusFrame(ox, oz, nx, nz, deg, [ox - hx, oz - (hz || hx), ox + hx, oz + (hz || hx)]), F = {
    A:campusFrame(105, 78.6, 102, 53, -8, [-80, 40, 318, 200]),
    AUDI:at(-99, 141.6, -102.2, 140.8, -15.9, 20, 26),
    IAEC:campusFrame(-188, 112, -204, 118, -16, [-250, 95, -125, 170]),
    LY1:at(-66, -143.4, -65.5, -223.1, 0, 24), LY2:at(-3, -152.4, -4.7, -230.8, 0, 24), LY3:at(57, -197.4, 60, -292.9, 0, 30, 34), LY4:at(132, -161.4, 131.1, -243.1, 0, 24), LY5:at(204, -159.6, 205.5, -243.4, 0, 24),
    LY6:at(-96, -209.4, -94.1, -307.1, 0, 24), LY7:at(-21, -209.4, -19.3, -307.4, 0, 24), LY8:at(132, -212.4, 128.6, -311.2, 0, 24), LY9:at(216, -212.4, 222, -313.6, 0, 24),
    D1:at(456, -91.2, 457.8, -160.9, 0, 26), D2:at(444, -139.2, 450.7, -225, 0, 22), D3:at(379.2, -104.4, 377.3, -172.5, 0, 24), D4:at(292.8, -139.2, 300.1, -228.2, 0, 26), D5:at(298.8, -199.2, 307.2, -299.6, 0, 26), D6:at(378, -161.4, 393.5, -260, 0, 26),
    B1:at(432, -26.4, 441.2, -77.1, .5, 62, 32), COURTS:at(432, 40.8, 447.5, 5.5, 0, 58, 27), FIELD:at(426, 147.6, 431.5, 152, 11.2, 60, 62),
    EGATE:at(535.8, -62.4, 527, -119.5, 0, 14, 20),
    ISLE:at(29, -86.6, 26.8, -162.1, 0, 13), HILL:at(-296, -164, -250.9, -95.7, 0, 20),
    LAKE:at(250, -30, 245, -80, 0, 60, 30), FUR:at(190.3, -73.9, 192, -136, 0, 14, 10)
  };
  /* the south gate: drawn straight across the old axis (x = 105, the iron gate at z = 255.6); it stands square to the real axis, which leans with the A zone */
  { const [gx, gz] = F.A.to(103, 281.2); F.GATE = campusFrame(105, 255.6, gx, gz, -8, [76, 246, 134, 266]); }
  /* the graduate centre is planned, not built (the plan's red dashed plot on the west side): its seven blocks stand on that plot, either side of a service road
     of their own off the real west road (roads grad0..grad4, tools/campus-terrain.py). Where exactly is a guess */
  [[-483, -89.4, -522, -86, 10], [-492, -31.2, -508, -14, 0], [-408, -8.4, -438, -42, -15], [-352.8, 24.6, -372, -4, 20], [-474, 28.8, -440, 22, -10], [-324, 80.4, -384, 62, 0], [-336, 134.4, -455, -95, -10]].forEach(([a, b, c, d, r], i) => { F['P' + i] = at(a, b, c, d, r, 26, 24); });
  return F;
})();
/* old plan -> the real layout. On a frame's own ground: that frame exactly. Between them: all frames, weighted by 1 / distance squared, so roads and props drawn on
   the old plan keep their neighbours. South of the hedge (z > 264) nothing has moved. Third step of the rebuild: every task point, route and ramp that is still
   given in old coordinates goes through this (list in the pull request). */
function campusMix(x, z){
  let W = 0, X = 0, Z = 0, D = 0;
  for (const k in CF){ const f = CF[k], b = f.box, d = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3])), p = f.to(x, z);
    if (d < .01) return [p[0], p[1], f.deg]; const w = 1 / (d * d * d + 1); W += w; X += w * p[0]; Z += w * p[1]; D += w * f.deg; }
  const e = Math.hypot(Math.max(0, 264 - z)), w = 1 / (e * e * e / 6 + 1); W += w; X += w * x; Z += w * z;
  return [X / W, Z / W, D / W];
}
function campusNew(x, z){ if (z > 264 || x < -640 || x > 640) return [x, z]; const m = campusMix(x, z); return [m[0], m[1]]; }
const campusTurn = (x, z) => z > 264 ? 0 : -campusMix(x, z)[2] * Math.PI / 180;   /* how far a thing at an old place turns with it (added to a heading or a rotation.y) */

const campusAt = a => { const [x, z] = campusNew(a[0], a[1]); return a.length > 2 ? [x, z, a[2] + campusTurn(a[0], a[1])] : [x, z]; };   /* the same for a point [x, z] or [x, z, heading] */

/* ---------- running old builders in a frame ----------
   inFrame(F, fn): fn builds something in old coordinates; everything it added (meshes, colliders, footprints, labels, light pools, infos) is then carried over.
   Tree and lamp sets are mapped as they are created (instanced() in js/10-world.js calls frameSpots). */
const LATE_SOLIDS = [];   /* [x, z, r]: things that only collide from lateColsSwap() on; trees and lamps keep off them */
const gatePools = [];   /* [x, y, z, radius, true if its lantern stands on the steps and goes with them in black-hole mode]: pools of light on the ground, one instanced mesh, shown with the lamp pools (js/42-gate.js) */
let FRAME = null;
function frameSpots(spots){ if (FRAME) for (const o of spots) if (!o._fr){ o._fr = true; [o.x, o.z] = FRAME.to(o.x, o.z); if (o.r != null) o.r += FRAME.ry; } }
const CF_HERE = campusFrame(0, 0, 0, 0, 0);   /* already drawn in the right place: only the height is wanted */
const frameLists = () => [scene.children, colliders, footprints, labels, gatePools, infos, LATE_SOLIDS, GRAND_FRONTS, ROW_LINKS, structures, AVI_LIGHTS];
const _fm = new THREE.Matrix4(), _fm2 = new THREE.Matrix4();
/* y: the ground it stands on; left out, the ground at the frame's own middle. Everything raised is listed in AZ.lifted, so black-hole mode can put it back down */
function inFrame(F, fn, y){
  if (y == null) y = campusRaw(F.nx, F.nz);
  const L = frameLists(), n = L.map(a => a.length); if (FRAME) throw new Error('inFrame does not nest');
  FRAME = F; let out; try { out = fn(); } finally { FRAME = null; }
  frameApply(F, L.map((a, i) => a.slice(n[i])), y); return out;
}
function frameApply(F, [objs, cols, fps, lbls, pools, inf, solids, fronts, links, sts, avi], y){
  const seen = new Set(inf); for (const st of sts) if (st.info) seen.add(st.info);
  for (const o of objs){
    if (o.isInstancedMesh && o.userData.spots) continue;   /* ChunkIM: its spots were mapped already */
    const [nx, nz] = F.to(o.position.x, o.position.z);
    if (o.rotation.x || o.rotation.z){ o.updateMatrix(); _fm.makeRotationY(F.ry); _fm2.copy(o.matrix).setPosition(0, 0, 0).premultiply(_fm); o.quaternion.setFromRotationMatrix(_fm2.scale(_cs.set(1 / o.scale.x, 1 / o.scale.y, 1 / o.scale.z))); }
    else o.rotation.y += F.ry;
    o.position.set(nx, o.position.y + y, nz);
    if (o.userData.base){ o.userData.base.x = nx; o.userData.base.z = nz; o.userData.base.y += y; }
    if (y) AZ.lifted.push({g:o, y});
    o.traverse(q => { if (q.userData.info) seen.add(q.userData.info); });
  }
  for (const c of cols){ const cx = c.cx; c.cx = F.to(cx, c.cz)[0]; c.cz = F.to(cx, c.cz)[1]; if (!c.t){ const r = Math.atan2(c.s, c.c) + F.ry; c.c = Math.cos(r); c.s = Math.sin(r); } }
  for (const f of fps){ [f.x, f.z] = F.to(f.x, f.z); if (f.rot != null) f.rot += F.ry; }
  for (const l of lbls){ const p = F.to(l.pos.x, l.pos.z); l.pos.set(p[0], l.pos.y, p[1]); }   /* labels are kept over the ground under them by azFollow() */
  for (const p of pools){ [p[0], p[2]] = F.to(p[0], p[2]); p[1] += y; }
  for (const l of avi){ [l.x, l.z] = F.to(l.x, l.z); l.y += y; l.up = y; }   /* up: what black-hole mode takes off again (js/18-gfx.js) */
  for (const i of seen) frameInfo(F, i);
  for (const s of solids) [s[0], s[1]] = F.to(s[0], s[1]);
  for (const f of fronts){ [f.x, f.z] = F.to(f.x, f.z); f.rot += F.ry; }
  for (const l of links) l.forEach((q, k) => { l[k] = F.to(q[0], q[1]); });
}
/* infos carry the place and the heading of a building, and where you stand when you jump to it */
function frameInfo(F, i){
  if (i._fr) return; i._fr = true;
  if (i.wx != null){ [i.wx, i.wz] = F.to(i.wx, i.wz); i.wrot = (i.wrot || 0) + F.ry; }
  if (i.spawn){ const p = F.to(i.spawn[0], i.spawn[1]); i.spawn = [p[0], p[1], ...(i.spawn.length > 2 ? [i.spawn[2] + F.ry] : [])]; }
}

/* ---------- small maths shared by the ground, the hills and the planting ---------- */
const smooth01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash2(i, j){ let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function vnoise(x, z){
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}

/* ---------- the ground ---------- */
const CG = (() => {   /* the height grid: 4 m cells, centimetres, stored as prediction residuals (tools/campus-terrain.py) */
  const D = window.CAMPUS_DATA, {x0, z0, C, nx, nz} = D, Y = new Float32Array(nx * nz), q = new Int32Array(nx * nz), t = D.h; let p = 0;
  /* one character per cell (code - 36, or - 37 past the backslash = residual + 44); '#' announces a big one, two characters in base 90 */
  const ch = () => { const c = t.charCodeAt(p++); return c > 92 ? c - 37 : c - 36; }, get = () => { const v = ch(); return v >= 0 ? v - 44 : ch() * 88 + ch() - 3872; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++){ const k = j * nx + i, a = i ? q[k - 1] : 0, b = j ? q[k - nx] : 0, c = i && j ? q[k - nx - 1] : 0; q[k] = a + b - c + get(); Y[k] = q[k] / 100; }
  return {x0, z0, C, nx, nz, x1:x0 + (nx - 1) * C, z1:z0 + (nz - 1) * C, Y, roads:D.roads, lake:D.lake, edge:D.edge, water:D.water, land:null};
})();
const inCampus = (x, z) => x >= CG.x0 && x <= CG.x1 && z >= CG.z0 && z <= CG.z1;   /* on the campus height grid */
/* the grid's own height at a point (the same two triangles per cell as the drawn ground) */
function gridY(x, z){
  const {C, nx, nz, Y} = CG, fx = Math.max(0, Math.min(nx - 1.0001, (x - CG.x0) / C)), fz = Math.max(0, Math.min(nz - 1.0001, (z - CG.z0) / C)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * nx + i;
  return u + v <= 1 ? Y[k] + (Y[k + 1] - Y[k]) * u + (Y[k + nx] - Y[k]) * v : Y[k + nx + 1] + (Y[k + nx] - Y[k + nx + 1]) * (1 - u) + (Y[k + 1] - Y[k + nx + 1]) * (1 - v);
}
/* the finished ground: the grid, and in front of the A row the exact shape of the bank, the promenade and the stands */
function campusRaw(x, z){
  const g = gridY(x, z); if (x < -90 || x > 350 || z < -70 || z > 260) return g;
  const p = CF.A.from(x, z), w = AZ.cover(p[0], p[1]); return w ? g + (AZ.raw(p[0], p[1]) + AZ_BASE - g) * w : g;
}
/* 0 outside the campus grid, and 0 everywhere in black-hole mode (the campus is flat there) */
function campusY(x, z){ return AZ.flat || !inCampus(x, z) ? 0 : campusRaw(x, z); }
const azY = campusY;   /* the name the A zone's code uses */
const groundRaw = (x, z) => inCampus(x, z) ? campusRaw(x, z) : 0;   /* the finished ground whatever the mode (what builders stand things on) */
const WATER_Y = CG.water;   /* the lake's surface */

/* the nearest point of a real road to (x, z): {x, z, h: the road's direction, w: its width, d: how far away, nx, nz: unit vector across it}. kinds: a string of the kinds wanted */
function roadNear(x, z, kinds){
  let best = null, bd = 1e9;
  for (const r of CG.roads){ if (!(kinds || 'road main').includes(r.kind)) continue;
    for (let i = 1; i < r.p.length; i++){ const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < bd){ bd = d; const l = Math.sqrt(l2); best = {x:px, z:pz, h:Math.atan2(dx, dz), w:r.w, d, nx:dz / l, nz:-dx / l}; } } }
  return best;
}
/* a car parked at the kerb of the road nearest to an old place: [x, z, heading] */
const kerbNear = (x, z, kinds) => { const [nx, nz] = campusNew(x, z), r = roadNear(nx, nz, kinds), o = r.w / 2 - 1.3; return [r.x + r.nx * o, r.z + r.nz * o, r.h]; };
/* the south-east roundabout: centre, radius of the middle of the road, and the road as a ring (js/12-terrain.js draws it, js/09-grounds.js plants the island) */
const RBT = {x:581, z:286.2, R:34, ring:Array.from({length:41}, (_, i) => { const t = i / 40 * Math.PI * 2; return [581 + Math.cos(t) * 34, 286.2 + Math.sin(t) * 34]; })};
/* once round the campus on Jalan / Persiaran Sunsuria: the real ring, in the order it is driven (the outer carriageways) */
const CAMPUS_RING = (() => {
  const W = id => CG.roads.find(r => r.id === id).p, thin = (p, n) => p.filter((_, i) => i % n === 0 || i === p.length - 1);
  const round = (id, a, b, out) => { const p = W(id), c = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]), R = Math.hypot(p[0][0] - c[0], p[0][1] - c[1]), t0 = Math.atan2(a[1] - c[1], a[0] - c[0]); let t1 = Math.atan2(b[1] - c[1], b[0] - c[0]); if (out > 0){ while (t1 < t0) t1 += Math.PI * 2; } else while (t1 > t0) t1 -= Math.PI * 2;
    const n = Math.max(2, Math.ceil(Math.abs(t1 - t0) / .35)), o = []; for (let i = 1; i < n; i++){ const t = t0 + (t1 - t0) * i / n; o.push([c[0] + Math.cos(t) * R, c[1] + Math.sin(t) * R]); } return o; };
  const sw = thin(W('086479'), 9), w = W('542226').slice().reverse(), nw = thin(W('542227').slice().reverse(), 7), n = thin(W('590720'), 12), e = thin(W('542212'), 6), e2 = thin(W('134077'), 6);
  return [].concat(sw, round('542223', sw[sw.length - 1], w[0], 1), w, nw.slice(1), round('542228', nw[nw.length - 1], n[0], 1), n, round('542211', n[n.length - 1], e[0], 1), e, e2, Array.from({length:12}, (_, i) => { const t = -1.32 + i * .38; return [RBT.x + Math.cos(t) * RBT.R, RBT.z + Math.sin(t) * RBT.R]; }), [[540, 290.5], [420, 290.5], [260, 290.5]]);   /* clockwise three quarters round the south-east roundabout, as the traffic goes */
})();

/* near and far versions of the campus ground and its roads (js/10-world.js). Both switch by the same 128 m cells, so a road always lies on the ground version it was made for.
   Everything of one material is ONE mesh for the whole campus: its index list is put together again from the cells in view, near or far version, when that set changes. */
const CAMPUS_CELL = 128, campusLods = new Map();   /* cell key -> {x0, z0, far, on} */
const campusCell = (x, z) => { const i = Math.floor((x - CG.x0) / CAMPUS_CELL), j = Math.floor((z - CG.z0) / CAMPUS_CELL), k = i + ',' + j; let c = campusLods.get(k); if (!c) campusLods.set(k, c = {x0:CG.x0 + i * CAMPUS_CELL, z0:CG.z0 + j * CAMPUS_CELL, far:null, on:false}); return c; };
const campusBatches = [];
/* geo: the vertices of every cell; parts: [{cell, near, far}], near / far = vertex numbers, three a triangle */
function campusBatch(geo, parts){
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(parts.reduce((n, p) => n + Math.max(p.near.length, p.far.length), 0)), 1).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0); campusBatches.push({geo, parts}); campusBatches.dirty = true;
}
/* right before every render of the scene (whatever the camera): cells in view, with 45 m to spare so turning round does not rebuild the lists on every frame */
const campusCull = (() => {
  const F = new THREE.Frustum(), Mx = new THREE.Matrix4(), v = new THREE.Vector3(), R = CAMPUS_CELL * .708 + 14;
  return cam => {
    cam.updateMatrixWorld(); Mx.copy(cam.matrixWorld).invert().premultiply(cam.projectionMatrix); F.setFromProjectionMatrix(Mx);
    let again = !!campusBatches.dirty;
    for (const c of campusLods.values()){
      if (c.r == null){ let lo = 1e9, hi = -1e9; const {C, nx, nz, Y} = CG, i0 = Math.round((c.x0 - CG.x0) / C), j0 = Math.round((c.z0 - CG.z0) / C), n = CAMPUS_CELL / C; for (let j = Math.max(0, j0); j <= Math.min(nz - 1, j0 + n); j++) for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i0 + n); i++){ const y = Y[j * nx + i]; lo = Math.min(lo, y); hi = Math.max(hi, y); } if (lo > hi) lo = hi = 0; c.y = (lo + hi) / 2; c.r = Math.hypot(R, (hi - lo) / 2 + 3); }
      v.set(c.x0 + CAMPUS_CELL / 2, c.y, c.z0 + CAMPUS_CELL / 2); let d = 1e9; for (const p of F.planes) d = Math.min(d, p.distanceToPoint(v) + c.r);
      c.near = d > -45; if (d > 0 && !c.on || c.on && d < -130) again = true;
    }
    if (!again) return; campusBatches.dirty = false;
    for (const c of campusLods.values()) c.on = c.near;
    const px = cam.matrixWorld.elements[12], pz = cam.matrixWorld.elements[14]; for (const c of campusLods.values()) c.d = Math.hypot(c.x0 + CAMPUS_CELL / 2 - px, c.z0 + CAMPUS_CELL / 2 - pz);
    for (const {geo, parts} of campusBatches){ parts.sort((p, q) => p.cell.d - q.cell.d); const a = geo.index.array; let n = 0; for (const p of parts) if (p.cell.on){ const l = p.cell.far ? p.far : p.near; a.set(l, n); n += l.length; }
      geo.setDrawRange(0, n); geo.index.updateRange.offset = 0; geo.index.updateRange.count = n || 1; geo.index.needsUpdate = true; }
  };
})();
function campusLod(p){
  const D = typeof XQ === 'object' && XQ.level === 'low' ? 60 : 150;
  for (const c of campusLods.values()){
    const d = Math.hypot(Math.max(c.x0 - p.x, 0, p.x - c.x0 - CAMPUS_CELL), Math.max(c.z0 - p.z, 0, p.z - c.z0 - CAMPUS_CELL), Math.max(0, p.y - 60)), far = d > (c.far ? D : D + 15);
    if (far !== c.far){ c.far = far; campusBatches.dirty = true; }
  }
}
