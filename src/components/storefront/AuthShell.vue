<template>
  <div class="cf-app auth">
    <main class="auth__form-side">
      <div :class="['auth__inner', { 'auth__inner--wide': wide }]">
        <router-link to="/" class="auth__logo" aria-label="CaterFlow home">
          <BrandLogo />
        </router-link>
        <h1 class="auth__title">{{ title }}</h1>
        <p v-if="subtitle" class="auth__subtitle">{{ subtitle }}</p>
        <slot />
      </div>
      <p class="auth__copy">© 2027 CaterFlow · Demo project</p>
    </main>
    <aside class="auth__photo-side" aria-hidden="true">
      <img :src="photo" alt="" class="auth__photo" />
      <div class="auth__photo-caption">
        <p class="auth__quote">{{ caption }}</p>
        <p class="auth__quote-sub">Compare menus, request quotes and book trusted caterers in one place.</p>
      </div>
    </aside>
  </div>
</template>

<script>
import BrandLogo from '@/components/storefront/BrandLogo.vue'
import photo from '@/assets/login_pic.png'

export default {
  name: 'AuthShell',
  components: { BrandLogo },
  props: {
    title: { type: String, required: true },
    subtitle: { type: String, default: '' },
    caption: { type: String, default: 'Great food makes the event.' },
    wide: { type: Boolean, default: false }
  },
  data() {
    return { photo }
  }
}
</script>

<style scoped>
.auth {
  display: grid;
  min-height: 100vh;
  background: var(--cf-white);
}

.auth__form-side {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 32px 16px 24px;
}

.auth__inner {
  width: 100%;
  max-width: 420px;
  margin: auto 0;
  animation: auth-in 0.7s var(--cf-ease) both;
}

@keyframes auth-in {
  from { opacity: 0; transform: translateY(18px); }
  to { opacity: 1; transform: none; }
}

.auth__inner--wide {
  max-width: 560px;
}

.auth__logo {
  display: inline-flex;
  margin-bottom: 32px;
  border-radius: var(--cf-radius-sm);
  text-decoration: none;
}

.auth__logo:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.auth__title {
  color: var(--cf-ink);
  font-size: var(--cf-text-2xl);
  font-weight: 800;
  letter-spacing: -0.02em;
}

.auth__subtitle {
  margin-top: 8px;
  margin-bottom: 28px;
  color: var(--cf-muted);
  font-size: var(--cf-text-base);
}

.auth__copy {
  margin-top: 32px;
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
}

.auth__photo-side {
  display: none;
}

@media (min-width: 1024px) {
  .auth {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .auth__form-side {
    padding: 48px 32px 24px;
  }

  .auth__photo-side {
    position: sticky;
    top: 0;
    display: block;
    height: 100vh;
    overflow: hidden;
    background: var(--cf-green-100);
  }

  .auth__photo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    animation: auth-photo 20s ease-in-out infinite alternate;
  }

  @keyframes auth-photo {
    from { transform: scale(1.02); }
    to { transform: scale(1.12) translate(-1.5%, -1.5%); }
  }

  .auth__photo-caption {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    padding: 120px 48px 48px;
    background: linear-gradient(to top, rgba(15, 23, 42, 0.85), rgba(15, 23, 42, 0));
    color: var(--cf-white);
    animation: auth-in 0.9s var(--cf-ease) 0.35s both;
  }

  .auth__quote {
    font-size: var(--cf-text-2xl);
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .auth__quote-sub {
    margin-top: 8px;
    max-width: 420px;
    color: rgba(255, 255, 255, 0.85);
    font-size: var(--cf-text-base);
  }
}
@media (prefers-reduced-motion: reduce) {
  .auth__photo {
    animation: none;
  }
}
</style>
