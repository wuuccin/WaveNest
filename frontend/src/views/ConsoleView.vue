<script setup>
import { computed, inject, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import MapFrame from '../components/MapFrame.vue'
import OrderQueuePanel from '../components/console/OrderQueuePanel.vue'
import TaskDetailPanel from '../components/console/TaskDetailPanel.vue'
import InterventionPanel from '../components/console/InterventionPanel.vue'
import EventPanel from '../components/console/EventPanel.vue'
import OverviewPanel from '../components/console/OverviewPanel.vue'
import { api } from '../api/client'
import { displayEnum, waitText } from '../api/adapter'
import { useAlertStore, useDroneStore, useEventStore, useOpsStore, useOrderStore, useShipStore } from '../stores'
import { useSessionStore } from '../stores/session'
import { formatCoordinate } from '../utils/historyPrediction'
import { candidateAssessment } from '../realtime/candidateAssessment'

const props = defineProps({ initialTab: { type: String, default: 'orders' } })
const emit = defineEmits(['navigate'])
const session = useSessionStore()
const ops = useOpsStore()
const orders = useOrderStore()
const ships = useShipStore()
const drones = useDroneStore()
const events = useEventStore()
const alerts = useAlertStore()
const realtime = inject('realtime', null)

const tabs = [
  { key: 'orders', label: '订单队列' },
  { key: 'detail', label: '任务详情' },
  { key: 'intervene', label: '人工干预' },
  { key: 'events', label: '事件流' },
  { key: 'overview', label: '运行概览' }
]
const tabKeys = new Set(tabs.map(item => item.key))
const tab = ref(tabKeys.has(props.initialTab) ? props.initialTab : 'orders')
const selectedId = ref('')
const mapOpen = ref(false)
const followOrder = ref(false)
const mapRef = ref(null)
const layers = reactive({ prediction: true, plan: true, fleet: true, airspace: true, alerts: true, meeting: true, nests: true })
const ordersError = ref('')
const unreadEvents = ref(0)
const lastEventCount = ref(0)
function onEscape(event) {
  if (event.key === 'Escape') mapOpen.value = false
}

const priorityLabels = { NORMAL: '普通', URGENT: '紧急', EMERGENCY: '特急' }
const terminal = new Set(['已完成', '已拒绝', '失败', '异常终止'])
const transport = new Set(['去程中', '末段交接中', '返航中'])

const toTs = value => {
  if (!value) return null
  const ts = new Date(value).getTime()
  return Number.isFinite(ts) ? ts : null
}

/** 订单队列：以后端任务镜像为主，订单状态帧到来时以订单状态为准；任务接口失败时用订单快照兜底。 */
const rows = computed(() => {
  const list = ops.tasks.map(task => {
    const order = orders.byId[task.orderId]
    const ship = ships.byId[task.shipMmsi]
    const status = order?.orderStatus
      || (task.statusCode && task.statusCode !== 'UNKNOWN' ? displayEnum(task.statusCode) : task.statusLabel)
    return {
      orderId: task.orderId,
      status: status || '未记录',
      statusCode: task.statusCode,
      shipMmsi: task.shipMmsi || '',
      shipName: ship?.shipName || task.shipMmsi || '',
      goodsType: task.goodsType || '',
      goodsWeightKg: task.goodsWeightKg,
      droneId: task.droneId || '',
      model: task.model || '',
      priority: task.priority || 'NORMAL',
      priorityLabel: priorityLabels[task.priority] || '普通',
      eventTs: order?.eventTs || toTs(task.createTime),
      createTime: toTs(task.createTime),
      expectedTime: toTs(task.expectedTime),
      meetTime: toTs(task.meetTime),
      meetPoint: task.meetPoint || null,
      waitReason: order?.waitReason || null
    }
  })
  const known = new Set(list.map(row => row.orderId))
  for (const order of orders.orders) {
    if (known.has(order.orderId)) continue
    list.push({
      orderId: order.orderId,
      status: order.orderStatus,
      statusCode: '',
      shipMmsi: '',
      shipName: '未记录',
      goodsType: order.goodsType || '',
      goodsWeightKg: null,
      droneId: '',
      model: '',
      priority: 'NORMAL',
      priorityLabel: '普通',
      eventTs: order.eventTs,
      createTime: null,
      expectedTime: null,
      meetTime: null,
      meetPoint: null,
      waitReason: order.waitReason || null
    })
  }
  return list.sort((left, right) => (right.eventTs || 0) - (left.eventTs || 0))
})

const selectedRow = computed(() => rows.value.find(row => row.orderId === selectedId.value) || null)
const currentOrder = computed(() => selectedId.value ? orders.byId[selectedId.value] || null : null)
const currentTask = computed(() => ops.tasks.find(task => task.orderId === selectedId.value) || null)
const currentDrone = computed(() => {
  const droneId = currentTask.value?.droneId || currentOrder.value?.activeOrderId
  return droneId ? drones.byId[droneId] || null : null
})
const currentShip = computed(() => {
  const mmsi = currentTask.value?.shipMmsi || selectedRow.value?.shipMmsi
  if (mmsi && ships.byId[mmsi]) return ships.byId[mmsi]
  return ships.current || null
})
const meeting = computed(() => {
  const live = orders.rendezvous
  if (live && Number.isFinite(live.lon) && (!live.orderId || live.orderId === selectedId.value)) return live
  const point = currentTask.value?.meetPoint
  if (point && Number.isFinite(point.lon)) return { ...point, orderId: currentTask.value.orderId, locked: true }
  return null
})
const battery = computed(() => Number.isFinite(currentDrone.value?.battery) ? Math.round(currentDrone.value.battery) : null)
const etaTs = computed(() => Number.isFinite(currentOrder.value?.etaTs) ? currentOrder.value.etaTs : null)
const expectedTs = computed(() => selectedRow.value?.expectedTime || null)
const meetTime = computed(() => selectedRow.value?.meetTime || null)
const predictionPoint = computed(() => {
  const points = currentShip.value?.points || []
  const last = points.at(-1)
  if (!last || !Number.isFinite(last.lon) || !Number.isFinite(last.lat)) return null
  const horizon = Number.isFinite(last.t) && Number.isFinite(currentShip.value?.t0)
    ? Math.max(0, Math.round((last.t - currentShip.value.t0) / 1000))
    : null
  return { point: last, horizon }
})
const inflightCount = computed(() => rows.value.filter(row => transport.has(row.status)).length || ops.inFlightTasks.length)
const dataTime = computed(() => {
  const ts = ops.tasksUpdatedAt || ops.statisticsUpdatedAt
  return ts ? new Date(ts).toLocaleTimeString('zh-CN', { hour12: false }) : '等待后端数据'
})
const connectionLabel = computed(() => realtime?.status?.connection || '未连接')

const verificationCards = computed(() => {
  if (!selectedRow.value) {
    return [
      { key: 'meet', icon: '追', label: '追得上', conclusion: '未选择订单', state: 'idle', evidence: ['在订单队列中选择一笔订单'] },
      { key: 'delivery', icon: '送', label: '送得到', conclusion: '未选择订单', state: 'idle', evidence: ['预计送达与截止时间来自后端'] },
      { key: 'return', icon: '回', label: '回得来', conclusion: '未选择订单', state: 'idle', evidence: ['返航判断依据无人机遥测电量'] }
    ]
  }
  const hasMeet = Boolean(meeting.value && Number.isFinite(meeting.value.lon))
  const meetCard = {
    key: 'meet',
    icon: '追',
    label: '追得上',
    conclusion: hasMeet ? (meeting.value.locked ? '会面点已锁定' : '会面点动态评估中') : '等待会面点',
    state: hasMeet ? (meeting.value.locked ? 'ok' : 'warn') : 'idle',
    evidence: [
      `会面点 ${hasMeet ? formatCoordinate(meeting.value, 4) : '尚未计算'}`,
      `会面时刻 ${meetTime.value ? new Date(meetTime.value).toLocaleString('zh-CN', { hour12: false }) : '未排定'}`
    ]
  }
  const deliveryCard = {
    key: 'delivery',
    icon: '送',
    label: '送得到',
    conclusion: '等待预计送达',
    state: 'idle',
    evidence: ['后端尚未给出预计送达时刻']
  }
  if (etaTs.value) {
    const late = expectedTs.value && etaTs.value > expectedTs.value
    deliveryCard.conclusion = expectedTs.value ? (late ? '存在超时风险' : '可按期送达') : '已给出预计送达'
    deliveryCard.state = expectedTs.value ? (late ? 'warn' : 'ok') : 'ok'
    deliveryCard.evidence = [
      `预计送达 ${new Date(etaTs.value).toLocaleString('zh-CN', { hour12: false })}`,
      expectedTs.value ? `截止时间 ${new Date(expectedTs.value).toLocaleString('zh-CN', { hour12: false })}` : '本单未指定截止时间'
    ]
  }
  const returnCard = {
    key: 'return',
    icon: '回',
    label: '回得来',
    conclusion: '暂无遥测',
    state: 'idle',
    evidence: [`无人机 ${currentTask.value?.droneId || '待分配'}`, '未收到无人机状态帧']
  }
  if (battery.value !== null) {
    returnCard.conclusion = battery.value >= 35 ? '可安全返航' : battery.value >= 20 ? '返航余量偏紧' : '返航风险'
    returnCard.state = battery.value >= 35 ? 'ok' : battery.value >= 20 ? 'warn' : 'bad'
    returnCard.evidence = [`剩余电量 ${battery.value}%`, '按 30% 返航阈值判定，最终以后端派单结论为准']
  }
  return [meetCard, deliveryCard, returnCard]
})

const mapFacts = computed(() => [
  { label: '当前船舶', value: currentShip.value?.shipName || selectedRow.value?.shipMmsi || '等待实时帧' },
  { label: '飞行阶段', value: currentDrone.value?.flightPhase || '待命' },
  { label: '会面点', value: meeting.value ? formatCoordinate(meeting.value, 3) : '等待计算' },
  { label: '当前阶段预测点', value: predictionPoint.value ? formatCoordinate(predictionPoint.value.point, 4) : '等待预测帧' }
])

/** 候选取舍来自会面点帧：候选链、可行性与淘汰原因都由后端逐条透出，不另调接口。 */
const candidateAssessmentView = computed(() => {
  const frame = orders.rendezvous
  if (!frame) return null
  if (frame.orderId && selectedId.value && frame.orderId !== selectedId.value) return null
  return candidateAssessment(frame, currentOrder.value?.cargoNestId)
})
const candidates = computed(() => candidateAssessmentView.value?.rows || [])

function selectOrder(orderId) {
  if (orderId) selectedId.value = orderId
}
function toggleLayer(key) {
  if (key === 'nests') {
    layers.nests = !(layers.nests !== false)
    layers.fleet = layers.nests
    return
  }
  layers[key] = !(layers[key] !== false)
}
function switchTab(key) {
  if (!tabKeys.has(key)) return
  tab.value = key
  if (key === 'events') unreadEvents.value = 0
  emit('navigate', `/console?tab=${key}`)
}
watch(() => props.initialTab, value => {
  if (tabKeys.has(value)) tab.value = value
  if (value === 'events') unreadEvents.value = 0
})
function openDetail(orderId) {
  if (orderId) selectedId.value = orderId
  switchTab('detail')
}
function adjustMeet(orderId) {
  if (orderId) selectedId.value = orderId
  switchTab('intervene')
}

async function refreshOrders() {
  try {
    const payload = await api.orders()
    orders.snapshot(payload)
    ordersError.value = ''
  } catch (error) {
    ordersError.value = error.message
  }
}
async function refreshAll() {
  await Promise.allSettled([refreshOrders(), ops.refreshAll()])
}
async function onInterventionChanged() {
  await refreshAll()
}

watch(rows, list => {
  if (!list.length) { selectedId.value = ''; return }
  if (selectedId.value && list.some(row => row.orderId === selectedId.value)) return
  const active = list.find(row => !terminal.has(row.status))
  selectedId.value = (active || list[0]).orderId
}, { immediate: true })

watch(() => events.items.length, count => {
  if (tab.value !== 'events' && count > lastEventCount.value) unreadEvents.value += count - lastEventCount.value
  lastEventCount.value = count
})

let taskTimer
let statsTimer
onMounted(async () => {
  window.addEventListener('keydown', onEscape)
  lastEventCount.value = events.items.length
  await refreshAll()
  taskTimer = setInterval(() => { void ops.refreshTasks() }, 5000)
  statsTimer = setInterval(() => { void ops.refreshStatistics(); void ops.refreshFlightStatistics() }, 15000)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onEscape)
  clearInterval(taskTimer)
  clearInterval(statsTimer)
})
</script>

<template>
  <div class="wn-page wn-console-page">
    <header class="wn-page-head">
      <div>
        <p class="wn-breadcrumb">调度中心 / {{ tabs.find(item => item.key === tab)?.label }}</p>
        <h1>{{ tabs.find(item => item.key === tab)?.label }}</h1>
        <p class="wn-page-sub">赣江南昌段 <span class="wn-meta-sep">/</span> 最近同步 {{ dataTime }} <span class="wn-meta-sep">/</span> {{ connectionLabel }}</p>
      </div>
      <div class="wn-page-actions">
        <button type="button" class="wn-btn ghost" @click="emit('navigate', '/crew?tab=new')">创建订单</button>
        <button type="button" class="wn-btn ghost" @click="refreshAll">刷新数据</button>
        <button type="button" class="wn-btn map-open-btn" @click="mapOpen = true">查看地图 <span aria-hidden="true">↗</span></button>
      </div>
    </header>

    <p v-if="ordersError" class="wn-inline-alert" role="status">数据同步提示：{{ ordersError }}</p>

    <div class="wn-kpi-strip">
      <div><span>订单总数</span><strong>{{ rows.length }}</strong><em>当前队列</em></div>
      <div><span>在飞任务</span><strong>{{ inflightCount }}</strong><em>正在执行</em></div>
      <div><span>当前订单</span><strong class="wn-kpi-order">{{ selectedId || '未选择' }}</strong><em>{{ selectedRow?.status || '从队列中选择' }}</em></div>
      <div><span>运行告警</span><strong :class="{ 'wn-kpi-warn': alerts.items.length }">{{ alerts.items.length }}</strong><em>{{ alerts.items.length ? '需要查看' : '暂无告警' }}</em></div>
    </div>

    <div class="wn-console-board map-off" :class="{ 'with-summary': tab === 'orders' }">
      <aside class="wn-drawer">
        <div class="wn-drawer-tabs" role="tablist" aria-label="调度工作台页签">
          <button
            v-for="item in tabs"
            :key="item.key"
            type="button"
            role="tab"
            :aria-selected="tab === item.key"
            :class="{ active: tab === item.key }"
            @click="switchTab(item.key)"
          >
            {{ item.label }}
            <b v-if="item.key === 'events' && unreadEvents" class="wn-badge">{{ unreadEvents > 99 ? '99+' : unreadEvents }}</b>
            <b v-else-if="item.key === 'orders' && rows.length" class="wn-badge soft">{{ rows.length }}</b>
          </button>
        </div>
        <div class="wn-drawer-body">
          <OrderQueuePanel
            v-show="tab === 'orders'"
            :rows="rows"
            :selected-id="selectedId"
            :loading="!ops.tasksLoaded && !ops.tasksError && !ordersError"
            :error="ops.tasksError"
            @select="selectOrder"
            @detail="openDetail"
            @create="emit('navigate', '/crew?tab=new')"
          />
          <TaskDetailPanel
            v-show="tab === 'detail'"
            :order="currentOrder"
            :task="currentTask"
            :drone="currentDrone"
            :ship="currentShip"
            :meeting="meeting"
            :candidates="candidates"
            @replay="emit('navigate', `/replay?order=${encodeURIComponent(selectedId)}`)"
            @adjust-meet="adjustMeet(selectedId)"
            @refresh="refreshAll"
          />
          <InterventionPanel
            v-show="tab === 'intervene'"
            :order="currentOrder"
            :task="currentTask"
            :ship="currentShip"
            :gate="orders.gate"
            :operator="`${session.displayName}（${session.user?.account || '未登录'}）`"
            @changed="onInterventionChanged"
          />
          <EventPanel v-show="tab === 'events'" />
          <OverviewPanel v-if="tab === 'overview'" />
        </div>
      </aside>
      <aside v-if="tab === 'orders'" class="wn-selection-card" aria-label="选中订单摘要">
        <div class="wn-selection-top"><span>当前选中</span><button type="button" class="wn-link" :disabled="!selectedId" @click="mapOpen = true">查看位置 ↗</button></div>
        <template v-if="selectedRow">
          <strong class="wn-selection-id">{{ selectedRow.orderId }}</strong>
          <span class="wn-selection-state">{{ selectedRow.status }}</span>
          <dl class="wn-selection-facts">
            <div><dt>目标船舶</dt><dd>{{ selectedRow.shipName || selectedRow.shipMmsi || '未记录' }}</dd></div>
            <div><dt>配送物资</dt><dd>{{ selectedRow.goodsType || '未记录' }}</dd></div>
            <div><dt>执行无人机</dt><dd>{{ selectedRow.droneId || '待分配' }}</dd></div>
            <div><dt>预计送达</dt><dd>{{ etaTs ? new Date(etaTs).toLocaleString('zh-CN', { hour12: false }) : '待更新' }}</dd></div>
          </dl>
          <p v-if="selectedRow.waitReason" class="wn-selection-hint">{{ waitText({ waitReason: selectedRow.waitReason }) }}</p>
          <div class="wn-selection-actions">
            <button type="button" class="wn-btn primary" @click="openDetail(selectedRow.orderId)">查看任务详情</button>
            <button type="button" class="wn-btn ghost" @click="adjustMeet(selectedRow.orderId)">处理此订单</button>
          </div>
        </template>
        <div v-else class="wn-selection-empty">
          <strong>{{ ordersError || ops.tasksError ? '数据暂未同步' : '尚未选择订单' }}</strong>
          <p>{{ ordersError || ops.tasksError ? '请检查服务连接，恢复后刷新订单列表。' : '选择左侧订单，即可查看配送进度与处理入口。' }}</p>
          <button type="button" class="wn-btn ghost" @click="refreshAll">重新读取</button>
        </div>
      </aside>
    </div>

    <p v-if="selectedRow?.waitReason && tab === 'detail'" class="wn-muted wn-console-note">当前等待原因：{{ waitText({ waitReason: selectedRow.waitReason }) }}</p>
    <p v-if="alerts.items.length" class="wn-muted wn-console-note">最近一条告警：{{ alerts.items[0]?.alarmType || '运行告警' }} · {{ alerts.items[0]?.message || '内容未记录' }}</p>

    <div v-if="mapOpen" class="wn-map-overlay" @click.self="mapOpen = false">
      <section class="wn-map-dialog" role="dialog" aria-modal="true" aria-label="运行地图">
        <header class="wn-map-dialog-head">
          <div><span>态势视图</span><h2>运行地图</h2></div>
          <button type="button" class="wn-map-dialog-close" aria-label="关闭地图" @click="mapOpen = false">×</button>
        </header>
        <div class="wn-map-dialog-body">
          <MapFrame
            ref="mapRef"
            title="地图态势"
            subtitle="点击船舶、无人机或会面点查看实体详情"
            mode="console"
            :order-id="selectedId"
            :drone-id="currentTask?.droneId || ''"
            :layers="layers"
            prediction-mode="current"
            :follow-order="followOrder"
            :collapsible="false"
            :inflight-count="inflightCount"
            :connection-error="realtime?.status?.error || ''"
            @toggle-follow="followOrder = !followOrder"
            @toggle-layer="toggleLayer"
          >
            <template #facts>
              <div v-for="fact in mapFacts" :key="fact.label" class="wn-map-fact">
                <span>{{ fact.label }}</span>
                <strong>{{ fact.value }}</strong>
              </div>
            </template>
          </MapFrame>
        </div>
      </section>
    </div>
  </div>
</template>
