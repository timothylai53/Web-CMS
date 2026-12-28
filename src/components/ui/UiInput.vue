<template>
  <div :class="['cf-field', { 'cf-field--error': error }]">
    <label v-if="label" class="cf-field__label" :for="controlId">{{ label }}</label>
    <input
      v-bind="$attrs"
      :id="controlId"
      class="cf-field__control"
      :value="modelValue"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      @input="$emit('update:modelValue', $event.target.value)"
    />
    <p v-if="hint && !error" :id="`${controlId}-hint`" class="cf-field__hint">{{ hint }}</p>
    <p v-if="error" :id="`${controlId}-error`" class="cf-field__error" role="alert">{{ error }}</p>
  </div>
</template>

<script>
import { fieldMixin } from './field.js'

export default {
  name: 'UiInput',
  mixins: [fieldMixin],
  inheritAttrs: false,
  props: {
    modelValue: { type: [String, Number], default: '' }
  },
  emits: ['update:modelValue']
}
</script>
