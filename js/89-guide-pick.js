/* XMUM 校园漫游 · 换目标：点目标条，自己选它指什么
 *
 * 仓库主人：「头上的指引可以选择不同的指引，比如选择分支指引」。
 * 点目标条（#compass）打开一张小菜单：自动 · 主线 · 某一条支线（接了的才列出来）· 外卖 · 每日目标 · 打卡点 · 关掉，下面是「翻日记」「接单开关」。
 * 选了以后一直记着（localStorage xmum-guide），刷新也在。正在做的事、被保安追照样优先，做完又回到你选的。
 * 找好友的导航也优先，但它是你自己点的：菜单最上面会列出来，在菜单里另选一项就把找好友的导航取消。
 * 这里只管选；选了以后目标条写什么、指哪里在 js/ui-goal.js。
 * 对外：window.XGuidePick = {mode, set(mode), open(), tip()} */
'use strict';
(() => {
  const g = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch(e){ return d; } };
  const KEY = 'xmum-guide';
  let mode = g(() => localStorage.getItem(KEY), '') || 'auto';
  const set = m => { mode = m || 'auto'; g(() => localStorage.setItem(KEY, mode)); };
  const openSides = () => g(() => XGoal.sides(), []);
  const strip = t => String(t || '').replace(/（.*?）/g, '');

  /* ---------- the menu ---------- */
  const st = document.createElement('style'); st.textContent = `
#gPickMenu{position:fixed;z-index:30;min-width:200px;max-width:min(300px,calc(100vw - 24px));max-height:min(60vh,420px);overflow:auto;padding:6px;border-radius:14px;
  background:var(--panel-solid,#fff);box-shadow:0 10px 30px rgba(0,0,0,.25);font-size:13px}
#gPickMenu[hidden]{display:none}
#gPickMenu h5{margin:6px 8px 4px;font-size:11.5px;color:var(--muted);font-weight:700}
#gPickMenu button{all:unset;box-sizing:border-box;display:flex;gap:8px;align-items:center;width:100%;padding:8px 10px;border-radius:9px;cursor:pointer;color:var(--ink);min-height:36px}
#gPickMenu button:hover,#gPickMenu button:focus-visible{background:var(--chip, rgba(0,0,0,.06))}
#gPickMenu button[aria-checked="true"]{font-weight:700;color:var(--tile)}
#gPickMenu button i{font-style:normal;width:18px;text-align:center;flex:none}
#gPickMenu button span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`;
  document.head.appendChild(st);
  const comp = document.getElementById('compass');
  const btn = comp;   /* the whole goal bar opens it */
  const menu = document.createElement('div'); menu.id = 'gPickMenu'; menu.hidden = true; menu.setAttribute('role', 'menu'); document.body.appendChild(menu);
    function render(){
    const fr = g(() => XFriends.nav ? XFriends.navName : '', '');
    const it = (m, icon, text) => { const on = mode === m && !fr; return `<button type="button" role="menuitemradio" aria-checked="${on}" data-m="${m}"><i>${on ? '✓' : icon}</i><span>${text}</span></button>`; };
    const act = (a, icon, text) => `<button type="button" role="menuitem" data-a="${a}"><i>${icon}</i><span>${text}</span></button>`;
    const cur = g(() => XGoal.cur, null), buy = cur && cur.act && cur.act.t, story = g(() => XQuest.ready && !!XQuest.step(), false), hid = g(() => !!XQuest.state.hideQ, false);
    let h = (buy ? act('buy', '🛒', buy === 'shop' ? '打开车行' : buy === 'tune' ? '打开改装车间' : buy === 'ward' ? '打开衣橱' : '带我去') : '')
      + '<h5>换一个目标</h5>' + (fr ? `<button type="button" role="menuitemradio" aria-checked="true" data-m="friend"><i>✓</i><span>⭐ 正在找 ${fr.replace(/[<>&]/g, '')}（选别的就取消）</span></button>` : '')
      + it('auto', '✨', '自动：先做正在做的，再做主线') + it('main', '★', '主线');
    for (const s of openSides()) h += it('side:' + s.id, '📌', '支线：' + strip(s.text).replace(/[<>&]/g, ''));
    h += it('deliv', '🛵', '送外卖') + it('daily', '📅', '今日目标') + it('cp', '📸', '打卡点') + it('off', '🚫', '不要目标，自己逛')
      + '<h5>别的</h5>' + (window.XGuide ? act('diary', '📖', '翻日记，看全部要做的事') : '')
      + (story ? act('hide', hid ? '👁' : '✕', hid ? '重新显示主线' : '收起主线') : '')
      + act('orders', g(() => OFFER.on, true) ? '🟢' : '⚪', g(() => OFFER.on, true) ? '接单开着，点一下关掉' : '接单关着，点一下打开');
    menu.innerHTML = h;
  }
  function place(){
    const r = (comp || btn).getBoundingClientRect(), w = menu.offsetWidth, hgt = menu.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.bottom + 8;
    if (y + hgt > innerHeight - 8) y = Math.max(8, r.top - hgt - 8);   /* the compass sits low on phones held sideways / short screens */
    menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px'; menu.style.top = y + 'px';
  }
  function open(){ if (!comp || comp.hidden) return; render(); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); place(); const c = menu.querySelector('[aria-checked="true"]') || menu.querySelector('button'); g(() => c.focus({preventScroll:true})); }
  function close(){ if (menu.hidden) return; menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); g(() => canvas.focus({preventScroll:true})); }
  btn.addEventListener('click', e => { e.stopPropagation(); g(() => ac()); menu.hidden ? open() : close(); });
  btn.addEventListener('pointerdown', e => e.stopPropagation());
  menu.addEventListener('pointerdown', e => e.stopPropagation());
  const ACTS = {
    buy(){ g(() => XLoop.act(XGoal.cur)); },
    diary(){ g(() => XGuide.open('diary')); },
    hide(){ g(() => XQuest.ui.hide(!XQuest.state.hideQ)); },
    orders(){ g(() => offerPress()); }
  };
  menu.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); if (a){ close(); ACTS[a.dataset.a](); g(() => XGoal.refresh()); return; }
    const b = e.target.closest('[data-m]'); if (!b) return;
    if (b.dataset.m === 'friend'){ close(); return; }   /* keep finding the friend */
    g(() => XFriends.stopNav());   /* picking anything else ends the friend navigation */
    if (b.dataset.m === 'main' && g(() => XQuest.state.hideQ, false)) g(() => XQuest.ui.hide(false));   /* the story was put away: asking for it brings it back */
    set(b.dataset.m); close(); g(() => XGoal.refresh()); });
  document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) close(); }, true);
  window.addEventListener('keydown', e => { if (!menu.hidden && e.code === 'Escape'){ e.preventDefault(); e.stopPropagation(); close(); } }, true);
  /* ---------- 「目标可以换」的提示：新老玩家接下来的头两次接任务时各弹一次（主人：「新老用户在下次接取任务的前两次都提示」） ----------
     接任务 = 出现了新的主线步骤、接了一条支线、接了一单外卖、多了一张跑腿单。每秒比一次，刚进游戏的第一次只记下来不弹。
     次数记在 localStorage xmum-guide-tip（满 2 次就不再弹）；点过目标条的人也不再弹。 */
  const TIP_KEY = 'xmum-guide-tip', TIP_MAX = 2;
  let tipN = +g(() => localStorage.getItem(TIP_KEY), 0) || 0, tipEl = null, tipT = 0, last = null;
  const tipSt = document.createElement('style'); tipSt.textContent = `
#gPickTip{position:fixed;z-index:31;max-width:min(300px,calc(100vw - 24px));box-sizing:border-box;padding:9px 12px 10px;border-radius:12px;background:#1f2a36;color:#fff;
  font-size:13px;line-height:1.5;box-shadow:0 8px 24px rgba(0,0,0,.3);display:flex;gap:10px;align-items:flex-start}
#gPickTip[hidden]{display:none}
#gPickTip::before{content:'';position:absolute;left:var(--ax,24px);top:-6px;width:12px;height:12px;background:#1f2a36;transform:rotate(45deg)}
#gPickTip.up::before{top:auto;bottom:-6px}
#gPickTip b{color:#ffd24a}
#gPickTip button{all:unset;flex:none;cursor:pointer;padding:2px 10px;border-radius:999px;background:rgba(255,255,255,.16);font-weight:700;font-size:12.5px;margin-top:1px}
#gPickTip button:focus-visible{outline:2px solid #ffd24a}`;
  document.head.appendChild(tipSt);
  function tipHide(){ if (tipEl) tipEl.hidden = true; clearTimeout(tipT); }
  /* on a phone a message comes in where the tip goes, and nearly every new task brings one: the tip waits until it is gone */
  const msgUp = () => document.body.classList.contains('nt-on') && !!document.querySelector('#qphone:not([hidden])');
  const tipSoon = n => setTimeout(() => { if (msgUp()){ if (n > 0) tipSoon(n - 1); } else tipShow(); }, 1200);
  function tipShow(){
    if (tipN >= TIP_MAX || !comp || comp.hidden || !btn.offsetParent || g(() => XCh1End.first(), false) || g(() => XCh1End.hold(), false) || g(() => XQuest.talking, false)) return false;
    if (msgUp()) return false;
    if (!tipEl){
      tipEl = document.createElement('div'); tipEl.id = 'gPickTip'; tipEl.setAttribute('role', 'status');
      tipEl.innerHTML = '<span>点这条<b>目标</b>可以换一个：主线、外卖、今日目标、打卡点，或者关掉。</span><button type="button">知道了</button>';
      tipEl.querySelector('button').addEventListener('click', () => { tipHide(); g(() => canvas.focus({preventScroll:true})); });
      document.body.appendChild(tipEl);
    }
    tipEl.hidden = false;
    const r = btn.getBoundingClientRect(), w = tipEl.offsetWidth, x = Math.max(12, Math.min(innerWidth - w - 12, r.left));
    tipEl.style.left = x + 'px'; const up = r.top > innerHeight / 2; tipEl.style.top = (up ? r.top - tipEl.offsetHeight - 10 : r.bottom + 10) + 'px'; tipEl.classList.toggle('up', up);   /* on a phone the compass sits right above the joystick: open upwards */ tipEl.style.setProperty('--ax', Math.max(10, r.left + r.width / 2 - x - 6) + 'px');
    tipN++; g(() => localStorage.setItem(TIP_KEY, String(tipN)));
    clearTimeout(tipT); tipT = setTimeout(tipHide, 8000);
    return true;
  }
  btn.addEventListener('click', () => { tipHide(); if (tipN < TIP_MAX){ tipN = TIP_MAX; g(() => localStorage.setItem(TIP_KEY, String(tipN))); } });   /* found it: no more tips */
  /* what tasks are on right now; a new one in the list = a task was just taken */
  const tasks = () => {
    const out = new Set(), st = g(() => XQuest.step(), null);
    if (st && st.id) out.add('step:' + st.id);
    for (const [id, v] of Object.entries(g(() => XQuest.state.sides, {}) || {})) if (v === 'open') out.add('side:' + id);
    if (g(() => mission.on, false)) out.add('deliv');
    for (const id of g(() => XErrand.active(), []) || []) out.add('errand:' + id);
    return out;
  };
  setInterval(() => {
    if (tipEl && !tipEl.hidden && (g(() => XQuest.talking, false) || g(() => XCine.busy, false))) tipHide();   /* never over somebody's words */
    if (tipN >= TIP_MAX) return;
    if (!comp || comp.hidden) return;   /* the compass only shows while playing 奶娃 (`mode` in here is the picker's own) */
    const now = tasks();
    if (last){
      let fresh = false; for (const k of now) if (!last.has(k)){ fresh = true; break; }
      const calm = !g(() => XQuest.talking, false) && !g(() => XCine.busy, false) && !g(() => gx.paused, false) && !g(() => XCh1End.hold(), false) && !g(() => XCh1End.first(), false);
      if (fresh && calm) tipSoon(20);
      else if (fresh) { last = null; return; }   /* in a talk or a film: try again once it is over */
    }
    last = now;
  }, 1000);

  window.XGuidePick = {get mode(){ return mode; }, set, open, tip:tipShow};
})();
