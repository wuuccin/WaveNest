<script setup>
import { ref, watch } from 'vue'
import { useSessionStore } from '../stores/session'

const emit = defineEmits(['logged-in'])
const session = useSessionStore()
const role = ref('dispatcher')
const account = ref('dispatcher')
const password = ref('wave2026')
const error = ref('')
const busy = ref(false)

const roles = [
  {
    key: 'dispatcher',
    title: '调度员',
    desc: '订单队列、地图态势、任务详情、人工干预与运行概览',
    account: 'dispatcher'
  },
  {
    key: 'crew',
    title: '船员',
    desc: '提交配送订单、跟踪无人机与船舶位置、确认收货',
    account: 'crew'
  }
]

watch(role, value => {
  account.value = value === 'crew' ? 'crew' : 'dispatcher'
  error.value = ''
})

function submit() {
  if (!account.value.trim()) { error.value = '请输入账号'; return }
  if (!password.value) { error.value = '请输入密码'; return }
  busy.value = true
  session.login({
    role: role.value,
    account: account.value.trim(),
    name: role.value === 'crew' ? '船员' : '调度员'
  })
  busy.value = false
  emit('logged-in', role.value)
}
</script>

<template>
  <div class="wn-login">
    <section class="wn-login-hero">
      <header class="wn-login-brand">
        <span class="wn-brand-mark">W</span>
        <div><strong>WaveNest</strong><small>沿江智能配送调度平台</small></div>
      </header>
      <div class="wn-login-copy">
        <span class="wn-eyebrow">赣江南昌段 · 无人机配送</span>
        <h1>让每一次配送<br />都追得上、送得到、回得来</h1>
        <p>面向船员的物资配送入口与面向调度员的运行工作台。地图、订单、会面点、预测与干预记录都来自后端实时数据。</p>
      </div>
      <footer class="wn-login-foot">赣江南昌段服务航段 · 内部运行系统</footer>
    </section>

    <section class="wn-login-panel">
      <div class="wn-login-card">
        <span class="wn-eyebrow">WAVENEST / SIGN IN</span>
        <h2>登录工作台</h2>
        <p class="wn-login-sub">请选择工作身份并登录。</p>

        <div class="wn-role-grid" role="radiogroup" aria-label="身份选择">
          <button
            v-for="item in roles"
            :key="item.key"
            type="button"
            class="wn-role"
            :class="{ active: role === item.key }"
            role="radio"
            :aria-checked="role === item.key"
            @click="role = item.key"
          >
            <span class="wn-role-mark">{{ item.key === 'dispatcher' ? '调' : '船' }}</span>
            <strong>{{ item.title }}</strong>
            <small>{{ item.desc }}</small>
          </button>
        </div>

        <form class="wn-login-form" @submit.prevent="submit">
          <label class="wn-field">
            <span>账号</span>
            <input v-model="account" autocomplete="username" placeholder="输入账号" />
          </label>
          <label class="wn-field">
            <span>密码</span>
            <input v-model="password" type="password" autocomplete="current-password" placeholder="输入密码" />
          </label>
          <p v-if="error" class="wn-field-error" role="alert">{{ error }}</p>
          <button type="submit" class="wn-btn primary wide" :disabled="busy">
            {{ busy ? '正在进入…' : `进入${role === 'crew' ? '船员端' : '调度台'}` }}
          </button>
        </form>

        <p class="wn-login-note">当前页面只建立本机角色会话；服务器身份认证尚未接入。</p>
      </div>
      <p class="wn-login-copyright">WaveNest · 沿江智能配送监控平台</p>
    </section>
  </div>
</template>
