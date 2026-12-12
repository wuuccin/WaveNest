<script setup>
defineProps({
  code: { type: String, default: '404' },
  title: { type: String, default: '页面不存在' },
  description: { type: String, default: '你访问的地址不存在，或已经被移除。' }
})
const emit = defineEmits(['back', 'navigate'])
</script>

<template>
  <div class="wn-error-page">
    <section class="wn-card">
      <span class="wn-error-code">{{ code }}</span>
      <h1>{{ title }}</h1>
      <p>{{ description }}</p>
      <div class="wn-error-actions">
        <button type="button" class="wn-btn primary" @click="emit('back')">返回我的工作台</button>
        <button type="button" class="wn-btn ghost" @click="emit('navigate', '/login')">重新登录</button>
      </div>
    </section>
  </div>
</template>
