import { normalizeFrame } from '../api/adapter'

const time = ts => Number.isFinite(Number(ts)) ? Number(ts) : null

/**
 * 从回放帧中整理「每个历史阶段的预测点」。
 *
 * <p>调度台只显示当前阶段的预测点；历史阶段不再实时叠加到地图，而是在历史订单详情里
 * 按阶段列出。阶段的划分取最近一条发生在该预测之前的订单状态帧，预测点取该帧预测点列的
 * 末点（预测视界末端），全部字段来自后端回放记录，不做插值或补默认值。
 */
export function buildStagePredictions(frames) {
  if (!Array.isArray(frames)) return []
  const states = frames
    .filter(frame => frame?.type === 'order_state')
    .map(frame => {
      const data = normalizeFrame('order_state', frame.data)
      return { ts: time(frame.eventTs), label: data.orderStatus }
    })
    .filter(state => state.ts !== null)
    .sort((left, right) => left.ts - right.ts)

  return frames
    .filter(frame => frame?.type === 'ship_traj')
    .flatMap((frame, index) => {
      try {
        const data = normalizeFrame('ship_traj', frame.data)
        const points = Array.isArray(data.points) ? data.points : []
        const last = points.at(-1)
        if (!last || !Number.isFinite(last.lon) || !Number.isFinite(last.lat)) return []
        const eventTs = time(frame.eventTs) ?? time(data.t0)
        if (eventTs === null) return []
        const stage = [...states].reverse().find(state => state.ts <= eventTs)
        const horizonSec = Number.isFinite(last.t) && Number.isFinite(data.t0)
          ? Math.max(0, Math.round((last.t - data.t0) / 1000))
          : null
        return [{
          key: `${data.mmsi || 'ship'}-${data.version ?? index}-${eventTs}`,
          stage: stage?.label || '预测更新',
          eventTs,
          mmsi: data.mmsi,
          version: data.version ?? null,
          lon: last.lon,
          lat: last.lat,
          pointCount: points.length,
          horizonSec,
          premise: data.premise || null
        }]
      } catch {
        return []
      }
    })
    .sort((left, right) => left.eventTs - right.eventTs)
}

/** 坐标展示：缺值时明确写「未记录」，不补 0,0。 */
export function formatCoordinate(point, digits = 5) {
  if (!Number.isFinite(point?.lon) || !Number.isFinite(point?.lat)) return '未记录'
  return `${point.lon.toFixed(digits)}°E，${point.lat.toFixed(digits)}°N`
}
