/* XMUM 校园漫游 · ERL 小火车：Salak Tinggi 站、坐车过场、「坐车去远处独立场景」的框架 XTrain
 *
 * 车站：真实的 Salak Tinggi 站（ERL KLIA Transit）在校门东南约 1.06 km（OSM way 165373122，换算到游戏里 x≈1130, z≈700，在地图东边界外）。
 *   东南角给了汽车游乐园二园；仓库主人定在它北边的窄长条（x 660–1150、z 500–630，油棕园公路东边），地图边界同时扩到 x 1150 / z 1260。
 *   整座车站是一个能整体平移、转向的组：只改下面的 PLACE 一处，地形压平、清树、碰撞体、小地图、列车轨道、过场里的走位和镜头都跟着走。
 *   现在站中心 x 950, z 565，地面 y 11；进站路从油棕园公路（649, 511）往东接到站前。
 *   轨道是一条直线，两头自动找隧道口：地面比站台高出 7 m、离别的路 18 m、或离地图边缘 12 m 的地方（现在东头在地图边缘，西头在油棕园公路前）；车开进隧道就看不见了。
 *   地形是等山上的树都种好以后才压平的（和 js/92-bigjump.js 的 TG.flattenLate 同一个思路），压平的地方的树清掉，已有马路底下的地面一点不动。
 * 外观：地面站，两个岛式站台、四条轨道（中间两条停 KLIA Transit，外侧两条给不停站的 KLIA Ekspres 通过），站台上是波浪形雨棚，
 *   站厅（售票柜台、售票机、闸机，2025–26 翻新后的紫色标识）在北边，人行天桥跨过轨道下到两个站台，西边 5 层 Park & Ride 停车楼，有带顶的天桥连站厅。
 *   列车：4 节编组（照 Siemens Desiro ET 425 M 的样子），白车身；KLIA Transit 配青蓝和紫色，KLIA Ekspres 配紫色和黄色（车身颜色是自己定的）。
 *   人在车站附近时，隔一会儿有 Ekspres 呼啸而过、Transit 进站停一会儿再开走。
 * 坐车：站厅门口紫圈按 F → 选目的地 → 过场：刷卡过闸（扣车费，有提示）→ 上天桥到站台 → 等车倒计时 → 列车进站 → 按门边按钮开门上车 →
 *   关门提示、开车 → 车厢里看窗外景物往后掠过 → 黑屏换场景 → 到站下车出站。回程反过来。过场随时能跳过（「跳过」按钮或 Esc），手机上按钮都很大。
 * 框架（给以后的布城、吉隆坡市中心用）：
 *   XTrain.register({id, name, en, mins, fare, z, build(kit) → station, release(), update(dt), prompt(), tryF(), target(), mini(mg, Sz), onArrive(), onLeave()})
 *     build 在黑屏时才调用（按需生成），返回这个目的地的车站描述（见 HOME 的写法）；回程黑屏时调用 release 把场景释放掉，手机内存不涨。
 *     soon:true 的只在选站面板里显示「即将开通」。场景 z 约定：KLIA −2600，布城 / IOI −3100，市中心 −3600（排屋室内用 −4100 往后）。
 *   在目的地里：window.XINDOOR = 'erl'（js/40-vehicles.js 的 indoorNow()，联机 js/net.js 在室内会离开网格，别人看不到你，你也不收别人的位置），
 *     window.XINDOOR_AT 是 Salak Tinggi 站门口（保安巡逻车在那儿等你）。gx.busy() 为真，外卖、挑战都等你回来。
 *   XTrain.kit：合并几何体的小工具（每个场景一两个 mesh）和画招牌用的贴图集。
 * 测试：XTrain.go('klia') 直接坐过去，XTrain.skip() 跳过过场，XTrain.home() 直接回来。 */
'use strict';
(() => {
  if (typeof TG === 'undefined' || typeof OUT_SETS === 'undefined' || typeof gx === 'undefined') return;
  const g = (f, d) => { try { return f(); } catch(e){ return d; } };

  /* ================= kit: merged geometry with vertex colour and atlas uv ================= */
  const SOLID = [.004, .996];   /* every atlas keeps its top-left corner white */
  const KB = () => ({p:[], n:[], c:[], u:[]});
  const _kc = new THREE.Color();
  function kTri(b, A, B, C, col, ua, ub, uc){
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    _kc.set(col || '#ffffff');
    const P = [A, B, C], U = [ua || SOLID, ub || SOLID, uc || SOLID];
    for (let i = 0; i < 3; i++){ b.p.push(P[i][0], P[i][1], P[i][2]); b.n.push(nx, ny, nz); b.c.push(_kc.r, _kc.g, _kc.b); b.u.push(U[i][0], U[i][1]); }
  }
  /* A B C D counter-clockwise seen from the front; r = atlas region drawn upright (A bottom-left) */
  function kQuad(b, A, B, C, D, col, r){
    const t = r ? [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]] : [];
    kTri(b, A, B, C, col, t[0], t[1], t[2]); kTri(b, A, C, D, col, t[0], t[2], t[3]);
  }
  const kPoly = (b, pts, col) => { for (let i = 1; i < pts.length - 1; i++) kTri(b, pts[0], pts[i], pts[i + 1], col); };
  /* box with outward faces; skip lists faces to leave out (default: the bottom) */
  function kBox(b, x0, y0, z0, x1, y1, z1, col, skip){
    skip = skip == null ? 'ny' : skip;
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    if (!skip.includes('px')) kQuad(b, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col);
    if (!skip.includes('nx')) kQuad(b, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col);
    if (!skip.includes('pz')) kQuad(b, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col);
    if (!skip.includes('nz')) kQuad(b, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);
    if (!skip.includes('py')) kQuad(b, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col);
    if (!skip.includes('ny')) kQuad(b, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);
  }
  /* the inside of a room: walls, floor and ceiling facing in (seen from inside only, so a camera outside looks straight in) */
  function kRoom(b, x0, y0, z0, x1, y1, z1, wall, floor, ceil, skip){
    skip = skip || '';
    if (!skip.includes('px')) kQuad(b, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], wall);
    if (!skip.includes('nx')) kQuad(b, [x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], wall);
    if (!skip.includes('pz')) kQuad(b, [x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], wall);
    if (!skip.includes('nz')) kQuad(b, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], wall);
    if (floor && !skip.includes('ny')) kQuad(b, [x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], floor);
    if (ceil && !skip.includes('py')) kQuad(b, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], ceil);
  }
  /* a flat vertical face (sign, panel): on the plane z = at (ax 'z') or x = at (ax 'x'), spanning a0..a1, facing dir (+1 / -1) */
  function kSign(b, ax, at, a0, a1, y0, y1, dir, r, col){
    if (ax === 'z'){ if (dir > 0) kQuad(b, [a0, y0, at], [a1, y0, at], [a1, y1, at], [a0, y1, at], col, r); else kQuad(b, [a1, y0, at], [a0, y0, at], [a0, y1, at], [a1, y1, at], col, r); }
    else { if (dir > 0) kQuad(b, [at, y0, a1], [at, y0, a0], [at, y1, a0], [at, y1, a1], col, r); else kQuad(b, [at, y0, a0], [at, y0, a1], [at, y1, a1], [at, y1, a0], col, r); }
  }
  const kFlat = (b, x0, z0, x1, z1, y, col, r) => kQuad(b, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, r);
  /* any four ground corners, flipped to face up */
  function kUp(b, A, B, C, D, col){
    const ux = B[0] - A[0], uz = B[2] - A[2], vx = D[0] - A[0], vz = D[2] - A[2];
    if (uz * vx - ux * vz < 0) kQuad(b, A, D, C, B, col); else kQuad(b, A, B, C, D, col);
  }
  function kGeo(b){
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    geo.computeBoundingSphere(); return geo;
  }
  function kMesh(b, mat, parent, shadow){
    const m = new THREE.Mesh(kGeo(b), mat); m.castShadow = !!shadow; m.receiveShadow = true; (parent || scene).add(m); return m;
  }
  /* a canvas atlas (drawn at twice the size unless the quality tier keeps textures small) and a half-size glow map for night */
  function kAtlas(W, H){
    const K = XQ.cfg.tex >= 512 ? 2 : 1, cv = document.createElement('canvas'), em = document.createElement('canvas');
    cv.width = W * K; cv.height = H * K; em.width = W * K / 2; em.height = H * K / 2;
    const c = cv.getContext('2d'), e = em.getContext('2d'); c.setTransform(K, 0, 0, K, 0, 0); e.setTransform(K / 2, 0, 0, K / 2, 0, 0);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); e.fillStyle = '#000000'; e.fillRect(0, 0, W, H);
    const tex = new THREE.CanvasTexture(cv), glow = new THREE.CanvasTexture(em); tex.anisotropy = ANISO;
    const R = (x, y, w, h) => ({x, y, w, h, u0:(x + 1.5) / W, u1:(x + w - 1.5) / W, v0:1 - (y + h - 1.5) / H, v1:1 - (y + 1.5) / H});
    return {W, H, c, e, cv, em, tex, glow, R, done(){ tex.needsUpdate = true; glow.needsUpdate = true; }};
  }
  const FONT = '"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif';
  /* a board: background, text lines [{t, s (px), c, y (0..1), w (weight)}], optional glow copy */
  function kBoard(A, r, bg, lines, glow){
    for (const [c, em] of [[A.c, false], [A.e, true]]){
      if (em && !glow) continue;
      c.save(); c.fillStyle = em ? '#' + new THREE.Color(bg).multiplyScalar(.45).getHexString() : bg; c.fillRect(r.x, r.y, r.w, r.h);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const L of lines){
        let s = L.s; c.font = `${L.w || 700} ${s}px ${FONT}`;
        while (c.measureText(L.t).width > r.w - 10 && s > 8){ s -= 1; c.font = `${L.w || 700} ${s}px ${FONT}`; }
        c.fillStyle = L.c; c.fillText(L.t, r.x + (L.x != null ? L.x : .5) * r.w, r.y + L.y * r.h);
      }
      c.restore();
    }
  }
  /* free a whole group: geometries, materials and their textures (shared ones are marked userData.keep) */
  function kDispose(root){
    if (!root) return;
    root.traverse(o => {
      if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms){ if (m.userData && m.userData.keep) continue; for (const k of ['map', 'emissiveMap']) if (m[k] && !(m[k].userData && m[k].userData.keep)) m[k].dispose(); m.dispose(); }
    });
    if (root.parent) root.parent.remove(root);
  }
  /* wet: take part in the rain sheen (js/10-world.js keeps a list, so scenes that are thrown away again pass false) */
  const kMat = (A, o, wet) => { const m = new THREE.MeshStandardMaterial(Object.assign({color:'#ffffff', vertexColors:true, map:A ? A.tex : null, emissive:A ? '#ffffff' : '#000000',
    emissiveMap:A ? A.glow : null, emissiveIntensity:0, roughness:.78}, o || {})); return wet === false ? m : regWet(m, .4); };
  const kGlass = () => new THREE.MeshStandardMaterial({color:'#a8c8d8', transparent:true, opacity:.32, roughness:.08, metalness:.3, side:THREE.DoubleSide, depthWrite:false});

  /* ================= the station on the main map ================= */
  /* WHERE IT STANDS: the one place to change when the site is final. x, z: the middle of the platforms on the track centre line;
     y: platform-area ground height (the land round it is levelled to this); rot: turns the whole station (0 = tracks run east–west,
     hall on the north side); road: the access road's points from its junction up to the forecourt (the forecourt part is added below).
     Site (owner's call, 2026-11-12): the narrow strip x 660–1150, z 500–630 north of the 汽车游乐园二园, east of the 油棕园公路 (x ≈ 650),
     with the map widened to x 1150 / z 1260 (js/12-terrain.js). The tracks run east on an embankment into a tunnel at the map edge,
     and west into a tunnel just short of the 油棕园公路. */
  const PLACE = {x:950, z:565, y:11, rot:0, road:[[649, 511]]};
  /* Everything below is drawn in the station's own frame (the old layout: platform middle at 705, 1060) inside one group,
     which PLACE moves and turns; T / TI convert between that frame and the world. */
  const SX = 705, SZ = 1060, SY = PLACE.y, RT = SY + .35, PY = SY + 1.4;
  const _cr = Math.cos(PLACE.rot), _sr = Math.sin(PLACE.rot);
  const T = (x, z) => [PLACE.x + (x - SX) * _cr + (z - SZ) * _sr, PLACE.z - (x - SX) * _sr + (z - SZ) * _cr];
  const TI = (x, z) => { const dx = x - PLACE.x, dz = z - PLACE.z; return [SX + dx * _cr - dz * _sr, SZ + dx * _sr + dz * _cr]; };
  const TH = h => h + PLACE.rot;
  const PW = (x, y, z) => { const [a, c] = T(x, z); return [a, y, c]; };
  const ST_G = new THREE.Group(), ST_IN = new THREE.Group(); ST_G.position.set(PLACE.x, 0, PLACE.z); ST_G.rotation.y = PLACE.rot; ST_IN.position.set(-SX, 0, -SZ); ST_G.add(ST_IN); scene.add(ST_G);
  const addBoxD = (cx, cz, hx, hz, rot) => { const [x, z] = T(cx, cz); return addBox(x, z, hx, hz, (rot || 0) + PLACE.rot); };
  const TZ = [-13.65, -2.25, 2.25, 13.65];                     /* tracks north to south: Ekspres, Transit (to KL), Transit (to KLIA), Ekspres */
  const PLAT = [[SZ - 11.95, SZ - 3.95], [SZ + 3.95, SZ + 11.95]], PX0 = SX - 55, PX1 = SX + 55;
  const CONC = {x0:SX - 24, x1:SX + 26, z0:1020, z1:1042, h:11};
  const BR = {x0:SX + 18, x1:SX + 24, z0:1036, z1:SZ + 12.5, y:SY + 7.4};
  const PR = {x0:SX - 82, x1:SX - 32, z0:1014, z1:1042, n:5, h:3.1};
  const DOOR_D = [SX, 1015], [DX, DZ] = T(SX, 1015), DOOR = {x:DX, z:DZ};   /* the purple ring outside the front doors */
  const PAD_D = {x0:600, x1:815, z0:985, z1:1095, fall:36};                  /* levelled ground, in the station's frame */
  const ROADW = PLACE.road.concat([T(600, 1006), T(800, 1006)]);            /* access road, world */
  /* how far the tracks run each way before they go into a tunnel: up to where the land rises 7 m above the station, 18 m short of
     another road (they would have to pass under it), or 12 m short of the map edge; at most 420 m; the trains run on out of sight beyond */
  const nearRoad = (x, z, m) => OUT_ROADS.some(r => r.p.some((p, q) => q < r.p.length - 1 && segDist(x, z, p, r.p[q + 1]) < r.w / 2 + (m == null ? 18 : m)));
  const nearEdge = (x, z) => x < MAP.x0 + 12 || x > MAP.x1 - 12 || z < MAP.z0 + 12 || z > MAP.z1 - 12;
  const reach = dir => { for (let d = 70; d < 420; d += 4){ const [x, z] = T(SX + dir * d, SZ); if (terrainY(x, z) > SY + 7 || nearRoad(x, z) || nearEdge(x, z)) return d; } return 420; };
  const END = {e:reach(1), w:reach(-1)}, RUN = 320;
  /* the track alignment in the station's frame: a straight line, west (toward KLIA) is -x */
  const alignD = (off, a, b) => [[SX + (a == null ? END.e + RUN : a), SZ + off], [SX - (b == null ? END.w + RUN : b), SZ + off]];
  /* a path along points (x, z): length and position / direction at a distance s */
  function kPath(pts, y){
    const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return {pts, s, L:s[s.length - 1], y:y || 0, vis:null, at(d){
      let i = 1; while (i < s.length - 1 && s[i] < d) i++;
      const a = pts[i - 1], b = pts[i], l = s[i] - s[i - 1] || 1, t = (d - s[i - 1]) / l;
      return {x:a[0] + (b[0] - a[0]) * t, z:a[1] + (b[1] - a[1]) * t, fx:(b[0] - a[0]) / l, fz:(b[1] - a[1]) / l};
    }, sAtX(x){ for (let i = 1; i < pts.length; i++){ const a = pts[i - 1], b = pts[i]; if ((x - a[0]) * (x - b[0]) <= 0 && a[0] !== b[0]) return s[i - 1] + (s[i] - s[i - 1]) * (x - a[0]) / (b[0] - a[0]); } return 0; },
    /* distance along the path of the point on it nearest to (x, z) */
    sAt(x, z){ let best = 0, bd = 1e18; for (let i = 1; i < pts.length; i++){ const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)), d = Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); if (d < bd){ bd = d; best = s[i - 1] + t * (s[i] - s[i - 1]); } } return best; }};
  }
  /* world paths for the trains; cars are hidden once they are inside a tunnel */
  const trackPath = (off, west) => { const pts = alignD(off).map(([x, z]) => T(x, z)); if (!west) pts.reverse(); const P = kPath(pts, RT);
    const a = P.sAt(...T(SX + END.e, SZ + off)), b = P.sAt(...T(SX - END.w, SZ + off)); P.vis = [Math.min(a, b), Math.max(a, b)]; return P; };
  const PATH_W = TZ.map(o => trackPath(o, true));                /* toward KLIA (west) */
  const PATH_E = TZ.map(o => trackPath(o, false));               /* toward KL (east) */

  /* ---------- level the ground (after the hill trees are planted, so nothing else on the map moves) ---------- */
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); return [Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz), t]; };
  const padDist = (x, z) => rectDist(...TI(x, z), PAD_D);
  const CORR = [
    {pts:[T(SX + END.e, SZ), T(SX - END.w, SZ)], hw:19, fall:34, y:() => SY},
    {pts:ROADW, hw:5, fall:26, y:null}
  ];
  (function level(){
    const {nx, nz, C, x0, z0, Y} = TG, N = nx * nz, W = new Float32Array(N), Tg = new Float32Array(N);
    /* the road eases from the hill road's height at the junction to the station's */
    const r = CORR[1], prof = []; let acc = 0;
    r.pts.forEach((p, i) => { if (i) acc += Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]); prof.push(terrainY(p[0], p[1]) + (SY - terrainY(p[0], p[1])) * smooth01(0, 45, acc)); });
    r.y = (i, t) => prof[i] + (prof[i + 1] - prof[i]) * t;
    const put = (k, w, y) => { if (w > W[k]){ W[k] = w; Tg[k] = y; } };
    const box = (bx0, bz0, bx1, bz1, f) => {
      const i0 = Math.max(0, Math.ceil((bx0 - x0) / C)), i1 = Math.min(nx - 1, Math.floor((bx1 - x0) / C)), j0 = Math.max(0, Math.ceil((bz0 - z0) / C)), j1 = Math.min(nz - 1, Math.floor((bz1 - z0) / C));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i, x0 + i * C, z0 + j * C);
    };
    { const R = PAD_D.fall + 4, cs = [[PAD_D.x0, PAD_D.z0], [PAD_D.x1, PAD_D.z0], [PAD_D.x1, PAD_D.z1], [PAD_D.x0, PAD_D.z1]].map(([x, z]) => T(x, z));
      box(Math.min(...cs.map(c => c[0])) - R, Math.min(...cs.map(c => c[1])) - R, Math.max(...cs.map(c => c[0])) + R, Math.max(...cs.map(c => c[1])) + R, (k, x, z) => put(k, 1 - smooth01(4, R, padDist(x, z)), SY)); }
    for (const c of CORR) for (let q = 0; q < c.pts.length - 1; q++){
      const a = c.pts[q], b = c.pts[q + 1], R = c.hw + c.fall;
      box(Math.min(a[0], b[0]) - R, Math.min(a[1], b[1]) - R, Math.max(a[0], b[0]) + R, Math.max(a[1], b[1]) + R, (k, x, z) => { const [d, t] = segD(x, z, a, b); if (d < R) put(k, 1 - smooth01(c.hw + 3, R, d), c.y(q, t)); });
    }
    /* never move the ground under the roads that are already there (their asphalt was laid on it) */
    for (let k = 0; k < N; k++) if (W[k] > 0) W[k] *= smooth01(8, 22, TG.RD[k]);
    const hit = new Uint8Array(N);
    for (let k = 0; k < N; k++) if (W[k] > 0){ const ny = Y[k] * (1 - W[k]) + Tg[k] * W[k]; if (Math.abs(ny - Y[k]) > 1e-4){ Y[k] = ny; hit[k] = 1; } }
    /* redraw the hill vertices that moved (and their neighbours' normals), with the same shading as js/12-terrain.js */
    const at = (i, j) => Y[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
    const cLow = new THREE.Color('#4f7a3b'), cMid = new THREE.Color('#3f6f2f'), cHigh = new THREE.Color('#2b5124'), cSoil = new THREE.Color('#9c6440'), cc = new THREE.Color();
    const near = k => { const i = k % nx, j = (k / nx) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++){ const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz && hit[jj * nx + ii]) return true; } return false; };
    for (const m of TG.meshes){
      const geo = m.geometry, P = geo.attributes.position, Nn = geo.attributes.normal, Cc = geo.attributes.color; let any = false;
      for (let q = 0; q < P.count; q++){
        const i = Math.round((P.getX(q) - x0) / C), j = Math.round((P.getZ(q) - z0) / C), k = j * nx + i;
        if (!near(k)) continue;
        const gx_ = (at(i + 1, j) - at(i - 1, j)) / (2 * C), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * C), l = Math.hypot(gx_, 1, gz), h = Y[k], slope = Math.hypot(gx_, gz);
        const x = x0 + i * C, z = z0 + j * C, jit = (hash2(i * 7 + 3, j * 5 + 1) - .5) * .08;
        cc.copy(cLow).lerp(cMid, smooth01(.5, 6, h)).lerp(cHigh, smooth01(6, 32, h) * .8 + smooth01(.2, .45, slope) * .2); cc.lerp(cSoil, smooth01(.45, .75, slope) * .55);
        cc.multiplyScalar((.82 + .32 * vnoise(x / 95 + 9.1, z / 95 - 4.7)) * (1 + jit));
        P.setY(q, h); Nn.setXYZ(q, -gx_ / l, 1 / l, -gz / l); Cc.setXYZ(q, cc.r, cc.g, cc.b); any = true;
      }
      if (any){ P.needsUpdate = Nn.needsUpdate = Cc.needsUpdate = true; geo.computeBoundingSphere(); }
    }
  })();
  /* hill trees: clear the ones on the station, the tracks and the road; stand the rest of those nearby on the new ground */
  const onSite = (x, z, pad) => padDist(x, z) < pad || CORR.some(c => c.pts.some((a, q) => q < c.pts.length - 1 && segD(x, z, a, c.pts[q + 1])[0] < c.hw + pad));
  for (const set of OUT_SETS) set.spots.forEach((o, i) => {
    if (o.hidden) return;
    if (onSite(o.x, o.z, 4)){ o.down = true; o.hidden = true; o.s = 0; o.x = o.z = 1e6; setKnock(set, i, false, 0, 0); return; }
    if (!onSite(o.x, o.z, 40)) return;
    let y = terrainY(o.x, o.z);
    if (set.kind === 'tree'){ const r = .48 * o.s; for (let a = 0; a < 8; a++) y = Math.min(y, terrainY(o.x + Math.cos(a * .785) * r, o.z + Math.sin(a * .785) * r)); y -= .05; }
    if (Math.abs(y - o.y) > .005){ o.y = o.ty = y; setKnock(set, i, !!o.down, 0, 1); }
  });

  /* ---------- the station's atlas: name boards and signs (purple, as after the 2025–26 refit) ---------- */
  const PURP = '#5b2a86', PURP2 = '#7b3fb0', TEAL = '#1f95b6';
  const SA = kAtlas(1024, 256);
  const S_NAME = SA.R(32, 0, 480, 64), S_ERL = SA.R(512, 0, 256, 64), S_TIX = SA.R(768, 0, 256, 64), S_DIRW = SA.R(32, 64, 320, 48), S_DIRE = SA.R(352, 64, 320, 48),
    S_P1 = SA.R(672, 64, 96, 48), S_P2 = SA.R(768, 64, 96, 48), S_GATE = SA.R(32, 112, 256, 48), S_TVM = SA.R(288, 112, 96, 128), S_PARK = SA.R(384, 112, 256, 64),
    S_EXP = SA.R(640, 112, 384, 48), S_TAP = SA.R(864, 64, 128, 48), S_GO = SA.R(640, 160, 160, 64);
  function paintStation(){
    const A = SA;
    kBoard(A, S_NAME, PURP, [{t:'Salak Tinggi', s:36, c:'#ffffff', y:.4, w:900}, {t:'沙叻丁宜 · ERL KLIA Transit', s:15, c:'#e6d6f5', y:.82, w:600}], true);
    kBoard(A, S_ERL, '#ffffff', [{t:'ERL', s:40, c:PURP, y:.45, w:900, x:.28}, {t:'KLIA Transit', s:17, c:TEAL, y:.5, w:700, x:.68}], true);
    kBoard(A, S_TIX, PURP2, [{t:'售票 Tiket · Tickets', s:24, c:'#ffffff', y:.5}], true);
    kBoard(A, S_DIRW, '#22252b', [{t:'← KLIA T1 · klia2', s:26, c:'#ffd23a', y:.5}], true);
    kBoard(A, S_DIRE, '#22252b', [{t:'Putrajaya · KL Sentral →', s:24, c:'#ffd23a', y:.5}], true);
    kBoard(A, S_P1, PURP, [{t:'1', s:34, c:'#ffffff', y:.52, w:900}], true);
    kBoard(A, S_P2, PURP, [{t:'2', s:34, c:'#ffffff', y:.52, w:900}], true);
    kBoard(A, S_GATE, '#2b2f36', [{t:'刷卡进站 · Tap here', s:22, c:'#7dffb0', y:.5}], true);
    kBoard(A, S_PARK, '#1d4f9a', [{t:'P  Park & Ride', s:30, c:'#ffffff', y:.5, w:900}], true);
    kBoard(A, S_EXP, '#f2c230', [{t:'KLIA Ekspres 不停站 · 请勿越过黄线', s:22, c:'#2b2f36', y:.5}], true);
    kBoard(A, S_TAP, '#2b2f36', [{t:'▶ 1 / 2', s:24, c:'#ffffff', y:.5}], true);
    kBoard(A, S_GO, '#20262c', [{t:'下一班 3 分钟', s:20, c:'#ff9a3d', y:.5}], true);
    /* ticket machine face: purple body, screen, card slot */
    { const {x, y, w, h} = S_TVM, c = A.c; c.fillStyle = PURP2; c.fillRect(x, y, w, h); c.fillStyle = '#18324a'; c.fillRect(x + 12, y + 14, w - 24, 46);
      c.fillStyle = '#4fc3ff'; c.fillRect(x + 18, y + 20, w - 36, 6); c.fillRect(x + 18, y + 32, w - 50, 4); c.fillStyle = '#f2c230'; c.fillRect(x + 22, y + 74, w - 44, 10);
      c.fillStyle = '#20262c'; c.fillRect(x + 30, y + 96, w - 60, 8); A.e.fillStyle = '#2a5d8a'; A.e.fillRect(x + 12, y + 14, w - 24, 46); }
    A.done();
  }
  paintStation(); document.fonts && document.fonts.ready.then(paintStation);
  const stMat = kMat(SA), glassMat = kGlass();
  const groundMat = typeof outGroundMat !== 'undefined' ? outGroundMat : M('#ffffff', {vertexColors:true, polygonOffset:true, polygonOffsetFactor:-5, polygonOffsetUnits:-20});
  const markMat = typeof outMarkMat !== 'undefined' ? outMarkMat : groundMat;

  /* wavy canopy over x0..x1, z0..z1: base height y, waves along x; holes over x ranges in `gap` (stairs and the bridge go up through it) */
  function waveRoof(b, x0, x1, z0, z1, y, amp, per, gap, top, under, edge, bu){
    bu = bu || b;
    const n = Math.ceil((x1 - x0) / 2.5), Y = x => y + amp * Math.sin((x - SX) / per * Math.PI), zc = (z0 + z1) / 2, crown = .35;
    for (let i = 0; i < n; i++){
      const xa = x0 + (x1 - x0) * i / n, xb = x0 + (x1 - x0) * (i + 1) / n;
      if (gap && gap.some(([a, c]) => xb > a && xa < c)) continue;
      const ya = Y(xa), yb = Y(xb);
      for (const [za, zb, oa, ob] of [[z0, zc, 0, crown], [zc, z1, crown, 0]]){
        kQuad(b, [xa, ya + ob, zb], [xb, yb + ob, zb], [xb, yb + oa, za], [xa, ya + oa, za], top);
        kQuad(bu, [xa, ya + oa - .18, za], [xb, yb + oa - .18, za], [xb, yb + ob - .18, zb], [xa, ya + ob - .18, zb], under);
      }
      /* fascia along both long edges */
      kQuad(b, [xa, ya - .5, z1], [xb, yb - .5, z1], [xb, yb, z1], [xa, ya, z1], edge); kQuad(b, [xb, yb - .5, z0], [xa, ya - .5, z0], [xa, ya, z0], [xb, yb, z0], edge);
    }
    return Y;
  }

  const ST = {mesh:null, glass:null, rail:null, wires:null, road:null, marks:null, gate:null, all:[], built:false};
  (function buildStation(){
    const b = KB(), gl = KB(), rd = KB(), mk = KB(), ob = KB(), og = KB(), inB = KB();   /* ob, og: what the close-up version (js/89-station.js) stands in for while you are near; inB: faces that only get sky light from below or inside (canopy undersides, the hall inside), lit a little */
    const CON = '#d9d4ca', CON2 = '#bdb6aa', WHITE = '#f4f2ee', GREY = '#8d9196', DARK = '#2b2f36', FLOOR = '#e3ddd2';
    /* ---- platforms with yellow lines, benches, signs; glass screens on the Ekspres side ---- */
    PLAT.forEach(([z0, z1], pi) => {
      kBox(b, PX0, SY, z0, PX1, PY, z1, CON, 'ny py'); kFlat(b, PX0, z0, PX1, z1, PY, '#c9c4ba');
      for (const ze of [z0 + .6, z1 - .9]) kFlat(ob, PX0 + .5, ze, PX1 - .5, ze + .3, PY + .012, '#f2c230');
      const exZ = pi ? z1 : z0, exDir = pi ? 1 : -1;   /* the edge facing the Ekspres track */
      for (let x = PX0 + 4; x < PX1 - 4; x += 12) if (!(x > SX + 4 && x < SX + 20)) kBox(og, x, PY, exZ - exDir * .35, x + 11.6, PY + 1.6, exZ - exDir * .3, '#ffffff', '');
      for (let x = PX0 + 4; x <= PX1 - 4; x += 12) kBox(ob, x - .06, PY, exZ - exDir * .4, x + .06, PY + 1.7, exZ - exDir * .25, GREY);
      kSign(ob, 'z', exZ - exDir * .42, SX - 30, SX - 18, PY + 1.15, PY + 1.6, -exDir, S_EXP, '#ffffff');
      /* canopy columns down the middle of the platform, benches between them, hanging direction signs */
      const zc = (z0 + z1) / 2;
      for (let x = PX0 + 6; x < PX1 - 4; x += 12){
        if (x > SX + 5 && x < SX + 26) continue;
        kBox(ob, x - .22, PY, zc - .22, x + .22, PY + 4.2, zc + .22, '#e8e6e2');
        kBox(ob, x + 3, PY, zc - 1.4, x + 6, PY + .45, zc - .9, '#7b3fb0'); kBox(ob, x + 3, PY, zc + .9, x + 6, PY + .45, zc + 1.4, '#7b3fb0');
      }
      for (const sx of [SX - 36, SX - 10, SX + 34]){
        kBox(ob, sx - 1.8, PY + 3.2, zc - .08, sx + 1.8, PY + 3.75, zc + .08, DARK);
        kSign(ob, 'z', zc + .09, sx - 1.7, sx + 1.7, PY + 3.25, PY + 3.7, 1, S_DIRW, '#ffffff'); kSign(ob, 'z', zc - .09, sx - 1.7, sx + 1.7, PY + 3.25, PY + 3.7, -1, S_DIRE, '#ffffff');
        kBox(ob, sx - .04, PY + 3.75, zc - .04, sx + .04, PY + 4.3, zc + .04, GREY);
      }
      kBox(ob, SX - 52, PY + 2.4, zc - .6, SX - 50, PY + 3.4, zc + .6, PURP, '');
      kSign(ob, 'x', SX - 52.02, zc - .5, zc + .5, PY + 2.45, PY + 3.35, -1, pi ? S_P2 : S_P1, '#ffffff');
      /* the stairs up to the footbridge (rising east) and the canopy over the platform */
      const sz0 = pi ? SZ + 6.6 : SZ - 9.4, sz1 = sz0 + 2.8, sx0 = SX + 6, sx1 = SX + 18;
      for (let k = 0; k < 16; k++){ const xa = sx0 + (sx1 - sx0) * k / 16, ya = PY + (BR.y - PY) * k / 16; kBox(ob, xa, PY, sz0, xa + (sx1 - sx0) / 16 + .02, ya + (BR.y - PY) / 16, sz1, k % 2 ? '#cfc9be' : '#c4beb3', 'ny'); }
      for (const [z, s] of [[sz0, -1], [sz1, 1]]) for (const f of [1, -1]){ const zz = z + f * .06, A = [sx0, PY, zz], B = [sx1, BR.y, zz], C = [sx1, BR.y + 1.05, zz], D = [sx0, PY + 1.05, zz];
        if (f > 0) kQuad(ob, A, B, C, D, '#e9e7e2'); else kQuad(ob, B, A, D, C, '#e9e7e2'); }
      waveRoof(ob, PX0 + 2, PX1 - 2, z0 - .7, z1 + .7, PY + 4.6, .7, 12, [[SX + 5, SX + 25]], '#f1f0ec', '#d9d4e6', PURP, inB);
    });
    /* ---- tracks between the two tunnel mouths: ballast with sleepers (its own textured strip), two rails ---- */
    const XE = SX + END.e, XW = SX - END.w, gyD = (x, z) => terrainY(...T(x, z));
    const balB = {p:[], n:[], c:[], u:[]}, railB = KB();
    for (const off of TZ){
      const z = SZ + off, v0 = 0, v1 = (XE - XW) / .65;
      const quad = [[[XW, SY + .12, z + 1.7], [0, v0]], [[XE, SY + .12, z + 1.7], [0, v1]], [[XE, SY + .12, z - 1.7], [1, v1]], [[XW, SY + .12, z - 1.7], [1, v0]]];
      for (const q of [0, 1, 2, 0, 2, 3]){ const [P, uv] = quad[q]; balB.p.push(P[0], P[1], P[2]); balB.n.push(0, 1, 0); balB.c.push(1, 1, 1); balB.u.push(uv[0], uv[1]); }
      for (const o of [-.72, .72]){ const zz = z + o; kBox(railB, XW, RT - .16, zz - .04, XE, RT, zz + .04, '#5f5a55', 'ny px nx'); kFlat(railB, XW, zz - .035, XE, zz + .035, RT + .002, '#c9cdd2'); }
    }
    /* trackbed under all four tracks (gravel between them) */
    kFlat(rd, XW, SZ - 16.2, XE, SZ + 16.2, SY + .05, '#8a8378');
    const sleeper = (() => { const cv = document.createElement('canvas'); cv.width = 32; cv.height = 32; const c = cv.getContext('2d');
      c.fillStyle = '#7c766c'; c.fillRect(0, 0, 32, 32); const R = mkRng(41); for (let i = 0; i < 90; i++){ c.fillStyle = R() < .5 ? '#958e83' : '#625d55'; c.fillRect(R() * 32, R() * 32, 2, 2); }
      c.fillStyle = '#b9b3a8'; c.fillRect(2, 11, 28, 10); c.fillStyle = '#9a948a'; c.fillRect(2, 19, 28, 2);
      const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t; })();
    const balMat = new THREE.MeshStandardMaterial({map:sleeper, roughness:.95, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-8});
    const bal = kMesh(balB, balMat, ST_IN, false); bal.castShadow = false;
    ST.rail = kMesh(railB, new THREE.MeshStandardMaterial({vertexColors:true, roughness:.4, metalness:.55}), ST_IN, false);
    ST.all.push(bal, ST.rail);
    /* piers and a deck wherever the land falls away under the tracks */
    for (let x = XW; x < XE; x += 22){ const gy = gyD(x, SZ); if (gy > SY - 1.2) continue;
      for (const o of [-10, 0, 10]) kBox(b, x - 1, gy - .5, SZ + o - 1, x + 1, SY - .6, SZ + o + 1, CON2, 'ny');
      kFlat(b, x, SZ - 16.5, Math.min(XE, x + 22), SZ + 16.5, SY - .05, CON2); }
    /* tunnel mouths at both ends: a concrete portal with four dark bores, wing walls, and a grassy cover over the first stretch */
    for (const [x, dir] of [[XE, 1], [XW, -1]]){
      const xf = x + dir * .6, H = RT + 8.5;
      kBox(b, Math.min(x, xf), SY - .5, SZ - 19, Math.max(x, xf), H, SZ + 19, '#a9a397');
      for (const off of TZ) kSign(b, 'x', x - dir * .01, SZ + off - 2.1, SZ + off + 2.1, SY + .1, RT + 5.4, -dir, null, '#0b0c0e');
      kBox(b, Math.min(x, x + dir * 1.2), H, SZ - 19.4, Math.max(x, x + dir * 1.2), H + .6, SZ + 19.4, '#8f897d');
      for (const s of [-1, 1]) kBox(b, Math.min(x, x - dir * 8), SY - .5, SZ + s * 19 - (s > 0 ? 0 : 1.2), Math.max(x, x - dir * 8), SY + 4, SZ + s * 19 + (s > 0 ? 1.2 : 0), '#a9a397');
      /* the cover: how far it can run before another road or the land itself takes over */
      let len = 0; for (let d = 4; d <= 40; d += 4){ if ([-19, 0, 19].some(o => nearRoad(...T(x + dir * d, SZ + o), 4))) break; len = d; }
      if (len){ const x2 = x + dir * len; kBox(b, Math.min(x, x2), Math.min(0, gyD(x2, SZ)) - .1, SZ - 19, Math.max(x, x2), H - .2, SZ + 19, '#4a7a3a', 'ny'); }
    }
    /* fences along the corridor */
    for (const off of [-16.8, 16.8]) for (let x = XW + 1; x < XE - 1; x += 6){ const z = SZ + off; if (gyD(x, z) < SY - 1.2) continue;
      if (off < 0 && x > CONC.x0 - 1 && x < CONC.x1 + 1) continue;
      const x2 = Math.min(XE - 1, x + 6);
      kBox(b, x - .05, SY, z - .05, x + .05, SY + 1.9, z + .05, '#3c4a40');
      kQuad(b, [x, SY + .1, z - .02], [x2, SY + .1, z - .02], [x2, SY + 1.8, z - .02], [x, SY + 1.8, z - .02], '#4c6152');
      kQuad(b, [x2, SY + .1, z + .02], [x, SY + .1, z + .02], [x, SY + 1.8, z + .02], [x2, SY + 1.8, z + .02], '#4c6152'); }
    /* overhead line: portals every ~55 m clear of the platforms, and the contact wires (one line mesh) */
    { const wire = [];
      for (let x = XW + 12; x < XE - 6; x += 55){ if (x > PX0 - 4 && x < PX1 + 4) continue;
        const gy = Math.min(SY, gyD(x, SZ)) - .3;
        for (const o of [-17.6, 17.6]) kBox(b, x - .18, gy, SZ + o - .18, x + .18, RT + 7.1, SZ + o + .18, '#8e959b');
        kBox(b, x - .2, RT + 6.7, SZ - 17.8, x + .2, RT + 7.1, SZ + 17.8, '#8e959b', ''); }
      for (const off of TZ) wire.push(XW, RT + 5.5, SZ + off, XE, RT + 5.5, SZ + off);
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
      ST.wires = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({color:'#2e3236'})); ST_IN.add(ST.wires); ST.all.push(ST.wires); }

    /* ---- the station hall: glass front, purple fascia, wavy roof; inside: ticket counter, machines, fare gates, stairs up to the bridge ---- */
    const C = CONC, H = C.h;
    kBox(b, C.x0, SY, C.z0 + .3, C.x1, SY + .6, C.z1, CON2, 'ny py');
    kBox(b, C.x0, SY, C.z0, C.x0 + .5, SY + H, C.z1, WHITE); kBox(b, C.x1 - .5, SY, C.z0, C.x1, SY + H, C.z1, WHITE);
    kBox(b, C.x0, SY, C.z1 - .5, BR.x0, SY + H, C.z1, WHITE); kBox(b, BR.x1, SY, C.z1 - .5, C.x1, SY + H, C.z1, WHITE);
    kBox(b, BR.x0, SY, C.z1 - .5, BR.x1, BR.y - .45, C.z1, WHITE); kBox(b, BR.x0, BR.y + 3.3, C.z1 - .5, BR.x1, SY + H, C.z1, WHITE);
    kBox(b, C.x0, SY + 8, C.z0 - .3, C.x1, SY + H, C.z0 + .3, PURP);                                  /* fascia */
    kSign(b, 'z', C.z0 - .32, SX - 14, SX + 6, SY + 8.4, SY + 10.6, -1, S_NAME, '#ffffff');
    kSign(b, 'z', C.z0 - .32, SX + 9, SX + 19, SY + 8.4, SY + 10.6, -1, S_ERL, '#ffffff');
    for (let x = C.x0 + 4; x < C.x1 - 2; x += 4.5) kBox(ob, x - .1, SY, C.z0 - .1, x + .1, SY + 8, C.z0 + .1, '#3b3f46');
    kBox(og, C.x0, SY, C.z0 - .02, C.x1, SY + 8, C.z0 + .02, '#ffffff', '');
    kBox(ob, SX - 4, SY + 3.2, C.z0 - 3.6, SX + 4, SY + 3.5, C.z0, '#e9e7e2', '');                       /* porch over the doors */
    for (const x of [SX - 3.8, SX + 3.8]) kBox(ob, x - .1, SY, C.z0 - 3.5, x + .1, SY + 3.2, C.z0 - 3.3, GREY);
    waveRoof(b, C.x0 - 2, C.x1 + 2, C.z0 - 2, C.z1 + 1, SY + H + .4, .7, 12, null, '#f1f0ec', '#e4e0ea', PURP, inB);
    /* inside */
    kRoom(inB, C.x0 + .52, SY + .6, C.z0 + .05, C.x1 - .52, SY + H - .02, C.z1 - .5, '#ece8e0', FLOOR, '#f4f2ef', 'nz pz');
    kSign(ob, 'z', C.z1 - .52, C.x0 + 3, C.x0 + 15, SY + 4.2, SY + 5.8, -1, S_TIX, '#ffffff');
    kBox(ob, C.x0 + 2, SY + .6, C.z1 - 6, C.x0 + 16, SY + 1.7, C.z1 - 4.8, '#6b4a8f');                   /* ticket counter */
    kBox(ob, C.x0 + 2, SY + 1.7, C.z1 - 6.1, C.x0 + 16, SY + 1.8, C.z1 - 4.7, '#e9e7e2');
    for (let k = 0; k < 3; k++){ const x = SX + 11 + k * 2.2;                                            /* ticket machines */
      kBox(ob, x, SY + .6, C.z0 + 4, x + 1.5, SY + 2.5, C.z0 + 4.8, PURP2); kSign(ob, 'z', C.z0 + 3.98, x + .05, x + 1.45, SY + .7, SY + 2.45, -1, S_TVM, '#ffffff'); }
    /* fare gates across the hall at z 1030, with the paid side behind */
    const GZ = 1030;
    for (let k = 0; k <= 6; k++){ const x = SX - 7 + k * 2.3; kBox(ob, x - .16, SY + .6, GZ - .7, x + .16, SY + 1.65, GZ + .7, k === 3 ? '#e0dde6' : '#d0ccd8'); kFlat(ob, x - .14, GZ - .6, x + .14, GZ - .3, SY + 1.66, '#38e07e'); }
    kBox(ob, C.x0 + .5, SY + .6, GZ - .1, SX - 7.2, SY + 1.4, GZ + .1, '#c9c4cf'); kBox(ob, SX + 6.9, SY + .6, GZ - .1, SX + 10, SY + 1.4, GZ + .1, '#c9c4cf');
    kBox(ob, SX - 2.6, SY + 3.3, GZ - .06, SX + 2.6, SY + 3.95, GZ + .06, DARK, ''); kBox(ob, SX - .03, SY + 3.95, GZ - .03, SX + .03, SY + H, GZ + .03, GREY);
    kSign(ob, 'z', GZ - .07, SX - 2.5, SX + 2.5, SY + 3.35, SY + 3.9, -1, S_GATE, '#ffffff'); kSign(ob, 'z', GZ + .07, SX - 2.5, SX + 2.5, SY + 3.35, SY + 3.9, 1, S_GO, '#ffffff');
    /* stairs inside up to the bridge landing */
    for (let k = 0; k < 16; k++){ const xa = SX + 8 + 10 * k / 16, ya = SY + .6 + (BR.y - SY - .6) * k / 16; kBox(ob, xa, SY + .6, 1036.5, xa + 10 / 16 + .02, ya + (BR.y - SY - .6) / 16, 1039.5, k % 2 ? '#cfc9be' : '#c4beb3', 'ny'); }
    kBox(ob, BR.x0, BR.y - .3, 1035.5, BR.x1, BR.y, C.z1, '#d6d1c7', '');
    /* ---- the footbridge over the tracks, glass sides, purple band ---- */
    kBox(b, BR.x0, BR.y - .45, C.z1, BR.x1, BR.y, BR.z1, '#d6d1c7', ''); kFlat(b, BR.x0, C.z1, BR.x1, BR.z1, BR.y + .01, '#cfc9be');
    kBox(b, BR.x0 - .2, BR.y + 3, C.z1 - .5, BR.x1 + .2, BR.y + 3.3, BR.z1 + .2, '#e9e7e2', '');
    kBox(b, BR.x0 - .25, BR.y + 2.5, C.z1, BR.x0 - .05, BR.y + 3, BR.z1, PURP); kBox(b, BR.x1 + .05, BR.y + 2.5, C.z1, BR.x1 + .25, BR.y + 3, BR.z1, PURP);
    for (let z = C.z1 + 3; z < BR.z1; z += 4.5) for (const x of [BR.x0, BR.x1]) kBox(b, x - .08, BR.y, z - .08, x + .08, BR.y + 3, z + .08, '#3b3f46');
    kBox(gl, BR.x0 - .02, BR.y, C.z1, BR.x0 + .02, BR.y + 2.5, BR.z1, '#ffffff', ''); kBox(gl, BR.x1 - .02, BR.y, C.z1, BR.x1 + .02, BR.y + 2.5, BR.z1, '#ffffff', '');
    for (const z of [SZ - 8, SZ + 8, BR.z1 - .5]) kBox(b, BR.x0 + .3, SY, z - .35, BR.x0 + 1, BR.y - .45, z + .35, '#cfcac0');
    kBox(b, BR.x1 - 1, SY, BR.z1 - .85, BR.x1 - .3, BR.y - .45, BR.z1 - .15, '#cfcac0');
    /* ---- Park & Ride: five open decks, purple top band, parked cars, a lift core, and a covered bridge to the hall ---- */
    { const P = PR, rr = mkRng(1130), CARC = ['#c0392b', '#ecf0f1', '#2c3e50', '#7f8c8d', '#2980b9', '#f1c40f', '#1f1f22', '#d35400', '#ecf0f1', '#95a5a6'];
      for (let k = 0; k <= P.n; k++){ const y = SY + k * P.h;
        if (k) kBox(b, P.x0, y - .35, P.z0, P.x1, y, P.z1, '#cfcac0', '');
        if (k){ kBox(b, P.x0, y, P.z0, P.x1, y + 1.05, P.z0 + .25, k === P.n ? PURP : '#e3ded4'); kBox(b, P.x0, y, P.z1 - .25, P.x1, y + 1.05, P.z1, '#e3ded4');
          kBox(b, P.x0, y, P.z0, P.x0 + .25, y + 1.05, P.z1, '#e3ded4'); kBox(b, P.x1 - .25, y, P.z0, P.x1, y + 1.05, P.z1, '#e3ded4'); }
        if (k < P.n) for (let x = P.x0 + 2.4; x < P.x1 - 8; x += 2.6) for (const zr of [P.z0 + 1.2, P.z1 - 6.2]) if (rr() < .62){
          const c = CARC[(rr() * CARC.length) | 0]; kBox(b, x, y + .25, zr, x + 1.8, y + 1.0, zr + 4.3, c); kBox(b, x + .15, y + 1.0, zr + .9, x + 1.65, y + 1.5, zr + 3.2, '#2c3a46'); }
      }
      for (let x = P.x0; x <= P.x1 + .1; x += 10) for (const z of [P.z0, (P.z0 + P.z1) / 2, P.z1]) kBox(b, x - .3, SY, z - .3, x + .3, SY + P.n * P.h, z + .3, '#d6d1c7');
      kBox(b, P.x1 - 7, SY, P.z0 + 9, P.x1 - .3, SY + P.n * P.h + 3, P.z0 + 17, '#c8c2b7');
      kSign(b, 'z', P.z0 - .02, P.x0 + 14, P.x0 + 34, SY + P.n * P.h - 2.6, SY + P.n * P.h - .4, -1, S_PARK, '#ffffff');
      kBox(b, P.x1, SY + 2 * P.h, 1026, C.x0, SY + 2 * P.h + .35, 1030, '#d6d1c7', ''); kBox(b, P.x1, SY + 2 * P.h + 2.7, 1025.6, C.x0, SY + 2 * P.h + 3, 1030.4, PURP, '');
      kBox(gl, P.x1, SY + 2 * P.h + .35, 1025.98, C.x0, SY + 2 * P.h + 2.7, 1026.02, '#ffffff', ''); kBox(gl, P.x1, SY + 2 * P.h + .35, 1029.98, C.x0, SY + 2 * P.h + 2.7, 1030.02, '#ffffff', ''); }
    /* ---- forecourt: paved plaza, taxi bay, surface car park ---- */
    kFlat(rd, 640, 1010, 776, CONC.z0, SY + .03, '#bdb3a2'); kFlat(rd, 742, 1021, 800, 1041, SY + .025, '#74716b');
    for (let x = 744; x < 799; x += 2.7) kFlat(mk, x, 1022, x + .12, 1027, SY + .04, '#f1ede4'), kFlat(mk, x, 1035, x + .12, 1040, SY + .04, '#f1ede4');
    /* the access road (world coordinates, from its junction to the forecourt), with kerbs and a centre line */
    const rdW = KB(), mkW = KB();
    { const P = kPath(ROADW); let prev = null;
      for (let d = 0; d <= P.L; d += 4){ const p = P.at(Math.min(d, P.L - .01)), nx_ = -p.fz, nz_ = p.fx;
        const cur = [[p.x - nx_ * 4, p.z - nz_ * 4], [p.x + nx_ * 4, p.z + nz_ * 4], [p.x - nx_ * 5.1, p.z - nz_ * 5.1], [p.x + nx_ * 5.1, p.z + nz_ * 5.1]];
        const y = (q, dy) => [q[0], terrainY(q[0], q[1]) + dy, q[1]];
        if (prev && d > 6){
          kUp(rdW, y(prev[0], .05), y(cur[0], .05), y(cur[1], .05), y(prev[1], .05), '#74716b');
          kUp(rdW, y(prev[2], .07), y(cur[2], .07), y(cur[0], .07), y(prev[0], .07), '#bdb4a4'); kUp(rdW, y(prev[1], .07), y(cur[1], .07), y(cur[3], .07), y(prev[3], .07), '#bdb4a4');
          if ((d / 4) % 3 === 0){ const m0 = [(prev[0][0] + prev[1][0]) / 2, (prev[0][1] + prev[1][1]) / 2], m1 = [(cur[0][0] + cur[1][0]) / 2, (cur[0][1] + cur[1][1]) / 2], o = [nx_ * .1, nz_ * .1];
            kUp(mkW, y([m0[0] - o[0], m0[1] - o[1]], .075), y([m1[0] - o[0], m1[1] - o[1]], .075), y([m1[0] + o[0], m1[1] + o[1]], .075), y([m0[0] + o[0], m0[1] + o[1]], .075), '#f1ede4'); }
        }
        prev = cur;
      } }
    /* taxi / drop-off lay-by in front of the doors */
    kFlat(rd, SX - 20, 1010.5, SX + 20, 1013.5, SY + .055, '#66635e'); kFlat(mk, SX - 20, 1013.3, SX + 20, 1013.5, SY + .07, '#f2c230');
    ST.mesh = kMesh(b, stMat, ST_IN, !TOUCH); ST.inner = kMesh(inB, new THREE.MeshStandardMaterial({vertexColors:true, roughness:.7, emissive:'#5a5650'}), ST_IN, false); ST.all.push(ST.inner); ST.old = [ST.inner, kMesh(ob, stMat, ST_IN, !TOUCH), kMesh(og, glassMat, ST_IN, false)]; ST.old[2].renderOrder = 1; ST.all.push(ST.old[1], ST.old[2]); ST.glass = kMesh(gl, glassMat, ST_IN, false); ST.glass.renderOrder = 1;
    ST.road = kMesh(rd, groundMat, ST_IN, false); ST.marks = kMesh(mk, markMat, ST_IN, false);
    ST.all.push(kMesh(rdW, groundMat, null, false), kMesh(mkW, markMat, null, false));
    ST.mesh.userData.info = {name:'Salak Tinggi ERL 站', tag:'车站',
      desc:'ERL KLIA Transit 的 Salak Tinggi 站（沙叻丁宜），真实位置在校门东南约 1 公里，这里压缩进地图里。地面站，两个岛式站台四条轨道，中间两条停 KLIA Transit，外侧两条是不停站呼啸而过的 KLIA Ekspres。站厅门口的紫圈按 F 坐车，一站 7 分钟到 KLIA。', spawn:[...T(SX, 1011), TH(Math.PI)]};
    pickables.push(ST.mesh);
    ST.all.push(ST.mesh, ST.glass, ST.road, ST.marks);
    /* the one fare gate that opens in the cutscene */
    { const gg = new THREE.Group(), fl = new THREE.BoxGeometry(.9, .55, .06), fm = new THREE.MeshStandardMaterial({color:'#b48cf0', transparent:true, opacity:.75, roughness:.2});
      const L = new THREE.Mesh(fl, fm), R = new THREE.Mesh(fl, fm); L.position.set(-.55, 0, 0); R.position.set(.55, 0, 0); gg.add(L, R);
      gg.position.set(SX + 1.15, SY + 1.25, GZ); ST_IN.add(gg); ST.gate = {g:gg, L, R}; ST.all.push(gg); }
    /* colliders: the tracks (fenced, between the tunnel mouths), the hall, the car park building; walking the rails is not allowed */
    addBoxD((XE + XW) / 2, SZ, (XE - XW) / 2 + 1, 16.9, 0);
    addBoxD((C.x0 + C.x1) / 2, (C.z0 + C.z1) / 2, (C.x1 - C.x0) / 2, (C.z1 - C.z0) / 2, 0);
    addBoxD((PR.x0 + PR.x1) / 2, (PR.z0 + PR.z1) / 2, (PR.x1 - PR.x0) / 2, (PR.z1 - PR.z0) / 2, 0);
    { const [x, z] = T((C.x0 + C.x1) / 2, (C.z0 + C.z1) / 2); addFp({t:0, x, z, w:C.x1 - C.x0, d:C.z1 - C.z0, rot:PLACE.rot, color:'#7b3fb0'}); }
    { const [x, z] = T((PR.x0 + PR.x1) / 2, (PR.z0 + PR.z1) / 2); addFp({t:0, x, z, w:PR.x1 - PR.x0, d:PR.z1 - PR.z0, rot:PLACE.rot, color:'#9c948a'}); }
    { const [x, z] = T(SX, 1031); addLabel('Salak Tinggi ERL 站', x, SY + 16, z); }
    /* street lamps along the access road and coconut palms on the forecourt, as knock-down sets like the rest outside the gate */
    if (typeof outSet === 'function' && typeof outPostGeo !== 'undefined'){
      const P = kPath(ROADW), lamps = [];
      for (let d = 30; d < P.L - 10; d += TOUCH ? 52 : 38){ const o = 6.2; let p = P.at(d); const [ex, ez] = T(SX - 5, 1011); if (Math.hypot(p.x - p.fz * o - ex, p.z + p.fx * o - ez) < 9) p = P.at(Math.min(P.L, d + 16));   /* none right in front of the doors */
        lamps.push(outSpot(p.x - p.fz * o, p.z + p.fx * o, Math.atan2(p.fz, -p.fx), 1)); }
      outSet('lamp', lamps, [[outPostGeo, M('#3b3f44', {metalness:.4, roughness:.5})], [outBulbGeo, bulbMat]], !TOUCH);
      if (typeof trunkGeo !== 'undefined'){ const palms = [], rr = mkRng(7071); for (let x = 684; x < 772; x += 14) if (Math.abs(x - SX) > 8) palms.push(outSpot(...T(x, 1017.6), rr() * 6.28, .85 + rr() * .3));
        outSet('tree', palms, [[trunkGeo, M('#ffffff', {vertexColors:true, roughness:.95})], [crownGeo, M('#ffffff', {side:THREE.DoubleSide, roughness:.8, vertexColors:true})]], true); }
    }
    ST.built = true;
  })();
  const homeMark = gxMarker('#a774ff', .55); homeMark.position.set(DOOR.x, SY + .1, DOOR.z);
  const homeLbl = addLabel('ERL 坐车 · 按 F', DOOR.x, SY + 4.2, DOOR.z, true); homeLbl.dead = true;

  /* ================= trains: 4-car sets, Desiro-like nose; KLIA Transit and KLIA Ekspres liveries ================= */
  const CAR_L = 17, CAR_W = 2.92, GAP = .7, SPAN = CAR_L + GAP, DOORX = [-4.2, 4.2];
  const LIVERY = {transit:{name:'KLIA Transit', low:TEAL, acc:PURP, front:TEAL, cab:PURP}, ekspres:{name:'KLIA Ekspres', low:PURP, acc:'#f2b705', front:PURP, cab:'#f2b705'}};
  const trainGeos = {};
  /* round off a hard-edged mesh: faces that meet at less than ~40° share a normal */
  function kSmooth(geo){
    const P = geo.attributes.position, N = geo.attributes.normal, m = new Map(), n = P.count, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++){ const k = Math.round(P.getX(i) * 500) + ',' + Math.round(P.getY(i) * 500) + ',' + Math.round(P.getZ(i) * 500); let a = m.get(k); if (!a) m.set(k, a = []); a.push(i); }
    for (const a of m.values()) for (const i of a){ let x = 0, y = 0, z = 0; for (const j of a) if (N.getX(i) * N.getX(j) + N.getY(i) * N.getY(j) + N.getZ(i) * N.getZ(j) > .76){ x += N.getX(j); y += N.getY(j); z += N.getZ(j); } const l = Math.hypot(x, y, z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l; }
    geo.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return geo;
  }
  /* what is behind the glass (warm light, seat backs, heads), the side lettering and the destination board over the cab; drawn once, shared by every train */
  let trainTex = null;
  function trainAtlas(){
    if (trainTex) return trainTex;
    const A = trainTex = kAtlas(1024, 256), c = A.c, rr = mkRng(77), R = A.R;
    A.win = R(24, 40, 1000, 60); A.name = R(24, 110, 420, 60); A.nameE = R(454, 110, 420, 60); A.dst = R(24, 180, 260, 50); A.dstE = R(300, 180, 260, 50);
    { const r = A.win, G = c.createLinearGradient(0, r.y, 0, r.y + r.h); G.addColorStop(0, '#fff1cc'); G.addColorStop(.12, '#a89c84'); G.addColorStop(.6, '#5d5a58'); G.addColorStop(1, '#33323a'); c.fillStyle = G; c.fillRect(r.x, r.y, r.w, r.h);
      for (let i = 0; i < 25; i++){ const x = r.x + i * 40 + 6; c.fillStyle = '#5b2a86'; c.fillRect(x, r.y + 34, 13, 26); c.fillStyle = '#7b3fb0'; c.fillRect(x, r.y + 32, 13, 4); if (rr() < .55){ c.fillStyle = ['#e8a72c', '#f0c040', '#f29bb5', '#f3f1ea', '#5d9fd6'][(rr() * 5) | 0]; c.beginPath(); c.ellipse(x + 23, r.y + 40, 10, 18, 0, 0, 7); c.fill(); c.fillStyle = '#20242a'; c.beginPath(); c.arc(x + 19, r.y + 30, 2.2, 0, 7); c.arc(x + 28, r.y + 30, 2.2, 0, 7); c.fill(); } }
      c.fillStyle = '#15181d'; for (let i = 0; i <= 8; i++) c.fillRect(r.x + i * 125 - 5, r.y, 10, r.h); c.fillRect(r.x, r.y, r.w, 3); c.fillRect(r.x, r.y + r.h - 3, r.w, 3); c.fillStyle = 'rgba(190,220,240,.13)'; for (let i = 0; i < 8; i++){ c.beginPath(); const x = r.x + i * 125; c.moveTo(x + 30, r.y); c.lineTo(x + 70, r.y); c.lineTo(x + 30, r.y + r.h); c.lineTo(x - 10 + 20, r.y + r.h); c.fill(); } }
    const word = (r, bg, a, b, cb) => { c.fillStyle = bg; c.fillRect(r.x, r.y, r.w, r.h); c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#ffffff'; c.font = `900 40px ${FONT}`; c.fillText(a, r.x + 14, r.y + 32); const w = c.measureText(a).width; c.fillStyle = cb; c.font = `italic 700 34px ${FONT}`; c.fillText(b, r.x + 26 + w, r.y + 33); };
    word(A.name, TEAL, 'KLIA', 'transit', '#e8f8ff'); word(A.nameE, PURP, 'KLIA', 'ekspres', '#ffd23a');
    for (const [r, s] of [[A.dst, 'KLIA Transit'], [A.dstE, 'KLIA Ekspres']]){ c.fillStyle = '#0b0c0e'; c.fillRect(r.x, r.y, r.w, r.h); c.fillStyle = '#ffa63d'; c.font = `800 32px ${FONT}`; c.textAlign = 'center'; c.fillText(s, r.x + r.w / 2, r.y + 27); }
    A.done(); A.tex.userData = {keep:true}; A.glow.dispose(); return A;
  }
  function carGeo(lv, kind){
    const A = trainAtlas(), eks = lv === LIVERY.ekspres, b = KB(), li = KB(), L2 = CAR_L / 2, nose = kind === 'end', NL = 3.4, x1 = nose ? L2 - NL : L2, WHITE = '#f5f6f8', GLASS = '#171c23';
    /* the cross-section, from the skirt up over the roof: [z, y, colour of the panel above it] */
    const S = [[1.28, .42, '#33373d'], [1.4, .78, '#33373d'], [1.44, 1.05, lv.low], [1.46, 1.74, lv.acc], [1.46, 1.88, GLASS], [1.445, 2.84, WHITE], [1.41, 3.12, WHITE], [1.29, 3.4, WHITE], [1.05, 3.62, '#dfe3e7'], [.62, 3.78, '#cfd4d9'], [0, 3.84, null]];
    const q = (P0, P1, P2, P3, col, out) => { const a = [P1[0] - P0[0], P1[1] - P0[1], P1[2] - P0[2]], d = [P2[0] - P0[0], P2[1] - P0[1], P2[2] - P0[2]], n = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]]; if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) kQuad(b, P3, P2, P1, P0, col); else kQuad(b, P0, P1, P2, P3, col); };
    const open = kind === 'board' ? [DOORX[1] - .66, DOORX[1] + .66] : null;
    for (const s of [1, -1]) for (let i = 0; i < S.length - 1; i++){ const [z0, y0, col] = S[i], [z1, y1] = S[i + 1], side = y0 >= .78 && y1 <= 3.13;
      for (const [xa, xb] of open && side ? [[-L2, open[0]], [open[1], x1]] : [[-L2, x1]]) q([xa, y0, s * z0], [xb, y0, s * z0], [xb, y1, s * z1], [xa, y1, s * z1], col, [0, .3, s]); }
    kQuad(b, [-L2, .42, -1.28], [L2 - 1, .42, -1.28], [L2 - 1, .42, 1.28], [-L2, .42, 1.28], '#22252a');
    /* side windows and lettering */
    const win = (xa, xb) => { const k0 = (xa + L2) / CAR_L, k1 = (xb + L2) / CAR_L, r = A.win, u = r.u1 - r.u0, rr = Object.assign({}, r, {u0:r.u0 + u * k0, u1:r.u0 + u * k1}); for (const s of [1, -1]) kSign(li, 'z', s * 1.468, xa, xb, 1.98, 2.76, s, rr, '#ffffff'); };
    { const cuts = [-L2 + .5]; for (const dx of DOORX) if (!(nose && dx > 0 && dx + .9 > x1)) cuts.push(dx - .8, dx + .8); cuts.push(x1 - (nose ? .1 : .5)); for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > .4) win(cuts[i], cuts[i + 1]); }
    for (const s of [1, -1]) kSign(li, 'z', s * 1.468, -1.75, 1.75, 1.16, 1.66, s, eks ? A.nameE : A.name, '#ffffff');
    /* the doors: grey leaves with a tall window, a yellow edge, a light over them */
    for (const dx of DOORX) for (const s of [1, -1]){ const ds = dx > 0 && open, xa = dx - .65, xb = dx + .65;
      kBox(b, xa - .07, 1.0, s * 1.43, xa, 3.12, s * 1.5, '#2a2e34', ''); kBox(b, xb, 1.0, s * 1.43, xb + .07, 3.12, s * 1.5, '#2a2e34', ''); kBox(b, xa - .07, 3.06, s * 1.4, xb + .07, 3.14, s * 1.5, '#2a2e34', ''); kBox(b, xa, .98, s * 1.4, xb, 1.05, s * 1.56, '#c9ced3', ''); kBox(li, dx - .1, 3.16, s * 1.36, dx + .1, 3.22, s * 1.46, '#ffb03a', '');
      if (!ds){ kSign(b, 'z', s * 1.482, xa, xb, 1.05, 3.06, s, null, '#dfe3e8'); for (const k of [-1, 1]) kSign(b, 'z', s * 1.486, dx + (k < 0 ? -.55 : .1), dx + (k < 0 ? -.1 : .55), 1.75, 2.85, s, null, GLASS); kSign(b, 'z', s * 1.487, dx - .015, dx + .015, 1.05, 3.06, s, null, '#3a3f45'); } }
    /* inside the doorway that opens: lit walls, floor, a yellow pole, seat ends */
    if (open){ kRoom(li, 1.7, 1.06, -1.38, 6.7, 3.1, 1.38, '#d9dde0', '#8a8d95', '#f6f3ea', 'nz pz'); for (const s of [1, -1]) for (const [xa, xb] of [[1.7, open[0]], [open[1], 6.7]]) kSign(li, 'z', s * 1.38, xa, xb, 1.06, 3.1, -s, null, '#d9dde0'); kBox(li, 2, 3.05, -.12, 6.4, 3.09, .12, '#ffffff', ''); for (const x of [3.35, 5.05]) kBox(li, x - .03, 1.06, -.03, x + .03, 3.1, .03, '#f2c230', '');
      for (const x of [1.9, 5.7]) for (const s of [1, -1]){ kBox(li, x, 1.06, s * .55, x + .8, 1.55, s * 1.36, '#6b2fa0', ''); kBox(li, x + (x < 3 ? 0 : .66), 1.55, s * .55, x + (x < 3 ? .14 : .8), 2.3, s * 1.36, '#7b3fb0', ''); } }
    const endF = (x, dir) => { kPoly(b, (dir > 0 ? S.map(p => [x, p[1], p[0]]).concat(S.slice(0, -1).reverse().map(p => [x, p[1], -p[0]])) : S.map(p => [x, p[1], -p[0]]).concat(S.slice(0, -1).reverse().map(p => [x, p[1], p[0]]))).reverse(), '#3b4047'); kBox(b, x, .9, -.62, x + dir * GAP / 2, 3.1, .62, '#24272b', ''); };
    endF(-L2, -1); if (!nose) endF(L2, 1);
    /* the nose: the section narrows and leans back towards the top; white, a black windscreen that wraps round, the livery colour below it */
    if (nose){
      const T = 7, lean = y => y < 1.2 ? 1 - .05 * (1.2 - y) : 1 - .56 * Math.pow((y - 1.2) / 2.64, 1.35), P = (i, t, s) => { const [z, y] = S[i], y2 = y > 3.3 ? y - (y - 3.3) * .55 * t * t : y; return [x1 + NL * lean(y) * Math.sin(t * Math.PI / 2 * .999), y2, s * z * (1 - .4 * Math.pow(t, 2.6))]; };
      const colOf = (i, t) => { const c = S[i][2]; if (i === 4) return t < .22 ? WHITE : GLASS; if (i === 5 || i === 6) return t > .62 ? GLASS : WHITE; return c; };
      for (const s of [1, -1]) for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < T; k++) q(P(i, k / T, s), P(i, (k + 1) / T, s), P(i + 1, (k + 1) / T, s), P(i + 1, k / T, s), colOf(i, (k + .5) / T), [.4, .3, s]);
      const F = (i, u) => { const a = P(i, 1, 1); return [a[0] + .34 * (1 - u * u), a[1], a[2] * u]; }, N = 8;
      for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < N; k++){ const u0 = -1 + 2 * k / N, u1 = -1 + 2 * (k + 1) / N; q(F(i, u0), F(i, u1), F(i + 1, u1), F(i + 1, u0), i < 2 ? '#2a2e33' : i === 2 ? lv.front : i === 3 ? lv.acc : i <= 6 ? GLASS : WHITE, [1, .5, 0]); }
      /* headlights, the destination board, a wiper, a coupler */
      for (const s of [1, -1]){ kBox(li, L2 + .02, 1.32, s * .52, L2 + .24, 1.5, s * .8, '#fffbe8', ''); kBox(li, L2 - .02, 1.1, s * .56, L2 + .2, 1.2, s * .78, '#ffe9b0', ''); }
      { const y0 = 2.96, y1 = 3.2, xf = y => x1 + NL * lean(y) + .33; kQuad(li, [xf(y0) + .02, y0, .5], [xf(y0) + .02, y0, -.5], [xf(y1) + .02, y1, -.5], [xf(y1) + .02, y1, .5], '#ffffff', eks ? A.dstE : A.dst); kQuad(b, [xf(1.95) + .02, 1.95, .1], [xf(1.95) + .02, 1.95, .05], [xf(2.7) + .02, 2.7, -.42], [xf(2.7) + .02, 2.7, -.37], '#4a4f55'); }
      kBox(b, L2 - .1, .55, -.2, L2 + .5, .85, .2, '#1b1d21', '');
    }
    /* bogies with wheels, boxes under the floor, roof units, a pantograph on the middle cars */
    for (const bx of [-L2 + 2.6, L2 - (nose ? 3.6 : 2.6)]){ kBox(b, bx - 1.35, .2, -1.12, bx + 1.35, .5, 1.12, '#1d2024', ''); for (const w of [-.85, .85]) for (const s of [1, -1]){ const pts = []; for (let k = 0; k < 12; k++){ const a = k / 12 * 6.283 * -s; pts.push([bx + w + Math.cos(a) * .36, .36 + Math.sin(a) * .36, s * 1.14]); } kPoly(b, s > 0 ? pts.reverse() : pts.reverse(), '#5a6067'); } }
    for (const [x, w] of [[-1.6, 1.3], [.9, 1.6]]) kBox(b, x, .12, -1.2, x + w, .5, 1.2, '#2b2f35', '');
    for (const x of [-4.6, 0]) kBox(b, x, 3.76, -.72, x + 2.8, 4.02, .72, '#b9c0c7', '');
    if (!nose){ kBox(b, 4.5, 3.8, -.5, 6.5, 3.96, .5, '#555b61', ''); kBox(b, 5.4, 3.96, -.04, 5.6, 4.9, .04, '#444a50', ''); kBox(b, 4.6, 4.85, -.6, 6.4, 4.92, .6, '#444a50', ''); }
    const geo = kSmooth(kGeo(b)), lit = kGeo(li); geo.userData.keep = lit.userData.keep = true; return {geo, lit};
  }
  const trainMat = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.3, metalness:.1}); trainMat.userData.keep = true;
  let litMat = null;
  function geosOf(lv){ if (!trainGeos[lv]) trainGeos[lv] = {end:carGeo(LIVERY[lv], 'end'), mid:carGeo(LIVERY[lv], 'mid'), board:carGeo(LIVERY[lv], 'board')}; return trainGeos[lv]; }
  /* a train: four car meshes (each with what shines on it) and the two sliding door pairs of the second car's front doors (one each side) */
  function makeTrain(lv){
    if (!litMat){ litMat = new THREE.MeshBasicMaterial({vertexColors:true, map:trainAtlas().tex}); litMat.userData.keep = true; }
    const G = geosOf(lv), root = new THREE.Group(), cars = [G.end, G.board, G.mid, G.end].map(q => { const m = new THREE.Mesh(q.geo, trainMat); m.castShadow = !TOUCH; m.receiveShadow = true; m.add(new THREE.Mesh(q.lit, litMat)); root.add(m); return m; });
    const lb = KB(); kBox(lb, -.33, -1.0, -.025, .33, 1.0, .025, '#dfe3e8', ''); kBox(lb, -.23, -.3, -.03, .23, .8, .03, '#171c23', ''); const leafGeo = kGeo(lb), doors = {}; leafGeo.userData.keep = true;
    for (const s of [1, -1]){ const dg = new THREE.Group(), a = new THREE.Mesh(leafGeo, trainMat), c = new THREE.Mesh(leafGeo, trainMat);
      dg.position.set(DOORX[1], 2.055, s * (CAR_W / 2 + .06)); a.position.x = -.33; c.position.x = .33; dg.add(a, c);
      const btn = new THREE.Mesh(new THREE.CircleGeometry(.1, 16), new THREE.MeshBasicMaterial({color:'#39e07a'}));
      btn.position.set(.98, 0, s * .03); btn.rotation.y = s > 0 ? 0 : Math.PI; dg.add(btn); cars[1].add(dg); doors[s] = {g:dg, a, c, btn, open:0}; }
    root.visible = false; scene.add(root);
    return {lv, root, cars, doors, path:null, s:0, v:0};
  }
  function placeTrain(tr, path, sFront){
    tr.path = path; tr.s = sFront;
    tr.cars.forEach((m, k) => {
      const d = sFront - CAR_L / 2 - k * SPAN, p = path.at(Math.max(0, Math.min(path.L, d))), th = Math.atan2(-p.fz, p.fx);
      m.position.set(p.x, path.y, p.z); m.rotation.set(0, th + (k === 3 ? Math.PI : 0), 0);
      m.visible = !path.vis || (d > path.vis[0] - CAR_L * .3 && d < path.vis[1] + CAR_L * .3);   /* inside a tunnel: out of sight */
    });
    tr.root.visible = true;
  }
  /* the front's distance along the path that puts the second car's front door at distance d */
  const frontFor = d => d + CAR_L / 2 + SPAN - DOORX[1];
  function setDoor(tr, side, k){
    const d = tr.doors[side]; if (!d) return; d.open = k; d.a.position.x = -.33 - .62 * k; d.c.position.x = .33 + .62 * k;
  }
  /* which side of the train (local z sign) faces a point */
  function sideTo(tr, x, z){ const m = tr.cars[1], th = m.rotation.y, lz = (x - m.position.x) * Math.sin(th) + (z - m.position.z) * Math.cos(th); return lz >= 0 ? 1 : -1; }
  function doorWorld(tr, side, out){
    const m = tr.cars[1], th = m.rotation.y, lx = DOORX[1], lz = side * (CAR_W / 2 + (out || 0));
    return [m.position.x + lx * Math.cos(th) + lz * Math.sin(th), m.position.z - lx * Math.sin(th) + lz * Math.cos(th)];
  }

  /* ---------- trains passing the station while you are near it ---------- */
  const AMB = {tr:{}, cur:null, next:8, rumble:0};
  const ambTrain = lv => AMB.tr[lv] || (AMB.tr[lv] = makeTrain(lv));
  function ambUpdate(dt, px, pz){
    const near = Math.hypot(px - PLACE.x, pz - PLACE.z) < 520 && !CS.on && !XT.inside;
    const a = AMB.cur;
    if (!near){ if (a){ a.tr.root.visible = false; AMB.cur = null; } AMB.next = Math.min(AMB.next, 10); return; }
    if (!a){
      if ((AMB.next -= dt) > 0) return;
      const ek = Math.random() < .5, west = Math.random() < .5;
      const tr = ambTrain(ek ? 'ekspres' : 'transit'), path = (west ? PATH_W : PATH_E)[ek ? (west ? 3 : 0) : (west ? 2 : 1)];
      const stop = ek ? null : frontFor(path.sAt(...T(SX - 6, SZ)));
      AMB.cur = {tr, path, stop, s:ek ? 0 : stop - 260, v:ek ? 38 : 26, dwell:0, ph:'run', horn:false};
      placeTrain(tr, path, AMB.cur.s); return;
    }
    if (a.stop != null && a.ph === 'run' && a.s < a.stop){
      const left = a.stop - a.s; a.v = Math.max(.6, Math.min(26, Math.sqrt(2 * 1.3 * left))); a.s = Math.min(a.stop, a.s + a.v * dt);
      if (a.s >= a.stop - .01){ a.ph = 'dwell'; a.dwell = 14; }
    } else if (a.ph === 'dwell'){ if ((a.dwell -= dt) <= 0){ a.ph = 'go'; a.v = 0; } }
    else { if (a.ph === 'go') a.v = Math.min(30, a.v + 1.2 * dt); a.s += a.v * dt; }
    placeTrain(a.tr, a.path, a.s);
    /* a rumble and a two-tone horn as an Ekspres goes by */
    const p = a.path.at(Math.max(0, Math.min(a.path.L, a.s))), d = Math.hypot(px - p.x, pz - p.z);
    if (a.stop == null && !a.horn && d < 260 && a.s > 60){ a.horn = true; const v = Math.max(.02, .1 * (1 - d / 300)); tone('square', 494, 490, .5, v); tone('square', 392, 388, .7, v, .55); }
    if ((AMB.rumble -= dt) <= 0 && d < 90 && a.v > 5){ AMB.rumble = .5; noise(.6, Math.min(.18, .2 * (1 - d / 90) * a.v / 38), 380); }
    if (a.s - 4 * SPAN > a.path.L){ a.tr.root.visible = false; AMB.cur = null; AMB.next = 25 + Math.random() * 30; }
  }

  /* ================= the ride: an off-map carriage with the land streaming past its windows ================= */
  const RIDE = {x:-700, z:-2350, g:null, palms:null, poles:null, ps:[], tick:null, t:0,
    light:{d:[.34, .5, -.8], hi:.9, si:2.1, hs:'#fff6ea', hg:'#cfc6b8', sc:'#ffe2b4', glow:1, bg:'#cfe4ef', top:'#5d9ade'}};
  function rideBuild(nextName){
    if (RIDE.g) rideFree();
    const H = window.XHall, few = TOUCH || XQ.tier === 0, gr = RIDE.g = new THREE.Group(), X = RIDE.x, Z = RIDE.z, L2 = 8.6, W2 = 1.78, Hc = 2.75, A = kAtlas(1024, 256), b = KB(), li = KB(), WALL = '#e9ebec', FR = '#4a5058'; RIDE.t = 0;
    const box = (x0, y0, z0, x1, y1, z1, c, s) => kBox(b, X + x0, y0, Z + z0, X + x1, y1, Z + z1, c, s), lit = (x0, y0, z0, x1, y1, z1, c) => kBox(li, X + x0, y0, Z + z0, X + x1, y1, Z + z1, c, '');
    /* pictures: the next-station strip, the line map over the doors, two adverts */
    const c = A.c, led = A.R(24, 0, 500, 60), map = A.R(24, 70, 700, 70), ad = A.R(540, 0, 220, 60), ad2 = A.R(24, 150, 380, 100); c.textBaseline = 'middle';
    c.fillStyle = '#0c0d10'; c.fillRect(led.x, led.y, led.w, led.h); c.fillStyle = '#ff9a3d'; c.font = `800 30px ${FONT}`; c.fillText('下一站 Next: ' + nextName, led.x + 14, led.y + 32, 470);
    c.fillStyle = '#ffffff'; c.fillRect(map.x, map.y, map.w, map.h); c.strokeStyle = PURP2; c.lineWidth = 7; c.beginPath(); c.moveTo(map.x + 40, map.y + 24); c.lineTo(map.x + 660, map.y + 24); c.stroke(); ['KL Sentral', 'Bdr Tasik Selatan', 'Putrajaya', 'Salak Tinggi', 'KLIA T1', 'KLIA T2'].forEach((s, i) => { const x = map.x + 50 + i * 120; c.fillStyle = i === 3 ? '#ffcf24' : '#ffffff'; c.beginPath(); c.arc(x, map.y + 24, 9, 0, 7); c.fill(); c.strokeStyle = PURP; c.lineWidth = 4; c.stroke(); c.fillStyle = '#2a2d33'; c.textAlign = 'center'; c.font = `700 14px ${FONT}`; c.fillText(s, x, map.y + 52); }); c.textAlign = 'left';
    c.fillStyle = TEAL; c.fillRect(ad.x, ad.y, ad.w, ad.h); c.fillStyle = '#fff'; c.font = `900 30px ${FONT}`; c.fillText('KLIA transit', ad.x + 16, ad.y + 32); H.welcome && (() => { const cv = document.createElement('canvas'); cv.width = 760; cv.height = 330; H.welcome(cv.getContext('2d'), {x:0, y:0, w:760, h:330}); c.drawImage(cv, 0, 0, 760, 200, ad2.x, ad2.y, ad2.w, ad2.h); })(); A.done(); A.glow.dispose();
    /* shell: floor, walls with a long row of windows, curved shoulders, a ceiling with two light lines */
    for (const s of [1, -1]){ const z = Z + s * W2, dir = -s; for (const [y0, y1, col] of [[.02, .3, '#6d7078'], [.3, .98, WALL], [2.12, 2.4, WALL]]) kSign(b, 'z', z, X - L2, X + L2, y0, y1, dir, null, col);
      kQuad(b, ...(s > 0 ? [[X + L2, 2.4, z], [X - L2, 2.4, z], [X - L2, Hc, z - s * .45], [X + L2, Hc, z - s * .45]] : [[X - L2, 2.4, z], [X + L2, 2.4, z], [X + L2, Hc, z - s * .45], [X - L2, Hc, z - s * .45]]), '#f4f3ef');
      for (let x = -L2; x < L2 + .1; x += 2.866) box(x - .13, .98, s * W2 - .05, x + .13, 2.12, s * W2 + .1, WALL, ''); box(-L2, .94, s * W2 - s * .16, L2, 1.0, s * W2 + s * .1, FR, ''); box(-L2, 2.08, s * W2 - .05, L2, 2.14, s * W2 + .08, FR, '');
      lit(-L2 + .2, Hc - .05, s * .62 - .09, L2 - .2, Hc - .01, s * .62 + .09, '#fffaf0'); box(-L2, 2.32, s * (W2 - .55) - .02, L2, 2.36, s * (W2 - .55) + .02, '#c9ced3', ''); for (let x = -L2 + 1.4; x < L2; x += 2.866) box(x - .02, 2.36, s * (W2 - .55) - .02, x + .02, Hc, s * (W2 - .55) + .02, '#c9ced3', '');
      kSign(li, 'z', z - s * .02, X - 1.4, X + 1.4, 2.16, 2.38, dir, map, '#ffffff'); kSign(li, 'z', z - s * .02, X - 5.4, X - 4.4, 2.15, 2.39, dir, ad, '#ffffff'); }
    kQuad(b, [X - L2, .02, Z + W2], [X + L2, .02, Z + W2], [X + L2, .02, Z - W2], [X - L2, .02, Z - W2], '#8b8e96'); kQuad(b, [X - L2, Hc, Z - 1.33], [X + L2, Hc, Z - 1.33], [X + L2, Hc, Z + 1.33], [X - L2, Hc, Z + 1.33], '#f4f3ef'); kFlat(b, X - L2, Z - .34, X + L2, Z + .34, .026, '#6d7078');
    for (const s of [1, -1]){ kSign(b, 'x', X + s * L2, Z - W2, Z + W2, 0, Hc, -s, null, '#dfe2e4'); box(s * L2 - s * .06, .02, -.55, s * L2, 2.1, .55, '#9aa1a8', ''); box(s * L2 - s * .09, .9, -.38, s * L2 - s * .05, 1.9, .38, '#3b4149', ''); kSign(li, 'x', X + s * (L2 - .08), Z - 1.15, Z + 1.15, 2.2, 2.48, -s, led, '#ffffff'); }
    /* seats in facing pairs, headrests, yellow grips */
    const seats = []; for (let k = -3; k <= 3; k++) for (const s of [1, -1]) for (const f of [1, -1]){ const x = k * 2.866 + (f > 0 ? -1.05 : 1.05) + 1.433, z0 = s * .5, z1 = s * (W2 - .06); if (Math.abs(x) > L2 - .7) continue;
      box(x - .42, .5, z0, x + .42, .68, z1, '#6b2fa0', ''); box(x - f * .5 - .09, .5, z0, x - f * .5 + .09, 1.62, z1, '#7b3fb0', ''); box(x - f * .5 - .1, 1.36, z0 + s * .04, x - f * .5 + .1, 1.58, z1, '#e8e4f0', ''); box(x - .3, .02, z0 + s * .3, x + .3, .5, z1 - s * .3, '#9aa1a8', ''); box(x - f * .5 - .11, 1.3, z0 - s * .03, x - f * .5 + .11, 1.36, z0 + s * .04, '#f2c230', ''); seats.push([x, s * 1.12, f]); }
    for (const x of [-5.7, 5.7]) for (const s of [1, -1]) box(x - .025, .02, s * .42 - .025, x + .025, Hc, s * .42 + .025, '#f2c230', '');
    const LF = H.lightOf({lamps:[-6, -3, 0, 3, 6].flatMap(x => [[x, Hc - .02, -.6, .055, 1.4, .8], [x, Hc - .02, .6, .055, 1.4, .8]]), base:[.62, .62, .63], cut:30, more(x, y, z, nx, ny, nz, o){ const w = .26 * Math.max(0, nz) + .12; o[0] += w; o[1] += w; o[2] += w * 1.1; const a = .74 + .26 * Math.min(1, y / 1.1); for (let i = 0; i < 3; i++) o[i] *= ny > .5 && y < .1 ? .85 : a; if (ny < -.5) for (let i = 0; i < 3; i++) o[i] += .3; }});
    const q = H.cook(b, LF, .9, X, Z), solid = new THREE.Mesh(q.solid, new THREE.MeshStandardMaterial({vertexColors:true, roughness:.55})); solid.castShadow = solid.receiveShadow = true; gr.add(solid, new THREE.Mesh(kGeo(li), new THREE.MeshBasicMaterial({vertexColors:true, map:A.tex})));
    { const gl = KB(); for (const s of [1, -1]) kSign(gl, 'z', Z + s * (W2 + .02), X - L2, X + L2, .98, 2.12, -s, null, '#ffffff'); const m = new THREE.Mesh(kGeo(gl), new THREE.MeshBasicMaterial({color:'#dff0fa', transparent:true, opacity:.07, depthWrite:false, side:THREE.DoubleSide})); m.renderOrder = 2; gr.add(m); }
    /* passengers; you sit by the north window at seat `me` */
    const me = seats.findIndex(s => s[1] < 0 && s[2] > 0 && Math.abs(s[0]) < 1.6); RIDE.me = seats[me < 0 ? 0 : me]; const r2 = mkRng(31), list = [];
    seats.forEach((s, i) => { if (i === me) return; const opp = s[1] < 0 && Math.abs(s[0] - RIDE.me[0]) < 2.2; if (!opp && s[0] < 3.2 && r2() < (few ? .3 : .55)) list.push({i:(i * 5 + 1) % 6, how:'sit', x:s[0], y:-.06, z:s[1], h:s[2] * Math.PI / 2}); }); const P = H.people(gr, list, {gx:X, gz:Z}); P.update(0, 0);
    /* outside: a second track and its gravel, grass, a hedge of shrubs close by, rows of oil palms, a long line of hills */
    const strip = (z0, z1, y, t, rep) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(600, z1 - z0), new THREE.MeshStandardMaterial({map:t, roughness:.95})); m.rotation.x = -Math.PI / 2; m.position.set(X, y, Z + (z0 + z1) / 2); m.receiveShadow = true; gr.add(m); return {t, rep}; }, tx = [];
    const noiseT = (base, dots, rep, size) => H.tex(256, 256, (x, w) => { const r = mkRng(size); x.fillStyle = base; x.fillRect(0, 0, w, w); for (let i = 0; i < 1600; i++){ x.fillStyle = dots[(r() * dots.length) | 0]; x.fillRect(r() * w, r() * w, 2 + r() * 5, 1 + r() * 2); } }, rep);
    for (const s of [1, -1]){ tx.push(strip(s * 60 - 53, s * 60 + 53, -1.3, noiseT('#5d8a42', ['#4f7a39', '#6c9c4c', '#7dac55', '#8a7a4a'], [40, 7], 5), 40)); }
    tx.push(strip(-7.2, 7.2, -1.24, noiseT('#8b847a', ['#746e65', '#a39c91', '#5f5a53'], [60, 1.5], 6), 60));
    { const o = KB(); for (const s of [1, -1]) for (const w of [-.72, .72]) kBox(o, X - 300, -1.2, Z + s * 4.6 + w - .04, X + 300, -1.02, Z + s * 4.6 + w + .04, '#b9bfc6'); gr.add(new THREE.Mesh(kGeo(o), new THREE.MeshStandardMaterial({vertexColors:true, roughness:.35, metalness:.4}))); }
    const palmGeo = typeof oilPalmGeo !== 'undefined' ? oilPalmGeo : new THREE.ConeGeometry(2, 6, 6); palmGeo.userData.keep = true;
    const n = few ? 80 : 170, pm = new THREE.InstancedMesh(palmGeo, new THREE.MeshStandardMaterial({vertexColors:typeof oilPalmGeo !== 'undefined', side:THREE.DoubleSide, roughness:.85}), n); pm.frustumCulled = false;
    const bushG = []; H.plant(bushG, 0, 0, 1.5, {n:few ? 7 : 12, rr:mkRng(2), bare:true, y:0, col:'#4d8a38'}); const nb = few ? 40 : 90, bu = new THREE.InstancedMesh(bushG[0], new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.85}), nb); bu.frustumCulled = false;
    const pg = KB(); kBox(pg, -.14, 0, -.14, .14, 8, .14, '#9aa1a8'); kBox(pg, -.08, 7.1, 0, .08, 7.3, 3.4, '#9aa1a8', ''); const poleGeo = kGeo(pg), po = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({vertexColors:true, roughness:.6}), 14); po.frustumCulled = false; po.castShadow = true;
    const rr = mkRng(99), row = () => 15 + ((rr() * 7) | 0) * 9 + rr() * 2; RIDE.ps = []; for (let i = 0; i < n; i++) RIDE.ps.push({x:X - 300 + (i + rr() * .6) / n * 600, z:Z + (rr() < .72 ? -1 : 1) * row(), s:1 + rr() * .5, r:rr() * 6.28}); RIDE.bs = []; for (let i = 0; i < nb; i++) RIDE.bs.push({x:X - 300 + (i + rr()) / nb * 600, z:Z + (rr() < .75 ? -1 : 1) * (8 + rr() * 4), s:.28 + rr() * .4, r:rr() * 6.28});
    gr.add(pm, bu, po); RIDE.palms = pm; RIDE.bush = bu; RIDE.poles = po; scene.add(gr);
    RIDE.tick = (dt, v) => { for (const s of tx) s.t.offset.x = (s.t.offset.x + v * dt / 600 * s.rep) % 1; P.update(dt, RIDE.t); };
  }
  const _rm = new THREE.Matrix4(), _rq = new THREE.Quaternion(), _rp = new THREE.Vector3(), _rs = new THREE.Vector3();
  function rideStep(dt, v){
    if (!RIDE.g) return; RIDE.t += dt;
    const X = RIDE.x, run = (l, im) => { l.forEach((o, i) => { o.x -= v * dt; if (o.x < X - 300) o.x += 600; _rm.compose(_rp.set(o.x, -1.3, o.z), _rq.setFromAxisAngle(UP, o.r), _rs.setScalar(o.s)); im.setMatrixAt(i, _rm); }); im.instanceMatrix.needsUpdate = true; };
    run(RIDE.ps, RIDE.palms); run(RIDE.bs, RIDE.bush);
    RIDE.poleX = ((RIDE.poleX || 0) - v * dt) % 45;
    for (let i = 0; i < 14; i++){ _rm.compose(_rp.set(X - 300 + i * 45 + RIDE.poleX + 45, -1.3, RIDE.z - 7.4), _rq.identity(), _rs.setScalar(1)); RIDE.poles.setMatrixAt(i, _rm); }
    RIDE.poles.instanceMatrix.needsUpdate = true; RIDE.tick(dt, v);
  }
  function rideFree(){ if (RIDE.g){ kDispose(RIDE.g); RIDE.g = null; } }

  /* ================= stations (where the cutscene walks and where the trains stop) ================= */
  /* A station: out [x, y, z, h] where you stand outside; go: through the fare gate; plat: on to the platform, ending at the waiting spot; off: from the train door
     across the platform; exit: the last steps out, ending at `out`; dep / arr: {path, at}; waitH: which way you face on the platform; cams: one shot per part, each from
     [camera, look at] to [camera, look at]; pass: a path an Ekspres can thunder along; gateFx(k), doorFx(k): animate the fare gate and the front doors (k 0..1).
     Nothing here follows 奶娃 from behind: every shot stands in the open, so no wall or roof can get in front of it. */
  /* written in the station's own frame, turned into world coordinates below */
  const FL = SY + .6, HOME_D = {
    id:'home', name:'Salak Tinggi', zh:'沙叻丁宜', out:[SX - 7, SY, 1011.6, Math.PI],
    go:[[SX + 1.15, FL, 1025.4], [SX + 1.15, FL, 1029.3], [SX + 1.15, FL, 1032.6], [SX + 3.4, FL, 1036.2]],
    plat:[[SX + 4.6, PY, SZ + 7.9], [SX + 1.5, PY, SZ + 6.5], [SX - 6, PY, SZ + 5.4]],
    off:[[SX - 6, PY, SZ - 4.8], [SX - 2.4, PY, SZ - 7]], exit:[[SX, FL, 1024.4], [SX, FL, 1019.6], [SX, SY, 1016.6], [SX - 7, SY, 1011.6]],
    dep:{path:PATH_W[2], at:T(SX - 6, SZ)}, arr:{path:PATH_E[1], at:T(SX - 6, SZ)}, waitH:Math.PI,
    cams:{gate:[[SX - 3.6, FL + 1.3, 1038.4], [SX + 1.6, FL + 1.7, 1026], [SX - 2.6, FL + 1.7, 1038.9], [SX + 2.6, FL + 1.5, 1031]],
      plat:[[SX - 10.2, PY + 2.9, SZ + 4.9], [SX + 3, PY + 1.2, SZ + 7.2], [SX - 11.4, PY + 2.2, SZ + 5.1], [SX - 4, PY + 1.35, SZ + 5.7]],
      arrive:[[SX - 12, PY + .95, SZ + 5.9], [SX + 6, PY + 1.9, SZ + 2.8], [SX - 12.6, PY + 1.4, SZ + 6.1], [SX - 2, PY + 1.5, SZ + 3.3]],
      door:[[SX - 11.4, PY + 1.6, SZ + 6.5], [SX - 5.8, PY + 1.35, SZ + 3.9], [SX - 10.8, PY + 1.6, SZ + 6.4], [SX - 5.8, PY + 1.35, SZ + 3.3]],
      off:[[SX - 11.8, PY + 1.4, SZ - 5.5], [SX - 5.4, PY + 1.3, SZ - 4.2], [SX - 11, PY + 1.5, SZ - 5.7], [SX - 3.6, PY + 1.3, SZ - 5.6]],
      exit:[[SX + 2.6, SY + 1.5, 1010.4], [SX - .1, SY + 2.5, 1019.5], [SX - 3.4, SY + 1.7, 1005.4], [SX - 5.8, SY + 1.9, 1013]]},
    pass:PATH_W[3], doorFx(k){ g(() => window.XStation && XStation.doors(k)); },
    gateFx(k){ const G = ST.gate; if (!G) return; G.L.position.x = -.55 - .5 * k; G.R.position.x = .55 + .5 * k; G.L.rotation.y = -k * 1.2; G.R.rotation.y = k * 1.2; }
  };
  const HOME = Object.assign({}, HOME_D, {out:[...PW(HOME_D.out[0], HOME_D.out[1], HOME_D.out[2]), TH(HOME_D.out[3])], waitH:TH(HOME_D.waitH),
    cams:Object.fromEntries(Object.entries(HOME_D.cams).map(([k, v]) => [k, v.map(p => PW(...p))]))}); for (const k of ['go', 'plat', 'off', 'exit']) HOME[k] = HOME_D[k].map(p => PW(...p));

  /* ================= XTrain: destinations, the cutscene director, being away ================= */
  const XT = {dests:[], inside:null, keep:null};
  const CS = {on:false, ph:'', t:0, dest:null, out:true, A:null, B:null, path:null, seg:0, tr:null, pass:null, pressed:false, swapped:false, skip:false, fare:0, fade:0, doorSide:1, camP:new THREE.Vector3(), camT:new THREE.Vector3()};
  function register(d){
    if (!d || !d.id || XT.dests.some(x => x.id === d.id)) return;
    XT.dests.push(Object.assign({fare:6, mins:7, soon:false}, d));
    if (panel.on) panelShow();
  }
  const destOf = id => XT.dests.find(d => d.id === id);
  const busyWhy = () => driving ? '先下车，走进站厅' : g(() => mission.on, false) ? '先把手上的外卖送完' : gx.busy() ? '先把手上的挑战做完' : '';

  /* ---------- HUD: fade, info bar, skip and door buttons; the destination panel ---------- */
  { const st = document.createElement('style'); st.textContent = `
#trFade{position:fixed;inset:0;z-index:20;background:#05070b;opacity:0;pointer-events:none;display:grid;place-items:center;transition:opacity .35s}
#trFade.on{pointer-events:auto}
#trFade .cap{color:#fff;text-align:center;font-family:var(--display);opacity:.95}
#trFade .cap b{display:block;font-size:clamp(22px,5vw,34px);letter-spacing:.04em}
#trFade .cap small{display:block;margin-top:8px;font-size:14px;color:#c9b6ec;font-family:inherit}
#trBar{position:fixed;z-index:21;left:calc(var(--safe-l, 0px) + 12px);top:calc(var(--safe-t, 0px) + 12px);display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:999px;box-sizing:border-box;
  background:rgba(20,16,30,.82);color:#fff;font-size:14px;box-shadow:0 4px 16px rgba(0,0,0,.3);max-width:calc(100% - 118px - var(--safe-l, 0px) - var(--safe-r, 0px));white-space:nowrap;overflow:hidden}
#trBar span{overflow:hidden;text-overflow:ellipsis;flex:0 1 auto;min-width:0}
#trBar i{font-style:normal;font-weight:900;background:${PURP2};border-radius:6px;padding:2px 7px;font-size:12px;letter-spacing:.05em}
#trBar b{font-variant-numeric:tabular-nums;color:#ffd23a;overflow:hidden;text-overflow:ellipsis}
#trSkip{position:fixed;z-index:21;right:calc(var(--safe-r, 0px) + 12px);top:calc(var(--safe-t, 0px) + 10px);min-height:44px;padding:8px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.35);
  background:rgba(20,16,30,.78);color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;touch-action:manipulation}
#trDoor{position:fixed;z-index:21;left:50%;bottom:calc(var(--safe-b, 0px) + 34px);transform:translateX(-50%);min-height:64px;min-width:min(320px,calc(100% - 40px));padding:12px 22px;border-radius:999px;
  border:3px solid #39e07a;background:#13361f;color:#fff;font:inherit;font-size:19px;font-weight:900;cursor:pointer;touch-action:manipulation;box-shadow:0 0 0 0 rgba(57,224,122,.6);animation:trPulse 1.2s infinite}
#trDoor kbd{font-size:12px;margin-left:8px;opacity:.75}
@keyframes trPulse{70%{box-shadow:0 0 0 16px rgba(57,224,122,0)}100%{box-shadow:0 0 0 0 rgba(57,224,122,0)}}
@media (prefers-reduced-motion: reduce){ #trDoor{animation:none} #trFade{transition:none} }
@media (pointer: coarse){ #trDoor kbd,#trPanel kbd{display:none} }
body.tr-on #acts,body.tr-on #joy,body.tr-on #prompt,body.tr-on #compass,body.tr-on #help{display:none!important}
body.tr-on .topbar{visibility:hidden}
#trPanel{position:fixed;z-index:22;left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;box-sizing:border-box;
  padding:14px 16px 16px;background:var(--panel-solid);border-top:4px solid ${PURP2}}
#trPanel h2{font-family:var(--display);font-size:18px;margin:0 36px 4px 0}
#trPanel .note{font-size:12.5px;color:var(--muted);line-height:1.6;margin:0 0 4px}
#trPanel .dest{display:block;width:100%;box-sizing:border-box;text-align:left;padding:11px 12px;margin-top:8px;border-radius:var(--r-md);border:1px solid var(--line);background:var(--card-bg);color:var(--ink);
  cursor:pointer;font:inherit;touch-action:manipulation;min-height:56px}
#trPanel .dest:hover:not([disabled]),#trPanel .dest:active:not([disabled]){border-color:${PURP2}}
#trPanel .dest[disabled]{opacity:.5;cursor:default}
#trPanel .dest b{font-family:var(--display);font-size:16px}
#trPanel .dest kbd{float:right}
#trPanel .dest span{display:block;font-size:12.5px;color:var(--muted);margin-top:2px;line-height:1.5}
#trPanel .dest em{font-style:normal;color:${PURP2};font-weight:700}
`; document.head.appendChild(st); }
  const fadeEl = document.createElement('div'); fadeEl.id = 'trFade'; fadeEl.innerHTML = '<div class="cap"><b></b><small></small></div>';
  const barEl = document.createElement('div'); barEl.id = 'trBar'; barEl.hidden = true; barEl.innerHTML = '<i>ERL</i><span></span><b></b>';
  const skipEl = document.createElement('button'); skipEl.id = 'trSkip'; skipEl.type = 'button'; skipEl.hidden = true; skipEl.textContent = '跳过 ›';
  const doorEl = document.createElement('button'); doorEl.id = 'trDoor'; doorEl.type = 'button'; doorEl.hidden = true; doorEl.innerHTML = '按门边的绿色按钮开门<kbd>F</kbd>';
  const panelEl = document.createElement('div'); panelEl.className = 'panel'; panelEl.id = 'trPanel'; panelEl.hidden = true; panelEl.setAttribute('role', 'dialog'); panelEl.setAttribute('aria-labelledby', 'trPT');
  panelEl.innerHTML = '<h2 id="trPT"></h2><button type="button" class="x" id="trPX" aria-label="关闭">×</button><div id="trPB"></div>';
  document.body.append(fadeEl, barEl, skipEl, doorEl, panelEl);
  const fadeTo = (k, title, sub) => { fadeEl.style.opacity = String(k); fadeEl.classList.toggle('on', k > .5); if (title != null){ fadeEl.querySelector('b').textContent = title; fadeEl.querySelector('small').textContent = sub || ''; } };
  const bar = (a, b) => { barEl.hidden = !a && !b; const s = barEl.querySelector('span'), bb = barEl.querySelector('b'); if (s.textContent !== a) s.textContent = a || ''; if (bb.textContent !== (b || '')) bb.textContent = b || ''; };
  skipEl.addEventListener('click', () => skip());
  doorEl.addEventListener('pointerdown', e => { e.preventDefault(); pressDoor(); });

  /* the destination panel: from the home station it lists every destination; at a destination it offers the ride home */
  const panel = {on:false, list:[]};
  function panelShow(){
    const away = XT.inside, P = $('#trPB');
    $('#trPT').textContent = away ? `ERL · ${away.station.name}` : 'ERL · Salak Tinggi 站';
    const rows = away ? [{id:'home', name:'回 Salak Tinggi 沙叻丁宜', en:'回学校附近', mins:away.mins, fare:away.fare, home:true}] : XT.dests;
    panel.list = rows;
    P.innerHTML = `<p class="note">钱包 <b>${fmtRM(money)}</b> · 刷卡进站扣车费 · 坐车过场随时能跳过</p>` + rows.map((d, i) => {
      const poor = !d.soon && money < d.fare, dis = d.soon || poor;
      return `<button type="button" class="dest" data-i="${i}" ${dis ? 'disabled' : ''}><b>${d.name}</b>${dis ? '' : `<kbd>${i + 1}</kbd>`}<span>${d.soon ? '即将开通 · ' + (d.en || '') : `${d.en ? d.en + ' · ' : ''}约 ${d.mins} 分钟 · 车费 <em>RM ${d.fare.toFixed(2)}</em>${poor ? ' · 钱不够' : ''}`}</span></button>`;
    }).join('');
    P.querySelectorAll('.dest').forEach(el => el.addEventListener('click', () => panelPick(+el.dataset.i)));
  }
  function panelOpen(){
    if (panel.on) return;
    panel.on = true; panelShow(); panelEl.hidden = false; document.body.classList.add('op-open');
    gx.paused = true; for (const k in keys) keys[k] = false; engineUpdate(0, 0, false);
  }
  function panelClose(){ if (!panel.on) return; panel.on = false; panelEl.hidden = true; document.body.classList.remove('op-open'); gx.paused = false; canvas.focus({preventScroll:true}); }
  function panelPick(i){
    const d = panel.list[i]; if (!d || d.soon || money < d.fare) return;
    panelClose();
    if (d.home) start(XT.inside, false); else start(d, true);
  }
  $('#trPX').addEventListener('click', () => panelClose());

  /* ---------- far away from the campus (riding, at a destination) the camera stops at 1.4 km, so the whole campus 3 km behind
     the fog is not drawn any more (it was ~400 extra draw calls looking back from KLIA); the sky dome shrinks to fit inside ---------- */
  const FAR = {on:false, far:0, sky:1};
  function farClip(on){
    if (on === FAR.on) return; FAR.on = on;
    if (on){ FAR.far = camera.far; camera.far = 1400; if (typeof sky !== 'undefined'){ FAR.sky = sky.scale.x; sky.scale.setScalar(.25); } }
    else { camera.far = FAR.far || 6000; if (typeof sky !== 'undefined') sky.scale.setScalar(FAR.sky || 1); }
    camera.updateProjectionMatrix();
  }

  /* ---------- indoor light: the carriage and the destinations (KLIA is a hall under a roof) keep one fixed, even light whatever the time
     and weather on the campus, as the B1 arcade does (js/91-arcade.js): no dusk glare, no night bloom on white walls, no rain indoors.
     Leaving puts back the sky of the time button that is pressed, and the rain as it was ---------- */
  const ERL_LIGHT = (() => {
    const p = Object.assign({}, P3.day); for (const f of P3_COL) p[f] = P3.day[f].clone();
    p.d = new THREE.Vector3(.25, .95, .3).normalize(); p.bg.set('#bcd6e8'); p.top.set('#5d9ade'); p.hs.set('#e9e6df'); p.hg.set('#7d776c'); p.sc.set('#fff1dc');
    return Object.assign(p, {hi:.6, si:.4, glow:.6, win:0, lamp:0, stars:0, moon:0, cloud:.6});
  })();
  /* a destination can bring its own light: {d: towards the sun, si, hi, colours …}; without shadows (smooth graphics) the sun would shine through the roof, so it is turned down */
  function lightFor(o){
    if (!o) return ERL_LIGHT;
    const p = Object.assign({}, ERL_LIGHT); for (const f of P3_COL) p[f] = ERL_LIGHT[f].clone(); p.d = new THREE.Vector3(...o.d).normalize();
    for (const k in o) if (k !== 'd'){ if (P3_COL.includes(k)) p[k].set(o[k]); else p[k] = o[k]; } if (!(XQ.cfg.shadow > 0)) p.si = Math.min(p.si, .12); return p;
  }
  const LIT = {on:false, rain:0, p:null};
  function indoorLight(on, o){
    if (!on && !LIT.on) return;
    if (on){ if (!LIT.on){ LIT.rain = wx.target; wx.target = 0; wx.rain = 0; } LIT.p = tgt = lightFor(o); }
    else { const b = document.querySelector('[data-t][aria-pressed="true"]'); tgt = (b && P3[b.dataset.t]) || P3.day; wx.target = LIT.rain; }
    LIT.on = on; applyTime(1);
  }
  /* every frame while indoors: a time button or a shower started meanwhile only takes effect on the way out */
  function indoorHold(){
    if (!LIT.on) return;
    if (tgt !== LIT.p){ tgt = LIT.p; applyTime(1); }
    if (wx.target > 0){ LIT.rain = wx.target; wx.target = 0; } wx.rain = 0;
  }

  /* ---------- the cutscene: about 15 s from the fare gate to the next station, every part one shot ---------- */
  const PH = {gate:2.4, plat:2.6, arrive:2.6, open:.45, board:.85, ride:3.3, black:.8, off:1.3};
  function puppet(x, y, z, h, v, dt){
    nw.x = x; nw.y = y; nw.z = z; if (h != null) nw.h = h; nw.air = false; nw.state = 'idle';
    nw.spd = v || 0; if (v) nw.walkT += dt * v * 3;
    NW.root.position.set(x, y, z); NW.root.rotation.y = nw.h;
  }
  const _v = new THREE.Vector3(), ez = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
  /* a shot [camera, look at, camera, look at] at u 0..1 */
  function shot(c, u){ const k = ez(u), a = c[0], t = c[1], b = c[2] || a, w = c[3] || t; CS.camP.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); CS.camT.set(t[0] + (w[0] - t[0]) * k, t[1] + (w[1] - t[1]) * k, t[2] + (w[2] - t[2]) * k); }
  const lenOf = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); return l; };
  /* walk along a path at speed v; true once at the end */
  function walk(path, dt, v){
    let left = v * dt, x = nw.x, y = nw.y, z = nw.z, h = null;
    while (left > 0 && CS.seg < path.length - 1){
      const b = path[CS.seg + 1], d = Math.hypot(b[0] - x, b[2] - z);
      if (d < 1e-3){ x = b[0]; y = b[1]; z = b[2]; CS.seg++; continue; }
      const step = Math.min(left, d), t = step / d; h = Math.atan2(b[0] - x, b[2] - z);
      x += (b[0] - x) * t; y += (b[1] - y) * t; z += (b[2] - z) * t;
      left -= step; if (step >= d - 1e-6) CS.seg++;
    }
    if (h != null) nw.h += Math.atan2(Math.sin(h - nw.h), Math.cos(h - nw.h)) * Math.min(1, dt * 8);
    puppet(x, y, z, null, h != null ? v : 0, dt);
    return CS.seg >= path.length - 1;
  }
  const turn = (h, dt) => { nw.h += Math.atan2(Math.sin(h - nw.h), Math.cos(h - nw.h)) * Math.min(1, dt * 6); puppet(nw.x, nw.y, nw.z, null, 0, dt); };
  /* stand at the start of a path, facing along it */
  function at(p){ CS.seg = 0; puppet(p[0][0], p[0][1], p[0][2], Math.atan2(p[1][0] - p[0][0], p[1][2] - p[0][2]), 0, 0); }
  function phase(ph, txt){ CS.ph = ph; CS.t = 0; if (txt != null) bar(CS.title, txt); }
  function stationTrain(S, which, lv){
    const D = S[which], tr = CS.tr || (CS.tr = makeTrain(lv || 'transit'));
    const path = D.path, stop = frontFor(Array.isArray(D.at) ? path.sAt(D.at[0], D.at[1]) : path.sAtX(D.at));
    return {tr, path, stop};
  }
  /* the station hall keeps its own warm light under whatever sky is outside (night, rain) */
  /* on a platform 奶娃 (who takes no shadows) stands in the shade: more sky, less sun */
  const platLight = A => { if (A === HOME){ const c = cur; hallLight(true, c.hi * 1.45, c.si * .55, '#' + c.hs.getHexString(), '#' + c.hg.getHexString()); } else if (A.light) indoorLight(true, A.light); };
  const hallLight = (on, hi, si, hs, hg) => { if (on){ const c = cur; indoorLight(true, {d:[c.d.x, c.d.y, c.d.z], hi:hi || .92, si:si == null ? Math.min(1.6, c.si) : si, hs:hs || '#fff4e6', hg:hg || '#d2c8ba', sc:'#' + c.sc.getHexString(), bg:'#' + c.bg.getHexString(), top:'#' + c.top.getHexString(), stars:c.stars, moon:c.moon, cloud:c.cloud, lamp:c.lamp, win:c.win, fn:c.fn, ff:c.ff, glow:c.glow}); } else indoorLight(false); };
  function hud(on){
    document.body.classList.toggle('tr-on', on); skipEl.hidden = !on; if (!on){ bar(); doorEl.hidden = true; }
  }
  /* go: dest = where to (out: from home to dest; back: from dest to home) */
  function start(dest, out){
    if (CS.on || !dest) return;
    if (mode !== 'naiwa') setMode('naiwa');
    const fare = out ? dest.fare : (XT.inside ? XT.inside.fare : dest.fare);
    if (money < fare){ toast('车费不够', `坐到 ${out ? dest.name : 'Salak Tinggi'} 要 RM ${fare.toFixed(2)}`, 2200); return; }
    Object.assign(CS, {on:true, dest, out, A:out ? HOME : dest.station, B:out ? null : HOME, seg:0, pressed:false, swapped:false, skip:false, fare, charged:false, pass:null, passS:null, honk:false, title:out ? `${HOME.name} → ${dest.name}` : `${dest.station.name} → Salak Tinggi`});
    if (AMB.cur){ AMB.cur.tr.root.visible = false; AMB.cur = null; AMB.next = 20; }
    if (!XT.keep) XT.keep = {dist:camDist, pitch:camPitch};
    gx.paused = true; for (const k in keys) keys[k] = false; engineUpdate(0, 0, false);
    window.XINDOOR = 'erl'; window.XINDOOR_AT = {x:DOOR.x, z:DOOR.z, h:Math.PI, name:'Salak Tinggi 站'};
    homeMark.visible = false; homeLbl.dead = true;
    if (out){ g(() => XStation.ready()); hallLight(true); }
    hud(true); NW.root.visible = true; at(CS.A.go); phase('gate', '刷卡进站');
    shot(CS.A.cams.gate, 0); camera.fov = 50; camera.updateProjectionMatrix(); fadeTo(1, '', ''); setTimeout(() => { if (CS.on && CS.ph === 'gate') fadeTo(0); }, 60);
  }
  function charge(){
    if (CS.charged) return; CS.charged = true;
    money = Math.max(0, Math.round((money - CS.fare) * 100) / 100); moneyChanged();
    moneyEl.classList.remove('gx-bump'); void moneyEl.offsetWidth; moneyEl.classList.add('gx-bump');
    tone('sine', 1568, 1568, .09, .12); tone('sine', 2093, 2093, .12, .1, .1);
    toast(`嘀——刷卡进站 −RM ${CS.fare.toFixed(2)}`, `钱包还剩 ${fmtRM(money)}`, 1700);
  }
  const chime = () => { [880, 698, 587].forEach((f, i) => tone('triangle', f, f, .38, .12, i * .42)); };
  function pressDoor(){
    if (!CS.on || CS.ph !== 'door' || CS.pressed) return;
    CS.pressed = true; doorEl.hidden = true; tone('square', 1200, 1200, .06, .08); tone('triangle', 660, 990, .25, .1, .08); noise(.5, .05, 900);
    phase('open', '上车');
  }
  function skip(){
    if (!CS.on) return;
    if (CS.ph === 'off' || CS.ph === 'exit'){ finish(); return; }
    if (CS.ph === 'black'){ CS.skip = true; return; }
    charge(); CS.skip = true; phase('black'); doorEl.hidden = true;
  }
  /* swap the world during the black: build or release the destination, and stand the arriving train at the far platform */
  function swap(){
    CS.swapped = true; rideFree(); camera.fov = 50; camera.updateProjectionMatrix();
    if (CS.pass){ CS.pass.root.visible = false; }
    if (CS.out){
      const d = CS.dest;
      if (!d.built){ d.station = d.build(KIT) || d.station; d.built = true; }
      XT.inside = d; CS.B = d.station; farClip(true); indoorLight(true, d.light);
      g(() => d.onArrive && d.onArrive());
    } else {
      const d = XT.inside; XT.inside = null;
      if (d){ g(() => d.onLeave && d.onLeave()); if (d.release) g(() => d.release()); d.built = false; d.station = null; }
      CS.B = HOME; farClip(false); indoorLight(false); g(() => XStation.ready());
    }
    const B = CS.B, T = stationTrain(B, 'arr');
    platLight(B); placeTrain(T.tr, T.path, T.stop); const side = sideTo(T.tr, B.off[0][0], B.off[0][2]);
    for (const s of [1, -1]) setDoor(T.tr, s, s === side ? 1 : 0);
    CS.doorSide = side; CS.seg = 0;
    const [dx, dz] = doorWorld(T.tr, side, -.9);
    puppet(dx, B.off[0][1], dz, Math.atan2(B.off[0][0] - dx, B.off[0][2] - dz), 0, 0); CS.seg = -1;
    NW.root.visible = true; shot(B.cams.off, 0);
  }
  function finish(){
    const B = CS.B || HOME, here = XT.inside; if (here) indoorLight(true, here.light); else indoorLight(false);
    CS.on = false; CS.ph = ''; hud(false); fadeTo(0); B.doorFx && B.doorFx(0); B.gateFx(0);
    if (CS.tr) CS.tr.root.visible = false; if (CS.pass) CS.pass.root.visible = false; rideFree();
    const [x, y, z, h] = B.out; puppet(x, y, z, h, 0, 0); nw.y = groundAt(x, z) > y - .5 ? groundAt(x, z) : y; nw.spd = 0; NW.root.visible = true;
    camYaw = h + Math.PI; gx.paused = false;
    if (here){
      window.XINDOOR = 'erl'; window.XINDOOR_AT = {x:DOOR.x, z:DOOR.z, h:Math.PI, name:'Salak Tinggi 站'};
      camDist = here.camDist || 14; camPitch = here.camPitch || .85;
      gxCallout(here.name, here.hello || '欢迎', '#b48cf0');
      prog.life.erlRides = (prog.life.erlRides || 0) + 1; unlock('erl1'); saveGame();
    } else {
      window.XINDOOR = null; window.XINDOOR_AT = null;
      if (XT.keep){ camDist = XT.keep.dist; camPitch = XT.keep.pitch; } XT.keep = null;
      toast('回到 Salak Tinggi 站', '出站往北上公路，一路开回学校', 2400);
    }
  }
  /* an Ekspres tears past behind the glass while you come down to the platform */
  function passStep(dt, A){
    if (!A.pass) return;
    if (!CS.pass){ CS.pass = makeTrainOnce('ekspres'); CS.passS = A.pass.sAt(...T(SX - 6, SZ)) - 46 * .95; }
    if (CS.passS == null) return; CS.passS += 46 * dt; placeTrain(CS.pass, A.pass, Math.min(A.pass.L, CS.passS));
    if (!CS.honk){ CS.honk = true; tone('square', 494, 490, .45, .05); tone('square', 392, 388, .6, .05, .5); noise(1.6, .13, 420); }
    if (CS.passS > A.pass.sAt(...T(SX - 6, SZ)) + 300){ CS.pass.root.visible = false; CS.passS = null; }
  }
  function trFrame(dt){
    if (!CS.on) return;
    if (mode !== 'naiwa' || g(() => titleOpen, false)){ abort(); return; }
    gx.paused = true;
    CS.t += dt; let half = 60;
    /* when a part ends, the next one is set up in the same frame (second pass, no time passing), so no frame shows the new place through the old camera */
    for (let pass = 0, was = ''; pass < 2 && CS.on && was !== CS.ph; pass++, dt = 0){ was = CS.ph; const A = CS.A, t = CS.t; switch (CS.ph){
      case 'gate': {
        if (t > .5) charge(); A.gateFx(ez((t - .5) / .35) * (1 - ez((t - 1.8) / .4)));
        walk(A.go, dt, lenOf(A.go) / PH.gate); shot(A.cams.gate, t / PH.gate);
        if (t >= PH.gate){ if (CS.out) hallLight(false); platLight(A); at(A.plat); phase('plat', '去站台等车'); }
        break; }
      case 'plat': {
        if (walk(A.plat, dt, lenOf(A.plat) / (PH.plat - .4))) turn(A.waitH, dt);
        shot(A.cams.plat, t / PH.plat); passStep(dt, A);
        if (t >= PH.plat){ phase('arrive', '列车进站'); const T = CS.T = stationTrain(A, 'dep'); placeTrain(T.tr, T.path, T.stop - 62); for (const s of [1, -1]) setDoor(T.tr, s, 0); noise(2.6, .1, 300); tone('sine', 220, 70, 2.6, .05); }
        break; }
      case 'arrive': {
        const T = CS.T, k = Math.min(1, t / PH.arrive); turn(A.waitH, dt); placeTrain(T.tr, T.path, T.stop - 62 * Math.pow(1 - k, 2)); shot(A.cams.arrive, t / PH.arrive); passStep(dt, A);
        if (k >= 1){ CS.doorSide = sideTo(T.tr, nw.x, nw.z); doorEl.hidden = false; phase('door', '车门要按按钮才开'); }
        break; }
      case 'door': {
        turn(A.waitH, dt); shot(A.cams.door, t / 3); const d = CS.T.tr.doors[CS.doorSide]; if (d) d.btn.material.color.set((t * 2.4) % 1 < .5 ? '#39e07a' : '#0f4f2a');
        CS.doorT = Math.min(1, t / 3); if (t > 3.2) pressDoor();
        break; }
      case 'open': { setDoor(CS.T.tr, CS.doorSide, ez(t / PH.open)); turn(A.waitH, dt); shot(A.cams.door, CS.doorT); if (t >= PH.open){ const [dx, dz] = doorWorld(CS.T.tr, CS.doorSide, -.9); CS.path = [[nw.x, nw.y, nw.z], [dx, nw.y, dz]]; CS.seg = 0; phase('board'); chime(); } break; }
      case 'board': {
        walk(CS.path, dt, lenOf(CS.path) / (PH.board - .1)); shot(A.cams.door, CS.doorT);
        if (t >= PH.board){ phase('ride', ''); CS.T.tr.root.visible = false; startRide(); }
        break; }
      case 'ride': {
        const u = t / PH.ride, v = 10 + 26 * ez(t / 1.6), X = RIDE.x, Z = RIDE.z, S = RIDE.me; half = 14;
        rideStep(dt, v); puppet(X + S[0], -.06, Z + S[1], S[2] * Math.PI / 2 - .5 * ez((t - .9) / .8), 0, dt); nw.state = 'sit';
        const j = Math.sin(t * 9) * .006 + Math.sin(t * 23) * .003;
        shot([[X + S[0] + 2.15, 1.6 + j, Z + .42], [X + S[0] + .1, 1.22, Z - 1.35], [X + S[0] + 2.1, 1.5 + j, Z + .3], [X + S[0] + .5, 1.26, Z - 1.6]], u);   /* from the aisle, between the two facing seats */
        bar(CS.title, `下一站 · ${Math.max(1, Math.ceil(CS.dest.mins * (1 - u)))} 分钟`);
        if (t >= PH.ride) phase('black');
        break; }
      case 'black': {
        if (RIDE.g) rideStep(dt, 36);
        const name = CS.out ? CS.dest.name : 'Salak Tinggi 沙叻丁宜';
        fadeTo(Math.min(1, t / .3), CS.skip ? name : '到站了', CS.skip ? '' : name);
        if (t >= .4 && !CS.swapped){ nw.state = 'idle'; swap(); }
        if (t >= PH.black && CS.swapped){ if (CS.skip){ finish(); return; } phase('off', CS.out ? '到了，下车' : '下车出站'); fadeTo(0); }
        break; }
      case 'off': {
        const B = CS.B; walk(B.off, dt, 3.4); shot(B.cams.off, t / PH.off); half = 60;
        if (t >= PH.off){ if (CS.tr) CS.tr.root.visible = false; at(B.exit); if (CS.out) indoorLight(true, CS.dest.light); else { indoorLight(false); hallLight(true); } phase('exit'); }
        break; }
      case 'exit': {
        const B = CS.B, L = lenOf(B.exit), T = L / 4.6; B.doorFx && B.doorFx(ez(t / .5)); shot(B.cams.exit, t / T);
        if (walk(B.exit, dt, 4.6)) finish();
        break; }
    } }
    if (!CS.on) return;
    /* camera */
    { const tall = camera.aspect < .9, fv = tall ? 64 : 50;   /* a phone held upright sees a narrow strip: a wider lens, turned towards 奶娃 */
      if (Math.abs(camera.fov - fv) > .01){ camera.fov = fv; camera.updateProjectionMatrix(); }
      if (tall && CS.ph !== 'black') CS.camT.lerp(_v.set(nw.x, nw.y + 1.25, nw.z), CS.ph === 'door' || CS.ph === 'open' || CS.ph === 'board' ? .5 : .85); }
    camera.position.copy(CS.camP); camera.lookAt(CS.camT);
    fitShadow(Math.round(CS.camT.x / 4) * 4, Math.round(CS.camT.z / 4) * 4, half);
  }
  const passTr = {};
  function makeTrainOnce(lv){ const tr = passTr[lv] || (passTr[lv] = makeTrain(lv)); tr.root.visible = true; return tr; }
  function startRide(){
    rideBuild(CS.out ? CS.dest.station0 || CS.dest.name : 'Salak Tinggi'); farClip(true); indoorLight(true, XQ.cfg.shadow > 0 ? RIDE.light : Object.assign({}, RIDE.light, {hi:1.3})); if (CS.pass) CS.pass.root.visible = false;
    NW.root.visible = true; tone('sine', 120, 90, 2.2, .05); noise(2.4, .05, 300);
  }
  function abort(){
    if (!CS.on) return;
    CS.on = false; CS.ph = ''; hud(false); fadeTo(0); rideFree(); if (CS.tr) CS.tr.root.visible = false; if (CS.pass) CS.pass.root.visible = false;
    NW.root.visible = true; gx.paused = false;
    if (XT.inside){ const d = XT.inside; XT.inside = null; g(() => d.onLeave && d.onLeave()); g(() => d.release && d.release()); d.built = false; d.station = null; }
    window.XINDOOR = null; window.XINDOOR_AT = null; farClip(false); indoorLight(false);
    const [x, y, z, h] = HOME.out; nw.x = x; nw.z = z; nw.y = groundAt(x, z); nw.h = h; nw.state = 'idle';
    if (XT.keep){ camDist = XT.keep.dist; camPitch = XT.keep.pitch; } XT.keep = null;
  }
  /* leaving a destination without the train (mode switch, title menu): straight back to the station door */
  function bailHome(){
    if (CS.on){ abort(); return; }
    if (!XT.inside) return;
    const d = XT.inside; XT.inside = null; g(() => d.onLeave && d.onLeave()); g(() => d.release && d.release()); d.built = false; d.station = null;
    window.XINDOOR = null; window.XINDOOR_AT = null; farClip(false); indoorLight(false);
    const [x, , z, h] = HOME.out; nw.x = x; nw.z = z; nw.y = groundAt(x, z); nw.h = h; nw.state = 'idle';
    if (XT.keep){ camDist = XT.keep.dist; camPitch = XT.keep.pitch; } XT.keep = null;
  }

  /* ---------- keys: F / Enter / Space open the doors, Esc skips; the panel takes 1–9 and Esc ---------- */
  window.addEventListener('keydown', e => {
    if (panel.on){
      if (e.code === 'Escape'){ e.preventDefault(); e.stopImmediatePropagation(); panelClose(); return; }
      const n = /^Digit([1-9])$/.exec(e.code); if (n){ e.preventDefault(); e.stopImmediatePropagation(); panelPick(+n[1] - 1); return; }
      if (e.code === 'KeyF' || e.code === 'Enter'){ e.preventDefault(); e.stopImmediatePropagation(); const i = panel.list.findIndex(d => !d.soon && money >= d.fare); if (i >= 0) panelPick(i); }
      return;
    }
    if (!CS.on || document.querySelector('dialog[open]')) return;
    if (e.code === 'Escape'){ e.preventDefault(); e.stopImmediatePropagation(); skip(); return; }
    if ((e.code === 'KeyF' || e.code === 'Enter' || e.code === 'Space') && !e.repeat){ e.preventDefault(); e.stopImmediatePropagation(); pressDoor(); }
  }, true);

  /* ---------- near the station on the main map; away at a destination ---------- */
  let promptMsg = '';
  const qLock = k => !!(window.XQuest && !XQuest.unlocked(k));   /* main story: the train opens at chapter 7 (js/89-quest.js) */
  const nearHome = () => !XT.inside && !CS.on && Math.hypot(nw.x - DOOR.x, nw.z - DOOR.z) < 4.2 && Math.abs(nw.y - SY) < 3;
  function trUpdate(dt, px, pz){
    promptMsg = '';
    const d = XT.inside;
    if (d){
      g(() => d.update && d.update(dt));
      const S = d.station, o = S && S.ring;
      if (o){ const near = !driving && Math.hypot(nw.x - o[0], nw.z - o[1]) < 3.6; d.ringNear = near; if (near) promptMsg = TOUCH ? '点「上车」坐 ERL 回 Salak Tinggi' : '按 F 坐 ERL 回 Salak Tinggi'; }
      if (!promptMsg) promptMsg = g(() => d.prompt && d.prompt(), '') || '';
      return;
    }
    const dd = Math.hypot(px - DOOR.x, pz - DOOR.z), show = dd < 160;
    homeMark.visible = show; homeLbl.dead = !show || dd > 60;
    if (show) homeMark.userData.ring.scale.y = 1 + Math.sin(performance.now() / 330) * .15;
    if (driving && dd < 14) promptMsg = qLock('train') ? '主线第 7 章开通' : '下车走进站厅门口的紫圈，坐 ERL 去 KLIA';
    else if (nearHome()) promptMsg = qLock('train') ? '主线第 7 章开通' : TOUCH ? '点「上车」进站坐 ERL 小火车' : '按 F 进站坐 ERL 小火车';
    ambUpdate(dt, px, pz);
  }
  function trTryF(){
    if (CS.on || panel.on || driving || nw.state === 'fly') return false;
    const d = XT.inside;
    if (d){
      if (d.ringNear){ panelOpen(); return true; }
      return !!g(() => d.tryF && d.tryF(), false);
    }
    if (nearHome()){ const why = busyWhy(); if (why){ toast('现在不能进站', why, 1800); return true; } if (qLock('train')){ toast('主线第 7 章开通', '站厅可以进去逛，火车照样开过', 2400); return true; } panelOpen(); return true; }
    return false;
  }
  if (typeof roomTryF === 'function'){ const base = roomTryF; roomTryF = function(){ return trTryF() || base(); }; }
  /* minimap: the tracks, platforms and the road on the main map; the destination's own plan while away */
  if (typeof drawOutMini === 'function'){ const base = drawOutMini; drawOutMini = function(mg, X, Z, k){ base(mg, X, Z, k);
    const line = (pts, col, w) => { mg.strokeStyle = col; mg.lineWidth = w; mg.beginPath(); pts.forEach(([x, z], i) => i ? mg.lineTo(X(x), Z(z)) : mg.moveTo(X(x), Z(z))); mg.stroke(); };
    const rect = (x0, z0, x1, z1, col) => { mg.fillStyle = col; mg.beginPath(); [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([x, z], i) => { const [a, c] = T(x, z); i ? mg.lineTo(X(a), Z(c)) : mg.moveTo(X(a), Z(c)); }); mg.fill(); };
    const XE = SX + END.e, XW = SX - END.w;
    line(ROADW, '#cfcac0', Math.max(1.5, 8 * k));
    rect(XW, SZ - 16, XE, SZ + 16, '#8a8378');
    for (const o of TZ) line([T(XW, SZ + o), T(XE, SZ + o)], '#4b4640', Math.max(1, 1.2 * k));
    for (const [z0, z1] of PLAT) rect(PX0, z0, PX1, z1, '#d8d2c6');
    rect(640, 1010, 776, 1020, '#bdb3a2'); }; }
  { const base = drawMini; drawMini = function(cx, cz, yaw, o){ const d = XT.inside; if (d && d.mini && mode === 'naiwa' && !(o && o.g)){ g(() => d.mini(mg, mini.width)); return; } base(cx, cz, yaw, o); }; }
  /* game hooks */
  { const base = Object.assign({}, gx);
    Object.assign(gx, {
      update(dt, px, pz){ base.update(dt, px, pz); trUpdate(dt, px, pz); },
      busy(){ return base.busy() || CS.on || !!XT.inside; },
      extBusy(){ return base.extBusy() || CS.on || !!XT.inside; },
      prompt(){ return promptMsg || base.prompt(); },
      target(){ const d = XT.inside; if (!d) return base.target(); const t = g(() => d.target && d.target(), null); if (t) return t; const o = d.station && d.station.ring; return o ? {x:o[0], z:o[1], label:'ERL 回程'} : null; },
      mini(dot){ base.mini(dot); if (!XT.inside) dot(DOOR.x, DOOR.z, '#a774ff', 6, {k:'erl', i:'🚆', t:'ERL 火车站', s:'站厅门口上车 · 一站到 KLIA 机场', c:'go', p:1}); },
      frame(dt, T){ if (base.frame) base.frame(dt, T); trFrame(dt); indoorHold(); stMat.emissiveIntensity = g(() => Math.max(cur.win, wx.rain * .6), 0); },
      leave(){ panelClose(); bailHome(); homeMark.visible = false; homeLbl.dead = true; base.leave(); }
    }); }
  achAdd([['erl1', '搭上小火车', '第一次坐 ERL 去别的地方', 20]]);
  try { const d = JSON.parse(localStorage.getItem('xmum-gta-v1') || 'null'); if (d && d.life && d.life.erlRides) prog.life.erlRides = +d.life.erlRides || 0; if (d && d.ach && d.ach.erl1) prog.ach.erl1 = +d.ach.erl1 || 1; } catch(e){}

  const KIT = {KB, kTri, kQuad, kPoly, kBox, kRoom, kSign, kFlat, kUp, kGeo, kMesh, kAtlas, kBoard, kDispose, kMat, kGlass, kPath, FONT, PURP, PURP2, TEAL, makeTrain, frontFor, LIVERY};
  window.XTrain = {
    register, kit:KIT, HOME, station:{x:PLACE.x, z:PLACE.z, y:SY, rot:PLACE.rot, door:DOOR, tunnels:END},
    get inside(){ return XT.inside ? XT.inside.id : null; }, get on(){ return CS.on; }, get phase(){ return CS.ph; }, get dests(){ return XT.dests.map(d => d.id); },
    /* the close-up version of the station (js/89-station.js) */
    site:{SX, SZ, SY, PY, FL, CONC, BR, PLAT, PX0, PX1, ST, root:ST_IN, DOOR, T},
    /* tests and the console */
    go(id){ const d = destOf(id || 'klia'); if (!d || d.soon) return false; if (XT.inside) return false; if (mode !== 'naiwa') setMode('naiwa'); if (driving) leaveCar(); nw.x = DOOR.x; nw.z = DOOR.z - 1; nw.y = SY; start(d, true); return true; },
    back(){ if (!XT.inside || CS.on) return false; start(XT.inside, false); return true; },
    skip, press:pressDoor, home:bailHome, open:panelOpen, cs:CS, amb:AMB, ride:RIDE
  };
})();
