import express from 'express';
import mongoose from 'mongoose';
import InventoryItem from '../models/InventoryItem.js';
import PackList from '../models/PackList.js';
import Order from '../models/Order.js';
import { dayKey } from '../utils/availability.js';
import { authenticate, isCateringProvider } from '../middleware/auth.js';
import { sendError, validateObjectId, httpError } from '../utils/errors.js';

const router = express.Router();
router.param('id', validateObjectId);

// All routes require authentication and catering provider role
router.use(authenticate, isCateringProvider);

// ============================================
// INVENTORY ITEMS ROUTES
// ============================================

// Get all inventory items for the provider
router.get('/items', async (req, res) => {
  try {
    const { itemType, category, status, search } = req.query;
    
    const providerId = req.user.userId || req.user._id;
    let query = { providerId: providerId };
    
    if (itemType) query.itemType = itemType;
    if (category) query.category = category;
    if (status) query.status = status;
    if (typeof search === 'string' && search.trim()) {
      // Matched as typed: symbols like ( or .* are not patterns
      const typed = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ itemName: typed }, { description: typed }];
    }
    
    const items = await InventoryItem.find(query)
      .sort({ itemName: 1 })
      .lean();
    
    res.json(items);
  } catch (error) {
    console.error('Error fetching inventory:', error);
    sendError(res, error, { message: 'Failed to fetch inventory items' });
  }
});

// Get single inventory item
router.get('/items/:id', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const item = await InventoryItem.findOne({
      _id: req.params.id,
      providerId: providerId
    });
    
    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }
    
    res.json(item);
  } catch (error) {
    console.error('Error fetching item:', error);
    sendError(res, error, { message: 'Failed to fetch item' });
  }
});

// Create new inventory item
router.post('/items', async (req, res) => {
  try {
    // The JWT stores userId, not _id
    const providerId = req.user.userId || req.user._id;
    
    if (!providerId) {
      return res.status(401).json({ message: 'User not authenticated properly' });
    }
    
    // 1. 自动接收所有前端传来的数据（包括 lowStockThreshold）
    const { _id, inUseQuantity, damagedQuantity, lostQuantity, status, ...body } = req.body;
    const itemData = {
      ...body,
      providerId: providerId,
      lastUpdatedBy: providerId
    };
    
    // 👇 2. 新增这 3 行：如果没有传警告线，就设定默认值
    if (itemData.lowStockThreshold === undefined || itemData.lowStockThreshold === null) {
      itemData.lowStockThreshold = itemData.itemType === 'consumable' ? 10 : 5;
    }
    
    // Set initial availability for equipment
    if (itemData.itemType === 'equipment') {
      itemData.availableQuantity = itemData.totalQuantity || 0;
    }
    
    const item = new InventoryItem(itemData);
    await item.save();
    
    res.status(201).json(item);
  } catch (error) {
    console.error('Error creating item:', error);
    sendError(res, error, { message: 'Failed to create item', error: error.message });
  }
});

// Update inventory item
router.put('/items/:id', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const item = await InventoryItem.findOne({
      _id: req.params.id,
      providerId: providerId
    });
    
    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }
    
    // Update fields
    // Counters below are maintained by check-out / check-in and must not be overwritten
    const protectedFields = ['providerId', '_id', 'itemType', 'availableQuantity', 'inUseQuantity', 'status', 'createdAt', 'updatedAt'];
    Object.keys(req.body).forEach(key => {
      if (!protectedFields.includes(key)) {
        item[key] = req.body[key];
      }
    });
    
    item.lastUpdatedBy = providerId;
    
   // Recalculate availability for equipment
    if (item.itemType === 'equipment') {
      const usedQuantity = (item.inUseQuantity || 0) + (item.damagedQuantity || 0) + (item.lostQuantity || 0);
      if (Number(item.totalQuantity) < (item.inUseQuantity || 0)) {
        return res.status(400).json({ message: `Total cannot be less than the ${item.inUseQuantity} unit(s) currently checked out` });
      }
      item.availableQuantity = Math.max(0, Number(item.totalQuantity) - usedQuantity);
    }

    await item.save();
    
    res.json(item);
  } catch (error) {
    console.error('Error updating item:', error);
    sendError(res, error, { message: 'Failed to update item' });
  }
});

// Delete inventory item
router.delete('/items/:id', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const item = await InventoryItem.findOneAndDelete({
      _id: req.params.id,
      providerId: providerId
    });
    
    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }
    
    res.json({ message: 'Item deleted successfully' });
  } catch (error) {
    console.error('Error deleting item:', error);
    sendError(res, error, { message: 'Failed to delete item' });
  }
});

// Adjust stock (consumables)
router.post('/items/:id/adjust-stock', async (req, res) => {
  try {
    const { reason } = req.body;
    const adjustment = Number(req.body.adjustment);
    const providerId = req.user.userId || req.user._id;

    if (!Number.isFinite(adjustment) || adjustment === 0) {
      return res.status(400).json({ message: 'Adjustment must be a non-zero number' });
    }
    
    const item = await InventoryItem.findOne({
      _id: req.params.id,
      providerId: providerId,
      itemType: 'consumable'
    });
    
    if (!item) {
      return res.status(404).json({ message: 'Consumable item not found' });
    }
    
    item.quantity = Math.max(0, item.quantity + adjustment);
    
    if (adjustment > 0) {
      item.lastRestocked = new Date();
    }
    
    item.lastUpdatedBy = providerId;
    item.notes = reason ? `${item.notes || ''}\n${new Date().toISOString()}: ${reason}` : item.notes;
    
    await item.save();
    
    res.json(item);
  } catch (error) {
    console.error('Error adjusting stock:', error);
    sendError(res, error, { message: 'Failed to adjust stock' });
  }
});

// Low-stock items, using the same rule as the item status (InventoryItem.isLowStock)
const findLowStockItems = async (providerId) => {
  const items = await InventoryItem.find({ providerId }).sort({ itemName: 1 });
  return items.filter(item => item.isLowStock);
};

// Get low stock alerts
router.get('/alerts/low-stock', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const lowStockItems = await findLowStockItems(providerId);
    res.json(lowStockItems);
  } catch (error) {
    console.error('Error fetching low stock alerts:', error);
    sendError(res, error, { message: 'Failed to fetch low stock alerts' });
  }
});

// Get expiration alerts
router.get('/alerts/expiring', async (req, res) => {
  try {
    const now = new Date();
    const providerId = req.user.userId || req.user._id;
    const items = await InventoryItem.find({
      providerId: providerId,
      itemType: 'consumable',
      expirationDate: { $exists: true }
    }).lean();
    
    // Filter items expiring within their alert window
    const expiringItems = items.filter(item => {
      if (!item.expirationDate) return false;
      const daysUntilExpiry = Math.ceil((new Date(item.expirationDate) - now) / (1000 * 60 * 60 * 24));
      return daysUntilExpiry > 0 && daysUntilExpiry <= (item.daysBeforeExpiryAlert || 7);
    }).sort((a, b) => new Date(a.expirationDate) - new Date(b.expirationDate));
    
    res.json(expiringItems);
  } catch (error) {
    console.error('Error fetching expiration alerts:', error);
    sendError(res, error, { message: 'Failed to fetch alerts' });
  }
});

// Get expired items
router.get('/alerts/expired', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const items = await InventoryItem.find({
      providerId: providerId,
      itemType: 'consumable',
      expirationDate: { $lt: new Date() }
    }).sort({ expirationDate: 1 });
    
    res.json(items);
  } catch (error) {
    console.error('Error fetching expired items:', error);
    sendError(res, error, { message: 'Failed to fetch expired items' });
  }
});

// Get inventory statistics
router.get('/statistics', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    
    // Count by type
    const consumablesCount = await InventoryItem.countDocuments({ 
      providerId, 
      itemType: 'consumable' 
    });
    
    const equipmentCount = await InventoryItem.countDocuments({ 
      providerId, 
      itemType: 'equipment' 
    });
    
    // Low stock count (same rule as the low-stock alert list)
    const lowStockCount = (await findLowStockItems(providerId)).length;
    
    // Expiring soon count (same per-item alert window as the expiring alert list)
    const now = new Date();
    const datedItems = await InventoryItem.find({
      providerId,
      itemType: 'consumable',
      expirationDate: { $gte: now }
    }).select('expirationDate daysBeforeExpiryAlert').lean();
    const expiringSoonCount = datedItems.filter(item => {
      const daysUntilExpiry = Math.ceil((new Date(item.expirationDate) - now) / (1000 * 60 * 60 * 24));
      return daysUntilExpiry > 0 && daysUntilExpiry <= (item.daysBeforeExpiryAlert || 7);
    }).length;
    
    // Out of stock count
    const outOfStockCount = await InventoryItem.countDocuments({
      providerId,
      itemType: 'consumable',
      quantity: 0
    });
    
    // Total inventory value
    const consumables = await InventoryItem.find({
      providerId,
      itemType: 'consumable'
    }).select('quantity costPerUnit');
    
    const totalValue = consumables.reduce((sum, item) => {
      return sum + (item.quantity * item.costPerUnit);
    }, 0);
    
    res.json({
      consumablesCount,
      equipmentCount,
      lowStockCount,
      expiringSoonCount,
      outOfStockCount,
      totalValue
    });
  } catch (error) {
    console.error('Error fetching statistics:', error);
    sendError(res, error, { message: 'Failed to fetch statistics' });
  }
});

// ============================================
// PACK LIST ROUTES
// ============================================

// Get all pack lists
router.get('/pack-lists', async (req, res) => {
  try {
    const { status, startDate, endDate } = req.query;
    const providerId = req.user.userId || req.user._id;
    
    let query = { providerId: providerId };
    
    if (status) query.status = status;
    if (startDate || endDate) {
      query.eventDate = {};
      if (startDate) query.eventDate.$gte = new Date(startDate);
      if (endDate) query.eventDate.$lte = new Date(endDate);
    }
    
    const packLists = await PackList.find(query)
      .populate('equipment.equipmentId', 'itemName category')
      .populate('orderId', 'orderNumber')
      .sort({ eventDate: -1 });
    
    res.json(packLists);
  } catch (error) {
    console.error('Error fetching pack lists:', error);
    sendError(res, error, { message: 'Failed to fetch pack lists' });
  }
});

// Get single pack list
router.get('/pack-lists/:id', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const packList = await PackList.findOne({
      _id: req.params.id,
      providerId: providerId
    }).populate('equipment.equipmentId', 'itemName category unit');
    
    if (!packList) {
      return res.status(404).json({ message: 'Pack list not found' });
    }
    
    res.json(packList);
  } catch (error) {
    console.error('Error fetching pack list:', error);
    sendError(res, error, { message: 'Failed to fetch pack list' });
  }
});

// Statuses in which equipment is out of the warehouse
const OUT_STATUSES = ['checked-out', 'in-transit', 'on-site', 'completed'];
// Statuses from which a pack list can be checked out
const PACKABLE_STATUSES = ['draft', 'ready-to-pack', 'packed'];

/**
 * Validates and normalises the equipment lines of a pack list:
 * - every item must be equipment owned by this provider
 * - quantities must be whole numbers >= 1 and not exceed what is available
 * Returns { equipment, equipmentValue } or throws an error with status 400.
 */
const validateEquipmentLines = async (providerId, lines) => {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw httpError(400, 'Add at least one equipment item');
  }

  // Merge duplicate lines for the same equipment
  const merged = new Map();
  for (const line of lines) {
    const id = String(line?.equipmentId?._id || line?.equipmentId || '');
    const quantity = Number(line?.quantity);
    if (!mongoose.Types.ObjectId.isValid(id)) throw httpError(400, 'Please select the equipment for every line');
    if (!Number.isInteger(quantity) || quantity < 1) throw httpError(400, 'Equipment quantity must be a whole number of at least 1');
    merged.set(id, (merged.get(id) || 0) + quantity);
  }

  const items = await InventoryItem.find({ _id: { $in: [...merged.keys()] }, providerId, itemType: 'equipment' });
  const byId = new Map(items.map(item => [String(item._id), item]));

  let equipmentValue = 0;
  const equipment = [];
  for (const [id, quantity] of merged) {
    const item = byId.get(id);
    if (!item) throw httpError(400, 'One of the selected equipment items was not found in your inventory');
    if (quantity > item.availableQuantity) {
      throw httpError(400, `Only ${item.availableQuantity} "${item.itemName}" available (requested ${quantity})`);
    }
    equipmentValue += quantity * (item.costPerUnit || 0);
    equipment.push({ equipmentId: item._id, quantity, status: 'checked-out' });
  }
  return { equipment, equipmentValue };
};

// orderId is not here: only /pack-lists/from-order links a pack list to an order, after checking it is the caterer's
const PACK_LIST_FIELDS = [
  'eventName', 'eventDate', 'eventLocation', 'guestCount', 'assignedStaff',
  'packingDeadline', 'transportTime', 'setupTime', 'eventStartTime', 'eventEndTime',
  'teardownTime', 'returnTime', 'specialInstructions', 'internalNotes', 'clientBilled'
];

const pickPackListFields = (body) => {
  const data = {};
  for (const field of PACK_LIST_FIELDS) {
    if (body[field] === undefined) continue;
    // Empty date inputs arrive as '' -> store as null
    data[field] = body[field] === '' ? null : body[field];
  }
  return data;
};

// Create pack list
router.post('/pack-lists', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const { equipment, equipmentValue } = await validateEquipmentLines(providerId, req.body.equipment);

    const packList = new PackList({
      ...pickPackListFields(req.body),
      equipment,
      equipmentValue,
      status: PACKABLE_STATUSES.includes(req.body.status) ? req.body.status : 'draft',
      providerId: providerId
    });
    await packList.save();

    res.status(201).json(packList);
  } catch (error) {
    console.error('Error creating pack list:', error.message);
    sendError(res, error, { message: 'Failed to create pack list' });
  }
});

// Start a draft pack list from one of the caterer's orders, with the event already filled in
router.post('/pack-lists/from-order', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const { orderId } = req.body;
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ message: 'A valid order is required' });
    }
    const order = await Order.findOne({ _id: orderId, providerId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (order.status === 'cancelled') {
      return res.status(400).json({ message: 'This order is cancelled, so it needs no pack list' });
    }
    const existing = await PackList.findOne({ orderId: order._id, providerId }).select('_id');
    if (existing) {
      return res.status(409).json({ message: 'This order already has a pack list', packListId: existing._id });
    }

    // The order's time is Malaysian local time on the event day
    const time = /^\d{2}:\d{2}$/.test(order.eventTime || '') ? order.eventTime : null;
    const packList = await PackList.create({
      providerId,
      orderId: order._id,
      eventName: [order.customerName, order.packageName].filter(Boolean).join(' · ') || order.orderNumber,
      eventDate: order.eventDate,
      eventLocation: order.location,
      guestCount: order.numberOfPax,
      eventStartTime: time ? new Date(`${dayKey(order.eventDate)}T${time}:00+08:00`) : null,
      specialInstructions: order.specialRequests || '',
      status: 'draft'
    });
    res.status(201).json(packList);
  } catch (error) {
    console.error('Error creating pack list from order:', error.message);
    sendError(res, error, { message: 'Failed to create pack list' });
  }
});

// Update pack list (details always; equipment only before check-out)
router.put('/pack-lists/:id', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const packList = await PackList.findOne({
      _id: req.params.id,
      providerId: providerId
    });

    if (!packList) {
      return res.status(404).json({ message: 'Pack list not found' });
    }

    packList.set(pickPackListFields(req.body));

    if (req.body.equipment !== undefined) {
      if (!PACKABLE_STATUSES.includes(packList.status)) {
        return res.status(400).json({ message: 'Equipment cannot be changed after the pack list has been checked out' });
      }
      const { equipment, equipmentValue } = await validateEquipmentLines(providerId, req.body.equipment);
      packList.equipment = equipment;
      packList.equipmentValue = equipmentValue;
    }

    if (req.body.status !== undefined && req.body.status !== packList.status) {
      // Check-out and check-in have their own endpoints because they move stock
      const allowed = OUT_STATUSES.includes(packList.status)
        ? OUT_STATUSES
        : [...PACKABLE_STATUSES, 'cancelled'];
      if (!allowed.includes(req.body.status)) {
        return res.status(400).json({ message: `Cannot change status from ${packList.status} to ${req.body.status}` });
      }
      packList.status = req.body.status;
    }

    await packList.save();

    res.json(packList);
  } catch (error) {
    console.error('Error updating pack list:', error.message);
    sendError(res, error, { message: 'Failed to update pack list' });
  }
});

// Check out equipment
router.post('/pack-lists/:id/check-out', async (req, res) => {
  try {
    const { checkedOutBy, checkoutNotes, checkoutPhotos } = req.body;
    const providerId = req.user.userId || req.user._id;

    const packList = await PackList.findOne({
      _id: req.params.id,
      providerId: providerId
    });

    if (!packList) {
      return res.status(404).json({ message: 'Pack list not found' });
    }
    if (!PACKABLE_STATUSES.includes(packList.status)) {
      return res.status(400).json({ message: `This pack list is already ${packList.status}` });
    }
    if (!checkedOutBy?.name) {
      return res.status(400).json({ message: 'Name of the person checking out is required' });
    }
    // A draft made from an order starts empty
    if (packList.equipment.length === 0) {
      return res.status(400).json({ message: 'Add equipment to this pack list before checking it out' });
    }

    // Validate everything first so stock is never partially updated
    const items = await InventoryItem.find({
      _id: { $in: packList.equipment.map(line => line.equipmentId) },
      providerId,
      itemType: 'equipment'
    });
    const byId = new Map(items.map(item => [String(item._id), item]));
    for (const line of packList.equipment) {
      const item = byId.get(String(line.equipmentId));
      if (!item) {
        return res.status(400).json({ message: 'An item in this pack list no longer exists in your inventory' });
      }
      if (line.quantity > item.availableQuantity) {
        return res.status(400).json({ message: `Only ${item.availableQuantity} "${item.itemName}" available (pack list needs ${line.quantity})` });
      }
    }

    for (const line of packList.equipment) {
      const item = byId.get(String(line.equipmentId));
      item.availableQuantity -= line.quantity;
      item.inUseQuantity += line.quantity;
      await item.save();
    }

    packList.checkedOutAt = new Date();
    packList.checkedOutBy = checkedOutBy;
    packList.checkoutNotes = checkoutNotes;
    packList.checkoutPhotos = checkoutPhotos || [];
    packList.status = 'checked-out';

    await packList.save();

    res.json(packList);
  } catch (error) {
    console.error('Error checking out:', error.message);
    sendError(res, error, { message: 'Failed to check out equipment' });
  }
});

// Check in equipment
router.post('/pack-lists/:id/check-in', async (req, res) => {
  try {
    const { checkedInBy, checkinNotes, checkinPhotos } = req.body;
    const providerId = req.user.userId || req.user._id;

    const packList = await PackList.findOne({
      _id: req.params.id,
      providerId: providerId
    });

    if (!packList) {
      return res.status(404).json({ message: 'Pack list not found' });
    }
    if (!OUT_STATUSES.includes(packList.status)) {
      return res.status(400).json({ message: packList.status === 'checked-in'
        ? 'This pack list has already been checked in'
        : 'Equipment must be checked out before it can be checked in' });
    }
    if (!checkedInBy?.name) {
      return res.status(400).json({ message: 'Name of the person checking in is required' });
    }

    // Validate the damage / loss report against what was actually packed
    const damageItems = req.body.damageReport?.hasDamage !== false ? (req.body.damageReport?.items || []) : [];
    const packedById = new Map(packList.equipment.map(line => [String(line.equipmentId), line.quantity]));
    const issueTotals = new Map();
    for (const damage of damageItems) {
      const id = String(damage?.equipmentId || '');
      const quantity = Number(damage?.quantity);
      if (!packedById.has(id)) {
        return res.status(400).json({ message: 'Damage report contains equipment that is not in this pack list' });
      }
      if (!['damaged', 'lost', 'broken'].includes(damage.issueType)) {
        return res.status(400).json({ message: 'Issue type must be damaged, lost or broken' });
      }
      if (!Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({ message: 'Damaged / lost quantity must be a whole number of at least 1' });
      }
      if (Number(damage.estimatedCost) < 0) {
        return res.status(400).json({ message: 'Estimated cost cannot be negative' });
      }
      issueTotals.set(id, (issueTotals.get(id) || 0) + quantity);
      if (issueTotals.get(id) > packedById.get(id)) {
        return res.status(400).json({ message: 'Damaged / lost quantity cannot exceed the quantity packed' });
      }
    }

    // Return stock: packed - damaged - lost goes back to available
    for (const line of packList.equipment) {
      const item = await InventoryItem.findOne({ _id: line.equipmentId, providerId });
      if (!item) continue;
      const issues = damageItems.filter(d => String(d.equipmentId) === String(line.equipmentId));
      const lost = issues.filter(d => d.issueType === 'lost').reduce((sum, d) => sum + Number(d.quantity), 0);
      const damaged = issues.filter(d => d.issueType !== 'lost').reduce((sum, d) => sum + Number(d.quantity), 0);

      item.lostQuantity += lost;
      item.damagedQuantity += damaged;
      item.inUseQuantity = Math.max(0, item.inUseQuantity - line.quantity);
      item.availableQuantity += line.quantity - lost - damaged;
      await item.save();
    }

    packList.checkedInAt = new Date();
    packList.checkedInBy = checkedInBy;
    packList.checkinNotes = checkinNotes;
    packList.checkinPhotos = checkinPhotos || [];
    packList.status = 'checked-in';

    packList.damageReport = {
      hasDamage: damageItems.length > 0,
      items: damageItems.map(d => ({ ...d, quantity: Number(d.quantity), estimatedCost: Number(d.estimatedCost) || 0 }))
    };
    packList.damageCharges = damageItems
      .filter(d => d.issueType !== 'lost')
      .reduce((sum, d) => sum + (Number(d.estimatedCost) || 0), 0);
    packList.lossCharges = damageItems
      .filter(d => d.issueType === 'lost')
      .reduce((sum, d) => sum + (Number(d.estimatedCost) || 0), 0);

    await packList.save();

    res.json(packList);
  } catch (error) {
    console.error('Error checking in:', error.message);
    sendError(res, error, { message: 'Failed to check in equipment' });
  }
});

// Delete pack list
router.delete('/pack-lists/:id', async (req, res) => {
  try {
    const providerId = req.user.userId || req.user._id;
    const packList = await PackList.findOne({
      _id: req.params.id,
      providerId: providerId
    });

    if (!packList) {
      return res.status(404).json({ message: 'Pack list not found' });
    }

    // If equipment is still out, return it to stock
    if (OUT_STATUSES.includes(packList.status)) {
      for (const line of packList.equipment) {
        const item = await InventoryItem.findOne({ _id: line.equipmentId, providerId });
        if (item) {
          item.inUseQuantity = Math.max(0, item.inUseQuantity - line.quantity);
          item.availableQuantity += line.quantity;
          await item.save();
        }
      }
    }

    await PackList.findByIdAndDelete(req.params.id);

    res.json({ message: 'Pack list deleted successfully' });
  } catch (error) {
    console.error('Error deleting pack list:', error.message);
    sendError(res, error, { message: 'Failed to delete pack list' });
  }
});

export default router;
