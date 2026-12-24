/* XMUM 校园漫游 · 巨型奶娃：奶娃模式里按 B（手机点「变大」）变成 35 米高，把楼踩塌；结束后楼、树、车、路人全部还原。
 *
 * 给别的文件用的接口（window.XGiant，只有它算数，别的字段是测试用的）：
 *   XGiant.prepare('A3') → Promise   提前把楼切好、材质编译好。分帧做，不会卡住画面；可以重复调用，做过的直接返回。
 *                                    不调用也行，start() 会自己补，但刚变大的一两秒里楼还踩不动。
 *   XGiant.start(opts)   → true / false（现在不能变大，比如在车上、在室内、楼还在长回来）
 *       opts.intro   true：开局模式。不弹结算卡、不进冷却、不记纪录，也不弹「先下车」这类提示，由调用方接手
 *       opts.time    变大多少秒（不写是 45）
 *       opts.target  'A3'：先把奶娃放到这栋楼正门外 42 米（按一次跳就能砸中）、脸朝楼；不写就在原地变大。只想切楼不想挪人：加 place:false
 *       opts.onEnd   function(bill)：正常结束（缩回原样）时调用一次；中途切模式、中途被 reset 时 bill 是 null
 *   XGiant.abort()                   立刻退出并全部还原，不调用 onEnd，没在玩时调用也没事
 *   XGiant.on / XGiant.ready         正在变大（含准备中）/ 楼已经切好
 *   bill = {total: 总额（林吉特，数字）, rows: [{name: '树 × 32', sum: 20800}, …], line: '校方回复：…'}
 *       金额只是玩笑，不动钱包。
 *
 * 加载时只放一个按钮和这几个函数，其余全在第一次用到时才分帧建。
 *
 * 做法：
 *   1. 楼的真实网格（structures 里登记的那几组）按泰森多边形切成几百块，贴图坐标跟着切，拼回去和原楼一样。平时画原来的楼，一挨打就换成碎块。
 *      每个顶点记着自己的块号，顶点着色器从一张小数据贴图（uCells）里读这块的位置、旋转、缩放。
 *   2. 楼的位置、朝向、大小都从登记信息和包围盒里读，不写死坐标。碰撞、小地图用的数据不改（巨型奶娃自己另算碰撞）。
 *   3. 小碎片（瓦、墙板、水泥块、楼板、玻璃、书和纸）用 InstancedMesh，落地弹、滚、停；废墟堆是一张高度图，塌多少长多高。
 *   4. 灰尘：一次绘制的公告板，位置由着色器按解析式算；噪声啃边、按太阳方向算明暗，贴地处淡出。
 *   5. 巨型期间整个 updateNaiwaMode 换成 giantFrame：任务、光圈、保安、上车、进门都停住；暂停和切后台时跟着游戏一起停。
 *   6. 切模式（gx.leave）立刻 hardReset()：全部还原。
 *   7. 藏原楼用 js/98-perf.js 的 XPerfHide()，合批不用拆。 */
'use strict';
(() => {
  const ST = structures.find(s => s.info && /^A3/.test(s.info.name || '')); if (!ST || !ST.fps.length) return;
  let core = null;

  /* ---------- the thin outer layer: the button, the key and the interface. Nothing else exists until it is asked for ---------- */
  const it = build(); let pending = null, loading = null, cutting = null;
  const pump = (step, ms) => new Promise((ok, no) => { const go = () => { try { const t = performance.now(); let q; do q = step(); while (!q && performance.now() - t < ms); if (q && q !== 'wait') ok(); else setTimeout(go, 6); } catch(e){ no(e); } }; go(); });
  /* the engine itself (textures, pools, sounds, the giant), then one building cut into pieces */
  function engine(){ return loading || (loading = pump(() => { const q = it.next(); if (q.done) core = q.value; return q.done; }, 7).then(() => { const D = Object.getOwnPropertyDescriptors(core); for (const k in D) if (k in window.XGiant) delete D[k]; Object.defineProperties(window.XGiant, D); })); }
  function prepare(what){ return engine().then(() => cutting || (cutting = pump(() => core.cutStep(), 8))).then(() => true); }
  function canStart(o){
    if (pending || (core && (core.G.on || core.G.st !== 'off'))) return '';
    if (mode !== 'naiwa' || (!o.intro && (gx.paused || (window.XCine && XCine.on)))) return '现在不行';
    if (driving) return '先下车再变大'; if (indoorNow()) return '到室外再变大'; if (gx.busy() || (typeof RC !== 'undefined' && RC.st && RC.st !== 'idle')) return '先把手上的挑战做完';
    if (!o.intro){ if (document.body.classList.contains('q-talking')) return '先听对方把话说完'; if (nw.state !== 'idle' || nw.air) return '站稳了再变大'; }
    return core ? core.canStart() : 'ok';
  }
  function start(o){
    o = o && !(o instanceof Event) ? o : {}; const w = canStart(o); if (w !== 'ok'){ if (w && !o.intro) toast(w, '', 1400); return false; }
    if (core){ core.start(o); if (!core.ready) prepare(); return true; }
    pending = o; btn.disabled = true; engine().then(() => { if (pending !== o) return; pending = null; btn.disabled = false; if (canStart(o) === 'ok'){ core.start(o); prepare(); } else if (o.onEnd) o.onEnd(null); }); return true;
  }
  function abort(){ pending = null; btn.disabled = false; if (core){ core.G.opt = {}; core.reset(); } }
  const btn = document.createElement('button'); btn.id = 'gnBtn'; btn.type = 'button'; btn.innerHTML = '<b>变大</b><kbd>B</kbd>'; acts.appendChild(btn); btn.addEventListener('pointerdown', e => { e.preventDefault(); ac(); start(); });
  { const s = document.createElement('style'); s.textContent = '#gnBtn{grid-column:1/-1;border-color:#e2502f!important} #gnBtn:disabled{opacity:.55} body:not([data-mode=naiwa]) #gnBtn{display:none}'; document.head.appendChild(s); }
  window.addEventListener('keydown', e => { if (e.code !== 'KeyB' || e.repeat || mode !== 'naiwa' || gx.paused || e.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return; start(); }, true);
  window.XGiant = {prepare, start, abort, get on(){ return !!pending || !!(core && core.G.on); }, get ready(){ return !!(core && core.ready); }};
  /* everything below is built the first time somebody turns big (or somebody calls prepare()), a few milliseconds at a time: `yield` marks where it may stop and go on in the next slice */
  function* build(){

  const TALL = 35, BIG = TALL / (1.825 * NAI_S), BODY_R = 8.2;
  const R = Math.random, rr = (a, b) => a + R() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const backOut = k => { const c = 1.9; k -= 1; return 1 + (c + 1) * k * k * k + c * k * k; };
  const Q = XQ.tier, pick = (a, b, c) => Q === 0 ? a : Q === 1 ? b : c;   /* sizes of the pools are fixed when the page loads */

  /* ---------- the building's own frame: origin on the ground in the middle of A3, axes along its walls ---------- */
  ST.groups.forEach(g => g.updateMatrixWorld(true));
  const showReal = on => { ST.groups.forEach(g => { g.visible = on; }); if (window.XPerfHide) XPerfHide(ST.groups, !on); };
  const FP = ST.fps[0], F = {x:FP.x, z:FP.z, y:ST.groups[0].userData.base.y, rot:FP.rot || 0};
  F.c = Math.cos(F.rot); F.s = Math.sin(F.rot);
  const toX = (x, z) => F.x + x * F.c + z * F.s, toZ = (x, z) => F.z - x * F.s + z * F.c;
  const inX = (x, z) => (x - F.x) * F.c - (z - F.z) * F.s, inZ = (x, z) => (x - F.x) * F.s + (z - F.z) * F.c;
  const root = new THREE.Group(); root.position.set(F.x, F.y, F.z); root.rotation.y = F.rot; root.userData.xp = true; root.visible = false; scene.add(root); root.updateMatrixWorld(true);
  ST.lbls.forEach(L => L.el.classList.add('gn'));
  const HX = FP.w / 2, HZ = FP.d / 2;

  /* ground heights round A3 in its frame, sampled once (groundAt walks lakes and ramps: too slow for hundreds of pieces a frame) */
  const GN = 60, GS = 4, gnd = new Float32Array((GN + 1) * (GN + 1));
  for (let j = 0; j <= GN; j++, j % 6 || (yield)) for (let i = 0; i <= GN; i++){ const x = (i - GN / 2) * GS, z = (j - GN / 2) * GS; gnd[j * (GN + 1) + i] = groundAt(toX(x, z), toZ(x, z)) - F.y; }
  function ground(x, z){
    const u = clamp(x / GS + GN / 2, 0, GN - .001), v = clamp(z / GS + GN / 2, 0, GN - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * (GN + 1) + i;
    return (gnd[k] * (1 - a) + gnd[k + 1] * a) * (1 - b) + (gnd[k + GN + 1] * (1 - a) + gnd[k + GN + 2] * a) * b;
  }

  /* ====================================================================================================================
     1. cutting A3 into pieces
     ==================================================================================================================== */
  const DIM = pick([6, 6, 6], [8, 7, 7], [10, 8, 8]), BOX = new THREE.Box3();
  { const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), b = new THREE.Box3(), m = new THREE.Matrix4();
    for (const g of ST.groups) g.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.userData.xp || !o.geometry.attributes.position.count) return; b.setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)); BOX.union(b); }); }
  BOX.min.y = 0;
  const TOP = BOX.max.y, rs = mkRng(30303);
  const cellW = [(BOX.max.x - BOX.min.x) / DIM[0], (BOX.max.y - BOX.min.y) / DIM[1], (BOX.max.z - BOX.min.z) / DIM[2]], NS = DIM[0] * DIM[1] * DIM[2];
  const sid = (x, y, z) => (y * DIM[2] + z) * DIM[0] + x;
  const seeds = new Float32Array(NS * 3);
  for (let y = 0; y < DIM[1]; y++) for (let z = 0; z < DIM[2]; z++) for (let x = 0; x < DIM[0]; x++){
    const i = sid(x, y, z) * 3, j = () => .5 + (rs() - .5) * .74;
    seeds[i] = BOX.min.x + (x + j()) * cellW[0]; seeds[i + 1] = BOX.min.y + (y + .5 + (rs() - .5) * .5) * cellW[1]; seeds[i + 2] = BOX.min.z + (z + j()) * cellW[2];
  }
  const MET = [1 / cellW[0] / cellW[0], 1 / cellW[1] / cellW[1], 1 / cellW[2] / cellW[2]];   /* distances are measured in cells, so pieces come out roughly cell-shaped */
  const gi = (v, a) => clamp(Math.floor((v - BOX.min.getComponent(a)) / cellW[a]), 0, DIM[a] - 1);
  function nearest(x, y, z){
    const X = gi(x, 0), Y = gi(y, 1), Z = gi(z, 2); let b = 0, bd = 1e9;
    for (let j = Math.max(0, Y - 1); j <= Math.min(DIM[1] - 1, Y + 1); j++) for (let k = Math.max(0, Z - 1); k <= Math.min(DIM[2] - 1, Z + 1); k++) for (let i = Math.max(0, X - 1); i <= Math.min(DIM[0] - 1, X + 1); i++){
      const s = sid(i, j, k), o = s * 3, dx = x - seeds[o], dy = y - seeds[o + 1], dz = z - seeds[o + 2], d = dx * dx * MET[0] + dy * dy * MET[1] + dz * dz * MET[2]; if (d < bd){ bd = d; b = s; }
    }
    return b;
  }
  /* the planes between a seed and its neighbours, nearest first: [nx, ny, nz, d], inside is n·p < d */
  const planeCache = [];
  function planesOf(s){
    if (planeCache[s]) return planeCache[s];
    const X = s % DIM[0], Z = Math.floor(s / DIM[0]) % DIM[2], Y = Math.floor(s / DIM[0] / DIM[2]), L = [], o = s * 3;
    for (let j = Math.max(0, Y - 2); j <= Math.min(DIM[1] - 1, Y + 2); j++) for (let k = Math.max(0, Z - 2); k <= Math.min(DIM[2] - 1, Z + 2); k++) for (let i = Math.max(0, X - 2); i <= Math.min(DIM[0] - 1, X + 2); i++){
      const t = sid(i, j, k); if (t === s) continue; const q = t * 3;
      const n = [0, 1, 2].map(a => (seeds[q + a] - seeds[o + a]) * MET[a]); let d = 0, dd = 0;
      for (let a = 0; a < 3; a++){ d += n[a] * (seeds[q + a] + seeds[o + a]) / 2; dd += n[a] * (seeds[q + a] - seeds[o + a]); }
      L.push([n[0], n[1], n[2], d, dd]);
    }
    L.sort((a, b) => a[4] - b[4]); return planeCache[s] = L;
  }
  /* a vertex is [x, y, z, nx, ny, nz, u, v, r, g, b] */
  const VN = 11;
  function clip(poly, p){
    const out = []; let any = false;
    const D = poly.map(v => v[0] * p[0] + v[1] * p[1] + v[2] * p[2] - p[3]);
    for (let i = 0; i < poly.length; i++){
      const j = (i + 1) % poly.length, a = D[i], b = D[j];
      if (a <= 0) out.push(poly[i]); else any = true;
      if ((a < 0 && b > 0) || (a > 0 && b < 0)){ const t = a / (a - b), A = poly[i], B = poly[j], v = new Array(VN); for (let k = 0; k < VN; k++) v[k] = A[k] + (B[k] - A[k]) * t; out.push(v); }
    }
    return any ? out : poly;
  }
  const buckets = new Map();   /* one per look: {src: the game's own material, kind, v: [], cell: []} */
  const bucket = (key, kind, src) => { let b = buckets.get(key); if (!b) buckets.set(key, b = {kind, src, v:[], cell:[]}); return b; };
  const area = new Float32Array(NS), roofA = new Float32Array(NS), wallA = new Float32Array(NS);
  const lo = new Float32Array(NS * 3).fill(1e9), hi = new Float32Array(NS * 3).fill(-1e9);
  function put(b, poly, s){
    for (let k = 1; k + 1 < poly.length; k++){
      const T = [poly[0], poly[k], poly[k + 1]];
      const ux = T[1][0] - T[0][0], uy = T[1][1] - T[0][1], uz = T[1][2] - T[0][2], vx = T[2][0] - T[0][0], vy = T[2][1] - T[0][1], vz = T[2][2] - T[0][2];
      const A = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; if (A < 1e-4) continue;
      area[s] += A; if (b.kind === 'roof') roofA[s] += A; if (b.kind === 'wall') wallA[s] += A;
      for (const v of T){ for (let i = 0; i < VN; i++) b.v.push(v[i]); b.cell.push(s); for (let a = 0; a < 3; a++){ lo[s * 3 + a] = Math.min(lo[s * 3 + a], v[a]); hi[s * 3 + a] = Math.max(hi[s * 3 + a], v[a]); } }
    }
  }
  function addTri(b, T){
    let e = 0; for (let k = 0; k < 3; k++){ const a = T[k], c = T[(k + 1) % 3]; e = Math.max(e, Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2])); }
    if (e < 1.9){ put(b, T, nearest((T[0][0] + T[1][0] + T[2][0]) / 3, (T[0][1] + T[1][1] + T[2][1]) / 3, (T[0][2] + T[1][2] + T[2][2]) / 3)); return; }
    const r = [0, 1, 2].map(a => [Math.max(0, gi(Math.min(T[0][a], T[1][a], T[2][a]), a) - 1), Math.min(DIM[a] - 1, gi(Math.max(T[0][a], T[1][a], T[2][a]), a) + 1)]);
    for (let j = r[1][0]; j <= r[1][1]; j++) for (let k = r[2][0]; k <= r[2][1]; k++) for (let i = r[0][0]; i <= r[0][1]; i++){
      const s = sid(i, j, k); let P = T;
      for (const p of planesOf(s)){ P = clip(P, p); if (P.length < 3) break; }
      if (P.length >= 3) put(b, P, s);
    }
  }
  const tiers = [];   /* the storeys' outlines, read from the wall meshes: [half x, half z, top] */
  function* cutJob(){
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3(), jobs = [];
    for (const g of ST.groups) for (const o of g.children){
      if (!o.isMesh || o.userData.xp || !o.geometry.attributes.position.count) continue;
      const m = o.material;
      let b;
      if (m === washMat) b = bucket('wash', 'wash', m); else if (m === eaveMat) b = bucket('eave', 'eave', m);
      else if (m.map && m.emissiveMap) b = bucket(m.uuid, 'wall', m); else if (m.map && m.map === tileTex) b = bucket(m.uuid, 'roof', m); else if (m.map) b = bucket(m.uuid, 'sign', m);
      else b = bucket('solid', 'solid', decoMat);
      const reps = o.isInstancedMesh ? o.instanceMatrix.count : 1;
      for (let r = 0; r < reps; r++){ M.multiplyMatrices(inv, o.matrixWorld); if (o.isInstancedMesh){ o.getMatrixAt(r, I); M.multiply(I); } jobs.push([b, o.geometry, M.clone(), m.color && b.kind === 'solid' ? m.color : null]); }
      if (b.kind === 'wall'){ const x = new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(M); tiers.push([(x.max.x - x.min.x) / 2, (x.max.z - x.min.z) / 2, x.max.y]); }
    }
    tiers.sort((a, b) => b[0] * b[1] - a[0] * a[1]);
    let c = 0;
    for (const [b, geo, mat, col] of jobs){
      const p = geo.attributes.position, nr = geo.attributes.normal, uv = geo.attributes.uv, cl = geo.attributes.color, ix = geo.index, cnt = ix ? ix.count : p.count; N3.getNormalMatrix(mat);
      for (let t = 0; t < cnt; t += 3){
        const T = [];
        for (let k = 0; k < 3; k++){
          const i = ix ? ix.getX(t + k) : t + k; v.fromBufferAttribute(p, i).applyMatrix4(mat); if (nr) n.fromBufferAttribute(nr, i).applyMatrix3(N3).normalize(); else n.set(0, 1, 0);
          const r = cl ? cl.getX(i) : 1, g = cl ? cl.getY(i) : 1, bl = cl ? cl.getZ(i) : 1;
          T.push([v.x, v.y, v.z, n.x, n.y, n.z, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, col ? r * col.r : r, col ? g * col.g : g, col ? bl * col.b : bl]);
        }
        addTri(b, T); if (++c % 60 === 0) yield;
      }
    }
    /* inside: floors, rooms and (this is the library) shelves full of books, so an opened-up wing shows its storeys instead of an empty shell */
    const S = bucket('solid', 'solid', decoMat), C = new THREE.Color();
    const quad = (a, b, c2, d, nx, ny, nz, col) => { C.set(col); const mk = q => [q[0], q[1], q[2], nx, ny, nz, 0, 0, C.r, C.g, C.b]; const A = mk(a), B = mk(b), D = mk(c2), E = mk(d); addTri(S, [A, B, D]); addTri(S, [A, D, E]); };
    const FLH = 3.6, flo = Math.floor((tiers[tiers.length - 1][2] - 1) / FLH);
    for (let f = 1; f <= flo; f++){
      const y = 1 + f * FLH, t = tiers.find(q => q[2] >= y - .5) || tiers[tiers.length - 1], hx = t[0] - .25, hz = t[1] - .25;
      quad([-hx, y, -hz], [-hx, y, hz], [hx, y, hz], [hx, y, -hz], 0, 1, 0, f % 2 ? '#b8a88e' : '#a9a79f'); quad([-hx, y - .42, -hz], [hx, y - .42, -hz], [hx, y - .42, hz], [-hx, y - .42, hz], 0, -1, 0, '#d8d3c8'); yield;
      const y0 = y - FLH, y1 = y - .42, WC = ['#eadfca', '#dfe5dc', '#e9d9c4', '#dde3ea'][f % 4];
      for (let i = -3; i <= 3; i++) for (let k = -3; k < 3; k++){ if (rs() < .42) continue; const x = i * 11 + rs() * 2, z0 = k * hz / 3, z1 = (k + 1) * hz / 3; if (Math.abs(x) < hx) quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], 1, 0, 0, WC); }
      for (let i = -3; i <= 3; i++) for (let k = -3; k < 3; k++){ if (rs() < .42) continue; const z = i * 10 + rs() * 2, x0 = k * hx / 3, x1 = (k + 1) * hx / 3; if (Math.abs(z) < hz) quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], 0, 0, 1, WC); }
      yield;
      if (f > 1 && f < 8) for (let k = 0; k < pick(6, 14, 22); k++){
        const x = (rs() * 2 - 1) * (hx - 5), z = (rs() * 2 - 1) * (hz - 3), al = rs() < .5;
        for (let q = 0; q < 4; q++){ const g = new THREE.BoxGeometry(al ? 1.25 : .7, 2.3, al ? .7 : 1.25).toNonIndexed(), P = g.attributes.position, NN = g.attributes.normal; C.set(['#a8322a', '#2f6f8f', '#d9a441', '#4b7a45', '#6a4a86', '#e7dcc4', '#8a5a3a'][(rs() * 7) | 0]);
          for (let t2 = 0; t2 < 36; t2 += 3) addTri(S, [0, 1, 2].map(j => [P.getX(t2 + j) + x + (al ? q * 1.28 : 0), P.getY(t2 + j) + y0 + 1.15, P.getZ(t2 + j) + z + (al ? 0 : q * 1.28), NN.getX(t2 + j), NN.getY(t2 + j), NN.getZ(t2 + j), 0, 0, C.r, C.g, C.b])); }
      }
      yield;
    }
  }

  /* ====================================================================================================================
     2. textures and materials
     ==================================================================================================================== */
  const cnv = (n, f) => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); return c; };
  /* r = distance to the nearest edge of a tiling cell pattern (thin where r is near 0): cracks. g = a second, finer set */
  const crackTex = (() => {
    const n = 192, d = new Uint8Array(n * n * 4), rn = mkRng(71);
    [8, 19].forEach((G, ch) => {
      const px = [], py = []; for (let i = 0; i < G * G; i++){ px.push(rn()); py.push(rn()); }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++){
        const u = x / n * G, v = y / n * G, i = u | 0, j = v | 0; let a = 9, b = 9;
        for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++){ const k = ((j + q + G) % G) * G + (i + p + G) % G, e = Math.hypot(i + p + px[k] - u, j + q + py[k] - v); if (e < a){ b = a; a = e; } else if (e < b) b = e; }
        d[(y * n + x) * 4 + ch] = Math.min(255, (b - a) * 255);
      }
    });
    for (let i = 3; i < d.length; i += 4) d[i] = 255;
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })();
  yield;
  /* tiling cloud noise for the dust: r = soft billows, g = finer wisps */
  const cloudTex = (() => {
    const n = 128, d = new Uint8Array(n * n * 4), rn = mkRng(5), lat = {};
    const val = (g, i, j, s) => { const k = s + g; const L = lat[k] || (lat[k] = Array.from({length:g * g}, () => rn())); return L[((j % g + g) % g) * g + (i % g + g) % g]; };
    const vn = (u, v, g, s) => { const x = u * g, y = v * g, i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return lerp(lerp(val(g, i, j, s), val(g, i + 1, j, s), a), lerp(val(g, i, j + 1, s), val(g, i + 1, j + 1, s), a), b); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++){
      let a = 0, b = 0, w = .5; for (let o = 0; o < 5; o++){ const g = 4 << o; a += w * (1 - Math.abs(vn(x / n, y / n, g, 'a') * 2 - 1)); b += w * vn(x / n, y / n, g * 2 > 64 ? 64 : g * 2, 'b'); w *= .5; }
      const k = (y * n + x) * 4; d[k] = clamp(a * 262, 0, 255); d[k + 1] = clamp((b - .2) * 420, 0, 255); d[k + 3] = 255;
    }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })();
  yield;
  /* the wall texture with its windows smashed: black holes with jagged glass left round the edge */
  function brokenWalls(src){
    const im = src.image, c = cnv(im.width, g => g.drawImage(im, 0, 0)), g = c.getContext('2d'), n = im.width, cell = n / 4, rn = mkRng(88);
    for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++){
      const x = q * cell, y = r * cell, X = x + cell * .1, W = cell * .8, Y = y + cell * .16, H = cell * .46;
      g.fillStyle = '#0c0f12'; g.beginPath();
      const K = 16; for (let k = 0; k < K; k++){ const a = k / K * 6.283, m = .72 + rn() * .3, ca = Math.cos(a), sa = Math.sin(a), e = Math.min(1 / Math.max(.01, Math.abs(ca)), 1 / Math.max(.01, Math.abs(sa))) * m; g[k ? 'lineTo' : 'moveTo'](X + W / 2 + ca * e * W / 2, Y + H / 2 + sa * e * H / 2); } g.fill();
      g.strokeStyle = 'rgba(214,232,240,.75)'; g.lineWidth = n / 256 * .8;
      for (let k = 0; k < 5; k++){ const a = rn() * 6.283; g.beginPath(); g.moveTo(X + W / 2 + Math.cos(a) * W * .28, Y + H / 2 + Math.sin(a) * H * .28); g.lineTo(X + W / 2 + Math.cos(a) * W * .5, Y + H / 2 + Math.sin(a) * H * .5); g.stroke(); }
      const sm = g.createLinearGradient(0, Y, 0, Y - cell * .2); sm.addColorStop(0, 'rgba(40,34,28,.4)'); sm.addColorStop(1, 'rgba(40,34,28,0)'); g.fillStyle = sm; g.fillRect(X, Y - cell * .2, W, cell * .2);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t;
  }
  /* rubble: a mat of broken tile, plaster, brick and concrete with dark gaps */
  const rubbleTex = (() => {
    const c = cnv(512, (g, n) => {
      const rn = mkRng(404); g.fillStyle = '#6d6154'; g.fillRect(0, 0, n, n);
      const C = ['#b9b0a2', '#d9d2c4', '#c9c0b0', '#a34a30', '#8d3b26', '#9b958b', '#e6dfd2', '#7d766c', '#b45a3c'];
      for (let k = 0; k < 1500; k++){
        const x = rn() * n, y = rn() * n, s = 5 + Math.pow(rn(), 2.2) * 34 * (1 - k / 2200), a = rn() * 6.28, col = C[(rn() * C.length) | 0], m = 4 + (rn() * 3 | 0), w = .5 + rn() * .5;
        const P = []; for (let i = 0; i < m; i++){ const b = i / m * 6.283 + rn() * .6; P.push([Math.cos(b) * s, Math.sin(b) * s * w]); }
        for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]){
          if (x + ox < -50 || x + ox > n + 50 || y + oy < -50 || y + oy > n + 50) continue;
          for (const [dx, dy, f] of [[2.5, 3.5, 'rgba(24,18,14,.55)'], [0, 0, col]]){ g.save(); g.translate(x + ox + dx, y + oy + dy); g.rotate(a); g.fillStyle = f; g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.fill(); g.restore(); }
          g.save(); g.translate(x + ox, y + oy); g.rotate(a); g.strokeStyle = 'rgba(255,248,235,.22)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(P[0][0], P[0][1]); g.lineTo(P[1][0], P[1][1]); g.stroke(); g.restore();
        }
      }
    });
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t;
  })();
  yield;
  /* small pieces share one 2 x 2 sheet: roof tiles | a window in its wall / concrete | plaster over brick */
  const bitsTex = (() => {
    const c = cnv(512, g => {
      const rn = mkRng(99);
      g.drawImage(tileTex.image, 0, 0, 256, 256); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#d2583a'; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = 'source-over';
      g.drawImage(a3Mat.map.image, 0, 0, a3Mat.map.image.width / 2, a3Mat.map.image.height / 2, 256, 0, 256, 256);
      g.fillStyle = '#a7a198'; g.fillRect(0, 256, 256, 256); for (let k = 0; k < 1400; k++){ g.fillStyle = rn() < .5 ? 'rgba(60,54,46,.2)' : 'rgba(245,240,230,.2)'; g.fillRect(rn() * 256, 256 + rn() * 256, 1 + rn() * 5, 1 + rn() * 4); }
      g.fillStyle = '#e9e2d4'; g.fillRect(256, 256, 256, 256);
      for (let k = 0; k < 9; k++){ const x = 256 + rn() * 220, y = 256 + rn() * 220, w = 24 + rn() * 50, h = 16 + rn() * 34; for (let j = 0; j < h; j += 7) for (let i = (j / 7 % 2) * 8 - 8; i < w; i += 16){ if (rn() < .2) continue; g.fillStyle = rn() < .5 ? '#a54d33' : '#8f3f2a'; g.fillRect(Math.max(x, x + i), y + j, 14, 5.5); } }
      for (let k = 0; k < 500; k++){ g.fillStyle = 'rgba(90,78,60,.13)'; g.fillRect(256 + rn() * 256, 256 + rn() * 256, 2 + rn() * 6, 1 + rn() * 5); }
    });
    const t = new THREE.CanvasTexture(c); t.anisotropy = ANISO; return t;
  })();

  yield;
  let warm = false;   /* true while warmUp() draws everything once */
  const U = {cells:{value:null}, n:{value:1}, sway:{value:new THREE.Vector2()}, top:{value:TOP}, crack:{value:crackTex}};
  const VS_HEAD = `
    attribute float aCell; uniform sampler2D uCells; uniform float uCellN; uniform vec2 uSway; uniform float uTop;
    vec4 gCell(float row){ return texture2D(uCells, vec2((aCell + .5) / uCellN, (row + .5) / 4.0)); }
    vec3 gRot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;
  const VS_POS = `
    vec4 gc0 = gCell(0.0), gc3 = gCell(3.0);
    vec3 transformed = gRot(gCell(1.0), (position - gCell(2.0).xyz) * gc0.w) + gc0.xyz;
    transformed.xz += uSway * pow(clamp(position.y / uTop, 0.0, 1.2), 1.5) * gc3.z;`;
  function patch(m, lit, wall, broken){
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, {uCells:U.cells, uCellN:U.n, uSway:U.sway, uTop:U.top, uCrack:U.crack, uBroken:{value:broken || null}});
      let v = sh.vertexShader.replace('#include <common>', '#include <common>' + VS_HEAD + (lit ? '\nvarying vec4 vGfx; varying vec3 vHome; varying vec3 vHomeN;' : ''));
      if (lit) v = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = gRot(gCell(1.0), normal); vHomeN = normal; vHome = position;');
      v = v.replace('#include <begin_vertex>', VS_POS + (lit ? '\nvGfx = gc3;' : ''));
      sh.vertexShader = v;
      if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGfx; varying vec3 vHome; varying vec3 vHomeN; uniform sampler2D uCrack; uniform sampler2D uBroken;')
        .replace('#include <map_fragment>', '#include <map_fragment>' + (wall ? '\nif (vGfx.x > .5) diffuseColor.rgb *= texture2D(uBroken, vUv).rgb / max(texture2D(map, vUv).rgb, vec3(.004));' : ''))
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vGfx.y > .01){
            vec3 an = abs(vHomeN); vec2 cu = (an.y > .6 ? vHome.xz : an.x > .6 ? vHome.zy : vHome.xy) / 19.0; vec4 ct = texture2D(uCrack, cu);
            float wob = texture2D(uCrack, cu * .37 + .31).r, w = vGfx.y * .062 * smoothstep(.06, .62, wob), big = 1.0 - smoothstep(w * .3, w + .004, ct.r), fine = (1.0 - smoothstep(w * .2, w * .7 + .004, ct.g)) * smoothstep(.55, 1.0, vGfx.y) * smoothstep(.35, .7, wob);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .07, .06), max(big * .85, fine * .5) * step(.03, vGfx.y * wob));
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70, .65, .58), (1.0 - vGfx.z) * .22);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGfx.w * (vGfx.x > .5 ? .12 : 1.0);');
    };
    m.customProgramCacheKey = () => 'giant' + (lit ? 1 : 0) + (wall ? 1 : 0) + m.type;
    return m;
  }

  /* ====================================================================================================================
     3. the pieces: state, falling, landing, going home
     ==================================================================================================================== */
  let N = 0, meshes = [], C, E, P, V, W, O, stt, T0, K1, sc, colOf, layer, below, side4, isRoof, isWall, brk, crk, crkTo, crkT, dim, bnc, crushIt, bk, tex, data, ready = false, original = true;
  const HOME = 0, LOOSE = 1, REST = 2, DEAD = 3, BACK = 4;
  function* finishCut(){
    const map = new Int32Array(NS).fill(-1); for (let s = 0; s < NS; s++) if (area[s] > .5) map[s] = N++;
    C = new Float32Array(N * 3); E = new Float32Array(N * 3); P = new Float32Array(N * 3); V = new Float32Array(N * 3); W = new Float32Array(N * 3); O = new Float32Array(N * 4); bk = new Float32Array(N * 8);
    for (const k of ['T0', 'K1', 'sc', 'brk', 'crk', 'crkTo', 'crkT', 'dim']){ const a = new Float32Array(N); if (k === 'T0') T0 = a; else if (k === 'K1') K1 = a; else if (k === 'sc') sc = a; else if (k === 'brk') brk = a; else if (k === 'crk') crk = a; else if (k === 'crkTo') crkTo = a; else if (k === 'crkT') crkT = a; else dim = a; }
    stt = new Uint8Array(N); bnc = new Uint8Array(N); crushIt = new Uint8Array(N); layer = new Uint8Array(N); isRoof = new Uint8Array(N); isWall = new Uint8Array(N); colOf = new Int32Array(N); below = new Int32Array(N).fill(-1); side4 = new Int32Array(N * 4).fill(-1);
    for (let s = 0; s < NS; s++){
      const i = map[s]; if (i < 0) continue; const X = s % DIM[0], Z = Math.floor(s / DIM[0]) % DIM[2], Y = Math.floor(s / DIM[0] / DIM[2]);
      for (let a = 0; a < 3; a++){ C[i * 3 + a] = (lo[s * 3 + a] + hi[s * 3 + a]) / 2; E[i * 3 + a] = (hi[s * 3 + a] - lo[s * 3 + a]) / 2; }
      layer[i] = Y; colOf[i] = Z * DIM[0] + X; isRoof[i] = roofA[s] > area[s] * .22 ? 1 : 0; isWall[i] = wallA[s] > 6 ? 1 : 0;
      if (Y) below[i] = map[sid(X, Y - 1, Z)];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b], k) => { if (X + a >= 0 && X + a < DIM[0] && Z + b >= 0 && Z + b < DIM[2]) side4[i * 4 + k] = map[sid(X + a, Y, Z + b)]; });
    }
    data = new Float32Array(N * 16); tex = new THREE.DataTexture(data, N, 4, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    U.cells.value = tex; U.n.value = N; yield;
    const depth = patch(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking, side:THREE.DoubleSide}), false);
    for (const b of buckets.values()){
      const n = b.cell.length, g = new THREE.BufferGeometry(), at = (name, o, k) => { const a = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) a[i * k + j] = b.v[i * VN + o + j]; g.setAttribute(name, new THREE.BufferAttribute(a, k)); };
      at('position', 0, 3); if (b.kind !== 'wash') at('normal', 3, 3); if (b.kind !== 'solid' && b.kind !== 'eave') at('uv', 6, 2); if (b.kind === 'solid' || b.kind === 'wash' || b.kind === 'wall') at('color', 8, 3);
      const cl = new Float32Array(n); for (let i = 0; i < n; i++) cl[i] = map[b.cell[i]] < 0 ? 0 : map[b.cell[i]]; g.setAttribute('aCell', new THREE.BufferAttribute(cl, 1));
      const m = b.src.clone(); m.defines = Object.assign({}, m.defines, b.src.defines); if (b.kind !== 'wash') m.side = THREE.DoubleSide;
      patch(m, b.kind !== 'wash', b.kind === 'wall', b.kind === 'wall' ? brokenWalls(b.src.map) : null);
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData.xp = true; o.castShadow = b.kind === 'solid' || b.kind === 'wall' || b.kind === 'roof'; o.receiveShadow = b.kind !== 'wash'; o.customDepthMaterial = depth; if (b.kind === 'wash') o.renderOrder = 2;
      root.add(o); o.visible = false; meshes.push({o, b, src:b.src}); b.v = b.cell = null; yield;
    }
    buckets.clear(); planeCache.length = 0;
    homeAll(); upload();
  }
  function homeAll(){
    P.set(C); V.fill(0); W.fill(0); stt.fill(HOME); T0.fill(0); sc.fill(1); brk.fill(0); crk.fill(0); crkTo.fill(0); crkT.fill(0); dim.fill(1); bnc.fill(0); crushIt.fill(0);
    for (let i = 0; i < N; i++){ O[i * 4] = O[i * 4 + 1] = O[i * 4 + 2] = 0; O[i * 4 + 3] = 1; }
  }
  function upload(){
    const n4 = N * 4;
    for (let i = 0; i < N; i++){
      const a = i * 3, b = i * 4; data[b] = P[a]; data[b + 1] = P[a + 1]; data[b + 2] = P[a + 2]; data[b + 3] = sc[i];
      data[n4 + b] = O[b]; data[n4 + b + 1] = O[b + 1]; data[n4 + b + 2] = O[b + 2]; data[n4 + b + 3] = O[b + 3];
      data[n4 * 2 + b] = C[a]; data[n4 * 2 + b + 1] = C[a + 1]; data[n4 * 2 + b + 2] = C[a + 2];
      data[n4 * 3 + b] = brk[i]; data[n4 * 3 + b + 1] = crk[i]; data[n4 * 3 + b + 2] = stt[i] === HOME || (stt[i] === LOOSE && T0[i] > sim.t) ? 1 : 0; data[n4 * 3 + b + 3] = dim[i];
    }
    tex.needsUpdate = true;
  }
  function spin(o, wx, wy, wz, h){
    const a = o * 4, x = O[a], y = O[a + 1], z = O[a + 2], w = O[a + 3], k = h * .5;
    let nx = x + k * (wx * w + wy * z - wz * y), ny = y + k * (wy * w + wz * x - wx * z), nz = z + k * (wz * w + wx * y - wy * x), nw2 = w + k * (-wx * x - wy * y - wz * z);
    const l = 1 / Math.hypot(nx, ny, nz, nw2); O[a] = nx * l; O[a + 1] = ny * l; O[a + 2] = nz * l; O[a + 3] = nw2 * l;
  }

  /* sim.t = seconds of simulated time (slow motion and pauses included) */
  const sim = {t:0, stage:0, D:0, tStage:0, next:'', nextT:0, nextP:null, moving:false, sw:[0, 0, 0, 0], check:0, gone:0, tDown:0, back:false, backT:0, wing:1, emit:[], heapOn:0, heapDirty:false, bodyPush:null, lights:1};
  function wake(){   /* swap the real A3 for its pieces */
    if (!original) return; original = false; showReal(false); for (const m of meshes) m.o.visible = true; root.visible = true; sim.moving = true;
  }
  function sleep(){
    original = true; showReal(true); for (const m of meshes) m.o.visible = false;
    ST.lbls.forEach(L => { L.dead = false; }); ST.fps.forEach(f => { if ('_gc' in f){ f.color = f._gc; delete f._gc; } });
    Object.assign(sim, {stage:0, D:0, next:'', moving:false, fell:false, gone:0, back:false, check:0, lights:1}); sim.sw.fill(0); sim.emit.length = 0; homeAll(); upload(); heapClear();
  }
  function loose(i, delay, vx, vy, vz, wx, wy, wz, crush){
    if (stt[i] !== HOME) return; stt[i] = LOOSE; T0[i] = sim.t + delay; const a = i * 3; V[a] = vx; V[a + 1] = vy; V[a + 2] = vz; W[a] = wx; W[a + 1] = wy; W[a + 2] = wz; bnc[i] = 0; crushIt[i] = crush ? 1 : 0; sim.gone++; sim.moving = true;
  }
  /* smooth pseudo-random field, so neighbouring pieces lean the same way and a wall comes down as a wall */
  const field = (x, y, z, k) => Math.sin(x * .071 + k * 1.7) * Math.cos(z * .083 - k) + Math.sin((x + z) * .045 + y * .06 + k * 2.3) * .7;

  /* bring down every standing piece that passes `f`, starting at p and running outward at `speed` m/s */
  function bringDown(f, p, speed, lean){
    let cx = 0, cz = 0, n = 0; for (let i = 0; i < N; i++) if (stt[i] === HOME && f(i)){ cx += C[i * 3]; cz += C[i * 3 + 2]; n++; } if (!n) return; cx /= n; cz /= n;
    const jit = {};
    for (let i = 0; i < N; i++){
      if (stt[i] !== HOME || !f(i)) continue; const a = i * 3, x = C[a], y = C[a + 1], z = C[a + 2], c = colOf[i], j = jit[c] != null ? jit[c] : (jit[c] = R() * .16), h = y / TOP;
      const t0 = Math.hypot(x - p.x, z - p.z) / speed + j;
      let ox = x - cx, oz = z - cz; const l = Math.hypot(ox, oz) || 1, edge = smooth(.45, 1, Math.max(Math.abs(x) / HX, Math.abs(z) / HZ)); ox /= l; oz /= l;
      const lv = (1.2 + 5.5 * edge) * h * lean + rr(-.5, .5), f1 = field(x, y, z, 1), f2 = field(x, y, z, 2);
      loose(i, t0 + layer[i] * .035 + R() * .05, ox * lv + f1 * .7, 0, oz * lv + f2 * .7, (oz * edge * .34 + f2 * .11) * lean, f1 * .06, (-ox * edge * .34 - f1 * .11) * lean, layer[i] === 0 || (layer[i] === 1 && R() < .6));
    }
  }
  /* knock out what a foot, a belly or a bottom touches */
  function smash(p, r, force, dx, dz){
    let n = 0;
    for (let i = 0; i < N; i++){
      if (stt[i] !== HOME) continue; const a = i * 3, x = C[a] - p.x, y = (C[a + 1] - p.y) * .8, z = C[a + 2] - p.z, e = Math.min(E[a], E[a + 2]) * .5, d = Math.hypot(x, y, z); if (d - e > r) continue;
      const l = d || 1, f = force * rr(.55, 1.1);
      loose(i, R() * .05, (x / l * .7 + dx) * f, Math.abs(y / l) * f * .3 + rr(1, 5), (z / l * .7 + dz) * f, rr(-1.6, 1.6), rr(-.8, .8), rr(-1.6, 1.6), R() < .45); n++;
    }
    if (n) sim.check = sim.t + .16;
    return n;
  }
  /* pieces whose piece underneath has gone: some hang on to their neighbours, the rest follow */
  function supports(){
    let n = 0;
    for (let i = 0; i < N; i++){
      if (stt[i] !== HOME || below[i] < 0 || stt[below[i]] === HOME) continue;
      let s = 0; for (let k = 0; k < 4; k++){ const j = side4[i * 4 + k]; if (j >= 0 && stt[j] === HOME && (below[j] < 0 || stt[below[j]] === HOME)) s++; }
      if (s >= 2 && R() < .72) continue;
      loose(i, rr(.05, .5), rr(-.6, .6), 0, rr(-.6, .6), rr(-.25, .25), 0, rr(-.25, .25), false); n++;
    }
    if (n) sim.check = sim.t + .3;
  }
  function outer(i){   /* the point of a piece on the facade, and which way it faces */
    const a = i * 3, y = C[a + 1], t = tiers.find(q => q[2] >= y) || tiers[tiers.length - 1], fx = Math.abs(C[a]) / t[0], fz = Math.abs(C[a + 2]) / t[1];
    return fx > fz ? {x:Math.sign(C[a]) * (t[0] + .6), z:C[a + 2] + rr(-1, 1) * E[a + 2], y:y + rr(-1, 1) * E[a + 1], nx:Math.sign(C[a]), nz:0} : {x:C[a] + rr(-1, 1) * E[a], z:Math.sign(C[a + 2]) * (t[1] + .6), y:y + rr(-1, 1) * E[a + 1], nx:0, nz:Math.sign(C[a + 2])};
  }

  /* ---------- the heap: a height map that grows where pieces land ---------- */
  yield;
  const HN = pick(26, 40, 50), HM = pick(22, 34, 44), HW = HX * 2 + 30, HD = HZ * 2 + 30, hp = new Float32Array(HN * HM), hs = new Float32Array(HN * HM), hNoise = new Float32Array(HN * HM), hJx = new Float32Array(HN * HM), hJz = new Float32Array(HN * HM);
  const cw = HW / (HN - 1), cd = HD / (HM - 1), HZ0 = 3;   /* HZ0: the heap reaches a little further out at the front, where the columns fall */
  for (let k = 0; k < hNoise.length; k++){ hNoise[k] = rs() * 1.5 - .6; hJx[k] = (rs() - .5) * cw * .7; hJz[k] = (rs() - .5) * cd * .7; }
  function heap(x, z){
    const u = x / cw + (HN - 1) / 2, v = (z - HZ0) / cd + (HM - 1) / 2; if (u < 0 || v < 0 || u >= HN - 1 || v >= HM - 1) return 0;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * HN + i; return (hs[k] * (1 - a) + hs[k + 1] * a) * (1 - b) + (hs[k + HN] * (1 - a) + hs[k + HN + 1] * a) * b;
  }
  function heapAdd(x, z, vol){
    const u = Math.round(x / cw + (HN - 1) / 2), v = Math.round((z - HZ0) / cd + (HM - 1) / 2);
    for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++){ const i = u + p, j = v + q; if (i < 1 || j < 1 || i >= HN - 1 || j >= HM - 1) continue; hp[j * HN + i] = Math.min(8.5, hp[j * HN + i] + vol / (cw * cd) * [.16, .06, .012][Math.max(Math.abs(p), Math.abs(q))]); }
    sim.heapOn = sim.t + 2; heapMesh.visible = true;
  }
  const heapGeo = new THREE.BufferGeometry(), hPos = new Float32Array(HN * HM * 3), hUv = new Float32Array(HN * HM * 2), hIx = [];
  for (let j = 0; j < HM; j++) for (let i = 0; i < HN; i++){ const k = j * HN + i; hPos[k * 3] = (i - (HN - 1) / 2) * cw + hJx[k]; hPos[k * 3 + 1] = -2; hPos[k * 3 + 2] = (j - (HM - 1) / 2) * cd + HZ0 + hJz[k]; hUv[k * 2] = hPos[k * 3] / 13; hUv[k * 2 + 1] = hPos[k * 3 + 2] / 13; if (i < HN - 1 && j < HM - 1){ if ((i + j) % 2) hIx.push(k, k + HN, k + 1, k + 1, k + HN, k + HN + 1); else hIx.push(k, k + HN, k + HN + 1, k, k + HN + 1, k + 1); } }
  heapGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3)); heapGeo.setAttribute('uv', new THREE.BufferAttribute(hUv, 2)); heapGeo.setIndex(hIx); heapGeo.computeVertexNormals();
  const heapMesh = new THREE.Mesh(heapGeo, M('#ffffff', {map:rubbleTex, roughness:1, side:THREE.DoubleSide})); heapMesh.frustumCulled = false; heapMesh.userData.xp = true; heapMesh.castShadow = heapMesh.receiveShadow = true; heapMesh.visible = false; root.add(heapMesh);
  function heapTick(h){
    if (sim.t > sim.heapOn && !sim.back) return;
    const back = sim.back ? Math.max(0, 1 - h * 1.7) : 1;
    for (let j = 1; j < HM - 1; j++) for (let i = 1; i < HN - 1; i++){
      const k = j * HN + i; if (back < 1){ hp[k] *= back; hs[k] = hp[k]; continue; }
      for (const n of [k + 1, k + HN]){ const d = hp[k] - hp[n], m = cw * .62; if (d > m){ hp[k] -= (d - m) * .24; hp[n] += (d - m) * .24; } else if (d < -m){ hp[k] += (-d - m) * .24; hp[n] -= (-d - m) * .24; } }
      hs[k] += (hp[k] - hs[k]) * Math.min(1, h * 6);
    }
    for (let k = 0; k < HN * HM; k++){ const v = hs[k]; hPos[k * 3 + 1] = v < .12 ? -2 : ground(hPos[k * 3], hPos[k * 3 + 2]) + v + hNoise[k] * Math.min(1, v * .8); }
    heapGeo.attributes.position.needsUpdate = true; heapGeo.computeVertexNormals();
  }
  function heapClear(){ hp.fill(0); hs.fill(0); for (let k = 0; k < HN * HM; k++) hPos[k * 3 + 1] = -2; heapGeo.attributes.position.needsUpdate = true; heapMesh.visible = false; }

  yield;
  /* ---------- small pieces ---------- */
  const uvBox = (g, f) => { const n = g.attributes.position.count, u = new Float32Array(n * 2), p = g.attributes.position; for (let i = 0; i < n; i++){ const q = f(p.getX(i), p.getY(i), p.getZ(i), i); u[i * 2] = q[0]; u[i * 2 + 1] = q[1]; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; };
  const sheet = (q, u, v) => [(q % 2) * .5 + .015 + (u - Math.floor(u)) * .47, (q < 2 ? .5 : 0) + .015 + (v - Math.floor(v)) * .47];   /* q: 0 tiles, 1 window, 2 concrete, 3 plaster */
  function jagged(sx, sz, th, seed, top, rest, bars){   /* an irregular flat piece: a broken outline with thickness */
    const rn = mkRng(seed), n = 8, A = [], pos = [], uv = [], push = (a, b, c, q) => { for (const p of [a, b, c]){ pos.push(p[0], p[1], p[2]); uv.push(...(q === top && top === 1 ? sheet(1, .5 + p[0] / sx * .49, .5 - p[2] / sz * .49) : sheet(q, p[0] / 3 + p[1] * .3 + .5, p[2] / 3 + .5))); } };
    for (let k = 0; k < n; k++){ const a = k / n * 6.283 + rn() * .5, m = .72 + rn() * .3, e = Math.min(1 / Math.max(.05, Math.abs(Math.cos(a))), 1 / Math.max(.05, Math.abs(Math.sin(a)))); A.push([Math.cos(a) * e * m * sx / 2, Math.sin(a) * e * m * sz / 2]); }
    for (let k = 0; k < n; k++){ const a = A[k], b = A[(k + 1) % n], y = th / 2; push([0, y, 0], [b[0], y, b[1]], [a[0], y, a[1]], top); push([0, -y, 0], [a[0], -y, a[1]], [b[0], -y, b[1]], rest); push([a[0], y, a[1]], [b[0], y, b[1]], [b[0], -y, b[1]], rest); push([a[0], y, a[1]], [b[0], -y, b[1]], [a[0], -y, a[1]], rest); }
    for (let k = 0; k < (bars || 0); k++){ const a = rn() * 6.283, g = rodGeo(.05, .05, [Math.cos(a) * sx * .3, 0, Math.sin(a) * sz * .3], [Math.cos(a) * sx * .72, rr(-.1, .5), Math.sin(a) * sz * .72], 3).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++){ pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(...sheet(0, .02, .5)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  }
  const tileG = (() => { const g = new THREE.PlaneGeometry(2.3, 2, 10, 2).rotateX(-Math.PI / 2).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.abs(Math.sin((p.getX(i) / 2.3 + .5) * Math.PI * 2.5)) * .34 + (p.getZ(i) > .5 ? .1 : 0)); g.computeVertexNormals(); return uvBox(g, (x, y, z) => sheet(0, .5 + x / 2.4, .5 + z / 2.1)); })();
  const chunkG = (() => { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, seen = {}, rn = mkRng(12); for (let i = 0; i < p.count; i++){ const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(), m = seen[k] || (seen[k] = [.7 + rn() * .5, .5 + rn() * .4, .7 + rn() * .5]); p.setXYZ(i, p.getX(i) * m[0], p.getY(i) * m[1], p.getZ(i) * m[2]); } g.computeVertexNormals(); return uvBox(g, (x, y, z, i) => sheet(((i / 3) | 0) % 5 < 2 ? 3 : 2, x * .4 + .5, z * .4 + y * .2 + .5)); })();
  const bitsMat = M('#ffffff', {map:bitsTex, side:THREE.DoubleSide, roughness:.92});
  const glassG = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, -.35, .55, 0, -.2, .05, 0, .6], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return g; })();
  const kinds = {};
  function kind(name, geo, mat, n, o){
    const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.userData.xp = true; im.castShadow = !!o.shadow && Q > 0 && !TOUCH; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceMatrix.array.fill(0);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); im.visible = false; root.add(im);
    kinds[name] = Object.assign({im, n, i:0, live:0, any:false, p:new Float32Array(n * 3), v:new Float32Array(n * 3), q:new Float32Array(n * 4), w:new Float32Array(n * 3), s:new Float32Array(n), st:new Uint8Array(n), b:new Uint8Array(n), g:15, drag:.05, bounce:.32, lift:.2, flat:.5}, o);
  }
  kind('tile', tileG, bitsMat, pick(110, 300, 480), {shadow:1, drag:.12, lift:.2, flat:.6});
  kind('panel', jagged(3.6, 3.4, .5, 21, 1, 3), bitsMat, pick(50, 130, 210), {shadow:1, lift:.3, flat:.62});
  kind('slab', jagged(4.2, 3.2, .7, 33, 2, 2, 5), bitsMat, pick(36, 90, 150), {shadow:1, lift:.4, flat:.5, bounce:.2});
  kind('chunk', chunkG, bitsMat, pick(170, 460, 760), {shadow:1, lift:.45, flat:0, bounce:.36});
  kind('glass', glassG, new THREE.MeshPhongMaterial({color:'#a9cfe0', specular:'#ffffff', shininess:70, side:THREE.DoubleSide, transparent:true, opacity:.82}), pick(90, 260, 460), {g:16, drag:.35, bounce:.25, lift:.05, flat:.8, ttl:1});
  kind('book', new THREE.BoxGeometry(1.15, .34, .85), M('#ffffff', {roughness:.8}), pick(24, 80, 130), {lift:.17, flat:.8, drag:.1});
  kind('paper', new THREE.PlaneGeometry(.95, 1.25).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({color:'#ffffff', side:THREE.DoubleSide, emissive:'#5a564c'}), pick(40, 130, 220), {g:3.2, drag:1.5, bounce:0, lift:.06, flat:1, flutter:1});
  const _c = new THREE.Color(), BOOK = ['#a8322a', '#2f6f8f', '#d9a441', '#4b7a45', '#6a4a86', '#8a5a3a'];
  function bit(name, x, y, z, vx, vy, vz, s){
    const k = kinds[name]; let i = -1;
    for (let t = 0; t < 12; t++){ const j = (k.i + t) % k.n; if (!k.st[j]){ i = j; break; } }
    if (i < 0){ for (let t = 0; t < 12; t++){ const j = (k.i + t) % k.n; if (k.st[j] === 2 && R() < .5){ i = j; break; } } if (i < 0){ k.i = (k.i + 5) % k.n; return; } }
    k.i = (i + 1) % k.n; const a = i * 3, b = i * 4; k.p[a] = x; k.p[a + 1] = y; k.p[a + 2] = z; k.v[a] = vx; k.v[a + 1] = vy; k.v[a + 2] = vz; const w = name === 'chunk' ? 7 : 5; k.w[a] = rr(-w, w); k.w[a + 1] = rr(-w, w); k.w[a + 2] = rr(-w, w);
    const q = [R() - .5, R() - .5, R() - .5, R() - .5], l = Math.hypot(...q) || 1; for (let j = 0; j < 4; j++) k.q[b + j] = q[j] / l;
    k.s[i] = s; k.st[i] = 1; k.b[i] = 0; k.any = true; k.im.visible = true;
    const v = rr(.8, 1.12); if (name === 'book') _c.set(BOOK[(R() * BOOK.length) | 0]); else _c.setRGB(v, v * rr(.95, 1), v * rr(.9, 1)); k.im.instanceColor.setXYZ(i, _c.r, _c.g, _c.b); k.im.instanceColor.needsUpdate = true;
  }
  function bitsTick(h){
    for (const name in kinds){
      const k = kinds[name]; if (!k.any && !sim.back) continue;
      const M4 = k.im.instanceMatrix.array; let live = 0, seen = 0; const dr = Math.exp(-k.drag * h);
      for (let i = 0; i < k.n; i++){
        const st = k.st[i]; if (!st) continue; seen++;
        const a = i * 3, b = i * 4;
        if (st === 2 && !sim.back) continue; live++;
        if (st === 1){
          k.v[a + 1] -= k.g * h; k.v[a] *= dr; k.v[a + 1] *= dr; k.v[a + 2] *= dr;
          if (k.flutter){ const f = sim.t * 3 + i; k.v[a] += Math.sin(f) * 9 * h; k.v[a + 2] += Math.cos(f * .8) * 9 * h; }
          k.p[a] += k.v[a] * h; k.p[a + 1] += k.v[a + 1] * h; k.p[a + 2] += k.v[a + 2] * h;
          const wx = k.w[a], wy = k.w[a + 1], wz = k.w[a + 2], hh = h * .5, x = k.q[b], y = k.q[b + 1], z = k.q[b + 2], w = k.q[b + 3];
          let nx = x + hh * (wx * w + wy * z - wz * y), ny = y + hh * (wy * w + wz * x - wx * z), nz = z + hh * (wz * w + wx * y - wy * x), nq = w + hh * (-wx * x - wy * y - wz * z);
          const g = ground(k.p[a], k.p[a + 2]) + heap(k.p[a], k.p[a + 2]) + k.lift * k.s[i];
          if (k.p[a + 1] < g && k.v[a + 1] < 0){
            k.p[a + 1] = g; const hit = -k.v[a + 1]; k.v[a + 1] = hit * k.bounce; k.v[a] *= .62; k.v[a + 2] *= .62; k.b[i]++;
            k.w[a] = k.v[a + 2] * 1.1 + rr(-1, 1); k.w[a + 2] = -k.v[a] * 1.1 + rr(-1, 1); k.w[a + 1] *= .5;
            if (k.flat){ /* flat pieces lie down */ const t = k.flat, yw = Math.atan2(ny, nq), ty = Math.sin(yw), tw = Math.cos(yw), tx = rr(-.13, .13), tz = rr(-.13, .13); nx = lerp(nx, tx, t); ny = lerp(ny, ty, t); nz = lerp(nz, tz, t); nq = lerp(nq, tw, t); }
            if (hit < 2.2 || k.b[i] > 5){ k.st[i] = 2; k.p[a + 1] -= k.lift * k.s[i] * .35; }
          }
          const l = 1 / (Math.hypot(nx, ny, nz, nq) || 1); k.q[b] = nx * l; k.q[b + 1] = ny * l; k.q[b + 2] = nz * l; k.q[b + 3] = nq * l;
        }
        if (sim.back){ k.s[i] -= h * (1.1 + (i % 7) * .16); if (k.s[i] <= .02){ k.s[i] = 0; k.st[i] = 0; } }
        const x = k.q[b], y = k.q[b + 1], z = k.q[b + 2], w = k.q[b + 3], s = k.s[i], o = i * 16;
        M4[o] = (1 - 2 * (y * y + z * z)) * s; M4[o + 1] = 2 * (x * y + z * w) * s; M4[o + 2] = 2 * (x * z - y * w) * s; M4[o + 4] = 2 * (x * y - z * w) * s; M4[o + 5] = (1 - 2 * (x * x + z * z)) * s; M4[o + 6] = 2 * (y * z + x * w) * s;
        M4[o + 8] = 2 * (x * z + y * w) * s; M4[o + 9] = 2 * (y * z - x * w) * s; M4[o + 10] = (1 - 2 * (x * x + y * y)) * s; M4[o + 12] = k.p[a]; M4[o + 13] = k.p[a + 1]; M4[o + 14] = k.p[a + 2]; M4[o + 15] = 1;
      }
      k.live = live; if (live) k.im.instanceMatrix.needsUpdate = true; k.any = live > 0; if (!seen) k.im.visible = false;
    }
  }
  function bitsClear(){ for (const n in kinds){ const k = kinds[n]; k.st.fill(0); k.im.instanceMatrix.array.fill(0); k.im.instanceMatrix.needsUpdate = true; k.im.visible = false; k.any = false; } }

  /* a big piece breaks up where it is */
  const RATE = pick(.32, .7, 1); let fxK = 1;
  const cnt = v => { v *= RATE * fxK; return (v | 0) + (R() < v % 1 ? 1 : 0); };
  function shatter(i, energy){
    const a = i * 3, x = P[a], y = P[a + 1], z = P[a + 2], ex = E[a], ey = E[a + 1], ez = E[a + 2], l = Math.hypot(x, z) || 1, ox = x / l, oz = z / l, edge = smooth(.35, 1, Math.max(Math.abs(x) / HX, Math.abs(z) / HZ));
    const at = (n, k, s0, s1) => { for (let q = cnt(k); q > 0; q--){ const o = rr(1, 7) * energy * (.35 + edge); bit(n, x + rr(-ex, ex), Math.max(y + rr(-ey, ey), ground(x, z) + .5), z + rr(-ez, ez), V[a] * .4 + ox * o + rr(-3.5, 3.5), rr(1.5, 9) * energy, V[a + 2] * .4 + oz * o + rr(-3.5, 3.5), rr(s0, s1)); } };
    if (isRoof[i]) at('tile', 5.5, .8, 1.35); if (isWall[i]) at('panel', 1.5, .75, 1.3);
    at('chunk', 2.7, .45, 1.5); at('slab', .5, .8, 1.35); at('book', layer[i] > 0 && layer[i] < DIM[1] - 2 ? .7 : 0, .8, 1.4); at('paper', .8, .8, 1.4);
  }

  yield;
  /* ---------- one step of the building ---------- */
  function cellsTick(h){
    if (sim.check && sim.t > sim.check){ sim.check = 0; supports(); }
    /* the whole block wobbles on its foundations after a hit */
    const s = sim.sw; for (let k = 0; k < 2; k++){ s[k + 2] += (-s[k] * 46 - s[k + 2] * 2.1) * h; s[k] += s[k + 2] * h; } U.sway.value.set(s[0], s[1]);
    let thuds = 0;
    for (let i = 0; i < N; i++){
      if (crkTo[i] > crk[i] && sim.t > crkT[i]) crk[i] = Math.min(crkTo[i], crk[i] + h * 2.4);
      dim[i] = sim.lights;
      const st = stt[i]; if (st !== LOOSE || sim.t < T0[i]) continue;
      const a = i * 3; K1[i] += h;
      if (crushIt[i] === 1 && layer[i] < 2){ crush(i, .8); continue; }
      V[a + 1] -= 14.5 * h;
      if (sim.bodyPush){ const b = sim.bodyPush, dx = P[a] - b.x, dz = P[a + 2] - b.z, d = Math.hypot(dx, dz) || 1; if (d < b.r + 3 && P[a + 1] < b.y + 30 && P[a + 1] > b.y - 4){ const k = (b.r + 3 - d) * 5 * h; V[a] += dx / d * k * 6; V[a + 2] += dz / d * k * 6; } }
      P[a] += V[a] * h; P[a + 1] += V[a + 1] * h; P[a + 2] += V[a + 2] * h; spin(i, W[a], W[a + 1], W[a + 2], h);
      const g = ground(P[a], P[a + 2]) + heap(P[a], P[a + 2]), low = E[a + 1] * .62;
      if (P[a + 1] - low < g && V[a + 1] < 0){
        const hit = -V[a + 1]; thuds++;
        if (!bnc[i] && (crushIt[i] || R() < (isRoof[i] ? .5 : .74))){ crush(i, Math.min(1.35, .35 + hit / 24)); continue; }
        if (!bnc[i]){ shatterLite(i, hit); }
        P[a + 1] = g + low; V[a + 1] = hit * .16; const l = Math.hypot(P[a], P[a + 2]) || 1; V[a] = V[a] * .55 + P[a] / l * hit * .1; V[a + 2] = V[a + 2] * .55 + P[a + 2] / l * hit * .1;
        W[a] = W[a] * .5 + V[a + 2] * .16 + rr(-.35, .35); W[a + 2] = W[a + 2] * .5 - V[a] * .16 + rr(-.35, .35); W[a + 1] *= .5; bnc[i]++;
        if (bnc[i] > 3 || hit < 2.5){ stt[i] = REST; heapAdd(P[a], P[a + 2], E[a] * E[a + 1] * E[a + 2] * 1.6); P[a + 1] = g + low * rr(.1, .55); }
      }
    }
    if (thuds) sim.thuds = (sim.thuds || 0) + thuds;
  }
  function crush(i, e){
    const a = i * 3; stt[i] = DEAD; sc[i] = 0; shatter(i, e); heapAdd(P[a], P[a + 2], E[a] * E[a + 1] * E[a + 2] * 3.1);
    if (R() < pick(.3, .36, .42)){ const l = Math.hypot(P[a], P[a + 2]) || 1; dust(P[a], P[a + 1], P[a + 2], P[a] / l * rr(2, 10), rr(2, 8), P[a + 2] / l * rr(2, 10), rr(5, 8), rr(13, 21), rr(2.2, 4.2), rr(.32, .55), 1.5, rr(.6, 1.6), R() < .3 ? 1 : 0); }
  }
  function shatterLite(i, hit){ const a = i * 3, n = cnt(2.5); for (let q = 0; q < n; q++) bit(isRoof[i] ? 'tile' : 'chunk', P[a] + rr(-E[a], E[a]), P[a + 1], P[a + 2] + rr(-E[a + 2], E[a + 2]), rr(-7, 7), rr(2, 8), rr(-7, 7), rr(.5, 1.2)); if (R() < .6) dust(P[a], P[a + 1] - E[a + 1] * .5, P[a + 2], rr(-6, 6), rr(1, 4), rr(-6, 6), 5, rr(13, 20), rr(2.5, 4.5), .55, 1.6, .8, 0); }

  /* ---------- the three stages. D is how much A3 has taken; each stage also needs a little time, so it never goes in one touch ---------- */
  function hitA3(p, power, kd){
    if (sim.back || !ready) return; wake(); sim.D += power;
    const l = Math.hypot(p.x, p.z) || 1, k = Math.min(1, power * 1.6); sim.sw[2] -= p.x / l * 9 * k; sim.sw[3] -= p.z / l * 9 * k;
    if (sim.stage === 0){ sim.stage = 1; sim.tStage = sim.t; crackOpen(p); }
    if (sim.stage === 1 && sim.D >= .8 && !sim.next){ sim.next = 'wing'; sim.nextT = Math.max(sim.t + .35, sim.tStage + 1.1); sim.nextP = {x:p.x, z:p.z}; }
    if (sim.stage === 2 && sim.D >= 1.75 && !sim.next){ sim.next = 'all'; sim.nextT = Math.max(sim.t + .12, sim.tStage + 2.4); sim.nextP = {x:p.x, z:p.z}; }
  }
  function crackOpen(p){
    snd.crack(); shake(.9);
    for (let i = 0; i < N; i++){
      if (stt[i] !== HOME) continue; const a = i * 3, d = Math.hypot(C[a] - p.x, (C[a + 1] - (p.y || 10)) * .7, C[a + 2] - p.z); crkTo[i] = clamp(1.3 - d / 62, .22, 1); crkT[i] = sim.t + d / 95;
      const j = smooth(48, 0, d); if (j > .05){ const o = outer(i); P[a] = C[a] + o.nx * j * rr(.1, .85); P[a + 2] = C[a + 2] + o.nz * j * rr(.1, .85); P[a + 1] = C[a + 1] - j * R() * .5; spin(i, rr(-.05, .05) * j, rr(-.03, .03) * j, rr(-.05, .05) * j, 1); }
    }
    breakWindows(p, 46, 90);
    sim.emit.push({t1:sim.t + 2.4, rate:pick(16, 40, 64), acc:0, f(){ tileFall(p, 60); }}, {t1:sim.t + 1.2, rate:pick(5, 10, 16), acc:0, f(){ const i = (R() * N) | 0; if (stt[i] === HOME && isWall[i]){ const o = outer(i); dust(o.x, o.y, o.z, o.nx * rr(2, 6), rr(-1, 1), o.nz * rr(2, 6), 2, rr(6, 11), rr(1.6, 3), .55, 1.8, -.3, 0); } }});
  }
  function tileFall(p, far){   /* loose tiles slide down the roof and off the eaves */
    for (let t = 0; t < 14; t++){ const i = (R() * N) | 0; if (!isRoof[i] || stt[i] !== HOME) continue; const a = i * 3; if (Math.hypot(C[a] - p.x, C[a + 2] - p.z) > far) continue; const o = outer(i); bit('tile', o.x + o.nx * rr(2, 6), C[a + 1] + E[a + 1] * .3, o.z + o.nz * rr(2, 6), o.nx * rr(3, 8), rr(-1, 2.5), o.nz * rr(3, 8), rr(.7, 1.15)); return; }
  }
  function breakWindows(p, r, speed){
    let n = 0;
    for (let i = 0; i < N; i++){ if (!isWall[i] || brk[i] || stt[i] !== HOME) continue; const a = i * 3, d = Math.hypot(C[a] - p.x, C[a + 2] - p.z); if (d > r) continue; brk[i] = .4; n++; const t = sim.t + d / speed; sim.emit.push({t0:t, t1:t, once:true, f(){ if (stt[i] !== HOME) return; brk[i] = 1; G.score.win += 6; for (let q = cnt(5); q > 0; q--){ const o = outer(i); bit('glass', o.x, o.y, o.z, o.nx * rr(4, 13) + rr(-2, 2), rr(-1, 5), o.nz * rr(4, 13) + rr(-2, 2), rr(.7, 1.7)); } if (R() < .25) snd.glass(.5); }}); }
    if (n) snd.glass(1);
    return n;
  }
  function wingDown(p){
    sim.stage = 2; sim.tStage = sim.t; sim.next = ''; const s = sim.wing = Math.abs(p.x) > 3 ? Math.sign(p.x) : (R() < .5 ? -1 : 1);
    bringDown(i => C[i * 3] * s > 5 + field(0, C[i * 3 + 1], C[i * 3 + 2], 3) * 3.5, {x:s * HX, z:p.z}, 40, 1);
    sim.emit.push({t1:sim.t + 2.6, rate:pick(7, 16, 26), acc:0, f(){ surge(s * HX * .55, 0, HX * .55, HZ); }}, {t0:sim.t + .5, t1:sim.t + 4.5, rate:pick(3, 6, 9), acc:0, f(){ plume(s * HX * .5, 0, HX * .45, HZ * .8); }});
    for (let i = 0; i < N; i++) if (stt[i] === HOME){ crkTo[i] = Math.max(crkTo[i], .75); }
    breakWindows({x:0, z:0}, 90, 60); snd.collapse(.8); slowmo(.4, .7); shake(1.6); sim.lightsOut = sim.t + .3; mapGrey(); say('一边塌了！');
  }
  function allDown(p){
    sim.stage = 3; sim.tStage = sim.tDown = sim.t; sim.next = '';
    bringDown(() => true, p, 170, 1.15);
    sim.emit.push({t1:sim.t + 3.4, rate:pick(11, 26, 44), acc:0, f(){ surge(0, 0, HX, HZ); }}, {t0:sim.t + .6, t1:sim.t + 6.5, rate:pick(4, 8, 13), acc:0, f(){ plume(0, 0, HX * .75, HZ * .75); }}, {t0:sim.t + 2, t1:sim.t + 14, rate:pick(1, 2, 3), acc:0, f(){ const x = rr(-HX, HX), z = rr(-HZ, HZ); dust(x, heap(x, z), z, rr(-1, 1), rr(.5, 2), rr(-1, 1), 6, rr(16, 26), rr(5, 9), .26, .8, .5, 0); }});
    snd.collapse(1.2); slowmo(.42, .55); shake(2.4); sim.up = 1; ST.lbls.forEach(L => { L.dead = true; }); G.score.a3 = 1; sim.fell = false;
  }
  function mapGrey(){ ST.fps.forEach(f => { if (!('_gc' in f)) f._gc = f.color; f.color = '#8d857a'; }); }
  /* dust racing out along the ground from the foot of the walls, and dust climbing above them */
  function surge(cx, cz, hx, hz){
    const a = R() * 4 | 0, t = rr(-1, 1), x = cx + (a < 2 ? (a ? 1 : -1) * hx : t * hx), z = cz + (a < 2 ? t * hz : (a === 2 ? 1 : -1) * hz), nx = a < 2 ? (a ? 1 : -1) : t * .4, nz = a < 2 ? t * .4 : (a === 2 ? 1 : -1), v = rr(22, 44);
    dust(x, ground(x, z) + rr(1, 4), z, nx * v, rr(0, 2), nz * v, rr(5, 9), rr(16, 26), rr(3.2, 5.6), rr(.42, .68), 1.35, rr(.1, .5), 0);
  }
  function plume(cx, cz, hx, hz){ const x = cx + rr(-1, 1) * hx, z = cz + rr(-1, 1) * hz; dust(x, rr(4, 14), z, rr(-3, 3), rr(9, 19), rr(-3, 3), rr(7, 12), rr(22, 36), rr(4, 7.5), rr(.2, .38), .75, rr(.8, 1.8), R() < .25 ? 1 : 0); }

  /* ---------- everything flies home ---------- */
  function goHome(){
    if (sim.back || original) return; sim.back = true; sim.backT = sim.t; sim.next = ''; sim.emit.length = 0; snd.rebuild();
    for (let i = 0; i < N; i++){
      const a = i * 3, b = i * 8; bk[b] = P[a]; bk[b + 1] = P[a + 1]; bk[b + 2] = P[a + 2]; bk[b + 3] = O[i * 4]; bk[b + 4] = O[i * 4 + 1]; bk[b + 5] = O[i * 4 + 2]; bk[b + 6] = O[i * 4 + 3]; bk[b + 7] = sc[i];
      T0[i] = sim.t + layer[i] * .27 + R() * .45; if (stt[i] === DEAD) bk[b + 1] = ground(P[a], P[a + 2]) + heap(P[a], P[a + 2]) * .5; stt[i] = BACK;
    }
    trees.back = true; for (const t of trees.list){ t.t = 0; t.rev = true; t.wait = R() * 1.2; }
  }
  function backTick(){
    let left = 0; sim.lights = Math.min(1, (sim.t - sim.backT) / 3.2);
    for (let i = 0; i < N; i++){
      const a = i * 3, b = i * 8, k = clamp((sim.t - T0[i]) / .85, 0, 1), e = k <= 0 ? 0 : backOut(k); if (k < 1) left++; else if (stt[i] !== HOME){ stt[i] = HOME; }
      for (let q = 0; q < 3; q++) P[a + q] = lerp(bk[b + q], C[a + q], e); P[a + 1] += Math.sin(k * Math.PI) * 5;
      const s = bk[b + 6] < 0 ? -1 : 1; let x = lerp(bk[b + 3] * s, 0, k), y = lerp(bk[b + 4] * s, 0, k), z = lerp(bk[b + 5] * s, 0, k), w = lerp(bk[b + 6] * s, 1, k); const l = 1 / (Math.hypot(x, y, z, w) || 1); O[i * 4] = x * l; O[i * 4 + 1] = y * l; O[i * 4 + 2] = z * l; O[i * 4 + 3] = w * l;
      sc[i] = lerp(bk[b + 7], 1, Math.min(1, k * 1.6)); dim[i] = sim.lights; crk[i] *= .93; brk[i] = k > .6 ? 0 : brk[i]; crkTo[i] = 0;
    }
    if (!left && sim.t - sim.backT > 3){ sleep(); bitsClear(); snd.done(); toast('A3 自己长回来了', '同学们当没看见，继续上课', 2600); for (let k = 0; k < pick(8, 16, 24); k++) surge(0, 0, HX, HZ); treesClear(); }
  }

  /* ====================================================================================================================
     4. dust: one draw call, moved by the shader
     ==================================================================================================================== */
  yield;
  const DN = Math.round(pick(90, 210, 380) * (TOUCH ? .7 : 1)), THIN = TOUCH ? .66 : .6, DA = {a:4, b:4, c:4, d:4}, dGeo = new THREE.InstancedBufferGeometry(), dAt = {};
  dGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); dGeo.setIndex([0, 1, 2, 0, 2, 3]); dGeo.instanceCount = DN;
  for (const k in DA){ dAt[k] = new THREE.InstancedBufferAttribute(new Float32Array(DN * 4), 4); dAt[k].setUsage(THREE.DynamicDrawUsage); dGeo.setAttribute('d' + k, dAt[k]); }
  for (let i = 0; i < DN; i++) dAt.a.setW(i, -999);
  const dU = {t:{value:0}, noise:{value:cloudTex}, sunV:{value:new THREE.Vector3()}, lit:{value:new THREE.Color()}, shade:{value:new THREE.Color()}, him:{value:new THREE.Vector4(0, 0, 0, 1)}};
  const dMat = new THREE.ShaderMaterial({uniforms:dU, transparent:true, depthWrite:false, vertexShader:`
    attribute vec4 da, db, dc, dd;   /* start + birth | velocity + life | size0, size1, alpha, seed | drag, rise, ground y, tint */
    uniform float t; uniform vec4 him; varying vec2 vUv; varying vec4 vI; varying float vY; varying float vRot; varying float vTint; varying vec3 vG;
    void main(){
      float age = t - da.w, k = age / db.w; vUv = position.xy; vI = vec4(0.0);
      if (k < 0.0 || k >= 1.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec3 p = da.xyz + db.xyz * (1.0 - exp(-dd.x * age)) / dd.x; p.y += dd.y * age;
      float s = mix(dc.x, dc.y, 1.0 - pow(1.0 - k, 2.6)); p.y = max(p.y, dd.z + s * .22);
      vRot = dc.w * 6.283 + age * (dc.w - .5) * .35; vec2 q = position.xy * s; q = vec2(q.x * cos(vRot) - q.y * sin(vRot), q.x * sin(vRot) + q.y * cos(vRot)); q.x *= 1.15;
      vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += q;
      vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vY = (p.y + q.y * up.y - dd.z) / (s * .34);
      float near = smoothstep(14.0, 52.0, -mv.z); vG = vec3((mv.xy / -mv.z - him.xy) * him.z, step(-mv.z, him.w));
      vI = vec4(dc.z * smoothstep(0.0, .06, k) * near, k, dc.w, s); vTint = dd.w; gl_Position = projectionMatrix * mv;
    }`, fragmentShader:`
    varying vec3 vG; uniform sampler2D noise; uniform vec3 sunV, lit, shade; uniform float t; varying vec2 vUv; varying vec4 vI; varying float vY; varying float vRot; varying float vTint;
    void main(){
      if (vI.x <= 0.0) discard; float r2 = dot(vUv, vUv); if (r2 > 1.0) discard;
      vec2 o = vec2(vI.z * 7.13, vI.z * 3.77), uv = vUv * .24 + o; float dr = vI.y * .1;
      vec2 warp = (texture2D(noise, vUv * .11 + o * 1.7).rg - .5) * .16;
      float a = texture2D(noise, uv + warp + vec2(dr, -dr)).r, b = texture2D(noise, vUv * .55 - o + warp * 1.6 - vec2(dr * 1.5, dr)).g, n = a * .68 + b * .32;
      float body = 1.0 - r2, dens = body * 1.18 - (1.0 - n) * (.62 + vI.y * .75), al = smoothstep(.0, .5, dens);
      al *= vI.x * (1.0 - smoothstep(.45, 1.0, vI.y)) * clamp(vY, 0.0, 1.0);
      al *= 1.0 - .72 * vG.z * (1.0 - smoothstep(.55, 1.25, length(vG.xy * vec2(1.25, .85))));   /* dust between the camera and him is thinner: the player never loses him */
      if (al < .006) discard;
      vec2 L = vec2(sunV.x * cos(vRot) + sunV.y * sin(vRot), -sunV.x * sin(vRot) + sunV.y * cos(vRot));
      float a2 = texture2D(noise, uv + warp + vec2(dr, -dr) + L * .035).r;
      float s = clamp(.46 + (a - a2) * 2.3 + dot(vUv, L) * .42 + sunV.z * .16, 0.0, 1.0);
      vec3 c = mix(shade, lit, s * s * (3.0 - 2.0 * s)); c *= mix(vec3(1.0), vec3(1.03, .91, .84), vTint);
      gl_FragColor = vec4(c, al);
      #include <tonemapping_fragment>
    }`});
  const dMesh = new THREE.Mesh(dGeo, dMat); dMesh.frustumCulled = false; dMesh.userData.xp = true; dMesh.renderOrder = 6; dMesh.visible = false; scene.add(dMesh);
  let dI = 0, dUntil = 0, dDirty = false;
  /* x, y, z in A3's frame (dustW: world) */
  function dustW(x, y, z, vx, vy, vz, s0, s1, life, al, drag, rise, tint, gy){
    const i = dI++ % DN; dAt.a.setXYZW(i, x, y, z, sim.t); dAt.b.setXYZW(i, vx, vy, vz, life); dAt.c.setXYZW(i, s0, s1, al, R()); dAt.d.setXYZW(i, Math.max(.05, drag), rise, gy, tint || 0); dUntil = Math.max(dUntil, sim.t + life); dDirty = true;
  }
  function dust(x, y, z, vx, vy, vz, s0, s1, life, al, drag, rise, tint){ const k = THIN * fxK; if (k < 1 && R() > k) return; if (TOUCH) al = Math.min(.8, al * (1.25 - .25 * k)); dustW(toX(x, z), F.y + y, toZ(x, z), vx * F.c + vz * F.s, vy, -vx * F.s + vz * F.c, s0, s1, life, al, drag, rise, tint, F.y + ground(x, z)); }
  function dustRing(x, z, n, v, s0, s1, life, al){ const g = groundAt(x, z); for (let k = 0; k < n; k++){ const a = (k + R()) / n * 6.283, c = Math.cos(a), s = Math.sin(a), w = v * rr(.7, 1.15), r = rr(3, 6); dustW(x + c * r, g + rr(.5, 2), z + s * r, c * w, rr(.3, 2.5), s * w, s0 * rr(.8, 1.2), s1 * rr(.8, 1.2), life * rr(.75, 1.2), al * rr(.7, 1), 1.9, rr(.1, .5), 0, g); } }
  const _v = new THREE.Vector3();
  function dustLook(){
    dU.t.value = sim.t; dMesh.visible = sim.t < dUntil || warm > 0; if (!dMesh.visible) return;
    if (dDirty){ dDirty = false; for (const k in dAt) dAt[k].needsUpdate = true; }
    _v.copy(cur.d).transformDirection(camera.matrixWorldInverse); dU.sunV.value.copy(_v);
    if (G.k > 4){ camera.updateMatrixWorld(); _v.set(nw.x, nw.y + 9 * G.k / BIG + 5, nw.z).applyMatrix4(camera.matrixWorldInverse); dU.him.value.set(_v.x / -_v.z, _v.y / -_v.z, -_v.z / 17, -_v.z + 4); } else dU.him.value.w = 0;
    const si = sun.intensity, hi2 = hemi.intensity;
    _c4.copy(sun.color); const lum = _c4.r * .4 + _c4.g * .45 + _c4.b * .15; _c4.lerp(_c.setScalar(lum), .62);   /* a low red sun would turn the cloud into a fireball */
    dU.lit.value.setRGB(.92, .85, .76).multiply(_c.copy(_c4).multiplyScalar(si * .72).add(_c2.copy(hemi.color).multiplyScalar(hi2 * .55)));
    dU.shade.value.setRGB(.74, .66, .58).multiply(_c.copy(hemi.color).multiplyScalar(hi2 * .5).add(_c2.copy(hemi.groundColor).multiplyScalar(hi2 * .42)).add(_c3.copy(_c4).multiplyScalar(si * .1)));
  }
  const _c2 = new THREE.Color(), _c3 = new THREE.Color(), _c4 = new THREE.Color();

  yield;
  /* ---------- rings, footprints, the crater ---------- */
  const ringTex = new THREE.CanvasTexture(cnv(256, g => { const q = g.createRadialGradient(128, 128, 70, 128, 128, 127); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.72, 'rgba(255,255,255,.35)'); q.addColorStop(.9, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); }));
  const rings = [], ringG = new THREE.PlaneGeometry(2, 2);
  for (let i = 0; i < 9; i++){ const m = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({color:'#ffffff', map:ringTex, side:THREE.DoubleSide, transparent:true, opacity:0, depthWrite:false, fog:false})); m.visible = false; m.frustumCulled = false; m.userData.xp = true; m.renderOrder = 7; scene.add(m); rings.push({m, t:1, dur:1}); }
  let ringI = 0;
  function ring(x, y, z, dir, r0, r1, dur, op, v, color){ const q = rings[ringI++ % rings.length]; Object.assign(q, {t:0, dur, r0, r1, op, v:v || 0, dir:dir || null, x, y, z}); q.m.material.color.set(color || '#ffffff'); if (dir) q.m.rotation.set(0, Math.atan2(dir.x, dir.z), 0); else q.m.rotation.set(Math.PI / 2, 0, 0); q.m.visible = true; }
  function ringsTick(h){ for (const q of rings){ if (!q.m.visible) continue; q.t += h / q.dur; if (q.t >= 1){ q.m.visible = false; continue; } const e = 1 - Math.pow(1 - q.t, 2.2), d = q.v * q.t * q.dur; q.m.position.set(q.x + (q.dir ? q.dir.x * d : 0), q.y, q.z + (q.dir ? q.dir.z * d : 0)); q.m.scale.setScalar(lerp(q.r0, q.r1, e)); q.m.material.opacity = q.op * (1 - q.t) * Math.min(1, q.t * 8); } }
  const decal = (tx, c, op) => new THREE.MeshBasicMaterial({map:tx, color:c, transparent:true, opacity:op, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-14, polygonOffsetUnits:-60});
  const footTex = new THREE.CanvasTexture(cnv(128, g => { g.fillStyle = '#fff'; g.filter = 'blur(2px)'; for (const [x, y, a, b, r] of [[64, 78, 26, 38, 0], [38, 30, 11, 18, -.25], [64, 24, 12, 19, 0], [90, 30, 11, 18, .25]]){ g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); } }));
  const footIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), decal(footTex, '#241c12', .5), 26); footIM.frustumCulled = false; footIM.userData.xp = true; footIM.instanceMatrix.array.fill(0); footIM.renderOrder = 1; scene.add(footIM); footIM.visible = false;
  let footI = 0;
  yield;
  const craterTex = new THREE.CanvasTexture(cnv(256, g => {
    const rn = mkRng(9), gr = g.createRadialGradient(128, 128, 0, 128, 128, 70); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(.6, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#fff'; g.lineCap = 'round';
    const run = (x, y, a, w, n) => { for (let k = 0; k < n; k++){ const l = 6 + rn() * 9; a += (rn() - .5) * .9; const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); x = X; y = Y; w *= .86; if (rn() < .22 && w > 1) run(x, y, a + (rn() < .5 ? .8 : -.8), w * .7, n - k - 2); } };
    for (let k = 0; k < 13; k++){ const a = k / 13 * 6.283 + rn() * .3; run(128 + Math.cos(a) * 22, 128 + Math.sin(a) * 22, a, 4.4, 9); }
  }));
  const crater = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), decal(craterTex, '#1d1610', .7)); crater.userData.xp = true; crater.frustumCulled = false; crater.visible = false; crater.renderOrder = 1; scene.add(crater);
  const ownBlob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), decal(blobTex, '#000000', .55)); ownBlob.userData.xp = true; ownBlob.frustumCulled = false; ownBlob.visible = false; scene.add(ownBlob);

  /* ====================================================================================================================
     5. sound: everything synthesised, through one limiter
     ==================================================================================================================== */
  yield;
  let bus = null;
  function sb(){ const a = ac(); if (!a) return null; if (!bus || bus.context !== a){ const c = a.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 9; c.attack.value = .002; c.release.value = .22; bus = a.createGain(); bus.gain.value = .9; bus.connect(c).connect(a.destination); } return a; }
  function nz(t, dur, vol, f0, f1, type, rate, q){   /* a burst of filtered noise; rate < 1 makes it heavier */
    const a = AC, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate || 1; f.type = type || 'lowpass'; f.Q.value = q || .7; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.02, dur * .2)); g.gain.exponentialRampToValueAtTime(.0006, t + dur); s.connect(f).connect(g).connect(bus); s.start(t, R()); s.stop(t + dur + .03);
  }
  function sw(t, type, f0, f1, dur, vol){ const a = AC, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0006, t + dur); o.connect(g).connect(bus); o.start(t); o.stop(t + dur + .03); }
  const snd = {
    step(v){ if (!sb()) return; const t = AC.currentTime; sw(t, 'sine', 82, 30, .5, .75 * v); nz(t, .42, .5 * v, 260, 60, 'lowpass', .6); nz(t + .03, .3, .1 * v, 1400, 500, 'bandpass'); },
    boom(v){ if (!sb()) return; const t = AC.currentTime; sw(t, 'sine', 96, 22, 1.5, 1.1 * v); sw(t, 'triangle', 52, 24, 1.1, .5 * v); nz(t, 1.7, .9 * v, 420, 45, 'lowpass', .5); nz(t, .16, .5 * v, 2400, 700, 'bandpass'); },
    crack(){ if (!sb()) return; const t = AC.currentTime; for (let k = 0; k < 9; k++) nz(t + k * .05 + R() * .05, .07 + R() * .08, .5 * (1 - k * .07), 900 + R() * 1900, 300, 'bandpass', 1, 1.6); nz(t, 1.4, .4, 220, 60, 'lowpass', .5); },
    glass(v){ if (!sb()) return; const t = AC.currentTime; nz(t, .5, .16 * v, 5200, 3600, 'highpass'); for (let k = 0; k < 12; k++) sw(t + R() * .6, 'triangle', 2600 + R() * 4600, 2300 + R() * 3500, .05 + R() * .16, .045 * v); },
    collapse(v){   /* a long low roar with walls breaking up inside it */
      if (!sb()) return; const t = AC.currentTime, d = 4.4 * v; nz(t, d, .95 * v, 190, 50, 'lowpass', .42); nz(t + .25, d * .85, .5 * v, 900, 160, 'lowpass', .7); sw(t + .1, 'sine', 58, 24, d * .7, .7);
      for (let k = 0; k < 46 * v; k++){ const q = .15 + Math.pow(R(), 1.3) * d; nz(t + q, .05 + R() * .16, (.1 + R() * .3) * (1 - q / d * .7), 300 + R() * 2200, 180, 'bandpass', .6 + R() * .6, 1.2); if (k % 7 === 0) sw(t + q, 'sine', 80 + R() * 40, 30, .4, .55); }
    },
    trickle(){ if (!sb()) return; const t = AC.currentTime; for (let k = 0; k < 4; k++) nz(t + R() * .5, .04 + R() * .05, .1, 900 + R() * 2400, 600, 'bandpass', 1, 2); },
    grow(){ if (!sb()) return; const t = AC.currentTime; for (let k = 0; k < 3; k++){ sw(t + k * .5, 'sawtooth', 90 * Math.pow(1.35, k), 210 * Math.pow(1.35, k), .4, .13); sw(t + k * .5, 'sine', 70, 34, .5, .7); nz(t + k * .5, .4, .35, 300, 90, 'lowpass', .6); } },
    shrink(){ if (!sb()) return; const t = AC.currentTime; sw(t, 'sawtooth', 520, 80, .9, .12); nz(t, .9, .22, 2600, 500, 'bandpass'); sw(t + .95, 'sine', 300, 820, .16, .3); },
    rebuild(){ if (!sb()) return; const t = AC.currentTime; for (let k = 0; k < 13; k++){ const f = 262 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28][k] / 12); sw(t + k * .2, 'triangle', f, f, .3, .13); nz(t + k * .2, .09, .16, 700, 300, 'bandpass', .7); } },
    done(){ if (!sb()) return; const t = AC.currentTime; sw(t, 'triangle', 1319, 1319, .5, .16); sw(t + .1, 'triangle', 1760, 1760, .7, .14); },
    laugh(){ const a = sb(); if (!a) return; const t = a.currentTime; if (laughClip.buf){ const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter(), d = a.createDelay(1), fb = a.createGain(); s.buffer = laughClip.buf; s.playbackRate.value = .62; f.type = 'lowshelf'; f.frequency.value = 260; f.gain.value = 9; g.gain.value = 1.05; d.delayTime.value = .23; fb.gain.value = .3; s.connect(f).connect(g).connect(bus); g.connect(d); d.connect(fb).connect(d); fb.connect(bus); s.start(t); setTimeout(() => { try { d.disconnect(); fb.disconnect(); } catch(e){} }, 6000); } else for (let k = 0; k < 6; k++) sw(t + k * .24, 'sawtooth', 170 - k * 8, 120 - k * 5, .19, .2); nz(t, 1.9, .4, 120, 70, 'lowpass', .4); }
  };

  /* ====================================================================================================================
     6. the giant
     ==================================================================================================================== */
  yield;
  const G = {on:false, st:'off', t:0, left:45, time:45, opt:{}, k:1, slow:1, slowTo:1, slowT:0, vy:0, jump:null, sit:0, sx:0, svx:0, stepN:0, cd:0, laughT:0, touch:0, trauma:0, camP:0, camD:62, cam0:null, camK:0, score:null, stuckT:0, noise:0, look:0, orb:0, orbTo:0, idle:0, smashT:0, endT:0, card:false, hit0:false};
  const newScore = () => ({a3:0, win:0, tree:0, lamp:0, car:0, npc:0}); G.score = newScore();
  const shake = v => { if (!REDUCED) G.trauma = Math.min(3, G.trauma + v); };
  const slowmo = (k, s) => { if (REDUCED) return; G.slowTo = k; G.slowT = s; };
  const say = t => { hud.say.textContent = t; hud.say.classList.remove('go'); void hud.say.offsetWidth; hud.say.classList.add('go'); };

  /* what stops a giant: other buildings (8 m and up) and the founder's statue. Lamps, hedges, walls and pavilions he steps over */
  const solids = [], tops = [];
  { const b = new THREE.Box3(), _bb = new THREE.Box3();
    let k = 0; for (const s of structures){ if (s === ST || !s.cols.length || !s.groups.length) continue; if (++k % 4 === 0) yield; b.makeEmpty(); for (const g of s.groups) g.traverse(o => { if (!o.isMesh || !o.geometry.attributes.position) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (o.isInstancedMesh) return; b.union(_bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); }); const h = b.max.y - (s.groups[0].position.y || 0), nm = s.info && s.info.name || ''; if (h < 8 && !/陈嘉庚/.test(nm)) continue; for (const c of s.cols){ if (c.t ? c.r < 1.3 : Math.min(c.hx, c.hz) < 1.3) continue; solids.push(c); tops.push(b.max.y); } } }
  const inCol = (c, x, z, r) => { const dx = x - c.cx, dz = z - c.cz; if (c.t) return dx * dx + dz * dz < (c.r + r) * (c.r + r); return Math.abs(dx * c.c - dz * c.s) < c.hx + r && Math.abs(dx * c.s + dz * c.c) < c.hz + r; };
  const stopped = (x, z) => { if (outOfMap(x, z, 4)) return true; for (const c of solids) if (!c.dead && inCol(c, x, z, 5.6)) return true; return false; };
  /* how high A3 still stands at a point of its frame */
  function a3Top(x, z){ let t = 0; if (Math.abs(x) > HX + 6 || Math.abs(z) > HZ + 10) return 0; for (let i = 0; i < N; i++){ if (stt[i] !== HOME) continue; const a = i * 3; if (Math.abs(x - C[a]) < E[a] + .5 && Math.abs(z - C[a + 2]) < E[a + 2] + .5) t = Math.max(t, C[a + 1] + E[a + 1]); } return t; }
  /* the nearest standing piece his body would run into; null when the way is clear */
  function a3Touch(x, z, r){ let b = null, bd = 1e9; if (Math.abs(x) > HX + r + 6 || Math.abs(z) > HZ + r + 10) return null; for (let i = 0; i < N; i++){ if (stt[i] !== HOME || C[i * 3 + 1] > 30) continue; const a = i * 3, dx = Math.max(0, Math.abs(x - C[a]) - E[a] * .85), dz = Math.max(0, Math.abs(z - C[a + 2]) - E[a + 2] * .85), d = Math.hypot(dx, dz); if (d < r && d < bd){ bd = d; b = i; } } return b; }

  /* ---------- trees and lamps: topple in a wave, or fly when he lands next to them; all stand up again with A3 ---------- */
  const trees = {list:[], live:0, back:false}, _q = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _ax = new THREE.Vector3();
  function topple(x, z, r, speed, fly){
    for (const set of knockSets) for (let i = 0; i < set.spots.length; i++){
      const o = set.spots[i]; if (o.down || o.hidden) continue; const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz); if (d > r) continue;
      o.down = true; const l = d || 1, f = fly && d < fly ? 1 - d / fly : 0; G.score[set.kind === 'tree' ? 'tree' : 'lamp']++;
      trees.list.push({set, i, o, ax:dz / l, az:-dx / l, t:0, wait:d / speed, lamp:set.kind !== 'tree', max:rr(1.32, 1.52), fly:f, vx:dx / l * (8 + f * 26), vz:dz / l * (8 + f * 26), vy:9 + f * 22, ox:0, oy:0, oz:0, spin:rr(3, 6), a:0, done:false, rev:false});
      if (set.kind === 'tree' && d < 70 && R() < .5) for (let k = 0; k < 3; k++) spawnPart('leaf', o.x + rr(-2, 2), (o.y || 0) + rr(4, 8), o.z + rr(-2, 2), 1.3, {vx:dx / l * rr(5, 14), vy:rr(4, 10), vz:dz / l * rr(5, 14), g:9, life:2, op:1, color:R() < .5 ? '#4f9a3f' : '#6fae4b'});
    }
  }
  function treesTick(h){
    for (const t of trees.list){
      if (t.done && !t.rev) continue; if (t.wait > 0){ t.wait -= h; continue; } const o = t.o; t.t += h;
      if (t.rev){ if (t.up) continue; const k = clamp(t.t / .6, 0, 1), e = 1 - backOut(k); t.set2 = e; pose3(t, t.a * e, t.ox * (1 - k), t.oy * (1 - k), t.oz * (1 - k)); if (k >= 1){ t.up = true; o.down = false; setKnock(t.set, t.i, false, 0, 0); } continue; }
      if (t.fly > 0){ t.vy -= 26 * h; t.ox += t.vx * h; t.oy += t.vy * h; t.oz += t.vz * h; t.a += t.spin * h; const g = groundAt(o.x + t.ox, o.z + t.oz) - (o.y || 0); if (t.oy < g + .3 && t.vy < 0){ t.oy = g + .3; if (t.vy < -9){ t.vy *= -.3; t.vx *= .5; t.vz *= .5; t.spin *= .5; dustW(o.x + t.ox, (o.y || 0) + t.oy, o.z + t.oz, 0, 1, 0, 1.5, 5, 1.6, .4, 1, .4, 0, (o.y || 0) + g); } else { t.done = true; t.a = Math.round((t.a - 1.5) / Math.PI) * Math.PI + 1.5; } } }
      else { const k = Math.min(1, t.t / .85); t.a = t.max * (k * k * (1.12 - .12 * k)); if (k >= 1){ t.a = t.max; t.done = true; } }
      pose3(t, t.a, t.ox, t.oy, t.oz);
    }
  }
  function pose3(t, a, x, y, z){ const o = t.o; _p.set(o.x + x, (o.y || 0) + y, o.z + z); _q.setFromAxisAngle(UP, o.r); _q3.setFromAxisAngle(_ax.set(t.ax, 0, t.az), a); _q.premultiply(_q3); _s.setScalar(o.s); _m.compose(_p, _q, _s); for (const im of t.set.ims){ im.setMatrixAt(t.i, _m); im.instanceMatrix.needsUpdate = true; } }
  function treesClear(){ for (const t of trees.list) if (!t.up){ t.o.down = false; setKnock(t.set, t.i, false, 0, 0); } trees.list.length = 0; trees.back = false; }

  /* ---------- cars: thrown by the shock wave, flattened under a foot; put back when he shrinks ---------- */
  const carsHit = new Map();
  const keepCar = c => { if (!carsHit.has(c)){ carsHit.set(c, {x:c.x, z:c.z, h:c.h, hp:c.hp, flat:1}); G.score.car++; } return carsHit.get(c); };
  function throwCars(x, z, r, v){ for (const c of cars){ if (c === driving || c.air) continue; const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz); if (d > r) continue; keepCar(c); const f = 1 - d / r * .7, l = d || 1; c.vx += dx / l * v * f; c.vz += dz / l * v * f; c.air = true; c.airT = 0; c.vy = v * 1.75 * f; } }
  function stampCars(x, z, r){ for (const c of cars){ if (c === driving) continue; if (Math.hypot(c.x - x, c.z - z) > r + 1) continue; const k = keepCar(c); if (k.flat < 1) continue; k.flat = .2; c.root.scale.y = .2; snd.glass(.7); if (soundOn) sfx.horn(); dustW(c.x, c.y + 1, c.z, 0, 2, 0, 3, 9, 1.4, .5, 1.5, .3, 0, c.y); } }
  function carsBack(){ carsHit.forEach((k, c) => { c.root.scale.y = 1; if (c === driving) return; Object.assign(c, {x:k.x, z:k.z, h:k.h, hp:k.hp, vx:0, vz:0, vy:0, air:false, lastVy:0, pitch:0, steer:0, y:groundAt(k.x, k.z)}); c.root.position.set(c.x, c.y, c.z); c.root.rotation.set(0, c.h, 0); }); carsHit.clear(); }

  yield;
  /* ---------- people run, hands on their heads; nobody is ever touched ---------- */
  const fleeing = new Set();
  { const base = npcStep; npcStep = function(n, dt){ if (!n._fl){ base(n, dt); return; } const f = n._fl, h = dt * (G.on ? G.slow : 1);
      f.turn -= h; if (f.turn <= 0){ f.turn = rr(.4, 1.1); f.a = Math.atan2(n.x - nw.x, n.z - nw.z) + rr(-.45, .45); }
      const d = Math.hypot(n.x - nw.x, n.z - nw.z), v = d < 26 ? 19 : d < 150 ? 9 : 0; for (let t = 0; t < 5; t++){ const a = f.a + [0, .8, -.8, 1.7, -1.7][t], X = n.x + Math.sin(a) * v * h, Z = n.z + Math.cos(a) * v * h; if (!blocked(X, Z)){ n.x = X; n.z = Z; if (t) f.a = a; n.h = a; break; } }
      n.dodge = 0; }; }
  function scare(r){
    for (const n of npcs){ if (n._fl || n.state !== 'walk' || Math.hypot(n.x - nw.x, n.z - nw.z) > r) continue; n._fl = {grp:n.grp, sp:n.sp, turn:0, a:0}; n.grp = null; n.sp = 3.4; fleeing.add(n); G.score.npc++; if (R() < .7) spawnPart('excl', n.x, groundAt(n.x, n.z) + 3, n.z, 1.6, {vy:1.6, life:1.1, op:1, color:'#e74c3c'}); }
  }
  function calm(){
    for (const n of fleeing){ const f = n._fl; n._fl = null; n.sp = f.sp; const x = n.x, z = n.z; n.grp = f.grp; n.ox = n.oz = 0; n.dodge = 0;
      if (n.grp){ n.ox = x - (n.grp.x + Math.cos(n.ga) * n.grp.r); n.oz = z - (n.grp.z + Math.sin(n.ga) * n.grp.r); } else { npcStep(n, 0); n.ox = x - n.x; n.oz = z - n.z; } }
    fleeing.clear();
  }
  { const base = updateNPCs; updateNPCs = function(dt, T){ base(dt, T); if (!fleeing.size) return;
      const cam = camera.position, dd = lodOverview ? 0 : XQ.cfg.npcDetail * XQ.cfg.npcDetail; let k = 0;
      for (let i = 0; i < NPC_N; i++){ const n = npcs[i]; if (n.state !== 'walk' && n.state !== 'fall') continue; if ((n.x - cam.x) * (n.x - cam.x) + (n.z - cam.z) * (n.z - cam.z) >= dd) continue; const j = k++; if (!n._fl) continue; npcBodyIm.getMatrixAt(i, _nb); for (const s of [-1, 1]){ const m = npcLimb(s * .215, 1.39, -s * .42, -2.75 + Math.sin(T * 21 + i) * .14); npcSleeveIm.setMatrixAt(j * 2 + (s > 0 ? 1 : 0), m); npcForeIm.setMatrixAt(j * 2 + (s > 0 ? 1 : 0), m); } }
    }; }

  /* ---------- what he does ---------- */
  const lx = () => inX(nw.x, nw.z), lz = () => inZ(nw.x, nw.z);
  const floorAt = (x, z) => groundAt(x, z) + (original ? 0 : heap(inX(x, z), inZ(x, z)) * .55);
  function footfall(run){
    G.stepN++; const s = G.stepN % 2 ? 1 : -1, fx = Math.sin(nw.h), fz = Math.cos(nw.h), x = nw.x + fx * 4.5 + fz * s * 3, z = nw.z + fz * 4.5 - fx * s * 3, g = floorAt(x, z);
    snd.step(run ? 1 : .8); shake(run ? .5 : .36); G.svx -= .9; dustRing(x, z, pick(4, 7, 10), run ? 17 : 13, 2.2, 7.5, 1.7, .5); topple(x, z, 6.5, 40, 0); stampCars(x, z, 5.5);
    _m.compose(_p.set(x, groundAt(x, z) + .1, z), _q.setFromAxisAngle(UP, nw.h + Math.PI), _s.set(9, 1, 11.5)); if (g - groundAt(x, z) < .3){ footIM.setMatrixAt(footI++ % 26, _m); footIM.instanceMatrix.needsUpdate = true; footIM.visible = true; }
    if (lakes.some(L => inPoly(x, z, L))){ sfx.splash(); for (let k = 0; k < 12; k++) spawnPart('dust', x + rr(-4, 4), 1, z + rr(-4, 4), 3.5, {vx:rr(-9, 9), vy:rr(9, 19), vz:rr(-9, 9), g:20, life:1.3, op:.9, color:'#d5eef8'}); }
    /* kicking at A3 */
    if (G.touch >= 0 && G.touch != null && !sim.back){
      const p = {x:clamp(lx() + (fx * F.c - fz * F.s) * 9, -HX, HX), y:rr(5, 17), z:clamp(lz() + (fx * F.s + fz * F.c) * 9, -HZ, HZ)}, dx = fx * F.c - fz * F.s, dz = fx * F.s + fz * F.c;
      if (sim.stage > 0){ smash(p, 7.5, 13, dx * .9, dz * .9); smash({x:p.x, y:p.y + 12, z:p.z}, 6, 10, dx, dz); for (let k = 0; k < pick(1, 3, 5); k++) dust(p.x, p.y + rr(-4, 8), p.z, -dx * rr(2, 9) + rr(-6, 6), rr(0, 5), -dz * rr(2, 9) + rr(-6, 6), 3, rr(9, 14), rr(1.4, 2.8), .4, 1.6, .6, 0); }
      hitA3(p, .075, 'kick');
    }
  }
  function doJump(){
    if (G.st !== 'on' || G.jump || G.sit > 0 || (nw.state === 'laugh' && G.laughT < 9)) return; nw.state = 'idle';
    G.jump = {ph:'crouch', t:0}; G.svx -= 3.2; pickSide();
  }
  function launch(){
    const j = G.jump; j.ph = 'air'; j.t = 0; j.v = 49; const fx = Math.sin(nw.h), fz = Math.cos(nw.h), x = lx(), z = lz(); j.vx = fx * G.mv * 15; j.vz = fz * G.mv * 15;
    /* a little help: facing A3 within reach, he comes down on it */
    if (ready && sim.stage < 3 && !sim.back){ const sx = sim.stage === 2 ? -sim.wing : 0, tx = clamp(x, sx > 0 ? 8 : -HX + 13, sx < 0 ? -8 : HX - 13), tz = clamp(z, -HZ + 15, HZ - 17), dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz), wx2 = dx * F.c + dz * F.s, wz2 = -dx * F.s + dz * F.c; if (d < 62 && (d < 6 || (wx2 * fx + wz2 * fz) / d > .45)){ j.vx = wx2 / 2.02; j.vz = wz2 / 2.02; if (d > 3) nw.h = Math.atan2(wx2, wz2); } }
    snd.step(1); shake(.5); dustRing(nw.x, nw.z, pick(6, 10, 16), 20, 2.5, 9, 1.8, .55); G.svx += 5;
  }
  function land(){
    const x = nw.x, z = nw.z, a = {x:lx(), y:6, z:lz()}, on = Math.abs(a.x) < HX + 5 && Math.abs(a.z) < HZ + 7; G.jump = null; G.sit = 1.35; G.svx -= 7;
    snd.boom(1.15); shake(2.2); slowmo(.35, .28); const g = floorAt(x, z);
    dustRing(x, z, pick(16, 30, 50), 40, 4.5, 17, 3.2, .75); ring(x, g + 1.2, z, null, 6, 74, 1.05, .4); ring(x, g + 2.5, z, null, 4, 46, .8, .25);
    crater.position.set(x, groundAt(x, z) + .16, z); crater.scale.setScalar(46); crater.visible = !on; crater.material.opacity = .7;
    topple(x, z, 50, 62, 21); throwCars(x, z, 44, 15); scare(190);
    if (ready && !sim.back){ const d = Math.hypot(Math.max(0, Math.abs(a.x) - HX), Math.max(0, Math.abs(a.z) - HZ)), p = {x:clamp(a.x, -HX, HX), y:9, z:clamp(a.z, -HZ, HZ)};
      if (d < 38 && sim.stage < 3){ if (on){ smash({x:a.x, y:7, z:a.z}, 12, 11, 0, 0); smash({x:a.x, y:20, z:a.z}, 9.5, 7, 0, 0); } hitA3(p, on ? 1 : lerp(.62, .3, d / 38), 'sit'); if (on) crackOpenMore(p); } }
  }
  function crackOpenMore(p){ for (let i = 0; i < N; i++) if (stt[i] === HOME){ const a = i * 3; crkTo[i] = Math.max(crkTo[i], clamp(1.4 - Math.hypot(C[a] - p.x, C[a + 2] - p.z) / 60, .3, 1)); } breakWindows(p, 70, 80); sim.emit.push({t1:sim.t + 1.6, rate:pick(14, 36, 60), acc:0, f(){ tileFall(p, 70); }}); }
  function doLaugh(){ if (G.st !== 'on' || G.jump || G.sit > 0 || (nw.state === 'laugh' && G.laughT < 9)) return; nw.state = 'laugh'; nw.t = 0; G.laughT = 0; snd.laugh(); pickSide(); }
  function laughTick(h){
    const t0 = G.laughT; G.laughT += h; const fx = Math.sin(nw.h), fz = Math.cos(nw.h), y = nw.y + 29;
    if (((G.laughT / .3) | 0) !== ((t0 / .3) | 0) && G.laughT < 1.95){ ring(nw.x + fx * 7, y - 1, nw.z + fz * 7, {x:fx, z:fz}, 3, 25, .85, .55, 92, '#fff3c4'); shake(.3); for (let k = 0; k < 2; k++) spawnPart('ha', nw.x + rr(-9, 9), y + rr(2, 9), nw.z + rr(-9, 9), rr(6, 10), {vy:7, vx:rr(-3, 3), life:1.3, op:1, color:'#d8402c'}); }
    if (t0 < .55 && G.laughT >= .55){ scare(200); if (ready && !sim.back && sim.stage < 3){ const a = {x:lx(), y:16, z:lz()}, d = Math.hypot(Math.max(0, Math.abs(a.x) - HX), Math.max(0, Math.abs(a.z) - HZ)); if (d < 85){ wake(); const p = {x:clamp(a.x, -HX, HX), y:18, z:clamp(a.z, -HZ, HZ)}; breakWindows(p, 95, 75); hitA3(p, .2, 'laugh'); } } for (const c of cars) if (Math.hypot(c.x - nw.x, c.z - nw.z) < 80){ sfx.horn(); break; } }
  }

  /* ---------- start, finish ---------- */
  const canStart = () => sim.back || !original ? 'A3 还在长回来，等一下' : 'ok';
  const hidden = [];
  function start(o){
    if (o.target && o.place !== false){ const X = toX(0, HZ + 42), Z = toZ(0, HZ + 42); Object.assign(nw, {x:X, z:Z, y:groundAt(X, Z), h:Math.atan2(F.x - X, F.z - Z), state:'idle', air:false, vy:0, spd:0}); camYaw = F.rot; camPitch = .32; }
    G.opt = o; G.time = o.time || 45; loadOn(); despawnChasers(); heat = 0; closeShop(); cardEl.hidden = true; G.score = newScore();
    Object.assign(G, {on:true, st:'grow', t:0, left:G.time, k:1, slow:1, slowTo:1, slowT:0, jump:null, sit:0, sx:0, svx:0, trauma:0, touch:null, camK:0, camP:-.1, camD:62, mv:0, endT:0, step0:0, look:0, orb:0, orbTo:0, idle:0, pitch0:camPitch, hit0:false});
    G.cam0 = {p:camera.position.clone(), l:camLook.clone(), fov:camera.fov}; nw.spd = 0;
    hidden.length = 0; for (const o of scene.children) if (o.userData.ring && o.visible){ hidden.push(o); o.visible = false; } for (const p of PICKUPS) if (p.m.visible){ hidden.push(p.m); p.m.visible = false; } for (const c of CPS) if (c.g.visible){ hidden.push(c.g); c.g.visible = false; } if (destMark.visible){ hidden.push(destMark); destMark.visible = false; }
    document.body.classList.add('giant'); hud.box.hidden = false; btn.hidden = true; updateActs(); snd.grow(); flash(.5); scare(60); return true;
  }
  function finish(){ if (G.st !== 'on') return; G.st = 'shrink'; G.t = 0; G.jump = null; G.sit = 0; nw.state = 'idle'; G.slowTo = G.slow = 1; G.slowT = 0; snd.shrink(); G.hop = null;
    const x = lx(), z = lz(); if (Math.abs(x) < HX + 17 && Math.abs(z) < HZ + 20){ const t = {x:clamp(x, -26, 26), z:HZ + 74}; let X = toX(t.x, t.z), Z = toZ(t.x, t.z); if (footBlocked(X, Z)){ const q = shoreNear(X, Z); X = q[0]; Z = q[1]; } G.hop = {x0:nw.x, z0:nw.z, y0:nw.y, x1:X, z1:Z}; camYaw = lerp(camYaw, camYaw + Math.atan2(Math.sin(F.rot - camYaw), Math.cos(F.rot - camYaw)), 1); nw.h = F.rot; G.pitch0 = .1; }
    /* where the everyday camera will be once he is small again: the giant's camera glides there */
    const e = G.hop || {x1:nw.x, z1:nw.z}, g = groundAt(e.x1, e.z1) + 2.4, q = G.pitch0 != null ? G.pitch0 : .32; G.cam0 = {p:new THREE.Vector3(e.x1 + Math.sin(camYaw) * camDist * Math.cos(q), g + camDist * Math.sin(q), e.z1 + Math.cos(camYaw) * camDist * Math.cos(q)), l:new THREE.Vector3(e.x1, g, e.z1), fov:G.cam0.fov}; }   /* he hops out in front of A3, so he is not left standing inside the rubble */
  /* back to normal size: used at the end and by a mode switch */
  function small(){
    loadOff(); G.on = false; G.st = 'off'; G.k = 1; G.look = G.orb = 0; for (const e of NW.eyes) e.scale.x = e.scale.z = 1; NW.root.scale.setScalar(NAI_S); if (gfxNwBlob) gfxNwBlob.scale.setScalar(1); ownBlob.visible = false; nw.state = driving ? 'sit' : 'idle'; nw.air = false; nw.vy = 0; nw.spd = 0;
    if (!driving){ if (footBlocked(nw.x, nw.z)){ const s = shoreNear(nw.x, nw.z); nw.x = s[0]; nw.z = s[1]; } nw.y = groundAt(nw.x, nw.z); }
    for (const o of hidden) o.visible = true; hidden.length = 0; carsBack(); calm(); footIM.visible = false; footIM.instanceMatrix.array.fill(0); footIM.instanceMatrix.needsUpdate = true; crater.visible = false;
    camPitch = G.pitch0 != null ? G.pitch0 : .32; document.body.classList.remove('giant'); hud.box.hidden = true; btn.hidden = false; updateActs(); G.endT = sim.t;
  }
  function hardReset(){ const f = G.on && G.opt.onEnd; if (G.on) small(); if (f){ G.opt = {}; f(null); } treesClear(); if (N) sleep(); bitsClear(); sim.back = false; dUntil = 0; dMesh.visible = false; for (const q of rings) q.m.visible = false; for (let i = 0; i < DN; i++) dAt.a.setW(i, -999); dDirty = true; cardEl.hidden = true; root.visible = false; clearTimeout(cardT); }

  /* ---------- camera: far back and low, over his shoulder; rises only as much as it must to see over the buildings ---------- */
  const _t = new THREE.Vector3(), _w = new THREE.Vector3(), near = [];
  function clearView(tx, ty, tz, d, p, yaw){
    const cp = Math.cos(p), sp = Math.sin(p), sx = Math.sin(yaw) * cp, sz = Math.cos(yaw) * cp;
    for (let k = 1; k <= 8; k++){ const e = 10 + (d - 10) * k / 8, x = tx + sx * e, y = ty + sp * e, z = tz + sz * e; for (const i of near) if (y < tops[i] + 2 && inCol(solids[i], x, z, 2.5)) return false; if (ready && k > 1 && sim.stage < 3){ const u = inX(x, z), v = inZ(x, z); if (Math.abs(u) < HX + 3 && Math.abs(v) < HZ + 6 && y - F.y < a3Top(u, v) + 2) return false; } }
    return true;
  }
  function giantCam(dt){
    const tall = innerHeight > innerWidth, down = sim.stage === 3 && sim.t - sim.tDown < 7 ? 1 : sim.stage === 2 && sim.t - sim.tStage < 3 ? .5 : 0;
    G.camD += ((tall ? 84 : 66) + down * 26 + (G.jump && G.jump.ph === 'air' ? 10 : 0) - G.camD) * (1 - Math.exp(-dt * 1.6)); const d = G.camD, g = Math.max(-.9, groundAt(nw.x, nw.z));
    const ty = lerp(g, floorAt(nw.x, nw.z), .5) + 15 + (nw.y - g) * .5, off = tall ? 3 : 13, yaw = camYaw + G.orb, rx = Math.cos(yaw), rz = -Math.sin(yaw), tx = nw.x + rx * off, tz = nw.z + rz * off;
    near.length = 0; for (let i = 0; i < solids.length; i++){ const c = solids[i]; if (!c.dead && Math.hypot(c.cx - tx, c.cz - tz) < d + (c.t ? c.r : Math.hypot(c.hx, c.hz))) near.push(i); }
    const want = clamp(camPitch - (G.pitch0 || .32) - .1 + down * .05, -.16, 1.2); let p = want; while (p < 1.1 && !clearView(tx, ty, tz, d, p, yaw)) p += .08;
    G.camP += (p - G.camP) * (1 - Math.exp(-dt * (p > G.camP ? 5 : 1.5)));
    const cp = Math.cos(G.camP), sp = Math.sin(G.camP); _t.set(tx + Math.sin(yaw) * d * cp, 0, tz + Math.cos(yaw) * d * cp); _t.y = Math.max(groundAt(_t.x, _t.z) + 5.5, ty + d * sp);
    _w.set(tx, ty + 7 + down * 2, tz); return d;
  }
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  /* where the camera goes for a jump or a laugh: round to the side with the clearer view, so his face and the building are both in the picture. camYaw (what the keys steer by) is never touched */
  const nearA3 = () => ready && !sim.back && Math.abs(lx()) < HX + 26 && Math.abs(lz()) < HZ + 26;
  function pickSide(){ G.dive = false; if (REDUCED){ G.orbTo = 0; return; } const d = G.camD, g = groundAt(nw.x, nw.z) + 16; giantCam(0); const f = o => { let n = 0; for (const p of [0, .12, .3]) if (clearView(nw.x, g, nw.z, d, p, camYaw + o)) n++; return n; }; const a = f(1), b = f(-1); G.orbTo = Math.max(a, b) ? (a === b ? (G.orbLast || 1) : a > b ? 1 : -1) : 0; G.orbLast = G.orbTo || G.orbLast; if (sim.stage > 1 && nearA3()) G.orbTo *= .45; }   /* standing among the neighbours: swing less */
  function turnTick(dt){
    const roar = G.st === 'grow' || (nw.state === 'laugh' && G.laughT >= 9), laugh = nw.state === 'laugh' && !roar, act = !!G.jump || G.sit > .3, idle = G.st === 'on' && !act && G.sit <= 0 && !laugh && !roar && !(nw.spd > .3);
    G.idle = idle ? (G.idle || 0) + dt : 0; if (!act) G.dive = false; else if (nearA3() && (!G.jump || (G.jump.ph === 'air' && G.jump.v < 14))) G.dive = true; const dive = G.dive;   /* coming down on A3: back to the open front, or the walls would hide him */
    const to = (act || laugh) ? (G.orbTo || 0) * (dive ? .3 : 1) : 0; G.orb += (to - G.orb) * (1 - Math.exp(-dt * (to && !dive ? 3.4 : 2.6)));
    let c = wrapA(camYaw + G.orb - nw.h); if (Math.abs(c) > 2.2 && G.look * c < 0) c += c > 0 ? -2 * Math.PI : 2 * Math.PI;   /* keep turning the same way round */
    const want = G.st === 'shrink' ? 0 : roar || G.idle > .35 ? c + (roar ? 0 : .28) : act ? c * (dive ? .74 : .5) : laugh ? c * .42 : 0; G.look += (want - G.look) * (1 - Math.exp(-dt * (idle || roar ? 7 : 9)));
  }
  function placeCam(dt, k){   /* k: 0 = the normal camera behind a small 奶娃, 1 = the giant's */
    giantCam(dt); const c = G.cam0, e = nwSmooth(k);
    if (k < 1){ _t.lerpVectors(c.p, _t, e); _w.lerpVectors(c.l, _w, e); }
    G.trauma *= Math.exp(-dt * 3.1); if (G.trauma > .01){ G.noise += dt * 26; const s = Math.min(1.7, G.trauma) * lerp(.15, 1, e), q = G.noise; _t.x += (Math.sin(q * 1.3) + Math.sin(q * 2.9 + 1)) * .42 * s; _t.y += (Math.sin(q * 1.7 + 2) + Math.sin(q * 3.3)) * .5 * s; _t.z += (Math.cos(q * 1.1) + Math.sin(q * 2.3 + 4)) * .42 * s; _w.y += Math.sin(q * 2.1) * .5 * s; }
    camera.position.copy(_t); camera.lookAt(_w); camPos.copy(_t); camLook.copy(_w); const f = lerp(c.fov, 60, e); if (Math.abs(camera.fov - f) > .01){ camera.fov = f; camera.updateProjectionMatrix(); }
    fitShadow(Math.round(nw.x / 20) * 20, Math.round(nw.z / 20) * 20, 150);
  }

  /* ---------- keep it smooth: twice a second look at the real frame time; too slow = fewer pixels, less dust, fewer bits; smooth again = back up. The size he had before comes back at the end ---------- */
  const load = {lv:0, ema:16, last:0, next:0, ok:0, pr:0, n:0}, L_PR = [1, 1, .76, .76, .6], L_FX = [1, .7, .64, .5, .4];   /* a new canvas size costs one long frame (50-130 ms), so there are only two of them, after less dust has been tried */
  function setLoad(v){ v = clamp(v, 0, 4); if (v === load.lv || !load.pr) return; const was = L_PR[load.lv]; load.lv = v; fxK = L_FX[v]; if (L_PR[v] !== was) renderer.setPixelRatio(Math.max(.6, load.pr * L_PR[v])); }
  function loadTick(){
    const n = performance.now(), d = n - load.last; load.last = n; if (d > 250 || d < 4) return; load.ema += (d - load.ema) * .1;   /* < 4 ms: not a real frame */
    if (n < load.next) return;
    if (load.ema > 20.5){ load.next = n + 450; load.ok = 0; setLoad(load.lv + (load.ema > 30 ? 2 : 1)); load.ema = Math.min(load.ema, 22); }
    else if (load.ema < 17.6){ load.next = n + 1000; if (++load.ok > 4 && G.st === 'on' && (sim.stage < 2 || (sim.fell && sim.t - sim.tFell > 6))){ load.ok = 0; setLoad(load.lv - 1); } }
  }
  const loadOn = () => { load.pr = renderer.getPixelRatio(); load.lv = 0; load.ema = 16; load.last = performance.now(); load.next = load.last + 900; load.ok = 0; fxK = 1; }, loadOff = () => { if (load.pr && load.lv) renderer.setPixelRatio(load.pr); load.pr = load.lv = 0; fxK = 1; };
  if (typeof gfxShadowTick === 'function'){ const base = gfxShadowTick; gfxShadowTick = function(){ base(); if (TOUCH && !original && sim.stage > 1 && ++load.n % 2) renderer.shadowMap.needsUpdate = false; }; }   /* phones redraw the shadows every other frame while it falls */

  /* ---------- a frame as a giant (replaces updateNaiwaMode) ---------- */
  function giantFrame(dt){
    loadTick();
    G.slowT -= dt; if (G.slowT <= 0) G.slowTo = 1; G.slow += (G.slowTo - G.slow) * Math.min(1, dt * (G.slowTo < G.slow ? 16 : 4)); const h = dt * G.slow;
    G.t += dt; camYawHold = Math.max(0, camYawHold - dt); turnTick(dt);
    for (const c of cars) updateCar(c, h, {thr:0, steer:0, brake:true}); carCollisions();
    /* squash and stretch: a spring that steps, jumps and landings push */
    G.svx += (-G.sx * 150 - G.svx * 13) * h; G.sx = clamp(G.sx + G.svx * h, -.42, .4);
    if (G.st === 'grow'){
      const L = 1.75, t = G.t, a = Math.min(3, t / .52), i = Math.min(2, a | 0), S = [1, 3.1, 7.6, BIG]; G.k = a >= 3 ? BIG : S[i] * Math.pow(S[i + 1] / S[i], backOut(a - i)); nw.y = groundAt(nw.x, nw.z);
      if (i !== G.step0){ G.step0 = i; shake(.7); G.svx += 2.5; dustRing(nw.x, nw.z, pick(5, 9, 14), 9 + i * 9, 1 + i * 1.4, 5 + i * 4, 1.6, .55); }
      placeCam(dt, clamp(t / 1.9, 0, 1)); if (t > L + .25){ G.st = 'on'; G.k = BIG; doRoar(); }
    } else if (G.st === 'shrink'){
      const k = clamp(G.t / 1.5, 0, 1); G.k = BIG * Math.pow(1 / BIG, k * k * (3 - 2 * k)) * (1 + Math.sin(G.t * 34) * .05 * (1 - k)); nw.y = groundAt(nw.x, nw.z);
      if (G.hop){ const q = G.hop, e = k * k * (3 - 2 * k); nw.x = lerp(q.x0, q.x1, e); nw.z = lerp(q.z0, q.z1, e); nw.y = lerp(q.y0, groundAt(q.x1, q.z1), e) + Math.sin(k * Math.PI) * 17; if (k >= 1) nw.h = F.rot + Math.PI; }
      placeCam(dt, 1 - smooth(.3, 1, k)); if (k >= 1){ dustRing(nw.x, nw.z, pick(5, 8, 12), 8, 1.5, 6, 1.6, .6); small(); const f = G.opt.onEnd; if (!G.opt.intro) cardLater(); if (f) f(bill()); return; }
    } else giantMove(h, dt);
    if (G.st === 'on'){ G.left -= dt; if (G.left <= 0){ G.left = 0; if (!G.jump && G.sit <= 0 && G.slow > .8) finish(); } placeCam(dt, 1); }
    NW.root.position.set(nw.x, nw.y, nw.z); NW.root.rotation.y = nw.h + G.look;
    sim.bodyPush = G.k > 6 ? {x:lx(), y:nw.y - F.y, z:lz(), r:BODY_R} : null;
    if (!promptEl.hidden) promptEl.hidden = true;
    hud.tick(); simTick(h);
  }
  function doRoar(){ snd.boom(.8); shake(1.3); dustRing(nw.x, nw.z, pick(12, 20, 32), 32, 4, 14, 2.4, .65); ring(nw.x, nw.y + 1, nw.z, null, 5, 50, .9, .3); topple(nw.x, nw.z, 15, 50, 0); throwCars(nw.x, nw.z, 16, 9); scare(130); nw.state = 'laugh'; nw.t = 0; G.laughT = 9; snd.laugh(); say('变大！！'); }
  function giantMove(h, dt){
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y, r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x, l = Math.min(1, Math.hypot(f, r)), tq = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0);
    if (tq) camYaw += tq * 1.5 * dt;
    nw.t += h; if (nw.state === 'laugh'){ if (G.laughT < 9) laughTick(h); if (nw.t > 2.2) nw.state = 'idle'; }
    if (G.sit > 0){ G.sit -= h; nw.y += (floorAt(nw.x, nw.z) - nw.y) * Math.min(1, h * 6); nw.spd = 0; G.mv = 0; return; }
    if (G.jump){
      const j = G.jump; j.t += h; if (j.ph === 'crouch'){ nw.spd = 0; if (j.t > .24) launch(); return; }
      const up = j.v > 0; j.v -= (up ? 46 : 58) * h; nw.y += j.v * h; let nx = nw.x + j.vx * h, nz2 = nw.z + j.vz * h; if (!stopped(nx, nw.z) || stopped(nw.x, nw.z)) nw.x = nx; if (!stopped(nw.x, nz2) || stopped(nw.x, nw.z)) nw.z = nz2;
      if (!up && ready && !sim.back && sim.stage < 3){   /* straight down through the roof, floor by floor */
        const x = lx(), z = lz(), y = nw.y - F.y; if (y < TOP + 2 && sim.t > G.smashT){ const n = smash({x, y:y + 1, z}, BODY_R + .5, 9, 0, 0); if (n){ G.smashT = sim.t + .05; j.v = Math.max(j.v, -34); shake(.45); if (!G.hit0){ G.hit0 = true; wake(); snd.boom(.7); snd.crack(); slowmo(.4, .35); } for (let k = 0; k < pick(1, 2, 2); k++) dust(x + rr(-9, 9), y + rr(0, 6), z + rr(-9, 9), rr(-14, 14), rr(1, 8), rr(-14, 14), 3, rr(9, 15), rr(1.5, 3), .42, 1.5, .5, R() < .4 ? 1 : 0); } } }
      const g = floorAt(nw.x, nw.z); if (nw.y <= g && !up){ nw.y = g; G.hit0 = false; land(); } return;
    }
    const x = lx(), z = lz(), touch = ready && !sim.back && sim.stage < 3 ? a3Touch(x, z, BODY_R - 1.5) : null; if (touch != null && G.touch == null && sim.stage === 0){ G.stuckT = .55; hitA3({x:clamp(x, -HX, HX), y:12, z:clamp(z, -HZ, HZ)}, .1, 'bump'); snd.boom(.7); } G.touch = touch; G.stuckT = Math.max(0, G.stuckT - h);
    nw.spd = 0; const busy = nw.state === 'laugh';
    if (l > .08 && !busy){
      const s = Math.sin(camYaw), c = Math.cos(camYaw); let dx = -s * f + c * r, dz = -c * f - s * r; const L = Math.hypot(dx, dz); dx /= L; dz /= L; const run = keys.ShiftLeft || keys.ShiftRight || Math.hypot(joy.x, joy.y) > .95;
      let dh = Math.atan2(dx, dz) - nw.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); nw.h += dh * Math.min(1, h * 5.5);
      const v = (run ? 31 : 20) * l * (touch != null ? (G.stuckT > 0 ? 0 : .3) : 1) * h, st = stopped(nw.x, nw.z);
      for (const a of [0, .45, -.45, .9, -.9, 1.35, -1.35]){ const c2 = Math.cos(a), s2 = Math.sin(a), nx = nw.x + (dx * c2 + dz * s2) * v * c2, nz2 = nw.z + (dz * c2 - dx * s2) * v * c2; if (st || !stopped(nx, nz2)){ nw.x = nx; nw.z = nz2; break; } }   /* slides along a slanted wall */
      nw.x = clamp(nw.x, MAP.x0 + 5, MAP.x1 - 5); nw.z = clamp(nw.z, MAP.z0 + 5, MAP.z1 - 5);
      const w0 = nw.walkT; nw.walkT += h * (run ? Math.PI / .47 : Math.PI / .6); nw.spd = 5; G.mv = run ? 1.6 : 1; if (Math.floor((nw.walkT + 1.2) / Math.PI) !== Math.floor((w0 + 1.2) / Math.PI)) footfall(run);
      if (G.stepN % 3 === 0) scare(120);
    } else G.mv = 0;
    nw.y += (floorAt(nw.x, nw.z) - nw.y) * Math.min(1, h * 7);
  }
  /* pose on top of animNaiwa: arms wide when stamping, legs out for the sit, belly wobble, and the size */
  { const base = animNaiwa; animNaiwa = function(dt, T){
      if (!G.on){ base(dt, T); return; }
      if (nw.state !== 'laugh') nw.state = 'idle'; nw.air = false; base(dt, T);
      const B = NW.body, [aL, aR] = NW.arms, [eL, eR] = NW.elbows, [lL, lR] = NW.legs, j = G.jump, tm = sim.t;
      const pose = (k, legs, sz, sx, ex, drop, lean) => { lL.rotation.x = lerp(lL.rotation.x, legs, k); lR.rotation.x = lerp(lR.rotation.x, legs, k); lL.rotation.z = lerp(lL.rotation.z, .48, k); lR.rotation.z = lerp(lR.rotation.z, -.48, k); aL.rotation.set(lerp(aL.rotation.x, sx, k), 0, lerp(aL.rotation.z, sz, k)); aR.rotation.set(lerp(aR.rotation.x, sx, k), 0, lerp(aR.rotation.z, -sz, k)); for (const e of [eL, eR]) e.rotation.x = lerp(e.rotation.x, ex, k); B.position.y = lerp(B.position.y, drop, k); B.rotation.x = lerp(B.rotation.x, lean, k); };
      if (j && j.ph === 'crouch') pose(smooth(0, .2, j.t), -.75, .7, .7, -.4, -.2, .22);
      else if (j){ const k = smooth(.0, .3, j.t), s = smooth(18, -14, j.v); pose(k, lerp(.25, -1.42, s), lerp(2.7, 2.25, s) + Math.sin(tm * 22) * .12, 0, -.15, 0, lerp(-.08, -.12, s)); NW.mouth.scale.y = lerp(.05, .16, s); }
      else if (G.sit > 0){ const k = smooth(0, .35, G.sit); pose(k, -1.42, lerp(.5, 1.5, smooth(1, 1.35, G.sit)), -.35, -.5, -NW_SIT_DROP, .04); NW.mouth.scale.y = .1; }
      else if (nw.spd > .3){ const w = nw.walkT; lL.rotation.x = Math.sin(w) * .8 - Math.max(0, Math.cos(w)) * .34; lR.rotation.x = -Math.sin(w) * .8 - Math.max(0, -Math.cos(w)) * .34; aL.rotation.set(-Math.sin(w) * .95, 0, 1.1 + Math.cos(w) * .3); aR.rotation.set(Math.sin(w) * .95, 0, -1.1 + Math.cos(w) * .3); eL.rotation.x = eR.rotation.x = -.6; B.rotation.z = Math.sin(w) * .2; B.rotation.y = Math.sin(w) * .42; B.rotation.x = .07; if (G.touch != null){ aL.rotation.x -= 1.25; aR.rotation.x -= 1.25; B.rotation.x = .16; } }
      else if (G.st === 'on' && nw.state !== 'laugh' && G.idle > .2){   /* standing, face to the camera: cheers over fresh ruins, waves, or pats his belly */
        const k = smooth(.2, .7, G.idle), won = sim.stage > 1 && tm - (sim.fell ? sim.tFell : sim.tStage) < 4.5, q = G.idle % 5;
        if (won){ const u = Math.sin(tm * 10); aL.rotation.set(0, 0, lerp(.4, 2.5 + u * .35, k)); aR.rotation.set(0, 0, -lerp(.4, 2.5 - u * .35, k)); eL.rotation.x = eR.rotation.x = -.25; B.rotation.z = u * .11 * k; B.position.y += Math.abs(Math.sin(tm * 10)) * .09 * k; NW.mouth.scale.y = .1 + Math.abs(u) * .06; }
        else if (q < 2.4){ const e = k * smooth(0, .3, q) * (1 - smooth(2, 2.4, q)); aR.rotation.set(lerp(aR.rotation.x, 0, e), 0, lerp(aR.rotation.z, -2.45 + Math.sin(tm * 11) * .4, e)); eR.rotation.x = lerp(eR.rotation.x, -.2, e); B.rotation.z = -.09 * e; NW.mouth.scale.y = lerp(NW.mouth.scale.y, .07, e); }
      }
      if (nw.state === 'laugh') NW.mouth.scale.y = Math.max(NW.mouth.scale.y, .1 + Math.abs(Math.sin(T * 13)) * .1);
      for (const e of NW.eyes){ e.scale.x = 1.32; e.scale.y *= 1.32; e.scale.z = 1.25; } NW.belly.scale.z += -G.sx * .55; const s = NAI_S * G.k; NW.root.scale.set(s * (1 - G.sx * .5), s * (1 + G.sx), s * (1 - G.sx * .5));
      if (gfxNwBlob) gfxNwBlob.scale.setScalar(.0001); ownBlob.visible = !renderer.shadowMap.enabled; if (ownBlob.visible){ ownBlob.position.set(nw.x, groundAt(nw.x, nw.z) + .2, nw.z); ownBlob.scale.setScalar(G.k * 1.6); }
    }; }

  /* ====================================================================================================================
     7. the simulation step, shared by the giant's frame and the normal one (the ruin outlives the giant)
     ==================================================================================================================== */
  function simTick(h){
    sim.t += h; if (!ready) return;
    if (sim.next && sim.t >= sim.nextT){ const n = sim.next, p = sim.nextP; if (n === 'wing') wingDown(p); else allDown(p); }
    /* "gone" is said when it is: nearly every piece is on the heap (or broken up) */
    if (sim.stage === 3 && !sim.fell && !sim.back){ let up = 0; for (let i = 0; i < N; i++){ const a = i * 3; if (stt[i] === HOME || (stt[i] === LOOSE && P[a + 1] > 13)) up++; } sim.up = up / N; if (up < N * .035 || sim.t - sim.tDown > 7){ sim.fell = true; sim.tFell = sim.t; say('A3 没了！！'); snd.boom(.7); shake(.8); } }
    if (sim.lightsOut){ const q = sim.t - sim.lightsOut; sim.lights = q > 1.1 ? 0 : q > 0 ? (R() < .5 ? .15 : 1) : 1; if (q > 1.1) sim.lightsOut = 0; }
    for (let k = sim.emit.length - 1; k >= 0; k--){ const e = sim.emit[k]; if (e.t0 && sim.t < e.t0) continue; if (e.once){ sim.emit.splice(k, 1); e.f(); continue; } if (sim.t > e.t1){ sim.emit.splice(k, 1); continue; } e.acc += e.rate * h; while (e.acc >= 1){ e.acc--; e.f(); } }
    if (!original){
      for (const m of meshes){ m.o.material.emissiveIntensity = m.src.emissiveIntensity; if (m.b.kind === 'wash'){ m.o.material.color.copy(m.src.color).multiplyScalar(sim.lights); m.o.visible = m.src.color.r > .02 && sim.lights > .05; } else if (m.b.kind !== 'solid') m.o.material.color.copy(m.src.color); }
      let left = h; while (left > 1e-5 && !original){ const q = Math.min(left, .025); left -= q; if (sim.back) backTick(); else cellsTick(q); if (sim.back) break; }
      if (!original){ upload(); if (heapMesh.visible) heapTick(h); }
      if (sim.thuds > 2){ if (sim.t > (sim.thT || 0)){ sim.thT = sim.t + .16; shake(Math.min(.5, sim.thuds * .05)); if (sim.stage === 3 && sim.t - sim.tDown > 2.6) snd.trickle(); } sim.thuds = 0; }
      /* back again: 20 s after it all came down, or a few seconds after he shrank (never while he stands in it) */
      if (!sim.back && ((G.st === 'off' && sim.t - G.endT > 6.5) || (sim.stage === 3 && sim.t - sim.tDown > 20 && G.st !== 'grow'))){ const a = Math.abs(lx()) < HX + 12 && Math.abs(lz()) < HZ + 14; if (G.st === 'off' || !a) goHome(); }
    }
    bitsTick(h); if (trees.list.length) treesTick(h); ringsTick(h);
    if (crater.visible && G.st === 'on') crater.material.opacity = Math.max(.35, crater.material.opacity - h * .02);
    if (original && trees.list.length && G.st === 'off' && !trees.back && sim.t - G.endT > 6.5){ trees.back = true; for (const t of trees.list){ t.t = 0; t.rev = true; t.wait = R(); } } if (trees.back && original && trees.list.every(t => t.up)) treesClear();
    root.visible = !original || heapMesh.visible || Object.values(kinds).some(k => k.im.visible);
  }
  { const base = updateNaiwaMode; updateNaiwaMode = function(dt, T){ if (G.on){ giantFrame(dt); return; } base(dt, T); simTick(dt); }; }
  { const base = gfxRender; gfxRender = function(dt, T){ dustLook(); base(dt, T); }; }
  { const base = gx.frame; gx.frame = function(dt, T){ if (G.on) return; if (base) base.call(this, dt, T); }; }   /* story, arcade and photo mode wait while he is big */
  { const base = gx.leave; gx.leave = function(){ hardReset(); return base.apply(this, arguments); }; }
  { const base = adaptQuality; adaptQuality = function(dt){ if (G.on || !original) return; base(dt); }; }   /* a tier change recompiles every shader: not in the middle of this */
  { const base = footAction; footAction = function(k){ if (!G.on){ base(k); return; } if (k === 'jump') doJump(); else if (k === 'laugh') doLaugh(); }; }
  { const base = roomTryF; roomTryF = function(){ if (G.on){ if (sim.t > (G.sayT || 0)){ G.sayT = sim.t + 1.2; say('太大了，塞不进'); } return true; } return base(); }; }
  { const base = updateActs; updateActs = function(){ base(); if (G.on) actSp.querySelector('b').textContent = '坐下'; }; }
  if (window.XQuest && XQuest.Q && XQuest.Q.near){ const base = XQuest.Q.near; XQuest.Q.near = function(){ return !G.on && base.apply(this, arguments); }; }   /* walking up to a place as a giant does not tick a story step */
  const KEYS_OFF = {KeyE:1, KeyQ:1, KeyG:1, KeyC:1, KeyJ:1, KeyZ:1, KeyV:1, KeyY:1, KeyX:1, KeyT:1, KeyH:1};
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return;
    if (G.on && KEYS_OFF[e.code]) e.stopImmediatePropagation();
  }, true);

  /* ====================================================================================================================
     8. what is on screen: timer, words, the bill
     ==================================================================================================================== */
  { const s = document.createElement('style'); s.textContent = `
    #gnHud{position:fixed;z-index:7;left:50%;top:calc(var(--safe-t,0px) + 14px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.55)}
    #gnHud[hidden]{display:none} #gnHud .t{font:800 34px/1 var(--display);font-variant-numeric:tabular-nums} #gnHud .t.low{color:#ffd24a;animation:gnP .5s infinite alternate}
    #gnHud .hp{width:min(300px,46vw);height:9px;border-radius:6px;background:rgba(0,0,0,.38);overflow:hidden;border:1px solid rgba(255,255,255,.4)} #gnHud .hp i{display:block;height:100%;width:100%;transform-origin:left;background:linear-gradient(90deg,#e2502f,#ffb04a)}
    #gnHud small{font-size:12.5px;font-weight:600} #gnSay{position:fixed;z-index:7;left:50%;top:24%;transform:translate(-50%,-50%);font:900 clamp(34px,7vw,74px)/1.1 var(--display);color:#fff;-webkit-text-stroke:2px #7a1f10;text-shadow:0 5px 0 #7a1f10,0 12px 26px rgba(0,0,0,.45);pointer-events:none;opacity:0;white-space:nowrap}
    #gnSay.go{animation:gnS 1.5s cubic-bezier(.2,1.5,.4,1) both} @keyframes gnS{0%{opacity:0;transform:translate(-50%,-50%) scale(.3) rotate(-7deg)}14%{opacity:1;transform:translate(-50%,-50%) scale(1.12) rotate(-3deg)}22%,72%{opacity:1;transform:translate(-50%,-50%) scale(1) rotate(-3deg)}100%{opacity:0;transform:translate(-50%,-80%) scale(1) rotate(-3deg)}} @keyframes gnP{to{transform:scale(1.14)}}
    #gnFlash{position:fixed;inset:0;z-index:5;background:#fff6dc;opacity:0;pointer-events:none}
    body.giant #compass,body.giant #combo,body.giant #act-f,body.giant #act-q,body.giant #act-w,body.giant #act-soc,body.giant #act-n,body.giant #gstat,body.giant #help,body.giant #radio,body.giant #joinHint,body.giant .topbar,body.giant #hstat,body.giant #mini,body.giant #labels,body.giant #card,body.giant #gPickTip,body.giant #lpRow,body.giant #gxach,body.giant #gxcall,body.giant #qhint,body.giant #qphone,body.giant #prompt,body.giant .lbl.minor,body.giant .lbl.gn{display:none!important}
    body.giant #toast,body.giant #ntWrap,body.giant #qtalk{display:none!important}
    #gnCard{position:fixed;z-index:9;left:24px;bottom:24px;width:min(350px,calc(100% - 32px));box-sizing:border-box;padding:18px 20px 16px;background:var(--panel-solid);border-top:4px solid var(--tile);max-height:calc(100% - 48px);overflow:auto;animation:gnC .45s cubic-bezier(.2,1.5,.4,1)} #gnCard[hidden]{display:none} @keyframes gnC{from{transform:translateY(40px) scale(.85);opacity:0}}
    #gnCard .eyebrow{color:var(--tile);font-weight:700;letter-spacing:.2em;font-size:12px} #gnCard h2 small{display:block;font-size:15px;font-weight:600} #gnCard h2{white-space:nowrap;font:800 clamp(21px,6vw,28px)/1.25 var(--display);margin:6px 0 10px;font-variant-numeric:tabular-nums} #gnCard ul{list-style:none;margin:0 0 10px;padding:0;font-size:13.5px} #gnCard li{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px dashed var(--line)} #gnCard li b{font-variant-numeric:tabular-nums;white-space:nowrap} #gnCard p{margin:0 0 13px;font-size:12.5px;line-height:1.65;color:var(--muted)}
    @media (max-width:700px){ #gnHud{top:calc(var(--safe-t,0px) + 58px)} #gnHud .t{font-size:28px} #gnCard{left:50%;margin-left:calc(min(350px,100% - 32px) / -2);bottom:calc(var(--safe-b,0px) + 14px);padding:14px 16px 12px} #gnCard li{padding:3px 0;font-size:13px} }`; document.head.appendChild(s); }
  yield;
  const el = (id, h, cls) => { const d = document.createElement('div'); d.id = id; if (cls) d.className = cls; d.innerHTML = h || ''; document.body.appendChild(d); return d; };
  const hud = {box:el('gnHud', '<span class="t">45</span><div class="hp"><i></i></div><small></small>'), say:el('gnSay'), last:'', tick(){
    const s = Math.ceil(G.left), a = sim.fell ? 'A3：已经没了' : sim.stage === 3 ? 'A3 撑不住了！' : sim.stage === 0 ? (TOUCH ? '摇杆走路踩 · 坐下 · 大笑' : 'WASD 走路踩 · 空格 跳起来坐下 · R 大笑') : 'A3 还能撑', hp2 = clamp(1 - sim.D / 1.9, 0, 1) * (sim.stage === 3 ? 0 : 1) + (sim.stage === 3 && !sim.fell ? .22 * sim.up : 0), key = s + a + hp2.toFixed(2);
    if (key === this.last) return; this.last = key; const t = this.box.children[0]; t.textContent = s; t.classList.toggle('low', s <= 10); this.box.children[1].firstChild.style.transform = `scaleX(${hp2})`; this.box.children[2].textContent = a; }};
  hud.box.hidden = true;
  const flashEl = el('gnFlash'); const flash = v => { if (REDUCED) return; flashEl.style.transition = 'none'; flashEl.style.opacity = v; void flashEl.offsetWidth; flashEl.style.transition = 'opacity .5s'; flashEl.style.opacity = 0; };
  const cardEl = el('gnCard', '', 'panel'); cardEl.hidden = true; cardEl.setAttribute('role', 'dialog'); let cardT = 0;
  const rm = v => v.toLocaleString('en-MY', {minimumFractionDigits:2, maximumFractionDigits:2});
  function cardLater(){ clearTimeout(cardT); cardT = setTimeout(() => { if (mode === 'naiwa' && !G.on) card2(); }, 1500); }
  /* what it all came to: {total, rows: [{name, n, sum}], line}. Only a joke: nothing is ever taken from the wallet */
  function bill(){
    const s = G.score, part = s.a3 ? 1 : N ? sim.gone / N : 0, rows = [];
    if (part > .01) rows.push([s.a3 ? 'A3 百姓大楼 × 1（整栋）' : `A3 百姓大楼 × ${Math.round(part * 100)}%`, 88000000 * part]); if (s.win) rows.push([`窗户 × ${s.win}`, s.win * 380]); if (part > .3) rows.push(['图书馆的书（全部逾期）', 1000000 * .2 * 7]);
    if (s.tree) rows.push([`树 × ${s.tree}`, s.tree * 650]); if (s.lamp) rows.push([`路灯、长椅 × ${s.lamp}`, s.lamp * 1200]); if (s.car) rows.push([`停着的车 × ${s.car}`, s.car * 46000]); if (s.npc) rows.push([`被吓跑的同学 × ${s.npc}（奶茶赔礼）`, s.npc * 9.9]);
    const sum = rows.reduce((a, r) => a + r[1], 0), line = s.a3 ? '校方回复：系统显示这栋楼「维护中」，明天早八照常上课。' : part > .3 ? '校方回复：剩下那半边先当露天图书馆用。' : sum > 0 ? '校方回复：下次变大请提前三个工作日填表。' : '校方回复：谢谢你什么都没碰。';
    return {total:Math.round(sum * 100) / 100, rows:rows.map(r => ({name:r[0], sum:Math.round(r[1] * 100) / 100})), line};
  }
  function card2(){
    const {total, rows, line} = bill();
    cardEl.innerHTML = `<div class="eyebrow">变身结束</div><h2><small>本次损失</small>RM ${rm(total)}</h2><ul>${rows.map(r => `<li><span>${r.name}</span><b>RM ${rm(r.sum)}</b></li>`).join('')}</ul><p>${line}<br>账单已寄给奶娃，奶娃不识字。（开玩笑的，不扣你的钱）</p><div class="hrow"><button class="btn primary" type="button">知道了</button></div>`; cardEl.hidden = false; const b = cardEl.querySelector('button'); b.addEventListener('click', () => { cardEl.hidden = true; canvas.focus({preventScroll:true}); }); sfx.ding();
  }

  /* ---------- cutting, a slice at a time ---------- */
  const job = (function*(){ yield* cutJob(); yield* finishCut(); warm = true; yield* warmUp(); warm = false; })(); let cutMs = 0;
  function cutStep(){ if (ready) return true; const t = performance.now(), q = job.next(); if (q.done) ready = true; cutMs += performance.now() - t; return ready || q.value; }

  /* ---------- new materials, without a pause ----------
     three.js r128 asks the driver for a new program's uniforms the moment it has linked it, and that waits until the driver is done: up to 0.4 s each. So every program is linked
     first, that first question is refused (the program stays in three.js's own list), and it is only drawn when the driver says it has finished in the background. */
  const GL = renderer.getContext(), PAR = GL.getExtension('KHR_parallel_shader_compile'), LATER = {};
  function linkOnly(o, mat, depth){
    const programs = renderer.info.programs, n = programs.length, chk = renderer.debug.checkShaderErrors, lights = [], S = Object.create(scene); let made = null;
    scene.traverseVisible(l => { if (l.isLight) lights.push(l); }); S.traverseVisible = f => lights.forEach(f); S.traverse = f => f({material:mat, geometry:o.geometry, isInstancedMesh:o.isInstancedMesh, instanceColor:o.instanceColor}); if (depth) S.fog = S.environment = null;
    const rt = renderer.getRenderTarget(); if (depth) renderer.setRenderTarget(sun.shadow.map);
    renderer.debug.checkShaderErrors = false; GL.getProgramParameter = function(p, w){ if (w === GL.ACTIVE_UNIFORMS) throw LATER; return WebGL2RenderingContext.prototype.getProgramParameter.call(GL, p, w); };
    try { renderer.compile(S, camera); } catch(e){ if (e !== LATER) throw e; } finally { delete GL.getProgramParameter; renderer.debug.checkShaderErrors = chk; if (depth) renderer.setRenderTarget(rt); }
    if (programs.length > n) made = programs[programs.length - 1].program; return made;
  }
  function* warmUp(){
    const all = [...meshes.map(m => m.o), dMesh, heapMesh, footIM, crater, ownBlob, ...Object.values(kinds).map(k => k.im), ...rings.map(q => q.m)], seen = new Set(), todo = [], made = [], T1 = performance.now(), late = ms => performance.now() - T1 > ms;
    if (PAR && window.WebGL2RenderingContext && GL instanceof WebGL2RenderingContext){
      for (const o of all){ for (const [m, d] of [[o.material, false], [o.castShadow && o.customDepthMaterial, true]]) if (m && !seen.has(m)){ seen.add(m); todo.push([o, m, d]); } }
      /* inside a real frame: the same target, tone and lights as the real drawing, so the program made is the one that will be asked for */
      const before = scene.onBeforeRender; scene.onBeforeRender = function(r, sc2, cam){ before.apply(this, arguments); if (cam === camera && todo.length){ const [o, m, d] = todo.shift(); if (!d || sun.shadow.map) { const p = linkOnly(o, m, d); if (p) made.push(p); } } };
      while (todo.length && !late(6000)) yield 'wait';
      scene.onBeforeRender = before;
      while (made.some(p => !GL.getProgramParameter(p, PAR.COMPLETION_STATUS_KHR)) && !late(9000)) yield 'wait';
      for (const p of made) if (!GL.getProgramParameter(p, GL.LINK_STATUS)) console.error('72-giant: a shader does not link', GL.getProgramInfoLog(p));
    }
    /* then draw everything once, two things a frame and shrunk to nothing, so the vertices and textures are on the card too */
    if (!original) return;
    sc.fill(0); upload(); root.visible = true;
    for (let k = 0; k < all.length && !late(12000); k += 2){
      const now = all.slice(k, k + 2), was = now.map(o => o.visible), f = renderer.info.render.frame; now.forEach(o => { o.visible = true; }); renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
      while (renderer.info.render.frame < f + 2 && !late(12000)) yield 'wait';
      now.forEach((o, i) => { if (original || !meshes.some(m => m.o === o)) o.visible = was[i]; });
    }
    sc.fill(1); upload(); if (original) root.visible = false;
  }

  return {load, canStart, start, cutStep, bill, parts:{dust:dMesh, dustGeo:dGeo, kinds, cells:() => meshes.map(m => m.o), heap:heapMesh}, finish, jump:doJump, laugh:doLaugh, reset:hardReset, G, sim, hit:hitA3, get ready(){ return ready; }, get info(){ return {cells:N, cutMs:Math.round(cutMs), original, home:N ? stt.filter(v => v === HOME).length : 0, trees:trees.list.length, cars:carsHit.size, flee:fleeing.size, bits:Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.st.reduce((a, s) => a + (s ? 1 : 0), 0)])), tris:meshes.map(m => [m.b.kind, m.o.geometry.attributes.position.count / 3])}; }};
  }
})();
