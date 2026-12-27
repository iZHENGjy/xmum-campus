/* XMUM 校园漫游 · 奶娃衣橱和喷漆：皮肤、身形、服饰、配件的目录与穿戴（nwDress），车漆和贴花（carPaint）。
   商店界面、存档和成就在 js/88-wardrobe-ui.js。只用游戏里的 RM，不接真钱。 */
'use strict';
NW_SHAPES.chubby = {w:1.16, belly:.34, s:.96};
NW_SHAPES.slim = {w:.86, belly:.1, s:1.07};
NW_SHAPES.big = {w:1.08, belly:.26, s:1.2};

/* ---------- shared canvas textures (built once; .keep stops js/net.js disposing them with a ghost) ---------- */
const wdTexCache = {};
function wdTex(key, w, h, draw, noWrap){
  if (wdTexCache[key]) return wdTexCache[key];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO; if (!noWrap) t.wrapS = THREE.RepeatWrapping; t.keep = true;
  t.redraw = () => { draw(cv.getContext('2d'), w, h); t.needsUpdate = true; };
  return wdTexCache[key] = t;
}
const wdRng = mkRng(7171);
function wdStars(g, w, h, n, big){
  for (let i = 0; i < n; i++){
    const x = wdRng() * w, y = wdRng() * h, r = wdRng() < .08 ? (big || 1.6) : .5 + wdRng() * .7;
    g.fillStyle = `rgba(255,255,255,${.55 + wdRng() * .45})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
}
function wdNebula(g, w, h, bg, blobs){
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (const [x, y, r, c] of blobs){ for (const dx of [-w, 0, w]){ const gr = g.createRadialGradient(x * w + dx, y * h, 0, x * w + dx, y * h, r * w); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); } }
}
/* XMUM 校徽 badge: drawn here; if assets/xmum-crest.png exists (the official crest, square, transparent corners) it is used instead */
let wdCrestImg = null, wdCrestTried = false;
function wdCrestLoad(){
  if (wdCrestTried) return; wdCrestTried = true;
  const im = new Image(); im.onload = () => { wdCrestImg = im; for (const k of ['crestBody', 'crestBelly']) if (wdTexCache[k]) wdTexCache[k].redraw(); }; im.src = 'assets/xmum-crest.png';
}
function wdArcText(g, txt, r, step, top, font){
  g.font = font; const chars = [...txt], st = top ? step : -step;
  chars.forEach((ch, i) => { const a = (i - (chars.length - 1) / 2) * st; g.save(); g.rotate(a); g.translate(0, top ? -r : r); g.fillText(ch, 0, 0); g.restore(); });
}
function wdStar8(g, x, y, r){
  g.beginPath(); for (let i = 0; i < 16; i++){ const a = i / 16 * Math.PI * 2, rr = i % 2 ? r * .42 : r; g.lineTo(x + Math.sin(a) * rr, y - Math.cos(a) * rr); } g.closePath(); g.fill();
}
/* drawn after the crest the owner sent: blue double ring, 廈門大學 over the top (read right to left), UNIVERSITAS AMOIENSIS under it,
   eight-point stars either side, a shield with the gate tower and the 止於至善 ribbon in the middle */
function wdCrest(g, cx, cy, rx, ry){
  g.save(); g.translate(cx, cy); g.scale(rx / 100, ry / 100);
  g.fillStyle = '#fbfcfe'; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill();
  if (wdCrestImg){ g.save(); g.beginPath(); g.arc(0, 0, 97, 0, 7); g.clip(); g.drawImage(wdCrestImg, -97, -97, 194, 194); g.restore(); g.restore(); return; }
  const B = '#1d3f8f'; g.strokeStyle = B; g.fillStyle = B; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 95, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 61, 0, 7); g.stroke();
  wdArcText(g, '學大門廈', 78, .5, true, '900 27px "Noto Serif SC","Songti SC",serif');
  wdArcText(g, 'UNIVERSITAS AMOIENSIS', 79, .118, false, '800 16px Arial,sans-serif');
  wdStar8(g, -78, 0, 10); wdStar8(g, 78, 0, 10);
  /* shield */
  g.lineWidth = 2.5; g.beginPath(); g.moveTo(-30, -40); g.lineTo(30, -40); g.lineTo(30, 4); g.quadraticCurveTo(30, 28, 0, 38); g.quadraticCurveTo(-30, 28, -30, 4); g.closePath(); g.stroke();
  /* gate tower: two wings, a taller middle with battlements, an arched gate */
  g.fillRect(-22, -14, 44, 26); g.fillRect(-12, -26, 24, 12);
  for (const [x0, y0, n] of [[-22, -18, 5], [-12, -30, 3]]) for (let i = 0; i < n; i++) g.fillRect(x0 + i * (n === 5 ? 9.4 : 8.4), y0, 5, 4.5);
  g.fillStyle = '#fbfcfe'; g.beginPath(); g.moveTo(-7, 12); g.lineTo(-7, 0); g.arc(0, 0, 7, Math.PI, 0); g.lineTo(7, 12); g.closePath(); g.fill();
  for (const x of [-17, 13]) g.fillRect(x, -8, 4, 6); g.fillRect(-3, -22, 6, 5);
  /* motto ribbon */
  g.fillStyle = '#fbfcfe'; g.strokeStyle = B; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-40, 22); g.quadraticCurveTo(0, 32, 40, 22); g.lineTo(38, 36); g.quadraticCurveTo(0, 46, -38, 36); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = B; g.font = '700 10px "Noto Serif SC","Songti SC",serif'; g.fillText('善 至 於 止', 0, 33);
  g.restore();
}
const WD_TEX = {
  crestBody:() => { wdCrestLoad(); return wdTex('crestBody', 512, 256, (g, w, h) => {
    g.fillStyle = '#3c80e0'; g.fillRect(0, 0, w, h);
    const ry = 23, rx = ry * 1.75;   /* the lathe stretches u about 1.75x more than v round the belly */
    for (const [u, v] of [[.5, .45], [.3, .58], [.7, .58], [.38, .26], [.62, .26], [.12, .66], [.88, .66], [.5, .78]]) wdCrest(g, u * w, (1 - v) * h, rx * (v > .7 ? .8 : 1), ry);
  }); },
  crestBelly:() => { wdCrestLoad(); return wdTex('crestBelly', 256, 256, (g, w, h) => {
    g.fillStyle = '#a9d0f2'; g.fillRect(0, 0, w, h); wdCrest(g, w / 2, h * .54, 68, 100);
  }, true); },
  rainbow:() => wdTex('rainbow', 128, 128, (g, w, h) => {
    const im = g.createImageData(w, h), c = new THREE.Color();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
      c.setHSL(((1 - y / h) * .78 + Math.sin(x / w * Math.PI * 2) * .06 + 1) % 1, .85, .58); const i = (y * w + x) * 4;
      im.data[i] = c.r * 255; im.data[i + 1] = c.g * 255; im.data[i + 2] = c.b * 255; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }),
  galaxy:() => wdTex('galaxy', 256, 256, (g, w, h) => {
    wdNebula(g, w, h, '#151a4d', [[.2, .3, .3, 'rgba(122,70,200,.55)'], [.7, .6, .35, 'rgba(40,110,210,.5)'], [.45, .85, .25, 'rgba(190,80,190,.35)'], [.9, .15, .2, 'rgba(70,160,230,.4)']]);
    wdStars(g, w, h, 260, 2.2);
  }),
  galaxyGlow:() => wdTex('galaxyGlow', 256, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); wdStars(g, w, h, 90, 2); }),
  melon:() => wdTex('melon', 256, 128, (g, w, h) => {
    g.fillStyle = '#2d6a29'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#93c75f';
    for (let k = 0; k < 9; k++){
      const x0 = (k + .5) * w / 9; g.beginPath();
      for (let y = 0; y <= h; y += 4) g.lineTo(x0 + Math.sin(y * .18 + k) * 4 + 7 + Math.sin(y * .5 + k * 3) * 1.6, y);
      for (let y = h; y >= 0; y -= 4) g.lineTo(x0 + Math.sin(y * .18 + k) * 4 - 7 - Math.sin(y * .43 + k) * 1.6, y);
      g.fill();
    }
    g.fillStyle = '#e9efc4'; g.fillRect(0, h - 7, w, 7); g.fillStyle = '#d9584a'; g.fillRect(0, h - 3, w, 3);   /* the cut edge: pale rind, a line of red */
  }),
  pineapple:() => wdTex('pineapple', 256, 128, (g, w, h) => {
    g.fillStyle = '#c99a2e'; g.fillRect(0, 0, w, h);
    const n = 12, rows = 7, cw = w / n, ch = (h - 8) / rows;
    for (let r = 0; r < rows; r++) for (let k = 0; k <= n; k++){
      const x = k * cw + (r % 2 ? cw / 2 : 0), y = r * ch + ch / 2;
      g.fillStyle = r % 2 ? '#e0b445' : '#d9ab3c'; g.beginPath(); g.moveTo(x, y - ch * .62); g.lineTo(x + cw * .55, y); g.lineTo(x, y + ch * .62); g.lineTo(x - cw * .55, y); g.closePath(); g.fill();
      g.strokeStyle = '#8a6420'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = '#6b4a17'; g.beginPath(); g.moveTo(x - 3, y + 2); g.lineTo(x, y - 6); g.lineTo(x + 3, y + 2); g.fill();
    }
    g.fillStyle = '#f2df98'; g.fillRect(0, h - 8, w, 8);
  }),
  robe:() => wdTex('robe', 128, 128, (g, w, h) => {
    g.fillStyle = '#17140f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c99b3d'; g.lineWidth = 2;
    for (let y = 8; y < h; y += 16) for (let x = 0; x <= w; x += 16){ const xx = x + (y / 16 % 2 ? 8 : 0); g.beginPath(); g.moveTo(xx, y - 6); g.quadraticCurveTo(xx + 7, y, xx, y + 6); g.quadraticCurveTo(xx - 7, y, xx, y - 6); g.stroke(); }
  }),
  blank:() => wdTex('blank', 2, 2, g => { g.clearRect(0, 0, 2, 2); }, true)
};

/* ---------- geometry helpers: clothes follow the body surface (they read the body shape being built) ----------
   A gap is measured straight out from the skin (along its normal), not sideways: on the slopes of the neck and under the belly a sideways gap
   turns into a stand-off collar or a belt like a saucer. */
function wdNormal(th, y){ const n = nwNormal(th, Math.max(.53, Math.min(1.812, y))), k = nwSmooth((y - 1.8) / .02); if (k) n.lerp(_wdUp, k).normalize(); return n; }
const _wdUp = new THREE.Vector3(0, 1, 0);
const wdAt = (th, y, off) => { const p = new THREE.Vector3(...nwOnBody(th, y, 0)); return off ? p.addScaledVector(wdNormal(th, y), off) : p; };
/* a sheet wrapped round the body between heights y0..y1 (either may depend on the angle th, 0 = front; th0 / th1 may depend on t),
   off = gap from the skin (number or (y, th, t) => number). uv: u around (front = .5 for a full wrap), v bottom to top. cap closes it at the crown.
   hem: the gap at the edges, so the cloth lies down there instead of standing off. skirt: below the hips it hangs down instead of following the body in. */
function wdWrap(o){
  const cols = o.cols || 40, rows = o.rows || 10, A0 = o.th0 != null ? o.th0 : -Math.PI, A1 = o.th1 != null ? o.th1 : Math.PI, open = typeof A0 === 'function' || A1 - A0 < 6.28;
  const pos = [], uv = [], idx = [], val = (f, a, b, c) => typeof f === 'function' ? f(a, b, c) : f;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++){
    const t = j / rows, e = o.ease ? 1 - Math.pow(1 - t, 1.6) : t, th0 = val(A0, e), th1 = val(A1, e), th = th0 + (th1 - th0) * i / cols, y0 = val(o.y0, th), y1 = val(o.y1, th), y = y0 + (y1 - y0) * e;
    let off = val(o.off, y, th, e), p;
    if (o.hem != null){ let d = Math.min(y - y0, o.cap ? 9 : y1 - y); if (open) d = Math.min(d, Math.min(th - th0, th1 - th) * nwR(y)); off = o.hem + (off - o.hem) * nwSmooth(d / .05); }
    if (o.cap && j === rows) p = [0, 1.825 + off, nwLean(1.825)];
    else {
      const k = o.skirt ? nwSmooth((y - .76) / .14) : 1; p = k ? wdAt(th, y, off).toArray() : [0, 0, 0];
      if (k < 1){ const r = nwR(Math.max(y, .76)) + off, q = nwShape(Math.sin(th) * r, y, Math.cos(th) * r, r); for (let n = 0; n < 3; n++) p[n] = q[n] + (p[n] - q[n]) * k; }
    }
    pos.push(p[0], p[1], p[2]); uv.push(i / cols, e);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++){ const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  if (!open){ const N = g.attributes.normal, v = new THREE.Vector3(); for (let j = 0; j <= rows; j++){ const a = j * (cols + 1), b = a + cols; v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } }   /* no seam down the back */
  return g;
}
/* the neckline: under the chin in front, up over the top of the shoulders (the arms join the body as high as 1.51), a little lower again behind */
const wdNeck = th => { const c = Math.cos(th); return c > 0 ? 1.535 - .08 * Math.pow(c, 1.5) : 1.535 - .015 * c * c; };
/* a group lying on the body at (th, y): +z points away from the skin, +y up along it (plumb: +y looks upright from the front, for badges on the slope of the chest) */
function wdPin(k, th, y, off, plumb){
  const z = wdNormal(th, y), x = plumb ? new THREE.Vector3(1, 0, 0).addScaledVector(z, -z.x).normalize() : new THREE.Vector3(0, 1, 0).cross(z).normalize(), g = new THREE.Group(); g.position.copy(wdAt(th, y, off));
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z)); return k.put(k.N.body, g);
}
/* a ribbon lying on the body through the points [th, y] */
function wdStrap(pts, w, off){
  const C = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0))), n = pts.length * 5, at = u => { const q = C.getPoint(Math.max(0, Math.min(1, u))); return [q.x, q.y]; }, pos = [], idx = [], T = new THREE.Vector3();
  for (let i = 0; i <= n; i++){ const u = i / n, [th, y] = at(u), p = wdAt(th, y, val(off, y, th)); T.copy(wdAt(...at(u + .01), 0)).sub(wdAt(...at(u - .01), 0)).cross(wdNormal(th, y)).normalize().multiplyScalar(w / 2);
    pos.push(p.x - T.x, p.y - T.y, p.z - T.z, p.x + T.x, p.y + T.y, p.z + T.z); if (i < n){ const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  function val(f, y, th){ return typeof f === 'function' ? f(y, th) : f; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/* where a hat sits. The head is no dome but the front end of one long slope, so a hat has to lean back: cut the head with a plane that touches the forehead at
   height `front` (above the eyes, whose top is 1.76) and drops `tilt` radians towards the back; the hat goes on that cut. R = the radius the hat was drawn with. */
function wdHat(k, front, tilt, R){
  const cz = nwOnBody(0, 1.82, 0)[2], zs = (th, y) => (nwOnBody(th, y, 0)[2] - cz) / nwW, zf = zs(0, front), T = Math.tan(tilt);
  let y = front, zb = 0; for (; y > 1.45; y -= .004){ zb = zs(Math.PI, y); if (y <= front - T * (zf - zb)) break; }
  const yc = (front + y) / 2, zc = (zf + zb) / 2; let a = 0, best = 9; for (let i = 0; i < 40; i++){ const th = .4 + i * .06, d = Math.abs(zs(th, yc) - zc); if (d < best){ best = d; a = nwOnBody(th, yc, 0)[0] / nwW; } }
  const b = Math.hypot(zf - zb, front - y) / 2, g = new THREE.Group(); g.position.set(0, yc - 1.82, zc); g.rotation.x = -tilt; g.scale.set(a / R, (a + b) / 2 / R, b / R); return k.put(k.N.slots.head, g);
}
/* the rim of a helmet / hair over the head: level above the eyes (their top is 1.76, a glasses frame 1.78) with a dip to `front` between them, down past the sides, low at the back */
const wdBrow = (front, side, back) => th => { const a = Math.abs(th), top = 1.778; return a < 1.57 ? side + (top - side) * (1 - nwSmooth((a - 1) / .57)) + (front - top) * Math.exp(-Math.pow(a / .3, 2)) : side + (back - side) * nwSmooth((a - 1.57) / 1.57); };
const wdMat = (c, o) => M(c, Object.assign({roughness:.75, side:THREE.DoubleSide}, o || {}));
const wdGold = () => M('#d9ab45', {roughness:.35, metalness:.38}), wdSilver = () => M('#d9dee4', {roughness:.3, metalness:.4});   /* nothing to reflect in this scene: more metal than this just turns black */
const wdMesh = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); return m; };

/* ---------- catalogue ----------
   slot: skin / shape / outfit / head / face / neck / back / hand. tier: n 普通, r 稀有, l 传说.
   build(k) puts parts on with k.put(parent, object); k.N is the 奶娃 being dressed; k.lift(y, th) = how thick the outfit is there (things worn over it add it). */
const WD_SLOTS = [['skin', '皮肤'], ['outfit', '服饰'], ['head', '头饰'], ['face', '眼部'], ['neck', '颈部'], ['back', '背后'], ['hand', '手上'], ['shape', '身形']];
const WD_TIER = {n:'普通', r:'稀有', l:'传说'};
/* full outfit: a body sheet, optional sleeves (arms) and trouser legs */
function wdSuit(k, o){
  const N = k.N, mat = o.mat, gap = typeof o.off === 'number' ? o.off : .03;
  const sheet = k.put(N.body, new THREE.Mesh(wdWrap({y0:o.y0, y1:o.y1 || wdNeck, off:o.off || gap, th0:o.th0, th1:o.th1, rows:14, skirt:o.skirt, hem:.005}), mat)); k.cloth = gap; k.open = o.th0 || 0; if (o.skirt) wdSkirt(k, sheet);
  if (o.sleeve) for (const i of [0, 1]){
    const long = o.sleeve === 'long', to = !long ? .29 : o.cuff ? .56 : .6;
    wdSleeve(k, i, o.sleeveMat || mat, to, gap + .006);
    if (o.cuff) k.put(N.elbows[i], wdMesh(new THREE.TorusGeometry(nwArmR(.55) + .006, .03, 8, 22), o.cuff, 0, NW_ARM.l1 - .55, 0, Math.PI / 2));
  }
  if (o.legs) N.legs.forEach(l => k.put(l, new THREE.Mesh(wdLeg((o.legLen || .26) + .08), o.legs)));
}
/* a sleeve is a second, slightly wider arm skin (nwArmMesh), so it bends with the arm; to = how far down it reaches, off = the gap (number or s => number).
   It starts under the body sheet, so no rim shows on the shoulder, and closes in on the arm at the end */
function wdSleeve(k, i, mat, to, off){
  const N = k.N, gap = typeof off === 'function' ? off : s => off - (off - .012) * nwSmooth((s - to + .07) / .07);
  return k.put(N.body, nwArmMesh(N.body, N.arms[i], N.elbows[i], i ? -1 : 1, mat, {to, off:s => gap(s) - (gap(0) - .002) * (1 - nwSmooth(s / .15)), seg:20}));
}
/* the skirt of a long coat or robe moves with the legs: morph targets [sitting: the hem folds up to the seat, left leg forward, right leg forward: the hem gives way to the foot] */
function wdSkirt(k, mesh){
  const N = k.N, p = mesh.geometry.attributes.position, n = p.count, T = [0, 1, 2].map(() => new Float32Array(n * 3)), up = mesh.updateMatrixWorld;
  for (let i = 0; i < n; i++){
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = .6 - y, j = i * 3; if (d <= 0) continue;
    T[0][j + 1] = d * .7; const f = nwSmooth((z + .05) / .3) * d; T[0][j + 2] = -f * .1;
    for (const s of [0, 1]){ const w = f * nwSmooth(((s ? -x : x) + .3) / .34); T[s + 1][j + 1] = w * .72; T[s + 1][j + 2] = w * .8; }
  }
  mesh.geometry.morphAttributes.position = T.map(a => new THREE.Float32BufferAttribute(a, 3)); mesh.geometry.morphTargetsRelative = true;
  mesh.material = mesh.material.clone(); mesh.material.morphTargets = true; mesh.updateMorphTargets(); mesh.frustumCulled = false;
  mesh.updateMatrixWorld = function(f){ const a = -N.legs[0].rotation.x, b = -N.legs[1].rotation.x, m = mesh.morphTargetInfluences, s = m[0] = nwSmooth((Math.min(a, b) - .45) / .5); m[1] = Math.max(0, Math.min(1.1, a)) * (1 - s); m[2] = Math.max(0, Math.min(1.1, b)) * (1 - s); up.call(this, f); };
  return mesh;
}
/* a trouser leg down to -len: the outline of the leg, a little wider, with a turned-in hem */
function wdLeg(len){
  const pts = []; pts.push(new THREE.Vector2(nwLegR(-len) + .004, -len + .004)); for (let i = 0; i <= 10; i++){ const y = -len + (len + .08) * i / 10; pts.push(new THREE.Vector2(nwLegR(y) + .022, y)); }
  const g = new THREE.LatheGeometry(pts, 20); return g;
}
/* something worn round the neck: a cord that lies on the body, low in front, over the top of the shoulders */
const wdNeckY = front => th => { const c = Math.cos(th); return 1.53 + (front - 1.53) * Math.pow(Math.max(0, c), 1.5); };
function wdCord(k, mat, r, front){ const y = wdNeckY(front), pts = []; for (let i = 0; i < 28; i++){ const th = i / 28 * Math.PI * 2, h = y(th); pts.push(wdAt(th, h, k.lift(h, th) + r * .8)); } const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 56, r, 6, true), mat); m.userData.fine = true; return m; }
const wdBand = (k, y0, y1, off, mat, th0, th1) => k.put(k.N.body, new THREE.Mesh(wdWrap({y0, y1, off:(y, th, t) => off - .012 * Math.abs(2 * t - 1), th0, th1, rows:2, cols:44, skirt:y0 < .3}), mat));
/* a collar along the neckline, d0 below it to d1 above it, puffed out in the middle */
function wdCollar(k, d0, d1, off, puff, mat){ k.collar = off + puff; return k.put(k.N.body, new THREE.Mesh(wdWrap({y0:th => wdNeck(th) - d0, y1:th => wdNeck(th) + d1, off:(y, th, t) => off + puff * Math.sqrt(Math.sin(t * Math.PI)), rows:puff > .02 ? 7 : 3, cols:44, hem:puff > .02 ? null : .006}), mat)); }
/* the seat of the trousers: closes under the belly */
function wdSeat(k, y1, off, mat){ const pts = [[0, .5 - off], [.2, .517 - off], [.31, .545 - off * .7]]; for (let i = 0; i <= 4; i++){ const y = .58 + (y1 - .58) * i / 4; pts.push([nwR(y) / nwW + off, y]); }
  const g = new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0] * nwW, q[1])), 44), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...nwShape(p.getX(i), p.getY(i), p.getZ(i), Math.hypot(p.getX(i), p.getZ(i)))); g.computeVertexNormals(); return k.put(k.N.body, new THREE.Mesh(g, mat)); }
function wdTie(k, col){
  const m = wdMat(col, {roughness:.55});
  k.put(k.N.body, new THREE.Mesh(wdWrap({y0:.98, y1:1.42, off:(y, th) => k.cloth + .012 - .008 * Math.abs(th) / .11, th0:-.11, th1:.11, rows:8, cols:4}), m));
  wdPin(k, 0, 1.425, k.cloth + .012).add(wdMesh(new THREE.SphereGeometry(.045, 10, 8).scale(1.2, .9, .6), m));
}
/* helmets and caps that hug the dome of the head: thick on top, thin at the rim */
const wdShell = (k, mat, rim, off) => k.put(k.N.body, new THREE.Mesh(wdWrap({y0:rim, y1:1.825, off:(y, th, t) => (off || .034) * (.3 + .7 * nwSmooth(t / .3)), cap:true, ease:true, rows:12, cols:48}), mat));
/* glasses: a frame round each eye (the eyes sit on the corners of the head, so the two frames look apart), a bridge that runs over the nose along the skin, temples back along the head.
   ring(i) gives the piece for one eye, drawn facing +z; R = its radius, z = how far in front of the eye it sits */
function wdGlasses(k, mat, R, z, r, ring){
  const rods = [], C = [], tube = (pts, n) => rods.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 5));
  for (const i of [0, 1]){ const a = k.N.slots.eyes[i], g = new THREE.Group(); g.position.copy(a.p).add(new THREE.Vector3(Math.sin(a.ry), 0, Math.cos(a.ry)).multiplyScalar(z)); g.rotation.y = a.ry; g.add(new THREE.Mesh(ring, mat)); k.put(k.N.body, g); g.updateMatrix(); C.push(g); }
  const end = (i, x) => new THREE.Vector3(x, .012, 0).applyMatrix4(C[i].matrix), y = C[0].position.y + .012;
  tube([end(0, R), wdAt(-.22, y + .006, .02), wdAt(0, y + .01, .02), wdAt(.22, y + .006, .02), end(1, -R)], 10);
  for (const i of [0, 1]){ const s = i ? 1 : -1; tube([end(i, s * R), wdAt(s * 1.45, y, .012), wdAt(s * 1.9, y - .01, .004), wdAt(s * 2.05, y - .03, -.006)], 6); }
  const m = k.put(k.N.body, new THREE.Mesh(geoMerge(rods), mat)); m.userData.fine = true;
}
/* the two straps of a bag: from its top over the shoulders, down the chest, under the arms and back to its bottom; dx = how far from the middle of the back they are sewn on */
function wdStraps(k, mat, dx, top, low){
  for (const s of [-1, 1]) k.put(k.N.body, new THREE.Mesh(wdStrap([[Math.PI - dx, top], [2.55, 1.4], [2.0, 1.515], [1.5, 1.525], [1.08, 1.43], [.84, 1.22], [.86, 1.0], [1.15, .87], [1.7, .85], [2.3, .87], [Math.PI - dx * 1.6, low]].map(p => [s * p[0], p[1]]), .046, (y, th) => k.lift(y, th) + .013), mat)).userData.fine = true;
}
/* a thing held in the right hand, standing upright: it goes through the grip, between the thumb and the fingers. out = away from the palm, along = towards the fingertips, up */
function wdHeld(k, out, along, up){ const c = Math.cos(.9), s = Math.sin(.9), g = new THREE.Group(); g.position.set(along, up * c - out * s, up * s + out * c); g.rotation.x = .9; return k.put(k.N.slots.handR, g); }
function wdCape(k, col, fur){
  const m = wdMat(col, {roughness:.8}), top = th => wdNeck(th) - .02, half = t => 1.15 + .68 * nwSmooth((t - .9) / .1), g = y => k.lift(y, Math.PI);   /* the top edge reaches forward over the shoulders to the clasps */
  k.put(k.N.body, new THREE.Mesh(wdWrap({y0:.18, y1:top, th0:t => Math.PI - half(t), th1:t => Math.PI + half(t), off:(y, th, t) => g(y) + .014 + .19 * Math.pow(1 - t, 1.3), rows:13, cols:20, skirt:true, ease:true}), m));
  if (fur) wdCollar(k, .095, .03, g(1.5) + .008, .075, wdMat(fur, {roughness:1}));
  else for (const s of [-1, 1]) wdPin(k, s * 1.33, top(1.33) - .008, g(1.5) + .016).add(wdMesh(new THREE.SphereGeometry(.036, 10, 8).scale(1, 1, .6), wdGold()));
}

const WD_ITEMS = [
  /* skins: body colour and material, belly patch, hands and feet (from the reference sheet 031–036) */
  {id:'classic', slot:'skin', name:'原味奶黄', desc:'最初的样子', price:0, tier:'n', skin:'#f5a426', belly:'#eec48f', hand:'#3d2f1a', foot:'#4a3a20'},
  {id:'orange', slot:'skin', name:'橙色型', desc:'像一颗大橙子', price:30, tier:'n', skin:'#f0842a', belly:'#f3dcc2', hand:'#4f4136', foot:'#4a3b2e'},
  {id:'pink', slot:'skin', name:'粉色型', desc:'草莓牛奶味', price:30, tier:'n', skin:'#f29ac0', belly:'#f8dde3', hand:'#e284ad', foot:'#d57aa0'},
  {id:'white', slot:'skin', name:'白色型', desc:'刚洗完澡', price:40, tier:'n', skin:'#f3f2ee', belly:'#e3e0d8', hand:'#d4d2cc', foot:'#cfccc4'},
  {id:'blue', slot:'skin', name:'蓝色型', desc:'冷静的蓝奶娃', price:60, tier:'n', skin:'#3f8fe6', belly:'#b6dcf7', hand:'#2a5a9c', foot:'#24508c'},
  {id:'rainbow', slot:'skin', name:'虹彩型', desc:'从头到脚一道彩虹', price:1200, tier:'r', tex:'rainbow', fade:0, belly:'#f4ead8', hand:'#5b4fd2', foot:'#4b3fb8'},
  {id:'galaxy', slot:'skin', name:'星空型', desc:'身上有星星，晚上会发光', price:2800, tier:'l', tex:'galaxy', glow:'galaxyGlow', belly:'#2a2f6e', hand:'#24263a', foot:'#1e2032', iris:'#9fe0ff'},
  {id:'xmumblue', slot:'skin', name:'XMUM 校徽型', desc:'蓝色奶娃，肚子上一枚大校徽，身上贴满小校徽', price:999, tier:'r', tex:'crestBody', bellyTex:'crestBelly', hand:'#3a3d44', foot:'#2c5aa6'},
  {id:'gold', slot:'skin', name:'鎏金型', desc:'纯金打造，全校最贵', price:5000, tier:'l', skin:'#f3c24e', metal:.4, rough:.3, belly:'#f3dc9a', hand:'#6b4f1d', foot:'#5a4218'},

  /* body shapes */
  {id:'std', slot:'shape', name:'标准', desc:'原版身材', price:0, tier:'n'},
  {id:'chubby', slot:'shape', name:'圆滚滚', desc:'更圆、肚子更大', price:120, tier:'n'},
  {id:'slim', slot:'shape', name:'瘦高', desc:'苗条一点、高一点', price:120, tier:'n'},
  {id:'big', slot:'shape', name:'大只', desc:'整只大一号', price:600, tier:'r'},

  /* outfits */
  {id:'shirt', slot:'outfit', name:'衬衫领带', desc:'上班族奶娃：白衬衫、蓝领带、黑西裤', price:80, tier:'n', build(k){
    wdSuit(k, {mat:wdMat('#f4f3ef'), y0:.66, sleeve:'short', legs:wdMat('#2c2d31'), legLen:.24});
    wdSeat(k, .67, .042, wdMat('#2c2d31')); wdBand(k, .64, .7, .045, wdMat('#151515', {roughness:.4})); wdTie(k, '#2e4f8f');
  }},
  {id:'police', slot:'outfit', name:'警察制服', desc:'浅蓝警服、深蓝领带、警徽和肩章。被保安追的时候穿上它', price:180, tier:'n', build(k){
    const navy = wdMat('#1c2338'), silver = wdSilver(), blk = wdMat('#111214', {roughness:.4});
    wdSuit(k, {mat:wdMat('#a9c8ea'), y0:.66, sleeve:'short', legs:navy, legLen:.24});
    wdSeat(k, .67, .042, navy); wdBand(k, .63, .71, .046, blk); wdTie(k, '#1b2440');
    wdPin(k, 0, .67, .05).add(wdMesh(new THREE.BoxGeometry(.1, .065, .016), silver));
    const hol = wdAt(-1.35, .66, .085); k.put(k.N.body, wdMesh(roundBox(.1, .18, .14, .03), blk, hol.x, hol.y - .03, hol.z, 0, -1.35, 0));
    /* shield badge on the left chest, name tag on the right, pocket flaps */
    const c = k.cloth, shield = new THREE.Shape([[0, .06], [.045, .04], [.04, -.02], [0, -.06], [-.04, -.02], [-.045, .04]].map(([x, y]) => new THREE.Vector2(x, y)));
    wdPin(k, .46, 1.27, c - .003, true).add(wdMesh(new THREE.ExtrudeGeometry(shield, {depth:.012, bevelEnabled:false}), silver));
    wdPin(k, -.46, 1.25, c + .003).add(wdMesh(new THREE.BoxGeometry(.1, .025, .012), silver));
    for (const th of [-.42, .42]) k.put(k.N.body, new THREE.Mesh(wdWrap({y0:1.15, y1:1.185, off:c + .007, th0:th - .17, th1:th + .17, rows:1, cols:4}), wdMat('#94b6dc')));
    /* navy epaulettes with a silver button along the top of the shoulders, a round patch on the outside of each sleeve */
    k.N.arms.forEach((a, i) => { const sx = i ? -1 : 1;
      const ep = new THREE.Group(); ep.rotation.x = -.34; wdPin(k, sx * 1.56, 1.45, c + .015).add(ep); ep.add(wdMesh(roundBox(.1, .13, .02, .009), navy), wdMesh(new THREE.SphereGeometry(.014, 6, 4), silver, 0, .042, .012));   /* tipped to follow the slope from the neck out over the arm */
      k.put(a, wdMesh(new THREE.CylinderGeometry(.045, .045, .01, 14), navy, sx * .177, -.18, 0, 0, 0, Math.PI / 2));
      k.put(a, wdMesh(new THREE.TorusGeometry(.045, .006, 4, 16), wdGold(), sx * .183, -.18, 0, 0, Math.PI / 2, 0)); });
  }},
  {id:'redvest', slot:'outfit', name:'红马甲', desc:'双髻红衫那套的马甲，敞着怀露出肚皮', price:90, tier:'n', build(k){
    const red = wdMat('#c8302a', {roughness:.6}), gold = wdGold();
    wdSuit(k, {mat:red, y0:.72, th0:.5, th1:Math.PI * 2 - .5});
    /* the gold trim folds over the front edge: thickest in the middle, both sides down on the vest and on the skin */
    for (const th of [.5, -.5]) k.put(k.N.body, new THREE.Mesh(wdWrap({y0:.717, y1:h => wdNeck(h) + .002, off:(y, h) => { const u = (h - th) / .055 * Math.sign(th); return .028 * Math.cos(u * 1.5) + (u > 0 ? .004 + .016 * u : .004 * (1 + u)); }, th0:th - .055, th1:th + .055, rows:14, cols:4}), gold));
  }},
  {id:'santa', slot:'outfit', name:'圣诞衣装', desc:'红衣白毛边、黑腰带，配圣诞帽更像', price:200, tier:'n', foot:'#1e1d1c', build(k){
    const red = wdMat('#c4262b', {roughness:.85}), fur = wdMat('#f6f3ee', {roughness:1});
    wdSuit(k, {mat:red, y0:.58, sleeve:'long', cuff:fur, legs:red, legLen:.3});
    wdSeat(k, .62, .03, red); wdBand(k, .56, .64, .052, fur); wdCollar(k, .075, .025, .008, .055, fur);
    k.put(k.N.body, new THREE.Mesh(wdWrap({y0:.6, y1:1.42, off:(y, th) => .046 - .012 * Math.abs(th) / .14, th0:-.14, th1:.14, rows:10, cols:4}), fur));
    wdBand(k, .8, .88, .05, wdMat('#151515', {roughness:.45}));
    wdPin(k, 0, .84, .056).add(wdMesh(new THREE.BoxGeometry(.13, .1, .02), wdGold()));
  }},
  {id:'detective', slot:'outfit', name:'侦探风衣', desc:'黑色长风衣，配礼帽和墨镜', price:350, tier:'r', build(k){
    const coat = wdMat('#24252a', {roughness:.7});
    wdSuit(k, {mat:coat, y0:.3, skirt:true, off:(y) => .036 + .06 * Math.max(0, (.8 - y) / .5), sleeve:'long', legs:coat, legLen:.2});
    /* the collar stands up behind and dips under the chin */
    k.put(k.N.body, new THREE.Mesh(wdWrap({y0:th => wdNeck(th) - .1, y1:th => wdNeck(th) + .045 - .03 * Math.cos(th), off:(y, th, t) => .034 + .016 * t, rows:4, cols:40}), coat)); k.collar = .05;
    k.put(k.N.body, new THREE.Mesh(wdWrap({y0:.82, y1:.9, off:(y, th, t) => .05 - .012 * Math.abs(2 * t - 1), rows:2, cols:44, skirt:true}), wdMat('#121214', {roughness:.5})));
    const bt = new THREE.SphereGeometry(.022, 8, 6).scale(1, 1, .6);
    for (const [th, y] of [[-.22, 1.2], [.22, 1.2], [-.22, 1.04], [.22, 1.04]]) wdPin(k, th, y, .036).add(wdMesh(bt, wdMat('#0b0b0c')));
  }},
  {id:'hero', slot:'outfit', name:'蓝衣英雄', desc:'紧身蓝衣、金腰带、红手套红靴子，配红披风', price:900, tier:'r', hand:'#c22f2a', foot:'#c22f2a', build(k){
    const blue = wdMat('#2c55c2', {roughness:.45});
    wdSuit(k, {mat:blue, y0:.6, off:.026, sleeve:'long', legs:blue, legLen:.32});
    wdSeat(k, .66, .028, blue); wdBand(k, .62, .71, .042, wdGold());
    wdPin(k, 0, .665, .045).add(wdMesh(new THREE.BoxGeometry(.15, .11, .02), wdGold()));
    for (const sx of [1, -1]) wdPin(k, sx * 1.56, 1.42, k.cloth + .012).add(wdMesh(new THREE.SphereGeometry(.12, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, .4, .95), wdGold(), 0, 0, 0, Math.PI / 2 - .45));
  }},
  {id:'emperor', slot:'outfit', name:'帝王袍', desc:'黑金龙袍，配冕冠和玉玺', price:4000, tier:'l', build(k){
    const hem = y => .04 + .1 * Math.pow(Math.max(0, (.85 - y) / .69), 1.4), robe = wdMat('#ffffff', {map:WD_TEX.robe(), roughness:.55, metalness:.15});
    wdSkirt(k, k.put(k.N.body, new THREE.Mesh(wdWrap({y0:.16, y1:wdNeck, off:hem, rows:16, skirt:true}), robe))); k.cloth = .04;
    const gold = wdGold(); wdCollar(k, .075, .02, .046, .01, gold); wdSkirt(k, wdBand(k, .16, .21, .155, gold));
    wdSkirt(k, k.put(k.N.body, new THREE.Mesh(wdWrap({y0:.18, y1:1.4, off:(y, th) => hem(y) + .014 - .008 * Math.abs(th) / .1, th0:-.1, th1:.1, rows:14, cols:4, skirt:true}), gold)));
    for (const i of [0, 1]) wdSleeve(k, i, robe, .58, s => .045 + .13 * nwSmooth((s - .28) / .3));   /* wide sleeves */
  }},

  /* head */
  {id:'melon', slot:'head', name:'西瓜头盔', desc:'吃完的西瓜皮，戴上刚刚好', price:120, tier:'n', build(k){
    const m = wdMat('#ffffff', {map:WD_TEX.melon(), roughness:.45});
    wdShell(k, m, wdBrow(1.725, 1.56, 1.45), .05);
    const st = wdMesh(new THREE.CylinderGeometry(.012, .02, .09, 6), wdMat('#7a8a3a'), 0, .06, -.02, -.5); k.put(k.N.slots.head, st);
  }},
  {id:'pineapple', slot:'head', name:'菠萝头盔', desc:'挖空的菠萝，叶子朝天', price:150, tier:'n', build(k){
    const m = wdMat('#ffffff', {map:WD_TEX.pineapple(), roughness:.7});
    wdShell(k, m, wdBrow(1.725, 1.56, 1.45), .055);
    const leaf = wdMat('#3f8f3a', {roughness:.6}), lg = new THREE.ConeGeometry(.035, .34, 4); lg.translate(0, .17, 0); lg.scale(1, 1, .35);
    for (let i = 0; i < 9; i++){ const a = i / 9 * Math.PI * 2, t = i % 2 ? .55 : .3, l = wdMesh(lg, leaf, Math.sin(a) * .02, .02, Math.cos(a) * .02); l.rotation.set(t, a, 0, 'YXZ'); l.scale.setScalar(i % 2 ? .8 : 1.1); k.put(k.N.slots.head, l); }
  }},
  {id:'santahat', slot:'head', name:'圣诞帽', desc:'红帽子白毛边，顶上一颗绒球', price:50, tier:'n', build(k){
    const g = wdHat(k, 1.8, .42, .178), red = wdMat('#c4262b', {roughness:.9}), fur = wdMat('#f6f3ee', {roughness:1});
    /* a soft cone that leans over to one side and hangs back */
    const cone = new THREE.LatheGeometry([[.186, 0], [.18, .07], [.158, .14], [.128, .21], [.095, .28], [.062, .345], [.028, .4], [0, .415]].map(p => new THREE.Vector2(p[0], p[1])), 18), p = cone.attributes.position, lean = y => { const u = y / .415; return [-.13 * u * u, y - .07 * u * u * u, -.05 * u * u]; };
    for (let i = 0; i < p.count; i++){ const q = lean(p.getY(i)); p.setXYZ(i, p.getX(i) + q[0], q[1], p.getZ(i) + q[2]); } cone.computeVertexNormals();
    const tip = lean(.415); g.add(new THREE.Mesh(cone, red), wdMesh(new THREE.TorusGeometry(.186, .036, 8, 22), fur, 0, .022, 0, Math.PI / 2), wdMesh(new THREE.SphereGeometry(.05, 10, 8), fur, tip[0], tip[1] + .01, tip[2]));
  }},
  {id:'buns', slot:'head', name:'双髻', desc:'两个黑发髻，系红丝带', price:60, tier:'n', build(k){
    const hair = wdMat('#1d1a18', {roughness:.6}), rib = wdMat('#d3302c', {roughness:.6});
    wdShell(k, hair, wdBrow(1.735, 1.6, 1.5), .022);
    for (const s of [-1, 1]) wdPin(k, s * 1.5, 1.765, .022).add(wdMesh(new THREE.SphereGeometry(.085, 14, 10), hair, 0, 0, .066), wdMesh(new THREE.TorusGeometry(.058, .016, 6, 16), rib, 0, 0, .012));
  }},
  {id:'fedora', slot:'head', name:'侦探礼帽', desc:'黑色礼帽，帽檐压低', price:120, tier:'n', build(k){
    const blk = wdMat('#1c1c1f', {roughness:.6}), g = wdHat(k, 1.785, .3, .168);
    const brim = new THREE.LatheGeometry([[.15, -.004], [.21, -.004], [.29, .002], [.292, .01], [.21, .012], [.15, .014]].map(p => new THREE.Vector2(p[0], p[1])), 28), p = brim.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - 1.6 * Math.pow(Math.max(0, p.getZ(i) - .16), 2)); brim.computeVertexNormals();   /* the front of the brim is turned down */
    g.add(wdMesh(new THREE.CylinderGeometry(.15, .172, .18, 20), blk, 0, .09, 0), wdMesh(brim, blk), wdMesh(new THREE.CylinderGeometry(.172, .176, .04, 20, 1, true), wdMat('#4a4a4f'), 0, .034, 0));
  }},
  {id:'policecap', slot:'head', name:'警帽', desc:'深蓝大檐帽，黑色帽檐，银色帽徽', price:90, tier:'n', build(k){
    const navy = wdMat('#1c2338', {roughness:.6}), g = wdHat(k, 1.785, .28, .158);
    g.add(wdMesh(new THREE.CylinderGeometry(.165, .162, .1, 22), wdMat('#0f1118', {roughness:.5}), 0, .03, 0), wdMesh(new THREE.CylinderGeometry(.235, .17, .1, 24), navy, 0, .13, 0),
      wdMesh(new THREE.CylinderGeometry(.235, .235, .012, 24), navy, 0, .18, 0));
    g.add(wdMesh(new THREE.CylinderGeometry(.19, .19, .014, 20, 1, false, -Math.PI / 2, Math.PI), wdMat('#0b0b0d', {roughness:.15}), 0, .046, .035, .24));
    g.add(wdMesh(new THREE.CylinderGeometry(.036, .036, .014, 12), wdSilver(), 0, .127, .202, Math.PI / 2 + .576));
  }},
  {id:'tricorn', slot:'head', name:'海盗帽', desc:'三角海盗帽，配金链子和毛领披风', price:300, tier:'r', build(k){
    const blk = wdMat('#18181a', {roughness:.6}), g = wdHat(k, 1.785, .24, .166), up = (x, z) => { const r = Math.hypot(x, z); return r > .2 ? (r - .2) * .9 * (.5 + .5 * Math.cos(3 * Math.atan2(x, z))) : 0; };
    const bend = geo => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + up(p.getX(i), p.getZ(i))); geo.computeVertexNormals(); return geo; };
    g.add(wdMesh(bend(new THREE.CylinderGeometry(.33, .33, .02, 36, 1)), blk, 0, .01, 0), wdMesh(new THREE.CylinderGeometry(.13, .17, .16, 20), blk, 0, .08, 0), wdMesh(bend(new THREE.TorusGeometry(.33, .01, 4, 40).rotateX(Math.PI / 2)), wdGold(), 0, .012, 0));   /* the gold edge follows the waves of the brim */
    g.children[2].userData.fine = true;
    g.add(wdMesh(new THREE.SphereGeometry(.035, 10, 8), wdMat('#f2f0e8'), 0, .09, .16));
  }},
  {id:'pearl', slot:'head', name:'珍珠耳环头巾', desc:'名画同款：蓝黄头巾，一颗珍珠耳环', price:1500, tier:'r', build(k){
    const blue = wdMat('#3d5fa8', {roughness:.85}), yel = wdMat('#d9b766', {roughness:.85});
    wdShell(k, blue, wdBrow(1.725, 1.57, 1.47), .05);
    wdPin(k, Math.PI, 1.8, .03).add(wdMesh(new THREE.SphereGeometry(.12, 14, 10).scale(1, 1, .75), yel));
    k.put(k.N.body, new THREE.Mesh(wdWrap({y0:1.0, y1:1.72, th0:Math.PI - .3, th1:Math.PI + .3, off:(y, th, t) => .036 + .03 * nwSmooth((t - .5) / .3) + k.lift(y, th), rows:10, cols:6}), yel));
    k.put(k.N.body, new THREE.Mesh(wdWrap({y0:.94, y1:1.01, th0:Math.PI - .3, th1:Math.PI + .3, off:(y, th) => .037 + k.lift(y, th), rows:1, cols:6}), blue));
    const e = wdAt(1.42, 1.545, .03); k.put(k.N.body, wdMesh(new THREE.SphereGeometry(.035, 14, 10), M('#f4f2ee', {roughness:.12, metalness:.1}), e.x, e.y, e.z));
  }},
  {id:'mian', slot:'head', name:'冕冠', desc:'皇帝的平顶冠，前后垂着珠帘', price:3000, tier:'l', build(k){
    const blk = wdMat('#141210', {roughness:.5}), gold = wdGold(), g = wdHat(k, 1.795, .24, .15);
    g.add(wdMesh(new THREE.CylinderGeometry(.136, .162, .18, 24), blk, 0, .078, 0), wdMesh(new THREE.BoxGeometry(.3, .022, .5), blk, 0, .18, 0, .06), wdMesh(new THREE.BoxGeometry(.31, .012, .51), gold, 0, .195, 0, .06));
    const bead = new THREE.SphereGeometry(.014, 6, 4), str = new THREE.CylinderGeometry(.004, .004, .2, 4);
    for (const zs of [-1, 1]) for (let i = 0; i < 7; i++){ const x = -.13 + i * .043, z = zs * .245, y = .18 + zs * .015;
      g.add(wdMesh(str, gold, x, y - .1, z)); for (let b = 0; b < 3; b++) g.add(wdMesh(bead, b % 2 ? wdMat('#c53b2c') : gold, x, y - .05 - b * .06, z)); }
  }},

  /* eyes */
  {id:'meh', slot:'face', name:'无语眼', desc:'眼皮耷拉下来，一脸无语', price:20, tier:'n', build(k){
    const lid = wdMat('#3a2a1e', {roughness:.6});
    k.N.eyes.forEach(e => { const m = wdMesh(new THREE.SphereGeometry(.07, 16, 8, 0, Math.PI * 2, 0, 1.25), lid, 0, 0, .004, .55); m.scale.z = .66; k.put(e, m); });
  }},
  {id:'glasses', slot:'face', name:'圆框眼镜', desc:'衬衫领带那位同款', price:40, tier:'n', build(k){
    const fr = M('#1d1d1f', {roughness:.4}); wdGlasses(k, fr, .084, .026, .008, new THREE.TorusGeometry(.084, .0095, 6, 24));
  }},
  {id:'shades', slot:'face', name:'墨镜', desc:'侦探和海盗都爱戴', price:70, tier:'n', build(k){
    const fr = M('#111113', {roughness:.15, metalness:.2}); wdGlasses(k, fr, .084, .012, .01, new THREE.SphereGeometry(.09, 20, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, .5));   /* shallow bowls: from the side no eye shows behind them */
  }},

  /* neck */
  {id:'bowtie', slot:'neck', name:'红领结', desc:'小小一个，很精神', price:30, tier:'n', build(k){
    const m = wdMat('#c8302a', {roughness:.5}), g = wdPin(k, 0, 1.437, k.lift(1.43, 0) + .02);
    const c = new THREE.ConeGeometry(.055, .1, 4); c.rotateZ(Math.PI / 2); c.translate(.05, 0, 0); c.scale(1, 1, .4); c.rotateY(.28);   /* the wings bend back round the neck */
    g.add(new THREE.Mesh(c, m), wdMesh(c.clone().rotateY(-.28).rotateY(Math.PI).rotateY(-.28), m), wdMesh(new THREE.SphereGeometry(.026, 8, 6), m, 0, 0, .004));
  }},
  /* the 迎新工作牌 from the story (js/89-quest.js gives it after the opening); quest:true = not sold, only shows once you have it */
  {id:'badge', slot:'neck', name:'迎新工作牌', desc:'开学那天学姐给的，蓝色挂绳，牌子上写着 XMUM 新生', price:0, tier:'n', quest:true, sw:'#2f6fd0', build(k){
    const strap = wdMat('#2f6fd0', {roughness:.6}); k.put(k.N.body, wdCord(k, strap, .013, 1.33));
    const card = wdPin(k, 0, 1.17, k.lift(1.17, 0) + .014);   /* the card lies on the chest */
    card.add(wdMesh(new THREE.BoxGeometry(.15, .19, .012), wdMat('#ffffff', {roughness:.5})), wdMesh(new THREE.BoxGeometry(.15, .05, .014), strap, 0, .07, 0),
      wdMesh(new THREE.BoxGeometry(.09, .016, .014), wdMat('#2c2d31'), 0, -.01, 0), wdMesh(new THREE.BoxGeometry(.07, .012, .014), wdMat('#9aa3ad'), 0, -.045, 0));
    for (const sx of [-1, 1]) k.put(k.N.body, new THREE.Mesh(wdStrap([[0, 1.255], [sx * .1, 1.295], [sx * .2, 1.338]], .014, (y, th) => k.lift(y, th) + .012), strap)).userData.fine = true;
  }},
  {id:'chain', slot:'neck', name:'金链子', desc:'又粗又亮，海盗船长同款', price:500, tier:'r', build(k){
    const gold = wdGold(), y = wdNeckY(1.33), on = a => wdAt(a, y(a), k.lift(y(a), a) + .018), links = [], link = new THREE.TorusGeometry(.03, .011, 5, 10), up = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < 26; i++){ const a = i / 26 * Math.PI * 2, p = on(a); d.copy(on(a + .05)).sub(p).normalize(); links.push(link.clone().rotateY(Math.PI / 2).rotateZ(i % 2 ? .5 : -.5).applyMatrix4(new THREE.Matrix4().compose(p, q.setFromUnitVectors(up, d), one))); }
    k.put(k.N.body, wdCord(k, gold, .016, 1.33)); k.put(k.N.body, new THREE.Mesh(geoMerge(links), gold)).userData.fine = true;
    wdPin(k, 0, 1.262, k.lift(1.26, 0) + .014).add(wdMesh(new THREE.CylinderGeometry(.05, .05, .015, 16), gold, 0, 0, 0, Math.PI / 2));
  }},

  /* back */
  {id:'bag', slot:'back', name:'小书包', desc:'装满了期末复习资料', price:60, tier:'n', build(k){
    const m = wdMat('#3d7fd0', {roughness:.7}), g = wdPin(k, Math.PI, 1.06, k.lift(1.06, Math.PI) + .058);
    g.add(wdMesh(roundBox(.36, .42, .16, .06), m), wdMesh(roundBox(.24, .14, .06, .03), wdMat('#2f66ad'), 0, -.1, .08)); wdStraps(k, wdMat('#2f66ad'), .15, 1.22, .92);
  }},
  {id:'cape', slot:'back', name:'红披风', desc:'蓝衣英雄的披风，跑起来更快（心理作用）', price:400, tier:'r', build(k){ wdCape(k, '#c62d2a'); }},
  {id:'furcape', slot:'back', name:'毛领披风', desc:'海盗船长的黑红披风，带红毛领', price:700, tier:'r', build(k){ wdCape(k, '#2a1716', '#b8322a'); }},

  /* hand (right) */
  {id:'coffee', slot:'hand', name:'咖啡杯', desc:'早八续命用', price:25, tier:'n', build(k){
    const g = wdHeld(k, -.005, .022, .045), m = wdMat('#1f1f22', {roughness:.35});
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(.055, .05, .12, 16), m), wdMesh(new THREE.TorusGeometry(.03, .01, 6, 12), m, .06, 0, 0), wdMesh(new THREE.CylinderGeometry(.049, .049, .005, 16), wdMat('#4a2a17'), 0, .056, 0));
  }},
  {id:'boba', slot:'hand', name:'珍珠奶茶', desc:'全糖少冰', price:30, tier:'n', build(k){
    const g = wdHeld(k, -.01, .02, .05);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .048, .17, 16), wdMat('#d7b48a', {roughness:.3})), wdMesh(new THREE.CylinderGeometry(.049, .045, .03, 16), wdMat('#2a1a12'), 0, -.07, 0),
      wdMesh(new THREE.CylinderGeometry(.009, .009, .14, 6), wdMat('#1d1d1f'), .015, .13, 0, 0, 0, -.15));
  }},
  {id:'seal', slot:'hand', name:'玉玺', desc:'帝王袍那位手里捧的', price:800, tier:'r', build(k){
    const g = wdHeld(k, .02, .02, .07);
    g.add(wdMesh(roundBox(.15, .09, .15, .02), wdGold()), wdMesh(new THREE.SphereGeometry(.05, 12, 8), M('#5fae7e', {roughness:.25}), 0, .07, 0));
  }}
];
const WD = {byId:{}};
for (const it of WD_ITEMS){ WD.byId[it.id] = it; }
const WD_DEFAULT = {skin:'classic', shape:'std', outfit:null, head:null, face:null, neck:null, back:null, hand:null};
/* a look is {slot: item id}; anything unknown or in the wrong slot falls back to the default */
function wdLook(l){
  const o = Object.assign({}, WD_DEFAULT);
  if (l && typeof l === 'object') for (const s in WD_DEFAULT){ const it = WD.byId[l[s]]; if (it && it.slot === s) o[s] = it.id; }
  return o;
}

/* ---------- dressing ---------- */
function wdDispose(o){
  o.traverse(m => {
    if (m.geometry && !m.geometry.keep) m.geometry.dispose();
    if (m.material) [].concat(m.material).forEach(x => { if (!x.keep) x.dispose(); });
  });
}
function nwReshape(N, shape){
  const f = makeNaiwa(shape);
  N.root.remove(N.body); wdDispose(N.body); N.root.add(f.body);
  for (const k of ['body', 'belly', 'eyes', 'mouth', 'arms', 'elbows', 'legs', 'feet', 'wrists', 'scale0', 'tone', 'mats', 'skins', 'slots', 'shape']) N[k] = f[k];
}
/* put a whole look on a 奶娃 from makeNaiwa (the player, a shop preview, an online ghost). o.shadow === false skips shadows. */
function nwDress(N, look, o){
  look = wdLook(look); o = o || {};
  if (N.soft) nwSoften(N, {hy:0, hp:0, hr:0, bx:0, by:0, bz:0});   /* head straight first: the next nwSoftOf takes where the eyes, the mouth and the hat are now for their rest place, and a turned head would push them out of it for good, a little more with every change of clothes */
  for (const [par, obj] of N.worn || []){ par.remove(obj); wdDispose(obj); }
  N.worn = [];
  if (N.shape !== look.shape) nwReshape(N, look.shape);
  const sk = WD.byId[look.skin], fit = WD.byId[look.outfit], m = N.mats;
  if (sk.tex){ m.skin.map = WD_TEX[sk.tex](); m.skin.color.set('#ffffff'); } else { m.skin.map = null; m.skin.color.set(sk.skin); }
  if (sk.glow){ m.skin.emissiveMap = WD_TEX[sk.glow](); m.skin.emissive.set('#ffffff'); m.skin.emissiveIntensity = .55; } else { m.skin.emissiveMap = null; m.skin.emissive.set('#000000'); }
  m.skin.metalness = sk.metal || 0; m.skin.roughness = sk.rough || .62; m.skin.needsUpdate = true;
  if (sk.bellyTex){ m.belly.map = WD_TEX[sk.bellyTex](); m.belly.color.set('#ffffff'); } else { m.belly.map = null; m.belly.color.set(sk.belly); }
  m.belly.needsUpdate = true; m.hand.color.set(fit && fit.hand || sk.hand); m.foot.color.set(fit && fit.foot || sk.foot);
  m.iris.color.set(sk.iris || '#4fa05c'); if (N.tone) N.tone(sk.fade != null ? sk.fade : 1);
  const k = {N, cloth:0, collar:0, open:0, put(parent, obj){ parent.add(obj); N.worn.push([parent, obj]); return obj; },
    lift(y, th){ const a = Math.abs(Math.atan2(Math.sin(th || 0), Math.cos(th || 0))), c = k.cloth * (k.open ? nwSmooth((a - k.open + .1) / .1) : 1); return c + Math.max(0, k.collar - c) * nwSmooth((y - wdNeck(a) + .11) / .05); }};
  nwWith(N.shape, () => { for (const s of ['outfit', 'head', 'face', 'neck', 'back', 'hand']){ const it = WD.byId[look[s]]; if (it && it.build) it.build(k); } });
  const sh = o.shadow !== false;
  for (const [, obj] of N.worn) obj.traverse(x => { if (x.isMesh) x.castShadow = sh; });
  if (!sh) N.root.traverse(x => { if (x.isMesh) x.castShadow = false; });
  /* the pale belly patch swells when he breathes and jumps, out through anything thin worn over it: leave it out while clothes cover it (not when a game blows it up on purpose) */
  const B = N.belly, covered = k.cloth > 0 && !k.open; B.visible = !covered; B.updateMatrixWorld = covered ? function(f){ this.visible = this.scale.z > 1.12; THREE.Object3D.prototype.updateMatrixWorld.call(this, f); } : THREE.Object3D.prototype.updateMatrixWorld;
  N.holds = N.worn.some(w => w[0] === N.slots.handR);
  N.fit = nwHandFit(N.shape) + (fit && fit.id !== 'redvest' ? .07 : 0);   /* how much further out the arms rest */
  N.look = look;
  return N;
}
/* compact form for the online presence: item ids joined with commas (ids are unique across the catalogue) */
const wdLookStr = l => Object.keys(WD_DEFAULT).map(s => l[s]).filter(id => id && id !== 'classic' && id !== 'std').join(',');
function wdLookParse(str){
  const l = {}; String(str || '').split(',').forEach(id => { const it = WD.byId[id]; if (it) l[it.slot] = id; });
  return wdLook(l);
}

/* ---------- car paint and decals ---------- */
const WD_PAINTS = [
  {id:'stock', name:'原厂漆', desc:'车行出厂的颜色', price:0, tier:'n', fin:'solid'},
  {id:'tomato', name:'番茄红', price:40, tier:'n', color:'#d63a2f', fin:'solid'},
  {id:'naiwa', name:'奶娃黄', price:40, tier:'n', color:'#f2c64a', fin:'solid'},
  {id:'mint', name:'薄荷绿', price:40, tier:'n', color:'#5cc9a0', fin:'solid'},
  {id:'sky', name:'天空蓝', price:40, tier:'n', color:'#4aa3e8', fin:'solid'},
  {id:'sakura', name:'樱花粉', price:40, tier:'n', color:'#f3a2c0', fin:'solid'},
  {id:'pearlw', name:'珍珠白', price:50, tier:'n', color:'#f3f1ea', fin:'solid'},
  {id:'obsid', name:'曜石黑', price:50, tier:'n', color:'#1d1e22', fin:'solid'},
  {id:'tanger', name:'活力橙', price:50, tier:'n', color:'#f07f2a', fin:'solid'},
  {id:'mblue', name:'金属蓝', price:280, tier:'r', color:'#2a5bd6', fin:'metal'},
  {id:'mpurp', name:'金属紫', price:280, tier:'r', color:'#7442c2', fin:'metal'},
  {id:'mgreen', name:'金属绿', price:280, tier:'r', color:'#1f8a55', fin:'metal'},
  {id:'champ', name:'香槟金', price:350, tier:'r', color:'#c9a45c', fin:'metal'},
  {id:'gun', name:'枪灰', price:350, tier:'r', color:'#5d6168', fin:'metal'},
  {id:'matte', name:'哑光黑', price:600, tier:'r', color:'#2a2b2f', fin:'matte'},
  {id:'chrome', name:'镀铬银', price:2500, tier:'l', color:'#dfe3e8', fin:'chrome'},
  {id:'gilt', name:'鎏金', price:4500, tier:'l', color:'#e0ae3e', fin:'chrome'}
];
const WD_FIN = {solid:{r:.32, m:.3, n:'普通漆'}, metal:{r:.2, m:.65, n:'金属漆'}, matte:{r:.95, m:0, n:'哑光'}, chrome:{r:.1, m:.85, n:'镀铬'}};
/* decals are painted onto canvas strips and projected onto the car's own panels: side (along the car) and top (hood, roof, boot) */
function wdFlames(g, w, h, x0, len){
  for (let k = 0; k < 7; k++){
    const y = h * (.35 + k * .085), L = len * (.55 + .45 * Math.sin(k * 2.3 + 1) ** 2);
    const gr = g.createLinearGradient(x0, 0, x0 + L, 0); gr.addColorStop(0, '#ffe24a'); gr.addColorStop(.5, '#ff8a1e'); gr.addColorStop(1, '#d92b16');
    g.fillStyle = gr; g.strokeStyle = '#8a1a0c'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x0, y - h * .06); g.bezierCurveTo(x0 + L * .4, y - h * .1, x0 + L * .7, y - h * .02, x0 + L, y - h * .05);
    g.bezierCurveTo(x0 + L * .65, y + h * .01, x0 + L * .35, y + h * .08, x0, y + h * .05); g.closePath(); g.fill(); g.stroke();
  }
}
const WD_DECALS = [
  {id:'none', name:'不贴', desc:'干干净净', price:0, tier:'n'},
  {id:'stripes', name:'赛车条纹', desc:'车顶两道白条，侧面细线', price:150, tier:'n',
    side:g => { g.fillStyle = '#f6f4ee'; g.fillRect(0, 70, 512, 6); g.fillRect(0, 82, 512, 3); },
    top:g => { g.fillStyle = '#f6f4ee'; g.fillRect(96, 0, 24, 512); g.fillRect(136, 0, 24, 512); }},
  {id:'xmum', name:'XMUM 07', desc:'侧面印着 XMUM 和 07 号', price:120, tier:'n', read:true,
    side:g => { g.fillStyle = '#f6f4ee'; g.beginPath(); g.arc(256, 64, 36, 0, 7); g.fill(); g.fillStyle = '#b5442a'; g.font = '900 44px "Noto Sans SC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('07', 256, 66);
      g.fillStyle = '#f6f4ee'; g.font = '900 30px "Noto Sans SC",sans-serif'; g.fillText('XMUM', 130, 66); g.fillText('XMUM', 382, 66); }},
  {id:'checker', name:'棋盘格', desc:'车身下沿一圈黑白格', price:250, tier:'n',
    side:g => { for (let x = 0; x < 512; x += 16) for (let y = 0; y < 2; y++){ g.fillStyle = ((x / 16 + y) % 2) ? '#111' : '#f6f4ee'; g.fillRect(x, 92 + y * 16, 16, 16); } },
    top:g => { for (let y = 0; y < 512; y += 16) for (let x = 0; x < 2; x++){ g.fillStyle = ((y / 16 + x) % 2) ? '#111' : '#f6f4ee'; g.fillRect(112 + x * 16, y, 16, 16); } }},
  {id:'flames', name:'火焰', desc:'从车头烧到车门', price:350, tier:'r',
    side:(g, w, h) => wdFlames(g, w, h, 0, 300), top:(g, w, h) => { g.save(); g.translate(w, 0); g.rotate(Math.PI / 2); wdFlames(g, h, w, 0, 170); g.restore(); }},
  {id:'melon', name:'西瓜纹', desc:'整车变成一个西瓜', price:600, tier:'r',
    side:(g, w, h) => { g.fillStyle = '#2d6a29'; g.fillRect(0, 0, w, h); g.fillStyle = '#93c75f'; for (let k = 0; k < 4; k++){ const y0 = 14 + k * 30; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * .05 + k) * 4); for (let x = w; x >= 0; x -= 8) g.lineTo(x, y0 + 12 + Math.sin(x * .07 + k * 2) * 3); g.fill(); } },
    top:(g, w, h) => { g.fillStyle = '#2d6a29'; g.fillRect(0, 0, w, h); g.fillStyle = '#93c75f'; for (let k = 0; k < 5; k++){ const x0 = 18 + k * 50; g.beginPath(); for (let y = 0; y <= h; y += 8) g.lineTo(x0 + Math.sin(y * .05 + k) * 5, y); for (let y = h; y >= 0; y -= 8) g.lineTo(x0 + 16 + Math.sin(y * .07 + k * 2) * 4, y); g.fill(); } }},
  {id:'nwface', name:'奶娃贴纸', desc:'车门上一张奶娃大脸', price:900, tier:'r', read:true,
    side:g => { g.fillStyle = '#f2c64a'; g.strokeStyle = '#3b3920'; g.lineWidth = 3; g.beginPath(); g.ellipse(256, 66, 52, 46, 0, 0, 7); g.fill(); g.stroke();
      for (const s of [-1, 1]){ g.fillStyle = '#86c873'; g.beginPath(); g.arc(256 + s * 24, 52, 13, 0, 7); g.fill(); g.fillStyle = '#141210'; g.beginPath(); g.arc(256 + s * 24, 53, 7, 0, 7); g.fill(); }
      g.strokeStyle = '#141210'; g.lineWidth = 3; g.beginPath(); g.moveTo(240, 80); g.lineTo(272, 80); g.stroke(); }},
  {id:'galaxy', name:'星空涂装', desc:'整车一片星空', price:3000, tier:'l',
    side:(g, w, h) => { wdNebula(g, w, h, '#151a4d', [[.2, .4, .2, 'rgba(122,70,200,.6)'], [.6, .5, .25, 'rgba(40,110,210,.55)'], [.9, .3, .15, 'rgba(190,80,190,.4)']]); wdStars(g, w, h, 160); },
    top:(g, w, h) => { wdNebula(g, w, h, '#151a4d', [[.3, .2, .5, 'rgba(122,70,200,.5)'], [.6, .7, .6, 'rgba(40,110,210,.5)']]); wdStars(g, w, h, 180); }}
];
/* 雪邦赛道涂装：主线第 5 章的奖励（js/89-quest-data.js），quest:true 不在店里卖，拿到了才出现在贴花里 */
WD_DECALS.push({id:'sepang', name:'雪邦赛道涂装', desc:'Ben 师傅车队的旧涂装：赛道图、路肩红白条、33 号', price:0, tier:'l', quest:true, read:true,
  side:(g, w, h) => {
    g.fillStyle = '#16181d'; g.fillRect(0, 34, w, 64);
    for (let x = 0; x < w; x += 24){ g.fillStyle = (x / 24) % 2 ? '#f6f4ee' : '#d92b16'; g.fillRect(x, 98, 24, 14); }
    g.strokeStyle = '#ffd23a'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath();
    [[60, 80], [96, 46], [150, 50], [170, 74], [214, 70], [232, 46], [196, 40], [120, 40], [70, 56], [60, 80]].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    g.fillStyle = '#f6f4ee'; g.beginPath(); g.arc(330, 66, 30, 0, 7); g.fill();
    g.fillStyle = '#d92b16'; g.font = '900 40px "Noto Sans SC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('33', 330, 68);
    g.fillStyle = '#f6f4ee'; g.font = '900 24px "Noto Sans SC",sans-serif'; g.fillText('SEPANG', 438, 66); },
  top:(g, w, h) => {
    g.fillStyle = '#d92b16'; g.fillRect(100, 0, 26, h); g.fillStyle = '#f6f4ee'; g.fillRect(130, 0, 26, h);
    for (let y = 0; y < 64; y += 16) for (let x = 0; x < 2; x++){ g.fillStyle = ((y / 16 + x) % 2) ? '#111' : '#f6f4ee'; g.fillRect(100 + x * 28, y, 28, 16); } }});
const WD_PAINT = {}, WD_DECAL = {};
WD_PAINTS.forEach(p => { WD_PAINT[p.id] = p; WD.byId[p.id] = Object.assign({slot:'paint'}, p); });
WD_DECALS.forEach(d => { WD_DECAL[d.id] = d; WD.byId['d_' + d.id] = Object.assign({slot:'decal'}, d, {id:'d_' + d.id}); });
const wdDecalTex = (d, part) => d[part] ? wdTex('dc_' + d.id + part, part === 'side' ? 512 : 256, part === 'side' ? 128 : 512, d[part], true) : WD_TEX.blank();
const WD_DECAL_VS = 'varying vec3 vDcP; varying vec3 vDcN;\n';
function wdDecalHook(U){
  return sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + WD_DECAL_VS).replace('#include <begin_vertex>', '#include <begin_vertex>\nvDcP = position; vDcN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + WD_DECAL_VS + 'uniform sampler2D dcSide; uniform sampler2D dcTop; uniform vec3 dcDim; uniform float dcOn; uniform float dcRead;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - dcA;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .45, dcA);')
      .replace('#include <map_fragment>', `#include <map_fragment>
float dcA = 0.;   /* how much decal covers this pixel: decals are printed vinyl, not metal */
if (dcOn > .5){
  vec3 an = normalize(vDcN); float fl = (vDcP.x < 0. && dcRead > .5) ? -1. : 1.;
  vec4 s = texture2D(dcSide, vec2(.5 - fl * vDcP.z / dcDim.x, clamp(vDcP.y / dcDim.y, .002, .998)));
  vec4 t = texture2D(dcTop, vec2(.5 + vDcP.x / dcDim.z, .5 + vDcP.z / dcDim.x));
  float ws = smoothstep(.5, .8, abs(an.x)), wt = smoothstep(.55, .85, an.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, s.rgb, s.a * ws);
  diffuseColor.rgb = mix(diffuseColor.rgb, t.rgb, t.a * wt);
  dcA = max(s.a * ws, t.a * wt);
}`);
  };
}
/* metal and chrome paints need something to reflect: with no environment a metalness .85 surface renders almost black
   (鎏金 looked dark brown). One small sky-to-ground gradient, prefiltered once (PMREM), shared by those paints only;
   its strength follows the sky light so metallic cars don't glow at night. */
let wdEnvTex = null;
const wdEnvMats = new Set(), WD_ENV_K = {metal:.75, chrome:1.15};
function wdEnv(){
  if (wdEnvTex !== null) return wdEnvTex;
  try {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#9cc8ee'); gr.addColorStop(.42, '#e6eef4'); gr.addColorStop(.5, '#fff6e2'); gr.addColorStop(.56, '#9a9c8e'); gr.addColorStop(1, '#4e5a44');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(70, 30, 16, 9, 0, 0, Math.PI * 2); g.fill();   /* a sun-ish highlight */
    const tex = new THREE.CanvasTexture(cv); tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    const pm = new THREE.PMREMGenerator(renderer); wdEnvTex = pm.fromEquirectangular(tex).texture; pm.dispose(); tex.dispose();
    setInterval(() => {
      if (!wdEnvMats.size || typeof hemi === 'undefined') return;
      const sky = Math.max(.12, Math.min(1, (hemi.intensity + (typeof sun !== 'undefined' ? sun.intensity : 1)) / 1.76));   /* 1.76 = daytime hemi + sun: about .4 at night */
      for (const m of wdEnvMats) m.envMapIntensity = (m.userData.envK || 1) * sky;
    }, 500);
  } catch(e){ wdEnvTex = false; }
  return wdEnvTex;
}
/* paint a car: a paint id (stock = its own colour from the showroom) and a decal id. Sets color0 so the online ghost and repairs keep it. */
function carPaint(c, paintId, decalId, stockColor){
  const p = WD_PAINT[paintId] || WD_PAINT.stock, f = WD_FIN[p.fin], col = p.color || stockColor || c.color0;
  c.paint.color.set(col); c.paint.roughness = f.r; c.paint.metalness = f.m; c.color0 = col;
  const ek = WD_ENV_K[p.fin], env = ek ? wdEnv() : null;
  if (env){ c.paint.envMap = env; c.paint.userData.envK = ek; c.paint.envMapIntensity = ek; wdEnvMats.add(c.paint); c.paint.needsUpdate = true; }
  else if (c.paint.envMap){ c.paint.envMap = null; wdEnvMats.delete(c.paint); c.paint.needsUpdate = true; }
  const d = WD_DECAL[decalId] || WD_DECAL.none;
  if (d.id !== 'none' && !c.paint.userData.dc){
    const U = {dcSide:{value:null}, dcTop:{value:null}, dcDim:{value:new THREE.Vector3(c.T.L, c.T.H, c.T.W)}, dcOn:{value:0}, dcRead:{value:0}};
    c.paint.userData.dc = U; c.paint.onBeforeCompile = wdDecalHook(U); c.paint.needsUpdate = true;
  }
  const U = c.paint.userData.dc;
  if (U){ U.dcOn.value = d.id === 'none' ? 0 : 1; U.dcRead.value = d.read ? 1 : 0; U.dcSide.value = wdDecalTex(d, 'side'); U.dcTop.value = wdDecalTex(d, 'top'); }
  c.paintId = p.id; c.decalId = d.id;
}
