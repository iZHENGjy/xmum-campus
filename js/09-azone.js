/* XMUM 校园漫游 · A 区台地：A1–A5 坐在一块高 6.5 m 的台地上（底下是地下停车场）。
   前面照学校 360° 航拍全景还原：每栋楼前一片浅色花岗岩缓坡广场，落到一条弧形的浅色长廊（两边是圆头棕榈），过一条草带，再顺着弧形看台走下大草坪；后面：缓坡一直落到环湖路，A5 后面切进坡里的是停车场入口；西头是挡土墙，东头是草坡加一段台阶。
   这个文件在 js/10-world.js 之前加载，只放形状和高度（azY），路、长廊和湖边的线也在这里定，10-world 直接用。
   画台地、台阶、挡土墙、楼底座、连廊、亭子，把楼抬上去，都在 azBuild() 里，由 js/42-gate.js 在树和小物件摆完以后调用。 */
'use strict';
const PX = (x, z) => [x / SC + CX, z / SC + CY];   /* metres -> map pixels (the inverse of P) */
/* the campus axis, in map pixels: through the middle of A3 (and its grand stair), the Tan Kah Kee statue, the main gate and the name stone (GX in js/10-world.js).
   AXIS_WAS_PX: where it used to run, 15 m east of A3's middle; a few stand-ins stay there while the trees are scattered, so they land where they did. */
const AXIS_PX = 1155, AXIS_WAS_PX = 1180;
const STATUE_Z = 209;   /* the statue stands at the south end of the lawn, just inside the gate (as on the real campus) */
const AZ = (() => {
  const H = 6.5, SD = 17, FB = 28;
  /* the front, seen from the south: the bank drops from the top (H) to the promenade's level (H1); the promenade follows a parabola (radius about 400 m, open to the
     lawn) with its lowest point on the axis; past a strip of lawn the stands step down from H1 to the big lawn. d = distance south of the promenade's centre line,
     u = x of the nearest point on it. West of FU0 and east of FU1 the promenade ramps down to ground level (0 at FZ0 / FZ1). */
  const H1 = 2.6, AX = 105, PZ0 = 153.5, PK = .00125, PW = 6, ST0 = 12, ST1 = 22, FU0 = -40, FZ0 = -62, FU1 = 260, FZ1 = 300;
  const arcZ = u => PZ0 + PK * (u - AX) * (u - AX);
  const arcUV = (x, z) => { let u = x; for (let k = 0; k < 3; k++){ const s = 2 * PK * (u - AX), f = (x - u) + (z - arcZ(u)) * s; u += f / (1 + s * s - (z - arcZ(u)) * 2 * PK); } const s = 2 * PK * (u - AX), l = Math.sqrt(1 + s * s); return [u, ((x - u) * -s + (z - arcZ(u))) / l]; };
  const arcP = (u, d) => { const s = 2 * PK * (u - AX), l = Math.sqrt(1 + s * s); return [u - s / l * d, arcZ(u) + d / l]; };
  const level = u => H1 * Math.max(0, Math.min(1, u < AX ? (u - FZ0) / (FU0 - FZ0) : (FZ1 - u) / (FZ1 - FU1)));   /* height of the promenade at u */
  /* TL: top edge of the front bank, west -> east, a few metres in front of each block's porch (one straight piece per block, so its stair is straight).
     BL: where the back slope starts; it runs through the blocks (their podiums show at the back), far enough from the lake ring road for a slope of about 1 in 4. */
  const TL = [[-65, 163.5], [-9.1, 145.4], [-3.3, 137.2], [56.1, 128.8], [60, 130], [150, 130], [153.9, 128.4], [215.5, 141.9], [219, 143], [285, 167.8], [324, 167.8]];
  /* where that edge ran while the trees were scattered (A4 and A5 stood too far back and faced straight south): only the old promenade is still taken from it */
  const TLW = [[-65, 163.5], [-9.1, 145.4], [-3.3, 137.2], [56.1, 128.8], [60, 130], [150, 130], [153, 121], [225, 121], [232.3, 121.3], [298.2, 124.8], [324, 126.2]];
  const BL = [[-83, 107.5], [-27, 90], [-10, 86], [47, 74], [63, 44.5], [112, 44.5], [147, 57], [156, 66], [222, 66], [232, 62], [302, 72], [324, 72]];
  /* the top: TL, the east wall, BL backwards, the west wall (along A1's west face, beside the auditorium) */
  const R = TL.concat(BL.slice().reverse());
  /* the east side is a grass slope like the front bank (same run, SD), with a flight of steps in the middle (it used to be a sheer wall with the garage
     cut into it). E: its top edge, north to south. The garage is now a sunken drive cut into the back slope behind A5, opening onto the lake ring road */
  const E = [[324, 72], [324, 167.8]];
  const NOTCH = {x0:259, x1:271, z0:40, z1:54};   /* the garage cut: mouth at z0 (north, the ring road), the portal at z1 */
  const BOX = {x0:-100, x1:324 + FB + 2, z0:14, z1:216};   /* east: room for the back slope as it rounds the north-east corner (FB > SD) */
  const near = (x, z, L) => {
    let best = 1e9, bi = 0, bt = 0;
    for (let i = 0; i < L.length - 1; i++){
      const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], tr = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), t = tr < 0 ? 0 : tr > 1 ? 1 : tr;
      const d = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
      if (d < best){ best = d; bi = i; bt = tr; }
    }
    /* east: past the east end, where the line now rounds the corner instead of stopping at a wall */
    return {d:best, past:(bi === 0 && bt < 0) || (bi === L.length - 2 && bt > 1), east:bi === L.length - 2 && bt > 1};
  };
  /* back slope: straight in the middle, eased over its first and last quarter (steepest about 1 in 3.2) */
  const fall = t => t <= 0 ? 1 : t >= 1 ? 0 : t < .25 ? 1 - t * t / .375 : t > .75 ? (1 - t) * (1 - t) / .375 : 1 - (t - .125) / .75;
  const inNotch = (x, z) => x > NOTCH.x0 && x < NOTCH.x1 && z > NOTCH.z0 && z < NOTCH.z1;
  /* distance outside the east edge (0 on it); far away when the point is west of it */
  const eastD = (x, z) => { const dz = z < E[0][1] ? E[0][1] - z : z > E[1][1] ? z - E[1][1] : 0; return dz ? Math.hypot(x - E[0][0], dz) : x >= E[0][0] ? x - E[0][0] : 1e9; };
  function raw(x, z){
    if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return 0;
    if (inNotch(x, z)) return 0;
    if (inPoly(x, z, R)) return H;
    let y = 0;
    const f = near(x, z, TL);
    if (z > 120){
      const [u, d] = arcUV(x, z), lv = level(u);
      if (lv > 0 && d < ST1){
        const k = lv / H1, a = PW + (ST0 - PW) * k;   /* where the promenade ramps down, the slope below it moves in with it */
        y = d <= -14 ? lv : d < a ? lv : lv * Math.max(0, 1 - (d - a) / (ST1 - ST0));
        if (f.past) y *= Math.max(0, Math.min(1, 1 + (d + PW + 1) / 7));   /* beside the podium's west wall: down again north of the promenade */
      }
      if (!f.past && f.d < SD) y = Math.max(y, lv + (H - lv) * (1 - f.d / SD));
    }
    const b = near(x, z, BL); if ((!b.past || b.east) && b.d < FB) y = Math.max(y, H * fall(b.d / FB));
    const e = eastD(x, z); if (e < SD) y = Math.max(y, H * (1 - e / SD));
    return y;
  }
  /* which part of the ground a point is on: 'top', 'bank' (the front and east slopes, where the stairs are), 'back', or '' */
  function part(x, z){
    if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1 || inNotch(x, z)) return '';
    if (inPoly(x, z, R)) return 'top';
    const f = near(x, z, TL); if (!f.past && f.d < SD) return 'bank';
    if (z > 120){ const [u, d] = arcUV(x, z); if (level(u) > 0 && d > -PW - 14 && d < ST1 + 1) return 'front'; }   /* promenade, lawn strip, stands */
    if (eastD(x, z) < SD) return 'bank';
    const b = near(x, z, BL); if ((!b.past || b.east) && b.d < FB) return 'back';
    return '';
  }
  /* outward normal of a polyline segment: TL faces south (+z), BL north */
  const segN = (L, i, south) => { const a = L[i], b = L[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l; return south ? [-tz, tx, tx, tz] : [tz, -tx, tx, tz]; };
  /* the promenade along the foot of the bank: TL pushed out by the bank and half the road, joined to the old ends */
  /* sampled every 4 m, smoothed round the steps between blocks, and pushed back out wherever smoothing took it onto the bank (its edge never climbs the slope) */
  const D = SD + 6.3, promWas = (() => { const TL = TLW, prom = [];
  for (let i = 0; i < TL.length - 1; i++){
    const a = TL[i], b = TL[i + 1], n = segN(TL, i, true), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s < l - .5 || (i === TL.length - 2 && s <= l); s += Math.min(4, Math.max(.5, l))){ const t = Math.min(1, s / l); prom.push([a[0] + (b[0] - a[0]) * t + n[0] * D, a[1] + (b[1] - a[1]) * t + n[1] * D]); if (t >= 1) break; }
  }
  const push = () => { for (const p of prom){
    let best = 1e9, qx = 0, qz = 0;
    for (let i = 0; i < TL.length - 1; i++){ const a = TL[i], b = TL[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))), x = a[0] + t * dx, z = a[1] + t * dz, d = Math.hypot(p[0] - x, p[1] - z); if (d < best){ best = d; qx = x; qz = z; } }
    if (best < D){ p[0] = qx + (p[0] - qx) / best * D; p[1] = qz + (p[1] - qz) / best * D; }
  } };
  for (let it = 0; it < 4; it++){ for (let i = 1; i < prom.length - 1; i++) prom[i] = [(prom[i - 1][0] + prom[i][0] * 2 + prom[i + 1][0]) / 4, (prom[i - 1][1] + prom[i][1] * 2 + prom[i + 1][1]) / 4]; push(); }
  for (let i = prom.length - 1; i > 0; i--) if (Math.hypot(prom[i][0] - prom[i - 1][0], prom[i][1] - prom[i - 1][1]) < 2) prom.splice(i, 1);
  prom.unshift([-132, 168.6]); prom.push([360, 153.6]); return prom; })();
  /* the promenade as it is: the arc, joined to the old ends in front of the auditorium and at the east road */
  const prom = [[-132, 168.6], [-96, 181], [-76, 186], [-60, 186.4]];
  for (let u = -44; u <= 262; u += 6) prom.push([u, arcZ(u)]);
  prom.push([276, 189.4], [296, 193.6], [324, 196], [360, 197]);
  const lineZ = (prom, x) => { for (let i = 0; i < prom.length - 1; i++){ const a = prom[i], b = prom[i + 1]; if (x >= a[0] && x <= b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0] || 1); } return prom[prom.length - 1][1]; }, promZ = x => lineZ(prom, x), promWasZ = x => lineZ(promWas, x);
  /* the wall at the west end, as a polyline with the side the ground is on (bank cut, A1's west face, back cut). The east end is a slope now */
  const nT0 = segN(TL, 0, true), nB0 = segN(BL, 0, false);
  const WALLS = [
    {pts:[[TL[0][0] + nT0[0] * SD, TL[0][1] + nT0[1] * SD], TL[0], BL[0], [BL[0][0] + nB0[0] * FB, BL[0][1] + nB0[1] * FB]], inside:1}
  ];
  /* one flight of steps per block, centred on its porch; A3's is the grand one */
  const FLIGHTS = [[0, .5, 20], [2, .5, 20], [4, .5, 46], [6, .5, 20], [8, .452, 20]].map(([i, t, W]) => {
    const a = TL[i], b = TL[i + 1], n = segN(TL, i, true);
    return {x:a[0] + (b[0] - a[0]) * t, z:a[1] + (b[1] - a[1]) * t, nx:n[0], nz:n[1], tx:n[2], tz:n[3], W, grand:W > 30, foot:H1, n:13};
  });
  /* A3's grand stair: centred on the block, not on the middle of its piece of TL */
  FLIGHTS[2].x = 105;
  /* and one down the east slope, where the garage used to be (facing east: normal +x, along the edge toward -z) */
  FLIGHTS.push({x:E[0][0], z:100, nx:1, nz:0, tx:0, tz:-1, W:12, grand:false, foot:0, n:26});
  /* the lake ring road (环湖路), clockwise from the east road: along the south shore behind the A row, past the bridge head, round the west end of the
     north lake outside 音乐岛, up to the road along the north shore (which, with the east road, closes the ring) */
  const RING = [[360, 38], [340, 40], [300, 40], [262, 34], [240, 30], [205, 35], [186, 34], [160, 26], [132, 17], [110, 4], [100, -18], [96, -34], [86, -46], [60, -50], [35, -52], [10, -58], [-8, -72], [-14, -92], [-14, -110]];
  /* red-brick paths up between A3 and its neighbours: from the promenade over the bank, past the blocks, down the back slope */
  const PATHS = [[[48.5, 151], [49.5, 134], [57.4, 120], [57.4, 60], [54, 26]], [[153.4, 151], [153.4, 60], [150, 27]]];
  const CORR = {x:105, z0:44.6, z1:10.5, w:5.2};   /* the one covered walk: from the back of A3 down the slope to the ring road, toward the bridge */
  return {H, SD, FB, TL, BL, R, E, NOTCH, BOX, raw, part, near, prom, promZ, WALLS, FLIGHTS, RING, CORR, H1, PW, ST0, ST1, FU0, FU1, promWas, promWasZ, arcZ, arcUV, arcP, level, flat:false, built:false, PATHS, lifted:[], roads:[], meshes:[], cols:[], cheeks:[]};
})();
/* ground height of the A zone at (x, z); 0 elsewhere, and 0 everywhere in black-hole mode (the campus is flat there) */
function azY(x, z){ return AZ.flat ? 0 : AZ.raw(x, z); }
/* map-pixel lines the world uses (js/10-world.js): the promenade, the ring road, the old back road rerouted to it, the side road beside A5, the covered walk's floor */
const AZ_PX = {
  prom:AZ.prom.map(([x, z]) => PX(x, z)),
  promWas:AZ.promWas.map(([x, z]) => PX(x, z)),   /* where it ran while the scenery was scattered */
  ring:AZ.RING.map(([x, z]) => PX(x, z)),
  back:[[700, 620], [860, 560], [1000, 520], [1072, 477], [1147, 454], [1163, 450.7]],
  diag:[[580, 370], [640, 440], [760, 470], [900, 460], [1000, 470], [1072, 477]],
  sideWas:[[307, 119], [307, 74], [303, 52], [300, 40]].map(([x, z]) => PX(x, z)),
  side:[[309, 146], [307, 74], [303, 52], [300, 40]].map(([x, z]) => PX(x, z)),
  garage:[[(AZ.NOTCH.x0 + AZ.NOTCH.x1) / 2, 34.5], [(AZ.NOTCH.x0 + AZ.NOTCH.x1) / 2, AZ.NOTCH.z0 + 1]].map(([x, z]) => PX(x, z)),   /* from the ring road into the cut */
  corr:[[AZ.CORR.x, AZ.CORR.z0 - .4], [AZ.CORR.x, 4]].map(([x, z]) => PX(x, z)),
  bridge:PX(96.5, -38),   /* where the path to the bridge leaves the ring road */
  axisEnd:PX(GX_AZ(), AZ.promZ(GX_AZ()) + 2.5)   /* the axis road stops at the promenade (its round end stays off the bank) */
};
const AZ_AX = GX_AZ();
function GX_AZ(){ return (AXIS_PX - CX) * SC; }   /* the gate axis (GX in js/10-world.js, which is defined later) */

/* things standing where the ground is now a stair, a bank or a wall (trees, lamps, benches): cleared with the gate's set on the first frame (js/42-gate.js) */
function azClears(kind, x, z){
  const p = AZ.part(x, z);
  if (p === 'bank' || p === 'front') return true;
  if (kind === 'tree' && z > 160 && z < (Math.abs(x - GX) < 14 ? 197 : 206) && x > -30 && x < 250) return true;   /* the big lawn is open on both sides of the twin paths */
  if (p === 'top' && kind !== 'bench' && (AZ.near(x, z, AZ.TL).d < 14 || AZ.near(x, z, AZ.E).d < 6)) return true;   /* keep the heads of the stairs clear */
  for (const w of AZ.WALLS) for (let i = 0; i < w.pts.length - 1; i++) if (segDist(x, z, w.pts[i], w.pts[i + 1]) < 3.2) return true;
  const N = AZ.NOTCH; if (x > N.x0 - 3 && x < N.x1 + 3 && z > 32 && z < N.z1 + 3) return true;   /* the garage cut and its drive from the ring road */
  const C = AZ.CORR; if (Math.abs(x - C.x) < C.w / 2 + 1.5 && z < C.z0 + 1 && z > C.z1 - 1) return true;
  for (const p2 of AZ_PAVS) if (Math.hypot(x - p2[0], z - p2[1]) < 6) return true;
  return false;
}
/* the two lakeside pavilions: near A5, and where the path from the bridge meets the north road near LY5 */
const AZ_PAVS = [[316, 29, '湖边亭', '芙蓉湖南岸、A5 后面的小亭子，六根红柱子，坐在里面能看到整片湖和芙蓉桥。'],
  [224, -96, '桥头亭', '芙蓉桥北头、靠 LY5 那个路口的小亭子。从宿舍去教学楼的人常在这里等同学。']];

/* ---------- building it (called once from js/42-gate.js, after lateColsSwap, when every block, tree and prop is in place) ---------- */
function azBuild(){
  if (AZ.built) return; AZ.built = true;
  const {H, SD, FB, TL, R, NOTCH, FLIGHTS, WALLS} = AZ;
  /* ---- the ground: one vertex-coloured mesh on a 2 m grid (grass; everything paved is laid over it), with a hole over the garage bay ---- */
  /* the blocks standing on the top hide the ground under them: those cells are left out (a box per block, shrunk a little) */
  /* the stands: u ranges of the four blocks of seats, and the stairs between them (one in line with each block's plaza, the wide one on the axis) */
  const ST = {u0:-39, u1:258, n:8, ax:9, st:[-29, 29.7, 179.7, 240.6], sw:1.7};
  const onStands = (x, z) => { if (z < 140) return false; const [u, d] = AZ.arcUV(x, z); return u > ST.u0 - .5 && u < ST.u1 + .5 && d > AZ.ST0 - 1 && d < AZ.ST1 + 1; };
  const inStands = (x, z) => { if (z < 140) return false; const [u, d] = AZ.arcUV(x, z); return u > ST.u0 && u < ST.u1 && d > AZ.ST0 + .2 && d < AZ.ST1 - .2; };   /* well under the tiers there: it must not show between them */
  const onProm = (x, z) => { if (z < 140) return false; const [u, d] = AZ.arcUV(x, z); return u > AZ.FU0 && u < AZ.FU1 && Math.abs(d) < AZ.PW - .3; };
  const under = [];
  for (const st of structures) if (st.groups.some(g => AZ.raw(g.position.x, g.position.z) >= H - .01)) for (const c of st.cols) if (!c.t && !c.dead && c.hx > 6) under.push(c);
  const hidden = (x, z) => under.some(c => { const dx = x - c.cx, dz = z - c.cz; return Math.abs(dx * c.c - dz * c.s) < c.hx - 1.2 && Math.abs(dx * c.s + dz * c.c) < c.hz - 1.2; });
  /* the top is lawn, except round the blocks and in front of them, where the granite runs from the porch to the head of the stairs */
  const AB = structures.filter(st => /^A[1-5]/.test(st.info && st.info.name || '')).map(st => { const g = st.groups[0]; return {x:g.position.x, z:g.position.z, c:Math.cos(g.rotation.y), s:Math.sin(g.rotation.y), hw:st.info.wd > 60 ? 42 : 28, hd:st.info.wd > 60 ? 34.5 : 28, porch:st.info.wd > 60 ? 9 : 4, W:st.info.wd > 60 ? 46 : 20}; });
  { const C = XQ.tier ? 2 : 3, x0 = AZ.BOX.x0, z0 = AZ.BOX.z0, nx = Math.ceil((AZ.BOX.x1 - x0) / C) + 1, nz = Math.ceil((AZ.BOX.z1 - z0) / C) + 1;   /* 3 m cells on 流畅 */
    const Y = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++){ const x = x0 + i * C, z = z0 + j * C, k = j * nx + i; Y[k] = AZ.raw(x, z); }
    const pos = [], col = [], idx = [], map = new Int32Array(nx * nz).fill(-1), cGrass = new THREE.Color('#4c7334'), cGrass2 = new THREE.Color('#567d3a'), c = new THREE.Color();
    const N = NOTCH, hole = (x, z) => x > N.x0 && x < N.x1 && z > N.z0 && z < N.z1;   /* the garage cut */
    const v = k => {
      if (map[k] >= 0) return map[k];
      const i = k % nx, j = (k - i) / nx, x = x0 + i * C, z = z0 + j * C;
      /* under a flight of steps the slope lies a little lower: it used to touch every inner corner and showed as a strip of grass on each step */
      const stair = FLIGHTS.some(f => { const u = (x - f.x) * f.tx + (z - f.z) * f.tz, s = (x - f.x) * f.nx + (z - f.z) * f.nz; return Math.abs(u) < f.W / 2 + .45 && s > -.1 && s < SD + .1; }) || onStands(x, z);
      map[k] = pos.length / 3; pos.push(x, Y[k] + (inStands(x, z) ? -.42 : stair ? -.09 : onProm(x, z) ? -.08 : .03), z);
      c.copy(cGrass).lerp(cGrass2, vnoise(x / 9, z / 9));
      col.push(c.r, c.g, c.b); return map[k];
    };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++){
      const a = j * nx + i, b = a + 1, cc = a + nx, d = cc + 1;
      if (Y[a] < .02 && Y[b] < .02 && Y[cc] < .02 && Y[d] < .02) continue;
      const xm = x0 + (i + .5) * C, zm = z0 + (j + .5) * C;
      const hc = C / 2; if (hole(xm - hc, zm - hc) || hole(xm + hc, zm - hc) || hole(xm - hc, zm + hc) || hole(xm + hc, zm + hc)) continue;
      if (hidden(xm - C / 2, zm - C / 2) && hidden(xm + C / 2, zm - C / 2) && hidden(xm - C / 2, zm + C / 2) && hidden(xm + C / 2, zm + C / 2)) continue;
      /* a cell across the west wall would hang a grass ramp outside it (the wall's top covers the gap) */
      if (Math.max(Y[a], Y[b], Y[cc], Y[d]) - Math.min(Y[a], Y[b], Y[cc], Y[d]) > 1.6 && WALLS.some(w => w.pts.some((p, i) => i < w.pts.length - 1 && segDist(xm, zm, p, w.pts[i + 1]) < C))) continue;
      idx.push(v(a), v(cc), v(b), v(b), v(cc), v(d));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const gm = regWet(M('#ffffff', {vertexColors:true, roughness:.92}), .55); gfxDetail(gm, gfxTex.grass, 1 / 3.2, 1 / 47, 1); gfxDefine(gm, 'XQ_DETAIL', XQ.cfg.detail);   /* the same blades and patches as the lawns round it (js/18-gfx.js) */
    const m = new THREE.Mesh(g, gm); m.receiveShadow = true; scene.add(m); AZ.meshes.push(m);
  }
  /* q: a quad turned to face `dir` (whatever order its corners come in) */
  const P2 = [], lamps = [], q = (a, b, c, e, col, dir) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const d = (uy * vz - uz * vy) * dir[0] + (uz * vx - ux * vz) * dir[1] + (ux * vy - uy * vx) * dir[2];
    P2.push(d >= 0 ? quadGeo(a, b, c, e, col) : quadGeo(e, c, b, a, col));
  }, UPV = [0, 1, 0], DNV = [0, -1, 0];
  /* ---- the flights: light treads, slightly darker risers, low granite kerbs; A3's has lantern piers at its foot ---- */
  for (const f of FLIGHTS){
    const n = f.n, F = f.foot, RH = H - F, run = SD / n, rise = RH / n, W2 = f.W / 2, plaza = F > 0;
    const at = (u, s, y) => [f.x + f.tx * u + f.nx * s, y, f.z + f.tz * u + f.nz * s];
    /* the plazas in front of the blocks: pale granite with dark lines running down them every few metres, as in the aerial photographs */
    const bands = [], LN = .16;
    if (plaza){ const m = Math.round(f.W / 2.9), w = f.W / m; for (let k = 0; k < m; k++){ const u0 = -W2 + k * w; bands.push([u0, u0 + w - (k < m - 1 ? LN : 0), 0]); if (k < m - 1) bands.push([u0 + w - LN, u0 + w, 1]); } } else bands.push([-W2, W2, 0]);
    for (let k = 0; k < n; k++){
      const s0 = SD - (k + 1) * run, s1 = SD - k * run, y0 = F + k * rise, y1 = F + (k + 1) * rise;
      for (const [u0, u1, dark] of bands){
        const tread = dark ? '#8f8b84' : k % 2 ? '#d2cec5' : '#cecac0', riser = dark ? '#8a867f' : plaza ? '#e6e2d8' : '#b9b4aa';
        q(at(u0, s0, y1), at(u1, s0, y1), at(u1, s1, y1), at(u0, s1, y1), tread, UPV);
        q(at(u0, s1, y1), at(u1, s1, y1), at(u1, s1, y0), at(u0, s1, y0), riser, [f.nx, 0, f.nz]);
      }
    }
    /* the same lines run on across the top to the porch */
    if (plaza) for (const [u0, u1, dark] of bands) if (dark) q(at(u0, -(f.grand ? 12 : 9.5), H + .07), at(u1, -(f.grand ? 12 : 9.5), H + .07), at(u1, 0, H + .07), at(u0, 0, H + .07), '#7d7a74', UPV);
    /* and the last strip of slabs before the edge (the ones laid from the block stop at the last whole slab) */
    if (plaza) q(at(-W2, -2.6, H + .064), at(W2, -2.6, H + .064), at(W2, 0, H + .064), at(-W2, 0, H + .064), '#c9c5bb', UPV);
    const CH = plaza ? .3 : .55;   /* cheek walls: a low kerb beside the plazas */
    for (const sg of [-1, 1]){
      const u = sg * (W2 + .45), wa = u - .45, wb = u + .45, top = s => Math.min(H, F + RH * (1 - s / SD)) + CH;
      { const s0 = -.6, s1 = SD + .3, t0 = top(s0), t1 = top(s1), yb = F - .2;
        const A0 = at(wa, s0, t0), B0 = at(wb, s0, t0), A1 = at(wa, s1, t1), B1 = at(wb, s1, t1);
        q(A0, B0, B1, A1, '#bdb7ab', UPV);
        for (const [ua, sd] of [[wa, -1], [wb, 1]]) q(at(ua, s0, yb), at(ua, s1, yb), at(ua, s1, t1), at(ua, s0, t0), '#9f998d', [f.tx * sd, 0, f.tz * sd]);
        q(at(wa, s1, yb), at(wb, s1, yb), B1, A1, '#9f998d', [f.nx, 0, f.nz]);
      }
      /* the cheek walls stand only a little above the steps and the bank either side, so you walk or drive over them (people kept running into them).
         Their box stays while the rest of the props are placed (a row of them skips it), then js/42-gate.js drops it on the first frame */
      const mid = at(u, SD / 2 - .15, 0); AZ.cheeks.push(addBox(mid[0], mid[2], .5, SD / 2 + .45, Math.atan2(-f.tz, f.tx)));
      if (f.grand){
        /* lantern pier: a moulded granite pier, an iron lantern with corner posts under a pyramid hood */
        const pp = at(u, SD + 1.1, 0), X = pp[0], Z = pp[2], L0 = P2.length;
        P2.push(geoTint(new THREE.BoxGeometry(1.9, .3, 1.9).translate(X, .15, Z), '#a39b8e'), geoTint(new THREE.BoxGeometry(1.45, 1.3, 1.45).translate(X, .95, Z), '#b9b1a2'),
          geoTint(new THREE.BoxGeometry(1.55, .1, 1.55).translate(X, 1.4, Z), '#a39b8e'), geoTint(new THREE.BoxGeometry(1.8, .2, 1.8).translate(X, 1.55, Z), '#d3ccbe'),
          geoTint(new THREE.BoxGeometry(.8, .12, .8).translate(X, 1.71, Z), '#2a2c30'), geoTint(new THREE.ConeGeometry(.64, .42, 4).rotateY(Math.PI / 4).translate(X, 2.73, Z).toNonIndexed(), '#2a2c30'),
          geoTint(new THREE.SphereGeometry(.08, 8, 6).translate(X, 2.98, Z).toNonIndexed(), '#c9982e'));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) P2.push(geoTint(new THREE.BoxGeometry(.07, .78, .07).translate(X + sx * .3, 2.15, Z + sz * .3), '#2a2c30'));
        for (let k = L0; k < P2.length; k++) P2[k].translate(0, F, 0);
        lamps.push(new THREE.BoxGeometry(.54, .7, .54).translate(X, 2.13 + F, Z));
        gatePools.push([pp[0], .1 + F, pp[2] + 1.5, 6]); AZ.cols.push(addBox(pp[0], pp[2], .9, .9, 0));
      }
    }
  }
  /* ---- the front below the plazas (after the official aerial panorama): a red-brick path along the south edge of the promenade, a strip of lawn crossed by pale
     walks, and the curved granite stands (eight long tiers) stepping down to the big lawn, with a stair in line with every block and a wide one on the axis ---- */
  { const {arcP, arcZ, ST0, ST1, PW, H1} = AZ, N = ST.n, run = (ST1 - ST0) / N, rise = H1 / N, G1 = '#d3d0c8', G2 = '#c7c4bb', RS = '#87847d';
    const pt = (u, d, y) => { const p = arcP(u, d); return [p[0], y, p[1]]; }, S = u => { const a = arcP(u, 0), b = arcP(u, 1); return [b[0] - a[0], 0, b[1] - a[1]]; };
    /* a band between two distances from the promenade, laid at one height */
    const band = (u0, u1, d0, d1, y, col, step) => { const m = Math.max(1, Math.ceil((u1 - u0) / (step || 4))); for (let k = 0; k < m; k++){ const a = u0 + (u1 - u0) * k / m, b = u0 + (u1 - u0) * (k + 1) / m; q(pt(a, d0, y), pt(b, d0, y), pt(b, d1, y), pt(a, d1, y), typeof col === 'function' ? col(k) : col, UPV); } };
    const cuts = ST.st.map(u => [u - ST.sw, u + ST.sw]).concat([[AZ_AX - ST.ax, AZ_AX + ST.ax]]).sort((a, b) => a[0] - b[0]);
    const runs = []; let u = ST.u0; for (const [a, b] of cuts){ runs.push([u, a]); u = b; } runs.push([u, ST.u1]);
    for (const [a, b] of runs){
      band(a, b, PW + .25, PW + 1.75, H1 + .07, k => k % 2 ? '#a9604a' : '#b0664f');                       /* red brick */
      const m = Math.max(1, Math.round((b - a) / 3.6));
      for (let k = 0; k < m; k++){ const ua = a + (b - a) * k / m, ub = a + (b - a) * (k + 1) / m;
        for (let t = 0; t < N; t++){ const y = H1 - (t + .5) * rise, d0 = ST0 + t * run, d1 = d0 + run, c = (k + t) % 2 ? G1 : G2;
          q(pt(ua, d0, y), pt(ub, d0, y), pt(ub, d1, y), pt(ua, d1, y), c, UPV);
          q(pt(ua, d0, y + (t ? rise : rise / 2)), pt(ub, d0, y + (t ? rise : rise / 2)), pt(ub, d0, y), pt(ua, d0, y), RS, S(ua)); }
        q(pt(ua, ST1, rise / 2), pt(ub, ST1, rise / 2), pt(ub, ST1, 0), pt(ua, ST1, 0), RS, S(ua));
        band(ua, ub, ST0 - .5, ST0, H1 + .06, '#b9b5ab', 9); band(ua, ub, ST1, ST1 + 1.1, .06, '#b9b5ab', 9);
      }
      /* an end wall where the tiers stop at a stair or at the end of the stands */
      for (const [ue, o] of [[a, 1], [b, -1]]){ const T0 = H1 + .32, T1 = .5, ui = ue + o * .55, dir = o > 0 ? -1 : 1, X = arcP(ue + 1, 15), X0 = arcP(ue, 15), out = [(X[0] - X0[0]) * dir, 0, (X[1] - X0[1]) * dir];
        q(pt(ue, ST0 - .4, T0), pt(ui, ST0 - .4, T0), pt(ui, ST1 + .4, T1), pt(ue, ST1 + .4, T1), '#a59c90', UPV);
        q(pt(ue, ST0 - .4, T0), pt(ue, ST1 + .4, T1), pt(ue, ST1 + .4, 0), pt(ue, ST0 - .4, H1 - .1), '#7c6f63', out);
        q(pt(ui, ST0 - .4, T0), pt(ui, ST1 + .4, T1), pt(ui, ST1 + .4, 0), pt(ui, ST0 - .4, H1 - .1), '#7c6f63', out.map(v => -v));
        q(pt(ue, ST1 + .4, T1), pt(ui, ST1 + .4, T1), pt(ui, ST1 + .4, 0), pt(ue, ST1 + .4, 0), '#7c6f63', S(ue)); }
    }
    /* the stairs: twice as many steps as tiers */
    for (const [a, b] of cuts){
      const wide = b - a > 8, n = N * 2, r2 = (ST1 - ST0) / n, h2 = H1 / n, cols = wide ? [[a, a + (b - a) * .3, 0], [a + (b - a) * .3, a + (b - a) * .3 + .2, 1], [a + (b - a) * .3 + .2, b - (b - a) * .3 - .2, 0], [b - (b - a) * .3 - .2, b - (b - a) * .3, 1], [b - (b - a) * .3, b, 0]] : [[a, b, 0]];
      band(a, b, PW, ST0, H1 + .075, '#cdc9bf', 3); band(a, b, ST1, ST1 + 1.1, .065, '#cdc9bf', 3);
      for (let t = 0; t < n; t++){ const y = H1 - (t + .5) * h2, d0 = ST0 + t * r2; for (const [ua, ub, dk] of cols){ q(pt(ua, d0, y), pt(ub, d0, y), pt(ub, d0 + r2, y), pt(ua, d0 + r2, y), dk ? '#77736c' : '#bdb9af', UPV); q(pt(ua, d0, y + (t ? h2 : h2 / 2)), pt(ub, d0, y + (t ? h2 : h2 / 2)), pt(ub, d0, y), pt(ua, d0, y), '#8f8b83', S(ua)); } }
    }
    /* the two narrow paths across the big lawn, from the axis stair to the gate, either side of the statue: pale slabs with dark joints */
    const flat = [];
    for (const s of [-1, 1]) for (let z = arcZ(AZ_AX) + ST1 + 1, k = 0; z < 213; z += 1.5, k++){ const x0 = AZ_AX + s * 4.4, x1 = AZ_AX + s * 7.4, z1 = Math.min(213.4, z + 1.36);
      flat.push(quadGeo([x0, .06, z1], [x1, .06, z1], [x1, .06, z], [x0, .06, z], k % 2 ? '#cfcbc1' : '#c6c2b8')); }
    { const fm = new THREE.Mesh(geoMerge(flat), regWet(flatMat('#ffffff', 7, {vertexColors:true, roughness:.88}), .4)); fm.receiveShadow = true; scene.add(fm); }
    /* red-brick paths up between A3 and its neighbours, from the promenade to the road along the lake */
    const drape = (line, w, col) => { let run = 0; for (let i = 0; i < line.length - 1; i++){ const [x0, z0] = line[i], [x1, z1] = line[i + 1], l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l, nz = (x1 - x0) / l, m = Math.ceil(l / 1.5);
      for (let k = 0; k < m; k++) for (const [o0, o1, edge] of [[-w / 2 - .25, -w / 2, 1], [-w / 2, 0, 0], [0, w / 2, 0], [w / 2, w / 2 + .25, 1]]){ const P3 = (t, o) => { const x = x0 + (x1 - x0) * t + nx * o, z = z0 + (z1 - z0) * t + nz * o; return [x, AZ.raw(x, z) + .13, z]; };
        q(P3(k / m, o0), P3(k / m, o1), P3((k + 1) / m, o1), P3((k + 1) / m, o0), edge ? '#c8c2b5' : col[(k + (o0 < 0 ? 1 : 0)) % 2], UPV); } } };
    /* granite round every block (slabs of about 2 m, only where the ground is the level top), and from the porch to the head of the stairs */
    const SL = ['#c9c5bb', '#c3bfb5', '#cdc9c0', '#bfbbb0'], slabs = (b, x0, x1, z0, z1, n) => { const nx = Math.max(1, Math.round((x1 - x0) / 2.2)), nz = Math.max(1, Math.round((z1 - z0) / 2.2)), W = (lx, lz) => [b.x + lx * b.c + lz * b.s, H + .05 + n * .005, b.z - lx * b.s + lz * b.c];
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++){ const xa = x0 + (x1 - x0) * i / nx, xb = x0 + (x1 - x0) * (i + 1) / nx, za = z0 + (z1 - z0) * j / nz, zb = z0 + (z1 - z0) * (j + 1) / nz, C4 = [W(xa, za), W(xb, za), W(xb, zb), W(xa, zb)];
        if (C4.every(c => AZ.raw(c[0], c[2]) > H - .02)) q(...C4, SL[(hash2(i * 3 + 1, j * 7 + 2 + n) * 4) | 0], UPV); } };
    for (const b of AB){ const e = 3.2; slabs(b, -b.hw - e, b.hw + e, b.hd - 5, b.hd + e, 0); for (const s of [-1, 1]) slabs(b, s > 0 ? b.hw - 3 : -b.hw - e, s > 0 ? b.hw + e : -b.hw + 3, -b.hd - e, b.hd - 5, 1); slabs(b, -b.W / 2, b.W / 2, b.hd + e, b.hd + e + 13, 2); }
    /* the promenade: rows of pale slabs between two darker bands, following the arc (its ends, where it ramps down, stay the plain road strip) */
    { const m = Math.round((AZ.FU1 - AZ.FU0) / 3), rows = [[-6, -5.4, 1], [-5.4, -2.7, 0], [-2.7, 0, 0], [0, 2.7, 0], [2.7, 5.4, 0], [5.4, 6, 1]];
      for (let k = 0; k < m; k++){ const a = AZ.FU0 + (AZ.FU1 - AZ.FU0) * k / m, b = AZ.FU0 + (AZ.FU1 - AZ.FU0) * (k + 1) / m; rows.forEach(([d0, d1, dk], r) => q(pt(a, d0, H1 + .06), pt(b, d0, H1 + .06), pt(b, d1, H1 + .06), pt(a, d1, H1 + .06), dk ? '#a29d93' : SL[(hash2(k * 5 + r, r * 11 + 3) * 4) | 0], UPV)); } }
    /* its ends, ramping down to the auditorium's forecourt and to the east road */
    for (const L of [[[-67, 186.3], [-60, 186.2], [-52, 184.2], [-46, 182], [AZ.FU0, arcZ(AZ.FU0)]], [[AZ.FU1, arcZ(AZ.FU1)], [268, 186.7], [276, 189.4], [296, 193.6], [324, 196], [354.6, 196.8]]]) drape(L, 11.4, ['#c9c5bb', '#c2beb4']);
    AZ.PATHS.forEach(l => drape(l, 4.6, ['#a9604a', '#a35b46']));
  }
  /* ---- a stone coping along the top edge of the east slope (E, run south to north so it faces east). The front has none: its lawn rolls over the edge ---- */
  for (const L of [[AZ.E[1], AZ.E[0]]]) for (let i = 0; i < L.length - 1; i++){
    const a = L[i], b = L[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, nx = -tz, nz = tx;
    for (let s = 0; s < l - .01; s += 2){
      const s1 = Math.min(l, s + 2), mx = a[0] + tx * (s + s1) / 2, mz = a[1] + tz * (s + s1) / 2;
      if (FLIGHTS.some(f => Math.abs((mx - f.x) * f.tx + (mz - f.z) * f.tz) < f.W / 2 + .9 && Math.abs((mx - f.x) * f.nx + (mz - f.z) * f.nz) < 2)) continue;
      const p = (u, o, y) => [a[0] + tx * u + nx * o, y, a[1] + tz * u + nz * o];
      q(p(s, -.7, H + .14), p(s1, -.7, H + .14), p(s1, .25, H + .14), p(s, .25, H + .14), '#c3bcad', UPV); q(p(s, .25, H + .14), p(s1, .25, H + .14), p(s1, .25, H - .5), p(s, .25, H - .5), '#a69f91', [nx, 0, nz]);
    }
  }
  /* ---- retaining walls at both ends: granite, a coping, a parapet wherever the drop is more than a metre ---- */
  const wallRun = (a, b, inside, yTop, opening) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, nx = -tz * inside, nz = tx * inside;   /* (nx, nz): toward the raised side */
    const p = (u, o, y) => [a[0] + tx * u + nx * o, y, a[1] + tz * u + nz * o];
    for (let s = 0; s < l - .01; s += 1.5){
      const s1 = Math.min(l, s + 1.5), y0 = yTop(p(s, 2.4, 0)), y1 = yTop(p(s1, 2.4, 0));
      if (y0 < .05 && y1 < .05) continue;
      const lo = opening && opening(p((s + s1) / 2, 0, 0)) ? 3.6 : -.3;
      const OUT = [-nx, 0, -nz], IN = [nx, 0, nz];
      q(p(s, -.6, lo), p(s1, -.6, lo), p(s1, -.6, y1 + .2), p(s, -.6, y0 + .2), '#8f887c', OUT);
      q(p(s, -.6, y0 + .2), p(s1, -.6, y1 + .2), p(s1, 2.4, y1 + .2), p(s, 2.4, y0 + .2), '#b7b0a2', UPV);
      if (lo > 0) q(p(s1, -.6, lo), p(s, -.6, lo), p(s, 2.4, lo), p(s1, 2.4, lo), '#3d3b38', DNV);
      if (y0 > 1 && y1 > 1){
        q(p(s, -.62, y0 + .2), p(s1, -.62, y1 + .2), p(s1, -.62, y1 + 1.2), p(s, -.62, y0 + 1.2), '#c9c2b4', OUT); q(p(s1, -.25, y1 + .2), p(s, -.25, y0 + .2), p(s, -.25, y0 + 1.2), p(s1, -.25, y1 + 1.2), '#bdb6a8', IN);
        q(p(s, -.68, y0 + 1.2), p(s1, -.68, y1 + 1.2), p(s1, -.2, y1 + 1.2), p(s, -.2, y0 + 1.2), '#d6d0c3', UPV);
      }
    }
  };
  /* a wall run and its collider (the whole run) */
  const wallWithCol = (a, b, inside) => {
    wallRun(a, b, inside, pt => AZ.raw(pt[0], pt[2]), null);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, o = -.1 * inside;
    AZ.cols.push(addBox((a[0] + b[0]) / 2 - tz * o, (a[1] + b[1]) / 2 + tx * o, l / 2 + .3, .75, Math.atan2(-tz, tx)));
  };
  for (const w of WALLS) for (let i = 0; i < w.pts.length - 1; i++) wallWithCol(w.pts[i], w.pts[i + 1], w.inside);
  /* ---- the garage: a sunken drive cut into the back slope behind A5, off the lake ring road. Granite walls either side and at the back (they rise with the
     slope, with a parapet where the drop is over a metre); in the back wall the portal to the car park under the blocks, a light strip, the sign over it;
     a raised barrier; three bays along the west wall with two cars in them; a sign by the road ---- */
  { const N = NOTCH, xa = N.x0, xb = N.x1, za = N.z0, zb = N.z1, zm = (za + zb) / 2, px = (xa + xb) / 2 + 2;   /* px: the portal sits right of centre, the bays are on the left */
    wallWithCol([xa, za], [xa, zb], 1); wallWithCol([xb, za], [xb, zb], -1); wallWithCol([xa, zb], [xb, zb], 1);
    tbox(P2, xb - xa, .05, zb - za, (xa + xb) / 2, .045, zm, '#3f3e3c');
    for (let k = 0; k < 4; k++) tbox(P2, 5, .03, .14, xa + 3.1, .08, za + 3.4 + k * 2.9, '#f0ece2');   /* bay lines, cars nose to the drive */
    /* the portal: a dark opening in the back wall's face (z = zb - .6), a granite frame, a light strip under the lintel */
    const fz = zb - .6;
    tbox(P2, 6, 2.7, .1, px, 1.35, fz - .02, '#141518');
    tbox(P2, 6.8, .4, .34, px, 2.9, fz - .14, '#77726a'); for (const s of [-1, 1]) tbox(P2, .4, 2.7, .34, px + s * 3.2, 1.35, fz - .14, '#77726a');
    lamps.push(new THREE.BoxGeometry(5.4, .06, .12).translate(px, 2.62, fz - .2));
    /* the barrier just inside the mouth, arm raised */
    tbox(P2, .5, 1.1, .5, xb - 1.3, .55, za + 2, '#e2b52d'); P2.push(geoTint(new THREE.BoxGeometry(.12, 4.6, .12).translate(xb - 1.3, 3.4, za + 2), '#e8e2d6'));
    for (let k = 0; k < 5; k++) tbox(P2, .14, .6, .14, xb - 1.3, 1.6 + k * .9, za + 2, k % 2 ? '#c0392b' : '#f4f1ea');
    const sc = document.createElement('canvas'); sc.width = 512; sc.height = 128; const g = sc.getContext('2d'), st = new THREE.CanvasTexture(sc); st.anisotropy = ANISO;
    const paint = () => { g.fillStyle = '#16365f'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.fillRect(14, 14, 100, 100); g.fillStyle = '#16365f'; g.font = '900 92px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 64, 68);
      g.fillStyle = '#fff'; g.font = '700 46px "Noto Sans SC","Microsoft YaHei",sans-serif'; g.textAlign = 'left'; g.fillText('地下停车场', 136, 50); g.font = '600 26px Arial, sans-serif'; g.fillStyle = '#bcd3f0'; g.fillText('CAR PARK · A1–A5', 138, 98); st.needsUpdate = true; };
    paint(); document.fonts && document.fonts.ready.then(paint);
    /* both signs face north (-z), toward the ring road and the lake */
    const sm = new THREE.MeshBasicMaterial({map:st}), sign = new THREE.PlaneGeometry(6, 1.5).rotateY(Math.PI).translate(px, 3.9, fz - .2);
    const post = new THREE.PlaneGeometry(3.2, .8).rotateY(Math.PI).translate(xb + 1.8, 3.3, za + .5);
    const sgm = new THREE.Mesh(geoMergeUV([sign.toNonIndexed(), post.toNonIndexed()]), sm); scene.add(sgm); AZ.meshes.push(sgm);
    tbox(P2, .16, 3.6, .16, xb + 1.8, 1.8, za + .6, '#3a3d42');
    makeCar('sedan', '#7f8c8d', xa + 3.1, za + 4.85, Math.PI / 2); makeCar('myvi', '#c0392b', xa + 3.1, za + 7.75, Math.PI / 2);
    addLabel('地下停车场', px, 7.5, za + 2, true);
  }
  /* ---- podiums under the lifted blocks (where the back slope falls away from them), with vents along the back ---- */
  const liftSt = [];
  for (const st of structures){
    if (st.gone) continue;
    let lifted = false;
    for (const g of st.groups){ const y = AZ.raw(g.position.x, g.position.z); if (y < .3) continue; AZ.lifted.push({g, y}); g.position.y += y; g.userData.base.y += y; lifted = true; }
    if (!lifted) continue;
    liftSt.push(st);
    for (const c of st.cols){
      if (c.t || c.dead) continue;
      const y = AZ.raw(c.cx, c.cz); if (y < .3) continue;
      const ry = Math.atan2(c.s, c.c), hx = c.hx + .45, hz = c.hz + .45;
      P2.push(geoTint(geoAt(new THREE.BoxGeometry(hx * 2, y + .3, hz * 2), c.cx, (y - .3) / 2, c.cz, 0, ry, 0), '#968f82'),
        geoTint(geoAt(new THREE.BoxGeometry(hx * 2 + .3, .45, hz * 2 + .3), c.cx, y - .5, c.cz, 0, ry, 0), '#b4ad9f'));
      const cs = Math.cos(ry), sn = Math.sin(ry), lz = -hz - .06;
      for (let u = -hx + 3; u < hx - 2; u += 5.5) P2.push(geoTint(geoAt(new THREE.BoxGeometry(2.6, .9, .1), c.cx + u * cs + lz * sn, y - 1.6, c.cz - u * sn + lz * cs, 0, ry, 0), '#2e302f'));
    }
  }
  /* ---- 连廊: the one covered walk, white columns and a red tiled roof, from the back of A3 down the slope; cars pass between its columns ----
     The roof is one piece that follows the slope (beams and ridge pitched bay by bay), with the swallowtail ridge ends only at the top and the bottom. */
  { const C = AZ.CORR, n = Math.round((C.z0 - C.z1) / 4.6), L = (C.z0 - C.z1) / n, roofs = {tile:[], ridge:[]}, info = {name:'连廊', tag:'景观', desc:'学校里唯一的一条连廊：白柱子、红瓦屋檐，从 A3 后门顺着坡一直通到环湖路，再往前就是芙蓉桥。柱子之间够宽，车也能从底下穿过去。'};
    const parts = [], WHITE = '#f4efe6', zk = k => C.z0 - k * L, yT = k => AZ.raw(C.x, zk(k)) + 4.1;   /* yT: top of the columns in row k */
    for (let k = 0; k <= n; k++){
      const z = zk(k);
      for (const s of [-1, 1]){
        const x = C.x + s * C.w / 2, y = AZ.raw(x, z), h = yT(k) - y;
        parts.push(geoTint(new THREE.CylinderGeometry(.24, .28, h, 10).translate(x, y + h / 2, z).toNonIndexed(), WHITE), geoTint(new THREE.BoxGeometry(.7, .3, .7).translate(x, y + .15, z), '#d8d1c4'),
          geoTint(new THREE.BoxGeometry(.46, .16, .46).translate(x, yT(k) - .32, z), '#e4ddd0'));
        AZ.cols.push(addCircle(x, z, .3));
      }
      tbox(parts, C.w + .3, .3, .3, C.x, yT(k) - .1, z, WHITE);
    }
    /* pitched beams along both sides */
    const pitched = (list, w, h, x, ya, za, yb, zb, col) => { const len = Math.hypot(ya - yb, za - zb); list.push(geoTint(geoAt(new THREE.BoxGeometry(w, h, len), x, (ya + yb) / 2, (za + zb) / 2, -Math.atan2(ya - yb, za - zb), 0, 0), col)); };
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) pitched(parts, .3, .42, C.x + s * C.w / 2, yT(k) - .1, zk(k), yT(k + 1) - .1, zk(k + 1), WHITE);
    /* the roof: a curved section (eave to ridge), swept down the corridor through every column row, running 0.9 m past the end rows */
    const D = C.w / 2 + .75, HR = 1.45, NS = 4, prof = t => HR * Math.pow(t, 1.6), U = TILE_U, V = TILE_V;
    const rows = [{z:zk(0) + .9, y:yT(0) + .12 + (yT(0) - yT(1)) / L * .9}];
    for (let k = 0; k <= n; k++) rows.push({z:zk(k), y:yT(k) + .12});
    rows.push({z:zk(n) - .9, y:yT(n) + .12 - (yT(n - 1) - yT(n)) / L * .9});
    const pos = [], uv = [], tri = (a, b, c, ua, ub, uc) => { pos.push(...a, ...b, ...c); uv.push(...ua, ...ub, ...uc); };
    const quadUp = (a, b, c, e, ua, ub, uc, ue) => {   /* two triangles, wound so the face looks up/out */
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], ny = uz * vx - ux * vz, nx = uy * vz - uz * vy, mx = (a[0] + c[0]) / 2 - C.x;
      if (ny + nx * Math.sign(mx) * .3 >= 0){ tri(a, b, c, ua, ub, uc); tri(a, c, e, ua, uc, ue); } else { tri(a, c, b, ua, uc, ub); tri(a, e, c, ua, ue, uc); }
    };
    let run = 0;
    for (let r = 0; r < rows.length - 1; r++){
      const A = rows[r], B = rows[r + 1], seg = Math.hypot(A.y - B.y, A.z - B.z);
      for (const side of [-1, 1]){
        let sl = 0;
        for (let j = 0; j < NS; j++){
          const t0 = j / NS, t1 = (j + 1) / NS, x0 = C.x + side * D * (1 - t0), x1 = C.x + side * D * (1 - t1), l = Math.hypot(D / NS, prof(t1) - prof(t0));
          quadUp([x0, A.y + prof(t0), A.z], [x0, B.y + prof(t0), B.z], [x1, B.y + prof(t1), B.z], [x1, A.y + prof(t1), A.z],
            [run / U, sl / V], [(run + seg) / U, sl / V], [(run + seg) / U, (sl + l) / V], [run / U, (sl + l) / V]);
          sl += l;
        }
        /* eave fascia */
        const xe = C.x + side * D, z2 = [0, 0]; quadUp([xe, A.y - .3, A.z], [xe, B.y - .3, B.z], [xe, B.y, B.z], [xe, A.y, A.z], z2, z2, z2, z2);
      }
      roofs.ridge.push(geoTint(rodGeo(.3, .3, [C.x, A.y + HR + .12, A.z], [C.x, B.y + HR + .12, B.z], 4).toNonIndexed(), '#8f2f1f'));
      run += seg;
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); tg.computeVertexNormals();
    roofs.tile.push(tg);
    /* swallowtail ends at the top and the bottom, white gables under the first and last bays */
    for (const [row, e] of [[rows[0], 1], [rows[rows.length - 1], -1]]){
      for (const side of [-1, 1]){ _cm.compose(_cp.set(C.x, row.y + HR + .3, row.z), _cq.setFromUnitVectors(UP, new THREE.Vector3(side * .22, .75, e * .9).normalize()), _cs.setScalar(.75)); roofs.ridge.push(hornGeo.clone().applyMatrix4(_cm)); }
      const k = e > 0 ? 0 : n, zg = zk(k) + e * .2, yb = yT(k) + .02, gp = [];
      for (let j = 0; j < 8; j++){ const v0 = -C.w / 2 - .1 + (C.w + .2) * j / 8, v1 = -C.w / 2 - .1 + (C.w + .2) * (j + 1) / 8, h0 = prof(1 - Math.abs(v0) / D) + .05, h1 = prof(1 - Math.abs(v1) / D) + .05;
        const a = [C.x + v0, yb, zg], b = [C.x + v1, yb, zg], c = [C.x + v1, yb + h1, zg], d = [C.x + v0, yb + h0, zg];
        parts.push(quadGeo(a, b, c, d, WHITE), quadGeo(d, c, b, a, WHITE)); }
    }
    const m = new THREE.Mesh(geoMerge(parts), decoMat); m.castShadow = m.receiveShadow = true; scene.add(m);
    const rm = roofMeshes(roofs, roofMat('#c4502a'), scene);
    [m, ...rm].forEach(o => { o.userData.info = info; pickables.push(o); });
    addLabel('连廊', C.x, 9, (C.z0 + C.z1) / 2, true);   /* labels are lifted onto the ground under them by azFollow */
  }
  /* ---- the pavilions: a hexagonal stone base, six red columns, benches between them, a tiled roof with turned-up corners ---- */
  for (const [x, z, name, desc] of AZ_PAVS){
    const info = {name, tag:'景观', desc}, parts = [], R6 = 3.2, roofC = '#b8462a';
    parts.push(geoTint(new THREE.CylinderGeometry(4.2, 4.4, .36, 6).translate(x, .18, z).toNonIndexed(), '#b9b1a2'), geoTint(new THREE.CylinderGeometry(3.7, 3.7, .1, 6).translate(x, .4, z).toNonIndexed(), '#cfc8b9'));
    for (let k = 0; k < 6; k++){
      const a = k / 6 * Math.PI * 2, cx = x + Math.cos(a) * R6, cz = z + Math.sin(a) * R6, a2 = (k + .5) / 6 * Math.PI * 2;
      parts.push(geoTint(new THREE.CylinderGeometry(.16, .18, 3, 10).translate(cx, 1.95, cz).toNonIndexed(), '#ad2a20'));
      if (k !== 1) parts.push(geoTint(geoAt(new THREE.BoxGeometry(2.6, .1, .55), x + Math.cos(a2) * (R6 - .25), .88, z + Math.sin(a2) * (R6 - .25), 0, -a2 + Math.PI / 2, 0), '#7b5334'),
        geoTint(geoAt(new THREE.BoxGeometry(2.6, .5, .08), x + Math.cos(a2) * (R6 + .02), 1.14, z + Math.sin(a2) * (R6 + .02), 0, -a2 + Math.PI / 2, 0), '#ad2a20'));
      AZ.cols.push(addCircle(cx, cz, .25));
    }
    parts.push(geoTint(new THREE.CylinderGeometry(R6 + .25, R6 + .25, .38, 6, 1, true).translate(x, 3.4, z).toNonIndexed(), '#8f2019'));
    /* roof: a six-sided cone with a slight curve, corners lifted, a finial */
    const roof = new THREE.ConeGeometry(4.7, 2.6, 6, 3, true).toNonIndexed(), rp = roof.attributes.position;
    for (let i = 0; i < rp.count; i++){ const vx = rp.getX(i), vy = rp.getY(i), vz = rp.getZ(i), r = Math.hypot(vx, vz), t = (1.3 - vy) / 2.6; rp.setY(i, vy - .45 * Math.sin(Math.PI * t) + (r > 4.4 ? .35 : 0)); }
    roof.computeVertexNormals(); parts.push(geoTint(roof.translate(x, 4.85, z), roofC));
    parts.push(geoTint(new THREE.CylinderGeometry(4.75, 4.75, .14, 6, 1, true).translate(x, 3.62, z).toNonIndexed(), '#7e3019'), geoTint(new THREE.SphereGeometry(.32, 10, 8).translate(x, 6.35, z).toNonIndexed(), '#c9982e'),
      geoTint(new THREE.CylinderGeometry(.08, .2, .6, 8).translate(x, 6.05, z).toNonIndexed(), '#7e3019'));
    for (let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2; parts.push(geoTint(geoAt(new THREE.ConeGeometry(.16, .9, 5), x + Math.cos(a) * 4.75, 3.95, z + Math.sin(a) * 4.75, Math.sin(a) * .9, 0, -Math.cos(a) * .9), '#7e3019')); }
    const m = new THREE.Mesh(geoMerge(parts), decoMat); m.castShadow = m.receiveShadow = true; m.userData.info = info; pickables.push(m); scene.add(m);
    lamps.push(new THREE.BoxGeometry(.4, .4, .4).translate(x, 3.05, z)); gatePools.push([x, .1, z, 5]);
    addLabel(name, x, 9, z, true);
  }
  const dm = new THREE.Mesh(geoMerge(P2), decoMat); dm.castShadow = dm.receiveShadow = true; scene.add(dm); AZ.meshes.push(dm);
  const lm = new THREE.Mesh(geoMerge(lamps), gateLampMat); scene.add(lm);
  azPlant();
  greenA();   /* hedges, shrubs and trees round the blocks and on the slopes, the west wall dressed (js/09-green.js) */
  /* ---- the ground under everything else follows the new levels: hills (terrainY) give way to the A zone wherever it is higher ---- */
  { const base = terrainY; terrainY = function(x, z){ const a = azY(x, z), b = base(x, z); return a > b ? a : b; }; }
  /* black-hole mode plays on a flat campus: put everything back down (and up again after) */
  { const base = updateOutskirts; updateOutskirts = function(dt, T){ base(dt, T); azSyncFlat(); azFountain(dt); }; }
  /* markers, labels and coins placed at y ≈ 0 by other files: kept on the ground of the A zone, right before each render */
  { const r0 = renderer.render.bind(renderer); renderer.render = function(s, c){ if (s === scene) azFollow(); return r0(s, c); }; }
}
/* planting along the front: a row of small round-headed fan palms on both sides of the promenade, date palms in groups on the lawns between the plazas, lamps.
   They join the campus sets (cars knock them over); js/13-outskirts.js sets them on the ground on its first frame. */
function azPlant(){
  const rr = mkRng(8807), {arcP, SD} = AZ, small = [], big = [], lamps = [], put = (list, u, d, s) => { const [x, z] = arcP(u, d); list.push({x, z, r:rr() * 6.28, s:s * (.9 + rr() * .2), keep:true}); };
  const gapS = [-29, 29.7, 179.7, 240.6], nearCut = (u, m, ax) => gapS.some(g => Math.abs(u - g) < m) || Math.abs(u - AZ_AX) < ax || AZ.PATHS.some(l => Math.abs(u - l[0][0]) < 4);
  for (let u = AZ.FU0 + 3; u < AZ.FU1; u += 5.6){ if (!nearCut(u, 3, 11)) put(small, u, 9, 1); if (!nearCut(u, 12, 26) && !(u > 52 && u < 66)) put(small, u, -7.4, 1); }
  for (let u = AZ.FU0 + 6; u < AZ.FU1; u += 22.4) if (!nearCut(u, 3, 11)){ put(lamps, u, 10.6, 1); const p = arcP(u, 10.6); gatePools.push([p[0], .12 + AZ.H1, p[1], 7]); }
  for (const [a, b] of [[-16, 14], [40, 43], [54, 79], [131, 148], [159, 167], [192, 228]]) for (let u = a; u <= b; u += 5.2) for (const d of [-12.5, -17]) put(big, u + (d < -15 ? 2.4 : 0), d + rr() * 1.4, .92);
  /* the fan palm: a slim trunk and a ball of pleated fans */
  const ball = (n, R) => { const g = new THREE.IcosahedronGeometry(R, n), p = g.attributes.position; for (let i = 0; i < p.count; i++){ const k = 1 + (n ? .16 * Math.sin(p.getX(i) * 9 + p.getZ(i) * 7) * Math.cos(p.getY(i) * 8) : 0); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .92, p.getZ(i) * k); }
    const c = new Float32Array(p.count * 3), A = new THREE.Color('#2f5f2a'), B = new THREE.Color('#6d9c46'), C = new THREE.Color(); for (let i = 0; i < p.count; i++){ C.copy(A).lerp(B, Math.max(0, Math.min(1, (p.getY(i) / R + .9) / 1.8)) * (.7 + rr() * .3)); c[i * 3] = C.r; c[i * 3 + 1] = C.g; c[i * 3 + 2] = C.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g.translate(0, 3.35, 0); };
  const trunk = s => geoTint(new THREE.CylinderGeometry(.13, .2, 2.4, s, 1, true).translate(0, 1.2, 0).toNonIndexed(), '#7c6a54');
  const mat = M('#ffffff', {vertexColors:true, flatShading:true, roughness:.9});
  knockSets.push({kind:'tree', spots:small, ims:[instanced(geoMerge([trunk(6), ball(2, 1.45)]), mat, small, {far:geoMerge([trunk(3), ball(1, 1.45)]), dist:110, size:5, shadowFar:true})]});
  knockSets.push({kind:'tree', spots:big, ims:[instanced(trunkGeo, M('#ffffff', {vertexColors:true, roughness:.95}), big, LOD_PALM(trunkFarGeo)), instanced(crownGeo, M('#ffffff', {side:THREE.DoubleSide, roughness:.8, vertexColors:true}), big, LOD_PALM(crownFarGeo))]});
  knockSets.push({kind:'lamp', spots:lamps, ims:[instanced(postGeo, M('#3b3f44', {metalness:.4, roughness:.5}), lamps, LOD_LAMP(postFarGeo)), instanced(bulbGeo, bulbMat, lamps, LOD_LAMP(bulbFarGeo))]});
}
/* switch the lifted things between the A zone's levels and flat ground (black-hole mode) */
function azSyncFlat(){
  if (AZ.flat === TG.flat) return;
  AZ.flat = TG.flat;
  for (const m of AZ.meshes) m.visible = !AZ.flat;
  for (const {g, y} of AZ.lifted){ g.userData.base.y += AZ.flat ? -y : y; g.position.y += AZ.flat ? -y : y; }
  for (const r of AZ.roads){ r.attr.array.set(AZ.flat ? r.flat : r.lift); r.attr.needsUpdate = true; }
  for (const c of AZ.cols) c.dead = AZ.flat;
}
/* the jets in the pool at the foot of the name stone, outside the gate (js/10-world.js): spray off the top of the arcs, only while someone is near enough to see it */
let azFountAcc = 0;
function azFountain(dt){
  const G = GATE_FRONT, cp = camera.position, zm = (G.pz0 + .35 + G.pz1 - .75) / 2;
  if (Math.abs(cp.x - GX) > 140 || Math.abs(cp.z - zm) > 140){ azFountAcc = 0; return; }
  azFountAcc += dt * 18;
  while (azFountAcc > 1){ azFountAcc--; const a = Math.random() * 6.283, r = .15 + Math.random() * .3; spawnPart('dust', GX + (((Math.random() * 9) | 0) - 4) * 1.2, 1.35, zm, .22, {vx:Math.cos(a) * r, vy:.4 + Math.random() * .6, vz:Math.sin(a) * r, g:9, life:.6, op:.6, grow:.4, color:'#e9f7ff'}); }
}
/* every object that was put down at a fixed height (a ring at y = .1, a label at 6.5 m) is lifted by the ground under it; if its owner moves it, the new height is the base */
const azTrackMap = new WeakMap(); let azScanT = 0;
const AZ_FOLLOW = [];
function azTrack(v){
  const a = azY(v.x, v.z), k = azTrackMap.get(v);
  if (k && v.y === k.w){ if (k.l !== a){ v.y = k.w - k.l + a; k.w = v.y; k.l = a; return true; } return false; }
  v.y += a; azTrackMap.set(v, {w:v.y, l:a}); return a !== 0;
}
function azFollow(){
  const now = performance.now();
  if (now - azScanT > 2500){
    azScanT = now; AZ_FOLLOW.length = 0;
    for (const o of scene.children) if (o.userData && o.userData.ring) AZ_FOLLOW.push(o);
    for (const k of ['destMark', 'gxDestMark', 'gxPaxMark', 'gxCp', 'gxCpNext']){ try { const o = (0, eval)(k); if (o && o.position) AZ_FOLLOW.push(o); } catch(e){} }
    if (typeof CPS !== 'undefined') for (const cp of CPS) AZ_FOLLOW.push(cp.g);
  }
  for (const o of AZ_FOLLOW){ const x = o.position.x, z = o.position.z; if (x < AZ.BOX.x0 - 5 || x > AZ.BOX.x1 + 5 || z < AZ.BOX.z0 - 5 || z > AZ.BOX.z1 + 5) continue; if (azTrack(o.position)) o.updateMatrixWorld(true); }
  for (const L of labels){ const p = L.pos; if (p.x < AZ.BOX.x0 || p.x > AZ.BOX.x1 || p.z < AZ.BOX.z0 || p.z > AZ.BOX.z1) continue; azTrack(p); }
}
