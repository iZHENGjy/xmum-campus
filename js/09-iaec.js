/* XMUM 校园漫游 · 国际学术交流中心：按真实校园重做（js/10-world.js 调用）
   照学校官网 360° 航拍（主航拍看正面、湖心航拍看背面）和 OSM 轮廓建：连成一体的一栋楼，沿半径 118 米的弧线排开四个 27 × 18 米的亭子，
   歇山顶、白屋脊；中间两层是白色竖格栅，顶层是红柱子；底下一圈白色裙楼和挑出来的弧形白檐把它们串起来；东头是红砖的弧形楼梯间；
   3 号、4 号亭子之间是大堂，两边各一座带高高白色女儿墙的砖塔。
   真实的弧线整体顺时针转了约 27°、大堂那一段收窄了 19 米：这样才避开支路尽头、西边的路和音乐厅，送餐点也正好在大堂门前。 */
'use strict';
const IAEC = (() => {
  const R = 118, C = [-188, 8], a1 = 16 * D2R, s = 30.5 / R, sL = 48 / R;   /* the centre of the arc, the radius through the middle of the pavilions, their angles from +z toward +x: east to west */
  const A = [a1, a1 - s, a1 - 2 * s, a1 - 2 * s - sL], W = 27.3, D = 18.4, half = W / 2 / R;
  const at = (t, r) => [C[0] + r * Math.sin(t), C[1] + r * Math.cos(t)];
  /* RF: front of the podium; the lobby stands between the third and the fourth pavilion; TE, TW: the two ends of the podium */
  return {R, C, A, W, D, at, RF:R + 14.5, aL:(A[2] + A[3]) / 2, L0:A[2] - half - .6 * D2R, L1:A[3] + half + .6 * D2R, TE:A[0] + half + 5.4 / R, TW:A[3] - half - 2 / R};
})();
/* the four little blocks that stood here, [px, py] on the map, 38 x 24, turned 3 degrees: their boxes stand in while the scenery is placed, so no tree elsewhere moves */
const IAEC_GHOST = [[565, 650], [612, 650], [660, 648], [706, 645]];

/* ---------- materials ---------- */
/* every window is one quad cut from this sheet; the rooms with a light on are decided pane by pane (512 units square):
   slim: guest rooms between the fins, 8 kinds; shop: ground-floor glazing, 4; attic: under the eaves, 8; strip: long slots in the podium, 4; door: the lobby's glass wall, 2 */
const IA_CELL = {slim:[0, 0, 64, 128, 8], shop:[0, 128, 128, 128, 4], attic:[0, 256, 64, 64, 8], strip:[0, 320, 128, 64, 4], door:[0, 384, 256, 128, 2]};
const iaWinMat = (() => {
  const N = FACADE_PX * 2, K = N / 512, rr = mkRng(20241), cv = () => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.scale(K, K); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); return [c, g]; };
  const [a, g] = cv(), [b, e] = cv(), WARM = '#ffcf86', RED = '#8e2a22', FRAME = '#4b4742';
  const pane = (x, y, w, h) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#1b2329'); gr.addColorStop(1, '#3a4852'); g.fillStyle = gr; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + w * .55, y, w * .22, h); };
  const bars = (x, y, w, h, vs, hs, col, t) => { for (const c2 of [g, e]){ c2.fillStyle = c2 === g ? col : '#000'; for (const v of vs) c2.fillRect(x + w * v - t / 2, y, t, h); for (const v of hs) c2.fillRect(x, y + h * v - t / 2, w, t); } };
  for (const k in IA_CELL){ const [x0, y0, w, h, n] = IA_CELL[k];
    for (let i = 0; i < n; i++){ const x = x0 + i * w, y = y0; pane(x, y, w, h);
      if (k === 'slim' && rr() < .5){ g.fillStyle = 'rgba(226,220,206,.5)'; g.fillRect(x, y + 26, w * (.3 + rr() * .3), h - 26); }   /* a curtain half drawn */
      const lit = k === 'slim' ? i % 8 < 3 : k === 'shop' ? i !== 2 : k === 'attic' ? i % 3 === 0 : k === 'door' ? true : i === 1;
      if (lit){ const gr = e.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, WARM); gr.addColorStop(1, k === 'slim' ? '#b98544' : '#8a6233'); e.fillStyle = gr; e.fillRect(x, y, w, h); }
      if (k === 'slim'){ for (const c2 of [g, e]){ c2.fillStyle = c2 === g ? RED : '#000'; c2.fillRect(x, y, w, 20); } bars(x, y, w, h, [.5], [.42], FRAME, 3); }
      else if (k === 'shop') bars(x, y, w, h, [.25, .5, .75], [.24], FRAME, 3);
      else if (k === 'attic') bars(x, y, w, h, [.5], [.5], FRAME, 3);
      else if (k === 'strip') bars(x, y, w, h, [.2, .4, .6, .8], [], FRAME, 3);
      else bars(x, y, w, h, [.125, .25, .375, .5, .625, .75, .875], [.36, .66], '#7d8488', 3);
    } }
  const tex = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = ANISO; return t; };
  const m = new THREE.MeshStandardMaterial({map:tex(a), emissiveMap:tex(b), emissive:0xffffff, emissiveIntensity:0, roughness:.42, metalness:.05});
  wallMats.push(m); return m;   /* applyTime() lights everything in wallMats */
})();
/* the tiles are red-brown on the long slopes and grey-green on the short ones (in the aerial photos the same tile turns green when you look along the slope) */
const iaRoofMat = M('#ffffff', {roughness:.7, side:THREE.DoubleSide, map:tileTex, vertexColors:true});
const IA_TILE = ['#a4523a', '#5d6a50'];
const IA_COL = {WHITE:'#f1efe9', WHITE2:'#dcd9d1', BRICK:'#8f4030', BRICK2:'#79352a', RED:'#8c2019', POST:'#a3281f', DARK:'#3d3a38', DECK:'#b9b6ae', RAIL:'#aeb9bb', SOFFIT:'#74291d'};

/* ---------- small builders ---------- */
/* a four-cornered face turned to look along dir */
function iaQuad(list, a, b, c, e, col, dir){
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const d = (uy * vz - uz * vy) * dir[0] + (uz * vx - ux * vz) * dir[1] + (ux * vy - uy * vx) * dir[2];
  list.push(d >= 0 ? quadGeo(a, b, c, e, col) : quadGeo(e, c, b, a, col));
}
/* one window: a quad of the sheet, w x h, centred at (x, y, z), turned by ry (0 = facing +z) */
function iaWin(list, kind, k, x, y, z, w, h, ry){
  const [cx, cy, cw, ch, n] = IA_CELL[kind], u0 = (cx + (k % n) * cw + 1) / 512, u1 = (cx + (k % n + 1) * cw - 1) / 512, v0 = 1 - (cy + ch - 1) / 512, v1 = 1 - (cy + 1) / 512;
  const geo = new THREE.PlaneGeometry(w, h).toNonIndexed(), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) < .5 ? u0 : u1, uv.getY(i) < .5 ? v0 : v1);
  list.push(geoAt(geo, x, y, z, 0, ry || 0, 0));
}
/* a hip-and-gable roof (歇山): eaves 2A x 2B at height y, ridge along x at y + h, the little gables at x = +-X. Tiles go to tile (with uv), the white ridge, hips and barge boards to deco */
function iaRoof(tile, deco, A, B, X, h, y, x0, z0){
  const N = 6, sg = (A - X) / B, F = s => y + h * Math.pow(s, 1.22), pos = [], uv = [], col = [], TC = IA_TILE.map(c => new THREE.Color(c)), ox = x0 || 0, oz = z0 || 0;
  const quad = (p, dir) => { const U = p.map(q => [(dir[0] ? q[2] : q[0]) / TILE_U, q[3] / TILE_V]); for (const i of dir[0] + dir[2] > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]){ pos.push(p[i][0] + ox, p[i][1], p[i][2] + oz); uv.push(...U[i]); const c = TC[dir[0] ? 1 : 0]; col.push(c.r, c.g, c.b); } };
  const ss = [0]; for (let i = 1; i <= N; i++) ss.push(i / N); if (!ss.includes(sg)) ss.push(sg); ss.sort((p, q) => p - q);
  const xAt = s => s < sg ? A - s * B : X, len = B * Math.hypot(1, h / B);
  for (let i = 0; i < ss.length - 1; i++){ const s0 = ss[i], s1 = ss[i + 1], x0a = xAt(s0), x1a = xAt(s1), z0a = B * (1 - s0), z1a = B * (1 - s1), ya = F(s0), yb = F(s1), v0 = s0 * len, v1 = s1 * len;
    for (const k of [1, -1]){ quad([[-x0a, ya, k * z0a, v0], [x0a, ya, k * z0a, v0], [x1a, yb, k * z1a, v1], [-x1a, yb, k * z1a, v1]], [0, 0, k]);
      if (s1 <= sg + 1e-6) quad([[k * x0a, ya, z0a, v0], [k * x0a, ya, -z0a, v0], [k * x1a, yb, -z1a, v1], [k * x1a, yb, z1a, v1]], [k, 0, 0]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); tile.push(g);
  /* eaves board and soffit */
  const rod = (p, q, r, col) => deco.push(geoTint(rodGeo(r, r, [p[0] + ox, p[1], p[2] + oz], [q[0] + ox, q[1], q[2] + oz], 4), col)), WH = IA_COL.WHITE;
  tbox(deco, A * 2 - .1, .34, B * 2 - .1, ox, y - .19, oz, IA_COL.SOFFIT); for (const k of [1, -1]){ tbox(deco, A * 2, .2, .16, ox, y - .02, oz + k * B, '#c9c4b8'); tbox(deco, .16, .2, B * 2, ox + k * A, y - .02, oz, '#c9c4b8'); }
  tbox(deco, X * 2 + .5, .6, .5, ox, F(1) + .2, oz, WH);
  for (const k of [1, -1]){
    const zg = B * (1 - sg), yg = F(sg);
    iaQuad(deco, [ox + k * (X - .5), yg - .1, oz + zg], [ox + k * (X - .5), yg - .1, oz - zg], [ox + k * (X - .5), F(1), oz], [ox + k * (X - .5), F(1), oz], IA_COL.BRICK2, [k, 0, 0]);
    iaQuad(deco, [ox + k * X, yg, oz + zg], [ox + k * X, yg, oz - zg], [ox + k * (X - .6), yg + .04, oz - zg], [ox + k * (X - .6), yg + .04, oz + zg], '#8b4a35', [0, 1, 0]);
    rod([k * X, F(1) + .3, 0], [k * (X + 1), F(1) + .85, 0], .22, WH);   /* the upturned end of the ridge */
    for (const j of [1, -1]){ rod([k * X, F(1) + .1, 0], [k * X, yg + .1, j * zg], .2, WH); let p = [A, y, B]; for (let i = 1; i <= 3; i++){ const s = sg * i / 3, q = [A - s * B, F(s) + .06, B * (1 - s)]; rod([k * p[0], p[1], j * p[2]], [k * q[0], q[1], j * q[2]], .13, '#d3cfc4'); p = q; } }
  }
}

function iaecBuild(info){
  const {R, A, W, D, at, RF, aL, L0, L1, TE, TW} = IAEC, K = IA_COL, YP = 3.4, YB = 7.5, YC = 8.5, YE = 19.9, rr = mkRng(1340);   /* YP podium deck, YB..YC the curved white band over it, YE the eaves */
  Object.assign(info, {floors:5, wx:at(0, R)[0], wz:at(0, R)[1], wd:D, wrot:0, _reg:true});
  /* the delivery spot stays where it was: 14.2 m in front of the first of the old blocks (frontPoint() in js/50-missions.js) */
  { const [x, z] = P(...IAEC_GHOST[0]), r = 3 * D2R, off = S(24) / 2 + 7; info.spawn = [x + off * Math.sin(r), z + off * Math.cos(r), aL + Math.PI]; }
  infos.push(info);
  /* the podium belongs to the pavilion over it: [from, to] going west */
  const m01 = (A[0] + A[1]) / 2, m12 = (A[1] + A[2]) / 2, SPAN = [[TE, m01], [m01, m12], [m12, L0], [L1, TW]];
  for (let n = 0; n < 4; n++){
    const st = newStruct(info), prev = curStruct; curStruct = st; st.roofColor = IA_TILE[0];
    const a = A[n], [gx, gz] = at(a, R), east = n === 0, west = n === 3;
    const mkGroup = (t, r) => { const [x, z] = at(t, r), g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = t; scene.add(g); regGroup(st, g); return g; };
    const flush = (g, L) => {
      const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); m.userData.info = info; pickables.push(m); return m; };
      mk(geoMerge(L.deco), decoMat); if (L.win.length) mk(geoMergeUV(L.win), iaWinMat); if (L.tile.length) mk(geoMergeUV(L.tile), iaRoofMat); if (L.wq.p.length) washMesh(L.wq, g);
    };
    const g = mkGroup(a, R), L = {deco:[], win:[], tile:[], wq:{p:[], u:[], c:[]}}, {deco, win, tile, wq} = L;
    /* polar (angle, radius) -> this pavilion's own coordinates */
    const q = (t, r, y) => [r * Math.sin(t - a), y, r * Math.cos(t - a) - R];
    const arc = (list, t0, t1, fn) => { const N = Math.max(1, Math.ceil(Math.abs(t1 - t0) * R / 3.2)); for (let i = 0; i < N; i++) fn(t0 + (t1 - t0) * i / N, t0 + (t1 - t0) * (i + 1) / N, i, N); };
    const wall = (t0, t1, r, y0, y1, col, out) => arc(deco, t0, t1, (p, s) => { const m = (p + s) / 2 - a; iaQuad(deco, q(p, r, y0), q(s, r, y0), q(s, r, y1), q(p, r, y1), col, [out * Math.sin(m), 0, out * Math.cos(m)]); });
    const flat = (t0, t1, r0, r1, y, col, up) => arc(deco, t0, t1, (p, s) => iaQuad(deco, q(p, r0, y), q(s, r0, y), q(s, r1, y), q(p, r1, y), typeof col === 'function' ? col() : col, [0, up, 0]));
    const endCap = (t, r0, r1, y0, y1, col, sgn) => iaQuad(deco, q(t, r0, y0), q(t, r1, y0), q(t, r1, y1), q(t, r0, y1), col, [sgn * Math.cos(t - a), 0, -sgn * Math.sin(t - a)]);
    const boxAt = (t, r, w, h, d, y, col) => { const p = q(t, r, y); deco.push(geoTint(geoAt(new THREE.BoxGeometry(w, h, d), p[0], p[1], p[2], 0, t - a, 0), col)); };
    const winAt = (kind, k, t, r, y, w, h, back) => { const p = q(t, r, y); iaWin(win, kind, k, p[0], p[1], p[2], w, h, t - a + (back ? Math.PI : 0)); };

    /* ---- the podium: a white curved wall with long slots of window, its deck a terrace with a rail, a clipped hedge along the foot ---- */
    { const [t0, t1] = SPAN[n], back = R - D / 2;
      wall(t0, t1, RF, 0, YP, K.WHITE, 1); wall(t0, t1, back, 0, YP, K.WHITE2, -1); flat(t0, t1, back, RF, YP, K.DECK, 1);
      wall(t0, t1, RF + .12, YP - .35, YP + .2, '#faf8f3', 1); flat(t0, t1, RF - .3, RF + .12, YP + .2, '#faf8f3', 1); wall(t0, t1, RF - .3, YP, YP + .2, '#e4e1d9', -1);
      if (east) endCap(t0, back, RF, 0, YP, K.WHITE, 1); if (west) endCap(t1, back, RF, 0, YP, K.WHITE, -1); if (n === 2) endCap(t1, back, RF, 0, YP, K.WHITE, -1); if (west) endCap(t0, back, RF, 0, YP, K.WHITE, 1);
      const span = Math.abs(t1 - t0), ns = Math.round(span * RF / 7);
      const door = n === 1 ? ns - 1 : -1;   /* the way into the basement, under the second pavilion */
      for (let k = 0; k < ns; k++){ const t = t0 + (t1 - t0) * (k + .5) / ns;
        if (k === door){ boxAt(t, RF - .1, 6.2, 3, .5, 1.5, '#d5d2ca'); boxAt(t, RF + .02, 5.4, 2.7, .4, 1.35, '#24282b'); for (const s of [-1, 1]) boxAt(t + s * 4.1 / RF, RF, 1.5, 2.4, .2, 1.2, '#4c5a60'); continue; }
        winAt('strip', k + n, t, RF + .05, 2.05, 4.9, .95); boxAt(t, RF + .02, 5.1, .1, .16, 1.52, '#cfccc4'); }
      /* rail: posts and two bars */
      const np = Math.round(span * RF / 2.1); for (let k = 0; k <= np; k++) boxAt(t0 + (t1 - t0) * k / np, RF - .12, .07, 1, .07, YP + .6, K.RAIL);
      for (const y of [1.12, .66]) wall(t0, t1, RF - .1, YP + y - .035, YP + y + .035, K.RAIL, 1), wall(t0, t1, RF - .14, YP + y - .035, YP + y + .035, K.RAIL, -1);
      /* the planting bed along the foot, with a pale kerb; it stops at the basement door */
      const HG = ['#3f7d36', '#4a8a3c', '#37702f', '#5a8c34'], nh = Math.round(span * RF / 1.7), td = door < 0 ? 9 : t0 + (t1 - t0) * (door + .5) / ns;
      for (let k = 0; k < nh; k++){ const t = t0 + (t1 - t0) * (k + .5) / nh; if (Math.abs(t - td) * RF < 5.4) continue; boxAt(t, RF + 1, 1.72, .75 + rr() * .25, 1.1, .4, HG[(rr() * 4) | 0]); if (rr() < .3) boxAt(t, RF + 1.75, 1.1, .4, .5, .22, rr() < .5 ? '#c4563a' : '#d8a33c'); boxAt(t, RF + 2.15, 1.76, .24, .22, .12, '#d2cec5'); }
      /* solid: the podium in short boxes that follow the curve */
      const nb = Math.ceil(span * RF / 13), r0 = back - .2, r1 = RF + .1;
      for (let k = 0; k < nb; k++){ const t = t0 + (t1 - t0) * (k + .5) / nb, [x, z] = at(t, (r0 + r1) / 2), c = addBox(x, z, span * RF / nb / 2, (r1 - r0) / 2, t); c.dead = true; LATE_COLS.push([c, undefined, st]); }
      const nf = Math.max(2, Math.round(span * R / 8)); for (let k = 0; k < nf; k++){ const t = t0 + (t1 - t0) * (k + .5) / nf, [x, z] = at(t, R + 11.8); addFp({t:0, x, z, w:span * (R + 11.8) / nf + .6, d:5.4, rot:t, color:'#e4dfd3'}); }
    }
    /* ---- the white band that sails over the terrace, all the way round (over the lobby's drive as well) ---- */
    { const E = n === 2 ? L1 : SPAN[n][1], t0 = SPAN[n][0], r0 = R + 5, r1 = R + 12.6;
      wall(t0, E, r1, YB, YC, K.WHITE, 1); wall(t0, E, r1 + .1, YB + .2, YB + .34, '#c9c6be', 1); flat(t0, E, r0, r1, YB, '#cfccc5', -1); flat(t0, E, r0, r1, YC, '#c4c1b9', 1);
      wall(t0, E, r1 - .3, YC, YC + .55, K.WHITE2, -1); wall(t0, E, r1, YC, YC + .55, K.WHITE, 1); flat(t0, E, r1 - .3, r1, YC + .55, '#faf8f3', 1);
      if (east){ endCap(t0, r0, r1, YB, YC + .55, K.WHITE, 1); for (const r of [R + 6.4, R + 11.6]) boxAt(t0 - .5 / R, r, .7, YB - YP, .7, (YB + YP) / 2, K.WHITE); }
      if (west){ endCap(E, r0, r1, YB, YC + .55, K.WHITE, -1); boxAt(E + .5 / R, R + 11.6, .7, YB - YP, .7, (YB + YP) / 2, K.WHITE); } }

    /* ---- the pavilion: main floor set back behind the terrace, a low floor over the band, two floors of guest rooms in the white grid, a floor of red posts under the eaves ---- */
    tbox(deco, W - .4, YB - YP + 1, D - 2.4, 0, (YP + YC) / 2, -.6, K.BRICK); tbox(deco, W - .2, YE - YC - .3, D - 2.2, 0, (YE + YC - .3) / 2, 0, K.BRICK);
    const zf = D / 2 - 1.1, zm = D / 2 - 1.8;
    for (let k = 0; k < 4; k++){ const x = -9.9 + k * 6.6; iaWin(win, 'shop', k + n, x, 5.35, zm + .06, 4.9, 3.6); tbox(deco, 1.1, YB - YP, .5, x + 3.3, (YB + YP) / 2, zm + .1, K.BRICK2); iaWin(win, 'strip', k + n * 2, x, 9.75, zf + .05, 4.8, 1.25); }
    for (const s of [1, -1]){                                      /* front, back */
      const Z = o => s * (zf + o), ry = s > 0 ? 0 : Math.PI, x1 = W / 2 - 3, nb = 12, bw = (x1 + W / 2) / nb, X = x => s * x;   /* the last bay toward the east end is a brick panel */
      for (const [y, h, d] of [[10.95, .75, 1.7], [14.25, .5, 1.5], [17.55, .7, 1.7]]) tbox(deco, W + .5, h, d, 0, y, Z(.6), K.WHITE);
      for (let k = 0; k <= nb; k++){ const x = -W / 2 + k * bw, edge = k === 0 || k === nb; tbox(deco, edge ? .7 : .42, 6.6, edge ? 1.6 : 1.25, X(x + (k === 0 ? .1 : 0)), 14.25, Z(.55), K.WHITE); }
      tbox(deco, .75, 6.6, 1.6, X(W / 2 - .1), 14.25, Z(.55), K.WHITE);
      for (const y of [12.65, 15.9]) for (let k = 0; k < nb; k++) iaWin(win, 'slim', (rr() * 8) | 0, X(-W / 2 + (k + .5) * bw), y, Z(.06), bw - .72, 2.6, ry);
      for (let k = 0; k < 9; k++){ const x = -W / 2 + 1.5 + k * (W - 3) / 8; if (k < 8) iaWin(win, 'attic', (rr() * 8) | 0, x + (W - 3) / 16, 18.75, Z(.06), 2.6, 1.45, ry); tbox(deco, .42, 1.9, .5, x, 18.8, Z(.35), K.POST); }
      if (s < 0){ for (let k = 0; k < 6; k++) iaWin(win, 'strip', k + n, -11 + k * 4.4, 9.4, Z(.06), 3.2, 1.3, ry); for (let k = 0; k < 5; k++) iaWin(win, 'shop', k, -10 + k * 5, 5.4, -(D / 2 - .6) - .06, 3.4, 2.6, ry); tbox(deco, W, .5, 1.4, 0, 8.2, -D / 2 - .1, K.WHITE); }
    }
    for (const s of [1, -1]){                                      /* the two short sides: white floor lines, oxblood panels at the front corner */
      for (const [y, h] of [[10.95, .75], [14.25, .5], [17.55, .7]]) tbox(deco, .5, h, D - 1.4, s * (W / 2), y, 0, K.WHITE);
      for (const y of [12.65, 15.9]) tbox(deco, .3, 2.7, 3.6, s * (W / 2 - .02), y, zf - 2.2, K.RED);
      tbox(deco, .5, 1.9, .42, s * (W / 2 - .1), 18.8, zf - .1, K.POST);
    }
    iaRoof(tile, deco, W / 2 + 1.8, D / 2 + 1.9, 7.4, 6.5, YE);
    /* night: the grid lit from below at both ends and here and there between, a warm line under the eaves, the terrace glowing under the band */
    for (const s of [1, -1]){ for (const x of [-W / 2 + .3, -W / 4, 0, W / 4, W / 2 - .3]) washQuad(wq, true, x - .3, x + .3, 11.3, 18, s * (zf + 1.5), WASH_WARM); washQuad(wq, true, -W / 2, W / 2, YE - .4, YE - 2.3, s * (zf + .12), WASH_ORANGE, 0, .8); }
    washQuad(wq, true, -W / 2, W / 2, YB, YP, zm + .4, WASH_WARM, .2, .75);

    /* ---- between two pavilions: a narrow set-back link with open balconies and a flat white roof; at terrace level a round moon window ---- */
    if (n < 2){ const t = (A[n] + A[n + 1]) / 2;
      boxAt(t, R - .5, 6.4, YE - YP - 1, 12.4, (YE - 1 + YP) / 2, '#4e4541'); boxAt(t, R - .3, 6.2, .5, 14.6, YE - .7, K.WHITE);
      for (const y of [11, 14.25, 17.5]) boxAt(t, R + 6.4, 5.6, .34, 2.6, y - .3, K.WHITE), boxAt(t, R + 7.6, 5.4, .9, .16, y + .3, K.WHITE2), boxAt(t, R - 7.2, 5.6, .5, 1.4, y, K.WHITE);
      boxAt(t, R + 5.9, 6.6, YB - YP, 1, (YB + YP) / 2, K.BRICK);
      { const p = q(t, R + 6.46, 5.5); deco.push(geoTint(geoAt(new THREE.CircleGeometry(1.35, 20).toNonIndexed(), p[0], p[1], p[2], 0, t - a, 0), '#1f1c1b'), geoTint(geoAt(new THREE.TorusGeometry(1.42, .15, 4, 20).toNonIndexed(), p[0], p[1], p[2], 0, t - a, 0), '#6b4a34')); }
      for (const [y, k] of [[12.7, 1], [15.9, 4]]) winAt('slim', k, t - 1.1 / R, R + 5.76, y, 1.4, 2.4), winAt('slim', k + 2, t + 1.1 / R, R + 5.76, y, 1.4, 2.4);
    }
    /* ---- the east end: a brick stair tower with a curved front, white floor lines, one column of slits, a white parapet that steps up at the back ---- */
    const tower = (pts, y0, y1, col, grow) => { const c = pts.reduce((o, p) => [o[0] + p[0] / pts.length, o[1] + p[1] / pts.length], [0, 0]), Q2 = pts.map(p => { const dx = p[0] - c[0], dz = p[1] - c[1], l = Math.hypot(dx, dz); return [p[0] + dx / l * (grow || 0), p[1] + dz / l * (grow || 0)]; });
      Q2.forEach((p, i) => { const s = Q2[(i + 1) % Q2.length]; iaQuad(deco, [p[0], y0, p[1]], [s[0], y0, s[1]], [s[0], y1, s[1]], [p[0], y1, p[1]], col, [(p[0] + s[0]) / 2 - c[0], 0, (p[1] + s[1]) / 2 - c[1]]); });
      for (let i = 1; i < Q2.length - 1; i++) for (const [y, up] of [[y1, 1], [y0, -1]]) iaQuad(deco, [Q2[0][0], y, Q2[0][1]], [Q2[i][0], y, Q2[i][1]], [Q2[i + 1][0], y, Q2[i + 1][1]], [Q2[i + 1][0], y, Q2[i + 1][1]], col, [0, up, 0]); };
    if (east || west){
      const s = east ? 1 : -1, x0 = W / 2 - .6, ex = east ? [2.6, 4.6, 5.2, 4.6, 2.8] : [1.6, 2.1, 2.2, 2.1, 1.6], pts = [[x0, -D / 2 - .4], [x0 + ex[0], -D / 2 - .4], [x0 + ex[1], -5], [x0 + ex[2], 0], [x0 + ex[3], 4.4], [x0 + ex[4], 7.2], [x0, 7.2]].map(([x, z]) => [s * x, z]);
      tower(pts, YP, 18.6, K.BRICK); for (const y of [YC - .2, 11, 14.25, 17.4]) tower(pts, y - .14, y + .14, K.WHITE, .14);
      tower(pts, 18.6, 20.9, K.WHITE, .22); tbox(deco, 2.4, 1.9, 2.2, s * (x0 + 1.3), 21.8, -D / 2 + 1, K.WHITE);
      if (east) for (const y of [5.6, 9.7, 12.6, 15.8]) iaWin(win, 'slim', (y * 3) | 0, x0 + 4.98, y, -1.6, .95, 1.8, Math.PI / 2 + .1);
    }
    flush(g, L);

    /* solid boxes that stood in while the trees were scattered */
    { const [px, py] = IAEC_GHOST[3 - n], [x, z] = P(px, py); LATE_COLS.push([null, addBox(x, z, S(38) / 2 + .7, S(24) / 2 + .7, 3 * D2R), st]); }
    addFp({t:0, x:gx, z:gz, w:W + 2, d:D + 1, rot:a});
    if (west) iaLobby(st, mkGroup, flush, info);
    curStruct = prev;
  }
  iaecGarden(info);
}

/* ---------- the lobby between the third and the fourth pavilion: local x runs along the front, +z out of the door ---------- */
function iaLobby(st, mkGroup, flush, info){
  const {R, at, aL, RF, L0, L1} = IAEC, K = IA_COL, g = mkGroup(aL, R), L = {deco:[], win:[], tile:[], wq:{p:[], u:[], c:[]}}, {deco, win, tile, wq} = L;
  /* the two brick towers with their blank white parapets: a single high wall on the east one, steps climbing to the back on the west one */
  for (const [x, w, y1] of [[8.2, 6.4, 18.4], [-8.4, 6.8, 17.4]]){
    tbox(deco, w, y1, 21, x, y1 / 2, -.2, K.BRICK); for (const y of [4.4, 8.6, 11.6, 14.6]) tbox(deco, w + .3, .3, 21.3, x, y, -.2, K.WHITE);
    for (const y of [6.4, 10.1, 13.1]) iaWin(win, 'slim', (y * 5) | 0, x, y, 10.36, 1.1, 1.9); tbox(deco, w * .42, y1 - .6, .8, x + Math.sign(x) * w * .26, y1 / 2, 10.6, K.BRICK2);
  }
  tbox(deco, 6.8, 5.4, 21.4, 8.2, 20.9, -.2, K.WHITE); tbox(deco, 6.9, .3, 21.5, 8.2, 18.5, -.2, K.WHITE2);
  tbox(deco, 7.2, 3.2, 21.4, -8.4, 18.8, -.2, K.WHITE); tbox(deco, 7.2, 5.6, 9, -8.4, 22.4, -6.4, K.WHITE); for (let k = 0; k < 4; k++) tbox(deco, 7.2, 4.4 - k * 1.05, 1.5, -8.4, 20.4 + (4.4 - k * 1.05) / 2, -1.15 + k * 1.5, K.WHITE);
  /* the hall: a tall glass front, a tiled slope running up between the towers, a lower block with a white band behind */
  tbox(deco, 10.4, 8.4, 14, 0, 4.2, -3.6, '#6d5a4c'); tbox(deco, 10, 5.4, 6, 0, 11, -7.4, K.BRICK); tbox(deco, 10.2, .9, 6.6, 0, 13.7, -7.4, K.WHITE);
  for (const x of [-2.5, 2.5]) iaWin(win, 'door', x > 0 ? 1 : 0, x, 3.95, 3.46, 4.9, 6.9); tbox(deco, .5, 7.2, .6, 0, 3.9, 3.5, K.WHITE); for (const s of [-1, 1]) tbox(deco, .5, 7.2, .7, s * 5, 3.9, 3.5, K.WHITE);
  tbox(deco, 4.2, 2.7, .3, 0, 1.6, 3.62, '#2a3237'); for (const x of [-1.05, 0, 1.05]) tbox(deco, .08, 2.5, .1, x, 1.5, 3.8, '#aab2b6'); tbox(deco, 4.6, .3, 1.4, 0, 3.1, 4.1, K.RED);
  { const y0 = 9, y1 = 14.2, z0 = 8.4, z1 = -4.4, v = Math.hypot(y1 - y0, z0 - z1) / TILE_V, u = 10 / TILE_U, ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.Float32BufferAttribute([-5, y0, z0, 5, y0, z0, 5, y1, z1, -5, y0, z0, 5, y1, z1, -5, y1, z1], 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2)); ge.computeVertexNormals(); { const c = new THREE.Color(IA_TILE[1]), a = []; for (let i = 0; i < 6; i++) a.push(c.r, c.g, c.b); ge.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); } tile.push(ge); tbox(deco, 10, .5, .4, 0, y1 + .1, z1, K.WHITE); }
  /* low back wing: brick with a white band, two small white roof lights */
  tbox(deco, 20.6, 4.2, 3.2, 0, 2.1, -11.6, K.BRICK); tbox(deco, 21, .8, 3.6, 0, 4.5, -11.6, K.WHITE); for (let k = 0; k < 4; k++) iaWin(win, 'shop', k, -7.8 + k * 5.2, 2, -13.26, 3.6, 2.8, Math.PI);
  /* the canopy over the drive, on four white posts, with the name across its front */
  const cz0 = 11.6, cz1 = 17.2; tbox(deco, 14, 1, cz1 - cz0, 0, 8, (cz0 + cz1) / 2, K.WHITE); tbox(deco, 14.3, .22, cz1 - cz0 + .15, 0, 8.6, (cz0 + cz1) / 2, '#faf8f3'); tbox(deco, 13.4, .06, cz1 - cz0 - .6, 0, 7.48, (cz0 + cz1) / 2, '#efe2c8');
  for (const x of [-6.3, -3.4, 3.4, 6.3]){ tbox(deco, .75, 7.4, .75, x, 3.8, cz1 - .8, K.WHITE); tbox(deco, 1.05, .5, 1.05, x, .32, cz1 - .8, '#bdb8ad'); const [cx, cz] = at(aL + Math.atan2(x, R + cz1 - .8), Math.hypot(x, R + cz1 - .8)), c = addCircle(cx, cz, .55); c.dead = true; LATE_COLS.push([c, undefined, st]); }
  /* steps up to the terraces, one flight on each side of the drive */
  for (const [t0, s] of [[L0, 1], [L1, -1]]) for (let k = 0; k < 8; k++){ const t = t0 - s * (k + .5) * .34 / RF, rm = R + 11.9, h = 3.4 - (k + 1) * .378; if (h < .05) continue;
    deco.push(geoTint(geoAt(new THREE.BoxGeometry(.36, h, 4.6), rm * Math.sin(t - aL), h / 2, rm * Math.cos(t - aL) - R, 0, t - aL, 0), k % 2 ? '#d9d6ce' : '#cfccc4')); }
  washQuad(wq, true, -5, 5, 7.6, .4, 3.95, WASH_WARM, .1, .7); for (const x of [-8.4, 8.2]) washQuad(wq, true, x - 2.6, x + 2.6, .6, 13, 11.1, WASH_WARM);
  flush(g, L);
  { const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.6, .9), iaSignMat()); sign.position.set(0, 8, cz1 + .03); g.add(sign); sign.userData.info = info; pickables.push(sign); }
  const solid = (lx, lz, hx, hz) => { const [x0, z0] = at(aL, R + lz), c = addBox(x0 + lx * Math.cos(aL), z0 - lx * Math.sin(aL), hx, hz, aL); c.dead = true; LATE_COLS.push([c, undefined, st]); };
  solid(0, -4.8, 11.6, 8.6); solid(8.2, 2.4, 3.4, 8.6); solid(-8.4, 2.4, 3.6, 8.6);
  for (const [t0, s] of [[L0, 1], [L1, -1]]){ const [x, z] = at(t0 - s * 1.25 / RF, R + 11.9), c = addBox(x, z, 1.4, 2.4, t0); c.dead = true; LATE_COLS.push([c, undefined, st]); }
  { const [x, z] = at(aL, R); addFp({t:0, x, z, w:21, d:21, rot:aL}); const [lx, lz] = at(IAEC.A[2], R); addLabel(info.name, lx, 32, lz, true); }
}
/* gilt letters on the white canopy */
function iaSignMat(){
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 96; const g = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO;
  const paint = () => { g.fillStyle = IA_COL.WHITE; g.fillRect(0, 0, 1024, 96); g.fillStyle = '#8a2a1c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 74px "Noto Serif SC","Songti SC",serif'; '国际学术交流中心'.split('').forEach((ch, i) => g.fillText(ch, 512 + (i - 3.5) * 108, 51)); t.needsUpdate = true; };
  paint(); document.fonts && document.fonts.ready.then(paint);
  const m = new THREE.MeshStandardMaterial({map:t, roughness:.6, emissive:'#d8b27c', emissiveMap:t, emissiveIntensity:0}); wallMats.push(m); return m;   /* lit at night, like the windows */
}

/* ---------- on the ground: the brick walk along the podium, the paved court in front of the lobby and its drive out to the road, two round planters, the pool behind ---------- */
function iaecGarden(info){
  const {R, A, at, RF, aL, L0, L1, TE, TW} = IAEC, rr = mkRng(5050), F2 = [], H2 = [];
  const BR = ['#9c6455', '#955e50', '#a16858', '#905b4d'], SL = ['#a39e93', '#9c978c', '#a9a499', '#969186'];
  const piece = (t0, t1, r0, r1, y, col) => { const c = [[t0, r1], [t1, r1], [t1, r0], [t0, r0]].map(([t, r]) => { const [x, z] = at(t, r); return [x, y, z]; }); iaQuad(F2, ...c, col, [0, 1, 0]); };
  const ring = (t0, t1, r0, r1, y, cols, st, sr) => { const nt = Math.max(1, Math.round(Math.abs(t1 - t0) * r1 / st)), nr = Math.max(1, Math.round((r1 - r0) / sr)); for (let i = 0; i < nt; i++) for (let j = 0; j < nr; j++) piece(t0 + (t1 - t0) * i / nt, t0 + (t1 - t0) * (i + 1) / nt, r0 + (r1 - r0) * j / nr, r0 + (r1 - r0) * (j + 1) / nr, y, cols[(rr() * cols.length) | 0]); };
  ring(TE, L0, RF + 2.25, RF + 5, .065, BR, 2.8, 1.4); ring(L1, TW, RF + 2.25, RF + 5, .065, BR, 2.8, 1.4);
  ring(L0, L1, R + 3, RF + 17.5, .07, SL, 3, 3); for (const t of [L0, L1]) ring(t - .6 / RF, t + .6 / RF, RF + 2, RF + 17.5, .075, BR, 1.2, 2);
  ring(L0, L1, RF + 17.5, RF + 18.6, .075, BR, 2, 1.1);
  { const hw = 4.6 / (RF + 24); ring(aL - hw, aL + hw, RF + 18.6, RF + 31, .07, SL, 2.3, 2.6); for (const s of [-1, 1]) ring(aL + s * hw - .35 / RF, aL + s * hw + .35 / RF, RF + 18.6, RF + 31, .075, BR, 1, 2); }
  { const t0 = (A[0] + A[1]) / 2, t1 = (A[1] + A[2]) / 2, ns = Math.round((t0 - t1) * RF / 7), t = t0 + (t1 - t0) * (ns - .5) / ns; ring(t - 5 / RF, t + 5 / RF, RF, RF + 2.25, .066, BR, 1.6, 1.15); }   /* in front of the basement door */
  /* no tree stands on the walk (js/42-gate.js clears what is within 3.6 m of these lines, once everything is placed) */
  for (const [a, b] of [[TE, L0], [L1, TW]]){ const n = Math.max(2, Math.round((a - b) * RF / 9)); for (let i = 0; i < n; i++) ROW_LINKS.push([at(a + (b - a) * i / n, RF + 3.6), at(a + (b - a) * (i + 1) / n, RF + 3.6)]); }
  /* the court belongs to no pavilion (like the other lawns and squares it stays when the building is swallowed) */
  const lump = (x, z, r, y, col) => H2.push(geoTint(new THREE.IcosahedronGeometry(r, 1).scale(1, .8, 1).translate(x, y, z), col));
  for (const s of [-1, 1]){ const t = aL + s * 9.6 / (RF + 14), [x, z] = at(t, RF + 14);
    H2.push(geoTint(new THREE.CylinderGeometry(1.75, 1.75, .5, 20).translate(x, .25, z), '#d8d5cd'), geoTint(new THREE.CylinderGeometry(1.5, 1.5, .1, 20).translate(x, .52, z), '#5c4632'));
    for (let k = 0; k < 6; k++){ const a = k / 6 * Math.PI * 2; lump(x + Math.cos(a) * .85, z + Math.sin(a) * .85, .5 + rr() * .12, .85, k % 2 ? '#4a8a3c' : '#c4563a'); } lump(x, z, .95, 1.25, '#3f7d36');
    const c = addCircle(x, z, 1.8); c.dead = true; LATE_COLS.push([c, undefined, {cols:[]}]); }
  /* the pool behind the second and third pavilions: a pebble-shaped pool in a pale deck, a round bed of shrubs at one end */
  { const [px, pz] = at(-3 * D2R, R - 20.5), blob = (k, y, col) => { const N = 26, p = i => { const a = i / N * Math.PI * 2, r = 1 + .16 * Math.sin(2 * a + .6) + .08 * Math.cos(3 * a); return [px + Math.cos(a) * (6.2 * r + k), y, pz + Math.sin(a) * (3 * r + k)]; }; for (let i = 0; i < N; i++) iaQuad(F2, [px, y, pz], p(i), p(i + 1), p(i + 1), col, [0, 1, 0]); };
    blob(1.9, .07, '#d9d5cb'); blob(.35, .085, '#f2f0ea'); blob(0, .1, '#6cc3cf'); blob(-1.3, .11, '#58b3c6');
    H2.push(geoTint(new THREE.CylinderGeometry(1.3, 1.3, .4, 16).translate(px + 4.6, .2, pz - 1.2), '#c9a184')); for (let k = 0; k < 4; k++) lump(px + 4.6 + Math.cos(k * 1.57) * .6, pz - 1.2 + Math.sin(k * 1.57) * .6, .55, .7, k % 2 ? '#4a8a3c' : '#5a8c34');
    const c = addBox(px, pz, 6.4, 2.9, 0); c.dead = true; LATE_COLS.push([c, undefined, {cols:[]}]); }
  const fm = new THREE.Mesh(geoMerge(F2), regWet(flatMat('#ffffff', 3, {vertexColors:true}), .4)); fm.receiveShadow = true; scene.add(fm);
  const hm = new THREE.Mesh(geoMerge(H2), decoMat); hm.castShadow = hm.receiveShadow = true; scene.add(hm);
}
