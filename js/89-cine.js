/* XMUM 校园漫游 · 过场动画：开场航班（intro）、想家（homesick）、第 7 章结尾（ending）、第 4 章生日火锅局（birthday）、第 5 章看比赛（f1）、第 3 章图书馆自习（library）
 *
 * 做什么：主线里三段像电影一样的过场（逐镜头的写法见 docs/quests.md「过场动画」）。
 *   通用：上下黑边滑进来、底部大字幕（带名字的对白 / 地点字卡）、屏幕中间的心里独白气泡（斜体、没有名字）、机位插值、
 *   右上角大「跳过」按钮 + Esc / 回车跳过整段，点屏幕 / 空格切到下一个镜头。播放时 body 加 class「cine」把 HUD 全藏起来，电台调小。
 *   开场（约 60 秒）：① 机舱（奶娃坐窗边，小桌板一杯果汁）② 肩后看出舷窗，一排排油棕园，贴窗「哇~~」③ 机外远景，放起落架降落
 *     ④ KLIA 到达大厅，带队老师举「XMUM 新生」小旗 ⑤ 校巴开在高速上，窗外油棕往后掠过，太阳偏西 ⑥ 黑屏淡入南门，镜头落到奶娃身后接上操作。
 *   想家（约 6 秒）：奶娃停下抬头，镜头慢慢往上转，看奶娃航空的客机拖着两道白线飞过（晚上只看得见航行灯），中间浮出一句独白。
 *     用的就是 js/16-ambient.js 里本来就在飞的 naiwaAir，客机不在附近就把它这一趟改到头顶上来，零额外场景。按任意键或点屏幕立刻结束。
 *   结尾（约 45 秒）：和开场对称：到达大厅里举小旗的换成你（穿着你现在的衣服），一只新生东张西望；同一辆大巴，坐窗边「哇~~」的换成他；
 *     最后南门，把他交给小满学姐，客机从头顶飞过，奶娃抬头笑一下。字幕「大一上学期，完。」
 *   大一收尾（约 35 秒，第 8 章之后）：A3 大台阶前大家站成半圈 → 小满「一年前你站在南门」→ 客机飞过，「大一 · 完」「大二见」。
 * 镜头：播放时 gx.paused = true（js/90-main.js 就不跑 updateNaiwaMode，不抢相机，也不会弹暂停面板——那是 gxSetPause 才弹），
 *   在 gx.frame 外面包一层每帧摆相机；结束时 gx.paused 还原成原来的值。js/89-quest.js 看 XCine.busy 让奶娃站住、暂停通知。
 * 场景：机舱 + 油棕园 + 跑道、到达大厅、高速公路三套临时场景都放在地图外（z ≈ −5600，地面 8 km 见方的边外），
 *   换镜头的黑屏里才生成，用完马上从 scene 移除并释放几何、材质、贴图（贴图全用 canvas 画，不加网络请求）。
 *   客机和校巴是游戏里现成模型的 clone（共用几何和材质，不释放）；人机奶娃用 makeNaiwa + nwDress 临时造，播完释放。
 *   这时镜头远裁剪面缩到 1.7 km、天空球缩小（和 js/89-train.js 的 farClip 一样），3 km 外的校园不画。手机和「流畅」不投影。
 * 对外：window.XCine = {
 *   play(id, {onDone}) → bool     id：'intro' | 'ending' | 'birthday'（LY 宿舍寝室里的生日火锅局，约 75 秒）| 'f1'（二园看台看比赛、发誓当车手，约 45 秒）| 'library'（A3 图书馆自习一整天，大窗外粉红色的夕阳，约 40 秒）。开始了返回 true；播完或跳过都调一次 onDone
 *   homesick(line, {night, onDone})  想家，line 是独白
 *   planeNear(x, z) → bool        客机现在是否在 (x, z) 头顶附近（水平 < 180 米、正在飞）
 *   summonPlane()                 让客机下一趟在 10–40 秒内从玩家头顶附近飞过
 *   skip()                        立刻结束正在播的过场
 *   get busy()                    正在播过场
 * }
 * 测试：离线页 /test/offline.html 进奶娃模式后在控制台 XCine.play('intro', {onDone:() => console.log('done')})、XCine.homesick('……我想家了。', {})、
 *   XCine.play('ending', {})、XCine.skip()；XCine.shot(3) 跳到第几个镜头（0 起），XCine.state 看现在播到哪。新存档进奶娃模式时 js/89-quest.js 会自己播开场。 */
'use strict';
(() => {
  if (typeof THREE === 'undefined' || typeof gx === 'undefined' || typeof scene === 'undefined') return;
  const g = (f, d) => { try { return f(); } catch(e){ return d; } };
  const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const clamp01 = t => Math.max(0, Math.min(1, t));
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const LOWQ = () => typeof XQ !== 'undefined' && XQ.tier === 0;
  const SHADOW = () => !TOUCH && !LOWQ();
  const FONT = '"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif';
  const AIR = () => typeof naiwaAir !== 'undefined' ? naiwaAir : null;

  /* ================= 界面：黑边、字幕、独白、字卡、跳过 ================= */
  { const st = document.createElement('style'); st.textContent = `
.cine-bar{position:fixed;left:0;right:0;height:var(--cine-bar);background:#000;z-index:40;transform:translateY(-101%);transition:transform .6s cubic-bezier(.2,.7,.2,1);pointer-events:none}
.cine-bar.b{top:auto;bottom:0;transform:translateY(101%)}
.cine-bar.t{top:0}
:root{--cine-bar:min(12vh,96px)}
body.cine .cine-bar{transform:none}
#cine-hit{position:fixed;inset:0;z-index:39;display:none;touch-action:none;-webkit-tap-highlight-color:transparent}
body.cine #cine-hit{display:block}
#cine-fade{position:fixed;inset:0;z-index:43;background:#000;opacity:0;pointer-events:none;transition:opacity .38s}
#cine-skip{position:fixed;z-index:44;right:calc(var(--safe-r, 0px) + 14px);top:calc(var(--safe-t, 0px) + max(8px, (var(--cine-bar) - 48px) / 2));min-height:48px;min-width:96px;padding:8px 20px;
  border-radius:999px;border:1px solid rgba(255,255,255,.45);background:rgba(28,24,36,.82);color:#fff;font:inherit;font-size:17px;font-weight:800;letter-spacing:.06em;cursor:pointer;
  touch-action:manipulation;display:none}
body.cine #cine-skip.on{display:block}
#cine-skip:active{background:rgba(70,60,90,.9)}
#cine-sub{position:fixed;z-index:41;left:50%;bottom:calc(var(--cine-bar) + var(--safe-b, 0px) + 12px);transform:translate(-50%,8px);width:max-content;max-width:min(92vw,880px);box-sizing:border-box;
  padding:10px 20px 12px;border-radius:14px;background:rgba(10,10,14,.62);color:#fff;text-align:center;font-family:${FONT};font-size:clamp(18px,4.4vw,27px);line-height:1.45;font-weight:600;
  text-shadow:0 2px 6px rgba(0,0,0,.6);opacity:0;transition:opacity .3s,transform .3s;pointer-events:none}
#cine-sub.on{opacity:1;transform:translate(-50%,0)}
#cine-sub b{display:block;font-size:.66em;color:#ffd23a;letter-spacing:.08em;margin-bottom:2px}
#cine-sub.cap{background:none;font-family:var(--display, ${FONT});font-weight:800;letter-spacing:.08em;font-size:clamp(17px,4vw,25px);color:#fff6dc}
#cine-sub.cap small{display:block;font-size:.6em;font-weight:600;letter-spacing:.12em;color:#d8cfb8;margin-top:2px}
#cine-think{position:fixed;z-index:41;left:50%;top:40%;transform:translate(-50%,-50%) scale(.94);width:max-content;max-width:min(84vw,640px);box-sizing:border-box;padding:16px 28px;border-radius:40px;
  background:rgba(255,253,246,.9);color:#3a3324;font-family:${FONT};font-style:italic;font-size:clamp(20px,5vw,30px);line-height:1.5;text-align:center;box-shadow:0 10px 34px rgba(0,0,0,.28);
  opacity:0;transition:opacity .5s,transform .5s;pointer-events:none}
#cine-think::before,#cine-think::after{content:'';position:absolute;border-radius:50%;background:rgba(255,253,246,.9)}
#cine-think::before{width:18px;height:18px;left:22%;bottom:-24px}
#cine-think::after{width:10px;height:10px;left:18%;bottom:-40px}
#cine-think.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
#cine-title{position:fixed;z-index:42;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;color:#fff;font-family:var(--display, ${FONT});font-weight:900;
  font-size:clamp(34px,9vw,72px);letter-spacing:.12em;text-shadow:0 4px 24px rgba(0,0,0,.55);opacity:0;transition:opacity 1.2s;pointer-events:none}
#cine-title.on{opacity:1}
body.cine #labels{display:none!important}
body.cine > *:not(canvas):not(.cine-ui):not(script):not(style):not(dialog):not(#title):not(#err){visibility:hidden!important}
@media (prefers-reduced-motion: reduce){ .cine-bar,#cine-sub,#cine-think,#cine-title{transition:opacity .2s} }
@media (max-height: 420px){ :root{--cine-bar:min(10vh,52px)} #cine-sub{font-size:clamp(16px,3.2vw,22px);padding:6px 16px 8px} #cine-think{font-size:clamp(18px,3.6vw,26px);padding:10px 22px;top:calc(var(--cine-bar) + 12px);transform:translate(-50%,0) scale(.94)} #cine-think.on{transform:translate(-50%,0) scale(1)} }
`; document.head.appendChild(st); }
  const el = (tag, id, cls) => { const e = document.createElement(tag); if (id) e.id = id; e.className = 'cine-ui' + (cls ? ' ' + cls : ''); document.body.appendChild(e); return e; };
  const barT = el('div', '', 'cine-bar t'), barB = el('div', '', 'cine-bar b');
  const hitEl = el('div', 'cine-hit'), fadeEl = el('div', 'cine-fade'), subEl = el('div', 'cine-sub'), thinkEl = el('div', 'cine-think'), titleEl = el('div', 'cine-title');
  const skipEl = el('button', 'cine-skip'); skipEl.type = 'button'; skipEl.textContent = '跳过 ›'; skipEl.setAttribute('aria-label', '跳过过场');
  subEl.setAttribute('aria-live', 'polite'); thinkEl.setAttribute('aria-live', 'polite');
  const fade = k => { fadeEl.style.opacity = String(k); };
  /* text timers run on the cutscene's own clock (advanced in the frame), so a slow frame never cuts a line short */
  const UI = {clock:0, sub:0, think:0};
  function uiTick(dt){
    UI.clock += dt;
    if (UI.sub && UI.clock >= UI.sub){ UI.sub = 0; subEl.classList.remove('on'); }
    if (UI.think && UI.clock >= UI.think){ UI.think = 0; thinkEl.classList.remove('on'); }
  }
  function sub(text, who, ms, cap){
    subEl.classList.toggle('cap', !!cap);
    subEl.innerHTML = ''; if (who){ const b = document.createElement('b'); b.textContent = who; subEl.append(b); }
    const parts = String(text).split('\n'); subEl.append(parts[0]); if (parts[1]){ const s = document.createElement('small'); s.textContent = parts[1]; subEl.append(s); }
    subEl.classList.add('on'); UI.sub = UI.clock + (ms || 3200) / 1000;
  }
  const cap = (text, ms) => sub(text, null, ms || 3400, true);
  function think(text, ms){ thinkEl.textContent = text; thinkEl.classList.add('on'); UI.think = UI.clock + (ms || 3000) / 1000; }
  function clearText(){ UI.sub = UI.think = 0; subEl.classList.remove('on'); thinkEl.classList.remove('on'); titleEl.classList.remove('on'); }

  /* ================= 小工具：释放、贴图、kit ================= */
  /* free a group: geometries and materials (not the shared ones: userData.shared subtrees are clones of game models,
     geometry / material .keep or userData.keep are caches), and only textures this file drew (cineMine) */
  function free(root){
    if (!root) return;
    if (root.parent) root.parent.remove(root);
    const walk = o => {
      if (o.userData && o.userData.shared) return;
      if (o.geometry && !o.geometry.keep && !(o.geometry.userData && o.geometry.userData.keep)) o.geometry.dispose();
      for (const m of o.material ? [].concat(o.material) : []){
        if (m.keep || (m.userData && m.userData.keep)) continue;
        for (const k of ['map', 'alphaMap', 'emissiveMap']) if (m[k] && m[k].cineMine) m[k].dispose();
        m.dispose();
      }
      for (const c of o.children) walk(c);
    };
    walk(root);
  }
  function canvasTex(w, h, draw, rep){
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv); t.cineMine = true; t.anisotropy = typeof ANISO !== 'undefined' ? ANISO : 1;
    if (rep){ t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  }
  const K = () => window.XTrain && XTrain.kit;
  const kitMesh = (b, o) => { const m = new THREE.Mesh(K().kGeo(b), new THREE.MeshStandardMaterial(Object.assign({vertexColors:true, roughness:.75}, o || {}))); return m; };
  /* js/98-perf.js adopts new scene meshes (merges still ones, splits big ones): our short-lived sets and actors stay out of that */
  const mine = o => { o.userData.xp = true; return o; };
  const shareAll = root => { root.traverse(o => { o.userData.shared = true; }); return root; };

  /* ================= 人机奶娃：临时造、摆姿势 ================= */
  /* A = {N, x, y, z, h, sit, to, sp, wph, look, up, smile, laughT, flag, wave, talk, yaw0, roll0, tt} — numbers in metres / radians */
  function actor(look, parent){
    const lk = Object.assign(wdLookSafe(null), look || {});
    const N = makeNaiwa(lk.shape || 'std');
    g(() => nwDress(N, lk, {shadow:SHADOW()}));
    N.root.traverse(o => { if (o.isMesh){ o.castShadow = SHADOW(); o.receiveShadow = false; } });
    mine(N.root); (parent || scene).add(N.root);
    return {N, x:0, y:0, z:0, h:0, sit:false, to:null, sp:2.4, wph:Math.random() * 6, look:0, up:0, smile:0, laughT:null, flag:null, wave:0, talk:0, yaw0:0, roll0:0, tt:Math.random() * 4};
  }
  const wdLookSafe = l => typeof wdLook === 'function' ? wdLook(l) : {};
  function actorFree(A){ if (!A) return; if (A.flag) A.flag = null; if (A.bag){ free(A.bag); A.bag = null; } free(A.N.root); }
  function place(A, x, y, z, h){ A.x = x; A.y = y; A.z = z; if (h != null) A.h = h; A.to = null; }
  const walkTo = (A, x, z, sp) => { A.to = [x, z]; A.sp = sp || 2.4; };
  /* the 「XMUM 新生」 flag on a pole in the raised right hand (body units: the pole stands where the hand ends up) */
  let flagTex = null;
  function giveFlag(A){
    if (!flagTex) flagTex = canvasTex(256, 144, (c, w, h) => {
      c.fillStyle = '#1d4f9a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd23a'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#ffd23a'; c.font = `900 50px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('XMUM', w / 2, 48);
      c.fillStyle = '#ffffff'; c.font = `800 40px ${FONT}`; c.fillText('新生', w / 2, 102);
    });
    const gr = new THREE.Group(), pm = new THREE.MeshStandardMaterial({color:'#c9ccd0', metalness:.5, roughness:.4});
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 1.9, 6), pm); pole.position.y = 2.1; gr.add(pole);
    const fm = new THREE.MeshStandardMaterial({map:flagTex, roughness:.8});
    const cloth = new THREE.Group(); cloth.position.set(0, 2.78, 0); gr.add(cloth);
    for (const s of [1, -1]){ const p = new THREE.Mesh(new THREE.PlaneGeometry(.78, .44), fm); p.position.x = -.4; if (s < 0) p.rotation.y = Math.PI; cloth.add(p); }
    gr.position.set(-.47, 0, .05); A.N.body.add(gr); A.flag = cloth;
  }
  const REST = typeof NW_REST !== 'undefined' ? NW_REST : {sx:-.32, sz:.36, ex:-1.22, ez:-.32};
  const SIT_DROP = typeof NW_SIT_DROP !== 'undefined' ? NW_SIT_DROP : .47;
  /* A.live: the movement the player's own 奶娃 has (nwMove / nwSoften, js/30-naiwa.js): speeds up and slows down, weight, a soft body.
     On top of it: up (looks up), yaw (looks aside), wave, flag, pull (a case behind the right hand), talk, laughT */
  const _lq = {}, STILL = {hy:0, hp:0, hr:0, bx:0, by:0, bz:0};
  function live(A, dt){
    const N = A.N, m = A.mv || (A.mv = nwNewMove()); A.tt += dt; let want = 0, dist = 0;
    if (A.to){ const dx = A.to[0] - A.x, dz = A.to[1] - A.z; dist = Math.hypot(dx, dz);
      if (dist < .06) A.to = null;
      else { want = Math.min(A.sp, Math.max(.5, dist * 2.2)); const h = Math.atan2(dx, dz); A.h += Math.atan2(Math.sin(h - A.h), Math.cos(h - A.h)) * Math.min(1, dt * 6); } }
    A.v = (A.v || 0) + (want - (A.v || 0)) * Math.min(1, dt * 7); if (A.to){ const s = Math.min(dist, A.v * dt); A.x += (A.to[0] - A.x) / dist * s; A.z += (A.to[1] - A.z) / dist * s; }
    else if (A.v < .4){ A.v = 0; if (A.face != null) A.h += Math.atan2(Math.sin(A.face - A.h), Math.cos(A.face - A.h)) * Math.min(1, dt * 4.5); }
    if (A.v > .3) A.wph += dt * (3.2 + A.v * 1.9);
    N.root.position.set(A.x, A.y - .05, A.z); N.root.rotation.y = A.h;
    const q = _lq, lt = A.laughT != null ? A.tt - A.laughT : -1; if (lt > 2.2) A.laughT = null;
    q.st = lt >= 0 && lt <= 2.2 ? 'laugh' : 'idle'; q.t = Math.max(0, lt); q.h = A.h; q.spd = A.v; q.walkT = A.wph; q.air = false; q.y = A.y; q.vy = 0; q.spin = q.steer = q.up = 0; q.bike = false; q.plain = false;
    const d = nwMove(N, m, q, dt, A.tt + 7), [aL, aR] = N.arms, [eL, eR] = N.elbows, k = (n, to, r) => { A[n] = (A[n] || 0) + (to - (A[n] || 0)) * Math.min(1, dt * (r || 6)); return A[n]; };
    const put = (o, x, y, z, w) => { o.rotation.x += (x - o.rotation.x) * w; o.rotation.y += (y - o.rotation.y) * w; o.rotation.z += (z - o.rotation.z) * w; };
    const pl = k('_pl', A.pull ? 1 : 0), wv = k('_wv', A.wave ? 1 : 0), up = k('_up', A.up || 0, 3.2), yw = k('_yw', A.yaw || 0, 3.5);
    if (pl > .01){ put(aR, .5 + .05 * Math.sin(A.wph), 0, -.4, pl); put(eR, -.16, 0, .1, pl); }
    if (A.flag){ put(aR, 0, 0, -2.74 - Math.sin(A.tt * 2.2) * .07, 1); put(eR, -.12, 0, 0, 1); A.flag.rotation.y = Math.sin(A.tt * 3) * .22; }
    if (wv > .01){ put(aL, .1, 0, 2.35, wv); put(eL, -.2, 0, .35 + Math.sin(A.tt * 9) * .5, wv); }
    if (A.talk > 0){ A.talk -= dt; N.mouth.scale.y = Math.max(N.mouth.scale.y, .02 + Math.abs(Math.sin(A.tt * 12)) * .05); d.hp += Math.sin(A.tt * 6) * .05; }
    if (up > .01){ N.body.rotation.x -= .1 * up; d.hp -= .42 * up; N.mouth.scale.y = Math.max(N.mouth.scale.y, .05 * up); }
    d.hy += yw; nwSoften(N, TOUCH && A.extra ? STILL : d);   /* phones: the soft body only for the two who matter */
    /* the case rolls after the hand and swings wide in turns */
    if (A.bag){ const hx = A.x - Math.sin(A.h) * .75 + Math.cos(A.h) * -.55, hz = A.z - Math.cos(A.h) * .75 - Math.sin(A.h) * -.55, b = A.bag; if (b.userData.x == null){ b.userData.x = hx - Math.sin(A.h) * .8; b.userData.z = hz - Math.cos(A.h) * .8; }
      let bx = b.userData.x - hx, bz = b.userData.z - hz; const l = Math.hypot(bx, bz) || 1; bx = b.userData.x = hx + bx / l * .8; bz = b.userData.z = hz + bz / l * .8; b.position.set(bx, 0, bz); b.rotation.set(.5, Math.atan2(hx - bx, hz - bz), 0, 'YXZ'); }
  }
  function pose(A, dt){
    if (A.live) return live(A, dt);
    const N = A.N, T = performance.now() / 1000; A.tt += dt;
    /* walking to a spot */
    let moving = false;
    if (A.to){
      const dx = A.to[0] - A.x, dz = A.to[1] - A.z, d = Math.hypot(dx, dz);
      if (d < .05){ A.to = null; }
      else { const s = Math.min(d, A.sp * dt); A.x += dx / d * s; A.z += dz / d * s; const h = Math.atan2(dx, dz); A.h += Math.atan2(Math.sin(h - A.h), Math.cos(h - A.h)) * Math.min(1, dt * 8); moving = true; A.wph += dt * A.sp * 3.4; }
    }
    if (A.face != null && !moving){ A.h += Math.atan2(Math.sin(A.face - A.h), Math.cos(A.face - A.h)) * Math.min(1, dt * 5); }
    N.root.position.set(A.x, A.y, A.z); N.root.rotation.y = A.h;
    let lean = 0, roll = A.roll0 || 0, yaw = A.yaw0 || 0, lift = 0, bob = 0, mouth = .018, eye = 1, lLx = 0, lRx = 0;
    const L = Object.assign({}, REST), R = Object.assign({}, REST);
    if (A.sit){ lift = -SIT_DROP; lLx = lRx = -1.4; L.sx = R.sx = -.75; L.sz = R.sz = .22; L.ex = R.ex = -.75; L.ez = R.ez = -.3; }
    else if (moving){ const w = A.wph; roll += Math.sin(w) * .08; lLx = Math.sin(w) * .55; lRx = -lLx; L.sx = -.25 - Math.sin(w) * .35; R.sx = -.25 + Math.sin(w) * .35; L.sz = R.sz = .5; L.ex = R.ex = -.8; L.ez = R.ez = -.1; bob = Math.abs(Math.sin(w)) * .05; }
    else { bob = Math.sin(A.tt * 2) * .006; L.ex += Math.sin(A.tt * 2) * .03; R.ex += Math.sin(A.tt * 2) * .03; }
    if (A.look) yaw += Math.sin(A.tt * 1.7) * .8 * A.look + Math.sin(A.tt * 3.1) * .12 * A.look;
    if (A.up) lean -= .34 * A.up;
    if (A.laughT != null){
      const t = A.tt - A.laughT, k = clamp01(t / .3) * (t > 2.4 ? Math.max(0, 1 - (t - 2.4) / .4) : 1);
      if (k > 0){ lean -= .28 * k; L.ex = REST.ex + Math.sin(T * 9) * .22 * k; R.ex = REST.ex - Math.sin(T * 9) * .22 * k; L.sx = R.sx = REST.sx - .05 * k; mouth = .018 + k * (.06 + Math.abs(Math.sin(T * 11)) * .07); roll += Math.sin(T * 17) * .05 * k; }
      else if (t > 3) A.laughT = null;
    }
    if (A.flag){ R.sx = 0; R.sz = 2.74 + Math.sin(A.tt * 2.2) * .05; R.ex = -.12; R.ez = 0; A.flag.rotation.y = Math.sin(A.tt * 3) * .22; }
    else if (A.wave){ const w = A.wave; R.sx = REST.sx - w * .1; R.sz = REST.sz + w * 1.85; R.ex = REST.ex + w * (.6 + Math.sin(A.tt * 9) * .45); R.ez = -.32; }
    if (A.talk > 0){ A.talk -= dt; mouth = Math.max(mouth, .02 + Math.abs(Math.sin(A.tt * 12)) * .05); }
    if (A.smile){ mouth = Math.max(mouth, .018 + .035 * A.smile); eye = 1 - .5 * A.smile; }
    const blink = ((A.tt + 1.3) % 3.7) < .12 ? .1 : 1;
    N.body.rotation.set(lean, yaw, roll); N.body.position.y = lift + bob;
    N.mouth.scale.y = Math.max(.018, mouth * .9); N.eyes[0].scale.y = N.eyes[1].scale.y = blink * eye;
    const [aL, aR] = N.arms, [eL, eR] = N.elbows || [], [lL, lR] = N.legs;
    aL.rotation.set(L.sx, 0, L.sz); aR.rotation.set(R.sx, 0, -R.sz);
    if (eL){ eL.rotation.set(L.ex, 0, L.ez); eR.rotation.set(R.ex, 0, -R.ez); }
    lL.rotation.set(lLx, 0, 0); lR.rotation.set(lRx, 0, 0);
  }

  /* ================= 灯光：临时场景用自己的天色（白天 / 偏西的太阳），真实世界的镜头还原 ================= */
  function preset(a, b, k, o){
    const p = {}; for (const f of P3_COL) p[f] = a[f].clone().lerp(b[f], k); for (const f of P3_NUM) p[f] = a[f] + (b[f] - a[f]) * k;
    p.d = a.d.clone().lerp(b.d, k).normalize(); return Object.assign(p, o || {});
  }
  const SKY = {};
  function skies(){
    if (SKY.fly) return SKY;
    SKY.fly = preset(P3.day, P3.day, 0, {fn:650, ff:1550, win:0, lamp:0, stars:0, moon:0});
    SKY.hall = preset(P3.day, P3.day, 0, {fn:650, ff:1550, win:0, lamp:0, stars:0, moon:0, hi:.85, si:.75});
    SKY.west = preset(P3.day, P3.dusk, .55, {fn:420, ff:1350, win:0, lamp:0, stars:0, moon:0, glow:1.3}); SKY.west.d = V(-.85, .42, -.3).normalize();
    return SKY;
  }
  const WORLD = {on:false, tgt:null, rain:0, rainT:0, far:0, sky:1, fov:60, light:null};
  function lightSet(p){
    if (WORLD.light === p) return; WORLD.light = p;
    if (p){ tgt = p; wx.target = 0; wx.rain = 0; } else { tgt = WORLD.tgt || tgt; wx.target = WORLD.rainT; wx.rain = WORLD.rain; }
    applyTime(1);
  }
  /* far away (the sets at z −5600): clip at 1.7 km and shrink the sky inside it, so the campus 5 km behind is not drawn */
  function farSet(on){
    if (on){ camera.far = 1700; if (typeof sky !== 'undefined') sky.scale.setScalar(.3); }
    else { camera.far = WORLD.far; if (typeof sky !== 'undefined') sky.scale.setScalar(WORLD.sky); }
    camera.updateProjectionMatrix();
  }
  function worldSave(){
    Object.assign(WORLD, {on:true, tgt, rain:wx.rain, rainT:wx.target, far:camera.far, sky:typeof sky !== 'undefined' ? sky.scale.x : 1, fov:camera.fov, light:null});
  }
  function worldRestore(){
    if (!WORLD.on) return; WORLD.on = false;
    lightSet(null); farSet(false); camera.fov = WORLD.fov || 60; camera.updateProjectionMatrix();
  }
  /* the radio (and any car radios round you) a lot quieter while a cutscene plays */
  const RADIO = {vol:null};
  function radioDuck(on){
    const R = g(() => XRadio.state, null); if (!R) return;
    if (on){ if (RADIO.vol == null){ RADIO.vol = R.vol; R.vol = R.vol * .25; } }
    else if (RADIO.vol != null){ if (Math.abs(R.vol - RADIO.vol * .25) < 1e-6) R.vol = RADIO.vol; RADIO.vol = null; }
  }

  /* ================= 临时场景一：机舱 + 油棕园 + 跑道（开场 ①②③） ================= */
  const FX = 0, FZ = -5600, CAB_Y = 260;
  const SETS = {};
  function buildFly(){
    const gr = mine(new THREE.Group()); scene.add(gr); const S = {gr};
    /* the plantation from the air: rows of palm crowns painted on a tile, repeated over 4 km (the fog hides the edge) */
    const field = canvasTex(256, 256, (c, w) => {
      c.fillStyle = '#7a7a44'; c.fillRect(0, 0, w, w); const r = mkRng(55);
      for (let i = 0; i < 260; i++){ c.fillStyle = r() < .5 ? 'rgba(90,70,40,.25)' : 'rgba(120,140,70,.22)'; c.fillRect(r() * w, r() * w, 3, 3); }
      for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++){
        const x = (i + (j % 2) * .5) * w / 6 + 4, y = j * w / 6 + 20;
        c.fillStyle = '#2f5a24'; c.beginPath(); for (let k = 0; k < 9; k++){ const a = k / 9 * 6.283, rr = k % 2 ? 9 : 17; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.fill();
        c.fillStyle = '#4c7e33'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
      }
      c.fillStyle = '#8f7a55'; c.fillRect(0, 0, w, 3);
    }, [4000 / 60, 4000 / 60]);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({map:field, roughness:.95}));
    fl.rotation.x = -Math.PI / 2; fl.position.set(FX, 0, FZ); fl.receiveShadow = false; gr.add(fl);
    /* estate roads every 400 m, a runway with markings along x through the middle */
    const b = K().KB();
    for (let k = -5; k <= 5; k++){ K().kFlat(b, FX - 2000, FZ + k * 400 - 3, FX + 2000, FZ + k * 400 + 3, .08, '#9a8257'); K().kFlat(b, FX + k * 400 - 3, FZ - 2000, FX + k * 400 + 3, FZ + 2000, .08, '#9a8257'); }
    K().kFlat(b, FX - 700, FZ - 70, FX + 1500, FZ + 70, .1, '#5f7a3c');
    K().kFlat(b, FX - 600, FZ - 24, FX + 1400, FZ + 24, .16, '#3e4146');
    for (let x = FX - 560; x < FX + 1380; x += 50) K().kFlat(b, x, FZ - .5, x + 28, FZ + .5, .22, '#f1efe8');
    for (const s of [-1, 1]) K().kFlat(b, FX - 600, FZ + s * 22 - .4, FX + 1400, FZ + s * 22 + .4, .22, '#f1efe8');
    for (let k = 0; k < 8; k++){ const z = FZ - 19 + k * 5.3; K().kFlat(b, FX - 590, z, FX - 560, z + 2.4, .22, '#f1efe8'); }
    for (const x of [FX - 340, FX + 1150]) for (const s of [-1, 1]) K().kFlat(b, x, FZ + s * 9 - 2.5, x + 45, FZ + s * 9 + 2.5, .22, '#f1efe8');
    gr.add(kitMesh(b, {roughness:.9}));
    /* real 3D palms (the same tree as the estate outside campus) in rows along both sides of the runway */
    if (typeof oilPalmGeo !== 'undefined'){
      oilPalmGeo.userData.keep = true;
      const sp = LOWQ() ? 19 : TOUCH ? 16 : 14, pts = [], r = mkRng(77);
      for (const s of [-1, 1]) for (let z = 80; z < 300; z += 12) for (let x = FX - 900 + ((z / 12) % 2) * sp / 2; x < FX + 900; x += sp) if (r() < .94 && !(s < 0 && z < 168 && x > FX - 90 && x < FX + 580)) pts.push([x + (r() - .5) * 2, FZ + s * z + (r() - .5) * 2, .85 + r() * .35, r() * 6.28]);
      const im = new THREE.InstancedMesh(oilPalmGeo, new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.85}), pts.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3();
      pts.forEach(([x, z, s, a], i) => { m4.compose(_a.set(x, 0, z), q.setFromAxisAngle(UP, a), sv.setScalar(s)); im.setMatrixAt(i, m4); });
      im.frustumCulled = false; gr.add(im);
    }
    /* the airport itself, beside the runway, behind the plane as it comes in: a long glass terminal with a white roof, the control tower, a parked fire engine, and lights along both edges */
    {
      const t = K().KB(), bx = (x0, y0, z0, x1, y1, z1, c) => K().kBox(t, FX + x0, y0, FZ + z0, FX + x1, y1, FZ + z1, c, '');
      K().kFlat(t, FX - 640, FZ - 150, FX + 60, FZ - 40, .13, '#55585c');
      bx(-560, 0, -150, -60, 5, -112, '#d9d4c8'); bx(-560, 5, -148, -60, 14, -114, '#3f6f8c'); bx(-564, 13.6, -154, -56, 16, -104, '#f3f0e8');
      for (let x = -560; x <= -60; x += 20) bx(x - .5, 0, -112.4, x + .5, 14, -111, '#f3f0e8');
      for (let x = -520; x < -60; x += 100){ bx(x, 4, -112, x + 5, 8, -84, '#e6e1d5'); bx(x + 1, 0, -86, x + 4, 4, -84, '#8d9298'); }   /* boarding bridges */
      bx(-26, 0, -100, -16, 34, -90, '#e9e4d9'); bx(-30, 34, -104, -12, 36, -86, '#c4502a'); bx(-29, 36, -103, -13, 41, -87, '#2c4a5c'); bx(-31, 41, -105, -11, 42.5, -85, '#f3f0e8'); bx(-21.4, 42.5, -95.4, -20.6, 50, -94.6, '#c4502a');
      bx(-70, 1, -52, -61, 3.6, -49, '#c8302a'); bx(-61, 1, -52, -58, 4.2, -49, '#e8e4da'); bx(-69, .1, -52.2, -59, 1, -48.8, '#1d1e21');
      /* the taxiway the camera stands on, with its yellow line */
      K().kFlat(t, FX - 600, FZ + 25.4, FX + 1390, FZ + 44, .13, '#6d7073'); K().kFlat(t, FX - 600, FZ + 33.6, FX + 1390, FZ + 34.1, .16, '#e8b62c');
      for (let x = -600; x < 1390; x += 12) K().kFlat(t, FX + x, FZ + 25.4, FX + x + .25, FZ + 44, .15, '#5c5f62');
      gr.add(kitMesh(t, {roughness:.8}));
      const lt = K().KB(); for (let x = -580; x < 1380; x += 30) for (const s of [-1, 1]) K().kBox(lt, FX + x - .16, .16, FZ + s * 24.6 - .16, FX + x + .16, .62, FZ + s * 24.6 + .16, '#fff0c4', '');
      gr.add(kitMesh(lt, {emissive:'#ffe9b0', emissiveIntensity:.8}));
    }
    /* low clouds below the cruising cabin, on the window side: they give the view out of the window some depth */
    const cg = [], cr = mkRng(9);
    for (let i = 0; i < 12; i++){ const cx = FX - 950 + i * 110 + cr() * 60, cz = FZ + 90 + cr() * 360, cy = 150 + cr() * 50;
      for (let k = 0; k < 4; k++) cg.push(new THREE.SphereGeometry(14 + cr() * 14, 8, 6).scale(1.6, .55, 1).translate(cx + (k - 1.5) * 18, cy + cr() * 5, cz + (cr() - .5) * 20).toNonIndexed()); }
    const clouds = new THREE.Mesh(geoMerge(cg), new THREE.MeshLambertMaterial({color:'#ffffff', transparent:true, opacity:.88})); gr.add(clouds); S.clouds = clouds;
    S.cabin = buildCabin(); gr.add(S.cabin.gr);
    S.plane = buildPlane(); if (S.plane) gr.add(S.plane.root);
    return S;
  }
  /* the cabin: a short piece of a 奶娃航空 cabin built at 奶娃 size (奶娃 is 2.4 m tall): aisle along x, flying towards +x,
     window seats on the +z side. Local origin: cabin floor in the middle of the aisle. */
  function buildCabin(){
    const gr = new THREE.Group(), b = K().KB(), L = 7.5, W = 3.6, H = 3.5, k = K();
    const NAVY = '#24345a', NAVY2 = '#2e4472', YEL = '#f6c63c';
    k.kQuad(b, [-L, .02, W], [L, .02, W], [L, .02, -W], [-L, .02, -W], '#5e6676');
    k.kQuad(b, [-L, .03, .5], [L, .03, .5], [L, .03, -.5], [-L, .03, -.5], '#8d6f3b');
    /* ceiling, light strip and overhead bins: their own mesh with more light of its own (faces looking down only got the green bounce off the grass) */
    const up = k.KB();
    k.kQuad(up, [-L, H, -W], [L, H, -W], [L, H, W], [-L, H, W], '#8f8d87');
    k.kBox(up, -L, H - .08, -.25, L, H - .03, .25, '#ffffff', '');
    for (const s of [1, -1]){
      /* overhead bins and their yellow lip */
      k.kBox(up, -L, 2.78, s > 0 ? 2.25 : -W, L, H, s > 0 ? W : -2.25, '#8a867e', '');
      k.kBox(b, -L, 2.76, s > 0 ? 2.2 : -2.3, L, 2.84, s > 0 ? 2.3 : -2.2, YEL, '');
      for (let x = -6.25; x < L; x += 2.5){ k.kBox(up, x - .015, 2.86, s * 2.25 - .012, x + .015, H - .02, s * 2.25 + .012, '#3a3833', ''); k.kBox(up, x + 1.05, 2.9, s * 2.25 - .03, x + 1.45, 2.97, s * 2.25 + .03, '#4a4842', '');   /* bin doors and their latches */
        k.kBox(up, x + 1.0, 2.755, s * 2.9 - .16, x + 1.5, 2.79, s * 2.9 + .16, '#4a4842', ''); k.kBox(up, x + 1.18, 2.745, s * 2.9 - .06, x + 1.32, 2.78, s * 2.9 + .06, '#ffffff', ''); }
      /* seats: rows facing +x, two either side of the aisle */
      for (const rx of [-5, -2.5, 0, 2.5, 5]) for (const z of [1.4, 2.65]){
        const zz = s * z, z0 = zz - .5, z1 = zz + .5;
        k.kBox(b, rx - .5, .32, z0, rx + .45, .58, z1, NAVY);
        k.kBox(b, rx - .62, .32, z0, rx - .45, 2.05, z1, NAVY2);
        k.kBox(b, rx - .66, 1.75, z0 + .06, rx - .46, 2.08, z1 - .06, YEL);
        k.kBox(b, rx - .4, 0, zz - .06, rx + .35, .32, zz + .06, '#3b3f48');
        for (const e of [z0, z1]) k.kBox(b, rx - .5, .58, e - .05, rx + .3, .8, e + .05, '#3b4252');
      }
    }
    /* the end walls: the galley curtain behind, a bulkhead with a flight-info screen ahead */
    k.kSign(b, 'x', -L, -W, W, 0, H, 1, null, '#d8d2c6'); k.kSign(b, 'x', L, -W, W, 0, H, -1, null, '#e4ded2');
    const cab = kitMesh(b, {roughness:.7, emissive:'#3a3934', emissiveIntensity:1}); gr.add(cab, kitMesh(up, {roughness:.8, emissive:'#7d7a72', emissiveIntensity:1}));
    /* side walls with oval windows (cut out of a canvas, alpha-tested) */
    const WIN = [-4.2, -1.6, 1.0, 3.5, 6.0];
    const wallTex = canvasTex(1024, 256, (c, w, h) => {
      c.fillStyle = '#f1ece2'; c.fillRect(0, 0, w, h); c.fillStyle = '#e2dccf'; c.fillRect(0, h * .78, w, h * .22);
      c.fillStyle = YEL; c.fillRect(0, h * .74, w, 5);
      c.globalCompositeOperation = 'destination-out';
      for (const x of WIN){ c.beginPath(); c.ellipse((x + L) / (2 * L) * w, h * (1 - 1.95 / H), .44 / (2 * L) * w, .6 / H * h, 0, 0, 7); c.fill(); }
    });
    for (const s of [1, -1]){
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2 * L, H), new THREE.MeshStandardMaterial({map:wallTex, alphaTest:.5, roughness:.7, emissive:'#3a3934', side:THREE.DoubleSide}));
      p.position.set(0, H / 2, s * W); gr.add(p);
    }
    /* window bezels: a flattened ring round each hole, and a shade pulled up */
    const ring = new THREE.TorusGeometry(1, .09, 6, 28).scale(.44, .6, 1), bm = new THREE.MeshStandardMaterial({color:'#d6d0c4', roughness:.5, emissive:'#2a2926'});
    for (const s of [1, -1]) for (const x of WIN){ const m = new THREE.Mesh(ring, bm); m.position.set(x, 1.95, s * (W - .03)); gr.add(m); }
    /* flight-info screen on the bulkhead */
    const scr = canvasTex(512, 256, (c, w, h) => {
      const gd = c.createLinearGradient(0, 0, 0, h); gd.addColorStop(0, '#0d2a52'); gd.addColorStop(1, '#14457a'); c.fillStyle = gd; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#7fb4ff'; c.lineWidth = 4; c.setLineDash([10, 10]); c.beginPath(); c.moveTo(70, 190); c.quadraticCurveTo(250, 40, 440, 150); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#f6c63c'; c.beginPath(); c.arc(360, 108, 12, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.font = `800 30px ${FONT}`; c.fillText('XM 2026 → KUL 吉隆坡', 24, 46); c.font = `600 22px ${FONT}`; c.fillStyle = '#cfe1ff'; c.fillText('还有 25 分钟到达 · 当地 15:40', 24, 236);
    });
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), new THREE.MeshBasicMaterial({map:scr})); sm.position.set(L - .02, 2.35, 0); sm.rotation.y = -Math.PI / 2; gr.add(sm);
    /* the tray table in front of the window seat (row 0, z +2.65) and a cup of orange juice on it */
    const tb = K().KB(); K().kBox(tb, 1.25, .98, 2.2, 1.95, 1.04, 3.1, '#c9c4ba', ''); K().kBox(tb, 1.85, 1.04, 2.2, 1.95, 1.4, 3.1, '#3b3f48', 'ny');
    gr.add(kitMesh(tb, {roughness:.6, emissive:'#2a2926'}));
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.1, .08, .26, 12, 1, true), new THREE.MeshStandardMaterial({color:'#e8f2f6', transparent:true, opacity:.45, roughness:.1, side:THREE.DoubleSide, depthWrite:false}));
    const juice = new THREE.Mesh(new THREE.CylinderGeometry(.088, .075, .18, 12), new THREE.MeshStandardMaterial({color:'#ff9a1f', roughness:.3, emissive:'#5a2a00'}));
    cup.position.set(1.55, 1.17, 2.75); juice.position.set(1.55, 1.13, 2.75); cup.renderOrder = 2; gr.add(juice, cup);
    /* other students on the same flight: heads over the seat backs ahead and across the aisle, one asleep against the window */
    const PG = [], who = (x, z, c, hair, tilt) => {
      const at = g2 => g2.rotateX(tilt || 0).translate(x + .02, .58, z);
      PG.push(geoTint(at(new THREE.SphereGeometry(1, 16, 12).scale(.42, .72, .44).translate(0, .62, 0)), c), geoTint(at(new THREE.SphereGeometry(1, 16, 12).scale(.33, .44, .34).translate(0, 1.42, 0)), c));
      for (const s of [-1, 1]) PG.push(geoTint(at(new THREE.SphereGeometry(.045, 8, 6).translate(.29, 1.5, s * .13)), '#1c1c1e'), geoTint(at(new THREE.SphereGeometry(1, 10, 8).scale(.32, .13, .13).translate(.3, .2, s * .2)), c));
      if (hair) PG.push(geoTint(at(new THREE.SphereGeometry(1, 14, 8, 0, 6.29, 0, 1.45).scale(.36, .38, .37).translate(-.03, 1.55, 0)), hair));
    };
    who(2.5, 2.65, '#f2b8c6', '#2b2622'); who(2.5, -1.4, '#f4f1ea', '#5a3a26'); who(-2.5, 2.65, '#f0a15e', '#2b2622', .14); who(5, 1.4, '#9ed0c4', '#2b2622'); who(-2.5, 1.4, '#f4f1ea', '#2b2622'); who(5, -2.65, '#ffd23a', null);
    gr.add(new THREE.Mesh(geoMerge(PG.map(x => x.index ? x.toNonIndexed() : x)), new THREE.MeshStandardMaterial({vertexColors:true, roughness:.75, emissive:'#2a2926'})));
    /* headrest covers with the airline's stripe, and a magazine in each seat pocket */
    const hb = K().KB(); for (const rx of [-5, -2.5, 0, 2.5, 5]) for (const z of [-2.65, -1.4, 1.4, 2.65]){ K().kBox(hb, rx - .68, 1.2, z - .3, rx - .62, 1.5, z + .3, '#1b2848', ''); K().kBox(hb, rx - .7, 1.32, z - .17, rx - .66, 1.62, z + .1, (rx * 2 + z * 4) % 3 > 0 ? '#f3f0e8' : '#c4502a', ''); }
    gr.add(kitMesh(hb, {roughness:.8, emissive:'#2a2926'}));
    return {gr, seat:[0.02, .58, 2.65]};
  }
  /* the airliner for the landing: a clone of the yellow 奶娃航空 plane (shared geometry and materials) with landing gear of its own */
  function buildPlane(){
    const A = AIR(); if (!A) return null;
    const root = shareAll(A.root.clone()); root.userData.shared = false;
    root.scale.setScalar(1); root.visible = true; root.rotation.order = 'YXZ';
    const ti = A.root.children.indexOf(A.trail); if (ti >= 0) root.children[ti].visible = false;
    for (const c of root.children){ c.visible = c !== root.children[ti]; if (c.geometry && c.geometry.type === 'SphereGeometry' && c.scale) c.scale.setScalar(.6); }
    const gear = new THREE.Group(), gm = new THREE.MeshStandardMaterial({color:'#b7bcc2', metalness:.5, roughness:.4}), wm = new THREE.MeshStandardMaterial({color:'#1d1e21', roughness:.8});
    const strut = new THREE.CylinderGeometry(.16, .16, 2.4, 6).translate(0, -1.2, 0), wheel = new THREE.CylinderGeometry(.62, .62, .5, 12).rotateZ(Math.PI / 2);
    const legs = [];
    for (const [x, z, n] of [[0, 10.5, 1], [3.1, -3.5, 2], [-3.1, -3.5, 2]]){
      const leg = new THREE.Group(); leg.position.set(x, -1.5, z);
      leg.add(new THREE.Mesh(strut, gm));
      for (let i = 0; i < n; i++){ const w = new THREE.Mesh(wheel, wm); w.position.set(n > 1 ? (i ? .34 : -.34) : 0, -2.55, 0); leg.add(w); }
      gear.add(leg); legs.push(leg);
    }
    root.add(gear);
    return {root, legs};
  }

  /* ================= 临时场景二：KLIA 到达大厅（开场 ④、结尾 ①） ================= */
  /* 建在 js/89-hall.js（XHall.build） */
  const HX0 = () => XHall.OX, HZ0 = () => XHall.OZ;

  /* ================= 临时场景三：高速公路上的校巴（开场 ⑤、结尾 ②） ================= */
  const BX = -2600, BZ = -5600, BUS_V = 22;
  function buildBus(){
    const gr = mine(new THREE.Group()); scene.add(gr); const S = {gr, palms:[]};
    const gd = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({color:'#56763a', roughness:.95})); gd.rotation.x = -Math.PI / 2; gd.position.set(BX, 0, BZ); gr.add(gd);
    /* the road: asphalt with lane lines, scrolled by the texture offset so it seems to rush past */
    const rt = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#4a4c50'; c.fillRect(0, 0, w, h); const r = mkRng(3); for (let i = 0; i < 600; i++){ c.fillStyle = r() < .5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.07)'; c.fillRect(r() * w, r() * h, 2, 2); }
      c.fillStyle = '#f2efe6'; c.fillRect(0, 6, w, 4); c.fillRect(0, h - 10, w, 4); c.fillStyle = '#f2c230'; c.fillRect(0, h / 2 - 2, w * .55, 4); }, [3000 / 24, 1]);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(3000, 16), new THREE.MeshStandardMaterial({map:rt, roughness:.9})); road.rotation.x = -Math.PI / 2; road.position.set(BX, .05, BZ); gr.add(road); S.road = rt;
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3), new THREE.MeshStandardMaterial({color:'#9a8a6a', roughness:.95})); sh.rotation.x = -Math.PI / 2; sh.position.set(BX, .04, BZ - 9.4); gr.add(sh);
    /* palms both sides, looping past: near rows on the far side, a gap on the camera side so the camera can stand there */
    if (typeof oilPalmGeo !== 'undefined'){
      oilPalmGeo.userData.keep = true;
      const r = mkRng(808), n = LOWQ() ? 150 : TOUCH ? 220 : 300;
      for (let i = 0; i < n; i++){ const far = i % 3 === 0; S.palms.push({x:BX - 400 + r() * 800, z:BZ + (far ? -(34 + r() * 120) : 12 + r() * 140), s:.85 + r() * .35, a:r() * 6.28}); }
      S.im = new THREE.InstancedMesh(oilPalmGeo, new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.85}), n); S.im.frustumCulled = false; gr.add(S.im);
    }
    /* poles of the road lights on the far verge */
    S.poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12, .16, 9, 6).translate(0, 4.5, 0), new THREE.MeshStandardMaterial({color:'#8e959b', roughness:.5}), 16); S.poles.frustumCulled = false; gr.add(S.poles); S.poleX = 0;
    /* the campus bus: a clone of the one parked on campus (shared geometry), with lighter glass so you can see who sits at the window */
    const src = typeof cars !== 'undefined' ? cars.find(c => c.kind === 'bus') : null;
    if (src){
      const bus = shareAll(src.root.clone()); bus.userData.shared = false; bus.rotation.set(0, Math.PI / 2, 0); bus.position.set(BX, 0, BZ - 3.6);
      const glass = new THREE.MeshStandardMaterial({color:'#9ab8c6', transparent:true, opacity:.28, roughness:.05, metalness:.2, depthWrite:false});
      S.wheels = [];
      /* the clone keeps the parked bus's level of detail: show the parts the distance culling (js/18-gfx.js) may have hidden */
      const so = [], co = []; src.root.traverse(o => so.push(o)); bus.traverse(o => co.push(o));
      co.forEach((o, i) => { if (src.fine && src.fine.includes(so[i])) o.visible = true; });
      bus.traverse(o => { if (!o.isMesh) return; if (typeof glassMat !== 'undefined' && o.material === glassMat){ o.material = glass; o.renderOrder = 2; } if (typeof wheelMat !== 'undefined' && o.material === wheelMat) S.wheels.push(o); });
      bus.children[0].position.set(0, 0, 0); bus.children[0].rotation.set(0, 0, 0);
      /* the shell is solid behind the glass band: cut the band out of it on the camera side (a copy of the paint with clipping
         planes, both faces drawn so the inside of the far wall shows), so 奶娃 at the window can be seen */
      const cutMat = src.paint.clone(); cutMat.side = THREE.DoubleSide; cutMat.clipIntersection = true;
      cutMat.clippingPlanes = [new THREE.Plane(V(0, -1, 0), 1.92), new THREE.Plane(V(0, 1, 0), -2.86), new THREE.Plane(V(0, 0, 1), -(BZ - 3.6)),
        new THREE.Plane(V(-1, 0, 0), BX - 5.1), new THREE.Plane(V(1, 0, 0), -(BX + 4.3))];
      bus.traverse(o => { if (o.isMesh && o.material === src.paint) o.material = cutMat; });
      S.clip = renderer.localClippingEnabled; renderer.localClippingEnabled = true;
      gr.add(bus); S.bus = bus;
      gr.userData.ownMats = [glass, cutMat];
    }
    return S;
  }
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  function busStep(S, dt){
    if (!S) return;
    S.road.offset.x += BUS_V * dt / 24;
    if (S.im){ S.palms.forEach((o, i) => { o.x -= BUS_V * dt; if (o.x < BX - 400) o.x += 800; _m4.compose(_a.set(o.x, 0, o.z), _q.setFromAxisAngle(UP, o.a), _s.setScalar(o.s)); S.im.setMatrixAt(i, _m4); }); S.im.instanceMatrix.needsUpdate = true; }
    S.poleX = (S.poleX - BUS_V * dt) % 50;
    for (let i = 0; i < 16; i++){ _m4.compose(_a.set(BX - 400 + i * 50 + S.poleX + 50, 0, BZ + 10), _q.identity(), _s.setScalar(1)); S.poles.setMatrixAt(i, _m4); } S.poles.instanceMatrix.needsUpdate = true;
    if (S.wheels) for (const w of S.wheels) w.rotation.x += BUS_V / .55 * dt;
    if (S.bus) S.bus.children[0].position.y = Math.sin(performance.now() / 160) * .015;
  }
  /* a bus seat by the window in world space: bus faces +x, its right-hand (+x local) side is the window towards the camera (−z) */
  const busSeat = (side, fwd) => [BX + (fwd || 0), 1.2, BZ - 3.6 - side];

  /* ================= 导演：镜头表、换镜头、跳过 ================= */
  const C = {on:false, kind:'', id:'', shots:null, i:0, t:0, ph:'', ft:0, next:0, onDone:null, done:false, paused:false, nwVis:true, camP:V(0, 0, 0), camT:V(0, 0, 0), cues:null, A:{}, set:{}};
  /* camera: snap or glide to a position and a look-at point */
  function camTo(p, t, k){
    if (k == null || k >= 1){ C.camP.copy(p); C.camT.copy(t); }
    else { C.camP.lerp(p, k); C.camT.lerp(t, k); }
  }
  const camK = (dt, rate) => 1 - Math.exp(-dt * (rate || 3));
  function camApply(){
    if (C.kind === 'film' && C.fov) fov(C.fov);
    camera.position.copy(C.camP); camera.lookAt(C.camT);
    fitShadow(Math.round(C.camT.x / 10) * 10, Math.round(C.camT.z / 10) * 10, 60);
  }
  /* shots are framed for a landscape screen: on a tall phone screen widen the view so about the same width still fits */
  function fov(f){
    C.fov = f; const a = camera.aspect || 1.5, want = 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.45), v = 2 * Math.atan(Math.tan(want / 2) / a) * 180 / Math.PI;
    const ef = a < 1.45 ? Math.min(92, Math.max(f, v)) : f;
    if (Math.abs(camera.fov - ef) > .01){ camera.fov = ef; camera.updateProjectionMatrix(); }
  }
  /* the gameplay camera pose behind 奶娃 (the same maths as updateNaiwaMode), for a seamless hand-back */
  function playPose(outP, outT){
    const tx = nw.x, ty = nw.y + 2.4, tz = nw.z, d = camDist, p = camPitch, cp = Math.cos(p);
    const cx = tx + Math.sin(camYaw) * d * cp, cz = tz + Math.cos(camYaw) * d * cp;
    outP.set(cx, Math.max(.6, g(() => groundAt(cx, cz), 0) + 1, ty + d * Math.sin(p)), cz); outT.set(tx, ty, tz);
  }
  function setActors(){ for (const k in C.A){ const a = C.A[k]; if (a && a.N.root.visible) pose(a, C.dt); } }
  function freeSet(k){ const S = C.set[k]; if (!S) return; for (const a in C.A){ const A = C.A[a]; if (A && A.N.root.parent && isIn(A.N.root, S.gr)) scene.add(A.N.root); }
    if (S.gr.userData.ownMats) S.gr.userData.ownMats.forEach(m => m.dispose());
    if (S.clip != null) renderer.localClippingEnabled = S.clip;
    free(S.gr); C.set[k] = null; }
  const isIn = (o, root) => { for (let p = o.parent; p; p = p.parent) if (p === root) return true; return false; };
  function freeActor(k){ const A = C.A[k]; if (A){ actorFree(A); C.A[k] = null; } }
  function need(k, build){ if (!C.set[k]) C.set[k] = build(); return C.set[k]; }
  function hideActors(){ for (const k in C.A) if (C.A[k]) C.A[k].N.root.visible = false; }
  function show(...ks){ for (const k of ks) if (C.A[k]) C.A[k].N.root.visible = true; }
  /* a set shot: far clip on, the set's own light */
  function inSet(light){ farSet(true); lightSet(light); }
  function inWorld(){ farSet(false); lightSet(null); }

  /* ---------- 开场 ---------- */
  function introShots(o){
    const S = skies(), woke = !!(o && o.woke);   /* woke: the giant dream just ended (js/89-giant-intro.js), the cabin is where he wakes up */
    /* the landing's lens: on an upright phone long at first (or the plane is a dot), wider as it rolls past */
    const LF = t => camera.aspect < 1 ? 19 + 15 * ease((t - 3.8) / 2.6) : 46 - 8 * ease((t - 1) / 5);
    const cabinAt = () => C.set.fly.cabin.gr.position;
    const CL = (x, y, z) => _b.set(x, y, z).add(cabinAt());   /* cabin-local to world */
    return [
      { /* ① 机舱 */ dur:9, fadeIn:1, enter(){
          const F = need('fly', buildFly); F.plane && (F.plane.root.visible = false); F.cabin.gr.visible = true; F.clouds.visible = true;
          F.cabin.gr.position.set(FX - 900, CAB_Y, FZ); C.flyX = FX - 900;
          const P = C.A.me || (C.A.me = actor(g(() => NW.look, null)));
          F.cabin.gr.add(P.N.root); const [sx, sy, sz] = F.cabin.seat; place(P, sx, sy, sz, Math.PI / 2); P.sit = true; P.face = null; P.yaw0 = 0; P.roll0 = 0; hideActors(); show('me');
          inSet(S.fly); fov(52);
          tone('sine', 880, 880, .5, .08); tone('sine', 660, 660, .7, .07, .45);
        },
        cues:woke ? [[.3, () => think('……！', 1300)], [1.8, () => think('原来是做梦……A3 应该还好好的吧？', 3200)], [5.4, () => cap('奶娃航空 XM 2026 · 飞往吉隆坡\nNAIWA AIR · KUL', 3400)]]
          : [[.6, () => cap('奶娃航空 XM 2026 · 飞往吉隆坡\nNAIWA AIR · KUL', 3800)], [5, () => think('第一次一个人出远门……', 3600)]],
        step(t, dt){
          const F = C.set.fly; C.flyX += 55 * dt; F.cabin.gr.position.x = C.flyX;
          const k = ease(t / 9), P = C.A.me; P.yaw0 = -.35 * ease((t - 2) / 2);   /* turns to look out of the window */
          camTo(CL(1.75 - .3 * k, 2.75 - .25 * k, -.7 + 1.0 * k).clone(), CL(.35, 2.0, 2.45).clone());
        } },
      { /* ② 窗外 */ dur:9, cut:true, enter(){ fov(56); },
        cues:[[2.4, () => { const P = C.A.me; P.laughT = P.tt; g(() => sfx.laugh()); sub('哇~~', null, 2600); }], [5.6, () => think('底下一排一排的，都是什么树？', 3200)]],
        step(t, dt){
          const F = C.set.fly; C.flyX += 55 * dt; F.cabin.gr.position.x = C.flyX;
          const P = C.A.me, lean = ease((t - 1.6) / 1.2) * (1 - ease((t - 7) / 1.5));
          P.yaw0 = -.35 - .3 * lean; P.roll0 = .2 * lean; P.z = 2.65 + .2 * lean;
          const k = ease(t / 9);
          camTo(CL(-.75 + .15 * k, 3.1 - .05 * k, .95 + .1 * k).clone(), CL(1.0, 1.75 - .15 * k, 3.6).clone());
        } },
      { /* ③ 降落 */ dur:9, enter(){
          const F = C.set.fly; F.cabin.gr.visible = false; F.clouds.visible = false; hideActors();
          if (F.plane){ F.plane.root.visible = true; F.plane.root.rotation.set(0, Math.PI / 2, 0); }
          C.px = FX - 520; C.pv = 97; fov(LF(0)); C.td = false;
          camTo(V(FX + 175, 1.7, FZ + 27), V(FX - 520, 52, FZ));
          g(() => noise(2.6, .05, 260));
        },
        cues:[[6.2, () => cap('吉隆坡国际机场 KLIA\n当地时间 15:40 · 32°C', 2600)]],
        step(t, dt){
          const F = C.set.fly, P = F.plane; if (!P) return;
          let y;
          if (t < 6.6){ C.px = FX - 520 + 97 * t; y = 4.5 + 47.5 * Math.pow(1 - t / 6.6, 1.6); }
          else { C.pv = Math.max(55, C.pv - 16 * dt); C.px += C.pv * dt; y = 4.5; if (!C.td){ C.td = true; g(() => { noise(1.4, .16, 380); tone('sawtooth', 160, 70, .6, .05); }); } }
          P.root.position.set(C.px, y, FZ); P.root.rotation.x = -(t < 6.6 ? .06 + .05 * ease((t - 4.5) / 2) : Math.max(0, .11 - (t - 6.6) * .12));
          for (const l of P.legs) l.scale.y = .15 + .85 * ease(t / 1.4);
          camTo(V(FX + 175, 1.7, FZ + 27), _a.set(C.px - 6, y - 1 + Math.abs(FX + 175 - C.px) * .045, FZ).clone(), t < .05 ? 1 : camK(dt, 5));
          fov(LF(t));
        } },
      { /* ④ 到达大厅（js/89-hall.js）：一个镜头不切。自动门打开，他拖着箱子出来 → 停住抬头 → 镜头绕到背后，整个大厅出来 → 老师举旗喊人，他跟过去 */ dur:14, enter(){
          freeSet('fly'); const H = need('hall', XHall.build); mine(H.gr); inSet(S.arrive || (S.arrive = XHall.sky(preset, P3.day))); hideActors();
          const at = H.at, T0 = C.A.teacher || (C.A.teacher = actor({skin:'classic', outfit:'shirt', face:'glasses', neck:'badge'}));
          place(T0, at(8)[0], 0, at(0, .5)[1], -2.45); giveFlagOnce(T0); T0.face = -2.45; T0.live = true;
          [{skin:'orange', back:'bag'}, {skin:'pink', head:'buns'}, {skin:'white', face:'glasses', back:'bag'}].forEach((l, i) => { const k = 'f' + i; if (!C.A[k]) C.A[k] = actor(l); });
          const P = C.A.me; scene.add(P.N.root); P.sit = false; P.yaw0 = P.roll0 = 0; P.laughT = null;
          [['me', 0, -23.4, 0], ['f0', 2.4, -28.6, 2], ['f1', 1.3, -32, 7], ['f2', 2.9, -34, 3]].forEach(([k, x, z, c]) => { const A = C.A[k], [wx_, wz_] = at(x, z); place(A, wx_, 0, wz_, 0); A.live = true; A.pull = 1; A.face = null; A.up = A.yaw = 0; A.v = 0; A.extra = k !== 'me';
            if (!A.bag){ const b = A.bag = mine(new THREE.Mesh(XHall.caseGeo(), new THREE.MeshStandardMaterial({color:XHall.CASES[c], vertexColors:true, roughness:.45}))); b.castShadow = SHADOW(); scene.add(b); } A.bag.userData.x = null; });
          show('teacher', 'me', 'f0', 'f1', 'f2');
          const go = at(0, -9.2); walkTo(P, go[0], go[1], 3.7); C.H = H; H.k = 0;
          g(() => { noise(1.1, .05, 900); tone('sine', 1047, 1047, .5, .05, .2); tone('sine', 784, 784, .8, .05, .62); });
        },
        cues:[[1.2, () => cap('KLIA · 到达大厅\nBalai Ketibaan', 2600)],
...[['f0', 6.2, 4.2, 1, 3.7], ['f1', 1.6, -20, .6, 2.6], ['f1', 7, -4.2, 5.2, 3.7], ['f2', 2.6, -21, .9, 2.3], ['f2', 4.6, -8.6, 6.4, 4.1], ['f2', 10.4, 2.7, 9.4, 4.1]].sort((a, b) => a[3] - b[3]).map(([k, x, z, at, sp]) => [at, () => { const p = C.H.at(x, z); walkTo(C.A[k], p[0], p[1], sp); }]),
          [4.3, () => { C.A.me.up = 1; C.A.me.yaw = .5; }], [5.6, () => { C.A.me.yaw = -.45; think('好大……', 2000); }],
          [7.6, () => { C.A.teacher.talk = 3.4; C.A.teacher.wave = 1; sub('XMUM 的新同学到这边集合！大巴在外面等。', '带队老师', 4400); C.A.me.up = 0; C.A.me.yaw = 0; }],
          [8.2, () => { const p = C.H.at(4.6, -1.9); walkTo(C.A.me, p[0], p[1], 3.7); C.A.me.face = .9; C.A.teacher.face = -1.75; for (const k of ['f0', 'f1', 'f2']) C.A[k].face = Math.atan2(HX0() + 8 - C.A[k].x, HZ0() + .5 - C.A[k].z); }]],
        step(t, dt){
          const H = C.H, P = C.A.me; if (!H) return; H.update(dt); H.k += ((t > .75 && t < 9 ? 1 : 0) - H.k) * Math.min(1, dt * 2.6); H.doors(H.k);
          const px = P.x - H.gr.position.x, pz = P.z - H.gr.position.z, turn = ease((t - 3.9) / 3.6), rise = ease((t - 7.9) / 4.9);
          /* round him from the front to behind, by the west; then on with him to the teacher, turning until the sunlit glass is behind the group */
          const mix = (a, b) => a + (b - a) * rise, out = 1 - ease((t - 1.5) / 1.9), a = mix(-.22 * (1 - out) - 2.68 * turn, -1.62), r = mix(6.6 + 1.2 * turn + 3.5 * out, 10), cx = mix(px, 6), cz = mix(Math.max(pz, -15.6 - out), .2), h = mix(1.55 + 1.05 * turn, 2.5);
          const p = V(cx + Math.sin(a) * r, h, cz + Math.cos(a) * r), q = V(mix(px + 2.7 * turn, 7.8), mix(1.75 + 1.1 * turn + 1.05 * out, 2.5), mix(Math.max(pz, -18) + 5.2 * turn, .75));
          camTo(p.add(H.gr.position), q.add(H.gr.position), t < .05 ? 1 : camK(dt, 7)); fov(42 + 12 * turn - 7 * rise);
        } },
      { /* ⑤ 大巴 */ dur:11, enter(){
          freeSet('hall'); C.H = null; for (const k of ['teacher', 'f0', 'f1', 'f2']) freeActor(k); { const P = C.A.me; P.live = false; if (P.bag){ free(P.bag); P.bag = null; } }
          const B = need('bus', buildBus); inSet(S.west); fov(50); hideActors();
          const P = C.A.me; const [x, y, z] = busSeat(.5, .4); B.gr.add(P.N.root); place(P, x, y, z, Math.PI / 2); P.sit = true; P.face = null; P.yaw0 = .55; P.roll0 = 0; show('me');
          g(() => noise(3.5, .03, 180));
        },
        cues:[[.5, () => cap('去学校的路上 · 雪邦\nSepang, Selangor', 3400)], [6.4, () => think('原来那些是油棕树。到处都是。', 3800)]],
        step(t, dt){
          busStep(C.set.bus, dt);
          if (t < 5.4){ const k = ease(t / 5.4); camTo(V(BX + 18 - 8 * k, 4.6 - 1 * k, BZ - 24 + 2 * k), V(BX + 1 - 2 * k, 1.8, BZ - 3.6), t < .05 ? 1 : camK(dt, 3)); }
          else { const k = ease((t - 5.4) / 5.6); camTo(V(BX + 2.6 - 1.2 * k, 2.95, BZ - 9.6 + 1.2 * k), V(BX + .1, 2.55, BZ - 4.3), t < 5.45 ? 1 : camK(dt, 3)); }
        } },
      { /* ⑥ 南门 */ dur:6.5, fadeIn:1.1, enter(){
          freeSet('bus'); freeActor('me'); inWorld(); C.fov = 0; camera.fov = 60; camera.updateProjectionMatrix();   /* the hand-back pose: the gameplay lens */
          NW.root.visible = true; NW.root.position.set(nw.x, nw.y, nw.z); NW.root.rotation.y = nw.h;
          C.g0 = V(nw.x + 9, nw.y + 21, nw.z + 34); C.g1 = V(nw.x - 2, nw.y + 5, nw.z - 30);
          camTo(C.g0, C.g1);
        },
        cues:[[1.2, () => cap('XMUM · 南门\n厦门大学马来西亚分校', 3600)]],
        step(t, dt){
          const k = ease((t - .3) / 5.4); playPose(_a, _b);
          camTo(C.g0.clone().lerp(_a, k), C.g1.clone().lerp(_b, k));
        } }
    ];
  }
  /* the opening a new player gets (about 15 s, 2026-12-23): the cabin, the landing, the gate. Half the players leave within 2.3 minutes and the
     whole film took one of them, before they could touch anything. 「重看开场」 in the diary still plays all six shots (playIntro(true)) */
  function introQuick(o){
    const [cabin, , land, , , gate] = introShots(o), woke = !!(o && o.woke);
    /* the same shot, from second `from` on, played in `dur` seconds */
    const quick = (s, dur, from, cues) => { const k = (s.dur - from) / dur; return Object.assign({}, s, {dur, cues, step:(t, dt) => s.step(from + t * k, dt * k)}); };
    /* woke (after the giant dream, 2026-12-25): he has already played 20 s, so the way to 小满 is shorter still, about 11 s: a cabin to wake up in, the wheels
       touching down, the gate. The quick fades in, too: the dips to black were the dark bits people noticed */
    if (woke) return [
      Object.assign(quick(cabin, 3.6, 0, [[.15, () => think('……！', 800)], [.8, () => think('原来是做梦……A3 应该还好好的吧？', 2700)], [2.2, () => cap('奶娃航空 XM 2026 · 飞往吉隆坡\nNAIWA AIR · KUL', 1300)]]), {fadeIn:.5}),
      Object.assign(quick(land, 2.6, 5.8, [[.2, () => cap('吉隆坡国际机场 KLIA\n当地时间 15:40 · 32°C', 2200)]]), {fadeIn:.25}),
      Object.assign({}, gate, {enter(){ freeSet('fly'); gate.enter(); }, dur:3.8, fadeIn:.45, cues:[[.4, () => cap('XMUM · 南门\n厦门大学马来西亚分校', 2800)]], step:(t, dt) => gate.step(t * gate.dur / 3.8, dt)})
    ];
    return [
      quick(cabin, 4.6, 0, [[.4, () => cap('奶娃航空 XM 2026 · 飞往吉隆坡\nNAIWA AIR · KUL', 1900)], [2, () => think('第一次一个人出远门……', 2400)]]),
      quick(land, 4.6, 4.3, [[1.7, () => cap('吉隆坡国际机场 KLIA\n当地时间 15:40 · 32°C', 2100)]]),
      Object.assign({}, gate, {enter(){ freeSet('fly'); gate.enter(); }, dur:5.4, cues:[[.8, () => cap('XMUM · 南门\n厦门大学马来西亚分校', 3000)]], step:(t, dt) => gate.step(t * gate.dur / 5.4, dt)})
    ];
  }
  function giveFlagOnce(A){ if (!A.flag) giveFlag(A); }
  function dropFlag(A){ if (A && A.flag){ free(A.flag.parent); A.flag = null; } }

  /* ---------- 结尾 ---------- */
  function endingShots(){
    const S = skies(), fresh = g(() => (NW.look && NW.look.skin === 'orange') ? 'pink' : 'orange', 'orange');
    return [
      { /* ① 半年后，同一个到达大厅：举小旗的是你。从你背后看着自动门，门开，他拖着箱子出来，愣住抬头（和你当时一样），你喊他，他小跑过来，镜头转到两个人和玻璃墙 */ dur:14, fadeIn:1, enter(){
          const H = need('hall', XHall.build); mine(H.gr); inSet(S.arrive || (S.arrive = XHall.sky(preset, P3.day))); hideActors(); C.H = H; H.k = 0; const at = H.at;
          const P = C.A.me || (C.A.me = actor(g(() => NW.look, null))); scene.add(P.N.root); place(P, ...((q => [q[0], 0, q[1]])(at(3.7, -7.6))), Math.PI + .25); giveFlagOnce(P); P.face = Math.PI + .25; P.sit = false; P.live = true; P.up = P.yaw = P.pull = 0;
          const F = C.A.fresh || (C.A.fresh = actor({skin:fresh, back:'bag'})); const [fx, fz] = at(-1.2, -25.5); place(F, fx, 0, fz, 0); F.live = true; F.pull = 1; F.face = null; F.up = F.yaw = 0; F.v = 0;
          if (!F.bag){ const b = F.bag = mine(new THREE.Mesh(XHall.caseGeo(), new THREE.MeshStandardMaterial({color:XHall.CASES[3], vertexColors:true, roughness:.45}))); b.castShadow = SHADOW(); scene.add(b); } F.bag.userData.x = null;
          const go = at(-1.2, -15); walkTo(F, go[0], go[1], 3.2); show('me', 'fresh');
        },
        cues:[[.6, () => cap('半年后 · KLIA 到达大厅\nArrivals Hall', 3200)], [4, () => { C.A.fresh.up = 1; C.A.fresh.yaw = -.4; }], [5, () => { C.A.fresh.yaw = .4; }],
          [6, () => { const P = C.A.me; P.talk = 3.4; P.wave = 1; sub('XMUM 的新同学到这边集合！大巴在外面等。', '我', 4400); C.A.fresh.up = C.A.fresh.yaw = 0; }],
          [6.9, () => { const F = C.A.fresh, q = C.H.at(.9, -10.7); walkTo(F, q[0], q[1], 4); F.face = .75; }], [8.6, () => { C.A.me.face = -2.2; C.A.me.wave = 0; }], [10.4, () => { C.A.fresh.laughT = C.A.fresh.tt; }]],
        step(t, dt){
          const H = C.H; if (!H) return; H.update(dt); H.k += ((t > 1.1 && t < 9 ? 1 : 0) - H.k) * Math.min(1, dt * 2.6); H.doors(H.k);
          const u = ease(t / 6), k = ease((t - 6.6) / 5), mx = (a, b) => a + (b - a) * k;
          const p = V(mx(3.5 - .7 * u, -8.2), mx(2.5 - .25 * u, 2.1), mx(.2 - 1.3 * u, -11.6)), q = V(mx(.6, 3.2), mx(2.3, 2.3), mx(-16, -8));
          camTo(p.add(H.gr.position), q.add(H.gr.position), t < .05 ? 1 : camK(dt, 6)); fov(44 + 6 * k);
        } },
      { /* ② 同一辆大巴，坐窗边的换成了他 */ dur:12, enter(){
          freeSet('hall'); C.H = null; const B = need('bus', buildBus); inSet(S.west); fov(50); hideActors();
          const F = C.A.fresh, P = C.A.me; dropFlag(P); F.live = P.live = false; P.wave = 0; if (F.bag){ free(F.bag); F.bag = null; }
          const [fx, fy, fz] = busSeat(.5, .4), [px, py, pz] = busSeat(-.5, .4);
          B.gr.add(F.N.root, P.N.root); place(F, fx, fy, fz, Math.PI / 2); F.sit = true; F.yaw0 = .55; F.look = 0; F.face = null;
          place(P, px, py, pz, Math.PI / 2); P.sit = true; P.yaw0 = .35; P.face = null; show('me', 'fresh');
          g(() => noise(3.5, .03, 180));
        },
        cues:[[.5, () => cap('去学校的路上 · 雪邦\nSepang, Selangor', 3200)], [5.8, () => { const F = C.A.fresh; F.laughT = F.tt; F.roll0 = -.15; g(() => sfx.laugh()); sub('哇~~', null, 2600); }],
          [8.6, () => { C.A.fresh.roll0 = 0; think('半年前的我，也是这样。', 3200); C.A.me.smile = 1; }]],
        step(t, dt){
          busStep(C.set.bus, dt);
          if (t < 5){ const k = ease(t / 5); camTo(V(BX + 20 - 9 * k, 4.4, BZ - 24 + 2 * k), V(BX + 1 - 2 * k, 1.8, BZ - 3.6), t < .05 ? 1 : camK(dt, 3)); }
          else { const k = ease((t - 5) / 7); camTo(V(BX + 3 - 1.4 * k, 3.05, BZ - 9.8 + 1.2 * k), V(BX + .1, 2.55, BZ - 4.2), t < 5.05 ? 1 : camK(dt, 3)); }
        } },
      { /* ③ 南门：交给小满学姐，客机从头顶飞过，抬头笑一下 */ dur:15, enter(){
          freeSet('bus'); inWorld(); fov(56); hideActors(); NW.root.visible = false;
          const [GX, GZ] = campusNew(96, 242), gy = g(() => groundAt(GX, GZ), 0);
          const P = C.A.me, F = C.A.fresh; dropFlag(P);
          scene.add(P.N.root, F.N.root); P.sit = F.sit = false; P.smile = 0; P.yaw0 = F.yaw0 = 0; P.roll0 = F.roll0 = 0; P.laughT = F.laughT = null;
          place(P, GX - 1.6, gy, GZ + 1.6, Math.PI); P.face = Math.PI;
          place(F, GX + 1, gy, GZ + 6, Math.PI); walkTo(F, GX + 2.6, GZ + 1.2, 2); F.face = Math.PI / 2;
          /* 小满学姐: the one standing at the name stone, or one of our own if she is not built right now */
          const xm = g(() => XQD.npcs.xiaoman, null), at = campusAt([101, 238.5, 0]);   /* her spot at the main gate (js/89-quest-data.js); in chapter 7 her live .at points at the ERL station, so not read here */
          const real = scene.children.find(o => o.isGroup && o.visible && o !== P.N.root && Math.hypot(o.position.x - at[0], o.position.z - at[1]) < .6 && o.children.length && o.scale.x > 1.2);
          if (!real){ const X = C.A.xm || (C.A.xm = actor(Object.assign({shape:xm && xm.shape}, xm && xm.look || {skin:'classic', outfit:'shirt', neck:'badge', head:'buns'}))); place(X, at[0], g(() => groundAt(at[0], at[1]), 0), at[1], -Math.PI / 2); X.face = -Math.PI / 2; X.wave = 1; show('xm'); }
          show('me', 'fresh');
          C.gate = {x:GX, z:GZ, y:gy};
          camTo(V(GX + 1, gy + 3.2, GZ - 9), V(GX + 1.2, gy + 2, GZ + 1));
          planeOver(GX, GZ - 60, 8.5, Math.PI * .5);
        },
        cues:[[1.4, () => { if (C.A.xm) C.A.xm.talk = 2.8; sub('交给我吧！欢迎来到 XMUM！', '小满学姐', 3400); }],
          [4.6, () => { const P = C.A.me; P.face = null; }], [5.2, () => g(() => noise(4.5, .05, 220))],
          [10.6, () => { titleEl.textContent = '大一上学期，完。'; titleEl.classList.add('on'); }]],
        step(t, dt){
          const G = C.gate, P = C.A.me, A = AIR();
          if (C.A.xm) C.A.xm.wave = t < 6 ? 1 : Math.max(0, C.A.xm.wave - dt);
          if (t > 4.6){ P.up = ease((t - 4.8) / 1.6); if (t > 8.8) P.smile = ease((t - 8.8) / .8); }
          if (t < 4.6) camTo(V(G.x + .5, G.y + 3, G.z - 8.5), V(G.x + 1, G.y + 2, G.z + 1.2), t < .05 ? 1 : camK(dt, 2));
          else if (t < 10){
            const k = ease((t - 4.6) / 2.6), head = _b.set(P.x, P.y + 2.6, P.z), plane = A && A.on ? A.root.position : _a.set(G.x, 480, G.z - 200);
            camTo(V(G.x - 7, G.y + 1.5, G.z + 5), head.clone().lerp(plane, k * .9), t < 4.65 ? 1 : camK(dt, 3));
          } else { const k = ease((t - 10) / 3); camTo(V(G.x - 2.4 - .3 * k, G.y + 1.3, G.z - 2.6 + .4 * k), V(P.x, P.y + 2.2 + .5 * k, P.z + .7), t < 10.05 ? 1 : camK(dt, 2.5)); }
        } }
    ];
  }


  /* ================= 大一收尾：A3 大台阶，傍晚，大家都在（第 8 章之后，js/89-yearend.js 放） ================= */
  /* 拍真实地图上的 A3 大台阶前（和结尾在南门那段一样 inWorld），天色用偏西的太阳（SKY.west）；人机奶娃临时造，播完释放。
     ① 大家站成半圈，你从南边走过来 ② 小满、Ben、阿豆说话 ③ 客机从头顶飞过，抬头笑：「大一 · 完」「大二见」 */
  function yearShots(){
    const S = skies(), NP = g(() => XQD.npcs, {}), lookOf = id => Object.assign({shape:(NP[id] || {}).shape}, (NP[id] || {}).look || {});
    const AX = 105, AZ = 127;   /* the plaza in front of the A3 steps (the chapter 1 / 8 target is 105, 120) */
    const GANG = [['xm', 'xiaoman', -3.4, -1.2], ['jj', 'juanjuan', -1.6, -2.4], ['am', 'aming', 1.8, -2.4], ['bn', 'ben', 3.6, -1.1], ['lz', 'laozhou', 4.6, 1.2], ['ad', 'adou', -4.4, 1.3]];
    const GN = {xm:'小满学姐', jj:'卷卷', am:'阿明', bn:'Ben 师傅', lz:'站长老周', ad:'阿豆', me:'我'};
    const gy = (x, z) => g(() => groundAt(x, z), 0);
    const say = (k, text, ms) => { const A = C.A[k]; if (A) A.talk = Math.min(4, (ms || 3200) / 1000); sub(text, GN[k] || '', ms || 3200); };
    /* every shot can start cold: the gang in a half ring facing the middle, me in the middle (or walking in) */
    const cast = walkIn => {
      inWorld(); lightSet(S.west); NW.root.visible = false;
      for (const [k, id, dx, dz] of GANG){
        let A = C.A[k]; if (!A){ A = C.A[k] = actor(lookOf(id)); scene.add(A.N.root); }
        if (A.home == null){ const x = AX + dx, z = AZ + dz; place(A, x, gy(x, z), z, Math.atan2(AX - x, AZ + .4 - z)); A.home = 1; }
      }
      const P = C.A.me || (C.A.me = actor(g(() => NW.look, null)));
      if (!P.N.root.parent) scene.add(P.N.root);
      if (P.home == null){ if (walkIn){ place(P, AX + .4, gy(AX, AZ + 14), AZ + 14, Math.PI); walkTo(P, AX, AZ + .4, 2.2); } else place(P, AX, gy(AX, AZ + .4), AZ + .4, Math.PI); P.home = 1; }
      show('me', ...GANG.map(r => r[0]));
    };
    return [
      { /* ① 大一的最后一天：大家站在 A3 台阶前，你走过来 */ dur:13, fadeIn:1.1, enter(){ hideActors(); fov(52); cast(true); },
        cues:[[.4, () => cap('大一的最后一天 · 期末考完了\nA3 大台阶', 3400)],
          [3.6, () => { const A = C.A.am; if (A){ A.laughT = A.tt; A.wave = 1; } say('am', '来了来了！考完了，今晚谁都别想走 lah！', 3400); }],
          [7.2, () => say('jj', '这学期欠你三顿饭，今天先还一顿。', 3000)],
          [10.2, () => say('lz', '暑假也来跑单，别让我等。', 2600)]],
        step(t, dt){
          const P = C.A.me; if (C.A.am) C.A.am.wave = Math.max(0, C.A.am.wave - dt * .4);
          if (P && !P.to) P.face = Math.PI;
          const k = ease(t / 13), y = gy(AX, AZ);
          camTo(V(AX + 9 - 6 * k, y + 5.2 - 1.4 * k, AZ + 21 - 6 * k), V(AX, y + 1.8, AZ - 1.5 + 1.5 * k), t < .05 ? 1 : camK(dt, 2));
        } },
      { /* ② 小满：一年前；Ben：暑假来车队；阿豆：明年还带我吗 */ dur:11, cut:true, enter(){ cast(false); fov(46); },
        cues:[[.3, () => { const X = C.A.xm; if (X) X.face = Math.atan2(C.A.me.x - X.x, C.A.me.z - X.z); say('xm', '一年前你站在南门，钱包里就几十块。', 3400); }],
          [3.8, () => { C.A.me.smile = 1; think('现在……好像什么都有了。', 2600); }],
          [6.4, () => say('bn', '暑假来车队帮忙。真正的雪邦，等你去跑。', 2600)],
          [9.0, () => say('ad', '学长，明年你还带我吗？', 2000)]],
        step(t, dt){
          const X = C.A.xm, P = C.A.me, y = gy(AX, AZ);
          const mx = (X.x + P.x) / 2;
          if (t < 6.2) camTo(V(mx + 1.4, y + 2.2, AZ + 8), V(mx, y + 1.5, AZ - .6), t < .05 ? 1 : camK(dt, 3));
          else camTo(V(AX + 1.5, y + 2.6, AZ + 10), V(AX + .5, y + 1.4, AZ - 1), camK(dt, 2.5));
        } },
      { /* ③ 客机从头顶飞过，大家抬头；我笑了：「大一 · 完」「大二见」 */ dur:11, enter(){
          cast(false); fov(56); const P = C.A.me; P.smile = 0; P.face = Math.PI;
          planeOver(AX, AZ + 45, 5, Math.PI * .5);   /* south of the plaza: open sky (the A3 colonnade fills the sky to the north) */
        },
        cues:[[.8, () => g(() => noise(4.5, .05, 220))], [3.2, () => think('这一次，我不想家了。', 3200)],
          [7.0, () => { titleEl.innerHTML = '大一 · 完<small style="display:block;font-size:.42em;letter-spacing:.3em;margin-top:.5em;font-weight:700">大二见</small>'; titleEl.classList.add('on'); }]],
        step(t, dt){
          const P = C.A.me, A = AIR(), y = gy(AX, AZ);
          for (const k in C.A){ const B = C.A[k]; if (B) B.up = ease((t - 1) / 1.8) * (t < 6.5 ? 1 : Math.max(0, 1 - (t - 6.5) / 1.2)); }
          if (t > 5.2) P.smile = ease((t - 5.2) / .8);
          if (t < 2.4) camTo(V(AX - 2, y + 1.4, AZ + 6), V(P.x, P.y + 2, P.z), t < .05 ? 1 : camK(dt, 3));
          else if (t < 6.5){
            /* from behind the gang, looking up past their heads into the sky the plane crosses */
            const k = ease((t - 2.4) / 2.2), plane = A && A.on ? A.root.position : _a.set(AX, 480, AZ + 200);
            camTo(V(AX + .6, y + 2.3, AZ - 4.5), _b.set(P.x, P.y + 2.4, P.z + 2).lerp(plane, k * .9), t < 2.45 ? 1 : camK(dt, 3));
          } else { const k = ease((t - 6.5) / 3); camTo(V(AX + 2, y + 6 + 6 * k, AZ + 16 + 8 * k), V(AX, y + 1.6, AZ - 1), camK(dt, 3)); }
        } }
    ];
  }

  /* ================= 临时场景四：LY 宿舍的寝室（生日火锅局） ================= */
  /* 奶娃大小的一间双人寝：9 × 7 米、层高 4.2 米（奶娃 2.4 米高）。北墙一扇窗（外面是夜景），西墙上下铺，东墙书桌和衣柜，
     南墙东头是门。屋子中间一张圆木桌（桌面 0.95 米高），一圈六张圆木凳（0.55 米高），桌上鸳鸯锅、几盘菜、一桶炸鸡、一壶拉茶。
     局部原点：屋子正中的地面。 */
  const RX = -5200, RZ = -5600, RW = 4.5, RD = 3.5, RH = 4.2;
  const SEATS = [[0, -2.15], [-1.95, -.95], [1.95, -.95], [-1.75, 1.35], [1.75, 1.35], [0, 2.2]];   /* 我、小满、卷卷、老周、阿明、宿管阿姨 */
  function buildRoom(){
    const gr = mine(new THREE.Group()); scene.add(gr); const S = {gr};
    const k = K(), b = k.KB(), X = x => RX + x, Z = z => RZ + z;
    /* floor: pale terrazzo tiles; walls: the cream of the LY blocks with a blue dado; ceiling */
    const ft = canvasTex(128, 128, c => { c.fillStyle = '#d9d2c3'; c.fillRect(0, 0, 128, 128); const r = mkRng(5);
      for (let i = 0; i < 260; i++){ c.fillStyle = r() < .5 ? 'rgba(120,110,95,.35)' : 'rgba(255,255,255,.4)'; c.fillRect(r() * 128, r() * 128, 2, 2); }
      c.fillStyle = '#b8b0a0'; c.fillRect(0, 0, 128, 2); c.fillRect(0, 0, 2, 128); }, [RW, RD]);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * RW, 2 * RD), new THREE.MeshStandardMaterial({map:ft, roughness:.6}));
    fl.rotation.x = -Math.PI / 2; fl.position.set(X(0), .01, Z(0)); fl.receiveShadow = SHADOW(); gr.add(fl);
    const WALL = '#efe6d2', DADO = '#7fa6c9';
    k.kSign(b, 'z', Z(-RD), X(-RW), X(RW), 0, RH, 1, null, WALL);
    k.kSign(b, 'x', X(-RW), Z(-RD), Z(RD), 0, RH, 1, null, WALL);
    k.kSign(b, 'x', X(RW), Z(-RD), Z(RD), 0, RH, -1, null, WALL);
    /* the south wall with the door gap (x 1.9 ~ 3.5) */
    k.kSign(b, 'z', Z(RD), X(-RW), X(1.9), 0, RH, -1, null, WALL); k.kSign(b, 'z', Z(RD), X(3.5), X(RW), 0, RH, -1, null, WALL); k.kSign(b, 'z', Z(RD), X(1.9), X(3.5), 3.3, RH, -1, null, WALL);
    k.kBox(b, X(-RW), 0, Z(-RD), X(RW), .9, Z(-RD + .03), DADO, ''); k.kBox(b, X(-RW), 0, Z(-RD), X(-RW + .03), .9, Z(RD), DADO, ''); k.kBox(b, X(RW - .03), 0, Z(-RD), X(RW), .9, Z(RD), DADO, '');
    k.kQuad(b, [X(-RW), RH, Z(-RD)], [X(RW), RH, Z(-RD)], [X(RW), RH, Z(RD)], [X(-RW), RH, Z(RD)], '#f6f1e6');
    /* the corridor outside the door: a strip of floor and a far wall, so the doorway is not a hole into nothing */
    k.kFlat(b, X(1), Z(RD), X(5), Z(RD + 3), .01, '#cfc7b6'); k.kSign(b, 'z', Z(RD + 3), X(1), X(5), 0, RH, -1, null, '#e3dac6');
    /* ceiling lamp: a long bright panel */
    k.kBox(b, X(-1.2), RH - .12, Z(-.25), X(1.2), RH, Z(.25), '#fffbe8', '');
    /* bunk bed on the west wall: posts, two decks, mattresses, a ladder, a blanket and pillow on the lower one */
    { const x0 = -RW + .05, x1 = -RW + 1.9, z0 = -RD + .4, z1 = .1, W = '#8d6b47';
      for (const [x, z] of [[x0, z0], [x1 - .12, z0], [x0, z1 - .12], [x1 - .12, z1 - .12]]) k.kBox(b, X(x), 0, Z(z), X(x + .12), 3.5, Z(z + .12), W);
      for (const y of [.75, 2.45]){ k.kBox(b, X(x0), y, Z(z0), X(x1), y + .14, Z(z1), W); k.kBox(b, X(x0 + .05), y + .14, Z(z0 + .05), X(x1 - .05), y + .42, Z(z1 - .05), '#e9edf2'); }
      k.kBox(b, X(x0 + .2), 1.03, Z(z0 + .15), X(x1 - .2), 1.2, Z(z0 + .85), '#ffffff'); k.kBox(b, X(x0 + .1), 1.0, Z(z0 + 1.6), X(x1 - .1), 1.12, Z(z1 - .1), '#e46a5a');
      k.kBox(b, X(x0 + .2), 2.73, Z(z0 + .15), X(x1 - .2), 2.9, Z(z0 + .85), '#ffffff'); k.kBox(b, X(x0 + .1), 2.7, Z(z0 + 1.6), X(x1 - .1), 2.82, Z(z1 - .1), '#5a8fd0');
      for (let y = .9; y < 2.5; y += .4) k.kBox(b, X(x1 - .02), y, Z(z1 - .8), X(x1 + .06), y + .06, Z(z1 - .2), W);
      k.kBox(b, X(x1), 0, Z(z1 - .8), X(x1 + .06), 2.6, Z(z1 - .74), W); k.kBox(b, X(x1), 0, Z(z1 - .26), X(x1 + .06), 2.6, Z(z1 - .2), W); }
    /* desk, chair, shelf and wardrobe on the east wall */
    { const x1 = RW - .05, D = '#b08a5e';
      k.kBox(b, X(x1 - 1.1), 1.15, Z(-RD + .3), X(x1), 1.25, Z(-RD + 2.6), D); for (const z of [-RD + .35, -RD + 2.45]) k.kBox(b, X(x1 - 1.05), 0, Z(z), X(x1 - .95), 1.15, Z(z + .1), D);
      k.kBox(b, X(x1 - .85), 1.25, Z(-RD + .6), X(x1 - .25), 1.31, Z(-RD + 1.4), '#3a3f48'); k.kBox(b, X(x1 - .3), 1.31, Z(-RD + .6), X(x1 - .25), 1.75, Z(-RD + 1.4), '#2b3038');   /* laptop */
      for (let i = 0; i < 6; i++) k.kBox(b, X(x1 - .9 + i * .12), 1.25, Z(-RD + 1.9), X(x1 - .8 + i * .12), 1.6 + (i % 3) * .07, Z(-RD + 2.45), ['#c0392b', '#2f6f3e', '#e0b03a', '#2a3f8f', '#8a5a3c', '#5b2a86'][i]);
      k.kBox(b, X(x1 - .6), 2.3, Z(-RD + .3), X(x1), 2.38, Z(-RD + 2.6), D);
      k.kBox(b, X(x1 - 1.1), 0, Z(RD - 2.2), X(x1), 3.6, Z(RD - .9), '#c9a679'); k.kBox(b, X(x1 - 1.12), .2, Z(RD - 1.58), X(x1 - 1.1), 3.4, Z(RD - 1.52), '#8d6b47'); }
    /* the window in the north wall: frame, sill, curtains; the night view is a lit canvas behind it */
    { const x0 = -1.6, x1 = 1.6, y0 = 1.5, y1 = 3.5, z = -RD + .02;
      for (const [a, c, d, e] of [[x0 - .1, y0 - .1, x1 + .1, y0], [x0 - .1, y1, x1 + .1, y1 + .1], [x0 - .1, y0, x0, y1], [x1, y0, x1 + .1, y1], [-.04, y0, .04, y1]]) k.kBox(b, X(a), c, Z(z - .02), X(d), e, Z(z + .08), '#f4f4f0', '');
      k.kBox(b, X(x0 - .2), y0 - .16, Z(z), X(x1 + .2), y0 - .1, Z(z + .3), '#f4f4f0');
      k.kBox(b, X(x0 - .7), y0 - .3, Z(z + .05), X(x0 - .15), y1 + .3, Z(z + .2), '#e0a8a0'); k.kBox(b, X(x1 + .15), y0 - .3, Z(z + .05), X(x1 + .7), y1 + .3, Z(z + .2), '#e0a8a0'); }
    const room = kitMesh(b, {roughness:.8}); room.receiveShadow = SHADOW(); gr.add(room);
    const view = canvasTex(512, 320, (c, w, h) => {
      const gd = c.createLinearGradient(0, 0, 0, h); gd.addColorStop(0, '#0b1430'); gd.addColorStop(.7, '#1d2c5a'); gd.addColorStop(1, '#3a3a5e'); c.fillStyle = gd; c.fillRect(0, 0, w, h);
      const r = mkRng(31); c.fillStyle = '#fff'; for (let i = 0; i < 60; i++){ c.globalAlpha = .3 + r() * .6; c.fillRect(r() * w, r() * h * .5, 1.5, 1.5); } c.globalAlpha = 1;
      c.fillStyle = '#fff6d0'; c.beginPath(); c.arc(w * .78, h * .2, 18, 0, 7); c.fill();
      for (const [x, bw, bh] of [[20, 90, 150], [130, 70, 110], [215, 110, 170], [345, 80, 130], [430, 70, 160]]){ c.fillStyle = '#141b33'; c.fillRect(x, h - bh, bw, bh);
        for (let yy = h - bh + 10; yy < h - 8; yy += 16) for (let xx = x + 8; xx < x + bw - 8; xx += 14) if (r() < .55){ c.fillStyle = r() < .7 ? '#ffd88a' : '#9fd1ff'; c.fillRect(xx, yy, 7, 8); } }
    });
    const vm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2), new THREE.MeshBasicMaterial({map:view})); vm.position.set(X(0), 2.5, Z(-RD - .02)); gr.add(vm);
    /* fairy lights along the top of the north wall */
    { const bl = []; for (let i = 0; i <= 26; i++){ const x = -RW + .3 + i * (2 * RW - .6) / 26, y = 3.75 - Math.sin(i / 26 * Math.PI * 3) * .12 - .1; bl.push(new THREE.SphereGeometry(.05, 6, 4).translate(X(x), y, Z(-RD + .1))); }
      S.fairy = new THREE.Mesh(geoMerge(bl), new THREE.MeshBasicMaterial({color:'#ffd88a'})); gr.add(S.fairy); }
    /* the door: a panel hinged at x 3.5 (opens into the room) */
    { const dm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.3, .08).translate(-.8, 1.65, 0), new THREE.MeshStandardMaterial({color:'#9a6b3f', roughness:.7}));
      const hinge = new THREE.Group(); hinge.position.set(X(3.5), 0, Z(RD - .04)); hinge.add(dm);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshStandardMaterial({color:'#d8c27a', metalness:.6, roughness:.3})); knob.position.set(-1.4, 1.6, -.08); hinge.add(knob);
      gr.add(hinge); S.door = hinge; }
    /* the round table, six round stools */
    { const wood = new THREE.MeshStandardMaterial({color:'#b5814a', roughness:.55}), dark = new THREE.MeshStandardMaterial({color:'#8a5c30', roughness:.6});
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, .1, 40), wood); top.position.set(X(0), .9, Z(0)); top.castShadow = SHADOW(); top.receiveShadow = SHADOW(); gr.add(top);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, .035, 6, 40), dark); rim.rotation.x = Math.PI / 2; rim.position.set(X(0), .9, Z(0)); gr.add(rim);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.16, .22, .85, 12), dark); leg.position.set(X(0), .43, Z(0)); gr.add(leg);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(.7, .75, .06, 20), dark); foot.position.set(X(0), .03, Z(0)); gr.add(foot);
      const sg = new THREE.CylinderGeometry(.34, .3, .08, 20), lg = new THREE.CylinderGeometry(.035, .045, .5, 6);
      S.stools = [];
      for (const [sx, sz] of SEATS){ const st = new THREE.Group(); st.position.set(X(sx), 0, Z(sz)); const seat = new THREE.Mesh(sg, wood); seat.position.y = .51; seat.castShadow = SHADOW(); st.add(seat);
        for (let i = 0; i < 3; i++){ const a = i / 3 * 6.283 + .4, l = new THREE.Mesh(lg, dark); l.position.set(Math.cos(a) * .2, .25, Math.sin(a) * .2); st.add(l); }
        gr.add(st); S.stools.push(st); } }
    /* the yuanyang pot on its cooker: red half (spicy), pale half (clear), a divider; bubbles; plates round it */
    { const pg = new THREE.Group(); pg.position.set(X(0), .95, Z(0)); gr.add(pg); S.pot = pg;
      pg.add(new THREE.Mesh(new THREE.BoxGeometry(.9, .08, .9).translate(0, .04, 0), new THREE.MeshStandardMaterial({color:'#1d1e22', roughness:.4})));
      const steel = new THREE.MeshStandardMaterial({color:'#c9ccd1', metalness:.7, roughness:.3, side:THREE.DoubleSide});
      pg.add(new THREE.Mesh(new THREE.CylinderGeometry(.58, .52, .3, 32, 1, true).translate(0, .23, 0), steel));
      const red = new THREE.MeshStandardMaterial({color:'#c8331c', roughness:.25, emissive:'#5a1206', emissiveIntensity:.6}), white = new THREE.MeshStandardMaterial({color:'#efe3c6', roughness:.25, emissive:'#3a3326', emissiveIntensity:.4});
      const half = new THREE.CircleGeometry(.55, 24, 0, Math.PI); half.rotateX(-Math.PI / 2);
      const h1 = new THREE.Mesh(half, red); h1.position.y = .33; pg.add(h1); const h2 = new THREE.Mesh(half.clone(), white); h2.rotation.y = Math.PI; h2.position.y = .33; pg.add(h2);
      pg.add(new THREE.Mesh(new THREE.BoxGeometry(1.08, .14, .03).translate(0, .32, 0), steel));
      const chili = new THREE.MeshStandardMaterial({color:'#8a1a0c', roughness:.4}); const cr = mkRng(4);
      for (let i = 0; i < 9; i++){ const m = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 4), i % 3 ? chili : white); const a = cr() * Math.PI, d = .12 + cr() * .35; m.position.set(Math.cos(a) * d, .34, -Math.sin(a) * d); pg.add(m); }
      /* plates: meat, balls, greens, the chicken bucket, a teh tarik jug */
      const plate = new THREE.CylinderGeometry(.26, .22, .04, 18), pm = new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.3});
      const dish = (x, z, col, n, sh) => { const d = new THREE.Group(); d.position.set(X(x), .96, Z(z)); d.add(new THREE.Mesh(plate, pm));
        const fm = new THREE.MeshStandardMaterial({color:col, roughness:.6}); for (let i = 0; i < n; i++){ const m = new THREE.Mesh(sh, fm); const a = i / n * 6.283; m.position.set(Math.cos(a) * .1, .05, Math.sin(a) * .1); d.add(m); } gr.add(d); };
      dish(-.95, -.35, '#e89a9a', 5, new THREE.BoxGeometry(.14, .03, .09)); dish(.95, -.35, '#d9c08a', 6, new THREE.SphereGeometry(.05, 8, 6)); dish(-.75, .8, '#4f9a3a', 6, new THREE.BoxGeometry(.06, .05, .14)); dish(.2, -1.05, '#f2d7b0', 4, new THREE.CylinderGeometry(.05, .05, .04, 8));
      const bk = new THREE.Group(); bk.position.set(X(.85), .95, Z(.75)); gr.add(bk);
      const bt = canvasTex(128, 64, (c, w, h) => { for (let i = 0; i < 8; i++){ c.fillStyle = i % 2 ? '#ffffff' : '#b5121b'; c.fillRect(i * w / 8, 0, w / 8, h); } });
      bk.add(new THREE.Mesh(new THREE.CylinderGeometry(.24, .18, .42, 16, 1, true).translate(0, .21, 0), new THREE.MeshStandardMaterial({map:bt, roughness:.6, side:THREE.DoubleSide})));
      const ck = new THREE.MeshStandardMaterial({color:'#c97a2c', roughness:.7}); for (let i = 0; i < 5; i++){ const m = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6).scale(1, .7, 1.4), ck); m.position.set(Math.cos(i * 1.3) * .1, .42, Math.sin(i * 1.3) * .1); bk.add(m); }
      const jug = new THREE.Mesh(new THREE.CylinderGeometry(.12, .14, .32, 14).translate(0, .16, 0), new THREE.MeshStandardMaterial({color:'#c79a6a', roughness:.3, transparent:true, opacity:.9})); jug.position.set(X(-.25), .95, Z(1.05)); gr.add(jug); }
    /* steam: soft white cards over the pot that rise, swell, fade, and start again (turned to the camera every frame) */
    { const st = canvasTex(64, 64, (c, w) => { const gd = c.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2); gd.addColorStop(0, 'rgba(255,255,255,.75)'); gd.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gd; c.fillRect(0, 0, w, w); });
      const sm = new THREE.MeshBasicMaterial({map:st, transparent:true, depthWrite:false, opacity:.5}); S.steam = [];
      const pl = new THREE.PlaneGeometry(1, 1);
      for (let i = 0; i < 10; i++){ const m = new THREE.Mesh(pl, sm); m.userData.ph = i / 10; m.userData.x = (Math.random() - .5) * .6; m.userData.z = (Math.random() - .5) * .6; gr.add(m); S.steam.push(m); } }
    /* the birthday cake: hidden until the lights go off; two tiers, cream, strawberries, candles with little flames */
    { const cg = new THREE.Group(); cg.position.set(X(0), .95, Z(-1.25)); cg.visible = false; gr.add(cg); S.cake = cg;
      const cream = new THREE.MeshStandardMaterial({color:'#fff4ec', roughness:.5}), pink = new THREE.MeshStandardMaterial({color:'#f4a6c0', roughness:.5}), straw = new THREE.MeshStandardMaterial({color:'#e0303c', roughness:.4});
      cg.add(new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .22, 24).translate(0, .11, 0), cream));
      cg.add(new THREE.Mesh(new THREE.TorusGeometry(.36, .03, 6, 24).rotateX(Math.PI / 2).translate(0, .21, 0), pink));
      cg.add(new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .16, 24).translate(0, .3, 0), pink));
      for (let i = 0; i < 8; i++){ const m = new THREE.Mesh(new THREE.SphereGeometry(.04, 6, 5), straw); const a = i / 8 * 6.283; m.position.set(Math.cos(a) * .3, .25, Math.sin(a) * .3); cg.add(m); }
      const cm = new THREE.MeshStandardMaterial({color:'#7fc4ff', roughness:.4}), flm = new THREE.MeshBasicMaterial({color:'#ffcf5a'}); S.flames = [];
      for (let i = 0; i < 5; i++){ const a = i / 5 * 6.283; const cdl = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .16, 6), cm); cdl.position.set(Math.cos(a) * .14, .46, Math.sin(a) * .14); cg.add(cdl);
        const f = new THREE.Mesh(new THREE.ConeGeometry(.03, .08, 6), flm); f.position.set(Math.cos(a) * .14, .58, Math.sin(a) * .14); cg.add(f); S.flames.push(f); }
      const glow = canvasTex(64, 64, (c, w) => { const gd = c.createRadialGradient(w / 2, w / 2, 1, w / 2, w / 2, w / 2); gd.addColorStop(0, 'rgba(255,200,90,.9)'); gd.addColorStop(1, 'rgba(255,160,40,0)'); c.fillStyle = gd; c.fillRect(0, 0, w, w); });
      const gm = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({map:glow, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending})); gm.position.y = .6; cg.add(gm); S.glow = gm; }
    return S;
  }
  /* steam and flicker, every frame of the party */
  function roomStep(S, dt){
    if (!S) return; const T = performance.now() / 1000;
    for (const m of S.steam){ const p = (m.userData.ph + T * .22) % 1; m.position.set(RX + m.userData.x * (1 + p), 1.35 + p * 1.7, RZ + m.userData.z * (1 + p)); m.scale.setScalar(.3 + p * .7); m.material.opacity = .26; m.visible = p < .9 && !S.noSteam; m.lookAt(camera.position); }
    if (S.flames) S.flames.forEach((f, i) => { f.scale.y = .8 + Math.sin(T * 17 + i * 2) * .25; });
    if (S.glow){ S.glow.lookAt(camera.position); S.glow.material.opacity = .75 + Math.sin(T * 13) * .1; }
    if (S.fairy) S.fairy.material.color.setHSL(.11, .9, .62 + Math.sin(T * 2.4) * .08);
  }
  const RL = (x, y, z) => V(RX + x, y, RZ + z);   /* room-local to world */
  const seatFace = (x, z) => Math.atan2(-x, -z);   /* facing the middle of the table */
  /* sit an actor on stool i */
  function sitAt(A, i){ const [x, z] = SEATS[i]; place(A, RX + x, .55, RZ + z, seatFace(x, z)); A.sit = true; A.face = null; A.to = null; A.seat = i; }

  /* ---------- 生日火锅局 ---------- */
  function birthdayShots(){
    const S = skies();
    if (!SKY.room){
      const C3 = c => new THREE.Color(c);
      SKY.room = preset(P3.night, P3.night, 0, {hs:C3('#ffe6c4'), hg:C3('#6a5442'), hi:1.08, sc:C3('#ffe2b8'), si:.55, fn:300, ff:900, win:1.2, lamp:1.5, stars:0, moon:0, glow:.2});
      SKY.room.d = V(.25, 1, .35).normalize();
      SKY.dark = preset(P3.night, P3.night, 0, {hs:C3('#ff9d5c'), hg:C3('#1c120c'), hi:.34, sc:C3('#ffb070'), si:.08, fn:300, ff:900, win:1.2, lamp:1.5, stars:0, moon:0, glow:.1});
      SKY.dark.d = V(0, 1, .6).normalize();
      SKY.ly = preset(P3.night, P3.night, 0, {});
    }
    const xm = g(() => XQD.npcs, {}), lookOf = (id, d) => Object.assign({shape:(xm[id] || {}).shape}, (xm[id] || {}).look || d || {});
    const guests = [['xm', 'xiaoman'], ['jj', 'juanjuan'], ['lz', 'laozhou'], ['am', 'aming']];
    const GN = {xm:'小满学姐', jj:'卷卷', lz:'站长老周', am:'阿明'};
    const ly = g(() => { const d = DM_DOORS.find(x => x.name === 'LY2') || DM_DOORS[0]; return {x:d.x, z:d.z, h:d.h}; }, {x:975, z:200, h:0});
    const say = (k, text, ms) => { const A = C.A[k]; if (A) A.talk = Math.min(4, (ms || 3200) / 1000); sub(text, GN[k] || (k === 'me' ? '我' : k === 'au' ? '宿管阿姨' : ''), ms || 3200); };
    const laughAll = ks => ks.forEach((k, i) => { const A = C.A[k]; if (A) setTimeout(() => { if (C.on && C.A[k]) A.laughT = A.tt; }, i * 120); });
    const melody = () => { const N = [392, 392, 440, 392, 523, 494, 0, 392, 392, 440, 392, 587, 523]; const D = [.3, .15, .45, .45, .45, .9, .3, .3, .15, .45, .45, .45, .9]; let t = 0;
      N.forEach((f, i) => { if (f) g(() => tone('triangle', f, f, D[i] * .95, .07, t)); t += D[i]; }); };
    /* every room shot can start cold (skipping ahead with XCine.shot, or a slow first frame): the room, me and the four guests, seated */
    const cast = () => {
      const R = need('room', buildRoom); if (WORLD.light !== SKY.dark) inSet(SKY.room); else farSet(true);
      const P = C.A.me || (C.A.me = actor(g(() => NW.look, null))); if (P.seat == null){ scene.add(P.N.root); sitAt(P, 0); }
      guests.forEach(([k, id], i) => { let A = C.A[k]; if (!A){ A = C.A[k] = actor(lookOf(id)); scene.add(A.N.root); } if (A.seat == null || A.goSeat != null){ sitAt(A, i + 1); A.goSeat = null; A.wait = null; A.path = null; } });
      show('me', 'xm', 'jj', 'lz', 'am'); return R;
    };
    return [
      { /* ① LY 宿舍楼，晚上：镜头慢慢推向亮着灯的窗 */ dur:7, fadeIn:1, enter(){
          inWorld(); lightSet(SKY.ly); fov(54); hideActors(); NW.root.visible = false;
          const dx = Math.sin(ly.h), dz = Math.cos(ly.h), gy = g(() => groundAt(ly.x + dx * 30, ly.z + dz * 30), 0);
          C.p0 = V(ly.x + dx * 46 + dz * 8, gy + 13, ly.z + dz * 46 - dx * 8); C.p1 = V(ly.x + dx * 30 + dz * 4, gy + 19, ly.z + dz * 30 - dx * 4);
          C.q0 = V(ly.x, gy + 16, ly.z); C.q1 = V(ly.x, gy + 24, ly.z);
          camTo(C.p0, C.q0);
        },
        cues:[[.6, () => cap('LY 宿舍 · 晚上九点\n生日这天', 3800)]],
        step(t){ const k = ease(t / 7); camTo(C.p0.clone().lerp(C.p1, k), C.q0.clone().lerp(C.q1, k)); } },
      { /* ② 寝室：大家一个个挤进来 */ dur:17, enter(){
          const R = need('room', buildRoom); inSet(SKY.room); fov(58); hideActors();
          const P = C.A.me || (C.A.me = actor(g(() => NW.look, null))); scene.add(P.N.root); sitAt(P, 0); show('me');
          guests.forEach(([k, id], i) => { const A = C.A[k] || (C.A[k] = actor(lookOf(id))); scene.add(A.N.root); place(A, RX + 2.7, 0, RZ + RD + 2 + i * .1, Math.PI); A.sit = false; A.face = null; A.wait = 1.2 + i * 3.1; A.goSeat = i + 1; });
          R.door.rotation.y = -1.6; R.cake.visible = false;
        },
        cues:[[1.6, () => say('am', '寿星公！炸鸡到了 lah！', 2800)], [4.6, () => say('jj', '生日快乐！我背了一晚上的书，就等这一口！', 3000)],
          [7.8, () => say('lz', '……路过。顺便。', 2600)], [8.6, () => laughAll(['am', 'jj', 'me'])],
          [10.9, () => say('xm', '我来晚啦！这么小的寝室，你们居然塞得下这么多人？', 3400)], [14.4, () => think('原来一个人在外面，也可以这么热闹。', 2800)]],
        step(t, dt){
          roomStep(C.set.room, dt);
          for (const [k] of guests){ const A = C.A[k]; if (A.goSeat == null) continue;
            if (A.wait != null && (A.wait -= dt) <= 0){ A.wait = null; show(k); const [sx, sz] = SEATS[A.goSeat]; A.path = [[RX + 2.7, RZ + RD - 1.2], [RX + sx * 1.35, RZ + sz * 1.35]]; walkTo(A, ...A.path.shift(), 2.8); }
            if (A.wait == null && !A.to){ if (A.path && A.path.length) walkTo(A, ...A.path.shift(), 2.4); else { sitAt(A, A.goSeat); A.goSeat = null; } } }
          const k = ease(t / 17);
          camTo(RL(2.2 - 1.2 * k, 3.4, 3.1), RL(-.2, 1.3, -.4), t < .05 ? 1 : camK(dt, 2));
        } },
      { /* ③ 绕着桌子转一圈，锅冒着热气，一人一句 */ dur:15, cut:true, enter(){ fov(52); cast(); },
        cues:[[.8, () => say('lz', '肉片下锅，数到十就捞，别煮老了。', 3000)], [4.2, () => say('jj', '辣锅那边是谁的筷子？我的丸子呢！', 3000)], [5.4, () => laughAll(['am', 'xm'])],
          [7.6, () => say('am', '炸鸡配拉茶，马来西亚最强组合 lah。', 3000)], [10.8, () => say('xm', '刚来的时候你还问我 A3 在哪，现在都会请大家吃火锅了。', 3600)]],
        step(t, dt){
          roomStep(C.set.room, dt);
          const a = .9 + t / 15 * 2.1, r = 4.1;
          camTo(RL(Math.sin(a) * r, 3.1, Math.cos(a) * r), RL(0, 1.25, 0), t < .05 ? 1 : camK(dt, 3));
        } },
      { /* ④ 关灯，端出蛋糕，唱生日歌，许愿，吹蜡烛 */ dur:15, enter(){
          const R = cast(); R.cake.visible = true; lightSet(SKY.dark); fov(50); for (const f of R.flames) f.visible = true; R.glow.visible = true; R.noSteam = true;
        },
        cues:[[.4, () => cap('关灯！', 1600)], [1.6, () => { melody(); sub('🎵 祝你生日快乐～', '大家', 5200); ['xm', 'jj', 'am', 'lz'].forEach(k => { C.A[k].talk = 5; }); }],
          [7.4, () => { C.A.me.smile = 1; think('许个愿……', 2600); }],
          [10.4, () => { const R = C.set.room; for (const f of R.flames) f.visible = false; R.glow.visible = false; g(() => noise(.35, .05, 900)); }],
          [11, () => { lightSet(SKY.room); C.set.room.noSteam = false; C.A.me.smile = 0; laughAll(['me', 'xm', 'jj', 'am', 'lz']); sub('生日快乐！！', '大家', 2800); }]],
        step(t, dt){
          roomStep(C.set.room, dt);
          const k = ease(t / 10);
          camTo(RL(1.3 - .3 * k, 2.6 - .2 * k, 1.2 - .5 * k), RL(-.05, 1.5, -1.7), t < .05 ? 1 : camK(dt, 2.5));
        } },
      { /* ⑤ 咚咚咚：宿管阿姨。……给我也来一碗。 */ dur:14, enter(){
          const R = cast(); R.door.rotation.y = 0; R.cake.visible = true; R.noSteam = false; for (const f of R.flames) f.visible = false; R.glow.visible = false; lightSet(SKY.room); fov(58); C.doorT = null;
          const A = C.A.au || (C.A.au = actor({shape:'chubby', skin:'white', head:'buns', face:'glasses', outfit:'shirt'})); scene.add(A.N.root);
          place(A, RX + 2.7, 0, RZ + RD + 1, Math.PI); A.sit = false; A.face = Math.PI; show('au');
        },
        cues:[[.5, () => { for (let i = 0; i < 3; i++) g(() => tone('square', 140, 90, .07, .14, i * .28)); sub('咚、咚、咚', null, 1600); }],
          [1.2, () => ['me', 'xm', 'jj', 'am', 'lz'].forEach(k => { const A = C.A[k]; A.laughT = null; A.yaw0 = .5; })],
          [2.6, () => { C.doorT = 0; }], [4, () => say('au', '几点了？还在寝室开火锅？', 2800)],
          [7.2, () => { const A = C.A.au; walkTo(A, RX + 2.2, RZ + 2.1, 1.2); }], [8.6, () => think('……完了。', 1600)],
          [10.2, () => say('au', '……给我也来一碗。', 3000)],
          [11.4, () => { ['me', 'xm', 'jj', 'am', 'lz'].forEach(k => { C.A[k].yaw0 = 0; }); laughAll(['me', 'xm', 'jj', 'am', 'lz']); }]],
        step(t, dt){
          roomStep(C.set.room, dt);
          const R = C.set.room; if (C.doorT != null){ C.doorT += dt; R.door.rotation.y = -1.5 * ease(C.doorT / 1.2); }
          if (t < 7) camTo(RL(-.6, 3.5, -3.1), RL(2.6, 1.6, RD), t < .05 ? 1 : camK(dt, 3));
          else { const k = ease((t - 7) / 4); camTo(RL(-1.6 + .4 * k, 3.2, -2.6 + .6 * k), RL(1 - .8 * k, 1.3, 1.2 - .6 * k), camK(dt, 2.5)); }
        } },
      { /* ⑥ 镜头退到天花板角上：一屋子人围着锅，宿管阿姨也坐下了 */ dur:9, enter(){
          cast(); lightSet(SKY.room); const A = C.A.au || (C.A.au = actor({shape:'chubby', skin:'white', head:'buns', face:'glasses', outfit:'shirt'})); scene.add(A.N.root); sitAt(A, 5); show('au'); fov(58);
        },
        cues:[[4.5, () => { titleEl.textContent = '生日快乐'; titleEl.classList.add('on'); }]],
        step(t, dt){
          roomStep(C.set.room, dt);
          const k = ease(t / 8.5);
          camTo(RL(-1.4 - 2.4 * k, 2.6 + 1.2 * k, 1.6 + 1.6 * k), RL(0, 1.1, -.3), t < .05 ? 1 : camK(dt, 2));
          if (Math.floor(t * 1.3) % 4 === 0 && C.A.am && C.A.am.laughT == null) C.A.am.laughT = C.A.am.tt;
        } }
    ];
  }


  /* ---------- 第 5 章开头：在二园看一场比赛，发誓要当车手 ---------- */
  /* 真的在二园的雪邦赛道上拍（js/92-f1park.js 的 XF1：PT 赛道中线、TAN 切线、NOR 法线、SF 起点线），六辆车用 makeCar 临时造，
     马上从 cars 里拿出来（游戏的物理、远近细节都不管它们），播完释放（几何是车型缓存，共用；只释放各自的车漆）。 */
  function f1Cars(){
    const F = window.XF1; if (!F || typeof makeCar !== 'function') return null;
    const gr = mine(new THREE.Group()); scene.add(gr); const S = {gr, cars:[]}, paints = [];
    const LOOK = [['lambo', '#d63a2f'], ['p911', '#f2c64a'], ['mase', '#2a5bd6'], ['lambo', '#1f8a55'], ['p911', '#f3f1ea'], ['mase', '#7442c2']];
    const step = F.LEN / F.N;
    LOOK.forEach(([kind, col], j) => {
      const c = g(() => makeCar(kind, col, 0, 0, 0), null); if (!c) return;
      const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1);
      paints.push(c.paint); shareAll(c.root); c.root.userData.shared = false; mine(c.root); gr.add(c.root);
      for (const w of c.fine || []) w.visible = true;
      /* the grid: two by two behind the start line */
      S.cars.push({c, s:(F.SF - 6 - Math.floor(j / 2) * 4) * step, lane:j % 2 ? -3.2 : 3.2, v:0, top:62 + (5 - j) * 1.6 + Math.random()});
    });
    gr.userData.ownMats = paints;
    return S;
  }
  /* move the cars along the centre line (s in metres from point 0), each in its lane, wheels spinning */
  function f1Step(S, dt, go){
    if (!S) return; const F = XF1, step = F.LEN / F.N;
    for (const o of S.cars){
      if (go) o.v = Math.min(o.top, o.v + 16 * dt);
      o.s += o.v * dt;
      const f = ((o.s / step) % F.N + F.N) % F.N, i = Math.floor(f), k = f - i, a = F.PT[i], b = F.PT[(i + 1) % F.N], t = F.TAN[i], n = F.NOR[i];
      const x = a[0] + (b[0] - a[0]) * k + n[0] * o.lane, z = a[1] + (b[1] - a[1]) * k + n[1] * o.lane;
      o.c.root.position.set(x, g(() => groundAt(x, z), 0), z); o.c.root.rotation.y = Math.atan2(t[0], t[1]);
      for (const w of o.c.wheels) w.rotation.x += o.v / .38 * dt;
      o.lane += (Math.sin(o.s * .004 + o.top) * 2.6 - o.lane) * Math.min(1, dt * .4);
    }
  }
  const f1At = (i, off, up) => { const F = XF1, j = ((Math.round(i) % F.N) + F.N) % F.N, p = F.PT[j], n = F.NOR[j]; return V(p[0] - n[0] * off, (up || 0), p[1] - n[1] * off); };   /* off > 0: the grandstand side */
  function f1Shots(){
    if (!SKY.track) SKY.track = preset(P3.day, P3.day, 0, {});
    const F = XF1, SF = F.SF, GS = SF + 60;   /* the main grandstand faces the straight about 180 m after the line */
    const ben = g(() => XQD.npcs.ben, null);
    const whoosh = () => g(() => { noise(1.1, .09, 520); tone('sawtooth', 210, 120, .9, .035); });
    /* me and Ben at the fence in front of the main grandstand, facing the track (also when a shot is entered cold) */
    const fence = () => {
      need('f1', f1Cars);
      const P = C.A.me || (C.A.me = actor(g(() => NW.look, null))); scene.add(P.N.root);
      const B = C.A.ben || (C.A.ben = actor(Object.assign({shape:ben && ben.shape}, ben && ben.look || {skin:'galaxy', outfit:'hero', neck:'chain'}))); scene.add(B.N.root);
      const p = f1At(GS, 11), q = f1At(GS + 2, 11), face = Math.atan2(F.NOR[GS][0], F.NOR[GS][1]);
      place(P, p.x, g(() => groundAt(p.x, p.z), 0), p.z, face); place(B, q.x, g(() => groundAt(q.x, q.z), 0), q.z, face); P.face = B.face = face; P.sit = B.sit = false;
      show('me', 'ben');
    };
    return [
      { /* ① 二园全景，发车格上一排车 */ dur:8, fadeIn:1, enter(){
          inWorld(); lightSet(SKY.track); fov(50); hideActors(); NW.root.visible = false;
          need('f1', f1Cars); f1Step(C.set.f1, 0, false);
          camTo(f1At(SF + 10, 24, 11), f1At(SF - 10, 0, 1));
        },
        cues:[[.6, () => cap(window.XKart ? '汽车游乐园二园 · 卡丁车场\n周末跑车赛' : '汽车游乐园二园 · 雪邦赛道\n周末耐力赛', 3800)], [4.6, () => { g(() => { tone('sine', 660, 660, .25, .08); tone('sine', 660, 660, .25, .08, .6); tone('sine', 990, 990, .5, .1, 1.2); }); }],
          [6, () => sub('发车！', '解说员', 1800)]],
        step(t, dt){ f1Step(C.set.f1, dt, t > 6); const k = ease(t / 8); camTo(f1At(SF + 10 - 4 * k, 24 - 6 * k, 11 - 4 * k), f1At(SF - 10 + 8 * k, 0, 1), t < .05 ? 1 : camK(dt, 2)); } },
      { /* ② 贴着赛道边，一辆辆擦着镜头冲过去 */ dur:7, cut:true, enter(){ fov(62); },
        cues:[[.3, whoosh], [1.4, whoosh], [2.6, whoosh]],
        step(t, dt){ f1Step(C.set.f1, dt, true); camTo(f1At(SF + 22, 9.5, 1.1), f1At(SF + 8, 0, 1.2), t < .05 ? 1 : camK(dt, 6)); } },
      { /* ③ 看台前的栏杆边：我和 Ben 师傅 */ dur:11, enter(){
          fov(54); hideActors(); fence(); C.A.me.look = .4;
          /* the pack comes round again: put it just before the stand */
          C.set.f1.cars.forEach((o, j) => { o.s = (GS - 40 - j * 9) * F.LEN / F.N; o.v = o.top; });
          C.f1p = f1At(GS + 6, 17, 2.2); C.f1q = V((C.A.me.x + C.A.ben.x) / 2, C.A.me.y + 1.9, (C.A.me.z + C.A.ben.z) / 2);
          camTo(C.f1p, C.f1q);
        },
        cues:[[.6, whoosh], [1.6, () => { C.A.ben.talk = 3.4; sub(window.XKart ? '看到没有？一百多公里过弯，离墙就一个巴掌。' : '看到没有？两百多公里，过弯离墙就一个巴掌。', 'Ben 师傅', 3800); }], [5.4, () => { C.A.me.look = 0; C.A.me.up = .3; think('……好帅。', 2600); }], [8.2, whoosh]],
        step(t, dt){ f1Step(C.set.f1, dt, true); const k = ease(t / 11); camTo(C.f1p.clone().lerp(f1At(GS + 1, 15, 2.6), k), C.f1q, t < .05 ? 1 : camK(dt, 2)); } },
      { /* ④ 冲线 */ dur:6, cut:true, enter(){
          fov(46); hideActors(); need('f1', f1Cars).cars.forEach((o, j) => { o.s = (SF - 30 - j * 7) * F.LEN / F.N; o.v = o.top; });
        },
        cues:[[.2, whoosh], [1.1, () => { sub('冠军！！', '解说员', 2400); g(() => noise(2.4, .06, 1400)); }]],
        step(t, dt){ f1Step(C.set.f1, dt, true); camTo(f1At(SF, -12, 2.4), f1At(SF - 2, 0, 1), t < .05 ? 1 : camK(dt, 4)); } },
      { /* ⑤ 发誓 */ dur:12, enter(){
          fov(44); fence(); const P = C.A.me; P.up = 0; P.look = 0;
          const fwd = V(F.NOR[GS][0], 0, F.NOR[GS][1]);   /* from the fence towards the track: the camera stands there, looking back at my face */
          C.f1p = V(P.x + fwd.x * 3.2 - fwd.z * 1.2, P.y + 2.4, P.z + fwd.z * 3.2 + fwd.x * 1.2); C.f1q = V(P.x, P.y + 2.1, P.z);
          camTo(C.f1p, C.f1q);
        },
        cues:[[.8, () => think('总有一天，我也要在这条赛道上拿第一。', 3800)], [5, () => { C.A.ben.talk = 4.4; sub('想当车手？那就从明天开始，每天给我练。', 'Ben 师傅', 3200); }],
          [8.4, () => { C.A.ben.talk = 3; sub('先改车，再去一园练跳台和 8 字，最后回来跑这条赛道。', 'Ben 师傅', 3400); }]],
        step(t, dt){ f1Step(C.set.f1, dt, true); const k = ease(t / 12); camTo(C.f1p.clone().lerp(C.f1q, .25 * k), C.f1q, t < .05 ? 1 : camK(dt, 2)); } }
    ];
  }


  /* ================= 临时场景五：A3 图书馆的自习区（第 3 章：自习一整天，看粉红色的夕阳） ================= */
  /* 奶娃大小的一层阅览区：22 × 14 米、层高 7.5 米。北面整面落地大窗（窗格是细细的白框），窗外是画出来的天和远处的校园剪影：
     白天一张、粉红色傍晚一张，延时的时候交叉淡入淡出。两排长木桌、台灯，东西两面墙是书架，西墙上一个挂钟（指针跟着延时转）。
     局部原点：屋子正中的地面，北面（−z）是窗。 */
  const LX = 5200, LZ = -5600, LW = 11, LD = 7, LH = 7.5;
  function skyTex(pink){
    return canvasTex(1024, 384, (c, w, h) => {
      const gd = c.createLinearGradient(0, 0, 0, h);
      if (pink){ gd.addColorStop(0, '#8a6fe0'); gd.addColorStop(.3, '#e48ad8'); gd.addColorStop(.58, '#ff9cc8'); gd.addColorStop(.8, '#ffb8a8'); gd.addColorStop(1, '#ffe0a8'); }
      else { gd.addColorStop(0, '#5aa0e6'); gd.addColorStop(.7, '#a8d8f0'); gd.addColorStop(1, '#d9eef7'); }
      c.fillStyle = gd; c.fillRect(0, 0, w, h);
      /* the sun low over the hills on the pink one, a few clouds lit from below */
      if (pink){ const sg = c.createRadialGradient(w * .62, h * .78, 4, w * .62, h * .78, 120); sg.addColorStop(0, 'rgba(255,240,200,1)'); sg.addColorStop(.25, 'rgba(255,200,160,.7)'); sg.addColorStop(1, 'rgba(255,170,170,0)'); c.fillStyle = sg; c.fillRect(0, 0, w, h); }
      const r = mkRng(pink ? 12 : 7);
      for (let i = 0; i < 7; i++){ const x = r() * w, y = h * (.12 + r() * .4), s = 40 + r() * 70; c.fillStyle = pink ? 'rgba(255,190,205,.75)' : 'rgba(255,255,255,.85)';
        for (let k = 0; k < 5; k++){ c.beginPath(); c.ellipse(x + (k - 2) * s * .35, y + Math.sin(k) * 6, s * .4, s * .16, 0, 0, 7); c.fill(); } }
      /* hills, palms and the campus roofs as a silhouette along the bottom */
      c.fillStyle = pink ? '#5b3d5e' : '#5f8a5a'; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, h * .8 - Math.sin(x * .006) * 22 - Math.sin(x * .017) * 8); c.lineTo(w, h); c.fill();
      c.fillStyle = pink ? '#3e2a44' : '#3f6b44';
      for (let i = 0; i < 9; i++){ const x = 60 + i * 110 + r() * 30, y = h * .86; c.fillRect(x - 2, y - 46, 4, 46); for (let k = 0; k < 7; k++){ const a = k / 7 * Math.PI - Math.PI; c.beginPath(); c.ellipse(x + Math.cos(a) * 18, y - 48 + Math.sin(a) * 8, 20, 5, a, 0, 7); c.fill(); } }
      c.fillStyle = pink ? '#4a3148' : '#c9b9a0';
      for (const [x, bw, bh] of [[120, 120, 60], [300, 90, 46], [520, 160, 70], [740, 110, 52]]){ c.fillRect(x, h - bh - 4, bw, bh); c.fillStyle = pink ? '#7a3a3a' : '#b5442a'; c.fillRect(x - 6, h - bh - 14, bw + 12, 12); c.fillStyle = pink ? '#4a3148' : '#c9b9a0'; }
    });
  }
  function buildLibrary(){
    const gr = mine(new THREE.Group()); scene.add(gr); const S = {gr};
    const k = K(), b = k.KB(), X = x => LX + x, Z = z => LZ + z;
    const ft = canvasTex(128, 128, c => { c.fillStyle = '#9a8a76'; c.fillRect(0, 0, 128, 128); c.strokeStyle = 'rgba(60,45,30,.35)'; c.lineWidth = 2; for (let y = 0; y <= 128; y += 32){ c.beginPath(); c.moveTo(0, y); c.lineTo(128, y); c.stroke(); } }, [LW, LD]);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * LW, 2 * LD), new THREE.MeshStandardMaterial({map:ft, roughness:.7}));
    fl.rotation.x = -Math.PI / 2; fl.position.set(X(0), .01, Z(0)); fl.receiveShadow = SHADOW(); gr.add(fl);
    const WALL = '#ece6da';
    k.kSign(b, 'x', X(-LW), Z(-LD), Z(LD), 0, LH, 1, null, WALL); k.kSign(b, 'x', X(LW), Z(-LD), Z(LD), 0, LH, -1, null, WALL); k.kSign(b, 'z', Z(LD), X(-LW), X(LW), 0, LH, -1, null, WALL);
    k.kQuad(b, [X(-LW), LH, Z(-LD)], [X(LW), LH, Z(-LD)], [X(LW), LH, Z(LD)], [X(-LW), LH, Z(LD)], '#f4f0e6');
    /* the north wall is all window: a low sill, thin white mullions and transoms */
    const z0 = Z(-LD);
    k.kBox(b, X(-LW), 0, z0, X(LW), .5, z0 + .25, '#d8d0c0');
    for (let x = -LW; x <= LW + .01; x += 2.75) k.kBox(b, X(x) - .07, .5, z0, X(x) + .07, LH, z0 + .14, '#f6f6f2', '');
    for (const y of [.5, 3.6, LH - .05]) k.kBox(b, X(-LW), y - .06, z0, X(LW), y + .06, z0 + .14, '#f6f6f2', '');
    /* bookshelves on the side walls: cases full of coloured spines */
    const COLS = ['#b5442a', '#2f6f3e', '#e0b03a', '#2a3f8f', '#8a5a3c', '#5b2a86', '#c86a8a', '#3a7d8c'];
    const r = mkRng(3);
    for (const s of [-1, 1]) for (let z = -LD + 1; z < LD - 1; z += 2.4){
      const xw = s * LW, xi = s * (LW - .9);
      k.kBox(b, X(Math.min(xw, xi)), 0, Z(z), X(Math.max(xw, xi)), 4.2, Z(z + 2.2), '#7a5434');
      for (let sh = 0; sh < 4; sh++){ const y = .3 + sh * 1.0; let zz = z + .1;
        while (zz < z + 2.05){ const wdt = .08 + r() * .07, ht = .6 + r() * .25; const a1 = xi - s * .02, a2 = xi + s * .25; k.kBox(b, X(Math.min(a1, a2)), y, Z(zz), X(Math.max(a1, a2)), y + ht, Z(zz + wdt), COLS[(r() * COLS.length) | 0], ''); zz += wdt + .01; } } }
    /* two long study tables with green lamps */
    for (const tz of [-3.6, .4]){
      k.kBox(b, X(-6), 1.15, Z(tz - .9), X(6), 1.27, Z(tz + .9), '#a8743f');
      for (const lx of [-5.6, 5.6]) for (const lz of [-.75, .75]) k.kBox(b, X(lx) - .07, 0, Z(tz + lz) - .07, X(lx) + .07, 1.15, Z(tz + lz) + .07, '#7a5434');
      for (const lx of [-4, 0, 4]){ k.kBox(b, X(lx) - .04, 1.27, Z(tz) - .04, X(lx) + .04, 1.75, Z(tz) + .04, '#c9a64a'); k.kBox(b, X(lx) - .35, 1.7, Z(tz) - .16, X(lx) + .35, 1.86, Z(tz) + .16, '#2f6f3e'); }
      for (let i = -5; i <= 5; i += 2) for (const s of [-1, 1]) k.kBox(b, X(i) - .3, .5, Z(tz + s * 1.35) - .3, X(i) + .3, .58, Z(tz + s * 1.35) + .3, '#8a5c30');
    }
    const room = kitMesh(b, {roughness:.8}); room.receiveShadow = SHADOW(); gr.add(room);
    /* the view: day and pink, crossfaded (the pink one in front) */
    const vg = new THREE.PlaneGeometry(2 * LW + 6, LH + 3);
    S.day = new THREE.Mesh(vg, new THREE.MeshBasicMaterial({map:skyTex(false), toneMapped:false, fog:false})); S.day.position.set(X(0), LH / 2 + .6, z0 - 3); gr.add(S.day);
    S.pink = new THREE.Mesh(vg, new THREE.MeshBasicMaterial({map:skyTex(true), transparent:true, opacity:0, depthWrite:false, toneMapped:false, fog:false})); S.pink.position.set(X(0), LH / 2 + .6, z0 - 2.9); gr.add(S.pink);
    /* a glow of evening light lying across the floor in front of the window */
    S.glow = new THREE.Mesh(new THREE.PlaneGeometry(2 * LW, 6), new THREE.MeshBasicMaterial({color:'#ff9ec0', transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending}));
    S.glow.rotation.x = -Math.PI / 2; S.glow.position.set(X(0), .03, z0 + 3.2); gr.add(S.glow);
    /* the wall clock (west wall), hands turn with the time-lapse */
    { const cg = new THREE.Group(); cg.position.set(X(-LW + .05), 5.4, Z(-1)); cg.rotation.y = Math.PI / 2; gr.add(cg);
      cg.add(new THREE.Mesh(new THREE.CircleGeometry(.6, 28), new THREE.MeshStandardMaterial({color:'#ffffff', roughness:.4})));
      cg.add(new THREE.Mesh(new THREE.TorusGeometry(.6, .05, 6, 28), new THREE.MeshStandardMaterial({color:'#2b2a26'})));
      const hm = new THREE.MeshBasicMaterial({color:'#2b2a26'});
      S.hh = new THREE.Mesh(new THREE.BoxGeometry(.05, .32, .02).translate(0, .16, .02), hm); S.mh = new THREE.Mesh(new THREE.BoxGeometry(.035, .48, .02).translate(0, .24, .03), hm); cg.add(S.hh, S.mh); }
    /* our books: two piles that grow through the day, an open book in front of each of us, a coffee */
    { const bm = new THREE.MeshStandardMaterial({vertexColors:false, color:'#d8d2c4', roughness:.7}); S.piles = [];
      for (const [px, pz] of [[-1.4, -4.1], [1.5, -4.1]]){ const p = new THREE.Group(); p.position.set(X(px), 1.27, Z(pz)); gr.add(p); S.piles.push(p);
        for (let i = 0; i < 8; i++){ const m = new THREE.Mesh(new THREE.BoxGeometry(.55, .1, .4), new THREE.MeshStandardMaterial({color:COLS[i % COLS.length], roughness:.7})); m.position.set((r() - .5) * .06, .05 + i * .1, 0); m.rotation.y = (r() - .5) * .3; p.add(m); } }
      for (const px of [-.6, .6]){ const o = new THREE.Mesh(new THREE.BoxGeometry(.6, .03, .42), bm); o.position.set(X(px), 1.29, Z(-3.15)); gr.add(o); }
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(.08, .07, .2, 12), new THREE.MeshStandardMaterial({color:'#6b3e20'})); cup.position.set(X(1.1), 1.37, Z(-3.2)); gr.add(cup); }
    return S;
  }
  /* time of day in the library, 0 = morning, 1 = pink evening: the window crossfade, the light, the clock, the book piles */
  function libTime(S, k){
    if (!S) return;
    S.pink.material.opacity = clamp01((k - .55) / .35); S.glow.material.opacity = .35 * clamp01((k - .6) / .3);
    const hrs = 8 + k * 10.5; S.hh.rotation.z = -hrs / 12 * Math.PI * 2; S.mh.rotation.z = -hrs * Math.PI * 2;
    S.piles.forEach(p => p.children.forEach((m, i) => { m.visible = i < 2 + Math.round(k * 6); }));
    const P = SKY.libLive; if (!P) return;
    const a = SKY.libDay, b = SKY.libPink, t = clamp01((k - .45) / .45);
    for (const f of P3_COL) P[f].copy(a[f]).lerp(b[f], t); for (const f of P3_NUM) P[f] = a[f] + (b[f] - a[f]) * t; P.d.copy(a.d).lerp(b.d, t).normalize();
    if (WORLD.light === P){ tgt = P; g(() => applyTime(1)); }
  }
  function libraryShots(){
    if (!SKY.libDay){
      const C3 = c => new THREE.Color(c);
      SKY.libDay = preset(P3.day, P3.day, 0, {hs:C3('#fff6e6'), hi:1.0, si:.9, fn:400, ff:1200, win:0, lamp:0, stars:0, moon:0}); SKY.libDay.d = V(-.1, .8, -.6).normalize();
      SKY.libPink = preset(P3.dusk, P3.dusk, 0, {hs:C3('#ffc4d6'), hg:C3('#6a4a60'), hi:1.05, sc:C3('#ff9fb8'), si:1.0, fn:400, ff:1200, win:.6, lamp:.9, glow:1.4}); SKY.libPink.d = V(.15, .22, -1).normalize();
      SKY.libLive = preset(P3.day, P3.day, 0, {});
    }
    const jj = g(() => XQD.npcs.juanjuan, null);
    const LL = (x, y, z) => V(LX + x, y, LZ + z);
    const cast = () => {
      const S = need('lib', buildLibrary); inSet(SKY.libLive);
      const P = C.A.me || (C.A.me = actor(g(() => NW.look, null))); scene.add(P.N.root);
      const J = C.A.jj || (C.A.jj = actor(Object.assign({shape:jj && jj.shape}, jj && jj.look || {skin:'white', face:'glasses', back:'bag', hand:'coffee'}))); scene.add(J.N.root);
      if (!P.libSet){ place(P, LX - .6, .55, LZ - 2.25, Math.PI); P.sit = true; P.face = null; P.libSet = true; }
      if (!J.libSet){ place(J, LX + .6, .55, LZ - 2.25, Math.PI); J.sit = true; J.face = null; J.libSet = true; }
      show('me', 'jj'); return S;
    };
    return [
      { /* ① 早上八点，A3 图书馆：两个人，两摞书 */ dur:8, fadeIn:1, enter(){ hideActors(); const S = cast(); libTime(S, 0); fov(50); camTo(LL(3.2, 3.2, 1.6), LL(-.2, 1.7, -3)); },
        cues:[[.6, () => cap('A3 图书馆 · 早上八点\n期末周', 3600)], [4.2, () => { C.A.jj.talk = 3; sub('今天不把这三章背完，我们就不走！', '卷卷', 3400); }]],
        step(t, dt){ const k = ease(t / 8); camTo(LL(3.2 - 1 * k, 3.2, 1.6 - .6 * k), LL(-.2, 1.7, -3)); } },
      { /* ② 延时：钟转，光走，书越摞越高 */ dur:10, enter(){ hideActors(); cast(); fov(56); },
        cues:[[.5, () => cap('……', 2000)], [5, () => think('翻书，划线，再翻书。', 2600)]],
        step(t){ const S = C.set.lib, k = clamp01(t / 10) * .82; libTime(S, k);
          C.A.me.yaw0 = Math.sin(t * 3.1) * .25; C.A.jj.yaw0 = Math.sin(t * 2.6 + 1) * .25; C.A.me.roll0 = Math.sin(t * 1.7) * .06;
          camTo(LL(-7.5, 4.6, 5.2), LL(0, 2.2, -3.4)); } },
      { /* ③ 傍晚：抬头，整面窗都是粉红色的天 */ dur:12, enter(){ hideActors(); const S = cast(); libTime(S, .9); fov(54); C.A.me.yaw0 = C.A.jj.yaw0 = 0; C.A.me.roll0 = 0; },
        cues:[[1.2, () => { C.A.me.up = .5; }], [2.2, () => think('学了一整天。抬头的时候，天已经变成粉红色了。', 3800)],
          [6.6, () => { C.A.jj.up = .45; C.A.jj.talk = 3; sub('哇……我们学校的窗户怎么这么大。', '卷卷', 3400); }]],
        step(t, dt){ libTime(C.set.lib, .9 + .1 * clamp01(t / 12)); const k = ease(t / 12);
          camTo(LL(.2, 3.1 + .2 * k, 2.2 - 1.2 * k), LL(0, 3.0 + .6 * k, -LD), t < .05 ? 1 : camK(dt, 2)); } },
      { /* ④ 站到窗边：两个剪影，粉红色的天 */ dur:10, enter(){ hideActors(); cast(); libTime(C.set.lib, 1); fov(50);
          const P = C.A.me, J = C.A.jj; P.sit = J.sit = false; P.up = J.up = 0;
          place(P, LX - 1.9, 0, LZ - LD + 2.5, Math.PI); place(J, LX + 1.7, 0, LZ - LD + 2.5, Math.PI);   /* between the first table and the window */ walkTo(P, LX - .7, LZ - LD + 1.3, 1.4); walkTo(J, LX + .7, LZ - LD + 1.4, 1.3); P.face = J.face = Math.PI; },
        cues:[[5.6, () => think('……明天，也来这里。', 3000)]],
        step(t, dt){ const k = ease(t / 10); camTo(LL(.4, 1.6 + .5 * k, 3.6 - 1.2 * k), LL(0, 2.8, -LD), t < .05 ? 1 : camK(dt, 2)); } }
    ];
  }

  /* ---------- 播放、换镜头、结束 ---------- */
  function begin(kind){
    C.on = true; C.kind = kind; C.done = false; C.fov = 0; C.paused = gx.paused; C.nwVis = NW.root.visible; C.dt = 0;
    gx.paused = true; for (const k in keys) keys[k] = false; g(() => engineUpdate(0, 0, false));
    document.body.classList.add('cine'); skipEl.classList.toggle('on', kind === 'film');
    radioDuck(true); worldSave(); clearText(); beamsHide();
  }
  /* the tall glowing marker beams (check-in coins, pick-up rings, activity starts, the delivery target…: every mesh on beamGeo, js/10-world.js)
     cut straight through a shot of the sky; off for the length of a cutscene, each back as it was after */
  let beamsOff = null;
  function beamsHide(){
    if (beamsOff || typeof beamGeo === 'undefined') return; beamsOff = [];
    scene.traverse(o => { if (o.isMesh && o.geometry === beamGeo){ beamsOff.push([o, o.visible]); o.visible = false; } });
    /* and the walk-mode check-in coins (js/10-world.js CPS): one floats 2.4 m over the A3 plaza, right where the 大一 ending stands everyone */
    if (typeof CPS !== 'undefined') for (const cp of CPS) if (cp.g){ beamsOff.push([cp.g, cp.g.visible]); cp.g.visible = false; }
  }
  function beamsShow(){ if (!beamsOff) return; for (const [o, v] of beamsOff) o.visible = v; beamsOff = null; }
  function play(id, o){
    o = o || {};
    if (C.on || !['intro', 'ending', 'birthday', 'f1', 'library', 'year1'].includes(id)) return false;
    if (id === 'f1' && !window.XF1) return false;
    if (typeof mode !== 'undefined' && mode !== 'naiwa') return false;
    if (g(() => titleOpen, false) || !K() || typeof makeNaiwa !== 'function') return false;
    begin('film'); C.id = id; C.onDone = typeof o.onDone === 'function' ? o.onDone : null;
    C.shots = id === 'intro' ? (o.quick ? introQuick(o) : introShots(o)) : id === 'ending' ? endingShots() : id === 'year1' ? yearShots() : id === 'f1' ? f1Shots() : id === 'library' ? libraryShots() : birthdayShots();
    /* straight to black (no fade from the game), then the first shot fades in */
    NW.root.visible = false; fadeEl.style.transition = 'none'; fade(1); void fadeEl.offsetWidth; fadeEl.style.transition = '';
    C.i = -1; C.next = 0; C.ph = 'out'; C.ft = 0;
    return true;
  }
  function enterShot(i){
    C.i = i; C.t = 0; const s = C.shots[i]; C.cues = (s.cues || []).slice().sort((a, b) => a[0] - b[0]); clearText();
    s.enter(); s.step(0, 0); setActors(); camApply();
  }
  function frameFilm(dt){
    C.dt = dt;
    if (C.id === 'intro' && C.i < 3 && C.shots.length > 4 && (C.warm = (C.warm || 0) + dt) > .5){ C.warm = 0; XHall.warm(); }
    if (C.ph === 'out'){
      /* fading to black: the next shot (or the end) once it is dark */
      C.ft += dt; const s = C.shots[C.i];
      if (s && C.i >= 0) { s.step(C.t, dt); C.t += dt; setActors(); camApply(); }
      if (C.ft >= .4){
        if (C.next >= C.shots.length || C.next < 0){ end(); return; }
        enterShot(C.next); C.ph = 'play'; fadeEl.style.transitionDuration = (C.shots[C.i].fadeIn || .38) + 's'; fade(0);
        setTimeout(() => { fadeEl.style.transitionDuration = ''; }, 1200);
      }
      return;
    }
    const s = C.shots[C.i]; if (!s) return;
    C.t += dt;
    while (C.cues.length && C.cues[0][0] <= C.t){ const f = C.cues.shift()[1]; g(f); }
    s.step(C.t, dt); setActors(); camApply();
    if (C.t >= s.dur) nextShot();
  }
  function nextShot(){
    if (!C.on || C.kind !== 'film' || C.ph !== 'play') return;
    const n = C.i + 1;
    /* the intro ends on the gameplay camera behind 奶娃: no black, just the bars going away */
    if (n >= C.shots.length){ if (C.id === 'intro'){ end(); return; } C.next = n; C.ph = 'out'; C.ft = 0; fade(1); return; }
    if (C.shots[n].cut){ enterShot(n); return; }
    C.next = n; C.ph = 'out'; C.ft = 0; fade(1);
  }
  /* skip the whole film: to black, clear up, back in the game */
  function skip(){
    if (!C.on) return;
    if (C.kind === 'home'){ homeEnd(true); return; }
    if (C.ph === 'out' && C.next < 0) return;
    C.next = -1; C.ph = 'out'; C.ft = Math.max(C.ft, .12); fade(1); clearText();
  }
  function cleanup(){
    for (const k in C.set) freeSet(k);
    for (const k in C.A) freeActor(k);
    C.A = {}; C.set = {};
  }
  function end(){
    if (!C.on) return;
    const wasBlack = +fadeEl.style.opacity > .5;
    cleanup(); clearText(); worldRestore();
    NW.root.visible = true; NW.root.position.set(nw.x, nw.y, nw.z); NW.root.rotation.y = nw.h;
    finishCommon();
    const cb = C.onDone; C.onDone = null;
    if (cb) g(cb);
    if (mode === 'naiwa'){ playPose(_a, _b); camera.position.copy(_a); camera.lookAt(_b); }
    if (wasBlack) setTimeout(() => fade(0), 60);
  }
  function finishCommon(){
    C.on = false; C.kind = ''; C.ph = ''; C.shots = null;
    beamsShow();
    gx.paused = !!C.paused;
    document.body.classList.remove('cine'); skipEl.classList.remove('on'); radioDuck(false);
    g(() => canvas.focus({preventScroll:true}));
  }

  /* ================= 想家：抬头看客机 ================= */
  const HS = {line:'', night:false, onDone:null, k:0, P0:V(0, 0, 0), T0:V(0, 0, 0), vis:null};
  function homesick(line, o){
    o = o || {};
    if (C.on){ return; }
    if (typeof mode !== 'undefined' && mode !== 'naiwa'){ if (o.onDone) g(o.onDone); return; }
    const A = AIR();
    begin('home'); C.t = 0;
    HS.line = line || '……我想家了。'; HS.onDone = typeof o.onDone === 'function' ? o.onDone : null;
    HS.night = o.night != null ? !!o.night : g(() => cur.lamp > .7, false); HS.shown = false; HS.out = false;
    HS.d = null; HS.P0.copy(camera.position); _a.set(0, 0, -1).applyQuaternion(camera.quaternion); HS.T0.copy(camera.position).addScaledVector(_a, 10);
    C.camP.copy(HS.P0); C.camT.copy(HS.T0); HS.h0 = nw.h;
    if (A){
      if (!planeNear(nw.x, nw.z, 260)) planeOver(nw.x, nw.z, 2.4);
      HS.vis = {body:A.body.visible, decal:A.root.children[1] ? A.root.children[1].visible : true, trail:A.trail.visible, s:A.root.scale.x};
      /* at night only the blinking navigation lights: hide the body, and make the plane (so its lights) bigger for these seconds,
         or the lights would be a pixel at 500 m */
      if (HS.night){ A.body.visible = false; if (A.root.children[1]) A.root.children[1].visible = false; A.trail.visible = false; A.root.scale.setScalar(HS.vis.s * 2.6); }
      else A.trail.visible = true;
    }
    nw.spd = 0; nw.state = 'idle';
  }
  function frameHome(dt){
    C.t += dt; const t = C.t, A = AIR(), D = 6.2;
    const plane = A && A.on ? A.root.position : _a.set(nw.x + 60, 480, nw.z - 120);
    /* 奶娃 turns towards the plane and looks up */
    const want = Math.atan2(plane.x - nw.x, plane.z - nw.z);
    if (t < 4.8) nw.h += Math.atan2(Math.sin(want - nw.h), Math.cos(want - nw.h)) * Math.min(1, dt * 2.2);
    NW.root.rotation.y = nw.h; NW.root.position.set(nw.x, nw.y, nw.z);
    HS.k = t < 4.8 ? ease((t - .4) / 1.4) : 1 - ease((t - 4.8) / 1.2);
    /* behind 奶娃, pulled in when a wall or a post stands there (like the gameplay camera) */
    const h = nw.h, sx = -Math.sin(h), sz = -Math.cos(h); let d = 4.6;
    for (let i = 1; i <= 10; i++){ const dd = 4.6 * i / 10; if (g(() => hitsBuilding(nw.x + sx * dd, nw.z + sz * dd, .7), false)){ d = Math.max(1.8, dd - .6); break; } }
    HS.d = HS.d == null ? d : HS.d + (d - HS.d) * Math.min(1, dt * 6);
    const back = V(nw.x + sx * HS.d, nw.y + 1.5, nw.z + sz * HS.d), head = V(nw.x, nw.y + 2.5, nw.z);
    const up = ease((t - 1) / 1.8), look = head.clone().lerp(plane, up * .8);
    if (t < 4.8){ const k = ease(t / 1.3); camTo(HS.P0.clone().lerp(back, k), HS.T0.clone().lerp(look, k)); }
    else { playPose(_a, _b); const k = ease((t - 4.8) / 1.3); camTo(back.clone().lerp(_a, k), look.clone().lerp(_b, k)); }
    if (!HS.shown && t > 2.1){ HS.shown = true; think(HS.line, 2900); }
    camApply();
    if (t >= D) homeEnd(false);
  }
  function homeEnd(now){
    if (!C.on || C.kind !== 'home') return;
    const A = AIR();
    if (A && HS.vis){ A.root.scale.setScalar(HS.vis.s); A.body.visible = HS.vis.body; if (A.root.children[1]) A.root.children[1].visible = HS.vis.decal; A.trail.visible = HS.vis.trail; HS.vis = null; }
    HS.k = 0; clearText(); worldRestore(); finishCommon();
    if (now && mode === 'naiwa'){ playPose(_a, _b); camera.position.copy(_a); camera.lookAt(_b); }
    const cb = HS.onDone; HS.onDone = null; if (cb) g(cb);
  }
  /* the head tilting back while 奶娃 watches the plane (animNaiwa poses the player every frame after gx.frame) */
  if (typeof animNaiwa === 'function'){
    const base = animNaiwa;
    animNaiwa = function(dt, T){ base(dt, T); if (HS.k > 0 && C.kind === 'home'){ NW.body.rotation.x -= .32 * HS.k; NW.mouth.scale.y = Math.max(NW.mouth.scale.y, .02); } };
  }

  /* ================= 客机：在不在头顶、叫它飞过来 ================= */
  function planeNear(x, z, r){
    const A = AIR(); if (!A || !A.on || !A.root.visible) return false;
    return Math.hypot(A.root.position.x - x, A.root.position.z - z) < (r || 180);
  }
  /* route this pass of the plane over (x, z), reaching the overhead point in `inS` seconds (heading h, or keep the current one) */
  function planeOver(x, z, inS, h){
    const A = AIR(); if (!A) return;
    if (h == null) h = A.on ? A.root.rotation.y : Math.random() * Math.PI * 2;
    const R = 3300, v = 105, alt = A.on ? A.a.y : 450 + Math.random() * 60, dx = Math.sin(h), dz = Math.cos(h);
    A.a.set(x - dx * R, alt, z - dz * R); A.b.set(x + dx * R, alt, z + dz * R);
    A.dur = 2 * R / v; A.t = Math.max(.02, .5 - inS / A.dur); A.on = true; A.root.visible = true; A.root.rotation.set(0, h, 0);
    A.trail.visible = g(() => XQ.cfg.planes < 2, true); A.root.position.lerpVectors(A.a, A.b, A.t);
  }
  /* the next pass in 10–40 s over wherever the player is then */
  const SUM = {left:-1};
  function summonPlane(){ SUM.left = Math.random() * 25; }
  function summonTick(dt){
    if (SUM.left < 0 || C.on) return;
    if ((SUM.left -= dt) > 0) return;
    const A = AIR(); SUM.left = -1; if (!A) return;
    const px = typeof driving !== 'undefined' && driving ? driving.x : nw.x, pz = typeof driving !== 'undefined' && driving ? driving.z : nw.z;
    if (A.on){
      /* already up there: is it going to pass close anyway? */
      const dx = A.b.x - A.a.x, dz = A.b.z - A.a.z, L2 = dx * dx + dz * dz, s = ((px - A.a.x) * dx + (pz - A.a.z) * dz) / L2;
      if (s > A.t && Math.hypot(A.a.x + dx * s - px, A.a.z + dz * s - pz) < 150 && (s - A.t) * A.dur < 40) return;
    }
    planeOver(px, pz, 12 + Math.random() * 3, Math.random() * Math.PI * 2);
  }

  /* ================= 输入：跳过、下一个镜头 ================= */
  skipEl.addEventListener('click', e => { e.stopPropagation(); skip(); });
  hitEl.addEventListener('pointerdown', e => {
    if (!C.on) return; e.preventDefault(); e.stopPropagation();
    if (C.kind === 'home') homeEnd(true); else nextShot();
  });
  window.addEventListener('keydown', e => {
    if (!C.on || document.querySelector('dialog[open]')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (C.kind === 'home'){ homeEnd(true); return; }
    if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'NumpadEnter') skip();
    else if (e.code === 'Space' || e.code === 'ArrowRight') nextShot();
  }, true);

  /* ================= 接进游戏循环 ================= */
  { const base = Object.assign({}, gx);
    Object.assign(gx, {
      frame(dt, T){
        if (base.frame) base.frame(dt, T);
        summonTick(Math.max(0, Math.min(.1, dt || 0)));
        if (!C.on) return;
        dt = Math.max(0, Math.min(.1, dt || 0));
        if (typeof mode !== 'undefined' && mode !== 'naiwa' || g(() => titleOpen, false)){
          /* left the game (title menu, another mode): stop at once, the core still gets its onDone */
          if (C.kind === 'home') homeEnd(true); else end();
          return;
        }
        gx.paused = true;
        if (WORLD.light && tgt !== WORLD.light){ tgt = WORLD.light; applyTime(1); }
        if (WORLD.light){ wx.target = 0; wx.rain = 0; }
        /* a cutscene must never stop the game loop: on any error, end it and hand back */
        try { uiTick(dt); if (C.kind === 'home') frameHome(dt); else frameFilm(dt); }
        catch(e){ console.error('XCine', e); try { if (C.kind === 'home') homeEnd(true); else end(); } catch(e2){ C.on = false; gx.paused = false; document.body.classList.remove('cine'); fade(0); } }
      }
    }); }

  window.XCine = {
    play, homesick, planeNear:(x, z) => planeNear(x, z), summonPlane, skip,
    get busy(){ return C.on; },
    /* tests: jump to a shot of the film that is playing */
    shot(i){ if (!C.on || C.kind !== 'film' || !C.shots[i]) return false; C.next = i; C.ph = 'out'; C.ft = .4; fade(1); return true; },
    get state(){ return {on:C.on, kind:C.kind, id:C.id, shot:C.i, t:+(C.t || 0).toFixed(2), ph:C.ph}; }
  };
})();
