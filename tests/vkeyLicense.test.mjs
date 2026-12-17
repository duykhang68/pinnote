/**
 * Tests cho ràng buộc "1 license key = 1 thiết bị" của Worker VKey.
 *
 * Chạy: node --import tsx --test tests/vkeyLicense.test.mjs
 * Dùng SQLite in-memory (node:sqlite) làm D1 giả + fetch giả lập Polar.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { addMonthsIso, handleVKeyLicense, VKEY_TRIAL_MONTHS } from '../worker/vkeyLicense.ts';

const MIGRATION_0016 = readFileSync(new URL('../migrations/0016_vkey_licensing.sql', import.meta.url), 'utf8');
const MIGRATION_0017 = readFileSync(new URL('../migrations/0017_vkey_license_key_binding.sql', import.meta.url), 'utf8');
const MIGRATION_0018 = readFileSync(new URL('../migrations/0018_vkey_trial_six_months.sql', import.meta.url), 'utf8');

const DEVICE_A = 'a'.repeat(64);
const DEVICE_B = 'b'.repeat(64);
const DEVICE_C = 'c'.repeat(64);
const DEVICE_D = 'd'.repeat(64);
const DEVICE_E = 'e'.repeat(64);
const BINARY_HASH = '1'.repeat(64);

const VALID_KEYS = new Map([
  ['VKEY-KEY-ONE', { expires_at: null, customer_id: 'cust_one' }],
  ['VKEY-KEY-TWO', { expires_at: '2030-01-01T00:00:00.000Z', customer_id: 'cust_two' }],
  ['VKEY-KEY-THREE', { expires_at: null, customer_id: 'cust_three' }],
]);

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url.includes('/v1/customer-portal/license-keys/validate')) {
    const body = JSON.parse(String(init?.body ?? '{}'));
    if (!VALID_KEYS.has(body.key)) {
      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    }
    return new Response(JSON.stringify(VALID_KEYS.get(body.key)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }
  throw new Error(`Unexpected fetch in test: ${url}`);
};
after(() => {
  globalThis.fetch = originalFetch;
});

/**
 * D1 giả trên node:sqlite. `hooks.beforeRun(sql, params)` cho phép chèn thao
 * tác đồng thời mô phỏng race condition giữa các request.
 */
function createDb({ apply0017 = true, hooks = {} } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(MIGRATION_0016);
  if (apply0017) sqlite.exec(MIGRATION_0017);
  return {
    sqlite,
    prepare(sql) {
      let params = [];
      const statement = {
        bind(...values) {
          params = values;
          return statement;
        },
        async run() {
          if (hooks.beforeRun) await hooks.beforeRun(sql, params);
          const info = sqlite.prepare(sql).run(...params);
          return { success: true, meta: { changes: Number(info.changes) } };
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...params) };
        },
        async first() {
          const rows = sqlite.prepare(sql).all(...params);
          return rows[0] ?? null;
        },
      };
      return statement;
    },
  };
}

function makeEnv(db) {
  return {
    PINNOTE_DB: db,
    // Seed 32 byte cố định chỉ dùng cho test — không phải secret thật.
    VKEY_ED25519_PRIVATE_KEY: Buffer.from(new Uint8Array(32).fill(7)).toString('base64'),
    POLAR_ORGANIZATION_ID: 'org-test',
    POLAR_ENV: 'production',
    VKEY_LICENSE_BENEFIT_ID: 'benefit-test',
    POLAR_CHECKOUT_LINK_VKEY: 'https://buy.polar.sh/test',
  };
}

function licenseRequest(deviceFingerprint, licenseKey, ip = '203.0.113.10') {
  const payload = {
    app_id: 'vkey',
    version: '1.3.0',
    build: '9',
    binary_hash: BINARY_HASH,
    device_fingerprint: deviceFingerprint,
  };
  if (licenseKey) payload.license_key = licenseKey;
  return new Request('https://shday.app/api/v1/vkey/license', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: JSON.stringify(payload),
  });
}

function decodeTokenPayload(token) {
  const parts = token.split('.');
  assert.equal(parts.length, 3);
  assert.equal(parts[0], 'vkey1');
  return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
}

function licenseRow(db, fingerprint) {
  return db.sqlite.prepare('SELECT * FROM vkey_licenses WHERE device_fingerprint = ?').get(fingerprint);
}

function bindings(db) {
  return db.sqlite.prepare('SELECT license_key_hash, device_fingerprint FROM vkey_license_bindings').all();
}

async function redeem(db, fingerprint, key, ip) {
  const response = await handleVKeyLicense(licenseRequest(fingerprint, key, ip), makeEnv(db));
  return { status: response.status, body: await response.json() };
}

test('thiết bị đầu tiên kích hoạt key thành công và binding thuộc về thiết bị đó', async () => {
  const db = createDb();
  const first = await redeem(db, DEVICE_A, 'VKEY-KEY-ONE');

  assert.equal(first.status, 200);
  assert.equal(first.body.ok, true);
  assert.equal(first.body.data.plan, 'paid_polar');
  assert.equal(first.body.data.license_error, null);
  const payload = decodeTokenPayload(first.body.data.token);
  assert.equal(payload.device_fingerprint, DEVICE_A);
  assert.equal(payload.plan, 'paid_polar');

  const rows = bindings(db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].device_fingerprint, DEVICE_A);
  const row = licenseRow(db, DEVICE_A);
  assert.equal(row.plan, 'paid_polar');
  assert.equal(row.license_key_hash, rows[0].license_key_hash);
});

test('cùng thiết bị gọi lại với cùng key được phép, không tạo binding mới', async () => {
  const db = createDb();
  assert.equal((await redeem(db, DEVICE_A, 'VKEY-KEY-ONE')).status, 200);
  const again = await redeem(db, DEVICE_A, 'VKEY-KEY-ONE');

  assert.equal(again.status, 200);
  assert.equal(again.body.data.plan, 'paid_polar');
  assert.equal(bindings(db).length, 1);
  assert.equal(bindings(db)[0].device_fingerprint, DEVICE_A);
});

test('thiết bị khác dùng cùng key bị từ chối 409 và không sửa dòng chủ sở hữu', async () => {
  const db = createDb();
  await redeem(db, DEVICE_A, 'VKEY-KEY-ONE');
  const ownerBefore = { ...licenseRow(db, DEVICE_A) };

  const second = await redeem(db, DEVICE_B, 'VKEY-KEY-ONE');

  assert.equal(second.status, 409);
  assert.equal(second.body.ok, false);
  assert.equal(second.body.error.code, 'LICENSE_KEY_BOUND_TO_ANOTHER_DEVICE');

  const ownerAfter = { ...licenseRow(db, DEVICE_A) };
  assert.deepEqual(ownerAfter, ownerBefore);
  const other = licenseRow(db, DEVICE_B);
  assert.equal(other.plan, 'free_trial');
  assert.equal(other.license_key_hash, null);
  assert.equal(other.paid_expires_at, null);
  assert.equal(bindings(db).length, 1);
  assert.equal(bindings(db)[0].device_fingerprint, DEVICE_A);
});

test('race condition: thiết bị khác chen vào giữa bước kiểm tra và INSERT vẫn thắng nhờ PRIMARY KEY', async () => {
  let injected = false;
  let dbRef;
  const db = createDb({
    hooks: {
      beforeRun(sql, params) {
        if (!injected && sql.includes('INSERT INTO vkey_license_bindings') && params[1] === DEVICE_A) {
          injected = true;
          // Mô phỏng B đã kịp ghi binding trước khi INSERT của A chạy.
          dbRef.sqlite
            .prepare('INSERT INTO vkey_license_bindings (license_key_hash, device_fingerprint, bound_at) VALUES (?, ?, ?)')
            .run(params[0], DEVICE_B, new Date().toISOString());
        }
      },
    },
  });
  dbRef = db;

  const result = await redeem(db, DEVICE_A, 'VKEY-KEY-ONE');

  assert.equal(injected, true);
  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, 'LICENSE_KEY_BOUND_TO_ANOTHER_DEVICE');
  assert.equal(licenseRow(db, DEVICE_A).plan, 'free_trial');
  assert.equal(licenseRow(db, DEVICE_A).license_key_hash, null);
  const rows = bindings(db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].device_fingerprint, DEVICE_B);
});

test('mỗi thiết bị có key riêng thì cả hai đều kích hoạt được', async () => {
  const db = createDb();
  const first = await redeem(db, DEVICE_A, 'VKEY-KEY-ONE');
  const second = await redeem(db, DEVICE_B, 'VKEY-KEY-TWO');

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(second.body.data.plan, 'paid_polar');
  const payload = decodeTokenPayload(second.body.data.token);
  assert.equal(payload.plan, 'paid_polar');
  assert.equal(payload.device_fingerprint, DEVICE_B);

  const rows = bindings(db).sort((x, y) => x.device_fingerprint.localeCompare(y.device_fingerprint));
  assert.deepEqual(rows.map((r) => r.device_fingerprint), [DEVICE_A, DEVICE_B]);
  assert.equal(licenseRow(db, DEVICE_A).plan, 'paid_polar');
  assert.equal(licenseRow(db, DEVICE_B).plan, 'paid_polar');
});

test('key không hợp lệ trả license_error, không tạo binding và vẫn giữ trial', async () => {
  const db = createDb();
  const result = await redeem(db, DEVICE_C, 'NOT-A-REAL-KEY');

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.data.plan, 'free_trial');
  assert.equal(result.body.data.trial_active, true);
  assert.equal(result.body.data.license_error, 'INVALID_LICENSE_KEY');
  assert.equal(bindings(db).length, 0);
  assert.equal(licenseRow(db, DEVICE_C).license_key_hash, null);
});

test('dòng paid_polar không phải chủ binding bị hạ hiệu lực (fail-closed)', async () => {
  const db = createDb();
  const now = new Date().toISOString();
  // Binding ghi nhận chủ sở hữu là DEVICE_A, nhưng dòng của DEVICE_E lại mang hash đó.
  db.sqlite.prepare(
    'INSERT INTO vkey_license_bindings (license_key_hash, device_fingerprint, bound_at) VALUES (?, ?, ?)'
  ).run('hash-orphan', DEVICE_A, now);
  db.sqlite.prepare(
    `INSERT INTO vkey_licenses
       (device_fingerprint, plan, trial_started_at, trial_expires_at, paid_expires_at,
        license_key_hash, polar_customer_id, binary_hash, app_version, created_at, updated_at)
     VALUES (?, 'paid_polar', ?, ?, NULL, 'hash-orphan', 'cust_x', ?, '1.3.0', ?, ?)`
  ).run(DEVICE_E, now, new Date(Date.now() + 86400000).toISOString(), BINARY_HASH, now, now);

  const response = await handleVKeyLicense(licenseRequest(DEVICE_E), makeEnv(db));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.data.plan, 'free_trial');
  assert.equal(decodeTokenPayload(body.data.token).plan, 'free_trial');
});

test('migration 0017 backfill owner sớm nhất và hạ duplicate legacy, chạy lại idempotent', () => {
  const db = createDb({ apply0017: false });
  const insert = db.sqlite.prepare(
    `INSERT INTO vkey_licenses
       (device_fingerprint, plan, trial_started_at, trial_expires_at, paid_expires_at,
        license_key_hash, polar_customer_id, binary_hash, app_version, created_at, updated_at)
     VALUES (?, ?, ?, ?, NULL, ?, 'cust_legacy', ?, '1.2.1', ?, ?)`
  );
  const trialEnd = '2030-01-01T00:00:00.000Z';
  insert.run(DEVICE_A, 'paid_polar', '2026-01-01T00:00:00.000Z', trialEnd, 'hash-dup', BINARY_HASH,
    '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
  insert.run(DEVICE_B, 'paid_polar', '2026-01-02T00:00:00.000Z', trialEnd, 'hash-dup', BINARY_HASH,
    '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
  insert.run(DEVICE_C, 'paid_polar', '2026-01-03T00:00:00.000Z', trialEnd, 'hash-single', BINARY_HASH,
    '2026-01-03T00:00:00.000Z', '2026-01-03T00:00:00.000Z');

  db.sqlite.exec(MIGRATION_0017);
  db.sqlite.exec(MIGRATION_0017);

  const owners = db.sqlite
    .prepare('SELECT license_key_hash, device_fingerprint FROM vkey_license_bindings ORDER BY license_key_hash')
    .all()
    .map((row) => ({ ...row }));
  assert.deepEqual(owners, [
    { license_key_hash: 'hash-dup', device_fingerprint: DEVICE_A },
    { license_key_hash: 'hash-single', device_fingerprint: DEVICE_C },
  ]);

  const rowA = licenseRow(db, DEVICE_A);
  const rowB = licenseRow(db, DEVICE_B);
  const rowC = licenseRow(db, DEVICE_C);
  assert.equal(rowA.plan, 'paid_polar');
  assert.equal(rowA.license_key_hash, 'hash-dup');
  assert.equal(rowB.plan, 'free_trial');
  assert.equal(rowB.paid_expires_at, null);
  assert.equal(rowB.license_key_hash, null);
  assert.equal(rowB.polar_customer_id, null);
  assert.equal(rowC.plan, 'paid_polar');
  assert.equal(rowC.license_key_hash, 'hash-single');

  assert.throws(() => {
    db.sqlite.prepare(
      `INSERT INTO vkey_licenses
         (device_fingerprint, plan, trial_started_at, trial_expires_at, paid_expires_at,
          license_key_hash, polar_customer_id, binary_hash, app_version, created_at, updated_at)
       VALUES (?, 'paid_polar', ?, ?, NULL, 'hash-single', NULL, ?, '1.3.0', ?, ?)`
    ).run(DEVICE_D, trialEnd, trialEnd, BINARY_HASH, trialEnd, trialEnd);
  }, /UNIQUE constraint failed/);
});

test('dùng thử 6 tháng theo lịch: 17/12/2026 → 17/06/2027, kẹp ngày cuối tháng', () => {
  assert.equal(VKEY_TRIAL_MONTHS, 6);
  assert.equal(addMonthsIso(Date.UTC(2026, 11, 17, 6, 12, 0), 6), '2027-06-17T06:12:00.000Z');
  // 31/08 + 6 tháng = 28/02 (2027 không nhuận) thay vì tràn sang 03/03.
  assert.equal(addMonthsIso(Date.UTC(2026, 7, 31, 0, 0, 0), 6), '2027-02-28T00:00:00.000Z');
  // 29/02 năm nhuận + 12 tháng = 28/02 năm thường.
  assert.equal(addMonthsIso(Date.UTC(2028, 1, 29, 10, 0, 0), 12), '2029-02-28T10:00:00.000Z');
});

test('thiết bị mới nhận trial hết hạn sau 6 tháng lịch (hiển thị 17/06/2027 hôm nay)', async () => {
  const db = createDb();
  const before = Date.now();
  const result = await redeem(db, DEVICE_C, undefined);
  assert.equal(result.status, 200);
  assert.equal(result.body.data.plan, 'free_trial');
  const row = licenseRow(db, DEVICE_C);
  const expires = Date.parse(row.trial_expires_at);
  assert.ok(expires >= Date.parse(addMonthsIso(before, 6)) - 1000, row.trial_expires_at);
  assert.ok(expires <= Date.parse(addMonthsIso(Date.now() + 1000, 6)) + 1000, row.trial_expires_at);
  // 17/06/2027 theo giờ Việt Nam (GMT+7).
  assert.equal(new Date(expires + 7 * 3600 * 1000).toISOString().slice(0, 10), '2027-06-17');
});

test('migration 0018 kéo trial cũ lên 6 tháng, không đụng paid, idempotent', () => {
  const db = createDb();
  const insert = db.sqlite.prepare(
    `INSERT INTO vkey_licenses
       (device_fingerprint, plan, trial_started_at, trial_expires_at, paid_expires_at,
        license_key_hash, polar_customer_id, binary_hash, app_version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '1.3.0', ?, ?)`
  );
  const started = '2026-12-01T03:00:00.000Z';
  insert.run(DEVICE_A, 'free_trial', started, '2026-12-15T03:00:00.000Z', null, null, null,
    BINARY_HASH, started, started);
  insert.run(DEVICE_B, 'free_trial', started, '2027-12-01T03:00:00.000Z', null, null, null,
    BINARY_HASH, started, started);
  insert.run(DEVICE_C, 'paid_polar', started, '2026-12-15T03:00:00.000Z',
    '2030-01-01T00:00:00.000Z', 'hash-paid', 'cust', BINARY_HASH, started, started);

  db.sqlite.exec(MIGRATION_0018);
  db.sqlite.exec(MIGRATION_0018);

  const expected = Date.parse(addMonthsIso(Date.now(), 6));
  const shortTrial = Date.parse(licenseRow(db, DEVICE_A).trial_expires_at);
  assert.ok(Math.abs(shortTrial - expected) < 60_000, licenseRow(db, DEVICE_A).trial_expires_at);
  assert.equal(new Date(shortTrial + 7 * 3600 * 1000).toISOString().slice(0, 10), '2027-06-17');
  // Trial đã dài hơn mốc mới thì giữ nguyên.
  assert.equal(licenseRow(db, DEVICE_B).trial_expires_at, '2027-12-01T03:00:00.000Z');
  // Paid không bị chạm.
  assert.equal(licenseRow(db, DEVICE_C).trial_expires_at, '2026-12-15T03:00:00.000Z');
  assert.equal(licenseRow(db, DEVICE_C).plan, 'paid_polar');
});
