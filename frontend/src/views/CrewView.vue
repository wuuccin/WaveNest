<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import MapFrame from '../components/MapFrame.vue'
import CrewOrderForm from '../components/CrewOrderForm.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import { api } from '../api/client'
import { cargoTypeText, etaText } from '../api/adapter'
import { useDroneStore, useOpsStore, useOrderStore, useShipStore } from '../stores'
import { useSessionStore } from '../stores/session'
import { buildStagePredictions, formatCoordinate } from '../utils/historyPrediction'

const props = defineProps({
  initialTab: { type: String, default: 'current' },
  initialOrder: { type: String, default: '' }
})
const emit = defineEmits(['navigate'])
const session = useSessionStore()
const ops = useOpsStore()
const orders = useOrderStore()
const ships = useShipStore()
const drones = useDroneStore()

const tab = ref(['current', 'new', 'history'].includes(props.initialTab) ? props.initialTab : 'current')
const selectedId = ref('')
const historyId = ref(props.initialOrder || '')
const mapOpen = ref(false)
const onMapKeydown = event => { if (event.key === 'Escape') mapOpen.value = false }
const busy = ref(false)
const feedback = ref('')
const feedbackState = ref('')
const receiptTarget = ref(null)
const receipts = ref({})
const stagePredictions = ref([])
const historyLoading = ref(false)
const historyError = ref('')

const stageText = {
  待受理: '订单已提交，等待系统校验。',
  已受理待唤醒: '订单已受理，正在等待起飞条件。',
  待调度: '订单已进入调度队列。',
  调度中: '系统正在为你匹配无人机与机巢。',
  已派发: '无人机已分配，正在准备起飞。',
  去程中: '无人机正在飞向你的船舶。',
  末段交接中: '无人机已到达，正在准备投放货物。',
  返航中: '货物已交接，无人机正在返航。',
  已完成: '订单已完成，感谢使用。',
  已拒绝: '订单未通过受理，请联系调度。',
  失败: '任务失败，货物状态请联系调度确认。',
  异常终止: '任务被叫停，请联系调度确认货物状态。'
}

const rows = computed(() => {
  const list = ops.tasks.map(task => {
    const order = orders.byId[task.orderId]
    const ship = ships.byId[task.shipMmsi]
    return {
      orderId: task.orderId,
      status: order?.orderStatus || task.statusLabel || '未记录',
      shipMmsi: task.shipMmsi || '',
      shipName: ship?.shipName || task.shipMmsi || '未记录',
      goodsType: task.goodsType || '',
      goodsWeightKg: task.goodsWeightKg,
      droneId: task.droneId || '',
      createTime: task.createTime ? new Date(task.createTime).getTime() : null,
      expectedTime: task.expectedTime ? new Date(task.expectedTime).getTime() : null,
      meetTime: task.meetTime ? new Date(task.meetTime).getTime() : null,
      meetPoint: task.meetPoint || null,
      eventTs: order?.eventTs || null
    }
  })
  const known = new Set(list.map(row => row.orderId))
  for (const order of orders.orders) {
    if (known.has(order.orderId)) continue
    list.push({
      orderId: order.orderId,
      status: order.orderStatus,
      shipMmsi: '',
      shipName: '未记录',
      goodsType: order.goodsType || '',
      goodsWeightKg: null,
      droneId: '',
      createTime: null,
      expectedTime: null,
      meetTime: null,
      meetPoint: null,
      eventTs: order.eventTs || null
    })
  }
  return list.sort((left, right) => (right.createTime || 0) - (left.createTime || 0))
})

const taskOf = orderId => ops.tasks.find(task => task.orderId === orderId) || null
const currentRow = computed(() => rows.value.find(row => row.orderId === selectedId.value) || rows.value[0] || null)
const currentOrder = computed(() => currentRow.value ? orders.byId[currentRow.value.orderId] || null : null)
const currentTask = computed(() => currentRow.value ? taskOf(currentRow.value.orderId) : null)
const currentDrone = computed(() => currentTask.value?.droneId ? drones.byId[currentTask.value.droneId] || null : null)
const currentShip = computed(() => currentRow.value?.shipMmsi ? ships.byId[currentRow.value.shipMmsi] || null : ships.current || null)
const currentStatus = computed(() => currentOrder.value?.orderStatus || currentRow.value?.status || '')
const currentStage = computed(() => stageText[currentStatus.value] || '等待后端状态更新。')
const timeline = computed(() => {
  const orderId = currentRow.value?.orderId
  const entries = orderId ? orders.timeline[orderId] || [] : []
  if (entries.length) return entries
  if (!currentRow.value) return []
  return [{ status: currentStatus.value, ts: currentOrder.value?.eventTs || currentRow.value.eventTs || Date.now() }]
})
const eta = computed(() => etaText(currentOrder.value))
const battery = computed(() => Number.isFinite(currentDrone.value?.battery) ? Math.round(currentDrone.value.battery) : null)
const receipt = computed(() => currentRow.value ? receipts.value[currentRow.value.orderId] || null : null)
const canConfirm = computed(() => currentStatus.value === '已完成'
  || (currentStatus.value === '末段交接中' && Boolean(currentTask.value?.droneId)))

const historyRow = computed(() => rows.value.find(row => row.orderId === historyId.value) || null)
const historyOrder = computed(() => historyRow.value ? orders.byId[historyRow.value.orderId] || null : null)
const historyTask = computed(() => historyRow.value ? taskOf(historyRow.value.orderId) : null)
const historyTimeline = computed(() => {
  const entries = historyId.value ? orders.timeline[historyId.value] || [] : []
  if (entries.length) return entries
  if (!historyRow.value) return []
  return [{ status: historyRow.value.status, ts: historyOrder.value?.eventTs || historyRow.value.eventTs || Date.now() }]
})

function selectOrder(orderId) {
  selectedId.value = orderId
}
function confirmReceipt() {
  if (!currentRow.value || busy.value) return
  receiptTarget.value = currentRow.value.orderId
}
async function submitReceipt() {
  const orderId = receiptTarget.value
  if (!orderId) return
  const row = rows.value.find(item => item.orderId === orderId)
  if (!row) { receiptTarget.value = null; return }
  busy.value = true
  try {
    if (row.status === '已完成') {
      receipts.value = { ...receipts.value, [orderId]: { at: Date.now(), local: true } }
      feedback.value = '已记录本次收货确认。'
      feedbackState.value = 'ok'
    } else {
      const task = taskOf(orderId)
      if (!task?.droneId) throw new Error('该订单尚未分配无人机，暂时不能确认收货')
      await api.confirmDelivery({ orderId, uavId: task.droneId })
      receipts.value = { ...receipts.value, [orderId]: { at: Date.now(), local: false } }
      feedback.value = '收货确认已送达服务端，等待订单完成。'
      feedbackState.value = 'ok'
      await refresh()
    }
  } catch (error) {
    feedback.value = `确认收货失败：${error.message}`
    feedbackState.value = 'warn'
  } finally {
    busy.value = false
    receiptTarget.value = null
  }
}

async function refresh() {
  await Promise.allSettled([
    api.orders().then(payload => orders.snapshot(payload)),
    ops.refreshTasks()
  ])
}

async function loadHistory(orderId) {
  historyId.value = orderId
  stagePredictions.value = []
  historyError.value = ''
  if (!orderId) return
  historyLoading.value = true
  try {
    const data = await api.replay(orderId)
    stagePredictions.value = buildStagePredictions(data.frames || [])
  } catch (error) {
    historyError.value = error.status === 404 ? '该订单还没有可用的历史飞行记录。' : `历史记录读取失败：${error.message}`
  } finally {
    historyLoading.value = false
  }
}

function onOrderCreated(order) {
  feedback.value = `订单 ${order.orderId} 已提交。`
  feedbackState.value = 'ok'
  void refresh().then(() => {
    if (order.orderId) selectedId.value = order.orderId
    tab.value = 'current'
  })
}

watch(rows, list => {
  if (!list.length) return
  if (selectedId.value && list.some(row => row.orderId === selectedId.value)) return
  const active = list.find(row => !['已完成', '已拒绝', '失败', '异常终止'].includes(row.status))
  selectedId.value = (active || list[0]).orderId
}, { immediate: true })

watch(() => props.initialTab, value => {
  if (value && ['current', 'new', 'history'].includes(value)) tab.value = value
})
watch(() => props.initialOrder, value => {
  if (!value) return
  historyId.value = value
  tab.value = 'history'
  void loadHistory(value)
})

let timer
onMounted(async () => {
  window.addEventListener('keydown', onMapKeydown)
  await refresh()
  if (props.initialOrder) {
    tab.value = 'history'
    void loadHistory(props.initialOrder)
  }
  timer = setInterval(() => { void refresh() }, 5000)
})
onUnmounted(() => { clearInterval(timer); window.removeEventListener('keydown', onMapKeydown) })

const timeText = ts => ts ? new Date(ts).toLocaleString('zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
</script>

<template>
  <div class="wn-page wn-crew-page">
    <header class="wn-page-head">
      <div>
        <p class="wn-breadcrumb">WAVENEST / 船员端</p>
        <h1>我的配送</h1>
        <p class="wn-page-sub">提交物资需求，查看无人机与船舶位置，货物到达后确认收货。</p>
      </div>
      <div class="wn-page-actions">
        <button type="button" class="wn-btn ghost" @click="refresh">刷新</button>
        <button v-if="tab === 'current' && currentRow" type="button" class="wn-btn ghost" @click="mapOpen = true">查看配送位置 ↗</button>
        <button type="button" class="wn-btn primary" @click="tab = 'new'">＋ 新建订单</button>
      </div>
    </header>

    <nav class="wn-tabs" role="tablist" aria-label="船员端功能">
      <button type="button" role="tab" :aria-selected="tab === 'current'" :class="{ active: tab === 'current' }" @click="tab = 'current'">当前订单</button>
      <button type="button" role="tab" :aria-selected="tab === 'new'" :class="{ active: tab === 'new' }" @click="tab = 'new'">发起订单</button>
      <button type="button" role="tab" :aria-selected="tab === 'history'" :class="{ active: tab === 'history' }" @click="tab = 'history'">历史订单</button>
    </nav>

    <p v-if="feedback" class="wn-feedback" :class="feedbackState" role="status">{{ feedback }}</p>

    <template v-if="tab === 'current'">
      <div v-if="currentRow" class="wn-crew-current">
        <section class="wn-card wn-crew-order">
          <header class="wn-card-head">
            <div>
              <span class="wn-eyebrow">当前订单</span>
              <h2>{{ currentRow.orderId }}</h2>
              <p>{{ currentRow.shipName }} · {{ cargoTypeText({ goodsType: currentRow.goodsType }) }} {{ currentRow.goodsWeightKg ? `${currentRow.goodsWeightKg} kg` : '' }}</p>
            </div>
            <span class="wn-status large" :class="{ done: currentStatus === '已完成', danger: ['失败', '异常终止', '已拒绝'].includes(currentStatus), active: ['去程中', '末段交接中', '返航中'].includes(currentStatus) }">{{ currentStatus }}</span>
          </header>

          <div class="wn-crew-stage">
            <span>当前进行到</span>
            <strong>{{ currentStage }}</strong>
          </div>

          <dl class="wn-crew-facts">
            <div><dt>预计送达</dt><dd>{{ eta }}</dd></div>
            <div><dt>执行无人机</dt><dd>{{ currentTask?.droneId || '待分配' }}</dd></div>
            <div><dt>无人机位置</dt><dd>{{ currentDrone ? formatCoordinate(currentDrone, 4) : '等待位置帧' }}</dd></div>
            <div><dt>船舶位置</dt><dd>{{ currentShip ? formatCoordinate(currentShip, 4) : '等待位置帧' }}</dd></div>
            <div><dt>剩余电量</dt><dd>{{ battery === null ? '暂无遥测' : `${battery}%` }}</dd></div>
            <div><dt>会面点</dt><dd>{{ currentTask?.meetPoint ? formatCoordinate(currentTask.meetPoint, 4) : '等待计算' }}</dd></div>
          </dl>

          <ol class="wn-crew-timeline">
            <li v-for="(entry, index) in timeline" :key="`${entry.status}-${index}`">
              <i></i>
              <div><strong>{{ entry.status }}</strong><span>{{ stageText[entry.status] || '状态已更新' }}</span></div>
              <time>{{ timeText(entry.ts) }}</time>
            </li>
          </ol>

          <footer class="wn-crew-actions">
            <button v-if="!receipt" type="button" class="wn-btn primary" :disabled="!canConfirm" @click="confirmReceipt">确认收货</button>
            <span v-else class="wn-receipt">已于 {{ timeText(receipt.at) }} 确认收货</span>
            <small v-if="!canConfirm && !receipt">无人机到达末段交接时，这里会出现确认收货按钮。</small>
          </footer>
        </section>

      </div>

      <div v-else class="wn-empty big">
        <strong>还没有订单</strong>
        <span>提交一笔配送需求后，这里会显示无人机位置、预计送达和确认收货入口。</span>
        <button type="button" class="wn-btn primary" @click="tab = 'new'">发起第一笔订单</button>
      </div>
    </template>

    <template v-else-if="tab === 'new'">
      <section class="wn-card wn-new-order">
        <header class="wn-card-head">
          <div>
            <span class="wn-eyebrow">发起订单</span>
            <h2>填写配送需求</h2>
            <p>提交后由后端完成受理校验。受理成功会立即出现在当前订单里。</p>
          </div>
        </header>
        <CrewOrderForm @created="onOrderCreated" />
      </section>
    </template>

    <template v-else>
      <div class="wn-history">
        <section class="wn-card wn-history-list">
          <header class="wn-card-head">
            <div><span class="wn-eyebrow">历史订单</span><h2>订单记录</h2></div>
            <span class="wn-muted">{{ rows.length }} 单</span>
          </header>
          <ul v-if="rows.length">
            <li
              v-for="row in rows"
              :key="row.orderId"
              :class="{ active: historyId === row.orderId }"
              tabindex="0"
              @click="loadHistory(row.orderId)"
              @keydown.enter="loadHistory(row.orderId)"
            >
              <div>
                <strong>{{ row.orderId }}</strong>
                <span>{{ row.shipName }} · {{ cargoTypeText({ goodsType: row.goodsType }) }}</span>
                <small>{{ timeText(row.createTime) }}</small>
              </div>
              <span class="wn-status" :class="{ done: row.status === '已完成', danger: ['失败', '异常终止', '已拒绝'].includes(row.status) }">{{ row.status }}</span>
            </li>
          </ul>
          <p v-else class="wn-empty">暂无历史订单。</p>
        </section>

        <section class="wn-card wn-history-detail">
          <template v-if="historyRow">
            <header class="wn-card-head">
              <div>
                <span class="wn-eyebrow">订单详情</span>
                <h2>{{ historyRow.orderId }}</h2>
                <p>{{ historyRow.shipName }} · {{ cargoTypeText({ goodsType: historyRow.goodsType }) }}</p>
              </div>
              <span class="wn-status" :class="{ done: historyRow.status === '已完成', danger: ['失败', '异常终止', '已拒绝'].includes(historyRow.status) }">{{ historyRow.status }}</span>
            </header>

            <dl class="wn-crew-facts">
              <div><dt>下单时间</dt><dd>{{ timeText(historyRow.createTime) }}</dd></div>
              <div><dt>预计送达</dt><dd>{{ etaText(historyOrder) }}</dd></div>
              <div><dt>执行无人机</dt><dd>{{ historyTask?.droneId || '未分配' }}</dd></div>
              <div><dt>会面点</dt><dd>{{ historyTask?.meetPoint ? formatCoordinate(historyTask.meetPoint, 4) : '未记录' }}</dd></div>
            </dl>

            <h3 class="wn-subhead">订单阶段</h3>
            <ol class="wn-crew-timeline">
              <li v-for="(entry, index) in historyTimeline" :key="`${entry.status}-${index}`">
                <i></i>
                <div><strong>{{ entry.status }}</strong><span>{{ stageText[entry.status] || '状态已更新' }}</span></div>
                <time>{{ timeText(entry.ts) }}</time>
              </li>
            </ol>

            <h3 class="wn-subhead">历史阶段预测点</h3>
            <p class="wn-muted">调度台只显示当前阶段的预测点；这张表按阶段回放历史预测，供复盘查看。</p>
            <p v-if="historyLoading" class="wn-muted">正在读取历史飞行记录…</p>
            <p v-else-if="historyError" class="wn-inline-alert">{{ historyError }}</p>
            <div v-else-if="stagePredictions.length" class="wn-table-wrap">
              <table class="wn-table compact">
                <thead>
                  <tr><th>阶段</th><th>预测时刻</th><th>预测点</th><th>预测视界</th><th>点数</th></tr>
                </thead>
                <tbody>
                  <tr v-for="item in stagePredictions" :key="item.key">
                    <td>{{ item.stage }}</td>
                    <td>{{ timeText(item.eventTs) }}</td>
                    <td>{{ formatCoordinate(item, 4) }}</td>
                    <td>{{ item.horizonSec === null ? '未记录' : `+${item.horizonSec} 秒` }}</td>
                    <td>{{ item.pointCount }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="wn-muted">该订单没有留下可回放的预测点。</p>

            <footer class="wn-crew-actions">
              <button type="button" class="wn-btn ghost" @click="emit('navigate', `/replay?order=${encodeURIComponent(historyRow.orderId)}`)">查看任务回放</button>
            </footer>
          </template>
          <div v-else class="wn-empty">
            <strong>选择一条订单</strong>
            <span>左侧选择订单后，这里显示阶段、历史预测点和回放入口。</span>
          </div>
        </section>
      </div>
    </template>

    <div v-if="mapOpen && currentRow" class="wn-map-overlay" @click.self="mapOpen = false">
      <section class="wn-map-dialog" role="dialog" aria-modal="true" aria-label="配送位置">
        <header class="wn-map-dialog-head"><div><span>当前订单 · {{ currentRow.orderId }}</span><h2>配送位置</h2></div><button type="button" class="wn-map-dialog-close" aria-label="关闭地图" @click="mapOpen = false">×</button></header>
        <div class="wn-map-dialog-body"><MapFrame
          class="wn-crew-map"
          title="配送位置"
          subtitle="无人机与船舶的实时位置"
          mode="crew"
          :order-id="currentRow.orderId"
          :drone-id="currentTask?.droneId || ''"
          prediction-mode="none"
          :collapsible="false"
          :layer-controls="false"
          :connection-error="''"
        >
          <template #facts>
            <div class="wn-map-fact"><span>船舶</span><strong>{{ currentShip?.shipName || currentRow.shipMmsi }}</strong></div>
            <div class="wn-map-fact"><span>无人机</span><strong>{{ currentTask?.droneId || '待分配' }}</strong></div>
            <div class="wn-map-fact"><span>电量</span><strong>{{ battery === null ? '暂无遥测' : `${battery}%` }}</strong></div>
            <div class="wn-map-fact"><span>订单状态</span><strong>{{ currentStatus }}</strong></div>
          </template>
        </MapFrame></div>
      </section>
    </div>

    <ConfirmDialog
      :open="Boolean(receiptTarget)"
      title="确认收货"
      action="确认收货"
      :order-id="receiptTarget || ''"
      :operator="`${session.displayName}（${session.user?.account || '未登录'}）`"
      impact="确认后由服务端完成交付；若订单已完成，则只记录本次收货确认。"
      :busy="busy"
      confirm-text="确认收到货物"
      @confirm="submitReceipt"
      @cancel="receiptTarget = null"
    />
  </div>
</template>
