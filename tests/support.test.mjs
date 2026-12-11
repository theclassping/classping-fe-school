import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/loadTs.mjs';

const { supportMessage, supportWhatsAppHref, supportEmailHref, currentSupportContext, setSupportIdentity, visibleErrorText, SUPPORT_WHATSAPP, SUPPORT_EMAIL } = loadTs('lib/support.ts');

test('the help message says who is asking, from where and about what', () => {
  const message = supportMessage({ school: 'TK Pelangi · Cabang Utama', account: 'Sari (Guru)', contact: 'sari@example.com', page: '/dashboard/students', topic: 'Menambah siswa', error: 'NIS sudah dipakai.' });
  assert.equal(message, [
    'Halo tim ClassPing, saya butuh bantuan di Portal Sekolah.', '',
    'Sekolah: TK Pelangi · Cabang Utama', 'Akun: Sari (Guru) · sari@example.com', 'Halaman: /dashboard/students', 'Sedang: Menambah siswa', 'Pesan galat: NIS sudah dipakai.', '',
    'Kendala saya: ',
  ].join('\n'));
});

test('details that are not known are left out, and long errors are cut', () => {
  assert.equal(supportMessage(), 'Halo tim ClassPing, saya butuh bantuan di Portal Sekolah.\n\nKendala saya: ');
  const long = supportMessage({ error: 'x'.repeat(600) });
  assert.ok(long.includes('…'));
  assert.ok(long.length < 400);
});

test('links go to the ClassPing WhatsApp line and mailbox with the message filled in', () => {
  const whatsapp = new URL(supportWhatsAppHref({ topic: 'Masuk ke portal' }));
  assert.equal(whatsapp.origin + whatsapp.pathname, `https://wa.me/${SUPPORT_WHATSAPP}`);
  assert.ok(whatsapp.searchParams.get('text').includes('Sedang: Masuk ke portal'));
  const email = supportEmailHref({ topic: 'Membuat tagihan' });
  assert.ok(email.startsWith(`mailto:${SUPPORT_EMAIL}?subject=`));
  assert.ok(decodeURIComponent(email).includes('Bantuan ClassPing: Membuat tagihan'));
});

test('help links anywhere on the page name the signed-in user', () => {
  setSupportIdentity({ school: 'TK Pelangi', account: 'Sari (Guru)', contact: 'sari@example.com' });
  assert.deepEqual(currentSupportContext({ page: '/dashboard', topic: 'Membuat tagihan' }), { school: 'TK Pelangi', account: 'Sari (Guru)', contact: 'sari@example.com', page: '/dashboard', topic: 'Membuat tagihan' });
  setSupportIdentity({});
});

test('error text is read from alerts on the page, skipping duplicates and notices that opt out', () => {
  const alert = (text, off = false, inOff = false) => ({ innerText: text, textContent: text, closest: () => (inOff ? {} : null), off });
  const elements = [alert('Gagal menyimpan.'), alert('  Gagal   menyimpan. '), alert('Koneksi terputus.'), alert('Di dalam menu bantuan', false, true), alert('')];
  const root = { querySelectorAll: (selector) => { assert.ok(selector.includes('role="alert"')); return elements; } };
  assert.equal(visibleErrorText(root), 'Gagal menyimpan. | Koneksi terputus.');
});
