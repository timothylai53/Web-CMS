<template>
  <div class="landing">
    <!-- Hero -->
    <section class="hero">
      <div class="cf-container hero__inner">
        <div class="hero__copy">
          <p class="cf-eyebrow">Catering marketplace · Malaysia</p>
          <h1 class="hero__title">Book the perfect caterer, <span>without the hassle</span></h1>
          <p class="hero__lead">
            <template v-if="stats">Compare {{ stats.caterers }} verified caterer{{ stats.caterers === 1 ? '' : 's' }}, see real reviews, and get a free quote for your wedding, office lunch or family celebration.</template>
            <template v-else>Compare verified caterers, see real reviews, and get a free quote for your wedding, office lunch or family celebration.</template>
          </p>
          <SearchBar class="hero__search" variant="hero" />
          <ul class="hero__trust">
            <li><UiIcon name="shield" :size="18" /> Verified caterers</li>
            <li><UiIcon name="clock" :size="18" /> Quote within 24h</li>
            <li><UiIcon name="check" :size="18" /> Secure FPX / card</li>
          </ul>
        </div>
        <div class="hero__visual" aria-hidden="true">
          <img :src="heroImage" alt="" width="560" height="640" />
          <div v-if="topCaterer" class="hero__float hero__float--top">
            <span class="hero__float-icon"><UiIcon name="star" :size="18" /></span>
            <div>
              <strong>Rated {{ topCaterer.rating.toFixed(1) }} by customers</strong>
              <span>{{ topCaterer.businessName }}</span>
            </div>
          </div>
          <div v-if="stats && stats.completedOrders" class="hero__float hero__float--bottom">
            <span class="hero__float-icon hero__float-icon--green"><UiIcon name="check" :size="18" /></span>
            <div>
              <strong>{{ stats.completedOrders.toLocaleString('en-US') }} events catered</strong>
              <span>and counting</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Top-rated caterers -->
    <section class="cf-section">
      <div class="cf-container">
        <div class="section-head">
          <div>
            <h2 class="cf-h2">Top-rated caterers</h2>
            <p class="cf-muted">Loved by customers for their food, service and value.</p>
          </div>
          <UiButton variant="secondary" to="/caterers">
            View all caterers <UiIcon name="chevron-right" :size="16" />
          </UiButton>
        </div>

        <div v-if="catererState === 'loading'" class="card-grid">
          <UiCard v-for="n in 6" :key="n" :padding="false">
            <UiSkeleton height="0" radius="0" style="aspect-ratio:16/9;height:auto" />
            <div style="padding:18px;display:grid;gap:10px">
              <UiSkeleton height="20px" width="70%" />
              <UiSkeleton height="14px" width="40%" />
              <UiSkeleton height="14px" width="55%" />
            </div>
          </UiCard>
        </div>
        <UiEmptyState
          v-else-if="catererState === 'error'"
          icon="x"
          tone="error"
          title="We couldn't load caterers"
          message="Check your connection and try again."
        >
          <UiButton @click="loadCaterers">Retry</UiButton>
        </UiEmptyState>
        <UiEmptyState
          v-else-if="!topCaterers.length"
          icon="search"
          title="No caterers yet"
          message="New caterers are joining soon. Run a caterer business? List it for free."
        >
          <UiButton to="/register?role=cateringProvider">Become a caterer</UiButton>
        </UiEmptyState>
        <div v-else class="card-grid">
          <CatererCard v-for="caterer in topCaterers" :key="caterer._id" :caterer="caterer" />
        </div>
      </div>
    </section>

    <!-- How it works -->
    <section id="how-it-works" class="cf-section how">
      <div class="cf-container">
        <div class="section-head section-head--center">
          <p class="cf-eyebrow">How it works</p>
          <h2 class="cf-h2">From first search to a full table in 3 steps</h2>
        </div>
        <ol class="how__steps">
          <li v-for="(step, index) in steps" :key="step.title" class="how__step">
            <span class="how__number">{{ index + 1 }}</span>
            <span class="how__icon"><UiIcon :name="step.icon" :size="24" /></span>
            <h3 class="cf-h4">{{ step.title }}</h3>
            <p>{{ step.text }}</p>
          </li>
        </ol>
      </div>
    </section>

    <!-- Popular packages -->
    <section class="cf-section">
      <div class="cf-container">
        <div class="section-head">
          <div>
            <h2 class="cf-h2">Popular packages</h2>
            <p class="cf-muted">Fresh menus from caterers near you.</p>
          </div>
        </div>

        <div v-if="packageState === 'loading'" class="card-grid">
          <UiCard v-for="n in 6" :key="n" :padding="false">
            <UiSkeleton height="0" radius="0" style="aspect-ratio:4/3;height:auto" />
            <div style="padding:18px;display:grid;gap:10px">
              <UiSkeleton height="12px" width="35%" />
              <UiSkeleton height="18px" width="75%" />
              <UiSkeleton height="18px" width="30%" />
            </div>
          </UiCard>
        </div>
        <UiEmptyState
          v-else-if="packageState === 'error'"
          icon="x"
          tone="error"
          title="We couldn't load packages"
          message="Check your connection and try again."
        >
          <UiButton @click="loadPackages">Retry</UiButton>
        </UiEmptyState>
        <UiEmptyState
          v-else-if="!popularPackages.length"
          icon="receipt"
          title="No packages yet"
          message="Caterers are still putting their menus together."
        />
        <div v-else class="card-grid">
          <PackageCard v-for="pkg in popularPackages" :key="pkg._id" :pkg="pkg" />
        </div>
      </div>
    </section>

    <!-- Live numbers -->
    <section v-if="stats" class="stats" aria-label="CaterFlow in numbers">
      <div class="cf-container stats__inner">
        <div v-for="item in statItems" :key="item.label" class="stats__item">
          <strong>{{ item.value }}</strong>
          <span>{{ item.label }}</span>
        </div>
      </div>
    </section>

    <!-- Become a caterer -->
    <section class="cf-section">
      <div class="cf-container">
        <div class="join">
          <div>
            <h2 class="cf-h2">Run a catering business?</h2>
            <p>List your menus for free, receive quote requests from customers near you, and get paid securely online.</p>
          </div>
          <UiButton size="lg" variant="secondary" to="/register?role=cateringProvider">Become a caterer</UiButton>
        </div>
      </div>
    </section>
  </div>
</template>

<script>
import { catererAPI, menuAPI } from '@/services/api'
import { sortCaterers } from '@/utils/caterers.js'
import SearchBar from '@/components/storefront/SearchBar.vue'
import CatererCard from '@/components/storefront/CatererCard.vue'
import PackageCard from '@/components/storefront/PackageCard.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

export default {
  name: 'LandingPage',
  components: { SearchBar, CatererCard, PackageCard, UiButton, UiCard, UiEmptyState, UiIcon, UiSkeleton },
  data() {
    return {
      caterers: [],
      packages: [],
      stats: null,
      catererState: 'loading',
      packageState: 'loading',
      heroImage: 'https://images.unsplash.com/photo-1555244162-803834f70033?w=1000&q=70',
      steps: [
        { icon: 'search', title: 'Search & compare', text: 'Filter caterers by area, group size, price and rating. Every menu shows real prices.' },
        { icon: 'file-text', title: 'Request a free quote', text: 'Pick a package, choose your dishes and send your event details. No payment needed.' },
        { icon: 'shield', title: 'Accept & pay securely', text: 'Review the quote, accept it, and pay by FPX, card, GrabPay or bank transfer.' }
      ]
    }
  },
  computed: {
    topCaterers() {
      return sortCaterers(this.caterers, 'rating').slice(0, 6)
    },
    topCaterer() {
      return this.topCaterers.find(caterer => caterer.rating !== null && caterer.rating !== undefined) || null
    },
    popularPackages() {
      return [...this.packages]
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        .slice(0, 6)
    },
    statItems() {
      const number = value => Number(value || 0).toLocaleString('en-US')
      return [
        { label: 'Verified caterers', value: number(this.stats.caterers) },
        { label: 'Packages to choose from', value: number(this.stats.packages) },
        { label: 'Events catered', value: number(this.stats.completedOrders) },
        { label: 'Customer reviews', value: number(this.stats.reviews) }
      ]
    }
  },
  mounted() {
    this.loadCaterers()
    this.loadPackages()
    this.loadStats()
  },
  methods: {
    async loadCaterers() {
      this.catererState = 'loading'
      try {
        const { data } = await catererAPI.list()
        this.caterers = Array.isArray(data) ? data : data.caterers || []
        this.catererState = 'ready'
      } catch {
        this.catererState = 'error'
      }
    },
    async loadPackages() {
      this.packageState = 'loading'
      try {
        const { data } = await menuAPI.getPackages()
        this.packages = Array.isArray(data) ? data : data.packages || []
        this.packageState = 'ready'
      } catch {
        this.packageState = 'error'
      }
    },
    async loadStats() {
      try {
        const { data } = await catererAPI.stats()
        this.stats = data
      } catch {
        this.stats = null
      }
    }
  }
}
</script>

<style scoped>
.hero {
  overflow: hidden;
  background: linear-gradient(180deg, var(--cf-green-50) 0%, var(--cf-white) 100%);
}

.hero__inner {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  align-items: center;
  gap: 56px;
  padding-top: 64px;
  padding-bottom: 72px;
}

.hero__title {
  margin: 12px 0 16px;
  font-size: 52px;
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.03em;
}

.hero__title span {
  color: var(--cf-green-600);
}

.hero__lead {
  max-width: 560px;
  color: var(--cf-text);
  font-size: var(--cf-text-lg);
}

.hero__search {
  margin-top: 28px;
}

.hero__trust {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  margin-top: 20px;
  list-style: none;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.hero__trust li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.hero__trust :deep(.ui-icon) {
  color: var(--cf-green-600);
}

.hero__visual {
  position: relative;
  aspect-ratio: 7 / 8;
}

.hero__visual img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 24px;
  box-shadow: var(--cf-shadow-lg);
}

.hero__float {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--cf-radius);
  background: var(--cf-white);
  box-shadow: var(--cf-shadow-lg);
  font-size: var(--cf-text-sm);
}

.hero__float strong {
  display: block;
  color: var(--cf-ink);
}

.hero__float span {
  color: var(--cf-muted);
}

.hero__float--top {
  top: 32px;
  left: -36px;
}

.hero__float--bottom {
  right: -20px;
  bottom: 40px;
}

.hero__float-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #fef3c7;
  color: var(--cf-amber) !important;
}

.hero__float-icon--green {
  background: var(--cf-green-100);
  color: var(--cf-green-700) !important;
}

.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 28px;
}

.section-head p {
  margin-top: 6px;
}

.section-head--center {
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
}

.how {
  background: var(--cf-surface);
}

.how__steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
  list-style: none;
}

.how__step {
  position: relative;
  padding: 28px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-lg);
  background: var(--cf-white);
}

.how__step p {
  margin-top: 8px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.how__number {
  position: absolute;
  top: 20px;
  right: 24px;
  color: var(--cf-green-100);
  font-size: 48px;
  font-weight: 800;
  line-height: 1;
}

.how__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  margin-bottom: 16px;
  border-radius: var(--cf-radius);
  background: var(--cf-green-600);
  color: var(--cf-white);
}

.stats {
  background: var(--cf-green-700);
  color: var(--cf-white);
}

.stats__inner {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 24px;
  padding-top: 40px;
  padding-bottom: 40px;
  text-align: center;
}

.stats__item strong {
  display: block;
  font-size: 36px;
  font-weight: 800;
  line-height: 1.1;
}

.stats__item span {
  color: #dcfce7;
  font-size: var(--cf-text-sm);
  font-weight: 600;
}

.join {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 40px 48px;
  border-radius: 24px;
  background: var(--cf-ink);
  color: #cbd5e1;
}

.join h2 {
  color: var(--cf-white);
}

.join p {
  max-width: 560px;
  margin-top: 8px;
}

@media (max-width: 1024px) {
  .hero__inner {
    grid-template-columns: 1fr;
    gap: 32px;
  }

  .hero__visual {
    display: none;
  }

  .card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .hero__inner {
    padding-top: 36px;
    padding-bottom: 40px;
  }

  .hero__title {
    font-size: 34px;
  }

  .hero__lead {
    font-size: var(--cf-text-md);
  }

  .section-head {
    flex-direction: column;
    align-items: flex-start;
  }

  .section-head--center {
    align-items: center;
  }

  .how__steps {
    grid-template-columns: 1fr;
  }

  .stats__inner {
    grid-template-columns: repeat(2, 1fr);
  }

  .stats__item strong {
    font-size: 28px;
  }

  .join {
    flex-direction: column;
    align-items: flex-start;
    padding: 28px 24px;
  }
}

@media (max-width: 600px) {
  .card-grid {
    grid-template-columns: 1fr;
  }
}
</style>
