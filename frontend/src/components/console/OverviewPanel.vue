<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import * as echarts from 'echarts'
import { useOpsStore, useOrderStore } from '../../stores'

const ops = useOpsStore()
const orders = useOrderStore()
const chartTarget = ref(null)
let chart = null

const stats = computed(() => ops.statistics)
const finished = computed(() => stats.value?.finishedCount ?? 0)
const terminal = computed(() => stats.value?.terminalCount ?? 0)
const successRate = computed(() => {
  const denominator = finished.value + terminal.value
  return denominator ? `${Math.round(finished.value / denominator * 100)}%` : '—'
})
const averageDelivery = computed(() => {
  const completed = ops.tasks.filter(task => task.statusCode === 'FINISHED' && task.createTime)
  const durations = completed.flatMap(task => {
    const order = orders.byId[task.orderId]
    const created = new Date(task.createTime).getTime()
    const finishedAt = Number(order?.eventTs)
    if (!Number.isFinite(created) || !Number.isFinite(finishedAt) || finishedAt <= created) return []
    return [finishedAt - created]
  })
  if (!durations.length) return '—'
  const minutes = Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length / 60000)
  return minutes >= 60 ? `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分` : `${minutes} 分钟`
})
const integrity = computed(() => {
  const samples = Number(ops.flightStatistics?.samples)
  const imputed = Number(ops.flightStatistics?.imputedSamples)
  if (!Number.isFinite(samples) || samples <= 0) return null
  return Math.round((samples - (Number.isFinite(imputed) ? imputed : 0)) / samples * 100)
})

function render() {
  if (!chart) return
  const rows = stats.value?.byStatus || []
  chart.setOption({
    grid: { top: 16, right: 16, bottom: 52, left: 40 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'category',
      data: rows.map(row => row.label),
      axisLabel: { interval: 0, rotate: 40, fontSize: 10, color: '#6c8190' },
      axisLine: { lineStyle: { color: '#dbe6ea' } },
      axisTick: { show: false }
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: { color: '#6c8190', fontSize: 10 },
      splitLine: { lineStyle: { color: '#eef3f5' } }
    },
    series: [{
      type: 'bar',
      barWidth: 18,
      data: rows.map(row => row.count),
      itemStyle: { color: '#0f9d8f', borderRadius: [4, 4, 0, 0] }
    }]
  }, true)
}

onMounted(() => {
  chart = echarts.init(chartTarget.value)
  render()
  window.addEventListener('resize', resize)
})
onUnmounted(() => {
  window.removeEventListener('resize', resize)
  chart?.dispose()
  chart = null
})
function resize() { chart?.resize() }
watch(stats, render, { deep: true })
</script>

<template>
  <div class="wn-overview">
    <div class="wn-kpis">
      <article>
        <span>完成订单</span>
        <strong>{{ finished }}</strong>
        <small>总订单 {{ stats?.totalOrders ?? '—' }} 单</small>
      </article>
      <article>
        <span>完成成功率</span>
        <strong>{{ successRate }}</strong>
        <small>完成 {{ finished }} · 终止 {{ terminal }}</small>
      </article>
      <article>
        <span>平均送达</span>
        <strong>{{ averageDelivery }}</strong>
        <small>按已完成订单的下单到完成计算</small>
      </article>
      <article>
        <span>在飞任务</span>
        <strong>{{ stats?.inFlightCount ?? '—' }}</strong>
        <small>去程、末段交接、返航合计</small>
      </article>
    </div>

    <p v-if="ops.statisticsError" class="wn-inline-alert">统计接口读取失败：{{ ops.statisticsError }}</p>

    <section class="wn-card-block">
      <header class="wn-block-head"><h4>订单状态分布</h4><span>后端按十二态全量计数</span></header>
      <div ref="chartTarget" class="wn-status-chart"></div>
    </section>

    <section class="wn-card-block">
      <header class="wn-block-head"><h4>飞行记录质量</h4><span>来自飞行记录仓真实样本</span></header>
      <div v-if="integrity !== null" class="wn-quality">
        <div class="wn-quality-value">
          <strong>{{ integrity }}%</strong>
          <span>原始遥测占比</span>
        </div>
        <dl>
          <div><dt>飞行架次</dt><dd>{{ ops.flightStatistics?.flights ?? '—' }}</dd></div>
          <div><dt>遥测样本</dt><dd>{{ ops.flightStatistics?.samples ?? '—' }}</dd></div>
          <div><dt>推算补点</dt><dd>{{ ops.flightStatistics?.imputedSamples ?? '—' }}</dd></div>
        </dl>
      </div>
      <p v-else class="wn-muted">飞行记录仓暂无样本。完成一次飞行任务后，这里显示真实样本统计。</p>
      <p v-if="ops.flightStatisticsError" class="wn-inline-alert">飞行记录统计读取失败：{{ ops.flightStatisticsError }}</p>
    </section>

    <section class="wn-card-block wn-scope">
      <header class="wn-block-head"><h4>指标口径说明</h4><span>不展示没有数据源的估算值</span></header>
      <ul>
        <li>能耗对比与轨迹预测误差目前没有后端统计接口，界面不使用演示值或主观估算填充。</li>
        <li>平均送达只统计状态为「已完成」且下单时刻有效的订单；缺字段的订单不参与平均。</li>
        <li>飞行记录质量取自回放帧统计，推算补点表示后端为补齐遥测而生成的样本。</li>
      </ul>
    </section>
  </div>
</template>
