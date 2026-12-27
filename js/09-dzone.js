/* XMUM 校园漫游 · D 区宿舍 D1–D5 和 D6 食堂：按真实校园重做（js/10-world.js 调用）
   照学校官网 360° 全景（D 区航拍、D6 正面）和 OpenStreetMap 轮廓建。
   宿舍：四条长短不一的翼从中间的灰色平顶核心筒伸出去；下面五层是白框红砖，最上两层白墙；每条翼一个橙红四坡顶，屋脊上开一道灰色天井，檐下每间房一小块瓦檐。
   D6：两层高的白色圆柱托着二楼的弧形露台，露台和小圆顶边上垂着绿植，上面压一块横着的灰色大平顶，后面是两座红砖塔夹着玻璃中庭。
   平面是真实尺寸（每条翼都照轮廓量）。D4、D2、D3 的门开在真实步道通到的那个凹角，D5、D1 的门是推测的。 */
'use strict';
const DZ = {K:1, FH:3, N:7, Y0:.3, WHITE:'#f1f0ec', WHITE2:'#dddbd4', BRICK:'#ad4a34', ROOF:'#d65f33', FLAT:'#77756f', FLAT2:'#8b8982', DARK:'#2a3036', LEAF:['#5c8a34', '#6a9a3c', '#4e7a2e', '#77a646']};
/* one texture for a whole dorm wall, seven floors high. Columns (of 512): 0–192 four bays of rooms, 192–304 a gable with one window strip, 304–448 the wide gable of the longest wing, 448–512 the stair glazing */
const DZ_U = {room:[0, 192], endA:[192, 304], endB:[304, 448], core:[448, 512]};
const dzMat = (() => {
  const S2 = 512, K = FACADE_PX / 256, F = S2 / DZ.N, D = mkRng(6101), mkC = () => { const c = document.createElement('canvas'); c.width = c.height = S2 * K; const g = c.getContext('2d'); g.scale(K, K); return [c, g]; };
  const [a, g] = mkC(), [b, e] = mkC(); g.fillStyle = DZ.WHITE; g.fillRect(0, 0, S2, S2); e.fillStyle = '#000'; e.fillRect(0, 0, S2, S2);
  const brick = (x, y, w, h) => { g.fillStyle = DZ.BRICK; g.fillRect(x, y, w, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let j = 0; j * 4 < h; j++) for (let i = -1; i * 9 < w; i++){ const t = D(); if (t > .42) continue; g.fillStyle = t < .16 ? '#9c412d' : t < .32 ? '#b9563e' : '#a34531'; g.fillRect(x + i * 9 + (j % 2) * 4.5 + .4, y + j * 4 + .4, 8.2, 3.2); }
    g.fillStyle = 'rgba(40,16,10,.22)'; g.fillRect(x, y, w, 2); g.restore(); };
  const lit = (x, y, w, h, p) => { if (D() > p) return; e.fillStyle = D() < .78 ? '#ffcf8a' : '#e6f1ff'; e.fillRect(x, y, w, h); };
  const pane = (x, y, w, h, p, bars) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#1c2429'); gr.addColorStop(1, '#3a4850'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    if (D() < .4){ g.fillStyle = 'rgba(206,214,208,.3)'; g.fillRect(x, y, w * (.3 + D() * .3), h); }
    lit(x, y, w, h, p); g.fillStyle = '#15191c'; e.fillStyle = '#000'; for (let k = 1; k < bars; k++){ g.fillRect(x + w * k / bars - .5, y, 1, h); e.fillRect(x + w * k / bars - .5, y, 1, h); } };
  const rail = (x, y, w, h) => { g.fillStyle = '#191d20'; g.fillRect(x, y, w, h); g.fillStyle = '#3d444a'; for (let i = 1; i < w; i += 2.4) g.fillRect(x + i, y + 1.5, .9, h - 3); e.fillStyle = 'rgba(0,0,0,.75)'; e.fillRect(x, y, w, h); };
  for (let f = 0; f < DZ.N; f++){
    const y = S2 - (f + 1) * F, red = f < 5, h = F - 8;   /* the white band of the next floor covers the top 8 px */
    if (red){ brick(0, y + 8, 192, h); }
    for (let k = 0; k < 4; k++){ const x = k * 48; g.fillStyle = red ? DZ.WHITE2 : '#d3d1ca'; g.fillRect(x + 3, y + 8, 1.5, h);
      pane(x + 5, y + 13, 16, h - 5, .42, 2); g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(x + 5, y + 13, 16, 5); g.fillRect(x + 5, y + 13, 2.4, h - 5); rail(x + 4, y + F - 25, 18, 25);
      g.fillStyle = red ? DZ.WHITE2 : '#c9c7c0'; g.fillRect(x + 29, y + 24, 13, 17); pane(x + 30, y + 25, 11, 15, .25, 1); }
    /* gable A: brick panels in white frames, one strip of windows a little off the middle */
    if (red){ brick(202, y + 8, 38, h); brick(264, y + 8, 30, h); }
    if (f){ pane(245, y + 12, 14, h - 4, .4, 2); rail(245, y + F - 26, 14, 26); }
    else { g.fillStyle = '#8d9290'; g.fillRect(244, y + 20, 16, F - 20); g.fillStyle = '#5b6163'; for (let i = 1; i < 16; i += 2.6) g.fillRect(244 + i, y + 21, 1.1, F - 21); }
    /* gable B: two glazed balconies, two windows with brick between them */
    if (red){ brick(310, y + 8, 15, h); brick(330, y + 8, 13, h); brick(397, y + 8, 21, h); brick(424, y + 8, 18, h); }
    for (const x of [348, 372]){ pane(x, y + 11, 18, h - 3, .4, 2); rail(x, y + F - 26, 18, 26); } g.fillStyle = DZ.WHITE2; g.fillRect(398, y + 21, 19, 25); pane(399, y + 22, 17, 23, .35, 2); pane(420, y + 24, 8, 20, .2, 1);
    /* the stairs and lobbies: a white grid of dark glass */
    pane(451, y + 10, 27, h - 4, .75, 3); pane(482, y + 10, 27, h - 4, .75, 3); g.fillStyle = '#4b5359'; g.fillRect(451, y + F * .56, 58, 1.4); e.fillStyle = '#000'; e.fillRect(451, y + F * .56, 58, 1.4);
  }
  /* grime at the foot, shade under the eaves */
  const top = g.createLinearGradient(0, 0, 0, 34); top.addColorStop(0, 'rgba(60,48,40,.4)'); top.addColorStop(1, 'rgba(60,48,40,0)'); g.fillStyle = top; g.fillRect(0, 0, S2, 34);
  const ft = g.createLinearGradient(0, S2 - 40, 0, S2); ft.addColorStop(0, 'rgba(50,42,34,0)'); ft.addColorStop(1, 'rgba(50,42,34,.34)'); g.fillStyle = ft; g.fillRect(0, S2 - 40, S2, 40);
  const mk = cv => { const t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO; return t; };
  const m = new THREE.MeshStandardMaterial({map:mk(a), emissiveMap:mk(b), emissive:0xffffff, emissiveIntensity:0, roughness:.85});
  wallMats.push(m); return m;   /* applyTime() lights the windows of everything in wallMats */
})();
let dzPave = null;   /* the brick paving: made in js/10-world.js, where regWet() lives */
/* a flat piece of ground: local points in order round the edge, either way round (it always faces up) */
function dzFlat(list, pts, y, col){
  let ar = 0; for (let i = 0; i < pts.length; i++){ const p = pts[i], q = pts[(i + 1) % pts.length]; ar += p[0] * q[1] - q[0] * p[1]; }
  const L = ar > 0 ? pts.slice().reverse() : pts, v = []; for (let i = 1; i < L.length - 1; i++) for (const q of [L[0], L[i], L[i + 1]]) v.push(q[0], y, q[1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); list.push(geoTint(g, col));
}

/* the five blocks: name, middle in the game, angle of the plan, the real outline as rectangles in metres (x along the block).
   core: the lift and stair block; wings [x0, x1, z0, z1, direction]. The first wing is the longest one.
   porch: which inner corner the door is in; to: the delivery point the path runs to; join: where a mapped footpath begins, the brick path then stops there */
const DZ_DESC = '校内宿舍楼，围着圆形的 D6 食堂，离东门最近。四条长短不一的翼，下面红砖、上面白墙，橙红色的瓦顶。';
const DZ_BLOCKS = [
  {n:'D5', c:[1478, 112], old:-18, a:11.2, core:[-16, 3, -10, 9.5], w:[[3, 45.5, -7.7, 11.4, 'E'], [-39.7, -16, -12.3, 7.4, 'W'], [-18, -3, 9.5, 27.8, 'S'], [-11.9, 4.5, -27.5, -10, 'N']], porch:[1, 1], to:CF.D5.from(307.4, -279.6), join:CF.D5.from(308.8, -277.6)},
  {n:'D4', c:[1468, 212], old:-18, a:7.1, core:[-2, 16, -11.5, 8.5], w:[[-44.9, -2, -9.4, 9.5, 'W'], [16, 38.9, -12.8, 6.3, 'E'], [0, 18, 8.5, 28, 'S'], [-2.3, 12.5, -27.3, -11.5, 'N']], porch:[1, 1], to:CF.D4.from(321.8, -201), join:CF.D4.from(318.9, -211.5)},
  {n:'D2', c:[1720, 212], old:20, a:-17.6, core:[-3, 16, -11.4, 9], w:[[-40.8, -3, -10.7, 9, 'W'], [16, 37.2, -11.4, 6, 'E'], [-2.3, 17.2, 9, 27.9, 'S'], [-3.3, 12, -27.3, -11.4, 'N']], porch:[1, 1], to:CF.D2.from(480, -203), join:CF.D2.from(473.1, -220.6)},
  {n:'D3', c:[1612, 270], old:20, a:-14.6, core:[-14.5, 8, -10.5, 9], w:[[8, 39, -10, 8.4, 'E'], [-35.8, -14.5, -11, 6.8, 'W'], [-15.5, 1, 9, 29, 'S'], [-8.5, 6.5, -27.2, -10.5, 'N']], porch:[-1, 1], to:CF.D3.from(351, -154), join:CF.D3.from(361.2, -157.8)},
  {n:'D1', c:[1740, 292], old:20, a:-18.7, core:[-1.5, 16.5, -12, 10], w:[[-40.4, -1.5, -9.4, 10.2, 'W'], [16.5, 37.8, -12.1, 3.8, 'E'], [-1, 17, 10, 27, 'S'], [-1.3, 13.4, -27.1, -12, 'N']], porch:[-1, 1], to:CF.D1.from(452, -136)}
];
function dzoneBuild(){ DZ_BLOCKS.forEach(B => inFrame(CF[B.n], () => dormBlock(B))); for (const B of DZ_BLOCKS){ if (B.door) B.door = CF[B.n].to(...B.door); } }

function dormBlock(B){
  const [x, z] = P(...B.c), rot = -B.a * D2R, k = DZ.K, YT = DZ.Y0 + DZ.N * DZ.FH, o = {name:B.n, tag:'宿舍', desc:DZ_DESC, floors:DZ.N, minor:true};
  const st = newStruct(o), prev = curStruct; curStruct = st; st.roofColor = DZ.ROOF; st.eatR = 31.7;   /* the reach of the old block: how big a hole has to be to swallow it */
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g); regGroup(st, g);
  const deco = [], W = {p:[], u:[]}, tile = {p:[], u:[]}, glow = [], pave = [], solid = [], rr = mkRng(900 + B.n.charCodeAt(1));
  const loc = (lx, lz) => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)], inv = (wx2, wz2) => { const dx = wx2 - x, dz = wz2 - z; return [dx * Math.cos(rot) - dz * Math.sin(rot), dx * Math.sin(rot) + dz * Math.cos(rot)]; };
  /* a wall from A to B seen from outside (A on the left), textured from region [u0, u1] of dzMat */
  const wall = (ax, az, bx, bz, u0, u1, y1) => { const Q = [[ax, DZ.Y0, az, u0, 0], [bx, DZ.Y0, bz, u1, 0], [bx, y1 || YT, bz, u1, 1], [ax, y1 || YT, az, u0, 1]]; for (const i of [0, 1, 2, 0, 2, 3]){ const q = Q[i]; W.p.push(q[0], q[1], q[2]); W.u.push(q[3] / 512, q[4]); } };
  const tq = (a, b, c, e, ua, ub, uc, ue) => { tile.p.push(...a, ...b, ...c, ...a, ...c, ...e); tile.u.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ue); };
  /* a sloping tiled strip along a side: from (t0..t1) at height y against the wall, out by `out` and down by `drop` */
  const side = (x0, x1, z0, z1, s) => ({S:{a:[x0, z1], d:[1, 0], n:[0, 1], L:x1 - x0}, N:{a:[x1, z0], d:[-1, 0], n:[0, -1], L:x1 - x0}, E:{a:[x1, z1], d:[0, -1], n:[1, 0], L:z1 - z0}, W:{a:[x0, z0], d:[0, 1], n:[-1, 0], L:z1 - z0}})[s];
  const at = (s, t, out) => [s.a[0] + s.d[0] * t + s.n[0] * out, s.a[1] + s.d[1] * t + s.n[1] * out];
  const put = (s, t, y, out, w, h, dp, col, list) => { const [px, pz] = at(s, t, out); tbox(list || deco, s.d[0] ? w : dp, h, s.d[0] ? dp : w, px, y, pz, col); };
  const hood = (s, t0, t1, y, inn, out, drop) => { const A = at(s, t0, inn), C = at(s, t1, inn), E = at(s, t0, out), G = at(s, t1, out), u0 = t0 / TILE_U, u1 = t1 / TILE_U, v = Math.hypot(out - inn, drop) / TILE_V, z2 = [0, 0];
    tq([E[0], y - drop, E[1]], [G[0], y - drop, G[1]], [C[0], y, C[1]], [A[0], y, A[1]], [u0, 0], [u1, 0], [u1, v], [u0, v]); tq([E[0], y - drop - .2, E[1]], [G[0], y - drop - .2, G[1]], [G[0], y - drop, G[1]], [E[0], y - drop, E[1]], z2, z2, z2, z2); };

  /* ---------- the wings ---------- */
  B.w.forEach(([X0, X1, Z0, Z1, dir], wi) => {
    let x0 = X0 * k, x1 = X1 * k, z0 = Z0 * k, z1 = Z1 * k; const ax = dir === 'E' || dir === 'W', nk = 2;   /* nk: the glazed neck between the core and the wing's own roof */
    solid.push([x0, x1, z0, z1]);
    { const i = 1.5, q = ax ? [dir === 'E' ? x0 : x1 - nk, dir === 'E' ? x0 + nk : x1, z0 + i, z1 - i] : [x0 + i, x1 - i, dir === 'S' ? z0 : z1 - nk, dir === 'S' ? z0 + nk : z1];
      for (const s of ax ? ['S', 'N'] : ['E', 'W']){ const S1 = side(...q, s), a = at(S1, 0, 0), b = at(S1, S1.L, 0); wall(a[0], a[1], b[0], b[1], 448, 480); }
      tbox(deco, q[1] - q[0], .5, q[3] - q[2] + .3, (q[0] + q[1]) / 2, YT + .25, (q[2] + q[3]) / 2, DZ.WHITE); tbox(deco, q[1] - q[0], .06, q[3] - q[2] - .5, (q[0] + q[1]) / 2, YT + .53, (q[2] + q[3]) / 2, DZ.FLAT2); }
    if (dir === 'E') x0 += nk; else if (dir === 'W') x1 -= nk; else if (dir === 'S') z0 += nk; else z1 -= nk;
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, root = {E:'W', W:'E', S:'N', N:'S'}[dir];
    tbox(deco, w + 1.5, DZ.Y0, d + 1.5, cx, DZ.Y0 / 2, cz, '#c4c1b9');
    for (let f = 1; f < DZ.N; f++) if (f !== 6) tbox(deco, w + .34, f === 5 ? .5 : .36, d + .34, cx, DZ.Y0 + f * DZ.FH, cz, DZ.WHITE);
    for (const s of ['S', 'N', 'E', 'W']){
      const S1 = side(x0, x1, z0, z1, s), end = s === dir, inner = s === root;
      if (end || inner){
        const r = DZ_U[end && !wi ? 'endB' : 'endA'], a = at(S1, 0, 0), b = at(S1, S1.L, 0); wall(a[0], a[1], b[0], b[1], r[0] + (inner ? 2 : 0), inner ? r[0] + 9 : r[1]);
        if (end){ const u = p => (p - r[0]) / (r[1] - r[0]) * S1.L, ps = wi ? [242.5, 261.5] : [327.5, 345.5, 369, 393.5]; for (const p of ps) put(S1, u(p), (DZ.Y0 + YT) / 2, .1, wi ? .34 : .4, YT - DZ.Y0, .3, DZ.WHITE); }
      } else {
        /* four bays of rooms repeat along the wall: a recessed balcony behind a black rail, a small window under a white ledge */
        const nb = Math.max(2, Math.round(S1.L / 3)), bw = S1.L / nb, k0 = (rr() * 4) | 0;
        for (let i = 0; i < nb; i++){
          const a = at(S1, i * bw, 0), b = at(S1, (i + 1) * bw, 0), c = (i + k0) % 4; wall(a[0], a[1], b[0], b[1], c * 48, c * 48 + 48);
          for (let f = 0; f < DZ.N; f++){ const y = DZ.Y0 + f * DZ.FH;
            if (f) put(S1, (i + .27) * bw, y + .62, .16, bw * .37, .85, .2, '#1d2124'); if (f < 6) put(S1, (i + .74) * bw, y + 2.28, .24, bw * .34, .12, .5, DZ.WHITE); }
          put(S1, (i + .05) * bw, YT - DZ.FH, .32, .2, DZ.FH * 2, .7, DZ.WHITE); hood(S1, (i + .02) * bw, (i + .6) * bw, YT + .35, -.1, .95, .42);
        }
        put(S1, S1.L - .1, YT - DZ.FH, .22, .2, DZ.FH * 2, .5, DZ.WHITE);
      }
      if (end) hood(S1, -.9, S1.L + .9, YT + .35, -.1, .95, .42);
    }
    for (const p of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]){ if ((dir === 'E' && p[0] === x0) || (dir === 'W' && p[0] === x1) || (dir === 'S' && p[1] === z0) || (dir === 'N' && p[1] === z1)) continue; tbox(deco, .55, YT - DZ.Y0, .55, p[0] - Math.sign(p[0] - cx) * .16, (DZ.Y0 + YT) / 2, p[1] - Math.sign(p[1] - cz) * .16, DZ.WHITE); }
    /* the roof: four tiled slopes up to a slot in the ridge (a grey sunken strip in a white kerb) */
    tbox(deco, w + .2, .3, d + .2, cx, YT + .12, cz, '#57504a');
    const half = Math.min(w, d) / 2 - .25, sl = wi < 2 ? 1.35 : 1.25, run = half - sl, H = run * .5, ex = w / 2 - .25, ez = d / 2 - .25, ix = Math.max(sl, ex - run), iz = Math.max(sl, ez - run), y0 = YT + .3, y1 = y0 + H, V = Math.hypot(run, H) / TILE_V;
    const O = [[cx - ex, cz + ez], [cx + ex, cz + ez], [cx + ex, cz - ez], [cx - ex, cz - ez]], I = [[cx - ix, cz + iz], [cx + ix, cz + iz], [cx + ix, cz - iz], [cx - ix, cz - iz]];
    for (let i = 0; i < 4; i++){ const j = (i + 1) % 4, q = (p, y) => [p[0], y, p[1]], m = i % 2 ? 1 : 0, U = p => (m ? p[1] : p[0]) / TILE_U; tq(q(O[i], y0), q(O[j], y0), q(I[j], y1), q(I[i], y1), [U(O[i]), 0], [U(O[j]), 0], [U(I[j]), V], [U(I[i]), V]);
      deco.push(geoTint(rodGeo(.16, .16, [O[i][0], y0 + .04, O[i][1]], [I[i][0], y1 + .04, I[i][1]], 4).toNonIndexed(), '#c24f28')); }
    tbox(deco, ix * 2 + .1, .04, iz * 2 + .1, cx, y1 - .12, cz, DZ.FLAT); for (const s of [-1, 1]){ tbox(deco, ix * 2 + .5, .5, .3, cx, y1 + .05, cz + s * iz, DZ.WHITE); tbox(deco, .3, .5, iz * 2 + .5, cx + s * ix, y1 + .05, cz, DZ.WHITE); }
  });

  /* ---------- the core: stairs and lifts behind a white grid of glass, grey flat roofs, brick lift towers, a waffled skylight ---------- */
  { const [x0, x1, z0, z1] = B.core.map(v => v * k), w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; solid.push([x0, x1, z0, z1]);
    for (const s of ['S', 'N', 'E', 'W']){ const S1 = side(x0, x1, z0, z1, s), n = Math.max(1, Math.round(S1.L / 2.6)); for (let i = 0; i < n; i++){ const a = at(S1, S1.L * i / n, 0), b = at(S1, S1.L * (i + 1) / n, 0); wall(a[0], a[1], b[0], b[1], 448 + (i % 2) * 32, 480 + (i % 2) * 32); } }
    for (let f = 1; f < DZ.N; f++) tbox(deco, w + .3, .4, d + .3, cx, DZ.Y0 + f * DZ.FH, cz, DZ.WHITE);
    tbox(deco, w + .3, .5, d + .3, cx, YT + .2, cz, DZ.WHITE); tbox(deco, w - .5, .06, d - .5, cx, YT + .48, cz, DZ.FLAT2);
    /* raised parapet: brick outside, white cap */
    for (const s of [-1, 1]){ tbox(deco, w + .3, 1.5, .35, cx, YT + 1.1, cz + s * (d / 2 - .02), DZ.BRICK); tbox(deco, .35, 1.5, d + .3, cx + s * (w / 2 - .02), YT + 1.1, cz, DZ.BRICK); tbox(deco, w + .5, .22, .5, cx, YT + 1.95, cz + s * (d / 2 - .02), DZ.WHITE); tbox(deco, .5, .22, d + .5, cx + s * (w / 2 - .02), YT + 1.95, cz, DZ.WHITE); }
    const box3 = (bw, bd, bx, bz, h, col) => { tbox(deco, bw, h, bd, bx, YT + .4 + h / 2, bz, col); tbox(deco, bw + .3, .5, bd + .3, bx, YT + .4 + h, bz, DZ.WHITE); tbox(deco, bw - .4, .06, bd - .4, bx, YT + .67 + h, bz, DZ.FLAT); };
    box3(w * .34, d * .3, cx - w * .24, cz - d * .26, 3.5, DZ.WHITE); box3(w * .38, d * .34, cx + w * .2, cz + d * .22, 3.1, DZ.BRICK); box3(w * .26, d * .24, cx + w * .27, cz - d * .3, 2.4, DZ.WHITE);
    { const sw = w * .4, sd = d * .4, sx = cx - w * .22, sz = cz + d * .2, y = YT + 1.7; tbox(deco, sw, 1.3, sd, sx, y - .65, sz, DZ.WHITE2); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) tbox(deco, sw / 5 - .28, .22, sd / 5 - .28, sx + sw * ((i + .5) / 5 - .5), y + .08, sz + sd * ((j + .5) / 5 - .5), '#c9cdce'); }
  }

  /* ---------- the way in: a door in the inner corner under a flat white canopy, two steps, a brick path to the delivery point, planters ---------- */
  const wingS = B.w[2].map(v => v * k), longer = B.w.find(q => q[4] === (B.porch[0] > 0 ? 'E' : 'W')).map(v => v * k), sx = B.porch[0], qx = sx > 0 ? wingS[1] : wingS[0], qz = longer[3], to = inv(...(B.join || B.to));
  { const px = qx + sx * 2.3, pz = qz + 2.3;
    tbox(deco, 4.6, .3, 4.6, px, .15, pz, '#cfccc4'); tbox(deco, 5.3, .16, 5.3, px + sx * .35, .08, pz + .35, '#b4b1a9');
    tbox(deco, 4.9, .3, 4.9, px, 3.35, pz, DZ.WHITE); tbox(deco, 5.2, .14, 5.2, px, 3.56, pz, DZ.WHITE2); tbox(deco, .34, 3.1, .34, px + sx * 2, 1.75, pz + 2, DZ.WHITE);
    /* double doors on the wing's side, a notice board on the other */
    tbox(deco, .16, 2.7, 3.2, qx + sx * .1, 1.65, pz, DZ.WHITE); for (const s of [-1, 1]) tbox(glow, .12, 2.35, 1.35, qx + sx * .2, 1.5, pz + s * .72, '#3c4c56'); tbox(deco, .06, 1.1, .06, qx + sx * .3, 1.4, pz, '#c9c9c4');
    tbox(deco, 2.4, 1.3, .12, px, 1.9, qz + .1, '#6f3a2a'); tbox(deco, 2.1, 1, .06, px, 1.9, qz + .18, '#e9e2cf'); for (let i = 0; i < 4; i++) tbox(deco, .38, .5, .03, px - .75 + i * .5, 1.92 + (i % 2) * .12, qz + .22, ['#d9543c', '#f0c14b', '#4c8bb5', '#6aa25a'][i]);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .5), plaqueMat(B.n)); pl.position.set(px, 3.36, pz + 2.47); g.add(pl); pl.userData.info = o; pickables.push(pl);
    /* the path: straight out of the porch, one mitred bend (round the end of the wing if the point is on its other side), then to a little way past the point. Pale kerbs on both edges, the far end left open for a campus path to join */
    const bend = B.join ? [(px + sx * .2 + to[0]) / 2, (pz + 2.6 + to[1]) / 2] : [px + sx * .2, sx * (to[0] - qx) < 0 ? to[1] : Math.max(pz + 4.2, Math.min(to[1], pz + 7))], PW = 1.7, BR = ['#9c5642', '#98533f', '#a15a46'];
    { const u = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; }, p0 = [px + sx * .2, pz + 2.6], d0 = u(p0, bend), d1 = u(bend, to), p2 = [to[0] + d1[0] * (B.join ? 0 : 1.8), to[1] + d1[1] * (B.join ? 0 : 1.8)];
      const m = [-d0[1] - d1[1], d0[0] + d1[0]], ml = Math.hypot(...m) || 1, mk2 = Math.min(1.8, 2 / ml), M = [m[0] / ml * mk2, m[1] / ml * mk2], N0 = [-d0[1], d0[0]], N1 = [-d1[1], d1[0]], rows = [];
      const leg = (a, na, b2, nb) => { const n = Math.max(1, Math.round(Math.hypot(b2[0] - a[0], b2[1] - a[1]) / 1.6)); for (let i = rows.length ? 1 : 0; i <= n; i++){ const t = i / n, mix = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; rows.push([mix(a, b2), mix(na, nb)]); } };
      leg(p0, N0, bend, M); leg(bend, M, p2, N1);
      const o2 = ([p, n], q) => [p[0] + n[0] * q, p[1] + n[1] * q];
      for (let i = 0; i < rows.length - 1; i++){ const A = rows[i], C = rows[i + 1]; dzFlat(pave, [o2(A, -PW), o2(A, PW), o2(C, PW), o2(C, -PW)], .062, BR[(rr() * 3) | 0]); for (const q of [-PW, PW]) dzFlat(pave, [o2(A, q - .12), o2(A, q + .12), o2(C, q + .12), o2(C, q - .12)], .07, '#d5d1c7'); } }
    /* planters either side of the steps */
    for (const [bx, bz, bw, bd] of [[px + sx * 4.4, qz + 1.1, 3, 1.2], [qx + sx * 1, pz + 5.4, 1.2, 3.2]]){ if (Math.hypot(bx - bend[0], bz - bend[1]) < 1.9) continue; tbox(deco, bw, .5, bd, bx, .25, bz, '#d8d4ca'); const n = 4; for (let i = 0; i < n; i++){ const t = (i + .5) / n - .5; deco.push(geoTint(new THREE.IcosahedronGeometry(.52 + rr() * .16, 0).translate(bx + (bw > bd ? t * (bw - .5) : 0), .78, bz + (bd > bw ? t * (bd - .5) : 0)), DZ.LEAF[(rr() * 4) | 0])); } }
    const [cx, cz] = loc(px + sx * .4, pz + .4); GRAND_FRONTS.push({x:cx, z:cz, w:5, d:-4, rot, depth:6});   /* nothing may stand in the porch */
    B.door = loc(px, pz);
  }

  /* ---------- meshes ---------- */
  const parts = [], mk = (geo, mat, sh) => { const m = new THREE.Mesh(geo, mat); m.castShadow = sh !== false; m.receiveShadow = true; g.add(m); parts.push(m); return m; };
  const uvGeo = q => { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); ge.computeVertexNormals(); return ge; };
  mk(uvGeo(W), dzMat); mk(geoMerge(deco), decoMat); mk(uvGeo(tile), roofMat(DZ.ROOF)); mk(geoMerge(glow), LY3_GLASS, false); mk(geoMerge(pave), dzPave, false);
  parts.forEach(m => { m.userData.info = o; pickables.push(m); });
  /* info.spawn keeps the delivery point (js/50-missions.js frontPoint) exactly where it was */
  infos.push(o); Object.assign(o, {wx:x, wz:z, wd:B.w[0][3] * k * 2, wrot:rot, spawn:[B.to[0], B.to[1], Math.atan2(B.to[0] - x, B.to[1] - z)], _reg:true});
  /* ---------- solid: one box per wing and one for the core. While the scenery is scattered the two boxes of the old cross stand in ---------- */
  const gr = -B.old * D2R, gh = [[S(100), S(24)], [S(24), S(50)]];
  solid.forEach(([x0, x1, z0, z1], i) => { const [cx, cz] = loc((x0 + x1) / 2, (z0 + z1) / 2), c = addBox(cx, cz, (x1 - x0) / 2 + .35, (z1 - z0) / 2 + .35, rot); c.dead = true; LATE_COLS.push([c, i < 2 ? addBox(x, z, gh[i][0] / 2 + .7, gh[i][1] / 2 + .7, gr) : undefined, st]);
    addFp({t:0, x:cx, z:cz, w:x1 - x0, d:z1 - z0, rot}); });
  addLabel(B.n, x, YT + 11, z, true);
  curStruct = prev;
}

/* ---------- D6 食堂. Local frame: +z is the front, facing the main building (south-west) ---------- */
function d6Build(){
  const [x, z] = P(1610, 175), rot = -43 * D2R, info = {name:'D6 食堂', tag:'食堂', desc:'D 区正中的圆形食堂，三层。正面一圈两层高的白色圆柱，二楼是弧形露台，露台和屋檐边上垂着绿植，上面压着一块横着的大平顶。', floors:3, wx:x, wz:z, wd:60, wrot:rot};
  const st = newStruct(info), prev = curStruct; curStruct = st; st.roofColor = '#e4e2dc'; st.eatR = 28.5;
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g); regGroup(st, g);
  const D = [], G2 = [], pave = [], rr = mkRng(6606), WH = '#f0efeb', WH2 = '#dcdad4', CON = '#85837d', RIB = '#b7b3a9', HAIR = '#23292d';
  const loc = (lx, lz) => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)];
  const at = (R, a, y, zc) => [Math.sin(a) * R, y, (zc || 0) + Math.cos(a) * R];   /* a = 0 straight to the front */
  const both = (l, a, b, c, e, col) => l.push(quadGeo(a, b, c, e, col), quadGeo(e, c, b, a, col));
  /* a curved wall band; a flat ring or disc; both between angles -A..A round (0, zc) */
  const band = (l, R, A, y0, y1, col, zc, n) => { n = n || 30; for (let i = 0; i < n; i++){ const a0 = -A + 2 * A * i / n, a1 = -A + 2 * A * (i + 1) / n; both(l, at(R, a0, y0, zc), at(R, a1, y0, zc), at(R, a1, y1, zc), at(R, a0, y1, zc), typeof col === 'function' ? col(i) : col); } };
  const ring = (l, R0, R1, A, y, col, zc, n) => { n = n || 30; for (let i = 0; i < n; i++){ const a0 = -A + 2 * A * i / n, a1 = -A + 2 * A * (i + 1) / n; both(l, at(R0, a0, y, zc), at(R1, a0, y, zc), at(R1, a1, y, zc), at(R0, a1, y, zc), col); } };
  const lens = (l, R, A, y, col, zc) => { const n = 30; for (let i = 0; i < n; i++){ const p = at(R, -A + 2 * A * i / n, y, zc), q = at(R, -A + 2 * A * (i + 1) / n, y, zc), zb = at(R, A, y, zc)[2]; both(l, [p[0], y, zb], p, q, [q[0], y, zb], col); } };
  const col = (R, a, r, y0, y1, zc) => { const p = at(R, a, 0, zc); D.push(geoTint(new THREE.CylinderGeometry(r, r, y1 - y0, 10, 1, true).translate(p[0], (y0 + y1) / 2, p[2]).toNonIndexed(), WH)); return p; };
  const stripes = (l, half, z0, z1, y) => { let i = 0; for (let v = z0; v < z1 - .4; v += 1.15, i++) if (i % 3 === 0){ const w = half(v + .55); if (w > .8) l.push(geoTint(new THREE.PlaneGeometry(w * 2, 1.05).rotateX(-Math.PI / 2).translate(0, y, v + .55).toNonIndexed(), i % 2 ? '#7f8286' : '#8f9194')); } };
  /* trailing plants along a curved edge */
  const hedge = (R, A, y, zc, s) => { const n = Math.round(2 * A * R / .85); for (let i = 0; i <= n; i++){ const a = -A + 2 * A * i / n, p = at(R + (rr() - .5) * .25, a, 0, zc), q = s * (.8 + rr() * .5); D.push(geoTint(new THREE.IcosahedronGeometry(.62 * q, 0).scale(1, .8, 1).rotateY(rr() * 3).translate(p[0], y + rr() * .16, p[2]).toNonIndexed(), DZ.LEAF[(rr() * 4) | 0]));
    if (rr() < .6) D.push(geoTint(new THREE.ConeGeometry(.3 * q, 1 + rr() * .7, 4).rotateX(Math.PI).translate(p[0] * 1.012, y - .55, zc + (p[2] - zc) * 1.012).toNonIndexed(), DZ.LEAF[(rr() * 4) | 0])); } };

  /* ---------- the ground: a round pale apron with grey bands under the building ---------- */
  const RA = 30, Y0 = .16;
  D.push(geoTint(new THREE.CylinderGeometry(RA, RA + .2, Y0, 64).translate(0, Y0 / 2, 0).toNonIndexed(), '#c8c5bd')); ring(D, RA - 5.4, RA - 5.2, Math.PI, Y0 + .02, '#a5a39c', 0, 64);
  stripes(D, v => Math.sqrt(Math.max(0, 24.4 * 24.4 - v * v)), -23, 24.4, Y0 + .03);

  /* ---------- ground and first floor: glass behind a colonnade two storeys tall ---------- */
  const YB = 4.5, YT = 9, A1 = 1.46, RG = 18.2;   /* YB first floor, YT the terrace */
  tbox(G2, 40, YT - Y0, 17.6, 0, (Y0 + YT) / 2, -7, '#36444d'); band(G2, RG, A1, Y0, YT, i => i % 2 ? '#33414a' : '#3a4953', 0, 36);
  for (let i = 0; i <= 36; i++){ const a = -A1 + 2 * A1 * i / 36, p = at(RG + .04, a, 0); D.push(geoTint(new THREE.BoxGeometry(.13, YT - Y0, .13).translate(p[0], (Y0 + YT) / 2, p[2]), i % 6 ? HAIR : WH)); }
  for (const y of [2.9, 7.4]) band(D, RG + .06, A1, y, y + .1, HAIR, 0, 36);
  band(D, RG + 1.2, A1, YB - .5, YB + .75, WH, 0, 36); ring(D, RG, RG + 1.2, A1, YB - .5, WH2, 0, 36); ring(D, RG, RG + 1.2, A1, YB + .75, WH, 0, 36);   /* the white balcony band across the glass */
  for (const s of [-1, 1]){ for (let i = 0; i <= 6; i++) tbox(D, .5, YT - Y0, .5, s * 20, (Y0 + YT) / 2, -15.6 + i * 2.9, WH); for (const y of [YB, YT - .3]) tbox(D, .5, .9, 17.8, s * 20.05, y, -7, WH); tbox(D, .3, 2.6, 11.6, s * 20.02, 1.5, -9, DZ.BRICK); }
  const RC = 22.8, posts = [];
  for (const s of [-1, 1]){ for (let i = 0; i < 8; i++) posts.push(col(RC, s * (22 + i * 9) * D2R, .62, Y0, YT - .4)); posts.push(col(RC - 1.6, s * 9.5 * D2R, .4, Y0, YT - 1)); }
  band(D, RC - .3, 23 * D2R, YT - 1.75, YT - .4, WH2, 0, 10);   /* the curved beam over the way in */

  /* ---------- the terrace on the second floor, its edge full of trailing plants ---------- */
  const RT = 24, A2 = 1.5;
  lens(D, RT, A2, YT + .1, '#bdbab2'); lens(D, RT, A2, YT - .45, WH2); band(D, RT, A2, YT - .5, YT + .45, WH, 0, 44); ring(D, RT - 1.1, RT, A2, YT + .45, '#6b5a45', 0, 44); band(D, RT - 1.1, A2, YT + .1, YT + .45, WH2, 0, 44);
  stripes(D, v => Math.sqrt(Math.max(0, 22.8 * 22.8 - v * v)), 2, 22.6, YT + .13);
  hedge(RT - .35, A2, YT + .68, 0, 1);
  for (const y of [YT + .75, YT + 1.2]) band(D, RT - 1.35, A2, y, y + .07, '#4b5257', 0, 44);
  for (let i = 0; i <= 44; i++){ const p = at(RT - 1.35, -A2 + 2 * A2 * i / 44, 0); D.push(geoTint(new THREE.BoxGeometry(.07, 1.15, .07).translate(p[0], YT + .65, p[2]), '#4b5257')); }

  /* ---------- second floor: glass rooms under a small round roof ---------- */
  const YR = 12.7, A3 = 1.45, ZC = 1;
  tbox(G2, 34, YR - YT, 13, 0, (YT + YR) / 2, -8.6, '#3a4851'); band(G2, 11.6, A3, YT + .1, YR, i => i % 2 ? '#35434c' : '#3d4d57', ZC, 24);
  for (let i = 0; i <= 24; i++){ const p = at(11.64, -A3 + 2 * A3 * i / 24, 0, ZC); D.push(geoTint(new THREE.BoxGeometry(.11, YR - YT, .11).translate(p[0], (YT + YR) / 2, p[2]), HAIR)); } band(D, 11.66, A3, YT + 2.5, YT + 2.62, HAIR, ZC, 24);
  for (let i = -8; i <= 8; i++) for (const zz of [-15.1, -2.1]) tbox(D, .14, YR - YT, .14, i * 2.1, (YT + YR) / 2, zz, i % 4 ? HAIR : WH);
  for (const s of [-1, 1]) for (const a of [13, 36, 59, 80]) col(13.6, s * a * D2R, .36, YT + .1, YR - .1, ZC);
  lens(D, 15.6, A3, YR - .05, WH2, ZC); band(D, 15, A3, YR - .3, YR + .35, WH2, ZC); band(D, 15.6, A3, YR + .1, YR + 1.15, WH, ZC, 36); lens(D, 15.6, A3, YR + .75, CON, ZC); ring(D, 14.7, 15.6, A3, YR + 1.15, '#6b5a45', ZC, 36);
  for (let i = -4; i <= 4; i++){ const u = i * 3.1, L = Math.sqrt(14.6 * 14.6 - u * u) - 1.8; tbox(D, .22, .3, L, u, YR + .9, ZC + 1.8 + L / 2, RIB); } tbox(D, 25, .3, .22, 0, YR + .9, 8.4, RIB);
  hedge(15.3, A3, YR + 1.35, ZC, .95);

  /* ---------- the long flat roof across it, on five tall columns at each end ---------- */
  { const w = 54, z0 = -16.2, z1 = 2.8, d = z1 - z0, cz = (z0 + z1) / 2, y = YR + .35;
    tbox(D, w, .7, d, 0, y + .35, cz, WH); tbox(D, w - .9, .05, d - .9, 0, y + .74, cz, CON); for (const s of [-1, 1]){ tbox(D, w + .2, .75, .4, 0, y + .75, cz + s * d / 2, WH); tbox(D, .4, .75, d + .2, s * w / 2, y + .75, cz, WH); }
    for (let i = 1; i < 11; i++) tbox(D, .28, .3, d - 1, -w / 2 + w * i / 11, y + .86, cz, RIB); tbox(D, w - 1, .32, .3, 0, y + .87, cz + .6, RIB);
    for (let i = 0; i < 26; i++) tbox(D, 1 + rr() * 2.2, .02, 1 + rr() * 2.6, (rr() - .5) * (w - 6), y + .775, cz + (rr() - .5) * (d - 5), rr() < .5 ? '#76746e' : '#95928b');
    for (const s of [-1, 1]){ for (let i = 0; i < 5; i++){ const q = [s * 25.2, 0, -14 + i * 3.7]; D.push(geoTint(new THREE.CylinderGeometry(.36, .36, y - Y0, 10, 1, true).translate(q[0], (y + Y0) / 2, q[2]).toNonIndexed(), WH)); posts.push(q); }
      /* a clipped bed round the feet of the columns */
      tbox(D, 2.6, .45, 17.6, s * 25.2, Y0 + .22, -6.6, WH2); for (let i = 0; i < 14; i++) D.push(geoTint(new THREE.IcosahedronGeometry(.8 + rr() * .3, 0).scale(1, .75, 1).translate(s * 25.2 + (rr() - .5) * .9, Y0 + .75, -14.6 + i * 1.25).toNonIndexed(), DZ.LEAF[(rr() * 4) | 0])); } }

  /* ---------- behind: the kitchens, two brick towers, the glass atrium between them ---------- */
  const TZ0 = -32.5, TZ1 = -24, YK = 10.4, YW = 16.6;
  tbox(D, 30, YK - Y0, 7.8, 0, (YK + Y0) / 2, -20.1, WH); tbox(D, 29.4, .06, 7.2, 0, YK + .06, -20.1, CON); for (const s of [-1, 1]) tbox(D, .4, .9, 7.8, s * 14.9, YK + .3, -20.1, WH);
  for (const s of [-1, 1]) for (const y of [1, 5.3]){ tbox(D, .1, 2.7, 6.6, s * 15.02, y + 1.6, -20.1, DZ.BRICK); for (let i = 0; i < 3; i++) tbox(G2, .1, 1.5, 1.5, s * 15.1, y + 1.9, -22.2 + i * 2.1, '#3a4851'); }
  for (const s of [-1, 1]){ const cx = s * 10.6, w = 8.8, d = TZ1 - TZ0, cz = (TZ0 + TZ1) / 2; tbox(D, w, YW - Y0, d, cx, (YW + Y0) / 2, cz, WH); tbox(D, w + .5, .4, d + .5, cx, YW + .1, cz, WH2); tbox(D, w - .3, .08, d - .3, cx, YW + .32, cz, CON);
    for (const y of [1.2, 5.4, 9.6, 13.4]){ const h = y > 13 ? 1.6 : 3; tbox(D, w - 1.4, h, .12, cx, y + h / 2, TZ0 - .02, DZ.BRICK); if (y > 11) tbox(D, w - 1.4, h, .12, cx, y + h / 2, TZ1 + .02, DZ.BRICK); tbox(D, .12, h, d - 1.4, cx + s * w / 2, y + h / 2, cz, DZ.BRICK); if (y > 13) tbox(D, .12, h, d - 1.4, cx - s * w / 2, y + h / 2, cz, DZ.BRICK);
      if (y < 13 && y > 2) for (let i = -1; i <= 1; i++) tbox(G2, 1.4, 1.5, .1, cx + i * 2.2, y + 1.6, TZ0 - .1, '#3a4851'); }
    tbox(D, 2.6, 2.6, .14, cx, Y0 + 1.3, TZ0 - .12, '#9ba0a2'); }
  { const a = 6.2, y0 = 12.2, y1 = 15.4; tbox(G2, a * 2, y0 - Y0, .4, 0, (y0 + Y0) / 2, TZ0 + .5, '#3c4c56'); G2.push(quadGeo([-a, y0, TZ1], [a, y0, TZ1], [a, y1, TZ0 + .4], [-a, y1, TZ0 + .4], '#5d7883')); both(G2, [-a, y0, TZ0 + .4], [a, y0, TZ0 + .4], [a, y1, TZ0 + .4], [-a, y1, TZ0 + .4], '#4f6872');
    for (let i = 0; i <= 8; i++){ const u = -a + 2 * a * i / 8; D.push(geoTint(rodGeo(.07, .07, [u, y0 + .05, TZ1], [u, y1 + .05, TZ0 + .4], 4).toNonIndexed(), '#dfe2e2')); tbox(D, .12, y1 - Y0, .12, u, (y1 + Y0) / 2, TZ0 + .24, i % 4 ? HAIR : WH); }
    for (let i = 1; i < 4; i++){ const f = i / 4; tbox(D, a * 2, .08, .1, 0, y0 + (y1 - y0) * f + .06, TZ1 + (TZ0 + .4 - TZ1) * f, '#dfe2e2'); } for (const y of [4.4, 8.8, 12.6]) tbox(D, a * 2, .5, .3, 0, y, TZ0 + .24, WH); tbox(D, 5, .3, 2.4, 0, 3.5, TZ0 - .7, WH); tbox(D, 31, .14, 4.2, 0, .07, TZ0 - 1.4, '#c4c1b9');
    tbox(D, a * 2, .5, .5, 0, y0, TZ1, WH);
    /* the kitchen extract on the roof: red ducts, a row of white coolers */
    tbox(D, 7.6, 1, 1.2, -1.2, YK + 1.4, -21, '#b5402a'); tbox(D, 1.2, 1.3, 3.6, -4.6, YK + .8, -19.6, '#a63a26'); tbox(D, 5.6, .8, 1.1, -1.4, YK + .6, -18.4, '#c25a38'); for (let i = 0; i < 3; i++) tbox(D, 1.1, 1, 1, 5 + i * 1.5, YK + .6, -19.4, '#e8e8e4'); }
  for (let i = 0; i < 74; i++){ const a = (62 + i * 1.8) * D2R + Math.PI * .22; if (a > Math.PI * 2 - 1.75) break; const p = at(RA - 1, a, 0); if (Math.abs(p[0]) < 17.5 && p[2] < 0) continue; D.push(geoTint(new THREE.IcosahedronGeometry(.75 + rr() * .2, 0).scale(1, .85, 1).translate(p[0], Y0 + .5, p[2]).toNonIndexed(), DZ.LEAF[(rr() * 4) | 0])); }

  /* ---------- the brick drive round the front, a low step where people walk in, two flower tubs ---------- */
  { const BR = ['#9c5642', '#98533f', '#a15a46'], A = 1.72, n = 52, R0 = RA + .1, R1 = 40.5; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++){ const a0 = -A + .42 + (2 * A - .42) * i / n, a1 = -A + .42 + (2 * A - .42) * (i + 1) / n, q0 = R0 + (R1 - R0) * j / 4, q1 = R0 + (R1 - R0) * (j + 1) / 4, f = (R, a) => { const p = at(R, a, 0); return [p[0], p[2]]; }; dzFlat(pave, [f(q0, a0), f(q0, a1), f(q1, a1), f(q1, a0)].reverse(), .062, BR[(rr() * 3) | 0]); if (j === 3) dzFlat(pave, [f(R1 - .15, a0), f(R1 - .15, a1), f(R1 + .15, a1), f(R1 + .15, a0)].reverse(), .07, '#d5d1c7'); } }
  for (const s of [-1, 1]){ const p = at(26.4, s * 17 * D2R, 0); D.push(geoTint(new THREE.CylinderGeometry(1, .8, .75, 10).translate(p[0], Y0 + .38, p[2]).toNonIndexed(), WH2)); for (let i = 0; i < 6; i++) D.push(geoTint(new THREE.IcosahedronGeometry(.42, 0).translate(p[0] + Math.cos(i) * .45, Y0 + .95 + (i % 2) * .16, p[2] + Math.sin(i) * .45).toNonIndexed(), i % 3 ? DZ.LEAF[i % 4] : '#e4572e')); }

  /* ---------- meshes, registration ---------- */
  const parts = [], mk = (geo, mat, sh) => { const m = new THREE.Mesh(geo, mat); m.castShadow = sh !== false; m.receiveShadow = true; g.add(m); parts.push(m); };
  mk(geoMerge(D), LY3_MAT); mk(geoMerge(G2), LY3_GLASS); mk(geoMerge(pave), dzPave, false);
  const pq = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.05), plaqueMat('D6 食堂')); pq.position.set(0, YT - 1.08, RC - .16); g.add(pq); parts.push(pq);
  parts.forEach(m => { m.userData.info = info; pickables.push(m); });
  /* solid: the round front, the middle block, the back; and every column, so you can walk in under the terrace */
  const late = (c, gh) => { c.dead = true; LATE_COLS.push([c, gh, st]); };
  { const a = loc(0, -7.4), b = loc(0, -24.3); late(addCircle(x, z, RG + 1.3), addCircle(x, z, S(45) + 1.5)); late(addBox(a[0], a[1], 20.4, 9, rot)); late(addBox(b[0], b[1], 15.2, 8.4, rot)); }
  for (const p of posts) late(addCircle(...loc(p[0], p[2]), .75));
  addFp({t:1, x, z, r:24}); { const a = loc(0, -6.7), b = loc(0, -24); addFp({t:0, x:a[0], z:a[1], w:54, d:19, rot, color:'#d8d5cc'}); addFp({t:0, x:b[0], z:b[1], w:30, d:17, rot}); }
  addLabel('D6 食堂', x, 24, z);
  curStruct = prev;
}
