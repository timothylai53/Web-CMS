import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withDb } from './helpers.mjs';

// The queries the busiest pages run, each checked against MongoDB's own query plan: none may read the
// whole collection. The running server builds the indexes when it starts (Mongoose's autoIndex).

const stagesOf = (plan) => {
  const stages = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.stage) stages.push(node.stage);
    for (const key of ['inputStage', 'queryPlan']) walk(node[key]);
    for (const child of node.inputStages || []) walk(child);
  };
  walk(plan);
  return stages;
};

const assertUsesIndex = async (label, cursor) => {
  const explained = await cursor.explain('queryPlanner');
  const stages = stagesOf(explained.queryPlanner.winningPlan);
  assert.ok(!stages.includes('COLLSCAN'), `${label} reads the whole collection (${stages.join(' > ')})`);
};

test('the busiest lists and checks use an index', async () => {
  await withDb(async () => {
    const [{ default: mongoose }, { default: Order }, { default: Quotation }, { default: User }, { Package, FoodItem }] = await Promise.all([
      import('mongoose'), import('../models/Order.js'), import('../models/Quotation.js'), import('../models/User.js'), import('../models/Menu.js')
    ]);
    // Make sure every index the models declare exists, as the server does on start-up
    await Promise.all([Order, Quotation, User, Package, FoodItem].map(model => model.init()));

    const id = new mongoose.Types.ObjectId();
    const day = new Date('2027-01-01T00:00:00Z');
    const nextDay = new Date('2027-01-02T00:00:00Z');

    await assertUsesIndex('My orders', Order.find({ userId: id }).sort({ createdAt: -1 }));
    await assertUsesIndex("A caterer's orders", Order.find({ providerId: id }).sort({ createdAt: -1 }));
    await assertUsesIndex('Bookings on a day', Order.find({ providerId: { $in: [id] }, eventDate: { $gte: day, $lt: nextDay }, status: { $ne: 'cancelled' } }));
    await assertUsesIndex('Order for a quote', Order.find({ quotationId: id }));
    await assertUsesIndex('Tidy-up: past orders', Order.find({ status: { $in: ['pending', 'confirmed', 'preparing'] }, eventDate: { $lt: day } }));

    await assertUsesIndex('My quotations', Quotation.find({ userId: id }).sort({ createdAt: -1 }));
    await assertUsesIndex("A caterer's quotations", Quotation.find({ providerId: id }).sort({ createdAt: -1 }));
    await assertUsesIndex('Same request already open', Quotation.find({ userId: id, providerId: id, packageId: id, eventDate: { $gte: day, $lt: nextDay } }));
    await assertUsesIndex('Tidy-up: past requests', Quotation.find({ status: { $in: ['pending', 'reviewed'] }, eventDate: { $lt: day } }));

    await assertUsesIndex('Live caterers', User.find({ role: 'cateringProvider', approvalStatus: 'approved', isActive: { $ne: false } }));
    await assertUsesIndex("A caterer's packages", Package.find({ providerId: { $in: [id] } }));
    await assertUsesIndex("A caterer's dishes", FoodItem.find({ providerId: id }).sort({ category: 1, name: 1 }));
  });
});
