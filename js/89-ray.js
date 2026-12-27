/* XMUM 校园漫游 · 彩蛋「Ray 的奇妙小屋」
 *
 * 入口：D5 门口雨棚的柱子上挂着一块小门牌「Ray」，晚上雨棚上面三楼有一扇窗慢慢变色。地图不标、不给任务、不加光圈；
 *   走到门前按 F 敲门，敲三下门就开。
 * 屋里：搭在地图外（x 0, z -5200），第一次敲开门才生成，出门整组隐藏。没有屋顶，镜头从上往下看，挡在镜头前面的那面墙自动藏起来。
 *   东半边是普通寝室（书桌、床、窗帘、衣柜、写满公式的白板），西半边的墙和地被物理实验搞成了沙漠地图：黄土墙、拱门、木箱。
 *   Ray 戴着耳机背对着这一切打游戏，根本没发现。
 * 能玩的五样（机器底座上有五颗小灯，玩过一样亮一颗，除此之外不给任何提示）：
 *   1. Ray：按 F 说话，每次一句，都是「最后一把」的意思；第二次说话一定会转过来笑着指你，说他的口头禅，之后偶尔再来。
 *   2. 拆泡面：桌上那桶泡面像定时炸弹一样滴滴响。按住 F 5 秒拆掉，中途松手就喷一脸汤，Ray 也会指着你说那句口头禅。
 *   3. 重力旋钮：地球 → 月球 → 关掉，轮着切。关掉以后家具和奶娃一起飘起来，切回地球都掉回原位。
 *   4. 薛定谔的箱子：按 F 打开，里面是什么打开之前谁也不知道（活猫、装死的猫、又活又死的猫、空的、Ray 的实验报告），过一会儿自己合上，下次再开又不一样。
 *   5. 水枪靶场：站到柜台前按 F，20 秒，用的就是平时那把水枪（js/87-classroom.js），子弹不限。打中食物加一分，打中戴耳机的友军扣一分。
 * 结尾：五样都玩过，Ray 转过来说那句口头禅，扔过来一个箱子。箱子像游戏里开箱那样滚一排东西，最后一定停在「Ray 同款卷毛」（奶娃的头饰），
 *   同时解锁隐藏成就「最后一把」（没拿到之前成就列表里看不到它）。箱子没开就走了，下次进门它还在原地。
 * 灯光：不加真的点光源（会让全校材质重新编译），六盏灯写在这间屋自己的材质里（rm），颜色和亮度每帧能变。
 * 家具（FLO）：每件记住自己的原位，飘的时候在原位上加一点偏移，落下时偏移归零，所以不会卡住。碰撞一直按原位算。
 * 不给钱、不联网。存档 localStorage 'xmum-ray-v1' = {did, gift, best}：did 五样各占一位，gift 0 没给 / 1 箱子在地上 / 2 开过了，best 靶场最好成绩。室内开关 window.XINDOOR = 'ray'（indoorNow() 在 js/40-vehicles.js）。
 * 对外：window.XRay（测试和控制台用）。 */
'use strict';
(() => {
  /* ---------- the prize: his hair for 奶娃. quest:true = not sold, the wardrobe only shows it once you have it ---------- */
  const CURLS = 'raycurls', HAIRC = ['#231914', '#2c201a', '#35271f', '#1c1411'];
  if (typeof WD !== 'undefined' && typeof wardSave !== 'undefined' && !WD.byId[CURLS]){
    const it = {id:CURLS, slot:'head', name:'Ray 同款卷毛', desc:'蓬松、遮光、熬夜不塌，Ray 亲手扔过来的', price:0, tier:'l', quest:true, sw:'#3a2a20', build(k){
      const rr = mkRng(520), L = [], n = 150; wdShell(k, wdMat(HAIRC[1], {roughness:.95}), wdBrow(1.75, 1.6, 1.5), .03);
      const curl = (th, y, off, r) => { const p = wdAt(th, y, off); L.push(geoTint(geoAt(new THREE.SphereGeometry(r, 8, 6), p.x, p.y, p.z), HAIRC[(rr() * 4) | 0])); };
      for (let i = 0; i < n; i++){ const th = i * 2.39996, a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))), lo = a < 1.05 ? 1.792 : a < 1.5 ? 1.7 : 1.56, y = lo + (1.818 - lo) * Math.pow((i + .5) / n, .8); curl(th, y, .035 + rr() * .045, .042 + rr() * .02); }
      for (let i = 0; i < 26; i++){ const p = wdAt(0, 1.82, 0), q = i * 2.4, d = Math.sqrt(i / 26) * .15; L.push(geoTint(geoAt(new THREE.SphereGeometry(.045 + rr() * .02, 8, 6), p.x + Math.sin(q) * d, p.y + .075 - d * d * 2 + rr() * .03, p.z + Math.cos(q) * d - .03), HAIRC[(rr() * 4) | 0])); }
      k.put(k.N.body, new THREE.Mesh(geoMerge(L), wdMat('#ffffff', {vertexColors:true, roughness:.95})));
    }};
    WD_ITEMS.push(it); WD.byId[CURLS] = it;
    /* the wardrobe read its save before this item existed: read again whether it is owned and worn (as js/89-dorm-ui.js does) */
    try { const d = JSON.parse(localStorage.getItem(WD_KEY) || 'null'); if (d && (d.own || []).includes(CURLS)){ wardSave.own.add(CURLS); if (d.look && d.look.head === CURLS && wardSave.look.head !== CURLS){ wardSave.look.head = CURLS; nwDress(NW, wardSave.look); } } } catch(e){}
  }
  /* hidden: it only joins the list once you have it */
  const LAST = ['lastgame', '最后一把', '把 Ray 的奇妙小屋玩了个遍', 0]; if (typeof achAdd === 'function' && achSaved.lastgame) achAdd([LAST]);
  const SV = {did:0, gift:0, best:0}, SKEY = 'xmum-ray-v1'; try { const d = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (d) for (const k in SV) SV[k] = Math.max(0, d[k] | 0); } catch(e){}
  const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(SV)); } catch(e){} };

  if (typeof DZ_BLOCKS === 'undefined' || typeof gx === 'undefined' || typeof indoorNow !== 'function') return;
  const OX = 0, OZ = -5200, W2 = 10, D2 = 6, WH = 4.4, G0 = 24, PI = Math.PI, S = Math.sin, C = Math.cos;
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, turn = a => Math.atan2(S(a), C(a));
  const FONT = '"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif', HAND = '"Segoe Print","Comic Sans MS","KaiTi","STKaiti",cursive';
  const pick = L => L[Math.floor(Math.random() * L.length)];
  const R = {in:false, door:null, keep:null, near:null, prompt:'', fL:'', knock:0, knockT:0, opening:0, t:0, grav:0, visits:0, shot:null, shotK:0, shotP:V(), shotT:V(), eye:V(), fvx:0, fvz:0, go:null, shake:0};

  /* ---------- outside: the name plate on the porch post, the window upstairs that slowly changes colour ---------- */
  const plaque = pickables.find(o => o.userData.info && o.userData.info.name === 'D5' && o.geometry.type === 'PlaneGeometry'), D5 = plaque && plaque.parent; if (!D5) return;
  const cvTex = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.anisotropy = typeof ANISO !== 'undefined' ? ANISO : 1; return t; };
  /* the middle of the porch in the block's own frame; the door leaves are on its west side */
  const PX = plaque.position.x, PZ = plaque.position.z - 2.47, DOORX = PX - 2.3; D5.updateWorldMatrix(true, false);
  { const t = cvTex(256, 128, (g, w, h) => {
      g.fillStyle = '#8a5a34'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3e6cb'; g.fillRect(9, 9, w - 18, h - 18);
      g.font = `700 78px ${HAND}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2f3a4a'; g.fillText('Ray', w / 2, h / 2 + 4); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.86, .43), M('#ffffff', {map:t, roughness:.7})); m.position.set(PX + 2.24, 2.12, PZ + 2); m.rotation.y = PI / 2; D5.add(m);
    const b = new THREE.Mesh(geoTint(new THREE.BoxGeometry(.05, .49, .92), '#6f4526'), M('#ffffff', {vertexColors:true})); b.position.set(PX + 2.2, 2.12, PZ + 2); D5.add(b); }
  const winMat = new THREE.MeshBasicMaterial({color:'#7fd8ff', transparent:true, opacity:0, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-8}), haloMat = new THREE.MeshBasicMaterial({map:glowTex, color:'#7fd8ff', transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending});
  const winG = new THREE.Group(); winG.visible = false; D5.add(winG);
  { const win = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.42), winMat), halo = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.2), haloMat);
    halo.position.z = .25; winG.add(win, halo); winG.rotation.y = PI / 2; winG.position.set(DOORX + .05, 8.05, 17.13); }
  const doorAt = (() => { const p = D5.localToWorld(V(DOORX + 1.5, 0, PZ)), q = D5.localToWorld(V(DOORX + 2.6, 0, PZ)); return {x:q.x, z:q.z, nx:p.x, nz:p.z, h:Math.atan2(q.x - p.x, q.z - p.z), name:'D5'}; })();
  const winCol = new THREE.Color(); let winT = 0;
  function outside(dt){
    const night = clamp((cur.lamp - .25) / .6, 0, 1), near = Math.hypot(nw.x - doorAt.x, nw.z - doorAt.z) < 220;
    winG.visible = night > .01 && near; if (!winG.visible) return;
    winT += dt; winCol.setHSL((.52 + .24 * S(winT * .42) + .1 * S(winT * .17 + 2) + 1) % 1, .82, .62); winMat.color.copy(winCol); haloMat.color.copy(winCol);
    winMat.opacity = night * .95; haloMat.opacity = night * (.42 + .1 * S(winT * 1.3));
  }

  /* ---------- the room's own light: six lamps computed in its materials ---------- */
  const LP = [], LC = []; for (let i = 0; i < 6; i++){ LP.push(new THREE.Vector4(0, 0, 0, 1)); LC.push(new THREE.Vector3()); }
  const lamp = (i, x, y, z, r, c, k) => { LP[i].set(OX + x, y, OZ + z, r); const q = _lc.set(c); LC[i].set(q.r * k, q.g * k, q.b * k); }, _lc = new THREE.Color();
  const uP = {value:LP}, uC = {value:LC};
  const lit = sh => {
    sh.uniforms.rayP = uP; sh.uniforms.rayC = uC;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRayW;').replace('#include <project_vertex>', '#include <project_vertex>\nvRayW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRayW; uniform vec4 rayP[6]; uniform vec3 rayC[6];').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 rN = inverseTransformDirection(normal, viewMatrix);
        for (int i = 0; i < 6; i++){ vec3 d = rayP[i].xyz - vRayW; float r = rayP[i].w, q = max(0.0, 1.0 - dot(d, d) / (r * r)); reflectedLight.directDiffuse += diffuseColor.rgb * rayC[i] * q * q * (0.22 + 0.78 * max(0.0, dot(rN, normalize(d)))); } }`);
  };
  const rm = o => { const m = M('#ffffff', Object.assign({vertexColors:true, roughness:.85}, o || {})); m.onBeforeCompile = lit; return m; };

  /* ---------- geometry kit: tinted pieces, merged into one mesh ---------- */
  function kit(){
    const L = [], G = [], put = (g, c, o) => { (o && o.glow ? G : L).push(geoTint(g, c)); };
    const K = {L, G,
      box(w, h, d, x, y, z, c, o){ o = o || {}; put(geoAt(o.r ? roundBox(w, h, d, o.r, 2) : new THREE.BoxGeometry(w, h, d), x, y, z, o.rx, o.ry, o.rz), c, o); return K; },
      cyl(r1, r0, h, x, y, z, c, o){ o = o || {}; put(geoAt(new THREE.CylinderGeometry(r1, r0, h, o.seg || 16, 1, !!o.open), x, y, z, o.rx, o.ry, o.rz), c, o); return K; },
      ball(r, x, y, z, c, o){ o = o || {}; put(geoAt(new THREE.SphereGeometry(r, o.ws || 16, o.hs || 12), x, y, z, o.rx, o.ry, o.rz, o.sx || 1, o.sy || 1, o.sz || 1), c, o); return K; },
      cap(r0, r1, len, x, y, z, c, o){ o = o || {}; put(geoAt(nwCapsule(r0, r1, len, o.seg || 14), x, y, z, o.rx, o.ry, o.rz, o.sx || 1, o.sy || 1, o.sz || 1), c, o); return K; },
      tor(r, t, x, y, z, c, o){ o = o || {}; put(geoAt(new THREE.TorusGeometry(r, t, o.ts || 8, o.seg || 28, o.arc || PI * 2), x, y, z, o.rx, o.ry, o.rz), c, o); return K; },
      mesh(par, mat, x, y, z){ const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (L.length){ const m = new THREE.Mesh(geoMerge(L), mat || solid); m.castShadow = m.receiveShadow = true; g.add(m); } if (G.length) g.add(new THREE.Mesh(geoMerge(G), glow)); (par || room).add(g); return g; }};
    return K;
  }
  const room = new THREE.Group(); room.position.set(OX, 0, OZ); room.visible = false; scene.add(room);
  const solid = rm(), glow = new THREE.MeshBasicMaterial({vertexColors:true});
  const mapMesh = (geo, tex, par, x, y, z, ry, o) => { const m = new THREE.Mesh(geo.attributes.color ? geo : geoTint(geo, '#ffffff'), rm(Object.assign({map:tex}, o || {}))); m.position.set(x, y, z); m.rotation.y = ry || 0; m.receiveShadow = true; (par || room).add(m); return m; };

  /* ---------- pictures ---------- */
  const SAND = ['#d3a86c', '#caa062', '#dcb57e', '#c1955a', '#d8ae74', '#b98d53'];
  function sandWall(g, x0, x1, H, rr, edge){   /* courses of worn sandstone from x0 to edge(row) */
    const bh = H / 8;
    for (let r = 0; r < 8; r++){ const xe = edge ? edge(r) : x1; let x = x0 - rr() * 60;
      while (x < xe){ const w = 60 + rr() * 90, e = Math.min(x + w, xe), y = r * bh; if (e - x > 10){ g.fillStyle = '#9d7443'; g.fillRect(x, y, e - x, bh); g.fillStyle = SAND[(rr() * 6) | 0]; g.fillRect(x + 1.5, y + 1.5, e - x - 3, bh - 3); g.fillStyle = 'rgba(255,236,196,.28)'; g.fillRect(x + 2, y + 2, e - x - 4, 3); g.fillStyle = 'rgba(92,58,26,.22)'; g.fillRect(x + 2, y + bh - 6, e - x - 4, 4);
          for (let i = 0; i < 5; i++){ g.fillStyle = rr() < .5 ? 'rgba(92,58,26,.13)' : 'rgba(255,240,205,.14)'; g.fillRect(x + 4 + rr() * Math.max(1, e - x - 20), y + 5 + rr() * (bh - 16), 6 + rr() * 16, 2 + rr() * 6); } } x += w; } }
  }
  const PXM = 90, EDGE = [7.7, 8.5, 7.9, 8.9, 8.2, 7.6, 8.7, 8.0];   /* where the desert ends in every course, metres from the west wall */
  const northTex = () => cvTex(1800, 396, (g, w, h) => { const rr = mkRng(71);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#d9cdbb'); gr.addColorStop(1, '#eadfce'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++){ g.fillStyle = rr() < .5 ? 'rgba(255,255,255,.10)' : 'rgba(120,96,70,.05)'; g.fillRect(rr() * w, rr() * h, 20 + rr() * 60, 4 + rr() * 14); }
    g.fillStyle = '#8b6a4d'; g.fillRect(0, h - 15, w, 15); sandWall(g, 0, 0, h, rr, r => EDGE[r] * PXM);
    for (const [x, r] of [[9.35, 1], [9.0, 4], [9.55, 6]]){ g.fillStyle = '#9d7443'; g.fillRect(x * PXM, r * 49.5, 46, 49.5); g.fillStyle = SAND[r % 6]; g.fillRect(x * PXM + 2, r * 49.5 + 2, 42, 45); } });
  const crackTex = () => cvTex(1024, 396, (g, w, h) => {   /* the glowing seam between the two worlds: x 6.5 .. 10.5 m of the north wall */
    const X = m => (m - 6.5) / 4 * w; for (const [lw, a] of [[26, .10], [14, .2], [6, .55], [2.4, 1]]){ g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = lw; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(X(EDGE[0]), 0); EDGE.forEach((e, r) => { g.lineTo(X(e), r * 49.5); g.lineTo(X(e), (r + 1) * 49.5); }); g.stroke();
      for (const [x, r] of [[9.35, 1], [9.0, 4], [9.55, 6]]) g.strokeRect(X(x), r * 49.5 + 1, 46 / 90 / 4 * w, 47); } });
  /* the floor: beige tiles on the dorm side, sand on the other, the seam zigzags along the tiles */
  const seamX = z => -1.6 + (((z * 2654435761 >>> 0) % 7) - 3) * .28, FX = 70;
  const floorTex = () => cvTex(1400, 840, (g, w, h) => { const rr = mkRng(33); g.fillStyle = '#d9b27a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++){ g.fillStyle = ['rgba(255,236,190,.35)', 'rgba(150,104,56,.18)', 'rgba(201,152,94,.4)'][i % 3]; const s = 1 + rr() * 5; g.fillRect(rr() * 700, rr() * h, s * 2.4, s); }
    g.strokeStyle = 'rgba(150,104,56,.22)'; g.lineWidth = 3; for (let i = 0; i < 15; i++){ g.beginPath(); const y = i * 60 + rr() * 30; g.moveTo(0, y); g.bezierCurveTo(180, y - 26, 380, y + 26, 640, y - 8); g.stroke(); }
    for (let j = 0; j < 12; j++) for (let i = 0; i < 20; i++){ const x = i - 10, z = j - 6; if (x < seamX(j)) continue; g.fillStyle = '#8f8372'; g.fillRect(i * FX, j * FX, FX, FX); g.fillStyle = ['#b9ad9c', '#c1b5a4', '#b2a695'][(rr() * 3) | 0]; g.fillRect(i * FX + 1.5, j * FX + 1.5, FX - 3, FX - 3); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(i * FX + 3, j * FX + 3, FX - 8, 5); } });
  const floorCrackTex = () => cvTex(512, 840, (g, w, h) => { const X = m => (m + 4) / 5 * w; for (const [lw, a] of [[22, .1], [11, .22], [4, .6], [1.8, 1]]){ g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = lw; g.beginPath(); for (let j = 0; j < 12; j++){ const x = X(Math.ceil(seamX(j))); j ? g.lineTo(x, j * 70) : g.moveTo(x, 0); g.lineTo(x, (j + 1) * 70); } g.stroke(); } });
  /* what one sees through the arch: a hot afternoon over dunes */
  const duneTex = () => cvTex(256, 320, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h * .62); s.addColorStop(0, '#5fb2dd'); s.addColorStop(1, '#ffe7b0'); g.fillStyle = s; g.fillRect(0, 0, w, h); g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(186, 66, 24, 0, 7); g.fill();
    g.fillStyle = '#dba765'; g.fillRect(30, 150, 62, 70); g.beginPath(); g.arc(61, 152, 26, PI, 0); g.fill(); g.fillStyle = '#c08b4c'; g.fillRect(106, 118, 22, 100); g.beginPath(); g.arc(117, 119, 13, PI, 0); g.fill(); g.fillStyle = '#6b4a28'; g.fillRect(54, 182, 15, 40); g.fillRect(113, 134, 8, 14);
    for (const [y, c] of [[205, '#e6b872'], [236, '#d9a458'], [272, '#c98f45']]){ g.fillStyle = c; g.beginPath(); g.moveTo(0, y + 14); g.bezierCurveTo(70, y - 22, 150, y + 30, w, y - 6); g.lineTo(w, h); g.lineTo(0, h); g.fill(); }
    g.strokeStyle = '#7a5427'; g.lineWidth = 7; g.beginPath(); g.moveTo(208, 250); g.quadraticCurveTo(200, 200, 212, 168); g.stroke(); g.strokeStyle = '#4f8a3a'; g.lineWidth = 7; for (const a of [-2.9, -2.3, -1.2, -.6, .1, 3.4]){ g.beginPath(); g.moveTo(212, 168); g.quadraticCurveTo(212 + C(a) * 22, 168 + S(a) * 22 - 6, 212 + C(a) * 40, 172 + S(a) * 26 + 8); g.stroke(); } });
  const boardTex = () => cvTex(640, 390, (g, w, h) => { g.fillStyle = '#f5f8f8'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; const T = (s, x, y, z, c, r) => { g.save(); g.translate(x, y); g.rotate(r || 0); g.fillStyle = c; g.font = `700 ${z}px ${HAND}`; g.fillText(s, 0, 0); g.restore(); };
    T('iħ ∂ψ/∂t = Ĥψ', 26, 48, 38, '#27407c', -.02); T('F = G·m₁m₂ / r²', 28, 108, 31, '#27407c', .01); T('S = k ln Ω', 34, 164, 30, '#8a3d8f', -.02); T('g = 9.8  → ？', 30, 222, 34, '#c03a32', .01);
    g.strokeStyle = '#27407c'; g.lineWidth = 4; g.strokeRect(412, 40, 178, 118); g.beginPath(); g.arc(470, 104, 25, 0, 7); g.moveTo(449, 88); g.lineTo(452, 64); g.lineTo(467, 80); g.moveTo(474, 80); g.lineTo(489, 64); g.lineTo(492, 88); g.moveTo(498, 118); g.quadraticCurveTo(556, 132, 566, 86); g.stroke(); T('生 + 死', 446, 184, 25, '#8a3d8f');
    T('最后一把', 30, 292, 34, '#1f2a33'); T('正正正正正正正', 28, 348, 36, '#c03a32'); T('（这周）', 372, 348, 25, '#5b6872'); g.strokeStyle = '#2f8f5a'; g.beginPath(); for (let i = 0; i <= 60; i++){ const x = 396 + i * 3.4, y = 262 + S(i * .42) * 30 * Math.exp(-i * .03); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
  const crateTex = () => cvTex(128, 128, (g, w) => { g.fillStyle = '#a8743f'; g.fillRect(0, 0, w, w); for (let i = 0; i < 6; i++){ g.fillStyle = ['#b98450', '#ad7843', '#c08d59'][i % 3]; g.fillRect(1, i * 21.3 + 1, w - 2, 19.4); g.fillStyle = 'rgba(80,44,16,.2)'; for (let k = 0; k < 3; k++) g.fillRect(6 + (i * 37 + k * 41) % 90, i * 21.3 + 5 + k * 4, 24, 1.6); }
    g.strokeStyle = '#7c4f26'; g.lineWidth = 15; g.strokeRect(7, 7, w - 14, w - 14); g.lineWidth = 13; g.beginPath(); g.moveTo(12, w - 12); g.lineTo(w - 12, 12); g.stroke(); g.strokeStyle = '#94612f'; g.lineWidth = 9; g.strokeRect(7, 7, w - 14, w - 14); g.beginPath(); g.moveTo(12, w - 12); g.lineTo(w - 12, 12); g.stroke(); g.fillStyle = '#50341a'; for (const x of [9, w - 9]) for (const y of [9, w - 9]){ g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); } });

  /* ---------- his game: drawn by hand, a kitchen shooter in the desert ---------- */
  const game = {cv:null, g:null, tex:null, T:0, shot:0, foes:[], n:36, kill:0, dead:0};
  function gameInit(){ const c = game.cv = document.createElement('canvas'); c.width = 320; c.height = 192; game.g = c.getContext('2d'); game.tex = new THREE.CanvasTexture(c); for (let i = 0; i < 4; i++) game.foes.push({x:60 + i * 66, p:i * 1.7, k:i % 3, up:1}); gameDraw(.1); }
  function gameDraw(dt){
    const g = game.g, T = game.T += dt, sway = S(T * 1.1) * 16, w = 320, h = 192;
    const s = g.createLinearGradient(0, 0, 0, 90); s.addColorStop(0, '#6cb9de'); s.addColorStop(1, '#ffeec4'); g.fillStyle = s; g.fillRect(0, 0, w, h); g.fillStyle = '#e0b26c'; g.fillRect(0, 92, w, 100);
    g.fillStyle = '#cf9f5b'; g.fillRect(-40 - sway, 38, 110, 66); g.fillStyle = '#c08e4b'; g.fillRect(230 - sway * 1.2, 26, 130, 78); g.fillStyle = '#6b4a2b'; g.beginPath(); g.arc(284 - sway * 1.2, 76, 15, PI, 0); g.lineTo(299 - sway * 1.2, 104); g.lineTo(269 - sway * 1.2, 104); g.fill(); g.fillStyle = '#a8743f'; g.fillRect(118 - sway * 1.4, 84, 34, 32); g.strokeStyle = '#7c4f26'; g.lineWidth = 3; g.strokeRect(120 - sway * 1.4, 86, 30, 28);
    /* the enemies: a steamed bun, a duck, a cup of noodles, all in helmets */
    let aim = null;
    for (const f of game.foes){ f.p += dt; const u = Math.max(0, S(f.p * 1.3)) * f.up; if (f.up < 1) f.up = Math.min(1, f.up + dt * .7); const x = f.x - sway * 1.3, y = 116 - u * 34; if (u < .08) continue; if (!aim || u > aim.u) aim = {f, x, y, u};
      if (f.k === 0){ g.fillStyle = '#fff7ea'; g.beginPath(); g.ellipse(x, y, 17, 15, 0, 0, 7); g.fill(); g.strokeStyle = '#dccbb0'; g.lineWidth = 1.5; for (const q of [-6, 0, 6]){ g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + q, y - 5); g.stroke(); } } else if (f.k === 1){ g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.fillStyle = '#ff8a3d'; g.fillRect(x - 6, y + 2, 12, 5); } else { g.fillStyle = '#d8402f'; g.beginPath(); g.moveTo(x - 15, y - 13); g.lineTo(x + 15, y - 13); g.lineTo(x + 11, y + 16); g.lineTo(x - 11, y + 16); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 13, y - 4, 26, 6); }
      g.fillStyle = '#1f1a16'; g.fillRect(x - 7, y - 4, 4, 5); g.fillRect(x + 3, y - 4, 4, 5); g.fillStyle = '#5f7a45'; g.beginPath(); g.arc(x, y - 8, 16, PI, 0); g.fill(); }
    game.shot -= dt; const fire = game.shot < .12 && game.shot > 0; if (game.shot <= 0){ game.shot = .35 + Math.random() * .7; if (aim && aim.u > .6 && Math.random() < .4){ aim.f.up = 0; game.kill = 1.4; } else if (Math.random() < .05) game.dead = 1.5; }
    /* the weapon: a water gun held in two yellow washing-up gloves */
    const k = fire ? 7 : 0, bx = 216 + S(T * 3) * 4, by = 150 + Math.abs(C(T * 3)) * 4 + k; if (fire){ g.strokeStyle = '#8fe4ff'; g.lineWidth = 5; g.beginPath(); g.moveTo(bx - 22, by - 24); g.lineTo(162, 98); g.stroke(); }
    g.fillStyle = '#28b8d8'; g.beginPath(); g.moveTo(bx - 30, by - 28); g.lineTo(bx + 62, by - 6); g.lineTo(bx + 74, by + 30); g.lineTo(bx - 12, by - 6); g.fill(); g.fillStyle = '#ff7a2f'; g.fillRect(bx - 34, by - 32, 13, 12); g.fillStyle = '#ffd23a'; g.beginPath(); g.ellipse(bx + 34, by + 26, 30, 17, .5, 0, 7); g.fill(); g.beginPath(); g.ellipse(bx - 2, by + 20, 21, 13, -.5, 0, 7); g.fill();
    g.strokeStyle = '#7dff5a'; g.lineWidth = 2; g.beginPath(); for (const [a, b, c, d] of [[146, 96, 155, 96], [165, 96, 174, 96], [160, 82, 160, 91], [160, 101, 160, 110]]){ g.moveTo(a, b); g.lineTo(c, d); } g.stroke();
    /* the display */
    g.fillStyle = 'rgba(10,14,22,.62)'; g.fillRect(112, 0, 96, 22); g.fillRect(6, 168, 86, 19); g.fillRect(222, 168, 92, 19); g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `800 14px ${FONT}`; g.fillStyle = '#ffe27a'; g.fillText('15 : 15', 160, 12); g.font = `700 12px ${FONT}`; g.fillStyle = '#ff7a6b'; g.fillText('HP 1', 48, 178); g.fillStyle = '#e8edf1'; g.fillText('水 3 / 90', 268, 178);
    if (game.kill > 0){ game.kill -= dt; g.fillStyle = 'rgba(10,14,22,.6)'; g.fillRect(214, 28, 100, 18); g.fillStyle = '#8fe4ff'; g.font = `700 11px ${FONT}`; g.fillText('Ray → 包子', 264, 38); }
    if (game.dead > 0){ game.dead -= dt; g.fillStyle = 'rgba(120,20,20,.5)'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `900 24px ${FONT}`; g.fillText('你被鸭子打败了', 160, 84); g.font = `700 13px ${FONT}`; g.fillText('再来最后一把？', 160, 112); }
    game.tex.needsUpdate = true;
  }

  /* ---------- Ray. Metres of a 1.75 m person facing +z, scaled up like the other people in the game ---------- */
  const RS = 1.35, SKIN = '#e3b48d', SKIN2 = '#d9a47b', TEE = '#7f868d', TEE2 = '#6f757c', PANTS = '#2c3448';
  const RAY = {g:null, sw:null, torso:null, head:null, arms:[], st:'play', t:0, yaw:0, hy:0, hp:0, blink:0, blinkT:2, L:V(), Rt:V(), grin:0, nod:0, mad:0, next:3};
  const H0 = 1.32;   /* which way he faces at the desk: east, a little towards the camera */
  function curls(K, rr){   /* a loose mop: balls for the mass, little rings on the outside so it reads as curls */
    const put = (th, el, rad, r, c) => { const x = S(th) * C(el), y = S(el), z = C(th) * C(el); K.ball(r, x * rad, .215 + y * rad * 1.02, z * rad - .012, c, {ws:9, hs:7, sx:1, sy:.92}); };
    K.ball(.192, 0, .252, -.05, HAIRC[3], {sy:.98});
    for (let i = 0; i < 118; i++){ const y = -.42 + 1.42 * ((i + .5) / 118), th = i * 2.39996, f = C(th), el = Math.asin(clamp(y, -1, 1)); if (f > .2 && y < .62 + .08 * rr() || Math.abs(f) <= .2 && y < .02) continue; put(th + (rr() - .5) * .25, el, .212 + rr() * .03, .042 + rr() * .022, HAIRC[(rr() * 4) | 0]); }
    for (let i = 0; i < 11; i++){ const th = (i / 10 - .5) * 2.0; put(th, .7 + (rr() - .5) * .2, .222 + rr() * .012, .038 + rr() * .012, HAIRC[i % 3]); }   /* the fringe */
    for (let i = 0; i < 46; i++){ const th = rr() * 6.28, el = .28 + rr() * 1.2; if (C(th) > .3 && el < .8) continue; const rad = .252 + rr() * .02; K.tor(.03 + rr() * .012, .0115, S(th) * C(el) * rad, .215 + S(el) * rad, C(th) * C(el) * rad - .012, HAIRC[1 + i % 2], {rx:rr() * 3, ry:rr() * 3, seg:9, ts:5, arc:4.6}); }
  }
  function buildRay(par){
    const g = RAY.g = new THREE.Group(); g.scale.setScalar(RS); par.add(g); const rr = mkRng(520);
    /* the chair: white shell, five legs on castors */
    const base = kit(); base.cyl(.03, .03, .3, 0, .27, 0, '#7d858c'); for (let i = 0; i < 5; i++){ const a = i * PI * .4; base.box(.045, .035, .27, S(a) * .14, .1, C(a) * .14, '#d6d9db', {ry:a}).ball(.034, S(a) * .27, .035, C(a) * .27, '#3a4046', {ws:8, hs:6}); } base.mesh(g);
    const sw = RAY.sw = new THREE.Group(); g.add(sw);
    const ch = kit(); ch.box(.5, .07, .48, 0, .43, -.02, '#f1efe9', {r:.03}).box(.46, .56, .06, 0, .8, -.27, '#f1efe9', {r:.028, rx:-.12}).box(.06, .3, .05, 0, .55, -.27, '#d6d9db');
    for (const s of [-1, 1]){
      ch.cap(.1, .078, .36, s * .1, .53, -.02, PANTS, {rx:-PI / 2 - .03}).cap(.075, .064, .1, s * .108, .53, .34, SKIN, {rx:-PI / 2 + .35}).cap(.062, .043, .37, s * .112, .48, .39, SKIN, {rx:.06});
      ch.box(.1, .03, .25, s * .115, .035, .42, '#3f7fb8', {r:.012}).ball(.05, s * .115, .075, .42, SKIN2, {sx:.9, sy:.62, sz:1.9}).box(.09, .022, .035, s * .115, .1, .45, '#f1efe9', {rz:s * .1}); }
    ch.mesh(sw);
    const t = RAY.torso = new THREE.Group(); t.position.set(0, .49, -.04); sw.add(t);
    const prof = [[0, 0], [.165, .005], [.178, .06], [.168, .2], [.178, .36], [.186, .46], [.165, .53], [.1, .58], [.068, .6], [0, .605]].map(p => new THREE.Vector2(p[0], p[1])), tk = kit();
    tk.L.push(geoTint(geoAt(new THREE.LatheGeometry(prof, 26), 0, 0, 0, 0, 0, 0, 1.06, 1, .72), TEE)); tk.tor(.07, .012, 0, .588, .004, TEE2, {rx:PI / 2 - .12}).cyl(.052, .058, .12, 0, .63, .004, SKIN2);
    for (const s of [-1, 1]) tk.ball(.082, s * .178, .485, 0, TEE);
    tk.box(.09, .012, .006, .075, .42, .128, '#c9ced2', {ry:.4}); tk.mesh(t);
    /* arms: shoulder, elbow, hand */
    for (const s of [1, -1]){
      const a = new THREE.Group(), e = new THREE.Group(); a.position.set(s * .2, .49, 0); t.add(a); e.position.y = -.25; a.add(e);
      kit().cap(.078, .07, .13, 0, 0, 0, TEE).cyl(.075, .077, .02, 0, -.185, 0, TEE2).cap(.052, .045, .25, 0, 0, 0, SKIN).mesh(a);
      const fk = kit(); fk.cap(.047, .035, .23, 0, 0, 0, SKIN); if (s > 0) fk.cyl(.043, .043, .035, 0, -.2, 0, '#26292e').box(.05, .035, .014, 0, -.2, .042, '#59e0c8', {glow:1}); fk.mesh(e);
      const flat = kit(); flat.ball(.046, 0, -.275, 0, SKIN, {sx:.95, sy:1.12, sz:.55}); for (let i = 0; i < 4; i++) flat.cap(.0135, .012, .052, (i - 1.5) * .023, -.31, 0, SKIN, {rx:.35, rz:(i - 1.5) * .1, seg:8}); flat.cap(.015, .013, .045, -s * .04, -.27, -.005, SKIN, {rz:-s * .75, seg:8}); const f = flat.mesh(e);
      let p = null; if (s < 0){ const pk = kit(); pk.ball(.052, 0, -.268, 0, SKIN, {sx:.74, sy:1.05, sz:1}).cap(.0185, .016, .12, -.004, -.3, .034, SKIN, {seg:10}); for (let i = 0; i < 3; i++) pk.cap(.018, .017, .036, -.014, -.312, .006 - i * .026, SKIN2, {rz:PI / 2, seg:8}); pk.cap(.0175, .015, .058, .012, -.258, .044, SKIN, {rx:-1.05, seg:8}); p = pk.mesh(e); p.visible = false; }
      RAY.arms.push({g:a, e, s:a.position.clone(), l1:.25, l2:.29, flat:f, point:p});
    }
    /* the head */
    const h = RAY.head = new THREE.Group(); h.position.set(0, .635, .012); t.add(h);
    const hk = kit(); hk.ball(.172, 0, .205, 0, SKIN, {sx:.94, sy:1.08, sz:.98, ws:28, hs:20}).ball(.128, 0, .112, .026, SKIN, {sx:.96, sy:.9, sz:1.0, ws:22, hs:16}).ball(.026, 0, .163, .176, SKIN2, {sx:.92, sy:.85, sz:.85});
    for (const s of [-1, 1]) hk.ball(.034, s * .098, .128, .13, '#e6a184', {sx:1, sy:.62, sz:.4, ry:s * .62});
    curls(hk, rr);
    /* headphones over the hair: band, cups with a light ring, a microphone */
    hk.tor(.287, .02, 0, .212, -.02, '#23262d', {arc:PI, seg:30}).tor(.289, .027, 0, .212, -.02, '#3a3f49', {arc:PI * .4, rz:PI * .3, seg:14});
    for (const s of [-1, 1]) hk.cyl(.075, .075, .05, s * .232, .185, -.01, '#23262d', {rz:PI / 2, seg:20}).cyl(.062, .07, .03, s * .2, .185, -.01, '#4a505b', {rz:PI / 2, seg:20}).tor(.05, .0075, s * .259, .185, -.01, '#55e6ff', {ry:PI / 2, glow:1});
    hk.L.push(geoTint(rodGeo(.006, .006, [-.232, .14, .03], [-.11, .072, .185], 6).toNonIndexed(), '#23262d')); hk.ball(.017, -.105, .07, .188, '#23262d'); hk.mesh(h);
    RAY.eyes = [-1, 1].map(s => { const k = kit(); k.ball(.0235, 0, 0, 0, '#1b1411', {sx:.86, sy:1.22, sz:.42}).ball(.0075, .007, .01, .0098, '#ffffff', {ws:8, hs:6, glow:1}); const e = k.mesh(h, null, s * .061, .196, .158); e.rotation.y = s * .3; return e; });
    RAY.brows = [-1, 1].map(s => { const k = kit(); k.cap(.0105, .0085, .05, 0, .025, 0, HAIRC[0], {seg:8}); const b = k.mesh(h, null, s * .064, .249, .156); b.rotation.set(0, s * .36, PI / 2 + s * .1); return b; });
    { const k = kit(); k.tor(.044, .0062, 0, 0, 0, '#7a3a2c', {arc:PI * .72, rz:PI * 1.14, seg:14, ts:6}); RAY.smile = k.mesh(h, null, 0, .146, .149); RAY.smile.rotation.x = .1; }
    { const sh = new THREE.Shape(); sh.moveTo(-.058, .014); sh.quadraticCurveTo(0, -.004, .058, .014); sh.quadraticCurveTo(.05, -.058, 0, -.06); sh.quadraticCurveTo(-.05, -.058, -.058, .014); const te = new THREE.Shape(); te.moveTo(-.05, .0095); te.quadraticCurveTo(0, -.006, .05, .0095); te.lineTo(.043, -.011); te.quadraticCurveTo(0, -.026, -.043, -.011);
      const wrap = q => { const p = q.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) * p.getX(i) * 5.2); q.computeVertexNormals(); return q; }, gm = new THREE.Group(); gm.add(new THREE.Mesh(wrap(new THREE.ShapeGeometry(sh, 10)), new THREE.MeshBasicMaterial({color:'#5a1f1c', side:THREE.DoubleSide}))); const tm = new THREE.Mesh(wrap(new THREE.ShapeGeometry(te, 10)), new THREE.MeshBasicMaterial({color:'#fbf6ee', side:THREE.DoubleSide})); tm.position.z = .0022; gm.add(tm); gm.position.set(0, .122, .1605); gm.rotation.x = .1; h.add(gm); RAY.mouth = gm; }
    RAY.L.copy(POSE.play[0]); RAY.Rt.copy(POSE.play[1]); RAY.yaw = H0; sw.rotation.y = H0;
  }
  /* hand targets in the torso's own space (left, right) */
  const POSE = {play:[V(.1, .275, .425), V(-.22, .275, .4)], talk:[V(.1, .275, .425), V(-.36, .42, .34)], point:[V(.2, .13, .26), V(-.2, .44, .5)], cheer:[V(.27, .95, .08), V(-.27, .95, .08)]};
  const _d = V(), _p = V(), _e = V(), _f = V(), _dn = V(0, -1, 0), _qi = new THREE.Quaternion();
  function reach(A, T, sx){   /* two bones to a target, the elbow hangs down and out */
    _d.subVectors(T, A.s); const L = _d.length() || .001, m = Math.min(L, A.l1 + A.l2 - .003), ca = clamp((A.l1 * A.l1 + m * m - A.l2 * A.l2) / (2 * A.l1 * m), -1, 1); _d.multiplyScalar(1 / L);
    _p.set(sx * .55, -1, -.35); _p.addScaledVector(_d, -_p.dot(_d)).normalize(); _e.copy(_d).multiplyScalar(ca * A.l1).addScaledVector(_p, Math.sqrt(1 - ca * ca) * A.l1); _f.copy(_d).multiplyScalar(m).sub(_e).normalize();
    A.g.quaternion.setFromUnitVectors(_dn, _e.normalize()); A.e.quaternion.setFromUnitVectors(_dn, _f.applyQuaternion(_qi.copy(A.g.quaternion).invert()));
  }

  /* ---------- what he says ---------- */
  const LINES = ['最后一把，打完就睡，真的。', '等一下等一下，这把赢了就下。', '作业？明天十二点才交，急什么。最后一把。', '刚刚那把不算，队友挂机。再来最后一把。', '你先去吃，帮我打包一份。我打完最后一把就来。',
    '我就差一把上分了。这次真的是最后一把。', '你别站我后面，你一来我就白给。……行，再开最后一把。', '上一把是上一把的最后一把，这把才是最后一把。', '在我打完之前，这把既赢了又输了。所以得打完，最后一把。', '你有没有觉得椅子有点飘？算了，先打完最后一把。',
    '实验报告？我脑子里已经写完了。最后一把。', '才三点，还早。最后一把。'];
  const WIN = ['泡好了？谢了兄弟。放着，我打完最后一把再吃。', '可以啊，这都能拆。面别动，最后一把打完我就吃。', '我就说怎么一直滴滴响，还以为是游戏里的。'];
  const RAYD = '老弟，Ray 到你了是吧';   /* his catchphrase, the owner's own wording: do not reword it */
  const FLOAT = ['诶，今天手感好轻。最后一把。', '你怎么在上面？别挡我光，最后一把。'];
  const BLEEP = '你个傻__（哔）'; let bag = [], talks = 0, lastLine = '';
  function nextLine(){
    if (talks > 2 && lastLine !== BLEEP && Math.random() < .07) return lastLine = BLEEP;   /* the bleeped one: seldom */
    if (R.grav === 2 && Math.random() < .35){ const l = pick(FLOAT); if (l !== lastLine) return lastLine = l; }
    if (!bag.length){ bag = LINES.slice(); for (let i = bag.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag[bag.length - 1] === lastLine) bag.unshift(bag.pop()); }
    return lastLine = bag.pop();
  }
  const say = {L:null, t:0, len:0, on:false, txt:''};
  function speak(txt, len){
    const bleepAt = txt === BLEEP ? .62 : 0;
    if (!say.L){ say.L = addLabel('', OX, 0, OZ, false); say.L.el.className = 'lbl ray-say'; say.L.dead = true; }
    const el = say.L.el; el.innerHTML = '';
    if (bleepAt){ const a = document.createElement('span'), b = document.createElement('i'), c = document.createElement('span'); a.textContent = '你个傻'; b.textContent = '__'; c.textContent = '（哔）'; el.append(a, b, c); } else el.textContent = txt;
    Object.assign(say, {on:true, t:0, len:len || Math.min(4.8, 1.9 + txt.length * .085), txt, bleep:bleepAt, voice:0});
  }
  function bleep(d){ const a = ac(); if (!a) return; const t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = 1000; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.13, t + .012); g.gain.setValueAtTime(.13, t + d - .02); g.gain.linearRampToValueAtTime(.0001, t + d); o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + .02); }
  function sayTick(dt){
    if (!say.on) return; const t0 = say.t; say.t += dt; if (say.L) say.L.dead = say.t < .12;
    /* a mumble under the words; the bleep covers the last one */
    if (say.bleep && t0 < say.bleep && say.t >= say.bleep) bleep(.62);
    const until = say.bleep || Math.min(say.len - .8, say.txt.length * .07 + .2); say.voice -= dt; if (say.voice <= 0 && say.t < until && say.t > .12){ say.voice = .085 + Math.random() * .05; const f = 128 + Math.random() * 62; tone('triangle', f, f * .9, .07, .07); }
    if (say.t > say.len){ say.on = false; say.L.dead = true; }
  }

  /* ---------- the noodles ---------- */
  const ND = {g:null, lid:null, led:null, on:false, hold:0, need:5, st:'tick', t:0, beep:0, steam:0, shown:''};
  function ledDraw(){ const s = ND.st === 'done' ? '00.0' : ND.st === 'burst' ? '!!!!' : (ND.need - ND.hold).toFixed(1).padStart(4, '0'); if (s === ND.shown) return; ND.shown = s; const g = ND.lg; g.fillStyle = '#160808'; g.fillRect(0, 0, 128, 56); g.fillStyle = ND.st === 'done' ? '#58f08a' : '#ff4234'; g.font = '900 44px "Consolas","Courier New",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 64, 31); ND.led.needsUpdate = true; }
  function buildNoodles(par, x, y, z){
    const g = ND.g = new THREE.Group(); g.position.set(x, y, z); par.add(g);
    const lab = cvTex(512, 128, (c, w, h) => { c.fillStyle = '#d8372b'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd23a'; c.fillRect(0, 10, w, 7); c.fillRect(0, h - 17, w, 7); for (const o of [0, 256]){ c.fillStyle = '#fff6e2'; c.font = `900 50px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('超级泡面', o + 128, 66); } });
    const cup = new THREE.Mesh(geoTint(new THREE.CylinderGeometry(.3, .23, .5, 28, 1, true), '#ffffff'), rm({map:lab, roughness:.55, side:THREE.DoubleSide})); cup.position.y = .25; cup.rotation.y = -.7; cup.castShadow = true; g.add(cup);
    kit().tor(.3, .018, 0, .5, 0, '#fff6e2', {rx:PI / 2}).cyl(.285, .285, .02, 0, .44, 0, '#c9772e').ball(.05, .1, .455, .06, '#fff2b8', {sy:.4}).ball(.05, -.1, .455, .1, '#f7e08c', {sy:.4}).ball(.055, -.02, .455, -.12, '#e8604a', {sy:.35}).cyl(.225, .225, .02, 0, .01, 0, '#b82d23').mesh(g);
    const lid = ND.lid = new THREE.Group(); lid.position.set(0, .51, -.29); g.add(lid); kit().cyl(.305, .305, .008, 0, 0, .29, '#a9adb3', {seg:28}).cyl(.3, .3, .01, 0, .01, .29, '#e9dcc0', {seg:28}).cyl(.17, .17, .012, 0, .012, .29, '#d8372b', {seg:24}).box(.03, .022, .74, .07, .03, .3, '#c79a5b', {ry:.12}).box(.03, .022, .74, -.02, .03, .3, '#c79a5b', {ry:-.06}).mesh(lid);
    /* the bomb: three sticks of ham sausage, a clock, wires */
    const bk = kit(); for (let i = 0; i < 3; i++) bk.cap(.062, .062, .34, .36 + (i % 2) * .05, .42, .12 - i * .125, '#e0705a', {seg:12}).tor(.064, .008, .36 + (i % 2) * .05, .3, .12 - i * .125, '#2a2d33', {rx:PI / 2, seg:14, ts:5});
    bk.box(.36, .2, .1, .06, .3, .3, '#24272e', {r:.02, ry:.2}); for (const [c, a, b] of [['#e2382f', [.2, .37, .3], [.38, .5, .1]], ['#3a8be0', [.16, .4, .28], [.4, .52, -.02]], ['#ffd23a', [-.06, .4, .3], [-.24, .5, .08]]]){ const cu = new THREE.QuadraticBezierCurve3(V(...a), V((a[0] + b[0]) / 2, .68, (a[2] + b[2]) / 2 + .08), V(...b)); bk.L.push(geoTint(new THREE.TubeGeometry(cu, 10, .011, 6), c)); } bk.mesh(g);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 56; ND.lg = cv.getContext('2d'); ND.led = new THREE.CanvasTexture(cv); const s = new THREE.Mesh(new THREE.PlaneGeometry(.3, .13), new THREE.MeshBasicMaterial({map:ND.led})); s.position.set(.071, .3, .3525); s.rotation.y = .2; g.add(s);
    ledDraw();
  }

  /* ---------- the machine with the gravity knob ---------- */
  const GM = [{n:'地球', c:'#4fd8ff', a:.85, sub:'9.8 米每二次方秒，正常上班'}, {n:'月球', c:'#a77bff', a:0, sub:'跳一下试试'}, {n:'关', c:'#ff5fc4', a:-.85, sub:'重力没了，抓稳'}];
  const MC = {bulbs:[], knob:null, ring:null, ring2:null, ball:null, x:-1.5, z:-4.55}, seamCol = new THREE.Color(GM[0].c), seamTo = new THREE.Color(GM[0].c);
  const crackMat = [new THREE.MeshBasicMaterial({transparent:true, depthWrite:false, blending:THREE.AdditiveBlending}), new THREE.MeshBasicMaterial({transparent:true, depthWrite:false, blending:THREE.AdditiveBlending}), new THREE.MeshBasicMaterial({color:'#4fd8ff'})];
  const bulbs = () => MC.bulbs.forEach((b, i) => b.material.color.set(SV.did >> i & 1 ? '#6dff9c' : '#3d4354'));
  function played(i){ if (SV.did >> i & 1) return; SV.did |= 1 << i; save(); bulbs(); }   /* 0 Ray, 1 noodles, 2 gravity, 3 box, 4 range */
  function buildMachine(){
    const k = kit(); k.box(1.7, .72, 1, 0, .42, 0, '#2d3040', {r:.07}).box(1.86, .1, 1.14, 0, .07, 0, '#1d1f2a', {r:.03}).box(1.5, .1, .5, 0, .86, -.16, '#3b3f53', {r:.03});
    for (const s of [-1, 1]) k.cyl(.06, .08, 1.0, s * .72, 1.3, -.2, '#8d93a3').ball(.1, s * .72, 1.84, -.2, '#c9ced8').cyl(.1, .1, .05, s * .72, 1.0, -.2, '#d8a646');
    for (let i = 0; i < 5; i++) k.box(.045, .3, .02, -.52 + i * .1, .4, .505, '#171923');
    const m = k.mesh(room, null, MC.x, 0, MC.z); for (let i = 0; i < 5; i++){ const b = new THREE.Mesh(new THREE.SphereGeometry(.045, 12, 8), new THREE.MeshBasicMaterial({color:'#3d4354'})); b.position.set(.1 + i * .14, .42, .51); m.add(b); MC.bulbs.push(b); } bulbs();
    const pt = cvTex(384, 256, (g, w, h) => { g.fillStyle = '#e9e3d2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2d3040'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); g.strokeStyle = '#6f7488'; g.lineWidth = 6; g.beginPath(); g.arc(192, 166, 84, PI * 1.12, PI * 1.88); g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 36px ${FONT}`; GM.forEach((q, i) => { g.fillStyle = ['#1284a8', '#6a3fd0', '#c42585'][i]; g.fillText(q.n, [66, 192, 318][i], [98, 44, 98][i]); }); g.font = `800 24px ${FONT}`; g.fillStyle = '#5a5f70'; g.fillText('重力', 62, 222); g.fillStyle = '#c03a32'; g.fillText('别乱拧', 318, 222); });
    const pn = new THREE.Group(); pn.position.set(0, 1.12, .3); pn.rotation.x = -.5; m.add(pn); kit().box(1.3, .88, .08, 0, 0, -.045, '#3b3f53', {r:.03}).mesh(pn); mapMesh(new THREE.PlaneGeometry(1.2, .8), pt, pn, 0, 0, .002);
    const kb = MC.knob = new THREE.Group(); kb.position.set(0, -.12, .05); pn.add(kb); kit().cyl(.17, .19, .12, 0, 0, .02, '#23252f', {rx:PI / 2, seg:24}).box(.055, .3, .07, 0, .02, .1, '#f4f1ea', {r:.02}).box(.03, .09, .01, 0, .115, .14, '#ff5a3d', {glow:1}).mesh(kb);
    MC.ring = new THREE.Mesh(new THREE.TorusGeometry(.6, .045, 10, 48), crackMat[2]); MC.ring2 = new THREE.Mesh(new THREE.TorusGeometry(.42, .024, 8, 40), crackMat[2]); MC.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(.15, 2), crackMat[2]); for (const q of [MC.ring, MC.ring2, MC.ball]){ q.position.set(0, 2.0, -.2); m.add(q); }
    /* cables running off into the sand */
    const ck = kit(); for (const [c, pts] of [['#23252f', [[-.8, .08, .2], [-1.6, .04, .9], [-2.5, .04, .4], [-3.3, .03, 1.0]]], ['#c03a32', [[.8, .08, .1], [1.3, .04, .8], [2.1, .04, .7], [3.0, .04, .3]]], ['#d8a646', [[-.5, .08, .5], [-.9, .04, 1.5], [-.3, .04, 2.2], [-.7, .03, 3.1]]]]) ck.L.push(geoTint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), 26, .035, 6), c)); ck.mesh(room, null, MC.x, 0, MC.z);
  }

  /* ---------- Schrödinger's box: what is in it is settled the moment you open it ---------- */
  const BXP = {x:-4.4, z:-2.4}, BX = {g:null, f:null, in:null, flaps:[], cat:null, awake:null, asleep:null, paper:[], st:'shut', t:0, w:null, last:-1, n:0, mew:3};
  const BOX = [{n:'活的', sub:'它戴着耳机，也说是最后一把', c:'#ff9d3c', cat:1}, {n:'装死的', sub:'听见开罐头的声音就活了', c:'#a77bff', cat:2}, {n:'又活又死', sub:'说明你观察得还不够认真', c:'#4fd8ff', cat:3}, {n:'空的', sub:'纸条上写着：猫去上早八了', c:'#8fa3b5', paper:1}, {n:'Ray 的实验报告', sub:'打开之前，它既写了又没写', c:'#ffd24a', paper:2}];
  function buildBox(){
    kit().cyl(.62, .74, .5, 0, .25, 0, '#c39757', {seg:8}).cyl(.72, .72, .1, 0, .52, 0, '#dcb57e', {seg:8}).mesh(room, null, BXP.x, 0, BXP.z);
    const g = BX.g = new THREE.Group(); g.position.set(BXP.x, .57, BXP.z); g.rotation.y = .3; room.add(g); const C1 = '#c08a4f', C2 = '#a87540', W = 1.0, H = .66, D = .8, k = kit();
    k.box(W, .03, D, 0, .015, 0, C2); for (const s of [-1, 1]) k.box(W, H, .03, 0, H / 2, s * D / 2, C1).box(.03, H, D, s * W / 2, H / 2, 0, C1).box(.15, H + .004, .034, 0, H / 2, s * D / 2, '#e0c088'); k.mesh(g);
    const lab = cvTex(256, 160, (c, w, h) => { c.fillStyle = '#c08a4f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#5d3d20'; c.lineWidth = 7; c.beginPath(); c.arc(128, 86, 44, 0, 7); c.moveTo(91, 62); c.lineTo(94, 22); c.lineTo(120, 43); c.moveTo(136, 43); c.lineTo(162, 22); c.lineTo(165, 62); c.stroke(); c.font = `900 58px ${HAND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#c03a32'; c.fillText('?', 128, 90); });
    mapMesh(new THREE.PlaneGeometry(.72, .45), lab, g, 0, .33, D / 2 + .019);
    for (const s of [-1, 1]){ const f = new THREE.Group(); f.position.set(0, H, s * D / 2); g.add(f); kit().box(W, .025, D / 2 - .005, 0, .012, -s * D / 4, '#cf9b61').box(.15, .028, D / 2 - .003, 0, .013, -s * D / 4, '#e0c088').mesh(f); f.userData.s = s; BX.flaps.push(f); }
    const inn = BX.in = new THREE.Group(); g.add(inn); const cat = BX.cat = new THREE.Group(); inn.add(cat); const ck = kit(), O = '#ef9a3f', O2 = '#d27a26', WH_ = '#fff3e0';
    ck.ball(.25, 0, .24, -.04, O, {sy:.98, sz:.95}).ball(.17, 0, .22, .09, WH_, {sz:.75}).ball(.215, 0, .56, .04, O, {ws:20, hs:14, sx:1.08, sy:.94}).ball(.085, 0, .5, .205, WH_, {sx:1.25, sy:.75, sz:.7}).ball(.022, 0, .535, .272, '#d8616a', {sy:.75});
    for (const s of [-1, 1]){ ck.L.push(geoTint(geoAt(new THREE.ConeGeometry(.08, .16, 12), s * .135, .755, .03, 0, 0, -s * .28), O2)); ck.ball(.06, s * .15, .3, .24, WH_, {sz:1.2}); for (const y of [0, 1]) ck.box(.15, .007, .007, s * .19, .5 - y * .035, .2, '#8a5a34', {rz:s * (.12 - y * .22)}); }
    for (const x of [-1, 0, 1]) ck.box(.028, .014, .12, x * .062, .757 - Math.abs(x) * .012, .06, O2, {rz:-x * .28}); ck.cap(.045, .035, .5, .2, .62, -.2, O2, {rx:.15, rz:-.25}).ball(.05, .325, .12, -.12, O2); ck.mesh(cat);
    kit().tor(.245, .018, 0, .56, .02, '#23262d', {arc:PI, seg:24}).cyl(.075, .075, .05, .245, .55, .02, '#23262d', {rz:PI / 2}).cyl(.075, .075, .05, -.245, .55, .02, '#23262d', {rz:PI / 2}).tor(.045, .007, .272, .55, .02, '#55e6ff', {ry:PI / 2, glow:1}).tor(.045, .007, -.272, .55, .02, '#55e6ff', {ry:PI / 2, glow:1}).mesh(cat);
    { const a = kit(), b = kit(); for (const s of [-1, 1]){ a.ball(.036, s * .088, .59, .222, '#1b1411', {sy:1.2, sz:.45}).ball(.011, s * .088 + .012, .605, .24, '#ffffff', {glow:1}); for (const q of [-1, 1]) b.box(.075, .016, .012, s * .088, .59, .235, '#1b1411', {rz:q * PI / 4}); } BX.awake = a.mesh(cat); BX.asleep = b.mesh(cat); }
    const sheet = (draw) => { const t = cvTex(256, 340, draw), p = new THREE.Group(); mapMesh(new THREE.PlaneGeometry(.5, .66), t, p, 0, .42, 0, 0, {side:THREE.DoubleSide}); inn.add(p); p.visible = false; BX.paper.push(p); };
    sheet((c, w, h) => { c.fillStyle = '#fff3a8'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a2a1e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 50px ${HAND}`; c.fillText('猫去上', 128, 96); c.fillText('早八了', 128, 164); c.strokeStyle = '#3a2a1e'; c.lineWidth = 6; for (const [x, y, r] of [[128, 266, 22], [98, 232, 9], [118, 222, 9], [140, 222, 9], [160, 232, 9]]){ c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } });
    sheet((c, w, h) => { c.fillStyle = '#fbfbf7'; c.fillRect(0, 0, w, h); c.fillStyle = '#27407c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 38px ${HAND}`; c.fillText('实验报告', 128, 44); c.font = `700 24px ${HAND}`; c.fillText('姓名：Ray', 128, 92); c.strokeStyle = '#c9d2da'; c.lineWidth = 3; for (let y = 126; y < 300; y += 30){ c.beginPath(); c.moveTo(24, y); c.lineTo(232, y); c.stroke(); } c.save(); c.translate(150, 232); c.rotate(-.25); c.strokeStyle = c.fillStyle = '#c03a32'; c.lineWidth = 6; c.strokeRect(-78, -30, 156, 60); c.font = `900 36px ${HAND}`; c.fillText('明天写', 0, 2); c.restore(); });
    BX.f = flo(g, 0, .8, 0, 0, .3); inn.visible = false;
  }
  function openBox(){ BX.st = 'open'; BX.t = 0; BX.w = null; BX.shut = false; R.go = {x:BXP.x + 1.75, z:BXP.z + .35, h:Math.atan2(-1.75, -.35), t:0}; R.shot = 'box'; tone('sine', 150, 260, .5, .12); noise(.4, .08, 700); }
  function settle(){   /* the first one is always the cat */
    let i = 0; if (SV.did >> 3 & 1 || BX.n) do i = Math.floor(Math.random() * BOX.length); while (i === BX.last); BX.last = i; BX.n++; const w = BX.w = BOX[i];
    BX.in.visible = true; BX.cat.visible = !!w.cat; BX.paper.forEach((p, k) => { p.visible = w.paper === k + 1; }); noise(.18, .25, 900); sfx.sparkle(); gx.callout(w.n, w.sub, w.c, 2800); played(3);
    if (w.cat){ const a = w.cat === 2 ? [520, 330] : [560, 880]; tone('triangle', a[0], a[1], .16, .14, .25); tone('triangle', a[1], a[0] * .8, .3, .13, .41); }
    for (let k = 0; k < 10; k++) spawnPart('dust', OX + BXP.x + (Math.random() - .5) * .7, 1.35 + BX.f.h, OZ + BXP.z + (Math.random() - .5) * .5, .3, {vx:(Math.random() - .5) * 2, vy:1.5 + Math.random() * 2, vz:(Math.random() - .5) * 2, g:4, life:.7, op:.8, color:w.c});
  }
  function boxTick(dt){
    BX.t += dt; const T = R.t, op = BX.st === 'open', t = BX.t, near = Math.hypot(nw.x - OX - BXP.x, nw.z - OZ - BXP.z);
    if (op && !BX.w && t > .75) settle(); if (op && t > 4.6 && !BX.shut){ BX.shut = true; if (R.shot === 'box') R.shot = null; } if (op && t > 5.6){ BX.st = 'shut'; BX.t = 0; BX.w = null; BX.in.visible = false; noise(.1, .16, 420); }
    /* shut: it shivers now and then, as if something was still making up its mind */
    BX.mew -= dt; if (BX.mew < 0) BX.mew = 3.5 + Math.random() * 3; const sh = op ? t < .75 ? .045 : 0 : BX.mew < .5 ? .028 : 0; if (!op && BX.mew < .5 && !BX.rat && near < 6){ BX.rat = true; noise(.25, .035, 600); } else if (BX.mew > .5) BX.rat = false;
    if (sh){ BX.g.rotation.z += S(T * 46) * sh; BX.g.position.x += S(T * 53) * sh * .3; }
    const o = op && t > .7 && !BX.shut ? 1 : 0; for (const f of BX.flaps) f.rotation.x += (f.userData.s * o * (f.userData.s > 0 ? 3.75 : 2.15) - f.rotation.x) * (1 - Math.exp(-dt * (o ? 13 : 7)));
    if (!BX.w) return; const w = BX.w, u = smooth((t - .75) / .45) * (BX.shut ? 1 - smooth((t - 4.6) / .5) : 1); BX.in.position.y = -.12 + u * (w.paper ? .62 : .56); BX.in.scale.setScalar(.6 + .4 * u);
    if (w.paper) BX.in.rotation.set(S(T * 1.6) * .06, S(T * 1.1) * .16 - .3, 0);
    else { const dead = w.cat === 2 || w.cat === 3 && S(T * (REDUCED ? 3 : 15)) > 0; BX.asleep.visible = dead; BX.awake.visible = !dead; BX.in.rotation.set(0, dead ? 0 : S(T * 1.9) * .22 - .3, 0); BX.cat.rotation.set(dead ? -.25 : 0, 0, dead ? 1.4 : S(T * 3.4) * .05); BX.cat.position.set(dead ? .4 : 0, dead ? .12 : Math.abs(S(T * 3.4)) * .02, 0); }
  }

  /* ---------- the range: cardboard food pops up behind the counter, the game's own water gun does the rest ---------- */
  const RGP = {x:-4.2, z:1.4}, RG = {on:false, t:0, T:20, n:0, next:0, back:0, lit:0, keep:null, spots:[], pal:null, best:false}, SPOTS = [[-9.0, -.6, 0], [-9.0, 1.4, 1], [-9.0, 3.4, 2], [-7.1, .4, 1], [-7.1, 2.4, 0]];
  function buildRange(){
    const k = kit(); k.box(.62, .1, 5.0, -5.1, .92, 1.4, '#c99a66', {r:.03}); for (const z of [-.85, .65, 2.15, 3.65]) k.box(.46, .88, .16, -5.1, .44, z, '#8d6a45'); for (let i = 0; i < 3; i++) k.box(.05, .2, 4.8, -4.88, .2 + i * .27, 1.4, i % 2 ? '#b98450' : '#a8743f');
    k.box(.42, .26, .3, -5.1, 1.1, 3.5, '#4f8fc4', {r:.03}).cyl(.09, .09, .3, -5.12, 1.12, -.7, '#4f8fc4').cyl(.03, .05, .08, -5.12, 1.31, -.7, '#ff7a2f');
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4 - r; i++) k.cap(.17, .17, .42, -5.75 - (i + r * .5) * .62, .17 + r * .29, -1.05, ['#b59a6a', '#a98d5e', '#bfa678'][(i + r) % 3], {rz:PI / 2}); for (const [x, z] of SPOTS) k.box(.34, .03, 1.2, x, .015, z, '#6b4a28', {r:.01}); k.mesh(room);
    const face = (q, x) => { for (const s of [-1, 1]) q.ball(.06, x, 1.4, s * .17, '#1f1a16', {sx:.4}); q.tor(.13, .02, x, 1.3, 0, '#1f1a16', {ry:PI / 2, arc:PI, rx:PI}); };
    for (const [x, z, kind] of SPOTS){ const g = new THREE.Group(); g.position.set(x, 0, z); room.add(g); const q = kit(); q.box(.07, .95, .12, 0, .47, 0, '#8d6a45');
      if (kind === 2) q.box(.07, 1.0, .84, 0, 1.38, 0, '#e4574a', {r:.02}).box(.08, .2, .86, .002, 1.62, 0, '#fff6e2').box(.08, .07, .96, 0, 1.88, 0, '#fff6e2'); else { q.cyl(.52, .52, .07, 0, 1.4, 0, kind ? '#ffd23a' : '#fff3dd', {rz:PI / 2, seg:30}); if (kind) q.box(.08, .13, .34, .012, 1.24, 0, '#ff8a3d', {r:.03}); else for (const a of [-.5, 0, .5]) q.box(.08, .2, .02, .004, 1.74, a * .3, '#dccbb0', {rx:a}); }
      if (kind !== 1) face(q, .045); else for (const s of [-1, 1]) q.ball(.06, .045, 1.44, s * .19, '#1f1a16', {sx:.4}); q.L.push(geoTint(geoAt(new THREE.CylinderGeometry(.55, .55, .09, 28, 1, false, 0, PI), .004, kind === 2 ? 1.84 : 1.52, 0, 0, 0, PI / 2), '#5f7a45')); const food = q.mesh(g); RG.spots.push({g, food, x, z, up:0, want:0, life:0, pal:false, spin:0, rest:0}); }
    /* the friendly: do not shoot the one with the headphones */
    { const q = kit(), rr = mkRng(3); q.box(.07, .95, .12, 0, .47, 0, '#8d6a45').box(.07, .42, .74, 0, .98, 0, TEE, {r:.03}).cyl(.4, .4, .07, 0, 1.44, 0, SKIN, {rz:PI / 2, seg:28}); for (let i = 0; i < 17; i++){ const a = (i / 16 - .5) * 3.5; q.cyl(.12, .12, .1, -.002 + (i % 2) * .012, 1.5 + C(a) * .39, S(a) * .43, HAIRC[(rr() * 4) | 0], {rz:PI / 2, seg:12}); } face(q, .04); for (const s of [-1, 1]) q.box(.12, .24, .13, .01, 1.42, s * .45, '#23262d', {r:.03}).box(.02, .13, .05, .075, 1.42, s * .45, '#55e6ff', {glow:1}); RG.pal = q.mesh(RG.spots[0].g); RG.pal.visible = false; }
    rangeIdle();
  }
  const rangeIdle = () => { RG.spots.forEach((s, i) => { s.want = i < 3 ? 1 : 0; s.life = 1e9; s.rest = 0; if (s.pal) unpal(s); }); }, unpal = s => { s.pal = false; s.food.visible = true; RG.pal.visible = false; };
  const PAL = ['诶，打我干嘛！友军！', '你瞄哪呢，那是我！'], SC = [['就这？你还是回去拆泡面吧。', '枪法跟我队友一模一样。'], ['还行，比我队友强。', '可以，下把你来补位。'], ['我靠，这枪法。来，陪我打最后一把。', '你开了吧？……再来最后一把。']];
  const gunEl = document.createElement('div'); gunEl.id = 'rayGun'; gunEl.className = 'panel'; gunEl.hidden = true; gunEl.innerHTML = '<b class="t">20</b><span></span><small></small>'; document.body.append(gunEl);
  function gunShow(){ const a = gunEl.children, t = String(clamp(Math.ceil(RG.T + 1 - RG.t), 0, RG.T)), n = `打中 ${RG.n} 个`; if (RG.sT !== t) a[0].textContent = RG.sT = t; if (RG.sN !== n) a[1].textContent = RG.sN = n; }
  function rangeStart(){
    Object.assign(RG, {on:true, t:0, n:0, next:0, sT:'', sN:'', keep:{y:camYaw, d:camDist, p:camPitch}}); for (const s of RG.spots){ s.want = 0; s.life = 0; } WG.drawn = true; R.shot = 'range'; nw.h = -PI / 2; RG.told = WG.told; WG.told = true;
    gunEl.children[2].textContent = TOUCH ? '左边转方向，点「开枪」' : '鼠标瞄准，点左键或按 E 开枪'; gunEl.hidden = false; gunShow(); gx.callout('打靶', '20 秒，别打戴耳机的友军', '#7cc7ff', 1600); tone('square', 520, 520, .12, .08); tone('square', 780, 780, .2, .08, .5);
  }
  function rangeStop(){ if (!RG.on) return; RG.on = false; WG.told = RG.told; if (R.shot === 'range') R.shot = null; gunEl.hidden = true; RG.back = .9; wgHolster(); rangeIdle(); }
  function rangeEnd(){
    const n = RG.n, rec = n > SV.best; rangeStop(); if (rec){ SV.best = n; save(); } gx.callout(`打中 ${n} 个`, rec ? '新纪录' : `最好成绩 ${SV.best} 个`, '#ffd24a', 2400); tone('triangle', 660, 660, .14, .12); tone('triangle', 880, 880, .3, .12, .14); played(4);
    R.late = {t:.7, fn:() => speak(pick(SC[n < 8 ? 0 : n < 18 ? 1 : 2]))};
  }
  function rangeHit(s){
    s.want = 0; s.spin = 1; splashAt(OX + s.x + .2, 1.2, OZ + s.z); if (!RG.on){ s.life = 0; s.rest = 2.2; tone('triangle', 620, 620, .1, .1); return; }
    if (s.pal){ RG.n = Math.max(0, RG.n - 1); tone('sawtooth', 200, 120, .3, .1); speak(pick(PAL), 2.2); } else { RG.n++; const f = 620 * Math.pow(1.03, Math.min(18, RG.n)); tone('triangle', f, f, .09, .13); tone('triangle', f * 1.5, f * 1.5, .16, .1, .07); } gunShow();
  }
  function rangeTick(dt){
    if (RG.on){ RG.t += dt; WG.drawn = true; WG.drawnT = 3; WG.ammo = WG.max; gunShow(); const t = RG.t - 1, up = RG.spots.filter(s => s.want);
      if (t > RG.T){ rangeEnd(); return; }
      if (t > 0 && (RG.next -= dt) <= 0 && up.length < (t < 7 ? 2 : 3)){ RG.next = t < 7 ? .55 : .35; const free = RG.spots.filter(s => !s.want && s.up < .05 && s !== RG.lastS), s = pick(free.length ? free : RG.spots.filter(q => !q.want && q.up < .05)); if (s){ RG.lastS = s; if (s.pal) unpal(s); if (t > 3 && !RG.spots.some(q => q.pal) && Math.random() < .24){ s.pal = true; s.food.visible = false; s.g.add(RG.pal); RG.pal.visible = true; } s.want = 1; s.life = (2.7 - 1.2 * t / RG.T) * (TOUCH ? 1.3 : 1); spawnPart('dust', OX + s.x + .2, .2, OZ + s.z, .8, {vy:.7, life:.6, op:.5, color:'#e9dcc3'}); noise(.06, .07, 500); } } }
    for (const s of RG.spots){ if (s.want && RG.on && (s.life -= dt) <= 0) s.want = 0; if (!RG.on && s.rest > 0 && (s.rest -= dt) <= 0) s.want = 1; s.up += (s.want - s.up) * (1 - Math.exp(-dt * (s.want ? 13 : 9))); if (s.up < .02 && !s.want){ s.up = 0; if (s.pal) unpal(s); } s.spin = s.want ? Math.max(0, s.spin - dt * 4) : s.spin; s.g.position.y = (s.up - 1) * 2.4; s.g.visible = s.up > .01; s.g.rotation.y = s.spin * (1 - s.up) * 9 + S(R.t * 2 + s.z) * .05; }
    /* the camera turns to the targets for the round, then back */
    const q = RG.keep; if (!q) return; const e = 1 - Math.exp(-dt * 6);
    if (RG.on && RG.t < 1.2){ camYaw += turn(PI / 2 - camYaw) * e; camDist += ((innerWidth < innerHeight ? 11 : 8.5) - camDist) * e; camPitch += (.36 - camPitch) * e; } else if (RG.back > 0){ RG.back -= dt; camYaw += turn(q.y - camYaw) * e; camDist += (q.d - camDist) * e; camPitch += (q.p - camPitch) * e; if (RG.back <= 0) RG.keep = null; }
  }
  if (typeof wgAddTarget === 'function'){
    wgAddTarget(() => !R.in || CS.on || END.on || !(RG.on || (WG.told || WG.drawn) && !R.shot && nw.x - OX < -1.4 && nw.z - OZ > -1.2) ? null : RG.spots.filter(s => s.want && s.up > .55).map(s => ({x:OX + s.x, z:OZ + s.z, r:.5, hit:() => rangeHit(s)})));
    wgAddBlock((x, z) => R.in && (Math.abs(x - OX) > W2 || Math.abs(z - OZ) > D2));
  }

  /* ---------- the ending: he turns round, says his line, throws you a box ---------- */
  const END = {on:false, t:0, w:0, step:0}, GF = {g:null, t:0, x:2.75, z:.45}, CS = {on:false, t:0, x:0, won:false, last:-1, tw:0};
  function buildGift(){
    const g = GF.g = new THREE.Group(); room.add(g); g.visible = false; const k = kit(); k.box(.86, .62, .7, 0, .31, 0, '#3b4254', {r:.05}).box(.9, .16, .74, 0, .62, 0, '#4d566d', {r:.05}).box(.14, .72, .76, 0, .36, 0, '#ffb13d', {r:.02}).box(.9, .035, .76, 0, .52, 0, '#55e6ff', {glow:1});
    for (const s of [-1, 1]) k.tor(.11, .035, s * .11, .77, 0, '#ffb13d', {rx:.3, ry:s * .5}); k.mesh(g); const t = cvTex(192, 96, (c, w, h) => { c.fillStyle = '#f3e6cb'; c.fillRect(0, 0, w, h); c.font = `800 62px ${HAND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2f3a4a'; c.fillText('Ray', w / 2, h / 2 + 3); }); const m = mapMesh(new THREE.PlaneGeometry(.4, .2), t, g, 0, .28, .386); m.rotation.z = -.08; g.rotation.y = .25;
  }
  function endTick(dt){
    if (!END.on){ const idle = RAY.st === 'play' && !say.on && !ND.on && !RG.on && !R.go && !R.shot && !R.late && BX.st === 'shut' && !CS.on && nw.state !== 'fly' && nw.state !== 'flop'; END.w = SV.did === 31 && !SV.gift && idle ? END.w + dt : 0; if (END.w < .9) return;
      Object.assign(END, {on:true, t:0, w:0, step:0}); R.go = {x:1.7, z:-.7, h:Math.atan2(RAYAT.x - 1.7, RAYAT.z + .7), t:0}; R.shot = 'point'; RAY.st = 'point'; RAY.t = 0; speak(RAYD, 3.4); return; }
    END.t += dt; if (!END.step && END.t > 3.0){ END.step = 1; SV.gift = 1; save(); GF.t = 0; GF.g.visible = true; R.shot = 'gift'; tone('sine', 300, 620, .3, .1); } else if (END.step && END.t > 5.6){ END.on = false; if (R.shot === 'gift') R.shot = null; }
  }
  function giftTick(dt){
    if (!GF.g.visible) return; const t0 = GF.t; GF.t += dt; const u = clamp(GF.t / .85, 0, 1), fl = R.grav === 2 ? .9 : 0; GF.y = (GF.y || 0) + (fl - (GF.y || 0)) * (1 - Math.exp(-dt * 2));
    GF.g.position.set(4.3 + (GF.x - 4.3) * u, (1 - u) * 1.8 + S(u * PI) * 1.7 + GF.y + (u < 1 ? 0 : Math.abs(S(GF.t * 9)) * .3 * Math.exp(-(GF.t - .85) * 4) + S(R.t * 1.3) * .04 * GF.y), -2.2 + (GF.z + 2.2) * u); GF.g.rotation.set((1 - u) * 5, .25, 0); GF.g.scale.setScalar(u < 1 ? .6 + .4 * u : 1 + Math.max(0, S(R.t * 4)) * .025);
    if (t0 < .85 && GF.t >= .85){ noise(.2, .3, 380); tone('sine', 130, 55, .2, .25); camShake = Math.max(camShake, .15); for (let i = 0; i < 6; i++) spawnPart('dust', OX + GF.x + (Math.random() - .5), .15, OZ + GF.z + (Math.random() - .5), .8, {vy:.7, life:.7, op:.5, color:'#e9dcc3'}); }
  }
  /* opening it: a strip of junk rolls past and always stops on the same thing */
  const JUNK = [['🧦', '只剩一只的袜子', '#8fa3b5'], ['🥡', '上周的外卖', '#8fa3b5'], ['🖱️', '双击失灵的鼠标', '#4b8fe0'], ['📄', '没写的实验报告', '#4b8fe0'], ['🍜', '泡面调料包', '#8fa3b5'], ['🔋', '没电的充电宝', '#a77bff'], ['🥤', '半瓶没气的可乐', '#ff5fc4']], WIN_AT = 24;
  const HAIR_SVG = '<svg viewBox="0 0 48 40" aria-hidden="true"><path fill="#e3b48d" d="M14 20h20v8a10 10 0 0 1-20 0z"/><g fill="#2c201a"><circle cx="12" cy="20" r="7"/><circle cx="36" cy="20" r="7"/><circle cx="14" cy="12" r="7"/><circle cx="34" cy="12" r="7"/><circle cx="24" cy="9" r="8"/><circle cx="19" cy="16" r="5"/><circle cx="29" cy="16" r="5"/><circle cx="24" cy="17" r="4.4"/></g><g fill="none" stroke="#6b5140" stroke-width="1.5" stroke-linecap="round"><path d="M10 12a3 3 0 1 1 3 3M21 7a3 3 0 1 1 3 3M32 11a3 3 0 1 1 3 3M9 21a2.5 2.5 0 1 1 3 2M34 21a2.5 2.5 0 1 1 3 2"/></g></svg>';
  const caseEl = document.createElement('div'); caseEl.id = 'rayCase'; caseEl.hidden = true; caseEl.setAttribute('role', 'dialog'); caseEl.setAttribute('aria-label', 'Ray 的箱子');
  caseEl.innerHTML = '<div class="panel"><h2>Ray 的箱子</h2><div class="win"><div class="strip"></div><i></i></div><div class="got"><b></b><span></span></div><div class="row"><button type="button" class="btn" data-k="keep">先收着</button><button type="button" class="btn buy" data-k="wear">戴上</button></div></div>'; document.body.append(caseEl);
  const strip = caseEl.querySelector('.strip'), winEl = caseEl.querySelector('.win'), gotEl = caseEl.querySelector('.got');
  function caseOpen(){
    SV.gift = 2; save(); if (WD.byId[CURLS]){ wardSave.own.add(CURLS); wardWrite(); }   /* yours from here on, even if the page closes while it rolls */
    let h = '', j = -1; for (let i = 0; i < WIN_AT + 4; i++){ if (i === WIN_AT){ h += `<div class="it top" style="--c:#ffb13d"><em>${HAIR_SVG}</em><span>Ray 同款卷毛</span></div>`; continue; } j = (j + 1 + Math.floor(Math.random() * (JUNK.length - 1))) % JUNK.length; const q = JUNK[j]; h += `<div class="it" style="--c:${q[2]}"><em>${q[0]}</em><span>${q[1]}</span></div>`; }
    strip.innerHTML = h; gotEl.children[0].textContent = 'Ray 同款卷毛'; gotEl.children[1].textContent = '蓬松、遮光、熬夜不塌，Ray 亲手扔过来的'; Object.assign(CS, {on:true, t:0, won:false, last:-1, len:REDUCED ? 1.2 : 5.2, off:(Math.random() - .5) * .5}); caseEl.classList.remove('won'); caseEl.hidden = false; caseTick(0); noise(.25, .2, 600);
  }
  function caseTick(dt){
    if (!CS.on || CS.won) return; CS.t += dt; const w = strip.firstChild.getBoundingClientRect().width || 110, u = clamp(CS.t / CS.len, 0, 1), e = 1 - Math.pow(1 - u, 3.4), pos = (WIN_AT + .5 + CS.off) * w * e + w * 1.5 * (1 - e); strip.style.transform = `translateX(${(winEl.clientWidth / 2 - pos).toFixed(1)}px)`;
    const i = Math.floor(pos / w); if (i !== CS.last){ CS.last = i; tone('square', 1100, 900, .025, .05); }
    if (u >= 1){ CS.won = true; caseEl.classList.add('won'); sfx.sparkle(); for (let n = 0; n < 4; n++) tone('triangle', [523, 659, 784, 1047][n], [523, 659, 784, 1047][n], .3, .13, n * .09); const b = caseEl.querySelector('[data-k=wear]'); if (!TOUCH) b.focus({preventScroll:true}); }
  }
  const medal = () => { if (typeof achAdd !== 'function' || prog.ach.lastgame) return; achAdd([LAST]); unlock('lastgame'); };
  function caseClose(wear){
    if (!CS.on) return; CS.on = false; caseEl.hidden = true; GF.g.visible = false; medal(); if (document.activeElement && caseEl.contains(document.activeElement)) document.activeElement.blur();
    if (wear == null) return; if (!wear){ toast('收进衣橱了', '衣橱 · 头饰 · Ray 同款卷毛', 2400); return; }
    if (WD.byId[CURLS]){ wardSave.look.head = CURLS; wardWrite(); nwDress(NW, wardSave.look); }
    nw.h = .35; nw.state = 'idle'; const x = nw.x - OX, z = nw.z - OZ; SHOT.hair.p = [x + 1.35, 2.75, z + 3.7]; SHOT.hair.t = [x, 2.0, z]; R.shot = 'hair'; sfx.sparkle(); R.late = {t:3.6, fn:() => { if (R.shot === 'hair') R.shot = null; }};
  }
  caseEl.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b && CS.won) caseClose(b.dataset.k === 'wear'); });
  window.addEventListener('keydown', e => { if (!CS.on || gx.paused || e.code === 'Tab') return; e.preventDefault(); e.stopImmediatePropagation(); if (!CS.won || e.repeat) return; if (e.code === 'Escape') caseClose(false); else if (e.code === 'KeyF' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') caseClose(!(document.activeElement && document.activeElement.dataset.k === 'keep')); }, true);

  /* ---------- things that can float: home place, how high they hover now and with the gravity off ---------- */
  const FLO = [];
  function flo(g, rest, hi, dx, dz, tilt, o){ const f = Object.assign({g, x:g.position.x, y:g.position.y, z:g.position.z, rx:g.rotation.x, ry:g.rotation.y, rz:g.rotation.z, rest, hi, dx:dx || 0, dz:dz || 0, tilt:tilt == null ? .3 : tilt, h:rest, v:0, k:0, px:0, pz:0, ph:FLO.length * 1.73, sp:.5 + (FLO.length * .37) % .5}, o || {}); FLO.push(f); return f; }
  function floTick(f, dt){
    const off = R.grav === 2, moon = R.grav === 1, tk = off ? 1 : moon ? .16 : 0, bob = S(R.t * f.sp + f.ph) * (off ? .16 : f.rest ? .05 : moon ? .02 : 0) * Math.min(1, f.hi);
    f.k += (tk - f.k) * (1 - Math.exp(-dt / (tk > f.k ? 1.5 : moon ? .6 : .22)));
    if (off){ f.v = 0; f.h += (f.rest + f.hi + bob - f.h) * (1 - Math.exp(-dt / 1.2)); }
    else { const to = f.rest + (moon ? Math.min(.22, f.hi * .2) + bob : bob);
      if (f.h > to + .06){ f.v -= (moon ? 3.2 : 15) * dt; f.h += f.v * dt; if (f.h <= to){ f.h = to; if (f.v < -2.5 && !f.rest){ if (R.thud <= 0){ R.thud = .07; noise(.16, Math.min(.2, -f.v * .022), 420); } dustAt(f); } f.v = f.v < -2 && !moon ? -f.v * .24 : 0; } }
      else { f.v = f.v > .2 ? f.v - 15 * dt : 0; if (f.v > 0) f.h += f.v * dt; else f.h += (to - f.h) * (1 - Math.exp(-dt / .3)); } }
    /* small things slide out of 奶娃's way and creep back once he has passed */
    if (f.light){ const x = f.x + OX - nw.x || .01, z = f.z + OZ - nw.z, d = Math.hypot(x, z), q = nw.y < f.h + .9 && nw.y + 2.2 > f.h ? Math.max(0, 1.15 - d) : 0, e = 1 - Math.exp(-dt * (q ? 14 : 1.6)); f.px += (clamp(f.x + x / d * q, -9.3, 9.3) - f.x - f.px) * e; f.pz += (clamp(f.z + z / d * q, -5.4, 5.4) - f.z - f.pz) * e; }
    const k = f.k, a = R.t * f.sp * .8 + f.ph; f.g.position.set(f.x + f.px + (f.dx + S(a * .7) * .12) * k, f.y + f.h, f.z + f.pz + (f.dz + C(a * .6) * .12) * k); f.g.rotation.set(f.rx + S(a) * f.tilt * k, f.ry + S(a * .5 + 1) * f.tilt * 1.4 * k, f.rz + C(a * .9) * f.tilt * k + (f.rest ? S(a * .8) * .035 : 0));
  }
  const dustAt = f => { if (f.hi > .4) for (let i = 0; i < 2; i++) spawnPart('dust', OX + f.x + (Math.random() - .5), .2, OZ + f.z + (Math.random() - .5), .7, {vy:.8, life:.7, op:.45, color:'#e9dcc3'}); };

  /* ---------- the room ---------- */
  const walls = {}, cols = []; let built = false, exitLbl = null, desk = null;
  function build(){
    built = true; gameInit();
    for (const [k, x, z] of [['N', 0, -D2], ['S', 0, D2], ['W', -W2, 0], ['E', W2, 0]]){ const g = walls[k] = new THREE.Group(); g.position.set(x, 0, z); room.add(g); }
    /* floor and walls */
    { const f = mapMesh(new THREE.PlaneGeometry(W2 * 2, D2 * 2).rotateX(-PI / 2), floorTex(), room, 0, 0, 0); f.material.roughness = .8; kit().box(W2 * 2 + .5, .6, D2 * 2 + .5, 0, -.31, 0, '#5a4636', {}).mesh(room); }
    mapMesh(new THREE.PlaneGeometry(W2 * 2, WH), northTex(), walls.N, 0, WH / 2, 0);
    const sand = cvTex(1080, 396, (g, w, h) => sandWall(g, 0, w, h, mkRng(8))), plain = cvTex(256, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#d3c7b5'); gr.addColorStop(1, '#e6dbca'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#8b6a4d'; g.fillRect(0, h - 5, w, 5); });
    mapMesh(new THREE.PlaneGeometry(D2 * 2, WH), sand, walls.W, 0, WH / 2, 0, PI / 2); mapMesh(new THREE.PlaneGeometry(D2 * 2, WH), plain, walls.E, 0, WH / 2, 0, -PI / 2);
    mapMesh(new THREE.PlaneGeometry(11.6, WH), plain, walls.S, 4.2, WH / 2, 0, PI); mapMesh(new THREE.PlaneGeometry(8.4, WH), sand, walls.S, -5.8, WH / 2, 0, PI);
    const cap = kit(); for (const s of [0]) cap.box(12.1, .16, .3, 3.95, WH + .02, -.13, '#6f5a49').box(8.2, .2, .4, -6, WH + .04, -.13, '#b98d53'); for (let i = 0; i < 6; i++) cap.box(.62, .42, .44, -9.6 + i * 1.36, WH + .3, -.13, SAND[i % 6]); 
    /* loose stones standing out of the wall, a string course */
    { const rr = mkRng(5); for (let i = 0; i < 17; i++) cap.box(.5 + rr() * .5, .46, .1 + rr() * .12, -9.4 + rr() * 6.6, .28 + ((rr() * 7) | 0) * .55, .03, SAND[(rr() * 6) | 0], {r:.04}); cap.box(7.4, .16, .2, -6.3, 3.68, .05, '#b98d53'); }
    /* the arch and the afternoon behind it */
    { const ax = -5.75, w = 1.3; for (const s of [-1, 1]) cap.box(.42, 2.2, .46, ax + s * (w + .16), 1.1, .12, '#c39757', {r:.05}).box(.56, .2, .56, ax + s * (w + .16), 2.24, .12, '#dcb57e', {r:.04}); for (let i = 0; i < 9; i++){ const a = PI * (i + .5) / 9; cap.box(.44, .56, .46, ax + C(a) * (w + .16), 2.3 + S(a) * (w + .16) * .86, .12, i === 4 ? '#e6c28c' : SAND[i % 5], {rz:a - PI / 2, r:.05}); }
      const sh = new THREE.Shape(); sh.moveTo(-w, 0); sh.lineTo(-w, 2.3); sh.absellipse(0, 2.3, w, w * .86, PI, 0, true); sh.lineTo(w, 0); const g = new THREE.ShapeGeometry(sh, 20), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * w) + .5, p.getY(i) / 3.45); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map:duneTex()})); m.position.set(ax, 0, .02); walls.N.add(m); }
    cap.mesh(walls.N);
    { const k = kit(); k.box(.3, .2, D2 * 2 + .3, -.13, WH + .04, 0, '#b98d53'); for (let i = 0; i < 6; i++) k.box(.44, .42, .7, -.13, WH + .3, -5 + i * 2, SAND[i % 6]); const rr = mkRng(9); for (let i = 0; i < 14; i++) k.box(.1 + rr() * .1, .46, .5 + rr() * .5, .03, .28 + ((rr() * 7) | 0) * .55, -5.4 + rr() * 10.8, SAND[(rr() * 6) | 0], {r:.04}); k.mesh(walls.W); }
    { const k = kit(); k.box(.3, .16, D2 * 2 + .3, .13, WH + .02, 0, '#6f5a49'); k.mesh(walls.E); const q = kit(); q.box(W2 * 2 + .3, .16, .3, 0, WH + .02, .13, '#6f5a49'); q.mesh(walls.S); }
    for (const k of ['E', 'S']) walls[k].traverse(o => { o.castShadow = false; });
    /* the seam, on the wall and on the floor */
    crackMat[0].map = crackTex(); crackMat[1].map = floorCrackTex(); { const a = new THREE.Mesh(new THREE.PlaneGeometry(4, WH), crackMat[0]); a.position.set(-1.5, WH / 2, .03); a.renderOrder = 2; walls.N.add(a); const b = new THREE.Mesh(new THREE.PlaneGeometry(5, D2 * 2).rotateX(-PI / 2), crackMat[1]); b.position.set(-1.5, .015, 0); b.renderOrder = 2; room.add(b); }
    /* whiteboard */
    { const k = kit(); k.box(3.0, 1.86, .07, 0, 0, 0, '#aeb4ba', {r:.03}).box(2.4, .06, .16, 0, -.95, .08, '#aeb4ba').box(.24, .035, .035, -.6, -.9, .1, '#c03a32').box(.24, .035, .035, -.25, -.9, .1, '#27407c'); const g = k.mesh(walls.N, null, 1.25, 2.55, .06); g.rotation.z = -.025; mapMesh(new THREE.PlaneGeometry(2.86, 1.74), boardTex(), g, 0, 0, .04); }
    /* the window: beige curtains to the floor, a strip of night between them */
    { const cx = 6.1, w = 6.2, k = kit(); k.cyl(.035, .035, w + .5, cx, 3.98, .24, '#7a5a3e', {rz:PI / 2}).ball(.08, cx - w / 2 - .27, 3.98, .24, '#7a5a3e').ball(.08, cx + w / 2 + .27, 3.98, .24, '#7a5a3e').mesh(walls.N);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.5), new THREE.MeshBasicMaterial({map:cvTex(64, 128, (g, a, b) => { const s = g.createLinearGradient(0, 0, 0, b); s.addColorStop(0, '#16224a'); s.addColorStop(1, '#3b4a86'); g.fillStyle = s; g.fillRect(0, 0, a, b); g.fillStyle = '#ffe6a8'; for (const [x, y] of [[12, 92], [22, 99], [40, 88], [50, 104], [31, 110]]) g.fillRect(x, y, 4, 5); g.fillStyle = '#e8eeff'; for (const [x, y] of [[14, 20], [44, 12], [30, 38], [54, 46]]) g.fillRect(x, y, 2, 2); })})); pane.position.set(cx + 1.5, 2.5, .04); walls.N.add(pane);
      for (const [x0, x1] of [[cx - w / 2, cx + 1.15], [cx + 1.85, cx + w / 2]]){ const n = Math.round((x1 - x0) * 26), g = new THREE.PlaneGeometry(x1 - x0, 3.8, n, 5), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++){ const X = p.getX(i) + (x0 + x1) / 2, f = S(X * 9.5 + S(X * 2.1) * 1.4), lo = .5 - p.getY(i) / 3.8; p.setZ(i, f * (.075 + lo * .05)); const q = .86 + f * .13; c[i * 3] = .9 * q; c[i * 3 + 1] = .8 * q; c[i * 3 + 2] = .64 * q; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, rm({roughness:.95, side:THREE.DoubleSide})); m.position.set((x0 + x1) / 2, 2.06, .24); m.receiveShadow = true; walls.N.add(m); } }
    /* the door in the east wall, always drawn so you can find the way out; a mat in front of it */
    { const k = kit(); k.box(.16, 3.1, 2.0, -.02, 1.55, 0, '#5d3d28', {r:.03}).box(.14, 2.86, 1.7, -.08, 1.46, 0, '#8a5d3d', {r:.03}).box(.03, 1.0, 1.2, -.16, 2.1, 0, '#7a5034').box(.03, .8, 1.2, -.16, .8, 0, '#7a5034').ball(.075, -.22, 1.36, -.66, '#d8b25a'); k.mesh(room, null, W2, 0, 3.4); kit().box(1.2, .035, 1.9, W2 - .95, .018, 3.4, '#6b7f4e', {r:.012}).box(.95, .04, 1.62, W2 - .95, .02, 3.4, '#83995f', {r:.012}).mesh(room); }
    buildMachine();
    /* ---- the desk, with him at it: one floating island ---- */
    desk = new THREE.Group(); desk.position.set(5, 0, -3); room.add(desk); const DX = x => x - 5, DZ_ = z => z + 3, TOP = 1.03;
    { const k = kit(); k.box(1.9, .09, 4.3, DX(5.75), TOP - .045, DZ_(-3.65), '#c99a66', {r:.025}); for (const z of [-5.55, -1.75]) k.box(1.7, .95, .09, DX(5.75), .475, DZ_(z), '#b58553'); k.box(.09, .5, 3.7, DX(6.55), .66, DZ_(-3.65), '#b58553').box(1.0, .72, .8, DX(6.05), .38, DZ_(-5.1), '#a87748'); for (const y of [.26, .56]) k.box(.03, .06, .3, DX(5.54), y, DZ_(-5.1), '#5d3d28');
      /* on it: mouse mat, mouse, cans, tissues, a pile of textbooks, crisps */
      k.box(.86, .012, .72, DX(5.18), TOP + .008, DZ_(-2.72), '#262b3a', {ry:-.25}); k.ball(.05, DX(5.0), TOP + .035, DZ_(-2.36), '#f1efe9', {sx:.8, sy:.55, sz:1.25, ry:1.3});
      for (const [x, z, c] of [[6.35, -3.05, '#3fb56b'], [6.52, -3.3, '#e2503a'], [6.22, -3.38, '#3fb56b']]) k.cyl(.075, .075, .27, DX(x), TOP + .135, DZ_(z), c, {seg:18}).cyl(.066, .066, .012, DX(x), TOP + .273, DZ_(z), '#c9ced2', {seg:18});
      [['#2f5f8f', .62, .1], ['#c0392b', .58, .08], ['#e2a03f', .6, .11], ['#4f7a4a', .55, .07]].reduce((y, [c, w, h], i) => { k.box(w, h, .44, DX(6.25), y + h / 2, DZ_(-4.0), c, {ry:.1 - i * .09, r:.012}).box(w - .03, h - .03, .43, DX(6.24), y + h / 2, DZ_(-3.985), '#f4efe2', {ry:.1 - i * .09}); return y + h; }, TOP);
      k.box(.34, .16, .22, DX(6.4), TOP + .08, DZ_(-2.5), '#8fc7dd', {r:.02, ry:.3}).box(.12, .1, .05, DX(6.4), TOP + .2, DZ_(-2.5), '#ffffff', {ry:.5, rz:.2});
      k.mesh(desk); }
    /* laptop: his real screen. The big one next to it shows the same picture to the room */
    { const g = new THREE.Group(); g.position.set(DX(5.22), TOP, DZ_(-2.86)); g.rotation.y = H0 + PI; desk.add(g); const k = kit(); k.box(.78, .035, .52, 0, .02, 0, '#3b414b', {r:.012}).box(.68, .008, .24, 0, .041, -.07, '#1b1e25').box(.2, .006, .13, 0, .04, .16, '#2b3038'); for (let r = 0; r < 4; r++) for (let i = 0; i < 11; i++) k.box(.046, .008, .042, -.29 + i * .058, .046, -.155 + r * .056, r === 1 && i > 0 && i < 4 || r === 0 && i === 2 ? '#ff6a55' : '#59d3e8', {glow:1}); k.mesh(g);
      const l = new THREE.Group(); l.position.set(0, .03, -.26); l.rotation.x = -.28; g.add(l); kit().box(.78, .52, .028, 0, .26, -.012, '#3b414b', {r:.012}).box(.09, .09, .006, 0, .28, -.03, '#55e6ff', {glow:1, rz:PI / 4}).mesh(l); const s = new THREE.Mesh(new THREE.PlaneGeometry(.73, .455), new THREE.MeshBasicMaterial({map:game.tex})); s.position.set(0, .262, .006); l.add(s); }
    { const g = new THREE.Group(); g.position.set(DX(5.62), TOP, DZ_(-4.72)); g.rotation.y = -.34; desk.add(g); kit().box(.6, .03, .34, 0, .015, 0, '#23262d', {r:.012}).box(.08, .5, .06, 0, .26, -.06, '#23262d').box(1.66, 1.02, .07, 0, .94, 0, '#1b1d23', {r:.025}).mesh(g); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.57, .93), new THREE.MeshBasicMaterial({map:game.tex})); s.position.set(0, .945, .037); g.add(s); }
    /* the lamp with the patchwork shade */
    { const g = new THREE.Group(); g.position.set(DX(6.42), TOP, DZ_(-5.2)); desk.add(g); const k = kit(); k.cyl(.17, .2, .05, 0, .025, 0, '#b08a4a', {seg:24}).cyl(.022, .03, .62, 0, .34, 0, '#b08a4a').ball(.05, 0, .3, 0, '#d8b25a'); const CC = ['#ff9d3c', '#e84f4f', '#ffd75a', '#4fb8a0', '#ff7fa8', '#7a8cf0', '#ffb35c', '#b7d95a']; for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++){ const r0 = .2 + r * .075, r1 = r0 + .075; k.G.push(geoTint(geoAt(new THREE.CylinderGeometry(r0, r1, .145, 1, 1, true, i * PI / 6 + .03, PI / 6 - .06), 0, .98 - r * .15, 0), CC[(i * 3 + r * 5) % 8])); } k.cyl(.19, .19, .025, 0, 1.06, 0, '#8f6c34', {seg:24}).tor(.427, .014, 0, .61, 0, '#8f6c34', {rx:PI / 2}); k.mesh(g).traverse(o => { if (o.material === glow) o.material = lampMat; }); }
    buildNoodles(desk, DX(5.45), TOP, DZ_(-1.98));
    { const g = new THREE.Group(); g.position.set(DX(4.2), 0, DZ_(-3.0)); desk.add(g); buildRay(g); }
    flo(desk, .07, 1.45, 0, .1, .07, {main:true});
    /* ---- the rest of the dorm ---- */
    { const k = kit(); k.box(2.1, .34, 4.2, 0, .42, 0, '#b58553', {r:.03}).box(2.1, 1.35, .12, 0, .7, -2.08, '#a87748', {r:.03}).box(2.1, .7, .12, 0, .4, 2.08, '#a87748', {r:.03}).box(1.96, .26, 3.96, 0, .7, 0, '#f1ece2', {r:.09}).box(2.02, .2, 2.5, .02, .82, .72, '#4b6ea8', {r:.08, ry:.03}); for (let i = 0; i < 4; i++) k.box(2.03, .012, .1, .02, .924, -.2 + i * .58, '#e8edf1', {ry:.03}); k.box(.9, .24, .6, .3, .9, 1.35, '#4b6ea8', {r:.1, ry:.5, rx:.2}); flo(k.mesh(room, null, 8.78, 0, -3.75), 0, 1.35, -.2, .1, .11); }
    { const k = kit(); k.box(1.15, .3, .62, 0, 0, 0, '#fff8ea', {r:.13}); const g = k.mesh(room, null, 8.75, .98, -5.05); g.rotation.set(-.2, .1, 0); flo(g, 0, 1.95, -.1, .4, .5); }
    { const k = kit(); k.box(1.0, 3.1, 2.1, 0, 1.55, 0, '#a87748', {r:.03}); for (const s of [-1, 1]) k.box(.05, 2.8, .98, -.5, 1.58, s * .51, '#c99a66', {r:.02}).cyl(.02, .02, .3, -.56, 1.5, s * .1, '#5d3d28'); k.box(.7, .5, 1.1, 0, 3.36, .2, '#3f6f8f', {r:.06}).box(.72, .06, .2, 0, 3.4, .2, '#2c5068'); flo(k.mesh(room, null, 9.3, 0, .15), 0, .8, -.2, 0, .08); }
    const small = (x, y, z, ry, fn, rest, hi, dx, dz, tilt) => { const k = kit(); fn(k); const g = k.mesh(room, null, x, y, z); g.rotation.y = ry; return flo(g, rest, hi, dx, dz, tilt, {light:true}); };
    const stool = c => k => { k.cyl(.36, .36, .09, 0, .74, 0, c, {seg:24}); for (let i = 0; i < 4; i++){ const a = PI / 4 + i * PI / 2; k.cyl(.03, .035, .72, C(a) * .24, .36, S(a) * .24, '#8d6a45', {rx:S(a) * .1, rz:-C(a) * .1}); } k.tor(.25, .018, 0, .3, 0, '#8d6a45', {rx:PI / 2}); };
    const book = (c, w) => k => { k.box(w || .5, .1, .38, 0, .05, 0, c, {r:.015}).box((w || .5) - .03, .07, .37, .02, .05, .01, '#f4efe2'); };
    small(2.0, 0, 1.5, .4, stool('#e2a03f'), .16, 1.8, .1, -.1, .5); small(.4, 0, 3.9, 1, stool('#5a9ec4'), 0, 2.2, .2, -.2, .6);
    small(1.05, .0, -1.0, .5, book('#c0392b'), .85, .9, .1, .1, .5); small(.45, 0, -.35, -.6, book('#2f5f8f', .56), .5, 1.2, 0, .1, .5); small(1.9, 0, -.75, 1.4, book('#4f7a4a', .46), 1.35, .6, .1, 0, .5);
    small(5.3, .3, 1.1, 0, k => { k.ball(.3, 0, 0, 0, '#e07a2f', {ws:22, hs:16}); for (const r of [0, PI / 2]) k.tor(.302, .008, 0, 0, 0, '#3a2418', {ry:r, ts:5, seg:36}); k.tor(.302, .008, 0, 0, 0, '#3a2418', {rx:PI / 2, ts:5, seg:36}); }, 0, 1.9, .2, .1, 1.2);
    for (const [x, z, r] of [[7.2, 1.7, .5], [7.75, 1.35, 1.2]]) small(x, 0, z, r, k => k.box(.2, .1, .5, 0, .05, 0, '#e85a4f', {r:.04}).box(.19, .12, .08, 0, .14, .06, '#f6d7c8', {r:.03}), 0, 1.3, -.1, .2, .9);
    small(3.4, 0, 2.7, .3, k => { k.box(1.1, .1, 1.1, 0, .05, 0, '#e9dfcc', {r:.02}).cyl(.45, .45, .03, 0, .115, 0, '#e3a044', {seg:26}); for (const [x, z] of [[.1, .2], [-.2, .05], [.16, -.16], [-.1, -.25]]) k.cyl(.07, .07, .012, x, .136, z, '#c8402f', {seg:12}); }, 0, 1.2, .1, 0, .4);
    small(3.5, 0, .5, 0, k => k.cyl(.075, .075, .27, 0, .08, 0, '#e2503a', {rz:PI / 2, seg:16}), 0, 1.7, 0, .1, 1.3);
    /* a few floor tiles have come loose along the seam */
    [[-.5, 3.5, .12], [-.5, .5, .3], [-.5, 5.0, .5], [.5, 1.5, .1], [-1.5, 2.4, .62]].forEach(([x, z, r], i) => small(x, 0, z, i * .4, k => k.box(.92, .07, .92, 0, .035, 0, '#b9ad9c', {r:.012}), r, .7 + i * .2, -.1, 0, .4));
    /* ---- the desert side ---- */
    const ct = crateTex(), cm = rm({map:ct, roughness:.8}); const crate = (s, x, y, z, ry, hi, dx, dz) => { const m = new THREE.Mesh(geoTint(new THREE.BoxGeometry(s, s, s), '#ffffff'), cm); m.position.y = s / 2; m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.add(m); g.position.set(x, y, z); g.rotation.y = ry; room.add(g); return flo(g, 0, hi, dx, dz, .22); };
    crate(1.7, -8.75, 0, -4.7, .06, .9, .3, .35); crate(1.35, -8.8, 1.7, -4.75, -.2, 1.5, .5, .6); crate(1.25, -7.2, 0, -5.0, .22, 2.0, .4, .6); crate(1.5, -8.85, 0, -2.75, -.08, 1.5, .5, .1); crate(1.0, -3.55, 0, -5.1, .3, 1.3, 0, .5);
    { const k = kit(); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) k.cap(.2, .2, .55, -.1 + (i + r * .5) * .74 - 1.0, .2 + r * .33, .35, ['#b59a6a', '#a98d5e', '#bfa678'][(i + r) % 3], {rz:PI / 2, sx:.9}); k.mesh(room, null, -6.6, 0, 4.9); }   /* sandbags */
    buildBox(); buildRange(); buildGift();
    /* stars and floating dust round the room, so the dark outside is not just black */
    { const rr = mkRng(4), a = []; for (let i = 0; i < 420; i++){ const th = rr() * 6.28, y = -.75 + rr() * 1.3, q = Math.sqrt(Math.max(.1, 1 - y * y)); a.push(C(th) * q * 95, y * 95, S(th) * q * 95); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({color:'#b9b4ff', size:2.1, sizeAttenuation:false, transparent:true, opacity:.75, fog:false})); p.frustumCulled = false; room.add(p); }
    /* solid things (off while you are outside); you stop a good arm's length away, as in the bought houses */
    const col = (x, z, hx, hz) => { const c = addBox(OX + x, OZ + z, hx, hz, 0); c.dead = true; cols.push(c); };
    col(0, -D2 - .1, W2, .3); col(0, D2 + .1, W2, .3); col(-W2 - .1, 0, .3, D2); col(W2 + .1, 0, .3, D2);
    col(5.05, -3.75, 1.55, 1.95); col(8.8, -3.75, .75, 1.75); col(9.5, .15, .35, .75); col(MC.x, MC.z - .2, .55, .45); col(-8.6, -4.0, 1.1, 1.6); col(-3.55, -5.3, .2, .3); col(BXP.x, BXP.z, .25, .25); col(-7.5, 2.35, 2.45, 3.6);   /* the last one: everything behind the counter of the range */
    exitLbl = addLabel('出门', OX + W2 - 1, 3.5, OZ + 3.4, true); exitLbl.dead = true;
  }
  const _lr = new THREE.Color(), lampMat = new THREE.MeshBasicMaterial({vertexColors:true});
  /* lights that move or flicker */
  function lights(dt){
    const f = .86 + .1 * S(R.t * 11) * S(R.t * 7.3) + (game.dead > 0 ? -.2 : 0), up = FLO[0] ? FLO[0].h : 0; seamCol.lerp(seamTo, 1 - Math.exp(-dt * 3)); const hex = seamCol, pul = .9 + .14 * S(R.t * 1.9);
    lamp(0, 6.42, 1.95 + up, -4.9, 6.6, '#ffab55', .72); lamp(1, 4.75, 1.75 + up, -2.75, 2.9, game.dead > 0 ? '#ff8a8a' : '#8fc4ff', .5 * f); LP[2].set(OX + MC.x, 2.1, OZ + MC.z + .5, 7.2); LC[2].set(hex.r, hex.g, hex.b).multiplyScalar(.55 * pul);
    { const k = RG.lit += ((R.shot === 'range' ? 1 : 0) - RG.lit) * (1 - Math.exp(-dt * 4)); lamp(3, -8.0 + 1.6 * k, 3.6 - .8 * k, 4.4 - 3 * k, 10 - 3 * k, _lr.set('#7a52ff').lerp(_lc.set('#ffe2b0'), k), .5 + .25 * k); } lamp(4, 7.6, 4.6, 2.2, 9, '#ffcf96', .2); lamp(5, -5.75, 2.1, -4.3, 7.5, '#ffb45a', R.shot === 'box' ? .5 - .3 * R.shotK : .5);
    crackMat[0].color.copy(hex).multiplyScalar(pul); crackMat[1].color.copy(hex).multiplyScalar(.75 * pul); crackMat[2].color.copy(hex).lerp(_lc.set('#ffffff'), .25);
    MC.ring.rotation.set(R.t * .7, R.t * .9, 0); MC.ring2.rotation.set(-R.t * 1.3, 0, R.t * .8); MC.ball.scale.setScalar(1 + .12 * S(R.t * 4));
  }

  /* ---------- sky and rain: one fixed evening inside, the clock's sky again when you leave ---------- */
  const LIT = {rain:0, p:null};
  function sky(on){
    if (on){ if (!LIT.p){ const p = LIT.p = Object.assign({}, P3.night); for (const f of P3_COL) p[f] = P3.night[f].clone(); p.d = V(.42, .8, .55).normalize(); Object.assign(p, {win:0, stars:0, moon:0, cloud:0, glow:0, fn:260, ff:900, lamp:1}); p.bg.set('#171330'); p.top.set('#0b0a1c'); p.hs.set('#c6bfe6'); p.hg.set('#5a4650'); p.sc.set('#ffe4c4'); }
      LIT.p.hi = XQ.tier ? .58 : .74; LIT.p.si = XQ.cfg.shadow > 0 ? .36 : .2; LIT.rain = wx.target; wx.target = 0; wx.rain = 0; tgt = LIT.p; }
    else { const b = document.querySelector('[data-t][aria-pressed="true"]'); tgt = (b && P3[b.dataset.t]) || P3.day; wx.target = LIT.rain; }
    applyTime(1);
  }
  function skyHold(){ if (tgt !== LIT.p){ tgt = LIT.p; applyTime(1); } if (wx.target > 0){ LIT.rain = wx.target; wx.target = 0; } wx.rain = 0; }
  { const base = fitShadow; fitShadow = function(cx, cz, half){ return R.in ? base(OX, OZ, 15) : base(cx, cz, half); }; }

  /* ---------- in and out ---------- */
  const EXIT = {x:W2 - 1.4, z:3.4}, SPAWN = {x:7.4, z:3.3};
  const fade = document.createElement('div'); fade.id = 'rayFade'; const bar = document.createElement('div'); bar.id = 'rayBar'; bar.className = 'panel'; bar.hidden = true; bar.innerHTML = '<b>拆泡面</b><i><em></em></i><small>按住别松手</small>'; const soup = document.createElement('div'); soup.id = 'raySoup'; soup.hidden = true; document.body.append(fade, soup, bar); const barE = bar.querySelector('em');
  const busyWhy = () => mission.on ? '先把手上的外卖送完' : gx.busy() ? '先把手上的事做完' : '';
  function enter(){
    if (R.in) return; if (!built) build(); if (mode !== 'naiwa') setMode('naiwa'); if (driving) leaveCar();
    R.in = true; R.visits++; R.hi = false; R.keep = {dist:camDist, pitch:camPitch}; window.XINDOOR = 'ray'; window.XINDOOR_AT = doorAt; window.XINDOOR_PITCH = .3; setGrav(0, true); winG.visible = false;
    room.visible = true; for (const c of cols) c.dead = false; exitLbl.dead = false; sky(true); R.near = null; R.shot = null; R.shotK = 0; R.go = null; RAY.st = 'play'; ndReset(); BX.st = 'shut'; BX.w = null; BX.in.visible = false; rangeIdle(); for (const s of RG.spots){ s.up = s.want; s.spin = 0; } GF.g.visible = SV.gift === 1; GF.t = 9; GF.y = 0; END.on = false; END.w = 0; if (SV.gift === 2) medal();
    Object.assign(nw, {x:OX + SPAWN.x, z:OZ + SPAWN.z, y:0, h:-PI / 2 - .3, air:false, state:'idle', vx:0, vy:0, vz:0, spd:0}); camYaw = .16; camDist = innerWidth < innerHeight ? 15 : 12; camPitch = .56;
    for (const f of FLO){ f.h = f.rest; f.v = f.k = f.px = f.pz = 0; } lights(9); document.body.classList.add('ray-in');
  }
  function leave(quiet){
    if (!R.in) return; stopHold(true); rangeStop(); RG.keep = null; RG.back = 0; caseClose(); END.on = false; setGrav(0, true); R.in = false; R.go = R.late = null; R.shot = null; R.shotK = 0; say.on = false; if (say.L) say.L.dead = true; soup.hidden = true;
    room.visible = false; for (const c of cols) c.dead = true; exitLbl.dead = true; window.XINDOOR = null; window.XINDOOR_AT = null; window.XINDOOR_PITCH = null; sky(false); document.body.classList.remove('ray-in', 'ray-busy');
    if (R.keep){ camDist = R.keep.dist; camPitch = R.keep.pitch; } if (camera.fov !== 60 && mode === 'naiwa'){ camera.fov = 60; camera.updateProjectionMatrix(); }
    Object.assign(nw, {x:doorAt.x, z:doorAt.z, h:doorAt.h, air:false, state:'idle', vx:0, vy:0, vz:0, spd:0}); nw.y = groundAt(nw.x, nw.z); camYaw = doorAt.h + .35; setF(''); if (!quiet){ doorSound(); fadeIn(); }
  }
  const doorSound = () => { tone('sawtooth', 190, 120, .22, .035); noise(.12, .16, 500); };
  function fadeIn(){ fade.className = 'on'; void fade.offsetWidth; fade.className = ''; }
  function knock(){
    if (R.opening > 0) return; R.knockT = 4; R.knock++; for (const d of [0]) { tone('sine', 210, 90, .09, .4, d); noise(.05, .3, 900); }
    if (R.knock >= 3){ R.knock = 0; R.opening = .75; doorSound(); fade.className = 'on'; }
  }

  /* ---------- gravity ---------- */
  function setGrav(m, quiet){
    R.grav = m; seamTo.set(GM[m].c); if (!ND.on) R.shot = null; if (!quiet) played(2); if (quiet){ seamCol.copy(seamTo); if (MC.knob) MC.knob.rotation.z = GM[m].a; R.fvx = R.fvz = 0; return; }
    tone('square', 320, 180, .05, .07); tone('sawtooth', [90, 220, 330][m], [220, 420, 900][m], .5, .05, .05); if (m === 2) noise(.7, .08, 1400, 'highpass');
    gx.callout(m === 2 ? '重力：关' : m ? '重力：月球' : '重力：地球', GM[m].sub, GM[m].c); if (m === 2) nw.air = true; camShake = Math.max(camShake, .12);
  }
  /* 奶娃's feet: the game's own walking, with the pull changed around it */
  { const base = updateFoot; updateFoot = function(dt){
      if (!R.in || driving) return base(dt);
      const g = groundAt(nw.x, nw.z), lock = ND.on || R.go || END.on || CS.on || (RAY.st === 'talk' || RAY.st === 'point') && RAY.t < .45;
      if (R.grav === 2 && (nw.state === 'idle' || nw.state === 'laugh' || nw.state === 'pose')){
        nw.state = 'idle'; const want = g + 1.5 + S(R.t * .9) * .22, x0 = nw.x, z0 = nw.z; nw.air = true;
        if (lock){ nw.t += dt; nw.y += (want - nw.y) * Math.min(1, dt * 1.2); nw.vy = 0; nw.spd = 0; stepTo(dt); return; }
        nw.vy = (want - nw.y) * 1.3 + G0 * dt; base(dt); nw.vy -= 0; nw.air = true; const k = 1 - Math.exp(-dt / .5), sp = Math.min(1, .42);   /* drift: speeds up slowly, glides on */
        R.fvx += ((nw.x - x0) / Math.max(dt, 1e-4) * sp - R.fvx) * k; R.fvz += ((nw.z - z0) / Math.max(dt, 1e-4) * sp - R.fvz) * k; nw.x = x0; nw.z = z0; if (!footBlocked(x0 + R.fvx * dt, z0)) nw.x += R.fvx * dt; else R.fvx *= -.3; if (!footBlocked(nw.x, z0 + R.fvz * dt)) nw.z += R.fvz * dt; else R.fvz *= -.3; nw.spd = 0; return;
      }
      R.fvx = R.fvz = 0; if (R.grav === 1 && nw.air) nw.vy += (G0 - 7) * dt;
      if (lock){ nw.t += dt; if (nw.air){ nw.vy -= G0 * dt; nw.y += nw.vy * dt; if (nw.y <= g){ nw.y = g; nw.air = false; } } else nw.y = g; nw.spd = 0; if (nw.state === 'laugh' || nw.state === 'pose') nw.state = 'idle'; stepTo(dt); return; }
      base(dt);
    }; }
  /* during a round he stays at the counter: side to side is fine, walking off is not */
  { const base = updateFoot; updateFoot = function(dt){ base(dt); if (RG.on && R.in){ nw.x = clamp(nw.x, OX - 4.45, OX - 3.5); nw.z = clamp(nw.z, OZ - .9, OZ + 3.7); } }; }
  /* steps aside to a fixed spot, so he does not stand in the picture */
  function stepTo(dt){
    const q = R.go; if (!q) return; const dx = OX + q.x - nw.x, dz = OZ + q.z - nw.z, d = Math.hypot(dx, dz), s = Math.min(d, 7.5 * dt); q.t += dt;
    if (d < .05 || q.t > 1.2){ nw.x = OX + q.x; nw.z = OZ + q.z; nw.h += turn(q.h - nw.h) * Math.min(1, dt * 9); if (Math.abs(turn(q.h - nw.h)) < .04 || q.t > 1.8) R.go = null; return; }
    nw.x += dx / d * s; nw.z += dz / d * s; nw.h += turn(Math.atan2(dx, dz) - nw.h) * Math.min(1, dt * 14); nw.spd = nw.air ? 0 : 6; nw.walkT += dt * 12;
  }
  { const base = animNaiwa; animNaiwa = function(dt, T){ base(dt, T); if (!R.in || driving || gx.paused) return; const B = NW.body;
      if (R.grav === 2 && nw.y > .3){ const k = Math.min(1, nw.y / 1.2); B.rotation.z += S(R.t * .8) * .22 * k; B.rotation.x += (S(R.t * .63 + 1) * .2 - .08) * k; }
      if (R.shake > 0){ const k = Math.min(1, R.shake); B.rotation.z += S(R.t * 42) * .13 * k; B.rotation.y += S(R.t * 37) * .3 * k; }
      if (ND.on){ B.rotation.x += .16; const w = S(R.t * 24) * .07; NW.arms.forEach((a, i) => { a.rotation.set(-1.25 + (i ? w : -w), 0, i ? -.16 : .16); NW.elbows[i].rotation.set(-.35, 0, 0); }); } }; }

  /* ---------- the three things to do ---------- */
  const NOODLE = {x:5.45, z:-1.98}, RAYAT = {x:4.2, z:-3.0};
  function nearest(){
    if (driving || nw.state === 'fly' || nw.state === 'flop') return null; const x = nw.x - OX, z = nw.z - OZ; let best = null, bd = 9;
    const o = (k, ax, az, r) => { const d = Math.hypot(x - ax, z - az) / r; if (d < 1 && d < bd){ bd = d; best = k; } };
    o('exit', EXIT.x, EXIT.z, 1.35); if (GF.g.visible && GF.t > 1) o('gift', GF.x, GF.z, 1.9); if (BX.st === 'shut') o('box', BXP.x + .6, BXP.z + .3, 1.7); o('range', RGP.x, RGP.z, 2.3); if (ND.st === 'tick') o('noodle', NOODLE.x + .25, NOODLE.z + .6, 1.7); o('ray', RAYAT.x - .3, RAYAT.z + .5, 2.6); o('knob', MC.x, MC.z + .9, 1.75); return best;
  }
  const canTalk = () => RAY.st === 'play' && !ND.on && !say.on, deskUp = () => FLO[0].h - .07;
  const SHOT = {talk:{p:[5.55, 2.35, 1.0], t:[4.15, 1.78, -2.8], fov:36, w:2.1, b:1}, point:{p:[4.95, 2.05, .7], t:[4.25, 1.72, -2.9], fov:35, w:1.8, b:1}, noodle:{p:[4.05, 2.9, 1.9], t:[5.2, 1.62, -2.2], fov:38, w:3.1}, win:{p:[4.75, 2.45, 1.45], t:[4.9, 1.78, -2.5], fov:42, w:2.7, b:1},
    box:{p:[BXP.x - .7, 2.75, BXP.z + 3.3], t:[BXP.x + .3, 1.62, BXP.z], fov:36, w:2.7, up:() => BX.f.h}, gift:{p:[4.7, 2.7, 5.2], t:[2.5, .9, -.3], fov:38, w:3.2, up:() => 0}, range:{p:[-1.1, 4.5, 1.4], t:[-8.2, 1.25, 1.4], fov:44, w:5.4, up:() => 0}, hair:{p:[0, 2, 3], t:[0, 2, 0], fov:34, w:2.2, up:() => nw.y}};
  function talk(){
    talks++; R.hi = true; played(0); const pt = talks === 2 || talks > 2 && Math.random() < .2 && !RAY.pt; RAY.pt = pt; RAY.st = pt ? 'point' : 'talk'; RAY.t = 0; { const gx0 = pt ? 1.7 : 2.3, gz0 = pt ? -.7 : -1.5; R.go = {x:gx0, z:gz0, h:Math.atan2(RAYAT.x - gx0, RAYAT.z - gz0), t:0}; } R.shot = pt ? 'point' : 'talk';
    if (pt) speak(RAYD, 3.4); else speak(nextLine());
  }
  function ndReset(){ ND.st = 'tick'; ND.on = false; ND.hold = 0; ND.t = 0; bar.hidden = true; if (ND.lid) ND.lid.rotation.x = 0; if (ND.led) ledDraw(); }
  function startHold(){ ND.on = true; ND.hold = 0; ND.beep = 0; bar.hidden = false; barE.style.transform = 'scaleX(0)'; R.go = {x:6.75, z:-.8, h:Math.atan2(NOODLE.x - 6.75, NOODLE.z + .8), t:0}; R.shot = 'noodle'; }
  function stopHold(quiet){ if (!ND.on) return; ND.on = false; bar.hidden = true; if (quiet || ND.hold < .3){ ND.hold = 0; ledDraw(); R.shot = null; R.go = null; return; } burst(); }
  function react(st, L){ RAY.st = st; RAY.t = 0; speak(pick(L)); }
  /* the middle of the top half stays clean: that is where his line appears */
  const drops = () => { let h = ''; const rr = Math.random; for (let i = 0; i < 9; i++){ const s = 26 + rr() * 62, l = 2 + rr() * 90, mid = l > 14 && l < 66; h += `<i style="left:${l.toFixed(1)}%;top:${(mid ? 48 + rr() * 26 : 4 + rr() * 62).toFixed(1)}%;width:${s | 0}px;height:${(s * (.86 + rr() * .3)) | 0}px;--d:${(20 + rr() * 90) | 0}px;animation-delay:${(rr() * .12).toFixed(2)}s"></i>`; } for (let i = 0; i < 6; i++) h += `<u style="left:${(10 + rr() * 78).toFixed(1)}%;top:${(42 + rr() * 34).toFixed(1)}%"></u>`; return h + '<b style="left:22%;top:18%"></b><b style="left:66%;top:34%;--r:70deg"></b><b style="left:44%;top:52%;--r:-24deg"></b>'; };
  function burst(){
    played(1); ND.st = 'burst'; ND.t = 0; R.shake = 1.3; ledDraw(); const x = OX + NOODLE.x, y = 1.6 + FLO[0].h, z = OZ + NOODLE.z; noise(.7, .4, 1500, 'highpass'); tone('sine', 420, 60, .35, .22); tone('sawtooth', 700, 160, .3, .05, .04);
    for (let i = 0; i < 18; i++) spawnPart('dust', x, y, z, .28 + Math.random() * .3, {vx:(Math.random() - .3) * 4.5, vy:2 + Math.random() * 4.5, vz:Math.random() * 5, g:9, life:.8 + Math.random() * .4, op:.9, color:pick(['#e08a35', '#c9662a', '#f1b45a'])});
    soup.innerHTML = drops(); soup.hidden = false; soup.classList.remove('go'); void soup.offsetWidth; soup.classList.add('go'); clearTimeout(R.soupT); R.soupT = setTimeout(() => { soup.hidden = true; soup.innerHTML = ''; }, 3200);
    if (!REDUCED) camShake = Math.max(camShake, .3); R.shot = 'win'; R.late = {t:.8, fn:() => { R.shot = 'point'; RAY.st = 'point'; RAY.t = 0; speak(RAYD, 3.6); }};
  }
  function defused(){ played(1); ND.on = false; bar.hidden = true; ND.st = 'done'; ND.t = 0; ND.hold = ND.need; ledDraw(); sfx.sparkle(); tone('sine', 880, 880, .3, .1, .1); R.shot = 'win'; R.late = {t:.7, fn:() => react('cheer', WIN)}; }
  function noodleTick(dt){
    ND.t += dt; const x = nw.x - OX - NOODLE.x, z = nw.z - OZ - NOODLE.z, d = Math.hypot(x, z);
    if (ND.on){
      if (!(keys.KeyF || keys.Enter || actF.classList.contains('on'))) stopHold();
      else { ND.hold = Math.min(ND.need, ND.hold + dt); barE.style.transform = `scaleX(${(ND.hold / ND.need).toFixed(3)})`; ledDraw(); if (ND.hold >= ND.need) defused(); }
    }
    if (ND.st === 'tick'){ ND.beep -= dt; if (ND.beep <= 0){ const k = ND.hold / ND.need; ND.beep = ND.on ? .62 * Math.pow(1 - k, 1.5) + .055 : 1.15; ND.flash = .09; const v = ND.on ? .055 : clamp(1 - d / 8, 0, 1) * .03; if (v > .002) tone('square', 1350 + k * 700, 1350 + k * 700, .05, v); } }
    ND.flash = Math.max(0, (ND.flash || 0) - dt); const j = ND.on ? ND.hold / ND.need * .02 : 0; ND.g.children[1].position.x = 0; ND.g.rotation.z = j ? S(R.t * 60) * j : 0; ND.g.scale.setScalar(1 + (ND.flash > 0 ? .025 : 0));
    const open = ND.st === 'done' ? 1.15 : ND.st === 'burst' ? 2.0 : 0; ND.lid.rotation.x += (-open - ND.lid.rotation.x) * Math.min(1, dt * 12);
    if (ND.st !== 'tick'){ ND.steam -= dt; if (ND.steam <= 0 && ND.st === 'done'){ ND.steam = .28; spawnPart('dust', OX + NOODLE.x + (Math.random() - .5) * .2, 1.65 + FLO[0].h, OZ + NOODLE.z, .22, {vy:.8, life:1.3, op:.35, grow:1.6, color:'#ffffff'}); } if (ND.t > 14 && !say.on){ ndReset(); } }
  }

  /* ---------- Ray, every frame ---------- */
  const _w = V(), _u = V(), TL = V(), TR = V(), _hq = new THREE.Quaternion();
  function rayTick(dt){
    const A = RAY, st = A.st; A.t += dt; const over = st !== 'play' && !say.on && A.t > .8; if (over){ A.st = 'play'; A.t = 0; if (R.shot === 'talk' || R.shot === 'point' || R.shot === 'win') if (!END.on) R.shot = null; }
    A.g.updateWorldMatrix(true, false); const hx = OX + RAYAT.x, hz = OZ + RAYAT.z, cam = Math.atan2(R.eye.x - hx, R.eye.z - hz), P = POSE[st === 'point' ? 'point' : st === 'cheer' ? (A.t < 1.1 ? 'cheer' : 'play') : st === 'talk' && A.t > .25 && A.t < say.len * .62 ? 'talk' : 'play'], T = R.t;
    /* the chair: he only really turns round to point at you */
    const yaw = st === 'point' ? cam + .1 : st === 'talk' ? H0 - .12 : H0; A.yaw += turn(yaw - A.yaw) * (1 - Math.exp(-dt * (st === 'point' ? 9 : 5))); A.sw.rotation.y = A.yaw + S(T * .6) * .015;
    TL.copy(P[0]); TR.copy(P[1]); let tl = 7, lean = .16, hy = 0, hp = .1, hr = 0, grin = 0;
    if (P === POSE.play){ const k = Math.sin(T * 9) > .1 ? 1 : 0; TL.x += S(T * 5.3) * .018; TL.y += Math.abs(S(T * 13)) * .014 * k; TR.x += S(T * 3.1) * .035 + S(T * 7.7) * .015; TR.z += C(T * 2.6) * .025; }
    if (st === 'play'){ hp = .1 + Math.abs(S(T * 3.4)) * .055; hr = S(T * 1.7) * .035; lean = .17 + S(T * .7) * .03; if (game.dead > 0){ hy = S(T * 13) * .16; hp = .3; lean = .06; } }
    else if (st === 'talk'){ const look = A.t < say.len * .62 ? 1 : 0; hy = look * clamp(turn(cam - A.yaw), -.98, .98); hp = .03 + S(T * 8) * .03 * look; hr = look * -.08; TR.x += S(T * 6) * .035; TR.y += S(T * 7.3) * .03; grin = look * .5 + .5 * look * Math.max(0, S(T * 15)); lean = .1; }
    else if (st === 'point'){ tl = 11; hy = clamp(turn(cam - A.yaw), -.6, .6); hp = -.02 + S(T * 9) * .03; hr = -.12; grin = 1; lean = -.03 + S(T * 9) * .018; const s = A.arms[1].s; A.torso.updateWorldMatrix(true, false); _w.copy(R.eye); A.torso.worldToLocal(_w).sub(s).normalize(); TR.copy(s).addScaledVector(_w, .5); TR.x -= .15; TR.y += .03; TR.x += S(T * 11) * .012; TR.y += S(T * 11) * .022; }
    else if (st === 'cheer'){ hy = clamp(turn(cam - A.yaw), -.8, .8) * (A.t < say.len * .7 ? 1 : 0); grin = 1; lean = .02; hp = -.05; }
    const e = 1 - Math.exp(-dt * tl); A.L.lerp(TL, e); A.Rt.lerp(TR, e); reach(A.arms[0], A.L, 1); reach(A.arms[1], A.Rt, -1); const ph = A.arms[1], pn = st === 'point' && A.t > .12; ph.point.visible = pn; ph.flat.visible = !pn;
    A.hy += turn(hy - A.hy) * (1 - Math.exp(-dt * 9)); A.hp += (hp - A.hp) * (1 - Math.exp(-dt * 12)); A.lean = (A.lean || 0) + (lean - (A.lean || 0)) * (1 - Math.exp(-dt * 6)); A.torso.rotation.x = A.lean; A.head.rotation.set(A.hp - A.lean * .4, A.hy, hr, 'YXZ');
    A.grin += (grin - A.grin) * (1 - Math.exp(-dt * 16)); A.mouth.visible = A.grin > .12; A.smile.visible = !A.mouth.visible; A.mouth.scale.set(.8 + .2 * A.grin, Math.max(.2, A.grin), 1);
    A.blinkT -= dt; if (A.blinkT < 0){ A.blink = .14; A.blinkT = 2 + Math.random() * 3; } A.blink = Math.max(0, A.blink - dt); const sq = st === 'point' ? .72 : 1, ey = A.blink > 0 ? .1 : sq; for (const q of A.eyes) q.scale.y = ey; A.brows.forEach((b, i) => { b.position.y = .249 + (grin ? .01 : game.dead > 0 ? .006 : 0); });
    if (say.on && say.L){ A.head.getWorldPosition(_w); say.L.pos.set(_w.x, _w.y + .78, _w.z); }
  }
  const camK = () => { const p = camera.position; walls.N.visible = p.z > OZ - D2 + .1; walls.S.visible = p.z < OZ + D2 - .1; walls.W.visible = p.x > OX - W2 + .1; walls.E.visible = p.x < OX + W2 - .1; };

  /* ---------- F and the line above it ---------- */
  function setF(t){ if (t === R.fL) return; R.fL = t; if (t) actF.querySelector('b').textContent = t; else updateActs(); }   /* indoors there is always a word, or it would offer 上车 */
  const atDoor = () => !driving && !R.in && mode === 'naiwa' && nw.state !== 'fly' && nw.state !== 'flop' && !indoorNow() && !D5.userData.gone && Math.hypot(nw.x - doorAt.nx, nw.z - doorAt.nz) < 1.9;
  function tryF(){
    if (mode !== 'naiwa' || gx.paused || driving) return false;
    if (R.in){ if (ND.on || R.go || END.on || CS.on) return true; if (RG.on){ if (RG.t > .5) fireWater(undefined, TOUCH); return true; } const n = nearest(); if (n === 'exit') leave(); else if (n === 'ray'){ if (canTalk()) talk(); else if (say.on && say.t > .9 && RAY.st !== 'point') say.t = say.len; } else if (n === 'noodle'){ if (!say.on || RAY.st === 'play') startHold(); } else if (n === 'knob') setGrav((R.grav + 1) % 3); else if (n === 'box') openBox(); else if (n === 'range') rangeStart(); else if (n === 'gift') caseOpen(); return true; }
    if (R.opening > 0) return true; if (!atDoor()) return false; const w = busyWhy(); if (w){ toast('Ray', w, 2000); return true; } knock(); return true;
  }
  if (typeof roomTryF === 'function'){ const base = roomTryF; roomTryF = function(){ return tryF() || base(); }; } else window.roomTryF = tryF;

  const pr = (t, k) => TOUCH ? `点「${t}」` : '按 F ' + (k || t);
  function update(dt){
    R.prompt = ''; R.t += dt;
    if (!R.in){
      outside(dt); if (R.knockT > 0 && (R.knockT -= dt) <= 0) R.knock = 0;
      if (R.opening > 0){ R.opening -= dt; if (R.opening <= 0){ if (driving || mode !== 'naiwa' || busyWhy()) fadeIn(); else { enter(); R.veil = 3; } } return; }
      const d = atDoor(); setF(d ? '敲门' : ''); if (d) R.prompt = R.knock === 1 ? '里面有人在敲键盘' : R.knock === 2 ? '「等下，最后一把……」' : pr('敲门'); return;
    }
    if (driving){ setF(''); return; }
    skyHold(); R.thud = Math.max(0, (R.thud || 0) - dt); R.shake = Math.max(0, R.shake - dt);
    if (R.late && (R.late.t -= dt) <= 0){ const f = R.late.fn; R.late = null; f(); }
    for (const f of FLO) floTick(f, dt); MC.knob.rotation.z += (GM[R.grav].a - MC.knob.rotation.z) * Math.min(1, dt * 12);
    lights(dt); game.acc = (game.acc || 0) + dt; if (game.acc > (XQ.tier ? .09 : .15)){ gameDraw(game.acc); game.acc = 0; }
    document.body.classList.toggle('ray-busy', RG.on || ND.on || CS.on || !!R.shot); noodleTick(dt); boxTick(dt); rangeTick(dt); endTick(dt); giftTick(dt); caseTick(dt); sayTick(dt); rayTick(dt);
    /* walking off ends the close-up */
    const mv = Math.hypot(joy.x, joy.y) > .3 || keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight; if (mv && !ND.on && !R.go && !END.on && !RG.on && R.shot && !(RAY.st !== 'play' && RAY.t < .6)) R.shot = null;
    const n = R.near = ND.on || R.go || RG.on || END.on || CS.on ? null : nearest(); let l = '';
    if (n === 'exit'){ l = '出门'; R.prompt = pr('出门'); } else if (n === 'ray'){ l = '说话'; if (canTalk()) R.prompt = TOUCH ? '点「说话」叫 Ray' : '按 F 跟 Ray 说话'; } else if (n === 'noodle'){ l = '拆'; R.prompt = TOUCH ? '按住「拆」拆泡面' : '按住 F 拆泡面'; } else if (n === 'knob'){ l = '拧'; R.prompt = `${pr('拧', '拧旋钮')} · ${['重力：地球', '重力：月球', '重力：关'][R.grav]}`; } else if (n === 'box'){ l = '打开'; R.prompt = pr('打开', '打开箱子'); } else if (n === 'range'){ l = '打靶'; R.prompt = pr('打靶'); } else if (n === 'gift'){ l = '开箱'; R.prompt = pr('开箱', '打开 Ray 给的箱子'); }
    if (R.shot && n !== 'noodle') R.prompt = ''; setF(ND.on ? '拆' : RG.on ? '开枪' : l || '互动');
  }
  /* the close-ups: laid over the normal camera once it has been placed */
  function frame(dt){
    if (R.veil > 0 && --R.veil === 0) fadeIn();   /* the first frames compile the room's shaders: keep the screen dark until they are drawn */
    if (!R.in || mode !== 'naiwa' || gx.paused || uiHold || driving) return;
    /* the picture stays on the room: near a wall the camera looks a little past 奶娃, towards the middle */
    { const ox = -(nw.x - OX) * .36, oz = -(nw.z - OZ) * .22; camera.position.x += ox; camera.position.z += oz; camLook.x += ox; camLook.z += oz; camera.updateMatrixWorld(); }
    const s = R.shot && SHOT[R.shot], k0 = R.shotK; R.shotK += ((s ? 1 : 0) - R.shotK) * (1 - Math.exp(-dt * (s ? 5.5 : 4.5))); if (!s && R.shotK < .004) R.shotK = 0;
    if (s){ const up = (s.up || deskUp)(), fov = s.fov * PI / 360, need = s.w / 2 / Math.tan(fov) / Math.min(1.5, camera.aspect); _w.set(s.p[0], s.p[1], s.p[2]); _u.set(s.t[0], s.t[1], s.t[2]); if (R.shot === 'win' && camera.aspect < 1){ _w.x -= .62; _u.x -= .62; } /* upright phones: room for his speech bubble */ if (innerHeight < 520 && s.b){ _w.y += .26; _u.y += .26; } /* phones on their side: keep the bubble under the goal bar */ _w.sub(_u); const d = Math.max(_w.length(), need); _w.setLength(d).add(_u); _w.x += OX; _w.z += OZ; _w.y += up; _u.x += OX; _u.z += OZ; _u.y += up; const e = k0 < .02 ? 1 : 1 - Math.exp(-dt * 6);   /* a new close-up starts in place, it does not fly in from the last one */ R.shotP.lerp(_w, e); R.shotT.lerp(_u, e); R.shotF = s.fov; }
    if (R.shotK > 0){ const k = smooth(R.shotK); camera.position.lerp(R.shotP, k); _w.copy(camLook).lerp(R.shotT, k); camera.lookAt(_w); if (camShake > .01){ camera.position.x += (Math.random() - .5) * camShake * .3; camera.position.y += (Math.random() - .5) * camShake * .3; } camera.fov = 60 + (R.shotF - 60) * k; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
    R.eye.copy(camera.position); camK();
  }

  /* ---------- minimap: the plan of the room ---------- */
  function plan(){
    const Sz = mini.width, k = (Sz - 20) / (W2 * 2), X = x => Sz / 2 + x * k, Z = z => Sz / 2 + z * k; mg.fillStyle = '#1b1830'; mg.fillRect(0, 0, Sz, Sz); mg.fillStyle = '#d9b27a'; mg.fillRect(X(-W2), Z(-D2), 9 * k, D2 * 2 * k); mg.fillStyle = '#d6cab8'; mg.fillRect(X(-1), Z(-D2), 11 * k, D2 * 2 * k);
    mg.fillStyle = '#9c7a55'; for (const [x, z, w, d] of [[5.75, -3.65, 1.9, 4.3], [8.78, -3.75, 2.1, 4.2], [9.3, .15, 1, 2.1], [-8.6, -4.0, 2, 3.4], [-3.55, -5.1, 1, 1], [BXP.x, BXP.z, 1.2, 1.2], [-5.1, 1.4, .6, 5]]) mg.fillRect(X(x - w / 2), Z(z - d / 2), w * k, d * k); mg.strokeStyle = '#1f2a33'; mg.lineWidth = 3; mg.strokeRect(X(-W2), Z(-D2), W2 * 2 * k, D2 * 2 * k);
    const dot = (x, z, c, r) => { mg.fillStyle = c; mg.beginPath(); mg.arc(X(x), Z(z), r, 0, 7); mg.fill(); mg.strokeStyle = '#1f2a33'; mg.lineWidth = 2; mg.stroke(); }; dot(W2 - .5, 3.4, '#4fd18b', 6);
    mg.save(); mg.translate(X(nw.x - OX), Z(nw.z - OZ)); mg.rotate(-(nw.h + PI)); mg.fillStyle = '#f2c64a'; mg.strokeStyle = '#1f2a33'; mg.lineWidth = 2.5; mg.beginPath(); mg.moveTo(0, -11); mg.lineTo(7.5, 8); mg.lineTo(0, 4); mg.lineTo(-7.5, 8); mg.closePath(); mg.stroke(); mg.fill(); mg.restore();
  }
  { const base = drawMini; drawMini = function(cx, cz, yaw, o){ if (R.in && mode === 'naiwa') plan(); else base(cx, cz, yaw, o); }; }

  /* ---------- hook into the game loop, the way js/89-house.js does ---------- */
  { const base = Object.assign({}, gx);
    Object.assign(gx, {
      update(dt, px, pz){ base.update(dt, px, pz); update(dt); },
      frame(dt, T){ if (base.frame) base.frame(dt, T); frame(dt); },
      busy(){ return base.busy() || R.in; }, extBusy(){ return base.extBusy() || R.in; }, prompt(){ return R.prompt || base.prompt(); },
      target(){ return R.in ? R.hi ? {x:OX + EXIT.x, z:OZ + EXIT.z, label:'出门'} : {x:OX + RAYAT.x, z:OZ + RAYAT.z, label:'跟 Ray 说话'} : base.target(); },
      onBust(){ if (R.in) leave(true); base.onBust(); },
      leave(){ if (R.in) leave(true); R.opening = R.veil = 0; fade.className = ''; setF(''); base.leave(); }
    }); }

  window.XRay = {state:R, ray:RAY, noodles:ND, say, flo:FLO, door:doorAt, room, sv:SV, box:BX, BOX, range:RG, end:END, gift:GF, cs:CS, lines:{LINES, WIN, FLOAT, RAYD, BLEEP, PAL, SC}, enter, leave, grav:setGrav, talk, win:winG, shots:SHOT, pose:POSE,
    goDoor(){ if (R.in) leave(true); if (driving) leaveCar(); nw.x = doorAt.nx; nw.z = doorAt.nz; nw.y = groundAt(nw.x, nw.z); nw.h = doorAt.h + PI; nw.state = 'idle'; nw.air = false; camYaw = doorAt.h; },
    at(x, z){ nw.x = OX + x; nw.z = OZ + z; }};
})();
