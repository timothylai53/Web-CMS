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
import ProviderLayout from '@/layouts/ProviderLayout.vue'
import LandingPage from '@/views/storefront/LandingPage.vue'
import CatererListPage from '@/views/storefront/CatererListPage.vue'
import CatererProfilePage from '@/views/storefront/CatererProfilePage.vue'
import PackagePage from '@/views/storefront/PackagePage.vue'
import Payment from '@/views/Payment.vue'
import PaymentSuccess from '@/views/PaymentSuccess.vue'
import Orders from '@/views/Orders.vue'
import Account from '@/views/Account.vue'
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
import AdminLayout from '@/layouts/AdminLayout.vue'
import AdminDashboard from '@/views/admin/AdminDashboard.vue'
import AdminApplications from '@/views/admin/AdminApplications.vue'
import AdminChangeRequests from '@/views/admin/AdminChangeRequests.vue'
import AdminActivity from '@/views/admin/AdminActivity.vue'
import AdminCaterers from '@/views/admin/AdminCaterers.vue'
import AdminUsers from '@/views/admin/AdminUsers.vue'
import AdminSettings from '@/views/admin/AdminSettings.vue'
import AdminSignIns from '@/views/admin/AdminSignIns.vue'

// Chat Views
import Chat from '@/views/Chat.vue'
import CateringProviderChat from '@/views/CateringProviderChat.vue'
import ProviderReviews from '@/views/provider/ProviderReviews.vue'


const customerOnly = { requiresAuth: true, role: 'customer' }
const adminOnly = { requiresAuth: true, role: 'superadmin' }
const providerOnly = { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }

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
      { path: 'packages/:id', name: 'PackagePage', component: PackagePage, meta: { requiresAuth: false } },
      { path: 'quotations', name: 'Quotations', component: Quotations, meta: customerOnly },
      { path: 'orders', name: 'Orders', component: Orders, meta: customerOnly },
      { path: 'payment', name: 'Payment', component: Payment, meta: customerOnly },
      { path: 'payment/success/:orderId', name: 'PaymentSuccess', component: PaymentSuccess, meta: customerOnly },
      { path: 'chat', name: 'Chat', component: Chat, meta: { ...customerOnly, hideFooter: true } },
      { path: 'account', name: 'Account', component: Account, meta: customerOnly }
    ]
  },

  // Old customer URLs
  { path: '/home', redirect: '/' },
  { path: '/profile', redirect: '/account' },
  {
    path: '/menu',
    redirect: to => ({ path: to.query.providerId ? `/caterers/${to.query.providerId}` : '/caterers', query: {} })
  },
  { path: '/cart', redirect: '/caterers' },
  { path: '/checkout', redirect: '/caterers' },

  // Catering provider portal: every page shares ProviderLayout (sidebar, toasts, confirm dialog)
  {
    path: '/provider',
    component: ProviderLayout,
    meta: providerOnly,
    children: [
      { path: '', redirect: '/provider/dashboard' },
      { path: 'dashboard', name: 'CateringProviderDashboard', component: CateringProviderDashboard, meta: providerOnly },
      { path: 'orders', name: 'CateringProviderOrders', component: CateringProviderOrders, meta: providerOnly },
      { path: 'quotations', name: 'CateringProviderQuotations', component: CateringProviderQuotations, meta: providerOnly },
      { path: 'menu', name: 'CateringProviderMenu', component: CateringProviderMenu, meta: providerOnly },
      { path: 'events', name: 'CateringProviderEvents', component: CateringProviderEvents, meta: providerOnly },
      { path: 'inventory', name: 'CateringProviderInventory', component: CateringProviderInventory, meta: providerOnly },
      { path: 'logistics', name: 'CateringProviderEquipmentLogistics', component: CateringProviderEquipmentLogistics, meta: providerOnly },
      { path: 'reports', name: 'CateringProviderReports', component: CateringProviderReports, meta: providerOnly },
      { path: 'profile', name: 'CateringProviderProfile', component: CateringProviderProfile, meta: providerOnly },
      { path: 'chat', name: 'CateringProviderChat', component: CateringProviderChat, meta: { ...providerOnly, fullBleed: true } },
      { path: 'reviews', name: 'ProviderReviews', component: ProviderReviews, meta: providerOnly }
    ]
  },

  // Legacy admin routes (redirect to provider routes for backward compatibility)
  { path: '/admin/dashboard', redirect: '/provider/dashboard' },
  { path: '/admin/orders', redirect: '/provider/orders' },
  { path: '/admin/menu', redirect: '/provider/menu' },
  { path: '/admin/events', redirect: '/provider/events' },
  { path: '/admin/reports', redirect: '/provider/reports' },
  { path: '/admin/quotations', redirect: '/provider/quotations' },

  // Super-admin back office: every page shares AdminLayout (sidebar, toasts, confirm dialog)
  {
    path: '/superadmin',
    component: AdminLayout,
    meta: adminOnly,
    children: [
      { path: '', redirect: '/superadmin/dashboard' },
      { path: 'dashboard', name: 'AdminDashboard', component: AdminDashboard, meta: adminOnly },
      { path: 'activity', name: 'AdminActivity', component: AdminActivity, meta: adminOnly },
      { path: 'applications', name: 'AdminApplications', component: AdminApplications, meta: adminOnly },
      { path: 'change-requests', name: 'AdminChangeRequests', component: AdminChangeRequests, meta: adminOnly },
      { path: 'caterers', name: 'AdminCaterers', component: AdminCaterers, meta: adminOnly },
      { path: 'users', name: 'AdminUsers', component: AdminUsers, meta: adminOnly },
      { path: 'settings', name: 'AdminSettings', component: AdminSettings, meta: adminOnly },
      { path: 'sign-ins', name: 'AdminSignIns', component: AdminSignIns, meta: adminOnly },
      // Old admin URLs
      { path: 'provider-approval', redirect: '/superadmin/applications' },
      { path: 'user-management', redirect: '/superadmin/users' }
    ]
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
