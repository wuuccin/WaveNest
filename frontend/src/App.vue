<script setup>
import { computed, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import LoginView from './views/LoginView.vue'
import ConsoleView from './views/ConsoleView.vue'
import CrewView from './views/CrewView.vue'
import ReplayView from './views/ReplayView.vue'
import ErrorView from './views/ErrorView.vue'
import { createRealtime } from './realtime'
import { api } from './api/client'
import { useAirspaceStore, useFleetStore, useNestStore } from './stores'
import { useSessionStore } from './stores/session'

const session = useSessionStore()
const nests = useNestStore()
const fleet = useFleetStore()
const airspace = useAirspaceStore()
const realtime = createRealtime()
provide('realtime', realtime)

function parseHash() {
  const raw = location.hash.replace(/^#/, '')
  const [pathPart, queryPart] = raw.split('?')
  const path = !pathPart || pathPart === '/'
    ? '/'
    : (pathPart.startsWith('/') ? pathPart : `/${pathPart}`)
  return { path, query: Object.fromEntries(new URLSearchParams(queryPart || '')) }
}
const route = ref(parseHash())
const sidebarOpen = ref(false)
const clock = ref(new Date().toLocaleTimeString('zh-CN', { hour12: false }))
let clockTimer
let staticTimer

const viewName = computed(() => {
  if (!session.loggedIn) return 'login'
  const path = route.value.path
  if (path === '/' || path === '/login') return session.isDispatcher ? 'console' : 'crew'
  if (path === '/console') return session.isDispatcher ? 'console' : '403'
  if (path === '/crew') return 'crew'
  if (path === '/replay') return 'replay'
  if (path === '/403') return '403'
  return '404'
})
const pageTitle = computed(() => ({
  login: '登录',
  console: '调度工作台',
  crew: '我的配送',
  replay: '任务回放',
  403: '无权访问',
  404: '页面不存在'
})[viewName.value])
const connectionLabel = computed(() => realtime.status.connection)
const connectionWarn = computed(() => Boolean(realtime.status.error) || realtime.status.connection !== 'WebSocket 已连接')
const navItems = computed(() => session.isDispatcher
  ? [
      { path: '/console?tab=orders', label: '订单队列', hint: '查看与筛选订单', tab: 'orders', mark: '单' },
      { path: '/console?tab=detail', label: '任务详情', hint: '进度与候选方案', tab: 'detail', mark: '详' },
      { path: '/console?tab=intervene', label: '人工干预', hint: '处理异常任务', tab: 'intervene', mark: '处' },
      { path: '/console?tab=events', label: '事件记录', hint: '实时告警与动态', tab: 'events', mark: '事' },
      { path: '/console?tab=overview', label: '运行统计', hint: '任务与飞行指标', tab: 'overview', mark: '统' },
      { path: '/replay', label: '任务回放', hint: '查看历史航迹', mark: '溯' }
    ]
  : [{ path: '/crew', label: '我的配送', hint: '下单、位置与收货' }, { path: '/replay', label: '任务回放', hint: '只读历史复盘' }])

function navigate(path) {
  if (!path) return
  let target = path
  if (target.startsWith('/console') && !session.isDispatcher) target = '/crew'
  if (!target.startsWith('/')) target = `/${target}`
  if (location.hash === `#${target}`) {
    route.value = parseHash()
    return
  }
  location.hash = `#${target}`
}

function onHash() {
  route.value = parseHash()
  sidebarOpen.value = false
}

function onLoggedIn() {
  navigate(session.homePath)
}

function logout() {
  session.logout()
  realtime.close()
  clearInterval(staticTimer)
  navigate('/login')
}

async function refreshStatic() {
  try {
    const [nestRows, droneRows, airspaceRows] = await Promise.all([api.nests(), api.drones(), api.airspace()])
    nests.apply(nestRows)
    fleet.apply(droneRows)
    airspace.apply(airspaceRows)
  } catch {
    // 静态台账读取失败不阻塞主流程，地图会按空集合显示并保留已加载数据。
  }
}

watch(() => session.loggedIn, loggedIn => {
  clearInterval(staticTimer)
  if (!loggedIn) { realtime.close(); return }
  realtime.connect()
  void refreshStatic()
  staticTimer = setInterval(() => { void refreshStatic() }, 30000)
}, { immediate: true })

watch(() => session.isDispatcher, () => {
  if (!session.loggedIn) return
  const path = route.value.path
  if (path === '/login' || path === '/') navigate(session.homePath)
})

onMounted(() => {
  window.addEventListener('hashchange', onHash)
  clockTimer = setInterval(() => { clock.value = new Date().toLocaleTimeString('zh-CN', { hour12: false }) }, 1000)
  if (session.loggedIn && (route.value.path === '/login' || route.value.path === '/')) navigate(session.homePath)
})
onUnmounted(() => {
  window.removeEventListener('hashchange', onHash)
  clearInterval(clockTimer)
  clearInterval(staticTimer)
  realtime.close()
})
</script>

<template>
  <LoginView v-if="viewName === 'login'" @logged-in="onLoggedIn" />

  <div v-else class="wn-shell">
    <aside class="wn-sidebar" :class="{ open: sidebarOpen }">
      <a class="wn-brand" href="#/console" @click.prevent="navigate(session.homePath)">
        <span class="wn-brand-mark">W</span>
        <span><strong>WaveNest</strong><small>沿江智能配送调度</small></span>
      </a>

      <nav class="wn-nav" aria-label="主导航">
        <span class="wn-nav-group">业务导航</span>
        <a
          v-for="item in navItems"
          :key="item.path"
          :href="`#${item.path}`"
          :class="{ active: item.tab ? route.path === '/console' && (route.query.tab || 'orders') === item.tab : route.path === item.path }"
          @click.prevent="navigate(item.path)"
        >
          <span class="wn-nav-mark" aria-hidden="true">{{ item.mark }}</span>
          <span class="wn-nav-copy"><span>{{ item.label }}</span><small>{{ item.hint }}</small></span>
        </a>
      </nav>

      <footer class="wn-sidebar-user">
        <span class="wn-avatar">{{ session.displayName.slice(0, 1) }}</span>
        <div>
          <strong>{{ session.displayName }}</strong>
          <small>{{ session.user?.account }} · {{ session.roleLabel }}</small>
        </div>
        <button type="button" class="wn-logout" @click="logout">退出</button>
      </footer>
    </aside>

    <div class="wn-main">
      <header class="wn-topbar">
        <button type="button" class="wn-menu" aria-label="打开导航" @click="sidebarOpen = !sidebarOpen">☰</button>
        <div class="wn-topbar-title">
          <strong>{{ pageTitle }}</strong>
          <span>{{ session.roleLabel }}工作台</span>
        </div>
        <div class="wn-topbar-status">
          <span class="wn-conn" :class="{ warn: connectionWarn }">{{ connectionLabel }}</span>
          <time>{{ clock }}</time>
        </div>
      </header>

      <main class="wn-content">
        <ConsoleView v-if="viewName === 'console'" :initial-tab="route.query.tab || 'orders'" @navigate="navigate" />
        <CrewView
          v-else-if="viewName === 'crew'"
          :initial-tab="route.query.tab || 'current'"
          :initial-order="route.query.order || ''"
          @navigate="navigate"
        />
        <ReplayView
          v-else-if="viewName === 'replay'"
          :initial-order="route.query.order || ''"
          @navigate="navigate"
        />
        <ErrorView
          v-else-if="viewName === '403'"
          code="403"
          title="当前身份无权访问"
          description="调度工作台只对调度员开放。请切换账号，或回到船员端继续操作。"
          @back="navigate(session.homePath)"
          @navigate="navigate"
        />
        <ErrorView
          v-else
          code="404"
          title="页面不存在"
          description="你访问的地址不存在，或已经被移除。可以返回工作台继续操作。"
          @back="navigate(session.homePath)"
          @navigate="navigate"
        />
      </main>
    </div>

    <div v-if="sidebarOpen" class="wn-sidebar-mask" @click="sidebarOpen = false"></div>
  </div>
</template>
