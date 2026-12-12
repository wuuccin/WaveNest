<script setup>
import { computed, ref } from 'vue'
import { api } from '../../api/client'
import { cargoTypeText, etaText } from '../../api/adapter'
import { formatCoordinate } from '../../utils/historyPrediction'

const props = defineProps({
  order: { type: Object, default: null },
  task: { type: Object, default: null },
  drone: { type: Object, default: null },
  ship: { type: Object, default: null },
  meeting: { type: Object, default: null },
  candidates: { type: Array, default: () => [] },
  candidatesLoading: { type: Boolean, default: false },
  candidatesError: { type: String, default: '' }
})
const emit = defineEmits(['replay', 'adjust-meet', 'refresh'])

const status = computed(() => props.order?.orderStatus || props.task?.statusLabel || '等待任务')
const terminalFail = computed(() => ['失败', '异常终止', '已拒绝'].includes(status.value))
const terminalDone = computed(() => status.value === '已完成')
const meetPoint = computed(() => props.meeting?.lon != null ? props.meeting : (props.task?.meetPoint || null))
const meetLocked = computed(() => Boolean(props.meeting?.locked))
const battery = computed(() => Number.isFinite(props.drone?.battery) ? Math.round(props.drone.battery) : null)
const nestId = computed(() => props.order?.cargoNestId || props.task?.cargoNestId || null)
const expectedTs = computed(() => {
  const value = props.task?.expectedTime
  const ts = value ? new Date(value).getTime() : NaN
  return Number.isFinite(ts) ? ts : null
})
const etaTs = computed(() => Number.isFinite(props.order?.etaTs) ? props.order.etaTs : null)
const meetTime = computed(() => {
  const value = props.task?.meetTime
  if (!value) return '未排定'
  return new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
})
const predictionPoint = computed(() => {
  const points = props.ship?.points || []
  const last = points.at(-1)
  if (!last || !Number.isFinite(last.lon) || !Number.isFinite(last.lat)) return null
  const horizon = Number.isFinite(last.t) && Number.isFinite(props.ship?.t0)
    ? Math.max(0, Math.round((last.t - props.ship.t0) / 1000))
    : null
  return { point: last, horizon }
})

const rank = computed(() => ({
  待受理: 0, 已受理待唤醒: 0, 待调度: 0, 调度中: 0, 已派发: 1,
  去程中: 2, 末段交接中: 3, 返航中: 4, 已完成: 5
})[status.value] ?? 0)
const stepDefs = [
  { key: 'accept', label: '受理', hint: '订单通过校验并进入队列' },
  { key: 'takeoff', label: '起飞', hint: '无人机在机巢完成装载' },
  { key: 'outbound', label: '前往会面点', hint: '按规划航迹飞向船舶' },
  { key: 'handover', label: '末段交接', hint: '悬停投放并等待收货确认' },
  { key: 'return', label: '返航归巢', hint: '返航并在机巢完成回收' }
]
const steps = computed(() => stepDefs.map((step, index) => {
  if (terminalFail.value) return { ...step, state: index === 0 ? 'failed' : 'pending' }
  if (terminalDone.value) return { ...step, state: 'done' }
  const activeIndex = rank.value <= 0 ? 0 : rank.value
  if (index < activeIndex) return { ...step, state: 'done' }
  if (index === activeIndex) return { ...step, state: 'active' }
  return { ...step, state: 'pending' }
}))

const candidateGroups = computed(() => {
  const rows = Array.isArray(props.candidates) ? props.candidates : []
  const groups = new Map()
  for (const row of rows) {
    const key = row.snapshotVersion || '当前候选'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return [...groups.entries()].slice(-3).map(([version, list], index) => ({
    version,
    label: version === '当前候选' ? '当前候选取舍' : `第 ${index + 1} 次取舍`,
    selected: list.find(row => row.selected) || null,
    rows: list
  }))
})
const candidateReason = row => row.rejectReason || (Array.isArray(row.reasons) ? row.reasons.join('；') : '')
const candidateState = row => row.selected ? '中选' : (candidateReason(row) || row.feasible === false) ? '淘汰' : '备选'

const cargoRegistrable = computed(() => status.value === '已受理待唤醒' && props.order?.waitReason === 'WAIT_CARGO' && Boolean(props.order?.cargoNestId))
const cargoBusy = ref(false)
const cargoMessage = ref('')
async function registerCargoReady() {
  if (!props.order || cargoBusy.value) return
  cargoBusy.value = true
  cargoMessage.value = ''
  try {
    const response = await api.cargoReady(props.order.orderId, props.order.cargoNestId)
    cargoMessage.value = response.accepted
      ? (response.changed ? `货物已登记到巢 ${props.order.cargoNestId}` : '货物已是就绪状态，本次未重复登记')
      : (response.message || response.reasonCode || '登记被拒绝')
    if (response.accepted) emit('refresh')
  } catch (error) {
    cargoMessage.value = `登记失败：${error.message}`
  } finally {
    cargoBusy.value = false
  }
}
</script>

<template>
  <div v-if="order || task" class="wn-task">
    <section class="wn-task-overview">
      <div>
        <span class="wn-eyebrow">当前任务</span>
        <h3>{{ order?.orderId || task?.orderId }}</h3>
        <p>{{ order?.orderId ? `状态版本 ${order.stateVersion}` : '等待订单状态帧' }}</p>
      </div>
      <span class="wn-status large" :class="{ done: terminalDone, danger: terminalFail, active: ['去程中', '末段交接中', '返航中'].includes(status) }">{{ status }}</span>
      <div class="wn-overview-kpis">
        <div><span>预计送达</span><strong>{{ etaText(order) }}</strong></div>
        <div><span>执行无人机</span><strong>{{ task?.droneId || '待分配' }}</strong></div>
        <div><span>会面点</span><strong>{{ meetLocked ? '已锁定' : meetPoint ? '动态评估中' : '待计算' }}</strong></div>
      </div>
    </section>

    <section class="wn-task-block">
      <header class="wn-block-head"><h4>事实网格</h4><span>全部来自后端订单、任务与遥测</span></header>
      <dl class="wn-fact-grid">
        <div><dt>目标船舶</dt><dd>{{ ship?.shipName || task?.shipMmsi || '未记录' }}</dd><small>{{ task?.shipMmsi || '——' }}</small></div>
        <div><dt>货物</dt><dd>{{ cargoTypeText({ goodsType: task?.goodsType }) }}</dd><small>{{ task?.goodsWeightKg ? `${task.goodsWeightKg} kg` : '重量未记录' }}</small></div>
        <div><dt>中选机巢</dt><dd>{{ nestId || candidateGroups.at(-1)?.selected?.nestId || '未选定' }}</dd><small>{{ task?.model || '机型未记录' }}</small></div>
        <div><dt>会面时刻</dt><dd>{{ meetTime }}</dd><small>{{ meetPoint ? formatCoordinate(meetPoint, 4) : '会面点待更新' }}</small></div>
        <div><dt>剩余电量</dt><dd>{{ battery === null ? '暂无遥测' : `${battery}%` }}</dd><small>{{ drone?.uavId || '未收到无人机状态帧' }}</small></div>
        <div><dt>安全复核</dt><dd>{{ order?.safetyReview?.verdict || '暂无复核结论' }}</dd><small>{{ order?.safetyReview?.opType || '在飞复核未触发' }}</small></div>
      </dl>
      <div class="wn-prediction-note">
        <div>
          <span>当前阶段预测点</span>
          <strong>{{ predictionPoint ? formatCoordinate(predictionPoint.point) : '等待船舶预测帧' }}</strong>
        </div>
        <small v-if="predictionPoint">预测视界 {{ predictionPoint.horizon === null ? '未记录' : `+${predictionPoint.horizon} 秒` }} · 仅显示当前阶段，历史阶段在历史订单详情中查看</small>
        <small v-else>调度台只显示当前阶段的预测点。</small>
      </div>
    </section>

    <section class="wn-task-block">
      <header class="wn-block-head"><h4>候选取舍</h4><span>{{ candidatesLoading ? '正在读取候选记录…' : `共 ${candidates.length} 条候选记录` }}</span></header>
      <p v-if="candidatesError" class="wn-inline-alert">候选记录读取失败：{{ candidatesError }}</p>
      <div v-if="candidateGroups.length" class="wn-candidates">
        <article v-for="group in candidateGroups" :key="group.version" class="wn-candidate-group">
          <header>
            <strong>{{ group.label }}</strong>
            <span>版本 {{ group.version }}</span>
            <b v-if="group.selected">中选 {{ group.selected.nestId || group.selected.droneId }}</b>
          </header>
          <ul>
            <li v-for="row in group.rows" :key="`${group.version}-${row.droneId || row.nestId}-${row.rankKey || row.key || ''}`" :class="{ selected: row.selected, rejected: !row.selected && (candidateReason(row) || row.feasible === false) }">
              <div>
                <strong>{{ row.nestId || '未记录机巢' }} · {{ row.droneId || '未记录无人机' }}</strong>
                <span>{{ row.model || '机型未记录' }} · {{ row.distKm === null ? '距离未记录' : `${Number(row.distKm).toFixed(2)} km` }}</span>
              </div>
              <em>{{ candidateState(row) }}</em>
              <p v-if="!row.selected && candidateReason(row)">{{ candidateReason(row) }}</p>
            </li>
          </ul>
        </article>
      </div>
      <p v-else-if="!candidatesLoading" class="wn-muted">当前订单还没有候选记录。候选评估由后端在派单时产生。</p>
    </section>

    <section class="wn-task-block">
      <header class="wn-block-head"><h4>任务进展</h4><span>五步状态线</span></header>
      <ol class="wn-steps">
        <li v-for="step in steps" :key="step.key" :class="step.state">
          <i></i>
          <div><strong>{{ step.label }}</strong><span>{{ step.hint }}</span></div>
          <em v-if="step.state === 'done'">已完成</em>
          <em v-else-if="step.state === 'active'">进行中</em>
          <em v-else-if="step.state === 'failed'">已终止</em>
        </li>
      </ol>
      <p v-if="status === '失败'" class="wn-inline-alert">无人机已迫降，待人工回收。迫降位置：{{ order?.emergencyLandingPoint ? formatCoordinate(order.emergencyLandingPoint) : '待更新' }}。</p>
      <p v-else-if="status === '异常终止'" class="wn-inline-alert">任务被紧急叫停，货物状态需人工核对。</p>
      <p v-else-if="status === '已受理待唤醒' && order?.waitReason === 'WAIT_RESOURCE'" class="wn-inline-alert">等待人工处置：货物未到巢。可在人工干预页签执行资源释放。</p>
    </section>

    <section v-if="cargoRegistrable" class="wn-task-block">
      <header class="wn-block-head"><h4>货物到巢登记</h4><span>登记的巢必须与订单货巢一致</span></header>
      <button type="button" class="wn-btn primary" :disabled="cargoBusy" @click="registerCargoReady">{{ cargoBusy ? '登记中…' : `登记货物到巢 ${order.cargoNestId}` }}</button>
      <p v-if="cargoMessage" class="wn-muted">{{ cargoMessage }}</p>
    </section>

    <footer class="wn-task-actions">
      <button type="button" class="wn-btn ghost" :disabled="!order" @click="emit('replay', order?.orderId)">查看任务回放</button>
      <button type="button" class="wn-btn ghost" :disabled="!order" @click="emit('adjust-meet')">调整会面点</button>
    </footer>
  </div>

  <div v-else class="wn-empty">
    <strong>尚未选择订单</strong>
    <span>在订单队列中选择一条订单，即可查看任务详情、候选记录和进展。</span>
  </div>
</template>
