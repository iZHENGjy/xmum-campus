/* XMUM 校园漫游 · LY 宿舍塔楼 LY1、LY2、LY4–LY9：按真实尺寸重做（js/10-world.js 调用）
   占地照 OpenStreetMap 轮廓：十字形，四条臂宽 12.9 米、伸出 22.7 米（LY1 更大：27 和 30.2 米）；十六层（学校二期新闻写明 16-storey student hostel）。
   外形照实景照片：下面六层红砖、上面白墙；两条臂的端头矮两级，另两条臂正面有拱窗；楼顶是红色钢架托着的橙红瓦顶。
   门开在东边的凹角里，对着每栋楼东侧的落客车道（车道是 OpenStreetMap 上有的，门的准确位置是推测的）。
   同款的八栋共用一份几何体，LY1 单独一份；每栋只有数字和门牌是自己的。 */
'use strict';
const LY = {FH:3, Y0:.45, HW:6.45, TIP:8.2, BRICK:6, NT:13, NE:15, NC:16, WHITE:'#eeece6', WHITE2:'#d9d6cd', RED:'#a5332a', ROOF:'#c9502c', DARK:'#23282c'};
/* the wall texture: eight storeys, one above the other (rows 0-2 brick, 3-6 white, 7 the arched window); columns in px of 512:
   side [0,112] the rooms next to the core, tip [112,228] the end of an arm seen from the side, end [228,408] its end face, glass [408,456], blank [456,504] */
const LY_U = {side:[0, 112], tip:[112, 228], end:[228, 408], glass:[409, 455], blank:[458, 502]};
const lyMat = (() => {
  const S2 = 512, K = FACADE_PX / 256, F = S2 / 8, D = mkRng(7207), mkC = () => { const c = document.createElement('canvas'); c.width = c.height = S2 * K; const g = c.getContext('2d'); g.scale(K, K); return [c, g]; };
  const [a, g] = mkC(), [b, e] = mkC(); e.fillStyle = '#000'; e.fillRect(0, 0, S2, S2);
  const pane = (x, y, w, h, p) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#20292e'); gr.addColorStop(1, '#46545c'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    if (D() < .55){ g.fillStyle = D() < .5 ? 'rgba(226,222,206,.55)' : 'rgba(150,166,176,.4)'; g.fillRect(x + (D() < .5 ? 0 : w * .5), y, w * .5, h); }
    if (D() < p){ e.fillStyle = D() < .75 ? '#ffd08c' : '#e4efff'; e.fillRect(x, y, w, h); } };
  /* a balcony: a dark recess with a window behind, a black rail in front, the white edge of its floor */
  const balc = (x, y, w) => { g.fillStyle = '#32383b'; g.fillRect(x, y + 5, w, F - 5); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y + 5, w, 9); g.fillRect(x, y + 5, 2.4, F - 5);
    pane(x + 3, y + 14, w - 5, F - 18, .42); g.fillStyle = '#e8e6e0'; g.fillRect(x + w * .52, y + 14, 1.2, F - 18); g.fillRect(x + 3, y + 26, w - 5, 1); e.fillStyle = '#000'; e.fillRect(x + w * .52, y + 14, 1.2, F - 18); e.fillRect(x + 3, y + 26, w - 5, 1);
    g.fillStyle = '#1b1f22'; g.fillRect(x, y + F - 23, w, 21); g.fillStyle = '#444c52'; for (let i = 1.2; i < w; i += 2.2) g.fillRect(x + i, y + F - 21, .7, 18); e.fillStyle = 'rgba(0,0,0,.8)'; e.fillRect(x, y + F - 23, w, 23);
    g.fillStyle = '#dedbd3'; g.fillRect(x - 1, y + F - 2.4, w + 2, 2.4); };
  /* a bathroom window under a small ledge */
  const small = (x, y) => { g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(x - 1, y + 17, 11, 4); g.fillStyle = '#c9c6bd'; g.fillRect(x - 2, y + 14, 12, 3); pane(x, y + 19, 8, 11, .2); g.strokeStyle = '#cfccc4'; g.lineWidth = .8; g.strokeRect(x, y + 19, 8, 11); };
  for (let r = 0; r < 8; r++){
    const y = S2 - (r + 1) * F, red = r < 3;
    g.fillStyle = LY.WHITE; g.fillRect(0, y, S2, F);
    if (red){ g.fillStyle = '#9d4a38'; g.fillRect(0, y + 5, S2, F - 5);
      for (let j = 0; j * 3.2 < F - 5; j++) for (let i = -1; i * 8 < S2; i++){ const t = D(); if (t > .5) continue; g.fillStyle = t < .17 ? '#924230' : t < .34 ? '#a85643' : '#97462f'; g.fillRect(i * 8 + (j % 2) * 4, y + 5 + j * 3.2 + .4, 7.4, 2.5); }
      g.fillStyle = 'rgba(40,14,8,.28)'; g.fillRect(0, y + 5, S2, 2); }
    else { g.fillStyle = 'rgba(96,92,84,.5)'; g.fillRect(0, y + F - 1.3, S2, 1.3); g.fillStyle = 'rgba(110,104,92,.07)'; for (let i = 0; i < 26; i++) g.fillRect(D() * S2, y, 1 + D() * 5, F * D()); }
    small(5, y); balc(23, y, 24); small(61, y); balc(80, y, 25);              /* side */
    balc(115, y, 17); small(212, y);                                          /* tip: a narrow recess next to the rooms, a blank wall, one small window by the corner */
    if (r < 7){ balc(249, y, 21); small(280, y); balc(297, y, 20); balc(319, y, 20); small(348, y); balc(366, y, 21); }
    else { small(280, y); small(348, y); const cx = 318, w = 21; g.fillStyle = '#d8d5cc'; g.beginPath(); g.arc(cx, y + 26, w + 2.5, Math.PI, 0); g.lineTo(cx + w + 2.5, y + F); g.lineTo(cx - w - 2.5, y + F); g.fill();
      g.save(); g.beginPath(); g.arc(cx, y + 26, w, Math.PI, 0); g.lineTo(cx + w, y + F); g.lineTo(cx - w, y + F); g.clip(); g.fillStyle = '#2b353b'; g.fillRect(cx - w, y, w * 2, F); pane(cx - w, y + 5, w * 2, F - 5, 1); g.restore();
      e.fillStyle = '#000'; e.fillRect(cx - w - 8, y, 8, F); e.fillRect(cx + w, y, 8, F); e.fillRect(cx - w, y, 5, 18); e.fillRect(cx + w - 5, y, 5, 18); g.fillStyle = e.fillStyle = '#3a4146'; e.fillStyle = '#000'; for (const u of [-10.5, 0, 10.5]){ g.fillRect(cx + u - .7, y + 5, 1.4, F - 5); e.fillRect(cx + u - .7, y + 5, 1.4, F - 5); } g.fillRect(cx - w, y + 27, w * 2, 1.4); }
    /* the lobby glass, and the shade at the foot of the lowest row */
    g.fillStyle = '#39434a'; g.fillRect(406, y, 52, F); pane(409, y + 4, 22, F - 8, .9); pane(433, y + 4, 22, F - 8, .9);
  }
  const mk = cv => { const t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO; return t; };
  const m = new THREE.MeshStandardMaterial({map:mk(a), emissiveMap:mk(b), emissive:0xffffff, emissiveIntensity:0, roughness:.86});
  wallMats.push(m); return m;   /* applyTime() lights the windows of everything in wallMats */
})();

/* one tower shape in its own metres: LX, LZ = how far the two pairs of arms reach from the middle. Arms along x step down at the ends, arms along z carry the arched window */
function lyShape(LX, LZ){
  const {FH, Y0, HW, TIP, NT, NE, NC} = LY, W = {p:[], u:[]}, tile = {p:[], u:[]}, deco = [], glow = [], pave = [], rr = mkRng(4100 + LX * 10 | 0), yF = f => Y0 + f * FH;
  const quad = (Q, A, B, C, D, ua, va, ub, vb) => { Q.p.push(...A, ...B, ...C, ...A, ...C, ...D); Q.u.push(ua, va, ub, va, ub, vb, ua, va, ub, vb, ua, vb); };
  /* a wall from A to B seen from outside (A on the left), storeys f0..f1, each one a row of the texture */
  const wall = (ax, az, bx, bz, [u0, u1], f0, f1, arch) => { for (let f = f0; f < f1; f++){ const r = f < LY.BRICK ? (rr() * 3) | 0 : f === arch ? 7 : 3 + ((rr() * 4) | 0), e = .002; quad(W, [ax, yF(f), az], [bx, yF(f), bz], [bx, yF(f + 1), bz], [ax, yF(f + 1), az], u0 / 512, r / 8 + e, u1 / 512, (r + 1) / 8 - e); } };
  /* a rail that stands out of the wall: front, top and two ends (nobody sees the back) */
  const rail = (o, d, n, t0, t1, y) => { const D2 = .3, H = 1, at = (t, k, h) => [o[0] + d[0] * t + n[0] * k, y + h, o[1] + d[1] * t + n[1] * k], v = [], q = (A, B, C, E) => v.push(...A, ...B, ...C, ...A, ...C, ...E);
    q(at(t0, D2, 0), at(t1, D2, 0), at(t1, D2, H), at(t0, D2, H)); q(at(t0, D2, H), at(t1, D2, H), at(t1, 0, H), at(t0, 0, H)); q(at(t0, 0, 0), at(t0, D2, 0), at(t0, D2, H), at(t0, 0, H)); q(at(t1, D2, 0), at(t1, 0, 0), at(t1, 0, H), at(t1, D2, H));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); deco.push(geoTint(g, LY.DARK)); };
  const parapet = (x0, x1, z0, z1, y) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0; tbox(deco, w - .4, .1, d - .4, cx, y + .1, cz, '#8f8d86');
    for (const s of [-1, 1]){ tbox(deco, w + .16, 1.15, .28, cx, y + .55, cz + s * (d / 2 - .06), LY.WHITE); tbox(deco, .28, 1.15, d + .16, cx + s * (w / 2 - .06), y + .55, cz, LY.WHITE); } };
  const ring = (x0, x1, z0, z1, y, h, o, col) => tbox(deco, x1 - x0 + o * 2, h, z1 - z0 + o * 2, (x0 + x1) / 2, y, (z0 + z1) / 2, col);
  /* ---------- the arms ---------- */
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){
    const ax = dx !== 0, L = ax ? LX : LZ, xi = L - TIP, n = ax ? NT : NE, w = (r, s) => [dx * r + (ax ? 0 : s), dz * r + (ax ? s : 0)], nb = Math.max(1, Math.round((xi - HW) / 8));
    for (const s of [-1, 1]){
      /* seen from outside the wall runs root -> tip on one side of the arm and tip -> root on the other */
      const out = ax ? [0, s] : [s, 0], fwd = (ax ? dx * s : -dz * s) > 0, side = (r0, r1, reg, f0, f1) => { const A = w(r0, s * HW), B = w(r1, s * HW); fwd ? wall(A[0], A[1], B[0], B[1], reg, f0, f1) : wall(B[0], B[1], A[0], A[1], [reg[1], reg[0]], f0, f1); };
      for (let k = 0; k < nb; k++){ const r0 = HW + (xi - HW) * k / nb, r1 = HW + (xi - HW) * (k + 1) / nb, o = w(r0, s * HW), u = (r1 - r0) / 112; side(r0, r1, LY_U.side, 0, NE);
        for (let f = 1; f < NE; f++) for (const [p, q] of [[23, 47], [80, 105]]) rail(fwd ? o : w(r1, s * HW), fwd ? [dx, dz] : [-dx, -dz], out, (fwd ? p : 112 - q) * u, (fwd ? q : 112 - p) * u, yF(f)); }
      side(xi, L, LY_U.tip, 0, n);
      /* the number of the block is on this blank wall, near the top (lyTower) */
    }
    /* the end face */
    { const A = w(L, ax ? dx * HW : -dz * HW), B = w(L, ax ? -dx * HW : dz * HW), d = [Math.sign(B[0] - A[0]), Math.sign(B[1] - A[1])], u = HW * 2 / 180; wall(A[0], A[1], B[0], B[1], LY_U.end, 0, n, ax ? -1 : NE - 2);
      for (let f = 1; f < (ax ? n : NE - 2); f++) for (const [p, q] of [[21, 42], [69, 111], [138, 159]]) rail(A, d, [dx, dz], p * u, q * u, yF(f)); }
    const box = (r0, r1) => { const p = w(r0, -HW), q = w(r1, HW); return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])]; };
    if (ax){   /* the step: the taller part shows its own end wall, a roof slab on it shades half the terrace */
      const A = w(xi, dx * HW), B = w(xi, -dx * HW); wall(A[0], A[1], B[0], B[1], LY_U.blank, NT, NE); parapet(...box(xi + .1, L), yF(NT)); parapet(...box(HW, xi), yF(NE));
      const c = w(xi + 2.7, 0), e2 = w(xi + 5.2, 0); tbox(deco, 5.4, .32, HW * 2 + .1, c[0], yF(NT) + 2.75, c[1], LY.WHITE); for (const s of [-1, 1]) tbox(deco, .3, 2.7, .3, e2[0], yF(NT) + 1.35, s * (HW - .4), LY.WHITE2);
    } else parapet(...box(HW, L), yF(NE));
    /* white bands between the brick storeys: these stand out of the wall */
    for (let f = 1; f <= LY.BRICK; f++) ring(...box(HW, L), yF(f) - .02, f === LY.BRICK ? .34 : .2, .11, LY.WHITE);
    { const b = box(HW - 1, L); tbox(deco, b[1] - b[0] + .16, 3.8, b[3] - b[2] + .16, (b[0] + b[1]) / 2, Y0 - 1.9, (b[2] + b[3]) / 2, '#7a3a2d'); }   /* brick down into the ground; the stepped granite footing in front of it follows the slope (lyFooting) */
  }
  /* ---------- the core above the arms, and the red frame with its tiled roof ---------- */
  tbox(deco, HW * 2, FH * (NC - NE) + 1.6, HW * 2, 0, yF(NE) + (FH * (NC - NE) + 1.6) / 2, 0, LY.WHITE); tbox(deco, HW * 2 - .8, 2.6, HW * 2 + .1, 0, yF(NE) + 2, 0, '#c9c6be');
  { const ye = yF(NC) - .7, yk = ye + 5, yr = yk + 1.7, ex = 13, kx = 6.7, zz = 8.3, rx = 5.4, q = (A, B, C, D) => { const l = Math.hypot(B[0] - A[0], B[2] - A[2]) / TILE_U, h = Math.hypot(D[0] - A[0], D[1] - A[1], D[2] - A[2]) / TILE_V; quad(tile, A, B, C, D, 0, 0, l, h); };
    for (const s of [-1, 1]){
      q([s * ex, ye, s * zz], [s * ex, ye, -s * zz], [s * kx, yk, -s * zz], [s * kx, yk, s * zz]); q([s * kx, yk, s * zz], [s * kx, yk, -s * zz], [s * rx, yr, -s * .01], [s * rx, yr, s * .01]); q([-s * kx, yk, s * zz], [s * kx, yk, s * zz], [s * rx, yr, 0], [-s * rx, yr, 0]);
      /* white edges, the red trusses under the slopes, posts down to the roofs of the arms */
      for (const t of [-1, 1]){ const z = t * zz, bar = (p, r, th, col) => deco.push(geoTint(rodGeo(th, th, p, r, 4).toNonIndexed(), col));
        bar([s * ex, ye, z], [s * kx, yk, z], .2, LY.WHITE); bar([s * kx, yk, z], [0, yk, z], .2, LY.WHITE); bar([s * kx, yk, z], [s * rx, yr, 0], .16, '#b5462a');
        for (const zi of [t * (zz - .9), t * 3]){ bar([s * (ex - .7), ye - .1, zi], [s * kx, yk - .5, zi], .22, LY.RED); bar([s * (ex - .7), ye - .1, zi], [s * kx, ye - .1, zi], .22, LY.RED); bar([s * (kx + 3), ye - .1, zi], [s * (kx + 3), ye + 2.1, zi], .18, LY.RED); bar([s * (kx + .2), ye - .1, zi], [s * (kx + 3), ye + 2.1, zi], .16, LY.RED); tbox(deco, .42, 2.6, .42, s * (kx + 3.2), ye - 1.3, zi, LY.RED); } }
      tbox(deco, .4, .4, zz * 2, s * (ex - .4), ye - .05, 0, LY.RED); tbox(deco, kx * 2, .35, .35, 0, yk - .4, s * (zz - .4), LY.RED); for (const x of [-4.4, 0, 4.4]) tbox(deco, .34, 3.4, .34, x, yk - 2, s * (zz - .5), LY.RED); }
    deco.push(geoTint(rodGeo(.09, .05, [0, yr - .2, 0], [0, yr + 3, 0], 5).toNonIndexed(), '#55595c')); LY.TOP = yr + 3.1; }
  /* ---------- the way in: glass on both sides of the inner corner between +x and -z, a white canopy, two steps, brick paving out to the drop-off lane ---------- */
  { const c = HW, gl = (ax, az, bx, bz) => quad(W, [ax, Y0, az], [bx, Y0, bz], [bx, Y0 + 2.8, bz], [ax, Y0 + 2.8, az], LY_U.glass[0] / 512, 3 / 8 + .004, LY_U.glass[1] / 512, .5 - .004);
    gl(c + 5, -c - .12, c + 2.5, -c - .12); gl(c + 2.5, -c - .12, c, -c - .12); gl(c + .12, -c, c + .12, -c - 2.5); gl(c + .12, -c - 2.5, c + .12, -c - 5);
    tbox(deco, 6.4, .45, 6.4, c + 3.2, Y0 - .22, -c - 3.2, '#cdc9c0'); tbox(deco, 7.2, .22, 7.2, c + 3.6, .11, -c - 3.6, '#b3afa6');
    tbox(deco, 6.8, .34, 6.8, c + 3.4, Y0 + 3.25, -c - 3.4, LY.WHITE); tbox(deco, 7, .14, 7, c + 3.5, Y0 + 3.5, -c - 3.5, LY.WHITE2); tbox(deco, .42, 3.1, .42, c + 6.1, Y0 + 1.55, -c - 6.1, LY.WHITE);
    for (const s of [-1, 1]) tbox(glow, .14, 2.3, 1.1, c + .24, Y0 + 1.15, -c - 2.6 + s * .58, '#3c4c56'); tbox(deco, .05, 1, .05, c + .34, Y0 + 1.1, -c - 2.6, '#c9c9c4');
    tbox(deco, 2.2, 1.2, .1, c + 3.4, Y0 + 1.7, -c - .2, '#6f3a2a'); tbox(deco, 1.95, .95, .06, c + 3.4, Y0 + 1.7, -c - .26, '#e9e2cf'); for (let i = 0; i < 4; i++) tbox(deco, .34, .46, .03, c + 2.7 + i * .46, Y0 + 1.72 + (i % 2) * .1, -c - .3, ['#d9543c', '#f0c14b', '#4c8bb5', '#6aa25a'][i]);
    /* the paving runs out along the diagonal */
    const u = Math.SQRT1_2, P0 = c + 6.6, n = 5, pt = (k, s) => [P0 + (k * 1.5 + s) * u, -P0 - (k * 1.5 - s) * u], BR = ['#9c5642', '#98533f', '#a15a46'];
    for (let k = 0; k < n; k++){ dzFlat(pave, [pt(k, -2.1), pt(k, 2.1), pt(k + 1, 2.1), pt(k + 1, -2.1)], .07, BR[(rr() * 3) | 0]); for (const s of [-2.1, 2.1]) dzFlat(pave, [pt(k, s - .12), pt(k, s + .12), pt(k + 1, s + .12), pt(k + 1, s - .12)], .08, '#d5d1c7'); }
    dzFlat(pave, [[P0 - 1.2, -P0 + 1.2 - 4], [P0 - 1.2 + 4, -P0 + 1.2], [P0 + 2.97 * u, -P0 + 0], [P0, -P0 - 2.97 * u]], .066, BR[0]);
    /* planters against the two walls beside the porch */
    for (const [x, z, bw, bd] of [[c + 9.6, -c - .9, 4.2, 1.1], [c + .9, -c - 9.6, 1.1, 4.2]]){ tbox(deco, bw, .5, bd, x, .3, z, '#d8d4ca'); for (let i = 0; i < 5; i++){ const t = (i + .5) / 5 - .5; deco.push(geoTint(new THREE.IcosahedronGeometry(.5 + rr() * .16, 0).translate(x + (bw > bd ? t * (bw - .5) : 0), .82, z + (bd > bw ? t * (bd - .5) : 0)), DZ.LEAF[(rr() * 4) | 0])); } } }
  const uv = q => { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); ge.computeVertexNormals(); return ge; };
  return {wall:uv(W), deco:geoMerge(deco), tile:uv(tile), glow:geoMerge(glow), pave:geoMerge(pave), top:LY.TOP};
}
/* the foot of a tower on a slope: a granite footing that steps with the ground, and a grass bank against it. The ground is folded every 4 m, so where it meets a straight wall it leaves teeth; the bank's upper edge runs smoothly over them.
   to: from the tower's own metres to the campus, y0: the height the tower stands at */
function lyFooting(out, LX, LZ, to, y0){
  const h = LY.HW, P = [[h, -LZ], [h, -h], [LX, -h], [LX, h], [h, h], [h, LZ], [-h, LZ], [-h, h], [-LX, h], [-LX, -h], [-h, -h], [-h, -LZ]], OUT = .34, ST = .3, HIGH = LY.Y0 + .5, N = 2, ring = [];
  P.forEach((a, i) => {   /* points along the wall about a metre apart, all the way round */
    const b = P[(i + 1) % 12], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, n = Math.round(L / 1.9) * N;
    for (let k = 0; k <= n; k++) ring.push({i, k, n, L, ux, uz, nx:uz, nz:-ux, x:a[0] + ux * L * k / n, z:a[1] + uz * L * k / n});
  });
  const G = (q, o) => { const w = to(q.x + q.nx * o, q.z + q.nz * o); return groundRaw(w[0], w[1]) - y0; }, M = ring.length, at = (A, j) => A[(j + M) % M];
  const own = ring.map(q => Math.max(G(q, .05), G(q, .5), G(q, 1)));
  let Y = own.map((_, j) => Math.max(at(own, j - 1), own[j], at(own, j + 1))); for (let t = 0; t < 10; t++) Y = Y.map((y, j) => (at(Y, j - 1) + 2 * y + at(Y, j + 1)) / 4); Y = Y.map((y, j) => Math.max(y, own[j]) + .05);
  ring.forEach((q, j) => { q.y = Y[j]; q.door = q.x > h - .1 && q.z < -h + .1 && q.x < h + 12.4 && q.z > -h - 12.4;   /* the porch corner is level and paved */
    q.r = 2.8; while (q.r > .5){ const w = to(q.x + q.nx * (q.r + .2), q.z + q.nz * (q.r + .2)); if (!onRoad(w[0], w[1], 1.1)) break; q.r -= .3; } });
  /* the bank: lawn, in campus coordinates (lyBanks makes one mesh of all of them); fanned out round the outer corners */
  const W = []; ring.forEach((q, j) => { W.push(q); const e = ring[j + 1]; if (e && e.i !== q.i && q.nx * e.ux + q.nz * e.uz < -.5) for (const t of [.3, .7]){ const nx = q.nx * (1 - t) + e.nx * t, nz = q.nz * (1 - t) + e.nz * t, l = Math.hypot(nx, nz); W.push(Object.assign({}, q, {nx:nx / l, nz:nz / l, r:Math.min(q.r, e.r), fan:true})); } });
  for (let j = 0; j < W.length; j++){ const p = W[j], q = W[(j + 1) % W.length]; if (p.i !== q.i && !p.fan && !q.fan && Math.hypot(p.nx - q.nx, p.nz - q.nz) > .8) continue;
    if (p.door && q.door || Math.min(p.y, q.y) > HIGH || Math.min(p.r, q.r) < .6) continue;
    const pt = (s, f) => { const o = s.r * f, w = to(s.x + s.nx * o, s.z + s.nz * o), g = groundRaw(w[0], w[1]) - y0, end = G(s, s.r); return [w[0], y0 + (f === 1 ? g - .05 : Math.max(g + .04, s.y + (end - s.y) * f * f * (3 - 2 * f))), w[1]]; }, F = [0, .3, .62, 1];
    for (let f = 0; f < 3; f++){ const A = pt(p, F[f]), B = pt(q, F[f]), C = pt(q, F[f + 1]), D = pt(p, F[f + 1]); LY_BANK.push(...A, ...B, ...C, ...A, ...C, ...D); } }
  /* the footing: one box for every stretch with the same top */
  for (let i = 0; i < 12; i++){ const R = ring.filter(q => q.i === i), n = R[0].n / N, run = [], {L, ux, uz, nx, nz} = R[0], a = P[i], al = Math.abs(ux) > .5;
    for (let k = 0; k < n; k++){ const S = R.slice(k * N, k * N + N + 1), hi = Math.max(...S.map(q => q.y)), lo = Math.min(...S.map(q => Math.min(G(q, 0), G(q, .5)))), top = Math.min(LY.Y0 + 1.6, Math.ceil((hi + .14) / ST) * ST), last = run[run.length - 1];
      if (S[1].door) run.push(null); else if (last && last.top === top){ last.to = k + 1; last.lo = Math.min(last.lo, lo); } else run.push({top, lo, from:k, to:k + 1}); }
    for (const r of run) if (r){ const s0 = r.from * L / n - (r.from ? 0 : OUT), s1 = r.to * L / n + (r.to === n ? OUT : 0), s = (s0 + s1) / 2, x = a[0] + ux * s + nx * (OUT / 2), z = a[1] + uz * s + nz * (OUT / 2), bot = Math.min(r.lo, r.top) - .5, box = (len, d, y0, y1, c) => tbox(out, al ? len : d, y1 - y0, al ? d : len, x, (y0 + y1) / 2, z, c);
      box(s1 - s0, OUT, bot, r.top - .1, '#8f887b'); box(s1 - s0 + .06, OUT + .1, r.top - .1, r.top, '#aca594'); } }
}
const LY_BANK = [];
/* the banks of all eight towers: the lawn's own material, tones and light, so there is no seam. Hidden with the rest of the ground in black-hole mode */
function lyBanks(){
  const land = campusLand.userData, k = land.mat.color, nor = [], col = [];
  for (let i = 0; i < LY_BANK.length; i += 3){ const c = land.shade(LY_BANK[i], LY_BANK[i + 2]), l = Math.hypot(c[3], 1, c[4]); nor.push(-c[3] / l, 1 / l, -c[4] / l); col.push(c[0] / k.r, c[1] / k.g, c[2] / k.b); }
  const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', LY_BANK], ['normal', nor], ['color', col]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  const m = new THREE.Mesh(g, land.mat); m.receiveShadow = true; m.renderOrder = 5; scene.add(m); AZ.meshes.push(m); LY_BANK.length = 0;
}
const lyShapes = {};
/* o: name, desc, tag, at [x, z], rot (degrees, clockwise from above), LX, LZ; old: the half-size of the old arms, what stands in while the scenery is scattered */
function lyTower(o){
  const [x, z] = o.at, rot = -o.rot * D2R, key = o.LX + ',' + o.LZ, G = lyShapes[key] || (lyShapes[key] = lyShape(o.LX, o.LZ)), {HW, FH, Y0, NT, NE} = LY;
  const info = {name:o.name, tag:o.tag, desc:o.desc, floors:LY.NC, minor:true}, st = newStruct(info), prev = curStruct; curStruct = st; st.roofColor = LY.ROOF; st.eatR = 21.2;   /* a hole has to be as big as before to swallow it */
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g); regGroup(st, g);
  const mk = (geo, mat, sh) => { const m = new THREE.Mesh(geo, mat); m.castShadow = sh !== false; m.receiveShadow = true; g.add(m); m.userData.info = info; pickables.push(m); return m; };
  mk(G.wall, lyMat); mk(G.deco, decoMat); mk(G.tile, roofMat(LY.ROOF)); mk(G.glow, LY3_GLASS, false); mk(G.pave, dzPave, false);
  /* its number on the blank walls of the two stepped arms, near the top */
  { const SEG = {1:'bc', 2:'abged', 4:'fgbc', 5:'afgcd', 6:'afgedc', 7:'abc', 8:'abcdefg', 9:'abcdfg'}[o.name.slice(2)], hD = 3.3, wD = 1.75, t = .42, L = [], y = Y0 + (NT - 1.35) * FH, B = {a:[0, hD / 2, wD, t], g:[0, 0, wD, t], d:[0, -hD / 2, wD, t], f:[-wD / 2, hD / 4, t, hD / 2 + t], b:[wD / 2, hD / 4, t, hD / 2 + t], e:[-wD / 2, -hD / 4, t, hD / 2 + t], c:[wD / 2, -hD / 4, t, hD / 2 + t]};
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const c of SEG){ const [bx, by, w, h] = B[c]; tbox(L, w, h, .14, sx * (o.LX - 3.6) + sz * bx, y + by, sz * (HW + .06), '#4b5158'); }
    { const F = FRAME, c = Math.cos(rot), s = Math.sin(rot); lyFooting(L, o.LX, o.LZ, (lx, lz) => F.to(x + lx * c + lz * s, z - lx * s + lz * c), campusRaw(F.nx, F.nz)); }
    mk(geoMerge(L), decoMat); }
  { const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .52), plaqueMat(o.name)); pl.position.set(HW + 6.86, Y0 + 3.25, -HW - 3.4); pl.rotation.y = Math.PI / 2; g.add(pl); pl.userData.info = info; pickables.push(pl); }
  const loc = (lx, lz) => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)];
  const put = (lx, lz, y, red) => { const p = loc(lx, lz); AVI_LIGHTS.push({st, x:p[0], y, z:p[1], red}); }, yt = Y0 + NT * FH + 1.5, yn = Y0 + NE * FH + 1.5, e = 1;
  put(0, 0, G.top, true); put(o.LX - e, 0, yt, false); put(-o.LX + e, 0, yt, false); put(0, o.LZ - e, yn, false); put(0, -o.LZ + e, yn, false);
  /* you stand (and hand over the food) where the paving meets the lane */
  const D = HW + 6.6 + 4.6, sp = loc(D, -D); infos.push(info); Object.assign(info, {wx:x, wz:z, wd:HW * 2, wrot:rot, spawn:[sp[0], sp[1], Math.atan2(sp[0] - x, sp[1] - z)], _reg:true});
  { const p = loc(HW + 3.4, -HW - 3.4); GRAND_FRONTS.push({x:p[0], z:p[1], w:7, d:-6.8, rot, depth:6.8}); }
  [[o.LX, HW], [HW, o.LZ]].forEach(([w, d], i) => { const c = addBox(x, z, w + .3, d + .3, rot); c.dead = true; LATE_COLS.push([c, addBox(x, z, (i ? 6.6 : 19.2) + .7, (i ? 19.2 : 6.6) + .7, 0), st]); addFp({t:0, x, z, w:w * 2, d:d * 2, rot}); });
  addLabel(o.name, x, G.top + 3, z, true); curStruct = prev;
}
