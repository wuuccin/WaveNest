import L from 'leaflet'
import { systemMapPoint } from '../map/coordinates'

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character])

function ellipsePoints(lon, lat, along, cross, course) {
  const angle = course * Math.PI / 180
  const points = []
  for (let i = 0; i <= 64; i++) {
    const t = i * Math.PI * 2 / 64
    const forward = along * Math.cos(t), right = cross * Math.sin(t)
    const east = forward * Math.sin(angle) + right * Math.cos(angle)
    const north = forward * Math.cos(angle) - right * Math.sin(angle)
    const point = systemMapPoint({
      lat: lat + north / 111132,
      lon: lon + east / (111320 * Math.cos(lat * Math.PI / 180))
    })
    points.push([point.lat, point.lon])
  }
  return points
}

function predictionPoint(state, point, sequence = 0, label = '预测点') {
  const position = systemMapPoint(point)
  const sigmaAlong = Number(point.sigmaAlong ?? state.cov?.sigmaAlong)
  const sigmaCross = Number(point.sigmaCross ?? state.cov?.sigmaCross)
  if (Number.isFinite(sigmaAlong) && Number.isFinite(sigmaCross)) {
    const polygon = L.polygon(ellipsePoints(point.lon, point.lat, 2 * sigmaAlong, 2 * sigmaCross, state.courseDeg || 0), {
      className: `ship-confidence-ellipse confidence-${sequence + 1}`,
      color: '#d18421', weight: 2, dashArray: '5 5', fillColor: '#f2bd62', fillOpacity: .12
    })
    polygon.bindTooltip(`95% 预测范围 ${Math.round(2 * sigmaAlong)} × ${Math.round(2 * sigmaCross)} m`)
    return polygon
  }
  return L.circleMarker([position.lat, position.lon], {
    radius: 5, color: '#d18421', weight: 2, fillColor: '#fff4df', fillOpacity: 1
  })
}

/**
 * 绘制一艘船。
 *
 * @param {object} options.prediction 预测点显示口径：full 全部预测点／current 只画当前阶段预测点／none 不画
 * @param {Function} options.onSelect 点选船舶后的回调，用于打开实体详情卡
 */
export function drawShip(map, group, state, actualTrack = [], debug = false, clear = true, options = {}) {
  const { prediction = 'full', onSelect = null } = options
  if (clear) group.clearLayers()
  if (!state || !Number.isFinite(state.lon) || !Number.isFinite(state.lat)) return
  const actual = actualTrack.filter(p => Number.isFinite(p?.lon) && Number.isFinite(p?.lat))
  if (actual.length > 1) {
    L.polyline(actual.map(p => { const point = systemMapPoint(p); return [point.lat, point.lon] }), {
      className: 'ship-actual-track', color: '#164e63', weight: 6, opacity: 1
    }).addTo(group)
  }
  const points = (state.points || []).filter(p => Number.isFinite(p?.lon) && Number.isFinite(p?.lat))
  if (prediction !== 'none' && points.length) {
    if (prediction === 'current') {
      // 只显示当前阶段的预测点：从当前位置到预测点画一段虚线，并在末端画一个带 95% 范围的标记。
      const last = points.at(-1)
      const horizon = Number.isFinite(last.t) && Number.isFinite(state.t0)
        ? Math.max(0, Math.round((last.t - state.t0) / 1000)) : null
      const origin = systemMapPoint(state)
      const target = systemMapPoint(last)
      L.polyline([[origin.lat, origin.lon], [target.lat, target.lon]], {
        className: 'ship-predicted-track', color: '#0f9f8c', weight: 3, opacity: .9, dashArray: '7 7'
      }).addTo(group)
      const marker = predictionPoint(state, last, 0, '当前预测点')
      marker.bindTooltip(`当前预测点${horizon === null ? '' : ` +${horizon} 秒`} · ${last.lon.toFixed(5)}, ${last.lat.toFixed(5)}`)
      marker.addTo(group)
    } else {
      L.polyline(points.map(p => { const point = systemMapPoint(p); return [point.lat, point.lon] }), {
        className: 'ship-predicted-track', color: '#0f9f8c', weight: 5, opacity: .95, dashArray: '11 8'
      }).addTo(group)
      const checkpointIndexes = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])]
      for (const [sequence, index] of checkpointIndexes.entries()) {
        const p = points[index]
        predictionPoint(state, p, sequence).addTo(group)
      }
    }
  }
  const position = systemMapPoint(state)
  const marker = L.marker([position.lat, position.lon], { icon: L.divIcon({ className: 'ship-pin', html: `<span>船</span><b class="map-marker-label">${escapeHtml(state.shipName || state.mmsi || '船舶当前位置')}</b>`, iconSize: [48, 48], iconAnchor: [24, 24] }) })
  if (debug) marker.bindPopup(`<strong>船舶 ${escapeHtml(state.mmsi || state.shipId || '未知')}</strong><br>系统坐标（CGCS2000/WGS-84）<br>${position.lon.toFixed(6)}, ${position.lat.toFixed(6)}`)
  marker.on('click', () => onSelect?.({ kind: 'ship', data: state, position: { lon: position.lon, lat: position.lat } }))
  marker.addTo(group)
}
