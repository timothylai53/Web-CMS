// Every page of the app. The router itself (guards, scrolling) is in ./index.js.
// Pages load when first opened, so the first visit only downloads the home page;
// the storefront layout and home page stay in the main bundle.
// Public Views
const Login = () => import('../views/Login.vue')
const Register = () => import('../views/Register.vue')
const ForgotPassword = () => import('../views/ForgotPassword.vue')
const ResetPassword = () => import('../views/ResetPassword.vue')

// Customer Views
import CustomerLayout from '@/layouts/CustomerLayout.vue'
const ProviderLayout = () => import('@/layouts/ProviderLayout.vue')
import LandingPage from '@/views/storefront/LandingPage.vue'
const CatererListPage = () => import('@/views/storefront/CatererListPage.vue')
const CatererProfilePage = () => import('@/views/storefront/CatererProfilePage.vue')
const PackagePage = () => import('@/views/storefront/PackagePage.vue')
const Payment = () => import('@/views/Payment.vue')
const PaymentSuccess = () => import('@/views/PaymentSuccess.vue')
const Orders = () => import('@/views/Orders.vue')
const Account = () => import('@/views/Account.vue')
const Quotations = () => import('@/views/Quotations.vue')

// Catering Provider Views (renamed from Admin)
const CateringProviderDashboard = () => import('@/views/CateringProviderDashboard.vue')
const CateringProviderOrders = () => import('@/views/CateringProviderOrders.vue')
const CateringProviderMenu = () => import('@/views/CateringProviderMenu.vue')
const CateringProviderEvents = () => import('@/views/CateringProviderEvents.vue')
const CateringProviderReports = () => import('@/views/CateringProviderReports.vue')
const CateringProviderQuotations = () => import('@/views/CateringProviderQuotations.vue')
const CateringProviderProfile = () => import('@/views/CateringProviderProfile.vue')
const CateringProviderInventory = () => import('@/views/CateringProviderInventory.vue')
const CateringProviderEquipmentLogistics = () => import('@/views/CateringProviderEquipmentLogistics.vue')

// Super Admin Views
const AdminLayout = () => import('@/layouts/AdminLayout.vue')
const AdminDashboard = () => import('@/views/admin/AdminDashboard.vue')
const AdminApplications = () => import('@/views/admin/AdminApplications.vue')
const AdminChangeRequests = () => import('@/views/admin/AdminChangeRequests.vue')
const AdminActivity = () => import('@/views/admin/AdminActivity.vue')
const AdminCaterers = () => import('@/views/admin/AdminCaterers.vue')
const AdminUsers = () => import('@/views/admin/AdminUsers.vue')
const AdminSettings = () => import('@/views/admin/AdminSettings.vue')
const AdminSignIns = () => import('@/views/admin/AdminSignIns.vue')

// Chat Views
const Chat = () => import('@/views/Chat.vue')
const CateringProviderChat = () => import('@/views/CateringProviderChat.vue')
const ProviderReviews = () => import('@/views/provider/ProviderReviews.vue')
const ProviderNotifications = () => import('@/views/provider/ProviderNotifications.vue')


const customerOnly = { requiresAuth: true, role: 'customer' }
const adminOnly = { requiresAuth: true, role: 'superadmin' }
const providerOnly = { requiresAuth: true, role: 'cateringProvider', requiresApproval: true }

export const routes = [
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
      // Browsing is open; a caterer's own page and its packages need an account (sign in, then come back)
      { path: 'caterers/:id', name: 'CatererProfile', component: CatererProfilePage, meta: { requiresAuth: true } },
      { path: 'packages/:id', name: 'PackagePage', component: PackagePage, meta: { requiresAuth: true } },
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
      { path: 'reviews', name: 'ProviderReviews', component: ProviderReviews, meta: providerOnly },
      { path: 'notifications', name: 'ProviderNotifications', component: ProviderNotifications, meta: providerOnly }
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
