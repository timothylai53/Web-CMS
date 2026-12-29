/**
 * Router Configuration
 * Role: All Users
 * Function: Defines application routes and navigation guards
 * Features:
 *   - Public storefront (landing, caterers, packages) inside CustomerLayout
 *   - Auth pages (login, register, password reset)
 *   - Customer routes (quotations, orders, payment, chat) inside CustomerLayout
 *   - Catering Provider routes (manage menu, orders, events)
 *   - Super Admin routes (user management, provider approval, settings)
 *   - Role-based access control
 *   - Approval status checking for providers
 */
import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

import { routes } from './routes.js'
import { isStaleChunkError } from '@/utils/staleChunk.js'

const router = createRouter({
  history: createWebHistory(),
  routes,
  // New pages start at the top; #anchors scroll below the sticky top bar.
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 80, behavior: 'smooth' }
    if (to.path === from.path) return false
    return { top: 0 }
  }
})

const dashboardFor = role => {
  if (role === 'superadmin') return '/superadmin/dashboard'
  if (role === 'cateringProvider') return '/provider/dashboard'
  return '/'
}

// Navigation Guard
router.beforeEach((to) => {
  const authStore = useAuthStore()

  // Load auth from storage if not loaded
  if (!authStore.isAuthenticated && (sessionStorage.getItem('token') || localStorage.getItem('token'))) {
    authStore.loadFromStorage()
  }

  const isAuthenticated = authStore.isAuthenticated
  const user = authStore.user

  // A deactivated account or an unapproved provider is signed out
  if (isAuthenticated) {
    const blocked = user?.isActive === false
      || (user?.role === 'cateringProvider' && user?.approvalStatus !== 'approved')
    if (blocked) {
      authStore.logout()
      return to.meta.requiresAuth ? { path: '/login' } : true
    }
  }

  // Public routes - allow access
  if (!to.meta.requiresAuth) return true

  // Protected routes - sign in first, then come back here
  if (!isAuthenticated) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  // Role-based access: send people to their own home
  const requiredRole = to.meta.role
  if (requiredRole && user?.role !== requiredRole) {
    return dashboardFor(user?.role)
  }

  return true
})

// A page file from an older release is gone: load the new release once by reloading at that page.
// Remembered per page, so a server that is really down shows the error instead of reloading forever.
router.onError((error, to) => {
  if (!isStaleChunkError(error)) return
  const key = `reloaded-for:${to.fullPath}`
  try {
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
  } catch {
    return
  }
  window.location.assign(to.fullPath)
})

export default router
