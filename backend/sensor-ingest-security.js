'use strict';

const { timingSafeEqual } = require('node:crypto');

const MIN_API_KEY_BYTES = 32;
const MAX_SENSOR_COUNT = 1_000_000;

function createSensorApiKeyMiddleware({ getSecret = () => process.env.SENSOR_INGEST_API_KEY } = {}) {
  return function requireSensorApiKey(req, res, next) {
    const expectedValue = getSecret();
    if (typeof expectedValue !== 'string' || Buffer.byteLength(expectedValue, 'utf8') < MIN_API_KEY_BYTES) {
      return res.status(503).json({
        error: 'Hardware sensor ingestion is not configured. Set SENSOR_INGEST_API_KEY to a random secret of at least 32 bytes.',
      });
    }

    const suppliedValue = typeof req.get === 'function'
      ? req.get('x-sensor-api-key')
      : req.headers?.['x-sensor-api-key'];
    if (typeof suppliedValue !== 'string') {
      return res.status(401).json({ error: 'A valid X-Sensor-API-Key header is required.' });
    }

    const expected = Buffer.from(expectedValue, 'utf8');
    const supplied = Buffer.from(suppliedValue, 'utf8');
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      return res.status(401).json({ error: 'A valid X-Sensor-API-Key header is required.' });
    }

    return next();
  };
}

function validateHardwareSensorReading(body, zones) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'A JSON object is required.';
  }

  const { deviceId, zoneId, count } = body;
  if (typeof deviceId !== 'string' || deviceId.length < 3 || deviceId.length > 64 ||
      !/^[A-Za-z0-9._:-]+$/.test(deviceId)) {
    return 'deviceId must be 3-64 characters and contain only letters, numbers, dots, underscores, colons, or hyphens.';
  }

  if (typeof zoneId !== 'string' || zoneId.length > 64 ||
      !Array.isArray(zones) || !zones.some(zone => zone.id === zoneId)) {
    return 'zoneId must match a configured CrowdPulse zone.';
  }

  if (!Number.isSafeInteger(count) || count < 0 || count > MAX_SENSOR_COUNT) {
    return 'count must be a whole number between 0 and ' + MAX_SENSOR_COUNT + '.';
  }

  return null;
}

module.exports = {
  createSensorApiKeyMiddleware,
  validateHardwareSensorReading,
  MIN_API_KEY_BYTES,
  MAX_SENSOR_COUNT,
};
