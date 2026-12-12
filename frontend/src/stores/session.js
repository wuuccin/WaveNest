import { defineStore } from 'pinia'

const STORAGE_KEY = 'wavenest.session'

/** 读取上次登录的会话；解析失败时按未登录处理，避免坏数据卡住入口。 */
function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || (parsed.role !== 'dispatcher' && parsed.role !== 'crew')) return null
    return parsed
  } catch {
    return null
  }
}

/**
 * 登录会话。
 *
 * <p>后端当前没有鉴权端点，登录只在前端建立角色会话，用于按角色进入调度台或船员端。
 * 账号与角色会写入 localStorage，刷新页面后保持；退出登录即清除。
 */
export const useSessionStore = defineStore('session', {
  state: () => ({ user: loadSession() }),
  getters: {
    loggedIn: state => Boolean(state.user),
    role: state => state.user?.role || '',
    isDispatcher: state => state.user?.role === 'dispatcher',
    displayName: state => state.user?.name || '',
    homePath: state => (state.user?.role === 'crew' ? '/crew' : '/console'),
    roleLabel: state => (state.user?.role === 'crew' ? '船员' : '调度员')
  },
  actions: {
    login({ role, account, name }) {
      this.user = {
        role,
        account: String(account || ''),
        name: name || (role === 'crew' ? '船员' : '调度员'),
        loggedAt: Date.now()
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.user))
      return this.user
    },
    logout() {
      this.user = null
      localStorage.removeItem(STORAGE_KEY)
    }
  }
})
