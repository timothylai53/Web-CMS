<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Inventory</h1>
        <p class="pp-sub">Ingredients and equipment in your kitchen, with alerts when stock runs low or food is about to expire.</p>
      </div>
      <div class="pp-actions">
        <UiButton @click="openAddModal(activeTab === 'equipment' ? 'equipment' : 'consumable')"><UiIcon name="plus" :size="16" /> Add item</UiButton>
      </div>
    </header>

    <UiEmptyState
      v-if="loadError && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load your inventory"
      :message="loadError"
    >
      <UiButton :loading="loading" @click="reload">Retry</UiButton>
    </UiEmptyState>

    <template v-else>
      <div class="pp-stats">
        <div class="pp-stat">
          <p class="pp-stat__label">Ingredients</p>
          <p class="pp-stat__value">{{ loaded ? statistics.consumablesCount || 0 : '–' }}</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">Equipment</p>
          <p class="pp-stat__value">{{ loaded ? statistics.equipmentCount || 0 : '–' }}</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">Low stock</p>
          <p class="pp-stat__value">{{ loaded ? statistics.lowStockCount || 0 : '–' }}</p>
          <p class="pp-stat__hint">{{ loaded && statistics.expiringSoonCount ? `${statistics.expiringSoonCount} expiring soon` : '' }}</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">Ingredient value</p>
          <p class="pp-stat__value">{{ loaded ? formatRM(statistics.totalValue || 0) : '–' }}</p>
        </div>
      </div>

      <UiTabs v-model="activeTab" :tabs="tabs" label="Inventory sections" />

      <!-- Ingredients and equipment lists -->
      <template v-if="activeTab === 'raw-materials' || activeTab === 'equipment'">
        <div class="pp-toolbar inv__toolbar">
          <label class="pp-search">
            <span class="cf-sr-only">Search {{ activeTab === 'equipment' ? 'equipment' : 'ingredients' }}</span>
            <UiIcon name="search" :size="16" />
            <input v-model.trim="searchQuery" type="search" :placeholder="activeTab === 'equipment' ? 'Search equipment' : 'Search ingredients'" />
          </label>
          <UiSelect v-model="filterCategory" class="inv__filter" label="Category" :options="[{ value: '', label: 'All categories' }, ...categoryOptions(activeTab === 'equipment' ? 'equipment' : 'consumable')]" />
        </div>

        <div v-if="!loaded" class="pp-table-card inv__loading">
          <UiSkeleton v-for="n in 4" :key="n" height="48px" />
        </div>

        <!-- Ingredients -->
        <template v-else-if="activeTab === 'raw-materials'">
          <UiEmptyState
            v-if="!filteredConsumables.length"
            icon="box"
            :title="searchQuery || filterCategory ? 'No ingredients match' : 'No ingredients yet'"
            :message="searchQuery || filterCategory ? 'Try another name or category.' : 'Add what you keep in stock, like rice, oil or chicken, to get low-stock and expiry alerts.'"
          />
          <div v-else v-fit-table class="pp-table-card">
            <table class="pp-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Category</th>
                  <th scope="col" class="pp-num">In stock</th>
                  <th scope="col" class="pp-num">Value</th>
                  <th scope="col">Expires</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span class="cf-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in filteredConsumables" :key="item._id">
                  <td data-label="Item">
                    <div>
                      <p class="pp-strong">{{ item.itemName }}</p>
                      <p v-if="item.description" class="pp-muted inv__desc">{{ item.description }}</p>
                    </div>
                  </td>
                  <td data-label="Category">{{ item.category }}</td>
                  <td data-label="In stock" class="pp-num pp-strong pp-nowrap">{{ item.quantity }} {{ unitLabel(item.unit) }}</td>
                  <td data-label="Value" class="pp-num pp-nowrap">{{ formatRM((item.quantity || 0) * (item.costPerUnit || 0)) }}</td>
                  <td data-label="Expires" class="pp-nowrap">{{ item.expirationDate ? formatDate(item.expirationDate) : '—' }}</td>
                  <td data-label="Status"><UiBadge :tone="statusInfo(getItemStatus(item)).tone">{{ statusInfo(getItemStatus(item)).label }}</UiBadge></td>
                  <td data-label="">
                    <div class="pp-row-actions inv__actions">
                      <UiButton size="sm" variant="secondary" @click="adjustStock(item)">Adjust stock</UiButton>
                      <UiButton size="sm" variant="ghost" @click="editItem(item)">Edit</UiButton>
                      <UiButton size="sm" variant="ghost" class="inv__danger" :loading="deleting[item._id]" :aria-label="`Delete ${item.itemName}`" @click="deleteItem(item)"><UiIcon name="trash" :size="14" /></UiButton>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <!-- Equipment -->
        <template v-else>
          <UiEmptyState
            v-if="!filteredEquipment.length"
            icon="box"
            :title="searchQuery || filterCategory ? 'No equipment matches' : 'No equipment yet'"
            :message="searchQuery || filterCategory ? 'Try another name or category.' : 'Add chafing dishes, tables, linens and the rest so pack lists can check them out.'"
          />
          <div v-else v-fit-table class="pp-table-card">
            <table class="pp-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Category</th>
                  <th scope="col" class="pp-num">Owned</th>
                  <th scope="col" class="pp-num">Available</th>
                  <th scope="col" class="pp-num">At events</th>
                  <th scope="col" class="pp-num">Damaged</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span class="cf-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in filteredEquipment" :key="item._id">
                  <td data-label="Item">
                    <div>
                      <p class="pp-strong">{{ item.itemName }}</p>
                      <p v-if="item.description" class="pp-muted inv__desc">{{ item.description }}</p>
                    </div>
                  </td>
                  <td data-label="Category">{{ item.category }}</td>
                  <td data-label="Owned" class="pp-num pp-strong">{{ item.totalQuantity || 0 }}</td>
                  <td data-label="Available" class="pp-num">{{ item.availableQuantity || 0 }}</td>
                  <td data-label="At events" class="pp-num">{{ item.inUseQuantity || 0 }}</td>
                  <td data-label="Damaged" class="pp-num">{{ item.damagedQuantity || 0 }}</td>
                  <td data-label="Status"><UiBadge :tone="statusInfo(item.status).tone">{{ statusInfo(item.status).label }}</UiBadge></td>
                  <td data-label="">
                    <div class="pp-row-actions inv__actions">
                      <UiButton size="sm" variant="secondary" @click="editItem(item)">Edit</UiButton>
                      <UiButton size="sm" variant="ghost" class="inv__danger" :loading="deleting[item._id]" :aria-label="`Delete ${item.itemName}`" @click="deleteItem(item)"><UiIcon name="trash" :size="14" /></UiButton>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <!-- Quick add several rows -->
        <UiCard v-if="loaded" class="quick">
          <div class="quick__head">
            <div>
              <h2 class="pp-section-title quick__title">Add several {{ activeTab === 'equipment' ? 'pieces of equipment' : 'ingredients' }} at once</h2>
              <p class="pp-muted quick__sub">Fill a row per item, then save them together.</p>
            </div>
            <div class="quick__btns">
              <UiButton size="sm" variant="secondary" @click="addBulkRow(bulkType)"><UiIcon name="plus" :size="14" /> Add row</UiButton>
              <UiButton size="sm" :loading="saving && savingBulk === bulkType" :disabled="!bulkRows.length" @click="saveBulkItems(bulkType)">
                Save {{ bulkRows.length || '' }} {{ bulkRows.length === 1 ? 'item' : 'items' }}
              </UiButton>
            </div>
          </div>

          <p v-if="!bulkRows.length" class="pp-muted quick__empty">No rows yet. Press "Add row" to start.</p>

          <div v-else class="quick__rows">
            <div v-for="(row, index) in bulkRows" :key="`${bulkType}-${index}`" :class="['quick__row', `quick__row--${bulkType}`, { 'quick__row--error': row.hasError }]">
              <label class="quick__cell quick__cell--name">
                <span class="quick__label">Name</span>
                <input v-model="row.itemName" type="text" class="cf-field__control" :aria-invalid="row.errors?.itemName ? 'true' : undefined" :placeholder="bulkType === 'equipment' ? 'e.g. Chafing dish' : 'e.g. Basmati rice'" />
              </label>
              <label class="quick__cell">
                <span class="quick__label">Category</span>
                <select v-model="row.category" class="cf-field__control" :aria-invalid="row.errors?.category ? 'true' : undefined">
                  <option value="">Choose…</option>
                  <option v-for="option in categoryOptions(bulkType)" :key="option.value" :value="option.value">{{ option.label }}</option>
                </select>
              </label>
              <template v-if="bulkType === 'consumable'">
                <label class="quick__cell">
                  <span class="quick__label">Quantity</span>
                  <input v-model.number="row.quantity" type="number" min="0" step="0.01" class="cf-field__control" :aria-invalid="row.errors?.quantity ? 'true' : undefined" />
                </label>
                <label class="quick__cell">
                  <span class="quick__label">Unit</span>
                  <select v-model="row.unit" class="cf-field__control" :aria-invalid="row.errors?.unit ? 'true' : undefined">
                    <option v-for="option in unitOptions" :key="option.value" :value="option.value">{{ option.short }}</option>
                  </select>
                </label>
                <label class="quick__cell">
                  <span class="quick__label">Total paid (RM)</span>
                  <input v-model.number="row.totalPrice" type="number" min="0" step="0.01" class="cf-field__control" />
                </label>
                <label class="quick__cell">
                  <span class="quick__label">Expires</span>
                  <input v-model="row.expirationDate" type="date" class="cf-field__control" />
                </label>
              </template>
              <template v-else>
                <label class="quick__cell">
                  <span class="quick__label">Owned</span>
                  <input v-model.number="row.totalQuantity" type="number" min="1" step="1" class="cf-field__control" :aria-invalid="row.errors?.totalQuantity ? 'true' : undefined" />
                </label>
                <label class="quick__cell">
                  <span class="quick__label">Available</span>
                  <input v-model.number="row.availableQuantity" type="number" min="0" step="1" class="cf-field__control" />
                </label>
                <label class="quick__cell quick__cell--wide">
                  <span class="quick__label">Notes</span>
                  <input v-model="row.description" type="text" class="cf-field__control" placeholder="Optional" />
                </label>
              </template>
              <button type="button" class="quick__remove" :aria-label="`Remove row ${index + 1}`" @click="removeBulkRow(bulkType, index)">
                <UiIcon name="x" :size="16" />
              </button>
              <p v-if="row.hasError" class="quick__error">{{ Object.values(row.errors).join(' · ') }}</p>
            </div>
          </div>
          <p v-if="bulkError" class="cf-alert cf-alert--error quick__alert" role="alert">{{ bulkError }}</p>
        </UiCard>
      </template>

      <!-- Low stock -->
      <template v-else-if="activeTab === 'low-stock'">
        <div v-if="!loaded" class="alerts"><UiSkeleton v-for="n in 3" :key="n" height="130px" /></div>
        <UiEmptyState v-else-if="!lowStockItems.length" icon="check" title="Nothing is running low" message="Items show up here when they reach their low-stock level." />
        <div v-else class="alerts">
          <UiCard v-for="item in lowStockItems" :key="item._id" class="alert-card alert-card--amber">
            <div class="alert-card__top">
              <p class="pp-strong">{{ item.itemName }}</p>
              <UiBadge tone="gray">{{ item.category }}</UiBadge>
            </div>
            <dl class="alert-card__facts">
              <div><dt>In stock</dt><dd>{{ item.itemType === 'consumable' ? item.quantity : item.availableQuantity }} {{ item.itemType === 'consumable' ? unitLabel(item.unit) : 'available' }}</dd></div>
              <div><dt>Alert at</dt><dd>{{ item.lowStockThreshold || item.reorderPoint || (item.itemType === 'consumable' ? 10 : 5) }} or less</dd></div>
            </dl>
            <UiButton v-if="item.itemType === 'consumable'" size="sm" block @click="adjustStock(item)">Restock</UiButton>
            <UiButton v-else size="sm" variant="secondary" block @click="editItem(item)">Update count</UiButton>
          </UiCard>
        </div>
      </template>

      <!-- Expiring -->
      <template v-else>
        <div v-if="!loaded" class="alerts"><UiSkeleton v-for="n in 3" :key="n" height="130px" /></div>
        <UiEmptyState v-else-if="!expiringItems.length" icon="check" title="Nothing is about to expire" message="Ingredients show up here a few days before their expiry date." />
        <div v-else class="alerts">
          <UiCard v-for="item in expiringItems" :key="item._id" class="alert-card alert-card--red">
            <div class="alert-card__top">
              <p class="pp-strong">{{ item.itemName }}</p>
              <UiBadge tone="red">{{ expiryText(item) }}</UiBadge>
            </div>
            <dl class="alert-card__facts">
              <div><dt>Expires</dt><dd>{{ formatDate(item.expirationDate) }}</dd></div>
              <div><dt>Value at risk</dt><dd>{{ formatRM((item.quantity || 0) * (item.costPerUnit || 0)) }}</dd></div>
            </dl>
            <UiButton size="sm" variant="secondary" block @click="adjustStock(item)">Use up or write off</UiButton>
          </UiCard>
        </div>
      </template>
    </template>

    <!-- Add / edit item -->
    <UiModal :open="showAddItemModal" :title="editingItem ? 'Edit item' : 'Add an item'" width="640px" @close="closeModal">
      <form id="itemForm" class="inv-form" novalidate @submit.prevent="saveItem">
        <fieldset v-if="!editingItem" class="inv-form__types">
          <legend class="cf-sr-only">Type of item</legend>
          <label :class="['inv-type', { 'inv-type--on': itemForm.itemType === 'consumable' }]">
            <input v-model="itemForm.itemType" type="radio" value="consumable" @change="itemForm.category = ''" />
            <UiIcon name="box" :size="20" />
            <span><strong>Ingredient</strong><small>Food and things you use up</small></span>
          </label>
          <label :class="['inv-type', { 'inv-type--on': itemForm.itemType === 'equipment' }]">
            <input v-model="itemForm.itemType" type="radio" value="equipment" @change="itemForm.category = ''" />
            <UiIcon name="truck" :size="20" />
            <span><strong>Equipment</strong><small>Things you take to events and bring back</small></span>
          </label>
        </fieldset>

        <UiInput v-model="itemForm.itemName" label="Name" :placeholder="itemForm.itemType === 'equipment' ? 'e.g. Chafing dish' : 'e.g. Premium basmati rice'" />
        <UiSelect v-model="itemForm.category" label="Category" placeholder="Choose a category" :options="categoryOptions(itemForm.itemType)" />

        <template v-if="itemForm.itemType === 'consumable'">
          <div class="inv-form__row">
            <UiInput v-model.number="itemForm.quantity" type="number" min="0" step="0.01" label="Quantity in stock" />
            <UiSelect v-model="itemForm.unit" label="Unit" :options="unitOptions" />
          </div>
          <div class="inv-form__row">
            <UiInput v-model.number="itemForm.totalPrice" type="number" min="0" step="0.01" label="Total value (RM)" hint="What this stock cost you." />
            <UiInput v-model.number="itemForm.lowStockThreshold" type="number" min="0" :label="`Low-stock alert at (${unitLabel(itemForm.unit)})`" />
          </div>
          <div class="inv-form__row">
            <UiInput v-model="itemForm.expirationDate" type="date" label="Expiry date (optional)" />
            <UiInput v-model.number="itemForm.daysBeforeExpiryAlert" type="number" min="1" label="Warn me this many days before" />
          </div>
        </template>

        <template v-else>
          <div class="inv-form__row">
            <UiInput v-model.number="itemForm.totalQuantity" type="number" min="0" step="1" label="Number owned" />
            <UiInput v-model.number="itemForm.lowStockThreshold" type="number" min="0" label="Alert when available drops to" />
          </div>
          <p v-if="editingItem" class="pp-muted inv-form__note">Available now: {{ itemForm.availableQuantity || 0 }} (worked out from pack lists).</p>
        </template>

        <UiTextarea v-model="itemForm.description" label="Notes (optional)" :rows="2" placeholder="Storage instructions, supplier, anything useful" />
      </form>
      <template #footer>
        <p v-if="formError" class="cf-alert cf-alert--error inv-form__error" role="alert">{{ formError }}</p>
        <UiButton variant="secondary" @click="closeModal">Cancel</UiButton>
        <UiButton type="submit" form="itemForm" :loading="saving">{{ editingItem ? 'Save changes' : 'Add to inventory' }}</UiButton>
      </template>
    </UiModal>

    <!-- Adjust stock -->
    <UiModal :open="Boolean(adjustingItem)" title="Adjust stock" width="480px" @close="closeAdjust">
      <form v-if="adjustingItem" id="adjustForm" class="inv-form" novalidate @submit.prevent="confirmStockAdjustment">
        <p class="pp-strong">{{ adjustingItem.itemName }}</p>
        <div class="adjust__preview">
          <div><span class="pp-muted">Now</span><strong>{{ adjustingItem.quantity }} {{ unitLabel(adjustingItem.unit) }}</strong></div>
          <UiIcon name="chevron-right" :size="18" />
          <div><span class="pp-muted">After</span><strong class="adjust__new">{{ calculateNewStock() }} {{ unitLabel(adjustingItem.unit) }}</strong></div>
        </div>
        <div class="adjust__modes" role="radiogroup" aria-label="What happened">
          <button v-for="mode in adjustModes" :key="mode.value" type="button" role="radio" :aria-checked="stockAdjustment.type === mode.value ? 'true' : 'false'" :class="['adjust__mode', { 'adjust__mode--on': stockAdjustment.type === mode.value }]" @click="stockAdjustment.type = mode.value">
            {{ mode.label }}
          </button>
        </div>
        <UiInput v-model.number="stockAdjustment.quantity" type="number" min="0" step="0.01" :label="stockAdjustment.type === 'set' ? `Counted quantity (${unitLabel(adjustingItem.unit)})` : `Amount (${unitLabel(adjustingItem.unit)})`" />
        <UiTextarea v-model="stockAdjustment.reason" label="Reason (optional)" :rows="2" placeholder="e.g. Weekly delivery from supplier" />
      </form>
      <template #footer>
        <p v-if="adjustError" class="cf-alert cf-alert--error inv-form__error" role="alert">{{ adjustError }}</p>
        <UiButton variant="secondary" @click="closeAdjust">Cancel</UiButton>
        <UiButton type="submit" form="adjustForm" :loading="saving">Save stock</UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script>
import { ref, computed, onMounted, watch } from 'vue';
import axios from 'axios';
import { useToastStore } from '@/stores/toast';
import { useConfirmStore } from '@/stores/confirm.js';
import { formatDate, formatRM } from '@/utils/format.js';
import UiBadge from '@/components/ui/UiBadge.vue';
import UiButton from '@/components/ui/UiButton.vue';
import UiCard from '@/components/ui/UiCard.vue';
import UiEmptyState from '@/components/ui/UiEmptyState.vue';
import UiIcon from '@/components/ui/UiIcon.vue';
import UiInput from '@/components/ui/UiInput.vue';
import UiModal from '@/components/ui/UiModal.vue';
import UiSelect from '@/components/ui/UiSelect.vue';
import UiSkeleton from '@/components/ui/UiSkeleton.vue';
import UiTabs from '@/components/ui/UiTabs.vue';
import UiTextarea from '@/components/ui/UiTextarea.vue';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const CATEGORIES = {
  consumable: ['Dry Goods', 'Chilled', 'Frozen', 'Fresh Produce', 'Spices & Condiments', 'Beverages'],
  equipment: ['Cooking Equipment', 'Serving Ware', 'Dining Sets', 'Linens', 'Transport Equipment', 'Other Equipment']
};
const UNITS = [
  { value: 'kg', label: 'Kilogram (kg)', short: 'kg' },
  { value: 'g', label: 'Gram (g)', short: 'g' },
  { value: 'liter', label: 'Litre (L)', short: 'L' },
  { value: 'ml', label: 'Millilitre (ml)', short: 'ml' },
  { value: 'pieces', label: 'Pieces (pcs)', short: 'pcs' },
  { value: 'boxes', label: 'Boxes', short: 'box' },
  { value: 'bags', label: 'Bags', short: 'bag' }
];
const STATUS = {
  active: { label: 'In stock', tone: 'green' },
  'low-stock': { label: 'Low stock', tone: 'amber' },
  'out-of-stock': { label: 'Out of stock', tone: 'red' },
  'expiring-soon': { label: 'Expiring soon', tone: 'amber' },
  expired: { label: 'Expired', tone: 'red' },
  inactive: { label: 'Inactive', tone: 'gray' }
};
const errorText = (error, fallback) => error?.response?.data?.message || fallback;

export default {
  name: 'CateringProviderInventory',
  components: { UiBadge, UiButton, UiCard, UiEmptyState, UiIcon, UiInput, UiModal, UiSelect, UiSkeleton, UiTabs, UiTextarea },
  setup() {
    const toast = useToastStore();
    const confirmStore = useConfirmStore();
    const loaded = ref(false);
    const loadError = ref('');
    const formError = ref('');
    const adjustError = ref('');
    const bulkErrors = ref({ consumable: '', equipment: '' });
    const savingBulk = ref('');
    // itemId -> true while its delete request runs
    const deleting = ref({});
    const activeTab = ref('raw-materials');
    const loading = ref(false);
    const saving = ref(false);
    const searchQuery = ref('');
    const filterCategory = ref('');

    const items = ref([]);
    const lowStockItems = ref([]);
    const expiringItems = ref([]);
    const statistics = ref({});

    const showAddItemModal = ref(false);
    const editingItem = ref(null);
    const adjustingItem = ref(null);

    // Bulk Add - Inline tables (always visible)
    const bulkConsumables = ref([]);
    const bulkEquipment = ref([]);

    // Keep modal for backward compatibility (if needed)
    const showBulkAddModal = ref(false);
    const bulkItemType = ref('consumable');
    const bulkItems = ref([]);

    const getAuthHeaders = () => {
      const token = sessionStorage.getItem('token') || localStorage.getItem('token');
      return token ? { Authorization: `Bearer ${token}` } : {};
    };

    const itemForm = ref({
      itemType: 'consumable',
      itemName: '',
      category: '',
      description: '',
      quantity: 0,
      unit: 'kg',
      totalPrice: 0, // 👈 修复这里：原本是 costPerUnit
      lowStockThreshold: 10,
      expirationDate: '',
      daysBeforeExpiryAlert: 7,
      totalQuantity: 0,
      availableQuantity: 0
    });

    const stockAdjustment = ref({
      type: 'add',
      quantity: 0,
      reason: ''
    });

    const tabs = computed(() => [
      { value: 'raw-materials', label: 'Ingredients', count: statistics.value.consumablesCount || 0 },
      { value: 'equipment', label: 'Equipment', count: statistics.value.equipmentCount || 0 },
      { value: 'low-stock', label: 'Low stock', count: statistics.value.lowStockCount || 0 },
      { value: 'expiring', label: 'Expiring soon', count: statistics.value.expiringSoonCount || 0 }
    ]);

    const bulkType = computed(() => (activeTab.value === 'equipment' ? 'equipment' : 'consumable'));
    const bulkRows = computed(() => (bulkType.value === 'equipment' ? bulkEquipment.value : bulkConsumables.value));
    const bulkError = computed(() => bulkErrors.value[bulkType.value]);

    // The category filter belongs to one list; clear it when switching lists.
    watch(activeTab, () => { filterCategory.value = ''; });

    const filteredConsumables = computed(() => {
      let result = items.value.filter(item => item.itemType === 'consumable');

      if (searchQuery.value) {
        const query = searchQuery.value.toLowerCase();
        result = result.filter(item =>
          String(item.itemName || '').toLowerCase().includes(query) ||
          String(item.category || '').toLowerCase().includes(query)
        );
      }

      if (filterCategory.value) {
        result = result.filter(item => item.category === filterCategory.value);
      }

      return result;
    });

    const filteredEquipment = computed(() => {
      let result = items.value.filter(item => item.itemType === 'equipment');

      if (searchQuery.value) {
        const query = searchQuery.value.toLowerCase();
        result = result.filter(item =>
          String(item.itemName || '').toLowerCase().includes(query) ||
          String(item.category || '').toLowerCase().includes(query)
        );
      }

      if (filterCategory.value) {
        result = result.filter(item => item.category === filterCategory.value);
      }

      return result;
    });

    const loadStatistics = async () => {
      try {
        const response = await axios.get(API_URL + '/inventory/statistics', {
          headers: getAuthHeaders()
        });
        statistics.value = response.data;
      } catch (error) {
        console.error('Error loading statistics:', error);
      }
    };

    const loadItems = async () => {
      loading.value = true;
      try {
        const response = await axios.get(API_URL + '/inventory/items', { headers: getAuthHeaders() });
        items.value = response.data;
        loadError.value = '';
        loaded.value = true;
      } catch (error) {
        console.error('Error loading items:', error);
        loadError.value = errorText(error, "Check your connection and try again.");
        if (loaded.value) toast.show("We couldn't refresh your inventory.", 'error');
      } finally {
        loading.value = false;
      }
    };

    const refreshAll = () => Promise.all([loadItems(), loadStatistics(), loadLowStockAlerts(), loadExpiringItems()]);
    const reload = () => refreshAll();

    const loadLowStockAlerts = async () => {
      try {
        const response = await axios.get(API_URL + '/inventory/alerts/low-stock', {
          headers: getAuthHeaders()
        });
        lowStockItems.value = response.data;
      } catch (error) {
        console.error('Error loading low stock alerts:', error);
      }
    };

    const loadExpiringItems = async () => {
      try {
        const response = await axios.get(API_URL + '/inventory/alerts/expiring', {
          headers: getAuthHeaders()
        });
        expiringItems.value = response.data;
      } catch (error) {
        console.error('Error loading expiring items:', error);
      }
    };

    const saveItem = async () => {
      if (saving.value) return;
      formError.value = '';
      const form = itemForm.value;
      if (!String(form.itemName || '').trim()) {
        formError.value = 'Give the item a name.';
        return;
      }
      if (!form.category) {
        formError.value = 'Choose a category.';
        return;
      }
      if (form.itemType === 'consumable' && !(Number(form.quantity) >= 0)) {
        formError.value = 'Quantity cannot be negative.';
        return;
      }
      if (form.itemType === 'equipment' && !(Number(form.totalQuantity) >= 0)) {
        formError.value = 'Number owned cannot be negative.';
        return;
      }
      saving.value = true;
      try {
        // Prepare the data to send
        const itemData = { ...itemForm.value };

        // If it's a consumable and has totalPrice, calculate costPerUnit
        if (itemData.itemType === 'consumable' && itemData.totalPrice !== undefined) {
          itemData.costPerUnit = itemData.quantity > 0 ? itemData.totalPrice / itemData.quantity : 0;
          delete itemData.totalPrice;
        }

        // Map the new UI threshold to the backend's expected reorder field
        if (itemData.itemType === 'consumable') {
          itemData.reorderPoint = itemData.lowStockThreshold || 10;
          itemData.reorderQuantity = 0;
        } else if (itemData.itemType === 'equipment') {
          itemData.reorderPoint = itemData.lowStockThreshold || 5;
        }

     if (editingItem.value) {
          // Update
          const response = await axios.put(API_URL + `/inventory/items/${editingItem.value._id}`, itemData, { headers: getAuthHeaders() });

         const index = items.value.findIndex(i => i._id === editingItem.value._id);
          if (index !== -1) {
             items.value.splice(index, 1, response.data);
          }
          toast.show(`Saved "${itemData.itemName}".`, 'success');
        } else {
          // Create
          await axios.post(API_URL + '/inventory/items', itemData, { headers: getAuthHeaders() });
          toast.show(`Added "${itemData.itemName}" to your inventory.`, 'success');
        }

        closeModal();
        await refreshAll();
      } catch (error) {
        console.error('Error saving item:', error);
        formError.value = errorText(error, "We couldn't save the item. Try again.");
      } finally {
        saving.value = false;
      }
    };


    // Bulk Add Methods
    const addBulkRow = (type = 'consumable') => {
      const newRow = {
        itemType: type,
        itemName: '',
        category: '',
        description: '',
        supplier: '',
        storageLocation: '',
        errors: {}
      };

      if (type === 'consumable') {
        Object.assign(newRow, {
          quantity: 0,
          unit: 'kg',
          totalPrice: 0,
          expirationDate: '',
          daysBeforeExpiryAlert: 7
        });
        bulkConsumables.value.push(newRow);
      } else {
        Object.assign(newRow, {
          totalQuantity: 1,
          availableQuantity: 1
        });
        bulkEquipment.value.push(newRow);
      }
    };

    const removeBulkRow = (type, index) => {
      const targetArray = type === 'consumable' ? bulkConsumables : bulkEquipment;
      targetArray.value.splice(index, 1);
    };

    const validateBulkRow = (row) => {
      const errors = {};

      if (!row.itemName || row.itemName.trim() === '') {
        errors.itemName = 'Item name is required';
      }

      if (!row.category) {
        errors.category = 'Category is required';
      }

      if (row.itemType === 'consumable') {
        if (!row.quantity || row.quantity <= 0) {
          errors.quantity = 'Quantity must be greater than 0';
        }
        if (!row.unit) {
          errors.unit = 'Unit is required';
        }
      } else {
        if (!row.totalQuantity || row.totalQuantity < 1) {
          errors.totalQuantity = 'Total quantity must be at least 1';
        }
      }

      return errors;
    };

    const saveBulkItems = async (type) => {
      if (saving.value) return;
      const targetArray = type === 'consumable' ? bulkConsumables : bulkEquipment;
      bulkErrors.value = { ...bulkErrors.value, [type]: '' };

      // Validate all rows
      let hasErrors = false;
      targetArray.value.forEach(row => {
        row.errors = validateBulkRow(row);
        if (Object.keys(row.errors).length > 0) {
          row.hasError = true;
          hasErrors = true;
        } else {
          row.hasError = false;
        }
      });

      if (hasErrors) {
        bulkErrors.value = { ...bulkErrors.value, [type]: 'Fix the highlighted rows, then save again.' };
        return;
      }

      if (targetArray.value.length === 0) return;

      saving.value = true;
      savingBulk.value = type;
      try {
        // Prepare items for submission
        const itemsToSave = targetArray.value.map(row => {
          const item = {
            itemType: row.itemType,
            itemName: row.itemName.trim(),
            category: row.category,
            description: row.description || '',
            storageLocation: row.storageLocation || '',
            notes: '',
            supplier: {
              name: row.supplier || '',
              contact: '',
              email: ''
            }
          };

        if (row.itemType === 'consumable') {
            // Calculate costPerUnit from totalPrice and quantity
            const costPerUnit = row.quantity > 0 ? (row.totalPrice || 0) / row.quantity : 0;
            Object.assign(item, {
              quantity: row.quantity || 0,
              unit: row.unit || 'kg',
              costPerUnit: costPerUnit,
              reorderPoint: 10,             // 👈 给一个默认的低库存触发值 (比如 10)
              reorderQuantity: 0,
              expirationDate: row.expirationDate || null,
              daysBeforeExpiryAlert: row.daysBeforeExpiryAlert || 7
            });
          } else {
            Object.assign(item, {
              totalQuantity: row.totalQuantity || 1,
              availableQuantity: row.availableQuantity || row.totalQuantity || 1
            });
          }

          return item;
        });

        // Save all items; rows that fail stay in the table so nothing typed is lost.
        const failedRows = [];
        let successCount = 0;

        for (const [index, item] of itemsToSave.entries()) {
          try {
            await axios.post(
              API_URL + '/inventory/items',
              item,
              { headers: getAuthHeaders() }
            );
            successCount++;
          } catch (error) {
            console.error('Error saving item:', error);
            const row = targetArray.value[index];
            row.errors = { server: errorText(error, 'Could not be saved') };
            row.hasError = true;
            failedRows.push(row);
          }
        }

        targetArray.value = failedRows;
        if (successCount > 0) {
          toast.show(`Added ${successCount} ${successCount === 1 ? 'item' : 'items'}.`, 'success');
          await refreshAll();
        }
        if (failedRows.length) {
          bulkErrors.value = { ...bulkErrors.value, [type]: `${failedRows.length} ${failedRows.length === 1 ? 'row was' : 'rows were'} not saved. Check them and try again.` };
        }
      } catch (error) {
        console.error('Error in bulk save:', error);
        bulkErrors.value = { ...bulkErrors.value, [type]: "We couldn't save these items. Try again." };
      } finally {
        saving.value = false;
        savingBulk.value = '';
      }
    };

    // Existing helper methods
    // Replace the existing editItem function with this:
    const editItem = (item) => {
      editingItem.value = item;
      itemForm.value = { ...item };

      itemForm.value.lowStockThreshold = item.lowStockThreshold || item.reorderPoint || (item.itemType === 'consumable' ? 10 : 5);

      // 1. Calculate totalPrice for the frontend form
      if (item.itemType === 'consumable') {
        itemForm.value.totalPrice = (item.quantity || 0) * (item.costPerUnit || 0);
      }

      // 2. Format the date properly so the HTML input can read it
      if (item.expirationDate) {
        itemForm.value.expirationDate = new Date(item.expirationDate).toISOString().split('T')[0];
      }

      if (!itemForm.value.supplier) {
        itemForm.value.supplier = { name: '', contact: '', email: '' };
      }

      formError.value = '';
      showAddItemModal.value = true;
    };

    const openAddModal = (type = 'consumable') => {
      closeModal();
      itemForm.value.itemType = type;
      itemForm.value.category = '';
      itemForm.value.lowStockThreshold = type === 'equipment' ? 5 : 10;
      showAddItemModal.value = true;
    };

    const closeAdjust = () => {
      adjustingItem.value = null;
      adjustError.value = '';
    };

    const adjustStock = (item) => {
      adjustError.value = '';
      adjustingItem.value = item;
      stockAdjustment.value = {
        type: 'add',
        quantity: 0,
        reason: ''
      };
    };

    const calculateNewStock = () => {
      if (!adjustingItem.value) return 0;

      const current = adjustingItem.value.quantity;
      const adj = stockAdjustment.value.quantity || 0;

      switch (stockAdjustment.value.type) {
        case 'add':
          return current + adj;
        case 'subtract':
          return Math.max(0, current - adj);
        case 'set':
          return adj;
        default:
          return current;
      }
    };

    const confirmStockAdjustment = async () => {
      if (saving.value) return;
      adjustError.value = '';
      const amount = Number(stockAdjustment.value.quantity);
      if (!Number.isFinite(amount) || amount < 0 || (stockAdjustment.value.type !== 'set' && amount === 0)) {
        adjustError.value = 'Enter an amount above 0.';
        return;
      }
      if (stockAdjustment.value.type === 'set' && amount === Number(adjustingItem.value.quantity)) {
        adjustError.value = 'That is already the quantity in stock.';
        return;
      }
      saving.value = true;
      try {
        let adjustment = 0;

        switch (stockAdjustment.value.type) {
          case 'add':
            adjustment = stockAdjustment.value.quantity;
            break;
          case 'subtract':
            adjustment = -stockAdjustment.value.quantity;
            break;
          case 'set':
            adjustment = stockAdjustment.value.quantity - adjustingItem.value.quantity;
            break;
        }

        await axios.post(
          `${API_URL}/inventory/items/${adjustingItem.value._id}/adjust-stock`,
          {
            adjustment,
            reason: stockAdjustment.value.reason
          },
          { headers: getAuthHeaders() }
        );

        toast.show(`Stock for "${adjustingItem.value.itemName}" is now ${calculateNewStock()} ${unitLabel(adjustingItem.value.unit)}.`, 'success');
        closeAdjust();
        await refreshAll();
      } catch (error) {
        console.error('Error adjusting stock:', error);
        adjustError.value = errorText(error, "We couldn't update the stock. Try again.");
      } finally {
        saving.value = false;
      }
    };

    const deleteItem = async (item) => {
      if (deleting.value[item._id]) return;
      const ok = await confirmStore.ask({
        title: 'Delete this item?',
        message: `"${item.itemName}" will be removed from your inventory. This can't be undone.`,
        confirmLabel: 'Delete item',
        cancelLabel: 'Keep item',
        tone: 'danger'
      });
      if (!ok) return;
      deleting.value = { ...deleting.value, [item._id]: true };
      try {
        await axios.delete(
          `${API_URL}/inventory/items/${item._id}`,
          { headers: getAuthHeaders() }
        );
        toast.show(`Deleted "${item.itemName}".`, 'success');
        await refreshAll();
      } catch (error) {
        console.error('Error deleting item:', error);
        toast.show(errorText(error, "We couldn't delete the item. Try again."), 'error');
      } finally {
        const { [item._id]: _done, ...rest } = deleting.value;
        deleting.value = rest;
      }
    };

    const closeModal = () => {
      formError.value = '';
      showAddItemModal.value = false;
      editingItem.value = null;
      itemForm.value = {
        itemType: 'consumable',
        itemName: '',
        category: '',
        description: '',
        quantity: 0,
        unit: 'kg',
        totalPrice: 0,
        lowStockThreshold: 10,
        expirationDate: '',
        daysBeforeExpiryAlert: 7,
        totalQuantity: 0,         // 👈 Ensure this is reset
        availableQuantity: 0      // 👈 Ensure this is reset
      };
    };

    const formatNumber = (num) => {
      return num.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const statusInfo = (status) => STATUS[status] || STATUS.active;
    const categoryOptions = (type) => (CATEGORIES[type] || []).map(value => ({ value, label: value }));
    const unitLabel = (unit) => UNITS.find(u => u.value === unit)?.short || unit || '';
    const adjustModes = [
      { value: 'add', label: 'Restocked (+)' },
      { value: 'subtract', label: 'Used or wasted (−)' },
      { value: 'set', label: 'Counted (set)' }
    ];
    const expiryText = (item) => {
      const days = daysUntilExpiry(item.expirationDate);
      if (days <= 0) return 'Expired';
      return days === 1 ? 'Tomorrow' : `In ${days} days`;
    };

    const getStatusClass = (status) => {
      const classMap = {
        'active': 'success',
        'low-stock': 'warning',
        'out-of-stock': 'danger',
        'expiring-soon': 'warning',
        'expired': 'danger'
      };
      return classMap[status] || 'secondary';
    };

    const getItemStatus = (item) => {
      if (item.itemType === 'consumable') {
        if (item.quantity <= 0) return 'out-of-stock';

        const threshold = item.lowStockThreshold || item.reorderPoint || 10;
        if (item.quantity <= threshold) return 'low-stock';

        if (item.expirationDate) {
          const now = new Date();
          const exp = new Date(item.expirationDate);
          if (exp < now) return 'expired';

          const days = Math.ceil((exp - now) / (1000 * 60 * 60 * 24));
          if (days > 0 && days <= (item.daysBeforeExpiryAlert || 7)) return 'expiring-soon';
        }
      } else {
        // Equipment
        if (item.availableQuantity <= 0) return 'out-of-stock';
        const threshold = item.lowStockThreshold || item.reorderPoint || 5;
        if (item.availableQuantity <= threshold) return 'low-stock';
      }
      return 'active'; // Default good status
    };

    // 2. Make sure your formatStatus function doesn't crash on empty values
    const formatStatus = (status) => {
      if (!status) return 'Active';
      return status.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    };

    const isExpiringSoon = (item) => {
      if (!item.expirationDate) return false;
      const days = daysUntilExpiry(item.expirationDate);
      return days > 0 && days <= (item.daysBeforeExpiryAlert || 7);
    };

    const daysUntilExpiry = (date) => {
      return Math.ceil((new Date(date) - new Date()) / (1000 * 60 * 60 * 24));
    };

    onMounted(() => {
      refreshAll();
    });

    return {
      loaded,
      loadError,
      formError,
      adjustError,
      bulkError,
      bulkType,
      bulkRows,
      savingBulk,
      deleting,
      reload,
      openAddModal,
      closeAdjust,
      statusInfo,
      categoryOptions,
      unitOptions: UNITS,
      unitLabel,
      adjustModes,
      expiryText,
      formatRM,
      activeTab,
      loading,
      saving,
      searchQuery,
      filterCategory,
      items,
      lowStockItems,
      expiringItems,
      statistics,
      showAddItemModal,
      editingItem,
      adjustingItem,
      showBulkAddModal,
      bulkItemType,
      bulkItems,
      bulkConsumables,
      bulkEquipment,
      itemForm,
      stockAdjustment,
      tabs,
      filteredConsumables,
      filteredEquipment,
      loadItems,
      saveItem,
      editItem,
      adjustStock,
      calculateNewStock,
      confirmStockAdjustment,
      deleteItem,
      closeModal,
      addBulkRow,
      removeBulkRow,
      saveBulkItems,
      formatDate,
      formatNumber,
      formatStatus,
      getStatusClass,
      getItemStatus,
      isExpiringSoon,
      daysUntilExpiry
    };
  }
};
</script>

<style scoped>
.inv__toolbar {
  align-items: flex-end;
}

.inv__filter {
  min-width: 200px;
}

.inv__loading {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.inv__desc {
  max-width: 260px;
  font-size: var(--cf-text-xs);
  overflow-wrap: anywhere;
}

.inv__actions {
  min-width: 0;
  flex-direction: row;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.inv__danger {
  color: var(--cf-danger);
}

/* Quick add */
.quick {
  margin-top: 24px;
}

.quick__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.quick__title {
  margin-bottom: 2px;
}

.quick__sub,
.quick__empty {
  font-size: var(--cf-text-sm);
}

.quick__btns {
  display: flex;
  gap: 8px;
}

.quick__rows {
  display: grid;
  gap: 10px;
}

.quick__row {
  display: grid;
  gap: 8px;
  align-items: end;
  padding: 10px;
  border: 1px solid var(--cf-border-soft);
  border-radius: var(--cf-radius-sm);
}

.quick__row--consumable {
  grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) minmax(0, 0.8fr) minmax(0, 0.7fr) minmax(0, 1fr) minmax(0, 1.2fr) 40px;
}

.quick__row--equipment {
  grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) minmax(0, 0.8fr) minmax(0, 0.8fr) minmax(0, 2fr) 40px;
}

.quick__row--error {
  border-color: #fecaca;
  background: #fef2f2;
}

.quick__cell {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.quick__label {
  color: var(--cf-muted);
  font-size: var(--cf-text-xs);
  font-weight: 600;
}

.quick__cell .cf-field__control[aria-invalid='true'] {
  border-color: var(--cf-danger);
}

.quick__remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  background: var(--cf-white);
  color: var(--cf-muted);
  cursor: pointer;
}

.quick__remove:hover {
  border-color: var(--cf-danger);
  color: var(--cf-danger);
}

.quick__remove:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.quick__error {
  grid-column: 1 / -1;
  color: #991b1b;
  font-size: var(--cf-text-xs);
  font-weight: 600;
}

.quick__alert {
  margin-top: 12px;
}

/* Alert cards */
.alerts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 16px;
}

.alert-card {
  display: grid;
  gap: 12px;
  border-left-width: 4px;
}

.alert-card--amber {
  border-left-color: #f59e0b;
}

.alert-card--red {
  border-left-color: var(--cf-danger);
}

.alert-card__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  overflow-wrap: anywhere;
}

.alert-card__facts {
  display: grid;
  gap: 6px;
  margin: 0;
  font-size: var(--cf-text-sm);
}

.alert-card__facts div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.alert-card__facts dt {
  color: var(--cf-muted);
}

.alert-card__facts dd {
  margin: 0;
  color: var(--cf-ink);
  font-weight: 700;
}

/* Forms */
.inv-form {
  display: grid;
  gap: 16px;
}

.inv-form__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.inv-form__types {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  border: 0;
}

.inv-type {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius);
  color: var(--cf-muted);
  cursor: pointer;
}

.inv-type input {
  position: absolute;
  opacity: 0;
}

.inv-type span {
  display: grid;
  gap: 2px;
}

.inv-type strong {
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
}

.inv-type small {
  font-size: var(--cf-text-xs);
}

.inv-type--on {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
  color: var(--cf-green-700);
}

.inv-type:focus-within {
  box-shadow: var(--cf-focus);
}

.inv-form__note {
  margin-top: -6px;
  font-size: var(--cf-text-sm);
}

.inv-form__error {
  flex-basis: 100%;
  margin: 0;
}

.adjust__preview {
  display: flex;
  align-items: center;
  justify-content: space-around;
  gap: 12px;
  padding: 14px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
  text-align: center;
}

.adjust__preview div {
  display: grid;
  gap: 2px;
  font-size: var(--cf-text-sm);
}

.adjust__preview strong {
  color: var(--cf-ink);
  font-size: var(--cf-text-lg);
}

.adjust__preview .adjust__new {
  color: var(--cf-green-700);
}

.adjust__modes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.adjust__mode {
  padding: 10px 8px;
  border: 1px solid var(--cf-border);
  border-radius: var(--cf-radius-sm);
  background: var(--cf-white);
  color: var(--cf-text);
  font: inherit;
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.adjust__mode--on {
  border-color: var(--cf-green-600);
  background: var(--cf-green-50);
  color: var(--cf-green-700);
}

.adjust__mode:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

@media (max-width: 1100px) {
  .quick__row--consumable,
  .quick__row--equipment {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .quick__cell--name,
  .quick__cell--wide {
    grid-column: 1 / -1;
  }

  .quick__remove {
    grid-column: 1 / -1;
    width: 100%;
  }
}

@media (max-width: 560px) {
  .inv-form__row,
  .inv-form__types,
  .adjust__modes {
    grid-template-columns: 1fr;
  }

  .inv__filter {
    min-width: 0;
    width: 100%;
  }
}
</style>
