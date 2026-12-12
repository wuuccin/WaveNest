import { defineStore } from 'pinia'
import { api } from '../api/client'
import { normalizeReplayTasks } from '../replay/model'

/**
 * 调度结果的任务镜像与运行统计。
 *
 * <p>数据只来自后端只读端点 {@code /api/monitor/tasks} 与 {@code /api/monitor/statistics}，
 * 本仓库不在这里补默认值、不自行推断订单状态。读取失败时保留上一次成功结果并暴露错误文案，
 * 让界面显示「数据可能过期」，而不是把空列表伪装成「没有任务」。
 */
export const useOpsStore = defineStore('ops', {
  state: () => ({
    tasks: [],
    tasksLoaded: false,
    tasksError: '',
    tasksUpdatedAt: 0,
    statistics: null,
    statisticsLoaded: false,
    statisticsError: '',
    statisticsUpdatedAt: 0,
    flightStatistics: null,
    flightStatisticsError: ''
  }),
  getters: {
    taskById: state => Object.fromEntries(state.tasks.map(task => [task.orderId, task])),
    inFlightTasks: state => state.tasks.filter(task => ['OUTBOUND', 'HANDOVER', 'RETURNING'].includes(task.statusCode))
  },
  actions: {
    async refreshTasks() {
      try {
        this.tasks = normalizeReplayTasks(await api.tasks())
        this.tasksLoaded = true
        this.tasksError = ''
        this.tasksUpdatedAt = Date.now()
      } catch (error) {
        this.tasksError = error?.message || String(error)
      }
      return this.tasks
    },
    async refreshStatistics() {
      try {
        this.statistics = await api.stats()
        this.statisticsLoaded = true
        this.statisticsError = ''
        this.statisticsUpdatedAt = Date.now()
      } catch (error) {
        this.statisticsError = error?.message || String(error)
      }
      return this.statistics
    },
    async refreshFlightStatistics() {
      try {
        this.flightStatistics = await api.replayStatistics()
        this.flightStatisticsError = ''
      } catch (error) {
        this.flightStatisticsError = error?.message || String(error)
      }
      return this.flightStatistics
    },
    async refreshAll() {
      await Promise.allSettled([
        this.refreshTasks(),
        this.refreshStatistics(),
        this.refreshFlightStatistics()
      ])
    }
  }
})
