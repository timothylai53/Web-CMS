import axios from 'axios'
import { resolveAssetUrl } from '@/utils/assets.js'
import { isSessionExpired, SESSION_EXPIRED_EVENT } from '@/utils/session.js'

const resolveApiUrl = () => {
  const envApiUrl = String(import.meta.env.VITE_API_URL || '').trim()
  if (envApiUrl) {
    return envApiUrl
  }

  if (typeof window !== 'undefined') {
    const host = String(window.location.hostname || '').toLowerCase()
    const isLocalHost = host === 'localhost' || host === '127.0.0.1'
    if (!isLocalHost) {
      return `${window.location.origin}/api`
    }
  }

  return 'http://localhost:5000/api'
}

const API_URL = resolveApiUrl()

// Image paths saved by the backend → loadable URLs
export const assetUrl = (path) => resolveAssetUrl(path, API_URL)

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json'
  }
})

// Add token to requests
api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('token') || localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// A rejected token ends the session once; App.vue signs the user out
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (isSessionExpired(error) && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT))
    }
    return Promise.reject(error)
  }
)

// Auth API
export const authAPI = {
  register: (userData) => api.post('/auth/register', userData),
  login: (credentials) => api.post('/auth/login', credentials),
  verify: () => api.get('/auth/verify'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, password) => api.post('/auth/reset-password', { token, password })
}

// Public storefront API (no sign-in needed)
export const catererAPI = {
  list: (params = {}) => api.get('/caterers', { params }),
  stats: () => api.get('/caterers/stats'),
  get: (id) => api.get(`/caterers/${id}`),
  reviews: (id, page = 1) => api.get(`/caterers/${id}/reviews`, { params: { page } })
}

// Reviews API
export const reviewAPI = {
  create: (data) => api.post('/reviews', data),
  mine: () => api.get('/reviews/mine')
}

// Menu API
export const menuAPI = {
  getPackages: (providerId = null) => {
    const params = providerId ? { providerId } : {};
    return api.get('/menu/packages', { params });
  },
  getPackageById: (id) => api.get(`/menu/packages/${id}`),
  uploadPackageImage: (formData) => api.post('/menu/packages/upload-image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  createPackage: (data) => api.post('/menu/packages', data),
  updatePackage: (id, data) => api.put(`/menu/packages/${id}`, data),
  deletePackage: (id) => api.delete(`/menu/packages/${id}`),
  
  getFoods: (providerId = null) => {
    const params = providerId ? { providerId } : {};
    return api.get('/menu/foods', { params });
  },
  getAvailableFoods: (providerId = null) => {
    const params = providerId ? { providerId } : {};
    return api.get('/menu/foods/available', { params });
  },
  uploadFoodImage: (formData) => api.post('/menu/foods/upload-image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  createFood: (data) => api.post('/menu/foods', data),
  updateFood: (id, data) => api.put(`/menu/foods/${id}`, data),
  deleteFood: (id) => api.delete(`/menu/foods/${id}`)
}

// Order API
export const orderAPI = {
  createOrder: (orderData) => api.post('/orders', orderData),
  getMyOrders: () => api.get('/orders/my-orders'),
  getAllOrders: () => api.get('/orders'),
  getOrderById: (id) => api.get(`/orders/${id}`),
  verifyPayment: (id) => api.post(`/orders/${id}/verify-payment`),
  uploadTransferSlip: (id, file) => {
    const form = new FormData()
    form.append('slip', file)
    return api.post(`/orders/${id}/transfer-slip`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  cancelOrder: (id, reason) => api.put(`/orders/${id}/cancel`, { reason }),
  requestCancellation: (id, reason) => api.put(`/orders/${id}/cancel-request`, { reason }),
  declineCancellation: (id, message) => api.put(`/orders/${id}/cancel-request/decline`, { message }),
  refundOrder: (id) => api.put(`/orders/${id}/refund`),
  updateOrderStatus: (id, status, extra = {}) => api.put(`/orders/${id}/status`, { status, ...extra }),
  updatePaymentStatus: (id, paymentStatus) => api.put(`/orders/${id}/payment`, { paymentStatus }),
  updateDeliveryStatus: (id, deliveryStatus) => api.put(`/orders/${id}/delivery`, { deliveryStatus }),
  deleteOrder: (id) => api.delete(`/orders/${id}`)
}

// Payment API
export const paymentAPI = {
  createPaymentIntent: (quotationId, paymentMethod) =>
    api.post('/payment/create-payment-intent', { quotationId, paymentMethod })
}

// Quotation API
export const quotationAPI = {
  createQuotation: (data) => api.post('/quotations', data),
  getMyQuotations: () => api.get('/quotations/my-quotations'),
  getAllQuotations: () => api.get('/quotations'),
  getQuotationById: (id) => api.get(`/quotations/${id}`),
  uploadQuotationPdf: (formData) => api.post('/quotations/upload-pdf', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  updateQuotation: (id, data) => api.put(`/quotations/${id}`, data),
  acceptQuotation: (id) => api.put(`/quotations/${id}/accept`),
  rejectQuotation: (id) => api.put(`/quotations/${id}/reject`),
  deleteQuotation: (id) => api.delete(`/quotations/${id}`)
}

// User API
export const userAPI = {
  getProfile: () => api.get('/users/profile'),
  updateProfile: (data) => api.put('/users/profile', data),
  getAllUsers: () => api.get('/users')
}

// Chat API
export const chatAPI = {
  getConversations: () => api.get('/chat/conversations'),
  getMessages: (userId) => api.get(`/chat/messages/${userId}`),
  sendMessage: (receiverId, message) => api.post('/chat/send', { receiverId, message }),
  sendFile: (formData) => api.post('/chat/send-file', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  markAsRead: (userId) => api.put(`/chat/read/${userId}`),
  getUnreadCount: () => api.get('/chat/unread-count')
}

// Notification bell
export const notificationAPI = {
  list: () => api.get('/notifications'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all')
}

// Caterer's blocked days and daily limit; customers read the public calendar
export const availabilityAPI = {
  mine: () => api.get('/provider/availability'),
  save: (data) => api.put('/provider/availability', data),
  forCaterer: (id) => api.get(`/caterers/${id}/availability`)
}

export default api
