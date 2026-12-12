import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backend = env.WAVENEST_BACKEND_URL || 'http://127.0.0.1:8080'
  return {
    plugins: [vue()],
    // 受限环境下允许把依赖预构建缓存放到可写目录，默认仍使用项目内的 node_modules/.vite。
    cacheDir: env.VITE_CACHE_DIR || 'node_modules/.vite',
    server: { host: '0.0.0.0', proxy: { '/api': backend, '/sim': backend, '/ws': { target: backend, ws: true } } }
  }
})
