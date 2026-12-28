<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Packages &amp; dishes</h1>
        <p class="pp-sub">The packages customers request quotes for, and the dishes they can choose in each one.</p>
      </div>
      <div class="pp-actions">
        <UiButton variant="secondary" @click="openSpecialPackageModal()">Lump-sum package</UiButton>
        <UiButton @click="openPackageModal()"><UiIcon name="plus" :size="16" /> New package</UiButton>
      </div>
    </header>

    <UiTabs v-model="tab" :tabs="tabs" label="Menu sections" />

    <UiEmptyState
      v-if="loadError && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load your menu"
      :message="loadError"
    >
      <UiButton :loading="reloading" @click="reload">Retry</UiButton>
    </UiEmptyState>

    <div v-else-if="!loaded" class="menu__grid">
      <UiSkeleton v-for="n in 3" :key="n" height="320px" />
    </div>

    <!-- Packages -->
    <template v-else-if="tab === 'packages'">
      <UiEmptyState
        v-if="!packages.length"
        icon="book"
        title="Create your first package"
        message="A package is a set menu with a price per guest (or one fixed price). Customers pick dishes from it when they ask for a quote."
      >
        <UiButton @click="openPackageModal()"><UiIcon name="plus" :size="16" /> New package</UiButton>
      </UiEmptyState>

      <div v-else class="menu__grid">
        <UiCard v-for="pkg in packages" :key="pkg._id || pkg.id" class="pkg" :padding="false">
          <div class="pkg__media">
            <img v-if="pkg.image" :src="resolveImageUrl(pkg.image)" :alt="pkg.name" class="pkg__img" loading="lazy" />
            <div v-else class="pkg__placeholder" aria-hidden="true"><UiIcon name="book" :size="28" /></div>
            <div class="pkg__tags">
              <UiBadge tone="gray">{{ categoryLabel(pkg.category) }}</UiBadge>
              <UiBadge v-if="pkg.isLumpSumPackage" tone="amber">Lump sum</UiBadge>
            </div>
          </div>
          <div class="pkg__body">
            <h2 class="pkg__name">{{ pkg.name }}</h2>
            <p class="pkg__price">
              {{ formatRM(pkg.price) }}
              <span class="pkg__unit">{{ pkg.isLumpSumPackage ? 'total' : '/ guest' }}</span>
            </p>
            <p class="pp-muted pkg__line">
              {{ pkg.isLumpSumPackage ? 'Includes' : 'Minimum' }} {{ pkg.minPax || pkg.maxPax || 1 }} guests
              · {{ dishCount(pkg) }} {{ dishCount(pkg) === 1 ? 'dish' : 'dishes' }}
            </p>
            <p v-if="hasDiscount(pkg)" class="pkg__deal">
              <template v-if="pkg.isLumpSumPackage">Extra guests: {{ formatRM(pkg.discountedPrice) }} each</template>
              <template v-else>{{ pkg.discountMinPax }}+ guests: {{ formatRM(pkg.discountedPrice) }} / guest</template>
            </p>
            <p class="pkg__desc">{{ pkg.description || 'No description yet.' }}</p>
            <dl class="pkg__facts">
              <div>
                <dt>Waiters</dt>
                <dd>{{ pkg.waitersAvailable ? `${pkg.waiterQuantity || 0} × ${formatRM(pkg.waiterFee || 0)}` : 'Not offered' }}</dd>
              </div>
              <div>
                <dt>Venue</dt>
                <dd>{{ pkg.venueAvailable ? `${formatRM(pkg.venueFee || 0)} · ${(pkg.venues || []).length} listed` : 'Not offered' }}</dd>
              </div>
              <div>
                <dt>Choices</dt>
                <dd>{{ pkg.mainDishLimit || 8 }} main · {{ pkg.sideDishLimit || 5 }} side · {{ pkg.beverageLimit || 3 }} drink · {{ pkg.dessertLimit || 3 }} dessert</dd>
              </div>
            </dl>
          </div>
          <div class="pkg__actions">
            <UiButton size="sm" variant="secondary" @click="editPackage(pkg)"><UiIcon name="edit" :size="14" /> Edit</UiButton>
            <UiButton size="sm" variant="ghost" @click="manageDishes(pkg)">Dishes</UiButton>
            <UiButton
              size="sm"
              variant="ghost"
              class="pkg__delete"
              :loading="deleting[pkg._id || pkg.id]"
              :aria-label="`Delete ${pkg.name}`"
              @click="deletePackage(pkg)"
            >
              <UiIcon name="trash" :size="14" />
            </UiButton>
          </div>
        </UiCard>
      </div>
    </template>

    <!-- Dishes -->
    <template v-else>
      <UiEmptyState
        v-if="!packages.length"
        icon="book"
        title="Add a package first"
        message="Dishes belong to packages. Create a package, then add the dishes customers can choose in it."
      >
        <UiButton @click="openPackageModal()"><UiIcon name="plus" :size="16" /> New package</UiButton>
      </UiEmptyState>

      <template v-else>
        <UiCard class="dishes__controls">
          <div class="dishes__filters">
            <UiSelect v-model="selectedPackageForAdd" label="Package" :options="packageOptions" />
            <UiInput v-model="foodSearch" label="Search" type="search" placeholder="Dish name" />
            <UiSelect v-model="foodCategoryFilter" label="Category" :options="[{ value: 'all', label: 'All categories' }, ...categoryOptions]" />
            <UiSelect v-model="foodAvailabilityFilter" label="Status" :options="availabilityOptions" />
          </div>

          <form class="dishes__add" novalidate @submit.prevent="saveNewFood">
            <p class="dishes__add-title">Add a dish to {{ selectedPackageName }}</p>
            <div class="dishes__add-row">
              <UiInput v-model.trim="newFood.name" label="Dish name" placeholder="e.g. Ayam masak merah" />
              <UiSelect v-model="newFood.category" label="Category" placeholder="Choose…" :options="categoryOptions" />
              <label class="cf-field">
                <span class="cf-field__label">Photo (optional)</span>
                <input :key="quickFileKey" type="file" accept="image/*" class="menu__file" @change="onQuickFoodImageChange" />
              </label>
              <UiButton type="submit" :loading="adding" :disabled="!newFood.name || !newFood.category">
                <UiIcon name="plus" :size="16" /> Add dish
              </UiButton>
            </div>
          </form>
        </UiCard>

        <UiEmptyState
          v-if="!filteredFoods.length"
          icon="search"
          :title="hasFoodFilters ? 'No dishes match' : 'No dishes in this package yet'"
          :message="hasFoodFilters ? 'Try another name, category or status.' : 'Add the first dish with the form above.'"
        />

        <div v-else v-fit-table class="pp-table-card">
          <table class="pp-table">
            <thead>
              <tr>
                <th scope="col">Dish</th>
                <th scope="col">Category</th>
                <th scope="col">Available</th>
                <th scope="col"><span class="cf-sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="food in filteredFoods" :key="food._id || food.id">
                <td data-label="Dish">
                  <div class="dish">
                    <img v-if="food.image" :src="resolveImageUrl(food.image)" alt="" class="dish__img" loading="lazy" />
                    <span v-else class="dish__img dish__img--empty" aria-hidden="true"><UiIcon name="book" :size="16" /></span>
                    <span class="pp-strong">{{ food.name }}</span>
                  </div>
                </td>
                <td data-label="Category"><UiBadge :tone="categoryTone(food.category)">{{ categoryLabel(food.category) }}</UiBadge></td>
                <td data-label="Available">
                  <label class="switch">
                    <input
                      type="checkbox"
                      role="switch"
                      :checked="food.available"
                      :disabled="toggling[food._id || food.id]"
                      :aria-label="`${food.name} available`"
                      @change="toggleAvailability(food, $event)"
                    />
                    <span class="switch__track" aria-hidden="true"></span>
                    <span class="switch__text">{{ food.available ? 'On menu' : 'Hidden' }}</span>
                  </label>
                </td>
                <td data-label="">
                  <div class="pp-row-actions dish__actions">
                    <UiButton size="sm" variant="secondary" @click="openEditFoodModal(food)">Edit</UiButton>
                    <UiButton size="sm" variant="ghost" class="pkg__delete" :loading="deleting[food._id || food.id]" @click="deleteFood(food)">Remove</UiButton>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>

    <!-- Package editor -->
    <UiModal :open="showAddPackage" :title="packageModalTitle" width="720px" @close="closePackageModal">
      <form id="packageForm" class="menu__form" novalidate @submit.prevent="savePackage">
        <UiInput v-model="packageForm.name" label="Package name" placeholder="e.g. Wedding Deluxe" />

        <div class="menu__row">
          <UiInput
            v-model.number="packageForm.price"
            type="number"
            min="0"
            step="0.01"
            :label="isLumpSum ? 'Fixed price for the package (RM)' : 'Price per guest (RM)'"
            :hint="isLumpSum ? 'One amount for the whole set.' : ''"
          />
          <UiInput
            v-model.number="packageForm.minPax"
            type="number"
            min="1"
            :label="isLumpSum ? 'Guests included' : 'Minimum guests'"
          />
        </div>

        <div class="menu__row">
          <UiSelect v-model="packageForm.category" label="Tier" :options="tierOptions" />
          <label class="cf-field">
            <span class="cf-field__label">Photo (optional)</span>
            <span class="menu__photo">
              <img v-if="packagePreview" :src="packagePreview" alt="" class="menu__thumb" />
              <input :key="packageFileKey" type="file" accept="image/*" class="menu__file" @change="onPackageImageChange" />
            </span>
          </label>
        </div>

        <UiTextarea v-model="packageForm.description" label="Description" :rows="3" placeholder="What's included, the style of food, who it suits…" />

        <fieldset class="menu__group">
          <legend>
            <label class="menu__check">
              <input v-model="packageForm.discountEnabled" type="checkbox" />
              {{ isLumpSum ? 'Charge for guests above the included number' : 'Lower price per guest for big groups' }}
            </label>
          </legend>
          <div v-if="packageForm.discountEnabled" class="menu__row">
            <UiInput
              v-model.number="packageForm.discountMinPax"
              type="number"
              :min="Math.max(2, Number(packageForm.minPax) || 1)"
              label="Starts at (guests)"
            />
            <UiInput
              v-model.number="packageForm.discountedPrice"
              type="number"
              min="0"
              step="0.01"
              :label="isLumpSum ? 'Price per extra guest (RM)' : 'Lower price per guest (RM)'"
            />
          </div>
        </fieldset>

        <fieldset class="menu__group">
          <legend>
            <label class="menu__check">
              <input v-model="packageForm.waitersAvailable" type="checkbox" />
              Offer waiter service
            </label>
          </legend>
          <div v-if="packageForm.waitersAvailable" class="menu__row">
            <UiInput v-model.number="packageForm.waiterQuantity" type="number" min="1" label="Number of waiters" />
            <UiInput v-model.number="packageForm.waiterFee" type="number" min="0" step="0.01" label="Fee per waiter (RM)" hint="Added only when the customer asks for waiters." />
          </div>
        </fieldset>

        <fieldset class="menu__group">
          <legend>
            <label class="menu__check">
              <input v-model="packageForm.venueAvailable" type="checkbox" />
              Offer a venue
            </label>
          </legend>
          <template v-if="packageForm.venueAvailable">
            <UiInput v-model.number="packageForm.venueFee" type="number" min="0" step="0.01" label="Venue price (RM)" hint="Added only when the customer picks a venue." />
            <div v-for="(venue, index) in packageForm.venues" :key="index" class="venue">
              <div class="menu__row">
                <UiInput v-model="venue.name" :label="`Venue ${index + 1} name`" placeholder="e.g. Grand Hall" />
                <UiInput v-model="venue.location" label="Location" placeholder="Address or area" />
              </div>
              <div class="venue__foot">
                <label class="cf-field venue__file">
                  <span class="cf-field__label">Photo {{ venue.image && !venue.imageFile ? '(attached)' : '(optional)' }}</span>
                  <input type="file" accept="image/*" class="menu__file" @change="onVenueImageChange($event, index)" />
                </label>
                <UiButton size="sm" variant="ghost" class="pkg__delete" @click="removeVenue(index)">Remove venue</UiButton>
              </div>
            </div>
            <UiButton size="sm" variant="secondary" @click="addVenue"><UiIcon name="plus" :size="14" /> Add a venue</UiButton>
          </template>
        </fieldset>

        <fieldset class="menu__group">
          <legend>How many dishes customers can pick</legend>
          <div class="menu__limits">
            <UiInput v-model.number="packageForm.mainDishLimit" type="number" min="1" label="Main dishes" />
            <UiInput v-model.number="packageForm.sideDishLimit" type="number" min="1" label="Side dishes" />
            <UiInput v-model.number="packageForm.beverageLimit" type="number" min="1" label="Drinks" />
            <UiInput v-model.number="packageForm.dessertLimit" type="number" min="1" label="Desserts" />
          </div>
        </fieldset>
      </form>
      <template #footer>
        <p v-if="packageError" class="cf-alert cf-alert--error menu__error" role="alert">{{ packageError }}</p>
        <UiButton variant="secondary" @click="closePackageModal">Cancel</UiButton>
        <UiButton type="submit" form="packageForm" :loading="savingPackage">{{ editingPackage ? 'Save changes' : 'Create package' }}</UiButton>
      </template>
    </UiModal>

    <!-- Dish editor -->
    <UiModal :open="showAddFood" title="Edit dish" width="520px" @close="closeFoodModal">
      <form id="foodForm" class="menu__form" novalidate @submit.prevent="saveFood">
        <UiInput v-model="foodForm.name" label="Dish name" />
        <UiSelect v-model="foodForm.category" label="Category" :options="categoryOptions" />
        <label class="cf-field">
          <span class="cf-field__label">Photo (optional)</span>
          <span class="menu__photo">
            <img v-if="foodPreview" :src="foodPreview" alt="" class="menu__thumb" />
            <input :key="foodFileKey" type="file" accept="image/*" class="menu__file" @change="onFoodImageChange" />
          </span>
        </label>
        <fieldset class="menu__group">
          <legend>In these packages</legend>
          <label v-for="pkg in packages" :key="pkg._id || pkg.id" class="menu__check">
            <input v-model="foodForm.packageIds" type="checkbox" :value="pkg._id || pkg.id" />
            {{ pkg.name }}
          </label>
        </fieldset>
      </form>
      <template #footer>
        <p v-if="foodError" class="cf-alert cf-alert--error menu__error" role="alert">{{ foodError }}</p>
        <UiButton variant="secondary" @click="closeFoodModal">Cancel</UiButton>
        <UiButton type="submit" form="foodForm" :loading="savingFood">Save dish</UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script>
import { useMenuStore } from '@/stores/menu'
import { useAuthStore } from '@/stores/auth'
import { menuAPI } from '@/services/api'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm.js'
import { formatRM } from '@/utils/format.js'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiEmptyState from '@/components/ui/UiEmptyState.vue'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiModal from '@/components/ui/UiModal.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import UiSkeleton from '@/components/ui/UiSkeleton.vue'
import UiTabs from '@/components/ui/UiTabs.vue'
import UiTextarea from '@/components/ui/UiTextarea.vue'

const CATEGORIES = [
  { value: 'rice', label: 'Rice', tone: 'amber' },
  { value: 'main', label: 'Main dish', tone: 'green' },
  { value: 'side', label: 'Side dish', tone: 'blue' },
  { value: 'drink', label: 'Drink', tone: 'blue' },
  { value: 'dessert', label: 'Dessert', tone: 'red' }
]
const TIERS = [
  { value: 'basic', label: 'Basic' },
  { value: 'standard', label: 'Standard' },
  { value: 'premium', label: 'Premium' },
  { value: 'deluxe', label: 'Deluxe' }
]
const idOf = item => String(item?._id || item?.id || item || '')

export default {
  name: 'CateringProviderMenu',
  components: { UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiInput, UiModal, UiSelect, UiSkeleton, UiTabs, UiTextarea },
  setup() {
    return { toast: useToastStore(), confirm: useConfirmStore() }
  },
  data() {
    return {
      loaded: false,
      reloading: false,
      savingPackage: false,
      savingFood: false,
      adding: false,
      packageError: '',
      foodError: '',
      // id -> true while a delete or availability request for that item runs
      deleting: {},
      toggling: {},
      // Bumped to clear a file input after its form is reset
      packageFileKey: 0,
      foodFileKey: 0,
      quickFileKey: 0,
      packagePreview: '',
      foodPreview: '',
      categoryOptions: CATEGORIES.map(({ value, label }) => ({ value, label })),
      tierOptions: TIERS,
      availabilityOptions: [
        { value: 'all', label: 'Any status' },
        { value: 'available', label: 'On menu' },
        { value: 'unavailable', label: 'Hidden' }
      ],
      showAddPackage: false,
      showAddFood: false,
      editingPackage: null,
      editingFood: null,
      isSpecialPackageMode: false,
      packageForm: {
        name: '',
        price: 0,
        description: '',
        minPax: 1,
        discountEnabled: false,
        discountMinPax: null,
        discountedPrice: null,
        isLumpSumPackage: false,
        category: 'basic',
        image: '',
        imageFile: null,
        waitersAvailable: false,
        waiterQuantity: 1,
        waiterFee: 0,
        venueAvailable: false,
        venueFee: 0,
        mainDishLimit: 8,
        sideDishLimit: 5,
        beverageLimit: 3,
        dessertLimit: 3
      },
      foodForm: {
        name: '',
        category: 'main',
        image: '',
        imageFile: null,
        packageIds: []
      },
      // Using only quick add for foods now for cleaner UI
      selectedPackageForAdd: '', 
      foodSearch: '',
      foodCategoryFilter: 'all',
      foodAvailabilityFilter: 'all',
      newFood: {
        name: '',
        category: '',
        image: '',
        imageFile: null,
        available: true
      }
    }
  },
  computed: {
    menuStore() {
      return useMenuStore()
    },
    loadError() {
      return this.menuStore.error
    },
    tab: {
      get() {
        return this.$route.query.tab === 'dishes' ? 'dishes' : 'packages'
      },
      set(value) {
        this.$router.replace({ query: { ...this.$route.query, tab: value } })
      }
    },
    tabs() {
      return [
        { value: 'packages', label: 'Packages', count: this.packages.length },
        { value: 'dishes', label: 'Dishes', count: this.foods.length }
      ]
    },
    packageOptions() {
      return this.packages.map(pkg => ({ value: idOf(pkg), label: pkg.name }))
    },
    selectedPackageName() {
      return this.packages.find(pkg => idOf(pkg) === String(this.selectedPackageForAdd))?.name || 'this package'
    },
    hasFoodFilters() {
      return Boolean(this.foodSearch.trim()) || this.foodCategoryFilter !== 'all' || this.foodAvailabilityFilter !== 'all'
    },
    isLumpSum() {
      return this.isSpecialPackageMode || Boolean(this.packageForm.isLumpSumPackage)
    },
    packageModalTitle() {
      if (this.editingPackage) return 'Edit package'
      return this.isSpecialPackageMode ? 'New lump-sum package' : 'New package'
    },
    packages() {
      const menuStore = useMenuStore()
      return menuStore.allPackages
    },
    foods() {
      const menuStore = useMenuStore()
      return menuStore.foods
    },
    filteredFoods() {
      if (!this.selectedPackageForAdd) {
        return []
      }
      const keyword = this.foodSearch.trim().toLowerCase()
      return this.foods
        .filter(food => {
          const selectedId = String(this.selectedPackageForAdd)
          return (food.packageIds || []).some(pkgId => String(pkgId?._id || pkgId?.id || pkgId) === selectedId)
        })
        .filter(food => {
          if (!keyword) return true
          return String(food.name || '').toLowerCase().includes(keyword)
        })
        .filter(food => {
          if (this.foodCategoryFilter === 'all') return true
          return food.category === this.foodCategoryFilter
        })
        .filter(food => {
          if (this.foodAvailabilityFilter === 'all') return true
          if (this.foodAvailabilityFilter === 'available') return !!food.available
          return !food.available
        })
    }
  },
  watch: {
    // Keep a package chosen on the dishes tab, so dishes always show for something.
    packages: {
      immediate: true,
      handler(list) {
        if (!list.some(pkg => idOf(pkg) === String(this.selectedPackageForAdd))) {
          this.selectedPackageForAdd = list.length ? idOf(list[0]) : ''
        }
      }
    }
  },
  methods: {
    formatRM,
    categoryLabel(value) {
      return CATEGORIES.find(c => c.value === value)?.label || TIERS.find(t => t.value === value)?.label || value || '—'
    },
    categoryTone(value) {
      return CATEGORIES.find(c => c.value === value)?.tone || 'gray'
    },
    hasDiscount(pkg) {
      return pkg.discountEnabled && Number(pkg.discountMinPax) > 0 && Number(pkg.discountedPrice) >= 0
    },
    dishCount(pkg) {
      const id = idOf(pkg)
      return this.foods.filter(food => (food.packageIds || []).some(pkgId => idOf(pkgId) === id)).length
    },
    manageDishes(pkg) {
      this.selectedPackageForAdd = idOf(pkg)
      this.tab = 'dishes'
    },
    async reload() {
      const authStore = useAuthStore()
      if (!authStore.user?.id) return
      this.reloading = true
      await this.menuStore.fetchPackages(authStore.user.id)
      if (!this.menuStore.error) await this.menuStore.fetchFoods(authStore.user.id)
      this.reloading = false
      if (!this.menuStore.error) this.loaded = true
    },
    errorText(error, fallback) {
      return error?.response?.data?.message || fallback
    },
    setPreview(key, file) {
      if (this[key] && this[key].startsWith('blob:')) URL.revokeObjectURL(this[key])
      this[key] = file ? URL.createObjectURL(file) : ''
    },
    createDefaultPackageForm() {
      return {
        name: '',
        price: 0,
        description: '',
        minPax: 1,
        discountEnabled: false,
        discountMinPax: null,
        discountedPrice: null,
        isLumpSumPackage: false,
        category: 'basic',
        image: '',
        imageFile: null,
        waitersAvailable: false,
        waiterQuantity: 1,
        waiterFee: 0,
        venueAvailable: false,
        venueFee: 0,
        venues: [],
        mainDishLimit: 8,
        sideDishLimit: 5,
        beverageLimit: 3,
        dessertLimit: 3
      }
    },
    addVenue() {
      this.packageForm.venues.push({ name: '', location: '', image: '', imageFile: null });
    },
    removeVenue(index) {
      this.packageForm.venues.splice(index, 1);
    },
    onVenueImageChange(event, index) {
      const file = event.target.files?.[0] || null;
      this.packageForm.venues[index].imageFile = file;
    },
    openPackageModal() {
      this.editingPackage = null
      this.isSpecialPackageMode = false
      this.packageForm = this.createDefaultPackageForm()
      this.packageError = ''
      this.packagePreview = ''
      this.showAddPackage = true
    },
    openSpecialPackageModal() {
      this.editingPackage = null
      this.isSpecialPackageMode = true
      this.packageForm = {
        ...this.createDefaultPackageForm(),
        name: 'Special Lump Sum Package',
        description: 'One-set special package with fixed total price.',
        minPax: 1,
        isLumpSumPackage: true,
        category: 'premium',
        discountEnabled: false,
        discountMinPax: null,
        discountedPrice: null
      }
      this.packageError = ''
      this.packagePreview = ''
      this.showAddPackage = true
    },
    editPackage(pkg) {
      this.editingPackage = pkg
      this.isSpecialPackageMode = false
      this.packageForm = {
        ...pkg,
        image: pkg.image || '',
        imageFile: null,
        minPax: Number(pkg.minPax) > 0 ? Number(pkg.minPax) : (Number(pkg.maxPax) > 0 ? Number(pkg.maxPax) : 1),
        discountEnabled: !!pkg.discountEnabled,
        discountMinPax: Number(pkg.discountMinPax) > 0 ? Number(pkg.discountMinPax) : null,
        discountedPrice: Number(pkg.discountedPrice) >= 0 ? Number(pkg.discountedPrice) : null,
        isLumpSumPackage: !!pkg.isLumpSumPackage,
        waitersAvailable: !!pkg.waitersAvailable,
        waiterQuantity: Number(pkg.waiterQuantity) > 0 ? Number(pkg.waiterQuantity) : 1,
        waiterFee: Number(pkg.waiterFee) >= 0 ? Number(pkg.waiterFee) : 0,
        venueAvailable: !!pkg.venueAvailable,
        venueFee: Number(pkg.venueFee) >= 0 ? Number(pkg.venueFee) : 0,
        venues: Array.isArray(pkg.venues) ? pkg.venues.map(v => ({...v, imageFile: null})) : [],
        mainDishLimit: Number(pkg.mainDishLimit) > 0 ? Number(pkg.mainDishLimit) : 8,
        sideDishLimit: Number(pkg.sideDishLimit) > 0 ? Number(pkg.sideDishLimit) : 5,
        beverageLimit: Number(pkg.beverageLimit) > 0 ? Number(pkg.beverageLimit) : 3,
        dessertLimit: Number(pkg.dessertLimit) > 0 ? Number(pkg.dessertLimit) : 3
      }
      this.packageError = ''
      this.packagePreview = pkg.image ? this.resolveImageUrl(pkg.image) : ''
      this.showAddPackage = true
    },
    async deletePackage(pkg) {
      const id = pkg._id || pkg.id
      if (this.deleting[id]) return
      const ok = await this.confirm.ask({
        title: 'Delete this package?',
        message: `"${pkg.name}" will be removed from your shop and customers can no longer request it. This can't be undone.`,
        confirmLabel: 'Delete package',
        cancelLabel: 'Keep package',
        tone: 'danger'
      })
      if (!ok) return
      this.deleting = { ...this.deleting, [id]: true }
      try {
        await this.menuStore.deletePackage(id)
        this.toast.show(`Deleted "${pkg.name}".`, 'success')
      } catch (error) {
        this.toast.show(this.errorText(error, "We couldn't delete the package. Try again."), 'error')
      } finally {
        const { [id]: _done, ...rest } = this.deleting
        this.deleting = rest
      }
    },
    async savePackage() {
      if (this.savingPackage) return
      const menuStore = useMenuStore()
      const authStore = useAuthStore()
      this.packageError = ''
      if (!String(this.packageForm.name || '').trim()) {
        this.packageError = 'Give the package a name.'
        return
      }
      if (!(Number(this.packageForm.price) > 0)) {
        this.packageError = 'Enter a price above RM 0.'
        return
      }
      if (this.packageForm.venueAvailable && (this.packageForm.venues || []).some(v => !String(v.name || '').trim() && (v.location || v.imageFile))) {
        this.packageError = 'Give each venue a name, or remove it.'
        return
      }
      this.savingPackage = true
      try {
        const basePrice = Math.max(0, Number(this.packageForm.price) || 0)
        const minPax = Math.max(1, Number(this.packageForm.minPax) || 1)
        const hasDiscount = !!this.packageForm.discountEnabled
        const discountMinPax = hasDiscount
          ? Math.max(minPax, Number(this.packageForm.discountMinPax) || minPax)
          : null
        const discountedPrice = hasDiscount
          ? Math.max(0, Number(this.packageForm.discountedPrice))
          : null

        if (hasDiscount && !Number.isFinite(discountedPrice)) {
          this.packageError = 'Enter the lower price for big groups.'
          return
        }
        if (hasDiscount && discountedPrice >= basePrice) {
          this.packageError = 'The big-group price must be lower than the normal price per guest.'
          return
        }

        const processedVenues = [];
        if (this.packageForm.venueAvailable && this.packageForm.venues) {
          for (const v of this.packageForm.venues) {
            let uploadedPath = v.image || '';
            if (v.imageFile) {
              // 复用你原本写好的上传图片API
              uploadedPath = await this.uploadPackageImageFile(v.imageFile); 
            }
            if (v.name) { // 只有填了名字的才保存
              processedVenues.push({ name: v.name, location: v.location, image: uploadedPath });
            }
          }
        }

        const payload = {
          name: this.packageForm.name,
          price: basePrice,
          description: this.packageForm.description,
          minPax,
          discountEnabled: hasDiscount,
          discountMinPax,
          discountedPrice,
          isLumpSumPackage: this.isSpecialPackageMode || !!this.packageForm.isLumpSumPackage,
          category: this.packageForm.category,
          image: this.packageForm.image || null,
          waitersAvailable: !!this.packageForm.waitersAvailable,
          waiterQuantity: this.packageForm.waitersAvailable
            ? Math.max(1, Number(this.packageForm.waiterQuantity) || 1)
            : 0,
          waiterFee: this.packageForm.waitersAvailable
            ? Math.max(0, Number(this.packageForm.waiterFee) || 0)
            : 0,
          venueAvailable: !!this.packageForm.venueAvailable,
          venueFee: this.packageForm.venueAvailable
            ? Math.max(0, Number(this.packageForm.venueFee) || 0)
            : 0,
            venues: processedVenues,
          mainDishLimit: Math.max(1, Number(this.packageForm.mainDishLimit) || 8),
          sideDishLimit: Math.max(1, Number(this.packageForm.sideDishLimit) || 5),
          beverageLimit: Math.max(1, Number(this.packageForm.beverageLimit) || 3),
          dessertLimit: Math.max(1, Number(this.packageForm.dessertLimit) || 3)
        }

        if (this.packageForm.imageFile) {
          payload.image = await this.uploadPackageImageFile(this.packageForm.imageFile)
        }

        const isEdit = Boolean(this.editingPackage)
        if (isEdit) {
          await menuStore.updatePackage(this.editingPackage._id || this.editingPackage.id, payload)
        } else {
          await menuStore.addPackage({ ...payload, providerId: authStore.user.id })
        }
        this.toast.show(isEdit ? `Saved "${payload.name}".` : `"${payload.name}" is now on your shop.`, 'success')
        this.closePackageModal()
      } catch (error) {
        this.packageError = this.errorText(error, "We couldn't save the package. Try again.")
      } finally {
        this.savingPackage = false
      }
    },
    closePackageModal() {
      this.showAddPackage = false
      this.editingPackage = null
      this.isSpecialPackageMode = false
      this.packageForm = this.createDefaultPackageForm()
      this.packageError = ''
      this.setPreview('packagePreview', null)
      this.packageFileKey++
    },
    onPackageImageChange(event) {
      const file = event.target.files?.[0] || null
      this.packageForm.imageFile = file
      if (file) this.setPreview('packagePreview', file)
    },
    async uploadPackageImageFile(file) {
      if (!file) return ''
      const formData = new FormData()
      formData.append('image', file)
      const response = await menuAPI.uploadPackageImage(formData)
      return response?.data?.imagePath || ''
    },
    openEditFoodModal(food) {
        this.editingFood = food
        this.foodForm = { 
            name: food.name,
            category: food.category,
        image: food.image || '',
        imageFile: null,
            packageIds: (food.packageIds || []).map(idOf)
        }
        this.foodError = ''
        this.foodPreview = food.image ? this.resolveImageUrl(food.image) : ''
        this.showAddFood = true
    },
    closeFoodModal() {
        this.showAddFood = false
        this.editingFood = null
        this.foodForm = { name: '', category: 'main', image: '', imageFile: null, packageIds: [] }
        this.foodError = ''
        this.setPreview('foodPreview', null)
        this.foodFileKey++
    },
    onFoodImageChange(event) {
      const file = event.target.files?.[0] || null
      this.foodForm.imageFile = file
      if (file) this.setPreview('foodPreview', file)
    },
    onQuickFoodImageChange(event) {
      const file = event.target.files?.[0] || null
      this.newFood.imageFile = file
    },
    async uploadImageFile(file) {
      if (!file) return ''
      const formData = new FormData()
      formData.append('image', file)
      const response = await menuAPI.uploadFoodImage(formData)
      return response?.data?.imagePath || ''
    },
    async saveFood() {
        if (this.savingFood) return
        const menuStore = useMenuStore()
        this.foodError = ''
        if (!String(this.foodForm.name || '').trim()) {
          this.foodError = 'Give the dish a name.'
          return
        }
        if (!this.foodForm.packageIds.length) {
          this.foodError = 'Tick at least one package, or the dish will not show anywhere.'
          return
        }
        this.savingFood = true
        try {
            const payload = {
              name: this.foodForm.name,
              category: this.foodForm.category,
              packageIds: this.foodForm.packageIds,
              image: this.foodForm.image || null
            }
            if (this.foodForm.imageFile) {
              payload.image = await this.uploadImageFile(this.foodForm.imageFile)
            }
            if (this.editingFood) {
                await menuStore.updateFoodItem(this.editingFood._id || this.editingFood.id, payload)
            } else {
                await menuStore.addFoodItem(payload)
            }
            this.toast.show(`Saved "${payload.name}".`, 'success')
            this.closeFoodModal()
        } catch (error) {
            this.foodError = this.errorText(error, "We couldn't save the dish. Try again.")
        } finally {
            this.savingFood = false
        }
    },
    async toggleAvailability(food, event) {
      const id = food._id || food.id
      const available = event.target.checked
      this.toggling = { ...this.toggling, [id]: true }
      try {
        await this.menuStore.updateFoodAvailability(id, available)
        this.toast.show(available ? `"${food.name}" is back on the menu.` : `"${food.name}" is hidden from customers.`, 'success')
      } catch (error) {
        event.target.checked = !available
        this.toast.show(this.errorText(error, "That didn't save. Try again."), 'error')
      } finally {
        const { [id]: _done, ...rest } = this.toggling
        this.toggling = rest
      }
    },
    async deleteFood(food) {
      const id = food._id || food.id
      if (this.deleting[id]) return
      const ok = await this.confirm.ask({
        title: 'Remove this dish?',
        message: `"${food.name}" will be removed from every package it is in. To keep it for later, switch it off instead.`,
        confirmLabel: 'Remove dish',
        cancelLabel: 'Keep dish',
        tone: 'danger'
      })
      if (!ok) return
      this.deleting = { ...this.deleting, [id]: true }
      try {
        await this.menuStore.deleteFoodItem(id)
        this.toast.show(`Removed "${food.name}".`, 'success')
      } catch (error) {
        this.toast.show(this.errorText(error, "We couldn't remove the dish. Try again."), 'error')
      } finally {
        const { [id]: _done, ...rest } = this.deleting
        this.deleting = rest
      }
    },
    async saveNewFood() {
      if (this.adding || !this.newFood.name || !this.newFood.category || !this.selectedPackageForAdd) return
      this.adding = true

      const menuStore = useMenuStore()
      const authStore = useAuthStore()
      
      try {
        let imagePath = this.newFood.image || null
        if (this.newFood.imageFile) {
          imagePath = await this.uploadImageFile(this.newFood.imageFile)
        }

        await menuStore.addFoodItem({
          name: this.newFood.name,
          category: this.newFood.category,
          image: imagePath,
          available: true,
          packageIds: [this.selectedPackageForAdd],
          providerId: authStore.user.id
        })
        
        this.toast.show(`Added "${this.newFood.name}" to ${this.selectedPackageName}.`, 'success')
        this.newFood = { name: '', category: this.newFood.category, image: '', imageFile: null, available: true }
        this.quickFileKey++
      } catch (error) {
        this.toast.show(this.errorText(error, "We couldn't add the dish. Try again."), 'error')
      } finally {
        this.adding = false
      }
    },
    resolveImageUrl(imagePath) {
      if (!imagePath) return ''
      if (imagePath.startsWith('http') || imagePath.startsWith('data:')) {
        return imagePath
      }
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
      const hostBase = apiUrl.replace(/\/api\/?$/, '')
      let normalizedPath = imagePath.startsWith('/') ? imagePath : `/${imagePath}`
      if (normalizedPath.startsWith('/uploads/')) {
        normalizedPath = `/api${normalizedPath}`
      }
      return `${hostBase}${normalizedPath}`
    }
  },
  async mounted() {
    await this.reload()
  },
  beforeUnmount() {
    this.setPreview('packagePreview', null)
    this.setPreview('foodPreview', null)
  }
}
</script>

<style scoped>
.menu__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 20px;
}

/* Package cards */
.pkg {
  display: flex;
  flex-direction: column;
}

.pkg__media {
  position: relative;
  aspect-ratio: 16 / 9;
  background: var(--cf-green-50);
}

.pkg__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pkg__placeholder {
  display: grid;
  height: 100%;
  place-items: center;
  color: var(--cf-green-600);
}

.pkg__tags {
  position: absolute;
  top: 12px;
  left: 12px;
  display: flex;
  gap: 6px;
}

.pkg__body {
  display: grid;
  flex: 1;
  align-content: start;
  gap: 6px;
  padding: 18px 20px 12px;
}

.pkg__name {
  color: var(--cf-ink);
  font-size: var(--cf-text-lg);
  font-weight: 700;
  overflow-wrap: anywhere;
}

.pkg__price {
  color: var(--cf-green-700);
  font-size: var(--cf-text-xl);
  font-weight: 800;
}

.pkg__unit {
  color: var(--cf-muted);
  font-size: var(--cf-text-sm);
  font-weight: 500;
}

.pkg__line {
  font-size: var(--cf-text-sm);
}

.pkg__deal {
  justify-self: start;
  padding: 2px 8px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-green-50);
  color: var(--cf-green-700);
  font-size: var(--cf-text-xs);
  font-weight: 600;
}

.pkg__desc {
  display: -webkit-box;
  overflow: hidden;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow-wrap: anywhere;
}

.pkg__facts {
  display: grid;
  gap: 4px;
  margin-top: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--cf-border-soft);
  font-size: var(--cf-text-xs);
}

.pkg__facts div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.pkg__facts dt {
  color: var(--cf-muted);
}

.pkg__facts dd {
  margin: 0;
  color: var(--cf-ink);
  font-weight: 600;
  text-align: right;
}

.pkg__actions {
  display: flex;
  gap: 8px;
  padding: 12px 20px 18px;
}

.pkg__actions > :last-child {
  margin-left: auto;
}

.pkg__delete {
  color: var(--cf-danger);
}

/* Dishes */
.dishes__controls {
  display: grid;
  gap: 20px;
  margin-bottom: 20px;
}

.dishes__filters {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
}

.dishes__add {
  padding-top: 18px;
  border-top: 1px solid var(--cf-border-soft);
}

.dishes__add-title {
  margin-bottom: 10px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.dishes__add-row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1.4fr) auto;
  gap: 12px;
  align-items: end;
}

.dish {
  display: flex;
  align-items: center;
  gap: 12px;
}

.dish__img {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: var(--cf-radius-sm);
  object-fit: cover;
}

.dish__img--empty {
  display: grid;
  place-items: center;
  background: var(--cf-surface);
  color: var(--cf-muted);
}

.dish__actions {
  min-width: 0;
  flex-direction: row;
  justify-content: flex-end;
}

.switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}

.switch input {
  position: absolute;
  width: 40px;
  height: 22px;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.switch__track {
  position: relative;
  width: 40px;
  height: 22px;
  border-radius: var(--cf-radius-pill);
  background: var(--cf-border);
  transition: background 0.15s var(--cf-ease);
}

.switch__track::after {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--cf-white);
  box-shadow: var(--cf-shadow-sm);
  content: '';
  transition: transform 0.15s var(--cf-ease);
}

.switch input:checked + .switch__track {
  background: var(--cf-green-600);
}

.switch input:checked + .switch__track::after {
  transform: translateX(18px);
}

.switch input:focus-visible + .switch__track {
  box-shadow: var(--cf-focus);
}

.switch input:disabled + .switch__track {
  opacity: 0.6;
}

.switch__text {
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

/* Forms */
.menu__form {
  display: grid;
  gap: 18px;
}

.menu__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.menu__limits {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.menu__group {
  display: grid;
  gap: 12px;
  min-width: 0;
  margin: 0;
  padding: 16px;
  border: 1px solid var(--cf-border-soft);
  border-radius: var(--cf-radius);
}

.menu__group legend {
  padding: 0 6px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.menu__check {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.menu__check input {
  width: 18px;
  height: 18px;
  accent-color: var(--cf-green-600);
}

.menu__photo {
  display: flex;
  align-items: center;
  gap: 12px;
}

.menu__thumb {
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  border-radius: var(--cf-radius-sm);
  object-fit: cover;
}

.menu__file {
  width: 100%;
  min-width: 0;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
}

.menu__file::file-selector-button {
  margin-right: 10px;
  padding: 8px 12px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  background: var(--cf-white);
  color: var(--cf-ink);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.menu__file:focus-visible {
  outline: none;
  border-radius: var(--cf-radius-sm);
  box-shadow: var(--cf-focus);
}

.venue {
  display: grid;
  gap: 10px;
  padding: 12px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
}

.venue__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: 10px;
}

.venue__file {
  flex: 1;
  min-width: 200px;
}

.menu__error {
  flex-basis: 100%;
  margin: 0;
}

@media (max-width: 900px) {
  .dishes__filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dishes__add-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .dishes__filters,
  .dishes__add-row,
  .menu__row {
    grid-template-columns: 1fr;
  }

  .menu__limits {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .menu__grid {
    grid-template-columns: 1fr;
  }
}
</style>
