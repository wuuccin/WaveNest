<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '../api/client'
import { DEMO_CARGO_TYPES } from '../api/cargoTypes'
import { useOrderStore } from '../stores'

const props = defineProps({ source: { type: String, default: 'live' } })
const emit = defineEmits(['created'])
const orders = useOrderStore()
const busy = ref(false)
const message = ref('')
const result = ref(null)
const form = reactive({
  shipId: import.meta.env.VITE_SIM_SHIP_MMSI || '123456789',
  goods: '',
  weightKg: 2,
  urgency: '普通',
  expected: ''
})
const options = ref([])
const loading = ref(false)
const loadError = ref('')

const submitDisabled = computed(() => busy.value || loading.value || Boolean(loadError.value) || !options.value.length || !form.goods)

async function loadCargoTypes() {
  loadError.value = ''
  if (props.source !== 'live') { options.value = [...DEMO_CARGO_TYPES]; return }
  loading.value = true
  try {
    const response = await api.cargoTypes()
    options.value = Array.isArray(response?.cargoTypes) ? [...response.cargoTypes] : []
    if (!options.value.length) loadError.value = '当前没有可配送的品类，请稍后重试'
  } catch (error) {
    options.value = []
    loadError.value = `配送品类加载失败：${error.message}`
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (submitDisabled.value) return
  busy.value = true
  message.value = ''
  result.value = null
  try {
    if (!Number.isFinite(Number(form.weightKg)) || Number(form.weightKg) <= 0 || Number(form.weightKg) > 30) throw new Error('重量应在 0 到 30 kg 之间')
    if (!/^\d{9}$/.test(form.shipId)) throw new Error('船舶 MMSI 应为 9 位数字')
    if (!options.value.includes(form.goods)) throw new Error('请选择当前可配送的品类')
    const body = {
      shipMmsi: form.shipId,
      goodsWeight: Number(form.weightKg),
      goodsType: form.goods,
      priority: ({ 普通: 'NORMAL', 紧急: 'URGENT', 特急: 'EMERGENCY' })[form.urgency]
    }
    if (form.expected) {
      const ts = new Date(form.expected).getTime()
      if (Number.isFinite(ts)) body.expectedTimeMs = ts
    }
    const response = await api.createOrder(body)
    if (response?.accepted === false) throw new Error(response.message || response.reasonCode || '订单未受理')
    result.value = response
    message.value = `订单 ${response.orderId} 已由服务端受理`
    orders.snapshot(await api.orders())
    emit('created', { ...response, goodsType: form.goods })
  } catch (error) {
    message.value = error.message
  } finally {
    busy.value = false
  }
}

onMounted(loadCargoTypes)
</script>

<template>
  <form class="wn-order-form" @submit.prevent="submit">
    <div class="wn-form-grid">
      <label class="wn-field">
        <span>目标船舶 MMSI</span>
        <input v-model.trim="form.shipId" required maxlength="9" inputmode="numeric" pattern="[0-9]{9}" placeholder="9 位数字" />
        <small>船舶 AIS 九位识别码，系统按该船当前预测位置计算会面点。</small>
      </label>
      <label class="wn-field">
        <span>配送品类</span>
        <select v-model="form.goods" required :disabled="loading || Boolean(loadError) || !options.length">
          <option value="" disabled>{{ loading ? '正在读取品类…' : '请选择配送品类' }}</option>
          <option v-for="item in options" :key="item" :value="item">{{ item }}</option>
        </select>
        <small v-if="loadError" class="wn-field-error">{{ loadError }}</small>
        <small v-else>只列出后端当前允许承运的品类，选不到就一定不会被受理。</small>
      </label>
      <label class="wn-field">
        <span>物资重量（kg）</span>
        <input v-model.number="form.weightKg" required type="number" min="0.1" max="30" step="0.1" />
        <small>单笔订单不超过 30 kg。</small>
      </label>
      <label class="wn-field">
        <span>紧急程度</span>
        <select v-model="form.urgency">
          <option>普通</option>
          <option>紧急</option>
          <option>特急</option>
        </select>
        <small>优先级会影响派单排序，不影响安全校验。</small>
      </label>
      <label class="wn-field wn-field-wide">
        <span>期望送达时间（可选）</span>
        <input v-model="form.expected" type="datetime-local" />
        <small>不填写时由系统按下单时刻与预计送达时长计算截止时间。</small>
      </label>
    </div>

    <div class="wn-form-actions">
      <button type="submit" class="wn-btn primary" :disabled="submitDisabled">{{ busy ? '正在提交…' : '提交配送订单' }}</button>
      <button v-if="loadError" type="button" class="wn-btn ghost" @click="loadCargoTypes">重试读取品类</button>
    </div>

    <p v-if="message" class="wn-feedback" :class="result ? 'ok' : 'warn'" role="status">{{ message }}</p>
    <div v-if="result" class="wn-order-result">
      <div><span>订单号</span><strong>{{ result.orderId }}</strong></div>
      <div><span>受理状态</span><strong>{{ result.order?.orderStatus || '已受理' }}</strong></div>
      <div><span>等待原因</span><strong>{{ result.waitReason || '无' }}</strong></div>
    </div>
  </form>
</template>
