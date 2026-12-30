<template>
  <div class="pp-page">
    <header class="pp-head">
      <div>
        <h1 class="pp-title">Logistics</h1>
        <p class="pp-sub">A pack list per event: which equipment goes out, who took it, and what came back.</p>
      </div>
      <div class="pp-actions">
        <UiButton @click="openCreate"><UiIcon name="plus" :size="16" /> New pack list</UiButton>
      </div>
    </header>

    <UiEmptyState
      v-if="loadError && !loaded"
      icon="alert"
      tone="error"
      title="We couldn't load your pack lists"
      :message="loadError"
    >
      <UiButton :loading="loading" @click="reload">Retry</UiButton>
    </UiEmptyState>

    <template v-else>
      <div class="pp-stats">
        <div class="pp-stat">
          <p class="pp-stat__label">Being packed</p>
          <p class="pp-stat__value">{{ loaded ? packingCount : '–' }}</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">Out at events</p>
          <p class="pp-stat__value">{{ loaded ? checkedOutCount : '–' }}</p>
        </div>
        <div class="pp-stat">
          <p class="pp-stat__label">Late returns</p>
          <p class="pp-stat__value">{{ loaded ? pendingReturnsCount : '–' }}</p>
          <p class="pp-stat__hint">Still out a day after the event</p>
        </div>
      </div>

      <UiTabs v-model="tab" :tabs="tabs" label="Pack list status" />

      <div v-if="!loaded" class="pp-table-card log__loading">
        <UiSkeleton v-for="n in 3" :key="n" height="56px" />
      </div>

      <UiEmptyState
        v-else-if="!visibleLists.length"
        icon="truck"
        :title="emptyText.title"
        :message="emptyText.message"
      >
        <UiButton v-if="tab === 'packing' || tab === 'all'" @click="openCreate"><UiIcon name="plus" :size="16" /> New pack list</UiButton>
      </UiEmptyState>

      <div v-else v-fit-table class="pp-table-card">
        <table class="pp-table">
          <thead>
            <tr>
              <th scope="col">Event</th>
              <th scope="col">Date &amp; place</th>
              <th scope="col">Equipment</th>
              <th scope="col">Status</th>
              <th scope="col">Out / back</th>
              <th scope="col"><span class="cf-sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="packList in visibleLists" :key="packList._id">
              <td data-label="Event">
                <div>
                  <p class="pp-strong">{{ packList.eventName }}</p>
                  <p class="pp-muted">{{ packList.guestCount || '—' }} guests<template v-if="packList.orderId && packList.orderId.orderNumber"> · Order {{ packList.orderId.orderNumber }}</template></p>
                </div>
              </td>
              <td data-label="Date & place">
                <div>
                  <p class="pp-nowrap">{{ formatDate(packList.eventDate) }}</p>
                  <p class="pp-muted log__place">{{ packList.eventLocation || '—' }}</p>
                </div>
              </td>
              <td data-label="Equipment" class="pp-nowrap">{{ lineCount(packList) }}</td>
              <td data-label="Status"><UiBadge :tone="statusInfo(packList.status).tone">{{ statusInfo(packList.status).label }}</UiBadge></td>
              <td data-label="Out / back">
                <div class="log__times">
                  <span v-if="packList.checkedOutAt">Out {{ formatDateTime(packList.checkedOutAt) }}</span>
                  <span v-if="packList.checkedInAt">Back {{ formatDateTime(packList.checkedInAt) }}</span>
                  <span v-if="!packList.checkedOutAt && !packList.checkedInAt" class="pp-muted">—</span>
                </div>
              </td>
              <td data-label="">
                <div class="pp-row-actions">
                  <UiButton v-if="isPackable(packList)" size="sm" @click="checkOutEquipment(packList)">Check out</UiButton>
                  <UiButton v-if="isOut(packList)" size="sm" @click="checkInEquipment(packList)">Check in</UiButton>
                  <UiButton size="sm" variant="ghost" @click="viewPackList(packList)">Details</UiButton>
                  <UiButton v-if="isPackable(packList)" size="sm" variant="ghost" @click="editPackList(packList)">Edit</UiButton>
                  <UiButton v-if="canDelete(packList)" size="sm" variant="ghost" class="log__danger" :loading="deleting[packList._id]" @click="deletePackList(packList)">Delete</UiButton>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Create / edit -->
    <UiModal :open="showCreatePackListModal" :title="editingPackListId ? 'Edit pack list' : 'New pack list'" width="720px" @close="closeModal">
      <form id="packListForm" class="log-form" novalidate @submit.prevent="savePackList">
        <div class="log-form__row">
          <UiInput v-model="packListForm.eventName" label="Event name" placeholder="e.g. Aisyah's wedding" />
          <UiInput v-model="packListForm.eventDate" type="date" label="Event date" />
        </div>
        <div class="log-form__row">
          <UiInput v-model="packListForm.eventLocation" label="Location" placeholder="Hall or address" />
          <UiInput v-model.number="packListForm.guestCount" type="number" min="1" label="Guests" />
        </div>
        <UiSelect v-model="packListForm.status" label="Packing status" :options="packableOptions" hint="Check-out is possible at any of these stages." />

        <fieldset class="log-form__group">
          <legend>Equipment to take</legend>
          <p v-if="!packListForm.equipment.length" class="pp-muted log-form__empty">Nothing added yet.</p>
          <div v-for="(item, index) in packListForm.equipment" :key="index" class="log-line">
            <label class="log-line__item">
              <span class="cf-sr-only">Equipment {{ index + 1 }}</span>
              <select v-model="item.equipmentId" class="cf-field__control">
                <option value="">Choose equipment…</option>
                <option v-for="eq in equipmentChoices" :key="eq._id" :value="eq._id">{{ eq.itemName }} ({{ eq.availableQuantity }} available)</option>
              </select>
            </label>
            <label class="log-line__qty">
              <span class="cf-sr-only">Quantity {{ index + 1 }}</span>
              <input v-model.number="item.quantity" type="number" min="1" step="1" class="cf-field__control" />
            </label>
            <button type="button" class="log-line__remove" :aria-label="`Remove equipment ${index + 1}`" @click="removeEquipmentItem(index)"><UiIcon name="x" :size="16" /></button>
          </div>
          <div>
            <UiButton size="sm" variant="secondary" :disabled="!equipmentChoices.length" @click="addEquipmentItem"><UiIcon name="plus" :size="14" /> Add equipment</UiButton>
            <p v-if="!equipmentChoices.length" class="pp-muted log-form__empty">No equipment available. Add some under Inventory first.</p>
          </div>
        </fieldset>

        <div class="log-form__row">
          <UiInput v-model="packListForm.packingDeadline" type="datetime-local" label="Pack by (optional)" />
          <UiInput v-model="packListForm.transportTime" type="datetime-local" label="Leave at (optional)" />
        </div>
        <UiTextarea v-model="packListForm.specialInstructions" label="Instructions (optional)" :rows="3" />
      </form>
      <template #footer>
        <p v-if="formError" class="cf-alert cf-alert--error log-form__error" role="alert">{{ formError }}</p>
        <UiButton variant="secondary" @click="closeModal">Cancel</UiButton>
        <UiButton type="submit" form="packListForm" :loading="saving">{{ editingPackListId ? 'Save changes' : 'Create pack list' }}</UiButton>
      </template>
    </UiModal>

    <!-- Details -->
    <UiModal :open="Boolean(viewingPackList)" :title="viewingPackList ? viewingPackList.eventName : ''" width="720px" @close="viewingPackList = null">
      <template v-if="viewingPackList">
        <div class="log-view__status">
          <UiBadge :tone="statusInfo(viewingPackList.status).tone">{{ statusInfo(viewingPackList.status).label }}</UiBadge>
        </div>
        <dl class="pp-details">
          <div><dt>Date</dt><dd>{{ formatDate(viewingPackList.eventDate) }}</dd></div>
          <div><dt>Location</dt><dd>{{ viewingPackList.eventLocation || '—' }}</dd></div>
          <div><dt>Guests</dt><dd>{{ viewingPackList.guestCount || '—' }}</dd></div>
          <div v-if="viewingPackList.packingDeadline"><dt>Pack by</dt><dd>{{ formatDateTime(viewingPackList.packingDeadline) }}</dd></div>
          <div v-if="viewingPackList.transportTime"><dt>Leave at</dt><dd>{{ formatDateTime(viewingPackList.transportTime) }}</dd></div>
        </dl>
        <p v-if="viewingPackList.specialInstructions" class="log-view__text">{{ viewingPackList.specialInstructions }}</p>

        <h3 class="log-view__heading">Equipment</h3>
        <ul class="log-view__lines">
          <li v-for="item in viewingPackList.equipment" :key="item._id">
            <span>{{ item.equipmentId?.itemName || 'Item removed' }}</span>
            <span class="pp-muted">× {{ item.quantity }}</span>
          </li>
        </ul>

        <div v-if="viewingPackList.checkedOutBy || viewingPackList.checkedInBy" class="log-view__grid">
          <section v-if="viewingPackList.checkedOutBy" class="log-view__box">
            <h3 class="log-view__heading">Checked out</h3>
            <p>{{ viewingPackList.checkedOutBy.name }} · {{ formatDateTime(viewingPackList.checkedOutAt) }}</p>
            <p v-if="viewingPackList.checkoutNotes" class="log-view__text">{{ viewingPackList.checkoutNotes }}</p>
          </section>
          <section v-if="viewingPackList.checkedInBy" class="log-view__box">
            <h3 class="log-view__heading">Checked in</h3>
            <p>{{ viewingPackList.checkedInBy.name }} · {{ formatDateTime(viewingPackList.checkedInAt) }}</p>
            <p v-if="viewingPackList.checkinNotes" class="log-view__text">{{ viewingPackList.checkinNotes }}</p>
          </section>
        </div>

        <section v-if="viewingPackList.damageReport && viewingPackList.damageReport.hasDamage" class="log-view__damage">
          <h3 class="log-view__heading">Damage and losses</h3>
          <div v-for="(item, index) in viewingPackList.damageReport.items" :key="index" class="log-damage">
            <div class="log-damage__top">
              <strong>{{ item.equipmentName }}</strong>
              <UiBadge :tone="item.issueType === 'lost' ? 'red' : 'amber'">{{ issueLabel(item.issueType) }}</UiBadge>
            </div>
            <p class="pp-muted">{{ item.quantity }} × · est. {{ formatRM(item.estimatedCost || 0) }}</p>
            <p class="log-view__text">{{ item.description }}</p>
          </div>
          <dl class="pp-details log-damage__sum">
            <div><dt>Damage charges</dt><dd>{{ formatRM(viewingPackList.damageCharges || 0) }}</dd></div>
            <div><dt>Loss charges</dt><dd>{{ formatRM(viewingPackList.lossCharges || 0) }}</dd></div>
            <div><dt>Total</dt><dd>{{ formatRM((viewingPackList.damageCharges || 0) + (viewingPackList.lossCharges || 0)) }}</dd></div>
          </dl>
        </section>
      </template>
      <template #footer>
        <UiButton variant="secondary" @click="viewingPackList = null">Close</UiButton>
      </template>
    </UiModal>

    <!-- Check out -->
    <UiModal :open="Boolean(checkingOutPackList)" title="Check out equipment" width="480px" @close="closeCheckOut">
      <form v-if="checkingOutPackList" id="checkoutForm" class="log-form" novalidate @submit.prevent="confirmCheckOut">
        <div class="log-summary">
          <p class="pp-strong">{{ checkingOutPackList.eventName }}</p>
          <p class="pp-muted">{{ formatDate(checkingOutPackList.eventDate) }} · {{ lineCount(checkingOutPackList) }}</p>
        </div>
        <UiInput v-model="checkoutForm.checkedOutBy.name" label="Taken by" placeholder="Name of the person loading the van" />
        <UiTextarea v-model="checkoutForm.checkoutNotes" label="Notes (optional)" :rows="3" />
      </form>
      <template #footer>
        <p v-if="checkoutError" class="cf-alert cf-alert--error log-form__error" role="alert">{{ checkoutError }}</p>
        <UiButton variant="secondary" @click="closeCheckOut">Cancel</UiButton>
        <UiButton type="submit" form="checkoutForm" :loading="saving">Check out</UiButton>
      </template>
    </UiModal>

    <!-- Check in -->
    <UiModal :open="Boolean(checkingInPackList)" title="Check in equipment" width="640px" @close="closeCheckIn">
      <form v-if="checkingInPackList" id="checkinForm" class="log-form" novalidate @submit.prevent="confirmCheckIn">
        <div class="log-summary">
          <p class="pp-strong">{{ checkingInPackList.eventName }}</p>
          <p class="pp-muted">Out since {{ formatDateTime(checkingInPackList.checkedOutAt) }} · {{ lineCount(checkingInPackList) }}</p>
        </div>
        <UiInput v-model="checkinForm.checkedInBy.name" label="Returned by" />
        <UiTextarea v-model="checkinForm.checkinNotes" label="Notes (optional)" :rows="2" placeholder="Condition of what came back" />

        <label class="log-check">
          <input v-model="checkinForm.damageReport.hasDamage" type="checkbox" />
          Something came back damaged or went missing
        </label>

        <template v-if="checkinForm.damageReport.hasDamage">
          <div v-for="(item, index) in checkinForm.damageReport.items" :key="index" class="log-damage-form">
            <div class="log-damage-form__head">
              <span class="pp-strong">Item {{ index + 1 }}</span>
              <UiButton size="sm" variant="ghost" class="log__danger" @click="removeDamageItem(index)">Remove</UiButton>
            </div>
            <div class="log-form__row log-form__row--3">
              <label class="cf-field">
                <span class="cf-field__label">Equipment</span>
                <select v-model="item.equipmentId" class="cf-field__control" @change="updateEquipmentName(item)">
                  <option value="">Choose…</option>
                  <option v-for="eq in checkInChoices" :key="eq._id" :value="eq._id">{{ eq.itemName }}</option>
                </select>
              </label>
              <UiSelect v-model="item.issueType" label="What happened" :options="issueOptions" />
              <UiInput v-model.number="item.quantity" type="number" min="1" step="1" label="How many" />
            </div>
            <UiTextarea v-model="item.description" label="Description" :rows="2" placeholder="What happened to it" />
            <UiInput v-model.number="item.estimatedCost" type="number" min="0" step="0.01" label="Estimated replacement cost (RM)" />
          </div>
          <div>
            <UiButton size="sm" variant="secondary" @click="addDamageItem"><UiIcon name="plus" :size="14" /> Add a damaged or lost item</UiButton>
          </div>
        </template>
      </form>
      <template #footer>
        <p v-if="checkinError" class="cf-alert cf-alert--error log-form__error" role="alert">{{ checkinError }}</p>
        <UiButton variant="secondary" @click="closeCheckIn">Cancel</UiButton>
        <UiButton type="submit" form="checkinForm" :loading="saving">Check in</UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script>
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { useConfirmStore } from '@/stores/confirm.js';
import { formatDate, formatRM } from '@/utils/format.js';
import UiBadge from '@/components/ui/UiBadge.vue';
import UiButton from '@/components/ui/UiButton.vue';
import UiEmptyState from '@/components/ui/UiEmptyState.vue';
import UiIcon from '@/components/ui/UiIcon.vue';
import UiInput from '@/components/ui/UiInput.vue';
import UiModal from '@/components/ui/UiModal.vue';
import UiSelect from '@/components/ui/UiSelect.vue';
import UiSkeleton from '@/components/ui/UiSkeleton.vue';
import UiTabs from '@/components/ui/UiTabs.vue';
import UiTextarea from '@/components/ui/UiTextarea.vue';

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const idOf = value => String(value?._id || value || '');

// Converts a stored date to the value format of <input type="date"> / "datetime-local"
const toInputDate = (value, withTime = false) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString();
  return withTime ? local.slice(0, 16) : local.slice(0, 10);
};

// Check-out is allowed from any of these (matches the API's PACKABLE_STATUSES)
const PACKABLE = ['draft', 'ready-to-pack', 'packed'];
const OUT = ['checked-out', 'in-transit', 'on-site'];
const DELETABLE = [...PACKABLE, 'checked-in', 'completed', 'cancelled'];

const STATUS = {
  draft: { label: 'Draft', tone: 'gray' },
  'ready-to-pack': { label: 'Ready to pack', tone: 'amber' },
  packed: { label: 'Packed', tone: 'blue' },
  'checked-out': { label: 'Out at event', tone: 'blue' },
  'in-transit': { label: 'On the way', tone: 'blue' },
  'on-site': { label: 'On site', tone: 'blue' },
  'checked-in': { label: 'Returned', tone: 'green' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' }
};
const ISSUES = [
  { value: 'damaged', label: 'Damaged' },
  { value: 'broken', label: 'Broken' },
  { value: 'lost', label: 'Lost' }
];
const TABS = [
  { value: 'packing', label: 'Packing', match: p => PACKABLE.includes(p.status) },
  { value: 'out', label: 'Out at events', match: p => OUT.includes(p.status) },
  { value: 'done', label: 'Returned', match: p => ['checked-in', 'completed', 'cancelled'].includes(p.status) },
  { value: 'all', label: 'All', match: () => true }
];
const EMPTY = {
  packing: { title: 'Nothing being packed', message: 'Create a pack list for your next event to plan the equipment it needs.' },
  out: { title: 'No equipment out', message: 'Pack lists you check out appear here until they come back.' },
  done: { title: 'Nothing returned yet', message: 'Pack lists you check back in are kept here.' },
  all: { title: 'No pack lists yet', message: 'A pack list tracks the equipment you take to an event and bring back.' }
};

const emptyForm = () => ({
  eventName: '',
  eventDate: '',
  eventLocation: '',
  guestCount: 1,
  status: 'draft',
  equipment: [],
  packingDeadline: '',
  transportTime: '',
  specialInstructions: ''
});

export default {
  name: 'CateringProviderEquipmentLogistics',
  components: { UiBadge, UiButton, UiEmptyState, UiIcon, UiInput, UiModal, UiSelect, UiSkeleton, UiTabs, UiTextarea },
  setup() {
    const toast = useToastStore();
    const confirmStore = useConfirmStore();

    const loading = ref(false);
    const loaded = ref(false);
    const loadError = ref('');
    const saving = ref(false);
    const tab = ref('packing');
    const formError = ref('');
    const checkoutError = ref('');
    const checkinError = ref('');
    const deleting = ref({});

    const packLists = ref([]);
    const allEquipment = ref([]);

    const showCreatePackListModal = ref(false);
    const editingPackListId = ref(null);
    const viewingPackList = ref(null);
    const checkingOutPackList = ref(null);
    const checkingInPackList = ref(null);

    const packListForm = ref(emptyForm());

    const checkoutForm = ref({
      checkedOutBy: { name: '' },
      checkoutNotes: ''
    });

    const checkinForm = ref({
      checkedInBy: { name: '' },
      checkinNotes: '',
      damageReport: {
        hasDamage: false,
        items: []
      }
    });

    const isPackable = p => PACKABLE.includes(p.status);
    const isOut = p => OUT.includes(p.status);
    const canDelete = p => DELETABLE.includes(p.status);

    const packingCount = computed(() => packLists.value.filter(isPackable).length);
    const checkedOutCount = computed(() => packLists.value.filter(isOut).length);
    const pendingReturnsCount = computed(() => {
      const now = new Date();
      // Still out more than a day after the event
      return packLists.value.filter(p => isOut(p) && (now - new Date(p.eventDate)) > 24 * 60 * 60 * 1000).length;
    });

    const tabs = computed(() => TABS.map(t => ({ value: t.value, label: t.label, count: packLists.value.filter(t.match).length })));
    const visibleLists = computed(() => {
      const match = TABS.find(t => t.value === tab.value)?.match || (() => true);
      return packLists.value
        .filter(match)
        .slice()
        .sort((a, b) => new Date(a.eventDate) - new Date(b.eventDate));
    });
    const emptyText = computed(() => EMPTY[tab.value]);

    // Equipment with stock to spare, plus anything already on the list being edited.
    const equipmentChoices = computed(() => {
      const chosen = new Set(packListForm.value.equipment.map(line => idOf(line.equipmentId)));
      return allEquipment.value.filter(eq => eq.availableQuantity > 0 || chosen.has(idOf(eq)));
    });
    const checkInChoices = computed(() => (checkingInPackList.value?.equipment || []).map(line => ({
      _id: idOf(line.equipmentId),
      itemName: line.equipmentId?.itemName || 'Item removed'
    })));

    const loadPackLists = async () => {
      loading.value = true;
      try {
        const response = await api.get('/inventory/pack-lists');
        packLists.value = response.data;
        loadError.value = '';
        loaded.value = true;
      } catch (error) {
        console.error('Error loading pack lists:', error);
        loadError.value = errorMessage(error, 'Check your connection and try again.');
        if (loaded.value) toast.show("We couldn't refresh your pack lists.", 'error');
      } finally {
        loading.value = false;
      }
    };

    const loadAvailableEquipment = async () => {
      try {
        const response = await api.get('/inventory/items', {
          params: { itemType: 'equipment' }
        });
        allEquipment.value = response.data.filter(eq => eq.itemType === 'equipment');
      } catch (error) {
        console.error('Error loading equipment:', error);
      }
    };

    const refreshAll = () => Promise.all([loadPackLists(), loadAvailableEquipment()]);
    const reload = () => refreshAll();

    const addEquipmentItem = () => {
      packListForm.value.equipment.push({ equipmentId: '', quantity: 1 });
    };

    const removeEquipmentItem = (index) => {
      packListForm.value.equipment.splice(index, 1);
    };

    const openCreate = () => {
      closeModal();
      showCreatePackListModal.value = true;
    };

    const savePackList = async () => {
      if (saving.value) return;
      formError.value = '';
      const form = packListForm.value;
      if (!String(form.eventName || '').trim() || !form.eventDate || !String(form.eventLocation || '').trim()) {
        formError.value = 'Fill in the event name, date and location.';
        return;
      }
      if (!form.equipment.length) {
        formError.value = 'Add at least one piece of equipment.';
        return;
      }
      if (form.equipment.some(item => !item.equipmentId || !Number.isInteger(item.quantity) || item.quantity < 1)) {
        formError.value = 'Choose the equipment and a whole number of at least 1 on every line.';
        return;
      }

      saving.value = true;
      try {
        if (editingPackListId.value) {
          await api.put(`/inventory/pack-lists/${editingPackListId.value}`, form);
          toast.show(`Saved the pack list for "${form.eventName}".`, 'success');
        } else {
          await api.post('/inventory/pack-lists', form);
          toast.show(`Created a pack list for "${form.eventName}".`, 'success');
        }
        closeModal();
        await refreshAll();
      } catch (error) {
        console.error('Error saving pack list:', error);
        formError.value = errorMessage(error, "We couldn't save the pack list. Try again.");
      } finally {
        saving.value = false;
      }
    };

    const viewPackList = (packList) => {
      viewingPackList.value = packList;
    };

    const checkOutEquipment = (packList) => {
      checkoutError.value = '';
      checkingOutPackList.value = packList;
      checkoutForm.value = { checkedOutBy: { name: '' }, checkoutNotes: '' };
    };

    const closeCheckOut = () => {
      checkingOutPackList.value = null;
      checkoutError.value = '';
    };

    const confirmCheckOut = async () => {
      if (saving.value) return;
      checkoutError.value = '';
      if (!String(checkoutForm.value.checkedOutBy.name || '').trim()) {
        checkoutError.value = 'Enter who is taking the equipment.';
        return;
      }

      saving.value = true;
      try {
        await api.post(`/inventory/pack-lists/${checkingOutPackList.value._id}/check-out`, checkoutForm.value);
        toast.show(`Checked out the equipment for "${checkingOutPackList.value.eventName}".`, 'success');
        closeCheckOut();
        tab.value = 'out';
        await refreshAll();
      } catch (error) {
        console.error('Error checking out:', error);
        checkoutError.value = errorMessage(error, "We couldn't check the equipment out. Try again.");
      } finally {
        saving.value = false;
      }
    };

    const checkInEquipment = (packList) => {
      checkinError.value = '';
      checkingInPackList.value = packList;
      checkinForm.value = {
        checkedInBy: { name: '' },
        checkinNotes: '',
        damageReport: { hasDamage: false, items: [] }
      };
    };

    const closeCheckIn = () => {
      checkingInPackList.value = null;
      checkinError.value = '';
    };

    const addDamageItem = () => {
      checkinForm.value.damageReport.items.push({
        equipmentId: '',
        equipmentName: '',
        quantity: 1,
        issueType: 'damaged',
        description: '',
        estimatedCost: 0,
        reportedBy: checkinForm.value.checkedInBy.name,
        reportedAt: new Date()
      });
    };

    const removeDamageItem = (index) => {
      checkinForm.value.damageReport.items.splice(index, 1);
    };

    const updateEquipmentName = (item) => {
      const match = checkInChoices.value.find(choice => choice._id === item.equipmentId);
      item.equipmentName = match ? match.itemName : '';
    };

    const confirmCheckIn = async () => {
      if (saving.value) return;
      checkinError.value = '';
      const form = checkinForm.value;
      if (!String(form.checkedInBy.name || '').trim()) {
        checkinError.value = 'Enter who brought the equipment back.';
        return;
      }

      if (form.damageReport.hasDamage) {
        if (!form.damageReport.items.length) {
          checkinError.value = 'Add the damaged or lost item, or untick the damage box.';
          return;
        }
        for (const item of form.damageReport.items) {
          if (!item.equipmentId || !String(item.description || '').trim() || item.estimatedCost === '' || item.estimatedCost === null) {
            checkinError.value = 'Fill in the equipment, description and cost for every damaged or lost item.';
            return;
          }
          if (!Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1) {
            checkinError.value = 'How many must be a whole number of at least 1.';
            return;
          }
          if (Number(item.estimatedCost) < 0) {
            checkinError.value = 'The cost cannot be negative.';
            return;
          }
          item.reportedBy = form.checkedInBy.name;
        }
      }

      saving.value = true;
      try {
        await api.post(`/inventory/pack-lists/${checkingInPackList.value._id}/check-in`, form);
        toast.show(`Checked in the equipment for "${checkingInPackList.value.eventName}".`, 'success');
        closeCheckIn();
        tab.value = 'done';
        await refreshAll();
      } catch (error) {
        console.error('Error checking in:', error);
        checkinError.value = errorMessage(error, "We couldn't check the equipment in. Try again.");
      } finally {
        saving.value = false;
      }
    };

    const deletePackList = async (packList) => {
      if (deleting.value[packList._id]) return;
      const ok = await confirmStore.ask({
        title: 'Delete this pack list?',
        message: `The pack list for "${packList.eventName}" will be removed. This can't be undone.`,
        confirmLabel: 'Delete pack list',
        cancelLabel: 'Keep it',
        tone: 'danger'
      });
      if (!ok) return;
      deleting.value = { ...deleting.value, [packList._id]: true };
      try {
        await api.delete(`/inventory/pack-lists/${packList._id}`);
        toast.show(`Deleted the pack list for "${packList.eventName}".`, 'success');
        await refreshAll();
      } catch (error) {
        console.error('Error deleting pack list:', error);
        toast.show(errorMessage(error, "We couldn't delete the pack list. Try again."), 'error');
      } finally {
        const { [packList._id]: _done, ...rest } = deleting.value;
        deleting.value = rest;
      }
    };

    const editPackList = (packList) => {
      formError.value = '';
      editingPackListId.value = packList._id;
      packListForm.value = {
        eventName: packList.eventName || '',
        eventDate: toInputDate(packList.eventDate),
        eventLocation: packList.eventLocation || '',
        guestCount: packList.guestCount || 1,
        status: PACKABLE.includes(packList.status) ? packList.status : 'draft',
        equipment: (packList.equipment || []).map(line => ({
          equipmentId: idOf(line.equipmentId),
          quantity: line.quantity
        })),
        packingDeadline: toInputDate(packList.packingDeadline, true),
        transportTime: toInputDate(packList.transportTime, true),
        specialInstructions: packList.specialInstructions || ''
      };
      showCreatePackListModal.value = true;
    };

    const closeModal = () => {
      showCreatePackListModal.value = false;
      editingPackListId.value = null;
      formError.value = '';
      packListForm.value = emptyForm();
    };

    const formatDateTime = (date) => {
      if (!date) return '—';
      const d = new Date(date);
      if (Number.isNaN(d.getTime())) return '—';
      return `${formatDate(d)}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
    };

    const statusInfo = status => STATUS[status] || STATUS.draft;
    const issueLabel = value => ISSUES.find(i => i.value === value)?.label || value;
    const lineCount = (packList) => {
      const lines = packList.equipment || [];
      const pieces = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
      return `${lines.length} ${lines.length === 1 ? 'item' : 'items'} · ${pieces} ${pieces === 1 ? 'piece' : 'pieces'}`;
    };

    // Opened from an order's "Pack list" button: show that draft's editor straight away
    const route = useRoute();
    const router = useRouter();
    const openRequestedPackList = () => {
      const id = route.query.edit;
      if (!id) return;
      const packList = packLists.value.find(list => list._id === id);
      if (packList && PACKABLE.includes(packList.status)) {
        tab.value = 'packing';
        editPackList(packList);
      }
      router.replace({ query: {} });
    };

    onMounted(async () => {
      await refreshAll();
      openRequestedPackList();
    });

    return {
      loading,
      loaded,
      loadError,
      saving,
      tab,
      tabs,
      visibleLists,
      emptyText,
      formError,
      checkoutError,
      checkinError,
      deleting,
      packLists,
      equipmentChoices,
      checkInChoices,
      showCreatePackListModal,
      editingPackListId,
      viewingPackList,
      checkingOutPackList,
      checkingInPackList,
      packListForm,
      checkoutForm,
      checkinForm,
      packingCount,
      checkedOutCount,
      pendingReturnsCount,
      packableOptions: PACKABLE.map(value => ({ value, label: STATUS[value].label })),
      issueOptions: ISSUES,
      reload,
      openCreate,
      addEquipmentItem,
      removeEquipmentItem,
      savePackList,
      viewPackList,
      checkOutEquipment,
      closeCheckOut,
      confirmCheckOut,
      checkInEquipment,
      closeCheckIn,
      addDamageItem,
      removeDamageItem,
      updateEquipmentName,
      confirmCheckIn,
      deletePackList,
      editPackList,
      closeModal,
      isPackable,
      isOut,
      canDelete,
      formatDate,
      formatDateTime,
      formatRM,
      statusInfo,
      issueLabel,
      lineCount
    };
  }
};
</script>

<style scoped>
.log__loading {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.log__place {
  max-width: 220px;
  overflow-wrap: anywhere;
}

.log__times {
  display: grid;
  gap: 2px;
  font-size: var(--cf-text-sm);
}

.log__danger {
  color: var(--cf-danger);
}

/* Forms */
.log-form {
  display: grid;
  gap: 16px;
}

.log-form__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.log-form__row--3 {
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 0.7fr);
}

.log-form__group {
  display: grid;
  gap: 10px;
  min-width: 0;
  margin: 0;
  padding: 16px;
  border: 1px solid var(--cf-border-soft);
  border-radius: var(--cf-radius);
}

.log-form__group legend {
  padding: 0 6px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.log-form__empty {
  margin-top: 6px;
  font-size: var(--cf-text-sm);
}

.log-form__error {
  flex-basis: 100%;
  margin: 0;
}

.log-line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 90px 40px;
  gap: 8px;
  align-items: center;
}

.log-line__remove {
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

.log-line__remove:hover {
  border-color: var(--cf-danger);
  color: var(--cf-danger);
}

.log-line__remove:focus-visible {
  outline: none;
  box-shadow: var(--cf-focus);
}

.log-summary {
  padding: 12px 14px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
  font-size: var(--cf-text-sm);
  overflow-wrap: anywhere;
}

.log-check {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 600;
  cursor: pointer;
}

.log-check input {
  width: 18px;
  height: 18px;
  accent-color: var(--cf-green-600);
}

.log-damage-form {
  display: grid;
  gap: 12px;
  padding: 14px;
  border: 1px solid #fde68a;
  border-radius: var(--cf-radius);
  background: #fffbeb;
}

.log-damage-form__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

/* Details */
.log-view__status {
  margin-bottom: 14px;
}

.log-view__heading {
  margin: 18px 0 8px;
  color: var(--cf-ink);
  font-size: var(--cf-text-sm);
  font-weight: 700;
}

.log-view__text {
  margin-top: 6px;
  color: var(--cf-text);
  font-size: var(--cf-text-sm);
  line-height: 1.6;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.log-view__lines {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--cf-text-sm);
}

.log-view__lines li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--cf-radius-sm);
  background: var(--cf-surface);
}

.log-view__lines li > :first-child {
  flex: 1;
  color: var(--cf-ink);
  font-weight: 600;
}

.log-view__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.log-view__box {
  font-size: var(--cf-text-sm);
}

.log-damage {
  margin-bottom: 10px;
  padding: 12px;
  border: 1px solid var(--cf-border-soft);
  border-radius: var(--cf-radius-sm);
  font-size: var(--cf-text-sm);
}

.log-damage__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.log-damage__sum {
  margin-top: 10px;
}

@media (max-width: 560px) {
  .log-form__row,
  .log-form__row--3 {
    grid-template-columns: 1fr;
  }

  .log-line {
    grid-template-columns: minmax(0, 1fr) 40px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--cf-border-soft);
  }

  .log-line__item {
    grid-column: 1 / -1;
  }
}
</style>
