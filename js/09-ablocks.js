/* XMUM 校园漫游 · A 区教学楼的真实样子：A1、A2、A4、A5 四栋「从楼」和 A3 主楼正面。
   照学校官网 360° 航拍全景和校园照片建：方形的楼，四个角各有一片以楼角为圆心的扇形红瓦顶，从四边的中点（最高）向楼角落下去，围着一个露天小平台；
   四片扇形中间是一块四角星形的深色玻璃顶；每面墙正中是白色三角山墙，下面一排排细白竖板夹着窄窗，四角是开敞的外廊；底层是方石柱的架空层。
   在 js/00-core.js 之后、js/10-world.js 之前加载，由 10-world 调用。 */
'use strict';
/* facade textures: 4 bays x 4 floors. narrow: slim dark windows between the white fins of the side blocks; wide: A3's red-framed windows over white parapets */
function slimFacade(wide){
  const S2 = 256, K = FACADE_PX / S2, D = mkRng(wide ? 5521 : 5507);
  const a = document.createElement('canvas'); a.width = a.height = FACADE_PX; const g = a.getContext('2d');
  const b = document.createElement('canvas'); b.width = b.height = FACADE_PX; const e = b.getContext('2d');
  g.scale(K, K); e.scale(K, K); g.fillStyle = wide ? '#efeeea' : '#eceae4'; g.fillRect(0, 0, S2, S2); e.fillStyle = '#000'; e.fillRect(0, 0, S2, S2);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++){
    const x = c * 64, y = r * 64, x0 = wide ? x + 4 : x + 19, w = wide ? 56 : 26, y0 = y + (wide ? 8 : 12), h = wide ? 32 : 36;
    g.fillStyle = 'rgba(90,82,70,.16)'; g.fillRect(x, y + 60, 64, 2);
    g.fillStyle = wide ? '#7d2a20' : '#b9b3a7'; g.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    const gr = g.createLinearGradient(0, y0, 0, y0 + h); gr.addColorStop(0, '#1d262d'); gr.addColorStop(1, '#3a4a55'); g.fillStyle = gr; g.fillRect(x0, y0, w, h);
    g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(x0 + w * .55, y0, w * .25, h);
    g.fillStyle = wide ? '#93352a' : '#6d6a64'; for (const t of wide ? [.25, .5, .75] : [.5]) g.fillRect(x0 + w * t - 1, y0, 2, h); g.fillRect(x0, y0 + h * .32, w, 1.6);
    g.fillStyle = 'rgba(40,34,26,.28)'; g.fillRect(x0 - 2, y0 + h + 2, w + 4, 2);
    if (D() < .2){ e.fillStyle = D() < .75 ? '#ffcf86' : '#eaf4ff'; e.fillRect(x0, y0, w, h); e.fillStyle = '#000'; for (const t of wide ? [.25, .5, .75] : [.5]) e.fillRect(x0 + w * t - 1, y0, 2, h); }
  }
  const mk = cv => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t; };
  const m = new THREE.MeshStandardMaterial({map:mk(a), emissiveMap:mk(b), emissive:0xffffff, emissiveIntensity:0, roughness:.8, vertexColors:true});
  wallMats.push(m); return m;   /* applyTime() lights the windows of everything in wallMats */
}
const slimMat = slimFacade(false), a3Mat = slimFacade(true);
const FAN = {STONE:'#c6bfb1', STONE2:'#aca496', WHITE:'#f1efea', FIN:'#eeece6', DARK:'#3a3d40', GLASS:'#33424f'};

/* one side block. o: {name, tag, desc, xz:[x, z], rot (degrees, as building()), size, ghost:{px, py, wp, dp, rot}: the box that stood in while the scenery was placed} */
function fanBlock(o){
  const [x, z] = o.xz, w = o.size || 56, hw = w / 2, rot = -o.rot * D2R, st = newStruct(o), prev = curStruct; curStruct = st; st.roofColor = '#c4502a';
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g); regGroup(st, g);
  const deco = [], walls = [], gran = [], roofs = {tile:[], ridge:[]}, glass = [], wq = {p:[], u:[], c:[]};
  const F = FAN, YS = 5.4, YE = 22.6, FL = 5, fh = (YE - YS - .5) / FL, CZ = 8.6, RISE = 9.4, R0 = 10.2, R1 = hw - .5, YT = YE - 2.8;   /* YS slab over the open ground floor, YE eaves, CZ corner bays, R0 / R1 the fans, YT the corner terraces */
  /* the four sides: calls f(put, s) with put(along, y, out, w along, h, depth, colour) on that side; out is measured from the building line */
  const sides = f => { for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) f((t, y, out, a, h, dp, col) => ax ? tbox(deco, dp, h, a, s * (hw + out), y, t, col) : tbox(deco, a, h, dp, t, y, s * (hw + out), col), ax, s); };
  /* ---- plinth, the open ground floor: square stone piers under a slab; the glazed ground-floor rooms stand back (4 m at the front, a walk you can use) ---- */
  gran.push(new THREE.BoxGeometry(w + 3.4, .3, w + 3.4).translate(0, .15, 0));
  tbox(deco, w - 3, YS, w - 5.2, 0, YS / 2, -1.1, '#4a4d4f');
  for (let k = 0; k < 9; k++) tbox(deco, 2.6, 3.1, .12, -hw + 7 + k * (w - 14) / 8, 1.9, hw - 3.72, k === 4 ? '#8f2f22' : '#26323a');
  tbox(deco, w + 1.1, .75, w + 1.1, 0, YS + .1, 0, F.STONE); tbox(deco, w + 1.5, .22, w + 1.5, 0, YS + .56, 0, F.STONE2);
  const NP = 12, px = k => -hw + .75 + (w - 1.5) * k / NP;
  sides((put, ax) => { for (let k = ax ? 1 : 0; k < (ax ? NP : NP + 1); k++){ put(px(k), YS / 2, -.75, 1.35, YS, 1.35, F.STONE); put(px(k), .5, -.75, 1.75, .5, 1.75, F.STONE2); } });
  /* the porch in the middle of the front: four taller piers and a parapet */
  { const PW2 = 7, PD = 3.4; for (const u of [-PW2 + .7, -2.3, 2.3, PW2 - .7]) tbox(deco, 1.4, YS, 1.4, u, YS / 2, hw + PD - .7, F.STONE);
    tbox(deco, PW2 * 2 + .5, .85, PD + .3, 0, YS + .1, hw + PD / 2, F.STONE); tbox(deco, PW2 * 2 + .8, .9, .35, 0, YS + .95, hw + PD, F.STONE); for (const s of [-1, 1]) tbox(deco, .35, .9, PD, s * (PW2 + .22), YS + .95, hw + PD / 2, F.STONE);
    tbox(deco, PW2 * 2 - .4, .12, PD, 0, .32, hw + PD / 2, '#bdb8ad'); }
  /* ---- the floors above: a cross of white walls, open galleries in the four corners ---- */
  const H2 = YE - YS - .5, ym = YS + .5 + H2 / 2, arm = w - CZ * 2;
  walls.push(wallBox(arm, H2, w - 1.1, FL, {foot:false}).translate(0, ym, 0), wallBox(w - 1.1, H2, arm, FL, {foot:false}).translate(0, ym, 0));
  tbox(deco, w - 5.4, H2 - 2.8, w - 5.4, 0, ym - 1.4, 0, '#5a5650');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]){
    const cx = sx * (hw - CZ / 2), cz = sz * (hw - CZ / 2);
    for (let f = 0; f <= FL; f++){ const y = YS + .5 + f * fh - (f === FL ? 2.8 : 0); if (f === FL - 0 && y < YS + 1) continue;
      tbox(deco, CZ, .34, CZ, cx, y, cz, F.WHITE);
      tbox(deco, CZ, 1.05, .22, cx, y + .6, sz * (hw - .28), F.WHITE); tbox(deco, .22, 1.05, CZ, sx * (hw - .28), y + .6, cz, F.WHITE); }
    /* the piers of the galleries, and the red-roofed turret standing on the corner */
    for (const t of [hw - .7, hw - CZ / 2 - .2]){ tbox(deco, 1.25, H2 - (t < hw - 1 ? 1.6 : 0), 1.25, sx * t, YS + .5 + (H2 - (t < hw - 1 ? 1.6 : 0)) / 2, sz * (hw - .62), F.FIN); if (t < hw - 1) tbox(deco, 1.25, H2 - 1.6, 1.25, sx * (hw - .62), YS + .5 + (H2 - 1.6) / 2, sz * t, F.FIN); }
    const T = 5.4, tx = sx * (hw - T / 2 - .1), tz = sz * (hw - T / 2 - .1);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tbox(deco, .95, 3.4, .95, tx + a * (T / 2 - .5), YE - 1.1, tz + b * (T / 2 - .5), F.FIN);
    tbox(deco, T + .3, .45, T + .3, tx, YE + .5, tz, F.WHITE);
    roofParts(T, T, 2.1, .9, tx, YE + .72, tz, roofs); tbox(deco, 1.3, .9, 1.3, tx, YE + 3.0, tz, F.FIN); tbox(deco, 1.75, .3, 1.75, tx, YE + 3.5, tz, F.WHITE);
  }
  /* fins between the windows, one per bay (the texture repeats every ~4.5 m; its windows sit between them), a coping, the arched niche under the gable */
  const nb = Math.max(1, Math.round(arm / 4.5)) ;
  sides((put, ax, s) => {
    for (let k = 0; k <= nb * 2; k++){ const t = -arm / 2 + arm * k / (nb * 2); if (Math.abs(t) < 1 ) continue; const wide2 = k === 0 || k === nb * 2; put(t, YS + .5 + (H2 - (wide2 ? 0 : 1.1)) / 2, -.2, wide2 ? 1.2 : .72, H2 - (wide2 ? 0 : 1.1), .95, F.FIN); }
    /* the niche: a stone surround, a round-headed dark opening */
    put(0, YE - 2.9, -.18, 4.5, 7, .9, '#c9c2b5');
    const arch = new THREE.Shape(); arch.moveTo(-1.35, -2.6); arch.lineTo(1.35, -2.6); arch.lineTo(1.35, 1); arch.absarc(0, 1, 1.35, 0, Math.PI, false); arch.lineTo(-1.35, -2.6);
    const ag = new THREE.ShapeGeometry(arch, 8).toNonIndexed().rotateY(ax ? s * Math.PI / 2 : s > 0 ? 0 : Math.PI).translate(ax ? s * (hw + .3) : 0, YE - 2.9, ax ? 0 : s * (hw + .3)); deco.push(geoTint(ag, '#24292d'));
    /* night: uplights on the fins, a glow under the slab */
    const out = s * (hw + .33); for (let k = 0; k <= nb * 2; k += 2){ const t = -arm / 2 + arm * k / (nb * 2); washQuad(wq, !ax, t - .5, t + .5, YS + .8, YS + 15, out, WASH_WARM); }
    for (const c of [-1, 1]) washQuad(wq, !ax, c * (hw - .7) - .6, c * (hw - .7) + .6, YS + .8, YS + 15, out, WASH_WARM);
    washQuad(wq, !ax, -hw, hw, YS - .3, .3, s * (hw - (ax ? 1.35 : s > 0 ? 3.6 : 1.35)), WASH_WARM, .25, .7);
  });
  /* ---- the gables: a white triangle on every side, from the edge of one corner terrace over the middle to the other ---- */
  const half = hw - R0, yG = t => YE + RISE * (1 - Math.abs(t) / half);   /* height of the gable (and of the tiles behind it) at t from the middle */
  const side3 = (ax, s, t, y, out) => ax ? [s * (hw + out), y, t] : [t, y, s * (hw + out)];
  const tri = (a, b, c, e, col, dir) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], d = (uy * vz - uz * vy) * dir[0] + (uz * vx - ux * vz) * dir[1] + (ux * vy - uy * vx) * dir[2];
    const L = d >= 0 ? [a, b, c, a, c, e] : [a, c, b, a, e, c], ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(L.flat(), 3)); ge.computeVertexNormals(); return col ? geoTint(ge, col) : ge; };
  sides((put, ax, s) => {
    const O = ax ? [s, 0, 0] : [0, 0, s], I = O.map(v => -v), N = 12;
    for (const c of [-1, 1]) for (let k = 0; k < N; k++){ const t0 = c * half * k / N, t1 = c * half * (k + 1) / N, y0 = yG(t0) + .45, y1 = yG(t1) + .45, p = (t, y, out) => side3(ax, s, t, y, out);
      deco.push(tri(p(t0, YE - 1.2, .02), p(t1, YE - 1.2, .02), p(t1, y1, .02), p(t0, y0, .02), F.WHITE, O), tri(p(t0, YE - 1.2, -.7), p(t1, YE - 1.2, -.7), p(t1, y1, -.7), p(t0, y0, -.7), '#dedbd4', I),
        tri(p(t0, y0, -.8), p(t1, y1, -.8), p(t1, y1, .16), p(t0, y0, .16), '#d9c3b4', [0, 1, 0])); }
    put(0, YE + RISE + 1.0, -.6, 1.9, 1.9, 1.9, F.WHITE); put(0, YE + RISE + 2.05, -.6, 2.5, .35, 2.5, F.FIN);   /* the cap at the point */
    put(0, YE + RISE - 3.4, .06, .8, 1.1, .12, '#8a8780');
  });
  /* ---- the four fans: tiles between R0 and R1 round each building corner, a white rim along the top edge, an open terrace inside ---- */
  const NA = 16, NR = 6, arcs = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]){
    const P = (a, r, y) => [sx * (hw - r * Math.cos(a)), y, sz * (hw - r * Math.sin(a))], yr = r => YE + RISE * Math.pow(Math.max(0, (r - R0) / (hw - R0)), 1.12), pos = [], uv = [], up = [0, 1, 0], rim = [];
    for (let i = 0; i < NA; i++){
      const a0 = i / NA * Math.PI / 2, a1 = (i + 1) / NA * Math.PI / 2;
      for (let j = 0; j < NR; j++){
        const r0 = R0 + (R1 - R0) * j / NR, r1 = R0 + (R1 - R0) * (j + 1) / NR, q4 = [P(a0, r0, yr(r0)), P(a1, r0, yr(r0)), P(a1, r1, yr(r1)), P(a0, r1, yr(r1))];
        const u0 = a0 * R1 * .72 / TILE_U, u1 = a1 * R1 * .72 / TILE_U, v0 = r0 / TILE_V, v1 = r1 / TILE_V, U = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
        const flip = sx * sz > 0; for (const k of flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]){ pos.push(...q4[k]); uv.push(...U[k]); }
      }
      const mid = (a0 + a1) / 2, inw = [sx * Math.cos(mid), 0, sz * Math.sin(mid)], outw = inw.map(v => -v), yt = yr(R1);
      /* the lower edge of the tiles, and the shadowed gallery round the terrace */
      deco.push(tri(P(a0, R0, yr(R0) + .02), P(a1, R0, yr(R0) + .02), P(a1, R0, yr(R0) - .55), P(a0, R0, yr(R0) - .55), '#8f3a24', inw));
      deco.push(tri(P(a0, R0 + 1.6, YE + .3), P(a1, R0 + 1.6, YE + .3), P(a1, R0 + 1.6, YT), P(a0, R0 + 1.6, YT), i % 4 === 1 ? '#77726a' : '#4c4a47', inw));
      deco.push(tri(P(a0, 0, YT + .2), P(a0, R0 + 1.6, YT + .2), P(a1, R0 + 1.6, YT + .2), P(a1, 0, YT + .2), i % 2 ? '#8d8981' : '#959188', up));
      if (i % 4 === 2){ const c = P(a0, R0 + .3, 0); tbox(deco, .5, YE - YT, .5, c[0], (YE + YT) / 2, c[2], F.WHITE); }
      /* the rim */
      const ya = yt + .75; deco.push(tri(P(a0, R1 - .45, ya), P(a1, R1 - .45, ya), P(a1, R1 + .5, ya), P(a0, R1 + .5, ya), '#e6e3dc', up), tri(P(a0, R1 - .45, ya), P(a1, R1 - .45, ya), P(a1, R1 - .45, yt - .3), P(a0, R1 - .45, yt - .3), '#d8d4cb', inw), tri(P(a0, R1 + .5, ya), P(a1, R1 + .5, ya), P(a1, R1 + .5, yt - 1), P(a0, R1 + .5, yt - 1), '#c9c5bc', outw));
      rim.push([P(a0, R1 + .5, yt - .5), P(a1, R1 + .5, yt - .5)]);
    }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.computeVertexNormals(); roofs.tile.push(ge); arcs.push(rim);
  }
  /* ---- the four-pointed star between them: dark glazing falling steeply from the rims to a small court with white plant rooms ---- */
  { const K1 = .5, YC = YE + 2.4, dn = p => [p[0] * K1, YC, p[2] * K1];
    for (const rim of arcs) rim.forEach(([a, b], i) => { const c = dn(b), e = dn(a), m = [-(a[0] + b[0]), 26, -(a[2] + b[2])]; glass.push(tri(a, b, c, e, i % 2 ? F.GLASS : '#2c3a46', m)); if (i % 2 === 0) deco.push(geoTint(rodGeo(.09, .09, a, e, 3), '#8f979c')); deco.push(tri([0, YC, 0], e, c, c, '#5d6163', [0, 1, 0]));
      const h1 = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2 + .06, (a[2] + e[2]) / 2], h2 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2 + .06, (b[2] + c[2]) / 2]; deco.push(geoTint(rodGeo(.07, .07, h1, h2, 3), '#8f979c')); });
    tbox(deco, 7, 1.7, 5, -.6, YC + .85, .4, '#e4e1da'); tbox(deco, 3, 1.1, 3, 3.9, YC + .55, -3, '#b9b6af'); }
  /* ---- meshes ---- */
  const parts = [], mk = (geo, mat, shadow) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow !== false; m.receiveShadow = true; g.add(m); parts.push(m); return m; };
  mk(geoMerge(gran), granite); mk(geoMergeUV(walls), slimMat); mk(geoMerge(deco), decoMat); mk(geoMerge(glass), millGlassMat); washMesh(wq, g); parts.push(...roofMeshes(roofs, roofMat('#c4502a'), g));
  const pq = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), plaqueMat(o.name)); pq.position.set(0, YS + .35, hw + 3.6); g.add(pq); parts.push(pq);
  parts.forEach(m => { m.userData.info = o; pickables.push(m); });
  infos.push(o); Object.assign(o, {wx:x, wz:z, wd:w, wrot:rot, _reg:true});
  /* ---- solid: the ground-floor rooms (the walk behind the front piers is open), the piers themselves. Until lateColsSwap() the old block's box stands in ---- */
  const loc = (lx, lz) => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)], G = o.ghost, [gx2, gz2] = P2W(G), gr = -G.rot * D2R, gw = S(G.wp), gd = S(G.dp);
  { const [cx, cz] = loc(0, -1.7), c = addBox(cx, cz, hw + .3, hw - 1.8, rot); c.dead = true; LATE_COLS.push([c, addBox(gx2, gz2, gw / 2 + .7, gd / 2 + .7, gr), st]);
    LATE_COLS.push([null, addBox(gx2 + Math.sin(gr) * (gd / 2 + 1), gz2 + Math.cos(gr) * (gd / 2 + 1), Math.max(10, gw * .26) / 2 + .5, 3, gr), st]);
    const solid = (lx, lz) => { const c2 = addCircle(...loc(lx, lz), .8); c2.dead = true; LATE_COLS.push([c2, undefined, st]); };
    for (let k = 0; k <= NP; k++) solid(px(k), hw - .75); for (const u of [-6.3, -2.3, 2.3, 6.3]) solid(u, hw + 2.7); }
  addFp({t:0, x, z, w, d:w, rot});
  addLabel(o.name, x, YE + RISE + 8, z);
  curStruct = prev; return st;
}
const P2W = G => P(G.px, G.py);

/* A3's front and sides: tall white piers between the red-framed windows, rising past the parapet of the seventh floor; in the middle the big arched window over the porch */
function a3Piers(w, d, y0, y1){
  return deco => {
    const nx = 15, nz = 13;
    for (const s of [-1, 1]){
      for (let k = 0; k <= nx; k++){ const t = -w / 2 + .5 + (w - 1) * k / nx; if (s > 0 && Math.abs(t) < 8) continue; tbox(deco, 1.25, y1 - y0, 1.7, t, (y0 + y1) / 2, s * (d / 2 + .55), FAN.FIN); tbox(deco, 1.55, .35, 2, t, y1 + .1, s * (d / 2 + .55), FAN.WHITE); }
      for (let k = 1; k < nz; k++){ const t = -d / 2 + .5 + (d - 1) * k / nz; tbox(deco, 1.7, y1 - y0, 1.25, s * (w / 2 + .55), (y0 + y1) / 2, t, FAN.FIN); tbox(deco, 2, .35, 1.55, s * (w / 2 + .55), y1 + .1, t, FAN.WHITE); }
    }
    /* the central bay: two broad piers, a stone wall with a wide round-headed window, a round vent over it, a balcony below */
    const zf = d / 2 + .3, sh = new THREE.Shape(), R = 6; sh.moveTo(-R, 0); sh.lineTo(R, 0); sh.lineTo(R, 4.6); sh.absellipse(0, 4.6, R, 3.4, 0, Math.PI, false); sh.lineTo(-R, 0);
    for (const s of [-1, 1]) tbox(deco, 2.2, y1 - y0 + .8, 2.4, s * 8.2, (y0 + y1) / 2 + .4, d / 2 + .8, FAN.STONE);
    tbox(deco, 14.4, y1 - y0 - 1, .9, 0, (y0 + y1) / 2 - .5, zf, '#cfc9bd');
    tbox(deco, 13.4, 5.6, .5, 0, y1 - 13.2, zf + .3, '#2b3339'); for (let k = 1; k < 6; k++) tbox(deco, .22, 5.6, .2, -6.7 + 13.4 * k / 6, y1 - 13.2, zf + .6, '#8c2f24');
    deco.push(geoTint(new THREE.ShapeGeometry(sh, 14).toNonIndexed().translate(0, y1 - 9.6, zf + .5), '#232c33'));
    for (let k = 1; k < 8; k++){ const u = -R + 2 * R * k / 8, h = 4.6 + 3.4 * Math.sqrt(1 - (u / R) ** 2); tbox(deco, .14, h, .1, u, y1 - 9.6 + h / 2, zf + .56, '#b9b3a7'); } for (const v of [2.3, 4.6]) tbox(deco, R * 2, .14, .1, 0, y1 - 9.6 + v, zf + .56, '#b9b3a7');
    deco.push(geoTint(new THREE.CylinderGeometry(.75, .75, .2, 18).rotateX(Math.PI / 2).translate(0, y1 - .75, zf + .5).toNonIndexed(), '#2b3339'));
    tbox(deco, 14.4, .4, 2, 0, y1 - 10.1, zf + 1, FAN.STONE); tbox(deco, 14.4, .9, .2, 0, y1 - 9.5, zf + 1.9, FAN.WHITE);
  };
}
