'use strict';

const assert = require('node:assert/strict');

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://crowdpulse_test@localhost:5432/crowdpulse_test';
process.env.ADMIN_USERNAME = 'crowdpulse-auth-integration-admin';
process.env.ADMIN_PASSWORD = 'Initial-Integration-Password-2026';

const db = require('./db');
const { verifyPassword } = require('./auth-security');

async function run() {
  try {
    db.validateAuthConfig();
    await db.initDb();

    const initialUser = await db.getUserByUsername(process.env.ADMIN_USERNAME);
    assert.ok(initialUser, 'configured administrator must be provisioned');
    assert.match(initialUser.password_hash, /^\$2[aby]\$12\$/);
    assert.deepEqual(
      await verifyPassword(process.env.ADMIN_PASSWORD, initialUser.password_hash),
      { valid: true, needsRehash: false }
    );

    const originalHash = initialUser.password_hash;
    process.env.ADMIN_PASSWORD = 'Rotated-Integration-Password-2026';
    await db.synchronizeConfiguredAuthUsers();

    const rotatedUser = await db.getUserByUsername(process.env.ADMIN_USERNAME);
    assert.ok(rotatedUser);
    assert.notEqual(rotatedUser.password_hash, originalHash);
    assert.deepEqual(
      await verifyPassword('Initial-Integration-Password-2026', rotatedUser.password_hash),
      { valid: false, needsRehash: false },
      'the previous database password must stop authenticating after rotation'
    );
    assert.deepEqual(
      await verifyPassword(process.env.ADMIN_PASSWORD, rotatedUser.password_hash),
      { valid: true, needsRehash: false },
      'the new configured password must match the stored bcrypt hash'
    );

    const stableHash = rotatedUser.password_hash;
    await db.synchronizeConfiguredAuthUsers();
    const unchangedUser = await db.getUserByUsername(process.env.ADMIN_USERNAME);
    assert.equal(unchangedUser.password_hash, stableHash, 'unchanged passwords must not be re-hashed every boot');

    console.log('PostgreSQL account provisioning and password rotation tests passed.');
  } finally {
    await db.closePool();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
