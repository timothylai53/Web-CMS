<template>
  <p v-if="!groups.length" class="req__empty">No special requirements in this request.</p>
  <div v-else class="req">
    <div v-for="(group, index) in groups" :key="index" class="req__group">
      <p class="req__title">{{ group.name }}</p>
      <p v-if="group.mode === 'line'" class="req__line">{{ group.text }}</p>
      <ol v-else-if="group.mode === 'numbered'" class="req__list req__list--numbered">
        <li v-for="(item, itemIndex) in group.items" :key="itemIndex">{{ item }}</li>
      </ol>
      <ul v-else class="req__list">
        <li v-for="(item, itemIndex) in group.items" :key="itemIndex">{{ item }}</li>
      </ul>
    </div>
  </div>
</template>

<script>
// Shows a quote request's requirements, already grouped by the page: [{ name, mode, text, items }].
export default {
  name: 'RequirementGroups',
  props: {
    groups: { type: Array, default: () => [] }
  }
}
</script>

<style scoped>
.req {
  display: grid;
  gap: 12px;
}

.req__empty {
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
}

.req__group {
  padding: 12px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
}

.req__title {
  margin-bottom: 6px;
  color: var(--cf-ink);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.req__line,
.req__list {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.req__list {
  display: grid;
  gap: 2px;
  padding-left: 18px;
}
</style>
