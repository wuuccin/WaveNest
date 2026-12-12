<script setup>
import { ref } from 'vue'
import MapView from './MapView.vue'

const props = defineProps({
  mode: { type: String, default: 'console' },
  orderId: { type: String, default: '' },
  droneId: { type: String, default: '' },
  connectionError: { type: String, default: '' },
  layers: {
    type: Object,
    default: () => ({ prediction: true, plan: true, fleet: true, airspace: true, alerts: true, meeting: true, nests: true })
  },
  predictionMode: { type: String, default: 'current' },
  followOrder: { type: Boolean, default: false },
  collapsed: { type: Boolean, default: false },
  collapsible: { type: Boolean, default: true },
  inflightCount: { type: Number, default: 0 },
  title: { type: String, default: '地图态势' },
  subtitle: { type: String, default: '' },
  layerControls: { type: Boolean, default: true }
})
const emit = defineEmits(['toggle-collapse', 'toggle-follow', 'fit-all', 'toggle-layer'])
const mapRef = ref(null)
defineExpose({
  fitAll: () => mapRef.value?.fitAll(),
  focusOrder: () => mapRef.value?.focusOrder()
})

const layerItems = [
  { key: 'prediction', label: '船舶预测' },
  { key: 'plan', label: '规划航迹' },
  { key: 'nests', label: '机巢与运力' },
  { key: 'airspace', label: '空域约束' }
]
const active = key => props.layers?.[key] !== false
</script>

<template>
  <section class="wn-map-panel" :class="{ 'is-collapsed': collapsed }">
    <header class="wn-map-toolbar">
      <div class="wn-map-heading">
        <h3>{{ title }}</h3>
        <p v-if="subtitle">{{ subtitle }}</p>
      </div>
      <div class="wn-map-actions">
        <span v-if="mode === 'console'" class="wn-map-count">在飞 <b>{{ inflightCount }}</b> 架</span>
        <button
          v-if="mode === 'console'"
          type="button"
          class="wn-chip"
          :class="{ active: followOrder }"
          :aria-pressed="followOrder"
          @click="emit('toggle-follow')"
        >跟随当前订单</button>
        <button v-if="!collapsed" type="button" class="wn-chip" @click="mapRef?.fitAll()">全览</button>
        <button v-if="collapsible" type="button" class="wn-chip" @click="emit('toggle-collapse')">
          {{ collapsed ? '展开地图' : '收起地图' }}
        </button>
      </div>
    </header>

    <div v-if="collapsed" class="wn-map-collapsed">
      <div>
        <strong>地图已收起</strong>
        <span v-if="mode === 'console'">当前在飞 {{ inflightCount }} 架 · 订单 {{ orderId || '未选择' }}</span>
        <span v-else>位置图层保持后台更新，展开即可查看</span>
      </div>
      <button type="button" class="wn-btn ghost" @click="emit('toggle-collapse')">展开地图</button>
    </div>

    <template v-else>
      <div v-if="layerControls && mode === 'console'" class="wn-layerbar" aria-label="地图图层">
        <span class="wn-layerbar-label">图层</span>
        <button
          v-for="item in layerItems"
          :key="item.key"
          type="button"
          class="wn-layer"
          :class="{ active: active(item.key) }"
          :aria-pressed="active(item.key)"
          @click="emit('toggle-layer', item.key)"
        >{{ item.label }}</button>
      </div>
      <div class="wn-map-canvas">
        <MapView
          ref="mapRef"
          :mode="mode"
          :order-id="orderId"
          :drone-id="droneId"
          :layers="layers"
          :prediction-mode="predictionMode"
          :follow-order="followOrder"
          :connection-error="connectionError"
        />
      </div>
      <div v-if="$slots.facts" class="wn-map-facts">
        <slot name="facts"></slot>
      </div>
    </template>
  </section>
</template>
