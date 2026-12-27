/* XMUM 校园漫游 · A 区台地：A1–A5 坐在一块高 6.5 m 的台地上（底下是地下停车场）。
   前面照学校 360° 航拍全景还原：每栋楼前一片浅色花岗岩缓坡广场，落到一条弧形的浅色长廊（两边是圆头棕榈），过一条草带，再顺着弧形看台走下大草坪；后面：缓坡一直落到环湖路，A5 后面切进坡里的是停车场入口；西头是挡土墙，东头是草坡加一段台阶。
   这个文件在 js/10-world.js 之前加载，只放形状和高度（azY），路、长廊和湖边的线也在这里定，10-world 直接用。
   画台地、台阶、挡土墙、楼底座、连廊、亭子，把楼抬上去，都在 azBuild() 里，由 js/42-gate.js 在树和小物件摆完以后调用。 */
'use strict';
const PX = (x, z) => [x / SC + CX, z / SC + CY];   /* metres -> map pixels (the inverse of P) */
const STATUE_Z = 238.6;   /* the statue stands at the south end of the lawn, just inside the gate (in the A zone's own frame) */
const AZ = (() => {
  /* Everything in AZ is in the zone's own frame: A3 stands at (105, 78.6) facing +z, as it was first drawn. CF.A (js/08-campus.js) carries the frame to its real place
     (turned 8 degrees), and heights are above the big lawn (AZ_BASE = 24 m above the sea). H, H1: the blocks stand at 28.6 m, the promenade and the walk at 27.9 m. */
  const H = 4.6, SD = 17, FB = 28;
  /* the front, seen from the south: the bank drops from the top (H) to the promenade's level (H1); the promenade follows a parabola (radius about 400 m, open to the
     lawn) with its lowest point on the axis; past a strip of lawn the stands step down from H1 to the big lawn. d = distance south of the promenade's centre line,
     u = x of the nearest point on it. West of FU0 and east of FU1 the promenade ramps down to ground level (0 at FZ0 / FZ1). */
  const H1 = 3.9, AX = 86.5, PZ0 = 155.7, PK = .00127, PW = 6, ST0 = 27, ST1 = 39, FU0 = -66, FZ0 = -108, FU1 = 262, FZ1 = 306;
  const arcZ = u => PZ0 + PK * (u - AX) * (u - AX);
  const arcUV = (x, z) => { let u = x; for (let k = 0; k < 3; k++){ const s = 2 * PK * (u - AX), f = (x - u) + (z - arcZ(u)) * s; u += f / (1 + s * s - (z - arcZ(u)) * 2 * PK); } const s = 2 * PK * (u - AX), l = Math.sqrt(1 + s * s); return [u, ((x - u) * -s + (z - arcZ(u))) / l]; };
  const arcP = (u, d) => { const s = 2 * PK * (u - AX), l = Math.sqrt(1 + s * s); return [u - s / l * d, arcZ(u) + d / l]; };
  const level = u => H1 * Math.max(0, Math.min(1, u < AX ? (u - FZ0) / (FU0 - FZ0) : (FZ1 - u) / (FZ1 - FU1)));   /* height of the promenade at u */
  /* TL: top edge of the front bank, west -> east, a few metres in front of each block's porch (one straight piece per block, so its stair is straight).
     BL: where the back slope starts; it runs through the blocks (their podiums show at the back), far enough from the lake ring road for a slope of about 1 in 4. */
  const TL = [[-79, 157.3], [-17.2, 137.2], [-8.7, 134.2], [50.7, 125.8], [60, 130], [150, 130], [153.9, 128.4], [215.5, 141.9], [219, 143], [285, 167.8], [304, 171]];
  const BL = [[-97, 90], [-37, 70], [-15, 64], [48, 54], [62, 41], [148, 41], [158, 58], [226, 71], [246, 78], [304, 98]];
  /* the top: TL, the east wall, BL backwards, the west wall (along A1's west face, beside the auditorium) */
  const R = TL.concat(BL.slice().reverse());
  /* the east side is a grass slope like the front bank (same run, SD), with a flight of steps in the middle (it used to be a sheer wall with the garage
     cut into it). E: its top edge, north to south. The garage is now a sunken drive cut into the back slope behind A5, opening onto the lake ring road */
  const E = [[304, 98], [304, 171]];
  const NOTCH = {x0:304, x1:321.4, z0:146, z1:158};   /* the garage cut in the east slope: the portal at x0, the mouth at x1 */
  const BOX = {x0:-130, x1:350, z0:10, z1:236};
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
  const inNotch = (x, z) => x > NOTCH.x0 && x < NOTCH.x1 && z > NOTCH.z0 && z < NOTCH.z1;
  /* distance outside the east edge (0 on it); far away when the point is west of it */
  const eastD = (x, z) => { const dz = z < E[0][1] ? E[0][1] - z : z > E[1][1] ? z - E[1][1] : 0; return dz ? Math.hypot(x - E[0][0], dz) : x >= E[0][0] ? x - E[0][0] : 1e9; };
  function raw(x, z){
    if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return 0;
    if (inPoly(x, z, R)) return H;
    if (inNotch(x, z)) return 0;
    let y = 0;
    const f = near(x, z, TL);
    if (z > 120){
      const [u, d] = arcUV(x, z), lv = level(u);
      if (lv > 0 && d < ST1){
        const k = lv / H1, a = PW + (ST0 - PW) * k;   /* where the promenade ramps down, the slope below it moves in with it */
        y = d <= -14 ? lv : d < a ? lv : lv * Math.max(0, 1 - (d - a) / (ST1 - ST0));
           /* beside the podium's west wall: down again north of the promenade */
      }
      if (!f.past && f.d < SD) y = Math.max(y, lv + (H - lv) * (1 - f.d / SD));
    }
    const b = near(x, z, BL); if (b.d < 14) y = Math.max(y, H);   /* the land behind the blocks is nearly as high: it is the campus ground (js/08-campus-data.js) */
    const e = eastD(x, z); if (e < SD) y = Math.max(y, H * (1 - e / SD));
    return y;
  }
  /* how far this frame's own shape decides the ground (1), against the campus height grid (0): the level top, the front down to the lawn, the east slope */
  const COVER = BL.concat([[E[0][0] + SD, E[0][1] + 8], [E[1][0] + SD, E[1][1] + 4], arcP(FU1 + 12, ST1 + 4)]); for (let u = FU1; u >= FU0; u -= 8) COVER.push(arcP(u, ST1 + 4)); COVER.push([-92, 172]);
  function cover(x, z){
    if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return 0; if (inPoly(x, z, COVER)) return 1;
    let d = 1e9; for (let i = 0, j = COVER.length - 1; i < COVER.length; j = i++) d = Math.min(d, segDist(x, z, COVER[j], COVER[i]));
    const t = Math.max(0, 1 - d / 12); return t * t * (3 - 2 * t);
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
  /* the promenade (the drive in front of the A row, OSM way 793404004): the arc, its ends bending down to the south road */
  const prom = [[-104.1, 227.3], [-100.8, 218.6], [-95.5, 205.1], [-89.8, 198.6], [-80.3, 191.8]];
  for (let u = FU0; u <= FU1; u += 6) prom.push([u, arcZ(u)]);
  prom.push([272.9, 198.9], [293.7, 207.7], [313, 217.8]);
  const lineZ = (prom, x) => { for (let i = 0; i < prom.length - 1; i++){ const a = prom[i], b = prom[i + 1]; if (x >= a[0] && x <= b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0] || 1); } return prom[prom.length - 1][1]; }, promZ = x => lineZ(prom, x);
  const WALLS = [];   /* the retaining walls (none: the land beside A1 is as high as the top) */
  /* one flight of steps per block, centred on its porch; A3's is the grand one */
  const FLIGHTS = [[0, .5, 20], [2, .5, 20], [4, .5, 46], [6, .5, 20], [8, .452, 20]].map(([i, t, W]) => {
    const a = TL[i], b = TL[i + 1], n = segN(TL, i, true);
    return {x:a[0] + (b[0] - a[0]) * t, z:a[1] + (b[1] - a[1]) * t, nx:n[0], nz:n[1], tx:n[2], tz:n[3], W, grand:W > 30, foot:H1, n:8};
  });
  /* A3's grand stair: centred on the block, not on the middle of its piece of TL */
  FLIGHTS[2].x = 105;
  /* and one down the east slope, where the garage used to be (facing east: normal +x, along the edge toward -z) */
  FLIGHTS.push({x:E[0][0], z:120, nx:1, nz:0, tx:0, tz:-1, W:12, grand:false, foot:0, n:28});
  /* red-brick paths up between A3 and its neighbours: from the promenade over the bank, past the blocks, down the back slope */
  const PATHS = [[[49, 151.5], [50.5, 134], [56.4, 120], [56.4, 60], [54, 26]], [[153, 154.5], [152.6, 60], [150, 27]]];
  const CORR = {x:105, z0:44.6, z1:10.5, w:5.2};   /* a strip straight behind A3 that is kept open */
  /* the back of A3, after the school's 360-degree aerial views. LINKS: the covered walks over the brick paths, from wall (x0) to wall (x1) along z, the higher middle roof over the path at c.
     COURT: the granite court and shallow steps in front of the back porch. WALK: the brick walk from its west side to the path beside A2 */
  const LINKS = [{x0:43.2, x1:63.2, z:87.2, c:56.4, name:'A2–A3 连廊'}, {x0:146.8, x1:165.9, z:91.3, c:152.7, name:'A3–A4 连廊'}], COURT = {x:105, hw:14.5, z0:42.3, z1:22}, WALK = [[90.2, 27.5], [74, 29.5], [58, 32.4]];
  const back = (x, z, m) => Math.abs(x - COURT.x) < COURT.hw + m && z > COURT.z1 - m && z < COURT.z0 + 2 || WALK.some((q, i) => i && segDist(x, z, WALK[i - 1], q) < 1.7 + m) || LINKS.some(l => x > l.x0 && x < l.x1 && Math.abs(z - l.z) < (Math.abs(x - l.c) < 5.4 ? 4.4 : 2.6) + m) || AZ.backs().some(b => b.on(x, z, m));
  return {H, SD, FB, TL, BL, R, E, NOTCH, BOX, raw, cover, part, near, prom, promZ, WALLS, FLIGHTS, CORR, LINKS, COURT, WALK, back, H1, PW, ST0, ST1, FU0, FU1, arcZ, arcUV, arcP, level, flat:false, built:false, PATHS, lifted:[], roads:[], meshes:[], cols:[], cheeks:[]};
})();
/* paved by this file already (js/10-world.js draws no path there): the promenade, the strips and stands below it with their stairs, the plazas and granite in front of every block, the walks over the big
   lawn and the brick paths between the blocks. arc: asked for the drive itself, which only stops at its own slabs */
AZ.ST = {u0:-39, u1:258, n:8, ax:9, st:[-29, 29.7, 179.7, 240.6], sw:1.7};
AZ.paved = (x, z, arc) => {
  if (x < AZ.BOX.x0 || x > AZ.BOX.x1 || z < AZ.BOX.z0 || z > 262) return false;
  const [u, d] = z > 120 ? AZ.arcUV(x, z) : [0, 1e9]; if (arc) return u > AZ.FU0 + .3 && u < AZ.FU1 - .3 && Math.abs(d) < 12;
  if (u > AZ.FU0 && u < AZ.FU1 && d > -AZ.PW - 1 && d < AZ.PW + 2) return true;
  if (u > AZ.ST.u0 - 1 && u < AZ.ST.u1 + 1 && d >= AZ.PW && d < AZ.ST1 + 1.5) return true;
  if (Math.abs(x - AZ_AX) < 13 && z > 120) return true;
  if (AZ.FLIGHTS.some(f => { const a = Math.abs((x - f.x) * f.tx + (z - f.z) * f.tz), b = (x - f.x) * f.nx + (z - f.z) * f.nz; return a < f.W / 2 + 1.5 && b > -14 && b < AZ.SD + 1; })) return true;
  return AZ.PATHS.some(l => l.some((q, i) => i && segDist(x, z, l[i - 1], q) < 2.6));
};
/* height of the finished ground at a point of the zone's frame, above AZ_BASE (what everything in azBuild() stands on) */
/* what stands behind the four side blocks (blockBacks() in js/09-ablocks.js). In the block's frame: x along the back wall, d = distance behind the middle of the block, wall at 28.
   A4, A5: the terrace x0..x1 from di out to the wall at dw (A4's west end stays clear of the run-up of the ramp by the lake, js/89-stuntjumps.js; A5's east end of the shrubs there); the stair hw either side of sx from d0, falling sl per metre until it meets the grass, fanned out by fan [left, right] at the foot; beds: lawn strips.
   A1, A2: the steps hw either side of sx from ds up to de in n treads, a walk on to the path at dr; sides: the walls [from the steps, to the end, d, width of the bed, lowest and highest top] */
const AZ_BACKS = [
  {x:-56.1, z:109.4, r:18.5, sx:1, hw:7, ds:34.2, de:43.4, n:9, dr:49, sides:[[-28, 32.7, 5.6, .8, 1.75], [29, 34.6, 5.4, .75, 1.3]]},
  {x:15.6, z:91.8, r:9.5, sx:-2, hw:9.5, ds:37.4, de:43.4, n:4, dr:51, sides:[[-25, 36.6, 4.6, .6, .6], [27, 35.8, 5, .6, .6]]},
  {x:193, z:97.4, r:-12.5, down:true, x0:-25.2, x1:30, di:32.2, dw:41.2, d0:39, sl:.36, sx:0, hw:9, fan:[.8, 2.4], beds:[[-22.5, -14.5], [16.5, 25]]},
  {x:262, z:119, r:-20.6, down:true, x0:-30, x1:20.2, di:33.4, dw:44.4, d0:42, sl:.31, sx:1.5, hw:8, fan:[4.4, 1], beds:[[-26, -19.5], [-17, -10.5], [12.5, 18]]}];
AZ.backs = () => { if (AZ._backs) return AZ._backs;
  return AZ._backs = AZ_BACKS.map(o => { const wr = o.r * D2R, c = Math.cos(wr), s = Math.sin(wr), b = Object.assign({}, o, {wr, to:(x, d) => [o.x + x * c - d * s, o.z - x * s - d * c], from:(X, Z) => { const dx = X - o.x, dz = Z - o.z; return [dx * c - dz * s, -(dx * s + dz * c)]; }});
    const g = b.g = (x, d) => AZ.gnd(...b.to(x, d)) - AZ.H, clamp = (a, v, z) => Math.max(a, Math.min(z, v));
    if (o.down){
      const run = b.run = .44, rise = b.rise = o.sl * run; let n = 2; for (; n < 40; n++){ const d = o.d0 + n * run; let m = -9; for (let k = 0; k < 7; k++) m = Math.max(m, g(o.sx + (k / 3 - 1) * (o.hw + 1.5), d)); if (-n * rise < m + .13) break; }
      b.n = n; b.L = n * run; b.edge = (d, e) => o.sx + e * (o.hw + o.fan[e < 0 ? 0 : 1] * Math.pow(clamp(0, (d - o.d0) / b.L, 1.1), 1.7)); b.ramp = d => d <= o.d0 ? 0 : -Math.min(b.L, d - o.d0) * o.sl;
      b.over = (X, Z) => { const [x, d] = b.from(X, Z); if (d < 29.7 || x < o.x0 || x > o.x1 || d < o.di && Math.abs(x) > 5) return null; if (d > o.d0 && d < o.d0 + b.L && x > b.edge(d, -1) - .5 && x < b.edge(d, 1) + .5) return b.ramp(d) + (d > o.d0 + .3 ? -rise / 2 : .1); return d < o.dw + .5 ? .1 : null; };
      b.on = (X, Z, m) => { const [x, d] = b.from(X, Z); if (d < 29 || d > o.d0 + b.L + 2.2 + m) return false; return d < o.di ? Math.abs(x) < 5 + m * .6 : d < o.dw + .6 + m && x > o.x0 - .5 - m && x < o.x1 + .5 + m || d >= o.d0 && x > b.edge(d, -1) - .5 - m && x < b.edge(d, 1) + .5 + m; };
    } else {
      b.sides = o.sides.map(([xe, d, w, lo, hi]) => { const xa = o.sx + Math.sign(xe - o.sx) * (o.hw + .5), top = x => clamp(lo, g(x, d + w - 1) + .1, hi), foot = x => g(x, d + w) + .03, bed = (x, e) => { const t = clamp(0, (e - d - .5) / (w - .5), 1); return (top(x) - .12) * (1 - t) + foot(x) * t; };
        return {xa, xb:xe, d, w, top, bed, has:(x, e, m) => x > Math.min(xa, xe) - m && x < Math.max(xa, xe) + m && e > d - m && e < d + w + m}; });
      /* the height of tread k at x: one flat plane a tread, tilted sideways like the land, never under the grass and never lower than the tread before */
      const K = []; b.step = (k, x) => { while (K.length <= k){ const i = K.length, run = (o.de - o.ds) / o.n, a = o.ds + i * run, S = (g(o.sx + o.hw, a + run) - g(o.sx - o.hw, a + run)) / o.hw / 2; let G = i ? K[i - 1][0] + .05 : -9; for (let u = -4; u <= 4; u++) for (const e of [0, .5, 1]) G = Math.max(G, g(o.sx + u / 4 * o.hw, a + run * e) - S * u / 4 * o.hw + .06); K.push([G, S]); } return K[k][0] + K[k][1] * (x - o.sx); };
      b.over = (X, Z) => { const [x, d] = b.from(X, Z); if (d < 29.7 || d > 52) return null; if (d < 32.2 && Math.abs(x) > 5) return null; for (const w of b.sides) if (w.has(x, d, 0)) return d < w.d + .5 ? w.top(x) : w.bed(x, d); return Math.abs(x - o.sx) < o.hw && d < o.de ? d < o.ds ? g(x, d) + .1 : b.step(Math.min(o.n - 1, Math.floor((d - o.ds) / (o.de - o.ds) * o.n)), x) : null; };
      b.on = (X, Z, m) => { const [x, d] = b.from(X, Z); return d > 29 && d < 32.2 && Math.abs(x) < 5 + m * .6 || d >= 32.2 && d < o.de + 2.4 + m * .5 && Math.abs(x - o.sx) < o.hw + .5 + m * .6 || b.sides.some(w => w.has(x, d, m * .5) && d < w.d + .5 + m); };
    }
    return b; }); };
AZ.gnd = (x, z) => { const p = CF.A.to(x, z); return campusRaw(p[0], p[1]) - AZ_BASE; };
const AZ_AX = 103;   /* the axis in the zone's frame: the middle of A3's stair, the statue, the gate */

/* things standing where the ground is now a stair, a bank or a wall (trees, lamps, benches): cleared with the gate's set on the first frame (js/42-gate.js) */
function azClears(kind, wx2, wz2){
  const [x, z] = CF.A.from(wx2, wz2), p = AZ.part(x, z);
  if (p === 'bank' || p === 'front') return true;
  if (kind === 'tree' && z > 180 && z < 262 && x > -60 && x < 268) return true;   /* the big lawn is open on both sides of the twin paths */
  if (p === 'top' && kind !== 'bench' && (AZ.near(x, z, AZ.TL).d < 14 || AZ.near(x, z, AZ.E).d < 6)) return true;   /* keep the heads of the stairs clear */
  const N = AZ.NOTCH; if (x > N.x0 - 3 && x < N.x1 + 14 && z > N.z0 - 3 && z < N.z1 + 3) return true;   /* the garage cut */
  const C = AZ.CORR; if (Math.abs(x - C.x) < C.w / 2 + 1.5 && z < C.z0 + 1 && z > C.z1 - 1 || AZ.back(x, z, kind === 'tree' ? 1.6 : .8)) return true;
  for (const p2 of AZ_PAVS) if (Math.hypot(x - p2[0], z - p2[1]) < 6) return true;
  return false;
}
/* the two lakeside pavilions: near A5, and where the path from the bridge meets the north road near LY5 */
const AZ_PAVS = [[306, 53, '湖边亭', '芙蓉湖南岸、A5 后面的小亭子，六根红柱子，坐在里面能看到整片湖和芙蓉桥。'],
  [259, -113, '桥头亭', '芙蓉桥北头、靠 LY5 那个路口的小亭子。从宿舍去教学楼的人常在这里等同学。']];

/* ---------- building it (called once from js/42-gate.js, after lateColsSwap, when every block, tree and prop is in place) ---------- */
const azCars = [];   /* cars parked by the builders below, [kind, colour, x, z, heading]: made once the frame is closed, they keep their own place */
function azBuild(){
  if (AZ.built) return; AZ.built = true;
  inFrame(CF.A, azBuildIn, AZ_BASE);
  for (const [k, col, x, z, h] of azCars) makeCar(k, col, ...CF.A.to(x, z), h + CF.A.ry);
  /* black-hole mode plays on a flat campus: put everything back down (and up again after) */
  { const base = updateOutskirts; updateOutskirts = function(dt, T){ base(dt, T); azSyncFlat(); azFountain(dt); }; }
  /* markers, labels and coins placed at y ≈ 0 by other files: kept on the ground, right before each render */
  { const r0 = renderer.render.bind(renderer); renderer.render = function(s, c){ if (s === scene){ azFollow(); campusCull(c); } return r0(s, c); }; }
}
function azBuildIn(){
  const {H, SD, FB, TL, R, NOTCH, FLIGHTS, WALLS} = AZ;
  /* ---- the ground: one vertex-coloured mesh on a 2 m grid (grass; everything paved is laid over it), with a hole over the garage bay ---- */
  /* the blocks standing on the top hide the ground under them: those cells are left out (a box per block, shrunk a little) */
  /* the stands: u ranges of the four blocks of seats, and the stairs between them (one in line with each block's plaza, the wide one on the axis) */
  const ST = AZ.ST;
  const onStands = (x, z) => { if (z < 140) return false; const [u, d] = AZ.arcUV(x, z); return u > ST.u0 - .5 && u < ST.u1 + .5 && d > AZ.ST0 - 1 && d < AZ.ST1 + 1; };
  const inStands = (x, z) => { if (z < 140) return false; const [u, d] = AZ.arcUV(x, z); return u > ST.u0 && u < ST.u1 && d > AZ.ST0 + .2 && d < AZ.ST1 - .2; };   /* well under the tiers there: it must not show between them */
  const onProm = (x, z) => { if (z < 140) return false; const [u, d] = AZ.arcUV(x, z); return u > AZ.FU0 && u < AZ.FU1 && Math.abs(d) < AZ.PW - .3; };
  const blocks = structures.filter(st => /^A[1-5]/.test(st.info && st.info.name || '')), under = [];
  for (const st of blocks) for (const c of st.cols) if (!c.t && !c.dead && c.hx > 6) under.push(c);
  const hidden = (lx, lz) => { const [x, z] = CF.A.to(lx, lz); return under.some(c => { const dx = x - c.cx, dz = z - c.cz; return Math.abs(dx * c.c - dz * c.s) < c.hx - 1.2 && Math.abs(dx * c.s + dz * c.c) < c.hz - 1.2; }); };
  /* the top is lawn, except round the blocks and in front of them, where the granite runs from the porch to the head of the stairs */
  const AB = blocks.map(st => { const g = st.groups[0], [x, z] = CF.A.from(g.position.x, g.position.z), ry = g.rotation.y - CF.A.ry; return {x, z, c:Math.cos(ry), s:Math.sin(ry), hw:st.info.wd > 60 ? 42 : 28, hd:st.info.wd > 60 ? 34.5 : 28, porch:st.info.wd > 60 ? 9 : 4, W:st.info.wd > 60 ? 46 : 20}; });
  { const C = XQ.tier ? 2 : 3, x0 = AZ.BOX.x0, z0 = AZ.BOX.z0, nx = Math.ceil((AZ.BOX.x1 - x0) / C) + 1, nz = Math.ceil((AZ.BOX.z1 - z0) / C) + 1;   /* 3 m cells on 流畅 */
    const Y = new Float32Array(nx * nz), CV = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++){ const x = x0 + i * C, z = z0 + j * C, k = j * nx + i; Y[k] = AZ.gnd(x, z); CV[k] = AZ.cover(x, z) > .02 ? 1 : 0; }
    const pos = [], col = [], nor = [], idx = [], map = new Int32Array(nx * nz).fill(-1), ex = CF.A.to(1, 0), e0 = CF.A.to(0, 0), ca = ex[0] - e0[0], sa = ex[1] - e0[1];
    const N = NOTCH, hole = (x, z) => x > N.x0 && x < N.x1 && z > N.z0 && z < N.z1;   /* the garage cut */
    const v = k => {
      if (map[k] >= 0) return map[k];
      const i = k % nx, j = (k - i) / nx, x = x0 + i * C, z = z0 + j * C;
      /* under a flight of steps the slope lies a little lower: it used to touch every inner corner and showed as a strip of grass on each step */
      const stair = FLIGHTS.some(f => { const u = (x - f.x) * f.tx + (z - f.z) * f.tz, s = (x - f.x) * f.nx + (z - f.z) * f.nz; return Math.abs(u) < f.W / 2 + .45 && s > -.1 && s < SD + .1; }) || onStands(x, z);
      map[k] = pos.length / 3; pos.push(x, Y[k] + (inStands(x, z) ? -.42 : stair ? -.09 : onProm(x, z) ? -.08 : onRoad(...CF.A.to(x, z), -.5) ? -.16 : onRoad(...CF.A.to(x, z), .6) ? -.04 : .03), z);
      /* colour and light go over into the campus ground round it without an edge (js/10-world.js). gx, gz: that ground's slope, turned into this frame */
      const t = campusLand.userData.shade(...CF.A.to(x, z)), w = AZ.cover(x, z), hx = t[3] * ca + t[4] * sa, hz = t[4] * ca - t[3] * sa, at = (a, b) => Y[Math.max(0, Math.min(nz - 1, j + b)) * nx + Math.max(0, Math.min(nx - 1, i + a))];
      const gx = hx + ((at(1, 0) - at(-1, 0)) / 2 / C - hx) * w, gz = hz + ((at(0, 1) - at(0, -1)) / 2 / C - hz) * w, l = Math.hypot(gx, 1, gz);
      nor.push(-gx / l, 1 / l, -gz / l); col.push(t[0], t[1], t[2]); return map[k];
    };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++){
      const a = j * nx + i, b = a + 1, cc = a + nx, d = cc + 1;
      if (!CV[a] && !CV[b] && !CV[cc] && !CV[d]) continue;   /* the rest is the campus ground (js/10-world.js) */
      const xm = x0 + (i + .5) * C, zm = z0 + (j + .5) * C;
      const hc = C / 2; if (hole(xm - hc, zm - hc) || hole(xm + hc, zm - hc) || hole(xm - hc, zm + hc) || hole(xm + hc, zm + hc)) continue;
      if (hidden(xm - C / 2, zm - C / 2) && hidden(xm + C / 2, zm - C / 2) && hidden(xm - C / 2, zm + C / 2) && hidden(xm + C / 2, zm + C / 2)) continue;
      idx.push(v(a), v(cc), v(b), v(b), v(cc), v(d));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const gm = regWet(M('#ffffff', {vertexColors:true, roughness:.92}), .55); gfxDetail(gm, gfxTex.grass, 1 / 3.2, 1 / 47, 1); gfxDefine(gm, 'XQ_DETAIL', XQ.cfg.detail); AZ.grassMat = gm;   /* the same blades and patches as the lawns round it (js/18-gfx.js) */
    const m = new THREE.Mesh(g, gm); m.receiveShadow = true; m.renderOrder = 5; scene.add(m); AZ.meshes.push(m);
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
        gatePools.push([pp[0], .1 + F, pp[2] + 1.5, 6, true]); AZ.cols.push(addBox(pp[0], pp[2], .9, .9, 0));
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
    for (const s of [-1, 1]) for (let z = arcZ(AZ_AX) + ST1 + 1, k = 0; z < 251; z += 1.5, k++){ const x0 = AZ_AX + s * 4.4, x1 = AZ_AX + s * 7.4, z1 = z + 1.36, y0 = AZ.gnd(AZ_AX, z) + .06, y1 = AZ.gnd(AZ_AX, z1) + .06;
      flat.push(quadGeo([x0, y1, z1], [x1, y1, z1], [x1, y0, z], [x0, y0, z], k % 2 ? '#cfcbc1' : '#c6c2b8')); }
    { const fm = new THREE.Mesh(geoMerge(flat), regWet(flatMat('#ffffff', 7, {vertexColors:true, roughness:.88}), .4)); fm.receiveShadow = true; scene.add(fm); }
    /* red-brick paths up between A3 and its neighbours, from the promenade to the road along the lake */
    const drape = (line, w, col) => { let run = 0; for (let i = 0; i < line.length - 1; i++){ const [x0, z0] = line[i], [x1, z1] = line[i + 1], l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l, nz = (x1 - x0) / l, m = Math.ceil(l / 1.5);
      for (let k = 0; k < m; k++) for (const [o0, o1, edge] of [[-w / 2 - .25, -w / 2, 1], [-w / 2, 0, 0], [0, w / 2, 0], [w / 2, w / 2 + .25, 1]]){ const P3 = (t, o) => { const x = x0 + (x1 - x0) * t + nx * o, z = z0 + (z1 - z0) * t + nz * o; return [x, AZ.gnd(x, z) + .13, z]; };
        q(P3(k / m, o0), P3(k / m, o1), P3((k + 1) / m, o1), P3((k + 1) / m, o0), edge ? '#c8c2b5' : col[(k + (o0 < 0 ? 1 : 0)) % 2], UPV); } } };
    /* granite round every block (slabs of about 2 m, only where the ground is the level top), and from the porch to the head of the stairs */
    const SL = ['#c9c5bb', '#c3bfb5', '#cdc9c0', '#bfbbb0'], slabs = (b, x0, x1, z0, z1, n) => { const nx = Math.max(1, Math.round((x1 - x0) / 2.2)), nz = Math.max(1, Math.round((z1 - z0) / 2.2)), W = (lx, lz) => [b.x + lx * b.c + lz * b.s, H + .05 + n * .005, b.z - lx * b.s + lz * b.c];
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++){ const xa = x0 + (x1 - x0) * i / nx, xb = x0 + (x1 - x0) * (i + 1) / nx, za = z0 + (z1 - z0) * j / nz, zb = z0 + (z1 - z0) * (j + 1) / nz, C4 = [W(xa, za), W(xb, za), W(xb, zb), W(xa, zb)];
        if (C4.every(c => AZ.raw(c[0], c[2]) > H - .02)) q(...C4, SL[(hash2(i * 3 + 1, j * 7 + 2 + n) * 4) | 0], UPV); } };
    for (const b of AB){ const e = 3.2; slabs(b, -b.hw - e, b.hw + e, b.hd - 5, b.hd + e, 0); for (const s of [-1, 1]) slabs(b, s > 0 ? b.hw - 3 : -b.hw - e, s > 0 ? b.hw + e : -b.hw + 3, -b.hd - e, b.hd - 5, 1); slabs(b, -b.W / 2, b.W / 2, b.hd + e, b.hd + e + 13, 2); }
    /* the promenade: rows of pale slabs between two darker bands, following the arc (its ends, where it ramps down, stay the plain road strip) */
    { const m = Math.round((AZ.FU1 - AZ.FU0) / 3), rows = [[-6, -5.4, 1], [-5.4, -2.7, 0], [-2.7, 0, 0], [0, 2.7, 0], [2.7, 5.4, 0], [5.4, 6, 1]];
      for (let k = 0; k < m; k++){ const a = AZ.FU0 + (AZ.FU1 - AZ.FU0) * k / m, b = AZ.FU0 + (AZ.FU1 - AZ.FU0) * (k + 1) / m; rows.forEach(([d0, d1, dk], r) => q(pt(a, d0, H1 + .06), pt(b, d0, H1 + .06), pt(b, d1, H1 + .06), pt(a, d1, H1 + .06), dk ? '#a29d93' : SL[(hash2(k * 5 + r, r * 11 + 3) * 4) | 0], UPV)); } }
    AZ.PATHS.forEach(l => drape(l, 4.6, ['#a9604a', '#a35b46'])); drape(AZ.WALK, 3, ['#a9604a', '#a35b46']);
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
  /* the garage is drawn with its mouth to the north (-z) at (0, 0) and then turned to face east, down the slope: gm2 gives the place of a point of that drawing */
  const gm2 = (x, z) => [NOTCH.x1 - z, NOTCH.z0 + x];
  /* a wall run and its collider (the whole run) */
  const wallWithCol = (a, b, inside) => {
    wallRun(a, b, inside, pt => Math.max(0, AZ.gnd(...gm2(pt[0], pt[2]))), null);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, o = -.1 * inside;
    AZ.cols.push(addBox(...gm2((a[0] + b[0]) / 2 - tz * o, (a[1] + b[1]) / 2 + tx * o), l / 2 + .3, .75, Math.atan2(-tz, tx) - Math.PI / 2));
  };
  for (const w of WALLS) for (let i = 0; i < w.pts.length - 1; i++) wallWithCol(w.pts[i], w.pts[i + 1], w.inside);
  /* ---- the garage: a sunken drive cut into the back slope behind A5, off the lake ring road. Granite walls either side and at the back (they rise with the
     slope, with a parapet where the drop is over a metre); in the back wall the portal to the car park under the blocks, a light strip, the sign over it;
     a raised barrier; three bays along the west wall with two cars in them; a sign by the road ---- */
  { const i0 = P2.length, l0 = lamps.length, xa = 0, xb = NOTCH.z1 - NOTCH.z0, za = 0, zb = NOTCH.x1 - NOTCH.x0, zm = (za + zb) / 2, px = (xa + xb) / 2 + 2;   /* px: the portal sits right of centre, the bays are on the left */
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
    const turn = g => g.rotateY(-Math.PI / 2).translate(NOTCH.x1, 0, NOTCH.z0), sgm = new THREE.Mesh(turn(geoMergeUV([sign.toNonIndexed(), post.toNonIndexed()])), sm); scene.add(sgm); AZ.meshes.push(sgm);
    tbox(P2, .16, 3.6, .16, xb + 1.8, 1.8, za + .6, '#3a3d42');
    for (let k = i0; k < P2.length; k++) turn(P2[k]); for (let k = l0; k < lamps.length; k++) turn(lamps[k]);
    azCars.push(['sedan', '#7f8c8d', ...gm2(xa + 3.1, za + 4.85), 0], ['myvi', '#c0392b', ...gm2(xa + 3.1, za + 7.75), 0]);
    { const p = gm2(px, za + 2); addLabel('地下停车场', p[0], 7.5, p[1], true); }
  }
  /* ---- 连廊 across the two brick paths beside A3, and the granite court behind it (js/09-ablocks.js) ---- */
  rowWalks(); a3Court(); blockBacks();
  /* ---- the pavilions: a hexagonal stone base, six red columns, benches between them, a tiled roof with turned-up corners ---- */
  for (const [x, z, name, desc] of AZ_PAVS){
    const gy = AZ.gnd(x, z), info = {name, tag:'景观', desc}, parts = [], R6 = 3.2, roofC = '#b8462a';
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
    const m = new THREE.Mesh(geoMerge(parts), decoMat); m.position.y = gy; m.castShadow = m.receiveShadow = true; m.userData.info = info; pickables.push(m); scene.add(m);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(.4, .4, .4).translate(x, 3.05, z), gateLampMat); bulb.position.y = gy; scene.add(bulb); for (const g of [m, bulb]) AZ.lifted.push({g, y:gy}); gatePools.push([x, .1 + gy, z, 5]);
    addLabel(name, x, 9, z, true);
  }
  const dm = new THREE.Mesh(geoMerge(P2), decoMat); dm.castShadow = dm.receiveShadow = true; scene.add(dm); AZ.meshes.push(dm);
  const lm = new THREE.Mesh(geoMerge(lamps), gateLampMat); scene.add(lm); AZ.meshes.push(lm);
  azPlant();
  greenA();   /* hedges, shrubs and trees round the blocks and on the slopes, the west wall dressed (js/09-green.js) */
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
/* a mesh with the slope of the land in its own vertices: f(x, y, z) is the height of a vertex when the ground is flat */
function azFlatAs(m, f){ const attr = m.geometry.attributes.position, lift = attr.array.slice(), flat = lift.slice(); for (let i = 0; i < flat.length; i += 3) flat[i + 1] = f(flat[i], flat[i + 1], flat[i + 2]); AZ.roads.push({attr, flat, lift}); }
/* switch the lifted things between the A zone's levels and flat ground (black-hole mode) */
function azSyncFlat(){
  if (AZ.flat === TG.flat) return;
  AZ.flat = TG.flat;
  for (const m of AZ.meshes) m.visible = !AZ.flat; campusFlat.visible = AZ.flat;
  for (const {g, y} of AZ.lifted){ if (g.userData.base) g.userData.base.y += AZ.flat ? -y : y; g.position.y += AZ.flat ? -y : y; }
  for (const r of AZ.roads){ r.attr.array.set(AZ.flat ? r.flat : r.lift); r.attr.needsUpdate = true; }
  for (const c of AZ.cols) c.dead = AZ.flat;
  gatePoolsLay();   /* js/42-gate.js */
}
/* the jets in the pool at the foot of the name stone, outside the gate (js/10-world.js): spray off the top of the arcs, only while someone is near enough to see it */
let azFountAcc = 0;
function azFountain(dt){
  const G = GATE_FRONT, cp = camera.position, zm = (G.pz0 + .35 + G.pz1 - .75) / 2, [fx, fz] = CF.GATE.to(GXO, zm);
  if (Math.abs(cp.x - fx) > 140 || Math.abs(cp.z - fz) > 140){ azFountAcc = 0; return; }
  azFountAcc += dt * 18;
  while (azFountAcc > 1){ azFountAcc--; const a = Math.random() * 6.283, r = .15 + Math.random() * .3; const jx = (((Math.random() * 9) | 0) - 4) * 1.2; spawnPart('dust', fx + jx * CF.GATE.c, 1.35 + GATE_Y, fz + jx * CF.GATE.s, .22, {vx:Math.cos(a) * r, vy:.4 + Math.random() * .6, vz:Math.sin(a) * r, g:9, life:.6, op:.6, grow:.4, color:'#e9f7ff'}); }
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
    if (typeof PICKUPS !== 'undefined') for (const pk of PICKUPS) AZ_FOLLOW.push(pk.m);
  }
  for (const o of AZ_FOLLOW){ if (azTrack(o.position)) o.updateMatrixWorld(true); }
  for (const L of labels) if (!L.abs) azTrack(L.pos);   /* abs: its owner already puts it at a height above the ground (name tags, speech bubbles) */
}
