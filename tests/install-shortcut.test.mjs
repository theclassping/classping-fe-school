import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/loadTs.mjs';

const { INSTALL_SNOOZE_MS, installGuide, isInstallSnoozed } = loadTs('lib/installShortcut.ts');

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

const env = (userAgent, extra = {}) => ({ userAgent, maxTouchPoints: 5, standalone: false, ...extra });

test('invites phones and tablets with the guide their browser supports', () => {
  assert.equal(installGuide(env(ANDROID)), 'android');
  assert.equal(installGuide(env(IPHONE)), 'ios');
  assert.equal(installGuide(env(MAC, { maxTouchPoints: 5 })), 'ios');
});

test('stays quiet on desktop computers and once installed', () => {
  assert.equal(installGuide(env(MAC, { maxTouchPoints: 0 })), null);
  assert.equal(installGuide(env(WINDOWS, { maxTouchPoints: 0 })), null);
  assert.equal(installGuide(env(ANDROID, { standalone: true })), null);
  assert.equal(installGuide(env(IPHONE, { standalone: true })), null);
});

test('sends in-app browsers to the real browser first', () => {
  assert.equal(installGuide(env(`${IPHONE} Instagram 350.0.0.0`)), 'in-app');
  assert.equal(installGuide(env(ANDROID.replace('Pixel 8)', 'Pixel 8; wv)'))), 'in-app');
});

test('keeps a dismissed invitation away for two weeks only', () => {
  const now = 1_800_000_000_000;
  assert.equal(isInstallSnoozed(null, now), false);
  assert.equal(isInstallSnoozed('not-a-date', now), false);
  assert.equal(isInstallSnoozed(String(now - 60_000), now), true);
  assert.equal(isInstallSnoozed(String(now - INSTALL_SNOOZE_MS - 1), now), false);
});
