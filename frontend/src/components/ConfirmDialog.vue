<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '二次确认' },
  action: { type: String, default: '' },
  orderId: { type: String, default: '' },
  operator: { type: String, default: '' },
  impact: { type: String, default: '' },
  busy: { type: Boolean, default: false },
  danger: { type: Boolean, default: false },
  confirmText: { type: String, default: '确认提交' }
})
const emit = defineEmits(['confirm', 'cancel'])
const reason = ref('')
watch(() => props.open, value => { if (value) reason.value = '' })
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="wn-modal-mask" @click.self="emit('cancel')">
      <section class="wn-modal" role="dialog" aria-modal="true" :aria-label="title">
        <header class="wn-modal-head">
          <div>
            <span class="wn-modal-kicker">提交前核对</span>
            <h3>{{ title }}</h3>
            <p>界面只提交请求，最终结果以服务端返回的确认信息为准。</p>
          </div>
          <button type="button" class="wn-modal-close" aria-label="关闭" @click="emit('cancel')">×</button>
        </header>
        <dl class="wn-modal-facts">
          <div><dt>动作名称</dt><dd>{{ action || '—' }}</dd></div>
          <div><dt>目标订单</dt><dd>{{ orderId || '不绑定订单' }}</dd></div>
          <div><dt>触发人</dt><dd>{{ operator || '未记录' }}</dd></div>
          <div><dt>影响</dt><dd>{{ impact || '—' }}</dd></div>
        </dl>
        <label class="wn-field">
          <span>原因备注</span>
          <textarea v-model="reason" rows="3" placeholder="填写本次操作原因，便于复盘。可留空。"></textarea>
        </label>
        <footer class="wn-modal-foot">
          <button type="button" class="wn-btn ghost" @click="emit('cancel')">取消</button>
          <button
            type="button"
            class="wn-btn"
            :class="danger ? 'danger' : 'primary'"
            :disabled="busy"
            @click="emit('confirm', reason.trim())"
          >{{ busy ? '提交中…' : confirmText }}</button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>
