/* XMUM 校园漫游 · 目标条：屏幕上同一时间只有一条目标、一个箭头
 *
 * 主线、外卖、每日目标、正在玩的活动以前各写各的（指南针一句、钱包面板里三行），经常同时出现、说的还不是一件事。
 * 现在都从这里走。每一帧从上往下问，第一个有话说的就是目标，做完或取消了才轮到下一个：
 *   ① 正在做的事：外卖、比赛、挑战、顺风车、潜入、宿舍……（它们每帧写 missionEl，箭头是 gx.target()）
 *   ② 被保安追
 *   ③ 你自己选的：找好友、指南里点的「带我去」、点目标条换的那一项
 *   ④ 主线这一步
 *   ⑤ 今天的每日目标里第一件没做的
 *   ⑥ 攒钱买下一样东西（选定一样就盯到买下为止）
 *   ⑦ 最近的取餐点
 * 路上碰到的事、经过打卡点只弹自己的提示，不抢目标条。只管显示，不改任务和奖励。
 *
 * 目标条是 #compass：箭头 + 一句「去哪儿、干什么」+ 一行小字（进度、距离）。点它换目标（js/89-guide-pick.js）。
 * 对外：window.XGoal = {cur（现在这条：k 哪一档、text、sub、x、z、act）, own(id)（跑腿清单用）} */
'use strict';
(() => {
  const g = (f, d) => { try { const v = f(); return v === undefined || v === null ? d : v; } catch(e){ return d; } };
  const subEl = document.getElementById('csub');
  const strip = t => String(t || '').replace(/（.*?）/g, '').replace(/^(📍|⭐|主线 ·|支线 ·)\s*/, '').trim();
  const join = (...a) => a.filter(Boolean).join(' · ');
  const ZH = !window.XI18N || XI18N.lang === 'zh';
  const guide = () => window.XGuidePick ? XGuidePick.mode : 'auto';

  /* the nearest pick-up ring (chapter 1 for a new player: the campus ones only, like js/50-missions.js) */
  function nearestPick(px, pz){
    const c1 = g(() => XQuest.ch1Deliv(), false); let best = null, bd = 1e9;
    for (const pk of PICKUPS){ if (c1 && pk.out) continue; const d = Math.hypot(pk.x - px, pk.z - pz); if (d < bd){ bd = d; best = pk; } }
    return best;
  }
  /* orders switched off (J): the ring would show no card, so the goal says that first */
  const offNote = () => g(() => OFFER.on, true) ? '' : TOUCH ? '接单关着，点这里打开' : '接单关着，按 J 打开';
  function goPick(px, pz, o){
    const pk = o && o.pk || nearestPick(px, pz); if (!pk) return null;
    return {k:'deliv', text:`去${pk.name}接一单外卖`, x:pk.x, z:pk.z, sub:join(o && o.sub, offNote())};
  }

  /* ---------- ① ---------- */
  function doing(px, pz){
    const t = missionEl.textContent, busy = gx.busy() || gx.extBusy(), inside = g(() => indoorNow(), false);
    if (!t && !mission.on && !busy && !inside) return null;
    const a = gx.target() || (mission.on ? mission.to : null);
    if (!t && !a) return busy ? {k:'do', text:''} : null;
    const lab = a && a.label ? strip(a.label).replace(/ · 撤离$/, '') : '';
    if (!t && !mission.on){ const s = story(px, pz); if (s && s.x != null && Math.hypot(s.x - px, s.z - pz) < 120) return s; }   /* in a house, a station or the airport where the story step is */
    const text = t || (lab === '出门' ? '从门口出去' : lab === '下楼' ? '走楼梯下楼' : lab === '跟 Ray 说话' ? lab : lab === 'ERL 回程' ? '坐 ERL 回去' : '去' + lab);
    /* the arrow's own name goes in the small line, unless the sentence already says it */
    const side = /出门|下楼|说话/.test(lab) ? '' : lab.split(' · ').filter(p => text.indexOf(p.replace(/^送到 ?/, '')) < 0).join(' · ');
    return {k:'do', text, sub:join(missionEl.sub, side),
      x:a ? a.x : null, z:a ? a.z : null, hot:missionEl.classList.contains('urgent')};
  }
  /* ---------- ② ---------- */
  function wanted(){
    if (!(heat >= 1)) return null;
    if (driving && driving === myCar && window.XSPRAY) return {k:'heat', text:'甩开保安，开进喷漆车间', x:XSPRAY.door.x, z:XSPRAY.door.z, hot:true};
    return {k:'heat', text:driving ? '甩开保安，跑得越远越好' : '甩开保安，或者躲进楼里', hot:true};
  }
  /* ---------- ③ ---------- */
  const openSides = () => g(() => XQD.sides.filter(s => XQuest.state.sides[s.id] === 'open'), []);
  function chosen(px, pz){
    const t = gx.target();
    if (t) return {k:'pick', text:g(() => XFriends.nav, null) ? `去找${XFriends.navName}` : `去${strip(t.label)}`, x:t.x, z:t.z};
    const m = guide();
    if (m === 'off') return {k:'off', text:'自己逛', sub:'点这里再打开目标'};
    if (m === 'main') return story(px, pz) || {k:'main', text:'主线都做完了', sub:'点这里换一个目标'};
    if (m === 'deliv') return goPick(px, pz);
    if (m === 'daily') return daily(px, pz) || {k:'daily', text:'今天的目标都做完了', sub:'明天换新的'};
    if (m === 'cp'){
      let best = null, bd = 1e9; for (const c of CPS){ if (c.done) continue; const d = Math.hypot(c.x - px, c.z - pz); if (d < bd){ bd = d; best = c; } }
      return best ? {k:'cp', text:`去${best.name}打卡`, sub:`打卡 ${collected}/${CPS.length}`, x:best.x, z:best.z} : {k:'cp', text:'今天的打卡点都去过了', sub:'明天重新开始'};
    }
    if (m.indexOf('side:') === 0){
      const s = openSides().find(q => q.id === m.slice(5)); if (!s){ XGuidePick.set('auto'); return null; }   /* done or gone: back to automatic */
      const a = s.errand && g(() => XErrand.nextAt(s.errand), null) || (typeof s.at === 'function' ? g(s.at, null) : s.at);
      return {k:'side', text:strip(s.text), sub:join('支线', bag(s.errand)), x:a ? a[0] : null, z:a ? a[1] : null};
    }
    return null;
  }
  /* a shopping list (js/89-errand.js): 「🛒 2/5」 */
  const bag = id => { const c = id && g(() => XErrand.active().includes(id) && XErrand.count(id), null); if (!c) return ''; const t = g(() => XErrand.cold(id), null);
    return `🛒 ${c[0]}/${c[1]}` + (t != null ? ` · 冰的还能放 ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : ''); };
  /* ---------- ④ ---------- */
  function story(px, pz){
    const X = window.XQuest; if (!X || !X.ready || X.state.hideQ || X.state.quiet === 'all') return null;
    const st = X.step(), c = X.chapter(); if (!st || (X.ph === 'done' && st.id !== 'y1_end')) return null;
    const cnt = st.count ? g(() => st.count(X.Q), null) : null, why = String(g(() => X.waitWhy(st), '')).split('。')[0];
    const sub = join(st.id === 'y1_end' || !c ? '主线' : `主线 ${c.n}/${X.chapters.length}`, cnt && !bag(st.errand) ? `${cnt[0]}/${cnt[1]}` : '', bag(st.errand), why);
    if (/deliv/.test(st.id) && !why){ const p = goPick(px, pz, {sub}); if (p) return Object.assign(p, {k:'main'}); }
    const a = X.target();
    return {k:'main', text:strip(st.text), sub, x:a ? a.x : null, z:a ? a.z : null};
  }
  /* ---------- ⑤ where each daily goal is done: a name on the big map (gx.mini's pins), or nothing ---------- */
  const DAILY = {
    taxi2:['开车去接一位招手的同学', /顺风车/], drive1:['去麦当当得来速接一单', /得来速/], medal:['玩一次挑战赛，拿块奖牌', /^(环湖赛|早八冲刺|田径场漂移|飞跃挑战)$/],
    race:['去格子旗跑完一场竞速', /^(校园环线|Bell 街区街道赛|山梁拉力|山野越野|油棕园公路冲刺)$/], escape:['惹上两星保安，再把他们甩掉', null], stunt:['开车连续漂移飞跃，一次攒 1,000 分', null],
    mini:['去 B1 游戏厅拿一块奖牌', /B1 游戏厅/], hole:['去黑洞模式拿前 2 名', null, '点「暂停」换玩法'], dorm:['去宿舍翻点东西，带着跑出来', /宿舍$/], monkey:['去猴山打一场猴子大战', /猴子大战/],
    heist:['去 A3 门口接一次潜入委托', /抢救期末卷|赶 DDL|夜探/], tea:['去蜜雪冰橙打一次工', /蜜雪冰橙/], thief:['送单路上抓住一个小偷', null], klia:['坐火车去 KLIA，送一次机', /ERL 火车站/], f1lap:['去卡丁车场跑一圈', /卡丁车赛道/]
  };
  let pins = [], pinT = 0;
  function pinAt(re, px, pz){
    const now = performance.now(); if (now > pinT){ pinT = now + 1500; pins = []; g(() => gx.mini((x, z, c, r, m) => { if (m && m.t) pins.push([x, z, m.t]); })); }
    let best = null, bd = 1e9; for (const p of pins){ if (!re.test(p[2])) continue; const d = Math.hypot(p[0] - px, p[1] - pz); if (d < bd){ bd = d; best = p; } }
    return best;
  }
  function daily(px, pz){
    if (g(() => XCh1End.first(), false)) return null;
    const L = g(() => XLoop.today(), []), q = L.find(x => !x.paid && x.n < x.need); if (!q) return null;
    const sub = join(`今日目标 ${L.filter(x => x.paid).length}/${L.length}`, q.need > 1 ? `${q.n}/${q.need}` : '');
    if (q.deliv){
      const pk = q.id === 'hot' ? PICKUPS.find(p => q.text.indexOf(p.name) >= 0) : null, p = goPick(px, pz, {pk, sub:join(sub, pk ? '报酬翻倍' : '')});
      return p && Object.assign(p, {k:'daily'});
    }
    const D = DAILY[q.id]; if (!D) return {k:'daily', text:q.text, sub};
    const a = D[1] && pinAt(D[1], px, pz);
    return {k:'daily', text:D[0], sub:join(sub, D[2]), x:a ? a[0] : null, z:a ? a[1] : null};
  }
  /* ---------- ⑥ one thing to save up for: the same one until it is bought ---------- */
  let want = null;
  function saving(px, pz){
    const c = g(() => XLoop.compute(), null); if (!c) return null;
    const L = g(() => XLoop.ladder(), []);
    if (!want || (want.rm && !L.some(x => x.key === want.key))) want = null;   /* bought */
    if (!want || !want.rm){ const it = L.find(x => x.key === c.key); want = it ? {key:it.key, rm:it.rm, name:it.name, act:it.act} : {key:c.key, text:c.text, act:c.act}; }
    if (!want.rm){
      const m = /^再赚 (.+?) → (.+)$/.exec(want.text), p = m && goPick(px, pz, {sub:`还差 ${m[1]}`});
      return p ? Object.assign(p, {k:'save', text:`送外卖攒钱，买${m[2]}`, act:c.act}) : {k:'save', text:c.text.replace(/^买得起了：/, ''), sub:c.ready ? '钱够了，点这里去买' : c.sub || '', act:c.act, x:c.act && c.act.x, z:c.act && c.act.z};
    }
    const left = want.rm - Math.max(0, +money || 0);
    if (left <= 0) return {k:'save', text:`钱够了，去买${want.name}`, sub:'点这里打开', act:want.act, x:want.act.x, z:want.act.z};
    const p = goPick(px, pz, {sub:`还差 RM ${Math.ceil(left).toLocaleString()}`});
    return p && Object.assign(p, {k:'save', text:`送外卖攒钱，买${want.name}`, act:null});
  }

  function choose(px, pz){
    if (g(() => XSocial._S.ride, null)) return null;   /* in somebody else's car: its own strip says whose (js/96-social.js) */
    return doing(px, pz) || wanted() || chosen(px, pz) || slow(px, pz);
  }
  /* ④–⑦ look things up in the save and on the map: four times a second is plenty */
  let slowT = 0, slowV = null;
  function slow(px, pz){
    const now = performance.now(); if (now < slowT && slowV) return slowV;
    slowT = now + 250;
    return slowV = story(px, pz) || daily(px, pz) || g(() => saving(px, pz), null) || goPick(px, pz);
  }

  /* ---------- draw it ---------- */
  const fw = new THREE.Vector3(); let cur = null, was = '';
  updateCompass = (px, pz) => {
    cur = choose(px, pz); missionEl.wipe();
    const none = !cur || !cur.text; compass.classList.toggle('g-none', none); compassTgt = null;
    if (none){ was = ''; return; }
    let dist = '';
    const to = cur.x != null && isFinite(cur.x);
    compass.classList.toggle('g-noarrow', !to); compass.classList.toggle('g-hot', !!cur.hot);
    if (to){
      compassTgt = {x:cur.x, z:cur.z, label:cur.text};
      camera.getWorldDirection(fw);
      const way = window.XRoadArrow ? XRoadArrow.next(px, pz, cur.x, cur.z) : null;   /* chapter 1, in the car: along the road (js/ui-road-arrow.js) */
      const vx = (way ? way.x : cur.x) - px, vz = (way ? way.z : cur.z) - pz, m = Math.round(way ? way.left : Math.hypot(vx, vz));
      compassSvg.style.transform = `rotate(${Math.atan2(fw.x, fw.z) - Math.atan2(vx, vz)}rad)`;
      dist = m >= 1000 ? (m / 1000).toFixed(1) + ' 公里' : m + ' 米';
    }
    const line = ZH ? cur.text.replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, '$1 $2').replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, '$1 $2') : cur.text;
    if (cdist.textContent !== line) cdist.textContent = line;
    const s = join(cur.sub, dist); if (subEl.textContent !== s) subEl.textContent = s;
    /* a new goal: one short flash, so the change is noticed */
    const key = cur.k + cur.text; if (key !== was){ if (was && !REDUCED){ compass.classList.remove('g-new'); void compass.offsetWidth; compass.classList.add('g-new'); } was = key; }
  };

  window.XGoal = {get cur(){ return cur; }, sides:openSides, refresh(){ slowT = 0; }};
})();
