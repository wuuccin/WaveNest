/* ============================================================
   AeroDrop 调度台 · 交互逻辑（纯前端演示，无后端）
   ============================================================ */
(function () {
  'use strict';

  var DB = window.DB;
  var LS = 'aerodrop-demo-v6';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function ic(n, c) { return '<svg class="ic' + (c ? ' ' + c : '') + '"><use href="#i-' + n + '"/></svg>'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function p2(n) { return n < 10 ? '0' + n : '' + n; }
  function hhmmss() { var d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
  function hhmm() { var d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }

  function dl(name, text, mime) {
    var blob = new Blob(['\ufeff' + text], { type: mime || 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  function csv(rows) {
    return rows.map(function (r) {
      return r.map(function (c) {
        c = String(c == null ? '' : c);
        return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
      }).join(',');
    }).join('\r\n');
  }
  function toneOf(status) {
    if (/已签收|已放行|通过|成功|可用/.test(status)) return 'g';
    if (/异常|L3|故障|失败|驳回|取消|拒单|不予/.test(status)) return 'r';
    if (/待|悬停|等待|限飞|跳过|草稿/.test(status)) return 'a';
    if (/改派|放行|巡航|会合|任务|派单/.test(status)) return 'b';
    return 'd';
  }

  /* ---------- 状态 ---------- */
  var state = {
    view: 'overview',
    orders: DB.orders.map(function (o) { return Object.assign({}, o); }),
    alerts: DB.alerts.map(function (a) { return Object.assign({}, a); }),
    flows: DB.flows.map(function (f) { return Object.assign({}, f); }),
    audit: DB.audit.map(function (a) { return Object.assign({}, a); }),
    selDrone: 'D-07',
    selOrder: 'AD-24118',
    selAcceptance: 'AD-24140',
    selAlert: 'AL-8821',
    me: { name: '陈', role: '调度员', shift: '夜班 22:00–06:00', area: '03 · 内港锚地', phone: '138 0013 2201' },
    alertDraft: { conclusion: '', note: '' },
    alertFilter: '全部',
    ord: { q: '', status: '全部', method: 'all', exc: false, page: 1, per: 10 },
    flowQ: '', flowRes: '全部',
    auditQ: '',
    logPaused: false,
    mapMode: 'fleet'
  };
  var timers = [];
  function clearTimers() { timers.forEach(function (t) { clearInterval(t); }); timers = []; }

  /* ---------- 持久化 ---------- */
  function persist() {
    try {
      localStorage.setItem(LS, JSON.stringify({
        v: 6,
        me: state.me,
        orders: state.orders.map(function (o) {
          return { id: o.id, status: o.status, drone: o.drone, records: o.records, notes: o.notes,
            acceptance: o.acceptance, timeline: o.timeline };
        }),
        alerts: state.alerts.map(function (a) { return { id: a.id, closed: a.closed, claim: a.claim, records: a.records }; }),
        flows: state.flows.map(function (f) { return { t: f.t, result: f.result }; }),
        audit: state.audit.slice(0, 40)
      }));
    } catch (e) { /* 忽略存储异常 */ }
  }
  function restore() {
    var raw;
    try { raw = localStorage.getItem(LS); } catch (e) { return; }
    if (!raw) return;
    var d;
    try { d = JSON.parse(raw); } catch (e) { return; }
    if (!d || d.v !== 6) return;
    if (d.me) state.me = d.me;
    (d.orders || []).forEach(function (x) {
      var o = state.orders.filter(function (y) { return y.id === x.id; })[0];
      if (o) {
        o.status = x.status; o.drone = x.drone; o.records = x.records; o.notes = x.notes || o.notes;
        o.acceptance = x.acceptance || o.acceptance; o.timeline = x.timeline || o.timeline;
      }
    });
    (d.alerts || []).forEach(function (x) {
      var a = state.alerts.filter(function (y) { return y.id === x.id; })[0];
      if (a) { a.closed = x.closed; a.claim = x.claim; a.records = x.records || a.records; }
    });
    (d.flows || []).forEach(function (x) {
      var f = state.flows.filter(function (y) { return y.t === x.t; })[0];
      if (f) f.result = x.result;
    });
    if (d.audit && d.audit.length) state.audit = d.audit.concat(state.audit);
  }

  /* ---------- Toast ---------- */
  var TOAST_ICON = { ok: 'check', err: 'alert', pend: 'info' };
  function toast(type, title, msg, ms) {
    var box = $('#toasts');
    var el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = ic(TOAST_ICON[type] || 'info') +
      '<div><div class="tt">' + esc(title) + '</div>' +
      (msg ? '<div class="tm">' + esc(msg) + '</div>' : '') + '</div>';
    box.appendChild(el);
    var kill = function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 220);
    };
    el.addEventListener('click', kill);
    setTimeout(kill, ms || 3400);
  }
  function ok(t, m) { toast('ok', t, m); }
  function err(t, m) { toast('err', t, m); }
  function pend(t, m) { toast('pend', t || '该功能待接入后端', m || '演示环境仅前端：接口未连接，交互与状态已就绪。'); }

  /* ---------- 弹窗 ---------- */
  function openModal(opt) {
    var root = $('#modalRoot');
    var mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML =
      '<div class="modal' + (opt.tone === 'r' ? ' tone-r' : '') + '" style="width:min(' + (opt.width || 560) + 'px,100%)">' +
        '<div class="modal-h">' + ic(opt.icon || 'info') + '<span>' + esc(opt.title) + '</span>' +
          '<button class="icon-btn x" data-act="closeModal" aria-label="关闭">' + ic('x') + '</button>' +
        '</div>' +
        '<div class="modal-b">' + (opt.body || '') + '</div>' +
        (opt.footer ? '<div class="modal-f">' + opt.footer + '</div>' : '') +
      '</div>';
    root.appendChild(mask);
    mask.addEventListener('click', function (e) { if (e.target === mask) closeModal(); });
    setTimeout(function () {
      var f = mask.querySelector('input,select,textarea');
      if (f) f.focus();
    }, 40);
    return mask;
  }
  function closeModal() { var r = $('#modalRoot'); if (r) r.innerHTML = ''; }

  /* ---------- 导航 ---------- */
  var NAV = [
    { id: 'overview', icon: 'gauge', label: '运行总览' },
    { id: 'acceptance', icon: 'clock', label: '受理队列' },
    { id: 'alerts', icon: 'alert', label: '警告处理' },
    { id: 'orders', icon: 'receipt', label: '历史订单' },
    { id: 'records', icon: 'file-text', label: '处理记录' }
  ];
  function openAlerts() { return state.alerts.filter(function (a) { return !a.closed; }).length; }
  function pendingHuman() { return state.alerts.filter(function (a) { return !a.closed && !a.auto; }).length; }
  function pendingHumanList() { return state.alerts.filter(function (a) { return !a.closed && !a.auto; }); }
  function autoRunning() { return state.alerts.filter(function (a) { return !a.closed && a.auto; }).length; }
  function autoClosed() { return state.alerts.filter(function (a) { return a.closed && a.auto; }).length; }
  function pendingL3() { return state.alerts.filter(function (a) { return !a.closed && !a.auto && a.level === 'L3'; }); }

  function pendingAcceptance() {
    return state.orders.filter(function (o) {
      return o.acceptance && !o.acceptance.resolved && o.status === '等待受理';
    });
  }
  function curAcceptance() {
    var list = pendingAcceptance();
    return list.filter(function (o) { return o.id === state.selAcceptance; })[0] || list[0] || null;
  }
  function getAcceptance(id) {
    return state.orders.filter(function (o) { return o.id === id && o.acceptance; })[0] || null;
  }

  function inflightDrones() { return DB.drones.filter(function (d) { return /任务中|悬停|返航/.test(d.state); }); }
  function availableDrones() { return DB.drones.filter(function (d) { return d.state === '可用'; }); }
  function groundedDrones() { return DB.drones.filter(function (d) { return d.state === '限飞'; }); }
  function doneOrders() { return state.orders.filter(function (o) { return /已签收|已完成/.test(o.status); }); }
  function exceptionOrders() { return state.orders.filter(function (o) { return o.exception; }); }

  function renderRail() {
    var h = '<div class="rail-brand"><span class="mark">' + ic('drone') + '</span>' +
      '<span>AeroDrop<small>调度台 · 演示</small></span></div>' +
      '<div class="rail-sec">工作台</div>';
    NAV.forEach(function (n) {
      var b = '';
      if (n.id === 'alerts') { var c = openAlerts(); b = c ? '<span class="b">' + c + '</span>' : ''; }
      if (n.id === 'acceptance') { var ac = pendingAcceptance().length; b = ac ? '<span class="b">' + ac + '</span>' : ''; }
      h += '<div class="nav-item' + (state.view === n.id ? ' on' : '') + '" data-act="go" data-view="' + n.id + '">' +
        ic(n.icon) + '<span class="lb">' + n.label + '</span>' + b + '</div>';
    });
    h += '<div class="rail-status">' +
      (openAlerts()
        ? '<span class="chip hot" data-act="go" data-view="alerts" style="cursor:pointer">' + ic('alert') + ' 未闭环 <b>' + openAlerts() + '</b></span>'
        : '<span class="chip ok">' + ic('check') + ' 无未闭环告警</span>') +
      '<span class="chip warm">' + ic('bell') + ' 待人工 <b>' + pendingHuman() + '</b></span>' +
      '<span class="chip">' + ic('wind') + ' 阵风 9.4 m/s · B-48 告警 8.0 / B-46 熔断 14.0</span>' +
    '</div>' +
    '<div class="rail-foot">' +
      '<button class="rail-search" data-act="openCmd">' + ic('search') + '<span>搜单号 / 船舶</span><kbd>⌘K</kbd></button>' +
      '<div class="rail-row"><span class="clock" id="clock">' + hhmmss() + '</span><span class="sp"></span><button class="icon-btn" data-act="help" aria-label="帮助">' + ic('info') + '</button></div>' +
      '<div class="rail-user" data-act="userMenu">' +
        '<div class="avatar">' + esc(state.me.name) + '</div><div><div class="nm">' + esc(state.me.name) + ' · ' + esc(state.me.role) + '</div><div class="rl">' + esc(state.me.shift.split(' ')[0]) + ' · 海域 03</div></div>' +
        ic('chevron-right') +
      '</div>' +
    '</div>';
    $('#rail').innerHTML = h;
  }

  /* ============================================================
     01 态势总览
     ============================================================ */
  function viewOverview() {
    var hot = ['AD-24118', 'AD-24121', 'AD-24124', 'AD-24109', 'AD-24127', 'AD-24133'];
    var queueAll = state.orders.filter(function (o) {
      return /会合中|异常|待放行|等待接收|待派|巡航中/.test(o.status);
    });
    queueAll.sort(function (a, b) {
      var hi = hot.indexOf(a.id), hj = hot.indexOf(b.id);
      if (hi >= 0 && hj >= 0) return hi - hj;
      if (hi >= 0) return -1;
      if (hj >= 0) return 1;
      return 0;
    });
    var queue = queueAll.slice(0, 6);

    var l3 = pendingL3();
    var h = '<div class="vhead"><div><h1>运行总览</h1><p>待人工处置 ' + pendingHuman() + ' 件' +
      (l3.length ? ' · 其中 L3 ' + l3.length + ' 件：' + esc(l3[0].id) + ' · ' + esc(l3[0].drone) + ' ' + esc(l3[0].title) : '') + '</p></div>' +
      '<div class="vacts">' +
        '<button class="btn sm" data-act="openMap" data-mode="fleet">' + ic('map-pin') + ' 全局态势</button>' +
        '<button class="btn sm" data-act="refresh">' + ic('refresh') + ' 刷新</button>' +
      '</div></div>';

    h += '<div class="kpis">' +
      kpi('gauge', '在飞机体', String(inflightDrones().length), '架',
        '全机队 ' + DB.drones.length + ' · 可用 ' + availableDrones().length + ' · 限飞 ' + groundedDrones().length, 'kpiDrone') +
      kpi('alert', '待人工处置', String(pendingHuman()), '件',
        '其中 L3 ' + l3.length + ' 件 · 自动处理中 ' + autoRunning(), 'kpiAlert') +
      kpi('receipt', '今日订单', String(state.orders.length), '单',
        '已完成 ' + doneOrders().length + ' · 异常 ' + exceptionOrders().length, 'kpiOrder') +
    '</div>';

    /* 订单详情预计算（无论是否聚焦都需要 selO） */
    var selO = state.orders.filter(function (o) { return o.id === state.selOrder; })[0] || state.orders[0];
    var d = DB.drones.filter(function (x) { return x.id === selO.drone; })[0] || DB.drones[0];
    var hRight = '';
    var inFlight = /会合中|巡航中|等待接收|异常/.test(selO.status);
    var done = /已签收|已完成/.test(selO.status);
    var blocked = /挂起|取消|驳回|失败/.test(selO.status);
    var pendingRelease = /待放行/.test(selO.status);

    if (inFlight) {
      hRight =
        '<div class="row" style="margin-bottom:4px"><span class="led" style="background:' + (d.tone === 'r' ? '#C4122F' : d.tone === 'a' ? '#E08A00' : '#1D8A3D') + '"></span>' +
          '<div style="font-size:13px;font-weight:700">' + esc(d.id) + ' · ' + esc(d.state) + '</div>' +
          '<span class="mono sp" style="font-size:13px;color:#A35A00">ETA ' + esc(selO.eta) + '</span></div>' +
        '<div class="tele" style="grid-template-columns:repeat(3,1fr)">' +
          tv(d.soc + '%', 'SOC') + tv('8.2 m', '相对高度') + tv('11.4 m', '水平距离') +
          tv('6.2°', '横摇') + tv('218 ms', '链路 RTT') + tv('6.4 m/s', '风速') +
        '</div>' +
        '<div><div class="kv"><span class="k">链路质量</span><span class="v">82%</span></div><div class="bar" style="margin-top:3px"><i class="g" style="width:82%"></i></div></div>' +
        '<div class="sep" style="margin-top:auto"></div>' +
        '<div class="lbl">' + ic('shield') + '建议动作</div>' +
        '<div class="row" style="gap:8px">' +
          '<button class="btn pri" data-act="actGo">' + ic('arrow-right') + '继续下放</button>' +
          '<button class="btn" data-act="actHover">' + ic('clock') + '悬停等待 90 s</button>' +
          '<button class="btn dgr" data-act="actAbort">' + ic('shield') + '中止接近 · 需双签</button>' +
        '</div>';
    } else if (pendingRelease) {
      hRight =
        '<div class="kv"><span class="k">放行状态</span><span class="v"><span class="tag a">待放行</span> 引擎自动校验中</span></div>' +
        '<div class="kv"><span class="k">已完成</span><span class="v mono">14 / 15 项</span></div>' +
        '<div style="height:6px;background:var(--bg-3);border-radius:3px;overflow:hidden;margin-top:4px"><i class="a" style="display:block;height:100%;width:93%;background:#A35A00;border-radius:3px"></i></div>' +
        '<div class="sep"></div>' +
        '<div class="lbl">' + ic('check') + '自动校验项</div>' +
        '<div class="row" style="gap:6px"><span class="tag g">机体状态 ✓</span><span class="tag g">空域与气象 ✓</span><span class="tag a">起飞时刻回填中</span></div>' +
        '<div class="tiny" style="margin-top:4px;color:var(--faint)">调度引擎按航线确认与起飞时刻自动完成，无需人工放行</div>' +
        '<div class="sep" style="margin-top:auto"></div>' +
        '<button class="btn full" data-act="go" data-view="orders">' + ic('receipt') + ' 查看历史订单</button>';
    } else if (done) {
      var lastNode = selO.timeline[selO.timeline.length - 1];
      hRight =
        '<div class="kv"><span class="k">状态</span><span class="v"><span class="tag g">' + esc(selO.status) + '</span></span></div>' +
        '<div class="kv"><span class="k">完成节点</span><span class="v">' + esc(lastNode ? lastNode.title : '—') + '</span></div>' +
        '<div class="kv"><span class="k">处理方式</span><span class="v">' + esc(selO.handlers) + '</span></div>' +
        '<div class="kv"><span class="k">记录数</span><span class="v mono">' + selO.records + ' 条</span></div>' +
        '<div class="sep" style="margin-top:auto"></div>' +
        '<div class="lbl">' + ic('route') + '最近处置</div>' +
        (selO.notes.length ? selO.notes.slice(-2).map(function (n) {
          return '<div class="row tiny"><span class="mono">' + esc(n.t) + '</span><b>' + esc(n.who) + '</b> ' + esc(n.act) + '</div>';
        }).join('') : '<div class="tiny" style="color:var(--faint)">无处置记录</div>') +
        '<div class="sep"></div>' +
        '<button class="btn full" data-act="go" data-view="orders">' + ic('receipt') + ' 查看历史订单</button>';
    } else if (blocked) {
      hRight =
        '<div class="kv"><span class="k">状态</span><span class="v"><span class="tag r">' + esc(selO.status) + '</span></span></div>' +
        '<div class="kv"><span class="k">挂起原因</span><span class="v">' + (selO.exception ? '触发异常处置' : '用户改约') + '</span></div>' +
        '<div class="kv"><span class="k">关联告警</span><span class="v mono">AL-8821</span></div>' +
        '<div class="sep" style="margin-top:auto"></div>' +
        '<div class="lbl">' + ic('alert') + '后续建议</div>' +
        '<div class="row tiny" style="gap:4px 10px">' +
          '<span>① 联系用户确认改约时间</span>' +
          '<span>② 评估机体 D-03 返航状态</span>' +
          '<span>③ 写入异常报告（24h 内）</span>' +
        '</div>' +
        '<div class="sep"></div>' +
        '<button class="btn full" data-act="go" data-view="alerts">' + ic('alert') + ' 去处理警告</button>';
    } else {
      hRight =
        '<div class="kv"><span class="k">订单</span><span class="v mono">' + esc(selO.id) + '</span></div>' +
        '<div class="kv"><span class="k">状态</span><span class="v"><span class="tag ' + toneOf(selO.status) + '">' + esc(selO.status) + '</span></span></div>' +
        '<div class="kv"><span class="k">客户</span><span class="v">' + esc(selO.customer) + '</span></div>' +
        '<div class="kv"><span class="k">船舶</span><span class="v">' + esc(selO.ship) + '</span></div>' +
        '<div class="kv"><span class="k">机体</span><span class="v mono">' + esc(selO.drone) + '</span></div>' +
        '<div class="kv"><span class="k">处理方式</span><span class="v">' + esc(selO.handlers) + '</span></div>' +
        '<div class="sep" style="margin-top:auto"></div>' +
        '<button class="btn full" data-act="go" data-view="orders">' + ic('receipt') + ' 查看历史订单</button>';
    }

    h += '<div class="vbody"><div class="two" style="grid-template-columns:340px minmax(0,1fr)">';

    /* 左：队列 */
    h += '<div class="panel"><div class="panel-h">' + ic('list') + '待处理队列 <span class="n">' +
      queue.length + (queueAll.length > queue.length ? ' / ' + queueAll.length : '') + '</span></div>' +
      '<div class="panel-b"><div class="list">';
    queue.forEach(function (o) {
      h += '<div class="li ' + toneOf(o.status) + (o.id === state.selOrder ? ' sel' : '') + '" data-act="openOrder" data-id="' + o.id + '">' +
        '<div class="li-t">' + ic(o.exception ? 'alert' : 'ship') + esc(o.id) + ' · ' + esc(o.ship) +
          '<span class="cd" style="color:' + (o.slaMin <= 12 ? '#C4122F' : '#A35A00') + '">' + esc(o.sla.replace('余 ', '').replace('次日 · ', '')) + '</span></div>' +
        '<div class="li-m">' + esc(o.status) + '<span class="dot"></span>' + esc(o.drone) + '<span class="dot"></span>' + esc(o.weight) + '</div></div>';
    });
    h += '</div></div></div>';

    /* 右：详情 */
    h += '<div class="panel"><div class="panel-h">' + ic('crosshair') + '当前任务 <b>' + esc(selO.id) + '</b>' +
      '<span class="n">' + esc(selO.status) + '</span>' +
      '<button class="btn sm ghost" style="margin-left:auto" data-act="openMap" data-mode="focus">' + ic('crosshair') + ' 任务地图</button>' +
    '</div><div class="panel-b">' + hRight + '</div></div>';

    h += '</div>'; /* two */

    /* 底部：时间轴 + 日志 合一 */
    h += '<div class="panel bot">' +
      '<div class="panel-h">' + ic('route') + '任务时间轴 · <b>' + esc(state.selOrder) + '</b> · 事件日志<span class="n">' +
        (state.logPaused ? '已暂停' : 'LIVE') + '</span>' +
        '<button class="btn sm ghost" style="margin-left:6px" data-act="toggleLog">' + ic(state.logPaused ? 'refresh' : 'minus') + (state.logPaused ? '继续' : '暂停') + '</button>' +
      '</div>' +
      '<div class="panel-b">' +
        '<div style="padding:10px 16px 6px"><div class="tl-track">' + timelineBar() + '</div></div>' +
        '<div class="sep"></div>' +
        '<div class="log">' + logLines() + '</div>' +
      '</div></div></div>';

    return h;
  }
  function kpi(icon, t, v, unit, d, act) {
    return '<div class="kpi"' + (act ? ' data-act="' + act + '"' : '') + '><div class="t">' + ic(icon) + esc(t) + '</div>' +
      '<div class="v">' + esc(v) + (unit ? '<small>' + esc(unit) + '</small>' : '') + '</div>' +
      '<div class="d">' + d + '</div></div>';
  }
  function tv(v, l) { return '<div><div class="v">' + esc(v).replace(' ', '<small> </small>') + '</div><div class="l">' + esc(l) + '</div></div>'; }

  function logLines() {
    return DB.events.map(function (e) {
      return '<div><span class="t">' + e.t + '</span><span class="' + e.cls + '">' + esc(e.who) + '</span> ' + esc(e.msg) + '</div>';
    }).join('');
  }
  function timelineBar() {
    var o = state.orders.filter(function (x) { return x.id === state.selOrder; })[0] || state.orders[0];
    var tl = o.timeline || [];
    if (!tl.length) return '<div class="tl-track-in"><div class="tfill" style="width:0%"></div></div>';
    var doneCount = tl.filter(function (n) { return n.s === 'done' || n.s === 'now'; }).length;
    var total = tl.length;
    var h = '<div class="tl-track-in">';
    tl.forEach(function (n, i) {
      var pct = Math.round((i + 1) / total * 100);
      var cls = n.s === 'done' ? 'done' : n.s === 'now' ? 'now' : '';
      h += '<div class="tpt ' + cls + '" style="left:' + pct + '%"><span class="sub">' + esc(n.t.split(' ')[0].split(':').slice(-2).join(':')) + '</span><span class="lb' + (n.s === 'now' ? ' on' : '') + '">' + esc(n.title) + '</span></div>';
    });
    h += '<div class="tfill" style="width:' + Math.round(doneCount / total * 100) + '%"></div></div>';
    return h;
  }

  function mapSVG() {
    /* 全局态势：6 架 drone 全量 + 3 艘活跃船 + 管制区 + 告警热区 */
    var droneCoords = {
      'D-03': { x: 600, y: 400 }, 'D-07': { x: 430, y: 300 },
      'D-12': { x: 392, y: 462 }, 'D-05': { x: 150, y: 150 },
      'D-19': { x: 750, y: 180 }, 'D-21': { x: 172, y: 302 }
    };
    var shipCoords = [
      { id: '海悦 3 号', x: 470, y: 296, p: 'P0', acc: '±6 m', accOk: true },
      { id: '远洋 7 号', x: 618, y: 428, p: 'P1', acc: '±22 m', accOk: true },
      { id: '游艇 12 号', x: 380, y: 176, p: 'P2', acc: '待复核', accOk: false }
    ];
    var s = '<svg class="map" viewBox="0 0 860 660" preserveAspectRatio="xMidYMid slice" role="img" aria-label="海域态势">' +
      '<defs><linearGradient id="seaG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0C1E2A"/><stop offset="100%" stop-color="#07121A"/></linearGradient>' +
      '<pattern id="mgrid" width="43" height="33" patternUnits="userSpaceOnUse"><path d="M43 0H0V33" fill="none" stroke="rgba(255,255,255,.035)"/></pattern>' +
      '<radialGradient id="beacon"><stop offset="0%" stop-color="rgba(77,163,255,.45)"/><stop offset="100%" stop-color="rgba(77,163,255,0)"/></radialGradient>' +
      '<radialGradient id="warn"><stop offset="0%" stop-color="rgba(255,91,96,.4)"/><stop offset="100%" stop-color="rgba(255,91,96,0)"/></radialGradient></defs>' +
      '<rect width="860" height="660" fill="url(#seaG)"/><rect width="860" height="660" fill="url(#mgrid)"/>' +
      '<path d="M0 0 L0 214 C 56 222, 92 258, 112 318 C 130 372, 108 432, 142 470 C 168 500, 168 566, 148 660 L0 660 Z" fill="#122029" stroke="rgba(255,255,255,.08)"/>' +
      '<text x="42" y="392" fill="#7C8B9C" font-size="10.5" font-family="PingFang SC, sans-serif" transform="rotate(-72 42 392)">内港岸线</text>' +
      /* 临时管制区 */
      '<path d="M672 128 L806 104 L826 218 L700 246 Z" fill="rgba(255,91,96,.07)" stroke="rgba(255,91,96,.42)" stroke-dasharray="5 5"/>' +
      '<text x="748" y="182" fill="#FFA3A6" font-size="10" text-anchor="middle" font-family="PingFang SC, sans-serif">临时管制</text>' +
      /* 航线 */
      '<path d="M172 302 C 260 292, 350 300, 462 296" fill="none" stroke="rgba(77,163,255,.5)" stroke-width="1.6" stroke-dasharray="7 5"/>' +
      '<path d="M300 520 C 380 470, 430 400, 456 322" fill="none" stroke="rgba(77,163,255,.34)" stroke-width="1.4" stroke-dasharray="7 5"/>' +
      /* 驿站 */
      '<circle cx="172" cy="302" r="26" fill="url(#beacon)"/>' +
      '<rect x="164" y="294" width="16" height="16" rx="4" fill="#0C1015" stroke="#4DA3FF" stroke-width="1.5"/>' +
      '<text x="172" y="340" fill="#96A4B6" font-size="9.5" text-anchor="middle" font-family="ui-monospace, monospace">A2 驿站</text>' +
      '<circle cx="300" cy="520" r="22" fill="url(#beacon)"/>' +
      '<rect x="292" y="512" width="16" height="16" rx="4" fill="#0C1015" stroke="#4DA3FF" stroke-width="1.5"/>' +
      '<text x="300" y="554" fill="#96A4B6" font-size="9.5" text-anchor="middle" font-family="ui-monospace, monospace">A3 驿站</text>' +
      '<circle cx="750" cy="180" r="22" fill="url(#beacon)"/>' +
      '<rect x="742" y="172" width="16" height="16" rx="4" fill="#0C1015" stroke="#FFB020" stroke-width="1.5"/>' +
      '<text x="750" y="214" fill="#FFB020" font-size="9.5" text-anchor="middle" font-family="ui-monospace, monospace">B1 驿站 · 净空受限</text>';

    /* 告警热区 — D-03 阵风超限 */
    s += '<circle cx="600" cy="400" r="60" fill="url(#warn)"/>';

    /* 船 */
    shipCoords.forEach(function (sh) {
      var strokeColor = sh.p === 'P2' ? '#FFB020' : sh.p === 'P1' ? '#4DA3FF' : '#33D17F';
      var accColor = sh.accOk ? '#33D17F' : '#FFB020';
      s += '<g transform="translate(' + sh.x + ' ' + sh.y + ')">' +
        '<circle r="' + (sh.p === 'P2' ? 46 : 34) + '" fill="none" stroke="' + strokeColor + '" stroke-opacity=".22" stroke-dasharray="2 5"/>' +
        '<path d="M-6 -17 C 4 -13, 7 -3, 6 12 C 5 16, -5 16, -6 12 C -8 -3, -5 -13, -6 -17 Z" fill="#E9EFF7" stroke="#8FA3B8"/>' +
        '<text x="12" y="4" fill="#E9EFF7" font-size="10.5" font-family="PingFang SC, sans-serif">' + esc(sh.id) + '</text>' +
        '<text x="12" y="16" fill="' + accColor + '" font-size="8.5" font-family="ui-monospace, monospace">' + sh.p + ' · ' + esc(sh.acc) + '</text></g>';
    });

    /* 6 架 drone 全量 */
    DB.drones.forEach(function (d) {
      var cc = droneCoords[d.id] || { x: 420, y: 320 };
      var col = d.tone === 'r' ? '#FF5B60' : d.tone === 'a' ? '#FFB020' : d.tone === 'g' ? '#33D17F' : '#4DA3FF';
      s += '<g class="map-node" transform="translate(' + cc.x + ' ' + cc.y + ')" data-act="selDrone" data-id="' + d.id + '">' +
        '<circle class="halo" r="11" fill="' + (d.tone === 'r' ? 'rgba(255,91,96,.18)' : d.tone === 'g' ? 'rgba(51,209,127,.14)' : 'rgba(77,163,255,.14)') + '" stroke="' + col + '" stroke-width="1.4"/>' +
        (d.tone === 'r' ? '<circle r="20" fill="none" stroke="rgba(255,91,96,.35)" stroke-dasharray="3 4"/>' : '') +
        '<text y="-16" fill="' + col + '" font-size="9.5" text-anchor="middle" font-family="ui-monospace, monospace">' + d.id + '</text>' +
        '<text y="-26" fill="' + col + '" font-size="8" text-anchor="middle" font-family="ui-monospace, monospace" opacity=".65">' + esc(d.state) + '</text></g>';
    });

    /* 告警提示条 */
    s += '<g transform="translate(600 358)"><rect x="-8" y="-18" width="180" height="34" rx="6" fill="rgba(255,91,96,.13)" stroke="rgba(255,91,96,.45)"/>' +
      '<text x="2" y="-2" fill="#FFC8C9" font-size="9.5" font-family="PingFang SC, sans-serif">阵风 9.4（B-48=8.0, B-46=14.0）超限</text>' +
      '<text x="2" y="10" fill="#B07A7D" font-size="8.5" font-family="ui-monospace, monospace">AL-8821 · R-07 v3.2 · 900 m 外悬停</text></g>';

    /* 任务标签 */
    s += '<g transform="translate(438 266)"><rect x="-4" y="-14" width="120" height="22" rx="4" fill="rgba(77,163,255,.18)" stroke="rgba(77,163,255,.5)"/>' +
      '<text x="4" y="2" fill="#4DA3FF" font-size="9" font-family="ui-monospace, monospace">D-07 → 海悦 3 号 · 会合中</text></g>';

    s += '</svg>' +
      '<div class="map-sweep"></div>' +
      '<div class="map-ov tr"><div class="map-card">' + ic('layers') + ' 图层</div><div class="map-card row"><span class="led" style="background:#FFB020"></span> P2 船位 1</div><div class="map-card row"><span class="led" style="background:#FF5B60"></span> L3 告警 1</div></div>' +
      '<div class="map-ov bl"><div class="map-card"><span class="mono">0　　500 m　　1 km</span><div style="height:3px;background:rgba(255,255,255,.18);border-radius:2px;margin-top:4px;width:110px"></div></div></div>' +
      '<div class="map-ov br"><div class="map-card hot row"><span class="led" style="background:#4DA3FF"></span> 全局态势 · 在飞 ' + inflightDrones().length + ' / 机队 ' + DB.drones.length + ' · 3 船跟踪</div></div>';
    return s;
  }

  /* ---------- KPI 卡 drill-down：Modal 弹窗 ---------- */
  function openKpiModal(type) {
    var body = '';
    var title, modalIc, searchKey, items;
    if (type === 'drone') {
      title = '在飞机体'; modalIc = 'gauge'; searchKey = '机体编号 / 机型';
      items = inflightDrones();
      body =
        '<div style="display:flex;gap:8px;margin-bottom:10px"><input class="field" id="kpiSearch" placeholder="搜索 ' + searchKey + '" style="flex:1">' +
        '<span class="chip ok">共 ' + items.length + ' 架</span></div>' +
        '<div class="list" id="kpiList">' +
        (items.length ? items.map(function (d) {
          var col = d.tone === 'r' ? '#FF5B60' : d.tone === 'a' ? '#FFB020' : d.tone === 'g' ? '#33D17F' : '#4DA3FF';
          return '<div class="li"><div class="li-t">' + ic('gauge') +
            '<span class="mono" style="color:' + col + '">' + d.id + '</span>' +
            esc(d.model) +
            '<span class="tag ' + (d.tone === 'r' ? 'r' : d.tone === 'a' ? 'a' : d.tone === 'g' ? 'g' : 'b') + ' sp">' + esc(d.state) + '</span></div>' +
            '<div class="li-m">' + esc(d.pos) + '<span class="dot"></span> SOC <b class="mono">' + d.soc + '%</b>' +
            '<span class="dot"></span> 抗风 B-46 <b class="mono">' + d.windMax + ' m/s</b>' +
            (d.task !== '—' ? '<span class="dot"></span> 任务 <b class="mono">' + esc(d.task) + '</b>' : '') + '</div></div>';
        }).join('') : '<div class="empty" style="padding:24px 0">' + ic('check') + '<div>当前无在飞机体</div></div>') +
        '</div>' +
        '<div class="tiny" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--rule);color:var(--muted)">' +
          '全机队 <b>' + DB.drones.length + '</b> 架 · 另可用 <b>' + availableDrones().length + '</b> 架、限飞 <b>' + groundedDrones().length + '</b> 架，见全局态势' +
        '</div>';
    } else if (type === 'alert') {
      title = '待人工处置告警'; modalIc = 'alert'; searchKey = '告警编号 / 关联订单';
      items = pendingHumanList();
      body =
        '<div style="display:flex;gap:8px;margin-bottom:10px"><input class="field" id="kpiSearch" placeholder="搜索 ' + searchKey + '" style="flex:1">' +
        '<span class="chip ok">共 ' + items.length + ' 件</span></div>' +
        '<div class="list" id="kpiList">' +
        (items.length ? items.map(function (a) {
          var badge = a.level === 'L3' ? 'r' : a.level === 'L2' ? 'a' : 'b';
          return '<div class="li"><div class="li-t">' + ic('alert') +
            '<span class="tag ' + badge + ' sp">' + esc(a.level) + '</span>' +
            '<b>' + esc(a.id) + '</b> · ' + esc(a.title) +
            (a.claim ? '<span class="tag b sp">已认领 ' + esc(a.claim) + '</span>' : '<span class="tag r sp">待认领</span>') +
            '</div><div class="li-m">' + esc(a.desc) + '<span class="dot"></span> 关联 <b class="mono">' + esc(a.order) + '</b>' +
            '<span class="dot"></span> ' + esc(a.time) + '</div></div>';
        }).join('') : '<div class="empty" style="padding:24px 0">' + ic('check') + '<div>待人工处置已清空</div></div>') +
        '</div>' +
        '<div class="tiny" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--rule);color:var(--muted)">' +
          '另有 <b>' + autoRunning() + '</b> 条系统自动处理中、<b>' + autoClosed() + '</b> 条已自动闭环，见警告处理' +
        '</div>';
    } else {
      title = '今日订单'; modalIc = 'receipt'; searchKey = '订单编号 / 船舶 / 客户';
      items = state.orders;
      body =
        '<div style="display:flex;gap:8px;margin-bottom:10px"><input class="field" id="kpiSearch" placeholder="搜索 ' + searchKey + '" style="flex:1">' +
        '<span class="chip ok">共 ' + items.length + ' 单</span></div>' +
        '<div class="list" id="kpiList">' +
        items.map(function (o) {
          return '<div class="li ' + toneOf(o.status) + '" data-act="openKpiOrder" data-id="' + o.id + '"><div class="li-t">' + ic(o.exception ? 'alert' : 'ship') +
            '<b class="mono">' + esc(o.id) + '</b> · ' + esc(o.ship) +
            '<span class="tag ' + toneOf(o.status) + ' sp">' + esc(o.status) + '</span></div>' +
            '<div class="li-m">' + esc(o.customer) + '<span class="dot"></span>' + esc(o.drone) + '<span class="dot"></span>' + esc(o.weight) +
            '<span class="dot"></span> ' + esc(o.created) + '<span class="dot"></span> SLA ' + esc(o.sla) + '</div></div>';
        }).join('') + '</div>';
    }

    openModal({
      icon: modalIc, title: title, width: 640,
      body: body,
      footer: '<button class="btn ghost" data-act="closeModal">关闭</button>'
    });
    /* 搜索绑定：给 #kpiList 里的 .li 做简单 include 过滤 */
    setTimeout(function () {
      var inp = document.getElementById('kpiSearch');
      var list = document.getElementById('kpiList');
      if (!inp || !list) return;
      inp.focus();
      inp.addEventListener('input', function () {
        var q = inp.value.toLowerCase().trim();
        Array.prototype.forEach.call(list.children, function (li) {
          li.style.display = !q || (li.textContent || '').toLowerCase().indexOf(q) >= 0 ? '' : 'none';
        });
      });
    }, 10);
  }

  /* ---------- 实时位置弹窗 ---------- */
  function openMap(el) {
    var mode = (el && el.dataset && el.dataset.mode) || 'fleet';
    var curOrder = state.orders.filter(function (o) { return o.id === state.selOrder; })[0] || state.orders[0];
    var droneId = curOrder.drone;
    var drone = DB.drones.filter(function (d) { return d.id === droneId; })[0];

    var body;
    var title;
    var iconIc;
    if (mode === 'fleet') {
      title = '全局态势 · 海域 03';
      iconIc = 'layers';
      body =
        '<div class="two" style="grid-template-columns:minmax(0,1fr) 220px;gap:14px">' +
          '<div style="border-radius:12px;overflow:hidden;border:1px solid var(--rule);background:#0A1620">' + mapSVG() + '</div>' +
          '<div class="panel-b">' +
            '<div class="lbl">' + ic('activity') + '图例</div>' +
            '<div class="row tiny" style="gap:6px 10px;flex-wrap:wrap">' +
              '<span style="display:inline-flex;align-items:center;gap:4px"><span class="led" style="background:#4DA3FF"></span>巡航中</span>' +
              '<span style="display:inline-flex;align-items:center;gap:4px"><span class="led" style="background:#33D17F"></span>待命</span>' +
              '<span style="display:inline-flex;align-items:center;gap:4px"><span class="led" style="background:#FF5B60"></span>异常</span>' +
              '<span style="display:inline-flex;align-items:center;gap:4px"><span class="led" style="background:#FFB020"></span>限飞</span>' +
            '</div>' +
            '<div class="sep"></div>' +
            '<div class="lbl">' + ic('gauge') + '机队概览</div>' +
            DB.drones.map(function (d) {
              var col = d.tone === 'r' ? '#FF5B60' : d.tone === 'a' ? '#FFB020' : d.tone === 'g' ? '#33D17F' : '#4DA3FF';
              return '<div class="row tiny"><span class="mono" style="color:' + col + '">' + d.id + '</span>' +
                '<span>' + esc(d.state) + '</span>' +
                (d.task !== '—' ? '<span class="mono">→ ' + esc(d.task) + '</span>' : '') +
                '<span class="sp">SOC ' + d.soc + '%</span></div>';
            }).join('') +
            '<div class="sep"></div>' +
            '<div class="lbl">' + ic('alert') + '告警</div>' +
            '<div class="row tiny"><span class="tag r sp">L3</span> AL-8821 · 阵风超限</div>' +
            '<div class="row tiny"><span class="tag a sp">L2</span> AL-8822 · 船位 P2</div>' +
            '<div class="sep"></div>' +
            '<div class="row tiny sp" style="color:var(--muted)">数据每 2 s 刷新 · 演示环境</div>' +
          '</div>' +
        '</div>';
    } else {
      /* 聚焦：只显示 selOrder 的 drone + selOrder 的船 + 预测航线 + ETA + 实时 Telemetry */
      title = '任务地图 · ' + curOrder.id;
      iconIc = 'crosshair';
      body =
        '<div class="two" style="grid-template-columns:minmax(0,1fr) 260px;gap:14px">' +
          '<div style="border-radius:12px;overflow:hidden;border:1px solid var(--rule);background:#0A1620">' + mapSVGFocus(droneId, curOrder) + '</div>' +
          '<div class="panel-b">' +
            '<div class="lbl">' + ic('target') + '任务详情</div>' +
            '<div class="kv"><span class="k">订单</span><span class="v mono">' + esc(curOrder.id) + '</span></div>' +
            '<div class="kv"><span class="k">机体</span><span class="v mono">' + esc(droneId) + '</span></div>' +
            '<div class="kv"><span class="k">机型</span><span class="v">' + esc(drone ? drone.model : '—') + '</span></div>' +
            '<div class="kv"><span class="k">目标船</span><span class="v">' + esc(curOrder.ship) + '</span></div>' +
            '<div class="kv"><span class="k">状态</span><span class="v"><span class="tag ' + toneOf(curOrder.status) + '">' + esc(curOrder.status) + '</span></span></div>' +
            '<div class="sep"></div>' +
            '<div class="lbl">' + ic('clock') + '实时预测</div>' +
            '<div class="kv"><span class="k">ETA</span><span class="v mono" style="color:#A35A00">' + esc(curOrder.eta) + '</span></div>' +
            '<div class="kv"><span class="k">距船</span><span class="v">11.4 m</span></div>' +
            '<div class="kv"><span class="k">会合置信</span><span class="v">0.94</span></div>' +
            '<div class="sep"></div>' +
            '<div class="lbl">' + ic('gauge') + '机体实时</div>' +
            '<div class="row" style="grid-template-columns:repeat(2,1fr);display:grid;gap:6px">' +
              '<div class="kv"><span class="k">SOC</span><span class="v mono">' + (drone ? drone.soc : '—') + '%</span></div>' +
              '<div class="kv"><span class="k">风速</span><span class="v mono">6.4 m/s</span></div>' +
              '<div class="kv"><span class="k">RTT</span><span class="v mono">218 ms</span></div>' +
              '<div class="kv"><span class="k">横摇</span><span class="v mono">6.2°</span></div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    openModal({
      icon: iconIc, title: title, width: 960,
      body: body,
      footer: '<div class="tiny mono" style="color:var(--muted);width:100%">数据每 2 s 刷新 · 演示环境</div>' +
        '<button class="btn ghost" data-act="closeModal">关闭</button>'
    });
  }

  function mapSVGFocus(droneId, order) {
    /* 只展示目标机体 + 目标船 + 虚线预测航线 */
    var drones = [
      { id: droneId, x: 430, y: 300, tone: 'blue', isCur: true }
    ];
    var curX = 430, curY = 300;
    var shipX = 470, shipY = 296;

    var s = '<svg class="map" viewBox="0 0 860 660" preserveAspectRatio="xMidYMid slice" role="img">' +
      '<defs><linearGradient id="seaG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0C1E2A"/><stop offset="100%" stop-color="#07121A"/></linearGradient>' +
      '<pattern id="mgrid2" width="43" height="33" patternUnits="userSpaceOnUse"><path d="M43 0H0V33" fill="none" stroke="rgba(255,255,255,.035)"/></pattern>' +
      '<radialGradient id="beacon2"><stop offset="0%" stop-color="rgba(51,209,127,.5)"/><stop offset="100%" stop-color="rgba(51,209,127,0)"/></radialGradient></defs>' +
      '<rect width="860" height="660" fill="url(#seaG)"/><rect width="860" height="660" fill="url(#mgrid2)"/>' +
      '<path d="M0 0 L0 214 C 56 222, 92 258, 112 318 C 130 372, 108 432, 142 470 C 168 500, 168 566, 148 660 L0 660 Z" fill="#122029" stroke="rgba(255,255,255,.08)"/>' +

      /* 驿站 */
      '<circle cx="172" cy="302" r="26" fill="url(#beacon2)"/>' +
      '<rect x="164" y="294" width="16" height="16" rx="4" fill="#0C1015" stroke="#4DA3FF" stroke-width="1.5"/>' +
      '<text x="172" y="340" fill="#96A4B6" font-size="9.5" text-anchor="middle" font-family="ui-monospace, monospace">A2 驿站</text>' +

      /* 预测航线：虚线从当前位置到船 */
      '<path d="M' + curX + ' ' + curY + ' C 450 300, 458 298, ' + shipX + ' ' + shipY + '" fill="none" stroke="#33D17F" stroke-width="1.6" stroke-dasharray="6 4" opacity=".75"/>' +
      /* 沿航线的进度点 */
      '<g>' +
        '<circle cx="440" cy="299" r="2.5" fill="#33D17F"/>' +
        '<circle cx="452" cy="298.5" r="2" fill="#33D17F" opacity=".7"/>' +
        '<circle cx="462" cy="297.5" r="1.5" fill="#33D17F" opacity=".4"/>' +
      '</g>' +

      /* 船（带 P0 圈） */
      '<g transform="translate(' + shipX + ' ' + shipY + ')">' +
        '<circle r="34" fill="none" stroke="rgba(51,209,127,.22)" stroke-dasharray="2 5"/>' +
        '<path d="M-6 -17 C 4 -13, 7 -3, 6 12 C 5 16, -5 16, -6 12 C -8 -3, -5 -13, -6 -17 Z" fill="#E9EFF7" stroke="#8FA3B8"/>' +
        '<text x="12" y="4" fill="#E9EFF7" font-size="11" font-family="PingFang SC, sans-serif">' + esc(order.ship) + '</text>' +
        '<text x="12" y="17" fill="#33D17F" font-size="9" font-family="ui-monospace, monospace">P0 · ±6 m</text>' +
      '</g>' +

      /* 目标机体（放大 + 光晕 + 标签） */
      '<g transform="translate(' + curX + ' ' + curY + ')">' +
        '<circle r="46" fill="none" stroke="rgba(77,163,255,.2)" stroke-dasharray="2 5"/>' +
        '<circle r="22" fill="rgba(77,163,255,.12)" stroke="#4DA3FF" stroke-width="1.6"/>' +
        '<text y="-28" fill="#4DA3FF" font-size="10" text-anchor="middle" font-family="ui-monospace, monospace" font-weight="700">' + droneId + '</text>' +
      '</g>' +

      /* 顶部叠加：聚焦标签 */
      '<rect x="16" y="14" width="230" height="32" rx="6" fill="rgba(0,0,0,.42)" stroke="rgba(77,163,255,.4)"/>' +
      '<text x="28" y="34" fill="#4DA3FF" font-size="10" font-family="ui-monospace, monospace">▶ 聚焦中 · ' + droneId + ' → ' + esc(order.ship) + '</text>' +

      '</svg>' +
      '<div class="map-ov bl"><div class="map-card"><span class="mono">0　　500 m　　1 km</span><div style="height:3px;background:rgba(255,255,255,.18);border-radius:2px;margin-top:4px;width:110px"></div></div></div>' +
      '<div class="map-ov tr"><div class="map-card hot row"><span class="led" style="background:#FFB020"></span> 会合中 · 剩余 12 s</div></div>';
    return s;
  }

  /* ============================================================
     02 告警处置
     ============================================================ */
  function viewAlerts() {
    var f = state.alertFilter;
    var list = state.alerts.filter(function (a) {
      if (f === '全部') return true;
      if (f === '已闭环') return a.closed;
      return a.level === f && !a.closed;
    });
    var cur = state.alerts.filter(function (a) { return a.id === state.selAlert; })[0] || list[0] || state.alerts[0];
    state.selAlert = cur.id;

    var h = '<div class="vhead"><div><h1>警告处理</h1><p>共 ' + state.alerts.length + ' 条警告 · 已自动闭环 <span class="strong">' + autoClosed() + ' 条</span>、自动处理中 <span class="strong">' + autoRunning() + ' 条</span>、待人工定性 <span class="strong" style="color:#C4122F">' + pendingHuman() + ' 条</span></p></div>' +
      '<div class="vacts">' +
        '<div class="seg">' +
          ['全部', 'L3', 'L2', 'L1', '已闭环'].map(function (k) {
            var c = k === '全部' ? state.alerts.filter(function (a) { return !a.closed; }).length
              : k === '已闭环' ? state.alerts.filter(function (a) { return a.closed; }).length
              : state.alerts.filter(function (a) { return a.level === k && !a.closed; }).length;
            return '<button class="' + (f === k ? 'on' : '') + '" data-act="alertFilter" data-k="' + k + '">' + k +
              (k === '全部' || k === '已闭环' ? '' : '') + ' <span class="c">' + c + '</span></button>';
          }).join('') +
        '</div>' +
        '<button class="btn sm" data-act="refresh">' + ic('refresh') + ' 刷新</button>' +
      '</div></div>';

    h += '<div class="vbody"><div class="three">';

    /* 左列表 */
    h += '<div class="panel"><div class="panel-h">' + ic('bell') + '警告列表 <span class="n">' + list.length + '</span></div>' +
      '<div class="panel-b"><div class="list">';
    if (!list.length) h += '<div class="empty">' + ic('check') + '<div>该分组暂无警告</div></div>';
    list.forEach(function (a) {
      var tone = a.closed ? 'g' : a.level === 'L3' ? 'r' : a.level === 'L2' ? 'a' : 'b';
      h += '<div class="li ' + tone + (a.id === cur.id ? ' sel' : '') + '" data-act="selAlert" data-id="' + a.id + '">' +
        '<div class="li-t">' + ic(a.auto ? 'zap' : 'alert') + esc(a.id) + ' · ' + esc(a.title) +
          '<span class="cd" style="color:' + (a.closed ? '#1D8A3D' : a.level === 'L3' ? '#C4122F' : '#A35A00') + '">' +
          (a.closed ? '已闭环' : a.auto ? '自动' : a.level) + '</span></div>' +
        '<div class="li-m">' + esc(a.drone) + '<span class="dot"></span>' + esc(a.desc) + '</div></div>';
    });
    h += '</div></div></div>';

    /* 中证据 — 按告警类型渲染，避免所有告警都显示风速曲线 */
    var EV = {
      'AL-8821': { m: [['9.4 m/s', '实测阵风'], ['8.0 m/s', 'B-48 告警阈值'], ['12 s', '超限持续'], ['14.0 m/s', 'B-46 熔断阈值']], chart: 'wind' },
      'AL-8822': { m: [['46 m', '船位漂移'], ['50 m', 'B-20 走廊半宽'], ['P2', '定位等级'], ['38 s', '复核倒计时']], chart: null },
      'AL-8819': { m: [['8 %', '丢包率'], ['30 s', 'B-14 失联窗口'], ['640 ms', 'RTT 峰值'], ['72 s', '降级倒计时']], chart: null },
      'AL-8815': { m: [['−7 %', '预测降落余量'], ['10 %', 'B-04 严重线'], ['3 m/s', '已自动降速'], ['0', '待人工介入']], chart: null }
    };
    var ev = EV[cur.id] || { m: [[cur.level, '告警等级'], [cur.rule.split(' ')[0], '规则版本'], ['—', '阈值'], ['—', '实测']], chart: null };
    var evOrder = state.orders.filter(function (o) { return o.id === cur.order; })[0];

    h += '<div class="panel"><div class="panel-h">' + ic('gauge') + '证据与影响 <b>' + esc(cur.id) + '</b><span class="n">' + esc(cur.rule) + '</span></div>' +
      '<div class="panel-b">' +
        '<div class="row"><span class="tag ' + (cur.level === 'L3' ? 'r' : cur.level === 'L2' ? 'a' : 'b') + '">' + cur.level + '</span>' +
          '<div style="font-size:12.5px;font-weight:700">' + esc(cur.title) + ' · ' + esc(cur.desc) + '</div>' +
          '<span class="tag ' + (cur.closed ? 'g' : 'r') + ' sp">' + (cur.closed ? '已闭环' : cur.claim ? '已认领 ' + esc(cur.claim) : '待认领') + '</span></div>' +
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">' +
          ev.m.map(function (x) { return mini(x[0], x[1]); }).join('') +
        '</div>' +
        (ev.chart === 'wind'
          ? '<div style="background:#F7F8FA;border:1px solid var(--rule);border-radius:9px;padding:8px 10px 2px">' +
            '<div class="row tiny" style="margin-bottom:2px">' + ic('wind') + ' 风速 · 近 12 分钟（2 s 采样）<span class="sp mono">B-48 8.0 / B-46 14.0</span></div>' +
            '<svg viewBox="0 0 400 92" style="width:100%;height:90px" role="img" aria-label="风速曲线">' +
              '<line x1="8" y1="36.7" x2="392" y2="36.7" stroke="rgba(196,18,47,.5)" stroke-dasharray="4 4"/>' +
              '<path d="M8 48.7 L43 46.7 L78 44 L113 42.7 L148 40.7 L183 39.3 L218 37.3 L253 34.7 L288 30.7 L323 29.3 L358 27.3 L392 28.7 L392 92 L8 92 Z" fill="rgba(196,121,0,.1)"/>' +
              '<polyline points="8,48.7 43,46.7 78,44 113,42.7 148,40.7 183,39.3 218,37.3 253,34.7 288,30.7 323,29.3 358,27.3 392,28.7" fill="none" stroke="#C47900" stroke-width="1.8"/>' +
              '<circle cx="288" cy="30.7" r="2.6" fill="#C4122F"/><circle cx="323" cy="29.3" r="2.6" fill="#C4122F"/>' +
              '<circle cx="358" cy="27.3" r="3.4" fill="#C4122F" stroke="#F7F8FA" stroke-width="1.5"/><circle cx="392" cy="28.7" r="2.6" fill="#C4122F"/>' +
              '<text x="8" y="88" fill="#8E8E93" font-size="9" font-family="ui-monospace, monospace">22:29</text>' +
              '<text x="176" y="88" fill="#8E8E93" font-size="9" font-family="ui-monospace, monospace">22:35</text>' +
              '<text x="356" y="88" fill="#8E8E93" font-size="9" font-family="ui-monospace, monospace">22:41</text></svg>' +
            '</div>'
          : '') +
        '<div class="lbl">' + ic('package') + '受影响订单</div>' +
        '<div style="border:1px solid var(--line);border-radius:8px;overflow:hidden"><table class="tbl"><thead><tr><th>单号</th><th>船</th><th>状态</th><th>处置</th></tr></thead><tbody>' +
          '<tr><td class="k">' + esc(cur.order) + '</td><td>' + esc(evOrder ? evOrder.ship : '—') + '</td>' +
            '<td><span class="tag ' + (evOrder ? toneOf(evOrder.status) : 'd') + '">' + esc(evOrder ? evOrder.status : '—') + '</span></td>' +
            '<td><span class="tag d">' + (cur.closed ? '已闭环' : cur.auto ? '系统自动' : '待定性') + '</span></td></tr>' +
        '</tbody></table></div>' +
        '<div class="lbl">' + ic('file-text') + '规则命中与自动动作</div>' +
        '<div class="hit">' + ic('zap') + '<div><b>' + esc(cur.rule) + '</b> 命中 · 区域「内港 · 夜航」阈值自动收紧 20%（B-44 退出系数 0.72）</div></div>' +
        cur.actions.map(function (a) {
          return '<div class="hit g">' + ic('check') + '<div>系统' + (cur.closed || cur.auto ? '已执行' : '建议执行') + '：<b>' + esc(a) + '</b></div></div>';
        }).join('') +
        '<div class="hit a">' + ic('shield') + '<div>以上动作<b>均可回滚</b>：窗口 15 分钟，回滚需双签。</div></div>' +
      '</div></div>';

    /* 右处置 */
    h += '<div class="panel"><div class="panel-h">' + ic('shield') + '处置结论<span class="n">必填</span></div>' +
      '<div class="panel-b">' +
        '<div class="lbl">' + ic('user') + '认领人</div>' +
        '<div class="row" style="background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:7px 9px">' +
          '<div class="avatar" style="width:22px;height:22px;font-size:10px">' + (cur.claim ? esc(cur.claim) : '—') + '</div>' +
          '<div style="font-size:11.5px">' + (cur.claim ? esc(cur.claim) + ' · 调度员' : '尚未认领') + '</div>' +
          (cur.claim ? '<span class="tag b sp">22:41:15 认领</span>'
            : '<button class="btn sm pri sp" data-act="claim">' + ic('user') + ' 认领</button>') + '</div>' +
        '<div class="lbl">' + ic('list') + '选择结论</div>' +
        '<div style="display:grid;gap:5px">' +
          conclusions(cur).map(function (c, i) {
            var on = state.alertDraft.conclusion === c.k;
            return '<button class="btn ' + (on ? (c.tone === 'ok' ? 'ok' : c.tone === 'dgr' ? 'dgr' : 'pri') : '') + '" style="justify-content:flex-start" data-act="pickConcl" data-k="' + c.k + '">' + ic(c.icon) + esc(c.k) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="lbl">' + ic('file-text') + '处置说明</div>' +
        '<textarea class="note" id="alertNote" placeholder="填写判断依据，供下一班查阅">' + esc(state.alertDraft.note) + '</textarea>' +
        '<button class="btn pri full" data-act="submitAlert"' + (cur.closed ? ' disabled' : '') + '>' + ic('check') + (cur.closed ? '该告警已闭环' : '提交结论') + '</button>' +
        (cur.closed ? '<button class="btn full" data-act="reopenAlert">' + ic('refresh') + ' 重新打开（演示）</button>' : '') +
        '<div class="sep"></div>' +
        '<div class="lbl">' + ic('clock') + '本单处置记录<span class="sp mono tiny">' + cur.records.length + ' 条</span></div>' +
        '<div class="tlx">' + cur.records.map(function (r) {
          return '<div class="tl-node ' + (r.t === cur.records[cur.records.length - 1].t ? 'now' : 'done') + '"><b>' + esc(r.act) + '</b><span class="t">' + esc(r.t) + '</span><div class="m">' + esc(r.who) + ' · ' + esc(r.tag) + '</div></div>';
        }).join('') + '</div>' +
      '</div></div>';

    h += '</div></div>';
    return h;
  }
  function mini(v, l) {
    return '<div style="background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:6px 9px">' +
      '<div class="mono" style="font-size:14px;font-weight:600">' + esc(v) + '</div>' +
      '<div class="tiny">' + esc(l) + '</div></div>';
  }
  function conclusions(a) {
    if (a.auto || a.closed) {
      return [
        { k: '确认系统处置 · 关单', icon: 'check', tone: 'ok' },
        { k: '转为人工复核', icon: 'user' },
        { k: '误报 · 标记规则优化', icon: 'x', tone: 'dgr' }
      ];
    }
    return [
      { k: '恢复任务 · 转 D-12 续飞', icon: 'arrow-right', tone: 'ok' },
      { k: '降级为 L2 · 继续观察', icon: 'clock' },
      { k: '关单并改约 · 需双签', icon: 'x', tone: 'dgr' },
      { k: '转人工接管 · 遥控', icon: 'user' }
    ];
  }

  /* ---------- 视图路由 ---------- */
  function renderView() {
    var map = {
      overview: viewOverview,
      acceptance: viewAcceptance,
      alerts: viewAlerts,
      orders: viewOrders,
      records: viewRecords
    };
    var fn = map[state.view] || viewOverview;
    $('#view').innerHTML = fn();
    $('#view').scrollTop = 0;
    afterRender();
  }
  function render() { renderRail(); renderView(); }
  function afterRender() {
    clearTimers();
    if (state.view === 'dispatch') startCountdown();
  }

  /* ---------- 动作 ---------- */
  var ACT = {
    go: function (el) { state.view = el.dataset.view; render(); },
    refresh: function () { render(); ok('已刷新', '数据来自本地演示集，刷新不会丢操作记录。'); },
    kpiDrone: function () { openKpiModal('drone'); },
    kpiAlert: function () { openKpiModal('alert'); },
    kpiOrder: function () { openKpiModal('order'); },
    openKpiOrder: function (el) { state.selOrder = el.dataset.id; render(); closeModal(); },
    todo: function () { pend(); },
    notif: function () { pend('通知中心待接入后端', '将展示系统通知、@我 与升级提醒，接口未连接。'); },
    help: function () {
      openModal({
        title: '使用说明（演示版）', icon: 'book', width: 600,
        body: '<p>这是一个<b>纯前端可交互原型</b>：所有按钮都有反馈，能落地的动作真实生效，需要后端的一律提示「待接入」。</p>' +
          '<div class="hr"></div>' +
          '<p><b>真实生效：</b>受理队列船位复核与延后调度、告警认领与关单、中止接近双签校验、订单检索与 CSV 导出、处理记录查询与导出、复制单号。</p>' +
          '<p><b>待接入后端：</b>通知中心、列设置、单票报告、用户与权限、真实遥测推送。</p>' +
          '<p><b>快捷键：</b>⌘K / Ctrl+K 搜单 · Esc 关闭弹窗 · 总览 1/2/3 对应三个建议动作。</p>' +
          '<p class="tiny">演示数据保存在浏览器 localStorage，可点左下角「重置演示数据」恢复。</p>',
        footer: '<button class="btn pri" data-act="closeModal">知道了</button>'
      });
    },
    closeModal: function () { closeModal(); },
    resetDemo: function () {
      openModal({
        title: '重置演示数据', icon: 'refresh', tone: 'r', width: 460,
        body: '<p>将清除本机保存的操作记录（告警状态、派单结果、交接确认等），页面会重新加载。</p>',
        footer: '<button class="btn ghost" data-act="closeModal">取消</button><button class="btn dgr" data-act="doReset">确认重置</button>'
      });
    },
    doReset: function () { try { localStorage.removeItem(LS); } catch (e) { } closeModal(); location.reload(); },
    userMenu: function () {
      var m = state.me;
      openModal({
        title: '个人信息', icon: 'user', width: 440,
        body: '<div class="row" style="gap:12px;align-items:center;margin-bottom:10px">' +
            '<div class="avatar" style="width:44px;height:44px;font-size:15px">' + esc(m.name) + '</div>' +
            '<div><b>' + esc(m.name) + ' · ' + esc(m.role) + '</b>' +
              '<div class="tiny" style="color:var(--muted)">' + esc(m.shift) + ' · 海域 ' + esc(m.area) + '</div></div></div>' +
          '<div class="kv"><span class="k">姓名</span><span class="v">' + esc(m.name) + '</span></div>' +
          '<div class="kv"><span class="k">角色</span><span class="v">' + esc(m.role) + '（可发起，不可自复核）</span></div>' +
          '<div class="kv"><span class="k">班次</span><span class="v">' + esc(m.shift) + '</span></div>' +
          '<div class="kv"><span class="k">负责海域</span><span class="v">' + esc(m.area) + '</span></div>' +
          '<div class="kv"><span class="k">联系电话</span><span class="v mono">' + esc(m.phone) + '</span></div>',
        footer: '<button class="btn ghost" data-act="closeModal">关闭</button>' +
          '<button class="btn dgr" data-act="logout">退出登录</button>' +
          '<button class="btn pri" data-act="meEdit">修改信息</button>'
      });
    },
    meEdit: function () {
      var m = state.me;
      openModal({
        title: '修改个人信息', icon: 'settings', width: 440,
        body: '<div class="field" style="margin-bottom:8px"><input id="meName" value="' + esc(m.name) + '" placeholder="姓名"></div>' +
          '<div class="field" style="margin-bottom:8px"><input id="mePhone" value="' + esc(m.phone) + '" placeholder="联系电话"></div>' +
          '<div class="field"><input id="meArea" value="' + esc(m.area) + '" placeholder="负责海域"></div>' +
          '<p class="tiny" style="color:var(--muted);margin-top:8px">姓名用于处理记录与告警认领署名。</p>',
        footer: '<button class="btn ghost" data-act="userMenu">返回</button>' +
          '<button class="btn pri" data-act="saveMe">保存</button>'
      });
    },
    saveMe: function () {
      var n = $('#meName'), p = $('#mePhone'), a = $('#meArea');
      if (n && n.value.trim()) state.me.name = n.value.trim();
      if (p) state.me.phone = p.value.trim();
      if (a) state.me.area = a.value.trim() || state.me.area;
      persist(); closeModal(); render();
      ok('信息已保存', '姓名与联系方式已更新，用于处理记录署名。');
    },
    logout: function () {
      openModal({
        title: '退出登录', icon: 'user', width: 400,
        body: '<p>退出后当前值班会话结束，未闭环告警与等船队列由下一班接手。</p>',
        footer: '<button class="btn ghost" data-act="closeModal">取消</button>' +
          '<button class="btn dgr" data-act="doLogout">确认退出</button>'
      });
    },
    doLogout: function () {
      try { localStorage.removeItem('aerodrop-session'); } catch (e) { }
      closeModal();
      location.href = '../login.html';
    },
    openCmd: function () { openCmd(); },
    selDrone: function (el) { state.selDrone = el.dataset.id; state.mapMode = 'focus'; openMap(); },
    actGo: function () { ok('指令已下发', 'D-07 继续下放 · 记录 #2418-A 已写入（演示）。'); },
    actHover: function () { ok('已切换悬停', '悬停等待 90 s，预计耗电 6%。'); },
    actAbort: function () {
      openModal({
        title: '中止接近 · 需要双人复核', icon: 'shield', tone: 'r', width: 540,
        body: '<p><b>D-07</b> 将立即拉升脱离 30 m 并悬停等待指令，<b>AD-24118</b> 本次交付中止，预计改约 <b>18 分钟</b>。</p>' +
          '<div class="tele" style="grid-template-columns:1fr 1fr 1fr">' +
            '<div><div class="v">1</div><div class="l">受影响订单</div></div>' +
            '<div><div class="v">18<small>min</small></div><div class="l">改约延迟</div></div>' +
            '<div><div class="v">可逆</div><div class="l">交接后可恢复</div></div></div>' +
          '<div class="hit a">' + ic('info') + '<div><b>更轻的替代方案：</b>悬停等待 90 秒（耗电 6%），阵风预计 40 秒后回落至 7.8 m/s。</div></div>' +
          '<div class="row"><div style="flex:1"><div class="lbl">复核码（60 s 失效）</div><div class="code-hint">8 4 2 1 7 6</div></div>' +
            '<div class="tiny" style="text-align:right">已推送至<br>值班长 · 李工</div></div>' +
          '<div class="code-in"><input id="signCode" maxlength="6" inputmode="numeric" placeholder="输入 6 位复核码"></div>',
        footer: '<button class="btn ghost" data-act="closeModal">取消</button>' +
          '<button class="btn dgr" data-act="confirmSign" data-kind="abort">确认中止</button>'
      });
    },
    toggleLog: function () { state.logPaused = !state.logPaused; render(); },
    alertFilter: function (el) { state.alertFilter = el.dataset.k; render(); },
    selAlert: function (el) { state.selAlert = el.dataset.id; state.alertDraft = { conclusion: '', note: '' }; render(); },
    claim: function () {
      var a = curAlert();
      a.claim = state.me.name;
      a.records.push({ t: hhmmss(), who: state.me.name, act: '认领告警', tag: '认领' });
      addAudit(meSign(), a.id, '认领 ' + a.level + ' 告警', a.rule, '成功', '副本 李工');
      persist(); render(); ok('已认领', a.id + ' 已归你处置，24 s 内完成定性可避免升级。');
    },
    pickConcl: function (el) {
      state.alertDraft.conclusion = el.dataset.k;
      if (curAlert().closed) { err('该告警已闭环', '如需重新处理，请先点「重新打开」。'); return; }
      render();
    },
    submitAlert: function () {
      var a = curAlert();
      if (a.closed) { err('已闭环', '该告警已处置完成。'); return; }
      if (!state.alertDraft.conclusion) { err('请先选择处置结论', '结论是必填项，未选择不能关单。'); return; }
      a.closed = true;
      a.claim = a.claim || state.me.name;
      a.records.push({ t: hhmmss(), who: state.me.name, act: state.alertDraft.conclusion, tag: '结论' });
      addAudit(meSign(), a.id, state.alertDraft.conclusion, a.rule, '成功', '—');
      var o = state.orders.filter(function (x) { return x.id === a.order; })[0];
      if (o && /C|恢复|改约/.test(state.alertDraft.conclusion)) o.records += 1;
      state.alertDraft = { conclusion: '', note: '' };
      persist(); render();
      ok('结论已提交', a.id + ' 已闭环并写入审计；下一条待处置告警已自动选中。');
      var next = state.alerts.filter(function (x) { return !x.closed; })[0];
      if (next) { state.selAlert = next.id; render(); }
    },
    reopenAlert: function () {
      var a = curAlert(); a.closed = false; persist(); render(); ok('已重新打开', '该告警回到待处置队列（演示）。');
    },

    /* 订单 */
    openOrder: function (el) {
      state.selOrder = el.dataset.id;
      var o = state.orders.filter(function (x) { return x.id === state.selOrder; })[0];
      if (o && o.drone) state.selDrone = o.drone;
      render();
    },
    openMapMode: function (el) { state.mapMode = el.dataset.k; openMap(); },
    openMap: openMap,
    closeOrder: function () { state.selOrder = null; render(); },
    copyId: function (el) {
      var id = el.dataset.id || state.selOrder;
      var done = function () { ok('已复制', '单号 ' + id + ' 已复制到剪贴板。'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(id).then(done).catch(function () { err('复制失败', '浏览器拒绝了剪贴板权限。'); });
      } else {
        var ta = document.createElement('textarea'); ta.value = id; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { err('复制失败', '当前环境不支持剪贴板。'); }
        ta.remove();
      }
    },
    expOrders: function () {
      var rows = [['单号', '客户', '会员号', '船舶', '状态', '机体', 'ETA', 'SLA', '处理方式', '操作人', '记录数']];
      filteredOrders().forEach(function (o) {
        rows.push([o.id, o.customer, o.mid, o.ship, o.status, o.drone, o.eta, o.sla, o.method === 'auto' ? '自动' : o.method === 'manual' ? '人工' : '混合', o.handlers, o.records]);
      });
      dl('aerodrop-orders-' + Date.now() + '.csv', csv(rows));
      ok('已导出 ' + (rows.length - 1) + ' 条', 'CSV 已开始下载（UTF-8 BOM，Excel 可直接打开）。');
    },
    expSingle: function () { pend('单票报告待接入导出服务', '将生成含时间线、证据与双签的 PDF。'); },
    expAudit: function () {
      var rows = [['时间', '操作人', '对象', '动作', '依据', '结果', '复核']];
      state.audit.forEach(function (r) { rows.push([r.t, r.who, r.obj, r.act, r.basis, r.result, r.check]); });
      dl('aerodrop-records-' + Date.now() + '.csv', csv(rows));
      ok('已导出 ' + (rows.length - 1) + ' 条', 'CSV 已开始下载（UTF-8 BOM，Excel 可直接打开）。');
    },
    colSet: function () { pend('列设置待接入', '将支持自定义列与保存视图。'); },
    ordStatus: function (el) { state.ord.status = el.dataset.k; state.ord.page = 1; render(); },
    ordMethod: function (el) { state.ord.method = el.dataset.k; state.ord.page = 1; render(); },
    toggleExc: function () { state.ord.exc = !state.ord.exc; state.ord.page = 1; render(); },
    ordPage: function (el) {
      var p = parseInt(el.dataset.p, 10);
      state.ord.page = p; render();
    },

    /* 受理队列 */
    selAcceptance: function (el) { state.selAcceptance = el.dataset.id; render(); },
    acceptanceRecheck: function (el) {
      var o = getAcceptance(el.dataset.id);
      if (!o || o.acceptance.resolved) return;
      var a = o.acceptance;
      a.lastCheck = hhmmss();
      if (a.kind === 'later') {
        a.resolved = true;
        a.position = '服务航段内 · 到点唤醒后确认';
        a.decision = '重新判定通过 · 受理并触发调度';
        a.trigger = '已进入运力匹配';
        o.status = '待派'; o.method = 'auto'; o.handlers = '系统'; o.eta = '调度中'; o.sla = '已受理';
        o.records += 2;
        o.timeline.forEach(function (n) { if (n.s === 'now') n.s = 'done'; });
        o.timeline.push({ t: a.lastCheck, title: '到点唤醒 · 重新判定', m: '船位已进入服务航段', s: 'done' });
        o.timeline.push({ t: a.lastCheck, title: '受理并触发调度', m: '已进入运力匹配', s: 'now' });
        o.notes.push({ t: a.lastCheck, who: '系统', act: '唤醒后重新判定通过并触发调度', tag: '等船队列' });
        addAudit('系统 · 受理规则', o.id, '唤醒后重新判定并触发调度', '已进入服务航段', '成功', '—');
        persist(); render();
        ok('已触发调度', o.id + ' 唤醒后确认已入段，订单转入待派。');
      } else {
        o.notes.push({ t: a.lastCheck, who: state.me.name, act: '重新判定 · 仍不满足受理条件', tag: '人工判定' });
        o.records += 1;
        addAudit(meSign(), o.id, '重新判定船位', a.prediction, '仍不满足', '—');
        persist(); render();
        pend('重新判定仍未通过', a.prediction + '；可转等船队列继续等待，或拒单并说明原因。');
      }
    },
    acceptanceHold: function (el) {
      var o = getAcceptance(el.dataset.id);
      if (!o || o.acceptance.resolved) return;
      var a = o.acceptance;
      a.kind = 'later';
      a.decision = '人工受理 · 进入等船队列';
      a.wakeAhead = '人工设定 · 凌晨 00:20 唤醒';
      a.wakeAt = '00:20';
      a.trigger = '按人工设定时刻提前唤醒，届时重新判定';
      o.method = 'mix'; o.handlers = '陈 / 系统'; o.records += 1;
      o.timeline.push({ t: hhmmss(), title: '转入等船队列', m: '人工设定 00:20 唤醒后重新判定', s: 'now' });
      o.notes.push({ t: hhmmss(), who: state.me.name, act: '转入等船队列并设定唤醒时刻', tag: '人工判定' });
      addAudit(meSign(), o.id, '转入等船队列', '人工设定唤醒时刻 00:20', '通过', '—');
      persist(); render();
      ok('已转入等船队列', o.id + ' 将在 00:20 唤醒重新判定，确认入段后再派机。');
    },
    acceptanceReject: function (el) {
      var o = getAcceptance(el.dataset.id);
      if (!o || o.acceptance.resolved) return;
      var reasons = ['船位不在服务航段，且不会驶入', '预计驶入时间晚于订单时间窗', '当前海况不满足安全投放条件', '其他原因'];
      openModal({
        title: '拒单 · 需说明原因', icon: 'x', tone: 'r', width: 520,
        body: '<p>拒绝 <b class="mono">' + esc(o.id) + '</b>（' + esc(o.ship) + '）后，船员端会看到拒单状态与原因，订单不会分配机体。</p>' +
          '<div class="lbl">拒单原因</div>' +
          '<div class="stack" style="gap:6px">' + reasons.map(function (r, i) {
            return '<label class="row" style="gap:8px;cursor:pointer"><input type="radio" name="rejReason" value="' + esc(r) + '"' + (i === 0 ? ' checked' : '') + '><span>' + esc(r) + '</span></label>';
          }).join('') + '</div>' +
          '<div class="field" style="margin-top:9px"><input id="rejNote" placeholder="补充说明（可选，会同步给船员端）"></div>',
        footer: '<button class="btn ghost" data-act="closeModal">取消</button>' +
          '<button class="btn dgr" data-act="doReject" data-id="' + o.id + '">确认拒单</button>'
      });
    },
    doReject: function (el) {
      var o = getAcceptance(el.dataset.id);
      if (!o || o.acceptance.resolved) { closeModal(); return; }
      var picked = document.querySelector('input[name="rejReason"]:checked');
      var noteEl = $('#rejNote');
      var reason = (picked ? picked.value : '船位不在服务航段') + (noteEl && noteEl.value.trim() ? '（' + noteEl.value.trim() + '）' : '');
      o.acceptance.resolved = true;
      o.acceptance.decision = '拒单 · 已说明原因';
      o.acceptance.rejectReason = reason;
      o.status = '已拒单'; o.records += 1;
      o.timeline.push({ t: hhmmss(), title: '拒单', m: reason, s: 'bad' });
      o.notes.push({ t: hhmmss(), who: state.me.name, act: '拒单并说明原因', tag: '拒单' });
      addAudit(meSign(), o.id, '拒单并说明原因', reason, '成功', '—');
      closeModal(); persist(); render();
      ok('已拒单', o.id + ' 已拒单，原因已同步船员端，未分配机体。');
    },

    confirmSign: function (el) {
      var input = $('#signCode');
      var v = input ? input.value.replace(/\s/g, '') : '';
      if (v !== '842176') { err('复核码错误', '请输入 6 位复核码（演示码 842176），连续 3 次错误将锁定 5 分钟。'); if (input) input.value = ''; return; }
      closeModal();
      addAudit('李工 · 值班长', 'AD-24118', '复核中止接近', '码 842176', '通过', '陈 发起');
      persist();
      ok('中止已执行', 'D-07 已拉升脱离并悬停，用户改约通知已发出。');
    },

  };

  function curAlert() { return state.alerts.filter(function (a) { return a.id === state.selAlert; })[0] || state.alerts[0]; }
  function meSign() { return state.me.name + ' · ' + state.me.role; }
  function addAudit(who, obj, act, basis, result, check) {
    state.audit.unshift({ t: hhmmss(), who: who, obj: obj, act: act, basis: basis, result: result, check: check });
  }

  /* ---------- 通用交互 ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var fn = ACT[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el, e); }
  });

  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmd(); return; }
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    if (state.view === 'overview') {
      if (e.key === '1') ACT.actGo();
      if (e.key === '2') ACT.actHover();
      if (e.key === '3') ACT.actAbort();
    }
  });

  setInterval(function () { var c = $('#clock'); if (c) c.textContent = hhmmss(); }, 1000);

  /* ---------- 启动 ---------- */
  restore();

  /* ============================================================
     03 受理队列
     ============================================================ */
  function viewAcceptance() {
    var list = pendingAcceptance();
    var cur = curAcceptance();
    var waiting = list.filter(function (o) { return o.acceptance.kind === 'later'; }).length;
    var reviewing = list.length - waiting;

    var h = '<div class="vhead"><div><h1>受理队列</h1><p>段内直接受理派单 · 段外进入等船队列并按预计驶入时刻提前唤醒重新判定 · 不满足则拒单或转人工</p></div>' +
      '<div class="vacts"><button class="btn sm" data-act="refresh">' + ic('refresh') + ' 刷新</button></div></div>';
    h += '<div class="kpis">' +
      kpi('clock', '等船队列', String(waiting), '单', '预计在时间窗内驶入，到点唤醒重新判定') +
      kpi('user', '待人工判定', String(reviewing), '单', '不会驶入或驶入时间太晚，需拒单或转人工') +
    '</div>';

    if (!list.length) {
      return h + '<div class="panel"><div class="empty" style="padding:70px 0">' + ic('check') +
        '<div>受理队列已清空<br><span class="tiny">新提交的段外订单会进入等船队列或待人工判定</span></div></div></div>';
    }

    h += '<div style="display:grid;grid-template-columns:360px minmax(0,1fr);gap:10px;min-height:0">' +
      '<div class="panel"><div class="panel-h">' + ic('list') + '等船与待判定 <span class="n">' + list.length + '</span></div>' +
        '<div class="panel-b"><div class="list">' + list.map(function (o) {
          return '<div class="li ' + (o.acceptance.kind === 'later' ? 'a' : 'r') +
            (cur && o.id === cur.id ? ' sel' : '') + '" data-act="selAcceptance" data-id="' + o.id + '">' +
            '<div class="li-t">' + ic('ship') + '<b>' + esc(o.id) + '</b>' +
              '<span class="tag ' + (o.acceptance.kind === 'later' ? 'a' : 'r') + ' sp">' +
                (o.acceptance.kind === 'later' ? '等船队列' : '待人工') + '</span></div>' +
            '<div class="li-m">' + esc(o.ship) + '<span class="dot"></span>' + esc(o.acceptance.prediction) + '</div>' +
            '<div class="li-m">' + (o.acceptance.kind === 'later'
              ? '唤醒 ' + esc(o.acceptance.wakeAt) + ' · ' + esc(o.acceptance.wakeAhead)
              : esc(o.acceptance.decision)) + '</div></div>';
        }).join('') + '</div></div></div>';

    if (cur) {
      var a = cur.acceptance;
      h += '<div class="panel"><div class="panel-h">' + ic('navigation') + '受理判定 · <b>' + esc(cur.id) + '</b>' +
        '<span class="n">' + esc(cur.ship) + '</span></div><div class="panel-b">' +
        '<div class="row"><span class="tag ' + (a.kind === 'later' ? 'a' : 'r') + '">' +
          (a.kind === 'later' ? '段外 · 预测在时间窗内驶入' : '段外 · 不会驶入或驶入过晚') + '</span>' +
          '<span class="sp tiny mono">最近判定 ' + esc(a.lastCheck) + '</span></div>' +
        '<div class="kv"><span class="k">当前船位</span><span class="v">' + esc(a.position) + '</span></div>' +
        '<div class="kv"><span class="k">预计驶入</span><span class="v"><b class="mono">' + esc(a.etaIn || '—') + '</b> · ' + esc(a.prediction) + '</span></div>' +
        '<div class="kv"><span class="k">唤醒安排</span><span class="v"><b class="mono">' + esc(a.wakeAt || '—') + '</b> · ' + esc(a.wakeAhead) + '</span></div>' +
        '<div class="kv"><span class="k">订单时间窗</span><span class="v mono">' + esc(a.window) + '</span></div>' +
        '<div class="kv"><span class="k">系统处理</span><span class="v"><b>' + esc(a.decision) + '</b></span></div>' +
        '<div class="hit ' + (a.kind === 'later' ? 'a' : 'b') + '">' + ic('info') + '<div>' + esc(a.trigger) + '</div></div>' +
        '<div class="sep"></div>' +
        '<div class="lbl">' + ic('route') + '处理动作</div>' +
        '<div class="row wrap" style="gap:7px">' +
          '<button class="btn pri" data-act="acceptanceRecheck" data-id="' + cur.id + '">' + ic('refresh') + ' 重新判定</button>' +
          (a.kind === 'review' ? '<button class="btn" data-act="acceptanceHold" data-id="' + cur.id + '">' + ic('clock') + ' 转等船队列</button>' : '') +
          '<button class="btn dgr" data-act="acceptanceReject" data-id="' + cur.id + '">' + ic('x') + ' 拒单</button>' +
        '</div>' +
        '<div class="tiny" style="color:var(--muted)">等船队列订单到唤醒时刻重新判定船位：已入段则转待派并触发调度，仍未入段则继续等待或转人工。</div>' +
        '<div class="sep"></div>' +
        '<div class="lbl">' + ic('list') + '本单记录</div>' +
        '<div class="tlx">' + cur.timeline.map(function (n) {
          return '<div class="tl-node ' + (n.s || '') + '"><b>' + esc(n.title) + '</b><span class="t">' + esc(n.t) + '</span><div class="m">' + esc(n.m) + '</div></div>';
        }).join('') + '</div>' +
      '</div></div>';
    }
    return h + '</div>';
  }

  /* ============================================================
     04 处理记录
     ============================================================ */
  function viewRecords() {
    var q = (state.auditQ || '').trim().toLowerCase();
    var list = state.audit.filter(function (r) {
      if (!q) return true;
      return (r.who + r.obj + r.act + r.basis + r.result + r.check).toLowerCase().indexOf(q) >= 0;
    });
    var toneOfRes = function (r) {
      if (/成功|通过/.test(r)) return 'g';
      if (/驳回|失败/.test(r)) return 'r';
      return 'd';
    };

    var h = '<div class="vhead"><div><h1>处理记录</h1><p>共 ' + state.audit.length + ' 条 · 人工与系统动作全程留痕，记录固化后只可追加</p></div>' +
      '<div class="vacts">' +
        '<button class="btn sm pri" data-act="expAudit">' + ic('file-text') + ' 导出 CSV</button>' +
        '<button class="btn sm" data-act="refresh">' + ic('refresh') + '</button>' +
      '</div></div>';

    h += '<div class="panel"><div class="panel-h">' + ic('file-text') + '动作留痕 <span class="n">' + list.length + '</span></div>' +
      '<div class="panel-b">' +
        '<div class="field wide" style="margin-bottom:9px">' + ic('search') +
          '<input id="auditQ" placeholder="搜操作人 / 对象 / 动作 / 依据" value="' + esc(state.auditQ) + '"></div>' +
        '<div style="border:1px solid var(--line);border-radius:8px;overflow:hidden">' +
          '<table class="tbl"><thead><tr><th>时间</th><th>操作人</th><th>对象</th><th>动作</th><th>依据</th><th>结果</th><th>复核</th></tr></thead><tbody>' +
          (list.length ? list.map(function (r) {
            return '<tr><td class="mono">' + esc(r.t) + '</td>' +
              '<td class="k">' + esc(r.who) + '</td>' +
              '<td class="mono">' + esc(r.obj) + '</td>' +
              '<td>' + esc(r.act) + '</td>' +
              '<td class="muted">' + esc(r.basis) + '</td>' +
              '<td><span class="tag ' + toneOfRes(r.result) + '">' + esc(r.result) + '</span></td>' +
              '<td class="muted">' + esc(r.check) + '</td></tr>';
          }).join('') : '<tr><td colspan="7" style="text-align:center;padding:26px 0;color:var(--faint)">没有匹配的记录</td></tr>') +
          '</tbody></table></div>' +
      '</div></div>';
    return h;
  }

  /* ============================================================
     04 历史订单
     ============================================================ */
  var STATUS_TABS = ['全部', '进行中', '异常', '待派', '等待受理', '已完成', '已取消'];
  function matchStatus(o, k) {
    if (k === '全部') return true;
    if (k === '进行中') return /会合中|巡航中|待放行|已放行|已派单|等待接收|已改派/.test(o.status);
    if (k === '异常') return !!o.exception || /异常|挂起/.test(o.status);
    if (k === '待派') return /待派|待人工派单/.test(o.status);
    if (k === '等待受理') return o.status === '等待受理';
    if (k === '已完成') return /已签收/.test(o.status);
    if (k === '已取消') return /已取消|已拒单|不予受理/.test(o.status);
    return true;
  }
  function filteredOrders() {
    var q = state.ord.q.trim().toLowerCase();
    return state.orders.filter(function (o) {
      if (!matchStatus(o, state.ord.status)) return false;
      if (state.ord.method !== 'all' && o.method !== state.ord.method) return false;
      if (state.ord.exc && !o.exception) return false;
      if (!q) return true;
      return (o.id + ' ' + o.customer + ' ' + o.mid + ' ' + o.ship + ' ' + o.drone + ' ' + o.status).toLowerCase().indexOf(q) >= 0;
    });
  }
  function methodTag(m) {
    return m === 'auto' ? '<span class="tag g">自动</span>' : m === 'manual' ? '<span class="tag v">人工</span>' : '<span class="tag b">混合</span>';
  }

  function viewOrders() {
    var list = filteredOrders();
    var per = state.ord.per;
    var pages = Math.max(1, Math.ceil(list.length / per));
    if (state.ord.page > pages) state.ord.page = pages;
    var items = list.slice((state.ord.page - 1) * per, state.ord.page * per);
    var sel = state.selOrder ? state.orders.filter(function (o) { return o.id === state.selOrder; })[0] : null;

    var counts = {};
    STATUS_TABS.forEach(function (k) {
      counts[k] = state.orders.filter(function (o) { return matchStatus(o, k); }).length;
    });

    var h = '<div class="vhead"><div><h1>历史订单</h1><p>本地演示集 ' + state.orders.length + ' 单 · 数据保留 12 个月</p></div>' +
      '<div class="vacts">' +
        '<span class="chip">' + ic('database') + ' 本地演示集 <b>' + state.orders.length + '</b> 单</span>' +
        '<button class="btn sm" data-act="colSet">' + ic('settings') + ' 列设置</button>' +
        '<button class="btn sm pri" data-act="expOrders">' + ic('file-text') + ' 导出 CSV</button>' +
        '<button class="btn sm" data-act="refresh">' + ic('refresh') + '</button>' +
      '</div></div>';

    h += '<div class="panel" style="flex:none;margin-bottom:10px"><div class="panel-b" style="padding:9px 11px;flex-direction:row;flex-wrap:wrap;align-items:center;gap:7px">' +
      '<div class="field wide">' + ic('search') + '<input id="ordQ" placeholder="搜单号 / 船舶 / 客户 / 会员号 / 机体" value="' + esc(state.ord.q) + '"></div>' +
      '<div class="seg">' + STATUS_TABS.map(function (k) {
        return '<button class="' + (state.ord.status === k ? 'on' : '') + '" data-act="ordStatus" data-k="' + k + '">' + k + ' <span class="c">' + counts[k] + '</span></button>';
      }).join('') + '</div>' +
      '<div class="seg">' +
        '<button class="' + (state.ord.method === 'all' ? 'on' : '') + '" data-act="ordMethod" data-k="all">全部</button>' +
        '<button class="' + (state.ord.method === 'auto' ? 'on' : '') + '" data-act="ordMethod" data-k="auto">自动</button>' +
        '<button class="' + (state.ord.method === 'manual' ? 'on' : '') + '" data-act="ordMethod" data-k="manual">人工</button>' +
        '<button class="' + (state.ord.method === 'mix' ? 'on' : '') + '" data-act="ordMethod" data-k="mix">混合</button>' +
      '</div>' +
      '<button class="btn sm ' + (state.ord.exc ? 'dgr' : '') + '" data-act="toggleExc">' + ic('alert') + ' 仅有异常</button>' +
      '<span class="tiny sp">命中 <b class="strong" id="ordHit">' + list.length + '</b> / ' + state.orders.length + ' 单</span>' +
    '</div></div>';

    h += '<div class="vbody"><div class="two">' +
      '<div class="panel"><div class="panel-h">' + ic('receipt') + '订单列表 <span class="n" id="ordCount">' + list.length + '</span></div>' +
        '<div class="tbl-wrap" id="ordTableWrap">' + orderTable(items) + '</div>' +
        '<div class="row" style="flex:none;padding:7px 11px;border-top:1px solid var(--line)">' +
          '<span class="tiny">显示 ' + (list.length ? (state.ord.page - 1) * per + 1 : 0) + '–' + Math.min(state.ord.page * per, list.length) + ' / 共 ' + list.length + ' 单</span>' +
          '<div class="row sp" style="gap:5px">' +
            '<button class="btn sm" data-act="ordPage" data-p="' + Math.max(1, state.ord.page - 1) + '"' + (state.ord.page === 1 ? ' disabled' : '') + '>' + ic('chevron-left') + '</button>' +
            '<span class="tiny mono">' + state.ord.page + ' / ' + pages + '</span>' +
            '<button class="btn sm" data-act="ordPage" data-p="' + Math.min(pages, state.ord.page + 1) + '"' + (state.ord.page === pages ? ' disabled' : '') + '>' + ic('chevron-right') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="drawer">' + orderDrawer(sel) + '</div>' +
    '</div></div>';
    return h;
  }

  function orderTable(items) {
    if (!items.length) return '<div class="empty">' + ic('search') + '<div>没有命中任何订单<br><span class="tiny">换个关键词，或清空筛选条件</span></div></div>';
    var h = '<table class="tbl"><thead><tr><th>单号</th><th>客户 · 船舶</th><th>状态</th><th>机体</th><th>ETA / SLA</th><th>处理方式</th><th>操作人</th><th>记录</th></tr></thead><tbody>';
    items.forEach(function (o) {
      h += '<tr class="click' + (o.id === state.selOrder ? ' sel' : '') + '" data-act="openOrder" data-id="' + o.id + '">' +
        '<td class="k">' + esc(o.id) + '<span class="row2 mono">' + esc(o.created) + ' 创建</span></td>' +
        '<td>' + esc(o.customer) + ' <span class="muted">' + esc(o.mid) + '</span><span class="row2">' + esc(o.ship) + ' · ' + esc(o.weight) + '</span></td>' +
        '<td><span class="tag ' + toneOf(o.status) + '">' + esc(o.status) + '</span></td>' +
        '<td class="mono">' + esc(o.drone) + '</td>' +
        '<td class="mono">' + esc(o.eta) + '<span class="row2">' + esc(o.sla) + '</span></td>' +
        '<td>' + methodTag(o.method) + '</td>' +
        '<td>' + esc(o.handlers) + '</td>' +
        '<td class="mono">' + o.records + '</td></tr>';
    });
    return h + '</tbody></table>';
  }

  function orderDrawer(o) {
    if (!o) {
      return '<div class="drawer-empty">' + ic('receipt') + '<div>从左侧选择一单<br>查看完整生命周期与处置记录</div></div>';
    }
    var h = '<div class="drawer-h"><span class="strong">' + esc(o.id) + '</span>' +
      '<span class="tag ' + toneOf(o.status) + '">' + esc(o.status) + '</span>' +
      '<span class="row sp" style="gap:5px">' +
        '<button class="btn sm" data-act="copyId" data-id="' + o.id + '">' + ic('file-text') + ' 复制</button>' +
        '<button class="btn sm" data-act="closeOrder">' + ic('x') + '</button>' +
      '</span></div>';
    h += '<div class="drawer-b">' +
      '<div class="row"><div class="avatar">' + esc(o.customer.slice(0, 1)) + '</div>' +
        '<div><div style="font-size:11.5px" class="strong">' + esc(o.customer) + ' <span class="muted">' + esc(o.mid) + '</span></div>' +
        '<div class="tiny">' + esc(o.ship) + ' · ' + esc(o.weight) + ' · ' + (o.method === 'auto' ? '系统自动' : o.method === 'manual' ? '人工处理' : '自动 + 人工') + '</div></div>' +
        '<span class="tag d sp">' + o.records + ' 条记录</span></div>' +
      '<div class="sep"></div>';
    /* 地图：已完成订单不显示 */
    var isDone = /已签收|已完成/.test(o.status);
    if (!isDone) {
      var droneId = o.drone;
      h +=
        '<div class="lbl">' + ic('crosshair') + '任务地图 · <span class="mono">' + esc(droneId) + '</span> → ' + esc(o.ship) + '</div>' +
        '<div style="border-radius:10px;overflow:hidden;border:1px solid var(--rule);background:#0A1620;margin-bottom:8px">' +
          mapSVGFocus(droneId, o) +
        '</div>' +
        '<div class="row tiny sp" style="color:var(--muted);margin-bottom:4px"><span class="mono">ETA ' + esc(o.eta) + '</span><span class="mono">·</span><span class="mono">SLA ' + esc(o.sla) + '</span></div>' +
        '<div class="sep"></div>';
    }
    h +=
      '<div class="lbl">' + ic('route') + '生命周期<span class="sp mono tiny">' + o.timeline.length + ' 节点</span></div>' +
      '<div class="tlx">' + o.timeline.map(function (n) {
        return '<div class="tl-node ' + (n.s || '') + '"><b>' + esc(n.title) + '</b><span class="t">' + esc(n.t) + '</span><div class="m">' + esc(n.m) + '</div></div>';
      }).join('') + '</div>' +
      '<div class="sep"></div>' +
      '<div class="lbl">' + ic('list') + '处置记录</div>' +
      '<div style="border:1px solid var(--line);border-radius:8px;overflow:hidden"><table class="tbl">' +
        '<thead><tr><th>时间</th><th>人</th><th>动作</th><th>依据</th></tr></thead><tbody>' +
        o.notes.map(function (n) {
          return '<tr><td class="mono">' + esc(n.t) + '</td><td class="k">' + esc(n.who) + '</td><td>' + esc(n.act) + '</td><td><span class="tag d">' + esc(n.tag) + '</span></td></tr>';
        }).join('') +
        '</tbody></table></div>' +
      '<div class="lbl">' + ic('camera') + '证据</div>' +
      '<div class="row wrap">' +
        ['起飞前', '锁扣', '降落区', '签收'].map(function (t) {
          return '<div style="width:70px;height:52px;border:1px solid var(--rule);border-radius:7px;display:grid;place-items:center;gap:2px;color:var(--faint);font-size:11px;background:var(--bg-3)">' + ic('camera') + '<span>' + t + '</span></div>';
        }).join('') +
      '</div>' +
      '<div class="hit b">' + ic('info') + '<div>记录已固化：后续任何修改都以「追加」写入，原始记录不可覆盖。</div></div>' +
      '<div class="row" style="gap:6px"><button class="btn full" data-act="expSingle">' + ic('file-text') + ' 单票报告</button>' +
        '<button class="btn full" data-act="todo">' + ic('eye') + ' 全屏</button></div>' +
    '</div>';
    return h;
  }

  /* 只重绘表格，避免搜索框失焦 */
  function updateOrderList() {
    var list = filteredOrders();
    var per = state.ord.per;
    var pages = Math.max(1, Math.ceil(list.length / per));
    if (state.ord.page > pages) state.ord.page = pages;
    var items = list.slice((state.ord.page - 1) * per, state.ord.page * per);
    var wrap = $('#ordTableWrap');
    if (wrap) wrap.innerHTML = orderTable(items);
    var c = $('#ordCount'); if (c) c.textContent = list.length;
    var hit = $('#ordHit'); if (hit) hit.textContent = list.length;
  }

  /* ---------- 命令面板 ---------- */
  function openCmd() {
    openModal({
      title: '搜索订单', icon: 'search', width: 620,
      body: '<div class="cmd"><div class="field">' + ic('search') + '<input id="cmdQ" placeholder="输入单号 / 客户 / 船舶 / 会员号"></div>' +
        '<div class="cmd-list" id="cmdList">' + cmdItems('') + '</div></div>',
      footer: '<div class="tiny" style="width:100%;text-align:left">↑↓ 可点选 · Enter 打开 · Esc 关闭　<i>（演示：仅前端检索）</i></div>'
    });
    setTimeout(function () { var q = $('#cmdQ'); if (q) q.focus(); }, 50);
  }
  function cmdItems(q) {
    q = (q || '').trim().toLowerCase();
    var list = state.orders.filter(function (o) {
      return !q || (o.id + o.customer + o.ship + o.mid).toLowerCase().indexOf(q) >= 0;
    }).slice(0, 8);
    if (!list.length) return '<div class="empty">' + ic('search') + '<div>没有匹配的订单</div></div>';
    return list.map(function (o) {
      return '<div class="cmd-item" data-act="cmdPick" data-id="' + o.id + '">' + ic('receipt') +
        '<span class="mono">' + esc(o.id) + '</span><span>' + esc(o.customer) + ' · ' + esc(o.ship) + '</span>' +
        '<span class="m">' + esc(o.status) + '</span></div>';
    }).join('');
  }

  document.addEventListener('input', function (e) {
    var id = e.target.id;
    if (id === 'ordQ') { state.ord.q = e.target.value; state.ord.page = 1; updateOrderList(); }
    if (id === 'flowQ') { state.flowQ = e.target.value; var v = $('#view'); if (v) { var top = v.scrollTop; renderView(); v.scrollTop = top; var f = $('#flowQ'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } } }
    if (id === 'alertNote') { state.alertDraft.note = e.target.value; }
    if (id === 'auditQ') { state.auditQ = e.target.value; var vv = $('#view'); if (vv) { var t = vv.scrollTop; renderView(); vv.scrollTop = t; var a = $('#auditQ'); if (a) { a.focus(); a.setSelectionRange(a.value.length, a.value.length); } } }
    if (id === 'cmdQ') { var l = $('#cmdList'); if (l) l.innerHTML = cmdItems(e.target.value); }
  });

  ACT.cmdPick = function (el) {
    closeModal();
    state.view = 'orders';
    state.selOrder = el.dataset.id;
    state.ord.q = '';
    state.ord.status = '全部';
    state.ord.page = 1;
    render();
    ok('已定位订单', el.dataset.id + ' 已在台账中打开。');
  };

  /*PART2*/
  (function gate() {
    if (location.protocol === 'file:') return;
    var s = null;
    try { s = JSON.parse(localStorage.getItem('aerodrop-session') || 'null'); } catch (e) { s = null; }
    if (!s || !s.name) { location.replace('../login.html'); return; }
    state.me.name = s.name;
  })();

  var __v = (location.hash || '').replace('#', '');
  if (__v && /overview|alerts|dispatch|release|orders/.test(__v)) state.view = __v;
  render();
})();
