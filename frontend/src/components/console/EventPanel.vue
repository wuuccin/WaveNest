<script setup>
import { computed, ref } from 'vue'
import { useEventStore } from '../../stores'

const events = useEventStore()
const filter = ref('全部')
const filters = ['全部', '告警', '状态变更']
const labelOf = { order_state: '订单状态', alarm: '运行告警', rendezvous: '会面点' }
const kindOf = type => type === 'alarm' ? '告警' : '状态变更'
const titleOf = item => {
  if (item.type === 'alarm') return item.data?.alarmType || '运行告警'
  if (item.type === 'rendezvous') return item.data?.locked ? '会面点已锁定' : '会面点已更新'
  return item.data?.orderStatus || '订单状态'
}
const detailOf = item => {
  if (item.type === 'alarm') {
    const target = item.data?.targetId || item.data?.droneId || ''
    return [item.data?.message, target].filter(Boolean).join(' · ') || '告警内容未记录'
  }
  if (item.type === 'rendezvous') {
    const lon = Number(item.data?.lon)
    const lat = Number(item.data?.lat)
    const point = Number.isFinite(lon) && Number.isFinite(lat) ? `${lon.toFixed(4)}°E，${lat.toFixed(4)}°N` : '坐标未记录'
    return `${item.data?.orderId || '未关联订单'} · ${point}`
  }
  return item.data?.orderId || '未关联订单'
}
const filtered = computed(() => events.items.filter(item => filter.value === '全部' || kindOf(item.type) === filter.value))
const time = ts => new Date(ts).toLocaleString('zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
</script>

<template>
  <div class="wn-events">
    <div class="wn-orders-toolbar">
      <div class="wn-segment" role="group" aria-label="事件分类筛选">
        <button v-for="item in filters" :key="item" type="button" :class="{ active: filter === item }" @click="filter = item">{{ item }}</button>
      </div>
      <span class="wn-muted">实时帧最多保留最近 120 条</span>
    </div>
    <ul v-if="filtered.length" class="wn-event-list">
      <li v-for="(item, index) in filtered" :key="`${item.ts}-${index}`" :class="item.type">
        <span class="wn-event-dot" aria-hidden="true"></span>
        <div>
          <header>
            <strong>{{ titleOf(item) }}</strong>
            <span>{{ labelOf[item.type] || item.type }}</span>
            <time>{{ time(item.ts) }}</time>
          </header>
          <p>{{ detailOf(item) }}</p>
        </div>
      </li>
    </ul>
    <div v-else class="wn-empty">
      <strong>暂无事件</strong>
      <span>订单状态变化、会面点更新和运行告警会实时出现在这里。</span>
    </div>
  </div>
</template>
