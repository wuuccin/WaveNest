<script setup>
defineProps({
  cards: { type: Array, default: () => [] }
})
</script>

<template>
  <section class="wn-verify" aria-label="调度三问校验">
    <article v-for="card in cards" :key="card.key" class="wn-verify-card" :class="card.state">
      <div class="wn-verify-icon" aria-hidden="true">{{ card.icon }}</div>
      <div class="wn-verify-copy">
        <header>
          <strong>{{ card.label }}</strong>
          <span class="wn-verify-state">{{ card.conclusion }}</span>
        </header>
        <ul>
          <li v-for="line in card.evidence" :key="line">{{ line }}</li>
        </ul>
      </div>
    </article>
  </section>
</template>
