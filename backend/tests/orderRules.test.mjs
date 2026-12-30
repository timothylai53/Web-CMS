import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paymentMoveProblem, statusMoveProblem, existingOrderDecision, payBy, slipProblem, PAY_WITHIN_HOURS } from '../utils/orderRules.js';

const order = (fields = {}) => ({ status: 'confirmed', paymentStatus: 'paid', paymentMethod: 'card', eventDate: new Date('2027-03-10'), ...fields });

test('a bank transfer can be confirmed or sent back to unpaid', () => {
  const transfer = order({ paymentStatus: 'pending_verification', paymentMethod: 'manual_transfer' });
  assert.equal(paymentMoveProblem(transfer, 'paid'), null);
  assert.equal(paymentMoveProblem(transfer, 'pending'), null);
});

test('a paid order never goes back to unpaid, and refunds only follow a cancellation', () => {
  assert.match(paymentMoveProblem(order(), 'pending'), /cancel the order/);
  assert.match(paymentMoveProblem(order(), 'pending_verification'), /cancel the order/);
  assert.ok(paymentMoveProblem(order(), 'refunded'));
  assert.ok(paymentMoveProblem(order(), 'refund_pending'));
});

test('on a cancelled order a transfer to check becomes a refund due, or turns out unpaid', () => {
  const cancelled = order({ status: 'cancelled', paymentStatus: 'pending_verification', paymentMethod: 'manual_transfer' });
  assert.equal(paymentMoveProblem(cancelled, 'refund_pending'), null);
  assert.equal(paymentMoveProblem(cancelled, 'pending'), null);
  assert.ok(paymentMoveProblem(cancelled, 'paid'));
});

test('a refund is only marked through the refund step, and a refunded payment is final', () => {
  assert.ok(paymentMoveProblem(order({ status: 'cancelled', paymentStatus: 'refund_pending' }), 'refunded'));
  assert.ok(paymentMoveProblem(order({ status: 'cancelled', paymentStatus: 'refunded' }), 'pending'));
});

test('an order is completed only once it is paid and the event day has come', () => {
  const eventDay = new Date('2027-03-10T02:00:00Z'); // 10 Mar, 10am in Malaysia
  assert.match(statusMoveProblem(order({ paymentStatus: 'pending_verification' }), 'completed', eventDay), /payment as received/);
  assert.match(statusMoveProblem(order(), 'completed', new Date('2027-03-09T15:00:00Z')), /from the event day \(10 Mar 2027\)/);
  assert.equal(statusMoveProblem(order(), 'completed', eventDay), null);
});

test('finished orders stay finished; anything else can move between the open stages', () => {
  assert.match(statusMoveProblem(order({ status: 'cancelled' }), 'confirmed'), /cancelled, so its status can't change/);
  assert.match(statusMoveProblem(order({ status: 'completed' }), 'pending'), /completed, so its status can't change/);
  assert.equal(statusMoveProblem(order({ status: 'confirmed', paymentStatus: 'pending' }), 'pending'), null);
  assert.equal(statusMoveProblem(order({ status: 'pending', paymentStatus: 'pending' }), 'cancelled'), null);
});

test('an unpaid online attempt makes way for a new one, but a payment never gets lost', () => {
  const attempt = order({ status: 'pending', paymentStatus: 'pending', paymentIntentId: 'pi_1' });
  assert.equal(existingOrderDecision(attempt, 'requires_payment_method'), 'replace');
  assert.equal(existingOrderDecision(attempt, 'canceled'), 'replace');
  assert.equal(existingOrderDecision(attempt, 'succeeded'), 'paid');
  assert.equal(existingOrderDecision(attempt, 'processing'), 'block');
});

test('a bank transfer order or a paid order is never replaced', () => {
  assert.equal(existingOrderDecision(order({ paymentMethod: 'manual_transfer', paymentStatus: 'pending_verification' }), null), 'block');
  assert.equal(existingOrderDecision(order({ status: 'pending', paymentStatus: 'paid', paymentIntentId: 'pi_2' }), 'succeeded'), 'block');
});

test('an accepted quote is paid within 48 hours, or by the start of the event day if sooner', () => {
  assert.equal(PAY_WITHIN_HOURS, 48);
  const accepted = new Date('2027-03-01T04:00:00Z');
  assert.equal(payBy(accepted, new Date('2027-03-20')).toISOString(), '2027-03-03T04:00:00.000Z');
  // Event on 2 March: pay before it starts (midnight Malaysia time)
  assert.equal(payBy(accepted, new Date('2027-03-02')).toISOString(), '2027-03-01T16:00:00.000Z');
  // Quotes accepted before this rule have no deadline
  assert.equal(payBy(null, new Date('2027-03-20')), null);
});

test('a transfer slip is taken only for a bank transfer that is still waiting to be checked', () => {
  const transfer = { paymentMethod: 'manual_transfer', status: 'pending', paymentStatus: 'pending_verification' };
  assert.equal(slipProblem(transfer), null);
  assert.equal(slipProblem({ ...transfer, paymentStatus: 'pending' }), null, 'after the caterer found no money');
  assert.equal(slipProblem({ ...transfer, status: 'confirmed' }), null);
  assert.match(slipProblem({ ...transfer, paymentMethod: 'card' }), /bank transfer/);
  assert.match(slipProblem({ ...transfer, status: 'cancelled' }), /cancelled/);
  assert.match(slipProblem({ ...transfer, paymentStatus: 'paid' }), /already/);
});
