/* XMUM 校园漫游 · 手机上的数值用到才出现
 *
 * 以前手机一进游戏，钱包、车速、保安警戒、车况、水枪全摆在右上角，新人第一眼就是一堆还没用上的数字（2026-12-23 调研）。
 * 现在手机上只常驻「钱」和「车速」，其余的有事才出来，没事自己收起：
 *   st-star  有保安在追（通缉星 > 0）       st-hurt  车撞坏了一点（车况 < 100%）       st-wet  水枪用过、还没装满，或者在室内潜入
 * 第 1 章（新玩家）另外把「水枪」按钮收起来（ch1-new），学会开车送单以后再出现。
 * 样式在 css/style.css 的「手机上的数值用到才出现」。电脑上地方够，不受影响。 */
'use strict';
(() => {
  if (typeof TOUCH === 'undefined' || !TOUCH) return;
  const g = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch(e){ return d; } };
  const cl = document.body.classList; cl.add('calm-hud');
  const HOLD = 4000, last = {};   /* stays a few seconds after it stops mattering, so it doesn't blink */
  const put = (name, on) => { const t = performance.now(); if (on) last[name] = t; cl.toggle(name, on || (last[name] != null && t - last[name] < HOLD)); };
  setInterval(() => {
    if (g(() => mode, '') !== 'naiwa') return;
    const car = g(() => driving, null);
    put('st-star', g(() => heat > 0, false));
    put('st-hurt', !!car && g(() => car.hp < 99.5, false));
    put('st-wet', !car && (g(() => WG.ammo < WG.max, false) || g(() => indoorNow(), false)));
    cl.toggle('ch1-new', g(() => XCh1End.first(), false));
  }, 250);
})();
