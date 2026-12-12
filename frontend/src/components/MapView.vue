<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import L from 'leaflet'
import { useShipStore, useDroneStore, useOrderStore, useAlertStore, useNestStore, useFleetStore, useAirspaceStore, usePredictionStore, usePlanTrackStore, useWeatherStore } from '../stores'
import { drawShip } from '../layers/shipLayer'
import { drawMeeting } from '../layers/meetingLayer'
import { drawDrone } from '../layers/droneTrackLayer'
import { drawAlerts } from '../layers/alertLayer'
import { drawPredictionTrack, clearPredictionTrack } from '../layers/predictionLayer.js'
import { drawPlanTrack, clearPlanTrack, markMissingSegments, cancelFit } from '../layers/planTrackLayer'
import { drawNests } from '../layers/nestLayer'
import { drawFleet, drawStaticFeatures } from '../layers/staticFeatureLayer'
import { systemMapPoint, toMapLatLng } from '../map/coordinates'
import { candidateAssessment } from '../realtime/candidateAssessment'
import { missionPosition } from '../realtime/missionPosition'
import { drawWeatherScale } from '../layers/weatherScaleLayer'
import { resolveThresholds } from '../api/weather'

const props = defineProps({
  comparison: { type: Object, default: null },
  branchRoute: { type: Object, default: null },
  focusRoute: { type: Boolean, default: false },
  droneId: { type: String, default: '' },
  orderId: { type: String, default: '' },
  connectionError: { type: String, default: '' },
  /** console 调度台／crew 船员端／replay 回放 */
  mode: { type: String, default: 'console' },
  /** 图层开关：只在 console 生效，crew 一律精简为位置层 */
  layers: {
    type: Object,
    default: () => ({ prediction: true, plan: true, fleet: true, airspace: true, alerts: true, meeting: true, nests: true })
  },
  /** 预测点显示口径：full 全部预测点／current 仅当前阶段／none 不显示 */
  predictionMode: { type: String, default: 'current' },
  followOrder: { type: Boolean, default: false }
})
const emit = defineEmits(['select'])
const selectedEntity = ref(null)
const limit = key => props.mode === 'crew' ? false : (props.layers?.[key] !== false)
const cockpit = computed(() => props.mode === 'console')
function onEntitySelect(entity) {
  selectedEntity.value = entity || null
}
const entityFields = computed(() => {
  const entity = selectedEntity.value
  if (!entity) return []
  const { kind, data } = entity
  if (kind === 'ship') return [
    ['船舶', data.shipName || data.mmsi || '未记录'],
    ['MMSI', data.mmsi || '未记录'],
    ['预测点数', Array.isArray(data.points) ? `${data.points.length} 个` : '未记录'],
    ['置信半轴', Number.isFinite(data.cov?.sigmaAlong) ? `±${Math.round(2 * data.cov.sigmaAlong)} / ±${Math.round(2 * data.cov.sigmaCross)} m` : '未记录']
  ]
  if (kind === 'drone') return [
    ['无人机', data.uavId || '未记录'],
    ['飞行阶段', data.flightPhase || data.phase || '未记录'],
    ['剩余电量', Number.isFinite(data.battery) ? `${Math.round(data.battery)}%` : '未记录'],
    ['当前订单', data.activeOrderId || '未记录']
  ]
  if (kind === 'meeting') return [
    ['会面点', Number.isFinite(data.lon) ? `${data.lon.toFixed(5)}°E，${data.lat.toFixed(5)}°N` : '未记录'],
    ['锁定状态', data.locked ? '已锁定' : '动态评估中'],
    ['关联订单', data.orderId || props.orderId || '未记录'],
    ['数据版本', data.stateVersion ?? data.version ?? '未记录']
  ]
  return []
})

const ship = useShipStore(), drone = useDroneStore(), order = useOrderStore(), alert = useAlertStore(), nest = useNestStore(), fleet = useFleetStore(), airspace = useAirspaceStore(), prediction = usePredictionStore(), planTrack = usePlanTrackStore()
const weather = useWeatherStore()
const selectedShip = computed(() => ship.byId[ship.selectedMmsi] || null)
const selectedTrack = computed(() => ship.tracks[ship.selectedMmsi] || [])
let map, staticGroup, comparisonGroup, shipGroup, meetingGroup, droneGroup, branchGroup, alertGroup, nestGroup, fleetGroup, predictionGroup, planTrackGroup, weatherGroup
/** 容器尺寸观察器：flex 布局下地图高度随栅格行高变化，不伴随窗口 resize 事件（2026-11-08） */
let resizeObserver = null
let lastOverlaidMmsi = ''
// 规划航迹（阶段二 2）：独立图层组，清它不碰预测组——共用 group 时 clearLayers() 会误伤别人的线。
let lastPlanOrderId = ''
let activeBaseLayer = null, activeBaseType = 'vector', fallbackLayer = null
let tileFailure = false, fallbackTimer = null, baseLayerControl = null
const valid = point => point && Number.isFinite(point.lat) && Number.isFinite(point.lon)
const visibleDrone = computed(() => props.droneId ? (drone.byId[props.droneId] || null) : drone.current)
const visibleDrones = computed(() => props.focusRoute && visibleDrone.value ? [visibleDrone.value] : Object.values(drone.byId))
const displayNests = computed(() => nest.items.filter(item => inServiceArea(item)))
const displayAirspace = computed(() => airspace.items.filter(item => item.kind !== 'bridge' || inServiceArea(item.center)))
const assignedNestId = computed(() => {
  const assigned = fleet.items.find(item => item.droneId === props.droneId)
  return assigned?.currentNestId || assigned?.homeNestId || null
})
const assessment = computed(() => candidateAssessment(order.rendezvous, assignedNestId.value))
const previousMeeting = computed(() => props.comparison?.meeting || order.previousRendezvous)
const hasComparison = computed(() => Boolean(props.comparison || previousMeeting.value))
const tileKey = String(import.meta.env.VITE_TIANDITU_KEY || '').trim()
const tileStatus = ref(tileKey ? 'loading' : 'fallback')
const tileCaption = computed(() => tileStatus.value === 'loaded'
  ? (activeBaseType === 'imagery' ? '卫星影像' : '矢量底图')
  : tileStatus.value === 'fallback' ? '离线航段底图' : '主视图')
const debugEnabled = import.meta.env.DEV && new URLSearchParams(window.location.search).get('debug') === '1'
const pickedPoint = ref(null)
const copyStatus = ref('')
const baseLayers = {}
const serviceArea = {
  southwest: { lon: 115.844, lat: 28.638 },
  northeast: { lon: 115.889, lat: 28.702 }
}
function safeMapPoint(point) {
  const systemPoint = systemMapPoint(point)
  return systemPoint && valid(systemPoint) ? systemPoint : null
}

function pickMapPoint(event) {
  if (!debugEnabled) return
  pickedPoint.value = { lon: event.latlng.lng, lat: event.latlng.lat }
  copyStatus.value = ''
}

async function copyPickedPoint() {
  if (!pickedPoint.value) return
  const text = `${pickedPoint.value.lon.toFixed(7)}, ${pickedPoint.value.lat.toFixed(7)}`
  try {
    await navigator.clipboard.writeText(text)
    copyStatus.value = '已复制'
  } catch {
    copyStatus.value = '复制失败，请手动选择'
  }
}

function inServiceArea(point) {
  return valid(point)
    && point.lon >= serviceArea.southwest.lon && point.lon <= serviceArea.northeast.lon
    && point.lat >= serviceArea.southwest.lat && point.lat <= serviceArea.northeast.lat
}

const mapDataNotice = computed(() => {
  if (nest.error || fleet.error || airspace.error) return `静态台账读取失败：${nest.error || fleet.error || airspace.error}`
  if (nest.loaded && !nest.items.length) return '后端暂未返回有效机巢坐标，因此不显示占位机巢。'
  const outsideNestCount = nest.items.length - displayNests.value.length
  if (outsideNestCount > 0) return `${outsideNestCount} 个机巢坐标超出赣江南昌段视野，未绘制；请核对后端场景坐标。`
  const outsideLivePoint = [...ship.ships, ...visibleDrones.value, order.rendezvous].some(point => valid(point) && !inServiceArea(point))
  if (outsideLivePoint) return '有实时位置超出赣江南昌段视野；请核对仿真坐标。视野保持在当前作业区。'
  return ''
})

function createBaseLayer(type, name) {
  const first = L.tileLayer(`https://t{s}.tianditu.gov.cn/DataServer?T=${type}_w&x={x}&y={y}&l={z}&tk=${encodeURIComponent(tileKey)}`, {
    subdomains: '01234567', maxZoom: 18, tileSize: 256, attribution: '© 国家地理信息公共服务平台 · 天地图'
  })
  const annotationType = type === 'img' ? 'cia' : 'cva'
  const annotation = L.tileLayer(`https://t{s}.tianditu.gov.cn/DataServer?T=${annotationType}_w&x={x}&y={y}&l={z}&tk=${encodeURIComponent(tileKey)}`, {
    subdomains: '01234567', maxZoom: 18, tileSize: 256, attribution: '© 国家地理信息公共服务平台 · 天地图'
  })
  for (const layer of [first, annotation]) {
    const active = () => activeBaseType === (type === 'img' ? 'imagery' : 'vector')
    layer.on('tileload', () => { if (active()) { tileStatus.value = 'loaded'; clearTimeout(fallbackTimer) } })
    layer.on('tileerror', () => { if (active()) failBaseLayer() })
  }
  const group = L.layerGroup([first, annotation])
  group.options.attribution = `${escapeHtml(name)} · © 国家地理信息公共服务平台`
  return group
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
}

function showOfflineBase() {
  if (!map) return
  clearTimeout(fallbackTimer)
  if (activeBaseLayer) map.removeLayer(activeBaseLayer)
  activeBaseLayer = null
  if (!fallbackLayer) fallbackLayer = L.imageOverlay('/basemap/nanchang-segment.svg',
    [[serviceArea.southwest.lat, serviceArea.southwest.lon], [serviceArea.northeast.lat, serviceArea.northeast.lon]],
    { interactive: false, opacity: 1 })
  fallbackLayer.addTo(map)
  tileStatus.value = 'fallback'
  if (baseLayerControl) baseLayerControl.value = 'offline'
}

function failBaseLayer() {
  if (tileFailure) return
  tileFailure = true
  clearTimeout(fallbackTimer)
  if (activeBaseType === 'imagery') {
    fallbackTimer = setTimeout(() => setBaseLayer('vector'), 300)
  } else showOfflineBase()
}

function setBaseLayer(type) {
  if (type === 'offline') { showOfflineBase(); return }
  if (!map || !tileKey || !baseLayers[type]) return
  if (activeBaseLayer) map.removeLayer(activeBaseLayer)
  if (fallbackLayer) map.removeLayer(fallbackLayer)
  activeBaseType = type
  tileFailure = false
  activeBaseLayer = baseLayers[type].addTo(map)
  tileStatus.value = 'loading'
  if (baseLayerControl) baseLayerControl.value = type
  clearTimeout(fallbackTimer)
  fallbackTimer = setTimeout(failBaseLayer, 5000)
}

function installBaseLayerControl() {
  const control = L.control({ position: 'topright' })
  control.onAdd = () => {
    const container = L.DomUtil.create('div', 'leaflet-control map-basemap-control')
    const label = L.DomUtil.create('label', '', container)
    label.textContent = '底图 '
    const select = L.DomUtil.create('select', '', label)
    select.setAttribute('aria-label', '地图底图')
    select.innerHTML = '<option value="imagery">卫星影像</option><option value="vector">矢量底图</option><option value="offline">离线航段底图</option>'
    select.value = tileKey ? activeBaseType : 'offline'
    baseLayerControl = select
    select.disabled = false
    L.DomEvent.disableClickPropagation(container)
    L.DomEvent.on(select, 'change', () => select.value === 'offline' ? showOfflineBase() : setBaseLayer(select.value))
    return container
  }
  control.addTo(map)
}
const meetingShiftKm = computed(() => {
  const before = previousMeeting.value
  const after = order.rendezvous
  if (!valid(before) || !valid(after)) return null
  const meanLat = (before.lat + after.lat) * Math.PI / 360
  const eastKm = (after.lon - before.lon) * 111.32 * Math.cos(meanLat)
  const northKm = (after.lat - before.lat) * 111.13
  return Math.hypot(eastKm, northKm).toFixed(1)
})

function drawComparison() {
  comparisonGroup.clearLayers()
  const previousShip = props.comparison?.ship
  const previousMeeting = props.comparison?.meeting || order.previousRendezvous
  if (previousShip?.points?.length) {
    const points = previousShip.points.filter(valid)
    if (points.length > 1) {
      L.polyline(points.map(toMapLatLng), {
        color: '#64748b', weight: 5, dashArray: '10 8', opacity: .9
      }).addTo(comparisonGroup)
      const midpoint = points[Math.floor(points.length / 2)]
      const mapMidpoint = safeMapPoint(midpoint)
      L.marker([mapMidpoint.lat, mapMidpoint.lon], {
        interactive: false,
        icon: L.divIcon({ className: 'map-route-tag map-route-tag-old', html: '变向前预测', iconSize: [92, 26], iconAnchor: [46, 30] })
      }).addTo(comparisonGroup)
    }
  }
  if (valid(previousMeeting)) {
    const oldPoint = safeMapPoint(previousMeeting)
    L.marker([oldPoint.lat, oldPoint.lon], {
      interactive: false,
      icon: L.divIcon({ className: 'previous-meeting-pin', html: '<span>×</span><b>原会面点</b>', iconSize: [48, 48], iconAnchor: [24, 24] })
    }).addTo(comparisonGroup)
    const currentMeeting = order.rendezvous
    if (valid(currentMeeting) && (Math.abs(currentMeeting.lon - previousMeeting.lon) > 0.00001 || Math.abs(currentMeeting.lat - previousMeeting.lat) > 0.00001)) {
      L.polyline([toMapLatLng(previousMeeting), toMapLatLng(currentMeeting)], {
        color: '#d18421', weight: 4, dashArray: '6 8', opacity: .95
      }).addTo(comparisonGroup)
    }
  }
}

function drawBranchRoute() {
  branchGroup.clearLayers()
  const points = props.branchRoute?.points?.filter(valid)
  if (points?.length !== 2) return
  const continuing = props.branchRoute.type === 'continue'
  const latLngs = points.map(toMapLatLng)
  L.polyline(latLngs, { color: '#fff', weight: 15, opacity: .95, interactive: false }).addTo(branchGroup)
  L.polyline(latLngs, { color: continuing ? '#176ac3' : '#bb5537', weight: 10, opacity: 1, interactive: false }).addTo(branchGroup)
  const middle = { lat: (points[0].lat + points[1].lat) / 2, lon: (points[0].lon + points[1].lon) / 2 }
  const mapMiddle = safeMapPoint(middle)
  L.marker([mapMiddle.lat, mapMiddle.lon], { interactive: false,
    icon: L.divIcon({ className: `map-branch-label ${continuing ? 'continue' : 'return'}`,
      html: continuing ? '→ 原机续送新会面点' : '→ 原机带货返航', iconSize: [165, 32], iconAnchor: [82, 44] }) }).addTo(branchGroup)
  if (!continuing) L.marker(toMapLatLng(points[1]), { interactive: false,
    icon: L.divIcon({ className: 'map-nest-label', html: '⌂ 机巢 / 货物回收', iconSize: [150, 30], iconAnchor: [75, -8] }) }).addTo(branchGroup)
}

/** 画/清预测叠加：store.overlay 为空即清空（取消选中、换数据源）。 */
function drawPredictionOverlay() {
  if (!predictionGroup) return
  const overlay = prediction.overlay
  if (!overlay) { clearPredictionTrack(predictionGroup); lastOverlaidMmsi = ''; return }
  const fit = overlay.mmsi !== lastOverlaidMmsi
  lastOverlaidMmsi = overlay.mmsi
  drawPredictionTrack(predictionGroup, overlay, { fit })
}

/**
 * 画/清规划航迹叠加。
 *
 * <p>选哪一条：{@code props.orderId} 有值就画那一笔；没有就画最新收到的一笔。
 * <b>不画全部</b>——多笔订单的计划航线叠在一起，与大屏「当前任务」的口径打架。
 */
function drawPlanTrackOverlay() {
  if (!planTrackGroup) return
  const tracks = planTrack.tracks
  if (!tracks.length) { clearPlanTrack(planTrackGroup); lastPlanOrderId = ''; return }
  const target = (props.orderId && planTrack.ofOrder(props.orderId)) || tracks.at(-1)
  if (!target) { clearPlanTrack(planTrackGroup); lastPlanOrderId = ''; return }
  const fit = target.orderId !== lastPlanOrderId
  lastPlanOrderId = target.orderId
  drawPlanTrack(planTrackGroup, target, { fit, highlightKind: planTrack.highlightKind })
  markMissingSegments(planTrackGroup, target)
}

/**
 * 给执行任务的飞机换上「任务位置」显示坐标。
 *
 * <p>仿真遥测让每架机绕巢做 27.8 m 小圈，图标因此始终贴在机巢上，无法从图上看出飞到哪了。
 * 有在飞订单且有规划航迹时，改用航点 `tMs` 时间轴上的插值位置（与订单阶段推进同源）；
 * 无机/无航迹/航迹不可用时保持遥测位置不变，不改变无任务飞机的原有表现。
 */
function positionedAircraft(aircraft) {
  if (!aircraft) return aircraft
  const orderId = aircraft.activeOrderId || ''
  if (!orderId) return aircraft
  const position = missionPosition(planTrack.ofOrder(orderId), Date.now())
  if (!position) return aircraft
  return { ...aircraft, lon: position.lon, lat: position.lat, headingDeg: position.headingDeg }
}

const update = () => {
  if (!map) return
  drawComparison()
  shipGroup.clearLayers()
  const shipPrediction = props.mode === 'crew' || !limit('prediction')
    ? 'none'
    : (props.predictionMode === 'full' ? 'full' : 'current')
  for (const vessel of ship.ships) {
    drawShip(map, shipGroup, vessel, ship.tracks[vessel.mmsi] || [], debugEnabled, false, {
      prediction: shipPrediction,
      onSelect: onEntitySelect
    })
  }
  if (props.mode !== 'crew' && limit('meeting')) drawMeeting(map, meetingGroup, order.rendezvous, { onSelect: onEntitySelect })
  else meetingGroup.clearLayers()
  droneGroup.clearLayers()
  for (const aircraft of visibleDrones.value) {
    drawDrone(map, droneGroup, positionedAircraft(aircraft), aircraft.activeOrderId || '', debugEnabled, false, { onSelect: onEntitySelect })
  }
  if (props.mode !== 'crew' && limit('nests')) drawNests(nestGroup, displayNests.value, assessment.value, debugEnabled)
  else nestGroup.clearLayers()
  if (props.mode !== 'crew' && limit('fleet')) drawFleet(fleetGroup, fleet.items, displayNests.value)
  else fleetGroup.clearLayers()
  if (props.mode !== 'crew' && limit('airspace')) drawStaticFeatures(staticGroup, displayAirspace.value)
  else staticGroup.clearLayers()
  if (props.mode !== 'crew') drawWeatherScale(weatherGroup, weather.points, resolveThresholds(), { worst: weather.worstPoint })
  else weatherGroup.clearLayers()
  drawBranchRoute()
  if (props.mode !== 'crew' && limit('alerts')) drawAlerts(map, alertGroup, alert.items, order.orders, visibleDrone.value, selectedShip.value)
  else alertGroup.clearLayers()
  if (props.mode !== 'crew' && limit('prediction')) drawPredictionOverlay()
  else clearPredictionTrack(predictionGroup)
  if (props.mode !== 'crew' && limit('plan')) drawPlanTrackOverlay()
  else clearPlanTrack(planTrackGroup)
  if (props.followOrder) focusOrder()
}

/** 把视野拉到当前任务的关键实体上；无有效实体时回到作业区全景。 */
function focusOrder() {
  if (!map) return
  const points = [selectedShip.value, visibleDrone.value, order.rendezvous, props.comparison?.meeting]
    .filter(valid)
    .map(point => systemMapPoint(point))
  if (!points.length) { fitServiceArea(); return }
  if (points.length === 1) { map.panTo([points[0].lat, points[0].lon], { animate: false }); return }
  map.fitBounds(L.latLngBounds(points.map(point => [point.lat, point.lon])).pad(.25), {
    padding: [36, 36], maxZoom: 15, animate: false
  })
}

function fitAll() {
  fitServiceArea()
}
defineExpose({ fitAll, focusOrder })


function fitServiceArea() {
  const corners = [
    safeMapPoint(serviceArea.southwest),
    safeMapPoint(serviceArea.northeast)
  ].filter(Boolean)
  if (!corners.length) return
  map.fitBounds(L.latLngBounds(corners.map(point => [point.lat, point.lon])).pad(.08), {
    padding: [24, 24], maxZoom: 13, animate: false
  })
}

onMounted(() => {
  map = L.map('operations-map', { zoomControl: false, attributionControl: true, minZoom: 4, maxZoom: 18 })
  map.attributionControl.setPrefix(false)
  if (tileKey) {
    map.attributionControl.addAttribution('© 国家地理信息公共服务平台 · 天地图')
    baseLayers.imagery = createBaseLayer('img', '卫星影像')
    baseLayers.vector = createBaseLayer('vec', '矢量底图')
    setBaseLayer('vector')
  } else showOfflineBase()
  L.control.zoom({ position: 'bottomright' }).addTo(map)
  comparisonGroup = L.layerGroup().addTo(map)
  staticGroup = L.layerGroup().addTo(map)
  weatherGroup = L.layerGroup().addTo(map)
  shipGroup = L.layerGroup().addTo(map)
  meetingGroup = L.layerGroup().addTo(map)
  branchGroup = L.layerGroup().addTo(map)
  droneGroup = L.layerGroup().addTo(map)
  alertGroup = L.layerGroup().addTo(map)
  predictionGroup = L.layerGroup().addTo(map)
  planTrackGroup = L.layerGroup().addTo(map)
  nestGroup = L.layerGroup().addTo(map)
  fleetGroup = L.layerGroup().addTo(map)
  installBaseLayerControl()
  fitServiceArea()
  map.on('click', () => onEntitySelect(null))
  map.on('resize', () => { map.invalidateSize(); fitServiceArea() })
  if (debugEnabled) map.on('click', pickMapPoint)
  update()
  // 任务总览页的地图高度由 flex 决定（2026-11-08 布局修复）：容器尺寸变化不再伴随窗口
  // resize 事件，Leaflet 收不到 'resize'，瓦片会按旧尺寸铺，右侧或下方留白。
  // 用 ResizeObserver 盯容器实际尺寸，变化即 invalidateSize 并重算视野。
  if (typeof ResizeObserver !== 'undefined') {
    const shell = document.querySelector('.map-shell')
    if (shell) {
      resizeObserver = new ResizeObserver(() => {
        if (!map) return
        map.invalidateSize()
        if (!planTrack.count) fitServiceArea()
      })
      resizeObserver.observe(shell)
    }
  }
  // 100ms 后的这拍本意是「布局稳定后再校一次视野」；但若规划航迹已把视野 fit 到走廊上，
  // 这里再 fitServiceArea 会把它覆盖回全景——表现就是「线画了但小得看不见」。
  // 有规划航迹时就让它说了算（重新触发一次 update，借 invalidateSize 后的正确尺寸重画）。
  setTimeout(() => { if (map) { map.invalidateSize(); if (!planTrack.count) fitServiceArea(); update() } }, 100)
})
watch([() => ship.byId, () => ship.tracks, () => drone.byId, () => selectedShip.value, () => selectedTrack.value, () => visibleDrone.value, () => order.rendezvous, () => alert.items.length,
  () => order.previousRendezvous, () => order.orders, () => props.comparison, () => props.branchRoute, () => props.droneId, () => props.orderId, () => nest.items,
  () => fleet.items, () => airspace.items, () => weather.byPoint, () => prediction.overlay,
  () => planTrack.byOrder, () => planTrack.highlightKind,
  () => props.layers, () => props.predictionMode, () => props.mode, () => props.followOrder], update, { deep: true })
onUnmounted(() => { clearTimeout(fallbackTimer); resizeObserver?.disconnect(); resizeObserver = null; if (map && debugEnabled) map.off('click', pickMapPoint); cancelFit(); map?.remove(); map = null; activeBaseLayer = null; fallbackLayer = null; baseLayerControl = null; predictionGroup = null; planTrackGroup = null; lastOverlaidMmsi = ''; lastPlanOrderId = '' })
</script>

<template>
  <div class="map-view" :class="{ 'is-comparison': hasComparison, 'map-view-crew': mode === 'crew' }">
    <div class="map-shell">
      <div id="operations-map"></div>

      <div class="wn-map-legend" aria-label="地图图例">
        <span><i class="wn-legend-dot ship"></i>船舶</span>
        <span><i class="wn-legend-dot drone"></i>无人机</span>
        <span v-if="mode !== 'crew' && limit('meeting')"><i class="wn-legend-dot meeting"></i>会面点</span>
        <span v-if="mode !== 'crew' && limit('nests')"><i class="wn-legend-dot nest"></i>机巢</span>
        <span v-if="mode !== 'crew' && limit('prediction')"><i class="wn-legend-line"></i>当前预测点</span>
        <span v-if="mode !== 'crew' && limit('alerts')"><i class="wn-legend-dot alarm"></i>告警</span>
      </div>

      <section v-if="selectedEntity" class="wn-entity-card" aria-label="地图实体详情" @click.stop>
        <header>
          <strong>{{ selectedEntity.kind === 'ship' ? '船舶详情' : selectedEntity.kind === 'drone' ? '无人机详情' : '会面点详情' }}</strong>
          <button type="button" aria-label="关闭详情" @click="onEntitySelect(null)">×</button>
        </header>
        <dl>
          <template v-for="[label, value] in entityFields" :key="label">
            <dt>{{ label }}</dt><dd>{{ value }}</dd>
          </template>
        </dl>
      </section>

      <div class="map-caption"><span class="live-dot"></span>{{ hasComparison ? '会面点更新前后对照' : `赣江南昌段 · ${tileCaption}` }}</div>
      <div class="wn-map-viewnote">视野 115.844–115.889°E · 28.638–28.702°N · CGCS2000 / WGS-84</div>
      <div v-if="connectionError" class="map-connection-state" role="status">
        <strong>实时服务暂时断开</strong>
        <span>地图仍可操作，业务要素等待服务恢复后自动重连。</span>
      </div>
      <details v-if="debugEnabled" class="map-pick-tool" aria-label="开发取点工具" @click.stop @dblclick.stop @mousedown.stop>
        <summary>开发取点</summary>
        <code v-if="pickedPoint">{{ pickedPoint.lon.toFixed(7) }}, {{ pickedPoint.lat.toFixed(7) }}</code>
        <code v-else>尚未取点</code>
        <button type="button" :disabled="!pickedPoint" @click="copyPickedPoint">复制经纬度</button>
        <small v-if="copyStatus">{{ copyStatus }}</small>
      </details>
      <div v-if="tileStatus === 'fallback'" class="map-tile-state" role="status">离线航段底图已启用</div>
      <div v-else-if="tileStatus === 'loading'" class="map-tile-state" role="status">正在加载天地图底图…</div>
    </div>
    <div v-if="mapDataNotice" class="wn-map-notice" role="status">{{ mapDataNotice }}</div>
  </div>
</template>
