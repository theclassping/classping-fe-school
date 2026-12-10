import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/loadTs.mjs';

const { toLoginIdentifier } = loadTs('lib/loginIdentifier.ts');

test('input with @ is sent as email', () => {
  assert.deepEqual(toLoginIdentifier('  parent@example.com '), { email: 'parent@example.com' });
});

test('phone numbers are sent in local 08 form without separators', () => {
  assert.deepEqual(toLoginIdentifier('081234567890'), { phone_number: '081234567890' });
  assert.deepEqual(toLoginIdentifier('0812-3456 7890'), { phone_number: '081234567890' });
  assert.deepEqual(toLoginIdentifier('+62 812 3456 7890'), { phone_number: '081234567890' });
  assert.deepEqual(toLoginIdentifier('6281234567890'), { phone_number: '081234567890' });
});
