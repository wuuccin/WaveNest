<script setup>
import { computed, inject, onMounted, onUnmounted, ref, watch } from 'vue'
import MapFrame from '../components/MapFrame.vue'
import { api } from '../api/client'
import { buildReplaySteps } from '../replay/model'
import { useAlertStore, useDroneStore, useEventStore, useOpsStore, useOrderStore, usePlanTrackStore, useShipStore } from '../stores'
import { buildStagePredictions, formatCoordinate } from '../utils/historyPrediction'

const props = defineProps({
  initialOrder: { type: String, default: '' }
})
const emit = defineEmits(['navigate'])
const realtime = inject('realtime', null)
const ops = useOpsStore()
const orders = useOrderStore()
const ships = useShipStore()
const drones = useDroneStore()
const alerts = useAlertStore()
const events = useEventStore()
const planTrack = usePlanTrackStore()

const selectedTask = ref(props.initialOrder || '')
const steps = ref([])
const index = ref(0)
const recordCount = ref(0)
const loading = ref(false)
const error = ref('')
const mapOpen = ref(false)
const onMapKeydown = event => { if (event.key === 'Escape') mapOpen.value = false }
const stagePredictions = ref([])
const showPredictions = ref(false)

const currentStep = computed(() => steps.value[index.value] || null)
const droneId = computed(() => ops.tasks.find(task => task.orderId === selectedTask.value)?.droneId || '')
const layers = { prediction: true, plan: true, fleet: true, airspace: true, alerts: true, meeting: true, nests: true }

const replayFrames = computed(() => steps.value.slice(0, index.value + 1).flatMap(step => step.frames))

function showReplay(nextIndex) {
  index.value = Math.max(0, Math.min(steps.value.length - 1, Number(nextIndex) || 0))
  orders.reset()
  alerts.clear()
  events.clear()
  ships.apply(null)
  drones.apply(null)
  planTrack.reset()
  for (const [type, data] of replayFrames.value) realtime?.emit(type, data, true)
  orders.replaying = true
}

async function loadReplay() {
  if (!selectedTask.value) return
  loading.value = true
  error.value = ''
  steps.value = []
  stagePredictions.value = []
  recordCount.value = 0
  try {
    const history = await api.replay(selectedTask.value)
    const frames = Array.isArray(history?.frames) ? history.frames : []
    recordCount.value = frames.length
    stagePredictions.value = buildStagePredictions(frames)
    steps.value = buildReplaySteps(frames)
    if (!steps.value.length) throw new Error('该任务没有可回放的业务帧')
    showReplay(0)
  } catch (cause) {
    error.value = cause.status === 404 ? '该任务暂无飞行记录' : `回放读取失败：${cause.message}`
    steps.value = []
  } finally {
    loading.value = false
  }
}

function exitReplay() {
  orders.replaying = false
  planTrack.reset()
  emit('navigate', '/console')
}

onMounted(async () => {
  window.addEventListener('keydown', onMapKeydown)
  await Promise.allSettled([ops.refreshTasks(), api.orders().then(payload => orders.snapshot(payload))])
  if (!selectedTask.value) {
    const withDrone = ops.tasks.find(task => task.droneId)
    selectedTask.value = withDrone?.orderId || ops.tasks[0]?.orderId || ''
  }
  await loadReplay()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onMapKeydown)
  orders.replaying = false
  planTrack.reset()
  realtime?.connect()
})

watch(selectedTask, () => { void loadReplay() })
watch(() => props.initialOrder, value => {
  if (value && value !== selectedTask.value) selectedTask.value = value
})

const timeText = ts => new Date(ts).toLocaleString('zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
</script>

<template>
  <div class="wn-page wn-replay-page">
    <header class="wn-page-head">
      <div>
        <p class="wn-breadcrumb">WAVENEST / 任务回放</p>
        <h1>任务回放</h1>
        <p class="wn-page-sub">只读复盘历史任务。回放不会影响实时调度，退出后自动回到实时数据。</p>
      </div>
      <div class="wn-page-actions">
        <button type="button" class="wn-btn map-open-btn" @click="mapOpen = true">查看回放地图 ↗</button>
        <button type="button" class="wn-btn ghost" @click="emit('navigate', '/console')">返回工作台</button>
        <button type="button" class="wn-btn ghost" @click="exitReplay">退出回放</button>
      </div>
    </header>

    <div class="wn-replay">
      <section class="wn-card wn-replay-panel">
        <header class="wn-card-head">
          <div><span class="wn-eyebrow">回放控制</span><h2>按帧查看</h2></div>
          <span class="wn-status">{{ recordCount }} 帧</span>
        </header>

        <label class="wn-field">
          <span>任务</span>
          <select v-model="selectedTask">
            <option value="">请选择任务</option>
            <option v-for="task in ops.tasks" :key="task.orderId" :value="task.orderId">
              {{ task.orderId }} · {{ task.droneId || '未派机' }} · {{ task.statusLabel }}
            </option>
          </select>
        </label>

        <p v-if="loading" class="wn-muted">正在读取历史帧…</p>
        <p v-else-if="error" class="wn-inline-alert">{{ error }}</p>

        <template v-if="steps.length">
          <div class="wn-replay-current">
            <span>当前帧</span>
            <strong>{{ currentStep?.title }}</strong>
            <small>{{ index + 1 }} / {{ steps.length }}</small>
          </div>
          <input
            class="wn-range"
            type="range"
            min="0"
            :max="Math.max(0, steps.length - 1)"
            step="1"
            :value="index"
            aria-label="回放进度"
            @input="showReplay($event.target.value)"
          />
          <div class="wn-replay-ticks"><span>开始</span><span>最新记录</span></div>
          <ol class="wn-replay-list">
            <li v-for="(step, stepIndex) in steps" :key="`${step.title}-${stepIndex}`" :class="{ active: stepIndex === index }" @click="showReplay(stepIndex)">
              <span>{{ stepIndex + 1 }}</span>
              <strong>{{ step.title }}</strong>
            </li>
          </ol>
        </template>

        <button v-if="stagePredictions.length" type="button" class="wn-btn ghost wide" @click="showPredictions = !showPredictions">
          {{ showPredictions ? '收起历史阶段预测' : `查看历史阶段预测（${stagePredictions.length}）` }}
        </button>
        <ul v-if="showPredictions" class="wn-stage-predictions">
          <li v-for="item in stagePredictions" :key="item.key">
            <strong>{{ item.stage }}</strong>
            <span>{{ timeText(item.eventTs) }} · {{ formatCoordinate(item, 4) }}</span>
            <small>{{ item.horizonSec === null ? '视界未记录' : `预测视界 +${item.horizonSec} 秒` }} · {{ item.pointCount }} 个点</small>
          </li>
        </ul>
      </section>
    </div>
    <div v-if="mapOpen" class="wn-map-overlay" @click.self="mapOpen = false">
      <section class="wn-map-dialog" role="dialog" aria-modal="true" aria-label="历史任务地图">
        <header class="wn-map-dialog-head"><div><span>{{ selectedTask || '尚未选择任务' }}</span><h2>回放地图</h2></div><button type="button" class="wn-map-dialog-close" aria-label="关闭地图" @click="mapOpen = false">×</button></header>
        <div class="wn-map-dialog-body"><MapFrame
          title="历史任务地图"
          :subtitle="selectedTask ? `${selectedTask} · 共 ${recordCount} 条记录` : '请选择任务'"
          mode="replay"
          :order-id="selectedTask"
          :drone-id="droneId"
          :layers="layers"
          prediction-mode="full"
          :collapsible="false"
        /></div>
      </section>
    </div>
  </div>
</template>
