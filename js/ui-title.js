/* XMUM 校园漫游 · 标题页、昵称、排行榜、玩法说明、声音开关
   对外：window.XUI = { playerName(), openLeaderboard(board), openTitle(), closeTitle(mode) } */
'use strict';
function uiGet(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
function uiSet(k, v){ try { localStorage.setItem(k, v); } catch(e){} }

/* ---------- nickname ---------- */
const UI_NAMES = ['LY 早八人', 'D6 干饭王', 'A3 迷路人', '湖边喂鱼人', '期末周幸存者', '图书馆占座侠', '田径场夜跑人',
  '南门等车人', '奶茶续命人', 'DDL 战士', 'B1 社团人', '宿舍断网人', '雪邦晒黑人', '小组作业背锅侠', '食堂排队王'];
const uiNameIn = $('#tName');
/* 随机昵称带两位编号：昵称是先到先得的（js/net.js），不带编号大家会抢同一个名字 */
function uiRandomName(not){ let n; do { n = UI_NAMES[(Math.random() * UI_NAMES.length) | 0] + ' ' + (10 + ((Math.random() * 90) | 0)); if (n.length > 12) n = n.replace(' ', ''); } while (n === not); return n; }
/* 只留中文、字母、数字、空格和 _ - · ~ ! ?：和 database.rules.json 里 /names 的校验一致，也防止用全角字母、零宽字符冒充别人 */
function uiClean(v){ return String(v || '').replace(/[^0-9A-Za-z一-龥 _·~!?-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim(); }
let uiName = uiClean(uiGet('xmum-name'));
if (!uiName){ uiName = uiRandomName(); uiSet('xmum-name', uiName); }
uiNameIn.value = uiName;
const uiHint = $('#tNameHint');
function uiSetHint(t, tone){ if (!uiHint) return; uiHint.textContent = t || ''; uiHint.dataset.tone = tone || ''; uiHint.hidden = !t; }
function uiSaveName(){
  const raw = uiNameIn.value, v = uiClean(raw);
  if (v && v !== raw.replace(/\s+/g, ' ').trim().slice(0, 12)) uiSetHint('名字只能用中文、字母、数字、空格和 _ - · ~ ! ?，其他字符去掉了', 'warn');
  if (v){ const changed = v !== uiName; uiName = v; uiNameIn.value = v; uiSet('xmum-name', v); if (changed) try { window.dispatchEvent(new Event('xmum-name')); } catch(e){} }
  else uiNameIn.value = uiName;
}
uiNameIn.addEventListener('change', uiSaveName);
uiNameIn.addEventListener('blur', uiSaveName);
uiNameIn.addEventListener('keydown', e => { if (e.key === 'Enter'){ uiSaveName(); uiNameIn.blur(); } });
$('#tDice').addEventListener('click', () => { uiNameIn.value = uiRandomName(uiName); uiSaveName(); });

/* ---------- 更多: the title keeps the three ways to play; mini-games, boards, wardrobe, sound, language, graphics… open under one button ---------- */
{ const b = $('#tMore'), t = $('#title');
  const set = on => { t.classList.toggle('more', on); b.setAttribute('aria-expanded', String(on)); };
  b.addEventListener('click', () => { const on = !t.classList.contains('more'); set(on); if (on) $('#tMoreBox').scrollIntoView({block:'nearest', behavior:'smooth'}); }); }

/* ---------- sound toggle (soundOn / ac() live in 20-fx.js) ---------- */
const uiSoundBtn = $('#tSound');
function uiSyncSound(){ uiSoundBtn.setAttribute('aria-pressed', String(soundOn)); uiSoundBtn.querySelector('span').textContent = soundOn ? '声音开' : '声音关'; }
if (uiGet('xmum-sound') === '0') soundOn = false;
uiSyncSound();
uiSoundBtn.addEventListener('click', () => {
  soundOn = !soundOn; uiSet('xmum-sound', soundOn ? '1' : '0'); uiSyncSound();
  if (soundOn){ ac(); sfx.ding(); }
});

/* ---------- quality picker (tiers live in js/quality.js) ---------- */
const uiGfxHint = $('#tGfxHint');
const UI_GFX_TIP = {low:'最省电最顺，关掉阴影和特效，手机卡的话选这个', mid:'有阴影和水面波纹，适合大多数手机', high:'柔和阴影、泛光、树叶摆动，适合电脑和新手机'};
document.querySelectorAll('[data-gfx]').forEach(b => b.addEventListener('click', () => {
  const aaWas = XQ.aa; XQ.set(b.dataset.gfx);
  if (XQ.cfg.aa !== aaWas) uiGfxHint.textContent = UI_GFX_TIP[XQ.level] + '（边缘平滑下次打开生效）';
}));
XQ.onChange(() => {
  document.querySelectorAll('[data-gfx]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gfx === XQ.level)));
  uiGfxHint.textContent = UI_GFX_TIP[XQ.level] + (XQ.manual ? '' : ' · 自动选的');
  document.querySelectorAll('[data-gfx]').forEach(b => { b.title = UI_GFX_TIP[b.dataset.gfx]; });
});

/* ---------- title screen ---------- */
const titleEl = $('#title');
let titleOpen = true, titleTimer = 0;
function openTitle(){
  if (mode !== 'orbit') setMode('orbit');
  card.hidden = true; cardInfo = null;
  controls.autoRotate = !REDUCED;
  clearTimeout(titleTimer); titleEl.classList.remove('leaving'); titleEl.hidden = false;
  document.body.classList.add('titled'); canvas.tabIndex = -1; titleOpen = true;
  const first = titleEl.querySelector('.t-card'); if (first) first.focus({preventScroll:true});
}
function closeTitle(next){
  if (!titleOpen) return;
  uiSaveName(); titleOpen = false; ac();
  document.body.classList.remove('titled'); canvas.tabIndex = 0;
  if (REDUCED) titleEl.hidden = true;
  else { titleEl.classList.add('leaving'); titleTimer = setTimeout(() => { titleEl.hidden = true; titleEl.classList.remove('leaving'); }, 320); }
  if (next && next !== mode) setMode(next);
  else { controls.autoRotate = !REDUCED; canvas.focus({preventScroll:true}); }
}
titleEl.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => closeTitle(b.dataset.go)));
$('#menuBtn').addEventListener('click', openTitle);
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !titleOpen || document.querySelector('dialog[open]')) return;
  if (e.target === uiNameIn){ uiNameIn.blur(); return; }
  closeTitle('orbit');
});
controls.autoRotate = !REDUCED; canvas.tabIndex = -1;

/* ---------- dialogs ---------- */
let uiReturnFocus = null;
function uiOpenDialog(d){
  if (d.open) return;
  uiReturnFocus = document.activeElement;
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
function uiCloseDialog(d){ if (d.close) d.close(); else d.removeAttribute('open'); }
document.querySelectorAll('dialog').forEach(d => {
  d.addEventListener('close', () => { if (uiReturnFocus && uiReturnFocus.focus) uiReturnFocus.focus({preventScroll:true}); uiReturnFocus = null; });
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) uiCloseDialog(d); });
});
$('#tHow').addEventListener('click', () => uiOpenDialog($('#howto')));

/* ---------- leaderboard ---------- */
function uiGta(){ try { return JSON.parse(uiGet('xmum-gta-v1') || 'null') || {}; } catch(e){ return {}; } }
const UI_BOARDS = {
  hole2: {fmt:v => (+v || 0).toFixed(1) + '%', what:'黑洞 2.0（有道具和连吞）一局吞掉校园的最高比例', local:() => +uiGet('xmum-hole2-best') || 0, empty:'还没玩过黑洞 2.0，去吞一局'},
  hole:  {fmt:v => (+v || 0).toFixed(1) + '%', what:'旧版黑洞的成绩，已停止更新，留作纪念', local:() => +uiGet('xmum-hole-best') || 0, empty:'没有旧版黑洞的成绩'},
  stunt: {dedupe:true, fmt:v => Math.round(+v || 0).toLocaleString() + ' 分', what:'奶娃累计特技分', local:() => +uiGta().stunt || 0, empty:'还没攒到特技分，去漂移一下'},
  rich:  {dedupe:true, fmt:v => 'RM ' + (+v || 0).toFixed(2), what:'奶娃总资产：现金加上买过的车、改装、水枪、衣橱、喷漆、宿舍周边、房子和装修，按原价算', local:() => typeof netWorth === 'function' ? netWorth() : +uiGta().money || 0, empty:'还没有资产，去送外卖'}
};
/* 小游戏榜（B1 游戏厅，js/91-arcade.js）：board 写成 'mini:<gameId>'，定义来自 XMini.board(id)；'mini' 表示上次看的那个小游戏 */
let lbMini = '';
function uiBoardDef(board){
  if (UI_BOARDS[board]) return UI_BOARDS[board];
  const m = /^mini:([a-z][a-z0-9_]{1,15})$/.exec(board || '');
  return (m && window.XMini && XMini.board(m[1])) || null;
}
function uiMiniBoards(){ return window.XMini ? (XMini.boards || XMini.games.filter(g => g.board).map(g => g.id)).map(id => 'mini:' + id) : []; }
const lbEl = $('#lb'), lbBody = $('#lbBody'), lbTabs = [...lbEl.querySelectorAll('[role="tab"]')];
let lbBoard = 'hole2', lbReq = 0;
function uiEl(tag, cls, text){ const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function uiLocalCard(board){
  const B = uiBoardDef(board), v = B.local(), box = uiEl('div', 'lb-local');
  box.append(uiEl('span', 'lb-k', '本机最好 · ' + uiName));
  box.append(v > 0 ? uiEl('b', 'lb-v', B.fmt(v)) : uiEl('span', 'lb-none', B.empty));
  return box;
}
function uiDate(ts){
  const t = +ts; if (!t) return '';
  const d = new Date(t < 1e12 ? t * 1000 : t); if (isNaN(d)) return '';
  return (d.getMonth() + 1) + '/' + d.getDate();
}
/* one player on two accounts (a guest copy of the same save, whose name the game numbered 「卷耳 2」) sits on the board twice with the very same score.
   Same name apart from a trailing number and exactly the same score: list it once — yours if one of them is you, otherwise the un-numbered name.
   Only on boards marked dedupe (总资产 has cents, 特技 runs into the millions), where two different players tying to the last digit is next to impossible. */
function uiDedupe(rows){
  /* the random default nicknames (「期末周幸存者 70」, 「期末周幸存者 29」…) share a base name between different people, and 总资产 does tie
     (everything is counted at list price), so those are never merged */
  const dflt = new Set(UI_NAMES.map(n => uiClean(n).replace(/\s/g, '').toLowerCase()));
  const base = n => uiClean(n).replace(/\s\d+$/, '').toLowerCase(), num = r => /\s\d+$/.test(uiClean(r && r.name)), out = [];
  for (const r of rows){
    const b = r && base(r.name), j = r && !dflt.has(b.replace(/\s/g, '')) && !dflt.has(uiClean(r.name).replace(/\d+$/, '').toLowerCase()) ? out.findIndex(o => o && +o.value === +r.value && base(o.name) === b) : -1;
    if (j < 0){ out.push(r); continue; }
    const o = out[j];
    if (uiClean(r.name) === uiName || (uiClean(o.name) !== uiName && num(o) && !num(r))) out[j] = r;
  }
  return out;
}
function uiRows(list, rows, B){
  list.textContent = '';
  rows = Array.isArray(rows) ? rows : [];
  if (window.XNet && XNet.hiddenName) rows = rows.filter(r => !(r && XNet.hiddenName(uiClean(r.name))));   /* old copy accounts, also on the mirrored snapshot (js/net.js HIDE) */
  if (B && B.dedupe) rows = uiDedupe(rows);
  if (!rows.length){ list.append(uiEl('li', 'lb-wait', '还没人上榜，去当第一个')); }
  rows.forEach((r, i) => {
    const li = uiEl('li', uiClean(r && r.name) === uiName ? 'me' : '');
    li.append(uiEl('span', 'lb-n', String(i + 1)), uiEl('span', 'lb-name', uiClean(r && r.name) || '匿名'),
      uiEl('span', 'lb-d', uiDate(r && r.ts)), uiEl('b', 'lb-v', B.fmt(r && r.value)));
    list.append(li);
  });
}
function uiAgo(ts){
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 1 ? '刚刚' : m < 60 ? m + ' 分钟前' : m < 1440 ? Math.round(m / 60) + ' 小时前' : uiDate(ts);
}
/* 连不上数据库（国内不开 VPN）：看部署时抓的快照（js/net.js 的 XNet.mirrorTop），自己的成绩先存本机 */
function uiMirrorBoard(board, B, net, req){
  const off = uiEl('div', 'lb-off'); off.append(uiEl('b', null, net.offText()));
  const note = uiEl('p', 'lb-what', ''), list = uiEl('ol', 'lb-list'); list.append(uiEl('li', 'lb-wait', '读取排行榜快照…'));
  lbBody.append(off, note, list);
  net.mirrorTop(board, 20).then(m => {
    if (req !== lbReq) return;
    if (!m){ list.textContent = ''; list.append(uiEl('li', 'lb-wait', '这个榜暂时没有快照')); }
    else { note.textContent = `下面是 ${uiAgo(m.ts)} 的全服排行榜（大约每 15 分钟更新）。连上联机才能上榜。`; uiRows(list, m.rows, B); }
    lbBody.append(uiLocalCard(board));
  });
}
function renderBoard(board){
  if (board === 'mini') board = uiBoardDef(lbMini) ? lbMini : uiMiniBoards()[0] || 'mini';
  const mini = /^mini/.test(board), tab = mini ? 'mini' : board;
  lbBoard = board; const B = uiBoardDef(board), req = ++lbReq;
  lbTabs.forEach(t => { const on = t.dataset.board === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
  lbBody.setAttribute('aria-labelledby', 'lbt-' + tab);
  lbBody.textContent = '';
  if (mini){
    const all = uiMiniBoards();
    if (!B){ lbBody.append(uiEl('p', 'lb-what', '还没有带排行榜的小游戏')); return; }
    lbMini = board;
    if (all.length > 1){
      const chips = uiEl('div', 'lb-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', '选一个小游戏');
      for (const id of all){
        const d = uiBoardDef(id), c = uiEl('button', 'lb-chip', d.icon + ' ' + d.name); c.type = 'button'; c.setAttribute('aria-pressed', String(id === board));
        c.addEventListener('click', () => renderBoard(id)); chips.append(c);
      }
      lbBody.append(chips);
    }
  }
  lbBody.append(uiEl('p', 'lb-what', B.what));
  const net = window.XNet;
  if (!net || !net.online || typeof net.top !== 'function'){
    if (net && typeof net.mirrorTop === 'function' && typeof net.offText === 'function'){ uiMirrorBoard(board, B, net, req); return; }
    const off = uiEl('div', 'lb-off'); off.append(uiEl('b', null, '联机未开启，成绩只保存在本机'));
    lbBody.append(off, uiLocalCard(board)); return;
  }
  const list = uiEl('ol', 'lb-list'); list.append(uiEl('li', 'lb-wait', '读取中…'));
  lbBody.append(list);
  Promise.race([B.top ? B.top(20) : net.top(board, 20), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]).then(rows => {
    if (req !== lbReq) return;
    uiRows(list, rows, B);
    lbBody.append(uiLocalCard(board));
  }).catch(() => {
    if (req !== lbReq) return;
    list.textContent = ''; list.append(uiEl('li', 'lb-wait', '排行榜读取失败，稍后再试'));
    lbBody.append(uiLocalCard(board));
  });
}
lbTabs.forEach((t, i) => {
  t.addEventListener('click', () => renderBoard(t.dataset.board));
  t.addEventListener('keydown', e => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
    e.preventDefault(); const n = lbTabs[(i + d + lbTabs.length) % lbTabs.length]; n.focus(); renderBoard(n.dataset.board);
  });
});
function openLeaderboard(board){
  renderBoard(uiBoardDef(board) || board === 'mini' ? board : lbBoard);
  uiOpenDialog(lbEl);
  const sel = lbTabs.find(t => t.dataset.board === (/^mini/.test(lbBoard) ? 'mini' : lbBoard)); if (sel) sel.focus({preventScroll:true});
}
$('#tLb').addEventListener('click', () => openLeaderboard('hole2'));
$('#hlb').addEventListener('click', () => openLeaderboard('hole2'));

/* ---------- 账号：可选的 Google 登录（换设备也能保留进度） ---------- */
const acctEl = $('#tAcct'), acctText = $('#tAcctText'), acctBtn = $('#tGoogle'), acctBtnText = acctBtn && acctBtn.querySelector('span');
const UI_EMBEDDED = /MicroMessenger|QQ\/|Weibo|FBAN|FBAV|Instagram|Line\/|DingTalk|AlipayClient|XiaoHongShu|aweme|Bytedance/i.test(navigator.userAgent);
let acctBusy = false;
function uiSyncAcct(){
  const N = window.XNet;
  if (!acctEl || !acctBtn) return;                     /* page without the account row */
  if (!N || !N.online || !N.account){ acctEl.hidden = true; return; }
  acctEl.hidden = false; acctBtn.hidden = false; acctBtn.disabled = acctBusy;
  if (N.account.google){
    acctEl.classList.add('on');
    acctText.textContent = '已用 Google 登录' + (N.account.email ? '：' + N.account.email : '') + '，进度会存到云端';
    acctBtnText.textContent = '退出'; acctBtn.dataset.act = 'out';
  } else if (UI_EMBEDDED){
    acctEl.classList.remove('on');
    acctText.textContent = '想换手机也保留进度？微信等 App 里不能用 Google 登录，点右上角「···」选「在浏览器打开」。';
    acctBtn.hidden = true;
  } else {
    acctEl.classList.remove('on');
    acctText.textContent = uiHasProgress() ? '你的进度只存在这台设备，换手机、清缓存就没了。用 Google 登录，进度存到云端' : '游客身份，进度只存在这台设备';
    acctBtnText.textContent = '用 Google 登录'; acctBtn.dataset.act = 'in';
  }
  acctEl.classList.toggle('nudge', !N.account.google && !UI_EMBEDDED && uiHasProgress());
}
/* worth protecting: some money, a car or a few achievements */
function uiHasProgress(){
  try { const d = JSON.parse(localStorage.getItem('xmum-gta-v1') || 'null'); return !!d && ((+d.money || 0) >= 200 || (d.owned || []).length > 0 || Object.keys(d.ach || {}).length >= 2); } catch(e){ return false; }
}
/* opened inside WeChat / QQ / other apps: a clear banner on the title page. Their built-in browser cannot do Google login and may wipe saved data,
   and no web page can open the system browser by itself, so point at the app's own ··· menu (top right) */
if (UI_EMBEDDED) (() => {
  const KEY = 'xmum-embed-tip';
  try { if (sessionStorage.getItem(KEY)) return; } catch(e){}
  const app = /MicroMessenger/i.test(navigator.userAgent) ? '微信' : /QQ\//i.test(navigator.userAgent) ? 'QQ' : 'App';
  const bar = document.createElement('div'); bar.id = 'embedTip'; bar.setAttribute('role', 'note');
  bar.innerHTML = '<span></span><button type="button" aria-label="关掉提示">×</button><i aria-hidden="true">↗</i>';
  bar.querySelector('span').textContent = '在' + app + '里进度可能会丢：点右上角「···」→「在浏览器打开」，还能用 Google 登录';
  const close = e => { if (e){ e.preventDefault(); e.stopPropagation(); } bar.hidden = true; bar.style.display = 'none'; try { sessionStorage.setItem(KEY, '1'); } catch(err){} };
  bar.querySelector('button').addEventListener('click', close);
  /* a slim strip on the body, never over the title's buttons; it goes away by itself after a while too */
  setTimeout(() => { if (!bar.hidden) close(); }, 20000);
  const put = () => document.body.appendChild(bar);
  if (document.body) put(); else document.addEventListener('DOMContentLoaded', put);
})();
/* on a phone or tablet in a normal browser: the same slim strip once per visit, for the first 3 visits — the game looks and plays
   best on a computer (bigger view, keyboard, 高清 graphics). Inside WeChat / QQ the strip above says something more urgent instead */
if (!UI_EMBEDDED && matchMedia('(pointer: coarse)').matches) (() => {
  const SEEN = 'xmum-pc-tip', MAX = 3;
  let n = 0; try { if (sessionStorage.getItem(SEEN)) return; n = +localStorage.getItem(SEEN) || 0; } catch(e){}
  if (n >= MAX) return;
  try { sessionStorage.setItem(SEEN, '1'); localStorage.setItem(SEEN, String(n + 1)); } catch(e){}
  const bar = document.createElement('div'); bar.id = 'embedTip'; bar.className = 'pc'; bar.setAttribute('role', 'note');
  bar.innerHTML = '<span></span><button type="button" aria-label="关掉提示">×</button>';
  bar.querySelector('span').textContent = '💻 用电脑打开游玩效果更佳：画面更大，键盘操作更顺手，还能开高清画质';
  const close = e => { if (e){ e.preventDefault(); e.stopPropagation(); } bar.hidden = true; bar.style.display = 'none'; };
  bar.querySelector('button').addEventListener('click', close);
  setTimeout(() => { if (!bar.hidden) close(); }, 15000);
  const put = () => document.body.appendChild(bar);
  if (document.body) put(); else document.addEventListener('DOMContentLoaded', put);
})();
function uiLoginError(e){
  const c = String(e && e.code || '');
  if (/popup-closed|cancelled-popup/.test(c)) return '登录已取消';
  if (/popup-blocked/.test(c)) return '浏览器拦截了登录弹窗，请允许弹窗后再点一次';
  if (/unauthorized-domain/.test(c)) return '这个网址没有加到 Firebase 授权网域';
  if (/operation-not-allowed/.test(c)) return 'Firebase 里还没开启 Google 登录';
  if (/network/.test(c)) return '连不上 Google，检查网络后再试';
  if (/web-storage|disallowed-useragent|operation-not-supported/.test(c)) return '这个浏览器不支持 Google 登录，换 Chrome 或 Safari 试试';
  return '登录没成功：' + (e && e.message || c || '未知原因');
}
window.addEventListener('xnet', uiSyncAcct);
if (acctBtn) acctBtn.addEventListener('click', async () => {
  const N = window.XNet; if (!N || acctBusy) return;
  acctBusy = true; uiSyncAcct(); let err = null;
  try { if (acctBtn.dataset.act === 'out') await N.signOut(); else await N.signInGoogle(); }
  catch(e){ err = e; }
  acctBusy = false; uiSyncAcct();
  if (err) acctText.textContent = uiLoginError(err);
});

/* ---------- before the first game of this visit: recommend saving progress ----------
   Most players open the link inside WeChat and start right away, as guests. So the first tap on a game mode in each visit
   shows one clear card first: in an app, how to open in the browser; in a browser, a solid 「用 Google 登录」. Either way
   a second button carries straight on into the game, so nobody is stuck. */
(() => {
  const GO = '#title [data-go="naiwa"], #title [data-go="hole"]', KEY = 'xmum-login-gate';
  let shown = false; try { shown = !!sessionStorage.getItem(KEY); } catch(e){}
  /* a brand-new player has nothing to lose yet: their first game starts straight away, and the card waits for a visit that has progress to save */
  const hasProgress = () => { try { const d = JSON.parse(localStorage.getItem('xmum-gta-v1') || 'null'); return !!d && (+d.money > 0 || (d.owned || []).length > 0 || +(d.life || {}).deliv > 0); } catch(e){ return true; } };
  const want = () => {
    if (shown || !hasProgress()) return false;
    const N = window.XNet;
    if (UI_EMBEDDED) return true;                                   // in WeChat: always worth one card
    return !!(N && N.online && N.account && !N.account.google);    // browser guest (only when sign-in can actually work)
  };
  const card = document.createElement('div'); card.id = 'loginGate'; card.hidden = true; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
  card.innerHTML = '<div class="lg-box"><b class="lg-t"></b><p class="lg-p"></p><div class="lg-btns"><button type="button" class="lg-main"></button><button type="button" class="lg-skip">先玩，以后再说</button></div><p class="lg-tip" hidden></p></div>';
  document.body.appendChild(card);
  const $c = q => card.querySelector(q);
  let go = null;
  const close = () => { card.hidden = true; };
  const carryOn = () => { close(); shown = true; try { sessionStorage.setItem(KEY, '1'); } catch(e){} const b = go; go = null; if (b) b.click(); };
  $c('.lg-skip').addEventListener('click', carryOn);
  $c('.lg-main').addEventListener('click', () => {
    if (UI_EMBEDDED){
      const tip = $c('.lg-tip'); tip.hidden = false;
      tip.textContent = '点屏幕右上角的「···」（三个点），选「在浏览器打开」。打开后点「用 Google 登录」，进度就会存到云端。';
      $c('.lg-main').textContent = '知道了，我去浏览器打开'; return;
    }
    close(); shown = true; try { sessionStorage.setItem(KEY, '1'); } catch(e){}
    if (acctBtn && !acctBtn.hidden && acctBtn.dataset.act === 'in'){ acctEl.scrollIntoView({block:'center', behavior:'smooth'}); acctBtn.click(); }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest(GO);
    if (!b || !want()) return;
    e.preventDefault(); e.stopImmediatePropagation(); go = b;
    const app = /MicroMessenger/i.test(navigator.userAgent) ? '微信' : /QQ\//i.test(navigator.userAgent) ? 'QQ' : 'App';
    if (UI_EMBEDDED){
      $c('.lg-t').textContent = '建议先用浏览器打开，再用 Google 登录';
      $c('.lg-p').textContent = '在' + app + '里玩，进度只存在' + app + '里，随时可能被清掉，也不能登录。用浏览器打开并登录 Google，进度会存到云端，换手机也不丢。';
      $c('.lg-main').textContent = '怎么用浏览器打开？';
    } else {
      $c('.lg-t').textContent = '推荐先用 Google 登录';
      $c('.lg-p').textContent = '现在是游客身份，进度只存在这台设备，换手机、清缓存就没了。用 Google 登录，进度存到云端，换设备也能接着玩。';
      $c('.lg-main').textContent = '用 Google 登录';
    }
    $c('.lg-tip').hidden = true; card.hidden = false;
  }, true);
})();

window.XUI = {
  playerName: () => uiName,
  setName: n => { const v = uiClean(n); if (v && v !== uiName){ uiName = v; uiNameIn.value = v; uiSet('xmum-name', v); } },
  setNameHint: uiSetHint,
  openLeaderboard,
  openTitle,
  closeTitle
};
