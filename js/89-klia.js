/* XMUM 校园漫游 · 坐 ERL 去的第一个地方：KLIA 吉隆坡国际机场 1 号航站楼（场景在 z ≈ −2600，坐车时才生成，回程时释放）
 *
 * 真实路线：Salak Tinggi 坐 KLIA Transit 一站，约 7 分钟到 KLIA T1。这里还原最有辨识度的部分：
 *   - 出发大厅一排排伊斯兰风格的双曲面伞形屋顶（黑川纪章设计）：每个单元一根锥形柱子撑着，单元交界是天窗；
 *   - 中间的航班信息屏（按现在的时间滚动，航班号是虚构的 XM 航空）、A–F 六排值机岛、问讯台；
 *   - 卫星楼中间的室内雨林，简化成大厅东北角的一个玻璃雨林；北边落地玻璃外是停机坪和飞机；
 *   - 一家 24 小时的「すき家 SUKIYA」（真实的在 klia2 二楼，这里搬进 T1 大厅西侧），按 F 买牛丼；
 *   - 南边下去是 ERL 站台（闸机、站台、隧道），坐车回 Salak Tinggi。
 * 小玩法「送机赶时间」：问讯台按 F 接一单跑腿（护照、すき家牛丼、充电宝……），在限时内穿过拖着行李车的旅客，送到指定的值机柜台或雨林。
 *   撞到旅客扣时间。剩的时间越多奖牌越好：钱 + 改装零件（XParts.reward('klia', …)，掉落表在 js/42-tuning.js 的 TN_DROPS.klia）。
 * 光、地面和人和到达大厅是一套（js/89-hall.js 的工具）：灯光和天窗的亮度烘进顶点色，招牌和屏幕自己发光，花岗岩地面有反射（流畅档没有），
 *   太阳从东北面的玻璃照进来，窗框和柱子的影子落在地上；旅客是穿好衣服的奶娃压成的 InstancedMesh：排队的、推行李车的、坐着等的。
 * 性能：静态的东西合并成几个 mesh（大厅、屋顶、玻璃、地板、飞机）。
 * 镜头：大厅很高，这里允许把镜头放平看屋顶（window.XINDOOR_PITCH，js/90-main.js）。 */
'use strict';
(() => {
  if (!window.XTrain) return;
  const g = (f, d) => { try { return f(); } catch(e){ return d; } };
  const KX = 0, KZ = -2600, W = (x, z) => [KX + x, KZ + z];
  const COUNT = ['A', 'B', 'C', 'D', 'E', 'F'], ISL = [-38, -24, -7, 7, 24, 38];
  const COLS = []; for (const cx of [-46.5, -15.5, 15.5, 46.5]) for (const cz of [-31.5, -.5]) COLS.push([cx, cz]);
  const HC = 12, RU = 15.5;
  const roofY = (x, z) => { const u = ((x + 62) % 31 + 31) % 31 - 15.5, v = ((z + 47) % 31 + 31) % 31 - 15.5; return HC + 5 * Math.pow((u * u + v * v) / (RU * RU), .8); };
  const RINGS = {info:[0, 6.5], suki:[-49.4, -6], forest:[47.6, -37], erl:[-8, 19.6]};
  const SPOT = {forest:{x:47.6, z:-37, name:'雨林观景台'}, suki:{x:-49.4, z:-6, name:'すき家'}};
  COUNT.forEach((c, i) => { SPOT['c' + c] = {x:ISL[i], z:-19.6, name:c + ' 柜台'}; });

  /* ---------- the station spec the cutscene uses (world coordinates) ---------- */
  function stationSpec(K, gate){
    const P = (x, y, z) => [KX + x, y, KZ + z];
    const west = K.kPath([W(320, 39.7), W(-320, 39.7)], .35), east = K.kPath([W(-320, 39.7), W(320, 39.7)], .35), PL = 1.4;
    return {
      id:'klia', name:'KLIA T1', zh:'吉隆坡国际机场 1 号航站楼', out:[...P(0, 0, 16.4), Math.PI], ring:W(...RINGS.erl),
      waitH:0, light:{d:[.55, .44, -.71], hi:1, si:.75, hs:'#fff4e6', hg:'#d2c8ba', sc:'#ffe9cc', glow:1, bg:'#cfe4ef', top:'#5d9ade'},   /* in the platform room: no sun */
      go:[P(1.15, 0, 18.4), P(1.15, 0, 22.8), P(1.15, 0, 26), P(2.4, .1, 26.9)], plat:[P(4, .8, 28.6), P(4.4, PL, 30.4), P(6, PL, 34), P(6, PL, 36.4)],
      off:[P(6, PL, 36.4), P(4.6, PL, 33.2)], exit:[P(0, 0, 24.6), P(0, 0, 16.4)],
      dep:{path:east, at:KX + 6}, arr:{path:west, at:KX + 6},
      cams:{gate:[P(5.6, PL + 1.5, 30.6), P(.6, 1.5, 20), P(6.4, PL + 1.5, 30.4), P(2, 1.2, 25)], plat:[P(-5, PL + 1.4, 36.2), P(4.6, PL + .9, 31), P(-4, PL + 1.5, 36.4), P(6, PL + 1.2, 35.6)],
        arrive:[P(12.4, PL + 1.2, 35.4), P(-4, PL + 1.5, 39.4), P(12.8, PL + 1.5, 35), P(3, PL + 1.4, 38.8)], door:[P(1, PL + 1.6, 34.5), P(6.2, PL + 1.35, 38.1), P(1.8, PL + 1.6, 34.9), P(6.2, PL + 1.35, 38.5)],
        off:[P(13, PL + 1.5, 33.4), P(5.6, PL + 1.3, 38), P(12, PL + 1.6, 32.6), P(4.8, PL + 1.3, 36)], exit:[P(1.6, 1.7, 29.4), P(-.2, 2.5, 14), P(.8, 1.9, 22.6), P(0, 3.6, 4)]},
      gateFx:gate
    };
  }

  /* ---------- the scene (built in the black while the train "arrives") ---------- */
  const KL = {g:null, cols:[], fids:null, fidsT:0, walkers:[], im:null, err:null, sukiT:0, near:'', marks:{}, lbls:{}};
  function addCol(c){ colliders.push(c); KL.cols.push(c); return c; }
  const box = (x0, z0, x1, z1) => addCol({t:0, cx:KX + (x0 + x1) / 2, cz:KZ + (z0 + z1) / 2, hx:Math.abs(x1 - x0) / 2, hz:Math.abs(z1 - z0) / 2, c:1, s:0});
  function paintAtlas(K, A){
    const R = A.R, c = A.c, rg = {}, H = XHall, rr = mkRng(97), txt = (t, x, y, f, col, al, max) => { c.font = f + ' ' + K.FONT; c.fillStyle = col; c.textAlign = al || 'left'; c.textBaseline = 'middle'; c.fillText(t, x, y, max); }, fill = (r, col) => { c.fillStyle = col; c.fillRect(r.x, r.y, r.w, r.h); };
    /* the airport's own signs: blue, Malay in yellow */
    rg.dep = R(40, 0, 860, 140); H.sign(c, rg.dep, 'Balai Berlepas', 'Departure Hall', '出发大厅', ['plane', 'bag']);
    rg.info = R(910, 0, 420, 100); H.sign(c, rg.info, 'Pertanyaan', 'Information', '问讯', []); { const r = rg.info; c.save(); c.beginPath(); c.arc(r.x + r.w - 46, r.y + 50, 32, 0, 7); c.fillStyle = '#ffcf24'; c.fill(); txt('i', r.x + r.w - 46, r.y + 53, '900 50px', '#14308a', 'center'); c.restore(); }
    rg.forest = R(910, 108, 420, 86); { const r = rg.forest; fill(r, '#1c5a34'); txt('Hutan Hujan', r.x + 20, r.y + 30, '800 34px', '#ffcf24'); txt('Rainforest  雨林一角', r.x + 20, r.y + 64, 'italic 600 24px', '#ffffff'); }
    rg.erl = R(0, 150, 900, 96); { const r = rg.erl; fill(r, K.PURP); c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(r.x, r.y, r.w, 46); H.pic(c, 'arrow', r.x + 18, r.y + 16, 64, '#ffcf24', Math.PI / 2); txt('ERL  KLIA Transit', r.x + 104, r.y + 34, '900 40px', '#ffffff'); txt('往 Salak Tinggi · Putrajaya · KL Sentral', r.x + 104, r.y + 73, '600 25px', '#e6d6f5'); txt('小火车', r.x + r.w - 24, r.y + 50, '900 46px', '#ffcf24', 'right'); }
    rg.klt = R(1340, 0, 300, 100); K.kBoard(A, rg.klt, K.PURP, [{t:'KLIA T1', s:50, c:'#ffffff', y:.42, w:900}, {t:'吉隆坡国际机场', s:19, c:'#e6d6f5', y:.8}]);
    rg.gate = R(1340, 108, 380, 86); { const r = rg.gate; fill(r, '#17191d'); txt('Imbas di sini', r.x + 20, r.y + 28, '800 30px', '#7dffb0'); txt('Tap here  刷卡进站', r.x + 20, r.y + 62, '600 24px', '#ffffff'); H.pic(c, 'arrow', r.x + r.w - 80, r.y + 12, 62, '#7dffb0', -Math.PI / 2); }
    COUNT.forEach((k, i) => { const r = rg[k] = R(i * 210, 256, 200, 150); fill(r, '#14308a'); c.fillStyle = '#ffcf24'; c.fillRect(r.x, r.y, 104, r.h); txt(k, r.x + 52, r.y + 80, '900 118px', '#16181c', 'center'); txt('Daftar', r.x + 112, r.y + 40, '800 25px', '#ffcf24', 'left', 84); txt('Check-in', r.x + 112, r.y + 76, 'italic 600 20px', '#ffffff', 'left', 84); txt('值机', r.x + 112, r.y + 112, '700 26px', '#ffffff', 'left', 84); });
    /* what the desks' screens say */
    [['XM 101', '厦门 Xiamen', '#1f6fc2'], ['XM 286', '新加坡 Singapore', '#1f6fc2'], ['XM 512', '东京 Tokyo', '#c2362c'], ['XM 158', '上海 Shanghai', '#1f6fc2'], ['', '仅托运行李 Bag Drop', '#d58a12'], ['', 'KAUNTER TUTUP 暂停', '#5b6470']].forEach((s, i) => { const r = rg['s' + i] = R(1270 + (i % 3) * 206, 256 + (i / 3 | 0) * 78, 200, 72); fill(r, '#0d1a33'); c.fillStyle = s[2]; c.fillRect(r.x, r.y, r.w, 24); txt(s[0] ? 'XM Air  经济舱' : 'XM Air', r.x + 8, r.y + 13, '700 15px', '#ffffff'); if (s[0]) txt(s[0], r.x + 8, r.y + 44, '900 25px', '#ffcf24'); txt(s[1], r.x + (s[0] ? 100 : 8), r.y + 46, '700 17px', '#ffffff', 'left', s[0] ? 94 : 184); });
    /* すき家: the long fascia, and three boards of bowls */
    rg.suki = R(0, 416, 900, 110); { const r = rg.suki; fill(r, '#d9141c'); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(r.x + 80, r.y + 55, 42, 0, 7); c.fill(); c.fillStyle = '#d9141c'; c.beginPath(); c.arc(r.x + 80, r.y + 50, 28, 0, Math.PI); c.fill(); c.fillRect(r.x + 62, r.y + 76, 36, 8); txt('すき家', r.x + 145, r.y + 58, '900 80px', '#ffffff'); txt('SUKIYA', r.x + 420, r.y + 40, '900 40px', '#ffe7c2'); txt('牛丼 · Gyudon', r.x + 420, r.y + 82, '700 27px', '#ffe7c2'); txt('24H', r.x + r.w - 30, r.y + 58, '900 74px', '#ffd23a', 'right'); }
    [['牛丼（并）', '12.90', '#7a3e1e'], ['芝士牛丼', '15.90', '#f0b52e'], ['咖喱牛丼', '14.90', '#a86a1c']].forEach((m, i) => { const r = rg['m' + i] = R(910 + i * 200, 416, 190, 130); fill(r, '#fff4e0'); c.fillStyle = '#d9141c'; c.fillRect(r.x, r.y, r.w, 26); txt(m[0], r.x + r.w / 2, r.y + 14, '800 18px', '#ffffff', 'center'); const X = r.x + 95, Y = r.y + 66; c.fillStyle = '#2a2320'; c.beginPath(); c.ellipse(X, Y, 62, 20, 0, 0, 7); c.fill(); c.beginPath(); c.arc(X, Y, 56, .1, Math.PI - .1); c.fill(); c.fillStyle = '#fbf3df'; c.beginPath(); c.ellipse(X, Y - 2, 54, 16, 0, 0, 7); c.fill(); for (let k = 0; k < 26; k++){ c.fillStyle = k % 3 ? m[2] : '#c98a52'; c.beginPath(); c.ellipse(X + (rr() - .5) * 78, Y - 5 + (rr() - .5) * 18, 10, 5, rr() * 3, 0, 7); c.fill(); } fill({x:r.x + 104, y:r.y + 100, w:80, h:26}, '#d9141c'); txt('RM ' + m[1], r.x + 144, r.y + 114, '900 17px', '#ffffff', 'center'); });
    /* posters: the skyline, the forest */
    H.welcome(c, rg.wel = R(0, 556, 760, 330));
    rg.jungle = R(770, 556, 760, 330); { const r = rg.jungle, G = c.createLinearGradient(0, r.y, 0, r.y + r.h); G.addColorStop(0, '#e9f6c4'); G.addColorStop(.5, '#6fb36a'); G.addColorStop(1, '#123d2a'); c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); fill(r, G); for (let q = 0; q < 3; q++) for (let i = 0; i < 26; i++){ const x = r.x + rr() * r.w, h = 90 + rr() * 190 - q * 40; c.fillStyle = ['rgba(60,120,80,.55)', 'rgba(28,86,54,.8)', '#0e3323'][q]; c.fillRect(x, r.y + r.h - h, 7 + q * 3, h); for (let k = 0; k < 6; k++){ c.beginPath(); c.arc(x + (rr() - .5) * 90, r.y + r.h - h + (rr() - .5) * 46, 20 + rr() * 22, 0, 7); c.fill(); } }
      c.fillStyle = 'rgba(8,38,24,.55)'; c.fillRect(r.x, r.y + 212, r.w, 96); txt('Hutan hujan 1.3 亿年', r.x + 30, r.y + 246, '900 46px', '#ffffff'); txt('大厅东北角就有一片 · Rainforest inside the terminal', r.x + 32, r.y + 286, '600 23px', '#dff5cf'); c.restore(); }
    const shop = H.shopOn(c, R, rg, rr); H.SHOPS.forEach((s, i) => shop(s[0], i * 390, 896, ...s.slice(1)));
    A.done(); A.glow.dispose(); return rg;
  }
  /* the departure board: real clock, made-up XM Air flights to real cities */
  const FLIGHTS = [['XM 101', '厦门 Xiamen'], ['XM 803', '北京 Beijing'], ['XM 286', '新加坡 Singapore'], ['XM 512', '东京 Tokyo'], ['XM 2', '伦敦 London'], ['XM 640', '悉尼 Sydney'],
    ['XM 377', '曼谷 Bangkok'], ['XM 158', '上海 Shanghai'], ['XM 721', '首尔 Seoul'], ['XM 94', '迪拜 Dubai'], ['XM 465', '雅加达 Jakarta'], ['XM 330', '广州 Guangzhou']];
  function paintFids(cv){
    const c = cv.getContext('2d'), now = new Date(), base = now.getHours() * 60 + now.getMinutes(), W_ = cv.width, H_ = cv.height;
    c.fillStyle = '#0b1220'; c.fillRect(0, 0, W_, H_); c.fillStyle = '#14308a'; c.fillRect(0, 0, W_, 56);
    c.fillStyle = '#ffd23a'; c.font = `800 30px ${XTrain.kit.FONT}`; c.textBaseline = 'middle'; c.fillText('Berlepas', 18, 29); c.fillStyle = '#ffffff'; c.font = `italic 600 26px ${XTrain.kit.FONT}`; c.fillText('Departures  出发', 160, 29); c.font = `800 30px ${XTrain.kit.FONT}`;
    c.fillStyle = '#ffffff'; c.textAlign = 'right'; c.fillText(String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'), W_ - 18, 29); c.textAlign = 'left';
    c.font = `600 17px ${XTrain.kit.FONT}`; c.fillStyle = '#8fa3bf'; [['航班', 18], ['目的地', 140], ['时间', 520], ['柜台', 640], ['状态', 760]].forEach(([t, x]) => c.fillText(t, x, 74));
    const st = ['准时 On time', '值机 Check-in', '登机 Boarding', '延误 Delayed', '准时 On time', '值机 Check-in'];
    const off = Math.floor(base / 7);
    for (let i = 0; i < 9; i++){
      const f = FLIGHTS[(off + i) % FLIGHTS.length], t = base + 12 + i * 17 - (base % 7), hh = Math.floor(t / 60) % 24, mm = t % 60, y = 104 + i * 44;
      c.fillStyle = i % 2 ? '#0f1a2c' : '#0b1220'; c.fillRect(0, y - 20, W_, 44);
      c.font = `700 22px ${XTrain.kit.FONT}`; c.fillStyle = '#ffe9a8'; c.fillText(f[0], 18, y); c.fillStyle = '#ffffff'; c.fillText(f[1], 140, y);
      c.fillStyle = '#ffe9a8'; c.fillText(String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), 520, y); c.fillText(COUNT[(off + i * 5) % 6], 650, y);
      const s = st[(off + i) % st.length]; c.fillStyle = /延误/.test(s) ? '#ff6b5a' : /登机/.test(s) ? '#5ef08a' : /值机/.test(s) ? '#7fd0ff' : '#ffffff'; c.fillText(s, 760, y);
    }
  }
  function planeGeo(){
    const L = [], T = (geo, col) => L.push(geoTint(geo, col));
    T(new THREE.CylinderGeometry(2.9, 2.9, 44, 14).rotateX(Math.PI / 2), '#f4f4f2');
    T(new THREE.SphereGeometry(2.9, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 1.9).translate(0, 0, 22), '#f4f4f2');
    T(new THREE.ConeGeometry(2.9, 13, 14).rotateX(-Math.PI / 2).translate(0, .6, -28.5), '#f4f4f2');
    for (const s of [1, -1]){
      T(new THREE.BoxGeometry(.06, .5, 36).translate(s * 2.87, .9, 2), '#2a3340');
      T(new THREE.BoxGeometry(18, .45, 6.5).translate(s * 9, 0, 0).rotateY(s * -.5).translate(0, -1.4, 1), '#c8ccd0');
      T(new THREE.CylinderGeometry(1.35, 1.2, 4.6, 12).rotateX(Math.PI / 2).translate(s * 8.5, -2.6, 5.5), '#9aa0a6');
      T(new THREE.BoxGeometry(8, .3, 3.2).translate(s * 4, 0, 0).rotateY(s * -.55).translate(0, 1, -30), '#c8ccd0');
    }
    T(new THREE.BoxGeometry(.45, 8.5, 6).rotateX(-.45).translate(0, 6.2, -29), '#5b2a86');
    T(new THREE.BoxGeometry(5.6, .12, 2.4).translate(0, 2.2, 23.5).rotateX(.5), '#1d2733');
    T(new THREE.BoxGeometry(5, 2.2, 3).translate(0, -3.2, 2), '#d9dcdf');
    const geo = geoMerge(L); return geo;
  }

  /* the light: rings of downlights in every umbrella, skylights where they meet, tubes in the concourse and over the platform, and daylight from the glass in the north */
  const LAMPS = [], SPOTS = []; for (const [cx, cz] of COLS) for (const [r, n] of [[7, 6], [12, 10]]) for (let k = 0; k < n; k++){ const a = k / n * 6.283 + r, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; SPOTS.push([x, roofY(x, z) - .07, z]); LAMPS.push([x, roofY(x, z), z, .85, 3, 22]); }
  for (const x of [-31, 0, 31]) for (let z = -43; z <= 12; z += 7) LAMPS.push([x, 16, z, .8, 1.2, 40]);
  for (const x of [-10, -3.5, 3.5, 10]) for (const z of [18, 22, 26.5]) LAMPS.push([x, 4.95, z, .42, 2, 9]); for (let x = -44; x <= 44; x += 8) LAMPS.push([x, 6.3, 34, .75, 2, 12]);
  const light = () => XHall.lightOf({lamps:LAMPS, base:[.5, .5, .515], cut:560, more(x, y, z, nx, ny, nz, o){
    if (z < 15.4){ const w = Math.exp(-(z + 47) / 17) * (.5 * Math.max(0, -nz) + .3 * Math.max(0, ny) + .14), e = Math.exp(-(63 - Math.abs(x)) / 12) * .13, s = Math.exp(-Math.abs(15 - z) / 4) * (y < 6 ? .2 : .06) * (Math.abs(x) > 14 ? 1 : .3); o[0] += w * .9 + e + s; o[1] += w * .98 + e + s * .84; o[2] += w * 1.12 + e + s * .55; }
    if (Math.abs(ny) < .5){ const a = .7 + .3 * smooth01(0, 1.5, y); o[0] *= a; o[1] *= a; o[2] *= a; } if (ny < -.5) for (let i = 0; i < 3; i++) o[i] = o[i] * 1.7 + .1; }});
  const BENCH = [[-40, 10.6], [40, 10.6], [-40, 13.2], [40, 13.2]], DESKZ = [-38.5, -35.5, -32.5, -29.5, -26.5, -23.5], SHOPX = [['kopi', -21], ['buku', -33.5], ['duit', 21], ['sim', 33.5], ['buah', 46]];
  /* who queues where: [island, side, desk, how many] */
  const QUEUE = [[1, 1, 4, 4], [3, 1, 4, 3], [2, -1, 3, 3], [4, -1, 5, 3], [0, 1, 5, 2], [5, -1, 2, 2], [2, 1, 1, 2], [3, -1, 2, 2]];
  function build(K){
    const LF = light(), low = XQ.tier === 0, few = low || TOUCH, H = XHall;
    const gr = KL.g = new THREE.Group(); scene.add(gr);
    const A = K.kAtlas(2048, 1120), rg = paintAtlas(K, A);
    const b = K.KB(), li = K.KB(), gl = K.KB(), STONE = '#e9e3d7', DARK = '#2b2f36', STEEL = '#aeb4ba', WOOD = '#9a6a40', X = x => KX + x, Z = z => KZ + z;   /* b: what light falls on (cooked below); li: what shines by itself */
    const box3 = (x0, y0, z0, x1, y1, z1, c, s) => K.kBox(b, X(x0), y0, Z(z0), X(x1), y1, Z(z1), c, s), lit3 = (x0, y0, z0, x1, y1, z1, c, s) => K.kBox(li, X(x0), y0, Z(z0), X(x1), y1, Z(z1), c, s);
    const add = (m, cast, recv) => { m.castShadow = !!cast; m.receiveShadow = !!recv; gr.add(m); return m; }, green = [], rr = mkRng(12);
    /* floor: the hall and the concourse polished, with the light pools baked in; the apron outside */
    { const po = {polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-16};
      const near = (x, z, x0, z0, x1, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
      const f = H.polished(gr, {x0:-63, x1:63, z0:-47, z1:30, gx:KX, gz:KZ, y:.03, wy:.03, offset:true, light:LF, res:2.6, dark:.8, col:'#b9b0a2', shade(x, z){ let k = 1; for (const [cx, cz] of COLS) k *= 1 - .5 * Math.exp(-Math.max(0, Math.hypot(x - cx, z - cz) - .8) / .7);
        for (const ix of ISL) k *= 1 - .45 * Math.exp(-near(x, z, ix - 2.1, -40, ix + 2.1, -22) / .7); k *= 1 - .4 * Math.exp(-near(x, z, -3.2, 2.2, 3.2, 3.8) / .5); for (const [bx, bz] of BENCH) k *= 1 - .3 * Math.exp(-near(x, z, bx - 7, bz - .5, bx + 7, bz + .5) / .4); if (z < 15) k *= 1 - .35 * Math.exp(-(15 - z) / .8) * (Math.abs(x) > 5 ? 1 : 0);
        /* darker bands lead from the desks to the way down */
        if (z < 15 && (Math.abs(Math.abs(x) - 5.6) < .3 || Math.abs(z + 16) < .3)) k *= .55; return k; }}); KL.floor = f;
      const ap = new THREE.Mesh(new THREE.PlaneGeometry(420, 300), M('#8b8f92', Object.assign({roughness:.95}, po))); ap.rotation.x = -Math.PI / 2; ap.position.set(X(0), .015, Z(-198)); gr.add(ap); }
    /* apron markings, two parked planes nosed in to the glass with their boarding bridges and carts, one far off, a green line of palms behind */
    { const o = K.KB(); for (const x of [-32, 30]) K.kFlat(o, X(x - .2), Z(-150), X(x + .2), Z(-48), .06, '#f2c230'); K.kFlat(o, X(-200), Z(-162), X(200), Z(-161.6), .06, '#f2c230'); K.kFlat(o, X(-420), Z(-700), X(420), Z(-230), .05, '#6f9a4a'); K.kFlat(o, X(-420), Z(-270), X(420), Z(-250), .07, '#6a6e72');
      for (const x of [-32, 30]){ K.kBox(o, X(x - 5.5), 4.2, Z(-66), X(x - 2.4), 7.2, Z(-47.4), '#dfe2e5', ''); K.kBox(o, X(x - 5.52), 5.3, Z(-65), X(x - 2.38), 6.5, Z(-48), '#5d7f95', ''); K.kBox(o, X(x - 4.6), 0, Z(-63), X(x - 3.6), 4.2, Z(-62), '#9ba1a8');
        for (let k = 0; k < 4; k++){ K.kBox(o, X(x + 9 + k * 3.4), .4, Z(-61), X(x + 11.8 + k * 3.4), 1.9, Z(-59), k ? ['#2d5da8', '#d9dcdf', '#e8b71c'][k - 1] : '#c0392b', ''); K.kBox(o, X(x + 9.4 + k * 3.4), .05, Z(-60.8), X(x + 11.4 + k * 3.4), .4, Z(-59.2), '#22252a'); } }
      add(new THREE.Mesh(K.kGeo(o), M('#ffffff', {vertexColors:true, roughness:.85})), false, true);
      const pg = planeGeo(), pm = M('#ffffff', {vertexColors:true, roughness:.4});
      for (const [x, z, h] of [[-32, -95, 0], [30, -95, 0], [95, -190, Math.PI / 2]]){ const m = add(new THREE.Mesh(pg, pm), true, true); m.position.set(X(x), 4.6, Z(z)); m.rotation.y = h; }
      if (typeof oilPalmGeo !== 'undefined'){ oilPalmGeo.userData.keep = true; const n = few ? 24 : 60, im = new THREE.InstancedMesh(oilPalmGeo, new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.85}), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(); for (let i = 0; i < n; i++){ const s = 1.2 + rr() * .7; m.compose(new THREE.Vector3(X(-300 + i / n * 600), 0, Z(-275 - rr() * 30)), q.setFromAxisAngle(UP, rr() * 6.28), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, m); } im.frustumCulled = false; add(im); } }
    /* ---- the hall: glass on three sides ---- */
    const FR = '#565c64';
    for (let x = -63; x <= 63; x += 3.15) box3(x - .1, 0, -47.25, x + .1, 16, -46.85, FR);
    for (let z = -47; z <= 15; z += 3.1) for (const x of [-63, 63]) box3(x - .2, 0, z - .1, x + .2, 16, z + .1, FR);
    for (const y of [0, 4.2, 8.4, 12.6]){ box3(-63, y, -47.12, 63, y + .14, -46.92, FR, ''); for (const x of [-63, 63]) box3(x - .1, y, -47, x + .1, y + .14, 15, FR, ''); }
    K.kBox(gl, X(-63), 0, Z(-47.02), X(63), 16, Z(-46.98), '#ffffff', ''); K.kBox(gl, X(-63.02), 0, Z(-47), X(-62.98), 16, Z(15), '#ffffff', ''); K.kBox(gl, X(62.98), 0, Z(-47), X(63.02), 16, Z(15), '#ffffff', '');
    /* ---- the south wall: stone with seams, the way down to the ERL in the middle, five lit shops, two big posters ---- */
    { const holes = SHOPX.map(s => s[1]).sort((p, q) => p - q), T = 5.3; let x0 = -63; for (const h of [...holes.filter(h => h < 0), 'mid', ...holes.filter(h => h > 0)]){ const a = h === 'mid' ? -5 : h - 5.6, e = h === 'mid' ? 5 : h + 5.6; box3(x0, 0, 15, a, T, 15.6, STONE, 'ny py'); x0 = e; } box3(x0, 0, 15, 63, T, 15.6, STONE, 'ny py'); box3(-63, T, 15, 63, 16.6, 15.6, STONE, ''); box3(-5, 5, 15, 5, T, 15.6, STONE, '');
      for (let x = -61; x <= 61; x += 3.05) box3(x - .025, T + .1, 14.96, x + .025, 16.6, 15, '#a89d8b'); for (const y of [8.1, 10.9, 13.7]) box3(-63, y, 14.97, 63, y + .04, 15, '#a89d8b', ''); box3(-63, T - .06, 14.8, 63, T + .1, 15, '#5b5f66', ''); lit3(-63, T + .1, 14.84, 63, T + .16, 14.96, '#ffe6b8', '');
      for (const [k, cx] of SHOPX){ const a = cx - 5.6, e = cx + 5.6; K.kRoom(li, X(a), .04, Z(15.05), X(e), 4.2, Z(19.4), '#e6bf86', '#a9825a', '#fff0cf', 'nz pz'); K.kSign(li, 'z', Z(19.35), X(a), X(e), .04, 4.2, -1, rg[k + 'B'], '#ffffff'); K.kSign(li, 'z', Z(14.9), X(a), X(e), 3.95, 5.2, -1, rg[k + 'S'], '#ffffff'); box3(a, 3.95, 14.92, e, T, 15.6, '#8d8272', ''); lit3(a + .3, 4.1, 15.8, e - .3, 4.16, 16.1, '#fffaf0', '');
        if (k === 'buku') for (const q of [1.6, 6.2]){ box3(a + q, 0, 15.5, a + q + 3, 1.05, 16.5, WOOD, ''); for (let i = 0; i < 7; i++) lit3(a + q + .1 + i * .41, 1.05, 15.6, a + q + .44 + i * .41, 1.12 + rr() * .2, 16.3, ['#e0563f', '#3f78c0', '#f0c04a', '#4fa36a', '#e8e4da'][(rr() * 5) | 0], ''); }
        else { box3(a + .6, 0, 15.3, e - 1.8, 1.1, 16.1, k === 'kopi' ? WOOD : k === 'buah' ? '#6f8f4a' : '#ded9cf', ''); lit3(a + .5, 1.1, 15.22, e - 1.7, 1.17, 16.18, '#fff4dc', ''); if (k === 'buah') for (let i = 0; i < 26; i++) lit3(a + .8 + i * .32, 1.17, 15.35 + (i % 3) * .22, a + 1.02 + i * .32, 1.36 + rr() * .1, 15.55 + (i % 3) * .22, ['#e8452c', '#f5b52a', '#77b53a', '#f07f2a'][(rr() * 4) | 0], ''); } }
      for (const [x, w, y0, y1, r] of [[-50, 19, 6.6, 14.6, 'wel'], [50, 19, 6.6, 14.6, 'jungle']]){ box3(x - w / 2 - .3, y0 - .3, 14.7, x + w / 2 + .3, y1 + .3, 15, DARK, ''); K.kSign(li, 'z', Z(14.68), X(x - w / 2), X(x + w / 2), y0, y1, -1, rg[r], '#ffffff'); }
      box3(-9.4, 9.1, 14.6, 9.4, 12.3, 15, DARK, ''); K.kSign(li, 'z', Z(14.58), X(-9.2), X(9.2), 9.25, 12.15, -1, rg.dep, '#ffffff');
      box3(-8.6, 5.7, 14.55, 8.6, 7.65, 15, DARK, ''); K.kSign(li, 'z', Z(14.53), X(-8.45), X(8.45), 5.8, 7.55, -1, rg.erl, '#ffffff');
      for (const s of [-1, 1]) box3(s * 5 - .25, 0, 14.75, s * 5 + .25, 5.2, 15.7, DARK, ''); box3(-5.25, 4.85, 14.75, 5.25, 5.3, 15.7, DARK, ''); }
    /* the fascia from the top of the glass up to the roof edge, all the way round */
    const edge = (pts, dir) => { for (let i = 0; i < pts.length - 1; i++){ const [ax, az] = pts[i], [bx, bz] = pts[i + 1], ya = roofY(ax + (dir[0] * .01), az + dir[1] * .01), yb = roofY(bx + dir[0] * .01, bz + dir[1] * .01);
      const A1 = [X(ax), 16, Z(az)], B1 = [X(bx), 16, Z(bz)], C1 = [X(bx), yb, Z(bz)], D1 = [X(ax), ya, Z(az)]; K.kQuad(b, A1, B1, C1, D1, STONE); K.kQuad(b, B1, A1, D1, C1, STONE); } };
    const line = (x0, z0, x1, z1) => { const n = 24, o = []; for (let i = 0; i <= n; i++) o.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]); return o; };
    edge(line(-62, -47, 62, -47), [0, 1]); edge(line(62, 15, -62, 15), [0, -1]); edge(line(-62, 15, -62, -47), [1, 0]); edge(line(62, -47, 62, 15), [-1, 0]);
    box(-64, -48, 64, -46.5); box(-64, -48, -62.6, 16); box(62.6, -48, 64, 16); box(-64, 15, -5, 16); box(5, 15, 64, 16);
    /* ---- the umbrella roof: hyperbolic-paraboloid-like shells lined with timber strips, each on one tapered column, skylights where they meet ---- */
    { const N = few ? 12 : 18, p = [], n = [], u = [], c = [], ix = [], e = .05, warm = new THREE.Color();
      for (const [cx, cz] of COLS){ const o = p.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++){ const du = -RU + 2 * RU * i / N, dv = -RU + 2 * RU * j / N, hy = (a, d) => HC + 5 * Math.pow((a * a + d * d) / (RU * RU), .8), y = hy(du, dv), gx = (hy(du + e, dv) - hy(du - e, dv)) / (2 * e), gz = (hy(du, dv + e) - hy(du, dv - e)) / (2 * e), l = Math.hypot(gx, 1, gz), r = Math.hypot(du, dv);
          p.push(X(cx + du), y, Z(cz + dv)); n.push(gx / l, -1 / l, gz / l); u.push((cx + du) / 3.1, (cz + dv) / 3.1);
          const ed = Math.exp(-Math.min(RU - Math.abs(du), RU - Math.abs(dv)) / 2.2), k = .5 + .75 * Math.exp(-r / 6) + .4 * ed + .4 * Math.exp(-(cz + dv + 47) / 14) + .1 * Math.max(0, gz / l); c.push(k * 1.06, k * (.98 + .04 * ed), k * (.88 + .12 * ed)); }
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++){ const a = o + i * (N + 1) + j, d = a + N + 1; ix.push(a, d, d + 1, a, d + 1, a + 1); } }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); q.setIndex(ix);
      const t = H.tex(128, 128, (x, w) => { const r = mkRng(3); x.fillStyle = '#d9b78c'; x.fillRect(0, 0, w, w); for (let i = 0; i < 8; i++){ x.fillStyle = ['#dcbb90', '#d2ad80', '#e2c49c', '#cfa97a'][(r() * 4) | 0]; x.fillRect(i * 16, 0, 16, w); x.fillStyle = 'rgba(70,42,20,.75)'; x.fillRect(i * 16, 0, 2.6, w); for (let k = 0; k < 5; k++){ x.fillStyle = 'rgba(120,80,44,.16)'; x.fillRect(i * 16 + 3 + r() * 12, 0, 1, w); } } }, [1, 1]);
      add(new THREE.Mesh(q, new THREE.MeshStandardMaterial({map:t, vertexColors:true, roughness:.75, side:THREE.DoubleSide})), true);
      const sk = K.KB(); for (const xl of [-31, 0, 31]) for (let z = -47; z < 15; z += 2){ const y0 = roofY(xl + .01, z) - .14, y1 = roofY(xl + .01, z + 2) - .14; K.kQuad(sk, [X(xl - .8), y0, Z(z)], [X(xl + .8), y0, Z(z)], [X(xl + .8), y1, Z(z + 2)], [X(xl - .8), y1, Z(z + 2)], '#ffffff'); }
      for (let x = -62; x < 62; x += 2){ const y0 = roofY(x, -16 + .01) - .14, y1 = roofY(x + 2, -16 + .01) - .14; K.kQuad(sk, [X(x + 2), y1, Z(-16.8)], [X(x), y0, Z(-16.8)], [X(x), y0, Z(-15.2)], [X(x + 2), y1, Z(-15.2)], '#ffffff'); }
      add(new THREE.Mesh(K.kGeo(sk), new THREE.MeshBasicMaterial({color:'#f4f8ff', side:THREE.DoubleSide})));
      const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(.3, .3, .08, 14), new THREE.MeshBasicMaterial({color:'#fff1cf'}), SPOTS.length), m = new THREE.Matrix4(); SPOTS.forEach((s, i) => { m.makeTranslation(X(s[0]), s[1], Z(s[2])); im.setMatrixAt(i, m); }); im.frustumCulled = false; add(im);
      const cl = []; for (const [cx, cz] of COLS){
        cl.push(geoTint(new THREE.CylinderGeometry(2.4, .8, HC - 1.4, 28, 14, true).translate(X(cx), (HC - 1.4) / 2, Z(cz)), '#f2ede2'));
        cl.push(geoTint(new THREE.CylinderGeometry(5.4, 2.4, 2.4, 28, 3, true).translate(X(cx), HC - .2, Z(cz)), '#f2ede2'));
        cl.push(geoTint(new THREE.CylinderGeometry(.98, .98, .5, 28, 1).translate(X(cx), .25, Z(cz)), '#565a60')); for (const y of [2.7, 2.95]) cl.push(geoTint(new THREE.CylinderGeometry(.8 + y * .151 + .03, .8 + y * .151 + .02, .07, 28, 1, true).translate(X(cx), y, Z(cz)), '#8c9197'));
        const rg2 = add(new THREE.Mesh(new THREE.TorusGeometry(2.52, .07, 8, 36).rotateX(Math.PI / 2), li.ring || (li.ring = new THREE.MeshBasicMaterial({color:'#ffedc4'})))); rg2.position.set(X(cx), HC - 1.4, Z(cz));
        addCol({t:1, cx:X(cx), cz:Z(cz), r:1.1}); }
      add(new THREE.Mesh(H.bakeGeo(geoMerge(cl), (x, y, z, nx, ny, nz, o) => { LF(x, y, z, nx, Math.max(0, ny), nz, o); const k = 1.02 + .3 * smooth01(6, 11, y); o[0] *= k; o[1] *= k * .99; o[2] *= k * .95; return o; }, KX, KZ), new THREE.MeshStandardMaterial({vertexColors:true, roughness:.5, side:THREE.DoubleSide})), true, true); }
    /* ---- check-in islands A–F: staff between a lit back wall and the counters, a canopy with a light line, scales, a letter board ---- */
    ISL.forEach((ix, i) => {
      const z0 = -40, z1 = -22, zc = -31;
      box3(ix - .4, 0, z0, ix + .4, 3.3, z1, '#cfc6b6'); box3(ix - 2.5, 3.3, z0 - .3, ix + 2.5, 3.75, z1 + .5, '#f3efe6', ''); for (const s of [-1, 1]) lit3(ix + s * 2.5 - .04, 3.36, z0 - .2, ix + s * 2.5 + .04, 3.46, z1 + .4, '#fff0cc', ''); lit3(ix - 2.4, 3.36, z1 + .47, ix + 2.4, 3.46, z1 + .54, '#fff0cc', '');
      box3(ix - .5, 0, z1, ix + .5, 3.3, z1 + .12, '#14308a'); for (const s of [-1, 1]) for (const z of [z0, zc, z1 - .1]) box3(ix + s * 2.25 - .06, 1, z - .06, ix + s * 2.25 + .06, 3.3, z + .06, STEEL);
      for (const s of [-1, 1]){
        lit3(ix + s * .42, 3.0, z0 + .2, ix + s * .46, 3.12, z1 - .2, '#ffffff', '');
        DESKZ.forEach((z, k) => { const r = rg['s' + (k === 5 ? 4 : (i * 2 + k + (s > 0 ? 1 : 0)) % 7 === 0 ? 5 : (i + (k >> 1) + (s > 0 ? 2 : 0)) % 4)]; box3(ix + s * .4, 1.72, z - 1.08, ix + s * .46, 2.72, z + 1.08, '#1a1d22', ''); K.kSign(li, 'x', X(ix + s * .47), Z(z - 1), Z(z + 1), 1.8, 2.64, s, r, '#ffffff');
          const a = ix + s * 1.4, e = ix + s * 2.1; box3(a, 0, z - 1.32, e, 1.1, z + .45, WOOD, 'ny'); box3(a - s * .06, 1.1, z - 1.36, e + s * .08, 1.18, z + .5, '#f1ece1', ''); box3(e, .12, z - 1.2, e + s * .02, .95, z + .34, '#b98a58', ''); lit3(e + s * .01, .08, z - 1.3, e + s * .03, .13, z + .43, '#ffdf9e', '');
          box3(ix + s * 1.55, 1.18, z - .75, ix + s * 1.62, 1.62, z - .15, '#1a1d22', ''); box3(ix + s * .7, .2, z + .5, ix + s * 3.1, .42, z + 1.3, '#23262b', ''); box3(ix + s * 2.1, .42, z + .46, ix + s * 3.1, .56, z + .52, STEEL, ''); box3(ix + s * 2.1, .42, z + 1.28, ix + s * 3.1, .56, z + 1.34, STEEL, ''); });
      }
      box3(ix - .04, 5.9, z1 + 1.94, ix + .04, 14, z1 + 2.0, STEEL); box3(ix - 1.85, 4.1, z1 + 1.86, ix + 1.85, 6, z1 + 2.08, '#23262c', '');
      for (const s of [1, -1]) K.kSign(li, 'z', Z(z1 + 1.97 + s * .13), X(ix - 1.77), X(ix + 1.77), 4.18, 5.92, s, rg[COUNT[i]], '#ffffff');
      box(ix - 2.2, z0, ix + 2.2, z1);
    });
    /* belts on posts beside the queues */
    const qs = (few ? QUEUE.slice(0, 4).map(q => [q[0], q[1], q[2], Math.min(2, q[3])]) : QUEUE);
    for (const [i, s, k, n] of QUEUE){ const z = DESKZ[k] - .4, L = 1.6 * n + .8; for (const o of [-1.05, 1.05]){ for (let q = 0; q <= n; q += Math.max(1, n >> 1)){ const x = ISL[i] + s * (3.5 + L * q / n); box3(x - .05, 0, z + o - .05, x + .05, 1.02, z + o + .05, '#c9ced2'); box3(x - .2, .03, z + o - .2, x + .2, .08, z + o + .2, '#7c8187'); } const a = ISL[i] + s * 3.5, e = ISL[i] + s * (3.5 + L); box3(Math.min(a, e), .86, z + o - .015, Math.max(a, e), .95, z + o + .015, '#1f4fa8', ''); } }
    /* ---- the departure board in the middle ---- */
    { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; paintFids(cv); const t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO;
      const fm = new THREE.MeshBasicMaterial({map:t}); KL.fids = {cv, t};
      for (const s of [1, -1]){ const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), fm); m.position.set(X(0), 6.8, Z(-10 + s * .37)); m.rotation.y = s > 0 ? 0 : Math.PI; gr.add(m); }
      box3(-8.4, 2.6, -10.35, 8.4, 11, -9.65, '#24272d', ''); for (const x of [-6.4, 6.4]) box3(x - .35, 0, -10.3, x + .35, 2.6, -9.7, '#8d9298'); box3(-7.4, 0, -10.6, 7.4, .35, -9.4, '#565a60');
      box3(-4.4, 11, -10.2, 4.4, 12.5, -9.8, '#24272d', ''); for (const s of [1, -1]) K.kSign(li, 'z', Z(-10 + s * .21), X(-4.3), X(4.3), 11.1, 12.4, s, rg.dep, '#ffffff');
      box(-8.5, -10.6, 8.5, -9.4); }
    /* ---- the information desk: a rounded counter with someone behind it ---- */
    { const cl = [], ring = (r0, r1, y0, y1, col) => { const s = new THREE.Shape(), h = new THREE.Path(), a = 2.4 - .05; for (const [q, r] of [[s, r1], [h, r0]]){ q.moveTo(-a, -r); q.lineTo(a, -r); q.absarc(a, 0, r, -Math.PI / 2, Math.PI / 2, false); q.lineTo(-a, r); q.absarc(-a, 0, r, Math.PI / 2, Math.PI * 1.5, false); } s.holes.push(h); const e = new THREE.ExtrudeGeometry(s, {depth:y1 - y0, bevelEnabled:false, curveSegments:12}); e.rotateX(-Math.PI / 2); e.translate(X(0), y0, Z(3)); return geoTint(e.index ? e.toNonIndexed() : e, col); };
      cl.push(ring(.62, 1, 0, 1.08, '#1f4fa8'), ring(.56, 1.08, 1.08, 1.17, '#f1ece1'), ring(.9, 1.03, .1, .5, WOOD)); add(new THREE.Mesh(H.bakeGeo(geoMerge(cl), LF, KX, KZ), M('#ffffff', {vertexColors:true, roughness:.45})), true, true);
      add(new THREE.Mesh(ring(.9, 1.02, .98, 1.05, '#ffe6b0'), new THREE.MeshBasicMaterial({vertexColors:true})));
      for (const s of [1, -1]){ box3(-1.75, .2, 3 + s * .96, 1.75, 1.0, 3 + s * 1.06, '#23262c', ''); K.kSign(li, 'z', Z(3 + s * 1.07), X(-1.68), X(1.68), .22, .98, s, rg.info, '#ffffff'); } box(-3.4, 1.9, 3.4, 4.1); }
    /* seats, planters by the columns and along the glass, bins, trolley stands */
    const seats = []; for (const [bx, bz] of BENCH){ const f = bz < 12 ? -1 : 1; for (let k = 0; k < 8; k++){ const x = bx - 7 + k * 1.8; box3(x, .62, bz - .5, x + 1.6, .76, bz + .5, '#2d4f86', ''); box3(x, .76, bz - f * .5 - .06, x + 1.6, 1.6, bz - f * .5 + .06, '#2d4f86', ''); seats.push([x + .8, bz, f]); } box3(bx - 7, .3, bz - .1, bx + 7.2, .62, bz + .1, STEEL, ''); for (const x of [-6, 0, 6]) box3(bx + x, 0, bz - .4, bx + x + .1, .32, bz + .4, STEEL); box(bx - 7, bz - .6, bx + 7.4, bz + .6); }
    for (const [x, z, s] of [[-13.2, 1.9, 1.2], [13.2, 1.9, 1.2], [-44.2, 1.9, 1.1], [44.2, 1.9, 1.1], [-59.5, 11.5, 1.5], [59.5, 11.5, 1.5], [-59.5, -43.5, 1.5], [-27.6, 13.2, 1], [27.6, 13.2, 1], [-10.2, 12.8, 1.3], [10.2, 12.8, 1.3]]){ H.plant(green, x, z, s, {n:few ? 12 : 22, rr}); addCol({t:1, cx:X(x), cz:Z(z), r:.8 * s}); }
    for (const [x, z] of [[-17.9, -.4], [17.9, -.4], [-29.8, 9.9], [29.8, 9.9]]){ box3(x - .4, 0, z - .3, x + .4, 1.2, z + .3, '#5e646b', ''); box3(x - .28, .85, z - .32, x + .28, 1.02, z + .32, '#15171a', ''); }
    for (const x0 of [-58, 54]) for (let i = 0; i < 8; i++){ const x = x0 + i * .5, z = 6.4; box3(x, .2, z - .5, x + .9, .27, z + .5, '#c9ced2', ''); for (const o of [-.48, .44]) box3(x, .27, z + o, x + .05, 1.25, z + o + .05, '#c9ced2', ''); box3(x, 1.2, z - .5, x + .06, 1.28, z + .5, '#c0282d', ''); } box(-58.2, 5.8, -53.2, 7); box(53.8, 5.8, 58.8, 7);
    /* ---- すき家 SUKIYA on the west side: a warm lit room, counter and stools, three boards of bowls, lanterns ---- */
    { const x0 = -62.6, x1 = -52, z0 = -14, z1 = 2, T = 4.6;
      K.kRoom(li, X(x0 + .05), .05, Z(z0 + .2), X(x1), T, Z(z1 - .2), '#e9c48e', '#8d6440', '#f6dfb6', 'px'); for (let z = z0 + 1; z < z1 - .5; z += 1.05) lit3(x0 + .06, .05, z, x0 + .12, 1.5, z + .08, '#6d4526', ''); lit3(x0 + .06, 1.5, z0 + .2, x0 + .16, 1.6, z1 - .2, '#6d4526', '');
      box3(x1 - .3, 3.5, z0, x1 + .3, T + 1.1, z1, '#b51219', ''); K.kSign(li, 'x', X(x1 + .32), Z(z0 + .5), Z(z1 - .5), 3.7, 5.55, 1, rg.suki, '#ffffff'); lit3(x1 + .3, 3.52, z0 + .2, x1 + .36, 3.6, z1 - .2, '#ffe6b0', '');
      for (const z of [z0, z1]) box3(x0, 0, z - .2, x1 + .3, T + 1.1, z + .2, '#e8e2d6', ''); box3(x0, T + .1, z0, x1, T + 1.1, z1, '#d9d2c4', '');
      K.kBox(gl, X(x1 - .02), 0, Z(z0), X(x1 + .02), 3.5, Z(z1 - 3), '#ffffff', ''); for (let z = z0 + .2; z < z1 - 2.8; z += 3.2) box3(x1 - .06, 0, z - .05, x1 + .06, 3.5, z + .05, '#6d4526');
      lit3(x0 + 2.2, .05, z0 + 2, x0 + 3.1, 1.05, z1 - 2, '#a8733f', ''); lit3(x0 + 2, 1.05, z0 + 1.8, x0 + 3.3, 1.14, z1 - 1.8, '#f4dcae', ''); for (let z = z0 + 2.6; z < z1 - 2; z += 1.4){ lit3(x0 + 3.95, .05, z - .06, x0 + 4.07, .6, z + .06, '#4a4038', ''); lit3(x0 + 3.72, .6, z - .28, x0 + 4.3, .74, z + .28, '#c4231f', ''); }
      [0, 1, 2].forEach(k => K.kSign(li, 'x', X(x0 + .18), Z(z0 + 2 + k * 3.9), Z(z0 + 5.6 + k * 3.9), 1.95, 4.2, 1, rg['m' + k], '#ffffff'));
      for (let z = z0 + 2.4; z < z1 - 3; z += 3.2){ lit3(x0 + 6.6, .05, z - .1, x0 + 6.8, .72, z + .1, '#4a4038', ''); lit3(x0 + 5.9, .72, z - .75, x0 + 7.5, .8, z + .75, '#b07a44', ''); }
      const ln = []; for (let k = 0; k < 5; k++) ln.push(geoTint(new THREE.SphereGeometry(.36, 14, 10).scale(1, 1.25, 1).translate(X(x1 - 1.2), 3.6, Z(z0 + 2 + k * 2.6)), k % 2 ? '#ff5a3c' : '#ffb25e')); add(new THREE.Mesh(geoMerge(ln), new THREE.MeshBasicMaterial({vertexColors:true})));
      box(x0, z0, x1 + .3, z1 - 3.2); box(x0, z1 - 3.2, x1 - 2, z1); }
    /* ---- the rainforest corner: a glass box of tall trees over a floor of big leaves, a boardwalk ---- */
    { const x0 = 50, x1 = 62.6, z0 = -46.5, z1 = -26;
      box3(x0, 0, z0, x1, .42, z1, '#6a4b30', 'ny py'); K.kFlat(b, X(x0 + .1), Z(z0 + .1), X(x1 - .1), Z(z1 - .1), .4, '#4a3a26'); box3(x0 - 1.8, .3, -38.5, x0, .45, -35.5, '#9a7248');
      K.kBox(gl, X(x0 - .02), 0, Z(z0), X(x0 + .02), 12, Z(z1), '#ffffff', ''); K.kBox(gl, X(x0), 0, Z(z1 - .02), X(x1), 12, Z(z1 + .02), '#ffffff', '');
      for (let z = z0; z <= z1; z += 3.4) box3(x0 - .07, 0, z - .07, x0 + .07, 12, z + .07, STEEL); for (let x = x0; x < x1; x += 3.4) box3(x - .07, 0, z1 - .07, x + .07, 12, z1 + .07, STEEL); box3(x0 - .1, 11.9, z0, x0 + .1, 12.1, z1, STEEL, ''); box3(x0, 11.9, z1 - .1, x1, 12.1, z1 + .1, STEEL, '');
      box3(x0 + 1.9, 3.1, z1 + .08, x0 + 10.7, 4.9, z1 + .26, '#1a3a24', ''); K.kSign(li, 'z', Z(z1 + .28), X(x0 + 2), X(x0 + 10.6), 3.2, 4.8, 1, rg.forest, '#ffffff'); box3(x0 - .26, 3.1, -41.6, x0 - .08, 4.7, -34, '#1a3a24', ''); K.kSign(li, 'x', X(x0 - .28), Z(-41.5), Z(-34.1), 3.2, 4.6, -1, rg.forest, '#ffffff');
      /* tree ferns and tall broad-leaved trees: a tapered trunk, leaves in two or three whorls on top of each other */
      { const r2 = mkRng(321); for (let i = 0; i < 9; i++){ const x = x0 + 2.4 + (i % 3) * 3.8 + r2() * 1.2, z = z0 + 2.6 + (i / 3 | 0) * 6.6 + r2() * 2, h = 4 + r2() * 5.4, lean = (r2() - .5) * .6, G = ['#3f8a3c', '#56a044', '#2f7440', '#6fae48'];
        green.push(geoTint(new THREE.CylinderGeometry(.13, .3, h, 9, 1, true).translate(x + lean * .5, .4 + h / 2, z), '#7a5b3e')); for (let k = 0; k < 3; k++) H.plant(green, x + lean * .5, z, 1.75 - k * .28, {n:few ? 9 : 15, rr:r2, bare:true, y:h - .6 + k * .62, col:G[(i + k) % 4]}); } }
      for (let i = 0; i < (few ? 16 : 34); i++) H.plant(green, x0 + 1.4 + rr() * (x1 - x0 - 2.8), z0 + 1.4 + rr() * (z1 - z0 - 2.8), .8 + rr() * .7, {n:few ? 9 : 13, rr, bare:true, y:.4, col:['#3f8a3c', '#56a044', '#2f7440', '#7bb04a'][(rr() * 4) | 0]});
      box(x0, z0, x1, z1); }
    /* ---- down to the ERL: concourse with fare gates, then the platform and the track between two tunnel mouths ---- */
    { const y1 = 5; K.kRoom(b, X(-14), .04, Z(15.6), X(14), y1, Z(30), STONE, null, '#efeae0', 'nz pz'); for (const x of [-10, -3.5, 3.5, 10]) lit3(x - .16, y1 - .06, 16.6, x + .16, y1 - .02, 29.4, '#fff6e2', ''); for (const s of [-1, 1]){ for (let z = 17.6; z < 30; z += 2.4) box3(s * 14 - s * .03, 0, z, s * 14, y1, z + .04, '#a89d8b'); box3(s * 13.95, 0, 15.6, s * 14, .3, 30, '#4b4740'); }
      box3(-14, 1.0, 17.2, -13.86, 3.9, 23, DARK, ''); K.kSign(li, 'x', X(-13.84), Z(17.4), Z(22.8), 1.15, 3.75, 1, rg.wel, '#ffffff'); box3(13.86, 1.0, 17.2, 14, 3.9, 23, DARK, ''); K.kSign(li, 'x', X(13.84), Z(17.4), Z(22.8), 1.15, 3.75, -1, rg.jungle, '#ffffff'); }
    for (let k = 0; k < 7; k++){ box3(-1, 0, 27 + k * .45, 9, .2 * (k + 1), 30, k % 2 ? '#d8d1c4' : '#cbc4b6', 'ny'); box3(-1, .2 * (k + 1), 27 + k * .45, 9, .2 * (k + 1) + .012, 27.06 + k * .45, '#e8b71c'); }
    for (let k = 0; k <= 6; k++){ const x = -7 + k * 2.3; box3(x - .2, 0, 23.2, x + .2, .98, 24.8, '#e4e0ea'); box3(x - .21, 0, 23.18, x + .21, .16, 24.82, K.PURP); box3(x - .2, .98, 23.2, x + .2, 1.05, 24.8, '#2a2d33', ''); lit3(x - .13, 1.05, 23.3, x + .13, 1.07, 23.75, '#38e07e', ''); lit3(x - .12, .55, 23.16, x + .12, .8, 23.18, '#38e07e', ''); }
    box3(-14, 0, 23.9, -7.2, .1, 24.1, STEEL); box3(6.9, 0, 23.9, 14, .1, 24.1, STEEL); for (const [a, e] of [[-14, -7.2], [6.9, 14]]){ K.kBox(gl, X(a), .1, Z(23.98), X(e), 1.1, Z(24.02), '#ffffff', ''); box3(a, 1.1, 23.95, e, 1.18, 24.05, STEEL, ''); }
    box3(-3.7, 2.7, 23.2, 3.7, 4.3, 23.4, '#23262c', ''); K.kSign(li, 'z', Z(23.18), X(-3.6), X(3.6), 2.78, 4.22, -1, rg.gate, '#ffffff'); K.kSign(li, 'z', Z(23.42), X(-3.6), X(3.6), 2.78, 4.22, 1, rg.dep, '#ffffff'); for (const x of [-3, 3]) box3(x - .03, 4.3, 23.27, x + .03, 5, 23.33, STEEL);
    box(-15, 15, -14, 30); box(14, 15, 15, 30); box(-14, 23.3, 14, 24.7);
    /* platform room */
    { const m = add(new THREE.Mesh(new THREE.BoxGeometry(130, .3, 34).translate(KX, 7, KZ + 31), new THREE.MeshBasicMaterial({colorWrite:false, depthWrite:false})), true); m.name = 'shade'; }   /* unseen: keeps the low sun off whoever stands in the station rooms */
    { const x0 = -48, x1 = 48, zp = 38, zt = 42, PL = 1.4, T = 6.4;
      box3(x0, 0, 30, x1, PL, zp, '#9a948a', 'ny py'); K.kFlat(b, X(x0), Z(30), X(x1), Z(zp), PL, '#cfc7b9'); for (let x = x0; x < x1; x += 2) K.kFlat(b, X(x), Z(30), X(x + .03), Z(zp - 1), PL + .004, '#a59d8f'); K.kFlat(b, X(x0 + .5), Z(zp - .95), X(x1 - .5), Z(zp - .55), PL + .01, '#f2c230'); K.kFlat(b, X(x0), Z(zp - .3), X(x1), Z(zp), PL + .01, '#efece5');
      K.kFlat(b, X(x0 - 40), Z(zp), X(x1 + 40), Z(zt), .1, '#5f5a52');
      for (const o of [39.7 - .72, 39.7 + .72]) box3(x0 - 40, .1, o - .04, x1 + 40, .35, o + .04, '#c3c8cd', 'ny');
      for (let x = x0 - 40; x < x1 + 40; x += .65) box3(x, .1, 38.7, x + .25, .2, 40.7, '#a9a39a', 'ny');
      K.kSign(b, 'z', Z(zt), X(x0), X(x1), 0, T, -1, null, '#b5aca0'); for (let x = x0; x < x1; x += 3) box3(x, 0, zt - .04, x + .05, T, zt, '#4d4843'); lit3(x0, 1.7, zt - .06, x1, 1.78, zt - .02, '#b48cf0', '');
      K.kQuad(b, [X(x0), T, Z(30)], [X(x1), T, Z(30)], [X(x1), T, Z(zt)], [X(x0), T, Z(zt)], '#e8e2d6'); for (let x = x0 + 1; x < x1 - 1; x += 8) for (const z of [32.2, 36]) lit3(x, T - .08, z - .12, x + 6.4, T - .03, z + .12, '#fff6e2', '');
      for (const [a, c] of [[x0, -14], [14, x1]]){ K.kSign(b, 'z', Z(30), X(a), X(c), 0, T, 1, null, STONE); for (let x = a; x < c; x += 3) box3(x, PL, 30, x + .04, T, 30.03, '#a89d8b'); }
      K.kSign(b, 'z', Z(30), X(-14), X(14), 5, T, 1, null, STONE);
      for (const [x, dir] of [[x0, 1], [x1, -1]]){ K.kSign(b, 'x', X(x), Z(30), Z(zp - .1), 0, T, dir, null, STONE); K.kSign(li, 'x', X(x), Z(zp - .1), Z(zt), 0, T, dir, null, '#050608'); }
      const pan = (x, w, y0, y1, r) => { box3(x - w / 2 - .12, y0 - .12, zt - .16, x + w / 2 + .12, y1 + .12, zt - .02, '#1d1f24', ''); K.kSign(li, 'z', Z(zt - .18), X(x - w / 2), X(x + w / 2), y0, y1, -1, r, '#ffffff'); };
      pan(6, 6, 3.3, 5.3, rg.klt); pan(-7, 8, 2.3, 5.77, rg.wel); pan(-32, 8, 2.3, 5.77, rg.jungle); pan(-19.5, 11, 3.6, 4.77, rg.erl); pan(20, 11, 3.6, 4.77, rg.erl); pan(33, 8, 2.3, 5.77, rg.wel);
      for (let x = x0 + 8; x < x1; x += 16) if (Math.abs(x) > 12){ box3(x - .3, PL, 33.7, x + .3, T, 34.3, '#ded8cc'); box3(x - .32, PL, 33.68, x + .32, PL + .4, 34.32, '#565a60'); }
      for (const x of [-22, 18, 32]){ for (let k = 0; k < 3; k++){ box3(x + k * 1.7, PL + .5, 30.5, x + 1.5 + k * 1.7, PL + .64, 31.5, K.PURP2, ''); box3(x + k * 1.7, PL + .64, 30.4, x + 1.5 + k * 1.7, PL + 1.4, 30.52, K.PURP2, ''); } box3(x, PL + .2, 30.9, x + 4.9, PL + .5, 31.1, STEEL, ''); for (const o of [.3, 4.5]) box3(x + o, PL, 30.6, x + o + .1, PL + .22, 31.4, STEEL); } }
    /* the gate flaps that open in the cutscene */
    const gg = new THREE.Group(), fl = new THREE.BoxGeometry(.9, .55, .06), fm = new THREE.MeshStandardMaterial({color:'#b48cf0', transparent:true, opacity:.75, roughness:.2});
    const gL = new THREE.Mesh(fl, fm), gR = new THREE.Mesh(fl, fm); gL.position.x = -.55; gR.position.x = .55; gg.add(gL, gR); gg.position.set(X(1.15), .65, Z(24)); gr.add(gg);
    const gate = k => { gL.position.x = -.55 - .5 * k; gR.position.x = .55 + .5 * k; gL.rotation.y = -k * 1.2; gR.rotation.y = k * 1.2; };
    /* everything cooked into two meshes: what is lit, and what shines */
    { const q = H.cook(b, LF, few ? 3.2 : 2.2, KX, KZ), lm = new THREE.MeshBasicMaterial({vertexColors:true, map:A.tex}); add(new THREE.Mesh(q.solid, new THREE.MeshStandardMaterial({vertexColors:true, roughness:.6})), true, true); add(new THREE.Mesh(K.kGeo(li), lm)); if (q.lit) add(new THREE.Mesh(q.lit, lm));
      const pl = geoMerge(green.map(x => x.index ? x.toNonIndexed() : x)); pl.translate(KX, 0, KZ); add(new THREE.Mesh(H.bakeGeo(pl, LF, KX, KZ), M('#ffffff', {vertexColors:true, roughness:.7, side:THREE.DoubleSide})), true, true); }
    const glass = new THREE.Mesh(K.kGeo(gl), new THREE.MeshBasicMaterial({color:'#cfe6f2', transparent:true, opacity:.1, depthWrite:false, side:THREE.DoubleSide})); glass.renderOrder = 1; gr.add(glass);
    crowd(gr, qs, seats, few);
    KL.station = stationSpec(K, gate);
    for (const k in RINGS){ const [x, z] = W(...RINGS[k]); KL.marks[k].position.set(x, .1, z); KL.marks[k].visible = true; }
    return KL.station;
  }

  /* ---------- people: travellers with trolleys and cases going round, queues at the desks, staff behind them, some sitting ---------- */
  const LOOPS = [[-31, 31, -44, -14.2], [-31, 31, -14.2, 8], [-50, -31, -14.2, 8], [31, 50, -14.2, 8]];
  function crowd(gr, qs, seats, few){
    const r = mkRng(4242), list = [], PI = Math.PI, put = (i, how, x, z, h, o) => { const p = Object.assign({i, how, x, z, h, ph:r() * 6}, o); list.push(p); return p; };
    for (const [i, s, k, n] of qs){ put(1, 'idle', ISL[i] + s * .93, DESKZ[k] - .4, s * PI / 2, {keep:true}); for (let q = 0; q < n; q++){ const x = ISL[i] + s * (3.9 + 1.7 * q), z = DESKZ[k] - .4 + (r() - .5) * .3; put((i * 2 + q * 3 + k) % 6, 'idle', x, z, -s * PI / 2 + (r() - .5) * .5, {bag:1}); addCol({t:1, cx:KX + x, cz:KZ + z, r:.45}); } }
    if (!few) for (const [i, s, k] of [[1, -1, 3], [2, 1, 4], [3, -1, 4], [4, 1, 2], [5, 1, 4], [0, -1, 4]]) put(1, 'idle', ISL[i] + s * .93, DESKZ[k] - .4, s * PI / 2, {keep:true});
    put(1, 'idle', .2, 3, 0, {keep:true}); put(4, 'idle', -61.4, -7, PI / 2); if (!few) put(1, 'idle', -61.3, -10.4, PI / 2);
    for (const [x, i] of [[-21.6, 1], [-34, 3], [21.4, 4], [33, 1], [45.6, 2]].slice(0, few ? 2 : 5)) put(i, 'idle', x, 16.9, PI);
    for (const [k, i] of [[1, 0], [2, 2], [5, 4], [9, 3], [12, 1], [18, 5], [22, 0], [27, 2]].slice(0, few ? 3 : 8)){ const s = seats[k]; if (s) put(i, 'sit', s[0], s[1], s[2] > 0 ? 0 : PI, {y:-.02}); }
    for (const [x, z, h, i] of [[-24, 34.6, .4, 0], [-10.5, 35.4, 0, 3], [15.4, 35, -.2, 2], [27.5, 34.8, .2, 5]].slice(0, few ? 2 : 4)) put(i, 'idle', x, z, h, {y:1.4, bag:1});
    KL.walkers = []; const n = few ? 9 : 18;
    for (let i = 0; i < n; i++){ const L = LOOPS[i % LOOPS.length], per = 2 * ((L[1] - L[0]) + (L[3] - L[2])), w = put((i * 5 + 2) % 6, i % 5 < 3 ? 'push' : 'pull', 0, 0, 0, {walk:true, L, per, t:r() * per, dir:r() < .5 ? 1 : -1, sp:1.2 + r() * .6, lat:(r() - .5) * 2.2, bump:0, d:r() * 9}); const [x, z, fx, fz] = loopAt(w); w.x = x; w.z = z; w.h = w.hs = Math.atan2(fx * w.dir, fz * w.dir); KL.walkers.push(w); }
    KL.im = XHall.people(gr, list, {gx:KX, gz:KZ}); KL.im.update(0, 0);
  }
  /* position on a loop rectangle at distance t */
  function loopAt(w){
    const [x0, x1, z0, z1] = w.L, a = x1 - x0, c = z1 - z0; let t = ((w.t % w.per) + w.per) % w.per;
    if (t < a) return [x0 + t, z0 + w.lat, 1, 0]; t -= a;
    if (t < c) return [x1 - w.lat, z0 + t, 0, 1]; t -= c;
    if (t < a) return [x1 - t, z1 - w.lat, -1, 0]; t -= a;
    return [x0 + w.lat, z1 - t, 0, -1];
  }
  let crowdT = 0;
  function walkersUpdate(dt){
    if (!KL.im) return;
    for (const w of KL.walkers){
      const px = nw.x - KX, pz = nw.z - KZ;
      if (Math.hypot(px - w.x, pz - w.z) > 1.6){ w.t += w.dir * w.sp * dt; w.d += w.sp * dt; }   /* they stop for you */
      const [x, z, fx, fz] = loopAt(w), k = 1 - Math.exp(-dt * 4); w.x += (x - w.x) * k; w.z += (z - w.z) * k; w.h = Math.atan2(fx * w.dir, fz * w.dir);   /* eased, so corners are round */
      /* bumping into the player: push them aside; during an errand it costs time */
      w.bump = Math.max(0, w.bump - dt);
      for (const [bx, bz, r] of w.how === 'push' ? [[w.x, w.z, .75], [w.x + Math.sin(w.hs) * 1.95, w.z + Math.cos(w.hs) * 1.95, .8]] : [[w.x, w.z, .75]]){
        const dx = px - bx, dz = pz - bz, d = Math.hypot(dx, dz);
        if (d < r + .45 && d > 1e-3){ const k2 = (r + .45 - d) / d, nx_ = nw.x + dx * k2, nz_ = nw.z + dz * k2; if (!footBlocked(nx_, nz_)){ nw.x = nx_; nw.z = nz_; }
          if (KL.err && !w.bump && nw.spd > 3){ w.bump = 2; KL.err.left -= 1.5; KL.err.hits++; tone('square', 300, 200, .12, .08); spawnPart('excl', nw.x, 2.6, nw.z, .8, {vy:1.5, life:.8, op:1, color:'#ff9f43'}); toast('撞到旅客了！', '−1.5 秒 · 绕着行李车走', 1200); } }
      }
    }
    KL.im.update(dt, crowdT += dt);
  }

  /* ---------- 「送机赶时间」 errands from the information desk ---------- */
  const ERR_KINDS = [
    {id:'passport', item:'护照', why:'学长把护照落在你这儿了，值机马上关柜！', to:() => 'c' + COUNT[(Math.random() * 6) | 0]},
    {id:'gyudon', item:'すき家牛丼', why:'值机柜台的地勤姐姐饿了：先去すき家取一份牛丼，再送过去', from:'suki', to:() => 'c' + COUNT[(Math.random() * 6) | 0]},
    {id:'bank', item:'充电宝', why:'雨林那边有位旅客手机没电了，送个充电宝过去', to:() => 'forest'},
    {id:'tag', item:'行李牌', why:'一位阿姨的行李牌掉在服务台，送回她排队的柜台', to:() => 'c' + COUNT[(Math.random() * 6) | 0]}
  ];
  const MEDAL = ['金牌', '银牌', '铜牌'], MEDAL_C = ['#e3b95a', '#b8c2cc', '#c98a55'], PAY = [40, 25, 15];
  GX_MORE.push({id:'klia', name:'KLIA 送机', fmt:v => `最多剩 ${(+v).toFixed(1)} 秒`});
  achAdd([['klia1', '机场跑腿王', 'KLIA 送机拿到金牌', 40], ['sukiya', '深夜牛丼', '在 KLIA 的すき家吃一碗牛丼', 10]]);
  try { const d = JSON.parse(localStorage.getItem('xmum-gta-v1') || 'null'); if (d && d.ach) for (const k of ['klia1', 'sukiya']) if (d.ach[k]) prog.ach[k] = +d.ach[k] || 1; } catch(e){}
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function errStart(){
    const k = ERR_KINDS[(Math.random() * ERR_KINDS.length) | 0], to = SPOT[k.to()], from = k.from ? SPOT[k.from] : null, here = {x:RINGS.info[0], z:RINGS.info[1]};
    const route = (from ? dist(here, from) + dist(from, to) : dist(here, to)) * 1.25;
    const limit = Math.round(route / 9 + 5.5);
    KL.err = {k, from, to, got:!from, limit, left:limit, hits:0, t:0};
    gxCallout('送机赶时间', `${k.item} → ${from ? from.name + ' → ' : ''}${to.name}`, '#ffd23a');
    toast(k.why, `限时 ${limit} 秒 · ${TOUCH ? '推到底' : '按住 Shift'}跑 · 撞到旅客扣时间`, 3200);
    sfx.ding();
  }
  function errEnd(ok){
    const e = KL.err; KL.err = null; KL.marks.tgt.visible = false; KL.lbls.tgt.dead = true;
    if (!ok){ sfx.fail(); gxCallout('没赶上', `${e.k.item}没送到 · 再去问讯台接一单`, '#ff6b5a'); return; }
    const frac = e.left / e.limit, gr = frac >= .45 ? 0 : frac >= .2 ? 1 : 2, pay = PAY[gr];
    earn(pay); sess.acts++;
    const prev = prog.best.klia, rec = prev == null || e.left > prev; if (rec) prog.best.klia = Math.round(e.left * 10) / 10;
    const loot = window.XParts ? XParts.reward('klia', gr, 'KLIA 送机' + MEDAL[gr]) : [];
    if (gr === 0) unlock('klia1');
    saveGame();
    for (let i = 0; i < 5; i++) tone('triangle', 523 * Math.pow(1.19, i), 523 * Math.pow(1.19, i), .18, .13, i * .09);
    gxCallout(MEDAL[gr] + (rec ? ' · 新纪录' : ''), `剩 ${e.left.toFixed(1)} 秒 · +RM ${pay}${loot.length && window.XParts ? ' · ' + XParts.text(loot) : ''}`, MEDAL_C[gr]);
  }
  function errUpdate(dt){
    const e = KL.err; if (!e) return;
    e.left -= dt; e.t += dt;
    const goal = e.got ? e.to : e.from, [gx_, gz] = W(goal.x, goal.z);
    KL.marks.tgt.position.set(gx_, .1, gz); KL.marks.tgt.visible = true; KL.marks.tgt.userData.ring.scale.y = 1 + Math.sin(e.t * 6) * .2;
    KL.lbls.tgt.pos.set(gx_, 4.6, gz); KL.lbls.tgt.el.textContent = (e.got ? '送到这里 · ' : '先取 · ') + goal.name; KL.lbls.tgt.dead = false;
    if (Math.hypot(nw.x - gx_, nw.z - gz) < 2.6){
      if (!e.got){ e.got = true; tone('triangle', 880, 1320, .2, .12); toast(`拿到${e.k.item}了`, `快送去 ${e.to.name}`, 1500); }
      else { errEnd(true); return; }
    }
    if (e.left <= 0){ errEnd(false); return; }
    const t = `送机 · ${e.k.item} → ${(e.got ? e.to : e.from).name} · ${Math.max(0, e.left).toFixed(1)} 秒`;
    if (missionEl.textContent !== t) missionEl.textContent = t;
    missionEl.classList.toggle('urgent', e.left < 8);
  }

  /* ---------- markers (made once, kept hidden while you are not at KLIA) ---------- */
  KL.marks = {info:gxMarker('#ffd23a', .42), suki:gxMarker('#ff5a4f', .42), forest:gxMarker('#5ef08a', .38), erl:gxMarker('#a774ff', .42), tgt:gxMarker('#ffd23a', .55)};
  for (const k in KL.marks) KL.marks[k].visible = false;
  KL.lbls.tgt = addLabel('', 0, 0, 0, true); KL.lbls.tgt.dead = true;
  const LB = {info:'问讯台 · 跑腿单', suki:'すき家 · 24H', erl:'ERL 回程'};
  for (const k in LB){ KL.lbls[k] = addLabel(LB[k], 0, 0, 0, true); KL.lbls[k].dead = true; }

  function release(){
    if (KL.err){ KL.err = null; }
    for (const c of KL.cols){ const i = colliders.indexOf(c); if (i >= 0) colliders.splice(i, 1); } KL.cols = [];
    XTrain.kit.kDispose(KL.g); KL.g = null; KL.im = null; KL.floor = null; KL.walkers = []; KL.fids = null; KL.station = null;
    for (const k in KL.marks) KL.marks[k].visible = false; for (const k in KL.lbls) KL.lbls[k].dead = true;
    missionEl.classList.remove('urgent');
  }
  let near = '';
  function update(dt){
    if (!KL.g) return;
    walkersUpdate(dt); errUpdate(dt);
    if ((KL.fidsT -= dt) <= 0 && KL.fids){ KL.fidsT = 20; paintFids(KL.fids.cv); KL.fids.t.needsUpdate = true; }
    KL.sukiT = Math.max(0, KL.sukiT - dt);
    near = '';
    const T = performance.now() / 330;
    for (const k of ['info', 'suki', 'erl']){
      const [x, z] = W(...RINGS[k]), d = Math.hypot(nw.x - x, nw.z - z); KL.marks[k].userData.ring.scale.y = 1 + Math.sin(T) * .15;
      const L = KL.lbls[k]; L.pos.set(x, 4.2, z); L.dead = d > 40;
      if (d < 3.4 && k !== 'erl') near = k;
    }
    KL.marks.info.visible = !KL.err;
    if (!KL.err && missionEl.textContent !== 'KLIA T1 · 出发大厅') missionEl.textContent = 'KLIA T1 · 出发大厅';
  }
  function prompt(){
    if (near === 'info') return KL.err ? '' : (TOUCH ? '点「上车」接一单跑腿：送机赶时间' : '按 F 接一单跑腿：送机赶时间');
    if (near === 'suki') return KL.err && !KL.err.got && KL.err.from === SPOT.suki ? '' : (TOUCH ? '点「上车」买一碗牛丼 RM 12.90' : '按 F 买一碗牛丼（并）RM 12.90');
    return '';
  }
  function tryF(){
    if (near === 'info' && !KL.err){ errStart(); return true; }
    if (near === 'suki'){
      if (KL.sukiT > 0) return true;
      if (money < 12.9){ toast('钱不够', '牛丼（并）RM 12.90', 1600); return true; }
      KL.sukiT = 4; money = Math.round((money - 12.9) * 100) / 100; moneyChanged();
      tone('triangle', 660, 660, .12, .1); tone('triangle', 880, 880, .2, .1, .12);
      toast('牛丼（并）−RM 12.90', 'いらっしゃいませ！热乎乎的，吃饱了', 2200); unlock('sukiya'); return true;
    }
    return false;
  }
  function target(){ const e = KL.err; if (!e) return null; const goal = e.got ? e.to : e.from, [x, z] = W(goal.x, goal.z); return {x, z, label:goal.name}; }
  /* the floor plan on the minimap */
  function mini(mg, Sz){
    const k = (Sz - 20) / 128, X = x => Sz / 2 + (x - KX) * k, Z = z => Sz / 2 + (z - KZ + 6) * k, R = (x0, z0, x1, z1, c) => { mg.fillStyle = c; mg.fillRect(X(KX + x0), Z(KZ + z0), (x1 - x0) * k, (z1 - z0) * k); };
    mg.fillStyle = '#5d6166'; mg.fillRect(0, 0, Sz, Sz);
    R(-63, -47, 63, 15, '#e6e1d6'); R(-14, 15, 14, 30, '#d7d1c5'); R(-48, 30, 48, 38, '#cfc9be'); R(-48, 38, 48, 42, '#7c766c');
    ISL.forEach(x => R(x - 2.1, -40, x + 2.1, -22, '#8b6f9e')); R(-8.5, -10.4, 8.5, -9.6, '#24272d'); R(-62.6, -14, -52, 2, '#e2141c'); R(50, -46.5, 62.6, -26, '#3f7a35');
    mg.fillStyle = '#9b958a'; for (const [cx, cz] of COLS){ mg.beginPath(); mg.arc(X(KX + cx), Z(KZ + cz), Math.max(2, 1.2 * k), 0, 7); mg.fill(); }
    mg.font = `700 ${Math.round(11 * Sz / 300)}px sans-serif`; mg.textAlign = 'center'; mg.fillStyle = '#1f2a33'; ISL.forEach((x, i) => mg.fillText(COUNT[i], X(KX + x), Z(KZ - 42)));
    mg.textAlign = 'start';
    const dot = (x, z, c, r) => { mg.fillStyle = c; mg.strokeStyle = '#1f2a33'; mg.lineWidth = 2; mg.beginPath(); mg.arc(X(KX + x), Z(KZ + z), r, 0, 7); mg.fill(); mg.stroke(); };
    mg.fillStyle = '#6c5a48'; for (const w of KL.walkers){ mg.beginPath(); mg.arc(X(KX + w.x), Z(KZ + w.z), 2, 0, 7); mg.fill(); }
    dot(...RINGS.erl, '#a774ff', 6); if (!KL.err) dot(...RINGS.info, '#ffd23a', 6); dot(...RINGS.suki, '#ff5a4f', 5);
    if (KL.err){ const g2 = KL.err.got ? KL.err.to : KL.err.from; dot(g2.x, g2.z, '#4fd18b', 8); }
    mg.save(); mg.translate(X(nw.x), Z(nw.z)); mg.rotate(-(nw.h + Math.PI)); mg.fillStyle = '#f2c64a'; mg.strokeStyle = '#1f2a33'; mg.lineWidth = 2.5;
    mg.beginPath(); mg.moveTo(0, -11); mg.lineTo(7.5, 8); mg.lineTo(0, 4); mg.lineTo(-7.5, 8); mg.closePath(); mg.stroke(); mg.fill(); mg.restore();
  }
  XTrain.register({id:'klia', name:'KLIA 吉隆坡国际机场', en:'T1 · 1 站', station0:'KLIA T1', mins:7, fare:6.2, z:KZ, hello:'吉隆坡国际机场 1 号航站楼 · 去问讯台接跑腿单',
    camDist:10, camPitch:.22,
    /* the afternoon sun comes in low through the north-east glass */
    light:{d:[.55, .44, -.71], hi:.92, si:2.1, hs:'#fff4e6', hg:'#d2c8ba', sc:'#ffdca6', glow:1.1, bg:'#cfe2ee', top:'#5d9ade'},
    build, release, update, prompt, tryF, target, mini,
    onArrive(){ window.XINDOOR_PITCH = .05; }, onLeave(){ window.XINDOOR_PITCH = null; if (KL.err) KL.err = null; }});
  /* later destinations: the framework already lists them (z reserved: Putrajaya / IOI −3100, the city centre −3600) */
  XTrain.register({id:'putrajaya', name:'布城 Putrajaya', en:'粉红清真寺 · 布城湖 · 1 站约 9 分钟再打车（IOI City Mall 在地图东北角，开车就到）', soon:true, mins:9, fare:6, z:-3100});
  XTrain.register({id:'kl', name:'吉隆坡市中心 KL', en:'双子塔 · 默迪卡 118 · 独立广场 · 到 KL Sentral 约 28 分钟', soon:true, mins:28, fare:17, z:-3600});
  window.XKlia = {state:KL, start:errStart, spots:SPOT, rings:RINGS};
})();
