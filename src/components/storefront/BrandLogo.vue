<template>
  <span :class="['brand', { 'brand--light': light }]">
    <span class="brand__mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4 17h16" />
        <path d="M5 17a7 7 0 0 1 14 0" />
        <path d="M12 7V5" />
        <path d="M3 20h18" />
      </svg>
    </span>
    <span class="brand__name">Cater<span class="brand__accent">Flow</span></span>
  </span>
</template>

<script>
export default {
  name: 'BrandLogo',
  props: {
    light: { type: Boolean, default: false }
  }
}
</script>

<style scoped>
.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--cf-ink);
  font-family: var(--cf-font);
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.brand__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--cf-green-600);
  color: var(--cf-white);
}

.brand__accent {
  color: var(--cf-green-600);
}

.brand--light {
  color: var(--cf-white);
}

.brand--light .brand__accent {
  color: #86efac;
}
</style>
