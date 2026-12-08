import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/loadTs.mjs';

const { paymentStatusLabel, paymentMethodLabel } = loadTs('app/dashboard/payments/paymentLabels.ts');

test('payment and invoice statuses are shown in Indonesian', () => {
  assert.equal(paymentStatusLabel('submitted'), 'Menunggu verifikasi');
  assert.equal(paymentStatusLabel('payment_submitted'), 'Menunggu verifikasi');
  assert.equal(paymentStatusLabel(' Completed '), 'Diterima');
  assert.equal(paymentStatusLabel('rejected'), 'Ditolak');
  assert.equal(paymentStatusLabel('unpaid'), 'Belum dibayar');
  assert.equal(paymentStatusLabel('overdue'), 'Terlambat');
  assert.equal(paymentStatusLabel('paid'), 'Lunas');
});

test('payment methods are shown in Indonesian', () => {
  assert.equal(paymentMethodLabel('cash'), 'Tunai');
  assert.equal(paymentMethodLabel('bank_transfer'), 'Transfer Bank');
  assert.equal(paymentMethodLabel('qris'), 'QRIS');
});

test('an unknown value is shown as sent, and a missing one as a dash', () => {
  assert.equal(paymentStatusLabel('on_hold'), 'on_hold');
  assert.equal(paymentStatusLabel(null), '-');
  assert.equal(paymentMethodLabel(''), '-');
});
