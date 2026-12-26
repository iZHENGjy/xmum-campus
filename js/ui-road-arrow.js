/* XMUM 校园漫游 · 第 1 章的红箭头沿着马路指
 *
 * 原来的箭头是直线：第一单的取餐点正好在 A3 楼背后，新手照着开会一头撞进门廊、把奶娃甩出去。
 * 新存档第 1 章里坐在车上时（XCh1End.first()），箭头改指「沿路前方 28 米」（优先走马路，绕太远就抄草地，避开楼、树和湖）；目的地近、中间没有楼和湖，就直接指目的地。
 * 其他时候箭头照旧。对外：window.XRoadArrow = {next(px, pz, tx, tz)} → {x, z, left} 或 null，js/50-missions.js 的 updateCompass 用。 */
'use strict';
(() => {
  const g = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch(e){ return d; } };
  const AHEAD = 28, NEAR = 75;
  let path = null, key = '', at = 0;
  const clear = (ax, az, bx, bz, r) => { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 2.5);
    for (let i = 1; i < n; i++){ const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (hitsBuilding(x, z, r) || lakes.some(L => inPoly(x, z, L)) || FENCE.at(x, z, r, true)) return false; } return true; };
  /* the shortest way a car fits through, on a 4 m grid: roads cost 1, grass 1.9, so it keeps to the road unless that is a long way round.
     Cells are looked at only when the search gets there, and remembered (a tree or a wall does not move). */
  const C = 4, X0 = MAP.x0, Z0 = MAP.z0, W = Math.ceil((MAP.x1 - X0) / C), H = Math.ceil((MAP.z1 - Z0) / C);
  let cell = null, onRoad = null, wall = null, wet = null;
  /* the cells on a road, drawn once from the roads (a cell asking every stretch of every road froze the first route for seconds) */
  function start(){
    if (cell) return; cell = new Uint8Array(W * H); onRoad = new Uint8Array(W * H); wall = new Uint8Array(W * H); wet = new Uint8Array(W * H);
    /* walls the same way: every collider marks the cells round it, 1 = closer than 4.5 m, 2 = closer than 2 m (the test of hitsBuilding, js/00-core.js, turned round: asking 710 colliders at every cell took seconds in all) */
    const each = (x0, z0, x1, z1, f) => { for (let v = Math.max(0, Math.floor((z0 - Z0) / C - .5)); v <= Math.min(H - 1, Math.ceil((z1 - Z0) / C)); v++) for (let u = Math.max(0, Math.floor((x0 - X0) / C - .5)); u <= Math.min(W - 1, Math.ceil((x1 - X0) / C)); u++) f(v * W + u, X0 + (u + .5) * C, Z0 + (v + .5) * C); };
    for (const c of colliders){ if (c.dead && !(c.thin && c.thin.down)) continue; const q = (c.t ? c.r : Math.hypot(c.hx, c.hz) + 2) + 4.6;
      each(c.cx - q, c.cz - q, c.cx + q, c.cz + q, (i, x, z) => { if (wall[i] === 2) return; const dx = x - c.cx, dz = z - c.cz, lx = Math.abs(dx * c.c - dz * c.s), lz = Math.abs(dx * c.s + dz * c.c), hit = R => c.t ? dx * dx + dz * dz < (c.r + R) * (c.r + R) : lx < c.hx + R && lz < c.hz + R; if (hit(2)) wall[i] = 2; else if (hit(4.5)) wall[i] = 1; }); }
    for (const L of lakes){ const a = L.map(p => p[0]), b = L.map(p => p[1]); each(Math.min(...a), Math.min(...b), Math.max(...a), Math.max(...b), (i, x, z) => { if (inPoly(x, z, L)) wet[i] = 1; }); }
    for (const r of ROADS_W) if (r.w >= 7 || r.kind === 'road') for (let k = 0; k < r.p.length - 1; k++){ const a = r.p[k], b = r.p[k + 1], h = Math.max(r.w / 2, 3);
      for (let v = Math.max(0, Math.floor((Math.min(a[1], b[1]) - h - Z0) / C)); v <= Math.min(H - 1, Math.floor((Math.max(a[1], b[1]) + h - Z0) / C)); v++) for (let u = Math.max(0, Math.floor((Math.min(a[0], b[0]) - h - X0) / C)); u <= Math.min(W - 1, Math.floor((Math.max(a[0], b[0]) + h - X0) / C)); u++){ const i = v * W + u; if (!onRoad[i] && segDist(cx(i), cz(i), a, b) < h) onRoad[i] = 1; } }
  }
  const cx = i => X0 + (i % W + .5) * C, cz = i => Z0 + ((i / W | 0) + .5) * C;
  function cost(i){   /* 0 = not looked at yet, 255 = blocked, else tenths */
    if (cell[i]) return cell[i];
    const x = cx(i), z = cz(i);
    if (wall[i] === 2 || wet[i] || GR.hit(x, z, 2) || outOfMap(x, z, 2) || FENCE.at(x, z, 2, true)) return cell[i] = 255;   /* the fence counts as whole here: routes keep to the gates */
    const tight = wall[i] || GR.hit(x, z, 4.5);   /* an arcade or a gap barely wider than the car: only when there is no other way */
    if (onRoad[i]) return cell[i] = tight ? 16 : 10;
    return cell[i] = tight ? 90 : 19;
  }
  function open0(x, z){   /* the free cell closest to a point */
    const a = Math.floor((x - X0) / C), b = Math.floor((z - Z0) / C); let best = -1, bd = 1e9;
    for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++){ const u = a + dx, v = b + dz; if (u < 0 || v < 0 || u >= W || v >= H) continue;
      const i = v * W + u, d = Math.hypot(cx(i) - x, cz(i) - z); if (d < bd && cost(i) < 255){ bd = d; best = i; } }
    return best;
  }
  function plan(px, pz, tx, tz){
    start();
    const a = open0(px, pz), b = open0(tx, tz); if (a < 0 || b < 0) return null;
    const D = new Float32Array(W * H).fill(1e9), P = new Int32Array(W * H).fill(-1), heap = [[0, a]]; D[a] = 0;
    const push = e => { let i = heap.length; heap.push(e); while (i){ const q = (i - 1) >> 1; if (heap[q][0] <= e[0]) break; heap[i] = heap[q]; i = q; } heap[i] = e; };
    const pop = () => { const top = heap[0], e = heap.pop(), n = heap.length; if (n){ let i = 0; for (;;){ let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
    const h = i => Math.hypot(cx(i) - cx(b), cz(i) - cz(b)); let ok = false;
    while (heap.length){
      const [f, i] = pop(); if (i === b){ ok = true; break; } if (f > D[i] + h(i) + .01) continue;
      const u = i % W, v = i / W | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++){
        if (!dx && !dz || u + dx < 0 || u + dx >= W || v + dz < 0 || v + dz >= H) continue;
        const j = i + dz * W + dx, c = cost(j); if (c === 255 || (dx && dz && (cost(i + dx) === 255 || cost(i + dz * W) === 255))) continue;
        const d = D[i] + (dx && dz ? C * 1.4142 : C) * c / 10; if (d < D[j] - .001){ D[j] = d; P[j] = i; push([d + h(j), j]); }
      }
    }
    if (!ok) return null;
    const out = [[tx, tz]]; for (let i = b; i >= 0; i = P[i]) out.push([cx(i), cz(i)]); return out.reverse();
  }
  function next(px, pz, tx, tz){
    if (!g(() => driving, null) || !g(() => XCh1End.first(), false)) return null;
    const straight = Math.hypot(tx - px, tz - pz);
    if (straight < NEAR && clear(px, pz, tx, tz, 1.2)) return null;
    const now = performance.now(), k = Math.round(tx) + ',' + Math.round(tz);
    let bi = 0, bd = 1e9;
    const seek = () => { bi = 0; bd = 1e9; if (path) path.forEach((p, i) => { const d = Math.hypot(p[0] - px, p[1] - pz); if (d < bd){ bd = d; bi = i; } }); };
    if (k === key) seek();
    if (k !== key || (bd > 22 && now - at > 1500)){ key = k; at = now; path = g(() => plan(px, pz, tx, tz), null); seek(); }   /* a new place, or you left the road */
    if (!path) return null;
    let i = bi, run = 0, left = bd; while (i < path.length - 1 && run < AHEAD){ run += Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); i++; }
    while (i > bi + 1 && !clear(px, pz, path[i][0], path[i][1], 1.8)) i--;   /* never through a corner: the furthest point you could drive straight to */
    for (let q = bi; q < path.length - 1; q++) left += Math.hypot(path[q + 1][0] - path[q][0], path[q + 1][1] - path[q][1]);
    return {x:path[i][0], z:path[i][1], left};
  }
  /* the length of the way plan() finds, remembered (js/50-missions.js: orders are timed and paid by it) */
  const lens = new Map();
  function dist(ax, az, bx, bz){
    const k = [ax, az, bx, bz].map(Math.round).join(); if (lens.has(k)) return lens.get(k);
    const p = g(() => plan(ax, az, bx, bz), null); let d = 0;
    if (p) for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (lens.size > 400) lens.clear(); lens.set(k, d); return d;
  }
  /* look at the grid a little at a time (3 ms a go while the opening film plays, 1 ms later on), so the first route does not make a phone stutter */
  let w = 0;
  const warm = setInterval(() => {
    if (g(() => mode, '') !== 'naiwa') return;
    start();
    const t = performance.now(); const ms = g(() => XCh1End.first(), false) ? 3 : 1; while (w < cell.length && performance.now() - t < ms){ for (let k = 0; k < 20 && w < cell.length; k++) cost(w++); }
    if (w >= cell.length) clearInterval(warm);
  }, 40);
  window.XRoadArrow = {next, plan, dist};
})();
