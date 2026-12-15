/* ============================================================
   AeroDrop 文档 · 交互脚本
   1) 内联 SVG 图标精灵（Lucide 风格线性图标，替代 Emoji）
   2) 目录高亮 / 阅读进度 / 代码复制
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 1. 图标精灵 ---------- */
  var ICONS = {
    'drone': '<circle cx="5" cy="5" r="2.3"/><circle cx="19" cy="5" r="2.3"/><circle cx="5" cy="19" r="2.3"/><circle cx="19" cy="19" r="2.3"/><path d="M6.7 6.7 10.3 10.3M17.3 6.7 13.7 10.3M6.7 17.3 10.3 13.7M17.3 17.3 13.7 13.7"/><rect x="9.7" y="9.7" width="4.6" height="4.6" rx="1.3"/>',
    'sailboat': '<path d="M22 18H2a4 4 0 0 0 4 4h12a4 4 0 0 0 4-4Z"/><path d="M21 14 10 2 3 14h18Z"/><path d="M10 2v16"/>',
    'ship': '<path d="M3 17h18l-2.2 4.2a1 1 0 0 1-.9.6H6.1a1 1 0 0 1-.9-.6Z"/><path d="M6 17V9.5A1.5 1.5 0 0 1 7.5 8h9A1.5 1.5 0 0 1 18 9.5V17"/><path d="M12 8V4.5"/><path d="M9 4.5h6"/>',
    'ruler': '<path d="m4 15.5 11.5-11.5 4 4L8 19.5Z"/><path d="m8 11.5 2 2M11 8.5l2 2M14 5.5l2 2"/>',
    'anchor': '<circle cx="12" cy="5" r="3"/><path d="M12 22V8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/>',
    'map-pin': '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    'navigation': '<path d="M3 11l19-9-9 19-2-8-8-2z"/>',
    'compass': '<circle cx="12" cy="12" r="9"/><path d="m16.24 7.76-1.8 5.41a2 2 0 0 1-1.27 1.27L7.76 16.24l1.8-5.41a2 2 0 0 1 1.27-1.27z"/>',
    'crosshair': '<circle cx="12" cy="12" r="10"/><path d="M22 12h-4M6 12H2M12 6V2M12 22v-4"/>',
    'route': '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    'radar': '<path d="M19.07 4.93A10 10 0 0 0 6.99 3.34"/><path d="M2.29 9.62A10 10 0 1 0 21.31 8.35"/><path d="M16.24 7.76A6 6 0 1 0 8.23 16.67"/><path d="M12 18h.01"/><path d="m17 17 4 4"/>',
    'waves': '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5s2.5 2 5 2 2.5-2 5-2c1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1C7 13 7 11 9.5 11s2.5 2 5 2 2.5-2 5-2c1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1C7 19 7 17 9.5 17s2.5 2 5 2 2.5-2 5-2c1.3 0 1.9.5 2.5 1"/>',
    'wind': '<path d="M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/>',
    'cloud-rain': '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M16 14v6M8 14v6M12 16v6"/>',
    'cloud': '<path d="M17.5 19a4.5 4.5 0 0 0 0-9h-1.3A7 7 0 1 0 6 19Z"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    'moon': '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    'package': '<path d="m7.5 4.3 9 5.1"/><path d="M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    'clock': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    'credit-card': '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/><path d="M6 15h4"/>',
    'receipt': '<path d="M5 3h14v18l-2.3-1.6-2.4 1.6-2.3-1.6L9.7 21l-2.4-1.6L5 21Z"/><path d="M9 8h6M9 12h6"/>',
    'list': '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'x': '<path d="M18 6 6 18M6 6l12 12"/>',
    'plus': '<path d="M5 12h14M12 5v14"/>',
    'minus': '<path d="M5 12h14"/>',
    'search': '<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.3-4.3"/>',
    'bell': '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/>',
    'user': '<path d="M19 21v-1.5a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4V21"/><circle cx="12" cy="7.5" r="3.8"/>',
    'home': '<path d="m3 9.5 9-7 9 7V20a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20Z"/><path d="M9.5 21.5V13h5v8.5"/>',
    'settings': '<circle cx="12" cy="12" r="3"/><path d="M19.9 15.2a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9 2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2 2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9 2 2 0 1 1 0 4 1.7 1.7 0 0 0-1.2 2.9Z"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    'arrow-up-right': '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
    'star': '<path d="M11.5 2.9a.6.6 0 0 1 1 0l2.4 4.9 5.4.8a.6.6 0 0 1 .3 1l-3.9 3.8.9 5.4a.6.6 0 0 1-.9.6L12 16.9l-4.8 2.5a.6.6 0 0 1-.9-.6l.9-5.4-3.9-3.8a.6.6 0 0 1 .3-1l5.4-.8Z"/>',
    'message-circle': '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    'phone': '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
    'headphones': '<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M3 14h2.5a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H4.5A1.5 1.5 0 0 1 3 19.5Z"/><path d="M21 14h-2.5a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a1.5 1.5 0 0 0 1.5-1.5Z"/>',
    'camera': '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3.2"/>',
    'shield': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    'zap': '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    'life-buoy': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3.6"/><path d="m4.9 4.9 4.3 4.3M14.8 14.8l4.3 4.3M19.1 4.9l-4.3 4.3M9.2 14.8l-4.3 4.3"/>',
    'battery': '<rect x="2" y="7" width="16" height="10" rx="2.5"/><path d="M22 11v2"/><path d="M6 11v2M10 11v2"/>',
    'signal': '<path d="M2 20h.01M7 20v-4M12 20v-8M17 20V8M22 4v16"/>',
    'wifi': '<path d="M2 8.8a15 15 0 0 1 20 0"/><path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><path d="M12 20h.01"/>',
    'wifi-off': '<path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 3.5-2.1"/><path d="M15.5 10.8a10 10 0 0 1 3.5 2.1"/><path d="M2 8.8a15 15 0 0 1 4.2-2.6"/><path d="M17.8 6.2A15 15 0 0 1 22 8.8"/>',
    'refresh': '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    'alert': '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-5"/><path d="M12 8h.01"/>',
    'eye': '<path d="M2.1 12.3a1 1 0 0 1 0-.7C3.7 7.5 7.6 4.5 12 4.5s8.3 3 9.9 7.1a1 1 0 0 1 0 .7c-1.6 4.1-5.5 7.1-9.9 7.1s-8.3-3-9.9-7.1"/><circle cx="12" cy="12" r="3"/>',
    'lock': '<rect x="3.5" y="10.5" width="17" height="11" rx="2.5"/><path d="M7.5 10.5V7a4.5 4.5 0 0 1 9 0v3.5"/>',
    'layers': '<path d="m12.8 2.2a2 2 0 0 0-1.6 0L2.6 6.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0l8.6-3.9a1 1 0 0 0 0-1.8Z"/><path d="m6.1 9.5-3.5 1.6a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0l8.6-3.9a1 1 0 0 0 0-1.8l-3.5-1.6"/><path d="m6.1 14.5-3.5 1.6a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0l8.6-3.9a1 1 0 0 0 0-1.8l-3.5-1.6"/>',
    'gauge': '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    'globe': '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
    'server': '<rect x="2" y="2.5" width="20" height="7.5" rx="2"/><rect x="2" y="14" width="20" height="7.5" rx="2"/><path d="M6 6.2h.01M6 17.8h.01"/>',
    'database': '<ellipse cx="12" cy="5.5" rx="9" ry="3.2"/><path d="M3 5.5v13a9 3.2 0 0 0 18 0v-13"/><path d="M3 12a9 3.2 0 0 0 18 0"/>',
    'code': '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    'palette': '<path d="M12 22a10 10 0 1 1 0-20c5.2 0 9 3.6 9 8 0 2.5-2 4.2-4.3 4.2h-1.4a2 2 0 0 0-1.6 3.2l.2.3A1.6 1.6 0 0 1 12.7 22Z"/><circle cx="8" cy="9" r="1.1"/><circle cx="12" cy="6.5" r="1.1"/><circle cx="16" cy="9.5" r="1.1"/>',
    'type': '<path d="M4 7V4.5h16V7"/><path d="M9.5 20h6"/><path d="M12 4.5v15.5"/>',
    'grid': '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
    'smartphone': '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18.5h2"/>',
    'tablet': '<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M11 18.5h2"/>',
    'monitor': '<rect x="2" y="3.5" width="20" height="13.5" rx="2.5"/><path d="M8 21h8M12 17v4"/>',
    'accessibility': '<circle cx="12" cy="4.4" r="2"/><path d="M4.5 8.5h15"/><path d="M12 8.5V14"/><path d="m8.5 21.5 3.5-7.5 3.5 7.5"/>',
    'more': '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    'send': '<path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4Z"/>',
    'file-text': '<path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7Z"/><path d="M14 2v5h5"/><path d="M9 13h6M9 17h4"/>',
    'book': '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>'
  };

  var sp = ['<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">'];
  for (var k in ICONS) {
    if (!Object.prototype.hasOwnProperty.call(ICONS, k)) continue;
    sp.push('<symbol id="i-' + k + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + ICONS[k] + '</symbol>');
  }
  sp.push('</svg>');
  var holder = document.createElement('div');
  holder.innerHTML = sp.join('');
  document.body.insertBefore(holder.firstChild, document.body.firstChild);

  /* ---------- 2. 阅读进度条 ---------- */
  var bar = document.createElement('div');
  bar.className = 'progress';
  document.body.appendChild(bar);

  function onScroll() {
    var h = document.documentElement;
    var max = h.scrollHeight - h.clientHeight;
    bar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + '%';
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- 3. 目录高亮 ---------- */
  var links = Array.prototype.slice.call(document.querySelectorAll('.side nav a[href^="#"]'));
  if (links.length) {
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var targets = Object.keys(map)
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);

    var setActive = function (id) {
      links.forEach(function (a) { a.classList.remove('active'); });
      if (map[id]) map[id].classList.add('active');
    };

    targets.sort(function (a, b) {
      var pos = a.compareDocumentPosition(b);
      if (pos & 4) return -1;   /* b 在 a 之后 */
      if (pos & 2) return 1;
      return 0;
    });

    var currentId = function () {
      var probe = window.scrollY + 140;
      var best = targets.length ? targets[0].id : null;
      for (var i = 0; i < targets.length; i++) {
        var t = targets[i];
        var top = t.getBoundingClientRect().top + window.scrollY;
        if (top <= probe) best = t.id;
      }
      return best;
    };

    var raf = false;
    var update = function () {
      raf = false;
      setActive(currentId());
    };
    var schedule = function () {
      if (raf) return;
      raf = true;
      if (window.requestAnimationFrame) requestAnimationFrame(update);
      else update();
    };

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('load', update);
    update();
  }

  /* ---------- 3b. 调度台屏幕条高亮 ---------- */
  var scrLinks = Array.prototype.slice.call(document.querySelectorAll('.scr-nav a[href^="#"]'));
  if (scrLinks.length) {
    var scrMap = {};
    scrLinks.forEach(function (a) { scrMap[a.getAttribute('href').slice(1)] = a; });
    var scrTargets = Object.keys(scrMap)
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);

    var scrUpdate = function () {
      var probe = window.scrollY + 150;
      var best = scrTargets.length ? scrTargets[0].id : null;
      for (var i = 0; i < scrTargets.length; i++) {
        var top = scrTargets[i].getBoundingClientRect().top + window.scrollY;
        if (top <= probe) best = scrTargets[i].id;
      }
      /* 滚到底部时高亮最后一屏 */
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        best = scrTargets[scrTargets.length - 1].id;
      }
      scrLinks.forEach(function (a) { a.classList.remove('on'); });
      if (scrMap[best]) scrMap[best].classList.add('on');
    };

    var scrRaf = false;
    var scrSchedule = function () {
      if (scrRaf) return;
      scrRaf = true;
      if (window.requestAnimationFrame) {
        requestAnimationFrame(function () { scrRaf = false; scrUpdate(); });
      } else { scrRaf = false; scrUpdate(); }
    };

    window.addEventListener('scroll', scrSchedule, { passive: true });
    window.addEventListener('resize', scrSchedule);
    window.addEventListener('load', scrUpdate);
    scrUpdate();
  }

  /* ---------- 4. 代码复制 ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('.code-wrap'), function (wrap) {
    var btn = document.createElement('button');
    btn.className = 'copy-btn';
    btn.type = 'button';
    btn.textContent = '复制';
    btn.addEventListener('click', function () {
      var pre = wrap.querySelector('pre');
      if (!pre) return;
      var txt = pre.innerText;
      var done = function () {
        btn.textContent = '已复制';
        setTimeout(function () { btn.textContent = '复制'; }, 1400);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done, done);
      } else {
        done();
      }
    });
    wrap.appendChild(btn);
  });
})();
