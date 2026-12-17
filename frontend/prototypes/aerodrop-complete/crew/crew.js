/* ============================================================
   AeroDrop 船员端 · 下单 + 收货
   流程：确认船舶信息 → 确认当前位置 → 下单 → 到货收货验签
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ic = function (n, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '"><use href="#i-' + n + '"/></svg>'; };
  var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
  var now = function () { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  var nowSec = function () { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- 状态 ---------- */
  var S = {
    view: 'vessel',
    vessel: {
      name: '海悦 3 号',
      mmsi: '413 682 940',
      imo: '',
      port: '',
      type: '工程补给船',
      model: '',
      call: '',
      len: '32.5 m',
      gt: '186 t',
      deck: '6 × 5 m',
      draft: '2.4 m',
      pos: { lat: '22°31.482′ N', lon: '113°52.104′ E', anchor: '锚位 A2', acc: '±3 m' },
      locAt: '23:12:40',
      head: '锚泊 · 0.0 kn',
      okInfo: false,
      okLoc: false,
      okDeck: false
    },
    form: { cat: '应急药具', item: '', qty: '1', note: '' },
    me: { name: '王海生', role: '甲板手 · 夜班', phone: '138 0013 8821', crew: '甲板 4 人 · 夜班' },
    orders: [
      { id: 'AD-24118', time: '今日 23:10', content: '应急药品 · 碘伏棉棒', status: '即将到货', signer: '—', receipt: '—', cat: '应急药具', weight: '调度核定 5 kg', eta: '00:48', arrived: true },
      { id: 'AD-24121', time: '今日 22:40', content: '米面粮油 · 大米 10 kg', status: '等待受理', signer: '—', receipt: '—', cat: '生活用品', weight: '调度核定中', eta: '预计 18 分钟入段', arrived: false,
        acceptance: { kind: 'later', title: '尚在段外 · 预测会驶入', prediction: '预计 18 分钟后驶入（23:05）', window: '在订单时间窗 45 分钟内', etaIn: '23:05', wakeAt: '23:02', trigger: '受理，进入等船队列；按预计驶入时刻提前唤醒，届时重新判定' } },
      { id: 'AD-24119', time: '昨日 22:20', content: '生活用品 · 洗衣液 2 桶', status: '已拒单', signer: '—', receipt: '—', cat: '生活用品', weight: '—', eta: '已拒单', arrived: false,
        acceptance: { kind: 'review', title: '不会驶入服务航段', prediction: '预测不会驶入服务航段', window: '不在订单时间窗内', etaIn: '—', wakeAt: '—', trigger: '拒单或转人工，并说明原因' },
        rejectReason: '船位不在服务航段，且 45 分钟内不会驶入；建议驿站自取或等下次靠泊后再下单。' },
      { id: 'AD-24102', time: '昨日 21:48', content: '医用纱布 · 2 包', status: '已签收', signer: '王海生', receipt: 'RC-24102-01', cat: '应急药具', weight: '3 kg', eta: '已完成', arrived: false },
      { id: 'AD-24096', time: '昨日 18:20', content: '饮用水 · 550 ml × 12', status: '已签收', signer: '王海生', receipt: 'RC-24096-01', cat: '饮用水与食品', weight: '8 kg', eta: '已完成', arrived: false },
      { id: 'AD-24088', time: '前日 20:05', content: '方便食品 · 自热米饭', status: '已签收', signer: '王海生', receipt: 'RC-24088-01', cat: '饮用水与食品', weight: '8 kg', eta: '已完成', arrived: false }
    ],
    selected: 'AD-24118',
    oTab: 'active',
    verify: { pkg: false, count: false, right: false },
    photos: { deck: false, goods: false },
    signed: false,
    issueType: null,
    issuePhotos: 0,
    tickets: [
      { id: 'TK-7712', type: '服务问题', time: '昨日 22:31', status: '已闭环', order: 'AD-24102' }
    ]
  };

  /* 大类口径：GB/T 38565-2020 + 江西省家庭应急物资储备建议清单（基础版 4 大类 / 扩充版 5 大类 66 种） */
  var CATS = [
    { k: '饮用水与食品', code: 'GB/T 1100000', desc: '饮用水 1100401、即食食品、方便食品' },
    { k: '生活用品', code: 'GB/T 1000000', desc: '米面粮油、蔬菜水果、日用品' },
    { k: '应急工具', code: 'GB/T 2000000', desc: '照明、破拆、逃生、通信等工具' },
    { k: '应急药具', code: 'GB/T 2030000', desc: '医疗及防疫设备、常用应急药品' },
    { k: '贵重物品与文件', code: '需单独确认', desc: '证照、合同、现金等价物' }
  ];

  /* 附近船舶：终端定位推荐，船员可改选（定位只作推荐，不作为绑船依据） */
  var NEARBY = [
    { name: '海悦 3 号', mmsi: '413 682 940', type: '工程补给船', dist: '0.0 km', head: '锚泊 · 0.0 kn', anchor: '锚位 A2', lat: '22°31.482′ N', lon: '113°52.104′ E', auto: true },
    { name: '赣江货 188', mmsi: '413 860 188', type: '干散货船', dist: '0.2 km', head: '航向 31° · 1.2 kn', anchor: '锚位 A3', lat: '22°31.561′ N', lon: '113°52.238′ E' },
    { name: '赣江货 206', mmsi: '413 860 206', type: '干散货船', dist: '0.6 km', head: '航向 28° · 0.8 kn', anchor: '锚位 B1', lat: '22°31.704′ N', lon: '113°52.402′ E' },
    { name: '赣江油 032', mmsi: '413 860 032', type: '油船', dist: '1.1 km', head: '锚泊 · 0.0 kn', anchor: '锚位 B2', lat: '22°32.011′ N', lon: '113°52.655′ E' }
  ];

  /* ---------- 受理预判 ---------- */
  function acceptanceFor(vessel) {
    var mmsi = String(vessel && vessel.mmsi || vessel || '').replace(/\D/g, '');
    if (mmsi === '413682940') {
      return {
        kind: 'now',
        title: '已在服务航段内',
        tone: 'g',
        line: '当前船位已在服务航段 · 在订单时间窗内，提交后立即受理并调度。',
        prediction: '当前已在服务航段',
        window: '在订单时间窗内',
        etaIn: '即刻',
        wakeAt: '—',
        trigger: '受理并触发调度'
      };
    }
    if (mmsi === '413860188') {
      return {
        kind: 'later',
        title: '尚在段外 · 预测会驶入',
        tone: 'a',
        line: '当前船位在服务航段外 · 预计 23:05 驶入，在订单时间窗内，进入等船队列，23:02 唤醒后重新判定。',
        prediction: '预计 18 分钟后驶入（23:05）',
        window: '在订单时间窗 45 分钟内',
        etaIn: '23:05',
        wakeAt: '23:02',
        trigger: '受理，进入等船队列；按预计驶入时刻提前 3 分钟唤醒，届时重新判定'
      };
    }
    if (mmsi === '413860206') {
      return {
        kind: 'review',
        title: '驶入时间太晚',
        tone: 'r',
        line: '当前船位在服务航段外 · 预计 00:24 驶入，晚于订单时间窗，需人工判定。',
        prediction: '预计 95 分钟后驶入（00:24）',
        window: '晚于订单时间窗 45 分钟',
        etaIn: '00:24',
        wakeAt: '—',
        trigger: '拒单或转人工，并说明原因'
      };
    }
    return {
      kind: 'review',
      title: '不会驶入服务航段',
      tone: 'r',
      line: '当前船位在服务航段外 · 预测不会驶入，需人工判定。',
      prediction: '预测不会驶入服务航段',
      window: '不在订单时间窗内',
      etaIn: '—',
      wakeAt: '—',
      trigger: '拒单或转人工，并说明原因'
    };
  }
  function acceptanceCard(a, current) {
    var toneClass = a.tone === 'a' ? ' warn' : a.tone === 'r' ? ' danger' : '';
    var label = a.kind === 'now' ? '立即受理' : a.kind === 'later' ? '等船队列' : '待人工判定';
    return '<div class="callout' + toneClass + '">' +
      ic(a.kind === 'now' ? 'check' : a.kind === 'later' ? 'clock' : 'alert') +
      '<div style="flex:1;min-width:0"><div class="row" style="gap:8px;align-items:flex-start">' +
        '<b>' + (current ? '当前受理预判' : '受理预判') + '</b><span class="sp"></span>' +
        '<span class="tag ' + a.tone + '">' + label + '</span></div>' +
      '<div>' + esc(a.line) + '</div></div></div>';
  }

  /* ---------- Toast / Modal ---------- */
  function toast(kind, title, msg) {
    var map = { ok: 'check', err: 'x', pend: 'clock', info: 'info' };
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.innerHTML = ic(map[kind] || 'info') +
      '<div><div class="tt">' + esc(title) + '</div>' + (msg ? '<div class="tm">' + esc(msg) + '</div>' : '') + '</div>';
    $('#toasts').appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 220); }, 3400);
  }
  function modal(title, body, actions, icon) {
    closeModal();
    var mask = document.createElement('div');
    mask.className = 'mask';
    mask.innerHTML = '<div class="modal">' +
      '<div class="modal-h">' + ic(icon || 'info') + '<span>' + esc(title) + '</span></div>' +
      '<div class="modal-b">' + body + '</div>' +
      '<div class="modal-f">' + actions + '</div></div>';
    mask.addEventListener('click', function (e) { if (e.target === mask) closeModal(); });
    $('#modalRoot').appendChild(mask);
  }
  function closeModal() { $('#modalRoot').innerHTML = ''; }

  /* ---------- 时钟 ---------- */
  setInterval(function () { $('#clock').textContent = nowSec(); }, 1000);

  /* ---------- 渲染 ---------- */
  function render() {
    $('#view').innerHTML =
      S.view === 'vessel' ? vessel() :
      S.view === 'order' ? orderForm() :
      S.view === 'orders' ? orders() :
      S.view === 'receive' ? receive() : help();
    $('#view').scrollTop = 0;
    var av = $('#meAv'), nm = $('#meName'), rl = $('#meRole');
    if (av) av.textContent = S.me.name.charAt(0);
    if (nm) nm.textContent = S.me.name;
    if (rl) rl.textContent = S.me.role;
  }

  /* ---------- 1 我的船舶 ---------- */
  function vessel() {
    var v = S.vessel;
    var ready = v.okInfo && v.okLoc && v.okDeck;
    var ck = function (k, title, hint) {
      var on = v[k];
      return '<div class="ck' + (on ? ' on' : '') + '" data-act="vck" data-k="' + k + '">' +
        '<span class="box">' + ic('check') + '</span>' +
        '<span><b>' + title + '</b><span class="hint">' + hint + '</span></span>' +
        '<span class="m">' + (on ? '已确认' : '待确认') + '</span></div>';
    };
    var row = function (k, label, val) {
      var empty = !val;
      return '<div class="info-row"><span class="k">' + label + '</span>' +
        '<span class="v' + (empty ? ' todo' : '') + '">' + (empty ? '' : esc(val)) + '</span>' +
        (empty ? '<span class="sp"><button class="btn sm ghost" data-act="edit">' + ic('plus') + '补充</button></span>' : '') +
        '</div>';
    };

    return '' +
      '<div class="vhead">' +
        '<div><h1>我的船舶</h1><p>先核对船档与当前位置，确认后才能下单</p></div>' +
        '<div class="vacts">' +
          '<button class="btn" data-act="edit">' + ic('settings') + '完善船舶资料</button>' +
        '</div>' +
      '</div>' +

      '<div class="vessel-grid">' +
        '<div class="card">' +
          '<div class="card-h">' + ic('ship') + '<h2>船舶档案</h2></div>' +
          '<div class="card-b">' +
            '<div class="info-grid">' +
              row('name', '船名', v.name) + row('mmsi', '目标船 MMSI', v.mmsi) +
              row('imo', 'IMO 编号', v.imo) + row('len', '船长（总长）', v.len) +
              row('type', '船舶类型', v.type) + row('port', '船籍港', v.port) +
              row('model', '船型 / 型号', v.model) + row('call', '呼号', v.call) +
              row('draft', '吃水', v.draft) + row('deck', '可用甲板', v.deck) +
              row('aisAcc', 'AIS 位置精度', '±2.1 m / ±3.0 m') +
              row('predErr', '预测误差分布', '') +
            '</div>' +
            '<div class="callout">' + ic('info') +
              '<div>型号、呼号等字段先留空，后续可在「完善船舶资料」里补齐；补齐后会自动同步给调度，用于载重与降落区计算。</div></div>' +
          '</div>' +
        '</div>' +

        '<div class="card">' +
          '<div class="card-h">' + ic('navigation') + '<h2>附近船舶</h2><span class="sp"></span>' +
            '<span class="small faint">定位推荐 · 演示数据</span></div>' +
          '<div class="rows">' +
            NEARBY.map(function (n) {
              var isCur = n.mmsi === v.mmsi;
              return '<div class="row-item">' +
                '<div class="main"><div class="t">' + n.name + '</div>' +
                  '<div class="s mono">MMSI ' + n.mmsi + ' · 距 ' + n.dist + ' · ' + n.head + '</div></div>' +
                '<div class="r row" style="gap:6px">' +
                  (isCur ? '<span class="tag g">当前船</span>' : (n.auto ? '<span class="tag b">自动定位</span>' : '<span class="tag">推荐</span>')) +
                  '<button class="btn sm' + (isCur ? '' : ' pri') + '" data-act="pick-ship" data-k="' + n.mmsi + '">' +
                    (isCur ? '当前船' : '选用') + '</button>' +
                '</div></div>';
            }).join('') +
            '<div class="row-item"><div class="main"><div class="t">定位不准 / 不在列表</div>' +
              '<div class="s">手动输入船名或 MMSI，覆盖定位推荐</div></div>' +
              '<div class="r"><button class="btn sm" data-act="manual-ship">' + ic('plus') + '手动录入</button></div></div>' +
          '</div>' +
          '<div class="card-b" style="padding-top:0">' +
            '<div class="small faint">定位只作推荐，不作为绑船依据；并靠多船、代班跨船时可能指错，请由船员本人确认。</div>' +
          '</div>' +
        '</div>' +

        '<div class="stack">' +
          '<div class="card">' +
            '<div class="card-h">' + ic('map-pin') + '<h2>当前位置</h2></div>' +
            '<div class="card-b loc-row">' +
              '<div class="loc-box">' +
                '<div class="row"><span class="loc-tag"><span class="led"></span>定位有效</span>' +
                  '<span class="sp small mono faint">' + v.locAt + ' 更新</span></div>' +
                '<div class="loc-coord">' + v.pos.lat + '　' + v.pos.lon + '</div>' +
                '<div class="loc-meta">' + v.pos.anchor + ' · 精度 ' + v.pos.acc + ' · AIS + 船端 GNSS</div>' +
                '<div class="loc-meta" style="margin-top:4px">AIS 动态：' + v.head + ' · 报文 ' + v.locAt + '</div>' +
                '<div class="row" style="margin-top:12px;gap:8px">' +
                  '<button class="btn sm" data-act="reloc">' + ic('refresh') + '刷新定位</button>' +
                  '<button class="btn sm" data-act="map">' + ic('map-pin') + '在地图查看</button>' +
                '</div>' +
                '<div style="margin-top:12px">' + acceptanceCard(acceptanceFor(v), false) + '</div>' +
              '</div>' +
              '<div class="loc-side">' +
                '<div class="check">' +
                  ck('okInfo', '船舶信息与实际一致', '船名、MMSI、甲板尺寸无误') +
                  ck('okLoc', '当前位置已确认', '与实际锚泊位置一致') +
                  ck('okDeck', '甲板可安全接收', '无吊装作业、无人员停留') +
                '</div>' +
                '<button class="btn ' + (ready ? 'pri' : '') + ' full lg" data-act="go-order" ' + (ready ? '' : 'disabled') + '>' +
                  ic('plus') + (ready ? '确认无误 · 去下单' : '完成 3 项确认后可下单') + '</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- 2 下单 ---------- */
  function orderForm() {
    var f = S.form, v = S.vessel;
    var confirmed = v.okInfo && v.okLoc && v.okDeck;
    var curCat = CATS.filter(function (c) { return c.k === f.cat; })[0] || CATS[0];
    var catSeg = '<div class="seg" style="width:100%;flex-wrap:wrap">' + CATS.map(function (c) {
      return '<button class="' + (f.cat === c.k ? 'on' : '') + '" data-act="pick" data-f="cat" data-k="' + c.k + '" style="flex:1 0 30%">' + c.k + '</button>';
    }).join('') + '</div>';
    return '' +
      '<div class="order-wrap">' +
      '<div class="vhead">' +
        '<div><h1>下单</h1><p>取货点 内港驿站 A2 · 送达 ' + v.name + ' （' + v.pos.anchor + '）</p></div>' +
        '<div class="vacts"><span class="tag ' + (confirmed ? 'g' : 'r') + '">' + (confirmed ? '位置已确认' : '位置未确认') + '</span></div>' +
      '</div>' +

      (!confirmed
        ? '<div class="banner" style="margin:0 0 16px">' + ic('alert') +
          '<span>船舶信息与当前位置还没确认，确认后才能提交订单。</span>' +
          '<button class="btn sm pri" data-act="go-vessel">去确认</button></div>'
        : '') +

      '<div style="margin:0 0 16px">' + acceptanceCard(acceptanceFor(v), true) + '</div>' +

      '<div class="grid2 order-grid">' +
        '<div class="card">' +
          '<div class="card-h">' + ic('package') + '<h2>货物信息</h2></div>' +
          '<div class="card-b" style="padding:2px 18px 14px">' +
            '<div class="frow"><span class="fl">大类<span class="req">*</span></span>' +
              '<div class="fc">' + catSeg + '<div class="small faint">' + curCat.code + ' · ' + curCat.desc + '</div></div></div>' +
            '<div class="frow"><span class="fl">具体物品<span class="req">*</span></span>' +
              '<div class="fc"><div class="field">' + ic('package') + '<input id="fItem" value="' + esc(f.item) + '" placeholder="碘伏棉棒 20 支 / 矿泉水 550 ml × 12" /></div>' +
              '<div class="small faint">按实际填写，可写规格与数量</div></div></div>' +
            '<div class="frow"><span class="fl">件数</span>' +
              '<div class="fc"><div class="field" style="max-width:160px">' + ic('layers') + '<input id="fQty" value="' + esc(f.qty) + '" inputmode="numeric" /></div></div></div>' +
            '<div class="frow"><span class="fl">备注</span>' +
              '<div class="fc"><textarea class="note" id="fNote" placeholder="例如：请送到左舷，甲板灯已开；药品请勿倒置">' + esc(f.note) + '</textarea></div></div>' +
            '<button class="btn pri full lg" style="margin-top:14px" data-act="submit-order" ' + (confirmed ? '' : 'disabled') + '>' +
              ic('send') + (confirmed ? '提交订单' : '先确认船舶与位置') + '</button>' +
            '<div class="small faint" style="text-align:center;margin-top:9px">下单后调度分配机体与航线；起飞、接近、投放三个节点会推送到「我的订单」</div>' +
          '</div>' +
        '</div>' +

        '<div class="card">' +
          '<div class="card-h">' + ic('ship') + '<h2>送达信息</h2><span class="sp"></span>' +
            '<button class="btn sm ghost" data-act="go-vessel">' + ic('settings') + '核对</button></div>' +
          '<div class="card-b stack">' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">送达船</span><b>' + v.name + '</b></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">锚位</span><span class="mono">' + v.pos.anchor + '</span></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">坐标</span><span class="mono small">' + v.pos.lat + '</span></div>' +
            '<div class="hr"></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">取货点</span><b>内港驿站 A2</b></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">重量</span><span>由调度台核定</span></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">预计飞行</span><span>8–12 分钟</span></div>' +
            '<div class="hr"></div>' +
            '<div class="small faint">重量由驿站过磅后回显在本单；船员无需填写。</div>' +
            '<button class="btn full" data-act="map" style="margin-top:4px">' + ic('map-pin') + '查看船位与相对位置</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '</div>';
  }

  /* ---------- 3 我的订单 ---------- */
  var ACTIVE = ['等待受理', '待调度', '即将到货', '已投放'];
  function isActive(o) { return ACTIVE.indexOf(o.status) > -1; }
  function orderTags(o) {
    var tone = o.status === '已签收' ? 'g' : o.status === '即将到货' || o.status === '等待受理' ? 'a' : o.status === '已退回' || o.status === '已拒单' ? 'r' : 'd';
    return '<span class="tag ' + tone + '">' + esc(o.status) + '</span>';
  }

  function orders() {
    var activeList = S.orders.filter(isActive);
    var histList = S.orders.filter(function (o) { return !isActive(o); });
    var list = S.oTab === 'active' ? activeList : histList;
    var o = list.filter(function (x) { return x.id === S.selected; })[0] || list[0] || null;
    var emptyRow = '<div class="empty">' + ic(S.oTab === 'active' ? 'drone' : 'receipt') +
      (S.oTab === 'active' ? '当前没有配送中的订单' : '还没有历史订单') + '</div>';
    var waitingAcceptance = o && o.status === '等待受理';
    var waitingDispatch = o && o.status === '待调度';
    var noDispatch = o && (waitingAcceptance || waitingDispatch || o.status === '已取消');
    var acc = o && o.acceptance;
    var acceptanceResult = !acc ? '' : o.status === '已取消' ? '订单已取消 · 未触发调度' : waitingAcceptance
      ? (acc.kind === 'later' ? '等待入段后自动调度 · 未分配无人机' : '等待人工复核 · 未分配无人机')
      : acc.kind === 'now' ? '已受理 · 立即触发调度'
      : '未受理 · ' + (acc.kind === 'later' ? '等待入段后自动调度' : '需人工复核');
    var dispatchText = !o ? '' : waitingAcceptance ? '未开始 · 未分配无人机'
      : o.status === '已取消' ? '已取消 · 未分配无人机'
      : waitingDispatch ? (acc && acc.kind === 'now' ? '已触发调度 · 等待分配机体' : '等待分配机体')
      : 'D-07 · 航线已生成';

    var detail = o ? (
      '<div class="card panel-detail">' +
        '<div class="card-h">' + ic('package') + '<h2>' + o.id + '</h2><span class="sp"></span>' +
          orderTags(o) + '</div>' +
        '<div class="card-b stack">' +
          '<div class="dinfo">' +
            '<div class="row small full" style="justify-content:space-between"><span class="muted">内容</span><b>' + esc(o.content) + '</b></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">品类</span><span>' + (o.cat || '—') + '</span></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">送达船</span><span>' + (o.ship || '海悦 3 号') + '</span></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">重量</span><span class="mono">' + (o.weight || '调度台核定中') + '</span></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">签收人</span><span>' + o.signer + '</span></div>' +
            '<div class="row small" style="justify-content:space-between"><span class="muted">凭证</span><span class="mono">' + o.receipt + '</span></div>' +
          '</div>' +
          (o.rejectReason ? '<div class="callout danger" style="padding:10px 12px">' + ic('x') + '<div><b>拒单原因</b><div class="small" style="margin-top:2px">' + esc(o.rejectReason) + '</div></div></div>' : '') +
          (o.edited ? '<div class="small faint">最近修改 ' + o.edited + '（船员改单）</div>' : '') +
          (o.feedback ? '<div class="callout" style="padding:10px 12px">' + ic('message-circle') + '<div><b>售后反馈 · ' + esc(o.feedback.type) + '</b><div class="small" style="margin-top:2px">' + esc(o.feedback.note) + '</div><div class="small faint" style="margin-top:4px">' + o.feedback.time + ' 已提交 · 调度处理中</div></div></div>' : '') +
          '<div class="hr"></div>' +
          '<div class="tl">' +
            '<div class="tl-item done"><b>已下单</b><span class="tm">' + o.time.replace('今日 ', '') + '</span><div>取货点 内港驿站 A2</div></div>' +
            (acc ? '<div class="tl-item ' + (waitingAcceptance ? 'now' : 'done') + '"><b>受理预判 · ' + esc(acc.title) + '</b><div>' + esc(acc.prediction) + ' · ' + esc(acceptanceResult) + '</div></div>' : '') +
            (acc && acc.kind === 'later' && waitingAcceptance ? '<div class="tl-item"><b>等船队列 · ' + esc(acc.wakeAt) + ' 唤醒</b><div>按预计驶入时刻提前唤醒，届时重新判定</div></div>' : '') +
            '<div class="tl-item ' + (waitingAcceptance || o.status === '已取消' ? '' : waitingDispatch ? 'now' : 'done') + '"><b>调度分配</b><div>' + dispatchText + '</div></div>' +
            '<div class="tl-item ' + (o.arrived ? (o.status === '已签收' ? 'done' : 'now') : '') + '"><b>抵达并投放</b><div>' + (o.arrived ? '左舷 A 区 · 触地释放' : (noDispatch ? '未开始' : '已投放')) + '</div></div>' +
            '<div class="tl-item ' + (o.status === '已签收' ? 'done' : '') + '"><b>签收</b><div>' + (o.status === '已签收' ? o.signer + ' · ' + o.receipt : '待收货') + '</div></div>' +
          '</div>' +
          ((isActive(o) && !waitingAcceptance) || o.status === '即将到货' || o.status === '已投放'
            ? '<div class="row" style="gap:8px">' +
              (isActive(o) ? '<button class="btn" style="flex:1" data-act="map">' + ic('navigation') + '相对位置</button>' : '') +
              (o.status === '即将到货' || o.status === '已投放'
                ? '<button class="btn pri" style="flex:1" data-act="go-receive">' + ic('check') + '去收货验签</button>' : '') +
              '</div>'
            : '') +
          (isActive(o)
            ? '<div class="row" style="gap:8px">' +
              '<button class="btn sm" style="flex:1" data-act="edit-order">' + ic('settings') + '修改订单</button>' +
              '<button class="btn sm dgr" style="flex:1" data-act="cancel-order">' + ic('x') + '取消订单</button></div>'
            : '') +
          (!isActive(o)
            ? '<button class="btn sm full" data-act="feedback">' + ic('message-circle') + (o.feedback ? '修改售后反馈' : '售后反馈') + '</button>' : '') +
          (o.status === '已签收' ? '<button class="btn sm full" data-act="receipt">' + ic('file-text') + '导出本单凭证</button>' : '') +
        '</div>' +
      '</div>'
    ) : (
      '<div class="card panel-detail"><div class="empty">' + ic('package') + '选择左侧订单查看详情</div></div>'
    );

    return '' +
      '<div class="vhead">' +
        '<div><h1>我的订单</h1><p>进行中 ' + activeList.length + ' 单 · 历史 ' + histList.length + ' 单</p></div>' +
        '<div class="vacts">' +
          (S.oTab === 'active' && activeList.length ? '<button class="btn" data-act="map">' + ic('map-pin') + '查看位置</button>' : '') +
          '<button class="btn" data-act="export">' + ic('file-text') + '导出记录</button>' +
        '</div>' +
      '</div>' +
      (S.oTab === 'active' && S.orders.some(function (x) { return x.status === '即将到货'; })
        ? '<div class="banner" style="margin:0 0 10px;background:var(--blue-soft);border-color:var(--blue-line);color:#0B4C8C">' +
          ic('package') + '<span><b>有货已到，待验签</b></span>' +
          '<button class="btn sm pri" data-act="go-receive">去验签</button></div>'
        : '') +
      '<div class="grid2 orders-grid" style="grid-template-columns:minmax(0,1fr) 420px">' +
        '<div class="card">' +
          '<div class="card-h">' + ic('receipt') +
            '<div class="seg">' +
              '<button class="' + (S.oTab === 'active' ? 'on' : '') + '" data-act="otab" data-k="active">进行中 ' + activeList.length + '</button>' +
              '<button class="' + (S.oTab === 'history' ? 'on' : '') + '" data-act="otab" data-k="history">历史 ' + histList.length + '</button>' +
            '</div>' +
            '<span class="sp"></span></div>' +
          (list.length ?
          '<div class="tbl-wrap" style="max-height:560px">' +
            '<table class="tbl"><thead><tr><th>单号</th><th>时间</th><th>内容</th><th>状态</th><th>' + (S.oTab === 'active' ? '预计送达' : '凭证') + '</th></tr></thead><tbody>' +
            list.map(function (x) {
              return '<tr class="' + (o && x.id === o.id ? 'sel' : '') + '" data-act="open-order" data-id="' + x.id + '">' +
                '<td class="k">' + x.id + '</td><td>' + x.time + '</td><td>' + esc(x.content) + '</td>' +
                '<td>' + orderTags(x) + '</td>' +
                '<td class="mono">' + (S.oTab === 'active' ? x.eta : x.receipt) + '</td></tr>';
            }).join('') +
            '</tbody></table></div>'
          : emptyRow) +
        '</div>' +
        detail +
      '</div>';
  }

  /* ---------- 4 收货验签 ---------- */
  function receive() {
    var allV = S.verify.pkg && S.verify.count && S.verify.right;
    var ck = function (k, title) {
      var on = S.verify[k];
      return '<div class="ck' + (on ? ' on' : '') + '" data-act="check" data-k="' + k + '">' +
        '<span class="box">' + ic('check') + '</span><span><b>' + title + '</b></span>' +
        '<span class="m">' + (on ? '通过' : '待核') + '</span></div>';
    };
    var ph = function (k, label) {
      var on = S.photos[k];
      return '<div class="photo' + (on ? ' ok' : '') + '" data-act="photo" data-k="' + k + '">' +
        ic(on ? 'check' : 'camera') + '<span class="t">' + (on ? '已拍摄' : label) + '</span></div>';
    };
    return '' +
      '<div class="vhead">' +
        '<div><h1>收货验签</h1><p>AD-24118 · 应急药品 · 调度核定 5 kg · 已于左舷 A 区投放</p></div>' +
        '<div class="vacts"><button class="btn ghost sm" data-act="go-orders">' + ic('chevron-left') + '返回订单</button>' +
        '<span class="tag ' + (S.signed ? 'g' : 'a') + '">' + (S.signed ? '已签收' : '待签收') + '</span></div>' +
      '</div>' +

      '<div class="grid2">' +
        '<div class="stack">' +
          '<div class="card">' +
            '<div class="card-h">' + ic('list') + '<h2>核验清单</h2></div>' +
            '<div class="card-b tight"><div class="check">' +
              ck('pkg', '外包装完好，无破损与浸水') +
              ck('count', '件数 1 件，与订单一致') +
              ck('right', '单号与收货人核对一致') +
            '</div></div>' +
          '</div>' +
          '<div class="card">' +
            '<div class="card-h">' + ic('camera') + '<h2>现场照片</h2></div>' +
            '<div class="card-b">' +
              '<div class="photos">' + ph('deck', '甲板与货物合影') + ph('goods', '外包装特写') + '</div>' +
              '<div class="small faint" style="margin-top:10px">照片仅用于争议举证，签收后随凭证一并回传调度。</div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="stack">' +
          '<div class="card">' +
            '<div class="card-h">' + ic('package') + '<h2>签收</h2></div>' +
            '<div class="card-b stack">' +
              '<div class="row small" style="justify-content:space-between"><span class="muted">签收人</span><b>' + esc(S.me.name) + '</b></div>' +
              '<div class="row small" style="justify-content:space-between"><span class="muted">签收时间</span><span class="mono">' + now() + '</span></div>' +
              '<div class="row small" style="justify-content:space-between"><span class="muted">核验结果</span><span class="tag ' + (allV ? 'g' : 'a') + '">' + (allV ? '3/3 通过' : '未完成') + '</span></div>' +
              '<div class="field">' + ic('user') + '<input id="signer" value="' + esc(S.me.name) + '" /></div>' +
              '<textarea class="note" id="signNote" placeholder="备注（选填）：如「外包装有轻微擦痕，功能正常」"></textarea>' +
              '<button class="btn ok full lg" data-act="sign" ' + (allV ? '' : 'disabled') + '>' +
                ic('check') + (S.signed ? '已签收 · 查看凭证' : '确认签收并生成凭证') + '</button>' +
              '<div class="small faint" style="text-align:center">' +
                (allV ? '建议拍 1 张现场照片，便于后续争议举证' : '需完成 3 项核验') + '</div>' +
              '<button class="btn dgr full" data-act="issue">' + ic('alert') + '有问题 · 上报异常</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- 帮助与反馈 ---------- */
  function help() {
    return '' +
      '<div class="vhead">' +
        '<div><h1>帮助与反馈</h1><p>船上的事都可以在这里问，反馈会进调度工单</p></div>' +
        '<div class="vacts"><button class="btn pri" data-act="new-ticket">' + ic('plus') + '新建反馈</button></div>' +
      '</div>' +
      '<div class="grid2">' +
        '<div class="card">' +
          '<div class="card-h">' + ic('message-circle') + '<h2>我的工单与反馈</h2><span class="sp"></span><span class="tag">' + S.tickets.length + ' 条</span></div>' +
          (S.tickets.length
            ? '<div class="rows">' + S.tickets.map(function (t) {
                return '<div class="row-item"><div class="main"><div class="t">' + t.id + ' · ' + esc(t.type) + '</div>' +
                  '<div class="s">' + (t.order ? '关联 ' + t.order + ' · ' : '') + t.time + ' 提交</div></div>' +
                  '<div class="r"><span class="tag ' + (t.status === '已闭环' ? 'g' : 'a') + '">' + t.status + '</span></div></div>';
              }).join('') + '</div>'
            : '<div class="empty">' + ic('check') + '还没有反馈记录</div>') +
        '</div>' +
        '<div class="stack">' +
          '<div class="card"><div class="card-h">' + ic('headphones') + '<h2>联系调度</h2></div>' +
            '<div class="card-b stack">' +
              '<button class="btn full" data-act="call">' + ic('phone') + '呼叫调度（7×24）</button>' +
              '<button class="btn full" data-act="sop">' + ic('book') + 'SOP 速查手册</button>' +
            '</div></div>' +
          '<div class="card"><div class="card-h">' + ic('book') + '<h2>易错环节</h2></div>' +
            '<div class="card-b tight"><div class="tl">' +
              '<div class="tl-item done"><b>并靠、代班时易认错船</b><div>定位推荐可能指向相邻船舶，下单前请核对 MMSI</div></div>' +
              '<div class="tl-item done"><b>未到货不要签收</b><div>订单显示「即将到货」后再验签，提前签收易产生争议</div></div>' +
              '<div class="tl-item done"><b>货物异常时保持原状</b><div>先拍照留证，等调度确认后再处置</div></div>' +
            '</div></div></div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- 地图弹层 ---------- */
  function mapModal(which) {
    var o = S.orders.filter(function (x) { return x.id === (which || S.selected); })[0] || S.orders[0];
    if (o.status === '等待受理') {
      toast('info', '尚未分配无人机', '受理完成并触发调度后，才能查看相对位置');
      return;
    }
    var body =
      '<div class="map-box">' +
        '<svg viewBox="0 0 620 330" preserveAspectRatio="xMidYMid slice" role="img" aria-label="船舶与无人机相对位置示意图">' +
          '<defs><linearGradient id="sea" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#0C2030"/><stop offset="100%" stop-color="#07121B"/></linearGradient>' +
            '<pattern id="grid" width="46" height="38" patternUnits="userSpaceOnUse">' +
              '<path d="M46 0H0V38" fill="none" stroke="rgba(255,255,255,.05)" stroke-width="1"/></pattern></defs>' +
          '<rect width="620" height="330" fill="url(#sea)"/><rect width="620" height="330" fill="url(#grid)"/>' +
          '<path d="M0 0 L0 92 C 60 104, 96 140, 104 200 C 110 250, 88 300, 96 330 L0 330 Z" fill="#12222E" stroke="rgba(255,255,255,.08)"/>' +
          '<text x="26" y="266" fill="#7E93A6" font-size="10" transform="rotate(-78 26 266)" font-family="-apple-system, sans-serif">岸线</text>' +
          '<circle cx="330" cy="196" r="58" fill="none" stroke="rgba(90,167,255,.2)" stroke-dasharray="3 5"/>' +
          '<circle cx="330" cy="196" r="104" fill="none" stroke="rgba(90,167,255,.13)" stroke-dasharray="3 5"/>' +
          '<line x1="330" y1="196" x2="472" y2="120" stroke="#6BA6FF" stroke-width="1.4" stroke-dasharray="5 5"/>' +
          '<path d="M330 196 l16 -7 -6 7 6 7 Z" fill="#6BA6FF"/>' +
          '<circle cx="330" cy="196" r="26" fill="rgba(107,166,255,.12)" stroke="rgba(107,166,255,.5)"/>' +
          '<path d="M320 202 h20 l-3 6 h-14 Z" fill="#DCE9F6"/>' +
          '<path d="M330 186 v10" stroke="#DCE9F6" stroke-width="2"/>' +
          '<text x="330" y="238" fill="#BFD3E4" font-size="10.5" text-anchor="middle" font-family="-apple-system, sans-serif">海悦 3 号 · A2</text>' +
          '<circle cx="472" cy="120" r="20" fill="rgba(70,214,196,.14)"/>' +
          '<circle cx="472" cy="120" r="6" fill="#46D6C4"/>' +
          '<text x="472" y="96" fill="#8FE7DC" font-size="10.5" text-anchor="middle" font-family="-apple-system, sans-serif">D-07</text>' +
          '<text x="402" y="150" fill="#8FA8BC" font-size="10" font-family="ui-monospace, monospace">86 m</text>' +
          '<text x="560" y="308" fill="#6C8197" font-size="9.5" text-anchor="end" font-family="-apple-system, sans-serif">示意图 · 非真实海图</text>' +
        '</svg>' +
        '<div class="map-badge"><span class="led"></span>实时相对位置</div>' +
        '<div class="map-stats">' +
          '<div class="map-stat">距离 <b>86 m</b></div>' +
          '<div class="map-stat">方位 <b>310°</b></div>' +
          '<div class="map-stat">ETA <b>' + (o.eta || '—') + '</b></div>' +
        '</div>' +
        '<div class="map-note"><b>地图能力待完善：</b>当前仅示意船与无人机的相对位置。后续将接入实时航迹、历史轨迹、禁飞区与多机同图。</div>' +
      '</div>' +
      '<div class="row small" style="margin-top:12px;justify-content:space-between">' +
        '<span class="muted">' + o.id + ' · ' + esc(o.content) + '</span>' +
        '<span class="tag b">' + o.status + '</span>' +
      '</div>';
    modal('位置 · ' + o.id, body, '<button class="btn" data-act="close">关闭</button>' +
      '<button class="btn pri" data-act="go-receive">去收货</button>', 'map-pin');
  }

  /* ---------- 事件 ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var a = t.getAttribute('data-act'), k = t.getAttribute('data-k');

    if (a === 'me') {
      var m = S.me;
      modal('个人信息',
        '<div class="row" style="gap:12px;align-items:center;margin-bottom:10px">' +
          '<span class="av" style="width:44px;height:44px;font-size:15px">' + esc(m.name.charAt(0)) + '</span>' +
          '<div><b>' + esc(m.name) + '</b><div class="small">' + esc(m.role) + '</div></div></div>' +
        '<div class="rows">' +
          '<div class="row-item"><div class="main"><div class="s">所属船舶</div><div class="t">' + esc(S.vessel.name) + '</div></div></div>' +
          '<div class="row-item"><div class="main"><div class="s">MMSI</div><div class="t mono">' + esc(S.vessel.mmsi) + '</div></div></div>' +
          '<div class="row-item"><div class="main"><div class="s">联系电话</div><div class="t mono">' + esc(m.phone) + '</div></div></div>' +
          '<div class="row-item"><div class="main"><div class="s">当班情况</div><div class="t">' + esc(m.crew) + '</div></div></div>' +
        '</div>',
        '<button class="btn dgr" data-act="logout">退出登录</button>' +
        '<button class="btn pri" data-act="me-edit">修改信息</button>', 'user');
      return;
    }
    if (a === 'me-edit') {
      modal('修改个人信息',
        '<div class="stack">' +
          '<div class="form-row"><label>姓名</label><div class="field"><input id="eMeName" value="' + esc(S.me.name) + '"></div></div>' +
          '<div class="form-row"><label>职务 / 班次</label><div class="field"><input id="eMeRole" value="' + esc(S.me.role) + '"></div></div>' +
          '<div class="form-row"><label>联系电话</label><div class="field"><input id="eMePhone" value="' + esc(S.me.phone) + '"></div></div>' +
          '<div class="small faint">姓名会作为签收人与订单联系人显示。</div>' +
        '</div>',
        '<button class="btn" data-act="me">返回</button><button class="btn pri" data-act="save-me">保存</button>', 'settings');
      return;
    }
    if (a === 'save-me') {
      var nEl = $('#eMeName'), rEl = $('#eMeRole'), pEl = $('#eMePhone');
      if (nEl && nEl.value.trim()) S.me.name = nEl.value.trim();
      if (rEl && rEl.value.trim()) S.me.role = rEl.value.trim();
      if (pEl) S.me.phone = pEl.value.trim();
      closeModal(); render();
      toast('ok', '信息已保存', '姓名与联系方式已同步给调度中心');
      return;
    }
    if (a === 'logout') {
      modal('退出登录', '<p>退出后需重新登录才能查看订单与收货验签。</p>',
        '<button class="btn" data-act="me">取消</button><button class="btn dgr" data-act="do-logout">确认退出</button>', 'user');
      return;
    }
    if (a === 'do-logout') {
      try { localStorage.removeItem('aerodrop-session'); } catch (e) { }
      closeModal();
      location.href = '../login.html';
      return;
    }
    if (a === 'vck') {
      S.vessel[k] = !S.vessel[k]; render();
      var v = S.vessel;
      if (v.okInfo && v.okLoc && v.okDeck) toast('ok', '船舶已确认', '现在可以下单了');
      return;
    }
    if (a === 'pick-ship') {
      var n = NEARBY.filter(function (x) { return x.mmsi === k; })[0];
      if (!n) return;
      if (n.mmsi === S.vessel.mmsi) { toast('info', '已是当前船舶', n.name + ' 无需重复选择'); return; }
      S.vessel.name = n.name;
      S.vessel.mmsi = n.mmsi;
      S.vessel.type = n.type;
      S.vessel.pos = { lat: n.lat, lon: n.lon, anchor: n.anchor, acc: '±3 m' };
      S.vessel.head = n.head;
      S.vessel.locAt = nowSec();
      S.vessel.okInfo = false; S.vessel.okLoc = false; S.vessel.okDeck = false;
      render();
      toast('ok', '已切换到 ' + n.name, '已覆盖定位推荐，请重新完成 3 项确认后再下单');
      return;
    }
    if (a === 'manual-ship') {
      modal('手动录入船舶', '<div class="stack">' +
        '<div class="form-row"><label>船名</label><div class="field"><input id="mName" placeholder="例如：海悦 3 号"></div></div>' +
        '<div class="form-row"><label>目标船 MMSI<span class="req">*</span></label><div class="field"><input id="mMmsi" placeholder="9 位数字，例如 413682940" inputmode="numeric"></div></div>' +
        '<div class="small faint">定位只作推荐，不作为绑船依据。当前未接入船舶登记库，MMSI 由船员录入，仅用于订单匹配。</div></div>',
        '<button class="btn" data-act="close">取消</button><button class="btn pri" data-act="save-manual">保存并使用</button>', 'plus');
      return;
    }
    if (a === 'save-manual') {
      var nmEl = $('#mName'), mmEl = $('#mMmsi');
      var nm = nmEl ? nmEl.value.trim() : '';
      var mm = mmEl ? mmEl.value.trim() : '';
      if (!mm) { toast('err', '请填写 MMSI', '目标船 MMSI 是订单匹配的唯一编号'); return; }
      if (!/^\d{9}$/.test(mm)) { toast('err', 'MMSI 格式不对', '应为 9 位数字'); return; }
      S.vessel.name = nm || ('船舶 ' + mm);
      S.vessel.mmsi = mm.slice(0, 3) + ' ' + mm.slice(3, 6) + ' ' + mm.slice(6);
      S.vessel.type = ''; S.vessel.model = ''; S.vessel.call = '';
      S.vessel.okInfo = false; S.vessel.okLoc = false; S.vessel.okDeck = false;
      closeModal(); render();
      toast('ok', '已录入手动船舶', '定位推荐已覆盖；请补全船舶信息并重新确认');
      return;
    }
    if (a === 'reloc') {
      S.vessel.locAt = nowSec(); render();
      toast('ok', '定位已刷新', 'GNSS 精度 ±3 m，位置未发生变化');
      return;
    }
    if (a === 'edit') {
      modal('完善船舶资料',
        '<div class="stack">' +
          '<div class="form-row"><label>IMO 编号</label><div class="field"><input id="eImo" placeholder="例如：IMO 9321487" value="' + esc(S.vessel.imo) + '"></div></div>' +
          '<div class="form-row"><label>船籍港</label><div class="field"><input id="ePort" placeholder="例如：广州" value="' + esc(S.vessel.port) + '"></div></div>' +
          '<div class="form-row"><label>船型 / 型号</label><div class="field"><input id="eModel" placeholder="例如：SUS-320 补给艇" value="' + esc(S.vessel.model) + '"></div></div>' +
          '<div class="form-row"><label>呼号（Call Sign）</label><div class="field"><input id="eCall" placeholder="例如：BQ2345" value="' + esc(S.vessel.call) + '"></div></div>' +
          '<div class="small faint">这些字段后续会用于载重计算与降落区匹配，不确定可以先空着。</div>' +
        '</div>',
        '<button class="btn" data-act="close">取消</button><button class="btn pri" data-act="save-vessel">保存</button>', 'settings');
      return;
    }
    if (a === 'save-vessel') {
      var m = $('#eModel'), c = $('#eCall'), im = $('#eImo'), po = $('#ePort');
      if (im) S.vessel.imo = im.value.trim();
      if (po) S.vessel.port = po.value.trim();
      if (m) S.vessel.model = m.value.trim();
      if (c) S.vessel.call = c.value.trim();
      closeModal(); render();
      toast('ok', '船舶资料已保存', '已同步给调度中心');
      return;
    }
    if (a === 'go-vessel') { switchView('vessel'); return; }
    if (a === 'go-order') {
      if (!(S.vessel.okInfo && S.vessel.okLoc && S.vessel.okDeck)) { toast('err', '尚未完成确认', '请先确认船舶信息、位置与甲板状态'); return; }
      switchView('order'); return;
    }
    if (a === 'pick') {
      var fld = t.getAttribute('data-f');
      var i0 = $('#fItem'), q0 = $('#fQty'), t0 = $('#fNote');
      if (i0) S.form.item = i0.value;
      if (q0) S.form.qty = q0.value;
      if (t0) S.form.note = t0.value;
      S.form[fld] = k;
      render(); return;
    }
    if (a === 'map') {
      if (S.view === 'orders') {
        var mo = S.orders.filter(function (x) { return x.id === S.selected; })[0];
        if (!mo || !isActive(mo)) { toast('info', '这是历史订单', '历史订单没有实时位置，可在凭证里查看交接记录'); return; }
      }
      mapModal(); return;
    }
    if (a === 'go-receive') { closeModal(); switchView('receive'); return; }
    if (a === 'submit-order') {
      var iEl = $('#fItem'), qEl = $('#fQty'), noteEl = $('#fNote');
      var name = iEl ? iEl.value.trim() : S.form.item;
      if (!(S.vessel.okInfo && S.vessel.okLoc && S.vessel.okDeck)) { toast('err', '位置未确认', '请先回「我的船舶」完成 3 项确认'); return; }
      if (!name) { toast('err', '请填写具体物品', '写明物品与规格，例如「碘伏棉棒 20 支」'); return; }
      S.form.item = name;
      if (qEl) S.form.qty = qEl.value.trim() || '1';
      if (noteEl) S.form.note = noteEl.value.trim();

      var acceptance = acceptanceFor(S.vessel);
      var acceptedNow = acceptance.kind === 'now';
      var id = 'AD-' + (24126 + (S.orders.filter(function (o) { return o.id.indexOf('AD-2412') === 0 && Number(o.id.slice(3)) > 24125; }).length));
      var rec = {
        id: id, time: '今日 ' + now(),
        content: S.form.item + ' × ' + S.form.qty + ' 件',
        status: acceptedNow ? '待调度' : '等待受理', signer: '—', receipt: '—', cat: S.form.cat,
        weight: '调度台核定中', eta: acceptedNow ? '预计 12 分钟' : acceptance.kind === 'later' ? '预计 18 分钟入段' : '等待人工复核', arrived: false,
        acceptance: acceptance, ship: S.vessel.name
      };
      S.orders.unshift(rec); S.selected = id; S.oTab = 'active';
      var submitMessage = acceptedNow ? '已受理，并立即触发调度。'
        : acceptance.kind === 'later' ? '已受理并进入等船队列，预计 ' + acceptance.etaIn + ' 驶入，' + acceptance.wakeAt + ' 唤醒重新判定；当前不分配无人机。'
        : '需人工判定，可能拒单并说明原因；当前不分配无人机。';
      modal(acceptedNow ? '订单已受理' : '订单已提交 · 等待受理',
        '<p>订单 <b class="mono">' + id + '</b> ' + submitMessage + '</p>' +
        '<div class="tl"><div class="tl-item done"><b>已提交</b><span class="tm">' + now() + '</span><div>取货点 内港驿站 A2</div></div>' +
        '<div class="tl-item ' + (acceptedNow ? 'done' : 'now') + '"><b>受理预判 · ' + esc(acceptance.title) + '</b>' +
        '<div>' + esc(acceptance.prediction) + ' · ' + (acceptedNow ? '已受理并立即触发调度' : acceptance.kind === 'later' ? '等待入段后自动调度' : '等待人工复核') + '</div></div>' +
        (acceptedNow ? '<div class="tl-item now"><b>调度分配</b><div>已触发调度，等待分配机体</div></div>' : '') + '</div>' +
        '<p class="small faint">' + (acceptedNow ? '起飞、接近、投放都会推送到「我的订单」。' : '可在「我的订单」修改或取消；受理完成前不会分配无人机。') + '</p>',
        '<button class="btn pri" data-act="go-orders">查看订单</button>' + (acceptedNow ? '<button class="btn" data-act="map-order">看位置</button>' : ''),
        acceptedNow ? 'check' : 'clock');
      toast(acceptedNow ? 'ok' : 'pend',
        (acceptedNow ? '已受理并立即触发调度 · ' : acceptance.kind === 'later' ? '已进入等船队列 · ' : '待人工判定 · ') + id,
        acceptedNow ? '订单状态：待调度' : submitMessage);
      return;
    }
    if (a === 'go-orders') { closeModal(); switchView('orders'); return; }
    if (a === 'map-order') { closeModal(); mapModal(S.selected); return; }

    if (a === 'otab') {
      S.oTab = k;
      var pool = S.orders.filter(function (x) { return k === 'active' ? isActive(x) : !isActive(x); });
      S.selected = pool[0] ? pool[0].id : null;
      render(); return;
    }
    if (a === 'open-order') {
      S.selected = t.getAttribute('data-id');
      if (S.view !== 'orders') { switchView('orders'); return; }
      render(); return;
    }
    if (a === 'check') { S.verify[k] = !S.verify[k]; render(); return; }
    if (a === 'photo') {
      if (S.photos[k]) { toast('info', '已拍摄', '如需重拍请再点一次'); return; }
      S.photos[k] = true; render();
      toast('ok', '照片已保存', '存于本机加密目录，签收后随凭证回传');
      return;
    }
    if (a === 'sign') {
      if (S.signed) { switchView('orders'); return; }
      if (!(S.verify.pkg && S.verify.count && S.verify.right)) {
        toast('err', '还不能签收', '请先完成 3 项核验'); return;
      }
      var signer = ($('#signer') && $('#signer').value.trim()) || S.me.name;
      var note = ($('#signNote') && $('#signNote').value.trim()) || '';
      S.signed = true; S.oTab = 'history';
      var cur = S.orders.filter(function (x) { return x.id === 'AD-24118'; })[0];
      if (cur) { cur.status = '已签收'; cur.signer = signer; cur.receipt = 'RC-24118-01'; cur.eta = '已完成'; cur.arrived = true; }
      render();
      modal('签收完成', '<p>凭证 <b class="mono">RC-24118-01</b> 已生成并回传调度。</p>' +
        '<div class="tl"><div class="tl-item done"><b>核验 3/3 通过</b></div>' +
        '<div class="tl-item done"><b>现场照片 1 张</b><span class="tm">' + now() + '</span></div></div>' +
        (note ? '<p class="small muted">备注：' + esc(note) + '</p>' : ''),
        '<button class="btn pri" data-act="go-orders">查看订单与凭证</button>', 'check');
      return;
    }
    if (a === 'issue') {
      modal('上报异常', '<div class="seg big" style="width:100%;flex-wrap:wrap">' +
        ['外包装破损', '件数不符', '疑似错投'].map(function (x, i) {
          return '<button data-act="itype" data-k="' + x + '" style="flex:1 0 40%">' + x + '</button>';
        }).join('') + '</div>' +
        '<textarea class="note" id="issueNote" placeholder="描述现场情况：例如「箱体右下角凹陷约 2 cm，密封条断裂」"></textarea>' +
        '<div class="small faint">提交后调度会在 2 分钟内接单；货物请保持原样，先不要移动。</div>',
        '<button class="btn" data-act="close">取消</button><button class="btn dgr" data-act="submit-issue">提交</button>', 'alert');
      return;
    }
    if (a === 'itype') {
      S.issueType = k;
      $$('.mask .seg button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-k') === k); });
      return;
    }
    if (a === 'submit-issue') {
      var nEl = $('#issueNote');
      if (!S.issueType) { toast('err', '请选择异常类型', '类型决定后续处理路径'); return; }
      if (!nEl || !nEl.value.trim()) { toast('err', '请描述现场情况', '一句话即可'); return; }
      closeModal();
      toast('ok', '异常已上报 · TK-7713', '调度已接单，将联系你确认处理方式');
      return;
    }
    if (a === 'edit-order') {
      var eo = S.orders.filter(function (x) { return x.id === S.selected; })[0];
      if (!eo) return;
      var shipOpts = NEARBY.map(function (n) {
        return '<option value="' + n.mmsi + '"' + (n.mmsi === S.vessel.mmsi ? ' selected' : '') + '>' + n.name + ' · ' + n.anchor + '</option>';
      }).join('');
      var catOpts = CATS.map(function (c) {
        return '<option' + (eo.cat === c.k ? ' selected' : '') + '>' + c.k + '</option>';
      }).join('');
      modal('修改订单 · ' + eo.id, '<div class="stack">' +
        '<div class="form-row"><label>送达船舶</label><div class="field">' + ic('ship') + '<select id="eShip">' + shipOpts + '</select></div></div>' +
        '<div class="form-row"><label>大类</label><div class="field">' + ic('layers') + '<select id="eCat">' + catOpts + '</select></div></div>' +
        '<div class="form-row"><label>具体物品</label><div class="field"><input id="eItem" value="' + esc(eo.content) + '"></div></div>' +
        '<div class="form-row"><label>备注</label><textarea class="note" id="eNote" placeholder="补充或修改备注"></textarea></div>' +
        '<div class="small faint">改单会同步调度；若已起飞，仅允许改送达船，物品变更需调度确认。</div></div>',
        '<button class="btn" data-act="close">取消</button><button class="btn pri" data-act="save-edit">保存修改</button>', 'settings');
      return;
    }
    if (a === 'save-edit') {
      var eo2 = S.orders.filter(function (x) { return x.id === S.selected; })[0];
      if (!eo2) return;
      var it = ($('#eItem') && $('#eItem').value.trim()) || '';
      if (!it) { toast('err', '请填写具体物品', '物品不能为空'); return; }
      var sh = NEARBY.filter(function (x) { return x.mmsi === $('#eShip').value; })[0];
      eo2.cat = $('#eCat').value;
      eo2.content = it;
      if (sh) eo2.ship = sh.name;
      eo2.edited = now();
      closeModal(); render();
      toast('ok', '订单已修改', '已同步调度中心，改动记入交接时间线');
      return;
    }
    if (a === 'cancel-order') {
      var co = S.orders.filter(function (x) { return x.id === S.selected; })[0];
      if (!co) return;
      if (co.status !== '待调度' && co.status !== '等待受理') {
        modal('现在不能直接取消', '<p>无人机已<b>起飞或接近</b>，直接取消会造成空返风险。请先联系调度，由调度决定是否中止。</p>',
          '<button class="btn" data-act="close">知道了</button><button class="btn pri" data-act="call">联系调度</button>', 'alert');
        return;
      }
      modal('取消订单 · ' + co.id, '<p>取消后订单进入历史，状态为「已取消」，并通知驿站停止装舱。</p>' +
        '<div class="field"><input id="cancelReason" placeholder="取消原因（选填）"></div>',
        '<button class="btn" data-act="close">再想想</button><button class="btn dgr" data-act="confirm-cancel">确认取消</button>', 'x');
      return;
    }
    if (a === 'confirm-cancel') {
      var co2 = S.orders.filter(function (x) { return x.id === S.selected; })[0];
      if (!co2) return;
      co2.status = '已取消'; co2.arrived = false; co2.eta = '已取消';
      closeModal(); S.oTab = 'history'; S.selected = co2.id; render();
      toast('ok', '订单已取消', '已通知驿站停止装舱，记录进入历史订单');
      return;
    }
    if (a === 'feedback') {
      var fo = S.orders.filter(function (x) { return x.id === S.selected; })[0];
      if (!fo) return;
      S.fbType = fo.feedback ? fo.feedback.type : null;
      modal('售后反馈 · ' + fo.id,
        '<div class="seg big" style="width:100%;flex-wrap:wrap">' +
          ['货物破损', '少件 / 漏发', '送错船舶', '服务问题'].map(function (t) {
            return '<button class="' + (S.fbType === t ? 'on' : '') + '" data-act="fbtype" data-k="' + t + '" style="flex:1 0 30%">' + t + '</button>';
          }).join('') + '</div>' +
        '<textarea class="note" id="fbNote" placeholder="描述问题与期望处理，例如：外包装受潮，希望补发">' + (fo.feedback ? esc(fo.feedback.note) : '') + '</textarea>' +
        '<div class="small faint">反馈会进入调度工单，通常 2 分钟内响应。</div>',
        '<button class="btn" data-act="close">取消</button><button class="btn pri" data-act="save-feedback">提交反馈</button>', 'message-circle');
      return;
    }
    if (a === 'fbtype') {
      S.fbType = k;
      $$('.mask .seg button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-k') === k); });
      return;
    }
    if (a === 'save-feedback') {
      var fo2 = S.orders.filter(function (x) { return x.id === S.selected; })[0];
      var nt = ($('#fbNote') && $('#fbNote').value.trim()) || '';
      if (!S.fbType) { toast('err', '请选择反馈类型', '类型决定处理路径'); return; }
      if (!nt) { toast('err', '请描述问题', '一句话即可'); return; }
      if (fo2) {
        fo2.feedback = { type: S.fbType, note: nt, time: now() };
        S.tickets.unshift({ id: 'TK-' + (7713 + S.tickets.length), type: S.fbType, time: now(), status: '调度处理中', order: fo2.id });
      }
      S.fbType = null;
      closeModal(); render();
      toast('ok', '售后反馈已提交', '调度已接单，预计 2 分钟内联系你');
      return;
    }
    if (a === 'receipt') { toast('pend', '正在生成凭证', '后端未接入，已改为导出 CSV'); exportCsv(); return; }
    if (a === 'export') { exportCsv(); return; }
    if (a === 'sop') {
      modal('SOP 速查', '<div class="tl">' +
        '<div class="tl-item done"><b>1 · 确认船舶</b><div>核对 MMSI 与位置，定位推荐可能指错</div></div>' +
        '<div class="tl-item done"><b>2 · 下单</b><div>选大类、填物品与件数；重量由调度台核定</div></div>' +
        '<div class="tl-item done"><b>3 · 到货验签</b><div>外包装 / 件数 / 单号，三项通过再签</div></div>' +
        '<div class="tl-item done"><b>4 · 异常反馈</b><div>先拍照，再上报；货物保持原样</div></div></div>',
        '<button class="btn pri" data-act="close">知道了</button>', 'book');
      return;
    }
    if (a === 'new-ticket') {
      S.fbType = null;
      var opts = '<option value="">不关联订单</option>' + S.orders.map(function (o) {
        return '<option value="' + o.id + '">' + o.id + ' · ' + esc(o.content) + '</option>';
      }).join('');
      modal('新建反馈', '<div class="form-row"><label>关联订单</label><div class="field">' + ic('receipt') + '<select id="tOrder">' + opts + '</select></div></div>' +
        '<div class="seg big" style="width:100%;flex-wrap:wrap">' +
          ['货物破损', '少件 / 漏发', '送错船舶', '服务问题'].map(function (t) {
            return '<button data-act="fbtype" data-k="' + t + '" style="flex:1 0 30%">' + t + '</button>';
          }).join('') + '</div>' +
        '<textarea class="note" id="fbNote" placeholder="描述问题与期望处理"></textarea>',
        '<button class="btn" data-act="close">取消</button><button class="btn pri" data-act="save-ticket">提交反馈</button>', 'message-circle');
      return;
    }
    if (a === 'save-ticket') {
      var tt = ($('#fbNote') && $('#fbNote').value.trim()) || '';
      if (!S.fbType) { toast('err', '请选择反馈类型', '类型决定处理路径'); return; }
      if (!tt) { toast('err', '请描述问题', '一句话即可'); return; }
      var oid = $('#tOrder') ? $('#tOrder').value : '';
      S.tickets.unshift({ id: 'TK-' + (7713 + S.tickets.length), type: S.fbType, time: now(), status: '调度处理中', order: oid });
      if (oid) {
        var to = S.orders.filter(function (x) { return x.id === oid; })[0];
        if (to) to.feedback = { type: S.fbType, note: tt, time: now() };
      }
      S.fbType = null;
      closeModal(); render();
      toast('ok', '反馈已提交', '调度已接单，预计 2 分钟内联系你');
      return;
    }
    if (a === 'close') { closeModal(); return; }
  });

  /* ---------- 页签 / 顶栏 ---------- */
  function switchView(v) {
    S.view = v;
    $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); });
    render();
  }
  $$('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () { switchView(b.getAttribute('data-v')); });
  });

  $('#helpBtn').addEventListener('click', function () {
    modal('帮助与支持', '<div class="rows">' +
      '<div class="row-item"><div class="main"><div class="t">怎么下单</div><div class="s">先在我的船舶确认信息与位置，再填写货物信息</div></div></div>' +
      '<div class="row-item"><div class="main"><div class="t">收货要做什么</div><div class="s">核验外包装、件数、单号，拍照后签收</div></div></div>' +
      '<div class="row-item"><div class="main"><div class="t">联系调度</div><div class="s">7×24 · 平均 12 秒接通</div></div><button class="btn sm pri" data-act="call">拨打</button></div>' +
      '</div>', '<button class="btn pri" data-act="close">知道了</button>', 'life-buoy');
    return;
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act="call"]');
    if (t) toast('pend', '正在呼叫调度…', '演示环境未接入电话系统');
  });

  /* ---------- 导出 ---------- */
  function exportCsv() {
    var rows = [['单号', '时间', '内容', '状态', '签收人', '凭证', '品类']];
    S.orders.forEach(function (o) { rows.push([o.id, o.time, o.content, o.status, o.signer, o.receipt, o.cat || '—']); });
    var csv = '\uFEFF' + rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '海悦3号_订单记录_' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('ok', '已导出 CSV', '共 ' + S.orders.length + ' 条记录');
  }

  render();
  (function gate() {
    if (location.protocol === 'file:') return;
    var s = null;
    try { s = JSON.parse(localStorage.getItem('aerodrop-session') || 'null'); } catch (e) { s = null; }
    if (!s || !s.name) { location.replace('../login.html'); return; }
    S.me.name = s.name;
    render();
  })();
  setTimeout(function () {
    toast('info', '已自动定位到 海悦 3 号', '定位只作推荐：如不是你所在船舶，请在「附近船舶」改选或手动录入');
  }, 700);
})();
