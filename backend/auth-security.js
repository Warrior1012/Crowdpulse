'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');

const BCRYPT_ROUNDS = 12;
const LEGACY_SHA256_RE = /^[a-f0-9]{64}$/i;
const BCRYPT_RE = /^\$2[aby]\$\d{2}\$/;

async function hashPassword(password) {
  if (typeof password !== 'string' || !password) {
    throw new TypeError('password must be a non-empty string');
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new RangeError('bcrypt passwords must not exceed 72 UTF-8 bytes');
  }
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/**
 * Verifies bcrypt hashes and temporarily supports the old SHA-256 format.
 * A successful legacy verification must be followed by a bcrypt re-hash.
 */
async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return { valid: false, needsRehash: false };
  }

  if (BCRYPT_RE.test(storedHash)) {
    if (Buffer.byteLength(password, 'utf8') > 72) {
      return { valid: false, needsRehash: false };
    }
    return {
      valid: await bcrypt.compare(password, storedHash),
      needsRehash: false,
    };
  }

  if (!LEGACY_SHA256_RE.test(storedHash)) {
    return { valid: false, needsRehash: false };
  }

  const candidate = crypto.createHash('sha256').update(password, 'utf8').digest();
  const stored = Buffer.from(storedHash, 'hex');
  const valid = stored.length === candidate.length && crypto.timingSafeEqual(candidate, stored);
  return { valid, needsRehash: valid };
}

function parseAllowedOrigins(rawValue, nodeEnv = process.env.NODE_ENV) {
  let values = String(rawValue || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);

  if (values.length === 0) {
    if (nodeEnv === 'production') {
      throw new Error('ALLOWED_ORIGINS must be configured in production.');
    }
    values = ['http://localhost:5173', 'http://127.0.0.1:5173'];
  }

  const allowed = new Set();
  for (const value of values) {
    if (value === '*') {
      throw new Error('Wildcard CORS origins are not allowed.');
    }

    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      throw new Error(`Invalid origin in ALLOWED_ORIGINS: ${value}`);
    }

    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.origin !== value ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      throw new Error(`ALLOWED_ORIGINS entries must be exact HTTP(S) origins: ${value}`);
    }
    allowed.add(value);
  }
  return allowed;
}

function createCorsOriginHandler(allowedOrigins) {
  return (origin, callback) => {
    // Non-browser clients and same-origin traffic do not send an Origin header.
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed by CORS.'));
  };
}

/** Fixed-window per-IP limiter for authentication endpoints. */
function createIpRateLimiter(maxRequests, windowMs) {
  const buckets = new Map();
  let requestCount = 0;

  return (req, res, next) => {
    const ip = String(req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || 'unknown');
    const now = Date.now();
    const cutoff = now - windowMs;
    const attempts = (buckets.get(ip) || []).filter(timestamp => timestamp > cutoff);

    if (attempts.length >= maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((attempts[0] + windowMs - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Too many login attempts. Try again later.' });
    }

    attempts.push(now);
    buckets.set(ip, attempts);

    // Bound memory use when many distinct addresses hit the endpoint.
    requestCount += 1;
    if (requestCount % 1024 === 0) {
      for (const [key, timestamps] of buckets.entries()) {
        if (!timestamps.some(timestamp => timestamp > cutoff)) buckets.delete(key);
      }
    }
    return next();
  };
}

module.exports = {
  BCRYPT_ROUNDS,
  hashPassword,
  verifyPassword,
  parseAllowedOrigins,
  createCorsOriginHandler,
  createIpRateLimiter,
};
