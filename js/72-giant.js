/* XMUM 校园漫游 · 巨型奶娃：奶娃模式里按 B（手机点「变大」）变成 35 米高，一分钟里能把全校的楼拆掉；结束后楼、树、车、路人全部还原。
 *
 * 给别的文件用的接口（window.XGiant，只有它算数，别的字段是测试用的）：
 *   XGiant.prepare('A3') → Promise   提前把这栋楼切好、材质编译好。分帧做，不会卡住画面；可以重复调用，做过的直接返回。名字按开头认：'A3'、'LY6'、'B1'……
 *                                    不调用也行，start() 会自己补，但刚变大的一两秒里楼还踩不动。
 *   XGiant.start(opts)   → true / false（现在不能变大，比如在车上、在室内、楼还在长回来）
 *       opts.intro   true：开局模式。不弹结算卡、不进冷却、不记纪录、不加时，也不弹「先下车」这类提示，由调用方接手
 *       opts.time    变大多少秒（不写是 60；平时每拆一栋加 1 秒，最多加 10 秒）
 *       opts.target  'A3'：先把奶娃放到这栋楼正门外 42 米（按一次跳就能砸中）、脸朝楼；不写就在原地变大。只想切楼不想挪人：加 place:false
 *       opts.orb     坐下和大笑时镜头最多往侧面转多少（弧度）；不写时开局模式是 .3，平时是 1
 *       opts.onEnd   function(bill)：正常结束（缩回原样）时调用一次；中途切模式、中途被 reset 时 bill 是 null
 *   XGiant.abort()                   立刻退出并全部还原，不调用 onEnd，没在玩时调用也没事
 *   XGiant.sit()         → true/false 坐一下（等于按空格）；现在坐不了就返回 false
 *   XGiant.collapse('A3')→ true/false 保底：让这栋楼马上整栋塌，灰尘声音照常。只要叫一次，重复叫也没事；没在变大或楼还没切好返回 false
 *   XGiant.state         null，或 {phase:'grow'|'on'|'shrink'|'off', canSit, left: 还剩几秒, stage: 0 没碰 1 裂了 2 塌了一部分 3 全塌, fell: 塌完了, down: 拆了几栋}；stage 和 fell 说的是 opts.target 那栋（不写是 A3）
 *   XGiant.lock          默认 null。别的文件可以放一个函数：返回 '' 能变大，返回一句话就不能，并提示这句话。intro 模式不受它管
 *   变大期间 body 有 giant，开局模式另有 gn-intro
 *   XGiant.on / XGiant.ready         正在变大（含准备中）/ A3 已经切好
 *   XGiant.still                     变大期间 = 变大前站的位置 {x, y, z, h}，平时 null。js/net.js 用它：别人看到的你一直站在原地，是普通大小
 *   bill = {total: 总额（林吉特，数字）, rows: [{name: '树 × 32', sum: 20800}, …], line: '校方回复：…', count: 拆了几栋, best: 最贵的一栋, silly: 最离谱的一项, title: 称号}
 *       金额只是玩笑，不动钱包。
 *
 * 加载时只放一个按钮、一张排行榜的登记和这几个函数，其余全在第一次用到时才分帧建；楼也是走到附近才切，近的先切。
 *
 * 做法：
 *   1. 哪些楼能拆、怎么塌、值多少钱都在 SPEC 表里。楼的真实网格（structures 里登记的那几组）按泰森多边形切成一两百到五百多块，贴图坐标跟着切，拼回去和原楼一样。
 *      同款的楼（LY 八栋、A 区四栋、研究生中心七栋）只切一次，共用顶点。平时画原来的楼，一挨打就换成碎块。
 *   2. 每个顶点记着自己的块号，顶点着色器从一张小数据贴图（uCells，每栋楼占五行）里读这块的位置、旋转、缩放。
 *   3. use(b) 把一栋楼的数据换到手上，下面的 N、P、sim、HX……都指这一栋；on(b, f) 临时换一下再换回来。
 *   4. 塌法在 FAM 里：A3 先一边再全塌；A 区先掉屋顶、再砸一下倒墙，别的大屋顶一下就滑下来倒掉；LY 整栋倒下去砸旁边的；食堂和音乐厅从中间塌；D 区一层压一层；B1 一段接一段。
 *   5. 塌完、不动了的楼不再计算，只画剩下的那几十块（settle）。同时在动的碎块有总上限（LOOSE_MAX）。
 *   6. 小碎片用 InstancedMesh，废墟堆是一张高度图，灰尘是一次绘制的公告板。这三样全校共用一份。
 *   7. 巨型期间整个 updateNaiwaMode 换成 giantFrame：任务、光圈、保安、上车、进门都停住；暂停和切后台时跟着游戏一起停。
 *   8. 切模式（gx.leave）立刻 hardReset()：全部还原。藏原楼用 js/98-perf.js 的 XPerfHide()，合批不用拆。碰撞、小地图用的数据不改。 */
'use strict';
(() => {
  if (typeof structures === 'undefined' || !structures.some(s => s.info && /^A3/.test(s.info.name || ''))) return;
  let core = null;

  /* ---------- the thin outer layer: the button, the key, the board and the interface. Nothing else exists until it is asked for ---------- */
  const it = build(), waits = []; let pending = null, loading = null, looping = false;
  const pump = (step, ms) => new Promise((ok, no) => { const go = () => { try { const t = performance.now(); let q; do q = step(); while (!q && performance.now() - t < ms); if (q) ok(); else setTimeout(go, 6); } catch(e){ no(e); } }; go(); });
  /* the engine itself (textures, pools, sounds, the giant) */
  function engine(){ return loading || (loading = pump(() => { const q = it.next(); if (q.done) core = q.value; return q.done; }, 7).then(() => { const D = Object.getOwnPropertyDescriptors(core); for (const k in D) if (k in window.XGiant) delete D[k]; Object.defineProperties(window.XGiant, D); })); }
  /* then buildings, one at a time: first the ones somebody waits for, and while he is big whichever is nearest */
  function loop(){
    if (looping) return; looping = true;
    const go = () => {
      try { const t = performance.now(), ms = core.G.on ? 4.5 : 8; let q;
        do { q = core.cutStep(waits.length ? waits[0].what : ''); while (waits.length && core.isReady(waits[0].what)) waits.shift().ok(true); } while (q === 1 && performance.now() - t < ms);
        if (!q || (!waits.length && !core.G.on && !core.midCut)) looping = false; else setTimeout(go, q === 2 ? 14 : 6);
      } catch(e){ looping = false; console.error('72-giant', e); while (waits.length) waits.shift().no(e); }
    }; go();
  }
  function prepare(what){ return engine().then(() => new Promise((ok, no) => { waits.push({what:what || 'A3', ok, no}); loop(); })); }
  const lockWhy = () => { try { return typeof XGiant.lock === 'function' ? XGiant.lock() || '' : ''; } catch(e){ return ''; } };
  function canStart(o){
    if (pending || (core && (core.G.on || core.G.st !== 'off'))) return '';
    if (mode !== 'naiwa' || (!o.intro && (gx.paused || (window.XCine && XCine.on)))) return '现在不行';
    if (!o.intro){ const w = lockWhy(); if (w) return w; }
    if (driving) return '先下车再变大'; if (indoorNow()) return '到室外再变大'; if (gx.busy() || (typeof RC !== 'undefined' && RC.st && RC.st !== 'idle')) return '先把手上的挑战做完';
    if (!o.intro){ if (document.body.classList.contains('q-talking')) return '先听对方把话说完'; if (nw.state !== 'idle' || nw.air) return '站稳了再变大'; }
    return core ? core.canStart() : 'ok';
  }
  function start(o){
    o = o && !(o instanceof Event) ? o : {}; const w = canStart(o); if (w !== 'ok'){ if (w && !o.intro) toast(w, '', 1400); return false; }
    if (core){ core.start(o); loop(); return true; }
    pending = o; btn.disabled = true; engine().then(() => { if (pending !== o) return; pending = null; btn.disabled = false; if (canStart(o) === 'ok'){ core.start(o); loop(); } else if (o.onEnd) o.onEnd(null); }); return true;
  }
  function abort(){ pending = null; btn.disabled = false; if (core){ core.G.opt = {}; core.reset(); } }
  const btn = document.createElement('button'); btn.id = 'gnBtn'; btn.type = 'button'; btn.innerHTML = '<b>变大</b><kbd>B</kbd>'; acts.appendChild(btn); btn.addEventListener('pointerdown', e => { e.preventDefault(); ac(); start(); });
  { const s = document.createElement('style'); s.textContent = '#gnBtn{grid-column:1/-1;border-color:#e2502f!important} #gnBtn:disabled{opacity:.55} body:not([data-mode=naiwa]) #gnBtn{display:none}'; document.head.appendChild(s); }
  window.addEventListener('keydown', e => { if (e.code !== 'KeyB' || e.repeat || mode !== 'naiwa' || gx.paused || e.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return; start(); }, true);
  window.XGiant = {prepare, start, can:() => canStart({}) === 'ok', abort, lock:null, sit:() => !!core && core.sitNow(), collapse:n => !!core && core.force(n), get state(){ return core ? core.stateNow() : null; }, get on(){ return !!pending || !!(core && core.G.on); }, get ready(){ return !!(core && core.isReady('A3')); }, get still(){ return core ? core.G.still : null; }};
  /* the leaderboard: the same 小游戏 tab as 宿舍搜刮, /mini/giant/{uid} (no new database rule). Whole numbers, in units of RM 10,000, never more than the whole campus is worth */
  const REC = 'xmum-giant', CAP = 160000, own = () => { try { const v = +JSON.parse(localStorage.getItem(REC) || '{}').best; return isFinite(v) && v > 0 ? Math.min(CAP, Math.floor(v)) : 0; } catch(e){ return 0; } }, EN = () => !!window.XI18N && XI18N.lang === 'en', big = v => EN() ? 'RM ' + (v >= 1e5 ? (v / 1e5).toFixed(2) + 'B' : (v / 100).toFixed(1) + 'M') : v >= 1e4 ? 'RM ' + (v / 1e4).toFixed(2) + ' 亿' : 'RM ' + Math.round(v) + ' 万';
  if (window.XMini && XMini.addBoard) XMini.addBoard({id:'giant', name:'巨型奶娃', icon:'🦶', fmt:v => big(Math.min(CAP, +v || 0)), what:'🦶 巨型奶娃：变大一次拆掉的总额。只是玩笑，不扣钱也不发钱', empty:'还没人变大过。奶娃模式里按 B 试试', local:own});
  /* everything below is built the first time somebody turns big (or somebody calls prepare()), a few milliseconds at a time: `yield` marks where it may stop and go on in the next slice */
  function* build(){

  const TALL = 35, BIG = TALL / (1.825 * NAI_S), BODY_R = 8.2;
  const R = Math.random, rr = (a, b) => a + R() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const backOut = k => { const c = 1.9; k -= 1; return 1 + (c + 1) * k * k * k + c * k * k; };
  const Q = XQ.tier, pick = (a, b, c) => Q === 0 ? a : Q === 1 ? b : c;   /* sizes of the pools are fixed when the page loads */

  /* ====================================================================================================================
     1. which buildings can come down, how each kind of them does it, and what it costs
     fam: a3 = one wing, then the rest · roof = the big roof slides off, then the walls open outward · tip = pushed over sideways, takes the next one along
          cave = the wide roof goes in the middle · stack = floor onto floor · row = one stretch after another, from the end that was hit · small = flat at one step
     hp: a jump is worth 1, so 1.75 is two of them; every building that goes makes the next hit 12 % harder, and from the seventh on one is enough · two: the first hit brings the roof down
     dim: pieces along x, y, z on 高清 · wall: how high the floors inside go ('auto': read from the walls, wing by wing) · fl: height of a storey. All other sizes are read from the model
     ==================================================================================================================== */
  const SPEC = [
    [/^A3/, {fam:'a3', key:'a3', dim:[10, 8, 8], hp:1.75, price:88e6, fl:3.6, own:true, joke:['图书馆的书（全部逾期）', 14000, 100]}],
    [/^A[1245]$/, {fam:'roof', key:'a', two:true, hp:1.75, dim:[8, 6, 8], price:42e6, wall:20.5, fl:3.7, joke:['投影仪 × 64（本来就连不上）', 64, 1850]}],
    [/^国际学术交流中心/, {fam:'roof', key:'ia', solo:true, dim:[6, 5, 5], price:23e6, wall:18, fl:4, nm:'国际学术交流中心', unit:'段', joke:['还没开始的茶歇 × 1', 1, 3888]}],
    [/^研究生/, {fam:'roof', key:'g', dim:[6, 5, 5], price:31e6, wall:14.5, fl:3.6, nm:'研究生中心', joke:['跑了三个月的实验数据（没备份）', 1, 90000]}],
    [/^LY\d$/, {fam:'tip', key:'ly', hp:1.75, dim:[5, 10, 5], price:66e6, wall:'auto', fl:3, joke:['晾在阳台上的衣服 × 1,204', 1204, 38]}],
    [/^LY3/, {fam:'cave', key:'ly3', roofy:true, dim:[7, 3, 8], price:18e6, wall:15, fl:5, joke:['食堂今天的鸡腿 × 860', 860, 6.5]}],
    [/^D\d$/, {fam:'stack', key:'d', hp:1.75, solo:true, dim:[9, 5, 6], price:28e6, wall:20, fl:3, joke:['没写完的作业 × 312', 312, .5]}],
    [/^D6/, {fam:'cave', key:'d6', roofy:true, dim:[11, 3, 11], price:16e6, wall:11, fl:4.6, joke:['打到一半的奶茶 × 240', 240, 9.9]}],
    [/^B1/, {fam:'row', key:'b1', hp:1.75, grey:true, dim:[15, 4, 7], price:52e6, wall:19, fl:4.4, joke:['社团借走没还的桌子 × 77', 77, 260]}],
    [/音乐厅/, {fam:'cave', key:'hall', grey:true, dim:[7, 4, 6], price:47e6, wall:0, joke:['三角钢琴 × 1（刚调好音）', 1, 980000]}],
    [/^东门/, {fam:'small', key:'gate', dim:[2, 3, 5], price:1.2e6, wall:0, hp:.05, joke:['升降杆 × 1（本来就是开着的）', 1, 4500]}],
    [/^音乐岛/, {fam:'small', key:'isle', dim:[7, 3, 7], price:6e6, wall:0, hp:.2, low:1.7, joke:['天鹅的精神损失费', 1, 5200]}]
  ];   /* not here, on purpose: the founder's statue and the school's name stone. He walks round the first and steps over the second */
  const nameOf = s => (s.lbls[0] && s.lbls[0].el.textContent) || (s.info && s.info.name) || '';

  let clk = 0, looseAll = 0; const LOOSE_MAX = pick(260, 600, 1100);   /* clk: seconds of simulated time (slow motion and pauses included); looseAll: pieces in the air on the whole campus */
  const HOME = 0, LOOSE = 1, REST = 2, DEAD = 3, BACK = 4, KEEP = 5, ROWS = 5, VN = 11;
  const blds = [], cuts = new Map();
  /* one building: its own frame (origin on the ground in the middle, axes along the walls), its pieces' state, its heap, its ground */
  { const v = new THREE.Vector3(), inv = new THREE.Matrix4(), m = new THREE.Matrix4(), seenKey = {}, count = {}, shapes = {};   /* same kind but another size (LY1): a cut of its own */
    for (const s of structures){
      const nm0 = nameOf(s), hit0 = SPEC.find(q => q[0].test(nm0)); if (!hit0 || !s.groups.length) continue;
      const sp = hit0[1], k = count[sp.key] = (count[sp.key] || 0) + 1, sig = s.cols.map(c => c.t ? 'r' + c.r.toFixed(1) : c.hx.toFixed(1) + 'x' + c.hz.toFixed(1)).join(), key = sp.solo ? sp.key + k : sp.key + (shapes[sp.key] = shapes[sp.key] || []).concat(sig).indexOf(sig), f = s.fps[0], bx = s.cols.find(c => !c.t);
      s.groups.forEach(g => g.updateMatrixWorld(true));
      if (!sp.solo && !shapes[sp.key].includes(sig)) shapes[sp.key].push(sig);
      const F = {x:f ? f.x : s.groups[0].position.x, z:f ? f.z : s.groups[0].position.z, y:s.groups[0].userData.base.y, rot:f && f.rot != null ? f.rot : f || !bx ? 0 : Math.atan2(bx.s, bx.c)};
      let q = seenKey[key];
      if (!q){   /* the size, from the real vertices */
        const box = new THREE.Box3(); inv.makeRotationY(F.rot).setPosition(F.x, F.y, F.z).invert(); let n = 0;
        for (const g of s.groups){ const os = []; g.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.xp && o.geometry.attributes.position && o.geometry.attributes.position.count) os.push(o); });
          for (const o of os){ const p = o.geometry.attributes.position, b1 = new THREE.Box3(); m.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < p.count; i++){ b1.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m)); if (++n % 3000 === 0) yield; } if (b1.max.y > .7) box.union(b1); } }
        box.min.y = 0; const own = sp.own; q = seenKey[key] = {ox:own ? 0 : (box.min.x + box.max.x) / 2, oz:own ? 0 : (box.min.z + box.max.z) / 2, box, HX:own ? f.w / 2 : (box.max.x - box.min.x) / 2 - 1.5, HZ:own ? f.d / 2 : (box.max.z - box.min.z) / 2 - 1.5}; box.translate(v.set(-q.ox, 0, -q.oz));
      }
      F.c = Math.cos(F.rot); F.s = Math.sin(F.rot); { const x = F.x + q.ox * F.c + q.oz * F.s, z = F.z - q.ox * F.s + q.oz * F.c; F.x = x; F.z = z; }
      const root = new THREE.Group(); root.position.set(F.x, F.y, F.z); root.rotation.y = F.rot; root.userData.xp = true; root.visible = false; scene.add(root); root.updateMatrixWorld(true); s.lbls.forEach(L => L.el.classList.add('gn'));
      const total = structures.filter(o => hit0[0].test(nameOf(o))).length;
      blds.push({id:blds.length, name:sp.nm ? sp.nm + (total > 1 ? sp.unit ? '第' + '一二三四'[k - 1] + sp.unit : ' ' + k + ' 号楼' : '') : nm0, sp, key, ST:s, F, root, BOX:q.box, HX:q.HX, HZ:q.HZ, TOP:q.box.max.y, rad:Math.hypot(q.HX, q.HZ), spread:sp.fam === 'tip' ? q.box.max.y * .83 : 0, ready:false, original:true, still:false, a:null, cut:null, meshes:[], sim:newSim()}); yield;
    } }
  function newSim(){ return {stage:0, D:0, tStage:0, next:'', nextT:0, nextP:null, sw:[0, 0, 0, 0], lean:[0, 0], check:0, gone:0, tDown:0, tFell:0, fell:false, up:1, back:false, backT:0, wing:1, emit:[], heapOn:0, bodyPush:null, lights:1, lightsOut:0, busy:0, hf:0, top2:false, thuds:0, thT:0, tip:null, pan:null, chain:0, roofT:0}; }

  /* ---------- the building at hand. Everything below that says N, P, sim, HX … means this one; on(b, f) does f with b at hand and puts the last one back ---------- */
  let B = null, ST, F, root, sim, HX, HZ, TOP, DIM, N = 0, C, E, layer, colOf, below, side4, isRoof, isWall, P, V, W, O, stt, T0, K1, sc, brk, crk, crkTo, crkT, dim, bnc, crushIt, sld, bk, data, src, colTop, gnd, GN, GS, hp, hs, hNoise, hPos, HN, HM, cw, cd, heapGeo, heapMesh;
  function use(b){
    if (B === b || !b) return; B = b; ({ST, F, root, sim, HX, HZ, TOP} = b); const a = b.a, c = b.cut;
    if (c) ({DIM, N, C, E, layer, colOf, below, side4, isRoof, isWall} = c); else N = 0;
    if (a) ({P, V, W, O, stt, T0, K1, sc, brk, crk, crkTo, crkT, dim, bnc, crushIt, sld, bk, data, src, colTop, gnd, GN, GS, hp, hs, hNoise, hPos, HN, HM, cw, cd, heapGeo, heapMesh} = a);
  }
  const fresh = b => { if (B === b) B = null; };   /* after a building has been cut: the next use() must read it again */
  function on(b, f){ const was = B; use(b); try { return f(); } finally { if (was) use(was); } }
  const toX = (x, z) => F.x + x * F.c + z * F.s, toZ = (x, z) => F.z - x * F.s + z * F.c;
  const inX = (x, z) => (x - F.x) * F.c - (z - F.z) * F.s, inZ = (x, z) => (x - F.x) * F.s + (z - F.z) * F.c;
  const showReal = v => { ST.groups.forEach(g => { g.visible = v; }); if (window.XPerfHide) XPerfHide(ST.groups, !v); };
  /* ground heights round the building, sampled once (groundAt walks lakes and ramps: too slow for hundreds of pieces a frame) */
  function ground(x, z){
    const u = clamp(x / GS + GN / 2, 0, GN - .001), v = clamp(z / GS + GN / 2, 0, GN - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * (GN + 1) + i;
    return (gnd[k] * (1 - a) + gnd[k + 1] * a) * (1 - b) + (gnd[k + GN + 1] * (1 - a) + gnd[k + GN + 2] * a) * b;
  }

  /* ====================================================================================================================
     2. cutting a building into pieces (once for all buildings of the same model)
     ==================================================================================================================== */
  /* the materials of a building in the order they turn up: two of the same model differ only in these (the letters on the sign, which windows are lit) */
  const matsOf = s => { const L = []; for (const g of s.groups) g.traverse(o => { if (o.isMesh && !o.userData.xp && !o.userData.xpKid && !L.includes(o.material)) L.push(o.material); }); return L; };
  const pieceMats = new Map();
  function pieceMat(src, kind){
    let m = pieceMats.get(src); if (m) return m; m = src.clone(); m.defines = Object.assign({}, m.defines, src.defines); if (kind !== 'wash') m.side = THREE.DoubleSide;   /* clone() forgets the switches of js/21-look.js */
    patch(m, kind !== 'wash', kind === 'wall'); m._src = src; pieceMats.set(src, m); return m;
  }
  function* makeCut(b){
    const matList = matsOf(b.ST), sp = b.sp, D0 = sp.dim, kq = pick(.72, .86, 1), DIM = sp.fam === 'a3' ? pick([6, 6, 6], [8, 7, 7], [10, 8, 8]) : [Math.max(2, Math.round(D0[0] * kq)), sp.fam === 'tip' ? pick(8, 9, 10) : Math.max(3, Math.round(D0[1] * (Q ? 1 : .85))), Math.max(2, Math.round(D0[2] * kq))];
    const BOX = b.BOX, TOP = b.TOP, HX = b.HX, HZ = b.HZ, rs = mkRng(30303);
    const cellW = [(BOX.max.x - BOX.min.x) / DIM[0], (BOX.max.y - BOX.min.y) / DIM[1], (BOX.max.z - BOX.min.z) / DIM[2]], NS = DIM[0] * DIM[1] * DIM[2];
    const sid = (x, y, z) => (y * DIM[2] + z) * DIM[0] + x, seeds = new Float32Array(NS * 3);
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
    function clip(poly, p){   /* a vertex is [x, y, z, nx, ny, nz, u, v, r, g, b] */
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
    const area = new Float32Array(NS + 1), roofA = new Float32Array(NS + 1), wallA = new Float32Array(NS + 1), lo = new Float32Array(NS * 3 + 3).fill(1e9), hi = new Float32Array(NS * 3 + 3).fill(-1e9);
    function put(b, poly, s){
      for (let k = 1; k + 1 < poly.length; k++){
        const T = [poly[0], poly[k], poly[k + 1]];
        const ux = T[1][0] - T[0][0], uy = T[1][1] - T[0][1], uz = T[1][2] - T[0][2], vx = T[2][0] - T[0][0], vy = T[2][1] - T[0][1], vz = T[2][2] - T[0][2];
        const A = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; if (A < 1e-4) continue;
        area[s] += A; if (b.kind === 'roof') roofA[s] += A; if (b.kind === 'wall') wallA[s] += A;
        for (const v of T){ for (let i = 0; i < VN; i++) b.v.push(v[i]); b.cell.push(s); for (let a = 0; a < 3; a++){ lo[s * 3 + a] = Math.min(lo[s * 3 + a], v[a]); hi[s * 3 + a] = Math.max(hi[s * 3 + a], v[a]); } }
      }
    }
    function addTri(b, T, flat){
      if (flat){ put(b, T, NS); return; }   /* paving and the like stays where it is */
      let e = 0; for (let k = 0; k < 3; k++){ const a = T[k], c = T[(k + 1) % 3]; e = Math.max(e, Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2])); }
      if (e < 1.9){ put(b, T, nearest((T[0][0] + T[1][0] + T[2][0]) / 3, (T[0][1] + T[1][1] + T[2][1]) / 3, (T[0][2] + T[1][2] + T[2][2]) / 3)); return; }
      const r = [0, 1, 2].map(a => [Math.max(0, gi(Math.min(T[0][a], T[1][a], T[2][a]), a) - 1), Math.min(DIM[a] - 1, gi(Math.max(T[0][a], T[1][a], T[2][a]), a) + 1)]);
      for (let j = r[1][0]; j <= r[1][1]; j++) for (let k = r[2][0]; k <= r[2][1]; k++) for (let i = r[0][0]; i <= r[0][1]; i++){
        const s = sid(i, j, k); let P = T;
        for (const p of planesOf(s)){ P = clip(P, p); if (P.length < 3) break; }
        if (P.length >= 3) put(b, P, s);
      }
    }
    const tiers = [], jobs = [];   /* tiers: the storeys' outlines of A3, read from its wall meshes: [half x, half z, top] */
    { const inv = new THREE.Matrix4().copy(b.root.matrixWorld).invert(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), list = [], bb = new THREE.Box3();
      for (const g of b.ST.groups) g.traverse(o => { if (o.isMesh && !o.userData.xp && !o.userData.xpKid && o.geometry.attributes.position && o.geometry.attributes.position.count) list.push(o); });
      /* a mesh only this building has, among buildings that share all the rest (its number): it must not turn up on the others */
      const same = blds.find(o => o !== b && o.key === b.key), G2 = new Set(); if (same) for (const g of same.ST.groups) g.traverse(o => { if (o.isMesh) G2.add(o.geometry); }); const pooled = list.some(o => G2.has(o.geometry));
      for (const o of list){
        const m = o.material; let q; if (pooled && m === decoMat && !G2.has(o.geometry)) continue;
        if (m === washMat) q = bucket('wash', 'wash', m); else if (m === eaveMat) q = bucket('eave', 'eave', m);
        else if (m.map && m.emissiveMap) q = bucket(m.uuid, 'wall', m); else if (m.map && m.map === tileTex) q = bucket(m.uuid, 'roof', m); else if (m.map) q = bucket(m.uuid, 'sign', m);
        else if (m.transparent || m.metalness > .05 || (m.emissive && m.emissive.getHex())) q = bucket(m.uuid, 'plain', m);
        else q = bucket(m.vertexColors ? m.uuid : decoMat.uuid, 'solid', m.vertexColors ? m : decoMat);
        const reps = o.isInstancedMesh ? o.instanceMatrix.count : 1; bb.makeEmpty();
        for (let r = 0; r < reps; r++){ M.multiplyMatrices(inv, o.matrixWorld); if (o.isInstancedMesh){ o.getMatrixAt(r, I); M.multiply(I); } jobs.push([q, o.geometry, M.clone(), m.color && q.kind === 'solid' ? m.color : null, false]); }
        if (!o.isInstancedMesh){ bb.setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(M); jobs[jobs.length - 1][4] = bb.max.y < .7 && q.kind !== 'wash'; if (q.kind === 'wall') tiers.push([(bb.max.x - bb.min.x) / 2, (bb.max.z - bb.min.z) / 2, bb.max.y]); }
      } }
    tiers.sort((a, b) => b[0] * b[1] - a[0] * a[1]);
    { const N3 = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3(); let c = 0;
      for (const [q, geo, mat, col, flat] of jobs){
        const p = geo.attributes.position, nr = geo.attributes.normal, uv = geo.attributes.uv, cl = geo.attributes.color, ix = geo.index, cnt = ix ? ix.count : p.count; N3.getNormalMatrix(mat);
        for (let t = 0; t < cnt; t += 3){
          const T = [];
          for (let k = 0; k < 3; k++){
            const i = ix ? ix.getX(t + k) : t + k; v.fromBufferAttribute(p, i).applyMatrix4(mat); if (nr) n.fromBufferAttribute(nr, i).applyMatrix3(N3).normalize(); else n.set(0, 1, 0);
            const r = cl ? cl.getX(i) : 1, g = cl ? cl.getY(i) : 1, bl = cl ? cl.getZ(i) : 1;
            T.push([v.x, v.y, v.z, n.x, n.y, n.z, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, col ? r * col.r : r, col ? g * col.g : g, col ? bl * col.b : bl]);
          }
          addTri(q, T, flat); if (++c % 40 === 0) yield;
        }
      } }
    /* inside: floors, rooms and (A3 is the library) shelves full of books, so an opened-up building shows its storeys instead of an empty shell */
    const S = bucket(decoMat.uuid, 'solid', decoMat), Cq = new THREE.Color();
    const quad = (a, b, c2, d, nx, ny, nz, col) => { Cq.set(col); const mk = q => [q[0], q[1], q[2], nx, ny, nz, 0, 0, Cq.r, Cq.g, Cq.b]; const A = mk(a), B = mk(b), D = mk(c2), E = mk(d); addTri(S, [A, B, D]); addTri(S, [A, D, E]); };
    const FC = ['#b8a88e', '#a9a79f'], WCS = ['#eadfca', '#dfe5dc', '#e9d9c4', '#dde3ea'], FLH = sp.fl;
    if (sp.fam === 'a3'){
      const flo = Math.floor((tiers[tiers.length - 1][2] - 1) / FLH);
      for (let f = 1; f <= flo; f++){
        const y = 1 + f * FLH, t = tiers.find(q => q[2] >= y - .5) || tiers[tiers.length - 1], hx = t[0] - .25, hz = t[1] - .25;
        quad([-hx, y, -hz], [-hx, y, hz], [hx, y, hz], [hx, y, -hz], 0, 1, 0, FC[f % 2]); quad([-hx, y - .42, -hz], [hx, y - .42, -hz], [hx, y - .42, hz], [-hx, y - .42, hz], 0, -1, 0, '#d8d3c8'); yield;
        const y0 = y - FLH, y1 = y - .42, WC = WCS[f % 4];
        for (let i = -3; i <= 3; i++) for (let k = -3; k < 3; k++){ if (rs() < .42) continue; const x = i * 11 + rs() * 2, z0 = k * hz / 3, z1 = (k + 1) * hz / 3; if (Math.abs(x) < hx) quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], 1, 0, 0, WC); }
        for (let i = -3; i <= 3; i++) for (let k = -3; k < 3; k++){ if (rs() < .42) continue; const z = i * 10 + rs() * 2, x0 = k * hx / 3, x1 = (k + 1) * hx / 3; if (Math.abs(z) < hz) quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], 0, 0, 1, WC); }
        yield;
        if (f > 1 && f < 8) for (let k = 0; k < pick(6, 14, 22); k++){
          const x = (rs() * 2 - 1) * (hx - 5), z = (rs() * 2 - 1) * (hz - 3), al = rs() < .5;
          for (let q = 0; q < 4; q++){ const g = new THREE.BoxGeometry(al ? 1.25 : .7, 2.3, al ? .7 : 1.25).toNonIndexed(), P = g.attributes.position, NN = g.attributes.normal; Cq.set(['#a8322a', '#2f6f8f', '#d9a441', '#4b7a45', '#6a4a86', '#e7dcc4', '#8a5a3a'][(rs() * 7) | 0]);
            for (let t2 = 0; t2 < 36; t2 += 3) addTri(S, [0, 1, 2].map(j => [P.getX(t2 + j) + x + (al ? q * 1.28 : 0), P.getY(t2 + j) + y0 + 1.15, P.getZ(t2 + j) + z + (al ? 0 : q * 1.28), NN.getX(t2 + j), NN.getY(t2 + j), NN.getZ(t2 + j), 0, 0, Cq.r, Cq.g, Cq.b])); }
          if (k % 5 === 0) yield;
        }
        yield;
      }
    } else if (sp.wall){   /* everywhere else: the building's own collision boxes say where its rooms are */
      const F = b.F, L = [];
      for (const c of b.ST.cols){ if (c.t ? c.r < 5 : Math.min(c.hx, c.hz) < 2.9) continue; const dx = c.cx - F.x, dz = c.cz - F.z, r = c.t ? 0 : Math.atan2(c.s, c.c) - F.rot; L.push({x:dx * F.c - dz * F.s, z:dx * F.s + dz * F.c, c:Math.cos(r), s:Math.sin(r), hx:(c.t ? c.r * .7 : c.hx) - .5, hz:(c.t ? c.r * .7 : c.hz) - .5}); }
      const room = sp.fam === 'cave' ? 16 : 8, inBox = (q, x, z, e) => { const dx = x - q.x, dz = z - q.z; return Math.abs(dx * q.c - dz * q.s) < q.hx + e && Math.abs(dx * q.s + dz * q.c) < q.hz + e; };
      for (const q of L){ q.top = sp.wall === 'auto' ? 0 : sp.wall; }
      if (sp.wall === 'auto'){ const v = new THREE.Vector3(); let n = 0; for (const [q, geo, mat] of jobs){ if (q.kind !== 'wall') continue; const p = geo.attributes.position; for (let i = 0; i < p.count; i++){ v.fromBufferAttribute(p, i).applyMatrix4(mat); const at = L.filter(o => inBox(o, v.x, v.z, 1.5)); if (at.length === 1) at[0].top = Math.max(at[0].top, v.y - .8); if (++n % 1500 === 0) yield; } } }
      const high = Math.max(...L.map(q => q.top));
      for (let f = 1; 1 + f * FLH <= high + .1; f++) for (let k = 0; k < L.length; k++){
        if (1 + f * FLH > L[k].top + .1) continue; const q = L[k], y = 1 + f * FLH - k * .03, y0 = y - FLH, y1 = y - .4, at = (u, v, h) => [q.x + u * q.c + v * q.s, h, q.z - u * q.s + v * q.c], hx = q.hx, hz = q.hz;
        quad(at(-hx, -hz, y), at(-hx, hz, y), at(hx, hz, y), at(hx, -hz, y), 0, 1, 0, FC[f % 2]); quad(at(-hx, -hz, y1), at(hx, -hz, y1), at(hx, hz, y1), at(-hx, hz, y1), 0, -1, 0, '#d8d3c8'); yield;
        const WC = WCS[(f + k) % 4], nx = Math.max(1, Math.round(hx * 2 / room)), nz = Math.max(1, Math.round(hz * 2 / room));
        for (let i = 1; i < nx; i++){ if (rs() < .3) continue; const u = -hx + i * hx * 2 / nx; quad(at(u, -hz, y0), at(u, hz, y0), at(u, hz, y1), at(u, -hz, y1), q.c, 0, -q.s, WC); }
        for (let i = 1; i < nz; i++){ if (rs() < .3) continue; const v = -hz + i * hz * 2 / nz; quad(at(-hx, v, y0), at(hx, v, y0), at(hx, v, y1), at(-hx, v, y1), q.s, 0, q.c, WC); }
        yield;
      }
    }

    /* ---- typed arrays: the pieces that hold anything, then the buffers, sorted by piece ---- */
    const map = new Int32Array(NS + 1).fill(-1); let N = 0; for (let s = 0; s <= NS; s++) if (area[s] > (s === NS ? 0 : .5)) map[s] = N++;
    const noWall = !wallA.some(a => a > 6); const cut = {key:b.key, DIM, N, cellW, BOX, C:new Float32Array(N * 3), E:new Float32Array(N * 3), layer:new Uint8Array(N), colOf:new Int32Array(N), below:new Int32Array(N).fill(-1), side4:new Int32Array(N * 4).fill(-1), isRoof:new Uint8Array(N), isWall:new Uint8Array(N), keep:new Uint8Array(N), parts:[]};
    for (let s = 0; s <= NS; s++){
      const i = map[s]; if (i < 0) continue; const X = s % DIM[0], Z = Math.floor(s / DIM[0]) % DIM[2], Y = Math.floor(s / DIM[0] / DIM[2]);
      if (s === NS){ cut.keep[i] = 1; cut.colOf[i] = 0; continue; }   /* stays at 0, 0, 0 */
      for (let a = 0; a < 3; a++){ cut.C[i * 3 + a] = (lo[s * 3 + a] + hi[s * 3 + a]) / 2; cut.E[i * 3 + a] = (hi[s * 3 + a] - lo[s * 3 + a]) / 2; }
      if (hi[s * 3 + 1] < (sp.low || .7)) cut.keep[i] = 1;
      cut.layer[i] = Y; cut.colOf[i] = Z * DIM[0] + X; cut.isRoof[i] = roofA[s] > area[s] * .22 ? 1 : 0; cut.isWall[i] = wallA[s] > 6 ? 1 : 0;
      if (Y) cut.below[i] = map[sid(X, Y - 1, Z)];
      if (sp.roofy && (Y === DIM[1] - 1 || map[sid(X, Y + 1, Z)] < 0)) cut.isRoof[i] = 1; if (noWall && !cut.keep[i] && (X === 0 || Z === 0 || X === DIM[0] - 1 || Z === DIM[2] - 1)) cut.isWall[i] = 1;   /* the canteens have no wall sheet or tile sheet: their pieces are told by where they are */
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, c], k) => { if (X + a >= 0 && X + a < DIM[0] && Z + c >= 0 && Z + c < DIM[2]) cut.side4[i * 4 + k] = map[sid(X + a, Y, Z + c)]; });
    }
    for (const q of buckets.values()){
      const n = q.cell.length; if (!n) continue; const cnt = new Int32Array(N + 1); for (let i = 0; i < n; i += 3) cnt[Math.max(0, map[q.cell[i]]) + 1] += 3; for (let i = 0; i < N; i++) cnt[i + 1] += cnt[i];   /* cnt[i]: where piece i starts */
      const at = cnt.slice(), vc = q.src.vertexColors || q.kind === 'solid', pos = new Float32Array(n * 3), nor = q.kind === 'wash' ? null : new Int8Array(n * 4), uv = q.src.map ? new Float32Array(n * 2) : null, col = vc ? new Uint8Array(n * 4) : null, cl = new Uint16Array(n * 2), v = q.v;
      for (let i = 0; i < n; i += 3){
        const c = Math.max(0, map[q.cell[i]]), d0 = at[c]; at[c] += 3;
        for (let j = 0; j < 3; j++){ const s = (i + j) * VN, d = d0 + j; for (let a = 0; a < 3; a++){ pos[d * 3 + a] = v[s + a]; if (nor) nor[d * 4 + a] = Math.round(v[s + 3 + a] * 127); if (col) col[d * 4 + a] = clamp(Math.round(v[s + 8 + a] * 255), 0, 255); } if (uv){ uv[d * 2] = v[s + 6]; uv[d * 2 + 1] = v[s + 7]; } if (col) col[d * 4 + 3] = 255; cl[d * 2] = c; }
        if (i % 9000 === 8997) yield;
      }
      const at2 = {position:new THREE.BufferAttribute(pos, 3), aCell:new THREE.BufferAttribute(cl, 2, true)}; if (nor) at2.normal = new THREE.BufferAttribute(nor, 4, true); if (uv) at2.uv = new THREE.BufferAttribute(uv, 2); if (col) at2.color = new THREE.BufferAttribute(col, 4, true);
      cut.parts.push({kind:q.kind, src:q.src, ord:matList.indexOf(q.src), at:at2, start:cnt, n}); q.v = q.cell = null; yield;
    }
    return cut;
  }

  /* ====================================================================================================================
     3. textures and materials
     ==================================================================================================================== */
  yield;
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
  let warm = 0;   /* > 0 while warmUp() draws everything once */
  const U = {cells:{value:null}, size:{value:new THREE.Vector2(1, 1)}, crack:{value:crackTex}};
  /* aCell.x: which piece, over 65535 (a plain integer attribute would make the driver compile the vertex shader again at the first draw: up to half a second), aSlot: which building. Rows of uCells: 0 position and size, 1 rotation, 2 the middle of the piece at home, 3 broken windows, cracks, still standing, lights; 4 (first texel): how the whole building sways, and its height */
  const VS_HEAD = `
    attribute vec2 aCell; attribute float aSlot; uniform sampler2D uCells; uniform vec2 uCellN;
    vec4 gCell(float row){ return texture2D(uCells, vec2(floor(aCell.x * 65535.0 + .5) + .5, aSlot * 5.0 + row + .5) / uCellN); }
    vec3 gRot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;
  /* near: a loose piece flying at the camera shrinks away instead of filling the picture (not in the shadow pass, where the camera is the sun) */
  const VS_POS = near => `
    vec4 gc0 = gCell(0.0), gc3 = gCell(3.0), gs = texture2D(uCells, vec2(.5, aSlot * 5.0 + 4.5) / uCellN);
    vec3 transformed = gRot(gCell(1.0), (position - gCell(2.0).xyz) * gc0.w${near ? ' * max(step(.5, gc3.z), smoothstep(11.0, 27.0, length((viewMatrix * modelMatrix * vec4(gc0.xyz, 1.0)).xyz)))' : ''}) + gc0.xyz;
    transformed.xz += gs.xy * pow(clamp(position.y / max(gs.z, 1.0), 0.0, 1.2), 1.5) * gc3.z;`;
  function patch(m, lit, wall){
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, {uCells:U.cells, uCellN:U.size, uCrack:U.crack});
      let v = sh.vertexShader.replace('#include <common>', '#include <common>' + VS_HEAD + (lit ? '\nvarying vec4 vGfx; varying vec3 vHome; varying vec3 vHomeN;' : ''));
      if (lit) v = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = gRot(gCell(1.0), normal); vHomeN = normal; vHome = position;');
      v = v.replace('#include <begin_vertex>', VS_POS(lit) + (lit ? '\nvGfx = gc3;' : '\n#ifdef USE_COLOR\nvColor *= gc3.w;\n#endif'));
      sh.vertexShader = v;
      if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGfx; varying vec3 vHome; varying vec3 vHomeN; uniform sampler2D uCrack;')
        .replace('#include <map_fragment>', '#include <map_fragment>' + (wall ? `
          if (vGfx.x > .5){   /* smashed windows: whatever is dark or bluish on the wall sheet is glass (red brick is dark too, but it is not glass), and turns into a hole with a few bright splinters left */
            vec3 wt = texture2D(map, vUv).rgb; float wl = dot(wt, vec3(.3, .55, .15)), hole = max(1.0 - smoothstep(.40, .47, wl), step(.05, wt.b - wt.r) * (1.0 - smoothstep(.66, .74, wl))) * (1.0 - smoothstep(.14, .22, wt.r - wt.b)), sp = texture2D(uCrack, (abs(vHomeN.x) > .6 ? vHome.zy : vHome.xy) * .16).g;
            diffuseColor.rgb = mix(diffuseColor.rgb, sp < .035 ? vec3(.62, .72, .76) : vec3(.012, .014, .018), hole * step(sp, .80));
          }` : ''))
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
     4. the pieces: state, falling, landing, going home
     ==================================================================================================================== */
  /* what a building needs of its own, on top of the cut it shares: made once and kept, so rounds do not add up */
  const atlasW = 640, atlas = new THREE.DataTexture(new Float32Array(atlasW * blds.length * ROWS * 4), atlasW, blds.length * ROWS, THREE.RGBAFormat, THREE.FloatType); atlas.minFilter = atlas.magFilter = THREE.NearestFilter; atlas.generateMipmaps = false; atlas.needsUpdate = true;
  U.cells.value = atlas; U.size.value.set(atlasW, blds.length * ROWS);
  const depthMat = patch(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking, side:THREE.DoubleSide}), false);
  /* the heap of a building without a red tiled roof: the same rubble with the reds taken out */
  const greyRubble = () => { const im = rubbleTex.image, n = im.width, t = new THREE.CanvasTexture(cnv(n, g => { g.drawImage(im, 0, 0); g.globalCompositeOperation = 'saturation'; g.fillStyle = '#8a8378'; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(205,196,178,.22)'; g.fillRect(0, 0, n, n); })); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t; };
  const heapMat = M('#ffffff', {map:rubbleTex, roughness:1, side:THREE.DoubleSide}); let heapGrey = null;
  function* makeState(b){
    const cut = b.cut, N = cut.N, a = b.a = {}, sp = b.sp, F = b.F;
    for (const k of ['P', 'V', 'W']) a[k] = new Float32Array(N * 3); a.O = new Float32Array(N * 4); a.bk = new Float32Array(N * 8);
    for (const k of ['T0', 'K1', 'sc', 'brk', 'crk', 'crkTo', 'crkT', 'dim', 'sld']) a[k] = new Float32Array(N); for (const k of ['stt', 'bnc', 'crushIt']) a[k] = new Uint8Array(N);
    a.colTop = new Float32Array(cut.DIM[0] * cut.DIM[2]); a.data = new Float32Array(N * ROWS * 4); a.src = new THREE.DataTexture(a.data, N, ROWS, THREE.RGBAFormat, THREE.FloatType); a.src.minFilter = a.src.magFilter = THREE.NearestFilter; a.src.generateMipmaps = false;
    const out = b.spread || 34, GS = a.GS = 5, GN = a.GN = Math.ceil((Math.max(b.HX, b.HZ) + out + 14) * 2 / GS); a.gnd = new Float32Array((GN + 1) * (GN + 1));
    for (let j = 0; j <= GN; j++){ for (let i = 0; i <= GN; i++){ const x = (i - GN / 2) * GS, z = (j - GN / 2) * GS; a.gnd[j * (GN + 1) + i] = groundAt(F.x + x * F.c + z * F.s, F.z - x * F.s + z * F.c) - F.y; } if (j % 4 === 3) yield; }
    /* the heap: a height map that grows where pieces land */
    const W2 = b.HX * 2 + (b.spread ? b.spread * 1.5 : 30), D2 = b.HZ * 2 + (b.spread ? b.spread * 1.5 : 30), cell = pick(4.4, 3.3, 2.6) * (b.spread ? 1.25 : 1), HN = a.HN = Math.round(W2 / cell) + 1, HM = a.HM = Math.round(D2 / cell) + 1, cw = a.cw = W2 / (HN - 1), cd = a.cd = D2 / (HM - 1), rs = mkRng(77 + b.id), hIx = [], hUv = new Float32Array(HN * HM * 2);
    a.hp = new Float32Array(HN * HM); a.hs = new Float32Array(HN * HM); a.hNoise = new Float32Array(HN * HM); a.hPos = new Float32Array(HN * HM * 3); for (let k = 0; k < HN * HM; k++) a.hNoise[k] = rs() * 1.5 - .6;
    for (let j = 0; j < HM; j++) for (let i = 0; i < HN; i++){ const k = j * HN + i; a.hPos[k * 3] = (i - (HN - 1) / 2) * cw + (rs() - .5) * cw * .7; a.hPos[k * 3 + 1] = -3; a.hPos[k * 3 + 2] = (j - (HM - 1) / 2) * cd + (rs() - .5) * cd * .7; hUv[k * 2] = a.hPos[k * 3] / 13; hUv[k * 2 + 1] = a.hPos[k * 3 + 2] / 13; if (i < HN - 1 && j < HM - 1){ if ((i + j) % 2) hIx.push(k, k + HN, k + 1, k + 1, k + HN, k + HN + 1); else hIx.push(k, k + HN, k + HN + 1, k, k + HN + 1, k + 1); } }
    const hg = a.heapGeo = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(a.hPos, 3).setUsage(THREE.DynamicDrawUsage)); hg.setAttribute('uv', new THREE.BufferAttribute(hUv, 2)); hg.setIndex(hIx); hg.computeVertexNormals(); hg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), Math.hypot(W2, D2) / 2);
    const hm = a.heapMesh = new THREE.Mesh(hg, sp.grey ? heapGrey || (heapGrey = M('#ffffff', {map:greyRubble(), roughness:1, side:THREE.DoubleSide})) : heapMat); hm.userData.xp = true; hm.castShadow = false; hm.receiveShadow = true; hm.visible = false; b.root.add(hm); hm.updateMatrixWorld(true); yield;
    /* drawing: the vertices are the cut's; a geometry of its own only says which rows of uCells to read (aSlot) and, once it lies still, which pieces are left (js: settle) */
    const mats = matsOf(b.ST), slot = new THREE.InstancedBufferAttribute(new Float32Array([b.id]), 1), sph = new THREE.Sphere(new THREE.Vector3(0, b.TOP * .4, 0), b.rad + out + b.TOP * .5);
    const geo = p => { const g = new THREE.InstancedBufferGeometry(); for (const k in p.at) g.setAttribute(k, p.at[k]); g.setAttribute('aSlot', slot); g.instanceCount = 1; g.boundingSphere = sph; return g; };
    for (const p of cut.parts){
      const m = pieceMat(p.ord >= 0 && mats[p.ord] ? mats[p.ord] : p.src, p.kind), o = new THREE.Mesh(geo(p), m); o.userData.xp = true; o.visible = false; o.castShadow = p.kind === 'solid' || p.kind === 'wall' || p.kind === 'roof'; o.receiveShadow = p.kind !== 'wash'; o.customDepthMaterial = depthMat; if (p.kind === 'wash') o.renderOrder = 2;
      b.root.add(o); o.updateMatrixWorld(true); b.meshes.push({o, p, full:o.geometry, left:null, mk:() => geo(p)}); yield;
    }
    fresh(b); on(b, () => { homeAll(); upload(); });
  }
  function homeAll(){
    P.set(C); V.fill(0); W.fill(0); T0.fill(0); K1.fill(0); sc.fill(1); brk.fill(0); crk.fill(0); crkTo.fill(0); crkT.fill(0); dim.fill(1); bnc.fill(0); crushIt.fill(0); sld.fill(0);
    for (let i = 0; i < N; i++){ stt[i] = B.cut.keep[i] ? KEEP : HOME; O[i * 4] = O[i * 4 + 1] = O[i * 4 + 2] = 0; O[i * 4 + 3] = 1; } tops();
  }
  function tops(){ colTop.fill(0); for (let i = 0; i < N; i++) if (stt[i] === HOME) colTop[colOf[i]] = Math.max(colTop[colOf[i]], C[i * 3 + 1] + E[i * 3 + 1]); }   /* how high each column of pieces still stands */
  function upload(){
    const n4 = N * 4, n8 = N * 8, n12 = N * 12, n16 = N * 16;
    for (let i = 0; i < N; i++){
      const a = i * 3, b = i * 4; data[b] = P[a]; data[b + 1] = P[a + 1]; data[b + 2] = P[a + 2]; data[b + 3] = sc[i];
      data[n4 + b] = O[b]; data[n4 + b + 1] = O[b + 1]; data[n4 + b + 2] = O[b + 2]; data[n4 + b + 3] = O[b + 3];
      data[n8 + b] = C[a]; data[n8 + b + 1] = C[a + 1]; data[n8 + b + 2] = C[a + 2];
      data[n12 + b] = brk[i]; data[n12 + b + 1] = crk[i]; data[n12 + b + 2] = stt[i] === HOME || stt[i] === KEEP || (stt[i] === LOOSE && T0[i] > clk) ? 1 : 0; data[n12 + b + 3] = dim[i];
    }
    data[n16] = sim.sw[0]; data[n16 + 1] = sim.sw[1]; data[n16 + 2] = TOP;
    renderer.copyTextureToTexture(_at.set(0, B.id * ROWS), src, atlas);
  }
  const _at = new THREE.Vector2();
  function spin(o, wx, wy, wz, h){
    const a = o * 4, x = O[a], y = O[a + 1], z = O[a + 2], w = O[a + 3], k = h * .5;
    let nx = x + k * (wx * w + wy * z - wz * y), ny = y + k * (wy * w + wz * x - wx * z), nz = z + k * (wz * w + wx * y - wy * x), nw2 = w + k * (-wx * x - wy * y - wz * z);
    const l = 1 / Math.hypot(nx, ny, nz, nw2); O[a] = nx * l; O[a + 1] = ny * l; O[a + 2] = nz * l; O[a + 3] = nw2 * l;
  }
  function wake(){   /* swap the real building for its pieces */
    sim.busy = Math.max(sim.busy, clk + 3); if (sim.stage < 3) B.still = false; if (!B.original) return; B.original = false; showReal(false); for (const m of B.meshes){ m.o.geometry = m.full; m.o.visible = true; } root.visible = true; upload();
  }
  function sleep(){
    B.original = true; B.still = false; ST.gnDown = false; showReal(true); for (const m of B.meshes){ m.o.visible = false; m.o.geometry = m.full; }
    ST.lbls.forEach(L => { L.dead = false; }); ST.fps.forEach(f => { if ('_gc' in f){ f.color = f._gc; delete f._gc; } });
    Object.assign(sim, newSim()); homeAll(); upload(); heapClear(); root.visible = false;
  }
  /* a building that lies still is not computed any more, and only the pieces that are left are drawn: about a quarter of it */
  function settle(){
    B.still = true; upload();
    for (const m of B.meshes){
      const p = m.p, s = p.start; let n = 0; for (let i = 0; i < N; i++) if (sc[i] > 0) n += s[i + 1] - s[i];
      if (n > p.n * .85) continue; if (!m.left){ m.left = m.mk(); m.left.setIndex(new THREE.BufferAttribute(p.n > 65535 ? new Uint32Array(p.n) : new Uint16Array(p.n), 1).setUsage(THREE.DynamicDrawUsage)); }
      const ix = m.left.index, A = ix.array; let k = 0; for (let i = 0; i < N; i++) if (sc[i] > 0) for (let j = s[i]; j < s[i + 1]; j++) A[k++] = j; ix.updateRange.offset = 0; ix.updateRange.count = k || 1; ix.needsUpdate = true; m.left.setDrawRange(0, k); m.o.geometry = m.left; if (!k) m.o.visible = false;
    }
  }
  function loose(i, delay, vx, vy, vz, wx, wy, wz, crush){
    if (stt[i] !== HOME) return; stt[i] = LOOSE; T0[i] = clk + delay; const a = i * 3; V[a] = vx; V[a + 1] = vy; V[a + 2] = vz; W[a] = wx; W[a + 1] = wy; W[a + 2] = wz; bnc[i] = 0; crushIt[i] = crush ? 1 : 0; sim.gone++; sim.top2 = true; sim.busy = Math.max(sim.busy, clk + delay + 2);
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
      if (stt[i] !== HOME) continue; const a = i * 3, x = P[a] - p.x, y = (P[a + 1] - p.y) * .8, z = P[a + 2] - p.z, e = Math.min(E[a], E[a + 2]) * .5, d = Math.hypot(x, y, z); if (d - e > r) continue;
      const l = d || 1, f = force * rr(.55, 1.1);
      loose(i, R() * .05, (x / l * .7 + dx) * f, Math.abs(y / l) * f * .3 + rr(1, 5), (z / l * .7 + dz) * f, rr(-1.6, 1.6), rr(-.8, .8), rr(-1.6, 1.6), R() < .45); n++;
    }
    if (n) sim.check = clk + .16;
    return n;
  }
  /* pieces whose piece underneath has gone: some hang on to their neighbours, the rest follow */
  function supports(){
    let n = 0;
    for (let i = 0; i < N; i++){
      if (stt[i] !== HOME || below[i] < 0 || stt[below[i]] === HOME || stt[below[i]] === KEEP) continue;
      let s = 0; for (let k = 0; k < 4; k++){ const j = side4[i * 4 + k]; if (j >= 0 && stt[j] === HOME && (below[j] < 0 || stt[below[j]] === HOME)) s++; }
      if (s >= 2 && R() < .72) continue;
      loose(i, rr(.05, .5), rr(-.6, .6), 0, rr(-.6, .6), rr(-.25, .25), 0, rr(-.25, .25), false); n++;
    }
    if (n) sim.check = clk + .3;
  }
  function outer(i){   /* a point of a piece on the facade, and which way it faces */
    const a = i * 3, y = C[a + 1] + rr(-1, 1) * E[a + 1], fx = Math.abs(C[a]) / HX, fz = Math.abs(C[a + 2]) / HZ;
    return fx > fz ? {x:C[a] + Math.sign(C[a]) * (E[a] + .3), z:C[a + 2] + rr(-1, 1) * E[a + 2], y, nx:Math.sign(C[a]), nz:0} : {x:C[a] + rr(-1, 1) * E[a], z:C[a + 2] + Math.sign(C[a + 2]) * (E[a + 2] + .3), y, nx:0, nz:Math.sign(C[a + 2])};
  }
  /* how high the building still stands at a point of its frame, and the nearest standing column his body would run into (null: the way is clear) */
  function topAt(x, z){ const b = B.cut.BOX, c = B.cut.cellW, i = Math.floor((x - b.min.x) / c[0]), j = Math.floor((z - b.min.z) / c[2]); return i < 0 || j < 0 || i >= DIM[0] || j >= DIM[2] ? 0 : colTop[j * DIM[0] + i]; }
  function touchAt(x, z, r){
    const b = B.cut.BOX, c = B.cut.cellW; if (x < b.min.x - r || x > b.max.x + r || z < b.min.z - r || z > b.max.z + r) return null; let best = null, bd = r;
    const i0 = Math.max(0, Math.floor((x - r - b.min.x) / c[0])), i1 = Math.min(DIM[0] - 1, Math.floor((x + r - b.min.x) / c[0])), j0 = Math.max(0, Math.floor((z - r - b.min.z) / c[2])), j1 = Math.min(DIM[2] - 1, Math.floor((z + r - b.min.z) / c[2]));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++){ if (colTop[j * DIM[0] + i] < 3) continue; const X = b.min.x + (i + .5) * c[0], Z = b.min.z + (j + .5) * c[2], d = Math.hypot(Math.max(0, Math.abs(x - X) - c[0] * .45), Math.max(0, Math.abs(z - Z) - c[2] * .45)); if (d < bd){ bd = d; best = {d, x:X, z:Z}; } }
    return best;
  }

  /* ---------- the heap ---------- */
  function heap(x, z){
    const u = x / cw + (HN - 1) / 2, v = z / cd + (HM - 1) / 2; if (u < 0 || v < 0 || u >= HN - 1 || v >= HM - 1) return 0;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * HN + i; return (hs[k] * (1 - a) + hs[k + 1] * a) * (1 - b) + (hs[k + HN] * (1 - a) + hs[k + HN + 1] * a) * b;
  }
  function heapAdd(x, z, vol){
    const u = Math.round(x / cw + (HN - 1) / 2), v = Math.round(z / cd + (HM - 1) / 2), top = B.sp.fam === 'a3' ? 8.5 : 6;
    for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++){ const i = u + p, j = v + q; if (i < 1 || j < 1 || i >= HN - 1 || j >= HM - 1) continue; hp[j * HN + i] = Math.min(top, hp[j * HN + i] + Math.min(vol, 260) / (cw * cd) * [.16, .06, .012][Math.max(Math.abs(p), Math.abs(q))]); }
    sim.heapOn = clk + 2; heapMesh.visible = true;
  }
  function heapTick(h){
    if (clk > sim.heapOn && !sim.back) return;
    const back = sim.back ? Math.max(0, 1 - h * 1.7) : 1, m = cw * .62;
    for (let j = 1; j < HM - 1; j++) for (let i = 1; i < HN - 1; i++){
      const k = j * HN + i; if (back < 1){ hp[k] *= back; hs[k] = hp[k]; continue; }
      for (let q = 0; q < 2; q++){ const n = q ? k + HN : k + 1, d = hp[k] - hp[n]; if (d > m){ hp[k] -= (d - m) * .24; hp[n] += (d - m) * .24; } else if (d < -m){ hp[k] += (-d - m) * .24; hp[n] -= (-d - m) * .24; } }
      hs[k] += (hp[k] - hs[k]) * Math.min(1, h * 6);
    }
    if (++sim.hf % 2 && !sim.back) return;   /* the mesh itself every other frame */
    for (let k = 0; k < HN * HM; k++){ const v = hs[k]; hPos[k * 3 + 1] = v < .12 ? -3 : ground(hPos[k * 3], hPos[k * 3 + 2]) + v + hNoise[k] * Math.min(1, v * .8); }
    heapGeo.attributes.position.needsUpdate = true; heapGeo.computeVertexNormals();
  }
  function heapClear(){ hp.fill(0); hs.fill(0); for (let k = 0; k < HN * HM; k++) hPos[k * 3 + 1] = -3; heapGeo.attributes.position.needsUpdate = true; heapMesh.visible = false; }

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
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); im.visible = false; scene.add(im);
    kinds[name] = Object.assign({im, n, i:0, live:0, any:false, p:new Float32Array(n * 3), v:new Float32Array(n * 3), q:new Float32Array(n * 4), w:new Float32Array(n * 3), s:new Float32Array(n), st:new Uint8Array(n), b:new Uint8Array(n), o:new Uint8Array(n), g:15, drag:.05, bounce:.32, lift:.2, flat:.5}, o);
  }
  kind('tile', tileG, bitsMat, pick(110, 300, 480), {shadow:1, drag:.12, lift:.2, flat:.6});
  kind('panel', jagged(3.6, 3.4, .5, 21, 1, 3), bitsMat, pick(50, 130, 210), {shadow:1, lift:.3, flat:.62});
  kind('slab', jagged(4.2, 3.2, .7, 33, 2, 2, 5), bitsMat, pick(36, 90, 150), {shadow:1, lift:.4, flat:.5, bounce:.2});
  kind('chunk', chunkG, bitsMat, pick(170, 460, 760), {shadow:1, lift:.45, flat:0, bounce:.36});
  kind('glass', glassG, new THREE.MeshPhongMaterial({color:'#a9cfe0', specular:'#ffffff', shininess:70, side:THREE.DoubleSide, transparent:true, opacity:.82}), pick(90, 260, 460), {g:16, drag:.35, bounce:.25, lift:.05, flat:.8, ttl:1});
  kind('book', new THREE.BoxGeometry(1.15, .34, .85), M('#ffffff', {roughness:.8}), pick(24, 80, 130), {lift:.17, flat:.8, drag:.1});
  kind('paper', new THREE.PlaneGeometry(.95, 1.25).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({color:'#ffffff', side:THREE.DoubleSide, emissive:'#5a564c'}), pick(40, 130, 220), {g:3.2, drag:1.5, bounce:0, lift:.06, flat:1, flutter:1});
  const _c = new THREE.Color(), BOOK = ['#a8322a', '#2f6f8f', '#d9a441', '#4b7a45', '#6a4a86', '#8a5a3a'];
  const inXb = (b, x, z) => (x - b.F.x) * b.F.c - (z - b.F.z) * b.F.s, inZb = (b, x, z) => (x - b.F.x) * b.F.s + (z - b.F.z) * b.F.c;
  function groundOf(b, u, v){ const a = b.a, n = a.GN, p = clamp(u / a.GS + n / 2, 0, n - .001), q = clamp(v / a.GS + n / 2, 0, n - .001), i = p | 0, j = q | 0, s = p - i, t = q - j, k = j * (n + 1) + i, g = a.gnd; return (g[k] * (1 - s) + g[k + 1] * s) * (1 - t) + (g[k + n + 1] * (1 - s) + g[k + n + 2] * s) * t; }
  function heapB(b, u, v){ const a = b.a, n = a.HN, p = u / a.cw + (n - 1) / 2, q = v / a.cd + (a.HM - 1) / 2; if (p < 0 || q < 0 || p >= n - 1 || q >= a.HM - 1) return 0; const i = p | 0, j = q | 0, s = p - i, t = q - j, k = j * n + i, h = a.hs; return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + n] * (1 - s) + h[k + n + 1] * s) * t; }
  const heapOf = (b, x, z) => heapB(b, inXb(b, x, z), inZb(b, x, z));
  let bitsLive = false;
  const bit = (name, x, y, z, vx, vy, vz, s) => bitW(name, toX(x, z), F.y + y, toZ(x, z), vx * F.c + vz * F.s, vy, -vx * F.s + vz * F.c, s, B.id);   /* in the frame of the building at hand */
  function bitW(name, x, y, z, vx, vy, vz, s, own){   /* in the world; own: whose ground it falls on, 255 = nobody's */
    const k = kinds[name]; let i = -1;
    for (let t = 0; t < 12; t++){ const j = (k.i + t) % k.n; if (!k.st[j]){ i = j; break; } }
    if (i < 0){ for (let t = 0; t < 12; t++){ const j = (k.i + t) % k.n; if (k.st[j] === 2 && R() < .5){ i = j; break; } } if (i < 0){ k.i = (k.i + 5) % k.n; return; } }
    k.i = (i + 1) % k.n; const a = i * 3, b = i * 4; k.p[a] = x; k.p[a + 1] = y; k.p[a + 2] = z; k.v[a] = vx; k.v[a + 1] = vy; k.v[a + 2] = vz; const w = name === 'chunk' ? 7 : 5; k.w[a] = rr(-w, w); k.w[a + 1] = rr(-w, w); k.w[a + 2] = rr(-w, w);
    const q = [R() - .5, R() - .5, R() - .5, R() - .5], l = Math.hypot(...q) || 1; for (let j = 0; j < 4; j++) k.q[b + j] = q[j] / l;
    k.s[i] = s; k.st[i] = 1; k.b[i] = 0; k.o[i] = own; k.any = true; k.im.visible = true;
    const v = rr(.8, 1.12); if (name === 'book') _c.set(BOOK[(R() * BOOK.length) | 0]); else _c.setRGB(v, v * rr(.95, 1), v * rr(.9, 1)); k.im.instanceColor.setXYZ(i, _c.r, _c.g, _c.b); k.im.instanceColor.needsUpdate = true;
  }
  function bitsTick(h){
    bitsLive = false;
    for (const name in kinds){
      const k = kinds[name]; if (!k.any && !G.regrow) continue;
      const M4 = k.im.instanceMatrix.array; let live = 0, seen = 0; const dr = Math.exp(-k.drag * h);
      for (let i = 0; i < k.n; i++){
        const st = k.st[i]; if (!st) continue; seen++; const bo = k.o[i] < 255 ? blds[k.o[i]] : null, gone = bo ? bo.sim.back || (bo.original && !G.on) : G.regrow && clk - G.endT > 2;
        const a = i * 3, b = i * 4;
        if (st === 2 && !gone) continue; live++;
        if (st === 1){
          k.v[a + 1] -= k.g * h; k.v[a] *= dr; k.v[a + 1] *= dr; k.v[a + 2] *= dr;
          if (k.flutter){ const f = clk * 3 + i; k.v[a] += Math.sin(f) * 9 * h; k.v[a + 2] += Math.cos(f * .8) * 9 * h; }
          k.p[a] += k.v[a] * h; k.p[a + 1] += k.v[a + 1] * h; k.p[a + 2] += k.v[a + 2] * h;
          const wx = k.w[a], wy = k.w[a + 1], wz = k.w[a + 2], hh = h * .5, x = k.q[b], y = k.q[b + 1], z = k.q[b + 2], w = k.q[b + 3];
          let nx = x + hh * (wx * w + wy * z - wz * y), ny = y + hh * (wy * w + wz * x - wx * z), nz = z + hh * (wz * w + wx * y - wy * x), nq = w + hh * (-wx * x - wy * y - wz * z);
          let g; if (bo){ const u = inXb(bo, k.p[a], k.p[a + 2]), v = inZb(bo, k.p[a], k.p[a + 2]); g = bo.F.y + groundOf(bo, u, v) + heapB(bo, u, v) + k.lift * k.s[i]; } else g = groundAt(k.p[a], k.p[a + 2]) + k.lift * k.s[i];
          if (k.p[a + 1] < g && k.v[a + 1] < 0){
            k.p[a + 1] = g; const hit = -k.v[a + 1]; k.v[a + 1] = hit * k.bounce; k.v[a] *= .62; k.v[a + 2] *= .62; k.b[i]++;
            k.w[a] = k.v[a + 2] * 1.1 + rr(-1, 1); k.w[a + 2] = -k.v[a] * 1.1 + rr(-1, 1); k.w[a + 1] *= .5;
            if (k.flat){ /* flat pieces lie down */ const t = k.flat, yw = Math.atan2(ny, nq), ty = Math.sin(yw), tw = Math.cos(yw), tx = rr(-.13, .13), tz = rr(-.13, .13); nx = lerp(nx, tx, t); ny = lerp(ny, ty, t); nz = lerp(nz, tz, t); nq = lerp(nq, tw, t); }
            if (hit < 2.2 || k.b[i] > 5){ k.st[i] = 2; k.p[a + 1] -= k.lift * k.s[i] * .35; }
          }
          const l = 1 / (Math.hypot(nx, ny, nz, nq) || 1); k.q[b] = nx * l; k.q[b + 1] = ny * l; k.q[b + 2] = nz * l; k.q[b + 3] = nq * l;
        }
        if (gone){ k.s[i] -= h * (1.1 + (i % 7) * .16); if (k.s[i] <= .02){ k.s[i] = 0; k.st[i] = 0; } }
        const x = k.q[b], y = k.q[b + 1], z = k.q[b + 2], w = k.q[b + 3], s = k.s[i], o = i * 16;
        M4[o] = (1 - 2 * (y * y + z * z)) * s; M4[o + 1] = 2 * (x * y + z * w) * s; M4[o + 2] = 2 * (x * z - y * w) * s; M4[o + 4] = 2 * (x * y - z * w) * s; M4[o + 5] = (1 - 2 * (x * x + z * z)) * s; M4[o + 6] = 2 * (y * z + x * w) * s;
        M4[o + 8] = 2 * (x * z + y * w) * s; M4[o + 9] = 2 * (y * z - x * w) * s; M4[o + 10] = (1 - 2 * (x * x + y * y)) * s; M4[o + 12] = k.p[a]; M4[o + 13] = k.p[a + 1]; M4[o + 14] = k.p[a + 2]; M4[o + 15] = 1;
      }
      k.live = live; if (live) k.im.instanceMatrix.needsUpdate = true; k.any = live > 0; if (!seen) k.im.visible = false; else bitsLive = true;
    }
  }
  function bitsClear(){ for (const n in kinds){ const k = kinds[n]; k.st.fill(0); k.im.instanceMatrix.array.fill(0); k.im.instanceMatrix.needsUpdate = true; k.im.visible = false; k.any = false; } }

  /* a big piece breaks up where it is */
  const RATE = pick(.32, .7, 1); let fxK = 1, crowd = 1;   /* crowd: with several buildings coming down at once each one gets fewer small pieces */
  const cnt = v => { v *= RATE * fxK * crowd; return (v | 0) + (R() < v % 1 ? 1 : 0); };
  function shatter(i, energy){
    const a = i * 3, x = P[a], y = P[a + 1], z = P[a + 2], ex = E[a], ey = E[a + 1], ez = E[a + 2], l = Math.hypot(x, z) || 1, ox = x / l, oz = z / l, edge = smooth(.35, 1, Math.max(Math.abs(x) / HX, Math.abs(z) / HZ));
    const at = (n, k, s0, s1) => { for (let q = cnt(k); q > 0; q--){ const o = rr(1, 7) * energy * (.35 + edge); bit(n, x + rr(-ex, ex), Math.max(y + rr(-ey, ey), ground(x, z) + .5), z + rr(-ez, ez), V[a] * .4 + ox * o + rr(-3.5, 3.5), rr(1.5, 9) * energy, V[a + 2] * .4 + oz * o + rr(-3.5, 3.5), rr(s0, s1)); } };
    if (isRoof[i]) at('tile', 5.5, .8, 1.35); if (isWall[i]) at('panel', 1.5, .75, 1.3);
    at('chunk', 2.7, .45, 1.5); at('slab', .5, .8, 1.35); at('book', B.sp.fam === 'a3' && layer[i] > 0 && layer[i] < DIM[1] - 2 ? .7 : 0, .8, 1.4); at('paper', .8, .8, 1.4);
  }

  yield;
  /* ---------- one step of the building ---------- */
  function cellsTick(h){
    if (sim.check && clk > sim.check){ sim.check = 0; supports(); }
    /* the whole block wobbles on its foundations after a hit */
    const s = sim.sw; for (let k = 0; k < 2; k++){ s[k + 2] += ((sim.lean[k] - s[k]) * 46 - s[k + 2] * 2.1) * h; s[k] += s[k + 2] * h; }
    if (sim.tip) tipTick(h); if (sim.pan) panTick(h);
    let thuds = 0, live = 0; const old = looseAll > LOOSE_MAX;
    for (let i = 0; i < N; i++){
      if (crkTo[i] > crk[i] && clk > crkT[i]) crk[i] = Math.min(crkTo[i], crk[i] + h * 2.4);
      dim[i] = sim.lights;
      if (stt[i] !== LOOSE) continue; live++; if (clk < T0[i]) continue;
      const a = i * 3; K1[i] += h;
      if ((crushIt[i] === 1 && layer[i] < 2 && !sim.tip) || (old && K1[i] > 1.3 && P[a + 1] < 14)){ crush(i, .8); continue; }
      if (sld[i] > 0){ sld[i] -= h; V[a + 1] -= 5 * h; } else V[a + 1] -= 14.5 * h;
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
    if (sim.top2){ sim.top2 = false; tops(); }
    sim.live = live; if (live) sim.busy = Math.max(sim.busy, clk + 1.2); sim.thuds += thuds;
  }
  function crush(i, e){
    const a = i * 3; stt[i] = DEAD; sc[i] = 0; shatter(i, e); heapAdd(P[a], P[a + 2], E[a] * E[a + 1] * E[a + 2] * 3.1);
    if (R() < pick(.3, .36, .42)){ const l = Math.hypot(P[a], P[a + 2]) || 1; dust(P[a], P[a + 1], P[a + 2], P[a] / l * rr(2, 10), rr(2, 8), P[a + 2] / l * rr(2, 10), rr(5, 8), rr(13, 21), rr(2.2, 4.2), rr(.32, .55), 1.5, rr(.6, 1.6), R() < .3 ? 1 : 0); }
  }
  function shatterLite(i, hit){ const a = i * 3, n = cnt(2.5); for (let q = 0; q < n; q++) bit(isRoof[i] ? 'tile' : 'chunk', P[a] + rr(-E[a], E[a]), P[a + 1], P[a + 2] + rr(-E[a + 2], E[a + 2]), rr(-7, 7), rr(2, 8), rr(-7, 7), rr(.5, 1.2)); if (R() < .6) dust(P[a], P[a + 1] - E[a + 1] * .5, P[a + 2], rr(-6, 6), rr(1, 4), rr(-6, 6), 5, rr(13, 20), rr(2.5, 4.5), .55, 1.6, .8, 0); }

  /* ---------- taking damage ----------
     D is how much the building has taken, hp how much it can (1 = one good sit). p: where, in its frame. dir: the way it is pushed, in the world */
  const alive = b => b.ready && !b.sim.back && b.sim.stage < 3;
  const hpOf = b => b.sp.hp || .85;
  function hit(b, p, power, kd, dir){
    if (!alive(b)) return; on(b, () => {
      wake(); if (kd !== 'kick' && power < 5 && ((B.sp.two && sim.stage === 2) || (B.sp.fam === 'tip' && sim.stage === 1)) && clk - sim.tStage < 1.4) return;   /* one jump, one hit */
      if (G.on) power *= 1 + Math.min(8, G.fury) * .12; sim.D += power; sim.dir = dir || sim.dir;
      const l = Math.hypot(p.x, p.z) || 1, k = Math.min(1, power * 1.6); sim.sw[2] -= p.x / l * 9 * k; sim.sw[3] -= p.z / l * 9 * k;
      if (sim.stage === 0){ sim.stage = 1; sim.tStage = clk; if (B.sp.fam !== 'small') crackOpen(p); if (B.sp.fam === 'tip' && dir && power < 5){ sim.lean[0] = (dir.x * F.c - dir.z * F.s) * 6; sim.lean[1] = (dir.x * F.s + dir.z * F.c) * 6; } }   /* a tower that has been bumped once stands crooked */
      if (B.sp.fam === 'a3'){
        if (sim.stage === 1 && sim.D >= .8 && !sim.next){ sim.next = 'wing'; sim.nextT = Math.max(clk + .3, sim.tStage + (kd === 'fall' ? .2 : .7)); sim.nextP = {x:p.x, z:p.z}; }
        if (sim.stage === 2 && sim.D >= hpOf(b) && !sim.next){ sim.next = 'all'; sim.nextT = Math.max(clk + .12, sim.tStage + (kd === 'fall' ? 1.2 : 1.8)); sim.nextP = {x:p.x, z:p.z}; }
      } else if (B.sp.two && sim.stage === 1 && sim.D < hpOf(b)){ if (sim.D >= .7 && !sim.next){ sim.next = 'roof'; sim.nextT = clk + (kd === 'fall' ? .02 : .2); sim.nextP = {x:p.x, z:p.z}; } }
      else if (sim.D >= hpOf(b) && !sim.next){ sim.next = 'go'; sim.nextT = clk + (kd === 'fall' ? .02 : kd === 'sit' ? .16 : .3); sim.nextP = {x:p.x, z:p.z}; }
    });
  }
  function crackOpen(p){
    snd.crack(); shake(.9);
    for (let i = 0; i < N; i++){
      if (stt[i] !== HOME) continue; const a = i * 3, d = Math.hypot(C[a] - p.x, (C[a + 1] - (p.y || 10)) * .7, C[a + 2] - p.z); crkTo[i] = clamp(1.3 - d / 62, .22, 1); crkT[i] = clk + d / 95;
      const j = smooth(48, 0, d); if (j > .05){ const o = outer(i); P[a] = C[a] + o.nx * j * rr(.1, .85); P[a + 2] = C[a + 2] + o.nz * j * rr(.1, .85); P[a + 1] = C[a + 1] - j * R() * .5; spin(i, rr(-.05, .05) * j, rr(-.03, .03) * j, rr(-.05, .05) * j, 1); }
    }
    breakWindows(p, 46, 90);
    sim.emit.push({t1:clk + 2.4, rate:pick(16, 40, 64), acc:0, f(){ tileFall(p, 60); }}, {t1:clk + 1.2, rate:pick(5, 10, 16), acc:0, f(){ const i = (R() * N) | 0; if (stt[i] === HOME && isWall[i]){ const o = outer(i); dust(o.x, o.y, o.z, o.nx * rr(2, 6), rr(-1, 1), o.nz * rr(2, 6), 2, rr(6, 11), rr(1.6, 3), .55, 1.8, -.3, 0); } }});
  }
  function crackOpenMore(p){ for (let i = 0; i < N; i++) if (stt[i] === HOME){ const a = i * 3; crkTo[i] = Math.max(crkTo[i], clamp(1.4 - Math.hypot(C[a] - p.x, C[a + 2] - p.z) / 60, .3, 1)); } breakWindows(p, 70, 80); sim.emit.push({t1:clk + 1.6, rate:pick(14, 36, 60), acc:0, f(){ tileFall(p, 70); }}); }
  function tileFall(p, far){   /* loose tiles slide down the roof and off the eaves */
    for (let t = 0; t < 14; t++){ const i = (R() * N) | 0; if (!isRoof[i] || stt[i] !== HOME) continue; const a = i * 3; if (Math.hypot(C[a] - p.x, C[a + 2] - p.z) > far) continue; const o = outer(i); bit('tile', o.x + o.nx * rr(2, 6), C[a + 1] + E[a + 1] * .3, o.z + o.nz * rr(2, 6), o.nx * rr(3, 8), rr(-1, 2.5), o.nz * rr(3, 8), rr(.7, 1.15)); return; }
  }
  function breakWindows(p, r, speed){
    let n = 0;
    for (let i = 0; i < N; i++){ if (!isWall[i] || brk[i] || stt[i] !== HOME) continue; const a = i * 3, d = Math.hypot(C[a] - p.x, C[a + 2] - p.z); if (d > r) continue; brk[i] = .4; n++; const t = clk + d / speed; sim.emit.push({t0:t, t1:t, once:true, f(){ if (stt[i] !== HOME) return; brk[i] = 1; G.score.win += 6; for (let q = cnt(5); q > 0; q--){ const o = outer(i); bit('glass', o.x, o.y, o.z, o.nx * rr(4, 13) + rr(-2, 2), rr(-1, 5), o.nz * rr(4, 13) + rr(-2, 2), rr(.7, 1.7)); } if (R() < .25) snd.glass(.5); }}); }
    if (n) snd.glass(1);
    return n;
  }

  /* ---------- how each kind comes down ---------- */
  function mapGrey(){ ST.fps.forEach(f => { if (!('_gc' in f)) f._gc = f.color; f.color = '#8d857a'; }); }
  /* dust racing out along the ground from the foot of the walls, and dust climbing above them */
  function surge(cx, cz, hx, hz){
    const a = R() * 4 | 0, t = rr(-1, 1), x = cx + (a < 2 ? (a ? 1 : -1) * hx : t * hx), z = cz + (a < 2 ? t * hz : (a === 2 ? 1 : -1) * hz), nx = a < 2 ? (a ? 1 : -1) : t * .4, nz = a < 2 ? t * .4 : (a === 2 ? 1 : -1), v = rr(22, 44);
    dust(x, ground(x, z) + rr(1, 4), z, nx * v, rr(0, 2), nz * v, rr(5, 9), rr(16, 26), rr(3.2, 5.6), rr(.42, .68), 1.35, rr(.1, .5), 0);
  }
  function plume(cx, cz, hx, hz){ const x = cx + rr(-1, 1) * hx, z = cz + rr(-1, 1) * hz; dust(x, rr(4, 14), z, rr(-3, 3), rr(9, 19), rr(-3, 3), rr(7, 12), rr(22, 36), rr(4, 7.5), rr(.2, .38), .75, rr(.8, 1.8), R() < .25 ? 1 : 0); }
  const em = (t0, dur, rate, f) => sim.emit.push({t0:clk + t0, t1:clk + t0 + dur, rate, acc:0, f}), at1 = (t, f) => sim.emit.push({t0:clk + t, t1:clk + t, once:true, f});
  function wingDown(p){
    sim.stage = 2; sim.tStage = clk; sim.next = ''; const s = sim.wing = Math.abs(p.x) > 3 ? Math.sign(p.x) : (R() < .5 ? -1 : 1);
    bringDown(i => C[i * 3] * s > 5 + field(0, C[i * 3 + 1], C[i * 3 + 2], 3) * 3.5, {x:s * HX, z:p.z}, 40, 1);
    em(0, 2.6, pick(7, 16, 26), () => surge(s * HX * .55, 0, HX * .55, HZ)); em(.5, 4, pick(3, 6, 9), () => plume(s * HX * .5, 0, HX * .45, HZ * .8));
    for (let i = 0; i < N; i++) if (stt[i] === HOME) crkTo[i] = Math.max(crkTo[i], .75);
    breakWindows({x:0, z:0}, 90, 60); snd.collapse(.8); slowmo(.4, .6); shake(1.6); sim.lightsOut = clk + .3; mapGrey(); say('一边塌了！');
  }
  /* the moment it is lost: every kind starts here */
  function doom(p){
    if (sim.stage === 3) return; sim.stage = 3; sim.tStage = sim.tDown = clk; sim.next = ''; sim.up = 1; sim.fell = false; sim.lightsOut = clk + .15; mapGrey(); ST.lbls.forEach(L => { L.dead = true; }); ST.gnDown = true;   /* gnDown: js/18-gfx.js puts out the aviation lights of a tower that is down */
    G.score.down.push(B); G.downT = clk; G.lastB = B; if (sim.chain) G.score.chain = Math.max(G.score.chain, sim.chain); if (B.sp.fam !== 'small') wow();
    const k = clamp(HX * HZ / 1500, .3, 1.15); if (B.sp.fam !== 'small') em(.5, 5, pick(3, 6, 10) * k, () => plume(0, 0, HX * .75, HZ * .75)); em(2, 9, pick(1, 2, 3) * k, () => { const x = rr(-HX, HX), z = rr(-HZ, HZ); dust(x, heap(x, z), z, rr(-1, 1), rr(.5, 2), rr(-1, 1), 6, rr(16, 26), rr(5, 9), .26, .8, .5, 0); });
    FAM[B.sp.fam](p); B.sim.busy = clk + 4;
  }
  function roofOff(p){
    const wide = HX >= HZ; sim.roofT = clk; snd.crack(); snd.collapse(.6); shake(1.2);
    for (let i = 0; i < N; i++){
      if (stt[i] !== HOME || !(isRoof[i] || C[i * 3 + 1] > TOP * .74)) continue; const a = i * 3, u = wide ? C[a + 2] : C[a], side = u >= 0 ? 1 : -1, run = Math.abs(u) / (wide ? HZ : HX), v = 9 + 5 * run + R(); const vx = wide ? rr(-.6, .6) : side * v, vz = wide ? side * v : rr(-.6, .6);
      loose(i, (side > 0 ? 0 : .22) + (1 - run) * .16 + R() * .05, vx, 1.4, vz, vz * .032 + rr(-.05, .05), 0, -vx * .032 + rr(-.05, .05), false); sld[i] = .75 + .25 * (1 - run);
    }
    for (let k = cnt(46); k > 0; k--) tileFall(p, 99);
  }
  /* the first half for the A blocks: the walls stay up, bare */
  function roofDown(p){
    sim.stage = 2; sim.tStage = clk; sim.next = ''; roofOff(p); slowmo(.4, .7); say('屋顶掉了！'); sim.lightsOut = clk + .3; const wide = HX >= HZ;
    at1(.9, () => { snd.boom(.8); shake(1.4); em(0, 1.8, pick(7, 16, 26), () => { const q = R() < .5 ? 1 : -1; surge(wide ? 0 : q * HX, wide ? q * HZ : 0, wide ? HX : 6, wide ? 6 : HZ); }); });
    for (let i = 0; i < N; i++) if (stt[i] === HOME) crkTo[i] = Math.max(crkTo[i], .7);
  }
  const FAM = {
    a3(p){ bringDown(() => true, p, 170, 1.15); em(0, 3.4, pick(11, 26, 44), () => surge(0, 0, HX, HZ)); snd.collapse(1.2); slowmo(.42, .5); shake(2.4); },
    /* the big roof slides off to both sides in one sheet, holds its breath, and the walls open like a flower. The A blocks (two) lose the roof to the first hit and the walls to the second */
    roof(p){
      const off = sim.roofT; if (!off) roofOff(p);
      at1(off ? .05 : 1.1, () => { bringDown(() => true, off ? p : {x:0, z:0}, 60, 2.3); snd.collapse(.9); snd.boom(.7); shake(1.7); slowmo(.45, .4); em(0, 3, pick(9, 20, 34), () => surge(0, 0, HX, HZ)); });
    },
    /* pushed over whole; js: tipTick */
    tip(p){
      const d = sim.dir || {x:1, z:0}, aim = tipAim(d), dx = aim.x * F.c - aim.z * F.s, dz = aim.x * F.s + aim.z * F.c;
      let pv = 0; for (let i = 0; i < N; i++) if (stt[i] === HOME && layer[i] === 0) pv = Math.max(pv, C[i * 3] * dx + C[i * 3 + 2] * dz);
      if (Math.hypot(F.x - nw.x, F.z - nw.z) < 120 && clk - G.tipT > 3.2){ G.tipT = clk; G.tipD = aim; { const mx = F.x + aim.x * TOP * .45 - nw.x, mz = F.z + aim.z * TOP * .45 - nw.z; G.tipY = Math.atan2(-mx, -mz); } G.tipY += camSide(G.tipY, innerHeight > innerWidth ? [.38, .2, -.38, -.2, .55, -.55] : [.6, .4, .85, 1.1, -.6, -.4, -.85, -1.1], camYaw + G.orb, 9, 14); } sim.tip = {dx, dz, wx:aim.x, wz:aim.z, th:0, w:sim.chain ? .34 : .2, pv:pv * .8, bend:0, hits:new Set([B]), next:.55}; snd.collapse(1); snd.boom(.8); shake(1.5); if (!sim.chain) slowmo(.4, .45); breakWindows({x:0, z:0}, 90, 90);
      em(0, 1.4, pick(8, 18, 28), () => surge(dx * pv * .4, dz * pv * .4, HX * .5, HZ * .5));
    },
    /* the middle goes first, the walls are pulled in after it */
    cave(p){
      snd.crack(); snd.collapse(1); shake(1.6); slowmo(.4, .45);
      for (let i = 0; i < N; i++){
        if (stt[i] !== HOME) continue; const a = i * 3, x = C[a], z = C[a + 2], e = Math.max(Math.abs(x) / HX, Math.abs(z) / HZ), high = C[a + 1] > TOP * .5 || isRoof[i], l = Math.hypot(x, z) || 1, inn = -(2 + 7 * e) * (C[a + 1] / TOP);
        loose(i, (high ? e * .75 : .55 + e * .85) + R() * .08, x / l * inn, 0, z / l * inn, -z / l * .22 * e, rr(-.1, .1), x / l * .22 * e, layer[i] === 0 && R() < .8);
      }
      at1(.9, () => { snd.boom(.9); shake(1.2); em(0, 2.6, pick(9, 20, 32), () => surge(0, 0, HX, HZ)); });
      em(.35, 1.3, pick(6, 14, 22), () => { const a = R() * 6.283; dust(Math.cos(a) * HX * .3, TOP * .7, Math.sin(a) * HZ * .3, Math.cos(a) * 5, rr(12, 26), Math.sin(a) * 5, 5, rr(15, 24), rr(2.4, 4), .5, 1, 1, 0); });   /* the air inside has to go somewhere */
    },
    /* floor onto floor: bang, bang, bang */
    stack(p){ sim.pan = {off:0, v:0, k:0}; snd.crack(); shake(1); breakWindows({x:0, z:0}, 99, 120); },
    /* one stretch after another, away from the end that was hit */
    row(p){
      const s = p.x > 0 ? -1 : 1, n = 9;
      for (let k = 0; k < n; k++) at1(k * .3, () => {
        const mid = s * (-HX + (k + .5) * HX * 2 / n); let any = 0;
        for (let i = 0; i < N; i++){ if (stt[i] !== HOME) continue; const a = i * 3, x = C[a]; if (k < n - 1 && (x - mid) * s > HX / n + 1) continue; const h = C[a + 1] / TOP; any++; loose(i, (1 - h) * .1 + R() * .08, s * (2.5 + 9 * h), 0, C[a + 2] / HZ * 3 * h + rr(-.6, .6), rr(-.12, .12), 0, -s * (.15 + .3 * h), layer[i] === 0); }
        if (!any) return; snd.boom(.5 + k * .06); if (k % 3 === 0) snd.collapse(.5); shake(.8); for (let q = pick(2, 5, 8); q > 0; q--) surge(mid, 0, HX / n, HZ);
      });
    },
    small(p){ bringDown(() => true, p, 90, 1.4); snd.crack(); snd.boom(.35); shake(.6); for (let q = pick(2, 5, 8); q > 0; q--) surge(0, 0, HX * .7, HZ * .7); }
  };

  /* ---------- a tower going over ----------
     it turns about the edge of its foot like a felled tree, bending a little; what touches the ground breaks there, from the foot to the tip; whatever stands in the way is knocked down too */
  const wx3 = (x, z) => ({x:toX(x, z), z:toZ(x, z)});
  function tipAim(d){   /* roughly the way it was pushed, but at a neighbour if there is one that way */
    let best = null, bs = 1e9; for (const n of blds){ if (n === B || n.sim.stage > 2 || n.sim.back || n.sp.fam === 'small') continue; const dx = n.F.x - F.x, dz = n.F.z - F.z, l = Math.hypot(dx, dz); if (l > TOP + n.rad * .7) continue; const c = (dx * d.x + dz * d.z) / l; if (c < .35) continue; const s = l * (2.1 - c) * (n.sp.fam === 'tip' ? .7 : 1); if (s < bs){ bs = s; best = {x:dx / l, z:dz / l}; } }
    const l = Math.hypot(d.x, d.z) || 1; return best || {x:d.x / l, z:d.z / l};
  }
  function tipTick(h){
    const t = sim.tip; t.w += (1.05 * Math.sin(t.th) + .16) * h; t.th += t.w * h; if (t.th > .22) t.bend = Math.min(.24, t.bend + h * .2); let left = 0;
    for (let i = 0; i < N; i++){
      if (stt[i] !== HOME) continue; const a = i * 3, x = C[a] - t.dx * t.pv, y = C[a + 1], z = C[a + 2] - t.dz * t.pv, al = x * t.dx + z * t.dz, th = Math.max(0, t.th - t.bend * Math.pow(y / TOP, 1.4)), c = Math.cos(th), s = Math.sin(th), na = al * c + y * s, ny = -al * s + y * c;
      P[a] = t.dx * t.pv + x - al * t.dx + t.dx * na; P[a + 2] = t.dz * t.pv + z - al * t.dz + t.dz * na; P[a + 1] = ny; const q = Math.sin(th / 2); O[i * 4] = t.dz * q; O[i * 4 + 1] = 0; O[i * 4 + 2] = -t.dx * q; O[i * 4 + 3] = Math.cos(th / 2);
      if (t.th > .16 && ny - E[a + 1] * lerp(1, .45, Math.min(1, t.th)) < ground(P[a], P[a + 2]) + heap(P[a], P[a + 2]) * .5){
        const w = t.w; loose(i, 0, t.dx * w * ny * .7 + rr(-2, 2), -Math.abs(w * na) * .5, t.dz * w * ny * .7 + rr(-2, 2), t.dz * w * .5 + rr(-.3, .3), 0, -t.dx * w * .5 + rr(-.3, .3), R() < .72); if (R() < .3){ const g = wx3(P[a], P[a + 2]); topple(g.x, g.z, 13, 60, 0); }
      } else left++;
    }
    sim.top2 = true; sim.busy = clk + 2;
    /* who is in the way? */
    if (t.th > .3 && t.th < 1.5) for (const k of [1, .8, .6, .45]){
      const y = TOP * k, th = t.th - t.bend * k, na = -t.pv * Math.cos(th) + y * Math.sin(th) + t.pv, ny = t.pv * Math.sin(th) + y * Math.cos(th), g = wx3(t.dx * na, t.dz * na), wy = F.y + ny;
      for (const n of blds){
        if (t.hits.has(n) || !alive(n) || Math.hypot(n.F.x - g.x, n.F.z - g.z) > n.rad + 8) continue;
        const q = on(n, () => { const u = inX(g.x, g.z), v = inZ(g.x, g.z), c = touchAt(u, v, 6); return c && wy - F.y < topAt(c.x, c.z) + 3 ? {x:c.x, y:clamp(wy - F.y, 4, 40), z:c.z} : null; }); if (!q) continue;
        t.hits.add(n); n.sim.chain = (sim.chain || 1) + 1; G.score.link++; snd.boom(1.1); shake(2.2); slowmo(.35, .4); throwCars(g.x, g.z, 40, 13); ring(g.x, wy, g.z, null, 5, 60, .9, .4); hit(n, q, 9, 'fall', {x:t.wx, z:t.wz}); on(n, () => { if (n.sp.fam !== 'tip') smash(q, 15, 12, 0, 0); }); say(`连着倒了 ${n.sim.chain} 栋！`); G.quiet = clk + 2.6;
        t.w *= n.sp.fam === 'tip' ? .5 : .8; const cut = y * .8; for (let i = 0; i < N; i++) if (stt[i] === HOME && C[i * 3 + 1] > cut){ const a = i * 3; loose(i, R() * .12, t.dx * rr(6, 16), rr(-6, 2), t.dz * rr(6, 16) + rr(-3, 3), t.dz * rr(.3, 1.2), rr(-.3, .3), -t.dx * rr(.3, 1.2), false); }
      }
    }
    if (t.th > t.next){ t.next += .32; const d = t.pv + TOP * .5 * Math.sin(t.th), g = wx3(t.dx * d, t.dz * d); scareAt(g.x, g.z, 70); snd.crack(); }
    if (!left || t.th > 1.62){
      for (let i = 0; i < N; i++) if (stt[i] === HOME) loose(i, R() * .06, rr(-2, 2), -4, rr(-2, 2), rr(-.4, .4), 0, rr(-.4, .4), R() < .6);
      const d = t.pv + TOP * .55, g = wx3(t.dx * d, t.dz * d), dx = t.dx, dz = t.dz, pv = t.pv; sim.tip = null; snd.boom(1.15); snd.collapse(.9); shake(2.6); ring(g.x, F.y + ground(dx * d, dz * d) + 1.5, g.z, null, 8, 80, 1, .45); throwCars(g.x, g.z, 48, 13); topple(g.x, g.z, 42, 70, 14);
      em(0, 1.6, pick(12, 30, 50), () => { const u = pv + R() * TOP, s = R() < .5 ? -1 : 1, x = dx * u, z = dz * u, v = rr(20, 40) * s; dust(x, ground(x, z) + 2, z, -dz * v, rr(0, 3), dx * v, rr(5, 9), rr(16, 28), rr(3, 5.5), rr(.42, .66), 1.35, rr(.1, .5), 0); });
    }
  }
  function panTick(h){
    const t = sim.pan, H = B.cut.cellW[1]; t.v += 15 * h; t.off += t.v * h;
    for (let i = 0; i < N; i++) if (stt[i] === HOME){ const a = i * 3; P[a + 1] = C[a + 1] - t.off; P[a] = C[a] + field(C[a], 0, C[a + 2], 4) * t.off * .035; P[a + 2] = C[a + 2] + field(C[a], 0, C[a + 2], 7) * t.off * .035; spin(i, field(C[a], 5, C[a + 2], 1) * .03 * h, 0, field(C[a], 5, C[a + 2], 2) * .03 * h, 1); }
    sim.busy = clk + 2;
    if (t.off >= (t.k + 1) * H * .86){
      for (let i = 0; i < N; i++) if (stt[i] === HOME && layer[i] <= t.k){ P[i * 3 + 1] = Math.max(1, P[i * 3 + 1]); sim.gone++; crush(i, .75); }
      t.k++; t.v *= .28; sim.top2 = true; snd.boom(.55 + t.k * .12); shake(.9 + t.k * .15); sim.sw[2] += rr(-3, 3); sim.sw[3] += rr(-3, 3); for (let q = pick(3, 8, 14); q > 0; q--) surge(0, 0, HX, HZ); ring(F.x, F.y + 1.5, F.z, null, HX * .6, HX * 1.7, .7, .3);
      if (t.k >= DIM[1] - 1){ sim.pan = null; for (let i = 0; i < N; i++) if (stt[i] === HOME){ const a = i * 3; loose(i, R() * .1, C[a] / HX * rr(1, 5), rr(0, 3), C[a + 2] / HZ * rr(1, 5), rr(-.4, .4), 0, rr(-.4, .4), false); } snd.collapse(.6); }
    }
  }

  /* ---------- everything flies home ---------- */
  function goHome(quick){
    if (sim.back || B.original) return; if (quick){ sleep(); return; }
    sim.back = true; sim.backT = clk; for (const n in kinds) kinds[n].any = true; sim.next = ''; sim.tip = sim.pan = null; sim.emit.length = 0; B.still = false; for (const m of B.meshes){ m.o.geometry = m.full; m.o.visible = true; }
    for (let i = 0; i < N; i++){
      if (stt[i] === KEEP) continue; const a = i * 3, b = i * 8; bk[b] = P[a]; bk[b + 1] = P[a + 1]; bk[b + 2] = P[a + 2]; bk[b + 3] = O[i * 4]; bk[b + 4] = O[i * 4 + 1]; bk[b + 5] = O[i * 4 + 2]; bk[b + 6] = O[i * 4 + 3]; bk[b + 7] = sc[i];
      T0[i] = clk + layer[i] * 1.5 / DIM[1] + R() * .4; if (stt[i] === DEAD) bk[b + 1] = ground(P[a], P[a + 2]) + heap(P[a], P[a + 2]) * .5; stt[i] = BACK;
    }
  }
  function backTick(){
    let left = 0; sim.lights = Math.min(1, (clk - sim.backT) / 2.4); sim.sw.fill(0); sim.lean.fill(0);
    for (let i = 0; i < N; i++){
      if (stt[i] === KEEP) continue; const a = i * 3, b = i * 8, k = clamp((clk - T0[i]) / .8, 0, 1), e = k <= 0 ? 0 : backOut(k); if (k < 1) left++;
      for (let q = 0; q < 3; q++) P[a + q] = lerp(bk[b + q], C[a + q], e); P[a + 1] += Math.sin(k * Math.PI) * 5;
      const s = bk[b + 6] < 0 ? -1 : 1; let x = lerp(bk[b + 3] * s, 0, k), y = lerp(bk[b + 4] * s, 0, k), z = lerp(bk[b + 5] * s, 0, k), w = lerp(bk[b + 6] * s, 1, k); const l = 1 / (Math.hypot(x, y, z, w) || 1); O[i * 4] = x * l; O[i * 4 + 1] = y * l; O[i * 4 + 2] = z * l; O[i * 4 + 3] = w * l;
      sc[i] = lerp(bk[b + 7], 1, Math.min(1, k * 1.6)); dim[i] = sim.lights; crk[i] *= .93; brk[i] = k > .6 ? 0 : brk[i]; crkTo[i] = 0;
    }
    if (!left && clk - sim.backT > 2.3){ sleep(); for (let k = 0; k < pick(3, 6, 9); k++) surge(0, 0, HX, HZ); return true; }
  }

  /* ====================================================================================================================
     5. dust: one draw call, moved by the shader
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
      al *= 1.0 - .87 * vG.z * (1.0 - smoothstep(.55, 1.25, length(vG.xy * vec2(1.25, .85))));   /* dust between the camera and him is thinner: the player never loses him */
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
  /* x, y, z in the frame of the building at hand (dustW: world) */
  function dustW(x, y, z, vx, vy, vz, s0, s1, life, al, drag, rise, tint, gy){
    const i = dI++ % DN; dAt.a.setXYZW(i, x, y, z, clk); dAt.b.setXYZW(i, vx, vy, vz, life); dAt.c.setXYZW(i, s0, s1, al, R()); dAt.d.setXYZW(i, Math.max(.05, drag), rise, gy, tint || 0); dUntil = Math.max(dUntil, clk + life); dDirty = true;
  }
  function dust(x, y, z, vx, vy, vz, s0, s1, life, al, drag, rise, tint){ const k = THIN * fxK; if (k < 1 && R() > k) return; if (TOUCH) al = Math.min(.8, al * (1.25 - .25 * k)); dustW(toX(x, z), F.y + y, toZ(x, z), vx * F.c + vz * F.s, vy, -vx * F.s + vz * F.c, s0, s1, life, al, drag, rise, tint, F.y + ground(x, z)); }
  function dustRing(x, z, n, v, s0, s1, life, al){ const g = groundAt(x, z); for (let k = 0; k < n; k++){ const a = (k + R()) / n * 6.283, c = Math.cos(a), s = Math.sin(a), w = v * rr(.7, 1.15), r = rr(3, 6); dustW(x + c * r, g + rr(.5, 2), z + s * r, c * w, rr(.3, 2.5), s * w, s0 * rr(.8, 1.2), s1 * rr(.8, 1.2), life * rr(.75, 1.2), al * rr(.7, 1), 1.9, rr(.1, .5), 0, g); } }
  const _v = new THREE.Vector3();
  function dustLook(){
    dU.t.value = clk; dMesh.visible = clk < dUntil || warm > 0; if (!dMesh.visible) return;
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
     6. sound: everything synthesised, through one limiter
     ==================================================================================================================== */
  yield;
  let bus = null, lastRoar = -9;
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
      if (!sb()) return; const t = AC.currentTime, d = 4.4 * v; if (t - lastRoar < 1.1) v *= .4; else lastRoar = t;   /* several at once: one roar, the others only add to it */ nz(t, d, .95 * v, 190, 50, 'lowpass', .42); nz(t + .25, d * .85, .5 * v, 900, 160, 'lowpass', .7); sw(t + .1, 'sine', 58, 24, d * .7, .7);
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
     7. the giant
     ==================================================================================================================== */
  yield;
  const G = {on:false, st:'off', force:new Set(), t:0, left:60, time:60, opt:{}, still:null, k:1, sc:1, slow:1, slowTo:1, slowT:0, vy:0, jump:null, sit:0, sx:0, svx:0, stepN:0, laughT:0, touch:null, push:null, trauma:0, camP:0, camD:62, cam0:null, camK:0, score:null, stuckT:0, noise:0, look:0, orb:0, orbTo:0, idle:0, smashT:0, endT:0, hit0:false, nb:[], fury:0, bonus:0, rm:0, downT:-99, wonT:-99, tipT:-99, tipD:null, tipY:0, side:0, sideT:0, camF:1, up:0, lastB:null, regrow:false, sang:false, quiet:0};
  const newScore = () => ({down:[], prop:[], chain:1, link:0, win:0, tree:0, lamp:0, car:0, npc:0, pick:(R() * 97) | 0}); G.score = newScore();
  const shake = v => { if (!REDUCED) G.trauma = Math.min(3, G.trauma + v); };
  const slowmo = (k, s) => { if (REDUCED) return; G.slowTo = k; G.slowT = s; };
  const say = t => { if (window.XI18N) t = XI18N.t(t); hud.say.textContent = t; hud.say.style.setProperty('--n', [...t].reduce((n, c) => n + (c > '\u2e80' ? 1 : .68), 0)); hud.say.classList.remove('go'); void hud.say.offsetWidth; hud.say.classList.add('go'); };

  /* what stops a giant: the founder's statue, and any building that has not been cut yet. Lamps, hedges, walls and pavilions he steps over */
  const solids = [], solidTop = [], inCol = (c, x, z, r) => { const dx = x - c.cx, dz = z - c.cz; if (c.t) return dx * dx + dz * dz < (c.r + r) * (c.r + r); return Math.abs(dx * c.c - dz * c.s) < c.hx + r && Math.abs(dx * c.s + dz * c.c) < c.hz + r; };
  { for (const b of blds) if (b.sp.fam !== 'small') for (const c of b.ST.cols) if ((c.t ? c.r : Math.min(c.hx, c.hz)) >= 1.3){ solids.push({c, b}); solidTop.push(b.F.y + b.TOP); }
    for (const s of structures) if (/陈嘉庚/.test(nameOf(s))) for (const c of s.cols){ solids.push({c, b:null}); solidTop.push(s.groups[0].userData.base.y + 9); } }
  const stopped = (x, z) => { FENCE.giant = true; const out = outOfMap(x, z, 4); FENCE.giant = false; if (out) return true;   /* the campus fence (js/13-fence.js) does not stop him, he treads it down */ for (const q of solids) if (!(q.b && q.b.ready) && inCol(q.c, x, z, 5.6)) return true; return false; };
  const footprint = (b, x, z, r) => { const u = inXb(b, x, z), v = inZb(b, x, z); return Math.abs(u) < b.HX + r && Math.abs(v) < b.HZ + r; };
  const distTo = (b, x, z) => Math.hypot(Math.max(0, Math.abs(inXb(b, x, z)) - b.HX), Math.max(0, Math.abs(inZb(b, x, z)) - b.HZ));
  /* how high a building stands at a point of the world (its pieces if it has any missing), above the ground it stands on */
  function topOf(b, x, z){
    const u = inXb(b, x, z), v = inZb(b, x, z); if (Math.abs(u) > b.HX + 3 || Math.abs(v) > b.HZ + 3) return 0; if (b.original || !b.a) return b.TOP; if (b.sim.stage > 2) return 0;
    const o = b.cut.BOX, c = b.cut.cellW, D = b.cut.DIM, i = clamp(Math.floor((u - o.min.x) / c[0]), 0, D[0] - 1), j = clamp(Math.floor((v - o.min.z) / c[2]), 0, D[2] - 1); return b.a.colTop[j * D[0] + i];
  }

  /* ---------- trees and lamps: topple in a wave, or fly when he lands next to them; all stand up again with the buildings ---------- */
  const trees = {list:[], live:0, back:false}, _q = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _ax = new THREE.Vector3();
  function topple(x, z, r, speed, fly){
    for (const set of knockSets) for (let i = 0; i < set.spots.length; i++){
      const o = set.spots[i]; if (o.down || o.hidden) continue; const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz), park = set.kind === 'park'; if (d > (park ? Math.min(r, fly) : r)) continue;   /* a parked car (js/09-grounds.js) does not fall over like a tree: it only flies */
      o.down = true; const l = d || 1, f = fly && d < fly ? 1 - d / fly : 0; G.score[set.kind === 'tree' ? 'tree' : park ? 'car' : 'lamp']++;
      trees.list.push({set, i, o, park, ax:dz / l, az:-dx / l, t:0, wait:d / speed, lamp:set.kind !== 'tree', max:rr(1.32, 1.52), fly:f, vx:dx / l * (8 + f * 26), vz:dz / l * (8 + f * 26), vy:9 + f * 22, ox:0, oy:0, oz:0, spin:rr(3, 6), a:0, done:false, rev:false});
      if (set.kind === 'tree' && d < 70 && R() < .5) for (let k = 0; k < 3; k++) spawnPart('leaf', o.x + rr(-2, 2), (o.y || 0) + rr(4, 8), o.z + rr(-2, 2), 1.3, {vx:dx / l * rr(5, 14), vy:rr(4, 10), vz:dz / l * rr(5, 14), g:9, life:2, op:1, color:R() < .5 ? '#4f9a3f' : '#6fae4b'});
    }
  }
  function treesTick(h){
    for (const t of trees.list){
      if (t.done && !t.rev) continue; if (t.wait > 0){ t.wait -= h; continue; } const o = t.o; t.t += h;
      if (t.rev){ if (t.up) continue; const k = clamp(t.t / .6, 0, 1), e = 1 - backOut(k); t.set2 = e; pose3(t, t.a * e, t.ox * (1 - k), t.oy * (1 - k), t.oz * (1 - k)); if (k >= 1){ t.up = true; o.down = false; setKnock(t.set, t.i, false, 0, 0); } continue; }
      if (t.fly > 0){ t.vy -= 26 * h; t.ox += t.vx * h; t.oy += t.vy * h; t.oz += t.vz * h; t.a += t.spin * h; const g = groundAt(o.x + t.ox, o.z + t.oz) - (o.y || 0); if (t.oy < g + .3 && t.vy < 0){ t.oy = g + .3; if (t.vy < -9){ t.vy *= -.3; t.vx *= .5; t.vz *= .5; t.spin *= .5; dustW(o.x + t.ox, (o.y || 0) + t.oy, o.z + t.oz, 0, 1, 0, 1.5, 5, 1.6, .4, 1, .4, 0, (o.y || 0) + g); } else { t.done = true; if (t.park){ const n = Math.round(t.a / Math.PI); t.a = n * Math.PI; t.oy = g + (n % 2 ? 1.4 : 0); } else t.a = Math.round((t.a - 1.5) / Math.PI) * Math.PI + 1.5; } } }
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
  const scare = r => scareAt(nw.x, nw.z, r);
  function scareAt(x, z, r){
    for (const n of npcs){ if (n._fl || n.state !== 'walk' || Math.hypot(n.x - x, n.z - z) > r) continue; n._fl = {grp:n.grp, sp:n.sp, turn:0, a:0}; n.grp = null; n.sp = 3.4; fleeing.add(n); G.score.npc++; if (R() < .7) spawnPart('excl', n.x, groundAt(n.x, n.z) + 3, n.z, 1.6, {vy:1.6, life:1.1, op:1, color:'#e74c3c'}); }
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
  const lx = () => inX(nw.x, nw.z), lz = () => inZ(nw.x, nw.z);   /* where he is in the frame of the building at hand */
  const away = b => { const x = b.F.x - nw.x, z = b.F.z - nw.z, l = Math.hypot(x, z) || 1; return {x:x / l, z:z / l}; };
  const heapAt = (x, z) => { let h = 0; for (const b of G.nb) if (!b.original) h = Math.max(h, heapOf(b, x, z)); return h; };
  const floorAt = (x, z) => groundAt(x, z) + heapAt(x, z) * .55;
  function footfall(run){
    G.stepN++; const s = G.stepN % 2 ? 1 : -1, fx = Math.sin(nw.h), fz = Math.cos(nw.h), x = nw.x + fx * 4.5 + fz * s * 3, z = nw.z + fz * 4.5 - fx * s * 3, g = groundAt(x, z);
    snd.step(run ? 1 : .8); shake(run ? .46 : .36); G.svx -= .9; dustRing(x, z, pick(4, 6, 9), run ? 17 : 13, 2.2, 7.5, 1.7, .5); topple(x, z, 6.5, 40, 0); FENCE.stamp(x, z, 3.6, 7); stampCars(x, z, 5.5); propsHit(x, z, 7);
    _m.compose(_p.set(x, g + .1, z), _q.setFromAxisAngle(UP, nw.h + Math.PI), _s.set(9, 1, 11.5)); if (heapAt(x, z) < .5){ footIM.setMatrixAt(footI++ % 26, _m); footIM.instanceMatrix.needsUpdate = true; footIM.visible = true; }
    if (lakes.some(L => inPoly(x, z, L))){ sfx.splash(); for (let k = 0; k < 12; k++) spawnPart('dust', x + rr(-4, 4), 1, z + rr(-4, 4), 3.5, {vx:rr(-9, 9), vy:rr(9, 19), vz:rr(-9, 9), g:20, life:1.3, op:.9, color:'#d5eef8'}); }
    /* kicking at the building he stands against */
    if (G.touch && alive(G.touch)) on(G.touch, () => {
      const dx = fx * F.c - fz * F.s, dz = fx * F.s + fz * F.c, p = {x:clamp(lx() + dx * 9, -HX, HX), y:rr(5, 17), z:clamp(lz() + dz * 9, -HZ, HZ)};
      if (sim.stage > 0 && B.sp.fam !== 'tip'){ wake(); smash(p, 7.5, 13, dx * .9, dz * .9); smash({x:p.x, y:p.y + 12, z:p.z}, 6, 10, dx, dz); for (let k = 0; k < pick(1, 3, 5); k++) dust(p.x, p.y + rr(-4, 8), p.z, -dx * rr(2, 9) + rr(-6, 6), rr(0, 5), -dz * rr(2, 9) + rr(-6, 6), 3, rr(9, 14), rr(1.4, 2.8), .4, 1.6, .6, 0); }
      hit(B, p, B.sp.fam === 'tip' ? .16 : .1, 'kick', {x:fx, z:fz});
    });
  }
  const aimed = () => find(G.opt.target || 'A3'), canSit = () => G.on && G.st === 'on' && !G.jump && G.sit <= .35 && !(nw.state === 'laugh' && G.laughT < 9);
  function sitNow(){ if (!canSit() || gx.paused) return false; doJump(); return true; }
  function force(n){ const b = n ? find(n) : aimed(); if (!G.on || !b.ready || b.sim.back) return false; if (b.sim.stage < 3) G.force.add(b); return true; }
  function forceTick(){ for (const b of G.force){ if (b.sim.stage > 2 || b.sim.back) G.force.delete(b); else if (!b.sim.next) hit(b, {x:0, y:9, z:0}, 9, 'fall', {x:Math.sin(nw.h), z:Math.cos(nw.h)}); } }
  const stateNow = () => { const m = aimed().sim; return {phase:G.st, canSit:canSit(), left:G.left, stage:m.stage, fell:!!m.fell, down:G.score.down.length}; };
  function doJump(){
    if (G.st !== 'on' || G.jump || G.sit > .35 || (nw.state === 'laugh' && G.laughT < 9)) return; nw.state = 'idle'; G.sit = 0;
    G.jump = {ph:'crouch', t:0}; G.svx -= 3.2; pickSide();
  }
  function launch(){
    const j = G.jump; j.ph = 'air'; j.t = 0; j.v = 49; const fx = Math.sin(nw.h), fz = Math.cos(nw.h); j.vx = fx * G.mv * 16; j.vz = fz * G.mv * 16;
    /* a little help: whatever he faces within reach, he comes down on it */
    let best = null, bs = 1e9;
    for (const b of G.nb){
      if (!alive(b)) continue; const s = b.sim, x = inXb(b, nw.x, nw.z), z = inZb(b, nw.x, nw.z), side = b.sp.fam === 'a3' && s.stage === 2 ? -s.wing : 0, mx = Math.max(0, b.HX - 13), mz = Math.max(0, b.HZ - 14);
      let dx = clamp(x, side > 0 ? 8 : -mx, side < 0 ? -8 : mx) - x, dz = clamp(z, -mz, mz) - z;
      const X = nw.x + dx * b.F.c + dz * b.F.s, Z = nw.z - dx * b.F.s + dz * b.F.c;
      if (!side && !b.ST.cols.some(c => inCol(c, X, Z, 1))){   /* a yard or a gap between two wings: come down on the nearest wing instead of on nothing */
        let q = null, qs = 1e9; for (const c of b.ST.cols){ const hx = c.t ? c.r : c.hx, hz = c.t ? c.r : c.hz; if (Math.min(hx, hz) < 2.9) continue; const cs = c.t ? 1 : c.c, sn = c.t ? 0 : c.s, ex = X - c.cx, ez = Z - c.cz, u = ex * cs - ez * sn, v = ex * sn + ez * cs, u2 = clamp(u, -Math.max(0, hx - 6), Math.max(0, hx - 6)), v2 = clamp(v, -Math.max(0, hz - 6), Math.max(0, hz - 6)), l = Math.hypot(u2 - u, v2 - v); if (l < qs){ qs = l; q = [c.cx + u2 * cs + v2 * sn, c.cz - u2 * sn + v2 * cs]; } }
        if (q){ const wx = q[0] - nw.x, wz = q[1] - nw.z; dx = wx * b.F.c - wz * b.F.s; dz = wx * b.F.s + wz * b.F.c; }
      }
      const d = Math.hypot(dx, dz); if (d > 70) continue;
      const wx = dx * b.F.c + dz * b.F.s, wz = -dx * b.F.s + dz * b.F.c, c = d < 6 ? 1 : (wx * fx + wz * fz) / d; if (c < .42) continue; const v = (d + 8) * (1.9 - c) * (b.sp.fam === 'small' ? 2 : 1); if (v < bs){ bs = v; best = {wx, wz, d}; }
    }
    if (best){ j.vx = best.wx / 2.02; j.vz = best.wz / 2.02; if (best.d > 3) nw.h = Math.atan2(best.wx, best.wz); }
    snd.step(1); shake(.5); dustRing(nw.x, nw.z, pick(6, 9, 14), 20, 2.5, 9, 1.8, .55); G.svx += 5;
  }
  /* in the air: a tower he runs into goes over; anything lower he comes down through, floor by floor */
  function bodyHits(j, up){
    for (const b of G.nb){
      if (!alive(b) || distTo(b, nw.x, nw.z) > BODY_R) continue;
      on(b, () => {
        const x = lx(), z = lz(), y = nw.y - F.y;
        if (b.sp.fam === 'tip'){
          const c = touchAt(x, z, BODY_R); if (!c || y > topAt(c.x, c.z)) return; const d = away(b), p = {x:c.x, y:clamp(y + 14, 5, TOP - 8), z:c.z};
          hit(b, p, 1, 'fall', d); breakWindows(p, 60, 90); j.vx = -d.x * 7; j.vz = -d.z * 7; j.v = Math.min(j.v, 6); snd.boom(1); shake(1.9); G.svx -= 4; ring(nw.x + d.x * 8, nw.y + 14, nw.z + d.z * 8, d, 4, 34, .6, .5); return;
        }
        if (up || y > TOP + 2 || clk < G.smashT) return; wake(); if (b.sp.two && sim.stage < 2 && !sim.next) hit(b, {x, y, z}, .8, 'fall'); const n = smash({x, y:y + 1, z}, BODY_R + .5, 9, 0, 0); if (!n) return;
        G.smashT = clk + .05; j.v = Math.max(j.v, -34); shake(.4); if (!G.hit0){ G.hit0 = true; snd.boom(.7); snd.crack(); slowmo(.45, .25); } for (let k = 0; k < pick(1, 2, 2); k++) dust(x + rr(-9, 9), y + rr(0, 6), z + rr(-9, 9), rr(-14, 14), rr(1, 8), rr(-14, 14), 3, rr(9, 15), rr(1.5, 3), .42, 1.5, .5, R() < .4 ? 1 : 0);
      });
    }
  }
  function land(){
    const x = nw.x, z = nw.z, inside = G.nb.some(b => footprint(b, x, z, 5)); G.jump = null; G.sit = .95; G.svx -= 7;
    snd.boom(1.15); shake(2); slowmo(.4, .2); const g = floorAt(x, z);
    dustRing(x, z, pick(14, 24, 40), 40, 4.5, 17, 3, .72); ring(x, g + 1.2, z, null, 6, 74, 1.05, .4); ring(x, g + 2.5, z, null, 4, 46, .8, .25);
    crater.position.set(x, groundAt(x, z) + .16, z); crater.scale.setScalar(46); crater.visible = !inside; crater.material.opacity = .7;
    topple(x, z, 50, 62, 21); FENCE.stamp(x, z, 13, 15); throwCars(x, z, 44, 15); scare(190); propsHit(x, z, 26);
    for (const b of G.nb){
      const d = distTo(b, x, z); if (d > 38 || !alive(b)) continue; const dir = away(b);
      on(b, () => { const u = lx(), v = lz(), over = d < 5, p = {x:clamp(u, -HX, HX), y:9, z:clamp(v, -HZ, HZ)}; wake(); if (over && B.sp.fam !== 'tip'){ const q = B.sp.fam === 'roof' && !(sim.roofT && clk - sim.roofT > 2) ? .7 : 1; smash({x:u, y:7, z:v}, 12 * q, 11, 0, 0); smash({x:u, y:20, z:v}, 9.5 * q, 7, 0, 0); } hit(b, p, over ? 1 : lerp(.62, .25, d / 38), 'sit', dir); if (over && sim.stage < 3) crackOpenMore(p); });
    }
  }
  function doLaugh(){ if (G.st !== 'on' || G.jump || G.sit > 0 || (nw.state === 'laugh' && G.laughT < 9)) return; nw.state = 'laugh'; nw.t = 0; G.laughT = 0; snd.laugh(); pickSide(); }
  function laughTick(h){
    const t0 = G.laughT; G.laughT += h; const fx = Math.sin(nw.h), fz = Math.cos(nw.h), y = nw.y + 29;
    if (((G.laughT / .3) | 0) !== ((t0 / .3) | 0) && G.laughT < 1.95){ ring(nw.x + fx * 7, y - 1, nw.z + fz * 7, {x:fx, z:fz}, 3, 25, .85, .55, 92, '#fff3c4'); shake(.3); for (let k = 0; k < 2; k++) spawnPart('ha', nw.x + rr(-9, 9), y + rr(2, 9), nw.z + rr(-9, 9), rr(6, 10), {vy:7, vx:rr(-3, 3), life:1.3, op:1, color:'#d8402c'}); }
    if (t0 < .55 && G.laughT >= .55){ scare(200); for (const b of G.nb){ if (b.sp.fam === 'small' || !alive(b) || distTo(b, nw.x, nw.z) > 85) continue; const d = away(b); on(b, () => { wake(); const p = {x:clamp(lx(), -HX, HX), y:18, z:clamp(lz(), -HZ, HZ)}; breakWindows(p, 95, 75); hit(b, p, .2, 'laugh', d); }); } for (const c of cars) if (Math.hypot(c.x - nw.x, c.z - nw.z) < 80){ sfx.horn(); break; } }
  }
  /* every building that goes makes him a little bigger, a little faster, and gives him a little more time */
  function wow(){ G.fury = Math.min(12, G.fury + 1); if (!G.opt.intro && G.st === 'on' && G.bonus < 10){ G.bonus++; G.left++; hud.plus(); } }

  /* ---------- the little things: two lakeside pavilions, the one on the hill, the covered walk. No pieces of their own: one step and they are gone in a puff of tiles ---------- */
  const props = []; { const by = {}; for (const o of scene.children) o.traverse(q => { const n = q.isMesh && q.userData.info && q.userData.info.name; if (n && /(连廊|亭)$/.test(n)){ (by[n] = by[n] || new Set()).add(o); } });
    const bb = new THREE.Box3(), b1 = new THREE.Box3(); for (const n in by){ bb.makeEmpty(); by[n].forEach(o => { o.updateMatrixWorld(true); bb.union(b1.setFromObject(o)); }); if (bb.max.x - bb.min.x > 120 || bb.max.z - bb.min.z > 160) continue; props.push({name:n, objs:[...by[n]], x0:bb.min.x, x1:bb.max.x, z0:bb.min.z, z1:bb.max.z, down:false, price:/连廊$/.test(n) ? 1.9e6 : 260000}); } }
  function propsHit(x, z, r){
    for (const p of props){
      if (p.down || Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1)) > r) continue; p.down = true; p.objs.forEach(o => { o.visible = false; }); if (window.XPerfHide) XPerfHide(p.objs, true); G.score.prop.push(p); snd.crack(); snd.boom(.35); shake(.5);
      const L = Math.max(p.x1 - p.x0, p.z1 - p.z0), n = clamp(Math.round(L / 1.6), 6, pick(14, 26, 40)); for (let k = 0; k < n; k++){ const X = lerp(p.x0, p.x1, R()), Z = lerp(p.z0, p.z1, R()), g = groundAt(X, Z); bitW('tile', X, g + rr(3, 6), Z, rr(-9, 9), rr(4, 13), rr(-9, 9), rr(.6, 1.1), 255); bitW('chunk', X, g + rr(1, 4), Z, rr(-7, 7), rr(3, 10), rr(-7, 7), rr(.4, .9), 255); if (k % 3 === 0){ bitW('slab', X, g + 3, Z, rr(-5, 5), rr(2, 7), rr(-5, 5), rr(.4, .7), 255); dustW(X, g + 2, Z, rr(-8, 8), rr(1, 6), rr(-8, 8), 3, rr(9, 14), rr(1.6, 3), .5, 1.5, .5, 0, g); } }
    }
  }
  function propsBack(){ for (const p of props) if (p.down){ p.down = false; p.objs.forEach(o => { o.visible = true; }); if (window.XPerfHide) XPerfHide(p.objs, false); } }

  /* ---------- start, finish ---------- */
  const whole = () => blds.every(b => b.original), canStart = () => whole() ? 'ok' : '楼还在长回来，等几秒';
  const hidden = [];
  function near(){ G.nb.length = 0; for (const b of blds){ b.d = distTo(b, nw.x, nw.z); if (b.d < 190) G.nb.push(b); } }
  const find = n => blds.find(b => b.name.startsWith(n)) || blds.find(b => b.sp.fam === 'a3');
  function start(o){
    G.still = {x:nw.x, y:nw.y, z:nw.z, h:nw.h};
    if (o.target && o.place !== false){ const b = find(o.target), f = b.F, u = b.HZ + 42, X = f.x + u * f.s, Z = f.z + u * f.c; Object.assign(nw, {x:X, z:Z, y:groundAt(X, Z), h:Math.atan2(f.x - X, f.z - Z), state:'idle', air:false, vy:0, spd:0}); camYaw = f.rot; camPitch = .32; G.still = {x:nw.x, y:nw.y, z:nw.z, h:nw.h}; }
    G.opt = o; G.time = o.time || 60; loadOn(); despawnChasers(); heat = 0; closeShop(); cardEl.hidden = true; G.score = newScore();
    Object.assign(G, {on:true, st:'grow', t:0, left:G.time, k:1, sc:1, slow:1, slowTo:1, slowT:0, jump:null, sit:0, sx:0, svx:0, trauma:0, touch:null, camK:0, camP:-.1, camD:62, mv:0, endT:0, step0:0, look:0, orb:0, orbTo:0, idle:0, pitch0:camPitch, hit0:false, fury:0, bonus:0, rm:0, downT:-99, wonT:-99, tipT:-99, camF:1, up:0, side:0, sideT:0, lastB:null, regrow:false});
    G.cam0 = {p:camera.position.clone(), l:camLook.clone(), fov:camera.fov}; nw.spd = 0; near();
    hidden.length = 0; for (const o of scene.children) if (o.userData.ring && o.visible){ hidden.push(o); o.visible = false; } for (const p of PICKUPS) if (p.m.visible){ hidden.push(p.m); p.m.visible = false; } for (const c of CPS) if (c.g.visible){ hidden.push(c.g); c.g.visible = false; } if (destMark.visible){ hidden.push(destMark); destMark.visible = false; }
    document.body.classList.add('giant'); document.body.classList.toggle('gn-intro', !!o.intro); G.force.clear(); hud.start(); btn.hidden = true; updateActs(); snd.grow(); flash(.5); scare(60); return true;
  }
  /* he shrinks on open ground: never inside a building that is about to grow back */
  function openGround(){
    const lie = []; for (const b of G.nb) if (b.a && !b.original && b.sim.stage > 1) for (let i = 0, a = b.a, e = b.cut.E, F = b.F; i < b.cut.N; i++){ const q = i * 3, m = Math.hypot(e[q], e[q + 1], e[q + 2]); if (a.stt[i] === HOME || a.sc[i] < .3 || m < 1.6) continue; const x = a.P[q], z = a.P[q + 2]; lie.push(F.x + x * F.c + z * F.s, F.z - x * F.s + z * F.c, m); }   /* the big pieces lying about */
    const under = (x, z) => { for (let i = 0; i < lie.length; i += 3) if (Math.abs(lie[i] - x) < lie[i + 2] + 5 && Math.abs(lie[i + 1] - z) < lie[i + 2] + 5) return true; return false; };
    const cx = Math.sin(camYaw) * 9, cz = Math.cos(camYaw) * 9, bad = (x, z) => outOfMap(x, z, 6) || footBlocked(x, z) || blds.some(b => footprint(b, x, z, 9)) || heapAt(x, z) > .3 || heapAt(x + cx, z + cz) > .3 || heapAt(x + cx * .5, z + cz * .5) > .3 || under(x, z) || under(x + cx, z + cz);   /* nor under a heap, he or the camera behind him */ if (!bad(nw.x, nw.z)) return null;
    for (let r = 14; r < 230; r += 9) for (let k = 0; k < 16; k++){ const a = camYaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8, x = nw.x + Math.sin(a) * r, z = nw.z + Math.cos(a) * r; if (!bad(x, z)) return {x0:nw.x, z0:nw.z, y0:nw.y, x1:x, z1:z}; }
    const q = shoreNear(nw.x, nw.z); return {x0:nw.x, z0:nw.z, y0:nw.y, x1:q[0], z1:q[1]};
  }
  function finish(){ if (G.st !== 'on') return; G.st = 'shrink'; G.t = 0; G.jump = null; G.sit = 0; nw.state = 'idle'; G.slowTo = G.slow = 1; G.slowT = 0; snd.shrink(); G.hop = openGround();
    if (G.hop){ const q = G.hop, b = blds.filter(b => !b.original).sort((a, c) => distTo(a, q.x1, q.z1) - distTo(c, q.x1, q.z1))[0]; if (b){ const to = Math.atan2(q.x1 - b.F.x, q.z1 - b.F.z); camYaw += Math.atan2(Math.sin(to - camYaw), Math.cos(to - camYaw)); nw.h = to + Math.PI; G.pitch0 = .1; } }
    /* where the everyday camera will be once he is small again: the giant's camera glides there */
    const e = G.hop || {x1:nw.x, z1:nw.z}, g = groundAt(e.x1, e.z1) + 2.4, q = G.pitch0 != null ? G.pitch0 : .32; G.cam0 = {p:new THREE.Vector3(e.x1 + Math.sin(camYaw) * camDist * Math.cos(q), g + camDist * Math.sin(q), e.z1 + Math.cos(camYaw) * camDist * Math.cos(q)), l:new THREE.Vector3(e.x1, g, e.z1), fov:G.cam0.fov}; }
  /* back to normal size: used at the end and by a mode switch */
  function small(){
    loadOff(); glow(false); G.on = false; G.st = 'off'; G.k = 1; G.look = G.orb = 0; G.still = null; for (const e of NW.eyes) e.scale.x = e.scale.z = 1; NW.root.scale.setScalar(NAI_S); if (gfxNwBlob) gfxNwBlob.scale.setScalar(1); ownBlob.visible = false; nw.state = driving ? 'sit' : 'idle'; nw.air = false; nw.vy = 0; nw.spd = 0;
    if (!driving){ if (footBlocked(nw.x, nw.z)){ const s = shoreNear(nw.x, nw.z); nw.x = s[0]; nw.z = s[1]; } nw.y = groundAt(nw.x, nw.z); }
    for (const o of hidden) o.visible = true; hidden.length = 0; carsBack(); calm(); footIM.visible = false; footIM.instanceMatrix.array.fill(0); footIM.instanceMatrix.needsUpdate = true; crater.visible = false;
    camPitch = G.pitch0 != null ? G.pitch0 : .32; document.body.classList.remove('giant', 'gn-intro'); hud.box.hidden = true; btn.hidden = false; updateActs(); G.endT = clk; G.regrow = true; btn.disabled = !whole();
  }
  function hardReset(){
    const f = G.on && G.opt.onEnd; if (G.on) small(); if (f){ G.opt = {}; f(null); } G.regrow = false; btn.disabled = false; treesClear(); propsBack(); for (const b of blds) if (!b.original) on(b, sleep); bitsClear();
    dUntil = 0; dMesh.visible = false; for (const q of rings) q.m.visible = false; for (let i = 0; i < DN; i++) dAt.a.setW(i, -999); dDirty = true; cardEl.hidden = true; clearTimeout(cardT);
  }
  /* a second and a half after he has shrunk everything flies back, one building after another; the whole campus stands again within about five seconds */
  function regrowTick(){
    if (!G.regrow || G.on) return; const t = clk - G.endT; if (t < 1.5) return;
    if (!trees.back && trees.list.length){ trees.back = true; for (const q of trees.list){ q.t = 0; q.rev = true; q.wait = R() * 1.6; } } let k = 0, left = 0; const gap = Math.min(.28, 2.2 / Math.max(1, G.score.down.length));
    for (const b of blds){ if (b.original) continue; left++; if (!b.sim.back && t > 1.5 + k * gap){ on(b, () => goHome()); if (!G.sang){ G.sang = true; snd.rebuild(); } } k++; }
    if (t > 2.2) propsBack(); if (left || (trees.list.length && !trees.list.every(q => q.up))) return;
    G.regrow = false; btn.disabled = false; treesClear(); if (G.sang){ G.sang = false; snd.done(); toast('学校自己长回来了', '同学们当没看见，继续上课', 2400); } if (cardAgain) cardAgain();
  }

  /* ---------- camera: far back and low, over his shoulder; rises only as much as it must to see over the buildings ---------- */
  const _t = new THREE.Vector3(), _w = new THREE.Vector3(), camS = [], camB = [], camH = [];
  function clearView(tx, ty, tz, d, p, yaw){
    const cp = Math.cos(p), sp = Math.sin(p), sx = Math.sin(yaw) * cp, sz = Math.cos(yaw) * cp;
    for (let k = 1; k <= 8; k++){ const e = 10 + (d - 10) * k / 8, x = tx + sx * e, y = ty + sp * e, z = tz + sz * e; for (const i of camS) if (y < solidTop[i] + 2 && inCol(solids[i].c, x, z, 2.5)) return false; if (k > 1) for (const b of camB){ const h = topOf(b, x, z); if (h && y - b.F.y < h + 2) return false; } }
    return true;
  }
  /* how far back the camera can go before a building is in the way. What is left of the one he sits in does not count for the first 28 m, or the camera would jump into his face as he comes down */
  function freeDist(tx, ty, tz, d, p, yaw){
    for (const b of camB) b.inn = !!topOf(b, nw.x, nw.z) || !!topOf(b, tx, tz) || (!b.original && distTo(b, nw.x, nw.z) < 8);
    const cp = Math.cos(p), sp = Math.sin(p), sx = Math.sin(yaw) * cp, sz = Math.cos(yaw) * cp;
    for (let e = 16; e <= d; e += 5){ const x = tx + sx * e, y = ty + sp * e, z = tz + sz * e; for (const i of camS) if (y < solidTop[i] + 2 && inCol(solids[i].c, x, z, 2.5)) return e - 5; for (const b of camB){ const h = topOf(b, x, z); if (h && y - b.F.y < h + 2){ if (!b.inn || e > 28) return e - 5; } } for (const b of camH){ const h = heapOf(b, x, z); if (h > .3 && y - b.F.y < h + 2.5) return e - 5; } }
    return d;
  }
  function camNear(d){ camS.length = camB.length = 0; for (let i = 0; i < solids.length; i++){ const s = solids[i], c = s.c; if (!s.b && Math.hypot(c.cx - nw.x, c.cz - nw.z) < d + 13 + (c.t ? c.r : Math.hypot(c.hx, c.hz))) camS.push(i); } for (const b of G.nb) if (b.sp.fam !== 'small' && b.sim.stage < 3 && Math.hypot(b.F.x - nw.x, b.F.z - nw.z) < d + 17 + b.rad) camB.push(b); camH.length = 0; for (const b of G.nb) if (!b.original && b.sim.stage > 1 && Math.hypot(b.F.x - nw.x, b.F.z - nw.z) < d + 60 + b.rad) camH.push(b); }
  /* the best height and distance for looking from this side: [how bad, pitch, distance] */
  function camPick(yaw, d, ty, off, down, step){
    const tip = tipping(), hard = innerHeight > innerWidth ? (tip ? 48 : 42) : tip ? 22 : 34, up = tip ? 115 : 62, tx = nw.x + Math.cos(yaw) * off, tz = nw.z - Math.sin(yaw) * off, want = clamp(camPitch - (G.pitch0 || .32) - .1 + down * .05, -.16, 1.2); let p = want, near = d, best = 1e9;
    for (let q = want; q < 1.2; q += step){ const f = freeDist(tx, ty, tz, d, q, yaw), c = (q - want) * up + (d - f) * .8 + (f < hard ? 60 + (hard - f) * 5 : 0) + (tip ? Math.max(0, 3 - Math.sin(q) * f) * 4 : 0); if (c < best - .01){ best = c; p = q; near = Math.max(16, f); } if (c <= (q - want) * up + .01) break; }   /* a tower is going over: from above the treetops */
    return [best, p, near];
  }
  const tipping = () => clk - G.tipT < 3.2 && G.st === 'on';
  /* which way round to look, out of a few turns away from `from`: the clearest, and of two equal ones the nearer */
  function camSide(from, turns, now, price, left = 0){   /* left: what a turn to the left costs. He stands left of the middle, so what lies behind him shows on the right after a turn to the right */
    const d = G.camD, tall = innerHeight > innerWidth, ty = lerp(Math.max(-.9, groundAt(nw.x, nw.z)), floorAt(nw.x, nw.z), .5) + 15 * G.sc; camNear(d); let o = 0, bs = 1e9;
    for (const t of turns){ const c = camPick(from + t, d, ty, tall ? 3 : 13, 0, .22)[0] + Math.abs(wrapA(from + t - now)) * price + (t < 0 ? left : 0); if (c < bs){ bs = c; o = t; } } return o;
  }
  /* tree crowns between the camera and him: how high the camera has to be to look over them. The list is made once, sorted into 40 m squares */
  let crowns = null, crownN = 0, crownY = 0, crownG = -99; const crownBox = new THREE.Box3();
  function crownList(){
    crowns = new Map(); const sets = knockSets.concat(typeof OUT_SETS !== 'undefined' ? OUT_SETS : []);
    for (const set of sets){
      if (set.kind !== 'tree') continue; let top = 0, rad = 0; for (const im of set.ims){ const g = im.geometry || (im.all && im.all.geometry); if (!g) continue; if (!g.boundingBox) g.computeBoundingBox(); crownBox.copy(g.boundingBox); top = Math.max(top, crownBox.max.y); rad = Math.max(rad, Math.min(crownBox.max.x, crownBox.max.z)); }
      for (const o of set.spots){ const k = (Math.floor(o.x / 40) + 500) * 1000 + Math.floor(o.z / 40) + 500; let L = crowns.get(k); if (!L) crowns.set(k, L = []); L.push(o, top, rad); }
    }
  }
  function crownNeed(x, z, yT, X, Z){   /* camera at x, z; he is at X, Z, the lowest part of him that has to be seen at yT */
    if (!crowns) crownList(); const dx = X - x, dz = Z - z, D = Math.hypot(dx, dz) || 1, ux = dx / D, uz = dz / D; let need = -99;
    const a = Math.floor((Math.min(x, X) - 12) / 40), b = Math.floor((Math.max(x, X) + 12) / 40), c = Math.floor((Math.min(z, Z) - 12) / 40), d = Math.floor((Math.max(z, Z) + 12) / 40);
    for (let i = a; i <= b; i++) for (let k = c; k <= d; k++){
      const L = crowns.get((i + 500) * 1000 + k + 500); if (!L) continue;
      for (let q = 0; q < L.length; q += 3){ const o = L[q]; if (o.down || o.hidden) continue; const s = o.s == null ? 1 : o.s, ox = o.x - x, oz = o.z - z, e = ox * ux + oz * uz, r = L[q + 2] * s; if (e < -r - 1 || e > D * .6 || Math.abs(ox * uz - oz * ux) > r + 2 + Math.max(0, 5 * e / D)) continue; const f = clamp(e / D, 0, .6), top = (o.y || 0) + L[q + 1] * s + 1; need = Math.max(need, (top - yT * f) / (1 - f)); }
    }
    return need;
  }
  function giantCam(dt){
    const tall = innerHeight > innerWidth, q = clk - G.downT, down = G.lastB && q < 4.5 ? (G.lastB.sp.fam === 'tip' || G.lastB.sp.fam === 'a3' ? 1 : .6) * (1 - smooth(3.2, 4.5, q)) : 0;
    G.camD += ((tall ? 84 : 66) * G.sc + down * 26 + (G.jump && G.jump.ph === 'air' ? 10 : 0) - G.camD) * (1 - Math.exp(-dt * 1.6)); const d = G.camD, g = Math.max(-.9, groundAt(nw.x, nw.z));
    const ty = lerp(g, floorAt(nw.x, nw.z), .5) + 15 * G.sc + (nw.y - g) * .5, off = tall ? 3 : 13, yaw = camYaw + G.orb, rx = Math.cos(yaw), rz = -Math.sin(yaw), tx = nw.x + rx * off, tz = nw.z + rz * off;
    /* between the towers he cannot be seen from far away: come closer before going up (straight down is a poor view of a building falling over) */
    camNear(d); const [, p, near] = camPick(yaw, d, ty, off, down, .1);
    G.camP += (p - G.camP) * (1 - Math.exp(-dt * (G.st === 'grow' ? 12 : p > G.camP ? 6 : 1.4))); G.camF += (near / d - G.camF) * (1 - Math.exp(-dt * (near / d < G.camF ? 9 : 1.6)));
    const cp = Math.cos(G.camP), sp = Math.sin(G.camP); const e = d * G.camF; _t.set(tx + Math.sin(yaw) * e * cp, 0, tz + Math.cos(yaw) * e * cp); _t.y = Math.max(groundAt(_t.x, _t.z) + Math.max(5.5, heapAt(_t.x, _t.z) + 4.5), ty + e * sp);
    if (++crownN % 5 === 0 || !dt) crownG = crownNeed(_t.x, _t.z, ty - 8, nw.x, nw.z); { const up = clamp(crownG - _t.y, 0, 26); crownY += (up - crownY) * (1 - Math.exp(-dt * (up > crownY ? 5 : 1.2))); _t.y += crownY; }
    _w.set(tx, ty + 7 + down * 2, tz); G.up += ((clk - G.tipT < 2 ? 13 * G.camF * G.camF : 0) - G.up) * (1 - Math.exp(-dt * 2.4)); _w.y += G.up; return d;
  }
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  /* where the camera goes for a jump or a laugh: round to the side with the clearer view, so his face and the building are both in the picture. camYaw (what the keys steer by) is never touched */
  const nearB = () => G.nb.some(b => b.d < 26 && b.sp.fam !== 'small' && alive(b));
  const orbMax = () => G.opt.orb != null ? G.opt.orb : G.opt.intro ? .3 : 1;
  function pickSide(){ G.dive = false; if (REDUCED){ G.orbTo = 0; return; } const d = G.camD, g = groundAt(nw.x, nw.z) + 16; giantCam(0); const f = o => { let n = 0; for (const p of [0, .12, .3]) if (clearView(nw.x, g, nw.z, d, p, camYaw + o)) n++; return n; }; const a = f(1), b = f(-1); G.orbTo = Math.max(a, b) ? (a === b ? (G.orbLast || 1) : a > b ? 1 : -1) : 0; G.orbLast = G.orbTo || G.orbLast; if (G.score.down.length) G.orbTo *= .5; const m = orbMax(); G.orbTo = clamp(G.orbTo, -m, m); }   /* after the first building he is busy: swing less */
  function turnTick(dt){
    const roar = G.st === 'grow' || (nw.state === 'laugh' && G.laughT >= 9), laugh = nw.state === 'laugh' && !roar, act = !!G.jump || G.sit > .3, idle = G.st === 'on' && !act && G.sit <= 0 && !laugh && !roar && !(nw.spd > .3);
    G.idle = idle ? (G.idle || 0) + dt : 0; if (!act) G.dive = false; else if ((!G.jump || (G.jump.ph === 'air' && G.jump.v < 14)) && nearB()) G.dive = true; const dive = G.dive;   /* coming down on a building: back to the open side, or the walls would hide him */
    let to = tipping() ? wrapA(G.tipY - camYaw) : (act || laugh) ? (G.orbTo || 0) * (dive ? .3 : 1) : 0;
    /* a building in the way of the camera: look round it, but only while he is not being steered (the keys go by camYaw) */
    if (tipping() || (nw.spd > .3 && !act)) G.side = 0; else if ((G.sideT -= dt) <= 0){ G.sideT = .3; const f = camYaw + to; G.side = REDUCED ? 0 : camSide(f, [0, G.side, .4, -.4, .8, -.8, 1.2, -1.2, 1.7, -1.7], f + G.side, 14); if (G.opt.intro || G.opt.orb != null) G.side = clamp(G.side, -orbMax(), orbMax()); if (G.st === 'grow' && G.t < .1) G.orb = to + G.side; }
    to += G.side; G.orb += (to - G.orb) * (1 - Math.exp(-dt * (to && !dive ? 3.4 : 2.6)));
    let c = wrapA(camYaw + G.orb - nw.h); if (Math.abs(c) > 2.2 && G.look * c < 0) c += c > 0 ? -2 * Math.PI : 2 * Math.PI;   /* keep turning the same way round */
    const want = G.st === 'shrink' ? 0 : roar || G.idle > .35 ? c + (roar ? 0 : .28) : act ? c * (dive ? .74 : .5) : laugh ? c * .42 : 0; G.look += (want - G.look) * (1 - Math.exp(-dt * (idle || roar ? 7 : 9)));
  }
  /* at night 35 metres of him would be a silhouette: his own colours glow a little. Only a uniform, no new shader; put back when he is small again */
  const glowM = new Map();
  function glow(on){
    if (!on){ for (const [m, q] of glowM){ m.emissive.copy(q[0]); m.emissiveIntensity = q[1]; } glowM.clear(); return; }
    if (!glowM.size) NW.root.traverse(o => { for (const m of [].concat(o.material || [])) if (m.emissive && !m.emissiveMap && m.emissive.getHex() === 0 && !glowM.has(m)) glowM.set(m, [m.emissive.clone(), m.emissiveIntensity]); });
    const n = LOOK.st.night || 0; for (const m of glowM.keys()){ m.emissive.copy(m.color); m.emissiveIntensity = n * .34; }
  }
  function placeCam(dt, k){   /* k: 0 = the normal camera behind a small 奶娃, 1 = the giant's */
    giantCam(dt); glow(true); const c = G.cam0, e = nwSmooth(k);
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
    else if (load.ema < 17.6){ load.next = n + 1000; if (++load.ok > 4 && G.st === 'on' && looseAll < 40){ load.ok = 0; setLoad(load.lv - 1); } }
  }
  const loadOn = () => { load.pr = renderer.getPixelRatio(); load.lv = 0; load.ema = 16; load.last = performance.now(); load.next = load.last + 900; load.ok = 0; fxK = 1; }, loadOff = () => { if (load.pr && load.lv) renderer.setPixelRatio(load.pr); load.pr = load.lv = 0; fxK = 1; };
  if (typeof gfxShadowTick === 'function'){ const base = gfxShadowTick; gfxShadowTick = function(){ base(); if (TOUCH && looseAll > 0 && ++load.n % 2) renderer.shadowMap.needsUpdate = false; }; }   /* phones redraw the shadows every other frame while it falls */
  /* ---------- a frame as a giant (replaces updateNaiwaMode) ---------- */
  function giantFrame(dt){
    loadTick(); near();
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
      const k = clamp(G.t / 1.5, 0, 1); G.k = BIG * G.sc * Math.pow(1 / BIG / G.sc, k * k * (3 - 2 * k)) * (1 + Math.sin(G.t * 34) * .05 * (1 - k)); nw.y = groundAt(nw.x, nw.z);
      if (G.hop){ const q = G.hop, e = k * k * (3 - 2 * k); nw.x = lerp(q.x0, q.x1, e); nw.z = lerp(q.z0, q.z1, e); nw.y = lerp(q.y0, groundAt(q.x1, q.z1), e) + Math.sin(k * Math.PI) * 17; }
      placeCam(dt, 1 - smooth(.3, 1, k)); if (k >= 1){ dustRing(nw.x, nw.z, pick(5, 8, 12), 8, 1.5, 6, 1.6, .6); const b = bill(), f = G.opt.onEnd, intro = G.opt.intro; small(); if (!intro) cardLater(b); if (f) f(b); return; }
    } else { G.sc += (1 + Math.min(.25, G.fury * .03) - G.sc) * Math.min(1, dt * 2.5); G.k = BIG * G.sc; giantMove(h, dt); }
    if (G.st === 'on'){ if (G.force.size) forceTick(); G.left -= dt; if (G.left <= 0){ G.left = 0; if (!G.jump && G.sit <= 0 && G.slow > .8) finish(); } placeCam(dt, 1); }
    NW.root.position.set(nw.x, nw.y, nw.z); NW.root.rotation.y = nw.h + G.look;
    G.push = G.k > 6 ? {x:nw.x, y:nw.y, z:nw.z, r:BODY_R * G.k / BIG} : null;
    if (!promptEl.hidden) promptEl.hidden = true;
    simTick(h); hud.tick(dt);
  }
  function doRoar(){ snd.boom(.8); shake(1.3); dustRing(nw.x, nw.z, pick(12, 20, 32), 32, 4, 14, 2.4, .65); ring(nw.x, nw.y + 1, nw.z, null, 5, 50, .9, .3); topple(nw.x, nw.z, 15, 50, 0); throwCars(nw.x, nw.z, 16, 9); scare(130); nw.state = 'laugh'; nw.t = 0; G.laughT = 9; snd.laugh(); say('变大！！'); }
  function giantMove(h, dt){
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y, r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x, l = Math.min(1, Math.hypot(f, r)), tq = (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0);
    if (tq) camYaw += tq * 1.7 * dt;
    nw.t += h; if (nw.state === 'laugh'){ if (G.laughT < 9) laughTick(h); if (nw.t > (G.laughT < 9 ? 2.2 : 1.1)) nw.state = 'idle'; }
    if (G.sit > 0){ G.sit -= h; nw.y += (floorAt(nw.x, nw.z) - nw.y) * Math.min(1, h * 6); nw.spd = 0; G.mv = 0; return; }
    if (G.jump){
      const j = G.jump; j.t += h; if (j.ph === 'crouch'){ nw.spd = 0; if (j.t > .2) launch(); return; }
      const up = j.v > 0; j.v -= (up ? 46 : 58) * h; nw.y += j.v * h; const nx = nw.x + j.vx * h, nz2 = nw.z + j.vz * h; if (!stopped(nx, nw.z) || stopped(nw.x, nw.z)) nw.x = nx; if (!stopped(nw.x, nz2) || stopped(nw.x, nw.z)) nw.z = nz2;
      bodyHits(j, up); const g = floorAt(nw.x, nw.z); if (nw.y <= g && !(j.v > 0)){ nw.y = g; G.hit0 = false; land(); } return;
    }
    /* the building his belly is against, if any */
    let touch = null; for (const b of G.nb){
      if (b.d > BODY_R || !alive(b)) continue;
      on(b, () => { const x = lx(), z = lz(), c = touchAt(x, z, b.sp.fam === 'small' ? BODY_R + 1 : BODY_R - 1.5); if (!c) return; const d = away(b); if (b.sp.fam === 'small'){ hit(b, {x:c.x, y:4, z:c.z}, 1, 'kick', d); return; } touch = b; if (G.touch !== b && nw.spd > .3){ G.stuckT = .3; hit(b, {x:clamp(x, -HX, HX), y:12, z:clamp(z, -HZ, HZ)}, G.mv > 1.2 ? .3 : .12, 'bump', d); snd.boom(.7); shake(.8); G.svx -= 2; } });
      if (touch) break;
    }
    G.touch = touch; G.stuckT = Math.max(0, G.stuckT - h);
    nw.spd = 0; const busy = nw.state === 'laugh' && G.laughT < 9;
    if (l > .08 && !busy){
      const s = Math.sin(camYaw), c = Math.cos(camYaw); let dx = -s * f + c * r, dz = -c * f - s * r; const L = Math.hypot(dx, dz); dx /= L; dz /= L; const run = keys.ShiftLeft || keys.ShiftRight || Math.hypot(joy.x, joy.y) > .95;
      let dh = Math.atan2(dx, dz) - nw.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); nw.h += dh * Math.min(1, h * 6.5);
      const v = (run ? 42 : 27) * (1 + Math.min(.2, G.fury * .025)) * l * (touch ? (G.stuckT > 0 ? 0 : .35) : 1) * h, st = stopped(nw.x, nw.z);
      for (const a of [0, .45, -.45, .9, -.9, 1.35, -1.35]){ const c2 = Math.cos(a), s2 = Math.sin(a), nx = nw.x + (dx * c2 + dz * s2) * v * c2, nz2 = nw.z + (dz * c2 - dx * s2) * v * c2; if (st || !stopped(nx, nz2)){ nw.x = nx; nw.z = nz2; break; } }   /* slides along a slanted wall */
      FENCE.stamp(nw.x, nw.z, 2.6, 7);   /* his stride is longer than the fence is wide: a leg dragged through it counts too */
      nw.x = clamp(nw.x, MAP.x0 + 5, MAP.x1 - 5); nw.z = clamp(nw.z, MAP.z0 + 5, MAP.z1 - 5);
      const w0 = nw.walkT; nw.walkT += h * (run ? Math.PI / .42 : Math.PI / .54); nw.spd = 5; G.mv = run ? 1.6 : 1; if (Math.floor((nw.walkT + 1.2) / Math.PI) !== Math.floor((w0 + 1.2) / Math.PI)) footfall(run);
      if (G.stepN % 3 === 0) scare(120);
    } else G.mv = 0;
    nw.y += (floorAt(nw.x, nw.z) - nw.y) * Math.min(1, h * 7);
  }
  /* pose on top of animNaiwa: arms wide when stamping, legs out for the sit, belly wobble, and the size */
  { const base = animNaiwa; animNaiwa = function(dt, T){
      if (!G.on){ base(dt, T); return; }
      if (nw.state !== 'laugh') nw.state = 'idle'; nw.air = false; base(dt, T);
      const Bd = NW.body, [aL, aR] = NW.arms, [eL, eR] = NW.elbows, [lL, lR] = NW.legs, j = G.jump, tm = clk;
      const pose = (k, legs, sz, sx, ex, drop, lean) => { lL.rotation.x = lerp(lL.rotation.x, legs, k); lR.rotation.x = lerp(lR.rotation.x, legs, k); lL.rotation.z = lerp(lL.rotation.z, .48, k); lR.rotation.z = lerp(lR.rotation.z, -.48, k); aL.rotation.set(lerp(aL.rotation.x, sx, k), 0, lerp(aL.rotation.z, sz, k)); aR.rotation.set(lerp(aR.rotation.x, sx, k), 0, lerp(aR.rotation.z, -sz, k)); for (const e of [eL, eR]) e.rotation.x = lerp(e.rotation.x, ex, k); Bd.position.y = lerp(Bd.position.y, drop, k); Bd.rotation.x = lerp(Bd.rotation.x, lean, k); };
      if (j && j.ph === 'crouch') pose(smooth(0, .2, j.t), -.75, .7, .7, -.4, -.2, .22);
      else if (j){ const k = smooth(.0, .3, j.t), s = smooth(18, -14, j.v); pose(k, lerp(.25, -1.42, s), lerp(2.7, 2.25, s) + Math.sin(tm * 22) * .12, 0, -.15, 0, lerp(-.08, -.12, s)); NW.mouth.scale.y = lerp(.05, .16, s); }
      else if (G.sit > 0){ const k = smooth(0, .35, G.sit); pose(k, -1.42, lerp(.5, 1.5, smooth(.6, .95, G.sit)), -.35, -.5, -NW_SIT_DROP, .04); NW.mouth.scale.y = .1; }
      else if (nw.spd > .3){ const w = nw.walkT; lL.rotation.x = Math.sin(w) * .8 - Math.max(0, Math.cos(w)) * .34; lR.rotation.x = -Math.sin(w) * .8 - Math.max(0, -Math.cos(w)) * .34; aL.rotation.set(-Math.sin(w) * .95, 0, 1.1 + Math.cos(w) * .3); aR.rotation.set(Math.sin(w) * .95, 0, -1.1 + Math.cos(w) * .3); eL.rotation.x = eR.rotation.x = -.6; Bd.rotation.z = Math.sin(w) * .2; Bd.rotation.y = Math.sin(w) * .42; Bd.rotation.x = .07; if (G.touch){ aL.rotation.x -= 1.25; aR.rotation.x -= 1.25; Bd.rotation.x = .16; } }
      else if (G.st === 'on' && nw.state !== 'laugh' && G.idle > .2){   /* standing, face to the camera: cheers over fresh ruins, waves, or pats his belly */
        const k = smooth(.2, .7, G.idle), won = tm - G.wonT < 4.5, q = G.idle % 5;
        if (won){ const u = Math.sin(tm * 10); aL.rotation.set(0, 0, lerp(.4, 2.5 + u * .35, k)); aR.rotation.set(0, 0, -lerp(.4, 2.5 - u * .35, k)); eL.rotation.x = eR.rotation.x = -.25; Bd.rotation.z = u * .11 * k; Bd.position.y += Math.abs(Math.sin(tm * 10)) * .09 * k; NW.mouth.scale.y = .1 + Math.abs(u) * .06; }
        else if (q < 2.4){ const e = k * smooth(0, .3, q) * (1 - smooth(2, 2.4, q)); aR.rotation.set(lerp(aR.rotation.x, 0, e), 0, lerp(aR.rotation.z, -2.45 + Math.sin(tm * 11) * .4, e)); eR.rotation.x = lerp(eR.rotation.x, -.2, e); Bd.rotation.z = -.09 * e; NW.mouth.scale.y = lerp(NW.mouth.scale.y, .07, e); }
      }
      if (nw.state === 'laugh') NW.mouth.scale.y = Math.max(NW.mouth.scale.y, .1 + Math.abs(Math.sin(T * 13)) * .1);
      for (const e of NW.eyes){ e.scale.x = 1.32; e.scale.y *= 1.32; e.scale.z = 1.25; } NW.belly.scale.z += Math.max(-.02, -G.sx) * .55; const s = NAI_S * G.k; NW.root.scale.set(s * (1 - G.sx * .5), s * (1 + G.sx), s * (1 - G.sx * .5));
      if (gfxNwBlob) gfxNwBlob.scale.setScalar(.0001); ownBlob.visible = !renderer.shadowMap.enabled; if (ownBlob.visible){ ownBlob.position.set(nw.x, groundAt(nw.x, nw.z) + .2, nw.z); ownBlob.scale.setScalar(G.k * 1.6); }
    }; }

  /* ====================================================================================================================
     8. the simulation step, shared by the giant's frame and the normal one (the ruins outlive the giant)
     ==================================================================================================================== */
  function bldTick(h){   /* the building at hand */
    if (sim.next && clk >= sim.nextT){ const n = sim.next, p = sim.nextP; if (n === 'wing') wingDown(p); else if (n === 'roof') roofDown(p); else doom(p); }
    /* "gone" is said when it is: nearly every piece is on the heap (or broken up) */
    if (sim.stage === 3 && !sim.fell && !sim.back){ let up = 0; for (let i = 0; i < N; i++) if (stt[i] === HOME || (stt[i] === LOOSE && P[i * 3 + 1] > 13)) up++; sim.up = up / N; if (up < N * .05 || clk - sim.tDown > 7){ sim.fell = true; sim.tFell = G.wonT = clk; if (B.sp.fam !== 'small'){ if (clk > (G.quiet || 0)) say(B.name.replace(/ .*|（.*/, '') + ' 没了！'); snd.boom(.6); shake(.7); } } }
    if (sim.lightsOut){ const q = clk - sim.lightsOut; sim.lights = q > 1.1 ? 0 : q > 0 ? (R() < .5 ? .15 : 1) : 1; if (q > 1.1) sim.lightsOut = 0; }
    for (let k = sim.emit.length - 1; k >= 0; k--){ const e = sim.emit[k]; if (!e || (e.t0 && clk < e.t0)) continue; if (e.once){ sim.emit.splice(k, 1); e.f(); continue; } if (clk > e.t1){ sim.emit.splice(k, 1); continue; } e.acc += e.rate * crowd * h; while (e.acc >= 1){ e.acc--; e.f(); } }
    if (B.original || B.still) return;
    const g = G.push; sim.bodyPush = g && B.d < 14 ? {x:inX(g.x, g.z), y:g.y - F.y, z:inZ(g.x, g.z), r:g.r} : null;
    if (sim.back){ if (backTick()) return; } else { let left = h; while (left > 1e-5){ const q = Math.min(left, .025); left -= q; cellsTick(q); } }
    upload(); if (heapMesh.visible) heapTick(h);
    if (sim.thuds > 2){ if (clk > sim.thT){ sim.thT = clk + .16; shake(Math.min(.5, sim.thuds * .05)); if (sim.stage === 3 && clk - sim.tDown > 2.6) snd.trickle(); } sim.thuds = 0; }
    if (!sim.back && !sim.live && !sim.next && clk > sim.busy && clk > sim.heapOn && !sim.tip && !sim.pan){ if (sim.stage === 3) settle(); else B.still = true; }
  }
  function simTick(h){
    clk += h; let falling = 0; looseAll = 0; for (const b of blds) if (!b.original && !b.still && !b.sim.back){ looseAll += b.sim.live || 0; if (b.sim.stage === 3) falling++; } crowd = 1 / (1 + .4 * Math.max(0, falling - 1));
    let any = false; for (const b of blds){ if (b.original && !b.sim.emit.length && !b.sim.next) continue; any = true; on(b, () => bldTick(h)); }
    if (any){
      for (const m of pieceMats.values()){ const s = m._src; if (m.emissive) m.emissiveIntensity = s.emissiveIntensity; if (s !== decoMat && m.color) m.color.copy(s.color); }
      const w = washMat.color.r > .02; for (const b of blds) if (!b.original) for (const m of b.meshes) if (m.p.kind === 'wash') m.o.visible = w && b.sim.lights > .05;
    }
    bitsTick(h); if (trees.list.length) treesTick(h); ringsTick(h); regrowTick();
    if (crater.visible && G.st === 'on') crater.material.opacity = Math.max(.35, crater.material.opacity - h * .02);
  }
  const busyCampus = () => G.on || G.regrow || !whole();
  { const base = updateNaiwaMode; updateNaiwaMode = function(dt, T){ if (G.on){ giantFrame(dt); return; } base(dt, T); if (G.regrow || clk < dUntil || bitsLive || !whole()) simTick(dt); }; }
  { const base = gfxRender; gfxRender = function(dt, T){ dustLook(); base(dt, T); }; }
  { const base = gx.frame; gx.frame = function(dt, T){ if (G.on) return; if (base) base.call(this, dt, T); }; }   /* story, arcade and photo mode wait while he is big */
  { const base = gx.leave; gx.leave = function(){ hardReset(); return base.apply(this, arguments); }; }
  { const base = adaptQuality; adaptQuality = function(dt){ if (busyCampus()) return; base(dt); }; }   /* a tier change recompiles every shader: not in the middle of this */
  { const base = footAction; footAction = function(k){ if (!G.on){ base(k); return; } if (k === 'jump') doJump(); else if (k === 'laugh') doLaugh(); }; }
  { const base = roomTryF; roomTryF = function(){ if (G.on){ if (clk > (G.sayT || 0)){ G.sayT = clk + 1.2; say('太大了，塞不进'); } return true; } if (!driving && blds.some(b => !b.original && footprint(b, nw.x, nw.z, 14))){ toast('这栋楼还在长回来', '', 1200); return true; } return base(); }; }
  { const base = updateActs; updateActs = function(){ base(); if (G.on) actSp.querySelector('b').textContent = '坐下'; }; }
  if (window.XQuest && XQuest.Q && XQuest.Q.near){ const base = XQuest.Q.near; XQuest.Q.near = function(){ return !G.on && base.apply(this, arguments); }; }   /* walking up to a place as a giant does not tick a story step */
  const KEYS_OFF = {KeyE:1, KeyQ:1, KeyG:1, KeyC:1, KeyJ:1, KeyZ:1, KeyV:1, KeyY:1, KeyX:1, KeyT:1, KeyH:1};
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return;
    if (G.on && KEYS_OFF[e.code]) e.stopImmediatePropagation();
  }, true);

  /* ====================================================================================================================
     9. what is on screen: the time left, the running total, a few words, the bill
     ==================================================================================================================== */
  { const s = document.createElement('style'); s.textContent = `
    #gnHud{position:fixed;z-index:7;left:50%;top:calc(var(--safe-t,0px) + 14px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.55)}
    #gnHud[hidden]{display:none} #gnHud .t{font:800 34px/1 var(--display);font-variant-numeric:tabular-nums} #gnHud .t.low{color:#ffd24a;animation:gnP .5s infinite alternate}
    #gnHud .t.plus{animation:gnT .5s} @keyframes gnT{30%{transform:scale(1.5);color:#8dffb0}} #gnHud .m{font:800 19px/1 var(--display);font-variant-numeric:tabular-nums;color:#ffe3a1}
    #gnHud small{font-size:12.5px;font-weight:600;text-align:center} #gnSay{position:fixed;z-index:7;left:50%;top:24%;transform:translate(-50%,-50%);font:900 min(clamp(34px,7vw,74px),calc(90vw / var(--n,1)))/1.1 var(--display);color:#fff;-webkit-text-stroke:2px #7a1f10;text-shadow:0 5px 0 #7a1f10,0 12px 26px rgba(0,0,0,.45);pointer-events:none;opacity:0;white-space:nowrap}
    #gnSay.go{animation:gnS 1.5s cubic-bezier(.2,1.5,.4,1) both} @keyframes gnS{0%{opacity:0;transform:translate(-50%,-50%) scale(.3) rotate(-7deg)}14%{opacity:1;transform:translate(-50%,-50%) scale(1.12) rotate(-3deg)}22%,72%{opacity:1;transform:translate(-50%,-50%) scale(1) rotate(-3deg)}100%{opacity:0;transform:translate(-50%,-80%) scale(1) rotate(-3deg)}} @keyframes gnP{to{transform:scale(1.14)}}
    #gnFlash{position:fixed;inset:0;z-index:5;background:#fff6dc;opacity:0;pointer-events:none}
    body.giant #compass,body.giant #combo,body.giant #act-f,body.giant #act-q,body.giant #act-w,body.giant #act-soc,body.giant #act-more,body.giant #act-n,body.giant #gstat,body.giant #help,body.giant #radio,body.giant #joinHint,body.giant .topbar,body.giant #hstat,body.giant #mini,body.giant #labels,body.giant #card,body.giant #gPickTip,body.giant #gxach,body.giant #gxcall,body.giant #qhint,body.giant #qphone,body.giant #prompt,body.giant .lbl.minor,body.giant .lbl.gn{display:none!important}
    body.giant #toast,body.giant #ntWrap,body.giant #qtalk{display:none!important}
    #gnCard{position:fixed;z-index:9;left:24px;bottom:24px;width:min(350px,calc(100% - 32px));box-sizing:border-box;padding:18px 20px 16px;background:var(--panel-solid);border-top:4px solid var(--tile);max-height:calc(100% - 48px);overflow:auto;animation:gnC .45s cubic-bezier(.2,1.5,.4,1)} #gnCard[hidden]{display:none} @keyframes gnC{from{transform:translateY(40px) scale(.85);opacity:0}}
    #gnCard .eyebrow{color:var(--tile);font-weight:800;letter-spacing:.06em;font-size:16px} #gnCard .rec{margin:-6px 0 8px;font-weight:700;color:var(--tile)} #gnCard li i{font-style:normal;font-size:11px;font-weight:700;color:#fff;background:var(--tile);border-radius:3px;padding:1px 5px;margin-right:6px} #gnCard li i:empty{display:none} #gnCard .hrow{display:flex;gap:8px;flex-wrap:wrap} #gnCard .btn:disabled{opacity:.55} #gnCard h2 small{display:block;font-size:15px;font-weight:600} #gnCard h2{white-space:nowrap;font:800 clamp(21px,6vw,28px)/1.25 var(--display);margin:6px 0 10px;font-variant-numeric:tabular-nums} #gnCard ul{list-style:none;margin:0 0 10px;padding:0;font-size:13.5px} #gnCard li{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px dashed var(--line)} #gnCard li b{font-variant-numeric:tabular-nums;white-space:nowrap} #gnCard p{margin:0 0 13px;font-size:12.5px;line-height:1.65;color:var(--muted)}
    @media (max-width:700px){ #gnHud{top:calc(var(--safe-t,0px) + 58px)} #gnHud .t{font-size:28px} #gnCard{left:50%;margin-left:calc(min(350px,100% - 32px) / -2);bottom:calc(var(--safe-b,0px) + 14px);padding:14px 16px 12px} #gnCard li{padding:3px 0;font-size:13px} }
    @media (max-height:520px) and (min-width:560px){ #gnCard:not([hidden]){display:grid;grid-template-columns:auto 1fr;column-gap:24px;width:min(620px,calc(100% - 32px));left:50%;margin-left:calc(min(620px,100% - 32px) / -2);bottom:12px;max-height:calc(100% - 24px);padding:12px 18px} #gnCard ul{grid-column:2;grid-row:1/4;margin:0 0 6px} #gnCard li{padding:3px 0;font-size:13px} #gnCard h2{margin:2px 0 8px} #gnCard .rec{margin:-4px 0 6px} #gnCard p:not(.rec),#gnCard .hrow{grid-column:1/-1} #gnCard p:not(.rec){margin:0 0 8px} }`; document.head.appendChild(s); }
  yield;
  const el = (id, h, cls) => { const d = document.createElement('div'); d.id = id; if (cls) d.className = cls; d.innerHTML = h || ''; document.body.appendChild(d); return d; };
  const short = v => EN() ? (v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : Math.round(v).toLocaleString('en-MY')) : v >= 1e8 ? (v / 1e8).toFixed(2) + ' 亿' : v >= 1e4 ? Math.round(v / 1e4).toLocaleString('en-MY') + ' 万' : Math.round(v).toLocaleString('en-MY');
  const hud = {box:el('gnHud', '<span class="t">60</span><b class="m"></b><small></small>'), say:el('gnSay'), last:'', tipT:0,
    start(){ this.box.hidden = false; this.last = ''; this.tipT = 9; },
    plus(){ const t = this.box.children[0]; t.classList.remove('plus'); void t.offsetWidth; t.classList.add('plus'); },
    tick(dt){
      const to = bill().total; G.rm += (to - G.rm) * Math.min(1, dt * 3.5); if (to - G.rm < 5000) G.rm = to; if (G.st === 'on') this.tipT -= dt;
      const s = Math.ceil(G.left), m = G.rm > 0 ? 'RM ' + short(G.rm) : '', a = this.tipT > 0 && !G.score.down.length ? (TOUCH ? '走到楼边，点「坐下」跳上去' : 'WASD 走 · Shift 跑 · 空格 跳起来坐下') : '', key = s + m + a; if (key === this.last) return; this.last = key;
      const c = this.box.children; c[0].textContent = s; c[0].classList.toggle('low', s <= 10); c[1].textContent = m; c[2].textContent = a; }};
  hud.box.hidden = true;
  const flashEl = el('gnFlash'); const flash = v => { if (REDUCED) return; flashEl.style.transition = 'none'; flashEl.style.opacity = v; void flashEl.offsetWidth; flashEl.style.transition = 'opacity .5s'; flashEl.style.opacity = 0; };
  const cardEl = el('gnCard', '', 'panel'); cardEl.hidden = true; cardEl.setAttribute('role', 'dialog'); let cardT = 0, cardAgain = null;
  const rm = v => v.toLocaleString('en-MY', {maximumFractionDigits:0});
  function cardLater(b){ clearTimeout(cardT); cardT = setTimeout(() => { if (mode === 'naiwa' && !G.on) card2(b); }, 1400); }
  /* what it all came to. Only a joke: nothing is ever taken from the wallet or put into it */
  const TITLES = [[13, '重建总指挥'], [8, '教务处重点关注对象'], [5, '校园规划师'], [3, '拆迁队长'], [1, '拆迁实习生'], [0, '路过的奶娃']];
  function bill(){
    const s = G.score, rows = [], D = s.down.slice().sort((a, b) => b.sp.price - a.sp.price), big = D.filter(b => b.sp.fam !== 'small'); let bent = 0, nb = 0;
    for (const b of D.slice(0, 4)) rows.push([b.name + ' × 1', b.sp.price]); if (D.length > 4) rows.push([`另外 ${D.length - 4} 栋楼`, D.slice(4).reduce((a, b) => a + b.sp.price, 0)]);
    for (const b of blds) if (!b.original && !b.sim.back && b.sim.stage < 3 && b.sim.gone){ bent += b.sp.price * b.sim.gone / b.cut.N; nb++; } if (nb) rows.push([`踩歪的楼 × ${nb}`, bent]);
    if (s.prop.length) rows.push([s.prop.length === 1 ? s.prop[0].name + ' × 1' : `亭子、连廊 × ${s.prop.length}`, s.prop.reduce((a, p) => a + p.price, 0)]);
    if (s.win) rows.push([`窗户 × ${s.win}`, s.win * 380]);
    /* the silliest thing in the most expensive building that has one nobody has seen yet this round */
    let silly = null; if (D.length){ const j = D[s.pick % D.length].sp.joke; silly = {name:j[0], sum:Math.round(j[1] * j[2] * 100) / 100}; rows.push([silly.name, silly.sum]); }
    if (s.tree) rows.push([`树 × ${s.tree}`, s.tree * 650]); if (s.lamp) rows.push([`路灯、长椅 × ${s.lamp}`, s.lamp * 1200]); if (s.car) rows.push([`停着的车 × ${s.car}`, s.car * 46000]); if (s.npc) rows.push([`被吓跑的同学 × ${s.npc}（奶茶赔礼）`, s.npc * 9.9]);
    const sum = rows.reduce((a, r) => a + r[1], 0), n = big.length, A3 = D.some(b => b.sp.fam === 'a3');
    const line = n > 12 ? '校方回复：学校今天改上网课。' : n > 4 ? '校方回复：施工队说他们想认你当师傅。' : A3 ? '校方回复：系统显示这栋楼「维护中」，明天早八照常上课。' : n ? '校方回复：楼没了，但签到还是要签的。' : sum > 0 ? '校方回复：下次变大请提前三个工作日填表。' : '校方回复：谢谢你什么都没碰。';
    return {total:Math.round(sum * 100) / 100, rows:rows.map(r => ({name:r[0], sum:Math.round(r[1] * 100) / 100})), line, count:n, best:D[0] ? {name:D[0].name, sum:D[0].sp.price} : null, silly, title:TITLES.find(t => n >= t[0])[1], chain:s.chain};
  }
  function card2(b){
    const v = Math.min(CAP, Math.floor(b.total / 1e4)), was = own(), rec = v > was; if (rec) try { localStorage.setItem(REC, JSON.stringify({best:v, n:b.count})); } catch(e){}
    const li = (k, n, s) => `<li><span><i>${k}</i>${n}</span><b>RM ${rm(s)}</b></li>`, rest = b.rows.filter(r => /^(窗户|树|停着的车|被吓跑)/.test(r.name)).slice(0, 3);
    cardEl.innerHTML = `<div class="eyebrow">${b.title}</div><h2><small>${b.count ? `拆了 ${b.count} 栋${b.chain > 1 ? `，最多连着倒 ${b.chain} 栋` : ''}` : '一栋都没拆'}</small>RM ${rm(b.total)}</h2><p class="rec">${rec ? '个人新纪录' : was ? '个人纪录 ' + big(was) : '还没有个人纪录'}</p><ul>${b.best ? li('最贵', b.best.name, b.best.sum) : ''}${b.silly ? li('最离谱', b.silly.name, b.silly.sum) : ''}${rest.map(r => li('', r.name, r.sum)).join('')}</ul><p>${b.line}<br>开玩笑的，不扣你的钱，也不发钱。</p><div class="hrow"><button class="btn primary" type="button" data-a>再来一次</button><button class="btn" type="button" data-l>排行榜</button><button class="btn" type="button" data-x>知道了</button></div>`;
    cardEl.hidden = false; const q = s => cardEl.querySelector(s), again = q('[data-a]'), shut = () => { cardEl.hidden = true; canvas.focus({preventScroll:true}); };
    const ok = () => { again.disabled = !whole() || G.regrow; again.textContent = again.disabled ? '楼在长回来…' : '再来一次'; }; ok(); cardAgain = () => { if (!cardEl.hidden) ok(); };
    again.addEventListener('click', () => { shut(); window.XGiant.start(); }); q('[data-x]').addEventListener('click', shut); if (window.XUI && XUI.openLeaderboard) q('[data-l]').addEventListener('click', () => XUI.openLeaderboard('mini:giant')); else q('[data-l]').remove(); sfx.ding();
    if (v > 0 && window.XNet && XNet.online && XNet.miniSubmit) XNet.miniSubmit('giant', Math.max(v, own()));
  }

  /* ---------- cutting, a slice at a time: 0 = nothing left to do, 1 = go on, 2 = let the game draw a frame first ---------- */
  const slow = []; let at = '';   /* slices that took longer than they should (for tests) */
  let job = null, jobB = null, cutMs = 0, linked = false, sweepDue = true;
  function* work(b){
    let c = cuts.get(b.key); if (!c){ at = 'cut'; c = yield* makeCut(b); cuts.set(b.key, c); } b.cut = c; at = 'state'; yield* makeState(b); at = 'mark'; LOOK.mark(); yield; at = 'warm'; warm++; try { yield* warmUp(b); } finally { warm--; } b.ready = true;
  }
  const isReady = n => find(n).ready;
  function cutStep(what){
    if (!job && sweepDue){ sweepDue = false; jobB = blds[0]; job = sweep(); }
    if (!job){
      let b = what ? find(what) : null; if (b && b.ready) b = null;
      if (!b && G.on){ let bs = 1e9; for (const q of blds){ if (q.ready) continue; const s = distTo(q, nw.x, nw.z) * (cuts.has(q.key) ? .6 : 1) + (q.sp.fam === 'small' ? 40 : 0); if (s < bs){ bs = s; b = q; } } }
      if (!b) return 0; jobB = b; job = work(b);
    }
    const t = performance.now(), q = job.next(), d = performance.now() - t; cutMs += d; if (d > 12) slow.push([jobB.name, Math.round(d), at]); if (q.done){ job = null; if (jobB.ready) jobB.ms = Math.round(cutMs); cutMs = 0; return 1; } return q.value === 'wait' ? 2 : 1;
  }
  /* ---------- new materials, without a pause ----------
     three.js r128 asks the driver for a new program's uniforms the moment it has linked it, and that waits until the driver is done: up to 0.4 s each. So every program is linked
     first, that first question is refused (the program stays in three.js's own list), and it is only drawn when the driver says it has finished in the background. */
  const GL = renderer.getContext(), PAR = GL.getExtension('KHR_parallel_shader_compile'), LATER = {};
  const warmed = new Set();
  function linkOnly(o, mat, depth, lights){
    const programs = renderer.info.programs, n = programs.length, chk = renderer.debug.checkShaderErrors, S = Object.create(scene); let made = null;
    S.traverseVisible = f => lights.forEach(f); S.traverse = f => f({material:mat, geometry:o.geometry, isInstancedMesh:o.isInstancedMesh, instanceColor:o.instanceColor}); if (depth) S.fog = S.environment = null;
    const rt = renderer.getRenderTarget(); if (depth) renderer.setRenderTarget(sun.shadow.map);
    renderer.debug.checkShaderErrors = false; GL.getProgramParameter = function(p, w){ if (w === GL.ACTIVE_UNIFORMS) throw LATER; return WebGL2RenderingContext.prototype.getProgramParameter.call(GL, p, w); };
    try { renderer.compile(S, camera); } catch(e){ if (e !== LATER) throw e; } finally { delete GL.getProgramParameter; renderer.debug.checkShaderErrors = chk; if (depth) renderer.setRenderTarget(rt); }
    if (programs.length > n) made = programs[programs.length - 1].program; return made;
  }
  /* inside real frames: the same target, tone and lights as the real drawing, so the program made is the one that will be asked for. A few milliseconds a frame */
  function* linkAll(todo){
    if (!PAR || !window.WebGL2RenderingContext || !(GL instanceof WebGL2RenderingContext) || !todo.length) return 0; const made = [], T1 = performance.now(), late = ms => performance.now() - T1 > ms, before = scene.onBeforeRender;
    scene.onBeforeRender = function(r, sc2, cam){ before.apply(this, arguments); if (cam !== camera || !todo.length) return; const t = performance.now(), lights = []; scene.traverseVisible(l => { if (l.isLight) lights.push(l); });
      do { const [o, m, d] = todo.shift(); if (!d || sun.shadow.map){ const p = linkOnly(o, m, d, lights); if (p) made.push(p); } } while (todo.length && performance.now() - t < 3); };
    at = 'w-link'; try { while (todo.length && !late(6000)) yield 'wait'; } finally { scene.onBeforeRender = before; }
    at = 'w-poll' + made.length; while (made.some(p => !GL.getProgramParameter(p, PAR.COMPLETION_STATUS_KHR)) && !late(9000)) yield 'wait';
    for (const p of made) if (!GL.getProgramParameter(p, GL.LINK_STATUS)) console.error('72-giant: a shader does not link', GL.getProgramInfoLog(p));
    return made.length;
  }
  /* the scenery as well: from up here he sees things nobody has looked at yet, or not since js/21-look.js last marked their materials */
  const swept = {n:0, made:0, ms:0};
  function* sweep(){
    const T1 = performance.now(), todo = [], seen = new Set(), all = []; scene.traverse(o => { if (o.material) all.push(o); }); let k = 0;
    for (const o of all){ if (++k % 400 === 0) yield; for (const m of [].concat(o.material)){ if (seen.has(m)) continue; seen.add(m); const p = renderer.properties.get(m); if (!p.currentProgram || p.__version !== m.version) todo.push([o, m, false]); } }
    swept.n = todo.length; yield; swept.made = yield* linkAll(todo); swept.ms = Math.round(performance.now() - T1);
  }
  function* warmUp(b){
    const root = b.root, sc = b.a.sc, all = [...b.meshes.map(m => m.o), b.a.heapMesh], seen = new Set(), todo = [], T1 = performance.now(), late = ms => performance.now() - T1 > ms;
    if (!linked){ linked = true; all.push(dMesh, footIM, crater, ownBlob, ...Object.values(kinds).map(k => k.im), ...rings.map(q => q.m)); }
    for (const o of all) for (const [m, d] of [[o.material, false], [o.castShadow && o.customDepthMaterial, true]]) if (m && !seen.has(m) && !warmed.has(m)){ seen.add(m); todo.push([o, m, d]); }
    yield* linkAll(todo);
    /* then draw everything once, two things a frame and shrunk to nothing, so the vertices and textures are on the card too */
    seen.forEach(m => warmed.add(m)); at = 'w-up'; sc.fill(0); on(b, upload); root.visible = true;
    at = 'w-draw'; for (let k = 0; k < all.length && !late(12000); k += 2){
      const now = all.slice(k, k + 2), was = now.map(o => o.visible), f = renderer.info.render.frame; now.forEach(o => { o.visible = true; }); renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
      while (renderer.info.render.frame < f + 2 && !late(12000)) yield 'wait';
      now.forEach((o, i) => { o.visible = was[i]; });
    }
    sc.fill(1); on(b, upload); root.visible = false;
  }


  return {slow, swept, get at(){ return job ? jobB.name.slice(0, 5) + ' ' + at : ''; }, load, canStart, start, cutStep, bill, blds, cuts, SPEC, props, atlas, find, isReady, get midCut(){ return !!job; }, parts:{dust:dMesh, dustGeo:dGeo, kinds}, finish, jump:doJump, laugh:doLaugh, reset:hardReset, G, whole, sitNow, force, stateNow, get sim(){ return aimed().sim; }, hit(n, p, power, kd, dir){ if (n && n.x !== undefined && !n.sim){ dir = kd; kd = power; power = p; p = n; n = 'A3'; } hit(typeof n === 'string' ? find(n) : n, p, power, kd, dir); }, get clk(){ return clk; },
    get info(){ return {loose:looseAll, ready:blds.filter(b => b.ready).length, open:blds.filter(b => !b.original).map(b => b.name + ':' + b.sim.stage + (b.still ? 'S' : '')), trees:trees.list.length, cars:carsHit.size, flee:fleeing.size, bits:Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.st.reduce((a, s) => a + (s ? 1 : 0), 0)]))}; }};
  }
})();
