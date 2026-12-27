/* XMUM 校园漫游 · 奶娃模式的屏幕
 *
 * 以前走路、开车时能点的东西常驻二十多样，主人说「菜单按钮太乱」。现在常驻六样：目标条、小地图、暂停、上下车、跳 / 漂移、大笑 / 喇叭。
 *   ① 警戒、车况、特技分、水枪：有变化才出现，过几秒收起（车快坏了、有保安在追时一直在）
 *   ② 水枪、撩头、喊话：电脑上用键（E、Q、Z / V）；手机上按「更多」展开。用得上的时候（旁边有能淋的人、要蹲下）自己出现
 *   ③ 其余都在「暂停」菜单，两步以内。时间天气、换玩法那两排是把顶栏里的原件搬进来，离开奶娃模式再搬回去，所以只有一份
 * 样式在 css/hud.css。对外：window.XHud = {bottom()（顶上这些东西的下沿，px）, page(名字)} */
'use strict';
(() => {
  const g = (f, d) => { try { const v = f(); return v === undefined || v === null ? d : v; } catch(e){ return d; } };
  const $id = id => document.getElementById(id), B = document.body;
  const naiwa = () => B.dataset.mode === 'naiwa';

  /* ---------- borrowed from the top bar while in 奶娃 mode ---------- */
  const homes = [['#mini', () => gstat], ['.topbar .crow-sub', () => $id('pmTime')], ['.topbar .crow:not(.crow-sub)', () => $id('pmModes')], ['.topbar .prog', () => $id('pmCps')], ['#chips', () => $id('pmCps')]]
    .map(([sel, to]) => { const el = document.querySelector(sel); if (!el) return null; const mark = document.createComment(sel); el.before(mark); return {el, mark, to:to()}; }).filter(Boolean);
  let docked = null;
  function dock(){
    const on = naiwa(); if (on === docked) return; docked = on;
    for (const h of homes) on ? h.to.appendChild(h.el) : h.mark.after(h.el);
    { const t = document.querySelector('#menuBtn span'); if (t) t.textContent = on ? '回主菜单' : '菜单'; }
    if (!on && gx.paused) gxSetPause(false);
  }
  new MutationObserver(dock).observe(B, {attributes:true, attributeFilter:['data-mode']}); dock();

  /* ---------- the pause menu ---------- */
  const PAGES = {home:['pmHome', '暂停'], stats:['pmStats', '战绩和成就'], cps:['pmCps', '打卡点']};
  function page(name){
    for (const k in PAGES) $id(PAGES[k][0]).hidden = k !== name;
    $id('gxpT').textContent = PAGES[name][1]; $id('pmBack').hidden = name === 'home'; $id(PAGES[name][0]).scrollTop = 0;
  }
  const note = (id, t) => { const s = $id(id).querySelector('small'); if (s.textContent !== t) s.textContent = t; };
  function notes(){
    const L = g(() => XLoop.today(), []);
    note('pmDaily', L.length ? `${L.filter(x => x.paid).length}/${L.length}` : '');
    note('pmCp', `${collected}/${CPS.length}`);
    note('pmOrders', g(() => OFFER.on, true) ? '开' : '关');
    const car = !!driving; $id('pmRadio').setAttribute('aria-disabled', String(!car)); note('pmRadio', car ? '' : '上车后可用');
  }
  { const base = gxRenderPause; gxRenderPause = function(){ base.apply(this, arguments); page('home'); notes(); }; }
  const shut = () => { if (gx.paused) gxSetPause(false); };
  const on = (id, f) => $id(id).addEventListener('click', () => { ac(); f(); });
  on('pmGoal', () => { shut(); g(() => XGuidePick.open()); });
  on('pmDaily', () => { shut(); g(() => XLoop.open()); });
  on('pmDiary', () => { shut(); g(() => XGuide.open('diary')); });
  on('pmCp', () => page('cps'));
  on('pmStat', () => page('stats'));
  on('pmOrders', () => { offerPress(); notes(); });
  on('pmRadio', () => { if (!driving) return; shut(); g(() => XRadio.open(true)); });
  $id('pmBack').addEventListener('click', () => { page('home'); $id('gxpGo').focus({preventScroll:true}); });
  /* these keep their own click handlers; the menu only has to be out of the way first */
  $id('gxpause').addEventListener('click', e => { if (e.target.closest('#garageBtn,#wardBtn,#menuBtn,.seg-mode button')) shut(); }, true);

  /* ---------- ① numbers that show up when they change ---------- */
  const CH = {hStar:$id('hStar'), hHp:$id('hHp'), hStunt:$id('hStunt'), hWater:$id('hWater')}, until = {}, seen = {};
  const show = (k, now, secs) => { if (now) until[k] = performance.now() + secs * 1000; const h = !(performance.now() < (until[k] || 0)); if (CH[k].hidden !== h) CH[k].hidden = h; };
  const changed = (k, v) => { const was = seen[k]; seen[k] = v; return was !== undefined && was !== v; };
  let carWas = null;
  function chips(){
    const car = driving, hp = car ? Math.round(car.hp) : null, foot = !car;
    show('hStar', heat >= 1, 4);
    if (car !== carWas){ carWas = car; seen.hp = hp; until.hHp = 0; }
    show('hHp', !!car && (changed('hp', hp) || hp < 40), 5); if (!car) CH.hHp.hidden = true;
    show('hStunt', changed('stunt', $id('stunt').textContent), 4);
    show('hWater', foot && (WG.ammo < WG.max || g(() => ROOM.in, false)), 2); if (!foot) CH.hWater.hidden = true;
  }

  /* ---------- ② the buttons ---------- */
  const more = $id('act-more'); let moreT = 0, gnT = 0;
  const setMore = v => { moreT = v ? performance.now() + 8000 : 0; more.setAttribute('aria-expanded', String(!!v)); };
  more.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); ac(); setMore(!moreT); buttons(); });
  acts.addEventListener('pointerdown', e => { if (moreT && e.target.closest('#act-w,#act-q,#act-soc')) setMore(true); });   /* still using them */
  function buttons(){
    const foot = !driving && !g(() => XSocial._S.ride, null), first = g(() => XCh1End.first(), false), soc = $id('act-soc');
    if (moreT && (!foot || performance.now() > moreT)) setMore(false);
    const sneak = /蹲下|起身/.test($id('act-q').querySelector('b').textContent);
    const spray = !first && (WG.near || sneak || heat > 0 || g(() => MK.war, null) || WG.ammo < WG.max);
    const cl = (c, v) => B.classList.toggle(c, !!v), open = moreT > 0;
    cl('h-w', TOUCH && foot && (spray || (open && !first))); cl('h-q', TOUCH && foot && (sneak || (open && !first))); cl('h-soc', TOUCH && (open || !foot));   /* at the wheel or as a passenger: there only while somebody is near */
    cl('h-news', TOUCH && (!$id('qphone').hidden || [...document.querySelectorAll('#ntWrap>*')].some(e => !e.hidden && e.offsetHeight)));
    cl('h-ride', g(() => XSocial._S.ride, null));
    more.hidden = !(TOUCH && foot && (!first || (soc && !soc.hidden)));
    const gn = $id('gnBtn'), t = performance.now(); if (g(() => XGiant.can(), false)) gnT = t + 1500;
    if (gn) gn.hidden = !foot || t > gnT;   /* a jump or a laugh does not make it blink */
  }

  /* ---------- where the top of the screen ends ---------- */
  const TALL = matchMedia('(max-width:760px) and (min-height:521px), (max-width:560px)');
  const low = e => { if (!e || e.hidden) return 0; const r = e.getBoundingClientRect(); return r.height ? r.bottom : 0; };
  let edge = 0;
  function bottom(){
    const y = naiwa() ? TALL.matches ? low(gstat) : low(compass) : low(document.querySelector('.topbar'));
    return Math.round(y || 12);
  }
  function measure(){ const y = bottom(); if (y !== edge){ edge = y; document.documentElement.style.setProperty('--hud-b', y + 'px'); } }

  setInterval(() => { if (!naiwa()) return; g(chips); g(buttons); g(measure); }, 200);
  addEventListener('resize', () => g(measure));
  window.XHud = {bottom, page};
})();
