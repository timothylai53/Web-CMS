# Kitchen Inventory and Logistics

Caterers track their ingredients and equipment in **Inventory** (`/provider/inventory`) and move
equipment to and from events in **Logistics** (`/provider/logistics`). Each caterer only ever sees
their own items and pack lists.

## Inventory

Two kinds of item, on separate tabs, plus **Low stock** and **Expiring soon** tabs:

| | Ingredients (consumables) | Equipment |
|---|---|---|
| Categories | Dry Goods, Chilled, Frozen, Fresh Produce, Spices & Condiments, Beverages | Cooking Equipment, Serving Ware, Dining Sets, Linens, Transport Equipment, Other Equipment |
| Counted as | a quantity in kg, g, litre, ml, pieces, boxes, bags, bunches, dozen or units | a total, split into available, in use (out at an event), damaged and lost |
| Also stored | cost per unit, reorder point and quantity, expiry date (with how many days ahead to warn), supplier, storage place | cost per unit, supplier, storage place |

Several items can be added at once, and ingredient stock is changed with **Restocked (+)**,
**Used or wasted (−)** or **Counted (set)**; the reason is added to the item's notes.

Every save works out the item's status:

- ingredients: `expired`, `expiring-soon`, `out-of-stock` (quantity 0), `low-stock` or `active`;
- equipment: `out-of-stock` (none available), `low-stock` or `active`.

"Low" means at or below the item's low-stock level: its own threshold if set, else its reorder
point, else 10 for ingredients and 5 for equipment.

The available and in-use counts of equipment only change through check-out and check-in, and the
total can't be set below what is currently out at events.

## Logistics: pack lists

A pack list is the equipment for one event: the event's name, date, place and guest count, the
equipment and quantities, the staff going, the timings (packing deadline, transport, setup, event,
teardown, return) and any instructions.

A pack list can be started by hand in **Logistics**, or from an order: **Pack list** in the order's
details (caterer **Orders**) creates a draft with the event's name, date, start time, place, guest
count and special instructions filled in, linked to the order, and opens it for editing. An order
gets one pack list; pressing the button again opens the existing one. A pack list needs at least
one equipment item before it can be checked out.

```
Packing:        draft → ready to pack → packed      (or cancelled)
                           │ check out (from any packing status)
Out at events:  out at event → on the way → on site → completed
                           │ check in (from any of these)
Returned
```

- **Before check-out** the equipment list can still change; afterwards it can't.
- **Check out** needs the name of the person taking it. It fails if any item doesn't have enough
  available, and otherwise moves the quantities from available to in use.
- **Check in** needs the name of the person returning it, and can report items that came back
  damaged, broken or lost, with how many and an estimated replacement cost. Everything else goes
  back to available; reported items move to damaged or lost, and their costs are added up as the
  pack list's damage and loss charges.
- **Deleting** a pack list that is still out returns its equipment to stock first.

The pack list's detail view shows what was packed, who took it out and brought it back, and any
damage and losses.

## API

All routes are under `/api/inventory` and need a signed-in caterer (`backend/routes/inventory.js`).

| Route | What it does |
|---|---|
| `GET /items`, `GET /items/:id` | List (filter by type, category, status, search) or read items |
| `POST /items`, `PUT /items/:id`, `DELETE /items/:id` | Add, edit or delete an item |
| `POST /items/:id/adjust-stock` | Add to or take from an ingredient's quantity, with a reason |
| `GET /alerts/low-stock`, `/alerts/expiring`, `/alerts/expired` | Items that need attention |
| `GET /statistics` | Counts and stock value for the Inventory page |
| `GET /pack-lists`, `GET /pack-lists/:id` | List or read pack lists |
| `POST /pack-lists`, `PUT /pack-lists/:id`, `DELETE /pack-lists/:id` | Create, edit or delete a pack list |
| `POST /pack-lists/from-order` | Start a draft from one of the caterer's orders (`409` with `packListId` if it already has one) |
| `POST /pack-lists/:id/check-out`, `/check-in` | Move equipment out to an event and back |

## Where it lives in the code

| Part | Files |
|---|---|
| Pages | `src/views/CateringProviderInventory.vue`, `src/views/CateringProviderEquipmentLogistics.vue` |
| API | `backend/routes/inventory.js` |
| Data | `backend/models/InventoryItem.js`, `backend/models/PackList.js` |
| Tests | `backend/tests/packLists.test.mjs` (pack lists from orders, check-out) |

## Not built yet

- The data model has room for check-out signatures and photos, but the pages don't collect them.
- Inventory items and stock adjustments don't have automated tests yet.
