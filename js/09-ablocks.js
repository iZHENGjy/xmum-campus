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
  /* the back door: two heavy square piers under a thick stone lintel that stands above the slab, glazed rooms behind the piers either side */
  { const B = o.porch || 3.1, bz = -hw; for (const s of [-1, 1]){ tbox(deco, 1.75, 6.4, 1.75, s * B, 3.2, bz - 2.75, F.STONE); tbox(deco, 2.2, .55, 2.2, s * B, .3, bz - 2.75, F.STONE2); tbox(deco, 1.3, 6.4, .9, s * B, 3.2, bz - .2, F.STONE); }
    tbox(deco, B * 2 + 2.7, 1.25, 4.3, 0, 6.85, bz - 1.75, F.STONE); tbox(deco, B * 2 + 3.3, .32, 4.75, 0, 7.6, bz - 1.75, '#d6d0c3'); tbox(deco, B * 2 + 2.2, .1, 3.8, 0, 6.2, bz - 1.75, F.STONE2);
    for (let k = 0; k < 9; k++) tbox(deco, k === 4 ? 3.4 : 2.6, k === 4 ? 3.9 : 3.1, .12, -hw + 7 + k * (w - 14) / 8, k === 4 ? 2.3 : 1.9, bz + 1.42, k === 4 ? '#8f2f22' : '#26323a');
    for (const u of [-.85, .85]) tbox(deco, 1.35, 3.1, .08, u, 2, bz + 1.34, '#26323a');
    washQuad(wq, true, -B + .9, B - .9, 6, .3, bz + 1.2, WASH_WARM, .34, .7); }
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
    for (let k = 0; k <= NP; k++) solid(px(k), hw - .75); for (const u of [-6.3, -2.3, 2.3, 6.3]) solid(u, hw + 2.7); for (const s of [-1, 1]) solid(s * (o.porch || 3.1), -hw - 2.75); }
  addFp({t:0, x, z, w, d:w, rot});
  addLabel(o.name, x, YE + RISE + 8, z);
  curStruct = prev; return st;
}
const P2W = G => P(G.px, G.py);

/* A3's front, sides and back (the middle of the back is a3Back below): tall white piers between the red-framed windows, rising past the parapet of the seventh floor; in the middle the big arched window over the porch */
function a3Piers(w, d, y0, y1){
  return deco => {
    const nx = 15, nz = 13;
    for (const s of [-1, 1]){
      for (let k = 0; k <= nx; k++){ const t = -w / 2 + .5 + (w - 1) * k / nx; if (Math.abs(t) < 8) continue; tbox(deco, 1.25, y1 - y0, 1.7, t, (y0 + y1) / 2, s * (d / 2 + .55), FAN.FIN); tbox(deco, 1.55, .35, 2, t, y1 + .1, s * (d / 2 + .55), FAN.WHITE); }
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

/* A3's back, toward the lake, after the school's 360-degree aerial views and film: nearly the front again. A ground floor of round arches, in the middle a curved porch on six round
   columns, over it one big round-headed window with a red lattice between two broad piers, tall double-height windows beside it. At the corners open galleries stand out over the wider base, and the arches go on along both sides.
   extra() of A3's base block (building(), js/00-core.js): origin in the middle of the base, y = 0 on the level top, the back wall at z = -34.5 */
function a3Back(deco, k){
  const B = -34.5, F = -36.5, T = 8.1, P = 73.4 / 15, WALL = '#dcd6c9', DARK = '#2a2a2b', GL = '#2a353d', RED = '#8c2f24', LED = '#f1efea';
  const push = (geo, col) => deco.push(geoTint(geo.index ? geo.toNonIndexed() : geo, col)), rect = (p, x0, x1, y0, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.lineTo(x0, y0); return p; };
  /* ---- ground floor: six round arches either side of the porch, dark glazed doors deep in them ---- */
  const R = 1.62, SP = 4.7;
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++){
    const x = s * (2.5 + i) * P + s * P / 2, sh = new THREE.Shape(); sh.moveTo(-P / 2, 0); sh.lineTo(-R, 0); sh.lineTo(-R, SP); sh.absarc(0, SP, R, Math.PI, 0, true); sh.lineTo(R, 0); sh.lineTo(P / 2, 0); sh.lineTo(P / 2, T); sh.lineTo(-P / 2, T); sh.lineTo(-P / 2, 0);
    push(new THREE.ExtrudeGeometry(sh, {depth:1.2, bevelEnabled:false, curveSegments:10}).translate(x, 0, F), WALL);
    tbox(deco, R * 2 + .1, SP + R + .1, .06, x, (SP + R) / 2, F + 1.17, DARK);
    for (const u of [-.8, 0, .8]) tbox(deco, .1, 3.4, .06, x + u, 1.7, F + 1.11, RED); tbox(deco, R * 2, .14, .08, x, 3.45, F + 1.1, RED);
    tbox(deco, .5, .75, .16, x, SP + R + .3, F - .06, FAN.FIN);
    if (k.wq) washQuad(k.wq, true, x - R, x + R, SP + R - .3, .2, F + 1, WASH_WARM, .22, .6);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++){ const x = s * Math.min((2.5 + i) * P, 41.45); tbox(deco, 1.25, T - .5, .5, x, (T - .5) / 2 + .5, F - .18, FAN.FIN); tbox(deco, 1.6, .6, .8, x, .3, F - .15, '#a59f92'); }
  tbox(deco, 84.6, .5, B - F + .5, 0, T + .25, (B + F) / 2 - .25, FAN.WHITE); tbox(deco, 84.2, .28, B - F + .2, 0, T - .2, (B + F) / 2 - .1, FAN.STONE);
  k.solid(0, (B + F) / 2 - .3, 42.4, 1.1);
  /* ---- behind the porch: a stone wall with the doors, a row of windows over them and a tall slot at each side ---- */
  { const X = 2.5 * P, sh = rect(new THREE.Shape(), -X, X, 0, T); sh.holes.push(rect(new THREE.Path(), -3.6, 3.6, .02, 4.4), rect(new THREE.Path(), -3.6, 3.6, 5.5, 6.9)); for (const s of [-1, 1]) sh.holes.push(rect(new THREE.Path(), s * 7.6 - 1.3, s * 7.6 + 1.3, .02, 6.9));
    push(new THREE.ExtrudeGeometry(sh, {depth:1.2, bevelEnabled:false}).translate(0, 0, F), WALL); tbox(deco, 20, 7.1, .06, 0, 3.55, F + 1.17, GL);
    for (let i = 0; i <= 6; i++){ const x = -3.6 + 1.2 * i; tbox(deco, i % 2 ? .08 : .16, 4.4, .1, x, 2.2, F + 1.08, '#8f979c'); tbox(deco, .08, 1.4, .1, x, 6.2, F + 1.08, '#8f979c'); } tbox(deco, 7.2, .14, .12, 0, 3, F + 1.08, '#8f979c');
    for (const s of [-1, 1]) for (const y of [2.3, 4.6]) tbox(deco, 2.6, .14, .1, s * 7.6, y, F + 1.08, '#8f979c');
    tbox(deco, 8.6, .9, .25, 0, 4.95, F - .1, FAN.STONE);
    if (k.wq){ washQuad(k.wq, true, -3.6, 3.6, 4.4, .1, F + 1, WASH_WARM, .34, .7); for (const s of [-1, 1]) washQuad(k.wq, true, s * 7.6 - 1.3, s * 7.6 + 1.3, 6.9, .1, F + 1, WASH_WARM, .34, .7); } }
  /* ---- the porch: six columns on a shallow arc, a curved entablature with the hall's name in gold, a flat grey deck ---- */
  { const n = 6, X = 11.6, Z = F - 1.9, zc = x => Z - 2.8 * (1 - (x / X) ** 2), E0 = 7.7, E1 = 9.5;
    for (let i = 0; i < n; i++){ const x = -X + 2 * X * i / (n - 1), z = zc(x);
      push(new THREE.CylinderGeometry(.7, .84, E0 - 1, 18).translate(x, .6 + (E0 - 1) / 2, z), LED); push(new THREE.CylinderGeometry(1.02, 1.08, .6, 18).translate(x, .3, z), '#b7b0a4');
      push(new THREE.CylinderGeometry(1, .72, .42, 18).translate(x, E0 - .2, z), FAN.WHITE); k.solid(x, z, 1); }
    /* a slab that follows the arc, from o0 in front of the columns' line to o1 behind it (o1 null: back to the wall) */
    const arc = (hx, o0, o1, y0, y1, col) => { const sh = new THREE.Shape(), m = 20, at = i => -hx + 2 * hx * i / m; for (let i = 0; i <= m; i++) i ? sh.lineTo(at(i), zc(at(i)) - o0) : sh.moveTo(at(i), zc(at(i)) - o0); if (o1 == null){ sh.lineTo(hx, B); sh.lineTo(-hx, B); } else for (let i = m; i >= 0; i--) sh.lineTo(at(i), zc(at(i)) + o1); sh.lineTo(-hx, zc(-hx) - o0);
      push(new THREE.ExtrudeGeometry(sh, {depth:y1 - y0, bevelEnabled:false}).rotateX(Math.PI / 2).translate(0, y1, 0), col); };
    arc(12.7, .85, .85, E0, E1, WALL); arc(12.95, 1.25, .95, E1, E1 + .38, FAN.WHITE); arc(12.75, .98, .9, E0 + .5, E0 + .62, FAN.STONE); arc(12.3, 0, null, E0 + .5, E1 - .1, '#8b8c8b');
    for (const s of [-1, 1]) tbox(deco, 1.7, E1 - E0, F - Z + 1.4, s * 11.85, (E0 + E1) / 2, (F + Z) / 2 + .7, WALL);
    if (k.wq) washQuad(k.wq, true, -X, X, .3, E0, F - .3, WASH_WARM, .3, .75);
    /* the name */
    const c = document.createElement('canvas'); c.width = 1024; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#d9a441'; g.font = '700 58px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = "PEOPLE'S GREAT HALL"; if ('letterSpacing' in g) g.letterSpacing = '12px'; g.fillText(t, 512, 42, 1000);
    const tx = new THREE.CanvasTexture(c); tx.anisotropy = ANISO; const pos = [], uv = [], W = 7, m = 14;
    for (let i = 0; i < m; i++){ const a = W - 2 * W * i / m, b = W - 2 * W * (i + 1) / m, za = zc(a) - .9, zb = zc(b) - .9, y0 = E0 + .68, y1 = E1 - .06, u0 = i / m, u1 = (i + 1) / m; pos.push(a, y0, za, b, y0, zb, b, y1, zb, a, y0, za, b, y1, zb, a, y1, za); uv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1); }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ng.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ng.computeVertexNormals();
    const nm = new THREE.Mesh(ng, M('#ffffff', {map:tx, alphaTest:.45, roughness:.5})); k.g.add(nm); k.parts.push(nm); }
  /* ---- over it: the big window between two broad piers, a white balcony, the glazed hall below it ---- */
  { const y1 = 28, FZ = -35.7, X = 5.05, sh = rect(new THREE.Shape(), -X, X, 8.6, y1), a = new THREE.Path(), HW = 4.45; a.moveTo(-HW, 15.4); a.lineTo(HW, 15.4); a.lineTo(HW, 22.6); a.absellipse(0, 22.6, HW, 3, 0, Math.PI, false); a.lineTo(-HW, 15.4); sh.holes.push(a, rect(new THREE.Path(), -HW, HW, 9.95, 14));
    push(new THREE.ExtrudeGeometry(sh, {depth:1.1, bevelEnabled:false, curveSegments:14}).translate(0, 0, FZ), '#cfc9bd'); tbox(deco, X * 2, 17.4, .08, 0, 17.6, FZ + 1.12, '#25313a');
    for (const s of [-1, 1]){ tbox(deco, 1.9, 20.2, 2.3, s * 5.95, 18.7, -35.2, LED); tbox(deco, 2.3, .4, 2.7, s * 5.95, 28.95, -35.2, FAN.WHITE); }
    tbox(deco, 14.2, .5, 1.6, 0, y1 + .1, -35.3, FAN.WHITE);
    for (const y of [18.6, 22.2]) tbox(deco, HW * 2, .55, .16, 0, y, FZ + .98, '#56636a'); for (let i = 0; i <= 8; i++) if (i % 2 === 0) tbox(deco, .1, 9.8, .1, -HW + HW * 2 * i / 8, 20.2, FZ + 1.02, '#4a565d');
    for (let i = 0; i < 9; i++) tbox(deco, .17, 8.4, .14, -2.4 + .6 * i, 20.2, FZ + .84, RED); for (const y of [17, 19.6, 21.2, 23.8]) tbox(deco, 5, .16, .12, 0, y, FZ + .82, RED);
    for (let i = 0; i < 10; i++) tbox(deco, .15, 3.7, .2, -2.25 + .5 * i, 12, FZ + .7, LED);
    tbox(deco, 10.2, 1.25, .3, 0, 14.75, FZ - .55, FAN.WHITE); tbox(deco, 10.2, .25, 1.2, 0, 14.15, FZ - .1, FAN.STONE);
    if (k.wq){ washQuad(k.wq, true, -HW, HW, 25, 15.5, FZ + .7, WASH_WARM, .2, .5); washQuad(k.wq, true, -HW, HW, 14, 10, FZ + .6, WASH_WARM, .25, .6); }
    /* green over the edge of the terrace */
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) push(new THREE.IcosahedronGeometry(.75 + .2 * (i % 2), 0).translate(s * (7.4 + i * 1.05), 27.9 + .25 * ((i + 1) % 2), -33.6), i % 2 ? '#5c9440' : '#4c8136'); }
  /* ---- the two lowest floors above the arches are one tall window in each bay ---- */
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++){ const x = s * (i ? (2.5 + i - .5) * P : 9.25), w = i ? P - 1.35 : 4.6;
    tbox(deco, w, 5.4, .16, x, 12.55, B - .06, GL); tbox(deco, w, .95, .22, x, 14.8, B - .08, RED); for (const u of [-.12, .12]) tbox(deco, .13, 5.4, .24, x + u, 12.55, B - .1, RED); for (const u of [-.27, .27]) tbox(deco, .1, 5.4, .2, x + u * w, 12.55, B - .09, '#5d666c'); tbox(deco, w, .1, .2, x, 12.2, B - .09, '#5d666c');
    if (k.wq) washQuad(k.wq, true, x - w / 2, x + w / 2, 14.4, 9.9, B - .3, WASH_WARM, .18, .5); }
  /* ---- the two back corners: open galleries that stand out beside the body, two floors lower than its terrace, with a small tiled roof tucked against the wall ---- */
  { const X0 = 37.1, X1 = 41.9, Z0 = -34.4, ZM = -29.4, Z1 = -24.6, YT = 22.6, roofs = {tile:[], ridge:[]};
    for (const s of [-1, 1]){ const cx = s * (X0 + X1) / 2, w = X1 - X0, by = (x, y, z, a, h, d, col) => tbox(deco, a, h, d, x, y, z, col);
      by(s * (X0 + .1), (8.4 + YT) / 2, (Z0 + Z1) / 2, .3, YT - 8.4, Z1 - Z0 - .4, '#4b4641');
      for (let f = 2; f <= 6; f++){ const y = 1 + f * 3.6;
        by(cx, y + .02, (Z0 + ZM) / 2, w, .34, ZM - Z0, FAN.WHITE); by(cx, y + .62, Z0 + .16, w, 1.05, .3, FAN.WHITE); by(s * (X1 - .16), y + .62, (Z0 + ZM) / 2, .3, 1.05, ZM - Z0, FAN.WHITE);
        if (f < 6){ by(cx, y + 1.5, Z0 + .16, w, .07, .08, '#5a2a22'); by(s * (X1 - .16), y + 1.5, (Z0 + ZM) / 2, .08, .07, ZM - Z0, '#5a2a22'); } }
      /* the closed half behind the gallery, a window on every floor, up to the little roof */
      by(cx, (8.4 + YT + 1.5) / 2, (ZM + Z1) / 2, w - .2, YT + 1.5 - 8.4, Z1 - ZM, FAN.FIN);
      for (let f = 2; f < 6; f++){ const y = 1 + f * 3.6; by(s * (X1 - .06), y + 2.1, (ZM + Z1) / 2, .12, 2.2, 3, GL); by(s * (X1 - .02), y + 2.95, (ZM + Z1) / 2, .14, .5, 3, RED); by(s * X1, y + 2.1, (ZM + Z1) / 2, .14, 2.2, .16, RED); by(cx, y + 1.7, ZM - .04, 1.5, 2.6, .1, '#2b2a2a'); }
      /* piers: the heavy one on the corner stands above the parapet, a slimmer one at each end */
      by(s * (X1 - .55), (8.4 + YT + 1.9) / 2, Z0 + .55, 1.45, YT + 1.9 - 8.4, 1.45, FAN.FIN); by(s * (X1 - .55), YT + 2.05, Z0 + .55, 1.85, .34, 1.85, FAN.WHITE); by(s * (X1 - .1), (8.4 + YT + 1.2) / 2, ZM, .9, YT + 1.2 - 8.4, .9, FAN.FIN); by(s * (X1 - .1), (8.4 + YT + 1.5) / 2, Z1, .9, YT + 1.5 - 8.4, .9, FAN.FIN);
      by(cx, YT + 1.55, (ZM + Z1) / 2, w + .5, .3, Z1 - ZM + .7, FAN.WHITE); roofParts(w * 2, Z1 - ZM, 2.6, .8, s * X0, YT + 1.7, (ZM + Z1) / 2, roofs);
      if (k.wq) for (let f = 2; f < 6; f++) washQuad(k.wq, false, Z0 + 1.2, ZM - .6, 1 + f * 3.6 + 3.3, 1 + f * 3.6 + 1.2, s * (X0 + .3), WASH_WARM, .22, .6); }
    k.parts.push(...roofMeshes({tile:roofs.tile, ridge:[]}, roofMat('#c4502a'), k.g)); }
  /* ---- the arches go on round the corners along both sides, up to the arcade of the front ---- */
  { const n = 14, ZA = F, ZB = 34.4, SPZ = (ZB - ZA) / n, X = 43.1, D0 = 1, wall = new THREE.Shape(); wall.moveTo(0, 0);
    for (let i = 0; i < n; i++){ const c = (i + .5) * SPZ; wall.lineTo(c - R, 0); wall.lineTo(c - R, SP); wall.absarc(c, SP, R, Math.PI, 0, true); wall.lineTo(c + R, 0); wall.lineTo((i + 1) * SPZ, 0); } wall.lineTo(n * SPZ, T); wall.lineTo(0, T); wall.lineTo(0, 0);
    for (const s of [-1, 1]){
      /* the shape runs along z: turned so its x is +z, its depth goes inward */
      push(new THREE.ExtrudeGeometry(wall, {depth:D0, bevelEnabled:false, curveSegments:8}).rotateY(-Math.PI / 2).translate(s > 0 ? X : -X + D0, 0, ZA), WALL);
      for (let i = 0; i < n; i++){ const z = ZA + (i + .5) * SPZ; tbox(deco, .06, SP + R + .1, R * 2 + .1, s * (X - D0 + .03), (SP + R) / 2, z, DARK); for (const u of [-.8, 0, .8]) tbox(deco, .06, 3.4, .1, s * (X - D0 + .1), 1.7, z + u, RED); tbox(deco, .16, .75, .5, s * (X + .06), SP + R + .3, z, FAN.FIN);
        if (k.wq && i % 2 === 0) washQuad(k.wq, false, z - R, z + R, SP + R - .3, .2, s * (X - D0 + .2), WASH_WARM, .22, .6); }
      for (let i = 0; i <= n; i++){ const z = ZA + i * SPZ + (i ? 0 : .5); tbox(deco, .5, T - .5, 1.25, s * (X + .18), (T - .5) / 2 + .5, z, FAN.FIN); tbox(deco, .8, .6, 1.6, s * (X + .15), .3, z, '#a59f92'); }
      tbox(deco, 1.9, .5, ZB - ZA + .9, s * (X - .6), T + .25, (ZA + ZB) / 2 - .2, FAN.WHITE); tbox(deco, 1.5, .28, ZB - ZA + .4, s * (X - .6), T - .2, (ZA + ZB) / 2 - .1, FAN.STONE);
      k.solid(s * (X - .4), (ZA + ZB) / 2, .75, (ZB - ZA) / 2); } }
}

/* ---- the granite court behind A3: a level landing under the porch, then broad shallow steps that go down with the land; a dark strip on every edge. Follows the ground, so it can lie flat in black-hole mode ---- */
function a3Court(){
  /* the land also falls to the east, 1.5 m over the width of the court: every tread leans with it, so feet and wheels stay on the stone */
  const {x:cx, hw, z0, z1} = AZ.COURT, parts = [], gy = (x, z) => Math.min(AZ.H, AZ.gnd(x, z)), SL = ['#c9c5bb', '#c3bfb5', '#cdc9c0', '#bfbbb0'], ZL = 35.6, n = 8, D = (ZL - z1) / n;
  const lean = (from, zm) => { for (let i = from; i < parts.length; i++){ const a = parts[i].attributes.position; for (let v = 0; v < a.count; v++) a.setY(v, a.getY(v) + gy(a.getX(v), zm)); } };
  const tread = (za, zb) => { const nx = Math.round(hw * 2 / 2.4), l = za - zb, z = (za + zb) / 2, from = parts.length;
    for (let i = 0; i < nx; i++) tbox(parts, hw * 2 / nx, 1, l, cx - hw + hw * 2 * (i + .5) / nx, -.38, z, SL[(hash2(i * 5 + 3, Math.round(za * 7)) * 4) | 0]);
    for (let i = 0; i < nx; i++) tbox(parts, hw * 2 / nx, .03, .28, cx - hw + hw * 2 * (i + .5) / nx, .12, zb + .16, '#6f6b64');
    for (const s of [-1, 1]) tbox(parts, .5, 1.1, l + .02, cx + s * (hw + .25), -.38, z, '#b3ada0'); lean(from, za - l * .15); };
  tread(z0, 39); tread(39, ZL);
  for (let i = 0; i < n; i++) tread(ZL - i * D, ZL - (i + 1) * D);
  const m = new THREE.Mesh(geoMerge(parts), decoMat); m.castShadow = m.receiveShadow = true; scene.add(m); azFlatAs(m, (x, y, z) => y - gy(Math.max(cx - hw, Math.min(cx + hw, x)), Math.max(z1, Math.min(z0, z))));
}

/* ---- 连廊: the covered walks over the brick paths either side of A3 (AZ.LINKS): white columns, a higher hipped roof across the path with green ridges, lower wings to the walls.
   4.4 m clear under the middle, so cars drive through ---- */
function rowWalks(){
  for (const l of AZ.LINKS){
    const parts = [], roofs = {tile:[], ridge:[]}, H = AZ.H, WHITE = '#f4efe6', GREEN = '#2f5b3c', z = l.z, info = {name:l.name, tag:'景观', desc:'教学楼之间挡雨的连廊：白柱子、橙瓦顶，中间高、两头低，横跨在红砖路上。底下够高，车能直接开过去。'};
    const col = (x, dz, h) => { parts.push(geoTint(new THREE.CylinderGeometry(.22, .26, h, 12).translate(x, H + h / 2, z + dz).toNonIndexed(), WHITE)); tbox(parts, .72, .34, .72, x, H + .17, z + dz, '#d8d1c4'); tbox(parts, .56, .18, .56, x, H + h - .12, z + dz, '#e4ddd0'); AZ.cols.push(addCircle(x, z + dz, .32)); };
    /* tiles: a flat slope from the eave a-b up to c-d, wound to face up */
    const slope = (a, b, c, d) => { const u = Math.hypot(b[0] - a[0], b[2] - a[2]), v = Math.hypot((c[0] + d[0] - a[0] - b[0]) / 2, c[1] - a[1], (c[2] + d[2] - a[2] - b[2]) / 2) * 2 / TILE_V, ux = (b[0] - a[0]) / u, uz = (b[2] - a[2]) / u, U = p => ((p[0] - a[0]) * ux + (p[2] - a[2]) * uz) * 2 / TILE_U, up = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) > 0;
      const T3 = (p, q, r) => { const o = up ? [p, q, r] : [p, r, q], ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(o.flat(), 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(o.flatMap(w => [U(w), w[1] > a[1] + .01 ? v : 0]), 2)); ge.computeVertexNormals(); roofs.tile.push(ge); };
      T3(a, b, c); T3(a, c, d); };
    const rod = (a, b, r) => parts.push(geoTint(rodGeo(r, r, a, b, 5).toNonIndexed(), GREEN));
    /* the middle, over the path */
    { const hx = 5.2, hz = 4.7, r = 1.5, h = 4.4, y = H + h + .5, t = y + 2.5, c = l.c, A = [c - hx, y, z + hz], B = [c + hx, y, z + hz], C = [c + hx, y, z - hz], D = [c - hx, y, z - hz], P = [c - r, t, z], Q = [c + r, t, z];
      slope(A, B, Q, P); slope(C, D, P, Q); slope(B, C, Q, Q); slope(D, A, P, P); for (const [a, b] of [[A, P], [B, Q], [C, Q], [D, P]]) rod(a, b, .16); rod(P, Q, .24);
      tbox(parts, hx * 2, .2, hz * 2, c, y - .1, z, '#e9e2d4'); for (const s of [-1, 1]){ tbox(parts, hx * 2 + .06, .24, .1, c, y - .06, z + s * hz, GREEN); tbox(parts, .1, .24, hz * 2 + .06, c + s * hx, y - .06, z, GREEN); }
      for (const s of [-1, 1]){ tbox(parts, 8.9, .42, .34, c, H + h + .1, z + s * 3.7, WHITE); tbox(parts, .34, .42, 7.7, c + s * 4.25, H + h + .1, z, WHITE); for (const e of [-1, 1]) col(c + s * 4.25, e * 3.7, h); } }
    /* the wings: a lower ridge from under the middle roof to the wall */
    for (const [xa, xb] of [[l.x0, l.c - 4.1], [l.c + 4.1, l.x1]]){ if (xb - xa < .6) continue; const h = 3.3, y = H + h + .35, t = y + 1.15, hz = 2.75, mx = (xa + xb) / 2, L = xb - xa;
      slope([xa, y, z + hz], [xb, y, z + hz], [xb, t, z], [xa, t, z]); slope([xb, y, z - hz], [xa, y, z - hz], [xa, t, z], [xb, t, z]); rod([xa, t, z], [xb, t, z], .18);
      tbox(parts, L, .16, hz * 2, mx, y - .08, z, '#e9e2d4'); for (const s of [-1, 1]){ tbox(parts, L, .2, .1, mx, y - .06, z + s * hz, GREEN); tbox(parts, L, .34, .28, mx, H + h + .05, z + s * 1.95, WHITE); }
      const wall = xa === l.x0 ? xa + .5 : xb - .5, n = Math.max(1, Math.round((L - .5) / 3.3)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) col(wall + (xa === l.x0 ? 1 : -1) * (L - .5) * i / n, s * 1.95, h);
      tbox(parts, L + (xa === l.x0 ? 1.6 : 1.6), .1, 4.6, mx + (xa === l.x0 ? .8 : -.8), H + .07, z, '#cfcabf'); }
    const m = new THREE.Mesh(geoMerge(parts), decoMat); m.castShadow = m.receiveShadow = true; scene.add(m);
    for (const o of [m, ...roofMeshes(roofs, roofMat('#bd5a2c'), scene)]){ o.userData.info = info; pickables.push(o); azFlatAs(o, (x, y) => y - H); }
    addLabel('连廊', l.c, 9, z, true);   /* labels are lifted onto the ground under them by azFollow */
  }
}

/* ---- the ground behind A1, A2, A4 and A5 (AZ.BACKS, js/09-azone.js), after the school's film and aerial views. Everything is laid out in the block's own frame: x along the back wall,
   d = how far behind the middle of the block (the wall is at 28), y from the level top.
   down (A4, A5): the land falls to the lake. A granite terrace runs out over the slope to a long low wall with slots under it, and a wide stair with dark lines goes down to the grass,
   fanning out on one side. up (A1, A2; seen only at an angle in the school's pictures, so modelled on the other two): the land rises. The court is cut into it: low walls hold planted
   beds either side and a flight of steps climbs with the ground to the path ---- */
function blockBacks(){
  const G1 = ['#bcb7ac', '#b3aea3', '#c2bdb3', '#aba79c'], WALL = '#cbc4b6', CAP = '#ddd7ca', DK = '#7d7a74', tint = (i, j) => G1[(hash2(i * 7 + 3, j * 5 + 1) * 4) | 0], c0 = colliders.length;
  for (const b of AZ.backs()){
    const P = [], FL = [], GR = [], g = b.g;   /* FL: the height of every vertex when the campus lies flat (black-hole mode) */
    const push = (geo, col, f) => { if (geo.index) geo = geo.toNonIndexed(); const a = geo.attributes.position; for (let i = 0; i < a.count; i++) FL.push(f(a.getX(i), a.getY(i), -a.getZ(i))); P.push(geoTint(geo, col)); };
    const keep = (x, y) => Math.max(-.3, y), box = (x0, x1, y0, y1, d0, d1, col, f) => push(new THREE.BoxGeometry(x1 - x0, y1 - y0, d1 - d0).translate((x0 + x1) / 2, (y0 + y1) / 2, -(d0 + d1) / 2), col, f || keep);
    /* a quad from four corners [x, y, d], turned to face dir (+z: the building's side) */
    const q = (A, B, C, D, col, dir, f) => { const v = [A, B, C, D].map(p => [p[0], p[1], -p[2]]), u = v[1].map((k, i) => k - v[0][i]), w = v[2].map((k, i) => k - v[0][i]), s = (u[1] * w[2] - u[2] * w[1]) * dir[0] + (u[2] * w[0] - u[0] * w[2]) * dir[1] + (u[0] * w[1] - u[1] * w[0]) * dir[2];
      push(s >= 0 ? quadGeo(v[0], v[1], v[2], v[3], col) : quadGeo(v[3], v[2], v[1], v[0], col), col, f); };
    const UP = [0, 1, 0], solid = (x0, x1, d0, d1) => { const [x, z] = b.to((x0 + x1) / 2, (d0 + d1) / 2); AZ.cols.push(addBox(x, z, Math.abs(x1 - x0) / 2, Math.abs(d1 - d0) / 2, b.wr)); };
    const seg = (xa, da, xb, db, t) => { const [x, z] = b.to((xa + xb) / 2, (da + db) / 2), l = Math.hypot(xb - xa, db - da); AZ.cols.push(addBox(x, z, l / 2 + .1, t, b.wr + Math.atan2(db - da, xb - xa))); };
    /* paving that lies on the ground (or level): cells of about 2.3 m */
    const pave = (x0, x1, d0, d1, y, f) => { if (x1 - x0 < .1 || d1 - d0 < .1) return; const nx = Math.max(1, Math.round((x1 - x0) / 2.3)), nd = Math.max(1, Math.round((d1 - d0) / 2.3)); for (let i = 0; i < nx; i++) for (let j = 0; j < nd; j++){ const a = x0 + (x1 - x0) * i / nx, c = x0 + (x1 - x0) * (i + 1) / nx, e = d0 + (d1 - d0) * j / nd, h = d0 + (d1 - d0) * (j + 1) / nd; q([a, y(a, e), e], [c, y(c, e), e], [c, y(c, h), h], [a, y(a, h), h], tint(i, j + nx), UP, f); } };
    const lawn = (x, d) => { const c = campusLand.userData.shade(...CF.A.to(...b.to(x, d))); return new THREE.Color(c[0], c[1], c[2]); };
    if (b.down){
      const {x0, x1, di, dw, d0, L, n, run, rise, sx, hw} = b, eL = d => b.edge(d, -1), eR = d => b.edge(d, 1), ramp = d => b.ramp(d), T = .1, onS = () => .06, lev = () => T, cl = eL(dw) - .5, cr = eR(dw) + .5;
      /* the terrace: a strip of lawn stays along the building, with the hedge in it */
      pave(-5, 5, 29.7, di, lev, keep); pave(x0, x1, di, d0, lev, keep); pave(x0, sx - hw, d0, dw, lev, keep); pave(sx + hw, x1, d0, dw, lev, keep);
      for (const [a, c] of b.beds){ const e = Math.min(d0, dw) - 3.4; box(a - .15, c + .15, T - .05, T + .1, e - .15, e + 1.95, WALL); q([a, T + .12, e], [c, T + .12, e], [c, T + .12, e + 1.8], [a, T + .12, e + 1.8], '#5f8a3c', UP, keep); }
      /* the wall along its edge: a parapet, a row of dark slots between short piers under it, a plinth down to the grass */
      const wall = (xa, xb) => { const m = Math.max(1, Math.round((xb - xa) / 5.2)); for (let i = 0; i < m; i++){ const a = xa + (xb - xa) * i / m, c = xa + (xb - xa) * (i + 1) / m, gm = Math.min(g(a, dw + .4), g(c, dw + .4), g((a + c) / 2, dw + .4)), gx = Math.max(g(a, dw + .4), g(c, dw + .4)), slot = gx < -1.05;
          box(a, c, slot ? -.4 : gm - .5, 1, dw, dw + .5, i % 2 ? WALL : '#c7c0b1');
          if (slot){ box(a, c, -.95, -.4, dw, dw + .1, '#1d1f21'); box(a, c, gm - .5, -.95, dw, dw + .55, '#b6ae9f'); for (let k = 0; k < 2; k++){ const u = a + (c - a) * (k + .5) / 2; box(u - .2, u + .2, -.95, -.4, dw + .1, dw + .5, WALL); } } }
        box(xa - .05, xb + .05, 1, 1.13, dw - .1, dw + .6, CAP); solid(xa, xb, dw, dw + .5); };
      wall(x0, cl); wall(cr, x1);
      /* round the two ends, back to where the ground is level */
      for (const s of [-1, 1]){ const x = s < 0 ? x0 : x1; let d = dw; while (d > di + 1.3 && g(x + s * .5, d) < -.12) d -= .5; box(Math.min(x, x + s * .5), Math.max(x, x + s * .5), Math.min(g(x + s * .5, dw), 0) - .5, 1, d, dw + .5, WALL); box(Math.min(x, x + s * .5) - .1, Math.max(x, x + s * .5) + .1, 1, 1.13, d - .1, dw + .6, CAP); solid(Math.min(x, x + s * .5), Math.max(x, x + s * .5), d, dw + .5); }
      /* the stair: pale treads, darker risers, dark lines running down it every three metres */
      const m = Math.round(hw * 2 / 2.9), at = (d, u) => eL(d) + (eR(d) - eL(d)) * u, LN = .085 / hw;
      for (let k = 0; k < n; k++){ const a = d0 + k * run, c = a + run, y = -(k + 1) * rise, yp = k ? y + rise : T, bands = []; for (let i = 0; i < m; i++){ bands.push([i / m, (i + 1) / m - (i < m - 1 ? LN : 0), 0]); if (i < m - 1) bands.push([(i + 1) / m - LN, (i + 1) / m, 1]); }
        for (const [u, v, dark] of bands){ q([at(a, u), y, a], [at(a, v), y, a], [at(c, v), y, c], [at(c, u), y, c], dark ? '#8f8b84' : k % 2 ? '#d2cec5' : '#cecac0', UP, onS); q([at(a, u), y, a], [at(a, v), y, a], [at(a, v), yp, a], [at(a, u), yp, a], dark ? DK : '#aba69b', [0, 0, -1], onS); } }
      const de = d0 + L; for (let i = 0; i < 8; i++) q([at(de, i / 8), -n * rise, de], [at(de, (i + 1) / 8), -n * rise, de], [at(de, (i + 1) / 8), g(at(de, (i + 1) / 8), de) - .5, de], [at(de, i / 8), g(at(de, i / 8), de) - .5, de], '#aba69b', [0, 0, -1], onS);
      pave(eL(de), eR(de), de, de + 2.2, (x, d) => g(x, d) + .07, (x, y, d) => y - g(x, d));
      /* its two side walls run on from the parapet and come down with it */
      const N = 7; for (const s of [-1, 1]){ const E = s < 0 ? eL : eR, top = d => ramp(d) + 1 - .4 * Math.max(0, (d - d0) / L), end = d0 + L + .4, dd = i => d0 - .02 + (end - d0) * i / N;
        for (let i = 0; i < N; i++){ const a = dd(i), c = dd(i + 1), ia = E(a), ic = E(c), oa = ia + s * .5, oc = ic + s * .5, ba = Math.min(g(oa, a), ramp(a)) - .5, bc = Math.min(g(oc, c), ramp(c)) - .5, f = (x, y, d) => Math.max(-.3, y - ramp(d));
          q([ia, top(a), a], [oa, top(a), a], [oc, top(c), c], [ic, top(c), c], CAP, UP, f); q([ia, ba, a], [ia, top(a), a], [ic, top(c), c], [ic, bc, c], WALL, [-s, 0, 0], f); q([oa, ba, a], [oa, top(a), a], [oc, top(c), c], [oc, bc, c], '#bdb5a6', [s, 0, 0], f);
          seg((ia + oa) / 2, a, (ic + oc) / 2, c, .25);
          if (!i) q([ia, 0, a], [oa, 0, a], [oa, top(a), a], [ia, top(a), a], WALL, [0, 0, 1], f); if (i === N - 1) q([ic, bc, c], [oc, bc, c], [oc, top(c), c], [ic, top(c), c], WALL, [0, 0, -1], f); } }
    } else {
      const {sx, hw, ds, de, dr, sides} = b, on = (x, y, d) => y - g(x, d), low = (x, y, d) => Math.max(-.3, y - g(x, d)), hg = x => (x0, d) => g(x0, d) + x;
      /* the court, the steps and the walk on to the path all lean with the land under them */
      pave(-5, 5, 29.7, 32.2, hg(.1), on); pave(sx - hw, sx + hw, 32.2, ds, hg(.1), on);
      const n = b.n, run = (de - ds) / n, m = Math.round(hw * 2 / 2.9);
      for (let k = 0; k < n; k++){ const a = ds + k * run, c = a + run, y = x => b.step(k, x), yp = x => k ? b.step(k - 1, x) : g(x, a) - .1;
        for (let i = 0; i < m; i++){ const u = sx - hw + hw * 2 * i / m, v = sx - hw + hw * 2 * (i + 1) / m, w = v - (i < m - 1 ? .16 : 0), T = (p, r, d0, d1, col) => q([p, y(p), d0], [r, y(r), d0], [r, y(r), d1], [p, y(p), d1], col, UP, on);
          T(u, w, a + .2, c, tint(i, k)); if (w < v) T(w, v, a + .2, c, '#8f8b84'); T(u, v, a, a + .2, '#8a867f'); q([u, yp(u), a], [v, yp(v), a], [v, y(v), a], [u, y(u), a], '#a39e93', [0, 0, 1], on); } }
      { const far = x => { let d = de; while (d < dr && !onRoad(...CF.A.to(...b.to(x, d)), -.05)) d += .1; return d; }, c = Math.round(hw * 2 / 1.2);   /* the walk stops at the edge of the path, whatever angle that runs at */
        for (let i = 0; i < c; i++){ const u = sx - hw + hw * 2 * i / c, v = sx - hw + hw * 2 * (i + 1) / c, eu = far(u), ev = far(v), h = hg(.09), y = x => b.step(n - 1, x); const at = (x, e, t) => [x, Math.max(h(x, de + (e - de) * t), y(x) + (h(x, e) - y(x)) * t), de + (e - de) * t]; if (eu + ev > de * 2 + .1) for (let j = 0; j < 4; j++) q(at(u, eu, j / 4), at(v, ev, j / 4), at(v, ev, (j + 1) / 4), at(u, eu, (j + 1) / 4), tint(i >> 1, 3), UP, on); } }
      /* the walls that hold the bank back, the planted beds behind them, and the kerbs beside the steps */
      for (const w of sides){ const s = Math.sign(w.xb - w.xa), nseg = Math.max(2, Math.round(Math.abs(w.xb - w.xa) / 4.2)), x = i => w.xa + (w.xb - w.xa) * i / nseg, lo = (a, c) => [Math.min(a, c), Math.max(a, c)];
        for (let i = 0; i < nseg; i++){ const a = x(i), c = x(i + 1), ta = w.top(a), tc = w.top(c), D = w.d, bt = Math.min(g(a, D), g(c, D)) - .4;
          q([a, bt, D], [c, bt, D], [c, tc, D], [a, ta, D], i % 2 ? WALL : '#c7c0b1', [0, 0, 1], keep); q([a, ta + .12, D - .08], [c, tc + .12, D - .08], [c, tc + .12, D + .5], [a, ta + .12, D + .5], CAP, UP, keep); q([a, ta, D - .08], [c, tc, D - .08], [c, tc + .12, D - .08], [a, ta + .12, D - .08], CAP, [0, 0, 1], keep); q([a, ta - .4, D + .5], [c, tc - .4, D + .5], [c, tc + .12, D + .5], [a, ta + .12, D + .5], WALL, [0, 0, -1], keep);
          for (let j = 0; j < 3; j++){ const p = D + .5 + (w.w - .5) * j / 3, r = D + .5 + (w.w - .5) * (j + 1) / 3, col = lawn((a + c) / 2, w.d + w.w + 1).multiplyScalar(j ? .97 : .9); { const v = [[a, w.bed(a, p), -p], [c, w.bed(c, p), -p], [c, w.bed(c, r), -r], [a, w.bed(a, r), -r]]; GR.push(c > a ? quadGeo(v[0], v[1], v[2], v[3], col) : quadGeo(v[3], v[2], v[1], v[0], col)); } }
          seg(a, D + .25, c, D + .25, .27); }
        /* the outer end, turned back into the bank; the kerb beside the steps */
        for (const [X, k] of [[w.xb, s], [w.xa, -s]]) for (let j = 0; j < 4; j++){ const E = w.w + .2, a = w.d - .08 + E * j / 4, c = w.d - .08 + E * (j + 1) / 4, h = d => Math.max(w.bed(X, Math.max(w.d + .5, d)) + .14, g(X, d) + .3) - .02, [i0, i1] = lo(X, X + k * .5), bt = Math.min(g(X, a), g(X + k * .5, a)) - .4;
          q([i0, h(a), a], [i1, h(a), a], [i1, h(c), c], [i0, h(c), c], CAP, UP, low); for (const [e, t] of [[i0, -1], [i1, 1]]) q([e, bt, a], [e, h(a), a], [e, h(c), c], [e, bt, c], WALL, [t, 0, 0], low);
          if (!j) q([i0, bt, a], [i1, bt, a], [i1, h(a), a], [i0, h(a), a], WALL, [0, 0, 1], low); if (j === 3) q([i0, bt, c], [i1, bt, c], [i1, h(c), c], [i0, h(c), c], WALL, [0, 0, -1], low); }
        /* a pier where the kerb meets the top of the steps */
        { const X = w.xa - s * .25, D = de - .8, y = g(X, D); box(X - .5, X + .5, y - .5, y + 1.25, D - .5, D + .5, WALL, on); box(X - .62, X + .62, y + 1.25, y + 1.42, D - .62, D + .62, CAP, on); solid(X - .5, X + .5, D - .5, D + .5); }
        for (const [X, k] of [[w.xb, s], [w.xa, -s]]) seg(X + k * .25, w.d, X + k * .25, w.d + w.w, .25); }
    }
    const geo = geoMerge(P).rotateY(b.wr).translate(b.x, AZ.H, b.z), me = new THREE.Mesh(geo, decoMat); me.castShadow = me.receiveShadow = true; scene.add(me);
    let i = 0; azFlatAs(me, () => FL[i++]);
    if (GR.length){ const gm = new THREE.Mesh(geoMerge(GR).rotateY(b.wr).translate(b.x, AZ.H, b.z), AZ.grassMat); gm.receiveShadow = true; scene.add(gm); AZ.meshes.push(gm); }   /* the grass of the beds */
  }
  AZ.backCols = colliders.slice(c0); for (const c of AZ.backCols) c.dead = true;   /* not solid until the shrubs are planted (blockBacksLate): the planting would come out different */
}
/* feet and wheels stand on the terraces, stairs and beds (called from js/42-gate.js, after azBuild) */
function blockBacksLate(){
  for (const c of AZ.backCols) c.dead = AZ.flat;
  const L = AZ.backs().map(b => { const [x, z] = CF.A.to(b.x, b.z); return {b, x, z}; }), base = terrainY;
  terrainY = function(x, z){ const y = base(x, z); if (AZ.flat || TG.flat) return y;   /* TG.flat: set a moment earlier, when the shrubs are put down on the flat ground */
    for (const {b, x:X, z:Z} of L) if (Math.abs(x - X) < 62 && Math.abs(z - Z) < 62){ const p = CF.A.from(x, z), h = b.over(p[0], p[1]); if (h != null) return Math.max(y, h + AZ.H + AZ_BASE); }
    return y; };
}
