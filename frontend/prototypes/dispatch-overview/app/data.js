/* AeroDrop 演示数据（纯前端 mock，无后端） */
window.DB = (function () {
  'use strict';

  var ships = ['海悦 3 号', '远洋 7 号', '游艇 12 号', '渔 0815', '锚地群 C', '海巡 06', '远洋 9 号', '游艇 08 号'];
  var names = ['林', '郭', '何', '曾', '郑', '吴', '许', '邓', '冯', '曹'];
  var mids = ['M-2081', 'M-1145', 'M-3320', 'M-0774', 'M-2903', 'M-4415', 'M-0912'];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function hm(m) { return pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60); }

  /* ---------- 订单 ---------- */
  var keyOrders = [
    {
      id: 'AD-24118', customer: '林女士', mid: 'M-2081', ship: '海悦 3 号', weight: '5.0 kg',
      status: '会合中', drone: 'D-07', eta: '22:43', sla: '余 6 min', slaMin: 6,
      method: 'mix', handlers: '陈 / 系统', records: 14, exception: false, created: '21:56',
      timeline: [
        { t: '21:56:12', title: '订单创建', m: '会员 App · 经纬度自动上报', s: 'done' },
        { t: '21:57:03', title: '平台受理', m: '地址校验通过 · 风窗预检 7.1 m/s', s: 'done' },
        { t: '22:01:40', title: '运力匹配', m: '3 候选 · 评分 92 / 88 / 71', s: 'done' },
        { t: '22:04:18', title: '派单确认', m: '陈 · 3 s 内确认', s: 'done' },
        { t: '22:08:22', title: '航前检查', m: '15 / 15 通过 · 3 项人工拍照', s: 'done' },
        { t: '22:11:05', title: '三重门放行', m: '双签 陈 / 李工 · 码 561204', s: 'done' },
        { t: '22:17:40', title: '起飞', m: 'A2 驿站 · 载重 5.0 kg', s: 'done' },
        { t: '22:24:10', title: '巡航', m: '高度 90 m · 偏航 0.8°', s: 'done' },
        { t: '22:41:02', title: '会合', m: '视觉锁定 0.94 · 横摇 6.2°', s: 'now' },
        { t: '22:44 预计', title: '下放', m: '甲板投放 · 用户已收到提醒', s: '' },
        { t: '22:46 预计', title: '用户签收', m: '需照片 + 手写签名', s: '' },
        { t: '22:48 预计', title: '返航 / 归档', m: '归档后不可编辑，只可追加', s: '' }
      ],
      notes: [
        { t: '22:04:18', who: '陈', act: '确认派单', tag: '评分表' },
        { t: '22:11:05', who: '李工', act: '复核放行', tag: '双签' },
        { t: '22:35:12', who: '系统', act: '延展会合窗口 90 s', tag: 'R-12' }
      ]
    },
    {
      id: 'AD-24121', customer: '郭先生', mid: 'M-1145', ship: '远洋 7 号', weight: '12.0 kg',
      status: '异常 · 悬停', drone: 'D-03', eta: '22:47', sla: '余 42 min', slaMin: 42,
      method: 'manual', handlers: '陈', records: 21, exception: true, created: '21:48',
      timeline: [
        { t: '21:48:30', title: '订单创建', m: '会员 App', s: 'done' },
        { t: '21:52:11', title: '运力匹配', m: '评分 88 · D-03', s: 'done' },
        { t: '21:55:04', title: '派单确认', m: '系统自动（评分 ≥ 85）', s: 'done' },
        { t: '22:02:26', title: '航前检查', m: '15 / 15 通过', s: 'done' },
        { t: '22:05:40', title: '三重门放行', m: '双签 陈 / 李工', s: 'done' },
        { t: '22:12:18', title: '起飞', m: 'A3 驿站', s: 'done' },
        { t: '22:22:30', title: '巡航', m: '高度 90 m', s: 'done' },
        { t: '22:41:06', title: '中止接近', m: '阵风 9.4 超限 · R-07 自动执行', s: 'bad' },
        { t: '22:41:06', title: '悬停等待', m: '900 m 外悬停 · 电量 31%', s: 'now' },
        { t: '待定性', title: '改派 / 返航', m: '等待调度结论', s: '' }
      ],
      notes: [
        { t: '22:35:02', who: '系统', act: '升级 L2 并通知值班长', tag: 'R-09' },
        { t: '22:41:06', who: '系统', act: '中止接近 · 悬停 900 m', tag: 'R-07' },
        { t: '22:41:15', who: '陈', act: '认领 L3 告警', tag: '认领' }
      ]
    },
    {
      id: 'AD-24124', customer: '何先生', mid: 'M-3320', ship: '游艇 12 号', weight: '2.4 kg',
      status: '待放行', drone: 'D-07', eta: '23:05', sla: '余 24 min', slaMin: 24,
      method: 'auto', handlers: '系统', records: 9, exception: false, created: '22:31',
      timeline: [
        { t: '22:31:20', title: '订单创建', m: '会员 App', s: 'done' },
        { t: '22:32:02', title: '运力匹配', m: '评分 91 · D-07 空闲', s: 'done' },
        { t: '22:33:40', title: '派单确认', m: '系统自动（R-03）', s: 'done' },
        { t: '22:39:02', title: '航前检查', m: '15 / 15 通过 · 待补拍 1 张', s: 'now' },
        { t: '待签', title: '三重门放行', m: 'G3 业务门待签', s: '' },
        { t: '待起飞', title: '起飞', m: 'A2 驿站', s: '' }
      ],
      notes: [
        { t: '22:33:40', who: '系统', act: '自动派单 D-07', tag: 'R-03' },
        { t: '22:39:02', who: '陈', act: '签发机体 / 空域口令', tag: '放行' }
      ]
    },
    {
      id: 'AD-24109', customer: '曾女士', mid: 'M-0774', ship: '锚地群 C', weight: '3.1 kg',
      status: '等待接收', drone: 'D-12', eta: '22:52', sla: '余 11 min', slaMin: 11,
      method: 'manual', handlers: '王', records: 11, exception: true, created: '22:02',
      timeline: [
        { t: '22:02:12', title: '订单创建', m: '会员 App', s: 'done' },
        { t: '22:06:40', title: '派单确认', m: '王 · 人工选择 D-12', s: 'done' },
        { t: '22:14:02', title: '起飞', m: 'A3 驿站', s: 'done' },
        { t: '22:26:30', title: '抵达锚地', m: '悬停等待接收', s: 'now' },
        { t: '22:24:51', title: '第 2 次提醒', m: '用户未响应 · 已升级 L2', s: 'bad' }
      ],
      notes: [
        { t: '22:20:10', who: '王', act: '确认人工派单', tag: '评分表' },
        { t: '22:24:51', who: '系统', act: '升级 L2 并通知值班长', tag: 'R-09' }
      ]
    },
    {
      id: 'AD-24127', customer: '渔民 老许', mid: 'M-2903', ship: '渔 0815', weight: '4.0 kg',
      status: '待派', drone: '—', eta: '05:30', sla: '次日 · 余 6h49', slaMin: 409,
      method: 'auto', handlers: '系统', records: 6, exception: false, created: '22:37',
      timeline: [
        { t: '22:37:02', title: '订单创建', m: '会员 App', s: 'done' },
        { t: '22:38:20', title: '平台受理', m: '夜间航线预检通过', s: 'done' },
        { t: '22:41:20', title: '运力匹配', m: '3 候选 · 评分 92 / 78 / 61', s: 'now' },
        { t: '待派', title: '派单确认', m: '60 s 人工窗口', s: '' }
      ],
      notes: [
        { t: '22:41:20', who: '系统', act: '生成候选并进入人工窗口', tag: 'R-03' }
      ]
    },
    {
      id: 'AD-24133', customer: '林女士', mid: 'M-2081', ship: '海悦 3 号', weight: '1.8 kg',
      status: '已改派', drone: 'D-12', eta: '22:58', sla: '余 17 min', slaMin: 17,
      method: 'auto', handlers: '系统', records: 12, exception: false, created: '22:12',
      timeline: [
        { t: '22:12:02', title: '订单创建', m: '会员 App', s: 'done' },
        { t: '22:35:12', title: '自动改派', m: 'A3 → D-12 · 评分 91', s: 'now' }
      ],
      notes: [
        { t: '22:35:12', who: '系统', act: '自动改派 D-12', tag: 'R-03' }
      ]
    },
    {
      id: 'AD-24102', customer: '林女士', mid: 'M-2081', ship: '海悦 3 号', weight: '6.2 kg',
      status: '已签收', drone: 'D-05', eta: '22:38', sla: '提前 7 min', slaMin: 0,
      method: 'manual', handlers: '陈', records: 18, exception: false, created: '21:12',
      timeline: [
        { t: '21:12:10', title: '订单创建', m: '会员 App', s: 'done' },
        { t: '21:20:02', title: '派单确认', m: '陈 · D-05', s: 'done' },
        { t: '21:42:30', title: '起飞', m: 'A2 驿站', s: 'done' },
        { t: '22:32:11', title: '下放完成', m: '甲板投放', s: 'done' },
        { t: '22:38:02', title: '用户签收', m: '照片 + 手写签名', s: 'done' }
      ],
      notes: [
        { t: '22:28:09', who: '系统', act: '重推用户补拍签收照', tag: 'R-15' }
      ]
    },
    {
      id: 'AD-24098', customer: '何先生', mid: 'M-3320', ship: '游艇 12 号', weight: '2.4 kg',
      status: '已取消', drone: '—', eta: '—', sla: '用户取消', slaMin: 0,
      method: 'manual', handlers: '王', records: 7, exception: false, created: '20:58',
      timeline: [
        { t: '20:58:40', title: '订单创建', m: '会员 App', s: 'done' },
        { t: '21:12:02', title: '平台受理', m: '通过', s: 'done' },
        { t: '21:48:30', title: '用户取消', m: '来电撤单 · 双签 王 / 陈', s: 'bad' }
      ],
      notes: [
        { t: '21:48:30', who: '王', act: '取消订单', tag: '双签' }
      ]
    }
  ];

  /* 生成补充订单，让台账“全量可查” */
  var gen = [];
  var statuses = ['已签收', '已签收', '已签收', '已取消', '已签收', '巡航中', '待派', '已派单'];
  var methods = ['auto', 'manual', 'mix'];
  for (var i = 0; i < 44; i++) {
    var st = statuses[i % statuses.length];
    var mm = 18 * 60 + ((i * 7) % 240);
    var mid = mids[i % mids.length];
    gen.push({
      id: 'AD-23' + (900 - i * 3),
      customer: names[i % names.length] + (i % 3 === 0 ? '女士' : '先生'),
      mid: mid,
      ship: ships[(i * 3) % ships.length],
      weight: (1 + (i % 9) * 0.7).toFixed(1) + ' kg',
      status: st,
      drone: st === '待派' ? '—' : 'D-' + (i % 13 + 5),
      eta: st === '待派' ? '—' : hm(mm + 24),
      sla: st === '已签收' ? '准时' : st === '已取消' ? '用户取消' : '余 ' + (5 + i % 40) + ' min',
      slaMin: st === '已签收' ? 0 : 5 + (i % 40),
      method: methods[i % 3],
      handlers: methods[i % 3] === 'auto' ? '系统' : (i % 2 ? '陈' : '王'),
      records: 5 + (i * 3) % 20,
      exception: st === '待派' ? false : i % 11 === 0,
      created: hm(mm - 40 < 0 ? mm + 20 : mm - 40),
      timeline: [
        { t: hm(mm - 40), title: '订单创建', m: '会员 App', s: 'done' },
        { t: hm(mm - 20), title: '派单确认', m: methods[i % 3] === 'auto' ? '系统自动（R-03）' : '人工确认', s: 'done' },
        { t: hm(mm - 6), title: '起飞', m: 'A' + (2 + i % 2) + ' 驿站', s: 'done' },
        { t: hm(mm), title: st === '已取消' ? '用户取消' : '交付', m: st, s: st === '已取消' ? 'bad' : st === '已签收' ? 'done' : 'now' }
      ],
      notes: [
        { t: hm(mm - 20), who: methods[i % 3] === 'auto' ? '系统' : '陈', act: '派单确认', tag: methods[i % 3] === 'auto' ? 'R-03' : '人工' }
      ]
    });
  }

  var orders = keyOrders.concat(gen);

  /* ---------- 受理队列：服务航段预判 ---------- */
  var acceptanceOrders = [
    {
      id: 'AD-24140', customer: '许先生', mid: 'M-2903', ship: '赣江货 188', weight: '调度核定中',
      status: '等待受理', drone: '—', eta: '预计 23:05 入段', sla: '时间窗 45 min', slaMin: 45,
      method: 'auto', handlers: '系统', records: 3, exception: false, created: '22:47',
      acceptance: {
        kind: 'later', position: '服务航段外 · 距入口 3.2 km', prediction: '预计 18 分钟后驶入',
        etaIn: '23:05', wakeAt: '23:02', wakeAhead: '提前 3 分钟唤醒',
        window: '订单时间窗 45 分钟', decision: '受理 · 进入等船队列',
        trigger: '按预计驶入时刻 23:05 提前 3 分钟唤醒，届时重新判定',
        lastCheck: '22:47:20', resolved: false
      },
      timeline: [
        { t: '22:47:02', title: '订单创建', m: '船员端提交 · 位置与货物信息完整', s: 'done' },
        { t: '22:47:20', title: '受理预判', m: '段外 · 预计 23:05 驶入 · 在订单时间窗内', s: 'done' },
        { t: '23:02 计划', title: '提前唤醒', m: '到点重新判定船位', s: 'now' },
        { t: '待判定', title: '重新判定并触发调度', m: '确认已入段则立即派单', s: '' }
      ],
      notes: [{ t: '22:47:20', who: '系统', act: '受理并加入等船队列', tag: '航段预判' }]
    },
    {
      id: 'AD-24141', customer: '郭先生', mid: 'M-1145', ship: '赣江货 206', weight: '调度核定中',
      status: '等待受理', drone: '—', eta: '等待人工复核', sla: '预测超出时间窗', slaMin: 0,
      method: 'manual', handlers: '系统 / 陈', records: 3, exception: true, created: '22:49',
      acceptance: {
        kind: 'review', position: '服务航段外 · 距入口 16.8 km', prediction: '预计 95 分钟后驶入',
        etaIn: '00:24', wakeAt: '—', wakeAhead: '驶入时刻晚于时间窗',
        window: '订单时间窗 45 分钟', decision: '转人工 · 待判定',
        trigger: '驶入时刻晚于时间窗，需人工判定受理或拒单',
        lastCheck: '22:49:12', resolved: false, rejectReason: ''
      },
      timeline: [
        { t: '22:49:02', title: '订单创建', m: '船员端提交 · 货物与位置信息完整', s: 'done' },
        { t: '22:49:12', title: '受理预判', m: '预计 00:24 驶入 · 晚于 45 分钟时间窗', s: 'bad' },
        { t: '待判定', title: '人工判定', m: '受理等待入段，或拒单并说明原因', s: 'now' }
      ],
      notes: [{ t: '22:49:12', who: '系统', act: '驶入时间过晚 · 转人工', tag: '超出时间窗' }]
    },
    {
      id: 'AD-24142', customer: '何先生', mid: 'M-3320', ship: '外港货 516', weight: '调度核定中',
      status: '等待受理', drone: '—', eta: '等待人工复核', sla: '预测不会驶入', slaMin: 0,
      method: 'manual', handlers: '系统', records: 2, exception: true, created: '22:50',
      acceptance: {
        kind: 'review', position: '服务航段外 · 航向背离入口', prediction: '预测不会驶入服务航段',
        etaIn: '—', wakeAt: '—', wakeAhead: '无驶入趋势',
        window: '订单时间窗 45 分钟', decision: '转人工 · 待判定',
        trigger: '不会驶入服务航段，需拒单或转人工处理',
        lastCheck: '22:50:08', resolved: false, rejectReason: ''
      },
      timeline: [
        { t: '22:50:02', title: '订单创建', m: '船员端提交', s: 'done' },
        { t: '22:50:08', title: '受理预判', m: '不在服务航段且预测不会驶入', s: 'bad' },
        { t: '待判定', title: '人工判定', m: '拒单并说明原因，或转人工持续跟进', s: 'now' }
      ],
      notes: [{ t: '22:50:08', who: '系统', act: '不会驶入 · 转人工判定', tag: '航段预判' }]
    }
  ];
  orders = acceptanceOrders.concat(orders);

  /* ---------- 告警 ---------- */
  var alerts = [
    {
      id: 'AL-8821', level: 'L3', title: '阵风超限', drone: 'D-03', order: 'AD-24121',
      /* B-48 风况告警一级 8.0 m/s · B-46 风况熔断 14.0 m/s · B-49 风速突变 0.5 m/s²/10s */
      desc: '阵风 9.4 m/s（B-48 告警阈值 8.0），持续 12 s · 接近 B-46 熔断 14.0',
      claim: '陈', closed: false, auto: false, rule: 'R-07 v3.2 · 风况包络', time: '22:41:09', countdown: 9,
      actions: ['中止接近 · 悬停 900 m（22:41:06，可回滚）', '冻结区域派单', '通知 2 位用户改约'],
      records: [
        { t: '22:41:06', who: '系统', act: '中止接近 · 悬停', tag: 'R-07' },
        { t: '22:41:15', who: '陈', act: '认领告警', tag: '认领' },
        { t: '22:41:52', who: '系统', act: '推送用户改约通知', tag: '通知' }
      ]
    },
    {
      /* B-20 船位走廊半宽 50 m · B-31 偏航角 20° · B-32 偏航驻留 120 s */
      id: 'AL-8822', level: 'L2', title: '船位降级 P2', drone: '—', order: 'AD-24124',
      desc: '游艇 12 号 · 漂移 46 m（接近 B-20 走廊 50 m），需人工复核船位',
      claim: null, closed: false, auto: false, rule: 'R-05 v2.0 · 船位走廊', time: '22:40:31', countdown: 38,
      actions: ['请求 AIS 重定位', '暂停该船派单', '电联船东确认'],
      records: [{ t: '22:40:31', who: '系统', act: '生成告警 · 船位 P2', tag: 'R-05' }]
    },
    {
      /* B-14 失联判定窗口 30 s · B-15 灭失判定窗口 120 s */
      id: 'AL-8819', level: 'L2', title: '链路抖动', drone: 'D-03', order: 'AD-24121',
      desc: '丢包 8% 持续 30 s（B-14 失联窗口 30 s），RTT 峰值 640 ms',
      claim: null, closed: false, auto: false, rule: 'R-02 v1.9', time: '22:38:20', countdown: 72,
      actions: ['切换备用链路', '降低图传码率', '准备接管'],
      records: [{ t: '22:38:20', who: '系统', act: '切换备用链路', tag: 'R-02' }]
    },
    {
      /* B-02 择机电量下界 30% · B-04 低电量触发 20% / 清除 30% / 严重 10% */
      id: 'AL-8815', level: 'L1', title: '电量偏差', drone: 'D-12', order: 'AD-24133',
      desc: '预测降落余量 -7%，仍高于 B-04 严重线 10%',
      claim: null, closed: false, auto: true, rule: 'R-14 v1.1', time: '22:36:02', countdown: 0,
      actions: ['自动降低巡航速度 3 m/s'],
      records: [{ t: '22:36:02', who: '系统', act: '降速并重算 ETA', tag: 'R-14' }]
    },
    {
      id: 'AL-8810', level: 'L1', title: '降落区占用', drone: 'D-05', order: 'AD-24102',
      desc: 'A3 驿站有人停留 40 s，已复飞一次', claim: null, closed: true, auto: true,
      rule: 'R-21 v1.0', time: '22:30:11', countdown: 0,
      actions: ['复飞等待', '语音告警驿站人员'],
      records: [{ t: '22:30:11', who: '系统', act: '复飞并等待 40 s', tag: 'R-21' }]
    },
    {
      id: 'AL-8802', level: 'L1', title: '视觉置信低', drone: 'D-03', order: 'AD-24121',
      desc: '船体置信 0.71 低于 0.80，复飞一次后恢复', claim: null, closed: true, auto: true,
      rule: 'R-08 v2.2', time: '22:22:40', countdown: 0,
      actions: ['复飞重试'],
      records: [{ t: '22:22:40', who: '系统', act: '复飞重试成功', tag: 'R-08' }]
    },
    {
      id: 'AL-8798', level: 'L1', title: '自动改派', drone: 'D-12', order: 'AD-24133',
      desc: '评分 91 ≥ 85，自动改派完成', claim: null, closed: true, auto: true,
      rule: 'R-03 v4.0', time: '22:35:12', countdown: 0,
      actions: ['改派 D-12'],
      records: [{ t: '22:35:12', who: '系统', act: '自动改派 D-12', tag: 'R-03' }]
    },
    {
      id: 'AL-8791', level: 'L1', title: '超时预警', drone: '—', order: 'AD-24128',
      desc: '预计超时 3 min，已通知用户改约', claim: null, closed: true, auto: true,
      rule: 'R-16 v1.3', time: '22:10:02', countdown: 0,
      actions: ['推送延误通知'],
      records: [{ t: '22:10:02', who: '系统', act: '推送延误通知', tag: 'R-16' }]
    }
  ];

  /* ---------- 自动化流水 ---------- */
  var flows = [
    { t: '22:41:06', rule: 'R-07 v3.2', target: 'D-03', cond: '阵风 9.4 > 8.0 持续 12 s', action: '中止接近 · 悬停', result: '成功', rollback: true, order: 'AD-24121' },
    { t: '22:40:58', rule: 'R-11 v1.8', target: 'AD-24124', cond: '放行前 20 min 未完成门二', action: '自动催办值班长', result: '成功', rollback: false, order: 'AD-24124' },
    { t: '22:40:33', rule: 'R-12 v2.1', target: 'AD-24118', cond: '会合窗口剩余 90 s', action: '延长窗口 +90 s', result: '成功', rollback: true, order: 'AD-24118' },
    { t: '22:35:12', rule: 'R-03 v4.0', target: 'AD-24133', cond: '评分 91 ≥ 85 且无惩罚', action: '自动改派 D-12', result: '成功', rollback: true, order: 'AD-24133' },
    { t: '22:31:44', rule: 'R-07 v3.2', target: 'D-19', cond: '空域 B1 净空受限', action: '冻结该机体派单', result: '成功', rollback: true, order: '—' },
    { t: '22:28:09', rule: 'R-15 v1.2', target: 'AD-24102', cond: '签收照片缺失', action: '重推用户补拍', result: '成功', rollback: false, order: 'AD-24102' },
    { t: '22:24:51', rule: 'R-09 v2.4', target: 'AD-24109', cond: '等待接收 2 次未响应', action: '升级 L2 · 通知值班长', result: '成功', rollback: false, order: 'AD-24109' },
    { t: '22:19:37', rule: 'R-03 v4.0', target: 'AD-24127', cond: '候选 3 个 · Top1 92 分', action: '进入 60 s 人工窗口', result: '等待', rollback: false, order: 'AD-24127' },
    { t: '22:12:03', rule: 'R-18 v0.9', target: 'D-05', cond: '返航电量预测偏差 7%', action: '建议下轮保养', result: '跳过', rollback: false, order: '—' },
    { t: '21:58:20', rule: 'R-03 v4.0', target: 'AD-24098', cond: '取消失败 · 用户已撤单', action: '自动改派', result: '失败', rollback: false, order: 'AD-24098' },
    { t: '21:52:11', rule: 'R-06 v1.4', target: 'D-21', cond: '电池温度 41 ℃ 超阈值', action: '暂停接单 · 强制散热', result: '成功', rollback: true, order: '—' },
    { t: '21:44:05', rule: 'R-16 v1.3', target: 'AD-24102', cond: 'ETA 偏差 > 4 min', action: '推送延误预警', result: '成功', rollback: false, order: 'AD-24102' }
  ];

  /* ---------- 审计 ---------- */
  var audit = [
    { t: '22:42:03', who: '陈 · 调度员', obj: 'AD-24118', act: '输入处置结论（未提交）', basis: '—', result: '草稿', check: '—' },
    { t: '22:41:15', who: '陈 · 调度员', obj: 'AL-8821', act: '认领 L3 告警', basis: 'R-07 命中', result: '成功', check: '副本 李工' },
    { t: '22:41:06', who: '系统 · R-07', obj: 'D-03', act: '中止接近 · 悬停 900 m', basis: '阵风超限 12 s', result: '成功', check: '可回滚' },
    { t: '22:39:02', who: '系统 · R-11', obj: 'AD-24124', act: '触发调度 · 航线确认与起飞时刻回填', basis: '两关剪枝通过', result: '成功', check: '—' },
    { t: '22:35:12', who: '系统 · R-03', obj: 'AD-24133', act: '自动择优派单 D-12', basis: '评分 91', result: '成功', check: '可回滚' },
    { t: '22:24:51', who: '系统 · R-09', obj: 'AD-24109', act: '升级 L2 并通知值班长', basis: '2 次未响应', result: '成功', check: '—' },
    { t: '22:11:05', who: '系统 · R-03', obj: 'AD-24118', act: '落巢回收后重派确认', basis: '货物回库', result: '通过', check: '陈 复核' },
    { t: '21:48:30', who: '王 · 调度员', obj: 'AD-24098', act: '取消订单', basis: '用户来电撤单', result: '通过', check: '陈 复核' },
    { t: '21:20:14', who: '陈 · 调度员', obj: 'D-03', act: '强制返航', basis: '链路抖动', result: '被驳回', check: '李工 驳回' },
    { t: '20:52:41', who: '系统 · R-07', obj: 'AD-24133', act: '回滚重派计划', basis: '误判 · 人工修正', result: '成功', check: '陈 双签' },
    { t: '20:31:10', who: '李工 · 值班长', obj: '阈值 R-07', act: '临时收紧 20%', basis: '夜航风险', result: '通过', check: '陈 复核' },
    { t: '19:58:22', who: '王 · 调度员', obj: 'AD-24098', act: '交接后恢复任务', basis: '船位恢复 P0', result: '通过', check: '陈 复核' }
  ];

  /* ---------- 机队（A 类：机型/抗风/载重/续航/巡航/能耗） ---------- */
  var drones = [
    /* 每架机补全 A 类 1.1 属性：机型、抗风等级、最大载重、续航、巡航速度、耗电速率 */
    { id: 'D-03', model: 'CW-25 物流版', windMax: 14.0, payloadMax: '25 kg', endurance: '95 min', cruiseSpeed: '10 m/s', power: '1.1 Ah/km', state: '悬停 · 告警', tone: 'r', soc: 31, pos: '海上 900 m', task: '待定性', station: 'A3' },
    { id: 'D-07', model: 'CW-25 物流版', windMax: 14.0, payloadMax: '25 kg', endurance: '95 min', cruiseSpeed: '10 m/s', power: '1.1 Ah/km', state: '任务中', tone: 'b', soc: 42, pos: '会合段', task: 'AD-24118', station: 'A2' },
    { id: 'D-12', model: 'CW-15 轻载版', windMax: 12.0, payloadMax: '15 kg', endurance: '80 min', cruiseSpeed: '8 m/s',  power: '0.9 Ah/km', state: '任务中', tone: 'b', soc: 74, pos: '巡航', task: 'AD-24133', station: 'A3' },
    { id: 'D-05', model: 'CW-15 轻载版', windMax: 12.0, payloadMax: '15 kg', endurance: '80 min', cruiseSpeed: '8 m/s',  power: '0.9 Ah/km', state: '返航', tone: 'd', soc: 58, pos: 'B 航道', task: '—', station: 'A2' },
    { id: 'D-19', model: 'CW-15 轻载版', windMax: 12.0, payloadMax: '15 kg', endurance: '80 min', cruiseSpeed: '8 m/s',  power: '0.9 Ah/km', state: '限飞', tone: 'a', soc: 92, pos: 'B1 驿站', task: '—', station: 'B1' },
    { id: 'D-21', model: 'CW-25 物流版', windMax: 14.0, payloadMax: '25 kg', endurance: '95 min', cruiseSpeed: '10 m/s', power: '1.1 Ah/km', state: '可用', tone: 'g', soc: 88, pos: 'A2 驿站', task: '—', station: 'A2' }
  ];

  /* B-02 择机电量下界 30% · B-04 低电量触发 20% / 清除 30% / 严重 10% · B-53 末段接近 50 m */

  /* ---------- 派单候选 ---------- */
  var candidates = {
    'AD-24127': [
      { id: 'D-12', station: 'A3', dist: '1.8 km', soc: 86, score: 92, parts: [38, 26, 19, 8], penalty: '', pen: 0, tags: ['空闲', '夜航资质'] },
      { id: 'D-05', station: 'A2', dist: '2.6 km', soc: 64, score: 78, parts: [34, 22, 16, 6], penalty: '返航未落定 −6', pen: -6, tags: ['返航途中'] },
      { id: 'D-19', station: 'B1', dist: '4.1 km', soc: 92, score: 61, parts: [22, 25, 20, 4], penalty: '净空受限 −12 / 缺夜航 −8', pen: -20, tags: ['B1 净空受限'] }
    ],
    'AD-24140': [
      { id: 'D-21', station: 'A2', dist: '1.2 km', soc: 88, score: 94, parts: [39, 27, 20, 8], penalty: '', pen: 0, tags: ['空闲', '夜航资质'] },
      { id: 'D-12', station: 'A3', dist: '3.4 km', soc: 74, score: 81, parts: [31, 24, 18, 8], penalty: '', pen: 0, tags: ['任务间隙'] },
      { id: 'D-05', station: 'A2', dist: '2.9 km', soc: 58, score: 69, parts: [33, 19, 16, 6], penalty: '电量偏低 −5', pen: -5, tags: ['返航途中'] }
    ]
  };

  /* ---------- 放行检查项 ---------- */
  var checks = [
    { n: '螺旋桨紧固与桨距', v: '自动', mode: 'auto' },
    { n: '机体外观与结构', v: '人工 · 拍照', mode: 'man' },
    { n: '电机与电调自检', v: '4 / 4 正常', mode: 'auto' },
    { n: '电池健康度', v: '96%', mode: 'auto' },
    { n: '电池温度', v: '31 ℃', mode: 'auto' },
    { n: 'GPS 卫星 / HDOP', v: '18 · 0.7', mode: 'auto' },
    { n: 'IMU 与罗盘偏差', v: '1.2°', mode: 'auto' },
    { n: '控制链路 RTT', v: '218 ms', mode: 'auto' },
    { n: '图传延迟与丢包', v: '82 ms · 0%', mode: 'auto' },
    { n: '降落区净空', v: '人工 · 拍照', mode: 'man' },
    { n: '载荷固定与重心', v: '人工 · 拍照', mode: 'man' },
    { n: '应急伞与迫降自检', v: '通过', mode: 'auto' },
    { n: '气象窗口', v: '6.4 / 8.0 m/s', mode: 'auto' },
    { n: '空域与 NOTAM', v: '已避让', mode: 'auto' },
    { n: '任务与资质匹配', v: '夜航 ✓', mode: 'auto' }
  ];

  /* ---------- 交接 ---------- */
  var handover = [
    { id: 'h1', title: 'AL-8821 定性结论未提交', desc: 'D-03 仍悬停，电量 31%。建议 06:10 前决定改派或返航，否则触发强制返航。', tone: 'r', done: false },
    { id: 'h2', title: 'AD-24109 仍无人接收', desc: '已提醒 3 次，客户电话未接通。建议挂起该单，06:30 后转次日首班。', tone: 'a', done: false },
    { id: 'h3', title: 'D-05 保养建议待批', desc: '电池 3 号组循环 412 次。建议今日白天送检，不影响今夜班次。', tone: 'a', done: false }
  ];

  var batteries = [
    { id: 'B-01', health: '健康 97%', tone: 'g', loc: 'A2' },
    { id: 'B-02', health: '健康 96%', tone: 'g', loc: 'A2' },
    { id: 'B-03', health: '循环 412 次 · 待检', tone: 'a', loc: 'A3' },
    { id: 'B-04', health: '充电中 64%', tone: 'd', loc: 'A3' }
  ];

  var events = [
    { t: '22:41:09', who: 'AL-8821', cls: 'x', msg: '阵风 9.4 > 8.0 持续 12 s' },
    { t: '22:41:06', who: 'D-03', cls: 'w', msg: '中止接近 · 悬停 900 m' },
    { t: '22:41:02', who: 'D-07', cls: 'i', msg: '视觉锁定 置信 0.94' },
    { t: '22:40:58', who: 'AD-24124', cls: 'e', msg: '门二 空域 通过' },
    { t: '22:40:51', who: 'AD-24109', cls: 'w', msg: '无人接收 第 2 次提醒' },
    { t: '22:40:33', who: '系统', cls: 'i', msg: 'ETA 重算 +38 s 窗口内' },
    { t: '22:40:12', who: 'D-12', cls: 'e', msg: '巡航 高度 90 m 正常' }
  ];

  return {
    orders: orders,
    alerts: alerts,
    flows: flows,
    audit: audit,
    drones: drones,
    candidates: candidates,
    checks: checks,
    handover: handover,
    batteries: batteries,
    events: events
  };
})();
