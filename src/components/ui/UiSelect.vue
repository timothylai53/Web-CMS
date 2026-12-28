<template>
  <div :class="['cf-field', { 'cf-field--error': error }]">
    <label v-if="label" class="cf-field__label" :for="controlId">{{ label }}</label>
    <select
      v-bind="$attrs"
      :id="controlId"
      class="cf-field__control"
      :value="modelValue"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      @change="$emit('update:modelValue', $event.target.value)"
    >
      <option v-if="placeholder" value="">{{ placeholder }}</option>
      <option v-for="option in normalizedOptions" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
      <slot />
    </select>
    <p v-if="hint && !error" :id="`${controlId}-hint`" class="cf-field__hint">{{ hint }}</p>
    <p v-if="error" :id="`${controlId}-error`" class="cf-field__error" role="alert">{{ error }}</p>
  </div>
</template>

<script>
import { fieldMixin } from './field.js'

export default {
  name: 'UiSelect',
  mixins: [fieldMixin],
  inheritAttrs: false,
  props: {
    modelValue: { type: [String, Number], default: '' },
    options: { type: Array, default: () => [] },
    placeholder: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  computed: {
    // Accepts ['a', 'b'] or [{ value, label }].
    normalizedOptions() {
      return this.options.map(option =>
        typeof option === 'object' ? option : { value: option, label: String(option) })
    }
  }
}
</script>
