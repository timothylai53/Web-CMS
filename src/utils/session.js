// A 401 on a request that carried a token means the session is no longer valid
// (expired, or the account was removed). The login call's own 401 is a wrong password.
export function isSessionExpired(error) {
  if (!error || !error.response || error.response.status !== 401) return false
  const config = error.config || {}
  const headers = config.headers || {}
  const hasToken = Boolean(headers.Authorization || headers.authorization)
  const isLogin = String(config.url || '').includes('/auth/login')
  return hasToken && !isLogin
}

export const SESSION_EXPIRED_EVENT = 'caterflow:session-expired'
