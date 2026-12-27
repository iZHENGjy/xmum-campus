/* XMUM 校园漫游 · 模式切换、输入、镜头、小地图、主循环 */
'use strict';
/* ---------- modes ---------- */
let mode = 'orbit', focusGoal = null;
const player = {x:campusNew(96, 238)[0], z:campusNew(96, 238)[1], yaw:0, pitch:0.05};
let camYaw = 0, camPitch = .32, camDist = 9;
const orbitSave = {pos:camera.position.clone(), tgt:controls.target.clone()};
const help = $('#help'), mini = $('#mini'), joyEl = $('#joy'), acts = $('#acts'), gstat = $('#gstat'), promptEl = $('#prompt');
function setHelp(){
  if (mode === 'orbit') help.innerHTML = '拖动旋转 · 滚轮或双指缩放 · 右键平移 · <b>点一栋楼</b>看介绍 · 右上角切到<b>奶娃</b>开车、<b>黑洞</b>吞校园，或回<b>菜单</b>' + (TOUCH ? '' : ' · <kbd>P</kbd> 游戏指南');
  else if (TOUCH) help.innerHTML = '左下摇杆走路（推到底是跑）· 拖动屏幕转头 · 点小地图看大地图 · 找 8 个金色打卡点';
  else help.innerHTML = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 走路 · <kbd>Shift</kbd> 跑 · 拖动鼠标转头 · <kbd>←</kbd><kbd>→</kbd> 转身 · <kbd>M</kbd> 地图 · <kbd>P</kbd> 指南 · 找 8 个金色打卡点';
  help.hidden = mode === 'walk' && TOUCH;
}
function setMode(m){
  if (m === mode) return;
  if (driving) leaveCar();
  closeShop();
  if (mode === 'hole') stopHole();
  if (mode === 'naiwa'){ gx.leave(); despawnChasers(); heat = 0; if (stunt.pts > 0) bankStunt(); comboEl.hidden = true; }
  if (mode === 'orbit'){ orbitSave.pos.copy(camera.position); orbitSave.tgt.copy(controls.target); }
  controls.enabled = m === 'orbit'; controls.autoRotate = false; focusGoal = null;
  if (m === 'walk'){ camera.fov = 70; camera.near = .2; if (!walkStart) walkStart = performance.now(); }
  else if (m === 'hole'){ camera.fov = 55; camera.near = .5; card.hidden = true; ac(); }
  else if (m === 'naiwa'){ camera.fov = 60; camera.near = .3; card.hidden = true; if (!walkStart) walkStart = performance.now(); ac(); if (!driving) camYaw = nw.h + Math.PI; }
  else { camera.fov = 50; camera.near = 2; camera.position.copy(orbitSave.pos); controls.target.copy(orbitSave.tgt); camera.lookAt(controls.target); fitShadow(0, 0, 640); }
  if (m !== 'naiwa'){ engineUpdate(0, 0, false); }
  camera.updateProjectionMatrix(); mode = m;
  ['orbit', 'walk', 'naiwa', 'hole'].forEach(k => $('#m-' + k).setAttribute('aria-pressed', String(m === k)));
  document.body.classList.toggle('naiwa', m === 'naiwa' || m === 'hole'); document.body.dataset.mode = m;
  mini.hidden = m === 'orbit'; joyEl.hidden = !(m !== 'orbit' && TOUCH);
  acts.hidden = gstat.hidden = compass.hidden = m !== 'naiwa'; promptEl.hidden = !(m === 'naiwa' || m === 'hole'); hstat.hidden = m !== 'hole';
  NW.root.visible = m !== 'hole';
  if (m === 'naiwa') keyTip.off = true;
  if (m === 'hole') startHole();
  setHelp(); updateActs(); canvas.focus({preventScroll:true});
}
$('#m-orbit').addEventListener('click', () => setMode('orbit'));
$('#m-walk').addEventListener('click', () => setMode('walk'));
$('#m-naiwa').addEventListener('click', () => setMode('naiwa'));
$('#m-hole').addEventListener('click', () => setMode('hole'));
const actF = $('#act-f'), actSp = $('#act-sp'), actR = $('#act-r'), actQ = $('#act-q');
function updateActs(){
  actF.querySelector('b').textContent = driving ? '下车' : '上车';
  actSp.querySelector('b').textContent = driving ? '漂移' : '跳';
  actR.querySelector('b').textContent = driving ? '喇叭' : '大笑';
  actQ.disabled = !!driving;
  const aw = $('#act-w'); if (aw) aw.disabled = !!driving;
}
function doF(){
  if (mode !== 'naiwa' || gx.paused) return;
  if (typeof raceTryF === 'function' && raceTryF()) return;   /* in a race F only ever puts you back in your own race car (js/92-racing.js) */
  if (!driving && typeof roomTryF === 'function' && roomTryF()) return;   /* classroom doors (js/87-classroom.js) */
  if (driving){
    const sp = Math.hypot(driving.vx, driving.vz);
    if (sp > 12) eject(sp * .8); else leaveCar();
  } else if (nw.state !== 'fly'){ const c = nearestCar(); if (c) enterCar(c); }
}
function doR(){ if (mode !== 'naiwa' || gx.paused) return; if (driving) sfx.horn(); else footAction('laugh'); }
const holdBtn = (el, on, off) => {
  el.addEventListener('pointerdown', e => { e.preventDefault(); ac(); el.classList.add('on'); on(); });
  const up = () => { el.classList.remove('on'); off && off(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up); el.addEventListener('lostpointercapture', up);
};
holdBtn(actF, doF); holdBtn(actR, doR); holdBtn(actQ, () => footAction('pose'));
holdBtn(actSp, () => { keys.Space = true; if (!driving) footAction('jump'); }, () => { keys.Space = false; });

/* ---------- info card ---------- */
const card = $('#card'); let cardInfo = null;
function infoPos(i){ if (i.wx != null) return [i.wx, i.wz]; if (i.spawn) return [i.spawn[0], i.spawn[1]]; return [0, 0]; }
function showCard(info){
  cardInfo = info;
  $('#ctag').textContent = info.tag; $('#cname').textContent = info.name; $('#cdesc').textContent = info.desc;
  $('#cmeta').textContent = info.floors ? '约 ' + info.floors + ' 层' : '';
  card.hidden = false;
  if (mode === 'orbit'){ const [x, z] = infoPos(info); focusGoal = new THREE.Vector3(x, 0, z); }
}
$('#cardx').addEventListener('click', () => { card.hidden = true; cardInfo = null; });
$('#cardwalk').addEventListener('click', () => {
  const i = cardInfo; if (!i) return;
  let x, z, yaw;
  if (i.spawn){ [x, z, yaw] = i.spawn; }
  else { const p = frontPoint(i) || [i.wx, i.wz + i.wd]; [x, z] = p; yaw = i.wrot; }
  player.x = x; player.z = z; player.yaw = yaw || 0; player.pitch = .18;
  card.hidden = true; setMode('walk');
});

/* ---------- input ---------- */
const keys = {};
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return;
  if (e.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return;
  if (mode === 'naiwa' && !e.repeat){
    ac();
    if (e.code === 'Escape' && $('#shop').hidden){ gx.togglePause(); return; }   /* P is the game guide and M the big map now (js/ui-guide.js) */
    if (gx.paused) return;
    if (e.code === 'KeyF' || e.code === 'Enter') doF();
    if (e.code === 'Space' && !driving) footAction('jump');
    if (e.code === 'KeyR') doR();
    if (e.code === 'KeyH' && driving) sfx.horn();
    if (e.code === 'KeyQ' && !driving) footAction('pose');
    if (e.code === 'KeyG') $('#shop').hidden ? openShop() : closeShop();
    if (e.code === 'Escape') closeShop();
  }
  keys[e.code] = true;
  if (mode !== 'orbit' && /^Arrow|Space/.test(e.code)) e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
/* ---------- turning the view with a finger or the mouse ----------
   A pointer event only adds to camDrag.px / py; viewTick (once a frame, on real time) shows it. Events come at their own pace (a 120 Hz screen with a
   60 Hz finger gets one every other frame), so what has not been shown yet is let out over a few hundredths of a second instead of all at once.
   Let go while moving and it glides on for a moment. The newest finger turns the view; when it lifts, an older one still down takes over.
   EASE: seconds the picture trails the finger · GLIDE: how long it coasts (both shorter for the mouse, which is precise and steady) */
const camDrag = {ptrs:new Map(), cur:null, touch:false, px:0, py:0, vx:0, vy:0, hist:[]};
const VIEW_EASE = {touch:.022, mouse:.01}, VIEW_GLIDE = {touch:.08, mouse:.045}, VIEW_VMAX = 1400;
canvas.addEventListener('pointerdown', e => {
  const D = camDrag; D.ptrs.delete(e.pointerId);
  D.cur = {id:e.pointerId, x:e.clientX, y:e.clientY, moved:0}; D.ptrs.set(e.pointerId, D.cur);
  if (D.ptrs.size > 1) for (const p of D.ptrs.values()) p.moved = 99;   /* two fingers: never a tap on a building */
  D.touch = e.pointerType !== 'mouse'; D.vx = D.vy = 0; D.hist.length = 0; camRig.up = camRig.side = 0;
  if (mode !== 'orbit') try { canvas.setPointerCapture(e.pointerId); } catch(err){}   /* let go outside the window and we still hear about it */
  controls.autoRotate = false; canvas.classList.remove('grab'); ac();
});
window.addEventListener('pointermove', e => {
  const D = camDrag, p = D.ptrs.get(e.pointerId); if (!p) return;
  if (e.pointerType === 'mouse' && !e.buttons){ viewEnd(e.pointerId); return; }   /* the button came up somewhere we could not see */
  let dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  p.moved += Math.abs(dx) + Math.abs(dy);
  if (p !== D.cur) return;
  if (e.pointerType === 'touch' && window.XTC){ dx *= XTC.cam; dy *= XTC.cam; }   /* 转视角快慢 in the phone settings (js/ui-touch.js); the mouse is untouched */
  D.px += dx; D.py += dy; D.hist.push(e.timeStamp, dx, dy); if (D.hist.length > 90) D.hist.splice(0, 30);
});
function viewEnd(id, at){   /* at: when the finger lifted (only then does the view glide on) */
  const D = camDrag, p = D.ptrs.get(id); if (!p) return;
  D.ptrs.delete(id); if (!D.ptrs.size) canvas.classList.add('grab');
  if (p !== D.cur) return;
  D.cur = [...D.ptrs.values()].pop() || null; D.vx = D.vy = 0;
  const H = D.hist, n = H.length;
  if (at != null && !D.cur && !REDUCED && n > 3 && at - H[n - 3] < 50){   /* a finger that stopped before lifting does not throw the view */
    let k = n - 3, x = 0, y = 0; while (k > 0 && at - H[k - 3] < 90){ x += H[k + 1]; y += H[k + 2]; k -= 3; }
    const t = (H[n - 3] - H[k]) / 1000, v = t > .012 ? Math.hypot(x, y) / t : 0;
    if (v > 60){ const c = Math.min(1, VIEW_VMAX / v) / t; D.vx = x * c; D.vy = y * c; if (Math.abs(D.vy) < .5 * Math.abs(D.vx)) D.vy = 0; }   /* thrown sideways: it does not creep up or down */
  }
  H.length = 0;
}
const viewDrop = () => { for (const id of [...camDrag.ptrs.keys()]) viewEnd(id); };
const endDown = e => {
  const p = camDrag.ptrs.get(e.pointerId); if (!p) return;
  if (p.moved < 6 && e.type === 'pointerup' && (mode === 'orbit' || mode === 'walk')) pick(e.clientX, e.clientY);
  viewEnd(e.pointerId, e.type === 'pointerup' ? e.timeStamp : null);
};
window.addEventListener('pointerup', endDown); window.addEventListener('pointercancel', endDown); canvas.addEventListener('lostpointercapture', endDown);
/* a phone call, another app, another window: the finger's end may never be reported */
window.addEventListener('blur', viewDrop); document.addEventListener('visibilitychange', () => { if (document.hidden) viewDrop(); });
function viewTurn(dx, dy){
  if (mode === 'walk'){ player.yaw -= dx * .0045; player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - dy * .0045)); return; }
  camYaw -= dx * .005; camRig.out -= dx * .005; if (mode === 'hole') return;
  if (driving || window.RIDE_CAM && window.RIDE_CAM.car) camRig.mp = Math.max(-.3, Math.min(1, camRig.mp + dy * .004));   /* in a car: up and down for as long as you hold it */
  else {
    const R = camRig; R.up += dy; R.side += dx;
    if (Math.abs(R.up) > 14 && Math.abs(R.up) > .6 * Math.abs(R.side) && !indoorNow()){ camPitch += R.tilt; R.tilt = R.tv = 0; R.mine = 4; }   /* he means to look up or down (not the wobble of a sideways drag): take over from the hill's lean */
    camPitch = Math.max(indoorNow() ? (window.XINDOOR_PITCH != null ? window.XINDOOR_PITCH : .75) : -.1, Math.min(1.2, camPitch + dy * .004));
  }
}
function viewTick(dt){
  const D = camDrag;
  if (uiHold || mode === 'orbit' || (mode === 'naiwa' && gx.paused)){ D.px = D.py = D.vx = D.vy = 0; D.hist.length = 0; return; }   /* a panel is open: the drag was not for the camera */
  if (D.vx || D.vy){
    const g = D.touch ? VIEW_GLIDE.touch : VIEW_GLIDE.mouse, e = Math.exp(-dt / g); D.px += D.vx * g * (1 - e); D.py += D.vy * g * (1 - e); D.vx *= e; D.vy *= e;
    if (Math.hypot(D.vx, D.vy) < 4) D.vx = D.vy = 0;
  }
  if (D.cur && D.cur.moved > 4) camYawHold = 1.2;   /* the car's camera swings back this long after you let go (never under a finger that is turning it) */
  if (!D.px && !D.py) return;
  let k = 1 - Math.exp(-dt / (D.touch ? VIEW_EASE.touch : VIEW_EASE.mouse)); if (Math.abs(D.px) + Math.abs(D.py) < .05) k = 1;
  const dx = D.px * k, dy = D.py * k; D.px -= dx; D.py -= dy; viewTurn(dx, dy);
}
canvas.addEventListener('wheel', e => { if (mode !== 'naiwa') return; e.preventDefault(); camDist = Math.max(5, Math.min(40, camDist * (1 + e.deltaY * .0012))); }, {passive:false});
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(cx, cy){
  const r = canvas.getBoundingClientRect();
  ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickables, false)[0];
  if (hit && hit.object.userData.info) showCard(hit.object.userData.info);
  else if (mode === 'orbit'){ card.hidden = true; cardInfo = null; }
}
/* the stick. Where the thumb lands becomes the centre: the ring slides under it, so touching the rim doesn't start a run straight away,
   and the landing zone is a bit bigger than the ring (css/touch.css). A small deadzone keeps a resting thumb from drifting the car.
   The centre is measured once per touch, so a drag never reads the layout. XTC.s = button size from the phone settings (js/ui-touch.js). */
const knob = $('#knob'), joy = {x:0, y:0}, JOY_DEAD = .12; let joyId = null, joyO = null;
function moveJoy(e){
  const o = joyO; let dx = e.clientX - o.x, dy = e.clientY - o.y;
  const l = Math.hypot(dx, dy); if (l > o.R){ dx *= o.R / l; dy *= o.R / l; }
  const m = Math.min(l, o.R) / o.R, k = m < JOY_DEAD ? 0 : (m - JOY_DEAD) / (1 - JOY_DEAD) / (m || 1);
  joy.x = dx / o.R * k; joy.y = dy / o.R * k; knob.style.transform = `translate(calc(-50% + ${dx / o.s}px), calc(-50% + ${dy / o.s}px))`;
}
joyEl.addEventListener('pointerdown', e => {
  if (joyId != null) return;
  const r = joyEl.getBoundingClientRect(), s = window.XTC ? XTC.s : 1, half = r.width / 2, cx = r.left + half, cy = r.top + half;
  const x = Math.max(half, Math.min(innerWidth - half, e.clientX)), y = Math.max(half, Math.min(innerHeight - half, e.clientY));
  joyO = {x, y, R:half - 20 * s, s}; joyEl.style.transform = `translate(${x - cx}px, ${y - cy}px)` + (s !== 1 ? ` scale(${s})` : '');
  joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); moveJoy(e); ac(); e.preventDefault(); e.stopPropagation();
});
joyEl.addEventListener('pointermove', e => { if (e.pointerId === joyId) moveJoy(e); });
/* lostpointercapture: the stick was hidden mid-drag (a panel opened, the mode changed), so 奶娃 doesn't keep walking on her own */
const endJoy = e => { if (e.pointerId === joyId){ joyId = null; joy.x = joy.y = 0; knob.style.transform = 'translate(-50%,-50%)'; joyEl.style.transform = ''; } };
joyEl.addEventListener('pointerup', endJoy); joyEl.addEventListener('pointercancel', endJoy); joyEl.addEventListener('lostpointercapture', endJoy);

/* ---------- first-person walking ---------- */
let bobT = 0;
/* The feet stay glued to the ground: every kerb, stair and bend in a slope moves them at once. The eyes trail that height with a soft start and a soft stop
   (a critically damped spring, w = how stiff; solved exactly for a height that moves evenly through the frame, so 30 and 120 fps look the same).
   Returns what to add to the height. on = false (in the air, sitting ...): the feet themselves, so jumps and landings stay crisp */
function stepSoft(S, y, on, dt, w){
  if (on && S.on && dt > 1e-5){
    const u = (y - S.y) / dt, k = 2 * u / w, z = S.off + k, zv = S.v - u, c = zv + w * z, e = Math.exp(-w * dt);
    S.off = (z + c * dt) * e - k; S.v = (zv - w * c * dt) * e + u;
  } else { S.off *= Math.exp(-dt / .3); S.v = 0; }
  if (Math.abs(S.off) > 6) S.off = S.v = 0;
  S.y = y; S.on = on; return S.off;
}
const walkStep = {y:0, on:false, off:0, v:0, x:0, z:0};
function updateWalk(dt){
  if (keys.ArrowLeft || keys.KeyQ) player.yaw += 1.9 * dt;
  if (keys.ArrowRight || keys.KeyE) player.yaw -= 1.9 * dt;
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y;
  let r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x;
  const l = Math.hypot(f, r); if (l > 1){ f /= l; r /= l; }
  const run = keys.ShiftLeft || keys.ShiftRight || Math.hypot(joy.x, joy.y) > .95;
  const v = (run ? 18 : 7) * dt, s = Math.sin(player.yaw), c = Math.cos(player.yaw);
  const mx = (-s * f + c * r) * v, mz = (-c * f - s * r) * v;
  const stuck = blocked(player.x, player.z);
  if (stuck || !blocked(player.x + mx, player.z)) player.x += mx;
  if (stuck || !blocked(player.x, player.z + mz)) player.z += mz;
  const moving = l > .05; if (moving && !REDUCED) bobT += dt * (run ? 13 : 9);
  { const g = groundAt(player.x, player.z), S = walkStep, far = Math.hypot(player.x - S.x, player.z - S.z) > 4; S.x = player.x; S.z = player.z; if (far) S.off = 0;
    camera.position.set(player.x, 1.7 + g + Math.max(-.6, Math.min(.6, stepSoft(S, g, !far, dt, 20))) + (moving && !REDUCED ? Math.sin(bobT) * .05 : 0), player.z); }
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  fitShadow(Math.round(player.x / 20) * 20, Math.round(player.z / 20) * 20, 170);
  checkCPs(player.x, player.z);
}

/* ---------- third-person 奶娃 mode ---------- */
let camYawHold = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), _cv = new THREE.Vector3();
/* The camera behind 奶娃 or the car, in two layers:
     1. where it would be if nobody touched it (rig): on foot straight behind camYaw, in a car the old chase camera that swings and trails after the car;
     2. what the player turned it by, put on top as a turn of the whole rig round the target, so a drag shows at once and at the same distance at any speed.
   camYaw stays the one number everybody else reads and sets (walking direction, minimap, doors ...). Set from outside, the camera simply goes there.
     yaw where the car's own camera looks · m, mp how far the player has turned away from it, sideways and up · out camYaw as we left it
     back 0 just let go … 1 fully following the car again · own 0 the finger decides … 1 the rig's own small lag shows
     tilt on foot, how much the picture leans with the slope (tv: its speed) · tilt0 the lean at the moment the player last chose a height, mine: seconds that choice still stands untouched, up, side: pixels dragged since the finger came down
     q how much of the wanted distance is free of walls · lift out of the ground · spare free metres behind the camera,
     pull how much closer js/94-drive-feel.js is about to move it (the walls count for where it ends up) */
const camRig = {yaw:0, out:0, m:0, mp:0, back:1, own:1, q:1, lift:0, zoom:9, spare:99, pull:0, ax:0, az:0, x:0, z:0, h:null, pos:new THREE.Vector3(), want:new THREE.Vector3(1e9, 0, 0), last:new THREE.Vector3(1e9, 0, 0), step:{y:0, on:false, off:0, v:0}, tilt:0, tv:0, tilt0:0, mine:0, up:0, side:0, slope:0, slopeT:0, tight:0};
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
function camJolt(dt){   /* crashes and landings shake camPos */
  if (camShake > .01){ camPos.x += (rnd() - .5) * camShake; camPos.y += (rnd() - .5) * camShake; camPos.z += (rnd() - .5) * camShake; camShake *= Math.exp(-dt * 6); }
}
/* how far something that eases after a moving target is behind it, one frame later. lag: now · d: how far the target moved in this frame. Easing towards the
   new place each frame would leave it nearer after a long frame than after a short one, and the car would jerk back and forth in the picture whenever
   the frame rate wobbles. Same as before at a steady 60 */
function lagStep(lag, d, rate, dt){ if (dt < 1e-5) return lag - d; const e = Math.exp(-dt * rate), e60 = Math.exp(-rate / 60); return lag * e - d * (1 - e) / dt * e60 / (1 - e60) / 60; }
/* on foot: on a hill the picture leans a little with the ground (up a slope it looks up a bit, down a slope down a bit), over the 12 m around him, slowly.
   The player's own up / down drag wins: what he sees then is the new normal, and only a different slope moves it again */
function footTilt(x, z, yaw, dt, snap){
  const R = camRig; R.slopeT -= dt;
  if (snap || R.slopeT <= 0){   /* the ground is read 20 times a second, the lean itself moves every frame */
    R.slopeT = .05; R.slope = 0;
    if (!REDUCED && !indoorNow()){
      const dx = -Math.sin(yaw), dz = -Math.cos(yaw); let h = groundAt(x - dx * 6, z - dz * 6), s = 0;
      for (let k = -4; k <= 6; k += 2){ const g = groundAt(x + dx * k, z + dz * k); s += Math.max(-1, Math.min(1, g - h)); h = g; }   /* a wall top is not a slope */
      R.slope = -Math.max(-.12, Math.min(.12, s / 12 * .45));
    }
  }
  const want = R.slope;
  if (snap){ R.tilt = want; R.tv = R.tilt0 = R.mine = 0; return R.tilt; }
  if (R.mine > 0){ R.mine -= dt; R.tilt0 = want; }
  const w = 4, d = R.tilt - (want - R.tilt0), c = R.tv + w * d, e = Math.exp(-w * dt); R.tilt = want - R.tilt0 + (d + c * dt) * e; R.tv = (R.tv - w * c * dt) * e; return R.tilt;
}
function rigYaw(h, rate, dt){   /* in a car: the camera swings round behind it */
  const R = camRig; if (camYaw !== R.out){ R.yaw = camYaw; R.m = R.mp = 0; R.back = R.own = 1; }
  const y0 = R.yaw, held = camYawHold > 0; let m = wrapPi(camYaw - y0); if (Math.abs(m) < 1e-9) m = 0;
  { let d = R.h == null ? 0 : wrapPi(h - R.h); if (Math.abs(d) > .5) d = 0; R.h = h; R.yaw += wrapPi(h + Math.PI + lagStep(wrapPi(y0 - h - Math.PI + d), d, rate, dt) - y0); }
  if (held){ R.back = 0; m -= R.yaw - y0; }
  else if (R.back < 1 || m || R.mp){
    R.back = Math.min(1, R.back + dt); const s = smooth01(0, 1, R.back), e = Math.exp(-dt * 2.6 * s);
    m = (m - (1 - s) * (R.yaw - y0)) * e; R.mp *= e; if (Math.abs(m) < 2e-4) m = 0; if (Math.abs(R.mp) < 2e-4) R.mp = 0;
  }
  R.own += ((held ? 0 : smooth01(0, 1, R.back)) - R.own) * (1 - Math.exp(-dt / .15)); if (!held && R.back === 1 && R.own > .999) R.own = 1;
  R.m = m; camYaw = R.out = R.yaw + m;
}
/* how far one can look from (x, z) along a direction before a wall: exact, one ray against the solid boxes and circles near by (camNear) */
const camWalls = [];
function camNear(x, z, D){
  camWalls.length = 0;
  for (const c of colliders){ if (c.dead) continue; const r = D + 1 + (c.t ? c.r : c.hx + c.hz), dx = c.cx - x, dz = c.cz - z; if (dx * dx + dz * dz < r * r) camWalls.push(c); }
  const q = GR.Q, n = camWalls.length;   /* parked cars */
  for (let j = Math.floor((z - D) / q); j <= (z + D) / q; j++) for (let i = Math.floor((x - D) / q); i <= (x + D) / q; i++) for (const b of GR.boxes.get(i * 4096 + j) || [])
    if (b.k === 'car' && !(b.o && (b.o.down || b.o.hidden)) && camWalls.indexOf(b, n) < 0) camWalls.push(b);
}
function camRay(x, z, ux, uz, D, rise, up, at){   /* at: where the camera would stand · rise: how steeply the line of sight climbs · up: its height over the ground here. It passes over parked cars and railings (a box with a height, c.low) */
  const R = .4; let best = D;
  for (const posts of [false, true]) for (const c of camWalls){   /* walls first, then thin posts */
    const car = c.k === 'car'; if (posts !== (!car && (c.t ? c.r : Math.max(c.hx, c.hz)) <= .5)) continue;
    const dx = x - (car ? c.x : c.cx), dz = z - (car ? c.z : c.cz); let a, b;
    if (c.t){ const B = dx * ux + dz * uz, r = c.r + R, q = B * B - dx * dx - dz * dz + r * r; if (q <= 0) continue; const s = Math.sqrt(q); a = -B - s; b = -B + s; }
    else {
      const px = dx * c.c - dz * c.s, pz = dx * c.s + dz * c.c, vx = ux * c.c - uz * c.s, vz = ux * c.s + uz * c.c, X = c.hx + R, Z = c.hz + R; a = -1e9; b = 1e9;
      if (Math.abs(vx) < 1e-9){ if (Math.abs(px) >= X) continue; } else { const p = (-X - px) / vx, q = (X - px) / vx; a = Math.min(p, q); b = Math.max(p, q); }
      if (Math.abs(vz) < 1e-9){ if (Math.abs(pz) >= Z) continue; } else { const p = (-Z - pz) / vz, q = (Z - pz) / vz; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }
      if (a >= b) continue;
    }
    if (a <= 0 || a >= best) continue;   /* a <= 0: behind us, or we stand in it (a seat, a table) */
    if ((car || c.low) && up + Math.min(a * rise, b * rise) > (car ? 2.1 : c.low + .4)) continue;
    if (posts){ const m = Math.min(best, at); if (a >= m || b <= m) continue; }   /* a pillar hides next to nothing: only step out of it, never jump in front of it */
    best = a;
  }
  return best;
}
/* put the camera at angle yaw / el and distance r from the target, clear of walls and ground. min: closer than this and it climbs a little and looks further ahead (ax, az), over his head or the roof */
function rigPlace(tx, ty, tz, gy, yaw, el, r, min, dt){
  const R = camRig, snap = Math.hypot(tx - R.x, tz - R.z) > 8; R.x = tx; R.z = tz;
  const H0 = r * Math.cos(el), cut = Math.max(0, Math.min(R.pull, H0 - 4)); let H = H0;
  if (indoorNow()){ R.q = 1; R.spare = 99; }   /* indoors the camera looks down over the walls */
  else {
    /* a corner coming into view shortens the distance little by little before it is in the way: each direction to the side counts with what it still leaves */
    const D = H0 - cut, rise = Math.tan(el), up = ty - gy; camNear(tx, tz, D + 3);
    const h0 = camRay(tx, tz, Math.sin(yaw), Math.cos(yaw), D + 3, rise, up, D); let want = Math.min(D, h0);
    if (camWalls.length) for (let i = 1; i <= 10; i++) for (const s of [-1, 1]){ const a = i * .075, w = a * D * 1.3; if (w < want) want = Math.min(want, w + camRay(tx, tz, Math.sin(yaw + s * a), Math.cos(yaw + s * a), D, rise, up, D)); }
    const q = want / D; R.q = snap ? q : R.q + (q - R.q) * (1 - Math.exp(-dt / (q < R.q ? .05 : .35))); if (R.q > .9995) R.q = 1;
    H = Math.min(D * R.q, h0); R.spare = h0 - H; if (cut) H += H >= D ? cut : cut * smooth01(4, 6, H);
  }
  { const t = Math.max(0, Math.min(min, H0) - H); R.tight = snap ? t : R.tight + (t - R.tight) * (1 - Math.exp(-dt / (t > R.tight ? .05 : .25))); if (R.tight < 1e-3) R.tight = 0; }
  const tight = R.tight, y0 = H * Math.tan(el) + .9 * tight; R.ax = -Math.sin(yaw) * .55 * tight; R.az = -Math.cos(yaw) * .55 * tight;
  const x = tx + Math.sin(yaw) * H, z = tz + Math.cos(yaw) * H, y = ty + y0;
  /* a metre over the ground; a ramp or a step a little way off already counts in part, so the camera is on its way up when it gets there */
  const g = groundAt(x, z); let need = g;
  for (let i = 0; i < 6; i++){ const c = Math.cos(i * Math.PI / 3), s = Math.sin(i * Math.PI / 3); need = Math.max(need, groundAt(x + c * 1.1, z + s * 1.1) - 1, groundAt(x + c * 2.4, z + s * 2.4) - 2.2); }
  const l = Math.max(0, need + 1 - y); R.lift = snap ? l : R.lift + (l - R.lift) * (1 - Math.exp(-dt / (l > R.lift ? .06 : .3))); if (R.lift < 1e-4) R.lift = 0;
  camera.position.set(x, Math.max(y + R.lift, g + .45), z); R.last.copy(camera.position);
}
const keyTip = {car:null, t:0, off:true};
function updateNaiwaMode(dt, T){
  const c = driving;
  if (c){
    const thr = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y;
    const steer = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0) - joy.x;
    updateCar(c, dt, {thr:Math.max(-1, Math.min(1, thr)), steer:Math.max(-1, Math.min(1, steer)), brake:!!keys.Space});
  }
  updateChase(dt);
  for (const o of cars) if (o !== driving) updateCar(o, dt, o.patrol && o.active ? o.inp : {thr:0, steer:0, brake:true});
  carCollisions();
  if (!driving) updateFoot(dt);
  if (!driving){ NW.root.position.set(nw.x, nw.y, nw.z); NW.root.rotation.y = nw.h; }
  const px = driving ? driving.x : nw.x, pz = driving ? driving.z : nw.z;
  const sp = driving ? Math.hypot(driving.vx, driving.vz) : 0;
  /* sitting in a friend's car (js/96-social.js sets RIDE_CAM every frame): the passenger gets the driver's camera, speed readout and engine sound */
  const rc = !driving && mode === 'naiwa' && window.RIDE_CAM && window.RIDE_CAM.car ? window.RIDE_CAM : null, vsp = rc ? rc.sp : sp;
  { const t = Math.round(vsp * 3.6) + ' km/h', el = $('#speed'); if (el.textContent !== t) el.textContent = t; }   /* only when it changes: a DOM write every frame costs phones a style pass */
  updateStunt(dt, sp);
  { const t = driving ? Math.round(driving.hp) + '%' : '—', el = $('#hp'); if (el.textContent !== t){ el.textContent = t; el.style.color = driving && driving.hp < 30 ? 'var(--tile)' : ''; } }
  engineUpdate(vsp, driving ? driving.slip : 0, !!driving || !!rc);
  /* camera */
  camYawHold = Math.max(0, camYawHold - dt);
  let tx, ty, tz, dist, pitch;
  const moved = camera.position.distanceToSquared(camRig.last) > 1e-8;   /* a cutscene, a jump camera or a door put the camera somewhere else since */
  if (moved) camRig.pos.copy(camera.position);
  if (driving || rc){
    const c = driving || rc.car, T = c.T || {L:4.5, H:1.4}, p = driving || c.root.position, v = rc ? vsp : sp;
    rigYaw(driving ? driving.h : c.root.rotation.y, rc ? 3 : 3.5, dt);
    /* a passenger: frame the whole car like the driver sees it, a little higher so the passenger is in shot */
    tx = p.x; ty = p.y + T.H * .6 + (rc ? 1.3 : 1); tz = p.z;
    dist = T.L * .8 + (rc ? 7 : 6) + v * .08; pitch = rc ? .24 : .2;
    camera.fov += ((60 + v * .35) - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix();
    camPos.set(tx + Math.sin(camRig.yaw) * dist * Math.cos(pitch), ty + dist * Math.sin(pitch), tz + Math.cos(camRig.yaw) * dist * Math.cos(pitch)); camJolt(dt);
    const P = camRig.pos, W = camRig.want, jump = moved || W.distanceToSquared(camPos) > 64, rate = rc ? 6 : 10;
    for (const a of ['x', 'y', 'z']){ const d = jump ? 0 : camPos[a] - W[a]; P[a] = camPos[a] + lagStep(P[a] - camPos[a] + d, d, rate, dt); } W.copy(camPos);   /* a passenger's car comes over the network: a softer follow hides its small jumps */
    const dx = P.x - tx, dy = P.y - ty, dz = P.z - tz, h = Math.hypot(dx, dz), r = Math.hypot(h, dy);
    rigPlace(tx, ty, tz, p.y, camYaw + wrapPi(Math.atan2(dx, dz) - camRig.yaw) * camRig.own, Math.max(-.1, Math.min(1.3, Math.atan2(dy, h) + camRig.mp)), r, T.L * .5 + 2, dt);
  } else {
    const R = camRig; if (moved) R.zoom = camDist; else { R.zoom += (camDist - R.zoom) * (1 - Math.exp(-dt / .09)); if (Math.abs(camDist - R.zoom) < .002 || Math.hypot(nw.x - R.x, nw.z - R.z) > 8) R.zoom = camDist; }
    const far = moved || Math.hypot(nw.x - R.x, nw.z - R.z) > 8; if (far) R.step.on = false, R.step.off = 0;
    tx = nw.x; ty = nw.y + 2.4 + stepSoft(R.step, nw.y, !nw.air && nw.state === 'idle', dt, 13); tz = nw.z;
    if (camera.fov !== 60){ camera.fov += (60 - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
    rigPlace(tx, ty, tz, nw.y, camYaw, Math.max(Math.min(camPitch, -.1), camPitch + footTilt(tx, tz, camYaw, dt, far)), R.zoom, 2.8, dt);
    if (camShake > .01){ camPos.copy(camera.position); camJolt(dt); camera.position.copy(camPos); R.last.copy(camPos); }
    R.pos.copy(camera.position); R.yaw = R.out = camYaw; R.m = R.mp = 0; R.back = R.own = 1; R.h = null; R.want.x = 1e9;   /* ready for getting into a car */
  }
  camLook.set(tx + camRig.ax, ty, tz + camRig.az); camera.lookAt(camLook);
  fitShadow(Math.round(px / 20) * 20, Math.round(pz / 20) * 20, 150);
  /* prompts */
  let msg = '';
  /* the general key line: only the first seconds after getting in, getting out or coming into the mode; what you can do right here always shows */
  if (keyTip.car !== driving || keyTip.off){ keyTip.car = driving; keyTip.off = false; keyTip.t = 0; }
  const tips = !TOUCH && (keyTip.t += dt) < 9;
  if (driving) msg = !tips ? '' : 'W/S 油门刹车 · A/D 转向 · 按住空格漂移 · H 喇叭 · F 下车 · M 地图';
  else if (nw.state === 'fly') msg = '啊啊啊啊——';
  else { const nc = nearestCar(); msg = nc ? (TOUCH ? '点「上车」开走这辆' : '按 F 上车') + ' · ' + nc.T.name : (!tips ? '' : 'WASD 走 · Shift 跑 · 空格跳 · E 水枪 · R 大笑 · F 上车 · M 地图 · P 指南'); }
  if (driving && driving.wrecked) msg = TOUCH ? '这辆车报废了，点「下车」换一辆' : '这辆车报废了，按 F 下车换一辆';
  gx.update(dt, px, pz); msg = gx.prompt() || msg;
  if (promptEl.textContent !== msg) promptEl.textContent = msg;
  if (promptEl.hidden !== !msg) promptEl.hidden = !msg;
  updateMission(dt, px, pz); updateCompass(px, pz);
  checkCPs(px, pz);
}
const toastEl = $('#toast'); let toastTimer = 0;
function toast(t, sub, ms){
  toastEl.innerHTML = ''; toastEl.append(t); if (sub){ const s = document.createElement('small'); s.textContent = sub; toastEl.append(s); }
  toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms || 2200);
}

/* ---------- minimap (north-up, 520 m window) ----------
   The big map (M, js/ui-guide.js) draws with the same function onto its own canvas: o = {g: 2D context, span: metres across the shorter side,
   u: how much bigger dots and lines are, names: write building names}. The indoor floor plans (js/87-classroom.js, js/89-dorm.js) wrap drawMini;
   drawMiniCampus keeps this one so the big map can still draw the campus. */
const mg = mini.getContext('2d');
function drawMini(cx, cz, yaw, o){
  const G = o && o.g || mini.getContext('2d'), Sw = G.canvas.width, Sh = G.canvas.height, Sz = Math.min(Sw, Sh), u = o && o.u || 1;
  const k = Sz / (o && o.span || 520), X = x => Sw / 2 + (x - cx) * k, Z = z => Sh / 2 + (z - cz) * k;
  const mg = G;   /* everything below draws on G */
  mg.fillStyle = '#74a955'; mg.fillRect(0, 0, Sw, Sh);
  if (typeof drawOutMini === 'function') drawOutMini(mg, X, Z, k);   /* hills, roads and shops outside the gate */
  mg.fillStyle = '#4d8a3e'; mg.beginPath(); FOREST.forEach(([x, z], i) => i ? mg.lineTo(X(x), Z(z)) : mg.moveTo(X(x), Z(z))); mg.fill();
  mg.lineCap = 'round'; mg.lineJoin = 'round';
  for (const r of ROADS_W){ mg.strokeStyle = r.m === asphalt ? '#cfcac0' : r.m === brickRoad ? '#d9b8a6' : '#e6dcc8'; mg.lineWidth = Math.max(1.5, r.w * k); mg.beginPath(); r.p.forEach(([x, z], i) => i ? mg.lineTo(X(x), Z(z)) : mg.moveTo(X(x), Z(z))); mg.stroke(); }
  mg.fillStyle = '#3f8fb0'; for (const L of lakes){ mg.beginPath(); L.forEach(([x, z], i) => i ? mg.lineTo(X(x), Z(z)) : mg.moveTo(X(x), Z(z))); mg.fill(); }
  { const oval = (R, a) => { mg.beginPath(); for (let i = 0; i <= 40; i++){ const t = i / 40 * Math.PI * 2, lx = Math.cos(t) * R, lz = Math.sin(t) * R + (Math.sin(t) >= 0 ? a : -a), c = Math.cos(FIELD.ry), n = Math.sin(FIELD.ry), x = FIELD.x + lx * c + lz * n, z = FIELD.z - lx * n + lz * c; i ? mg.lineTo(X(x), Z(z)) : mg.moveTo(X(x), Z(z)); } mg.fill(); };
    mg.fillStyle = '#b9563d'; oval(FIELD.R, FIELD.a); mg.fillStyle = '#4f9a45'; oval(FIELD.R - FIELD.lanes * FIELD.lw, FIELD.a); }
  for (const f of footprints){
    if (f.dead) continue;
    mg.fillStyle = f.color || '#c4522c';
    if (f.t === 1){ mg.beginPath(); mg.arc(X(f.x), Z(f.z), f.r * k, 0, 7); mg.fill(); continue; }
    mg.save(); mg.translate(X(f.x), Z(f.z)); mg.rotate(-f.rot); mg.fillRect(-f.w / 2 * k, -f.d / 2 * k, f.w * k, f.d * k); mg.restore();
  }
  if (o && o.names) miniNames(mg, X, Z, Sw, Sh, u);
  /* dot(x, z, colour, radius, what): what = {i: emoji, t: name, c: category, p: 0–3 how important, s: small print, k: key} is only read by the big map,
     which collects the dots in o.pins and draws them itself, with names (js/ui-map-pins.js) */
  const pins = o && o.pins;
  const dot = (x, z, col, r, m) => { if (pins){ pins.push({x, z, col, r, m}); return; } r *= u; const e = 8 * u; let px = X(x), pz = Z(z); const edge = px < e || px > Sw - e || pz < e || pz > Sh - e;
    px = Math.max(e, Math.min(Sw - e, px)); pz = Math.max(e, Math.min(Sh - e, pz));
    mg.fillStyle = col; mg.strokeStyle = '#1f2a33'; mg.lineWidth = 2 * u; mg.beginPath(); mg.arc(px, pz, edge ? r - 2 * u : r, 0, 7); mg.fill(); mg.stroke(); };
  if (mode === 'naiwa'){
    for (const c of cars) if (c !== driving && c.root.visible){ mg.save(); mg.translate(X(c.x), Z(c.z)); mg.rotate(-c.h); mg.fillStyle = c.patrol ? '#e74c3c' : '#ffffff'; mg.fillRect(-c.T.W * k * 1.5, -c.T.L * k * .75, c.T.W * k * 3, c.T.L * k * 1.5); mg.restore(); }
    if (mission.on) dot(mission.to.x, mission.to.z, '#4fd18b', 9, {i:'📦', t:'送到 ' + mission.to.name, s:'外卖送达点', c:'main', p:0});
    else if (!gx.busy() && !(window.XQuest && XQuest.ringsOff && XQuest.ringsOff())) for (const pk of PICKUPS) if (!(pk.out && window.XQuest && XQuest.ch1Deliv && XQuest.ch1Deliv())){
      const hot = pk === hotPk && !pk.cool;
      dot(pk.x, pk.z, hot ? '#ffc93c' : '#ff8a3d', 8, {i:'🥡', t:pk.name, s:hot ? '外卖取餐 · 今天的加急单' : '外卖取餐 · 走进圈里接单', c:'food', p:hot ? 1 : 2});
    }
    gx.mini(dot);
  }
  if (mode === 'hole') holeMiniPUs(mg, X, Z);   /* black-hole power-ups on the minimap (js/70-hole.js) */
  if (mode === 'hole'){ for (const h of HOLES){ if (!h.alive) continue; mg.fillStyle = '#120a22'; mg.strokeStyle = h.color; mg.lineWidth = (h.you ? 3 : 2) * u; mg.beginPath(); mg.arc(X(h.x), Z(h.z), Math.max(4 * u, h.r * k), 0, 7); mg.fill(); mg.stroke(); } }
  else for (const cp of CPS) if (!cp.done) dot(cp.x, cp.z, '#ffd24a', 6, {i:'📸', t:cp.name, s:'打卡点 · 今天还没打卡', c:'campus', p:3});
  /* you: in the middle of the minimap; on the big map wherever you are (pinned to the edge when the map is panned away). o.noMe: the big map draws it last */
  if (o && o.noMe) return;
  const me = o && o.me, ax = me ? Math.max(14 * u, Math.min(Sw - 14 * u, X(me[0]))) : Sw / 2, az = me ? Math.max(14 * u, Math.min(Sh - 14 * u, Z(me[1]))) : Sh / 2;
  mg.save(); mg.translate(ax, az); mg.rotate(-yaw); mg.scale(u, u);
  mg.fillStyle = '#1f2a33'; mg.strokeStyle = '#ffffff'; mg.lineWidth = 2.5;
  mg.beginPath(); mg.moveTo(0, -12); mg.lineTo(8, 9); mg.lineTo(0, 4); mg.lineTo(-8, 9); mg.closePath(); mg.stroke(); mg.fill(); mg.restore();
  if (!(o && o.noN)){ mg.fillStyle = '#1f2a33'; mg.font = '700 18px sans-serif'; mg.fillText('N', Sw / 2 - 6, 20); }
}
const drawMiniCampus = drawMini;
/* building names on the big map: the same labels the 3D view shows (js/00-core.js addLabel), minor ones only when zoomed in */
function miniNames(g, X, Z, Sw, Sh, u, taken, skip){   /* taken: [[x, y, w, h]] already used on the big map; skip(label, text): names a pin already shows */
  const fs = Math.round(12 * u), seen = taken || [];
  g.font = `600 ${fs}px ${getComputedStyle(document.body).fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const L of labels){
    if (L.dead || (L.minor && !miniNames.minor)) continue;
    /* not other players' name tags (js/net.js marks them data-net) or speech bubbles / hints (js/96-social.js): the big map would give away
       where people are. Only friends show there, as their own markers (js/96-friends.js) */
    if (L.el.dataset.net || /\bsoc-/.test(L.el.className)) continue;
    const x = X(L.pos.x), y = Z(L.pos.z); if (x < 0 || y < 0 || x > Sw || y > Sh) continue;
    const t = L.el.textContent; if (!t || (skip && skip(L, t))) continue;
    const w = g.measureText(t).width;
    if (seen.some(b => Math.abs(b[0] - x) < (b[2] + w) / 2 + 4 && Math.abs(b[1] - y) < ((b[3] || fs) + fs) / 2 + 2)) continue;   /* no overlapping names */
    seen.push([x, y, w, fs]);
    g.lineWidth = 3.5 * u; g.strokeStyle = 'rgba(255,253,248,.92)'; g.strokeText(t, x, y);
    g.fillStyle = L.minor ? '#46525c' : '#1f2a33'; g.fillText(t, x, y);
  }
  g.textAlign = 'start'; g.textBaseline = 'alphabetic';
}

/* ---------- loop ---------- */
function resize(){ const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
window.addEventListener('resize', resize); resize();
const v3 = new THREE.Vector3();
let last = performance.now(); const t0 = last;
setHelp(); applyTime(1); updateActs();
/* adaptive quality: if the frame rate stays low, step down one quality tier (js/quality.js) at a time.
   A tier the player picked by hand is never changed: they only get one hint. On 流畅 the last step is 3/4 resolution. */
const QUAL = {acc:0, frames:0, wait:4, hinted:false};
function adaptQuality(dt){
  if (document.hidden) return;
  QUAL.acc += dt; QUAL.frames++;
  if (QUAL.acc < 3) return;
  const fps = QUAL.frames / QUAL.acc; QUAL.acc = 0; QUAL.frames = 0;
  if (QUAL.wait > 0){ QUAL.wait--; return; }
  if (fps >= 40 || fps < 8) return;   /* under 8 fps is the browser throttling a hidden page, not the GPU */
  QUAL.wait = 2;
  if (XQ.level === 'low'){ if (XQ.scale > .8 && fps < 30) XQ.setScale(.75); return; }
  if (XQ.manual){ if (!QUAL.hinted){ QUAL.hinted = true; toast('画面有点卡？', '回菜单把画质改成「' + XQ.labels[XQ.level === 'high' ? 'mid' : 'low'] + '」会顺很多', 3600); } return; }
  XQ.set(XQ.level === 'high' ? 'mid' : 'low', {auto:true});
  toast('已切换到更流畅的画质', '画质：' + XQ.label + ' · 菜单里可以改', 2000);
}
XQ.onChange(() => { QUAL.acc = 0; QUAL.frames = 0; QUAL.wait = Math.max(QUAL.wait, 2); });
let miniTick = 0, uiHold = false;
function frame(now){
  const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;   /* never negative: a timestamp going backwards (tab resume, odd phone clocks) would blow up every easing */ const T = (now - t0) / 1000;
  adaptQuality((now - (frame.prev || now)) / 1000); frame.prev = now;
  viewTick(dt);
  if (uiHold && mode !== 'orbit'){ /* the game guide or the big map is open (js/ui-guide.js): walking, driving and the black hole wait */ }
  else if (mode === 'walk') updateWalk(dt);
  else if (mode === 'naiwa'){ if (!gx.paused) updateNaiwaMode(dt * gx.scale(dt), T); }
  else if (mode === 'hole') updateHole(dt, T);
  else {
    if (focusGoal){
      const before = controls.target.clone();
      controls.target.lerp(focusGoal, 1 - Math.exp(-dt * 4));
      camera.position.add(v3.copy(controls.target).sub(before));
      if (controls.target.distanceTo(focusGoal) < .1) focusGoal = null;
    }
    controls.dampingFactor = 1 - Math.pow(.92, dt * 60); controls.update();   /* the glide lasts as long on a 120 Hz screen as on a 60 Hz one */
  }
  if (mode !== 'naiwa'){ for (const pk of PICKUPS) pk.m.visible = false; destMark.visible = false; }
  if (gx.frame) gx.frame(dt, T);   /* every frame, paused or not, in every mode: the B1 arcade runs from here (js/91-arcade.js) */
  animNaiwa(dt, T);
  updateNPCs(dt, T); updateFountain(dt);
  if (typeof updateOutskirts === 'function') updateOutskirts(dt, T);   /* js/13-outskirts.js */
  updateParts(dt);
  applyTime(1 - Math.exp(-dt * 2.5));
  headMat.emissiveIntensity = .1 + cur.lamp * 1.4; tailMat.emissiveIntensity = .1 + cur.lamp;
  for (const cp of CPS){
    if (cp.done && cp.fade > 0){ cp.fade = Math.max(0, cp.fade - dt * 2.5); cp.g.scale.setScalar(.001 + cp.fade); cp.bm.opacity = .24 * cp.fade; if (!cp.fade) cp.g.visible = false; }
    if (cp.g.visible){ cp.coin.rotation.y = T * 1.6 + cp.phase; cp.coin.position.y = REDUCED ? 0 : Math.sin(T * 2 + cp.phase) * .3; }
  }
  if (!REDUCED) for (const c of clouds){ c.position.x += dt * 5; if (c.position.x > 1600) c.position.x = -1600; }
  const W = window.innerWidth, H = window.innerHeight, dist = camera.position.distanceTo(controls.target);
  for (const L of labels){
    if (L.dead){ if (L.shown !== false){ L.shown = false; L.el.style.visibility = 'hidden'; } continue; }
    v3.copy(L.pos).project(camera);
    let show = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
    if (show && mode === 'hole') show = L.hole || camera.position.distanceTo(L.pos) < (L.minor ? 220 : 600);
    else if (show && mode !== 'orbit') show = camera.position.distanceTo(L.pos) < (L.minor ? 160 : 320);
    else if (show && L.minor) show = dist < 650;
    if (show){ if (L.shown !== true){ L.shown = true; L.el.style.visibility = 'visible'; } L.el.style.transform = `translate(-50%,-100%) translate(${((v3.x * .5 + .5) * W).toFixed(1)}px,${((-v3.y * .5 + .5) * H).toFixed(1)}px)`; }
    else if (L.shown !== false){ L.shown = false; L.el.style.visibility = 'hidden'; }
  }
  /* the minimap is a full 2D redraw: every third frame is plenty (every fourth on 流畅) */
  if (++miniTick >= (XQ.tier ? 3 : 4)){
    miniTick = 0;
    if (mode === 'walk') drawMini(player.x, player.z, player.yaw);
    else if (mode === 'hole') drawMini(hole.x, hole.z, camYaw);
    else if (mode === 'naiwa') drawMini(driving ? driving.x : nw.x, driving ? driving.z : nw.z, (driving ? driving.h : nw.h) + Math.PI);
  }
  gfxRender(dt, T);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
