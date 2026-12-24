/* XMUM 校园漫游 · 长椅、停车场、喷泉、学生 NPC */
'use strict';
/* ---------- street furniture ---------- */
TEX.excl = makeTex(g => { g.fillStyle = '#fff'; g.font = '900 52px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 32, 34); });
function mergeGeos(list){
  const pos = [], nor = [];
  for (const g0 of list){ const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
/* park bench: wooden slats on cast-iron side frames; litter bin with rim and lid (vertex-coloured, one draw call each) */
const benchGeo = (() => {
  const wood = ['#9b6a43', '#8d5f3b', '#a5724a', '#93643f'], iron = '#2c2e30', P = [];
  [-.17, -.057, .057, .17].forEach((z, i) => P.push(geoTint(new THREE.BoxGeometry(1.8, .045, .1).translate(0, .46, z), wood[i])));
  [.62, .75, .88].forEach((y, i) => P.push(geoTint(geoAt(new THREE.BoxGeometry(1.8, .085, .035), 0, y, -.25 - (y - .62) * .14, -.14), wood[(i + 1) % 4])));
  for (const x of [-.8, .8]){
    P.push(geoTint(geoAt(new THREE.BoxGeometry(.06, .45, .06), x, .225, .19), iron), geoTint(geoAt(new THREE.BoxGeometry(.06, .96, .06), x, .47, -.24, -.14), iron),
      geoTint(geoAt(new THREE.BoxGeometry(.06, .05, .46), x, .425, -.02), iron), geoTint(geoAt(new THREE.BoxGeometry(.07, .05, .5), x, .66, -.01), iron),
      geoTint(geoAt(new THREE.BoxGeometry(.06, .2, .06), x, .56, .19), iron));
  }
  return geoMerge(P);
})();
/* the campus bins are tall and blue (see the night photos): a tapered body with a raised base, a darker hinged lid with a handle */
const binGeo = geoMerge([geoTint(new THREE.CylinderGeometry(.28, .25, .9, 12, 1, true).translate(0, .53, 0), '#2a5ea8'),
  geoTint(new THREE.CylinderGeometry(.26, .26, .08, 12).translate(0, .04, 0), '#1d2a3a'),
  geoTint(geoAt(new THREE.TorusGeometry(.28, .03, 4, 12), 0, .98, 0, Math.PI / 2), '#1f477f'),
  geoTint(new THREE.CylinderGeometry(.27, .3, .1, 12).translate(0, 1.04, 0), '#1f3f6e'), geoTint(new THREE.BoxGeometry(.2, .04, .06).translate(0, 1.11, .12), '#dfe3e6'),
  geoTint(new THREE.BoxGeometry(.2, .14, .01).translate(0, .78, .275), '#f2f2ee')]);
const benches = [], bins = [];
function sampleLine(pxLine, step, off, cb){
  const pts = pxPts(pxLine);
  for (let i = 0; i < pts.length - 1; i++){
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l, nz = (x1 - x0) / l;
    for (let s2 = step / 2; s2 < l; s2 += step) cb(x0 + (x1 - x0) * s2 / l + nx * off, z0 + (z1 - z0) * s2 / l + nz * off, Math.atan2(-nx * Math.sign(off), -nz * Math.sign(off)));
  }
}
const okSpot = (x, z) => !hitsBuilding(x, z, 1.2) && !onRoad(x, z, .2) && !lakes.some(L => inPoly(x, z, L));
const FRONT_ROAD = [[760,725],[900,702],[1050,675],[1180,665],[1320,668],[1500,675],[1580,700]];
for (const off of [-9.6, 9.6]){
  sampleLine(FRONT_ROAD, 24, off, (x, z, h) => { if (okSpot(x, z)) benches.push({x, z, r:h, s:1}); });
  sampleLine(FRONT_ROAD, 24, off * 1.02, (x, z, h) => {});
}
sampleLine(FRONT_ROAD, 24, 9.8, (x, z) => { const q = [x + 2.4, z]; if (okSpot(...q)) bins.push({x:q[0], z:q[1], r:0, s:1}); });
lakeRims.forEach(rim => {
  const cx = rim.reduce((a, p) => a + p[0], 0) / rim.length, cz = rim.reduce((a, p) => a + p[1], 0) / rim.length;
  for (let i = 2; i < rim.length; i += 7){ const [x, z] = rim[i], h = Math.atan2(cx - x, cz - z); const bx = x + Math.sin(h) * -1.4, bz = z + Math.cos(h) * -1.4; if (okSpot(bx, bz)) benches.push({x:bx, z:bz, r:h, s:1}); }
});
knockSets.push({kind:'bench', spots:benches, ims:[instanced(benchGeo, M('#ffffff', {roughness:.75, vertexColors:true}), benches)]});
knockSets.push({kind:'bin', spots:bins, ims:[instanced(binGeo, M('#ffffff', {roughness:.6, vertexColors:true}), bins)]});

/* ---------- parking lots (every car can be driven) ---------- */
function clearArea(cx, cz, hw, hd){
  for (const set of knockSets) set.spots.forEach((o, i) => {
    const [ox, oz] = FRAME ? FRAME.from(o.x, o.z) : [o.x, o.z];   /* inside inFrame() (js/08-campus.js) the area is given in that frame */
    if (Math.abs(ox - cx) < hw && Math.abs(oz - cz) < hd){ o.down = true; o.hidden = true; o.s = 0; setKnock(set, i, false, 0, 0); }
  });
}
/* a lot: asphalt, painted bays, a low kerb all round with a gap where the driveway (dx0..dx1 or dz0..dz1 on side 'n'/'s'/'e'/'w') meets it,
   concrete wheel stops at the head of each bay ([x, z, ry] in stops); the driveway itself is asphalt out to the road */
let lotDeco = [];
function lot(cx, cz, w, d, lines, o){
  o = o || {};
  clearArea(cx, cz, w / 2 + 2, d / 2 + 2);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), flatMat('#6e6b66', 4)); m.rotation.x = -Math.PI / 2; m.position.set(cx, .046, cz); m.receiveShadow = true; scene.add(m);
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), flatMat('#f1ede4', 8), lines.length);
  lines.forEach(([x, z, lw, ld], i) => { _cm.compose(_cp.set(x, .052, z), _cq.identity(), _cs.set(lw, 1, ld)); im.setMatrixAt(i, _cm); });
  im.frustumCulled = false; scene.add(im);
  const K = '#b9b2a6', kb = (x0, z0, x1, z1) => { if (x1 - x0 > .05 || z1 - z0 > .05) tbox(lotDeco, Math.max(.3, x1 - x0), .16, Math.max(.3, z1 - z0), (x0 + x1) / 2, .08, (z0 + z1) / 2, K); };
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, g = o.gap || [0, 0], side = o.side;
  for (const [sd, a, b, fixed, alongX] of [['n', x0, x1, z0, true], ['s', x0, x1, z1, true], ['w', z0, z1, x0, false], ['e', z0, z1, x1, false]]){
    const segs = sd === side ? [[a, g[0]], [g[1], b]] : [[a, b]];
    for (const [p, q] of segs) alongX ? kb(p, fixed - .15, q, fixed + .15) : kb(fixed - .15, p, fixed + .15, q);
  }
  for (const [x, z, ry] of o.stops || []) lotDeco.push(geoTint(geoAt(new THREE.BoxGeometry(1.7, .14, .22), x, .07, z, 0, ry, 0), '#cfc9bd'), geoTint(geoAt(new THREE.BoxGeometry(.3, .145, .225), x, .07, z, 0, ry, 0), '#e0b23c'));
  if (o.drive){ const [ax, az, bx, bz] = o.drive, dm = new THREE.Mesh(new THREE.PlaneGeometry(bx - ax, bz - az), flatMat('#6e6b66', 4)); dm.rotation.x = -Math.PI / 2; dm.position.set((ax + bx) / 2, .046, (az + bz) / 2); dm.receiveShadow = true; scene.add(dm); clearArea((ax + bx) / 2, (az + bz) / 2, (bx - ax) / 2 + 1, (bz - az) / 2 + 1); }
}
const PALETTE = ['#c0392b', '#2d5d8a', '#1f1f22', '#f0eee8', '#7f8c8d', '#d4a017', '#2e7d5b', '#8e44ad'];
(function(){
  for (const r of RAMPS) if (inCampus(r.x, r.z)) for (let d = -24; d <= 48; d += 6) clearArea(r.x + r.fx * d, r.z + r.fz * d, 4.5, 4.5);   /* nothing to crash into before and after a ramp */
  /* by the courts: the real strips of bays (OpenStreetMap) either side of the road between B1 and the courts; the north side is drawn with B1's own red-brick drive (js/09-b1.js).
     The road falls away at its east end, so everything is laid on the ground point by point; black-hole mode flattens it with the roads (AZ.roads) */
  const lay = (g, mat) => { const p = g.attributes.position, flat = p.array.slice(), lift = flat.slice(); for (let i = 0; i < p.count; i++) lift[i * 3 + 1] += groundRaw(lift[i * 3], lift[i * 3 + 2]); p.array.set(lift); AZ.roads.push({attr:p, flat, lift});
    if (g.index || g.attributes.normal) g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m; };
  const road = CG.roads.find(r => r.id === '496741').p, roadZ = x => { for (let i = 1; i < road.length; i++){ const [a, b] = road[i - 1], [c, d] = road[i]; if ((a - x) * (c - x) <= 0 && a !== c) return b + (d - b) * (x - a) / (c - a); } return -41; };
  const quad = (out, x0, x1, z0, z1, y) => { const n = Math.max(1, Math.round((x1 - x0) / 4)); for (let k = 0; k < n; k++){ const a = x0 + (x1 - x0) * k / n, b = x0 + (x1 - x0) * (k + 1) / n; out.push(a, y, z0(a), a, y, z1(a), b, y, z1(b), a, y, z0(a), b, y, z1(b), b, y, z0(b)); } };
  const geo = a => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3)); g.computeVertexNormals(); return g; };
  const tar = [], white = [], kerb = [], parked = [];
  for (const [x0, x1, s, cars] of [[380, 446, 1, [4, 9, 15]], [465, 511, 1, [6]]]){
    const near = x => Math.max(roadZ(x) + 3.2, -35.85), far = x => near(x) + 5.4, lo = s < 0 ? far : near, hi = s < 0 ? near : far;
    quad(tar, x0, x1, lo, hi, .05); clearArea((x0 + x1) / 2, (near(x0) + far(x1)) / 2, (x1 - x0) / 2 + 1.5, 5);
    const n = Math.floor((x1 - x0) / 2.6), w = (x1 - x0) / n;
    for (let k = 0; k <= n; k++) quad(white, x0 + k * w - .07, x0 + k * w + .07, lo, hi, .062);
    for (let x = x0; x < x1 - .1; x += w) for (const [a, d, h, col] of [[.0, 5.55, .16, '#b9b2a6'], [w / 2, 4.7, .13, '#cfc9bd']]){ const len = a ? 1.6 : w + .05; tbox(kerb, len, h, .22, x + (a || w / 2), h / 2 + groundRaw(x + w / 2, near(x + w / 2) + d), near(x + w / 2) + d, col); }
    for (const k of cars) parked.push([x0 + (k + .5) * w, near(x0 + (k + .5) * w) + 2.5, 0]);
  }
  for (let x = -193; x < -186.5; x += 1) for (const z of [192.4, 194.8]) quad(tar, x, x + 1, () => z, () => z + 2.4, .07);   /* the way into the west lot, from the loop road */
  lay(geo(tar), flatMat('#6e6b66', 4)); lay(geo(white), flatMat('#f1ede4', 8));
  { const m = new THREE.Mesh(geoMerge(kerb), decoMat); m.receiveShadow = true; scene.add(m); AZ.meshes.push(m); }
  [[-51.2, 33.2], [-20.1, 33.2], [21.1, 33.2]].forEach(([x, z]) => parked.push([CF.B1.nx + x, CF.B1.nz + z, Math.PI]));
  parked.forEach(([x, z, h], i) => makeCar('sedan', PALETTE[i % PALETTE.length], x, z, h));
  const L2 = [];
  for (let k = 0; k <= 10; k++) L2.push([-220 + k * 3.2, 200, .14, 6]);
  /* west lot: level ground below the exchange centre, its way in on the east side off the loop road */
  const S2 = []; for (let k = 0; k < 10; k++) S2.push([-218.4 + k * 3.2, 202.6, 0]);
  inFrame(campusFrame(-204, 200, -211.5, 198, 0), () => {
    lot(-204, 200, 38, 14, L2, {side:'e', gap:[194.5, 199], stops:S2, drive:[-185.4, 194.5, -184.8, 199]});
    const k = new THREE.Mesh(geoMerge(lotDeco), decoMat); k.receiveShadow = true; k.castShadow = true; scene.add(k); });
  [[-225.9, 198], [-219.5, 198], [-206.7, 198], [-200.3, 198]].forEach(([x, z], i) => makeCar('sedan', PALETTE[(i + 3) % PALETTE.length], x, z, Math.PI));
  addLabel('停车场', 440, 5, -41, true); addLabel('停车场', -211.5, 5, 198, true);
})();

/* ---------- fountain in the central lake ---------- */
const FOUNT = P(1385, 405), FOUNT_Y = WATER_Y - .1;
inFrame(CF_HERE, () => {
  const [x, z] = FOUNT;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, .35, 8, 40), granite); ring.rotation.x = Math.PI / 2; ring.position.set(x, .15, z); scene.add(ring);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(.35, .6, 1.6, 12), granite); spout.position.set(x, .7, z); scene.add(spout);
  /* water: a tall central jet that thins as it rises and opens at the top, and eight jets arching in from the ring */
  const W = [new THREE.CylinderGeometry(.1, .32, 5.6, 10, 1, true).translate(0, 4.2, 0), new THREE.CylinderGeometry(.75, .12, .9, 12, 1, true).translate(0, 7.3, 0)];
  for (let k = 0; k < 8; k++){
    const a = k / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), pts = [];
    for (let i = 0; i <= 8; i++){ const t = i / 8, r = 4.2 - 3.2 * t; pts.push(new THREE.Vector3(c * r, .3 + 2.6 * 4 * t * (1 - t), s * r)); }
    W.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, .06, 4, false));
  }
  const jet = new THREE.Mesh(geoMerge(W), new THREE.MeshBasicMaterial({color:'#e6f6ff', transparent:true, opacity:.45, depthWrite:false, side:THREE.DoubleSide}));
  jet.position.set(x, 0, z); scene.add(jet);
}, FOUNT_Y);
let fountAcc = 0;
function updateFountain(dt){
  fountAcc += dt * 26;
  while (fountAcc > 1){ fountAcc--; const a = rnd() * 6.283; spawnPart('dust', FOUNT[0], 7.5 + (AZ.flat ? 0 : FOUNT_Y), FOUNT[1], .9, {vx:Math.cos(a) * 2.2, vy:3 + rnd() * 2, vz:Math.sin(a) * 2.2, g:9, life:1.3, op:.7, grow:.8, color:'#e9f7ff'}); }
}

/* ---------- students walking around ---------- */
const NPC_WALK = 80, NPC_GROUP = 16, NPC_N = NPC_WALK + NPC_GROUP;
/* students are split into instanced parts so legs and arms can swing:
   torso (shirt colour), head + neck (skin), hair/backpack (vertex colours), one leg (pants colour, 2 per student),
   sleeve (shirt) and forearm (skin) (2 per student); skirts, long hair and umbrellas only for the students who have them */
const npcBodyGeo = new THREE.LatheGeometry([[0,.86],[.17,.87],[.18,.95],[.165,1.08],[.185,1.25],[.2,1.36],[.15,1.44],[.07,1.475],[0,1.48]].map(([r, y]) => new THREE.Vector2(r, y)), 8).scale(1, 1, .62);
const npcHeadGeo = geoMerge([nwBlob(.14, 1, 1.08, 1, 0, 1.62, 0, 0, 0, 0, 10, 7), new THREE.CylinderGeometry(.055, .06, .12, 6, 1, true).translate(0, 1.49, 0)]);
const npcGearGeo = (() => {
  const P = [], hair = '#1d1814';
  for (const s of [-1, 1]) P.push(geoTint(new THREE.BoxGeometry(.035, .34, .02).translate(s * .1, 1.22, .11), '#2b2b2b'));
  P.push(geoTint(geoAt(new THREE.SphereGeometry(.153, 10, 4, 0, Math.PI * 2, 0, Math.PI * .56), 0, 1.635, -.01, -.38, 0, 0, 1, 1.06, 1), hair));
  P.push(geoTint(geoAt(roundBox(.3, .36, .14, .05, 1), 0, 1.19, -.19), '#3a4f66'), geoTint(new THREE.BoxGeometry(.22, .14, .05).translate(0, 1.09, -.27), '#33465b'));
  return geoMerge(P);
})();
/* limb geometry hangs from its joint at the origin */
const npcLegGeo = geoMerge([geoTint(nwCapsule(.085, .07, .74, 6, 2), '#ffffff'), geoTint(new THREE.BoxGeometry(.12, .08, .25).translate(0, -.875, .035), '#c9c9c9'),
  geoTint(new THREE.BoxGeometry(.17, .14, .19).translate(-.005, -.05, 0), '#ffffff')]);
const npcSleeveGeo = nwCapsule(.072, .066, .17, 6, 2);
const npcForeGeo = geoMerge([nwCapsule(.05, .045, .25, 6, 2).translate(0, -.2, 0), nwBlob(.055, 1, 1.15, .85, .01, -.49, .01, 0, 0, 0, 6, 4)]);
const npcSkirtGeo = new THREE.CylinderGeometry(.175, .29, .4, 10, 1, true).translate(0, .78, 0);
const npcHairGeo = nwBlob(.16, 1, 1.45, .75, 0, 1.5, -.07, .12, 0, 0, 8, 6);
const npcUmbGeo = geoMerge([geoTint(new THREE.ConeGeometry(.78, .32, 8, 1, true).translate(0, 2.18, 0), '#ffffff'), geoTint(new THREE.CylinderGeometry(.012, .012, 1.0, 4).translate(0, 1.62, 0), '#333333'),
  geoTint(new THREE.SphereGeometry(.03, 4, 3).translate(0, 2.36, 0), '#333333')]).translate(.2, 0, .1);
const npcIm = (geo, mat, n) => { const im = new THREE.InstancedMesh(geo, mat, n); im.castShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); return im; };
const npcBodyIm = npcIm(npcBodyGeo, new THREE.MeshStandardMaterial({roughness:.8}), NPC_N);
const npcHeadIm = npcIm(npcHeadGeo, new THREE.MeshStandardMaterial({roughness:.7}), NPC_N);
const npcGearIm = npcIm(npcGearGeo, new THREE.MeshStandardMaterial({roughness:.8, vertexColors:true}), NPC_N);
const npcLegIm = npcIm(npcLegGeo, new THREE.MeshStandardMaterial({roughness:.8, vertexColors:true}), NPC_N * 2);
const npcSleeveIm = npcIm(npcSleeveGeo, new THREE.MeshStandardMaterial({roughness:.8}), NPC_N * 2);
const npcForeIm = npcIm(npcForeGeo, new THREE.MeshStandardMaterial({roughness:.7}), NPC_N * 2);
const SHIRTS = ['#c0392b', '#2d5d8a', '#f1c40f', '#ecf0f1', '#27ae60', '#8e44ad', '#e67e22', '#34495e', '#ff8fab', '#16a085'], SKIN = ['#f1c9a5', '#d9a37c', '#a8734f', '#e8b98f'];
const PANTS = ['#2e3a52', '#1f1f22', '#55657a', '#b5a07a', '#3c5a8a'], SKIRTS = ['#2e3a52', '#8e2b3a', '#d8c7a1', '#3d6b5a', '#1f1f22'], HAIRS = ['#1d1814', '#2a1d16', '#3b2a1e', '#1d1814'];
const UMBS = ['#c0392b', '#2d5d8a', '#f0c419', '#2d8a6e', '#8e44ad', '#ff8fab', '#34495e', '#e67e22'];
const npcPaths = ROADS_W.slice(1).filter(r => r.kind && r.kind !== 'main').flatMap(r => {
  const off = r.m === asphalt ? r.w / 2 + 1.3 : r.m === paving ? r.w / 2 - 1.4 : .6, out = []; let run = [];   /* cut where a building or a wall stands within reach of the walk */
  r.p.filter((_, i) => i % 2 === 0 || i === r.p.length - 1).forEach(([x, z]) => { if (hitsBuilding(x, z, off + .5) || outOfMap(x, z, off + .5)){ if (run.length > 1) out.push({p:run, off}); run = []; } else run.push([x, z]); });
  if (run.length > 1) out.push({p:run, off}); return out; }).filter(L => { let l = 0; for (let i = 1; i < L.p.length; i++) l += Math.hypot(L.p[i][0] - L.p[i - 1][0], L.p[i][1] - L.p[i - 1][1]); return l > 12; });
const npcs = [];
const _col = new THREE.Color();
for (let i = 0; i < NPC_WALK; i++){
  const path = npcPaths[(rnd() * npcPaths.length) | 0];
  npcs.push({path, seg:(rnd() * (path.p.length - 1)) | 0, t:rnd(), dir:rnd() < .5 ? 1 : -1, side:rnd() < .5 ? 1 : -1, sp:1 + rnd() * .7,
    x:0, z:0, y:0, h:0, ox:0, oz:0, dodge:0, dvx:0, dvz:0, state:'walk', tilt:0, tdx:0, tdz:0, ph:rnd() * 6});
}
/* small groups chatting on the plazas (their own random stream, so the shared sequence is unchanged) */
const npcGroups = [];
(function(){
  const rr = mkRng(2468), spots = [[94, 127], [146, 127], [44, -139], [70, -140], [366, -128], [420, 7], [150, 190], [200, 125]].map(p => campusNew(p[0], p[1])); spots[4] = [324.6, -207];   /* by the footpath outside D4: the old spot is under D3's north wing now */
  const sizes = [3, 2, 2, 2, 3, 2, 0, 2];   /* members per group, 16 in all */
  spots.forEach(([gx, gz], k) => {
    const n = sizes[k], g = {x:gx, z:gz, r:.5 + n * .14, talk:0, next:1 + rr() * 3};
    if (!n) return; npcGroups.push(g);
    for (let j = 0; j < n && npcs.length < NPC_N; j++) npcs.push({grp:g, slot:j, ga:j / n * Math.PI * 2 + rr() * .5, x:gx, z:gz, y:0, h:0, ox:0, oz:0, dodge:0, dvx:0, dvz:0, state:'walk', tilt:0, tdx:0, tdz:0, ph:rr() * 6, sp:0});
  });
})();
/* looks: shirt and skin as before for the walkers; every third student wears a skirt (bare legs) and long hair.
   Torso and head are drawn for everyone; limbs, backpack, skirt and hair only for the students near the camera (XQ.cfg.npcDetail),
   packed into the first slots of their meshes each frame, so the colours are kept per student and written along with the matrices. */
const npcSkirtIdx = [], npcHairIdx = [];
npcs.forEach((n, i) => {
  const skin = SKIN[i % SKIN.length], skirt = i % 3 === 1;
  n.cShirt = new THREE.Color(SHIRTS[i % SHIRTS.length]); n.cSkin = new THREE.Color(skin); n.cLeg = new THREE.Color(skirt ? skin : PANTS[i % PANTS.length]);
  npcBodyIm.setColorAt(i, n.cShirt); npcHeadIm.setColorAt(i, n.cSkin);
  for (const s of [0, 1]){ npcSleeveIm.setColorAt(i * 2 + s, n.cShirt); npcForeIm.setColorAt(i * 2 + s, n.cSkin); npcLegIm.setColorAt(i * 2 + s, n.cLeg); }
  if (skirt){ npcSkirtIdx.push(i); n.cSkirt = new THREE.Color(SKIRTS[i % SKIRTS.length]); }
  if (skirt || i % 7 === 3){ npcHairIdx.push(i); n.cHair = new THREE.Color(HAIRS[i % HAIRS.length]); }
  n.walk = n.ph; n.umb = .05 + (i * 7 % 10) / 13;
});
const npcSkirtIm = npcIm(npcSkirtGeo, new THREE.MeshStandardMaterial({roughness:.85, side:THREE.DoubleSide}), npcSkirtIdx.length);
npcSkirtIdx.forEach((i, k) => npcSkirtIm.setColorAt(k, npcs[i].cSkirt));
const npcHairIm = npcIm(npcHairGeo, new THREE.MeshStandardMaterial({roughness:.75}), npcHairIdx.length);
npcHairIdx.forEach((i, k) => npcHairIm.setColorAt(k, npcs[i].cHair));
const npcUmbIm = npcIm(npcUmbGeo, new THREE.MeshStandardMaterial({roughness:.7, vertexColors:true, side:THREE.DoubleSide}), NPC_N);
npcs.forEach((n, i) => npcUmbIm.setColorAt(i, _col.set(UMBS[i % UMBS.length]))); npcUmbIm.count = 0;
function npcStep(n, dt){
  const p = n.path.p; let a = p[n.seg], b = p[n.seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  n.t += n.dir * n.sp * (1 + wx.rain * .35) * dt / L;
  if (n.t > 1){ if (n.seg < p.length - 2){ n.seg++; n.t = 0; } else { n.t = 1; n.dir = -1; } }
  else if (n.t < 0){ if (n.seg > 0){ n.seg--; n.t = 1; } else { n.t = 0; n.dir = 1; } }
  a = p[n.seg]; b = p[n.seg + 1]; L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, off = n.path.off * n.side;
  n.x = a[0] + (b[0] - a[0]) * n.t - dz * off + n.ox; n.z = a[1] + (b[1] - a[1]) * n.t + dx * off + n.oz;
  n.h = Math.atan2(dx * n.dir, dz * n.dir);
}
const _nb = new THREE.Matrix4(), _nl = new THREE.Matrix4(), _nr = new THREE.Matrix4(), _nt = new THREE.Matrix4();
/* limb matrix = body · T(joint) · Rz(splay) · Rx(swing) */
function npcLimb(px, py, splay, swing){
  _nl.multiplyMatrices(_nb, _nt.makeTranslation(px, py, 0));
  if (splay) _nl.multiply(_nr.makeRotationZ(splay));
  return _nl.multiply(_nr.makeRotationX(swing));
}
function updateNPCs(dt, T){
  updateProps(dt, T); updateWeather(dt, T);
  const car = driving, csp = car ? Math.hypot(car.vx, car.vz) : 0, rain = wx.rain;
  for (const g of npcGroups){ g.next -= dt; if (g.next <= 0){ g.talk = (g.talk + 1) % 4; g.next = 1.5 + ((g.x * 13 + T * 7) % 3); } }
  let sk = 0, hk = 0, uk = 0, dk = 0;
  const cam = camera.position, dd = lodOverview ? 0 : XQ.cfg.npcDetail * XQ.cfg.npcDetail;
  for (let i = 0; i < NPC_N; i++){
    const n = npcs[i]; let y = 0, tiltX = 0, sc = 1, swing = 0, gest = 0, sway = 0;
    if (n.state === 'walk'){
      if (n.grp){
        const g = n.grp; n.x = g.x + Math.cos(n.ga) * g.r + n.ox; n.z = g.z + Math.sin(n.ga) * g.r + n.oz; n.h = Math.atan2(g.x - n.x, g.z - n.z);
        sway = Math.sin(T * 1.3 + n.ph) * .07;
        if (n.slot === g.talk){ gest = .5 + .5 * Math.sin(T * 5 + n.ph); y = Math.abs(Math.sin(T * 3 + n.ph)) * .015; }
      } else npcStep(n, dt);
      if (n.dodge > 0){
        n.dodge -= dt; n.ox += n.dvx * dt; n.oz += n.dvz * dt; y = Math.sin(Math.PI * Math.max(0, n.dodge) / .45) * .9;
      } else {
        n.ox *= Math.exp(-dt * .35); n.oz *= Math.exp(-dt * .35);
        if (!n.grp && !REDUCED){ n.walk += dt * n.sp * (1 + rain * .35) * 4.6; swing = Math.sin(n.walk) * .5; y = Math.abs(Math.cos(n.walk)) * .045; }
      }
      if (car && csp > 4 && n.dodge <= 0){
        const rx = n.x - car.x, rz = n.z - car.z, ux = car.vx / csp, uz = car.vz / csp, along = rx * ux + rz * uz, lat = rx * uz - rz * ux;
        if (along > 0 && along < 10 + csp * .25 && Math.abs(lat) < car.T.W / 2 + 1.6){
          const sgn = lat >= 0 ? 1 : -1; n.dodge = .45; n.dvx = uz * sgn * 9; n.dvz = -ux * sgn * 9;
          spawnPart('excl', n.x, groundAt(n.x, n.z) + 2.6, n.z, .8, {vy:1.5, life:.8, op:1, color:'#e74c3c'}); heat += .15; addStunt('擦身而过', 60);
        }
      }
    } else if (n.state === 'fall'){ y = n.y; tiltX = n.tilt; sc = Math.max(.01, 1 - n.tilt * .3); }
    else { sc = 0; }
    _cp.set(n.x, y + (bridgeY(n.x, n.z) || azY(n.x, n.z)), n.z); _cq.setFromAxisAngle(UP, n.h + sway);   /* students crossing the lake bridge walk on its deck, and up the A zone's stairs (js/09-azone.js) */
    if (tiltX){ _cq2.setFromAxisAngle(_ax.set(n.tdz, 0, -n.tdx).normalize(), tiltX); _cq.premultiply(_cq2); }
    _cs.setScalar(sc); _nb.compose(_cp, _cq, _cs);
    npcBodyIm.setMatrixAt(i, _nb); npcHeadIm.setMatrixAt(i, _nb);
    const umb = sc > 0 && n.state === 'walk' && rain > n.umb;
    if (sc > 0 && (n.x - cam.x) * (n.x - cam.x) + (n.z - cam.z) * (n.z - cam.z) < dd){
      npcGearIm.setMatrixAt(dk, _nb);
      for (const s of [-1, 1]){
        const j = dk * 2 + (s > 0 ? 1 : 0);
        npcLegIm.setMatrixAt(j, npcLimb(s * .09, .92, 0, swing * s)); npcLegIm.setColorAt(j, n.cLeg);
        /* the right arm holds the umbrella up, a talker gestures with the left, otherwise arms swing against the legs */
        const arm = s > 0 && umb ? -1.2 : s < 0 && gest ? -.5 - gest * .9 : -swing * s * .8;
        const m = npcLimb(s * .215, 1.39, s * (s > 0 && umb ? .03 : .1), arm);
        npcSleeveIm.setMatrixAt(j, m); npcSleeveIm.setColorAt(j, n.cShirt); npcForeIm.setMatrixAt(j, m); npcForeIm.setColorAt(j, n.cSkin);
      }
      if (n.cSkirt){ npcSkirtIm.setMatrixAt(sk, _nb); npcSkirtIm.setColorAt(sk++, n.cSkirt); }
      if (n.cHair){ npcHairIm.setMatrixAt(hk, _nb); npcHairIm.setColorAt(hk++, n.cHair); }
      dk++;
    }
    if (umb){ npcUmbIm.setMatrixAt(uk, _nb); npcUmbIm.setColorAt(uk++, _col.set(UMBS[i % UMBS.length])); }
  }
  /* only open umbrellas, and the limbs and gear of nearby students, are drawn */
  npcUmbIm.count = uk; npcGearIm.count = dk; npcLegIm.count = npcSleeveIm.count = npcForeIm.count = dk * 2; npcSkirtIm.count = sk; npcHairIm.count = hk;
  for (const im of [npcBodyIm, npcHeadIm, npcGearIm, npcLegIm, npcSleeveIm, npcForeIm, npcSkirtIm, npcHairIm, npcUmbIm]){ im.instanceMatrix.needsUpdate = true; if (im.instanceColor && im !== npcBodyIm && im !== npcHeadIm) im.instanceColor.needsUpdate = true; }
}
