/* XMUM 校园漫游 · 奶娃模型和动画 */
'use strict';
/* ---------- 奶娃 (smooth low-poly homage) ----------
   Proportions follow the reference picture: a big soft pear, no neck but a hollow throat, a small pointed snout pushed forward,
   the back one long slope, thick arms that grow out of the shoulders, dark hands resting on the belly, big flat feet. */
const NAI_S = 1.3;
/* rounded capsule hanging down from the origin: top cap radius r0, bottom cap radius r1 centred at y = -len */
function nwCapsule(r0, r1, len, seg, n){
  const pts = []; n = n || 6;
  for (let i = 0; i <= n; i++){ const a = -Math.PI / 2 + i / n * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r1, -len + Math.sin(a) * r1)); }
  for (let i = 1; i <= n; i++){ const a = i / n * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0)); }
  return smoothNormals(new THREE.LatheGeometry(pts, seg || 16), 70);
}
const nwBlob = (r, sx, sy, sz, x, y, z, rx, ry, rz, ws, hs) => geoAt(new THREE.SphereGeometry(r, ws || 16, hs || 12), x, y, z, rx, ry, rz, sx, sy, sz);
const nwSmooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/* half the body's width by height (y in model units, 0 = sole, 1.825 = crown); SplineCurve gives every stretch between two points the same
   number of rings, so the points sit closer together round the snout and over the crown */
const NW_PROFILE = new THREE.SplineCurve([[0,.5],[.2,.517],[.335,.58],[.415,.68],[.45,.8],[.447,.94],[.412,1.08],[.353,1.22],[.293,1.34],[.25,1.43],[.226,1.5],[.214,1.555],[.208,1.6],[.202,1.65],[.189,1.705],[.163,1.755],[.12,1.795],[.064,1.818],[0,1.825]]
  .map(([r, y]) => new THREE.Vector2(r, y))).getPoints(72);
NW_PROFILE[0].x = 0; NW_PROFILE[NW_PROFILE.length - 1].x = 0;
/* the side view: at each height where the middle of the body lies (z), and how deep the front and the back are compared with the half width */
const nwCurve = pts => {
  const P = new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(96);
  return y => {
    if (y <= P[0].x) return P[0].y; let a = 0, b = P.length - 1; if (y >= P[b].x) return P[b].y;
    while (b - a > 1){ const m = a + b >> 1; if (P[m].x <= y) a = m; else b = m; }
    return P[a].y + (P[b].y - P[a].y) * (y - P[a].x) / Math.max(1e-6, P[b].x - P[a].x);
  };
};
const nwLean = nwCurve([[.5,.02],[.7,.04],[.86,.055],[1.02,.05],[1.18,.03],[1.32,.012],[1.43,.006],[1.5,.022],[1.58,.05],[1.66,.074],[1.74,.09],[1.825,.094]]);
const nwFront = nwCurve([[.5,1.04],[.7,1.06],[.86,1.09],[1.02,1.06],[1.18,1.0],[1.32,.93],[1.43,.89],[1.5,.9],[1.58,.95],[1.66,.98],[1.74,.97],[1.825,.95]]);
const nwBack = nwCurve([[.5,1],[.7,1.06],[.95,1.1],[1.18,1.15],[1.36,1.22],[1.5,1.24],[1.62,1.2],[1.72,1.13],[1.825,1.05]]);
/* body shapes (js/32-wardrobe.js adds more): w = girth, belly = how far the front bulges, s = overall size.
   nwW / nwBk hold the shape that makeNaiwa is building right now; every helper below reads them. */
const NW_SHAPES = {std:{w:1, belly:.2, s:1}};
let nwW = 1, nwBk = .2;
function nwR(y){
  const P = NW_PROFILE; if (y <= P[0].y) return 0;
  for (let i = 1; i < P.length; i++) if (P[i].y >= y){ const a = P[i - 1], b = P[i]; return (a.x + (b.x - a.x) * (y - a.y) / Math.max(1e-6, b.y - a.y)) * nwW; }
  return 0;
}
const NW_MOUTH = 1.592;
/* the snout: rounded above, tucked in below, so the throat stays hollow */
const nwBeak = (y, c) => { if (c <= 0) return 0; const d = y - NW_MOUTH; return .045 * Math.exp(-Math.pow(d / (d > 0 ? .075 : .06), 2)) * Math.pow(c, 4); };
/* deform a point that sits on (or off) the round lathe surface; th = angle round the body (0 = front) */
function nwShape(x, y, z, r){
  const c = r > 1e-6 ? z / r : 0;
  const zz = z > 0 ? z * nwFront(y) * (1 + (nwBk - .2) * Math.exp(-Math.pow((y - .86) / .3, 2))) + nwBeak(y, c) * Math.min(1, r / .12) : z * nwBack(y);
  return [x, y, zz + nwLean(y)];
}
function nwOnBody(th, y, off){ const r = nwR(y) + (off || 0); return nwShape(Math.sin(th) * r, y, Math.cos(th) * r, r); }
/* the way the skin faces at (th, y) */
function nwNormal(th, y){
  const e = .01, a = nwOnBody(th - e, y), b = nwOnBody(th + e, y), c = nwOnBody(th, y - e), d = nwOnBody(th, y + e);
  const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = new THREE.Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2]); return u.cross(v).normalize();
}
/* warm shade painted on the skin, multiplied with its colour: the hollow of the throat, the underside of the belly */
function nwTint(y, c, out){
  const th = Math.acos(Math.max(-1, Math.min(1, c))), pit = .75 * Math.exp(-Math.pow((y - 1.1) / .11, 2) - Math.pow((th - 1.25) / .3, 2));   /* pit: the fold under the arm */
  const k = Math.min(1, pit + .62 * Math.exp(-Math.pow((y - 1.47) / .085, 2)) * Math.pow(Math.max(0, c), .8) + .55 * nwSmooth((.74 - y) / .26));
  out[0] = 1 - .05 * k; out[1] = 1 - .24 * k; out[2] = 1 - .5 * k; return out;
}

/* run fn with a body shape active (the builders above read nwW / nwBk) */
function nwWith(shapeKey, fn){
  const sh = NW_SHAPES[shapeKey] || NW_SHAPES.std, pw = nwW, pb = nwBk; nwW = sh.w; nwBk = sh.belly;
  try { return fn(sh); } finally { nwW = pw; nwBk = pb; }
}

/* Arm angles are given for the left arm (+x side); the right arm mirrors z.
   s = shoulder {x: forward(-)/back(+), z: out(+)/in(-)}, e = elbow {x: bend forward(-), z: in(-)} */
const NW_REST = {sx:-.33, sz:.65, ex:-1.13, ez:-.7};

/* ---------- arms ----------
   One skin from the shoulder to the wrist. Its rim lies on the body and takes the body's own normals, so there is no seam; from there every
   point follows the body, the upper arm (arms[i]) or the forearm (elbows[i]), blended, whatever pose the animation puts those two groups in.
   Clothes use the same builder with a gap (off, a number or s => number) and a shorter reach (to). fine:false = few triangles (distant figures in js/net.js). */
const NW_ARM = {l1:.335, l2:.335, th:1.56, y:1.28, bind:.6, r:[[0,.138],[.12,.142],[.22,.141],[.335,.136],[.42,.122],[.5,.103],[.59,.081],[.67,.07]]};
const nwArmR = nwCurve(NW_ARM.r), nwSkinV = nwCurve(NW_PROFILE.map((p, i, a) => [p.y, i / (a.length - 1)]));   /* nwSkinV: where the body's own texture is at that height, so patterned skins run on into the arm */
/* the leg from the hip (0) down to the ankle: [radius, height] */
const NW_LEG = [[0,-.545],[.05,-.545],[.078,-.5],[.084,-.42],[.104,-.32],[.131,-.2],[.15,-.08],[.15,.03],[.1,.13],[0,.15]], nwLegR = nwCurve(NW_LEG.slice(2, 9).map(p => [p[1], p[0]]));
function nwArmAt(sx){ const p = nwOnBody(sx * NW_ARM.th, NW_ARM.y, -.06); return new THREE.Vector3(p[0], p[1] - .015, p[2]); }   /* the shoulder joint, under the skin */
const _nwE = new THREE.Matrix4(), _nwQ = new THREE.Vector3();
function nwArmMesh(body, a, el, sx, mat, o){
  o = o || {}; const gap = typeof o.off === 'function' ? o.off : () => o.off || 0, off = gap(0), from = o.from || 0, to = o.to || NW_ARM.l1 + NW_ARM.l2, seg = o.seg || 24, F = from ? 0 : o.fine === false ? 3 : 8, s0 = from || .17, T = Math.max(3, Math.round((to - s0) / (o.fine === false ? .1 : .028)));
  const S = a.position, R0 = new THREE.Matrix4().makeRotationZ(sx * NW_ARM.bind), I0 = R0.clone().transpose();
  const n = (F + T + 1) * (seg + 1), pb = new Float32Array(n * 3), nb = new Float32Array(n * 3), W = new Float32Array(n * 2), S1 = new Float32Array(n), shade = new Float32Array(n * 3).fill(1), sh = [1, 1, 1], uv = new Float32Array(n * 2), idx = [];
  const v = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0).applyMatrix4(R0), P = [0, 1, 2, 3].map(() => new THREE.Vector3());
  /* a point of the tube, s along the arm, in the arm's own frame laid out straight, brought to the body */
  const tube = (s, ph, out) => { const r = nwArmR(s) + gap(s); return out.set(Math.cos(ph) * r * sx, -s, Math.sin(ph) * r).applyMatrix4(R0).add(S); };
  /* where the rim touches the body: high up the shoulder, tight under the arm */
  const rim = (ph, k, h) => { const c = Math.cos(ph), y = NW_ARM.y + (c > 0 ? .23 : .115) * c * k, th = NW_ARM.th - Math.sin(ph) * .6 * k; return [sx * th, y, h]; };
  /* how far a point has left the body for the arm: slower along the inside, so a raised arm draws a soft armpit out of the side instead of a corner */
  const root = (s, ph) => nwSmooth(Math.min(1, s / (.19 + .1 * (1 - Math.cos(ph)))));
  for (let j = 0; j <= F + T; j++) for (let i = 0; i <= seg; i++){
    const q = j * (seg + 1) + i, ph = i / seg * Math.PI * 2;
    let s;
    if (j < F){
      const t = j / F, u = 1 - t; let g = rim(ph, 1); P[0].set(...nwOnBody(g[0], g[1], off - (j ? 0 : .002))); g = rim(ph, .7); P[1].set(...nwOnBody(g[0], g[1], off + .004));
      tube(s0, ph, P[3]); P[2].copy(P[3]).addScaledVector(down, -.06);
      v.set(0, 0, 0).addScaledVector(P[0], u * u * u).addScaledVector(P[1], 3 * u * u * t).addScaledVector(P[2], 3 * u * t * t).addScaledVector(P[3], t * t * t);
      s = s0 * t; W[q * 2] = root(s, ph); W[q * 2 + 1] = 0; g = rim(ph, 1 - .3 * t); nwTint(g[1], Math.cos(g[0]), sh); for (let k = 0; k < 3; k++) shade[q * 3 + k] = 1 + (sh[k] - 1) * (1 - nwSmooth(t));
    } else { s = s0 + (to - s0) * (j - F) / T; tube(s, ph, v); W[q * 2] = root(s, ph); W[q * 2 + 1] = nwSmooth((s - NW_ARM.l1 + .13) / .26); }
    pb[q * 3] = v.x; pb[q * 3 + 1] = v.y; pb[q * 3 + 2] = v.z; S1[q] = s; uv[q * 2] = i / seg; uv[q * 2 + 1] = o.off ? 1 - s / .7 : nwSkinV(v.y);
    if (j < F + T && i < seg){ const A = q, B = q + 1, C = q + seg + 1, D = C + 1; if (sx > 0) idx.push(A, B, D, A, D, C); else idx.push(A, D, B, A, C, D); }
  }
  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(pb), 3), nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  /* close the seam of the tube, then give the rim the body's normals */
  for (let j = 0; j <= F + T; j++){ const p = j * (seg + 1), q = p + seg; v.set(nor.getX(p) + nor.getX(q), nor.getY(p) + nor.getY(q), nor.getZ(p) + nor.getZ(q)).normalize(); nor.setXYZ(p, v.x, v.y, v.z); nor.setXYZ(q, v.x, v.y, v.z); }
  if (F) for (let j = 0; j < (F > 3 ? 3 : 1); j++) for (let i = 0; i <= seg; i++){ const g = rim(i / seg * Math.PI * 2, 1 - j * .1), m = nwNormal(g[0], g[1]), q = j * (seg + 1) + i, k = j / 3; v.set(nor.getX(q), nor.getY(q), nor.getZ(q)).lerp(m, 1 - k).normalize(); nor.setXYZ(q, v.x, v.y, v.z); }
  nb.set(nor.array);
  /* the same points and normals seen from the upper arm (la, na); the forearm's frame is that one moved down by l1 */
  const la = new Float32Array(n * 3), na = new Float32Array(n * 3);
  for (let q = 0; q < n; q++){
    v.set(pb[q * 3], pb[q * 3 + 1], pb[q * 3 + 2]).sub(S).applyMatrix4(I0); la[q * 3] = v.x; la[q * 3 + 1] = v.y; la[q * 3 + 2] = v.z;
    v.set(nb[q * 3], nb[q * 3 + 1], nb[q * 3 + 2]).applyMatrix4(I0); na[q * 3] = v.x; na[q * 3 + 1] = v.y; na[q * 3 + 2] = v.z;
  }
  geo.boundingSphere = new THREE.Sphere(S.clone(), 1);
  const m = new THREE.Mesh(geo, mat), pb0 = pb.slice(); let key = NaN, near = n; while (near && W[near * 2 - 2] === 1) near--;
  /* the root of the arm sits on the body: when the body bends (nwSoften), it goes along */
  m.root0 = d => { for (let q = 0; q < near; q++){ v.fromArray(pb0, q * 3); nwBend(v, d, nwHeadW(v.y), nwBellyW(v.y, v.z)); v.toArray(pb, q * 3); } key = NaN; }; m.castShadow = true; m.armS = S1; m.shade = shade;
  m.bend = () => {
    const A = a.rotation, E = el.rotation, k = A.x + A.y * 7.13 + A.z * 53.7 + E.x * 391.1 + E.y * 2741.3 + E.z * 19181.7 + a.position.x; if (k === key) return; key = k;
    a.updateMatrix(); el.updateMatrix(); _nwE.multiplyMatrices(a.matrix, el.matrix);
    const e = a.matrix.elements, f = _nwE.elements, O = pos.array, N = nor.array;
    for (let q = 0; q < n; q++){
      const i = q * 3, w = W[q * 2], g = W[q * 2 + 1], w0 = 1 - w, w1 = w * (1 - g), w2 = w * g, x = la[i], y = la[i + 1], z = la[i + 2], yy = y + NW_ARM.l1, X = na[i], Y = na[i + 1], Z = na[i + 2];
      let px = w0 * pb[i], py = w0 * pb[i + 1], pz = w0 * pb[i + 2], ax = w0 * nb[i], ay = w0 * nb[i + 1], az = w0 * nb[i + 2];
      if (w1){ px += w1 * (e[0] * x + e[4] * y + e[8] * z + e[12]); py += w1 * (e[1] * x + e[5] * y + e[9] * z + e[13]); pz += w1 * (e[2] * x + e[6] * y + e[10] * z + e[14]);
        ax += w1 * (e[0] * X + e[4] * Y + e[8] * Z); ay += w1 * (e[1] * X + e[5] * Y + e[9] * Z); az += w1 * (e[2] * X + e[6] * Y + e[10] * Z); }
      if (w2){ px += w2 * (f[0] * x + f[4] * yy + f[8] * z + f[12]); py += w2 * (f[1] * x + f[5] * yy + f[9] * z + f[13]); pz += w2 * (f[2] * x + f[6] * yy + f[10] * z + f[14]);
        ax += w2 * (f[0] * X + f[4] * Y + f[8] * Z); ay += w2 * (f[1] * X + f[5] * Y + f[9] * Z); az += w2 * (f[2] * X + f[6] * Y + f[10] * Z); }
      O[i] = px; O[i + 1] = py; O[i + 2] = pz; N[i] = ax; N[i + 1] = ay; N[i + 2] = az;   /* the shader normalises */
    }
    pos.needsUpdate = nor.needsUpdate = true;
  };
  /* bent while the matrices are brought up to date: the renderer uploads the points and draws the shadow before it would call onBeforeRender */
  const up = m.updateMatrixWorld; m.updateMatrixWorld = function(f){ m.bend(); up.call(this, f); }; body.add(m); return m;
}

/* rounder bodies: how much further out the resting arms have to be held for the hands to lie on the belly instead of in it */
const nwFits = {};
function nwHandFit(shape){
  if (shape in nwFits) return nwFits[shape];
  const gap = d => { const A = new THREE.Euler(NW_REST.sx, 0, NW_REST.sz + d), E = new THREE.Euler(NW_REST.ex, 0, NW_REST.ez), p = new THREE.Vector3(0, -NW_ARM.l2, 0).applyEuler(E); p.y -= NW_ARM.l1; p.applyEuler(A).add(nwArmAt(1));
    const th = Math.atan2(p.x, p.z), q = nwOnBody(th, p.y, 0); return Math.hypot(p.x, p.z) - Math.hypot(q[0], q[2]); };
  const want = nwWith('std', () => gap(0)); let d = 0; nwWith(shape, () => { while (d < .6 && gap(d) < want) d += .02; });
  return nwFits[shape] = d;
}

/* Builds one 奶娃 in a given body shape. Colours, clothes and props are put on afterwards by nwDress (js/32-wardrobe.js),
   through mats (recolourable materials), slots (attach points) and the arm / leg groups. */
function makeNaiwa(shapeKey){
  shapeKey = NW_SHAPES[shapeKey] ? shapeKey : 'std';
  return nwWith(shapeKey, sh => {
  const yellow = M('#f5a426', {roughness:.62, vertexColors:true}), cream = M('#eec48f', {roughness:.75, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2}), olive = M('#3d2f1a', {roughness:.75}), feet = M('#4a3a20', {roughness:.85});
  const dark = M('#0c0b0a', {roughness:.35}), iris = M('#4fa05c', {roughness:.35}), rim = M('#d9d59a', {roughness:.5}), line = M('#3a2410', {roughness:.6});
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.scale.setScalar(NAI_S); body.scale.setScalar(sh.s || 1);
  const mesh = (geo, mat, parent, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; parent.add(m); return m; };
  const skins = [], tint = [1, 1, 1];

  /* body */
  const tg = new THREE.LatheGeometry(NW_PROFILE, 56), tp = tg.attributes.position, tc = new Float32Array(tp.count * 3);
  for (let i = 0; i < tp.count; i++){
    const x = tp.getX(i) * nwW, y = tp.getY(i), z = tp.getZ(i) * nwW, r = Math.hypot(x, z), p = nwShape(x, y, z, r);
    tp.setXYZ(i, p[0], p[1], p[2]); tc.set(nwTint(y, r > 1e-6 ? z / r : 0, tint), i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); smoothNormals(tg, 80);
  skins.push(mesh(tg, yellow, body));

  /* pale belly: an egg from the chest to under the bulge, wrapped well round the sides, lying flush with the skin and shaded with the skin's normals */
  const K = 12, NM = 48, bp = [], bn = [], bi = [], buv = [.5, .5], yc = .95, A = 1.2;   /* uv: a disc over the patch, so a skin can print on the belly */
  const put = (th, y, off) => { bp.push(...nwOnBody(th, y, off)); const v = nwNormal(th, y); bn.push(v.x, v.y, v.z); };
  put(0, yc, .006);
  for (let k = 1; k <= K; k++){
    const rho = k / K;
    for (let m = 0; m < NM; m++){
      const ph = m / NM * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
      put(rho * c * A * (1 - .3 * Math.max(0, s)), yc + rho * s * (s > 0 ? .315 : .325), .0045 - .0035 * Math.pow(rho, 6));
      buv.push(.5 + rho * c * .5, .5 + rho * s * .5);
    }
  }
  for (let m = 0; m < NM; m++) bi.push(0, 1 + m, 1 + (m + 1) % NM);
  for (let k = 0; k < K - 1; k++) for (let m = 0; m < NM; m++){
    const a = 1 + k * NM + m, b = 1 + k * NM + (m + 1) % NM, c = a + NM, d = b + NM; bi.push(a, c, d, a, d, b);
  }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(bn, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2)); bg.setIndex(bi);
  const belly = mesh(bg, cream, body); belly.castShadow = false;

  /* bulging green eyes on the front corners of the head, the pupils looking ahead (local +z points out of the head) */
  const eyes = [], eyeAt = [];
  const ballG = nwBlob(.064, 1, 1, .6, 0, 0, 0, 0, 0, 0, 24, 16), rimG = new THREE.TorusGeometry(.062, .0035, 6, 32), pupilG = nwBlob(.034, 1, 1, .42, 0, 0, 0, 0, 0, 0, 18, 12);
  for (const sx of [-1, 1]){
    const th = sx * .8, p = nwOnBody(th, 1.695, -.012), e = new THREE.Group();
    e.position.set(p[0], p[1], p[2]);
    e.rotation.y = sx * .6; body.add(e);
    mesh(ballG, iris, e).castShadow = false;
    const rr = mesh(rimG, rim, e, 0, 0, .009); rr.castShadow = false;
    const pu = mesh(pupilG, dark, e, sx * .003, -.002, .0275); pu.castShadow = false; pu.x0 = pu.position.x;
    eyes.push(e); eyeAt.push({p:e.position.clone(), ry:e.rotation.y});
  }

  /* the mouth: a thin line that runs round the snout; scale.y opens it (.018 = shut). The jaw drops: it opens far more below than above, and each lip lies on the skin where it ends up in a laugh (.13) */
  const mw = 14, mr = 6, mq = [], mi = [];
  for (let i = 0; i <= mw; i++){ const u = i / mw * 2 - 1, th = u * .46, q = nwOnBody(th, NW_MOUTH, 0), n = nwNormal(th, NW_MOUTH), h = Math.sqrt(Math.max(0, 1 - u * u)), l = Math.hypot(n.x, n.z) || 1;
    for (let j = 0; j < mr; j++){ const a = j / mr * Math.PI * 2, d = Math.cos(a), sn = Math.sin(a), y = sn * (sn > 0 ? .16 : .5) * h, s = nwOnBody(th, NW_MOUTH + y * .13, 0), k = Math.abs(sn) < .1 ? 0 : sn > 0 ? 1 : .3, o = d > 0 || k ? .0045 : -.04 * h;
      mq.push(q[0] + (s[0] - q[0]) * k + n.x / l * o, y, q[2] + (s[2] - q[2]) * k + n.z / l * o); } }
  for (let i = 0; i < mw; i++) for (let j = 0; j < mr; j++){ const a = i * mr + j, b = i * mr + (j + 1) % mr, c = a + mr, d = b + mr; mi.push(a, b, d, a, d, c); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mq, 3)); mg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(mq.length / 3 * 2), 2)); mg.setIndex(mi); mg.computeVertexNormals();
  const mouth = mesh(mg, line, body, 0, NW_MOUTH, 0); mouth.scale.set(1, .018, 1); mouth.castShadow = false; line.side = THREE.DoubleSide;

  /* dark hands (three fingers and a thumb), legs that narrow to the ankle, big flat three-toed feet */
  const arms = [], elbows = [], legs = [], hands = [], foots = [], wrists = [], fades = [];
  /* a hand: -y = where the fingers point, x = across the fingers with the thumb on the +x side, z = through the palm */
  const handG = smoothNormals(geoMerge([nwBlob(1, .075, .08, .054, 0, -.055, 0, 0, 0, 0, 16, 12), nwBlob(.0705, 1, 1, 1, 0, 0, 0, 0, 0, 0, 16, 12),
    ...[-1, 0, 1].map(k => geoAt(nwCapsule(.033, .029, .068 - Math.abs(k) * .01, 10), k * .05, -.1, 0, .16, 0, k * .13)),
    geoAt(nwCapsule(.032, .028, .062, 10), .045, -.035, 0, .1, 0, .95)]), 55);
  const legG = new THREE.LatheGeometry(new THREE.SplineCurve(NW_LEG.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(27), 20);
  const footG = smoothNormals(geoMerge([
    nwBlob(1, .105, .062, .185, 0, -.56, .06, 0, 0, 0, 18, 10),
    ...[-1, 0, 1].map(k => nwBlob(1, .047, .043, .1, k * .073, -.573, .235 - Math.abs(k) * .025, 0, k * .3, 0, 12, 8)),
    nwBlob(1, .08, .055, .07, 0, -.555, -.07, 0, 0, 0, 12, 8)]), 50); footG.translate(0, .5, 0);   /* the foot turns at the ankle */
  smoothNormals(legG, 80);
  /* skin that turns into the colour of the hand or the foot: along = 0 (skin) .. 1 (hand) for every point */
  const fade = (m, mat, along, base) => { const n = m.geometry.attributes.position.count, c = new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3); m.geometry.setAttribute('color', c); fades.push({c, mat, base, k:Float32Array.from({length:n}, (_, i) => nwSmooth(along(i)))}); };
  let toned = '';
  const tone = (much = 1) => {
    const key = yellow.color.getHexString() + olive.color.getHexString() + feet.color.getHexString() + much; if (key === toned) return; toned = key; const s = yellow.color, d = v => Math.max(.04, v);
    for (const f of fades){ const h = f.mat.color, r = h.r / d(s.r) - 1, g = h.g / d(s.g) - 1, b = h.b / d(s.b) - 1; for (let i = 0; i < f.k.length; i++){ const B = f.base, k = f.k[i] * much; f.c.setXYZ(i, (B ? B[i * 3] : 1) + r * k, (B ? B[i * 3 + 1] : 1) + g * k, (B ? B[i * 3 + 2] : 1) + b * k); } f.c.needsUpdate = true; }
  };
  for (const sx of [1, -1]){
    const a = new THREE.Group(); a.position.copy(nwArmAt(sx)); body.add(a);
    const el = new THREE.Group(); el.position.y = -NW_ARM.l1; a.add(el);
    a.rotation.set(NW_REST.sx, 0, sx * NW_REST.sz); el.rotation.set(NW_REST.ex, 0, sx * NW_REST.ez);   /* rest pose: hands on the belly */
    /* the wrist is bent so that in the rest pose the hand lies flat on the belly, fingers towards the middle, thumb up */
    const hd = mesh(handG, olive, el, 0, -NW_ARM.l2, 0), F = new THREE.Vector3(-.76 * sx, -.12, .62).normalize(), U = new THREE.Vector3(0, 1, 0).addScaledVector(F, -F.y).normalize();
    hd.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(U, F.clone().negate(), new THREE.Vector3().crossVectors(F, U)));
    hd.quaternion.premultiply(a.quaternion.clone().multiply(el.quaternion).invert());
    wrists.push({o:hd, rest:hd.quaternion.clone(), free:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2 - sx * .35)});   /* free = straight on from the forearm, thumb forward */
    /* a pose set by another file (emotes, the swing, the giant...) says nothing about the hands: lay them on the belly only near the rest pose, else straight on from the arm */
    { const w = wrists[wrists.length - 1], up = a.updateMatrixWorld; a.updateMatrixWorld = function(f){
      const A = a.rotation, E = el.rotation, k = A.x + A.z * 53.7 + E.x * 391.1 + E.z * 19181.7;
      if (k !== w.key){ w.key = k; hd.quaternion.copy(w.free).slerp(w.rest, 1 - nwSmooth((Math.abs(A.x - NW_REST.sx) + Math.abs(A.z * sx - NW_REST.sz) + Math.abs(E.x - NW_REST.ex) * .8 + Math.abs(E.z * sx - NW_REST.ez) * .6 - .35) / .8)); }
      up.call(this, f); }; }
    /* things held: in the hand, standing along the thumb, so a cup is upright while the hand rests (the items in js/32-wardrobe.js lean .9 forward themselves) */
    const hs = new THREE.Group(); hs.position.set(0, -.075, -sx * .03); hd.add(hs);
    hs.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, sx, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -sx))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -.9));
    const am = nwArmMesh(body, a, el, sx, yellow); skins.push(am); fade(am, olive, i => (am.armS[i] - .53) / .13, am.shade);
    am.bend();
    arms.push(a); elbows.push(el); hands.push(hs);
    const l = new THREE.Group(); l.position.set(sx * .175 * (1 + (nwW - 1) * .8), .62, .03); body.add(l);
    const lg = mesh(sx > 0 ? legG : legG.clone(), yellow, l); skins.push(lg); { const p = lg.geometry.attributes.position; fade(lg, feet, i => (-.34 - p.getY(i)) / .17); }
    const ft = mesh(footG, feet, l, 0, -.5, 0); ft.toe = ft.rotation.y = sx * .16; foots.push(ft);
    legs.push(l);
  }
  tone();
  /* attach points for hats and props; the head one sits on the crown, scaled to the head's girth */
  const head = new THREE.Group(), crown = nwOnBody(0, 1.82, 0); head.position.set(crown[0], 1.82, crown[2]); head.scale.set(nwW, 1, nwW); body.add(head);
  const slots = {head, handL:hands[0], handR:hands[1], eyes:eyeAt};
  return {root, body, belly, eyes, mouth, arms, elbows, legs, feet:foots, wrists, scale0:sh.s || 1, tone, mats:{skin:yellow, belly:cream, hand:olive, foot:feet, iris}, skins, slots, shape:shapeKey, fit:shapeKey === 'std' ? 0 : nwHandFit(shapeKey), worn:[]};
  });
}
const NW = makeNaiwa(); scene.add(NW.root);
const nw = {x:campusNew(110, 204)[0], z:campusNew(110, 204)[1], y:groundRaw(...campusNew(110, 204)), vy:0, h:Math.PI, air:false, state:'idle', t:0, walkT:0, spd:0, spin:0, vx:0, vz:0};
NW.root.position.set(nw.x, 0, nw.z); NW.root.rotation.y = nw.h;

/* Sitting: the root stands on the seat (CAR_T.seat), and the body drops by this much (model units) so the bottom and the
   thighs rest on it instead of floating a leg's length above it. On a motorbike 奶娃 straddles the tank instead:
   leaning forward, legs down either side, hands on the bars. */
const NW_SIT_DROP = .47, NW_BIKE = {lean:.35, legX:-.62, legZ:.3, sx:-.58, sz:.36, ex:-.56, ez:-.5};
/* the same seated pose for a figure that animNaiwa does not drive (online ghosts in js/net.js, riders in js/96-social.js).
   keepArms: an emote (js/96-social.js pose()) has just set the arms and the body this frame, so only sink it onto the seat */
function nwSitPose(N, bike, keepArms){
  if (keepArms) N.body.position.y -= NW_SIT_DROP;
  else { N.body.position.y = -NW_SIT_DROP; N.body.rotation.set(bike ? NW_BIKE.lean : 0, 0, 0); }
  if (N.feet && !N.lite){ N.body.scale.setScalar(N.scale0); N.feet.forEach((f, i) => { f.rotation.set(0, f.toe, 0); f.scale.y = N.legs[i].scale.y = 1; }); }
  N.legs.forEach((l, i) => l.rotation.set(bike ? NW_BIKE.legX : -1.4, 0, bike ? (i ? -NW_BIKE.legZ : NW_BIKE.legZ) : 0));
  if (!keepArms) N.arms.forEach((a, i) => { a.rotation.set(bike ? NW_BIKE.sx : -1.02, 0, (i ? -1 : 1) * (bike ? NW_BIKE.sz : .3)); N.elbows[i].rotation.set(bike ? NW_BIKE.ex : -.42, 0, (i ? 1 : -1) * (bike ? -NW_BIKE.ez : .42)); });
}
/* ---------- soft body ----------
   The body is one skin, so a turn of the head or a wobble of the belly bends that skin (and the clothes on it) instead of moving parts about.
   d = {hy, hp, hr: head turned / nodded (+ = down) / tilted, bx, by, bz: how far the belly has swung}. Everything above the throat turns with the
   head, everything below 1.34 stays; eyes, mouth, hats and small things pinned on ride along. */
const NW_NECK = 1.38, _nwB = [], _nwV = new THREE.Vector3(), _nwU = new THREE.Vector3(), _nwEu = new THREE.Euler(0, 0, 0, 'YXZ'), _nwQt = new THREE.Quaternion();
for (let i = 0; i <= 48; i++) _nwB.push(new THREE.Matrix4());
const nwHeadW = y => nwSmooth((y - 1.33) / .27), nwBellyW = (y, z) => Math.exp(-Math.pow((y - .86) / .27, 2)) * (.22 + .78 * nwSmooth((z + .12) / .42));
function nwBendTable(d){ const z0 = nwLean(NW_NECK); for (let i = 0; i <= 48; i++){ const k = i / 48, m = _nwB[i]; m.makeRotationFromEuler(_nwEu.set(d.hp * k, d.hy * k, d.hr * k)); _nwV.set(0, -NW_NECK, -z0).applyMatrix4(m); m.setPosition(_nwV.x, _nwV.y + NW_NECK, _nwV.z + z0); } }
/* where point v (body space) goes; w, g = its head and belly weights */
function nwBend(v, d, w, g){ if (w > .001) v.applyMatrix4(_nwB[Math.round(w * 48)]); v.x += g * d.bx; v.y += g * d.by; v.z += g * d.bz; return v; }
function nwSoftOf(N){
  if (N.soft && N.soft.body === N.body && N.soft.worn === N.worn) return N.soft;
  const S = N.soft = {body:N.body, worn:N.worn, skin:[], rigid:[], arms:N.skins.filter(a => a.root0), flat:true}, seen = new Set(), inv = new THREE.Matrix4(), box = new THREE.Box3(), bb = new THREE.Box3();
  const skin = (o, M) => {
    let geo = o.geometry; if (geo.keep || seen.has(geo)) geo = o.geometry = Object.assign(geo.clone(), {keep:false}); seen.add(geo); if (!geo.soft0) geo.soft0 = {p:geo.attributes.position.array.slice(), n:geo.attributes.normal ? geo.attributes.normal.array.slice() : null};
    const n = geo.attributes.position.count, p = new Float32Array(n * 3), w = new Float32Array(n), g = new Float32Array(n), at = []; let head = false;
    for (let i = 0; i < n; i++){ _nwV.fromArray(geo.soft0.p, i * 3); if (M) _nwV.applyMatrix4(M); _nwV.toArray(p, i * 3); w[i] = nwHeadW(_nwV.y); g[i] = nwBellyW(_nwV.y, _nwV.z); if (w[i] > .001 || g[i] > .02){ at.push(i); if (w[i] > .001) head = true; } }
    if (at.length) S.skin.push({geo, p, w, g, at:Uint32Array.from(at), inv:M ? M.clone().invert() : null, head, n0:M ? null : geo.soft0.n});
  };
  const rigid = (o, c) => S.rigid.push({o, p:o.position.clone(), q:o.quaternion.clone(), c, w:nwHeadW(c.y), g:nwBellyW(c.y, c.z)});
  skin(N.skins[0], null); skin(N.belly, null);
  for (const e of N.eyes) rigid(e, e.position.clone()); rigid(N.mouth, new THREE.Vector3(0, NW_MOUTH + .03, .2)); rigid(N.slots.head, N.slots.head.position.clone());
  for (const [par, o] of N.worn){
    if (par !== N.body) continue; if (o.root0){ S.arms.push(o); continue; } box.makeEmpty();
    N.body.updateWorldMatrix(true, false); inv.copy(N.body.matrixWorld).invert(); o.updateWorldMatrix(true, true);
    o.traverse(m => { if (m.isMesh){ if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(bb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).applyMatrix4(inv)); } });
    if (box.isEmpty()) continue; const c = box.getCenter(new THREE.Vector3());
    if (box.min.y > 1.56 || box.getSize(_nwU).length() < .34) rigid(o, c);
    else o.traverse(m => { if (m.isMesh && !m.isInstancedMesh){ const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld); skin(m, M.elements.every((e, i) => Math.abs(e - (i % 5 ? 0 : 1)) < 1e-6) ? null : M); } });
  }
  return S;
}
function nwSoften(N, d){
  const S = nwSoftOf(N), flat = Math.abs(d.hy) + Math.abs(d.hp) + Math.abs(d.hr) + Math.abs(d.bx) + Math.abs(d.by) + Math.abs(d.bz) < 1e-4;
  if (flat && S.flat) return;
  /* this is the costly part of the movement: leave it when nothing visible has changed, and on 流畅 (phones) do it every other frame */
  const D = S.d || (S.d = {hy:9, hp:0, hr:0, bx:0, by:0, bz:0}); let df = 0; for (const k in D) df += Math.abs(D[k] - d[k]);
  if (!flat && (df < 6e-4 || (df < .06 && (S.odd = !S.odd) && typeof XQ !== 'undefined' && XQ.level === 'low'))) return;
  for (const k in D) D[k] = d[k]; S.flat = flat; nwBendTable(d);
  for (const s of S.skin){
    const A = s.geo.attributes.position, O = A.array, p = s.p, NA = s.n0 && s.head ? s.geo.attributes.normal : null, bx = d.bx, by = d.by, bz = d.bz;
    for (const i of s.at){
      const j = i * 3, g = s.g[i], w = s.w[i]; let x = p[j], y = p[j + 1], z = p[j + 2];
      if (w > .001){ const e = _nwB[Math.round(w * 48)].elements, X = x, Y = y, Z = z; x = e[0] * X + e[4] * Y + e[8] * Z + e[12]; y = e[1] * X + e[5] * Y + e[9] * Z + e[13]; z = e[2] * X + e[6] * Y + e[10] * Z + e[14];
        if (NA){ const n = s.n0, a = n[j], b = n[j + 1], c = n[j + 2], Q = NA.array; Q[j] = e[0] * a + e[4] * b + e[8] * c; Q[j + 1] = e[1] * a + e[5] * b + e[9] * c; Q[j + 2] = e[2] * a + e[6] * b + e[10] * c; } }
      x += g * bx; y += g * by; z += g * bz;
      if (s.inv){ _nwV.set(x, y, z).applyMatrix4(s.inv); x = _nwV.x; y = _nwV.y; z = _nwV.z; }
      O[j] = x; O[j + 1] = y; O[j + 2] = z;
    }
    A.needsUpdate = true; if (NA) NA.needsUpdate = true;
  }
  for (const r of S.rigid){
    _nwU.copy(r.c); nwBend(_nwU, d, r.w, r.g); _nwQt.setFromRotationMatrix(_nwB[Math.round(r.w * 48)]);
    r.o.quaternion.copy(r.q).premultiply(_nwQt); r.o.position.copy(r.p).sub(r.c).applyQuaternion(_nwQt).add(_nwU);
  }
  for (const a of S.arms) a.root0(d);
}

/* ---------- movement ----------
   nwMove poses one 奶娃 from what it is doing: q = {st, t, h, spd, run, walkT, air, y, vy, spin, steer, bike, plain}; m = its memory between frames.
   1. every action gives a target pose P;  2. when the action changes, the gap between the last pose and the new one dies away like a spring, so
   nothing ever snaps;  3. weight: springs pushed by the changes in speed bend and squash the body, swing the belly and trail the arms. */
const NW_CH = ['lean','twist','roll','px','py','Lsx','Lsz','Lex','Lez','Rsx','Rsz','Rex','Rez','lLx','lRx','lLz','lRz','kL','kR','fL','fR','mouth','hy','hp','hr','wL','wR','eye','sq'];
const NW_ARMCH = new Set(['Lsx','Lsz','Lex','Lez','Rsx','Rsz','Rex','Rez','wL','wR']);
const nwNewMove = () => ({P:{}, off:{}, vel:{}, key:'', run:0, h:null, y:null, vy:0, vb:0, py:0, spdS:0, turn:0, mv:0, air:false,
  belly:{x:0, v:0}, side:{x:0, v:0}, fore:{x:0, v:0}, squash:{x:0, v:0}, arm:{x:0, v:0}, push:{x:0, v:0}, gy:{x:0, v:0}, gp:{x:0, v:0}, look:[0, 0], lookT:1, idle:0, fid:null, fidT:5, blinkT:2, blink:0, beat:0});
const NW_HULL = [[0, .2], [0, -.1], [.6, .4], [.85, .5], [1.1, .45], [1.59, .3], [1.8, .15], [1.82, 0], [1.6, -.17], [1.3, -.33], [1.05, -.43], [.8, -.43], [.6, -.33]];   /* the outline from the side: [height, depth] */
const nwSpr = (s, to, w, z, dt) => { s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * dt; s.x += s.v * dt; return s.x; };
const nwLim = (x, a) => Math.max(-a, Math.min(a, x)), nwOver = k => { k = Math.max(0, Math.min(1, k)) - 1; return 1 + 2.4 * k * k * k + 1.4 * k * k; };
function nwMove(N, m, q, dt, T){
  dt = Math.max(0, Math.min(.05, dt)); const P = m.P, st = q.st, t = q.t, S = Math.sin, C = Math.cos, mix = (a, b, k) => a + (b - a) * k;
  const key = st === 'sit' ? (q.bike ? 'bike' : 'sit') : st === 'fly' || st === 'flop' || st === 'laugh' || st === 'pose' ? st : st !== 'idle' ? 'x' + st : q.air ? 'air' : q.spd > .3 ? 'move' : 'idle';
  /* --- 1. the target pose. fL / fR = pitch of the feet against the ground (+ = toes down), kL / kR = legs drawn up (1 = straight) --- */
  P.lean = P.twist = P.roll = P.px = P.py = P.lLx = P.lRx = P.lLz = P.lRz = P.fL = P.fR = P.hy = P.hp = P.hr = P.sq = 0; P.kL = P.kR = P.wL = P.wR = P.eye = 1; P.mouth = .018;
  P.Lsx = P.Rsx = NW_REST.sx; P.Lsz = P.Rsz = NW_REST.sz; P.Lex = P.Rex = NW_REST.ex; P.Lez = P.Rez = NW_REST.ez;
  let flat = true;   /* the feet stand on the ground */
  if (key === 'sit' || key === 'bike'){
    const s = q.steer || 0; P.py = -NW_SIT_DROP; flat = false; P.hy = s * .38; P.hr = -s * .08; P.hp = .015 * S(T * 1.9);
    if (q.bike){ const k = NW_BIKE; P.lean = k.lean; P.lLx = P.lRx = k.legX; P.lLz = k.legZ; P.lRz = -k.legZ; P.Lsx = P.Rsx = k.sx; P.Lsx += s * .07; P.Rsx -= s * .07; P.Lsz = P.Rsz = k.sz; P.Lex = P.Rex = k.ex; P.Lez = P.Rez = k.ez; P.wL = P.wR = .12; P.hp -= .3; }
    else { P.lLx = P.lRx = -1.4; P.Lsx = -1.02 + s * .16; P.Rsx = -1.02 - s * .16; P.Lsz = .3 - s * .26; P.Rsz = .3 + s * .26; P.Lex = P.Rex = -.42; P.Lez = P.Rez = -.42; P.roll = -s * .12; }
  } else if (key === 'fly'){                       /* thrown through the air: arms windmilling, legs running on nothing */
    const a = T * 17; flat = false; P.lean = q.spin; P.Lsz = 1.85 + S(a) * .6; P.Lsx = C(a) * .6; P.Rsz = 1.85 + S(a + 2.2) * .6; P.Rsx = C(a + 2.2) * .6; P.Lex = P.Rex = -.35; P.Lez = P.Rez = 0; P.wL = P.wR = 0;
    P.lLx = S(T * 19) * .85; P.lRx = -P.lLx; P.kL = .9 + .1 * C(T * 19); P.kR = .9 - .1 * C(T * 19); P.mouth = .12; P.hp = -.22; P.hy = S(T * 7) * .2; P.sq = .05;
  } else if (key === 'flop'){                      /* on the back, kicking with laughter, then rocking up again */
    const k = nwSmooth(t / .22), up = nwSmooth((t - 2.02) / .42), kk = k * (1 - up), ha = nwSmooth((t - .35) / .2) * (1 - nwSmooth((t - 1.85) / .2)), p = S(t * 20), roll = S(t * 6.2);
    flat = false; P.lean = -1.5 * kk; P.roll = roll * .13 * ha; P.twist = roll * .1 * ha;
    P.lLx = (-.75 + S(t * 12.5) * .5) * ha - .4 * (k - ha) * (1 - up); P.lRx = (-.75 - S(t * 12.5) * .5) * ha - .4 * (k - ha) * (1 - up); P.kL = 1 - .12 * ha * (1 + S(t * 12.5)) / 2; P.kR = 1 - .12 * ha * (1 - S(t * 12.5)) / 2;
    P.Lex += p * .1 * ha; P.Rex -= p * .1 * ha; P.mouth = .018 + ha * (.065 + Math.abs(p) * .06); P.hp = .1 + (.2 + p * .09) * ha; P.hr = roll * .14 * ha; P.eye = 1 - .68 * ha;
    const sw = S(Math.PI * up); P.Lsx -= 1.0 * sw; P.Rsx -= 1.0 * sw; P.Lex += .7 * sw; P.Rex += .7 * sw; P.lLx -= .5 * sw; P.lRx -= .5 * sw; P.wL = P.wR = 1 - sw;
  } else if (key === 'laugh'){                     /* throws the head back, then folds over the belly */
    const k = nwSmooth(t / .16) * (1 - nwSmooth((t - 1.85) / .35)), f = nwSmooth((t - 1.02) / .26), p = S(t * 21), ab = Math.abs(S(t * 10.5));
    P.lean = mix(-.2, .24, f) * k; P.hp = mix(-.42, .3, f) * k + p * .05 * k; P.hr = S(t * 5.2) * .12 * k; P.roll = S(t * 5.2) * .05 * k; P.py = ab * .035 * k; P.sq = (ab - .5) * .05 * k;
    P.Lsz += ab * .07 * k; P.Rsz += ab * .07 * k; P.Lex += (p * .07 - .06 * f) * k; P.Rex += (-p * .07 - .06 * f) * k; P.mouth = .018 + k * (.06 + ab * .07); P.eye = 1 - .7 * k; P.kL = P.kR = 1 - .05 * ab * k * f;
  } else if (key === 'pose'){                      /* a hop, one hand up waving, the other on the hip, a wink */
    const k = nwOver(t / .38) * (1 - nwSmooth((t - 2.05) / .33)), hop = t < .3 ? S(Math.PI * t / .3) : 0, w = S(t * 9.5);
    P.Rsz = mix(NW_REST.sz, 2.38 + w * .07, k); P.Rsx = mix(NW_REST.sx, .12, k); P.Rex = mix(NW_REST.ex, -.18, k); P.Rez = mix(NW_REST.ez, .32 + w * .5, k); P.wR = 1 - Math.min(1, k); P.wL = 1 - .3 * k;
    P.Lsz = mix(NW_REST.sz, 1.1, k); P.Lsx = mix(NW_REST.sx, .38, k); P.Lex = mix(NW_REST.ex, -1.36, k); P.Lez = mix(NW_REST.ez, -.74, k);
    P.roll = (.1 + S(t * 4.75) * .055) * k; P.px = -.05 * k; P.twist = -.12 * k; P.hr = (-.24 + S(t * 4.75) * .05) * k; P.hy = .14 * k; P.hp = -.1 * k; P.py = hop * .15; P.sq = S(t * 9.5) * .012 * k; P.lLx = .34 * k; P.kL = 1 - .14 * k; P.fL = .62 * k; P.eye = 1; P.mouth = .018 + .03 * k;
  } else if (key === 'air'){                       /* up: stretched, arms thrown up; top: tucked; down: legs reach, arms flap */
    const u = nwLim(q.vy / 8.5, 1.6), top = Math.exp(-u * u * 3.2), dn = nwSmooth(-u), fl = S(T * 27) * .3 * dn; flat = false;
    P.Lsz = P.Rsz = 1.35 + .55 * nwSmooth(u * .5 + .5) + .35 * dn; P.Lsz += fl; P.Rsz += fl; P.Lsx = P.Rsx = -.35 * top - .1; P.Lex = P.Rex = -.45 - .35 * top; P.Lez = P.Rez = -.1; P.wL = P.wR = .15;
    P.lLx = -.55 * top + .22 * nwSmooth(u) - .1 * dn; P.lRx = -.3 * top + .34 * nwSmooth(u) - .22 * dn; P.kL = 1 - .22 * top; P.kR = 1 - .16 * top; P.fL = P.fR = .7 * nwSmooth(u) - .15 * dn; P.lean = .1 * nwSmooth(u) - .05 * dn; P.hp = -.2 * nwSmooth(u) + .24 * dn; P.mouth = .018 + .05 * top + .03 * dn; P.sq = .03 * Math.abs(u);
  } else if (key === 'move'){                      /* a waddle that turns into a bounding run */
    const w = q.walkT, s = S(w), c = C(w), s2 = S(w - .55), r = m.run, sL = Math.max(0, -c), sR = Math.max(0, c), e = v => nwSmooth((v - .15) / .85);   /* sL / sR = that leg is swinging forward */
    const A = mix(.52, .95, r); P.lLx = s * A - sL * mix(.12, .2, r); P.lRx = -s * A - sR * mix(.12, .2, r); P.kL = 1 - sL * mix(.2, .3, r); P.kR = 1 - sR * mix(.2, .3, r);
    P.fL = e(s) * mix(.62, .9, r) * (1 - .35 * sL) - e(-s) * mix(.42, .3, r); P.fR = e(-s) * mix(.62, .9, r) * (1 - .35 * sR) - e(s) * mix(.42, .3, r);
    P.py = mix(-.56 * (1 - C(s * A)) + .012, .2 * s * s - .045, r); P.roll = -mix(.115, .06, r) * c; P.px = mix(.05, .02, r) * c; P.twist = mix(.13, .2, r) * s; P.lean = mix(.03, .25, r); P.sq = mix(.018, .055, r) * (s * s - .5) * 2;
    P.hy = -P.twist * .9; P.hr = -P.roll * .75; P.hp = -P.lean * .55 + .04 * C(2 * w - .8);
    const g = mix(.42, .95, r); P.Lsx = mix(-.1, -.3, r) - s2 * g; P.Rsx = mix(-.1, -.3, r) + s2 * g; P.Lsz = mix(.72, .95, r) + c * .08; P.Rsz = mix(.72, .95, r) - c * .08;
    P.Lex = mix(-.55, -1.4, r) - Math.max(0, S(w - .95)) * .4; P.Rex = mix(-.55, -1.4, r) - Math.max(0, -S(w - .95)) * .4; P.Lez = P.Rez = mix(-.36, -.3, r); P.wL = P.wR = mix(.45, .3, r); P.mouth = .018 + .02 * r;
    if (N.holds){ P.Rsx = mix(P.Rsx, NW_REST.sx - .1, .88); P.Rsz = mix(P.Rsz, NW_REST.sz, .88); P.Rex = mix(P.Rex, NW_REST.ex, .88); P.Rez = mix(P.Rez, NW_REST.ez, .88); P.wR = 1; }   /* a cup is carried, not swung */
  } else {                                         /* standing: breathing, shifting the weight, looking about, now and then patting the belly */
    const b = S(T * 1.9), w = Math.tanh(2.4 * S(T * .47)) * .95; P.sq = b * .009; P.px = .04 * w; P.roll = -.035 * w; P.hr = .045 * w; P.twist = .03 * w; P.Lsz += b * .022; P.Rsz += b * .022; P.Lex += b * .02; P.Rex += b * .02;
    if (key === 'idle' && !q.plain){
      const f = m.fid; P.hy = m.look[0]; P.hp = m.look[1];
      if (f){ const u = f.t / f.d, k = nwSmooth(u / .18) * (1 - nwSmooth((u - .8) / .2));
        if (f.k === 0){ const p = Math.pow(Math.max(0, S(f.t * 9)), 2); P.Rsz += p * .3 * k; P.Rex += p * .34 * k; P.hp = mix(P.hp, .22, k); P.hy *= 1 - k; }                                                   /* pats the belly */
        else if (f.k === 1){ const a = f.t * 5; P.Lsx += S(a) * .13 * k; P.Lex += C(a) * .13 * k; P.Rsx += S(a + 2.6) * .13 * k; P.Rex += C(a + 2.6) * .13 * k; P.Lsz += .07 * k; P.Rsz += .07 * k; P.hp = mix(P.hp, .16, k); P.mouth += .015 * k; }      /* rubs it */
        else if (f.k === 2){ const i = nwSmooth(u / .4) * (1 - nwSmooth((u - .5) / .16)), o = nwSmooth((u - .52) / .14) * (1 - nwSmooth((u - .85) / .15)); P.sq += i * .035 - o * .025; P.Lsz += i * .1; P.Rsz += i * .1; P.hp = mix(P.hp, 0, k) - i * .16 + o * .2; P.mouth += o * .035; P.eye = 1 - .5 * o; }   /* a deep breath and a sigh */
        else { const p = Math.abs(S(f.t * 6.5)); P.py += p * .03 * k; P.fL = P.fR = p * .34 * k; P.kL = P.kR = 1; P.roll += S(f.t * 6.5) * .035 * k; P.hr += S(f.t * 6.5) * .12 * k; }                            /* bobs on the toes */
      }
    }
  }
  if (flat && (key === 'idle' || key === 'laugh' || key === 'pose')){ P.lLz -= P.px / .56; P.lRz -= P.px / .56; }   /* the feet stay where they are while the hips move over them */
  /* --- 2. no snapping: the gap to the last pose dies away --- */
  const jump = !m.key || key === 'sit' || key === 'bike' || m.key === 'sit' || m.key === 'bike' || key[0] === 'x' || m.key[0] === 'x';
  if (key !== m.key){
    for (const k of NW_CH){ let o = jump ? 0 : (m.out ? m.out[k] : P[k]) - P[k]; if (k === 'lean') o = Math.atan2(S(o), C(o)); m.off[k] = {x:o, v:0}; }
    if (key === 'idle'){ m.idle = 0; m.fid = null; m.fidT = 4 + Math.random() * 3; m.lookT = .8 + Math.random(); m.look[0] = m.look[1] = 0; }
    m.key = key;
  }
  const O = m.out || (m.out = {}), n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
  for (const k of NW_CH){ const o = m.off[k], a = NW_ARMCH.has(k); if (o.x || o.v){ for (let i = 0; i < n; i++) nwSpr(o, 0, a ? 12 : 15, a ? .58 : .85, h); if (Math.abs(o.x) + Math.abs(o.v) < 1e-4) o.x = o.v = 0; } O[k] = P[k] + o.x; }
  if (key === 'fly' || key === 'flop'){ const c = C(O.lean), s = S(O.lean); let low = 0; for (const [y, z] of NW_HULL) low = Math.min(low, y * c - z * s); O.py = Math.max(0, -low - (q.up || 0) / NAI_S); }   /* tumbling or lying: the lowest point of the body rests on the ground */
  /* --- 3. weight --- */
  if (dt > 0){
    m.run += (nwSmooth((q.spd - 6) / 3.5) - m.run) * Math.min(1, dt * 9);
    let dh = m.h == null ? 0 : q.h - m.h; dh = Math.atan2(S(dh), C(dh)); if (Math.abs(dh) > 1) dh = 0; m.h = q.h; m.turn += (nwLim(dh / dt, 9) - m.turn) * Math.min(1, dt * 12);
    let vy = m.y == null ? 0 : (q.y - m.y) / dt; if (Math.abs(vy) > 40) vy = 0; m.y = q.y; if (!(q.air || m.air || key === 'fly' || key === 'flop')) vy = 0; m.air = q.air || key === 'fly';
    const vb = (O.py - m.py) / dt; m.py = O.py; const dv = nwLim(vy - m.vy, 16), db = jump ? 0 : nwLim(vb - m.vb, 3); m.vy = vy; m.vb = vb || 0;
    const ds = q.spd - m.spdS; m.spdS += ds * Math.min(1, dt * 6); if (key === 'sit' || key === 'bike') m.spdS = 0;
    if (dv > 3){ const land = !q.air; m.squash.v += land ? -Math.min(5.2, dv * .48) : Math.min(3, dv * .32); m.arm.v += land ? -Math.min(7, dv * .7) : 0; }
    m.belly.v -= dv * .19 + (db || 0) * .42; m.side.v += nwLim(dh / dt, 6) * dt * 1.6; m.fore.v -= nwLim((q.spd - (m.sp0 || 0)), 8) * .1; m.sp0 = q.spd;
    if (key === 'laugh' || key === 'flop'){ const bt = Math.floor(t * 21 / Math.PI / 2); if (bt !== m.beat && t > .1 && t < 1.95){ m.beat = bt; m.belly.v -= .75; m.fore.v += .5; } }
    if (key === 'idle' && m.fid && m.fid.k === 0){ const bt = Math.floor((m.fid.t * 9 - 3) / Math.PI / 2); if (bt !== m.fid.b){ if (m.fid.b != null){ m.belly.v -= .5; m.fore.v -= .45; } m.fid.b = bt; } }
    for (let i = 0; i < n; i++){ nwSpr(m.belly, 0, 15, .2, h); nwSpr(m.side, 0, 13, .24, h); nwSpr(m.fore, 0, 14, .22, h); nwSpr(m.squash, 0, 19, .36, h); nwSpr(m.arm, 0, 12, .32, h); nwSpr(m.push, nwLim(ds * .032, .2), 10, .5, h);
      nwSpr(m.gy, O.hy, 11, .8, h); nwSpr(m.gp, O.hp, 13, .75, h); }
    m.lookT -= dt; if (m.lookT <= 0){ const far = Math.random() < .55; m.lookT = 1.4 + Math.random() * 3; m.look[0] = far ? (Math.random() < .5 ? -1 : 1) * (.22 + Math.random() * .42) : 0; m.look[1] = far ? (Math.random() - .6) * .22 : 0; if (Math.random() < .5) m.blinkT = 0; }
    if (key === 'idle' && !q.plain){ if (m.fid){ m.fid.t += dt; if (m.fid.t > m.fid.d) m.fid = null; } else if ((m.fidT -= dt) <= 0){ const k = Math.floor(Math.random() * 4); m.fid = {k, t:0, d:[1.9, 2.6, 2.6, 2][k]}; m.fidT = 5 + Math.random() * 6; } }
    m.blinkT -= dt; if (m.blinkT <= 0){ m.blink = .16; m.blinkT = Math.random() < .2 ? .28 : 2 + Math.random() * 3.4; } m.blink = Math.max(0, m.blink - dt);
  }
  /* --- put it on --- */
  const B = N.body, [aL, aR] = N.arms, [eL, eR] = N.elbows, [lL, lR] = N.legs, sit = key === 'sit' || key === 'bike', free = !sit && !q.plain, go = Math.min(1, q.spd / 5);
  const bank = free ? nwLim(m.turn * .05 * go, .2) : 0, lean = O.lean + (free && flat ? m.push.x : 0), roll = O.roll - bank, sq = free ? nwLim(O.sq + m.squash.x, .24) : 0, s0 = N.scale0, fat = 1 / Math.sqrt(1 + sq);
  B.rotation.set(lean, O.twist, roll); B.position.set(O.px, O.py + (free ? .04 : 0), 0);   /* paving and turf lie a few cm above groundAt */
  B.scale.set(s0 * fat, s0 * (1 + sq), s0 * fat);
  const am = free ? m.arm.x : 0, fit = sit ? 0 : N.fit || 0, fL = fit * Math.max(0, Math.min(1, O.wL)), fR = fit * Math.max(0, Math.min(1, O.wR));
  /* an arm that swings past its pose never swings into the belly */
  const out = (v, to) => to < 1 ? Math.max(v, to - .02) : v, inn = (v, to) => to < -.5 ? Math.max(v, to) : v;
  aL.rotation.set(O.Lsx, 0, out(O.Lsz + am, P.Lsz) + fL); aR.rotation.set(O.Rsx, 0, -out(O.Rsz + am, P.Rsz) - fR); eL.rotation.set(O.Lex + Math.max(0, am) * .4, 0, inn(O.Lez, P.Lez)); eR.rotation.set(O.Rex + Math.max(0, am) * .4, 0, -inn(O.Rez, P.Rez));
  lL.rotation.set(O.lLx, 0, O.lLz); lR.rotation.set(O.lRx, 0, O.lRz);
  for (let i = 0; i < 2; i++){
    const f = N.feet[i], k = q.plain ? 1 : i ? O.kR : O.kL, on = flat && !q.plain; N.legs[i].scale.y = k; f.scale.y = 1 / k;
    f.rotation.set(q.plain ? 0 : on ? (i ? O.fR : O.fL) - lean - (i ? O.lRx : O.lLx) : i ? O.fR : O.fL, f.toe, on ? -(roll + (i ? O.lRz : O.lLz)) : 0);
    const w = N.wrists[i], A = N.arms[i].rotation, E = N.elbows[i].rotation; w.o.quaternion.copy(w.free).slerp(w.rest, Math.max(0, Math.min(1.05, i ? O.wR : O.wL))); w.key = A.x + A.z * 53.7 + E.x * 391.1 + E.z * 19181.7;
  }
  const bk = m.blink > 0 ? 1 - .92 * Math.sin(Math.PI * Math.min(1, m.blink / .16)) : 1, wink = key === 'pose' ? 1 - .88 * nwSmooth((t - .3) / .1) * (1 - nwSmooth((t - 1.5) / .15)) : 1;
  N.eyes[0].scale.y = Math.max(.08, O.eye * bk * wink); N.eyes[1].scale.y = Math.max(.08, O.eye * bk); N.mouth.scale.y = Math.max(.018, O.mouth * .9);
  N.belly.scale.z = Math.max(1, 1 + (key === 'air' ? .03 : .01 + S(T * 1.9) * .01));
  const d = m.d || (m.d = {}); d.hy = nwLim(m.gy.x + (sit ? 0 : nwLim(m.turn * .1, .4)), .75); d.hp = nwLim(m.gp.x - (free && flat ? m.push.x * .5 : 0), .5); d.hr = nwLim(O.hr + bank * .5, .4); d.bx = nwLim(m.side.x, .05); d.by = nwLim(m.belly.x, .1); d.bz = nwLim(m.fore.x + m.belly.x * -.25, .07);
  N.eyes.forEach(e => { const p = e.children[2]; p.position.x = p.x0 + nwLim((m.look[0] - m.gy.x) * .03, .012) * (key === 'idle' ? 1 : 0) + nwLim(d.hy * .012, .008); });
  return d;
}
const nwMem = nwNewMove(), _nwIn = {};
function animNaiwa(dt, T){
  const q = _nwIn; q.st = nw.state; q.t = nw.t; q.h = nw.h; q.spd = nw.spd; q.walkT = nw.walkT; q.air = nw.air; q.y = nw.y; q.vy = nw.vy; q.spin = nw.spin; q.steer = driving ? driving.steer : 0; q.bike = driving ? !!driving.T.bike : !!nw.bike;
  q.up = nw.state === 'fly' ? Math.max(0, nw.y - groundAt(nw.x, nw.z)) : 0; q.plain = !!(window.XGiant && XGiant.G && XGiant.G.on);   /* the giant (js/72-giant.js) sets legs, arms and size himself */
  const d = nwMove(NW, nwMem, q, dt, T); if (NW.root.visible && mode === 'naiwa') nwSoften(NW, d);
}
