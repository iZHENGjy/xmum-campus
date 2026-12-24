/* XMUM 校园漫游 · 新玩家的第一分钟：一个梦。先当 20 秒 35 米高的巨型奶娃，坐塌 A3，然后在飞机上醒来，接原来的开场。
 *
 * 为什么：平均游戏时间想拉到 10 分钟，很多新玩家还没玩到好玩的就走了。所以第一分钟先给最爽的一下，再讲故事。
 * 流程（只对没有存档的新玩家：XQuest.state.born === 'new' 且还没看过开场）：
 *   1. 点「开车 · 奶娃」→ 不放片头，黄昏，奶娃站在 A3 正前方，几秒内变成巨人（js/72-giant.js，XGiant）。
 *   2. 屏幕上只有一句话和一个大按钮「坐下去」（空格也行）。第一下就塌半边；发呆不动的话自动帮他坐，最晚第 14 秒保底整栋塌。
 *   3. A3 全塌 → 梦里的损失账单，停几秒（点一下就继续）。
 *   4. 一片白 →「醒了」：原来在飞机上做梦，接原来的快速开场（机舱 → 降落 → 南门），小满的第一句接这个梦。
 *   任何一段都能跳过：巨人段右上角「跳过」，账单点一下，片子和对话本来就能跳。
 * 刷新、切模式：开始做梦时在主线存档里记 giantDream；之后还没看完开场就回来的，直接从「醒了」接，不再做第二次梦，也不会多发东西。
 * 走旧开场的情况：没有 XGiant（正式版还没开巨人）、开了「减少动态」、老玩家。
 * 「变大」之后是正式功能：新存档送完第一单才解锁（XGiant.lock），解锁时提示一次；老存档直接能用。
 * 对外：window.XGiantIntro = {take(), replay(), get on(), times}；本地测试 XGiantIntro.times 看「点开始 → 能操作」用了多久。 */
'use strict';
(() => {
  const g = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch(e){ return d; } };
  const GI = () => window.XGiant || null;
  const can = () => !!GI() && typeof GI().start === 'function' && !REDUCED;
  const S = () => g(() => XQuest.state, null);
  const isNew = () => { const s = S(); return !!s && s.born === 'new' && !s.intro; };
  const dreamt = () => !!g(() => XQuest.state.flags.giantDream, false);
  const TIME = 20, AUTO = 4, SAVE_AT = 14;   /* seconds as a giant; no input for AUTO s = he sits by himself; SAVE_AT = A3 comes down anyway */

  let st = '', t = 0, last = 0, inputT = 0, sits = 0, fellT = -1, hour0 = null, raf = 0, replaying = false, want = 0;   /* want: a press that came while he could not sit yet (growing, in the air): it waits 1.5 s */
  const times = {click:0, ctrl:0, bill:0, film:0};

  /* ---------- what is on screen: one line, one big button, 跳过; the bill; the white of waking up ---------- */
  const css = document.createElement('style'); css.textContent = `
body.gi-bill #joy,body.gi-on #gnHud,body.gi-on #acts,body.gi-on #qhint,body.gi-on #qbar,body.gi-on #gPickTip{display:none!important}
/* the game's own HUD is off from the click on (js/72-giant.js hides it only once he grows): the first second is A3 and the small 奶娃, nothing else */
body.gi-on .topbar,body.gi-on #hstat,body.gi-on #mini,body.gi-on #compass,body.gi-on #combo,body.gi-on #gstat,body.gi-on #help,body.gi-on #radio,body.gi-on #joinHint,body.gi-on #labels,body.gi-on #card,body.gi-on #lpRow,body.gi-on #gxach,body.gi-on #gxcall,body.gi-on #qphone,body.gi-on #prompt,body.gi-on #toast,body.gi-on #ntWrap{display:none!important}
#giLine{position:fixed;z-index:8;left:50%;top:calc(var(--safe-t,0px) + 22px);transform:translateX(-50%);max-width:calc(100% - 32px);box-sizing:border-box;padding:10px 20px;border-radius:999px;
  background:rgba(20,16,12,.55);color:#fff;font:800 clamp(17px,4.4vw,24px)/1.3 var(--display);text-align:center;pointer-events:none;white-space:nowrap;text-shadow:0 2px 6px rgba(0,0,0,.4)}
#giLine[hidden],#giBtn[hidden],#giSkip[hidden],#giBill[hidden]{display:none}
#giBtn{position:fixed;z-index:8;right:calc(var(--safe-r,0px) + 28px);bottom:calc(var(--safe-b,0px) + 34px);width:132px;height:132px;border-radius:50%;border:4px solid #fff;
  background:radial-gradient(circle at 35% 30%,#f07a4f,#c8401f);color:#fff;font:900 24px/1.1 var(--display);box-shadow:0 8px 0 #7a1f10,0 14px 30px rgba(0,0,0,.35);cursor:pointer;touch-action:manipulation}
#giBtn small{display:block;font:600 12px/1 var(--body);opacity:.85;margin-top:6px}
#giBtn:active{transform:translateY(5px);box-shadow:0 3px 0 #7a1f10,0 8px 20px rgba(0,0,0,.35)}
#giBtn.pulse{animation:giP .7s ease-in-out infinite alternate}
@keyframes giP{to{transform:scale(1.12)}}
@media (pointer:fine){ #giBtn{right:50%;margin-right:-66px} }
#giSkip{position:fixed;z-index:8;right:calc(var(--safe-r,0px) + 14px);top:calc(var(--safe-t,0px) + 14px);padding:8px 14px;border-radius:999px;border:0;background:rgba(20,16,12,.5);color:#fff;font:700 14px/1 var(--body);cursor:pointer}
@media (max-width:700px){ #giLine{top:calc(var(--safe-t,0px) + 60px)} }
#giBill{position:fixed;z-index:9;inset:0;display:grid;place-items:center;padding:16px;background:rgba(20,12,8,.35);cursor:pointer}
#giBill .b{width:min(400px,100%);box-sizing:border-box;padding:18px 20px 16px;border-radius:6px;background:#fffdf6;color:#2a2018;box-shadow:0 18px 50px rgba(0,0,0,.4);
  font:14px/1.5 var(--body);transform:rotate(-1.5deg);animation:giB .5s cubic-bezier(.2,1.5,.4,1) both;border-top:6px solid #c8401f}
@keyframes giB{from{transform:rotate(-8deg) scale(.6);opacity:0}}
#giBill .k{color:#c8401f;font-weight:800;letter-spacing:.2em;font-size:12px}
#giBill h2{margin:4px 0 10px;font:900 clamp(24px,7vw,32px)/1.15 var(--display);font-variant-numeric:tabular-nums}
#giBill h2 small{display:block;font:700 14px/1.4 var(--body);color:#7a6a5a}
#giBill ul{list-style:none;margin:0 0 10px;padding:0}
#giBill li{display:flex;justify-content:space-between;gap:12px;padding:4px 0;border-bottom:1px dashed #d8cbb8}
#giBill li b{white-space:nowrap;font-variant-numeric:tabular-nums}
#giBill p{margin:8px 0 0;color:#5a4a3a;font-size:13px}
#giBill .go{display:block;margin:12px auto 0;padding:9px 22px;border-radius:999px;border:0;background:#c8401f;color:#fff;font:800 15px/1 var(--body);cursor:pointer}
#giWhite{position:fixed;z-index:45;inset:0;background:#fffaf0;opacity:0;pointer-events:none;transition:opacity .55s}
#giWhite.on{opacity:1}`;
  document.head.appendChild(css);
  const mk = (tag, id, html) => { const e = document.createElement(tag); e.id = id; if (html) e.innerHTML = html; e.hidden = true; document.body.appendChild(e); return e; };
  const line = mk('div', 'giLine'), btn = mk('button', 'giBtn'), skip = mk('button', 'giSkip', '跳过 ›'), bill = mk('div', 'giBill'), white = mk('div', 'giWhite');
  white.className = 'cine-ui';   /* js/89-cine.js hides everything that is not .cine-ui while a film plays; the white has to stay over its first second */
  white.hidden = false; btn.type = skip.type = 'button';
  btn.innerHTML = '坐下去' + (TOUCH ? '' : '<small>空格</small>');
  const say = s => { if (line.textContent !== s) line.textContent = s; line.hidden = !s; };
  const ui = on => { document.body.classList.toggle('gi-on', on); btn.hidden = skip.hidden = !on; if (!on){ line.hidden = true; btn.classList.remove('pulse'); } };

  /* ---------- where he stands: in front of A3 (its open side, the one 南门 looks at), facing it ---------- */
  function a3(){
    const s = g(() => structures.find(x => x.info && /^A3/.test(x.info.name || '')), null), f = s && s.fps && s.fps[0]; if (!f) return null;
    const rot = f.rot || 0, c = Math.cos(rot), sn = Math.sin(rot), HZ = f.d / 2;
    const lz = HZ + 30;   /* in A3's own frame +z is its front (js/72-giant.js hops him out to the same side) */
    return {x:f.x + lz * sn, z:f.z + lz * c, h:Math.atan2(f.x - (f.x + lz * sn), f.z - (f.z + lz * c)), cx:f.x, cz:f.z};
  }
  function standAtA3(){
    const p = a3(); if (!p) return false;
    g(() => { if (driving) leaveCar(); });
    nw.x = p.x; nw.z = p.z; nw.h = p.h; nw.y = g(() => groundAt(nw.x, nw.z), 0); nw.state = 'idle'; nw.air = false; nw.vy = 0; nw.spd = 0;
    g(() => { camYaw = nw.h + Math.PI; });
    return true;
  }
  const faceA3 = () => { const p = a3(); if (p) nw.h = Math.atan2(p.cx - nw.x, p.cz - nw.z); };

  /* ---------- input: anything the player does counts as "not idle" ---------- */
  const touched = () => { inputT = t; };
  window.addEventListener('keydown', e => { if (st !== 'giant') return; touched(); if (e.code === 'Space' && !e.repeat){ sits++; if (!g(canSit, false)) want = performance.now() + 1500; } }, true);   /* Space itself is js/72-giant.js's sit; one too early waits here */
  window.addEventListener('pointerdown', () => { if (st === 'giant') touched(); }, true);
  btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); g(() => ac()); touched(); sit(); });
  skip.addEventListener('click', e => { e.stopPropagation(); if (st === 'giant' || st === 'wait') wake(); });
  bill.addEventListener('click', () => { if (st === 'bill') wake(); });

  /* js/72-giant.js puts G, sim, jump and hit on XGiant once its engine is built (before that, start() is only pending) */
  const core = () => { const G = GI(); return G && G.G && G.sim ? G : null; };
  const canSit = () => { const C = core(); if (!C) return false; const Z = C.G; return Z.st === 'on' && !Z.jump && Z.sit <= 0; };
  function sit(){ const C = core(); sits++; btn.classList.remove('pulse'); if (C && canSit()){ C.jump(); want = 0; } else want = performance.now() + 1500; }
  /* A3 down for sure: one hit a frame, so it still falls in its own two steps (one wing, then the rest), dust and sound and all */
  function bringDown(){ const C = core(); if (!C) return; if (C.collapse){ C.collapse(); return; } if (C.sim.stage < 3 && !C.sim.next) C.hit({x:0, y:9, z:0}, 1, 'sit'); }

  /* ---------- the steps ---------- */
  function take(){
    if (st) return true;                                  /* already dreaming */
    if (!isNew() || !can() || g(() => titleOpen, false)) return false;
    if (dreamt()){ film(); return true; }                 /* came back after a refresh or a mode switch in the middle: just wake up */
    begin(false); return true;
  }
  function begin(again){
    replaying = again; st = 'wait'; t = 0; inputT = 0; sits = 0; fellT = -1; times.click = performance.now(); times.ctrl = times.bill = times.film = 0;
    hour0 = g(() => XClock.hour(), null); g(() => XClock.set(18.25));   /* golden hour: the best light on A3 */
    standAtA3(); ui(true); btn.hidden = true; say('……');
    g(() => GI().prepare('A3'));
    tryGrow(); loop();                            /* A3 was cut on the title page: he grows on the click, no second of the normal camera */
  }
  /* waits (walking about, small) until A3 is cut (XGiant.prepare, started on the title page), at most 4 s; then grows */
  function tryGrow(){
    const G = GI(); if (!G) return false;
    if (!G.ready && t < 4) return false;
    if (G.on) return false;                               /* already asked, the engine is still being built: start() is pending */
    /* the camera starts far behind and above him, so the growing is seen whole: a small Naiwa in front of A3, then a giant (js/72-giant.js glides from here) */
    g(() => { const fx = Math.sin(nw.h), fz = Math.cos(nw.h), y = groundAt(nw.x, nw.z); camera.position.set(nw.x - fx * 46, y + 17, nw.z - fz * 46); camLook.set(nw.x + fx * 6, y + 9, nw.z + fz * 6); camera.lookAt(camLook); camPos.copy(camera.position); });
    /* intro mode: no card, no cool-down, no record; place:false = he stays where standAtA3 put him (the wide camera above is set for that spot) */
    const ok = !!G.start({intro:true, time:TIME, target:'A3', place:false, onEnd});
    if (!ok){ giveUp(); return false; }                   /* can't be a giant right now (js/72-giant.js says why only to itself): the opening as before */
    softFlash();
    if (!replaying) g(() => XQuest.flag('giantDream'));
    st = 'giant'; t = 0; inputT = 0; say('坐塌前面那栋楼！'); btn.hidden = false;
    return true;
  }
  /* js/72-giant.js: called once when he has shrunk back by himself (his 20 s ran out first), or with null when a mode switch or a reset ended him */
  function onEnd(b){
    /* null comes from inside gx.leave(), before setMode() has changed `mode`: look once it has */
    if (!b){ setTimeout(() => { if (st === 'giant' || st === 'wait') (mode === 'naiwa' ? wake : cleanup)(); }, 0); return; }
    if (st === 'giant') showBill(b);
  }
  /* js/72-giant.js flashes the screen white (.5) as he grows; on a white plaza at dusk that hid A3 for half a second. Here: a short, faint one */
  function softFlash(){ const f = document.getElementById('gnFlash'); if (!f) return; f.style.transition = 'none'; f.style.opacity = .15; void f.offsetWidth; f.style.transition = 'opacity .3s'; f.style.opacity = 0; }
  /* he could not grow: no dream, and nothing to wake up from: the opening film as before */
  function giveUp(){ cleanup(); g(() => XQuest.playIntro(false)); }
  function tick(dt){
    let G = GI(); if (!G) { cleanup(); return; }
    if (mode !== 'naiwa'){ cleanup(); return; }           /* switched mode: js/72-giant.js has put everything back; the film waits for the next time in 奶娃 mode */
    if (st === 'wait'){ t += dt; if (!g(() => gx.paused, false)) tryGrow(); if (t > 10) giveUp(); return; }   /* 10 s and still not a giant: never a black wait */
    if (st !== 'giant') return;
    const C = core(); if (!C){ t += dt; if (t > 10) giveUp(); return; }   /* start() accepted, the engine is still being built */
    const Z = C.G, sim = C.sim;
    if (!G.on){ if (Z.st === 'off') wake(); return; }      /* something else ended him: go on with the story */
    G = C;
    /* the camera stays in front of A3, a little to one side. js/72-giant.js swings it up to ~55° round for a jump; on a wide screen that put it over the
       wings, it climbed to clear them and looked straight down on the roof, 奶娃 out of the picture. 0.3 keeps him and the falling half in view (2026-12-25,
       until js/72-giant.js has a camera option for the intro) */
    if (Math.abs(Z.orbTo || 0) > .3) Z.orbTo = Math.sign(Z.orbTo) * .3;
    if (g(() => XGuide.on, false)){ g(() => XGuide.close()); g(() => XGuide.closeMap()); }   /* P / M pressed by chance: the guide and the map wait until he is awake */
    if (g(() => gx.paused, false)) return;                /* paused, or the tab is in the background: the dream waits too */
    if (want && performance.now() < want && canSit()){ want = 0; G.jump(); }
    if (Z.st === 'grow') return;
    if (!times.ctrl) times.ctrl = performance.now();
    t += dt;
    if (sim.stage > 0 && sits === 0) sits = 1;
    /* the words: one line at a time */
    say(sim.stage === 3 ? '' : sim.stage === 2 ? '再坐一下！' : sim.stage === 1 ? '' : '坐塌前面那栋楼！');
    if (sim.stage === 3 && !btn.hidden){ btn.hidden = true; btn.classList.remove('pulse'); }   /* all down: nothing on the ruins but the skip */
    /* standing there doing nothing: the button asks, then he sits by himself */
    const idle = t - inputT;
    btn.classList.toggle('pulse', sim.stage < 3 && idle > 2.5);
    if (sim.stage < 3 && idle > AUTO && !Z.jump && Z.sit <= 0){ faceA3(); G.jump(); inputT = t - 1.8; }   /* again ~3 s later if still idle */
    if (sim.stage < 3 && t > SAVE_AT) bringDown();
    if (t > TIME && sim.stage < 3) bringDown();
    if (sim.fell && fellT < 0) fellT = t;
    if (fellT >= 0 && t - fellT > 1.6) showBill();
    if (t > TIME + 6) showBill();                          /* never stuck in the dream */
  }
  function loop(){
    cancelAnimationFrame(raf); last = performance.now();
    const f = () => { if (!st || st === 'film') return; const n = performance.now(), dt = Math.min(.1, (n - last) / 1000); last = n; tick(dt); raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
  }

  /* ---------- the bill: what the dream cost ---------- */
  const rm = v => v.toLocaleString('en-MY', {minimumFractionDigits:2, maximumFractionDigits:2});
  /* the same bill as a normal turn as a giant (js/72-giant.js bill(): {total, rows:[{name, sum}], line}); our own rows only if it has none */
  function ownBill(){
    const s = g(() => core().G.score, {}) || {}, all = !!(s.a3 || g(() => core().sim.stage === 3, false));
    const rows = [[all ? 'A3 百姓大楼 × 1（整栋）' : 'A3 百姓大楼（半栋）', all ? 88000000 : 44000000], ['图书馆的书（全部逾期）', 1400000]];
    if (s.win) rows.push([`窗户 × ${s.win}`, s.win * 380]);
    if (s.tree) rows.push([`树 × ${s.tree}`, s.tree * 650]);
    if (s.lamp) rows.push([`路灯、长椅 × ${s.lamp}`, s.lamp * 1200]);
    if (s.car) rows.push([`停着的车 × ${s.car}`, s.car * 46000]);
    if (s.npc) rows.push([`被吓跑的同学 × ${s.npc}（奶茶赔礼）`, s.npc * 9.9]);
    return {total:rows.reduce((a, r) => a + r[1], 0), rows:rows.map(r => ({name:r[0], sum:r[1]})), line:'校方回复：系统显示 A3「维护中」，明天早八照常上课。'};
  }
  const esc = v => String(v).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);
  function showBill(b){
    if (st !== 'giant') return;
    st = 'bill'; times.bill = performance.now(); document.body.classList.add('gi-bill'); btn.hidden = true; skip.hidden = true; line.hidden = true;
    if (!b || !b.rows) b = g(() => core().bill(), null);
    if (!b || !b.rows || !b.rows.length) b = ownBill();
    const sum = +b.total || 0;
    bill.innerHTML = `<div class="b"><div class="k">损失账单</div><h2><small>你刚刚坐塌了 A3，一共</small>RM <span class="n">0.00</span></h2><ul>${b.rows.map(r => `<li><span>${esc(r.name)}</span><b>RM ${rm(+r.sum || 0)}</b></li>`).join('')}</ul><p>${esc(b.line || '')}</p><button type="button" class="go">……嗯？</button></div>`;
    bill.hidden = false;
    const n = bill.querySelector('.n'), t0 = performance.now();
    const up = () => { if (bill.hidden) return; const k = Math.min(1, (performance.now() - t0) / 1100); n.textContent = rm(sum * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(up); };
    up(); g(() => sfx.ding());
    setTimeout(() => { if (st === 'bill') wake(); }, 3800);
  }

  /* ---------- waking up: white, the giant and A3 put back, the clock back, then the opening film from the cabin ---------- */
  function wake(){
    if (st === 'film' || !st) return;
    st = 'wake'; btn.hidden = skip.hidden = line.hidden = true; white.classList.add('on');
    setTimeout(() => {
      g(() => GI().abort());
      bill.hidden = true; document.body.classList.remove('gi-bill'); ui(false);
      if (hour0 != null) g(() => XClock.set(hour0)); hour0 = null;
      film();
      /* the white stays until the cabin is on screen: the film builds the plane under it (about a second), so he wakes from light into the cabin, never into black */
      const t0 = performance.now(), off = () => { const c = g(() => XCine.state, null); if (!c || !c.on || (c.shot >= 0 && c.ph === 'play') || performance.now() - t0 > 4000) white.classList.remove('on'); else requestAnimationFrame(off); };
      requestAnimationFrame(off);
    }, 600);
  }
  function film(){
    st = 'film'; times.film = performance.now(); cancelAnimationFrame(raf);
    if (replaying) g(() => XQuest.playIntro(true, {woke:true}));
    else g(() => XQuest.playIntro(false, {woke:true}));
    st = ''; replaying = false;
  }
  /* left the dream half way (mode switch): everything off; the story picks it up next time (take() sees giantDream) */
  function cleanup(){
    cancelAnimationFrame(raf); ui(false); bill.hidden = true; document.body.classList.remove('gi-bill'); white.classList.remove('on');
    if (hour0 != null) g(() => XClock.set(hour0)); hour0 = null;
    g(() => { if (GI().on) GI().abort(); });
    st = ''; replaying = false;
  }

  /* 「重看开场」 in the diary: the dream again (if he can be a giant right now), then the whole film */
  function replay(){
    if (st || !can() || mode !== 'naiwa' || g(() => XCine.busy, false) || g(() => indoorNow(), false)) return false;
    begin(true); return true;
  }
  { const P = g(() => XQuest.playIntro, null); if (P) XQuest.playIntro = function(force, o){ if (force && !(o && o.woke) && replay()) return; return P.apply(this, arguments); }; }

  /* ---------- 「变大」 for real: a new save gets it after the first delivery, with one line about it; old saves have it already ---------- */
  const locked = () => { const s = S(); return !!s && s.born === 'new' && !g(() => XQuest.Q.ach('deliv1'), true); };
  const lockWhy = () => (st ? '' : locked() ? '送完第一单外卖就能变大' : '');
  if (GI()) GI().lock = lockWhy;
  /* the line comes on its own: after the chapter card and the phone messages have gone, and 12 quiet seconds in a row */
  const TIP = 'xmum-giant-tip', shown = id => { const e = document.getElementById(id); return !!e && !e.hidden && !!e.offsetParent; };
  let quiet = 0;
  setInterval(() => {
    if (!GI()) return;
    if (!GI().lock) GI().lock = lockWhy;
    if (st) return;
    document.body.classList.toggle('gi-lock', locked());
    if (locked() || g(() => localStorage.getItem(TIP), '1')) return;
    const s = S(); if (!s || s.born !== 'new') return;
    const busy = mode !== 'naiwa' || g(() => XQuest.talking, false) || g(() => XCine.busy, false) || g(() => gx.paused, false) || g(() => XCh1End.hold(), false) || g(() => mission.on, false) || shown('qcard') || shown('qphone') || !!document.querySelector('dialog[open]');
    quiet = busy ? 0 : quiet + 1.5; if (quiet < 12) return;
    g(() => localStorage.setItem(TIP, '1'));
    g(() => toast('你现在也能变大了', TOUCH ? '点右下的「变大」，当 45 秒巨人' : '按 B 变大，当 45 秒巨人', 4200));
  }, 1500);
  const lockCss = document.createElement('style'); lockCss.textContent = 'body.gi-lock #gnBtn{display:none!important}'; document.head.appendChild(lockCss);

  /* get A3 ready while the title page is up (js/72-giant.js cuts it in small slices; prepare() when it has one) */
  /* XQuest's save is read a moment after load: ask then, while the title page is still up */
  setTimeout(() => { if (GI() && can() && isNew() && !dreamt()) g(() => GI().prepare('A3').catch(() => 0)); }, 400);

  window.XGiantIntro = {take, replay, get on(){ return !!st; }, get st(){ return st; }, times};
})();
