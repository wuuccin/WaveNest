<script setup>
import { computed, ref } from 'vue'
import { api } from '../../api/client'
import ConfirmDialog from '../ConfirmDialog.vue'

const props = defineProps({
  order: { type: Object, default: null },
  task: { type: Object, default: null },
  ship: { type: Object, default: null },
  gate: { type: Object, default: () => ({ gateStatus: '未知', gateSources: [] }) },
  operator: { type: String, default: '未登录' }
})
const emit = defineEmits(['changed'])

const terminal = new Set(['已完成', '已拒绝', '失败', '异常终止'])
const status = computed(() => props.order?.orderStatus || props.task?.statusLabel || '')
const busy = ref(false)
const feedback = ref('')
const feedbackState = ref('')
const records = ref([])
const pending = ref(null)

const definitions = [
  {
    label: '调整会面点',
    action: '调整会面点',
    needOrder: true,
    precondition: '订单未进入终态',
    impact: '按最新船舶预测重算会面点，并触发安全复核；不改订单状态、不重算航迹。',
    allows: value => Boolean(value) && !terminal.has(value) && value !== '已完成'
  },
  {
    label: '撤回未起飞订单',
    action: '撤回未起飞订单',
    needOrder: true,
    precondition: '仅未起飞前可用',
    impact: '订单转为已拒绝，停止后续派单与装载。',
    allows: value => ['待受理', '已受理待唤醒', '待调度', '调度中', '已派发'].includes(value)
  },
  {
    label: '取消订单',
    action: '取消订单',
    needOrder: true,
    precondition: '非终态订单',
    impact: '订单转为已拒绝，终止本单全部后续动作。',
    allows: value => Boolean(value) && !terminal.has(value)
  },
  {
    label: '冻结派单',
    action: '冻结派单',
    needOrder: false,
    precondition: '全局动作，不绑定订单',
    impact: '全局停止自动派单，直到人工解除冻结。',
    allows: () => true
  },
  {
    label: '解除冻结',
    action: '解除冻结',
    needOrder: false,
    precondition: '存在人工冻结来源',
    impact: '解除人工冻结来源，恢复自动派单；自动气象熔断不受影响。',
    allows: () => true
  },
  {
    label: '重置闸门',
    action: '重置闸门',
    needOrder: false,
    precondition: '不绑定订单',
    impact: '清除人工冻结来源；后端保留自动气象熔断，不能借此在恶劣气象下放开派单。',
    allows: () => true
  },
  {
    label: '紧急叫停某单',
    action: '紧急叫停',
    needOrder: true,
    precondition: '订单在飞中',
    impact: '在飞订单转为异常终止，飞行器按安全策略处理，货物需人工核对。',
    allows: value => ['去程中', '末段交接中', '返航中'].includes(value)
  },
  {
    label: '转人工接管',
    action: '人工接管',
    needOrder: true,
    precondition: '需指定订单',
    impact: '订单转为已拒绝（转人工），由人工线下继续处理。',
    allows: value => Boolean(value) && !terminal.has(value) && value !== '已完成'
  }
]

const canRelease = computed(() => status.value === '已受理待唤醒' && props.order?.waitReason === 'WAIT_RESOURCE')
const gateSources = computed(() => props.gate?.gateSources?.length ? props.gate.gateSources.join(' / ') : '没有冻结来源')
const disabledReason = definition => {
  if (busy.value) return '正在等待服务端确认'
  if (definition.needOrder && !props.order) return '请先选择订单'
  if (!definition.allows(status.value)) return definition.needOrder ? `当前状态「${status.value || '未选择'}」不允许` : '暂不可用'
  return ''
}

function openConfirm(definition) {
  if (busy.value || disabledReason(definition)) return
  pending.value = definition
}
async function submit(reason) {
  if (!pending.value) return
  const definition = pending.value
  busy.value = true
  feedback.value = '正在等待服务端确认'
  feedbackState.value = 'pending'
  try {
    const body = definition.needOrder
      ? { action: definition.action, orderId: props.order?.orderId }
      : { action: definition.action }
    const result = await api.intervene(body)
    const confirmed = Boolean(result?.confirmed)
    feedback.value = confirmed
      ? `${definition.label}已由服务端确认`
      : (result?.message || '服务端未确认本次操作')
    feedbackState.value = confirmed ? 'ok' : 'warn'
    records.value.unshift({
      label: definition.label,
      orderId: definition.needOrder ? props.order?.orderId : '',
      operator: props.operator,
      at: Date.now(),
      confirmed,
      message: result?.message || '',
      reason
    })
    emit('changed', result)
  } catch (error) {
    feedback.value = `${definition.label}未确认：${error.message}`
    feedbackState.value = 'warn'
    records.value.unshift({
      label: definition.label,
      orderId: definition.needOrder ? props.order?.orderId : '',
      operator: props.operator,
      at: Date.now(),
      confirmed: false,
      message: error.message,
      reason
    })
    emit('changed', null)
  } finally {
    busy.value = false
    pending.value = null
  }
}

async function releaseResource() {
  if (!props.order || busy.value) return
  busy.value = true
  feedback.value = '正在提交资源释放'
  feedbackState.value = 'pending'
  try {
    await api.releaseResource(props.order.orderId)
    feedback.value = `订单 ${props.order.orderId} 已由服务端受控释放，等待重新调度`
    feedbackState.value = 'ok'
    records.value.unshift({
      label: '人工释放资源',
      orderId: props.order.orderId,
      operator: props.operator,
      at: Date.now(),
      confirmed: true,
      message: '',
      reason: '货物未到巢，人工释放资源'
    })
    emit('changed', { confirmed: true })
  } catch (error) {
    feedback.value = `资源释放未完成：${error.message}`
    feedbackState.value = 'warn'
  } finally {
    busy.value = false
  }
}

const time = ts => new Date(ts).toLocaleString('zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="wn-intervene">
    <section class="wn-gate-card">
      <div>
        <span class="wn-eyebrow">派单闸门</span>
        <strong>{{ gate?.gateStatus || '未知' }}</strong>
        <p>{{ gateSources }}</p>
      </div>
      <span class="wn-status" :class="{ danger: gate?.gateStatus === '熔断中', active: gate?.gateStatus === '正常' }">{{ gate?.gateStatus || '未知' }}</span>
    </section>

    <section class="wn-object-card">
      <header><span>操作对象</span><strong>{{ order?.orderId || '未选择订单' }}</strong></header>
      <dl>
        <div><dt>船舶</dt><dd>{{ ship?.shipName || task?.shipMmsi || '未记录' }}</dd></div>
        <div><dt>订单状态</dt><dd>{{ status || '未记录' }}</dd></div>
        <div><dt>执行无人机</dt><dd>{{ task?.droneId || '待分配' }}</dd></div>
      </dl>
    </section>

    <section v-if="canRelease" class="wn-release">
      <div>
        <strong>等待人工处置：货物未到巢</strong>
        <span>资源宽限期已到期，订单停在等待资源。释放后由后端重新调度。</span>
      </div>
      <button type="button" class="wn-btn primary" :disabled="busy" @click="releaseResource">人工释放资源</button>
    </section>

    <section class="wn-actions">
      <header class="wn-block-head"><h4>八项干预动作</h4><span>界面只提交请求，不直接改订单</span></header>
      <div class="wn-action-grid">
        <button
          v-for="definition in definitions"
          :key="definition.action"
          type="button"
          class="wn-action"
          :class="{ danger: ['紧急叫停', '取消订单', '转人工接管'].includes(definition.label) }"
          :disabled="busy || Boolean(disabledReason(definition))"
          :title="disabledReason(definition) || definition.impact"
          @click="openConfirm(definition)"
        >
          <strong>{{ definition.label }}</strong>
          <small>{{ disabledReason(definition) || definition.precondition }}</small>
        </button>
      </div>
      <p class="wn-term-hint">飞行中不换机。货物由原机返航、落巢回收后，订单才重新入队。</p>
    </section>

    <p v-if="feedback" class="wn-feedback" :class="feedbackState" role="status">{{ feedback }}</p>

    <section class="wn-records">
      <header class="wn-block-head"><h4>最近记录</h4><span>本次会话提交的操作</span></header>
      <ul v-if="records.length">
        <li v-for="(record, index) in records" :key="`${record.at}-${index}`">
          <div>
            <strong>{{ record.label }}</strong>
            <span>{{ record.orderId || '全局动作' }} · {{ record.operator }}</span>
            <small v-if="record.reason">原因：{{ record.reason }}</small>
          </div>
          <em :class="{ ok: record.confirmed }">{{ record.confirmed ? '已确认' : '未确认' }}</em>
          <time>{{ time(record.at) }}</time>
        </li>
      </ul>
      <p v-else class="wn-muted">还没有提交过干预动作。每次提交都会在二次确认弹窗中核对动作、目标订单、触发人、原因与影响。</p>
    </section>

    <ConfirmDialog
      :open="Boolean(pending)"
      :title="pending?.label || '人工干预'"
      :action="pending?.label || ''"
      :order-id="pending?.needOrder ? (order?.orderId || '') : ''"
      :operator="operator"
      :impact="pending?.impact || ''"
      :busy="busy"
      :danger="Boolean(pending && ['紧急叫停某单', '取消订单', '转人工接管'].includes(pending.label))"
      confirm-text="确认提交到服务端"
      @confirm="submit"
      @cancel="pending = null"
    />
  </div>
</template>
