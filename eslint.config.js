// Code checks for the Vue app (src/) and the API (backend/). Run with `npm run lint`.
import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import globals from 'globals'

export default [
  { ignores: ['dist/**', 'node_modules/**', 'backend/node_modules/**', 'backend/uploads/**', 'pdf-samples/**', 'coverage/**', 'test-results/**', 'playwright-report/**'] },

  js.configs.recommended,
  ...vue.configs['flat/essential'],

  {
    files: ['src/**/*.{js,vue}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser }
    }
  },
  {
    files: ['backend/**/*.{js,mjs}', '*.config.js', 'scripts/**/*.{js,mjs}', 'e2e/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node }
    }
  },
  {
    files: ['src/**/__tests__/**/*.js'],
    languageOptions: { globals: { ...globals.node } }
  },

  {
    rules: {
      // Unused arguments are fine (Express handlers, callbacks); unused variables and imports are not
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      // Page names like Login.vue or Chat.vue are single words by design
      'vue/multi-word-component-names': 'off'
    }
  }
]
