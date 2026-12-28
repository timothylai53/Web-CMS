<template>
  <span :class="['ui-badge', `ui-badge--${tone}`]"><slot /></span>
</template>

<script>
export default {
  name: 'UiBadge',
  props: {
    tone: { type: String, default: 'gray' }
  }
}
</script>

<style scoped>
.ui-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: var(--cf-radius-pill);
  font-size: var(--cf-text-xs);
  font-weight: 700;
  line-height: 1.5;
  white-space: nowrap;
}

.ui-badge--green { background: var(--cf-green-100); color: var(--cf-green-700); }
.ui-badge--amber { background: #fef3c7; color: #92400e; }
.ui-badge--red { background: #fee2e2; color: #991b1b; }
.ui-badge--blue { background: #dbeafe; color: #1e40af; }
.ui-badge--gray { background: #f1f5f9; color: var(--cf-text); }
</style>
