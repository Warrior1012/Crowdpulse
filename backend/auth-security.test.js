'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  hashPassword,
  verifyPassword,
  parseAllowedOrigins,
  createCorsOriginHandler,
  createIpRateLimiter,
} = require('./auth-security');

async function run() {
  const password = 'a-strong-test-password-2026';
  const hash = await hashPassword(password);
  assert.match(hash, /^\$2[aby]\$12\$/);
  assert.deepEqual(await verifyPassword(password, hash), { valid: true, needsRehash: false });
  assert.deepEqual(await verifyPassword('wrong-password', hash), { valid: false, needsRehash: false });
  assert.deepEqual(await verifyPassword('😀'.repeat(19), hash), { valid: false, needsRehash: false });
  await assert.rejects(() => hashPassword('😀'.repeat(19)), /72 UTF-8 bytes/);

  const legacyHash = crypto.createHash('sha256').update(password).digest('hex');
  assert.deepEqual(await verifyPassword(password, legacyHash), { valid: true, needsRehash: true });
  assert.deepEqual(await verifyPassword('wrong-password', legacyHash), { valid: false, needsRehash: false });

  const origins = parseAllowedOrigins('https://console.example.com,https://staff.example.com', 'production');
  assert.equal(origins.has('https://console.example.com'), true);
  assert.throws(() => parseAllowedOrigins('*', 'production'), /Wildcard/);
  assert.throws(() => parseAllowedOrigins('https://example.com/path', 'production'), /exact HTTP\(S\) origins/);
  assert.throws(() => parseAllowedOrigins('', 'production'), /ALLOWED_ORIGINS/);

  const corsOrigin = createCorsOriginHandler(origins);
  await new Promise((resolve, reject) => corsOrigin('https://console.example.com', (error, allowed) => {
    if (error || !allowed) reject(error || new Error('Expected allowed CORS origin'));
    else resolve();
  }));
  await new Promise(resolve => corsOrigin('https://attacker.example', error => {
    assert.ok(error);
    resolve();
  }));

  const limiter = createIpRateLimiter(2, 60_000);
  function attempt(ip) {
    const result = { nextCalled: false, statusCode: 200, payload: null, headers: {} };
    const req = { ip };
    const res = {
      set(name, value) { result.headers[name] = value; return this; },
      status(code) { result.statusCode = code; return this; },
      json(payload) { result.payload = payload; return this; },
    };
    limiter(req, res, () => { result.nextCalled = true; });
    return result;
  }
  assert.equal(attempt('192.0.2.1').nextCalled, true);
  assert.equal(attempt('192.0.2.1').nextCalled, true);
  const blocked = attempt('192.0.2.1');
  assert.equal(blocked.statusCode, 429);
  assert.ok(Number(blocked.headers['Retry-After']) > 0);
  assert.equal(attempt('192.0.2.2').nextCalled, true);

  console.log('Authentication security tests passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
