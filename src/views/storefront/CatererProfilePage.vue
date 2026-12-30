<template>
  <div class="profile">
    <!-- Loading -->
    <div v-if="state === 'loading'">
      <UiSkeleton height="260px" radius="0" />
      <div class="cf-container" style="padding-top:24px;display:grid;gap:12px">
        <UiSkeleton height="32px" width="40%" />
        <UiSkeleton height="16px" width="25%" />
        <UiSkeleton height="120px" />
      </div>
    </div>

    <!-- Not found / error -->
    <div v-else-if="state === 'missing'" class="cf-container cf-page">
      <UiEmptyState
        icon="search"
        title="Caterer not found"
        message="This caterer may have closed their page or the link is wrong."
      >
        <UiButton to="/caterers">Browse caterers</UiButton>
      </UiEmptyState>
    </div>
    <div v-else-if="state === 'error'" class="cf-container cf-page">
      <UiEmptyState icon="x" tone="error" title="We couldn't load this caterer" message="Check your connection and try again.">
        <UiButton @click="load">Retry</UiButton>
      </UiEmptyState>
    </div>

    <template v-else>
      <header class="profile__banner">
        <img
          v-if="bannerSrc && !bannerFailed"
          :src="bannerSrc"
          :alt="`${caterer.businessName} banner`"
          @error="bannerFailed = true"
        />
        <div v-else class="profile__banner-fallback" aria-hidden="true">{{ letters }}</div>
      </header>

      <div class="cf-container">
        <section class="profile__head">
          <UiAvatar
            class="profile__logo"
            :src="logoSrc"
            :name="caterer.businessName"
            :alt="`${caterer.businessName} logo`"
            :size="104"
            shape="rounded"
          />
          <div class="profile__title">
            <nav class="crumbs" aria-label="Breadcrumb">
              <RouterLink to="/">Home</RouterLink>
              <UiIcon name="chevron-right" :size="14" />
              <RouterLink to="/caterers">Caterers</RouterLink>
              <UiIcon name="chevron-right" :size="14" />
              <span aria-current="page">{{ caterer.businessName }}</span>
            </nav>
            <h1 class="cf-h2">{{ caterer.businessName }}</h1>
            <div class="profile__meta">
              <a href="#reviews" class="profile__rating" @click.prevent="scrollTo('reviews')">
                <UiRating :value="caterer.rating" :count="caterer.reviewCount || null" />
                <span v-if="caterer.reviewCount" class="cf-link">See reviews</span>
              </a>
              <span class="profile__dot" aria-hidden="true">·</span>
              <span class="profile__area"><UiIcon name="map-pin" :size="16" /> {{ caterer.area || 'Malaysia' }}</span>
              <template v-if="caterer.minPricePerPax !== null">
                <span class="profile__dot" aria-hidden="true">·</span>
                <span>from <strong>{{ formatRM(caterer.minPricePerPax) }}</strong> / pax</span>
              </template>
            </div>
          </div>
          <div class="profile__cta">
            <UiButton variant="secondary" @click="messageCaterer">
              <UiIcon name="chat" :size="18" /> Message caterer
            </UiButton>
            <UiButton v-if="caterer.packages.length" @click="scrollTo('packages')">View packages</UiButton>
          </div>
        </section>

        <div class="profile__grid">
          <div class="profile__main">
            <section v-if="caterer.aboutUs" class="profile__section">
              <h2 class="cf-h3">About</h2>
              <p class="profile__about">{{ caterer.aboutUs }}</p>
            </section>

            <section v-if="gallery.length" class="profile__section">
              <h2 class="cf-h3">Gallery</h2>
              <div class="gallery">
                <figure v-for="(src, index) in gallery" :key="src" class="gallery__item">
                  <img :src="src" :alt="`${caterer.businessName} photo ${index + 1}`" loading="lazy" @error="hideImage(src)" />
                </figure>
              </div>
            </section>

            <section id="packages" class="profile__section">
              <h2 class="cf-h3">Packages</h2>
              <UiEmptyState
                v-if="!caterer.packages.length"
                icon="receipt"
                title="Packages coming soon"
                message="This caterer hasn't published a menu yet. Send them a message to ask about your event."
              />
              <div v-else class="packages">
                <PackageCard v-for="pkg in caterer.packages" :key="pkg._id" :pkg="pkg" :show-caterer="false" :query="searchQuery" />
              </div>
            </section>

            <section id="reviews" class="profile__section">
              <div class="profile__section-head">
                <h2 class="cf-h3">Reviews</h2>
                <UiRating :value="caterer.rating" :count="caterer.reviewCount || null" />
              </div>
              <ReviewList :caterer-id="caterer._id" />
            </section>
          </div>

          <aside class="profile__side">
            <UiCard>
              <h2 class="cf-h4">Opening hours</h2>
              <ul class="hours">
                <li v-for="day in hours" :key="day.name" :class="{ 'is-closed': !day.open }">
                  <span>{{ day.name }}</span>
                  <span>{{ day.open ? `${day.from} – ${day.to}` : 'Closed' }}</span>
                </li>
              </ul>
            </UiCard>
            <UiCard>
              <h2 class="cf-h4">Booking with CaterFlow</h2>
              <ul class="perks">
                <li><UiIcon name="check" :size="18" /> Free quote, no payment to ask</li>
                <li><UiIcon name="clock" :size="18" /> Caterers usually reply within 24h</li>
                <li><UiIcon name="shield" :size="18" /> Pay securely by FPX, card or GrabPay</li>
              </ul>
            </UiCard>
          </aside>
        </div>
      </div>
    </template>
  </div>
</template>

<script>
import { assetUrl, catererAPI } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { formatRM, initials } from '@/utils/format.js'
import PackageCard from '@/components/storefront/PackageCard.vue'
import { bookingQuery } from '@/utils/caterers.js'
import { dayKeyOf } from '@/utils/availability.js'
import ReviewList from '@/components/storefront/ReviewList.vue'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiRating from '@/components/ui/UiRating.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export default {
  name: 'CatererProfilePage',
  components: { PackageCard, ReviewList, UiAvatar, UiButton, UiCard, UiEmptyState, UiIcon, UiRating, UiSkeleton },
  setup() {
    return { authStore: useAuthStore() }
  },
  data() {
    return { caterer: null, state: 'loading', bannerFailed: false, brokenImages: [] }
  },
  computed: {
    searchQuery() {
      return bookingQuery(this.$route.query, dayKeyOf(new Date()))
    },
    bannerSrc() {
      return assetUrl(this.caterer?.banner)
    },
    logoSrc() {
      return assetUrl(this.caterer?.logo)
    },
    letters() {
      return initials(this.caterer?.businessName)
    },
    gallery() {
      return (this.caterer?.gallery || [])
        .map(path => assetUrl(path))
        .filter(src => src && !this.brokenImages.includes(src))
    },
    hours() {
      const openDays = this.caterer?.operatingDays || []
      const times = this.caterer?.operatingHours || {}
      return DAYS.map(name => ({
        name,
        open: openDays.includes(name),
        from: times[name]?.open || '—',
        to: times[name]?.close || '—'
      }))
    }
  },
  watch: {
    '$route.params.id'(id) {
      if (id) this.load()
    }
  },
  mounted() {
    this.load()
  },
  methods: {
    formatRM,
    async load() {
      this.state = 'loading'
      this.bannerFailed = false
      this.brokenImages = []
      try {
        const { data } = await catererAPI.get(this.$route.params.id)
        this.caterer = { ...data, packages: data.packages || [] }
        this.state = 'ready'
        document.title = `${data.businessName} · CaterFlow`
      } catch (error) {
        const status = error.response?.status
        this.state = status === 404 || status === 400 ? 'missing' : 'error'
      }
    },
    hideImage(src) {
      this.brokenImages.push(src)
    },
    scrollTo(id) {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    },
    messageCaterer() {
      const query = { userId: this.caterer._id, userName: this.caterer.businessName, userRole: 'cateringProvider' }
      const target = this.$router.resolve({ path: '/chat', query }).fullPath
      if (!this.authStore.isAuthenticated) {
        this.$router.push({ path: '/login', query: { redirect: target } })
        return
      }
      this.$router.push(target)
    }
  },
  beforeUnmount() {
    document.title = 'CaterFlow — Find caterers for every event'
  }
}
</script>

<style scoped>
.profile__banner {
  position: relative;
  height: 280px;
  overflow: hidden;
  background: var(--cf-green-50);
}

.profile__banner img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.profile__banner-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  background: linear-gradient(135deg, var(--cf-green-100), var(--cf-green-50) 60%, #fef3c7);
  color: var(--cf-green-700);
  font-size: 72px;
  font-weight: 800;
  letter-spacing: 0.06em;
}

.profile__head {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: end;
  gap: 24px;
  margin-top: -52px;
  padding-bottom: 28px;
  border-bottom: 1px solid var(--cf-border-soft);
}

.profile__logo {
  position: relative;
  border: 4px solid var(--cf-white);
  box-shadow: var(--cf-shadow-md);
}

.profile__title {
  min-width: 0;
  padding-top: 60px;
}

.crumbs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.crumbs a:hover {
  color: var(--cf-green-700);
}

.profile__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin-top: 6px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.profile__meta strong {
  color: var(--cf-ink);
}

.profile__rating {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.profile__area {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.profile__dot {
  color: #cbd5e1;
}

.profile__cta {
  display: flex;
  gap: 10px;
}

.profile__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 40px;
  padding-top: 32px;
  padding-bottom: 64px;
}

.profile__section + .profile__section {
  margin-top: 44px;
}

.profile__section h2 {
  margin-bottom: 16px;
}

.profile__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.profile__section-head h2 {
  margin-bottom: 0;
}

.profile__about {
  color: var(--cf-text);
  line-height: 1.8;
  white-space: pre-line;
}

.gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
}

.gallery__item {
  margin: 0;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  border-radius: var(--cf-radius);
  background: var(--cf-surface);
}

.gallery__item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.packages {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 20px;
}

.profile__side {
  position: sticky;
  top: 92px;
  display: grid;
  align-self: start;
  gap: 16px;
}

.hours {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  list-style: none;
  font-size: var(--cf-text-sm);
}

.hours li {
  display: flex;
  justify-content: space-between;
  color: var(--cf-ink);
}

.hours li.is-closed {
  color: var(--cf-muted);
}

.perks {
  display: grid;
  gap: 10px;
  margin-top: 12px;
  list-style: none;
  font-size: var(--cf-text-sm);
}

.perks li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.perks :deep(.ui-icon) {
  margin-top: 2px;
  color: var(--cf-green-600);
}

@media (max-width: 1024px) {
  .profile__head {
    grid-template-columns: auto 1fr;
  }

  .profile__cta {
    grid-column: 1 / -1;
  }

  .profile__grid {
    grid-template-columns: 1fr;
  }

  .profile__side {
    position: static;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  }
}

@media (max-width: 600px) {
  .profile__banner {
    height: 180px;
  }

  .profile__head {
    grid-template-columns: 1fr;
    gap: 12px;
    margin-top: -44px;
  }

  .profile__logo {
    width: 88px !important;
    height: 88px !important;
  }

  .profile__title {
    padding-top: 0;
  }

  .profile__cta {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
}
</style>
