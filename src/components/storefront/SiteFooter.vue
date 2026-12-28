<template>
  <footer class="footer">
    <div class="cf-container footer__inner">
      <div class="footer__brand">
        <BrandLogo light />
        <p>Compare trusted caterers, browse their packages and request a quote for your next wedding, office lunch or family celebration.</p>
      </div>
      <nav class="footer__col" aria-label="Explore">
        <h2 class="footer__heading">Explore</h2>
        <RouterLink to="/caterers">Browse caterers</RouterLink>
        <RouterLink :to="{ path: '/', hash: '#how-it-works' }">How it works</RouterLink>
      </nav>
      <nav class="footer__col" aria-label="Account">
        <h2 class="footer__heading">Account</h2>
        <template v-if="isCustomer">
          <RouterLink to="/quotations">My quotations</RouterLink>
          <RouterLink to="/orders">My orders</RouterLink>
          <RouterLink to="/chat">Messages</RouterLink>
          <RouterLink to="/account">My account</RouterLink>
        </template>
        <template v-else-if="!isSignedIn">
          <RouterLink to="/login">Sign in</RouterLink>
          <RouterLink to="/register">Create an account</RouterLink>
          <RouterLink to="/register?role=cateringProvider">Become a caterer</RouterLink>
        </template>
        <RouterLink v-else :to="dashboardPath">Dashboard</RouterLink>
      </nav>
    </div>
    <div class="cf-container footer__bottom">
      <span>© 2027 CaterFlow · Demo project</span>
      <span>Prices in Malaysian Ringgit (RM)</span>
    </div>
  </footer>
</template>

<script>
import { useAuthStore } from '@/stores/auth'
import BrandLogo from './BrandLogo.vue'

export default {
  name: 'SiteFooter',
  components: { BrandLogo },
  computed: {
    authStore() {
      return useAuthStore()
    },
    isSignedIn() {
      return this.authStore.isAuthenticated
    },
    isCustomer() {
      return this.isSignedIn && this.authStore.user?.role === 'customer'
    },
    dashboardPath() {
      return this.authStore.user?.role === 'superadmin' ? '/superadmin/dashboard' : '/provider/dashboard'
    }
  }
}
</script>

<style scoped>
.footer {
  margin-top: auto;
  background: var(--cf-ink);
  color: #cbd5e1;
  font-size: var(--cf-text-sm);
}

.footer__inner {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr;
  gap: 40px;
  padding-top: 48px;
  padding-bottom: 32px;
}

.footer__brand p {
  max-width: 380px;
  margin-top: 14px;
  color: #94a3b8;
  line-height: 1.7;
}

.footer__col {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.footer__heading {
  margin-bottom: 4px;
  color: var(--cf-white) !important;
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.footer__col a {
  color: #cbd5e1;
}

.footer__col a:hover {
  color: var(--cf-white);
}

.footer__bottom {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  padding-top: 20px;
  padding-bottom: 24px;
  border-top: 1px solid #1e293b;
  color: #94a3b8;
  font-size: var(--cf-text-xs);
}

@media (max-width: 768px) {
  .footer {
    padding-bottom: 64px;
  }

  .footer__inner {
    grid-template-columns: 1fr 1fr;
    gap: 28px;
  }

  .footer__brand {
    grid-column: 1 / -1;
  }
}
</style>
