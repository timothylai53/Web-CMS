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

// Public Views
import Login from '../views/Login.vue'
import Register from '../views/Register.vue'
import ForgotPassword from '../views/ForgotPassword.vue'
import ResetPassword from '../views/ResetPassword.vue'

// Customer Views
import CustomerLayout from '@/layouts/CustomerLayout.vue'
import PlaceholderPage from '@/views/storefront/PlaceholderPage.vue'
import LandingPage from '@/views/storefront/LandingPage.vue'
import CatererListPage from '@/views/storefront/CatererListPage.vue'
import CatererProfilePage from '@/views/storefront/CatererProfilePage.vue'
import Payment from '@/views/Payment.vue'
import PaymentSuccess from '@/views/PaymentSuccess.vue'
import Orders from '@/views/Orders.vue'
import Quotations from '@/views/Quotations.vue'

// Catering Provider Views (renamed from Admin)
import CateringProviderDashboard from '@/views/CateringProviderDashboard.vue'
import CateringProviderOrders from '@/views/CateringProviderOrders.vue'
import CateringProviderMenu from '@/views/CateringProviderMenu.vue'
import CateringProviderEvents from '@/views/CateringProviderEvents.vue'
import CateringProviderReports from '@/views/CateringProviderReports.vue'
import CateringProviderQuotations from '@/views/CateringProviderQuotations.vue'
import CateringProviderProfile from '@/views/CateringProviderProfile.vue'
import CateringProviderInventory from '@/views/CateringProviderInventory.vue'
import CateringProviderEquipmentLogistics from '@/views/CateringProviderEquipmentLogistics.vue'

// Super Admin Views
import SuperAdminDashboard from '@/views/SuperAdminDashboard.vue'
import SuperAdminProviderApproval from '@/views/SuperAdminProviderApproval.vue'
import SuperAdminUserManagement from '@/views/SuperAdminUserManagement.vue'
import SuperAdminSettings from '@/views/SuperAdminSettings.vue'

// Chat Views
import Chat from '@/views/Chat.vue'
import CateringProviderChat from '@/views/CateringProviderChat.vue'


const customerOnly = { requiresAuth: true, role: 'customer' }

const routes = [
  // Auth pages (no layout)
  {
    path: '/login',
    name: 'Login',
    component: Login,
    meta: { requiresAuth: false }
  },
  { 
    path: '/register', 
    name: 'Register', 
    component: Register,
    meta: { requiresAuth: false }
  },
  {
    path: '/forgot-password',
    name: 'ForgotPassword',
    component: ForgotPassword,
    meta: { requiresAuth: false }
  },
  {
    path: '/reset-password',
    name: 'ResetPassword',
    component: ResetPassword,
    meta: { requiresAuth: false }
  },

  // Storefront and customer pages share the customer layout
  {
    path: '/',
    component: CustomerLayout,
    children: [
      { path: '', name: 'Landing', component: LandingPage, meta: { requiresAuth: false } },
      { path: 'caterers', name: 'CatererList', component: CatererListPage, meta: { requiresAuth: false } },
      { path: 'caterers/:id', name: 'CatererProfile', component: CatererProfilePage, meta: { requiresAuth: false } },
      { path: 'packages/:id', name: 'PackagePage', component: PlaceholderPage, meta: { requiresAuth: false } },
      { path: 'quotations', name: 'Quotations', component: Quotations, meta: customerOnly },
      { path: 'orders', name: 'Orders', component: Orders, meta: customerOnly },
      { path: 'payment', name: 'Payment', component: Payment, meta: customerOnly },
      { path: 'payment/success/:orderId', name: 'PaymentSuccess', component: PaymentSuccess, meta: customerOnly },
      { path: 'chat', name: 'Chat', component: Chat, meta: { ...customerOnly, hideFooter: true } }
    ]
  },

  // Old customer URLs
  { path: '/home', redirect: '/' },
  {
    path: '/menu',
    redirect: to => ({ path: to.query.providerId ? `/caterers/${to.query.providerId}` : '/caterers', query: {} })
  },
  { path: '/cart', redirect: '/caterers' },
  { path: '/checkout', redirect: '/caterers' },

  // Catering Provider Routes (renamed from /admin to /provider)
  { 
    path: '/provider/dashboard', 
    name: 'CateringProviderDashboard', 
    component: CateringProviderDashboard,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },
  { 
    path: '/provider/orders', 
    name: 'CateringProviderOrders', 
    component: CateringProviderOrders,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },
  { 
    path: '/provider/menu', 
    name: 'CateringProviderMenu', 
    component: CateringProviderMenu,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },
  { 
    path: '/provider/events', 
    name: 'CateringProviderEvents', 
    component: CateringProviderEvents,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },
  { 
    path: '/provider/reports', 
    name: 'CateringProviderReports', 
    component: CateringProviderReports,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },
  { 
    path: '/provider/profile', 
    name: 'CateringProviderProfile', 
    component: CateringProviderProfile,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },
  { 
    path: '/provider/quotations', 
    name: 'CateringProviderQuotations', 
    component: CateringProviderQuotations,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },
  { 
    path: '/provider/inventory', 
    name: 'CateringProviderInventory', 
    component: CateringProviderInventory,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },
  { 
    path: '/provider/logistics', 
    name: 'CateringProviderEquipmentLogistics', 
    component: CateringProviderEquipmentLogistics,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },
  { 
    path: '/provider/chat', 
    name: 'CateringProviderChat', 
    component: CateringProviderChat,
    meta: { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }
  },

  // Legacy admin routes (redirect to provider routes for backward compatibility)
  { path: '/admin/dashboard', redirect: '/provider/dashboard' },
  { path: '/admin/orders', redirect: '/provider/orders' },
  { path: '/admin/menu', redirect: '/provider/menu' },
  { path: '/admin/events', redirect: '/provider/events' },
  { path: '/admin/reports', redirect: '/provider/reports' },
  { path: '/admin/quotations', redirect: '/provider/quotations' },

  // Super Admin Routes
  { 
    path: '/superadmin/dashboard', 
    name: 'SuperAdminDashboard', 
    component: SuperAdminDashboard,
    meta: { requiresAuth: true, role: 'superadmin' }
  },
  { 
    path: '/superadmin/provider-approval', 
    name: 'SuperAdminProviderApproval', 
    component: SuperAdminProviderApproval,
    meta: { requiresAuth: true, role: 'superadmin' }
  },
  { 
    path: '/superadmin/user-management', 
    name: 'SuperAdminUserManagement', 
    component: SuperAdminUserManagement,
    meta: { requiresAuth: true, role: 'superadmin' }
  },
  { 
    path: '/superadmin/settings', 
    name: 'SuperAdminSettings', 
    component: SuperAdminSettings,
    meta: { requiresAuth: true, role: 'superadmin' }
  },
  // Unknown URLs go back to the landing page
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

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

export default router
