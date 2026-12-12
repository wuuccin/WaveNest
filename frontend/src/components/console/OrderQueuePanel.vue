<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  rows: { type: Array, default: () => [] },
  selectedId: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' }
})
const emit = defineEmits(['select', 'detail', 'create'])

const filter = ref('全部')
const keyword = ref('')
const filters = ['全部', '进行中', '待调度', '异常']
const terminal = new Set(['已完成', '已拒绝', '失败', '异常终止'])
const waiting = new Set(['待受理', '已受理待唤醒', '待调度', '调度中', '已派发'])

function groupOf(row) {
  if (terminal.has(row.status)) {
    return row.status === '已完成' ? '已完成' : '异常'
  }
  return waiting.has(row.status) ? '待调度' : '进行中'
}
const filtered = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  return props.rows.filter(row => {
    if (filter.value !== '全部' && groupOf(row) !== filter.value) return false
    if (!text) return true
    return [row.orderId, row.shipName, row.shipMmsi, row.goodsType, row.droneId]
      .filter(Boolean)
      .some(value => String(value).toLowerCase().includes(text))
  })
})
const time = ts => ts ? new Date(ts).toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'
const statusClass = status => ({
  done: status === '已完成',
  danger: ['失败', '异常终止', '已拒绝'].includes(status),
  active: ['去程中', '末段交接中', '返航中'].includes(status),
  waiting: waiting.has(status)
})
</script>

<template>
  <div class="wn-orders">
    <div class="wn-orders-toolbar">
      <div class="wn-segment" role="group" aria-label="订单状态筛选">
        <button
          v-for="item in filters"
          :key="item"
          type="button"
          :class="{ active: filter === item }"
          @click="filter = item"
        >{{ item }}</button>
      </div>
      <label class="wn-search">
        <span class="sr-only">搜索订单</span>
        <input v-model="keyword" type="search" placeholder="搜索订单、船舶、无人机" />
      </label>
    </div>

    <p v-if="error" class="wn-inline-alert" role="status">任务列表读取失败：{{ error }}。当前展示上一次成功结果。</p>
    <div v-if="loading && !rows.length" class="wn-empty">正在读取订单…</div>

    <ul v-else-if="filtered.length" class="wn-order-list">
      <li
        v-for="row in filtered"
        :key="row.orderId"
        :class="{ selected: selectedId === row.orderId }"
        tabindex="0"
        @click="emit('select', row.orderId)"
        @keydown.enter="emit('select', row.orderId)"
      >
        <header>
          <strong>{{ row.orderId }}</strong>
          <span class="wn-status" :class="statusClass(row.status)">{{ row.status }}</span>
        </header>
        <div class="wn-order-meta">
          <span>船舶<b>{{ row.shipName || '未记录' }}</b><small>{{ row.shipMmsi || '——' }}</small></span>
          <span>货物<b>{{ row.goodsType || '品类未记录' }}</b><small>{{ row.goodsWeightKg ? `${row.goodsWeightKg} kg` : '重量未记录' }}</small></span>
          <span>无人机<b>{{ row.droneId || '待分配' }}</b><small>{{ row.priorityLabel }}</small></span>
        </div>
        <footer>
          <time>{{ time(row.eventTs) }}</time>
          <button type="button" class="wn-link" @click.stop="emit('detail', row.orderId)">查看任务详情 →</button>
        </footer>
      </li>
    </ul>

    <div v-else class="wn-empty">
      <strong>{{ rows.length ? '当前筛选没有订单' : error ? '订单数据暂不可用' : '暂无订单' }}</strong>
      <span>{{ rows.length ? '调整筛选条件或搜索关键词。' : error ? '请检查服务连接，然后刷新数据。' : '当前还没有提交的配送订单。' }}</span>
      <button type="button" class="wn-btn ghost" @click="emit('create')">新建订单</button>
    </div>

    <footer class="wn-orders-foot">
      <span>共 {{ filtered.length }} 条 · 全部 {{ rows.length }} 条</span>
      <button type="button" class="wn-btn ghost" @click="emit('create')">＋ 新建订单</button>
    </footer>
  </div>
</template>
