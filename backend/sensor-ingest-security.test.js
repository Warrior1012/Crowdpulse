'use strict';

const assert = require('node:assert/strict');
const {
  createSensorApiKeyMiddleware,
  validateHardwareSensorReading,
  MIN_API_KEY_BYTES,
} = require('./sensor-ingest-security');

const secret = 's'.repeat(MIN_API_KEY_BYTES);
const zones = [{ id: 'A' }, { id: 'CAMERA' }];

function invokeMiddleware(configuredSecret, suppliedSecret) {
  const result = { statusCode: 200, body: null, nextCalled: false };
  const middleware = createSensorApiKeyMiddleware({ getSecret: () => configuredSecret });
  const req = { get: name => name === 'x-sensor-api-key' ? suppliedSecret : undefined };
  const res = {
    status(code) { result.statusCode = code; return this; },
    json(body) { result.body = body; return this; },
  };
  middleware(req, res, () => { result.nextCalled = true; });
  return result;
}

assert.equal(invokeMiddleware(secret, secret).nextCalled, true);
assert.equal(invokeMiddleware(secret, 'wrong').statusCode, 401);
assert.equal(invokeMiddleware(undefined, secret).statusCode, 503);
assert.equal(invokeMiddleware('short', 'short').statusCode, 503);

assert.equal(validateHardwareSensorReading({
  deviceId: 'gate-counter-01',
  zoneId: 'A',
  count: 123,
}, zones), null);

assert.match(validateHardwareSensorReading({
  deviceId: 'gate-counter-01',
  zoneId: 'UNKNOWN',
  count: 123,
}, zones), /configured CrowdPulse zone/);

assert.match(validateHardwareSensorReading({
  deviceId: 'gate-counter-01',
  zoneId: 'A',
  count: -1,
}, zones), /whole number/);

assert.match(validateHardwareSensorReading({
  deviceId: 'bad device id',
  zoneId: 'A',
  count: 123,
}, zones), /deviceId/);

assert.match(validateHardwareSensorReading([], zones), /JSON object/);

console.log('Hardware sensor ingestion security tests passed.');
