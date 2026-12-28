// Shared props and id wiring for UiInput, UiSelect and UiTextarea.
let fieldCount = 0

export const fieldMixin = {
  props: {
    label: { type: String, default: '' },
    hint: { type: String, default: '' },
    error: { type: String, default: '' },
    id: { type: String, default: '' }
  },
  data() {
    fieldCount += 1
    return { generatedId: `cf-field-${fieldCount}` }
  },
  computed: {
    controlId() {
      return this.id || this.generatedId
    },
    describedBy() {
      if (this.error) return `${this.controlId}-error`
      if (this.hint) return `${this.controlId}-hint`
      return undefined
    }
  }
}
