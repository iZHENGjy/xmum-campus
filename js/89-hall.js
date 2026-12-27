/* XMUM 校园漫游 · KLIA 到达大厅（开场和结尾的过场用；以后第 7 章的机场也用它）
 *
 * 照真实 KLIA 1 号航站楼到达层：深色条形天花板嵌圆灯、抛光花岗岩地面、米色圆柱、蓝底黄字的马来文招牌（英文斜体在下）、
 *   二层走廊的玻璃栏杆和扶梯、海关出口的磨砂自动门、门外两排接机的人。店名都是虚构的。
 * 坐标：大厅自己的坐标，单位米。x 朝东（东面整面玻璃，太阳从那边照进来），z 朝南；海关出口在北墙 z = −18 的正中。
 * 光：静态的东西把灯光烤进顶点色和地面贴图（lightAt），运行时只有游戏本来就有的天光和太阳；太阳的影子画出玻璃竖框投在地上的长条。
 * 地面反射：标准 / 高清把场景从地板下面再画一遍（mirror，只在这个大厅里、只在主镜头画它的时候），流畅档不画，只有烤好的光。
 * 人：远处的旅客是把穿好衣服的奶娃压成一个网格（bake），同一身打扮共用；走路的腿单独摆。
 * 公用工具（第 7 章的 KLIA 出发大厅 js/89-klia.js、Salak Tinggi 高铁站 js/89-train.js 也用）：light 灯光、cook 把大面切碎并烘焙明暗、polished 反光地面、people 人群。
 * 对外：window.XHall = {build() → {gr, update(dt, camera), doors(k), at(x, z) → 世界坐标, ...}, sky(preset, base)}；用完整组释放由调用的人做。 */
'use strict';
(() => {
  if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !window.XTrain) return;
  const g = (f, d) => { try { return f(); } catch(e){ console.warn('[hall]', e); return d; } };
  const OX = 2600, OZ = -5600, CEIL = 10.4, MEZ = 5.2, DEEP = 17, X0 = -34, X1 = 34, Z0 = -18, Z1 = 26, MZ = 17;
  const LOW = () => XQ.tier === 0, FONT = '"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif';
  const smooth = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

  /* ---------- the light that is baked in: round downlights in the ceiling, the glass wall in the east, the shops in the south ---------- */
  const LAMPS = []; for (let x = -29; x <= 30; x += 7.25) for (let z = -14.5; z <= 16; z += 6) LAMPS.push([x, CEIL - .1, z, 1]);
  for (let x = -30; x <= 31; x += 6) LAMPS.push([x, MEZ - .35, 20, .34]);
  function lightAt(x, y, z, nx, ny, nz, out){
    let r = .6 + .08 * ny, gg = .6 + .08 * ny, b = .61 + .08 * ny;
    for (const [lx, ly, lz, k] of LAMPS){
      const dx = lx - x, dy = ly - y, dz = lz - z; if (dy < .05) continue; const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), c = (dx * nx + dy * ny + dz * nz) / d; if (c <= 0) continue;
      const v = k * 30 * c * Math.pow(dy / d, 4) / (12 + d2); r += v; gg += v * .93; b += v * .82;
    }
    const w = Math.exp(-(X1 - x) / 15) * (.55 * Math.max(0, nx) + .3 * Math.max(0, ny) + .12); r += w * .92; gg += w * .98; b += w * 1.12;
    const s = Math.exp(-Math.abs(22 - z) / 5) * (y < 5 || y > 5.4 ? 1 : .4) * .16; r += s; gg += s * .84; b += s * .55;
    if (z > MZ && y < MEZ){ const u = .8; r *= u; gg *= u; b *= u; }
    if (Math.abs(ny) < .5){ const a = .7 + .3 * smooth(0, 1.4, y); r *= a; gg *= a; b *= a; }   /* walls and columns are darker where they meet the floor */
    out[0] = Math.min(1.7, r); out[1] = Math.min(1.7, gg); out[2] = Math.min(1.7, b); return out;
  }
  const _l = [0, 0, 0];
  function bakeGeo(geo, light, ox, oz){
    light = light || lightAt; ox = ox || 0; oz = oz || 0; const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color;
    for (let i = 0; i < p.count; i++){ light(p.getX(i) - ox, p.getY(i), p.getZ(i) - oz, n.getX(i), n.getY(i), n.getZ(i), _l); c.setXYZ(i, c.getX(i) * _l[0], c.getY(i) * _l[1], c.getZ(i) * _l[2]); }
    return geo;
  }
  /* a light field for another place: lamps [x, y, z, strength, beam (4 = narrow, 1 = wide), reach²], base light [r, g, b], more(x, y, z, nx, ny, nz, out) adds windows, corners… */
  function lightOf(o){
    const B = o.base || [.6, .6, .61], W = o.warm || [1, .93, .82], cut = o.cut || 700;
    return (x, y, z, nx, ny, nz, out) => {
      let v = 0; for (const [lx, ly, lz, k, pw, r2] of o.lamps){ const dy = ly - y; if (dy < .05) continue; const dx = lx - x, dz = lz - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > cut) continue; const d = Math.sqrt(d2), c = (dx * nx + dy * ny + dz * nz) / d; if (c > 0) v += k * 30 * c * Math.pow(dy / d, pw || 4) / ((r2 || 12) + d2); }
      for (let i = 0; i < 3; i++) out[i] = B[i] + .08 * ny + v * W[i]; if (o.more) o.more(x, y, z, nx, ny, nz, out); for (let i = 0; i < 3; i++) out[i] = Math.max(0, Math.min(1.7, out[i])); return out;
    };
  }
  /* a kit buffer (js/89-train.js KB) → what light falls on, cut up so that no edge is longer than s and with the light baked in, and what shines by itself (everything with a picture on it) */
  function cook(b, light, s, ox, oz){
    const A = {p:[], n:[], c:[], u:[]}, L = {p:[], n:[], c:[], u:[]}, s2 = s * s, V = i => [b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]];
    const mid = (a, c) => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], len = (a, c) => (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2 + (a[2] - c[2]) ** 2;
    for (let i = 0; i < b.p.length / 3; i += 3){
      const pic = Math.abs(b.u[i * 2] - b.u[i * 2 + 2]) + Math.abs(b.u[i * 2 + 1] - b.u[i * 2 + 5]) + Math.abs(b.u[i * 2] - b.u[i * 2 + 4]) > 1e-6, N = b.n.slice(i * 3, i * 3 + 3), C = b.c.slice(i * 3, i * 3 + 3);
      if (pic){ for (const k of ['p', 'n', 'c']) for (let q = i * 3; q < i * 3 + 9; q++) L[k].push(b[k][q]); for (let q = i * 2; q < i * 2 + 6; q++) L.u.push(b.u[q]); continue; }
      const st = [[V(i), V(i + 1), V(i + 2)]]; let guard = 0;
      while (st.length){ const [a, c, d] = st.pop(), l0 = len(a, c), l1 = len(c, d), l2 = len(d, a), m = Math.max(l0, l1, l2);
        if (m > s2 && guard++ < 20000){ if (m === l0){ const q = mid(a, c); st.push([a, q, d], [q, c, d]); } else if (m === l1){ const q = mid(c, d); st.push([a, c, q], [a, q, d]); } else { const q = mid(d, a); st.push([a, c, q], [q, c, d]); } continue; }
        for (const q of [a, c, d]){ A.p.push(q[0], q[1], q[2]); A.n.push(N[0], N[1], N[2]); A.c.push(C[0], C[1], C[2]); } }
    }
    const geo = o => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); if (o.u.length) q.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); return q; };
    return {solid:bakeGeo(geo(A), light, ox, oz), lit:L.p.length ? geo(L) : null};
  }

  /* ---------- pictures ---------- */
  function tex(w, h, draw, rep){
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv); t.cineMine = true; t.anisotropy = typeof ANISO !== 'undefined' ? ANISO : 1; if (rep){ t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t;
  }
  /* pictograms, drawn in a 100 × 100 box */
  const PIC = {
    plane(c){ c.beginPath(); c.moveTo(8, 34); c.lineTo(22, 34); c.lineTo(34, 48); c.lineTo(50, 52); c.lineTo(38, 14); c.lineTo(50, 14); c.lineTo(70, 57); c.lineTo(88, 62); c.quadraticCurveTo(97, 68, 88, 74); c.lineTo(34, 62); c.lineTo(18, 54); c.closePath(); c.fill(); c.fillRect(14, 84, 74, 6); },
    bag(c){ c.lineWidth = 8; c.strokeRect(38, 12, 24, 18); c.fillRect(18, 28, 10, 58); c.fillRect(33, 28, 34, 58); c.fillRect(72, 28, 10, 58); },
    man(c){ c.beginPath(); c.arc(50, 18, 11, 0, 7); c.fill(); c.fillRect(35, 33, 30, 32); c.fillRect(36, 62, 12, 30); c.fillRect(52, 62, 12, 30); },
    bus(c){ c.fillRect(16, 20, 68, 54); c.save(); c.globalCompositeOperation = 'destination-out'; c.fillRect(24, 30, 52, 20); c.restore(); c.beginPath(); c.arc(32, 78, 9, 0, 7); c.arc(68, 78, 9, 0, 7); c.fill(); },
    arrow(c){ c.lineWidth = 13; c.lineCap = 'square'; c.beginPath(); c.moveTo(14, 50); c.lineTo(82, 50); c.moveTo(54, 20); c.lineTo(84, 50); c.lineTo(54, 80); c.stroke(); }
  };
  function pic(c, k, x, y, s, col, turn){ const o = document.createElement('canvas'); o.width = o.height = 100; const q = o.getContext('2d'); q.fillStyle = q.strokeStyle = col; PIC[k](q); c.save(); c.translate(x + s / 2, y + s / 2); c.rotate(turn || 0); c.drawImage(o, -s / 2, -s / 2, s, s); c.restore(); }
  const YEL = '#ffcf24', BLUE = '#14308a';
  /* a KLIA sign: Malay in yellow, English in white italics under it, Chinese small, pictograms before them */
  function sign(c, r, my, en, zh, pics, arrow){
    c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); c.fillStyle = BLUE; c.fillRect(r.x, r.y, r.w, r.h); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(r.x, r.y, r.w, r.h * .5);
    const s = r.h * .62; let x = r.x + r.h * .22; const y = r.y + (r.h - s) / 2;
    if (arrow != null && arrow <= 0 || arrow === Math.PI){ pic(c, 'arrow', x, y, s, YEL, arrow); x += s * 1.25; }
    for (const p of pics){ pic(c, p, x, y, s, YEL); x += s * 1.12; }
    x += r.h * .12; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; const room = r.x + r.w - x - r.h * .2;
    c.fillStyle = YEL; c.font = `800 ${r.h * .34}px ${FONT}`; c.fillText(my, x, r.y + r.h * .46, room); c.fillStyle = '#fff'; c.font = `italic 600 ${r.h * .25}px ${FONT}`; const w = c.measureText(en).width; c.fillText(en, x, r.y + r.h * .8, room); if (zh){ c.font = `700 ${r.h * .23}px ${FONT}`; c.fillText(zh, x + w + r.h * .3, r.y + r.h * .8); }
    c.restore();
  }
  const SHOPS = [
    ['kopi', '#5a2d16', '#ffe2ae', '奶娃咖啡 KOPITIAM', 'Kopi · Roti Bakar · Teh Tarik', ['#ffdf9e', '#c98a48'], 'menu'],
    ['duit', '#e8b71c', '#1d1a10', 'PENGURUP WANG', 'Money Changer · 外币兑换', ['#fff3cc', '#d9c07a'], 'rates'],
    ['sim', '#d5233b', '#ffffff', 'SIM KAD · 电话卡', 'Tourist SIM · Data', ['#ffffff', '#d5dbe4'], 'box'],
    ['buku', '#1c5a4a', '#ffffff', 'KEDAI BUKU 书店', 'Books · Magazines · Snacks', ['#fff0d0', '#cfa468'], 'box'],
    ['buah', '#3d7d2e', '#fff6d0', '热带水果 BUAH', 'Durian · Manggis · Rambutan', ['#fbffd8', '#b7cf7c'], 'fruit']];
  const shopOn = (c, R, rg, rr) => (k, x, y, bg, fg, name, small, wall, goods) => {
      const s = rg[k + 'S'] = R(x, y, 380, 62); c.fillStyle = bg; c.fillRect(x, y, 380, 62); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 33px ${FONT}`; c.fillText(name, x + 190, y + 25, 360); c.font = `600 15px ${FONT}`; c.fillText(small, x + 190, y + 49, 360);
      const b = rg[k + 'B'] = R(x, y + 66, 380, 150); const G = c.createLinearGradient(0, y + 66, 0, y + 216); G.addColorStop(0, wall[0]); G.addColorStop(1, wall[1]); c.fillStyle = G; c.fillRect(x, y + 66, 380, 150);
      if (goods === 'menu'){ for (let i = 0; i < 4; i++){ c.fillStyle = '#20160f'; c.fillRect(x + 14 + i * 91, y + 76, 80, 62); c.fillStyle = ['#d9853b', '#a8552c', '#e8b04a', '#8c3b24'][i]; c.beginPath(); c.arc(x + 54 + i * 91, y + 102, 17, 0, 7); c.fill(); c.fillStyle = '#ffe9b8'; c.fillRect(x + 24 + i * 91, y + 126, 40, 4); } c.fillStyle = 'rgba(50,28,12,.75)'; c.fillRect(x, y + 164, 380, 52); for (let i = 0; i < 16; i++){ c.fillStyle = ['#f3e3c2', '#c96f2e', '#7a3d1c'][i % 3]; c.fillRect(x + 10 + i * 23, y + 150, 15, 14); } }
      else if (goods === 'rates'){ c.fillStyle = '#101418'; c.fillRect(x + 80, y + 74, 220, 104); c.font = `700 15px ${FONT}`; ['CNY  人民币   0.66', 'SGD  新币     3.42', 'USD  美元     4.41', 'EUR  欧元     4.77'].forEach((t, i) => { c.fillStyle = i % 2 ? '#ff6a4a' : '#ffd24a'; c.textAlign = 'left'; c.fillText(t, x + 104, y + 90 + i * 24); }); }
      else { const P = goods === 'fruit' ? ['#e8452c', '#f5b52a', '#77b53a', '#f07f2a', '#c23a6a'] : ['#e0563f', '#3f78c0', '#f0c04a', '#4fa36a', '#e8e4da', '#8a5bb0']; for (let j = 0; j < 4; j++){ c.fillStyle = 'rgba(70,45,25,.8)'; c.fillRect(x, y + 98 + j * 32, 380, 5); for (let i = 0; i < 27; i++){ c.fillStyle = P[(rr() * P.length) | 0]; const h = 14 + rr() * 11; if (goods === 'fruit'){ c.beginPath(); c.arc(x + 9 + i * 14, y + 91 + j * 32, 7, 0, 7); c.fill(); } else c.fillRect(x + 3 + i * 14, y + 98 + j * 32 - h, 11, h); } } }
  };
  function welcome(c, r){ const rr = mkRng(97), G = c.createLinearGradient(0, r.y, 0, r.y + r.h); G.addColorStop(0, '#28407f'); G.addColorStop(.45, '#c65f6d'); G.addColorStop(.72, '#ffb45e'); G.addColorStop(1, '#ffe0a0'); c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); c.fillStyle = G; c.fillRect(r.x, r.y, r.w, r.h); c.fillStyle = '#fff2c8'; c.beginPath(); c.arc(r.x + 560, r.y + 236, 40, 0, 7); c.fill();
      c.fillStyle = '#3b2a57'; for (let i = 0; i < 44; i++){ const w = 12 + rr() * 26, h = 24 + rr() * 74; c.fillRect(r.x + i * 18, r.y + r.h - 34 - h, w, h + 40); }
      for (const x of [430, 474]){ c.beginPath(); c.moveTo(r.x + x - 13, r.y + r.h); c.lineTo(r.x + x - 13, r.y + 130); c.lineTo(r.x + x - 6, r.y + 90); c.lineTo(r.x + x, r.y + 48); c.lineTo(r.x + x + 6, r.y + 90); c.lineTo(r.x + x + 13, r.y + 130); c.lineTo(r.x + x + 13, r.y + r.h); c.fill(); } c.fillRect(r.x + 430, r.y + 196, 44, 7);
      c.fillStyle = '#1b1430'; c.fillRect(r.x, r.y + r.h - 26, r.w, 30); for (const [x, h] of [[650, 170], [700, 210], [60, 120]]){ c.lineWidth = 7; c.strokeStyle = '#1b1430'; c.beginPath(); c.moveTo(r.x + x, r.y + r.h); c.quadraticCurveTo(r.x + x + 10, r.y + r.h - h / 2, r.x + x, r.y + r.h - h); c.stroke(); for (let k = 0; k < 9; k++){ const a = -Math.PI * (k / 8), L = 52; c.lineWidth = 6; c.beginPath(); c.moveTo(r.x + x, r.y + r.h - h); c.quadraticCurveTo(r.x + x + Math.cos(a) * L * .6, r.y + r.h - h + Math.sin(a) * L * .7 - 8, r.x + x + Math.cos(a) * L, r.y + r.h - h + Math.sin(a) * L * .4 + 16); c.stroke(); } }
      c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `900 58px ${FONT}`; c.fillText('Selamat Datang', r.x + 34, r.y + 58); c.font = `700 30px ${FONT}`; c.fillText('欢迎来到马来西亚', r.x + 36, r.y + 108); c.restore(); }
  /* a plant of long bent leaves in a round pot; o = {n leaves, rr random, bare: no pot, y: where the leaves start, col} */
  function plant(l, x, z, s, o){
    if (!o.bare){ l.push(geoTint(new THREE.CylinderGeometry(.8 * s, .62 * s, .95, 20).translate(x, .475, z), '#ece6da')); l.push(geoTint(new THREE.CylinderGeometry(.72 * s, .72 * s, .04, 20).translate(x, .94, z), '#3b2a1c')); }
    const n = o.n, rr = o.rr, Y0 = o.y == null ? .95 : o.y, p = [], nn = []; for (let i = 0; i < n; i++){ const a = i * 2.4, up = .35 + .65 * (1 - i / n), L = (1.5 + rr() * .7) * s, w = .17 * s, ca = Math.cos(a), sa = Math.sin(a), seg = 5, at = t => { const o = L * t * (1 - up * .55), y = Y0 + L * (up * 1.25 * t + .25 * t - (1.05 - up * .5) * t * t); return [x + ca * o, y, z + sa * o]; }, wd = t => w * Math.sin(Math.PI * Math.min(1, .12 + t * .88)) + .01; for (let k = 0; k < seg; k++){ const t0 = k / seg, t1 = (k + 1) / seg, A0 = at(t0), A1 = at(t1), w0 = wd(t0), w1 = wd(t1); const q0 = [A0[0] - sa * w0, A0[1], A0[2] + ca * w0], q1 = [A0[0] + sa * w0, A0[1], A0[2] - ca * w0], q2 = [A1[0] + sa * w1, A1[1], A1[2] - ca * w1], q3 = [A1[0] - sa * w1, A1[1], A1[2] + ca * w1]; p.push(...q0, ...q1, ...q2, ...q0, ...q2, ...q3); for (let u = 0; u < 6; u++) nn.push(ca * -.2, .95, sa * -.2); } }
        const lf = new THREE.BufferGeometry(); lf.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); lf.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); geoTint(lf, o.col || '#3f8a3c'); { const c = lf.attributes.color; for (let i = 0; i < c.count; i++){ const k = .72 + .5 * ((i / 30 | 0) % 5) / 4; c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } } l.push(lf); }
  function paint(A){
    const c = A.c, R = A.R, rg = {}, rr = mkRng(97);   /* the kit keeps a white patch in one corner of the atlas for plain colours: nothing may be painted over it */
    rg.door = R(40, 0, 900, 150); sign(c, rg.door, 'Balai Ketibaan', 'Arrival Hall', '到达大厅', ['man', 'bag', 'plane']);
    rg.exit = R(0, 160, 620, 110); sign(c, rg.exit, 'Teksi  ·  Bas', 'Taxi  ·  Bus', '出租车 · 巴士', ['bus'], 0);
    rg.ways = R(0, 280, 620, 110); sign(c, rg.ways, 'Tuntutan Bagasi', 'Baggage Reclaim', '行李', ['bag'], Math.PI);
    { const r = rg.green = R(770, 500, 620, 100); c.fillStyle = '#0f7a3c'; c.fillRect(r.x, r.y, r.w, r.h); pic(c, 'bag', r.x + 14, r.y + 18, 64, '#ffffff'); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.font = `800 34px ${FONT}`; c.fillText('Tiada Barang Berduti', r.x + 100, r.y + 46); c.font = `italic 600 25px ${FONT}`; c.fillText('Nothing to Declare   无申报通道', r.x + 100, r.y + 82); }
    rg.five = R(630, 160, 130, 130); c.fillStyle = YEL; c.fillRect(630, 160, 130, 130); c.fillStyle = '#16181c'; c.font = `900 104px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('5', 695, 231);
    /* the arrivals board */
    { const r = rg.fids = R(0, 400, 760, 330); c.fillStyle = '#0c1018'; c.fillRect(r.x, r.y, r.w, r.h); c.fillStyle = BLUE; c.fillRect(r.x, r.y, r.w, 52); pic(c, 'plane', r.x + 14, r.y + 6, 40, YEL); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = YEL; c.font = `800 30px ${FONT}`; c.fillText('Ketibaan', r.x + 66, r.y + 27); c.fillStyle = '#fff'; c.font = `italic 600 24px ${FONT}`; c.fillText('Arrivals  到达', r.x + 220, r.y + 28); c.font = `700 28px ${FONT}`; c.fillText('15:52', r.x + 664, r.y + 28);
      const F = [['15:20', 'XM 2026', '厦门 Xiamen', '5', '行李已到', '#5fe08a'], ['15:25', 'XM 318', '新加坡 Singapore', '3', '行李已到', '#5fe08a'], ['15:35', 'XM 77', '北京 Beijing', '7', '已降落', '#5fe08a'], ['15:40', 'XM 512', '槟城 Penang', '2', '已降落', '#5fe08a'], ['15:55', 'XM 904', '东京 Tokyo', '6', '准点', '#ffffff'], ['16:05', 'XM 660', '亚庇 Kota Kinabalu', '1', '准点', '#ffffff'], ['16:10', 'XM 233', '广州 Guangzhou', '4', '延误 16:45', '#ff7a5c']];
      F.forEach((f, i) => { const y = r.y + 74 + i * 37; if (i % 2 === 0){ c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(r.x, y - 18, r.w, 37); } c.font = `700 23px ${FONT}`; c.fillStyle = YEL; c.fillText(f[0], r.x + 18, y); c.fillStyle = '#fff'; c.fillText(f[1], r.x + 110, y); c.fillText(f[2], r.x + 240, y); c.fillStyle = YEL; c.fillText(f[3], r.x + 510, y); c.fillStyle = f[5]; c.fillText(f[4], r.x + 575, y); }); }
    /* the welcome picture: dusk over a skyline and palms */
    welcome(c, rg.wel = R(770, 160, 760, 330));
    /* shops: a lit fascia and what is behind the counter */
    const shop = shopOn(c, R, rg, rr); SHOPS.forEach((s, i) => shop(s[0], i * 390, 750, ...s.slice(1)));
    /* what the people who wait hold up */
    [['林同学', '欢迎！', '#ffffff', '#c22a2a'], ['Mr. TAN', 'KL Tour', '#ffffff', '#1c2a5a'], ['欢迎回家', 'Welcome home', '#ffe04a', '#b02a18'], ['妈妈在这', '♥', '#ffd6e2', '#a01f4c']].forEach((t, i) => { const r = rg['p' + i] = R(1540 + (i % 2) * 254, 160 + (i >> 1) * 170, 244, 160); c.fillStyle = t[2]; c.fillRect(r.x, r.y, r.w, r.h); c.strokeStyle = t[3]; c.lineWidth = 6; c.strokeRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16); c.fillStyle = t[3]; c.textAlign = 'center'; c.font = `900 50px ${FONT}`; c.fillText(t[0], r.x + r.w / 2, r.y + 66, 210); c.font = `700 28px ${FONT}`; c.fillText(t[1], r.x + r.w / 2, r.y + 120); });
    A.done(); A.tex.cineMine = true; A.glow.dispose(); return rg;
  }

  /* ---------- a dressed 奶娃 pressed into plain meshes: one for the body, one per leg ---------- */
  const PEOPLE = [{skin:'orange', back:'bag'}, {skin:'classic', outfit:'shirt'}, {skin:'pink', head:'buns'}, {skin:'white', outfit:'redvest', head:'fedora'}, {skin:'classic', shape:'chubby', face:'glasses', back:'bag'}, {skin:'blue', shape:'slim', outfit:'detective'}];
  /* fewer triangles for people seen from a distance: vertices within s metres of each other become one, triangles that collapse go; normals are averaged so it stays round */
  function thin(q, s){
    const P = q.attributes.position, N = q.attributes.normal, n = P.count; if (n < 1800) return q;
    const map = new Map(), id = new Int32Array(n), sum = [];
    for (let i = 0; i < n; i++){ const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = Math.round(x / s) + ',' + Math.round(y / s) + ',' + Math.round(z / s); let c = map.get(k); if (c == null){ c = sum.length; map.set(k, c); sum.push([0, 0, 0, 0, 0, 0, 0]); } id[i] = c; const o = sum[c]; o[0] += x; o[1] += y; o[2] += z; o[3] += N.getX(i); o[4] += N.getY(i); o[5] += N.getZ(i); o[6]++; }
    const p = [], m = []; for (let i = 0; i < n; i += 3){ const a = id[i], b = id[i + 1], c = id[i + 2]; if (a === b || b === c || a === c) continue; for (const v of [a, b, c]){ const o = sum[v], l = Math.hypot(o[3], o[4], o[5]) || 1; p.push(o[0] / o[6], o[1] / o[6], o[2] / o[6]); m.push(o[3] / l, o[4] / l, o[5] / l); } }
    const src = q.attributes.color, g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g2.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3));
    if (src){ const cs = sum.map(() => [0, 0, 0]); for (let i = 0; i < n; i++){ const o = cs[id[i]], k = 1 / sum[id[i]][6]; o[0] += src.getX(i) * k; o[1] += src.getY(i) * k; o[2] += src.getZ(i) * k; } const c = []; for (let i = 0; i < n; i += 3){ const a = id[i], b = id[i + 1], d = id[i + 2]; if (a === b || b === d || a === d) continue; c.push(...cs[a], ...cs[b], ...cs[d]); } g2.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
    q.dispose(); return g2;
  }
  const bakeCache = new Map(), PERSON = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.68}); PERSON.keep = true;
  const FEW = {idle:[3, 0, 1], hold:[2, 4], pull:[0, 4, 2], push:[1, 2], sit:[3]};   /* phones: fewer different people */
  function bake(i, how){
    const key = i + how; if (bakeCache.has(key)) return bakeCache.get(key);
    const lk = Object.assign(typeof wdLook === 'function' ? wdLook(null) : {}, PEOPLE[i]), N = makeNaiwa(lk.shape || 'std'); nwDress(N, lk, {shadow:false});
    const m = nwNewMove(); nwMove(N, m, {st:how === 'sit' ? 'sit' : 'idle', t:0, h:0, spd:0, walkT:0, air:false, y:0, vy:0, spin:0, steer:0, up:0}, .016, 3.1);
    const [aL, aR] = N.arms, [eL, eR] = N.elbows;
    if (how === 'pull'){ aR.rotation.set(.55, 0, -.42); eR.rotation.set(-.12, 0, .1); aL.rotation.set(-.35, 0, .7); eL.rotation.set(-.7, 0, -.4); }
    if (how === 'hold'){ aL.rotation.set(-.72, 0, .5); aR.rotation.set(-.72, 0, -.5); eL.rotation.set(-1.15, 0, -.5); eR.rotation.set(-1.15, 0, .5); }
    if (how === 'push'){ aL.rotation.set(-.95, 0, .42); aR.rotation.set(-.95, 0, -.42); eL.rotation.set(-.3, 0, -.25); eR.rotation.set(-.3, 0, .25); }
    N.root.updateMatrixWorld(true);
    const parts = [[], [], []], legOf = o => { for (let p = o; p; p = p.parent){ const k = N.legs.indexOf(p); if (k >= 0) return k + 1; } return 0; }, L = N.legs.map(l => new THREE.Matrix4().copy(l.matrixWorld)), I = L.map(x => x.clone().invert());
    N.root.traverse(o => {
      if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return;
      const mt = [].concat(o.material)[0]; if (mt.transparent && mt.opacity < .5) return;
      const k = how === 'sit' ? 0 : legOf(o); let q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), M = k ? new THREE.Matrix4().multiplyMatrices(I[k - 1], o.matrixWorld) : o.matrixWorld;
      q.applyMatrix4(M); q = thin(q, .075); const n = q.attributes.position.count, col = new Float32Array(n * 3), vc = mt.vertexColors && q.attributes.color, c = mt.color || new THREE.Color(1, 1, 1);
      for (let j = 0; j < n; j++){ col[j * 3] = c.r * (vc ? vc.getX(j) : 1); col[j * 3 + 1] = c.g * (vc ? vc.getY(j) : 1); col[j * 3 + 2] = c.b * (vc ? vc.getZ(j) : 1); }
      const out = new THREE.BufferGeometry(); out.setAttribute('position', q.attributes.position); out.setAttribute('normal', q.attributes.normal); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts[k].push(out); q.dispose();
    });
    const join = l => { let n = 0; for (const x of l) n += x.attributes.position.count; const o = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'color']){ const f = new Float32Array(n * 3); let k = 0; for (const x of l){ f.set(x.attributes[a].array, k); k += x.attributes[a].array.length; } o.setAttribute(a, new THREE.BufferAttribute(f, 3)); } o.computeBoundingSphere(); o.userData.keep = true; return o; };
    const B = {body:join(parts[0]), legs:how === 'sit' ? [] : [join(parts[1]), join(parts[2])], hip:L};
    g(() => { nwDress(N, {skin:'classic'}, {shadow:false}); N.root.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); });
    bakeCache.set(key, B); return B;
  }

  /* ---------- a trolley case (wheels at the origin, handle up) ---------- */
  function caseGeo(){
    const P = [], bx = (w, h, d, x, y, z, c) => P.push(geoTint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c));
    const s = new THREE.Shape(), w = .33, h = .98, r = .1; s.moveTo(-w + r, 0); s.lineTo(w - r, 0); s.quadraticCurveTo(w, 0, w, r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, r); s.quadraticCurveTo(-w, 0, -w + r, 0);
    const e = new THREE.ExtrudeGeometry(s, {depth:.26, bevelEnabled:true, bevelSize:.05, bevelThickness:.05, bevelSegments:3, curveSegments:4}); e.translate(0, .15, -.13); P.push(geoTint(e.index ? e.toNonIndexed() : e, '#ffffff'));
    for (const x of [-.2, -.07, .07, .2]) bx(.05, .8, .39, x, .64, 0, '#d9d9d9');
    for (const x of [-.24, .24]) for (const z of [-.12, .12]) bx(.07, .12, .1, x, .06, z, '#22242a');
    bx(.03, .3, .03, -.16, 1.27, -.1, '#b9bec4'); bx(.03, .3, .03, .16, 1.27, -.1, '#b9bec4'); bx(.4, .06, .06, 0, 1.43, -.1, '#22242a');
    return geoMerge(P.map(x => x.index ? x.toNonIndexed() : x));
  }
  const CASES = ['#d8433a', '#2d5da8', '#f0b429', '#2f9d84', '#8a4fb0', '#e9e6df', '#30343c', '#ef7fa5'];

  /* ---------- the floor's mirror: the scene once more from below, clipped at the floor ---------- */
  function mirror(w, H){
    const rt = new THREE.WebGLRenderTarget(w, w, {minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, format:THREE.RGBAFormat}), cam = new THREE.PerspectiveCamera(), mat = new THREE.Matrix4();
    const n = new THREE.Vector3(0, 1, 0), pl = new THREE.Plane(), cp = new THREE.Vector4(), q = new THREE.Vector4(), rot = new THREE.Matrix4(), p = new THREE.Vector3(), a = new THREE.Vector3(), O = new THREE.Vector3(); let busy = false, odd = 0;
    return {rt, mat, draw(R, S, C, floor, hide){
      if (busy || C !== camera || (TOUCH && odd++ % 2)) return; busy = true;   /* phones: every other frame; the picture and its matrix stay a pair */
      p.setFromMatrixPosition(C.matrixWorld); rot.extractRotation(C.matrixWorld); a.set(0, 0, -1).applyMatrix4(rot).add(p); cam.position.set(p.x, 2 * H - p.y, p.z); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); cam.lookAt(a.x, 2 * H - a.y, a.z); cam.near = C.near; cam.far = C.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(C.projectionMatrix);
      mat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      pl.setFromNormalAndCoplanarPoint(n, O.set(0, H + .02, 0)).applyMatrix4(cam.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const E = cam.projectionMatrix.elements;
      q.x = (Math.sign(cp.x) + E[8]) / E[0]; q.y = (Math.sign(cp.y) + E[9]) / E[5]; q.z = -1; q.w = (1 + E[10]) / E[14]; cp.multiplyScalar(2 / cp.dot(q)); E[2] = cp.x; E[6] = cp.y; E[10] = cp.z + 1 - .003; E[14] = cp.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const old = R.getRenderTarget(), sa = R.shadowMap.autoUpdate, sn = R.shadowMap.needsUpdate, ac = R.autoClear; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false; R.autoClear = true;
      floor.visible = false; for (const h of hide) h.visible = false;
      R.setRenderTarget(rt); R.clear(); R.render(S, cam); R.setRenderTarget(old);
      floor.visible = true; for (const h of hide) h.visible = true; R.shadowMap.autoUpdate = sa; R.shadowMap.needsUpdate = sn; R.autoClear = ac; busy = false;
    }};
  }

  /* a polished granite floor: o = {x0, x1, z0, z1 (in the group), y, light, shade(x, z), res (baked cells per metre), base, dark (light on it), shine, only() → objects the mirror may show} */
  function granite(rep, col){ return tex(512, 512, (c, w) => { c.fillStyle = col || '#b3aa9c'; c.fillRect(0, 0, w, w); const r = mkRng(8); for (let i = 0; i < 9000; i++){ const k = r(); c.fillStyle = k < .4 ? 'rgba(70,62,56,.3)' : k < .75 ? 'rgba(236,230,220,.36)' : 'rgba(150,120,95,.3)'; const s = 1 + r() * 2.2; c.fillRect(r() * w, r() * w, s, s); } c.fillStyle = 'rgba(66,58,50,.55)'; c.fillRect(0, 0, w, 2.4); c.fillRect(0, 0, 2.4, w); c.fillRect(0, 256, w, 1.6); c.fillRect(256, 0, 1.6, w); }, rep); }
  function polished(gr, o){
    const low = LOW(), LX = o.x1 - o.x0, LZ = o.z1 - o.z0, res = (o.res || 3) / (TOUCH ? 2 : 1), BW = Math.round(LX * res), BH = Math.round(LZ * res), dark = low ? o.low || 1 : o.dark || .8, y = o.y == null ? .015 : o.y, WY = o.wy || 0;
    const st = granite([LX / 4, LZ / 4], o.col);
    const bk = tex(BW, BH, (c, w, h) => { const im = c.createImageData(w, h), D = im.data; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){ const x = o.x0 + (i + .5) / w * LX, z = o.z0 + (j + .5) / h * LZ; o.light(x, 0, z, 0, 1, 0, _l); const k = (o.shade ? o.shade(x, z) : 1) * dark, q = (j * w + i) * 4; for (let e = 0; e < 3; e++) D[q + e] = Math.min(255, _l[e] * k * 128); D[q + 3] = 255; } c.putImageData(im, 0, 0); });
    const px = XQ.tier > 1 ? 1024 : 512, mir = low ? null : mirror(px, WY), U = {hB:{value:bk}, hR:{value:mir ? mir.rt.texture : null}, hM:{value:mir ? mir.mat : new THREE.Matrix4()}, hP:{value:1 / px}, hS:{value:o.shine || 1}, hG:{value:0}};
    const fm = new THREE.MeshStandardMaterial({map:st, roughness:.5, metalness:0}); fm.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 hW;\nvarying vec2 hU;\nvarying vec4 hT;\nuniform mat4 hM;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n hU = uv; vec4 hw = modelMatrix * vec4(transformed, 1.0); hW = hw.xyz; hT = hM * hw;');
      sh.fragmentShader = 'varying vec3 hW;\nvarying vec2 hU;\nvarying vec4 hT;\nuniform sampler2D hB, hR;\nuniform float hP, hS, hG;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= texture2D(hB, hU).rgb * 2.0;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * hG;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= max(0., 1. - hG * 2.4); reflectedLight.directSpecular *= max(0., 1. - hG * 2.4);')
        .replace('#include <dithering_fragment>', mir ? `#include <dithering_fragment>
        { vec2 q = hT.xy / hT.w; float dc = length(cameraPosition - hW), bl = hP * 2.6; vec3 s = vec3(0.0); float ws = 0.0;
          for (int i = -3; i <= 3; i++){ float f = float(i), w = 1.0 - abs(f) * .22; s += texture2D(hR, q + vec2(mod(f, 2.0) * bl * .5, f * bl)).rgb * w; ws += w; } s /= ws;
          float nv = clamp((cameraPosition.y - hW.y) / dc, 0.0, 1.0), fr = (.13 + .5 * pow(1.0 - nv, 3.0)) * hS; gl_FragColor.rgb = mix(gl_FragColor.rgb, s, fr); }` : '#include <dithering_fragment>'); };
    fm.customProgramCacheKey = () => 'hall' + (mir ? 1 : 0); if (o.offset) Object.assign(fm, {polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-16});
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(LX, LZ), fm); fl.rotation.x = -Math.PI / 2; fl.position.set((o.gx || 0) + (o.x0 + o.x1) / 2, y, (o.gz || 0) + (o.z0 + o.z1) / 2); fl.receiveShadow = true; gr.add(fl);
    const hide = []; if (mir) fl.onBeforeRender = (R, sc, C) => { const on = !o.when || o.when(); U.hS.value = on ? o.shine || 1 : 0; if (on) mir.draw(R, sc, C, fl, hide); };   /* `when`: only then is there a mirror */
    fm.addEventListener('dispose', () => { bk.dispose(); if (mir) mir.rt.dispose(); });
    return {mesh:fl, hide, glow:U.hG};
  }

  /* ---------- people: list of {i (who), how (idle · hold · sit · pull · push), x, z, y, h, ph}; those with pts walk a closed loop, walk:true means the caller moves them (d = metres walked) ---------- */
  const _pm = new THREE.Matrix4(), _pl = new THREE.Matrix4(), _pr = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pv = new THREE.Vector3(), _p1 = new THREE.Vector3(1, 1, 1), _pe = new THREE.Euler();
  const TROLLEY = () => geoMerge([[.95, .07, 1.5, 0, .3, 0, '#c9ced2'], [.05, 1.05, .05, .42, .75, -.72, '#c9ced2'], [.05, 1.05, .05, -.42, .75, -.72, '#c9ced2'], [.95, .08, .08, 0, 1.28, -.74, '#c0282d'], [.8, .05, .5, 0, .98, -.45, '#9aa0a6'], [.12, .2, .12, .38, .1, .55, '#24262b'], [.12, .2, .12, -.38, .1, .55, '#24262b'], [.12, .2, .12, .38, .1, -.55, '#24262b'], [.12, .2, .12, -.38, .1, -.55, '#24262b'], [.84, .42, 1.1, 0, .56, .12, '#ffffff'], [.7, .36, .9, .04, .96, .16, '#dddddd'], [.5, .3, .6, -.06, 1.3, .1, '#f4f4f4']].map(([w, h, d, x, y, z, c]) => geoTint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c)));
  function people(gr, list, o){
    o = o || {}; const ox = o.gx || 0, oz = o.gz || 0, cast = o.cast !== false, few = LOW() || TOUCH, groups = new Map(), ims = [];
    for (const p of list){ if (few && FEW[p.how] && !p.keep) p.i = FEW[p.how][p.i % FEW[p.how].length]; if (p.ph == null) p.ph = Math.random() * 6; if (p.d == null) p.d = 0; if (p.hs == null) p.hs = p.h || 0; const k = p.i + p.how; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
    const inst = (ge, mat, n) => { const im = new THREE.InstancedMesh(ge, o.mat ? o.mat(mat) : mat, Math.max(1, n)); im.frustumCulled = false; im.castShadow = cast; im.receiveShadow = true; im.count = n; gr.add(im); return im; };
    for (const [, ps] of groups){ const B = g(() => bake(ps[0].i, ps[0].how)); if (!B) continue; ims.push({ps, B, body:inst(B.body, PERSON, ps.length), legs:B.legs.map(ge => inst(ge, PERSON, ps.length))}); }
    const bags = list.filter(p => p.bag || p.how === 'pull'), trs = list.filter(p => p.how === 'push'), col = new THREE.Color();
    const cg = bags.length ? inst(caseGeo(), M('#ffffff', {vertexColors:true, roughness:.45}), bags.length) : null, tg = trs.length ? inst(TROLLEY(), M('#ffffff', {vertexColors:true, roughness:.5}), trs.length) : null;
    bags.forEach((p, i) => cg.setColorAt(i, col.set(CASES[(i * 3 + 1) % 8]))); trs.forEach((p, i) => tg.setColorAt(i, col.set(CASES[(i * 5 + 2) % 8]).lerp(_white, .25)));
    return {list, update(dt, T){
      for (const p of list) if (p.pts){ if (!p.L){ p.seg = p.pts.slice(1).map((q, j) => Math.hypot(q[0] - p.pts[j][0], q[1] - p.pts[j][1])); p.L = p.seg.reduce((a, c) => a + c, 0); } p.d += dt * p.sp; let d = p.d % p.L, j = 0; while (d > p.seg[j] && j < p.seg.length - 1){ d -= p.seg[j]; j++; } const a = p.pts[j], b = p.pts[j + 1], k = d / p.seg[j]; p.x = a[0] + (b[0] - a[0]) * k; p.z = a[1] + (b[1] - a[1]) * k; p.h = Math.atan2(b[0] - a[0], b[1] - a[1]); }
      for (const p of list) if (p.pts || p.walk) p.hs += Math.atan2(Math.sin(p.h - p.hs), Math.cos(p.h - p.hs)) * Math.min(1, dt * 5 + (dt ? 0 : 1)); else p.hs = p.h || 0;
      for (const G of ims){ G.ps.forEach((p, i) => { const mv = p.pts || p.walk, w = mv ? p.ph + p.d * 3.1 : 0;
          _pq.setFromEuler(_pe.set(mv ? .03 : 0, p.hs + (mv ? 0 : Math.sin(T * .35 + p.ph) * .16 * (p.how === 'idle' ? 1 : .3)), mv ? -Math.cos(w) * .07 : Math.sin(T * .8 + p.ph) * .025, 'YXZ')); _pm.compose(_pv.set(ox + p.x, (p.y || 0) - (mv ? Math.abs(Math.sin(w)) * .03 : 0), oz + p.z), _pq, _p1); G.body.setMatrixAt(i, _pm);
          G.legs.forEach((im, s) => { _pl.copy(_pm).multiply(G.B.hip[s]); if (mv) _pl.multiply(_pr.makeRotationX((s ? -1 : 1) * Math.sin(w) * .5)); im.setMatrixAt(i, _pl); }); }); G.body.instanceMatrix.needsUpdate = true; for (const im of G.legs) im.instanceMatrix.needsUpdate = true; }
      if (cg){ bags.forEach((p, i) => { const s = Math.sin(p.hs), c = Math.cos(p.hs), mv = p.how === 'pull', k = mv ? 1.35 : .1, e = mv ? -.55 : 1.25; _pq.setFromEuler(_pe.set(mv ? .52 : 0, p.hs, 0, 'YXZ')); _pm.compose(_pv.set(ox + p.x - s * k + c * e, p.y || 0, oz + p.z - c * k - s * e), _pq, _p1); cg.setMatrixAt(i, _pm); }); cg.instanceMatrix.needsUpdate = true; }
      if (tg){ trs.forEach((p, i) => { const s = Math.sin(p.hs), c = Math.cos(p.hs); _pq.setFromEuler(_pe.set(0, p.hs, 0)); _pm.compose(_pv.set(ox + p.x + s * 1.95, p.y || 0, oz + p.z + c * 1.95), _pq, _p1); tg.setMatrixAt(i, _pm); }); tg.instanceMatrix.needsUpdate = true; }
    }};
  }
  const _white = new THREE.Color(1, 1, 1);

  /* ================= the hall ================= */
  function build(){
    const K = XTrain.kit, gr = new THREE.Group(); gr.position.set(OX, 0, OZ); scene.add(gr); const low = LOW(), S = {gr, t:0, tick:[]};
    const A = K.kAtlas(2048, 1024), rg = paint(A), b = K.KB(), lit = K.KB();   /* b: things light falls on; lit: signs, screens, lamps and shop interiors that shine themselves */
    const add = (m, cast, recv) => { m.castShadow = !!cast; m.receiveShadow = !!recv; gr.add(m); return m; };
    const grid = (P, nx, ny, col) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) K.kQuad(b, P(i / nx, j / ny), P((i + 1) / nx, j / ny), P((i + 1) / nx, (j + 1) / ny), P(i / nx, (j + 1) / ny), col); };
    const wallZ = (z, x0, x1, y0, y1, dir, col) => grid((u, v) => [dir > 0 ? x0 + (x1 - x0) * u : x1 - (x1 - x0) * u, y0 + (y1 - y0) * v, z], Math.ceil((x1 - x0) / 1.6), Math.ceil((y1 - y0) / 1.3), col);
    const box = (x0, y0, z0, x1, y1, z1, c, s) => K.kBox(b, x0, y0, z0, x1, y1, z1, c, s);
    const STEEL = '#aeb4ba', DARK = '#33363c', STONE = '#e6e0d4', WOOD = '#8a5a34';

    /* walls: stone panels in the north and west, seams every 3 m */
    wallZ(Z0, X0, -4.6, 0, CEIL, 1, STONE); wallZ(Z0, 4.6, X1, 0, CEIL, 1, STONE); wallZ(Z0, -4.6, 4.6, 4.7, CEIL, 1, STONE);
    grid((u, v) => [X0, CEIL * v, Z1 - (Z1 - Z0) * u], 28, 8, STONE);
    for (let x = X0; x <= X1; x += 3) if (Math.abs(x) > 5) box(x - .03, 0, Z0, x + .03, CEIL, Z0 + .03, '#8d8272'); for (let z = Z0; z < Z1; z += 3) box(X0, 0, z - .03, X0 + .03, CEIL, z + .03, '#8d8272');
    for (const [x0, x1] of [[X0, -4.9], [4.9, X1]]) box(x0, 0, Z0, x1, .32, Z0 + .07, '#4b4740');
    /* customs: a dark portal, a bright passage behind frosted sliding doors */
    box(-5.1, 0, Z0, -4.5, 6.6, Z0 + .8, DARK); box(4.5, 0, Z0, 5.1, 6.6, Z0 + .8, DARK); box(-5.1, 4.4, Z0, 5.1, 6.6, Z0 + .8, DARK, '');
    K.kSign(lit, 'z', Z0 + .82, -4.6, 4.6, 4.72, 6.25, 1, rg.door, '#ffffff');
    K.kRoom(lit, -4.6, .01, Z0 - DEEP, 4.6, 4.4, Z0, '#c3c9cc', '#8f8d88', '#dfe3e4', 'pz'); K.kSign(lit, 'z', Z0 - DEEP + .05, -3.3, 3.3, 2.75, 3.8, 1, rg.green, '#ffffff'); K.kBox(lit, -1.7, .02, Z0 - DEEP + .02, 1.7, 2.6, Z0 - DEEP + .1, '#5d666c', ''); for (const x of [-2.6, 2.6]) K.kFlat(lit, x - .22, Z0 - DEEP + .2, x + .22, Z0 - .3, 4.36, '#ffffff'); for (const s of [-1, 1]){ K.kSign(lit, 'x', s * 4.59, Z0 - DEEP, Z0, 0, .3, -s, null, '#4b4f54'); K.kSign(lit, 'x', s * 4.59, Z0 - DEEP, Z0, 3.95, 4.05, -s, null, '#ffffff'); } for (let k = 0; k < 8; k++) K.kSign(lit, 'x', -4.58, Z0 - DEEP + .6 + k * 2.1, Z0 - DEEP + 2.1 + k * 2.1, 1.2, 3.2, 1, null, k % 2 ? '#2f6fb0' : '#e8a13a');
    { const fg = tex(64, 256, (c, w, h) => { const G = c.createLinearGradient(0, 0, 0, h); G.addColorStop(0, 'rgba(214,230,236,.72)'); G.addColorStop(.62, 'rgba(206,224,232,.66)'); G.addColorStop(.8, 'rgba(210,228,236,.3)'); G.addColorStop(1, 'rgba(210,228,236,.2)'); c.fillStyle = G; c.fillRect(0, 0, w, h); }), fm = new THREE.MeshBasicMaterial({map:fg, transparent:true, depthWrite:false, side:THREE.DoubleSide});
      S.leaf = [-1, 1].map(s => { const l = new THREE.Group(), gl = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.3), fm), fr = K.KB(); K.kBox(fr, -2.25, 0, -.05, 2.25, .16, .05, STEEL, ''); K.kBox(fr, -2.25, 4.14, -.05, 2.25, 4.3, .05, STEEL, ''); K.kBox(fr, s * 2.25 - s * .12, 0, -.05, s * 2.25, 4.3, .05, STEEL, ''); K.kBox(fr, -s * 2.25, 0, -.05, -s * 2.25 + s * .1, 4.3, .05, STEEL, ''); gl.position.y = 2.15; l.add(gl, new THREE.Mesh(K.kGeo(fr), M('#ffffff', {vertexColors:true, roughness:.4}))); l.position.set(s * 2.25, 0, Z0 + .25); l.userData.s = s; gr.add(l); return l; }); }
    S.doors = k => { for (const l of S.leaf) l.position.x = l.userData.s * (2.25 + 4.1 * k); };
    /* on the north wall: the arrivals board to one side, the welcome picture to the other */
    for (const [x0, x1, r] of [[-20.5, -8, 'fids'], [8, 20.5, 'wel']]){ box(x0 - .25, 2.6, Z0, x1 + .25, 8.6, Z0 + .35, DARK, ''); K.kSign(lit, 'z', Z0 + .37, x0, x1, 2.85, 8.35, 1, rg[r], '#ffffff'); }

    /* the ceiling: dark slats with round lamps, a coffer band round the edge */
    { const t = tex(64, 64, (c, w) => { c.fillStyle = '#6d5a48'; c.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++){ c.fillStyle = '#17120e'; c.fillRect(0, i * 16, w, 6); c.fillStyle = '#92785e'; c.fillRect(0, i * 16 + 6, w, 1.5); } }, [1, 1]);
      const cb = K.KB(), nx = 44, nz = 30, P = (i, j) => [X0 + (X1 - X0) * i / nx, CEIL, Z0 + (Z1 - Z0) * j / nz]; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) K.kQuad(cb, P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), '#ffffff');
      const q = K.kGeo(cb), p = q.attributes.position, uv = q.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.4, p.getZ(i) / 2.4); bakeGeo(q); { const c = q.attributes.color; for (let i = 0; i < c.count; i++){ const k = .85 + .9 * Math.exp(-(X1 - p.getX(i)) / 11); c.setXYZ(i, c.getX(i) * k * 1.15, c.getY(i) * k * 1.12, c.getZ(i) * k * 1.1); } }
      add(new THREE.Mesh(q, new THREE.MeshStandardMaterial({map:t, vertexColors:true, roughness:.8})));
      add(new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 2, .3, Z1 - Z0 + 2).translate(0, CEIL + .4, (Z0 + Z1) / 2), M('#6a6660')), true); }
    { const im = new THREE.InstancedMesh(new THREE.CircleGeometry(.42, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({color:'#fff3d6'}), LAMPS.length), m = new THREE.Matrix4(), ring = new THREE.InstancedMesh(new THREE.RingGeometry(.42, .56, 20).rotateX(Math.PI / 2), M('#2a241e'), LAMPS.length); LAMPS.forEach((l, i) => { const s = l[3] < 1 ? .55 : 1; m.makeScale(s, 1, s).setPosition(l[0], l[1] + .06, l[2]); im.setMatrixAt(i, m); ring.setMatrixAt(i, m); }); im.frustumCulled = ring.frustumCulled = false; add(im); add(ring); }

    /* the east wall: glass from floor to ceiling */
    for (let z = Z0; z <= Z1 + .1; z += 3.14) box(X1 - .1, 0, z - .1, X1 + .22, CEIL, z + .1, '#3d434b'); for (const y of [0, 3.7, 7.1, CEIL - .2]) box(X1 - .06, y, Z0, X1 + .16, y + .16, Z1, '#3d434b', '');
    { const gl = new THREE.Mesh(new THREE.PlaneGeometry(Z1 - Z0, CEIL), new THREE.MeshBasicMaterial({color:'#cfe6f2', transparent:true, opacity:.1, depthWrite:false, side:THREE.DoubleSide})); gl.rotation.y = -Math.PI / 2; gl.position.set(X1, CEIL / 2, (Z0 + Z1) / 2); gr.add(gl); }
    /* round stone columns with steel bands */
    const COLS = []; for (const x of [-26, -12.5, 12.5, 26]) for (const z of [-7.5, 9.5]) COLS.push([x, z]);
    { const l = []; for (const [x, z] of COLS){ l.push(geoTint(new THREE.CylinderGeometry(.85, .85, CEIL, 28, 12, true).translate(x, CEIL / 2, z), '#efe8da')); for (const [y, h, r, c] of [[.25, .5, .9, '#565a60'], [3.4, .08, .88, '#9a9fa5'], [6.8, .08, .88, '#9a9fa5'], [CEIL - .3, .6, 1.05, '#565a60']]) l.push(geoTint(new THREE.CylinderGeometry(r, r, h, 28, 1, false).translate(x, y, z), c)); }
      add(new THREE.Mesh(bakeGeo(geoMerge(l)), M('#ffffff', {vertexColors:true, roughness:.45})), true, true); }

    /* the south: shops below, a gallery with a glass balustrade and more shops above */
    box(X0, MEZ - .3, MZ, X1, MEZ, Z1, '#cfc4b0', ''); box(X0, MEZ - .5, MZ - .12, X1, MEZ + .12, MZ, '#5b5f66', ''); K.kSign(lit, 'z', MZ - .13, X0, X1, MEZ - .44, MEZ - .36, -1, null, '#ffe2ac');
    const shops = [['kopi', -27], ['buku', -14.4], ['duit', -1.8], ['sim', 10.8], ['buah', 23.4]], W = 11.4;
    for (const up of [0, 1]) shops.forEach(([k0, x0], i) => { const k = up ? shops[(i + 2) % 5][0] : k0, y = up ? MEZ : 0, H = up ? CEIL - MEZ : MEZ - .3, z = 22.6, a = Math.max(X0, x0 - W / 2), e = Math.min(X1, x0 + W / 2);
      K.kRoom(lit, a, y + .02, z, e, y + 3.5, Z1 - .2, '#e6bf86', '#9c7850', '#fff0cf', 'nz pz'); K.kSign(lit, 'z', Z1 - .22, a, e, y, y + 3.5, -1, rg[k + 'B'], '#ffffff'); K.kSign(lit, 'z', z - .12, a, e, y + 3.42, y + 4.5, -1, rg[k + 'S'], '#ffffff'); box(a, y + 3.4, z - .1, e, y + H, z, '#8d8272', '');
      box(a - .5, y, z - .25, a + .1, y + H, Z1, '#b9ab94', ''); if (i === 4) box(e - .1, y, z - .25, X1, y + H, Z1, '#b9ab94', '');
      if (k !== 'buku'){ box(a + 1.2, y, z + .3, e - 1.4, y + 1.15, z + 1.1, k === 'kopi' ? WOOD : k === 'buah' ? '#6f8f4a' : '#e8e4dc', ''); K.kBox(lit, a + 1.1, y + 1.15, z + .22, e - 1.3, y + 1.22, z + 1.18, '#fff4dc', ''); } else for (const q of [2.5, 6]) box(a + q, y, z + .5, a + q + 2.2, y + 1.1, z + 1.3, WOOD, ''); });
    { const gl = K.KB(); K.kBox(gl, X0, MEZ + .1, MZ + .05, X1, MEZ + 1.35, MZ + .09, '#ffffff', ''); gr.add(Object.assign(new THREE.Mesh(K.kGeo(gl), new THREE.MeshBasicMaterial({color:'#bfe0e6', transparent:true, opacity:.2, depthWrite:false})), {renderOrder:2})); box(X0, MEZ + 1.35, MZ, X1, MEZ + 1.45, MZ + .14, '#cfd4d8', ''); for (let x = X0; x < X1; x += 2.8) box(x - .03, MEZ, MZ + .02, x + .03, MEZ + 1.36, MZ + .12, STEEL, ''); }
    /* a pair of escalators up to it */
    for (const z of [13.1, 15]){ const x0 = 15, x1 = 24.5, n = 22, s = (x1 - x0) / n; for (let i = 0; i < n; i++) box(x0 + i * s, Math.max(0, MEZ * i / n - .5), z - .55, x0 + (i + 1) * s, MEZ * (i + 1) / n, z + .55, i % 2 ? '#5c6067' : '#747981', '');
      for (const o of [-.68, .68]){ K.kQuad(b, [x0 - .6, 0, z + o + .07], [x1, MEZ - .4, z + o + .07], [x1, MEZ + .45, z + o + .07], [x0 - .6, .5, z + o + .07], '#c4c9ce'); K.kQuad(b, [x1, MEZ - .4, z + o - .07], [x0 - .6, 0, z + o - .07], [x0 - .6, .5, z + o - .07], [x1, MEZ + .45, z + o - .07], '#c4c9ce'); const l = Math.hypot(x1 - x0 + .6, MEZ), r = new THREE.Mesh(new THREE.BoxGeometry(l + .5, .12, .16), M('#17181b', {roughness:.5})); r.position.set((x0 + x1 - .6) / 2, MEZ / 2 + 1.05, z + o); r.rotation.z = Math.atan2(MEZ, x1 - x0 + .6); add(r, true); } }
    box(24.4, MEZ - .3, 12.2, 28.5, MEZ, MZ, '#cfc4b0', '');

    /* belt 5: a stadium ring of plates, cases riding round, the number on a post */
    { const cx = -23, cz = 1.5, L = 5, r = 2.5, path = d => { const a = 2 * L, c = Math.PI * r, P = 2 * (a + c); d = ((d % P) + P) % P; if (d < a) return [cx + r, cz - L + d, 0]; d -= a; if (d < c){ const t = d / r; return [cx + Math.cos(t) * r, cz + L + Math.sin(t) * r, -t]; } d -= c; if (d < a) return [cx - r, cz + L - d, Math.PI]; d -= a; const t = d / r; return [cx - Math.cos(t) * r, cz - L - Math.sin(t) * r, Math.PI - t]; }, P = 2 * (2 * L + Math.PI * r);
      const ring = (r0, r1, y0, y1, col, top) => { const n = 40, pt = (i, rr) => { const t = i / n * Math.PI * 2, s = Math.sin(t); return [cx + Math.cos(t) * rr, cz + (s >= 0 ? L : -L) + s * rr]; }; for (let i = 0; i < n; i++){ const o0 = pt(i, r1), o1 = pt(i + 1, r1), i0 = pt(i, r0), i1 = pt(i + 1, r0); K.kUp(b, [i0[0], y1, i0[1]], [i1[0], y1, i1[1]], [o1[0], y1, o1[1]], [o0[0], y1, o0[1]], top); K.kQuad(b, [o1[0], y0, o1[1]], [o0[0], y0, o0[1]], [o0[0], y1, o0[1]], [o1[0], y1, o1[1]], col); K.kQuad(b, [i0[0], y0, i0[1]], [i1[0], y0, i1[1]], [i1[0], y1, i1[1]], [i0[0], y1, i0[1]], col); } };
      ring(3.25, 3.5, 0, .72, '#c3c8cd', '#dfe3e6'); ring(1.75, 3.25, 0, .6, '#2a2c31', '#2a2c31'); ring(1.5, 1.75, 0, .95, '#c3c8cd', '#dfe3e6'); ring(0, 1.5, 0, .9, '#7d828a', '#8f959c');
      const n = 44, pl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.42, .03, P / n * .93), M('#1a1b1f', {roughness:.55}), n), cs = caseGeo(); cs.rotateX(Math.PI / 2); cs.translate(0, .2, -.55); const nb = low ? 8 : 13, bg = new THREE.InstancedMesh(cs, M('#ffffff', {vertexColors:true, roughness:.5}), nb), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1); pl.frustumCulled = bg.frustumCulled = false; add(pl, false, true); add(bg, true, true); for (let i = 0; i < nb; i++) bg.setColorAt(i, new THREE.Color(CASES[i % 8]));
      let d = 0; S.tick.push(dt => { d += dt * .55; for (let i = 0; i < n; i++){ const [x, z, h] = path(d + i / n * P); m.compose(v.set(x, .62, z), q.setFromEuler(e.set(0, h, 0)), one); pl.setMatrixAt(i, m); } for (let i = 0; i < nb; i++){ const [x, z, h] = path(d + (i + .35 * Math.sin(i * 9.1)) / nb * P); m.compose(v.set(x, .64, z), q.setFromEuler(e.set(0, h + 1.57 + Math.sin(i * 5.3) * .5, 0)), one); bg.setMatrixAt(i, m); } pl.instanceMatrix.needsUpdate = bg.instanceMatrix.needsUpdate = true; });
      box(cx - .12, .9, cz - .12, cx + .12, 4.6, cz + .12, STEEL); box(cx - 1.1, 3.4, cz - .14, cx + 1.1, 5.6, cz + .14, DARK, ''); for (const s of [1, -1]) K.kSign(lit, 'z', cz + s * .16, cx - 1, cx + 1, 3.5, 5.5, s, rg.five, '#ffffff'); }

    /* hanging signs, both faces */
    const hang = (x, y, z, w, h, r, ax) => { if (ax === 'x'){ box(x - .12, y, z - w / 2 - .08, x + .12, y + h, z + w / 2 + .08, '#23262c', ''); for (const s of [1, -1]) K.kSign(lit, 'x', x + s * .13, z - w / 2, z + w / 2, y + .06, y + h - .06, s, r, '#ffffff'); for (const o of [-w * .35, w * .35]) box(x - .03, y + h, z + o - .03, x + .03, CEIL, z + o + .03, '#23262c'); } else { box(x - w / 2 - .08, y, z - .12, x + w / 2 + .08, y + h, z + .12, '#23262c', ''); for (const s of [1, -1]) K.kSign(lit, 'z', z + s * .13, x - w / 2, x + w / 2, y + .06, y + h - .06, s, r, '#ffffff'); for (const o of [-w * .35, w * .35]) box(x + o - .03, y + h, z - .03, x + o + .03, CEIL, z + .03, '#23262c'); } };
    hang(16, 5.7, -1, 7.4, 1.32, rg.exit); hang(-14.5, 5.7, 3, 7.4, 1.32, rg.ways);
    /* the rails that lead people out from the doors */
    for (const s of [-1, 1]){ const pts = [[4.9, -16.2], [5.4, -12.4], [6.2, -8.6], [7.6, -5]]; pts.forEach(([x, z], i) => { box(s * x - .06, 0, z - .06, s * x + .06, 1.12, z + .06, '#d5d9dd', ''); box(s * x - .2, 0, z - .2, s * x + .2, .05, z + .2, '#8c9197', ''); if (i){ const [px, pz] = pts[i - 1], l = Math.hypot(x - px, z - pz); for (const y of [1.08, .55]){ const r = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, l, 8).rotateX(Math.PI / 2), M('#cfd4d8', {roughness:.3})); r.position.set(s * (x + px) / 2, y, (z + pz) / 2); r.rotation.y = Math.atan2(s * (x - px), z - pz); add(r, true); } } }); }
    /* seats in rows, stands of trolleys, bins */
    const seats = []; for (const z of [2.2, 3.7]) for (let i = 0; i < 6; i++){ const x = 17 + i * 1.5, f = z < 3 ? -1 : 1; box(x, .62, z - .55, x + 1.36, .76, z + .55, '#2d4f86', ''); box(x, .76, z - f * .55 - .06, x + 1.36, 1.6, z - f * .55 + .06, '#2d4f86', ''); seats.push([x + .68, z, f]); } box(17, .3, 2.1, 26, .62, 2.3, STEEL, ''); box(17, .3, 3.6, 26, .62, 3.8, STEEL, ''); for (const x of [17.4, 21.4, 25.4]) for (const z of [2.2, 3.7]) box(x, 0, z - .4, x + .1, .32, z + .4, STEEL, '');
    for (let i = 0; i < 7; i++){ const x = 11 + i * .5, z = -15.8; box(x, .2, z - .5, x + .9, .27, z + .5, '#c9ced2', ''); for (const o of [-.48, .44]) box(x, .27, z + o, x + .05, 1.25, z + o + .05, '#c9ced2', ''); box(x, 1.2, z - .5, x + .06, 1.28, z + .5, '#c0282d', ''); }
    for (const [x, z] of [[-10.6, -7.2], [10.6, 10.2]]){ box(x - .4, 0, z - .3, x + .4, 1.2, z + .3, '#5e646b', ''); box(x - .28, .85, z - .32, x + .28, 1.02, z + .32, '#15171a', ''); }
    /* planters: long bent leaves */
    { const l = [], rr = mkRng(12); for (const [x, z, s] of [[-10.2, 9.6, 1.15], [14.9, -7.4, 1.1], [29, 8.4, 1.35], [30.5, -13.5, 1.5], [-30.5, -13.6, 1.4], [9.8, 14.6, 1]]){
        plant(l, x, z, s, {n:low ? 14 : 26, rr}); }
      const ge = geoMerge(l.map(x => x.index ? x.toNonIndexed() : x)); add(new THREE.Mesh(bakeGeo(ge), M('#ffffff', {vertexColors:true, roughness:.7, side:THREE.DoubleSide})), true, true); }

    /* the kerb outside: road, canopy edge, palms, the campus bus and two cars waiting */
    { const o = K.KB(); K.kFlat(o, X1 + .2, -80, X1 + 6, 90, .0, '#b9b2a6'); K.kFlat(o, X1 + 6, -80, X1 + 20, 90, -.12, '#54575c'); for (let z = -78; z < 90; z += 6) K.kFlat(o, X1 + 12.9, z, X1 + 13.1, z + 3, -.1, '#e9e6da'); K.kFlat(o, X1 + 20, -160, X1 + 260, 170, -.1, '#6f9a4a'); K.kBox(o, X1 + 20, -.1, -80, X1 + 20.6, .25, 90, '#d6d0c4'); K.kBox(o, X1 + 22, 0, -80, X1 + 24, 1.1, 90, '#447a36');
      add(new THREE.Mesh(K.kGeo(o), M('#ffffff', {vertexColors:true, roughness:.95})), false, true);
      if (typeof oilPalmGeo !== 'undefined'){ oilPalmGeo.userData.keep = true; const n = low ? 14 : 34, im = new THREE.InstancedMesh(oilPalmGeo, new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.85}), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), rr = mkRng(5); for (let i = 0; i < n; i++){ const s = .8 + rr() * .4; m.compose(new THREE.Vector3(X1 + 27 + rr() * 60, 0, -50 + i / n * 110 + rr() * 5), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr() * 6.28), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, m); } im.frustumCulled = false; add(im); }
      const park = (f, x, z) => g(() => { const s = cars.find(f); if (!s) return; const c = s.root.clone(); c.traverse(o => { o.userData.shared = true; }); c.visible = true; c.position.set(x, -.12, z); c.rotation.set(0, 0, 0); gr.add(c); }); park(c => c.kind === 'bus', X1 + 9, 2); park(c => c.kind === 'sedan', X1 + 9, -11); park(c => c.kind === 'myvi', X1 + 9, 14); }

    add(new THREE.Mesh(bakeGeo(K.kGeo(b)), new THREE.MeshStandardMaterial({vertexColors:true, roughness:.6})), true, true);
    add(new THREE.Mesh(K.kGeo(lit), new THREE.MeshBasicMaterial({vertexColors:true, map:A.tex})));

    /* the floor: speckled granite, light pools and contact shade from a baked picture, the mirror on top */
    { const f = polished(gr, {x0:X0, x1:X1, z0:Z0, z1:Z1, light:lightAt, res:4, shade(x, z){ let k = 1; for (const [cx, cz] of COLS){ const d = Math.hypot(x - cx, z - cz) - .9; k *= 1 - .5 * Math.exp(-Math.max(0, d) / .55); }
        const dz = Math.max(0, Math.abs(z - 1.5) - 5), d = Math.hypot(x + 23, dz) - 3.5; k *= 1 - .45 * Math.exp(-Math.max(0, d) / .7); k *= 1 - .4 * Math.exp(-(z - Z0) / .8) * (Math.abs(x) > 5 ? 1 : 0); k *= 1 - .4 * Math.exp(-(x - X0) / .8); return Math.abs(Math.abs(x) - 9.2) < .28 ? k * .55 : k; }});
      S.floor = f.mesh; S.hide = f.hide; }

    /* sunlight in the air, from the glass down along the sun (S.sun is the direction towards it) */
    { S.sun = new THREE.Vector3(.84, .4, .36).normalize(); const t = tex(8, 64, (c, w, h) => { const G = c.createLinearGradient(0, 0, 0, h); G.addColorStop(0, 'rgba(255,255,255,.0)'); G.addColorStop(.06, 'rgba(255,255,255,1)'); G.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = G; c.fillRect(0, 0, w, h); }), p = [], uv = [], D = S.sun.clone().multiplyScalar(-24);
      for (let k = 0; k < 7; k++) for (const o of [.5, 1.3, 2.1]){ const z = -14 + k * 5.6 + o; const a = [X1 - .3, 1, z], c2 = [X1 - .3, CEIL - .3, z], e = [c2[0] + D.x, c2[1] + D.y, c2[2] + D.z], f = [a[0] + D.x, a[1] + D.y, a[2] + D.z]; p.push(...a, ...f, ...e, ...a, ...e, ...c2); uv.push(0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const m = new THREE.Mesh(ge, new THREE.MeshBasicMaterial({map:t, color:'#ffe2b0', transparent:true, opacity:.055, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide, fog:false})); m.renderOrder = 5; m.frustumCulled = false; gr.add(m); if (!low) S.hide.push(m); else m.visible = false; S.shafts = m; }

    /* ---------- the crowd ---------- */
    { const list = [], few = low || TOUCH, put = (i, how, x, z, h, o) => list.push(Object.assign({i, how, x, z, h, ph:Math.random() * 6}, o)), PI = Math.PI;
      for (const [i, x, z, h] of [[0, -18.6, -1, -PI / 2], [3, -18.7, 3.4, -PI / 2 - .3], [1, -27.6, 4, PI / 2], [2, -23.4, 10.6, PI], [4, -18.8, 6.4, -1.9]]) put(i, 'idle', x, z, h);              /* round the belt */
      for (const [i, x, z, h] of [[4, -25.6, 21, 0], [1, -2.6, 21.3, .1], [2, -.6, 21.2, -.1], [0, 12, 21.2, .1], [5, 22.4, 20.8, 0]]) put(i, 'idle', x, z, h);                                      /* at the counters */
      [[1, 's', 1], [2, 's', 0], [3, 's', 7], [4, 's', 9], [0, 's', 4]].slice(0, few ? 2 : 5).forEach(([i, , k]) => { const s = seats[k]; put(i, 'sit', s[0], s[1], s[2] > 0 ? 0 : PI, {y:-.02}); });
      [[2, -11.4, -4.6, 2, 0], [4, -11.6, -7.4, 1.7, 2], [1, 8.8, -6.2, -1.9, 1], [0, 7.6, -9.8, -1.6, 3], [3, 7.4, -13, -1.5, -1], [5, -11.4, -11.6, 1.4, -1]].forEach(([i, x, z, h, s]) => put(i, s < 0 ? 'idle' : 'hold', x, z, h, {sign:s}));   /* waiting at the rails */
      for (const [i, x, z, h] of [[1, -20, 18.3, PI], [3, 4, 18.2, PI + .3], [2, 5.6, 18.2, PI - .3]]) put(i, 'idle', x, z, h, {y:MEZ});                                                              /* leaning on the gallery */
const walk = [[0, [[29, -4.6], [14.2, -4.2], [14.4, 11.6], [30, 11.2]], 2.1], [5, [[30, 6.6], [-9, 6], [-12, 11.6], [14, 15.8], [29, 9.6]], 1.8], [2, [[-15.5, 12.4], [8, 9], [8.6, 16.4], [-15, 15.6]], 1.9], [4, [[31, -10.4], [15.6, -11.4], [15.6, -2.6], [30, -1]], 2], [3, [[-28.5, 14.4], [9.6, 18.8], [-27, 18.9]], 1.7], [1, [[-14.6, -13], [-14.8, 14], [-17, 13.6], [-16.6, -13]], 1.8]].map(w => { w[1].push(w[1][0]); return w; }).slice(0, few ? 3 : 6);
      for (const [i, pts, sp] of walk) for (let k = 0; k < (few ? 1 : 2); k++) put((i + k * 3) % 6, 'pull', pts[0][0], pts[0][1], 0, {pts, sp, d:(k * .5 + .12 + Math.random() * .2) * 80});
      for (const p of list) if (p.how === 'idle' && !p.y && p.z > 12) p.bag = 1;
      const sg = K.KB(); for (const p of list) if (p.sign >= 0){ const r = rg['p' + p.sign], c = Math.cos(p.h), s = Math.sin(p.h), P = (u, y, f) => [p.x + c * u + s * f, y, p.z - s * u + c * f]; K.kQuad(sg, P(-.62, 1.16, 1.08), P(.62, 1.16, 1.08), P(.62, 1.98, 1.02), P(-.62, 1.98, 1.02), '#e8e8e8', r); K.kQuad(sg, P(.62, 1.16, 1.06), P(-.62, 1.16, 1.06), P(-.62, 1.98, 1), P(.62, 1.98, 1), '#cfcac0'); }
      add(new THREE.Mesh(K.kGeo(sg), new THREE.MeshBasicMaterial({vertexColors:true, map:A.tex})), true); const C = people(gr, list); S.people = list; S.tick.push(dt => C.update(dt, S.t)); }

    S.at = (x, z) => [OX + x, OZ + z]; S.update = dt => { S.t += dt; for (const f of S.tick) f(dt); }; S.doors(0); S.update(0);
    return S;
  }
  /* the sky for the hall: the sun low in the east so it reaches far in; without shadows (流畅) hardly any sun, or it would light the whole room */
  function sky(preset, base){ const sh = XQ.cfg.shadow > 0, p = preset(base, base, 0, {fn:120, ff:900, win:0, lamp:0, stars:0, moon:0, hi:.92, si:sh ? 2.2 : .12, glow:1.2}); p.hs.set('#fff4e6'); p.hg.set('#d2c8ba'); p.sc.set('#ffdca6'); p.d.set(.84, .4, .36).normalize(); return p; }
  /* make one of the people ready, so the hall itself opens faster: called now and then during the shots before it */
  function warm(){ for (const how of ['idle', 'pull', 'hold', 'sit']) for (const i of LOW() || TOUCH ? FEW[how] : how === 'sit' ? [0, 2, 3, 4] : [0, 1, 2, 3, 4, 5]) if (!bakeCache.has(i + how)){ g(() => bake(i, how)); return true; } return false; }
  window.XHall = {warm, lightOf, bakeGeo, cook, polished, people, paint, sign, pic, tex, shopOn, SHOPS, welcome, plant, build, sky, OX, OZ, bake, caseGeo, CASES};
})();
