/* ============================================================
   AeroDrop 文档 · 图表与流程图
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Mermaid ---------- */
  if (typeof mermaid !== 'undefined') {
    mermaid.initialize({
      startOnLoad: true,
      theme: 'base',
      securityLevel: 'loose',
      fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
      themeVariables: {
        primaryColor: '#F2F7FD',
        primaryTextColor: '#1D1D1F',
        primaryBorderColor: '#C9DDF2',
        lineColor: '#A9B6C6',
        secondaryColor: '#F5F5F9',
        tertiaryColor: '#FFFFFF',
        fontSize: '13px',
        nodeBorder: '#C9DDF2',
        clusterBkg: '#FFFFFF',
        clusterBorder: '#E3E3E8',
        edgeLabelBackground: '#FFFFFF',
        titleColor: '#1D1D1F'
      },
      flowchart: { curve: 'basis', padding: 14 },
      state: { nodeSpacing: 40, rankSpacing: 56 }
    });
  }

  if (typeof echarts === 'undefined') return;

  var style = getComputedStyle(document.documentElement);
  var accent  = style.getPropertyValue('--accent').trim()  || '#0071E3';
  var accent2 = style.getPropertyValue('--accent-2').trim() || '#5E5CE6';
  var accent3 = style.getPropertyValue('--accent-3').trim() || '#00A6C0';
  var ink     = style.getPropertyValue('--ink').trim()     || '#1D1D1F';
  var muted   = style.getPropertyValue('--muted').trim()   || '#6E6E73';
  var rule    = style.getPropertyValue('--rule').trim()    || '#E3E3E8';
  var bg2     = style.getPropertyValue('--bg2').trim()     || '#FFFFFF';

  var FONT = '-apple-system, PingFang SC, Microsoft YaHei, sans-serif';

  function mount(id, option) {
    var el = document.getElementById(id);
    if (!el) return null;
    var chart = echarts.init(el, null, { renderer: 'svg' });
    chart.setOption(option);
    window.addEventListener('resize', function () { chart.resize(); });
    return chart;
  }

  /* ---------- 图 7-1 异常类型分布 ---------- */
  (function () {
    var data = [
      { name: '气象超限（风/雨/能见度）', v: 22 },
      { name: '无人接收 / 未到甲板', v: 16 },
      { name: '船位漂移超圈', v: 14 },
      { name: '空域临时管制', v: 12 },
      { name: '运力冲突与排队', v: 11 },
      { name: '通信链路中断', v: 9 },
      { name: '商品缺货与超重', v: 8 },
      { name: '支付与计费异常', v: 5 },
      { name: '设备故障', v: 3 }
    ].sort(function (a, b) { return a.v - b.v; });

    mount('chart-exception', {
      animation: false,
      grid: { left: 8, right: 46, top: 12, bottom: 12, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, appendToBody: true,
        valueFormatter: function (v) { return v + '%'; } },
      xAxis: {
        type: 'value', max: 26,
        axisLabel: { color: muted, fontSize: 11, formatter: '{value}%' },
        splitLine: { lineStyle: { color: rule, type: 'dashed' } },
        axisLine: { show: false }, axisTick: { show: false }
      },
      yAxis: {
        type: 'category',
        data: data.map(function (d) { return d.name; }),
        axisLabel: { color: ink, fontSize: 12 },
        axisLine: { show: false }, axisTick: { show: false }
      },
      series: [{
        type: 'bar', barWidth: 13, data: data.map(function (d) { return d.v; }),
        itemStyle: {
          borderRadius: [0, 4, 4, 0],
          color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
            { offset: 0, color: accent3 }, { offset: 1, color: accent }
          ])
        },
        label: { show: true, position: 'right', color: muted, fontSize: 11,
          formatter: '{c}%', fontFamily: FONT }
      }]
    });
  })();

  /* ---------- 图 8-1 各阶段下发频率与注意力 ---------- */
  (function () {
    var stages = ['待接单', '起飞', '巡航', '会合', '悬停下放'];
    var hz = [0.1, 0.33, 0.33, 1, 2];
    var attn = [15, 55, 45, 88, 100];

    mount('chart-freq', {
      animation: false,
      legend: { top: 0, right: 0, itemWidth: 12, itemHeight: 8,
        textStyle: { color: muted, fontSize: 11, fontFamily: FONT } },
      grid: { left: 8, right: 8, top: 44, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', appendToBody: true },
      xAxis: {
        type: 'category', data: stages,
        axisLabel: { color: ink, fontSize: 12 },
        axisLine: { lineStyle: { color: rule } }, axisTick: { show: false }
      },
      yAxis: [
        { type: 'value', name: 'Hz', nameTextStyle: { color: muted, fontSize: 10 },
          max: 2.4, axisLabel: { color: muted, fontSize: 10 },
          splitLine: { lineStyle: { color: rule, type: 'dashed' } },
          axisLine: { show: false }, axisTick: { show: false } },
        { type: 'value', name: '注意力', nameTextStyle: { color: muted, fontSize: 10 },
          max: 100, axisLabel: { color: muted, fontSize: 10, formatter: '{value}' },
          splitLine: { show: false }, axisLine: { show: false }, axisTick: { show: false } }
      ],
      series: [
        {
          name: '遥测下发频率', type: 'bar', barWidth: 34, data: hz,
          itemStyle: { color: accent, borderRadius: [5, 5, 0, 0], opacity: 0.92 },
          label: { show: true, position: 'top', color: muted, fontSize: 10,
            formatter: function (p) { return p.value + '×/s'; } }
        },
        {
          name: '用户注意力强度', type: 'line', yAxisIndex: 1, data: attn,
          smooth: true, symbol: 'circle', symbolSize: 6,
          lineStyle: { color: accent2, width: 2 },
          itemStyle: { color: accent2 },
          areaStyle: { color: 'rgba(94,92,230,0.08)' }
        }
      ]
    });
  })();

  /* ---------- 图 15-1 主漏斗 ---------- */
  (function () {
    var raw = [
      { name: '首页曝光', value: 100 },
      { name: '进入下单', value: 62 },
      { name: '提交支付', value: 41 },
      { name: '支付成功', value: 36 },
      { name: '成功起飞', value: 33 },
      { name: '交付成功', value: 31 }
    ];

    mount('chart-funnel', {
      animation: false,
      tooltip: { trigger: 'item', appendToBody: true, formatter: '{b}：{c}%' },
      series: [{
        type: 'funnel', left: '6%', right: '6%', top: 8, bottom: 8,
        minSize: '26%', maxSize: '100%', sort: 'descending', gap: 3,
        label: { show: true, position: 'inside', color: bg2, fontSize: 12.5,
          fontWeight: 600, fontFamily: FONT, formatter: '{b}  {c}%' },
        labelLine: { show: false },
        itemStyle: { borderWidth: 0 },
        data: raw.map(function (d, i) {
          var colors = ['#0071E3', '#2C8BFF', '#4FA0F5', '#00A6C0', '#5E5CE6', '#7B79EE'];
          return { name: d.name, value: d.value, itemStyle: { color: colors[i] } };
        })
      }]
    });
  })();

  /* ---------- 图 15-2 ETA 误差分布 ---------- */
  (function () {
    var buckets = ['0–1 min', '1–2 min', '2–3 min', '3–5 min', '5–8 min', '> 8 min'];
    var pct = [18, 32, 26, 15, 6, 3];

    mount('chart-eta', {
      animation: false,
      grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', appendToBody: true,
        valueFormatter: function (v) { return v + '%'; } },
      xAxis: {
        type: 'category', data: buckets,
        axisLabel: { color: ink, fontSize: 11.5 },
        axisLine: { lineStyle: { color: rule } }, axisTick: { show: false }
      },
      yAxis: {
        type: 'value', max: 36,
        axisLabel: { color: muted, fontSize: 10, formatter: '{value}%' },
        splitLine: { lineStyle: { color: rule, type: 'dashed' } },
        axisLine: { show: false }, axisTick: { show: false }
      },
      series: [{
        type: 'bar', barWidth: 40, data: pct,
        itemStyle: {
          borderRadius: [6, 6, 0, 0],
          color: function (p) { return p.dataIndex <= 2 ? accent : accent2; }
        },
        label: { show: true, position: 'top', color: muted, fontSize: 10.5,
          formatter: '{c}%', fontFamily: FONT },
        markLine: {
          silent: true, symbol: 'none',
          lineStyle: { color: accent3, type: 'dashed', width: 1.5 },
          label: { formatter: 'P50 目标 ≤ 2 min', color: accent3, fontSize: 10,
            position: 'insideEndTop' },
          data: [{ xAxis: 1.5 }]
        }
      }]
    });
  })();

  /* ---------- 图 10-1 班次内告警量与有效率（调度侧） ---------- */
  (function () {
    var hours = ['08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20'];
    var total = [14, 29, 26, 18, 11, 17, 22, 19, 24, 31, 27, 16, 9];
    var valid = [64, 58, 61, 66, 72, 69, 65, 71, 62, 55, 58, 67, 74];

    mount('chart-ops-alarm', {
      animation: false,
      legend: { top: 0, right: 0, itemWidth: 12, itemHeight: 8,
        textStyle: { color: muted, fontSize: 11, fontFamily: FONT } },
      grid: { left: 8, right: 8, top: 44, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', appendToBody: true },
      xAxis: {
        type: 'category', data: hours,
        axisLabel: { color: ink, fontSize: 11.5, formatter: '{value}:00' },
        axisLine: { lineStyle: { color: rule } }, axisTick: { show: false }
      },
      yAxis: [
        { type: 'value', name: '告警数', nameTextStyle: { color: muted, fontSize: 10 },
          max: 40, axisLabel: { color: muted, fontSize: 10 },
          splitLine: { lineStyle: { color: rule, type: 'dashed' } },
          axisLine: { show: false }, axisTick: { show: false } },
        { type: 'value', name: '有效率', nameTextStyle: { color: muted, fontSize: 10 },
          min: 40, max: 100,
          axisLabel: { color: muted, fontSize: 10, formatter: '{value}%' },
          splitLine: { show: false }, axisLine: { show: false }, axisTick: { show: false } }
      ],
      series: [
        {
          name: 'L2 以上告警数', type: 'bar', barWidth: 20, data: total,
          itemStyle: { color: accent, borderRadius: [4, 4, 0, 0], opacity: 0.9 }
        },
        {
          name: '告警有效率', type: 'line', yAxisIndex: 1, data: valid,
          smooth: true, symbol: 'circle', symbolSize: 5,
          lineStyle: { color: accent2, width: 2 },
          itemStyle: { color: accent2 },
          areaStyle: { color: 'rgba(94,92,230,0.07)' },
          markLine: {
            silent: true, symbol: 'none',
            lineStyle: { color: accent3, type: 'dashed', width: 1.2 },
            label: { formatter: '有效率红线 60%', color: accent3, fontSize: 10,
              position: 'insideEndTop' },
            data: [{ yAxis: 60 }]
          }
        }
      ]
    });
  })();
})();
