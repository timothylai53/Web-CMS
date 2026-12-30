import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import fitTable from './directives/fitTable.js'
import reveal from './directives/reveal.js'
import './assets/main.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/portal.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.directive('fit-table', fitTable)
app.directive('reveal', reveal)
app.mount('#app')