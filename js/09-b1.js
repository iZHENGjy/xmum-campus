/* XMUM 校园漫游 · B1 学生活动中心和旁边的球场：按真实校园重做（js/10-world.js 调用）
   照学校官网 360° 航拍（南、北、西三面）和网球场的地面全景建：两层红砖柱的底座，上面两圈带绿篱的白色长露台，三楼西头是露天的泳池平台，
   盖着一大片白色膜屋顶；东头是高出一截的球馆（蓝灰色金属屋面），中间夹着两座红砖楼梯间和空调机房；西北角一个白色圆顶；西面是条纹大台阶。
   东立面没有清楚的照片，是推测的。
   坐标：楼的中心为原点，x 向东、z 向南，单位米。b1Build() 建楼，b1Ground() 铺门前的地，b1Late() 在 js/42-gate.js 里让西面大台阶可以走上去。 */
'use strict';
const B1 = {x:0, z:0, st:null, X0:-61.2, X1:-52, XL:-47, Z0:-20.4, Z1:26.7, H:4.2, BOW:1.4};   /* the west steps: from X0 (ground) up to X1, a landing of height H back to XL, between Z0 and Z1 */
const B1C = {W:'#f3f2ee', W2:'#e2e0da', SOF:'#d9c6b8', BRICK:'#a5523c', BRICK2:'#964835', CAP:'#e4d8c9', CONC:'#7b7973', CONC2:'#66645f', DARK:'#2b3238', DECK:'#5c382c', LEAF:['#33662c', '#3f7431', '#2c5a28', '#527f36'], WARM:['#8f8232', '#743c30', '#5f8534']};
/* curtain wall: 4 x 4 cells of 4.4 m, each a pair of dark panes between thin mullions, here and there a drawn green curtain; the glow map lights some of them */
const b1Glass = (() => {
  const S2 = 256, K = FACADE_PX / S2, D = mkRng(8121), mk = () => { const c = document.createElement('canvas'); c.width = c.height = FACADE_PX; const g = c.getContext('2d'); g.scale(K, K); return [c, g]; }, [a, g] = mk(), [b, e] = mk();
  g.fillStyle = '#59646b'; g.fillRect(0, 0, S2, S2); e.fillStyle = '#000'; e.fillRect(0, 0, S2, S2);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++){
    const x = c * 32 + 1.2, y = r * 64 + 2, w = 29.6, h = 60, gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#27343c'); gr.addColorStop(1, '#46606c'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    if (D() < .25){ g.fillStyle = 'rgba(150,178,160,.5)'; g.fillRect(x, y + 16, w, h - 16); }
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 4, y, 7, h); g.fillStyle = '#59646b'; g.fillRect(x, y + 15, w, 1.6);
    if (D() < .42){ e.fillStyle = D() < .8 ? '#ffd08a' : '#eaf4ff'; e.fillRect(x, y, w, h); e.fillStyle = '#000'; e.fillRect(x, y + 15, w, 1.6); }
  }
  const tx = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t; };
  const m = new THREE.MeshStandardMaterial({map:tx(a), emissiveMap:tx(b), emissive:0xffffff, emissiveIntensity:0, roughness:.35, side:THREE.DoubleSide}); wallMats.push(m); return m;   /* applyTime() lights everything in wallMats */
})();

const b1Bow = v => { const t = (v - B1.Z0) / (B1.Z1 - B1.Z0); return t > 0 && t < 1 ? -B1.BOW * Math.sin(t * Math.PI) : 0; };   /* the steps swell out to the west in the middle */
/* o: {name, tag, desc, px, py, ghost:{wp, dp}: the old block, which stands in while the scenery is placed} */
function b1Build(o){
  const [x, z] = P(o.px, o.py), st = newStruct(o), prev = curStruct; curStruct = st; st.roofColor = '#eceae4'; Object.assign(B1, {x, z, st});
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); regGroup(st, g);
  const D = [], G = [], wq = {p:[], u:[], c:[]}, rr = mkRng(1701), C = B1C, DIM = WASH_WARM.map(v => v * .3), pick = l => l[(rr() * l.length) | 0];
  const bx = (x0, x1, y0, y1, z0, z1, col) => tbox(D, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, col);
  /* ---- a path round the building and things that run along it ---- */
  const path = p => { let s = 0; const n = p.length, seg = i => { const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, l]; };
    return p.map((q, i) => { const A = i ? seg(i - 1) : seg(0), B = i < n - 1 ? seg(i) : A, mx = A[0] + B[0], mz = A[1] + B[1], k = 2 / Math.max(.6, mx * mx + mz * mz); if (i) s += A[2]; return {x:q[0], z:q[1], nx:mx * k, nz:mz * k, s}; }); };   /* outward = to the right of the direction of travel */
  const at = (q, out, y) => [q.x + q.nx * out, y, q.z + q.nz * out];
  const sweep = (pp, prof) => { for (let i = 0; i < pp.length - 1; i++) for (let k = 0; k < prof.length - 1; k++){ const [o0, y0, col, down] = prof[k], [o1, y1] = prof[k + 1], ge = quadGeo(at(pp[i], o0, y0), at(pp[i + 1], o0, y0), at(pp[i + 1], o1, y1), at(pp[i], o1, y1), col || C.W); D.push(down ? under(ge) : ge); } };
  const walk = (pp, step, f) => { let i = 0; const L = pp[pp.length - 1].s; for (let s = step / 2; s < L; s += step){ while (pp[i + 1].s < s) i++; const a = pp[i], b = pp[i + 1], t = (s - a.s) / (b.s - a.s), m = (u, v) => u + (v - u) * t; f({x:m(a.x, b.x), z:m(a.z, b.z), nx:m(a.nx, b.nx), nz:m(a.nz, b.nz)}, s, b); } };
  const glass = (pp, out, y0, y1, row) => { for (let i = 0; i < pp.length - 1; i++){ const a = pp[i], b = pp[i + 1], A = at(a, out, y0), B = at(b, out, y0), T = at(b, out, y1), U = at(a, out, y1), u0 = a.s / 17.6 + row * .13, u1 = b.s / 17.6 + row * .13, v0 = row / 4, v1 = (row + 1) / 4, ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, ...T, ...A, ...T, ...U], 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], 2)); ge.computeVertexNormals(); G.push(ge); } };
  const glassX = (x0, x1, zz, y0, y1, row) => glass(path([[x0, zz], [x1, zz]]), 0, y0, y1, row), glassZ = (z0, z1, xx, y0, y1, row) => glass(path([[xx, z0], [xx, z1]]), 0, y0, y1, row);
  /* planting: a row of low-poly shrubs, and greenery hanging over the lip in front of them */
  const lump = (px, py, pz, r, sy, col) => { const ge = new THREE.IcosahedronGeometry(r, 0).rotateY(rr() * 6).rotateX(rr()).scale(1, sy, 1).translate(px, py, pz); D.push(geoTint(ge.index ? ge.toNonIndexed() : ge, col)); };
  const shrubs = (pp, out, y, size, warm, step) => walk(pp, step || 1.3, q => { const r = size * (.75 + rr() * .5), p = at(q, out + (rr() - .5) * .5, y + r * .45); lump(...p, r, .8 + rr() * .5, rr() < (warm || 0) ? pick(C.WARM) : pick(C.LEAF)); });
  const fringe = (pp, out, y) => { for (let i = 0; i < pp.length - 1; i++){ const a = pp[i], b = pp[i + 1], n = Math.max(1, Math.round((b.s - a.s) / 1.5)); let d0 = .2 + rr() * .35; for (let k = 0; k < n; k++){ const d1 = .15 + rr() * .5, t = k / n, u = (k + 1) / n, m = (f, s, v) => { const A = at(a, out, y), B = at(b, out, y); return [A[0] + (B[0] - A[0]) * f, y + v, A[2] + (B[2] - A[2]) * f]; }; D.push(quadGeo(m(t, 0, .12), m(u, 0, .12), m(u, 0, -d1), m(t, 0, -d0), pick(C.LEAF))); d0 = d1; } } };
  /* undersides: lit like a shaded wall, not from below, or the lawn turns them green. (Wound to face down, with normals that point up and to the north) */
  const under = ge => { const p = ge.attributes.position, n = ge.attributes.normal; for (let i = 0; i < p.count; i += 3) if (n.getY(i) > 0) for (const k of [0, 1, 2]){ const t = p.array[i * 3 + 3 + k]; p.array[i * 3 + 3 + k] = p.array[i * 3 + 6 + k]; p.array[i * 3 + 6 + k] = t; } for (let i = 0; i < p.count; i++) n.setXYZ(i, 0, .5, -.87); return ge; };
  const plate = (pts, y, col, down) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1]))); const ge = geoTint(new THREE.ShapeGeometry(s).toNonIndexed().rotateX(-Math.PI / 2).translate(0, y, 0), col); D.push(down ? under(ge) : ge); };
  /* the outline of the terraces: the long south side; the curved west end and the north side */
  const SP = [[-53, 21.5], [-57.6, 24.4], [-57.6, 27.5], [59.5, 27.5]].reverse(), curve = [];
  for (let i = 0; i <= 14; i++){ const t = i / 14, zz = 13 - 40.5 * t; curve.push([-52.6 - 7.4 * Math.sin(Math.min(1, t * 1.42) * Math.PI / 2) + (t > .72 ? (t - .72) * 5 : 0), zz]); }
  const S = path(SP), WN = path(curve.concat([[59.5, -27.5]])), flip = pp => pp.forEach(q => { q.nx = -q.nx; q.nz = -q.nz; });
  if (S[0].nz < 0) flip(S); if (WN[0].nx > 0) flip(WN);
  const OUT = SP.concat([[-52.6, 13]], curve, [[59.5, -27.5]]);

  /* ---- ground floor and first floor: red-brick piers 8.4 m apart, shop windows, a white spandrel, dark glazing above ---- */
  const ZW = 23.6, PIT = 8.4, NS = [12.6, 25.2];   /* NS: the steps on the north side */
  glassX(-50.4, 57, ZW, .3, 4.2, 0); glassX(-50.4, 57, ZW, 5.8, 7.9, 1);
  bx(-50.4, 57, 0, .35, ZW - .2, ZW + .25, C.W2); bx(-50.4, 57, 4.2, 5.8, ZW - .3, ZW + .7, C.W);
  for (const [a, b] of [[-54.5, NS[0]], [NS[1], 57]]){ glassX(a, b, -ZW, .3, 4.2, 2); glassX(a, b, -ZW, 5.8, 7.9, 3); bx(a, b, 4.2, 5.8, -ZW - .7, -ZW + .3, C.W); bx(a, b, 0, .35, -ZW - .25, -ZW + .2, C.W2); }
  const pier = (cx, s, z0, z1) => { const a = Math.min(z0, z1), b = Math.max(z0, z1), f = s > 0 ? b : a;
    bx(cx - 1.35, cx + 1.35, 0, 1.15, a - .06, b + .06, C.W); bx(cx - 1.3, cx + 1.3, 1.15, 7.3, a, b, C.BRICK); bx(cx - .78, cx + .78, 5.9, 7.3, Math.min(f, f + s * .07), Math.max(f, f + s * .07), C.CAP); bx(cx - 1.6, cx + 1.6, 7.3, 7.62, a - .2, b + .25, C.CAP); bx(cx - 1, cx + 1, 7.6, 7.95, a, b, C.SOF);
    if (s > 0) washQuad(wq, true, cx - .9, cx + .9, .3, 7.2, b + .12, WASH_WARM); };
  for (let k = -6; k <= 6; k++){ const cx = k * PIT + (k >= 0 ? 0 : PIT) + (k >= 0 ? 4.2 : -4.2); if (k === 6 || cx > 56) continue; pier(cx, 1, 24, 27.2); if (cx < NS[0] - 1.5 || cx > NS[1] + 1.5) pier(cx, -1, -24, -27.2); }
  pier(54.6, 1, 24, 27.2); pier(54.6, -1, -24, -27.2);
  for (let k = -6; k <= 6; k++){ const cx = k * PIT; if (cx > 56) continue;   /* beds between the piers; the bay in the middle is the way in */
    for (const s of [1, -1]){ if (s > 0 ? !k : cx > NS[0] - 5 && cx < NS[1] + 5) continue; bx(cx - 2.8, cx + 2.8, 0, .42, s > 0 ? 26 : -27.2, s > 0 ? 27.2 : -26, C.W2); for (let u = -2.3; u <= 2.4; u += .92) lump(cx + u, .62, s * 26.6, .5 + rr() * .16, .8, pick(C.LEAF)); }
    if (k && k % 2) bx(cx - 1, cx + 1, 3.55, 4.05, ZW + .1, ZW + .55, '#dfe3e4'); }
  for (const s of [1, -1]) bx(-59, 57, 0, .05, s > 0 ? ZW : -27.2, s > 0 ? 27.2 : -ZW, '#aaa69c');
  /* the south entrance: four glazed doors in a white frame, the name over them */
  bx(-2.9, 2.9, 0, .06, ZW, 27.3, '#6f3329'); bx(-2.7, 2.7, .1, 3.3, ZW + .05, ZW + .2, '#24313a'); for (let k = 0; k <= 4; k++) bx(-2.75 + k * 1.35, -2.63 + k * 1.35, .1, 3.3, ZW + .1, ZW + .32, C.W); bx(-2.9, 2.9, 3.3, 3.55, ZW, ZW + .5, C.W); for (const u of [-.18, .18, -2.5, 2.5]) bx(u - .04, u + .04, .9, 1.7, ZW + .2, ZW + .34, '#c9ced2');
  washQuad(wq, true, -2.8, 2.8, 4, .1, ZW + .36, WASH_WARM, .2, .7); washQuad(wq, true, -50, 57, 7.8, 5.8, ZW + .74, DIM, .1, .75);
  /* the north steps, white cheeks */
  { const n = 12, [a, b] = NS; for (let k = 0; k < n; k++) bx(a, b, 0, B1.H * (k + 1) / n, -27.2 + k * .48, -27.2 + (k + 1) * .48, k % 4 < 2 ? '#8d8f91' : '#cbc7bd'); bx(a, b, 0, B1.H, -21.5, -18.6, '#a9a7a1'); for (const u of [a, b]) wedge(D, u - .25, u + .25, -27.3, -21, 1.1, 5.3, C.W); glassX(a, b, -18.6, B1.H, 7.9, 0); for (const u of [a, b]) bx(u - .2, u + .2, 0, 7.9, -24.3, -18.4, C.W); }

  /* ---- the two terraces: a sloping soffit, a white lip, a trough of planting behind it ---- */
  plate(OUT, 7.85, C.SOF, 1); plate(OUT, 13, '#e6e0d8', 1); plate(OUT, 14.4, '#bcb8ae');
  const low = [[-2.9, 7.9, C.SOF, 1], [0, 9.2], [0, 10.25], [-.35, 10.25], [-.35, 9.9, '#5b4634'], [-1.9, 9.9], [-1.9, 10.2], [-2.1, 10.2], [-2.1, 9.4, '#bcb8ae'], [-4, 9.4]];
  const high = d => [[-3, 13, '#e6e0d8', 1], [0, 13.15], [0, 15], [-.35, 15], [-.35, 14.7, '#5b4634'], [-d, 14.7], [-d, 15.05], [-d - .2, 15.05], [-d - .2, 14.4]];
  /* the lower west band is a gallery with a railing; the planted trough starts again round the corner */
  const cut = curve.length - 1, Wp = WN.slice(0, cut + 1), Np = path([[WN[cut].x, WN[cut].z], [59.5, -27.5]]); if (Np[0].nz > 0) flip(Np);
  sweep(S, low); sweep(Np, low); sweep(Wp, [[-2.9, 7.9, C.SOF, 1], [0, 8.3], [0, 9.6], [-.3, 9.6], [-.3, 9.3, '#a9a7a1'], [-4, 9.3]]);
  sweep(S, high(2)); sweep(WN, high(4));
  for (const y of [10.05, 10.5]) sweep(Wp, [[-.15, y, '#6b7074'], [-.15, y + .07]]); walk(Wp, 1.6, q => { const p = at(q, -.15, 10); bx(p[0] - .04, p[0] + .04, 9.5, 10.55, p[2] - .04, p[2] + .04, '#6b7074'); });
  for (const pp of [S, Np]){ fringe(pp, .05, 10.25); shrubs(pp, -1.1, 10, .78); }
  fringe(S, .05, 15); fringe(WN, .05, 15); shrubs(S, -1.1, 14.8, .82, .06); for (const [d, s] of [[-1.1, .72], [-2.6, .85]]) shrubs(WN, d, 14.8, s, .38);
  for (let k = 0; k < 9; k++){ const px = -52 + k * 5.2; for (let j = 0; j < 3; j++) lump(px, 15.7 + j * .72, 25.7, .46 - j * .07, 1, C.LEAF[2]); }   /* clipped trees on the south terrace */
  glass(S, -3.4, 9.4, 13, 1); glass(Np, -3.2, 9.4, 13, 2); glass(Wp, -3.2, 9.3, 13, 3);
  washQuad(wq, true, -56, 57, 12.9, 9.6, 24.3, DIM, .25, .85);

  /* ---- west: the steps, the landing under the gallery, three tall brick fins carrying the roof, a flight from the gallery ---- */
  { const n = 14, dx = (B1.X1 - B1.X0) / n, {X0, XL, Z0, Z1, H} = B1, col = i => i % 4 < 2 ? '#d5d0c4' : '#8b8c8e';
    const NZ = 12, zs = [...Array(NZ + 1)].map((_, k) => Z0 + (Z1 - Z0) * k / NZ), strip = (xa, ya, xb, yb, c) => { for (let k = 0; k < NZ; k++){ const z0 = zs[k], z1 = zs[k + 1], p = b1Bow(z0), q = b1Bow(z1); D.push(quadGeo([xa + p, ya, z0], [xa + q, ya, z1], [xb + q, yb, z1], [xb + p, yb, z0], c)); } };
    for (let i = 0; i < n; i++){ const a = X0 + i * dx, y = H * (i + 1) / n; strip(a, y - H / n, a, y, '#dcd8cd'); strip(a, y, a + dx + .01, y, col(i)); }
    for (let k = 0; k < NZ; k++) D.push(quadGeo([X1L() + b1Bow(zs[k]), H, zs[k]], [XL, H, zs[k]], [XL, H, zs[k + 1]], [X1L() + b1Bow(zs[k + 1]), H, zs[k + 1]], '#a9a69d'));
    for (let k = 0; k < 20; k++){ const a = Z0 + (Z1 - Z0) * k / 20; if (k % 2) D.push(quadGeo([-51.6, H + .02, a], [XL, H + .02, a], [XL, H + .02, a + (Z1 - Z0) / 20], [-51.6, H + .02, a + (Z1 - Z0) / 20], '#cfcabe')); }
    for (const zz of [Z0 - .1, Z1 + .3]) wedgeX(D, X0 - .3, X1L(), zz - .28, zz + .28, .9, H + 1, C.W); function X1L(){ return B1.X1; }
    bx(B1.X1, XL, 0, H + 1, Z1 + .02, Z1 + .58, C.W); bx(-50.6, XL, H + 1, 7.9, Z1 - .2, Z1 + .4, C.W);
    glassZ(Z0, Z1, XL, H, 7.9, 0); for (const zz of [-20, -11, -2, 7]) bx(XL - .5, XL + .3, H, 7.9, zz - .7, zz + .7, C.BRICK2);
    for (const zz of [-6.5, 2.5]) { bx(XL - .3, XL + .1, H, H + 2.9, zz - 1.5, zz + 1.5, '#24313a'); for (const u of [-1.5, 0, 1.5]) bx(XL - .4, XL, H, H + 2.9, zz + u - .06, zz + u + .06, C.W); }
    /* the block under the north-west corner, with its brick corner pier */
    bx(-58.4, XL, 0, 7.9, -26.4, Z0, C.W2); bx(-59.6, -57.4, 0, 8, -27, -24.6, C.BRICK); for (const [a, b] of [[-57.2, -52.8], [-51.2, -47.2]]){ bx(a, b, 1.1, 3.9, -26.55, -26.35, C.DARK); bx(a, b, 5, 7.2, -26.55, -26.35, C.DARK); for (let u = a + 1.1; u < b; u += 1.1) bx(u - .05, u + .05, 1.1, 7.2, -26.6, -26.4, C.W2); } bx(-52.8, -51.2, 0, 7.9, -26.9, -26.3, C.BRICK);
    for (const [zz, w] of [[15.4, 1.9], [19.6, 1.9], [24.4, 2.6]]) bx(-53.4, -49.6, 0, 17.9, zz - w / 2, zz + w / 2, C.BRICK);
    /* the flight down from the gallery */
    { const a = [-56.3, 5.4], b = [-55, 12.9], m = 16; for (let k = 0; k < m; k++){ const t = k / m, px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t, y = 9.3 - (9.3 - 4) * t; bx(px - .9, px + .9, y - .55, y, pz, pz + (b[1] - a[1]) / m + .02, '#c9c5bb'); }
      for (const s of [-1, 1]) D.push(quadGeo([a[0] + s, 8.6, a[1]], [b[0] + s, 3.4, b[1]], [b[0] + s, 5, b[1]], [a[0] + s, 10.3, a[1]], C.W)); }
    washZ(-20, 26, XL - .55, 7.7, 4.3); function washZ(z0, z1, xx, ya, yb){ washQuad(wq, false, z0, z1, ya, yb, xx, WASH_WARM, .15, .8); } }

  /* ---- the pool on the third floor under its white membrane roof; open to the west ---- */
  plate([[10, 14.6], [-51.6, 14.6]].concat(WN.slice(0, 11).map(q => { const p = at(q, -4.1, 0); return [p[0], p[2]]; }).filter(p => p[1] < 14 && p[1] > -12.6), [[-54, -12.6], [10, -12.6]]), 14.46, C.DECK); bx(-42.5, 6.5, 14.5, 14.56, -9.5, 8.5, '#cdb583'); bx(-42, 6, 14.5, 14.62, -9, 8, '#1f6493');
  for (let k = 1; k < 7; k++) bx(-41.6, 5.6, 14.62, 14.64, -9 + k * 2.43 - .11, -9 + k * 2.43 + .11, '#123f66');
  glassX(-42, 10, -13, 14.5, 18.2, 1); glassX(-50, 10, 15, 14.5, 17.8, 2); bx(9.6, 10.2, 14.4, 20.4, -13, 15, C.W2);
  { const x0 = -43.5, x1 = 10.4, z0 = -13.8, z1 = 15.6, zm = (z0 + z1) / 2, E = 20.4, R = 22.3, n = 8;
    for (let k = 0; k < n; k++){ const a = x0 + (x1 - x0) * k / n, b = x0 + (x1 - x0) * (k + 1) / n, c = k % 2 ? '#f6f5f1' : '#fbfaf7'; D.push(quadGeo([a, E, z1], [b, E, z1], [b, R, zm], [a, R, zm], c), quadGeo([a, E, z0], [b, E, z0], [b, R, zm], [a, R, zm], c)); }
    for (const [zz, y] of [[z0, E], [z1, E]]) bx(x0, x1, y - .22, y + .02, zz - .08, zz + .08, '#dcdad4');
    for (let k = 0; k <= 7; k++){ const a = x0 + .3 + (x1 - x0 - .6) * k / 7; for (const zz of [z0, z1]){ D.push(geoTint(rodGeo(.24, .24, [a, E - .35, zz], [a, R - .4, zm], 4).toNonIndexed(), '#74332a')); bx(a - .22, a + .22, zz < 0 ? 18 : 18.6, E - .2, zz + (zz < 0 ? .9 : -.9) - .22, zz + (zz < 0 ? .9 : -.9) + .22, '#74332a'); D.push(geoTint(new THREE.CylinderGeometry(.38, .38, 4, 8).translate(a, 16.4, zz + (zz < 0 ? 1.8 : -1.8)).toNonIndexed(), C.W)); } }
    washQuad(wq, false, z0 + 1, z1 - 1, 14.6, 19.5, 9.4, [.35, .7, 1], .1, .8); }
  /* the white dome on the north-west corner, a glass drum under it */
  { const dx = -50.4, dz = -18.4, ring = r => { const p = []; for (let i = 0; i <= 18; i++){ const a = i / 18 * Math.PI * 2; p.push([dx + Math.cos(a) * r, dz + Math.sin(a) * r]); } return path(p); }, R = 10.1;
    glass(ring(4.9), 0, 14.4, 17.7, 3); for (let i = 0; i < 9; i++){ const a = i / 9 * Math.PI * 2; D.push(geoTint(new THREE.CylinderGeometry(.22, .22, 3.3, 6).translate(dx + Math.cos(a) * 5.6, 16.05, dz + Math.sin(a) * 5.6).toNonIndexed(), C.W)); }
    D.push(geoTint(new THREE.CylinderGeometry(6.6, 6.6, .55, 28).translate(dx, 17.95, dz).toNonIndexed(), C.W), geoTint(new THREE.SphereGeometry(R, 28, 5, 0, Math.PI * 2, 0, .655).translate(dx, 18.2 - R * Math.cos(.655), dz).toNonIndexed(), '#faf9f6')); }

  /* ---- roof slabs either side of the pool: a white frame round grey concrete, a green line along the outer edge ---- */
  const slabTop = (x0, x1, z0, z1, y) => { bx(x0, x1, y - .05, y + .02, z0, z1, C.CONC2); const n = Math.max(1, Math.round((x1 - x0) / 13)); for (let k = 0; k < n; k++){ const a = x0 + (x1 - x0) * k / n + .35, b = x0 + (x1 - x0) * (k + 1) / n - .35; bx(a, b, y, y + .12, z0 + .3, z1 - .3, k % 2 ? C.CONC : '#827f79'); }
    for (const zz of [z0, z1]) bx(x0 - .3, x1 + .3, y, y + .62, zz - .28, zz + .28, C.W); for (const xx of [x0, x1]) bx(xx - .28, xx + .28, y, y + .62, z0, z1, C.W); };
  { const R = path([[46.4, 29.3], [-61, 29.3], [-55.8, 14.4]]); if (R[0].nz < 0) flip(R);
    plate([[46.4, 29.3], [-61, 29.3], [-55.8, 14.4], [46.4, 14.4]], 18.95, C.CONC2);
    sweep(R, [[-8, 17.7, '#ebe7e0', 1], [0, 18.55], [0, 19.15], [-.45, 19.15], [-.45, 18.9]]); plate([[46.4, 21.4], [-50, 21.4], [-50, 14.4], [46.4, 14.4]], 17.7, '#ebe7e0', 1); bx(46, 46.4, 17.7, 19.15, 14.4, 29.2, C.W);
    for (let k = 0; k < 13; k++) bx(-54 + k * 8, -53.7 + k * 8, 18.95, 19.1, 26.4, 28.9, C.W2);
    slabTop(-54.5, 44.5, 16.2, 26, 18.95); fringe(R, .04, 19.15); shrubs(R, -.6, 19.05, .3, 0, 1); }
  for (const xx of [-36, -20, -3]) bx(xx - .55, xx + .55, 14.4, 17.9, 21.2, 22.3, C.W);
  glass(path([[-10, 15.4], [-7, 18.6], [-1, 20.6], [46, 20.6]]), 0, 14.4, 17.8, 0);
  { const N = path([[-43, -12.6], [-43, -23.6], [46, -23.6]]); if (N[1].nz > 0) flip(N); plate([[-43, -12.6], [-43, -23.6], [46, -23.6], [46, -12.6]], 18.7, C.CONC2); sweep(N, [[-1.2, 18, '#ebe7e0', 1], [0, 18.15], [0, 18.95], [-.45, 18.95], [-.45, 18.7]]); fringe(N, .04, 18.95); plate([[-42, -12.6], [-42, -22.6], [46, -22.6], [46, -12.6]], 18, '#ebe7e0', 1);
    slabTop(-40.6, 2.6, -21.6, -14.6, 18.7); glassX(-40, 46, -22, 14.4, 18.1, 3); glassZ(-22, -13, -40, 14.4, 18.1, 1); }

  /* ---- the sports hall on the east: a white ledge all round, a parapet, the pale blue metal roof; plant yard and two brick stair towers on its west side ---- */
  bx(10.2, 57, 14.4, 19.6, -15.6, 15.8, C.W); bx(9.4, 59.8, 19.6, 20.5, -17.6, 19.4, C.W); plate([[9.4, -17.6], [59.8, -17.6], [59.8, 19.4], [9.4, 19.4]], 19.58, '#ebe7e0', 1); bx(9.8, 59.4, 20.45, 20.56, -17.2, 19, C.CONC);
  { const x0 = 11.4, x1 = 58.4, z0 = -15.6, z1 = 16, xr = 23.6, yt = 24.6; for (const zz of [z0, z1]) bx(x0, x1, 20.5, yt, zz - .2, zz + .2, C.W); for (const xx of [x0, xr, x1]) bx(xx - .2, xx + .2, 20.5, xx === xr ? yt - .7 : yt, z0, z1, xx === xr ? C.W2 : C.W);
    const xm = (xr + x1) / 2, n = 24; for (const [a, b, ya, yb] of [[xr, xm, 23.7, 24.45], [xm, x1, 24.45, 23.7]]) for (let k = 0; k < n; k++){ const p = z0 + (z1 - z0) * k / n, q = z0 + (z1 - z0) * (k + 1) / n; D.push(quadGeo([a, ya, p], [b, yb, p], [b, yb, q], [a, ya, q], k % 2 ? '#6f97a9' : '#7ba2b3')); }
    for (const u of [30, 38, 46, 54]) for (const [zz, s] of [[z1, 1], [z0, -1]]) bx(u - 1, u + 1, 23.2, 23.6, Math.min(zz, zz + s * .9), Math.max(zz, zz + s * .9), C.W);
    for (const zz of [z0 - .22, z1 + .22]) for (let k = 0; k < 9; k++) bx(26 + k * 3.7, 26.06 + k * 3.7, 20.6, 24.5, zz - .03, zz + .03, '#d3d1cb');
    bx(12, 23, 20.6, 20.7, z0, z1, '#56585a'); for (let r = 0; r < 4; r++) for (let k = 0; k < 10; k++){ if (r === 3 && k > 6) continue; const u = 13.6 + r * 2.5, v = -11 + k * 1.95; bx(u - .7, u + .7, 20.7, 22.3, v - .75, v + .75, '#dfe1e0'); bx(u - .45, u + .45, 22.3, 22.36, v - .5, v + .5, '#4a4f53'); }
    for (const v of [11.6, 14]) for (const u of [15, 19.5]) bx(u - 1.6, u + 1.6, 20.7, 23.1, v - .95, v + .95, '#e6e7e5'); }
  for (const [x0, x1, z0, z1, yt] of [[3.6, 9.8, -22.8, -16.4, 23.4], [12, 20.4, -20.6, -14.6, 26.2]]){ bx(x0, x1, 14.4, yt - 1.2, z0, z1, C.BRICK); bx(x0 - .15, x1 + .15, yt - 1.2, yt, z0 - .15, z1 + .15, C.W); bx(x0 + .5, x1 - .5, yt - .02, yt + .04, z0 + .5, z1 - .5, C.CONC); for (const u of [x0, x1]) bx(u - .12, u + .12, 14.4, yt - 1.2, z0 - .12, z0 + .12, C.W); bx((x0 + x1) / 2 - 1.6, (x0 + x1) / 2 + 1.6, yt - 2.6, yt - 1.7, z0 - .06, z0 + .1, C.DARK); }
  /* the two open corners at the east end: a slab on tall white columns */
  for (const s of [1, -1]){ const a = s > 0 ? 15.8 : -27.4, b = s > 0 ? 28.8 : -15.6; bx(46.6, 60.2, 19.3, 20.3, a, b, C.W); plate([[46.6, a], [60.2, a], [60.2, b], [46.6, b]], 19.28, '#ebe7e0', 1); slabTop(47.4, 59.5, a + .7, b - .7, 20.28); for (const u of [48.4, 57.6]) bx(u - .8, u + .8, 14.4, 19.3, s * 24.6 - .8, s * 24.6 + .8, C.W); }

  /* ---- the east end (no clear picture of it: plain bands carried round, strip windows, brick at the corners and round the service door) ---- */
  for (const [y0, y1] of [[8.2, 10.25], [13.1, 15]]) bx(56.9, 59.6, y0, y1, -27.5, 27.5, C.W);
  glassZ(-23.6, 23.6, 57, .3, 7.9, 2); glassZ(-24.2, 24.2, 57, 10.2, 13.1, 3); glassZ(-15.6, 15.8, 57.05, 15.3, 18.6, 1); bx(56.8, 57.3, 4.1, 5.8, -23.6, 23.6, C.W);
  for (const zz of [-22, -13.2, -4.4, 4.4, 13.2]) bx(57, 59.3, 0, 8.2, zz - 1.2, zz + 1.2, C.BRICK); bx(57, 59.9, 0, 19.3, 21.2, 27.4, C.BRICK); bx(57, 59.4, 3.4, 3.7, -3.2, 3.2, C.W); bx(57.02, 57.25, .1, 3.3, -2, 2, '#24313a');

  /* ---- meshes ---- */
  const parts = [], mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); parts.push(m); };
  mk(geoMerge(D), LY3_MAT); mk(geoMergeUV(G), b1Glass); washMesh(wq, g);
  const pq = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.35), plaqueMat('学生活动中心')); pq.position.set(0, 5, ZW + .76); g.add(pq); parts.push(pq);
  parts.forEach(m => { m.userData.info = o; pickables.push(m); });
  /* wd is not the depth of the block but what keeps frontPoint() (js/50-missions.js) at z + 37.4: the arcade's door and the delivery spot stay where they were */
  infos.push(o); Object.assign(o, {wx:x, wz:z, wd:60.8, wrot:0, _reg:true});
  /* ---- solid parts; the old block and its porch stand in until lateColsSwap() ---- */
  const gw = o.ghost.wp * .6, gd = o.ghost.dp * .6, solid = (x0, x1, z0, z1, gh) => { const c = addBox(x + (x0 + x1) / 2, z + (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0); c.dead = true; LATE_COLS.push([c, gh, st]); };
  solid(-46.8, 60, -27.3, 24.2, addBox(x, z, gw / 2 + .7, gd / 2 + .7, 0)); LATE_COLS.push([null, addBox(x, z + gd / 2 + 1, gw * .13 + .5, 3, 0), st]);
  solid(-50.8, -2.9, 24, 27.3); solid(2.9, 60, 24, 27.3);                       /* the south front either side of the way in */
  solid(-61.5, -46.6, -27.3, B1.Z0 + .2); solid(-61.5, -46.6, B1.Z1, 27.3);      /* the cheeks of the west steps */
  for (const [zz, w] of [[15.4, 1.9], [19.6, 1.9], [24.4, 2.6]]) solid(-53.4, -49.6, zz - w / 2, zz + w / 2); solid(-57.3, -54, 8.6, 12.9);
  addFp({t:0, x, z, w:120, d:55, rot:0, color:'#eceae4'}); addLabel(o.name, x, 31, z);
  curStruct = prev; return st;
}
/* a wall whose top slopes: along z (wedge) or along x (wedgeX), from height ya to yb */
function wedge(list, x0, x1, z0, z1, ya, yb, col){ const p = (x, y, z) => [x, y, z]; list.push(quadGeo(p(x0, 0, z0), p(x0, 0, z1), p(x0, yb, z1), p(x0, ya, z0), col), quadGeo(p(x1, 0, z0), p(x1, 0, z1), p(x1, yb, z1), p(x1, ya, z0), col), quadGeo(p(x0, ya, z0), p(x0, yb, z1), p(x1, yb, z1), p(x1, ya, z0), col), quadGeo(p(x0, 0, z0), p(x1, 0, z0), p(x1, ya, z0), p(x0, ya, z0), col)); }
function wedgeX(list, x0, x1, z0, z1, ya, yb, col){ const p = (x, y, z) => [x, y, z]; list.push(quadGeo(p(x0, 0, z0), p(x1, 0, z0), p(x1, yb, z0), p(x0, ya, z0), col), quadGeo(p(x0, 0, z1), p(x1, 0, z1), p(x1, yb, z1), p(x0, ya, z1), col), quadGeo(p(x0, ya, z0), p(x1, yb, z0), p(x1, yb, z1), p(x0, ya, z1), col), quadGeo(p(x0, 0, z0), p(x0, 0, z1), p(x0, ya, z1), p(x0, ya, z0), col)); }

/* ---------- the ground round it: striped paving at the foot of the west steps, and between the south front and the courts what is really there:
   dark brick aprons in the bays, a row of grey parking bays, a red-brick drive. All flat, nothing to bump into ---------- */
function b1Ground(){
  const {x, z} = B1, F = [], rr = mkRng(552), BR = ['#7f3f32', '#7b3c30', '#833f33', '#783a2e'], q = (x0, x1, z0, z1, y, col) => F.push(quadGeo([x + x0, y, z + z1], [x + x1, y, z + z1], [x + x1, y, z + z0], [x + x0, y, z + z0], col));
  for (let k = 0; k < 5; k++) q(-65.6 + k * .88, -65.6 + (k + 1) * .88, B1.Z0, B1.Z1, .05, k % 2 ? '#8b8c8e' : '#bdb8ac');
  q(-65.6, B1.X0, -27.5, B1.Z0, .05, '#b9b5ab'); q(-65.6, 60, -29.5, -27.2, .05, '#b9b5ab');
  for (let i = 0; i < 42; i++) for (let j = 0; j < 2; j++) q(-65.6 + i * 3, -65.6 + (i + 1) * 3, 35.6 + j * 2.8, 35.6 + (j + 1) * 2.8, .05, BR[(rr() * 4) | 0]);
  for (let j = 0; j < 3; j++) q(-65.6, -61.5, 27.3 + j * 2.8, Math.min(35.6, 27.3 + (j + 1) * 2.8), .05, BR[j]);
  q(-3.6, 3.6, 27.3, 35.6, .055, '#6f3329'); for (const s of [-1, 1]) q(s * 3.75 - .15, s * 3.75 + .15, 27.3, 35.6, .06, '#d9d4c8');
  for (let k = -6; k <= 6; k++) if (k) q(k * 8.4 - 2.9, k * 8.4 + 2.9, 27.3, 30.9, .055, '#5f352b');
  q(60, 63.4, -29.5, 35.45, .05, '#b9b5ab');
  /* parking bays, with gaps for the bicycle racks (x = ±34) and planted strips */
  for (const [a, b] of [[-59, -38], [-30, -7], [7, 30], [38, 58]]){ q(a, b, 31, 35.5, .05, '#83817a'); const n = Math.round((b - a) / 2.6); for (let k = 0; k <= n; k++) q(a + (b - a) * k / n - .06, a + (b - a) * k / n + .06, 31, 35.5, .06, '#efece4'); }
  for (const s of [-1, 1]) q(s * 34 - 3.4, s * 34 + 3.4, 31.4, 35.5, .05, '#b9b5ab');
  q(-61.5, 63.4, 35.45, 35.65, .065, '#d9d4c8'); q(-65.6, 60.4, 41.15, 41.4, .065, '#d9d4c8');
  const m = new THREE.Mesh(geoMerge(F), regWet(flatMat('#ffffff', 5, {vertexColors:true}), .4)); m.receiveShadow = true; scene.add(m);
}

/* the west steps can be walked and driven up: the ground there follows them (called from js/42-gate.js, after azBuild) */
function b1Late(){
  const B1Y = campusRaw(CF.B1.nx, CF.B1.nz), base = terrainY, {X0, X1, XL, Z0, Z1, H} = B1;
  terrainY = function(x, z){ const u = x - B1.x, v = z - B1.z; if (u < X0 - B1.BOW || u > XL + .5 || v < Z0 || v > Z1 || B1.st.gone || AZ.flat) return base(x, z);
    return Math.max(base(x, z), B1Y + H * Math.min(1, Math.max(0, u - b1Bow(v) - X0) / (X1 - X0))); };
}
