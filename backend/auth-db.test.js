'use strict';

const assert = require('node:assert/strict');

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://crowdpulse_test@localhost:5432/crowdpulse_test';
process.env.ADMIN_USERNAME = 'crowdpulse-auth-integration-admin';
process.env.ADMIN_PASSWORD = 'Initial-Integration-Password-2026';
process.env.OPERATOR_USERNAME = 'crowdpulse-auth-integration-operator';
process.env.OPERATOR_PASSWORD = 'Initial-Operator-Password-2026';
process.env.SENSOR_USERNAME = 'crowdpulse-auth-integration-sensor';
process.env.SENSOR_PASSWORD = 'Initial-Sensor-Password-2026';
process.env.ATTENDEE_USERNAME = 'crowdpulse-auth-integration-attendee';
process.env.ATTENDEE_PASSWORD = 'Initial-Attendee-Password-2026';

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

    const otherRoles = await Promise.all([
      db.getUserByUsername(process.env.OPERATOR_USERNAME),
      db.getUserByUsername(process.env.SENSOR_USERNAME),
      db.getUserByUsername(process.env.ATTENDEE_USERNAME),
    ]);
    assert.ok(otherRoles.every(Boolean), 'all configured roles must be provisioned');
    assert.ok(otherRoles.every(user => /^\\$2[aby]\\$12\\$/.test(user.password_hash)));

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

    const legacyPassword = 'old-legacy-password-from-prototype';
    const legacyHash = require('node:crypto').createHash('sha256').update(legacyPassword).digest('hex');
    await db.updateUserPasswordHash(rotatedUser.id, legacyHash);
    await db.synchronizeConfiguredAuthUsers();

    const upgradedUser = await db.getUserByUsername(process.env.ADMIN_USERNAME);
    assert.match(upgradedUser.password_hash, /^\\$2[aby]\\$12\\$/);
    assert.deepEqual(
      await verifyPassword(legacyPassword, upgradedUser.password_hash),
      { valid: false, needsRehash: false },
      'legacy SHA-256 passwords must not continue to authenticate'
    );
    assert.deepEqual(
      await verifyPassword(process.env.ADMIN_PASSWORD, upgradedUser.password_hash),
      { valid: true, needsRehash: false }
    );

    const stableHash = upgradedUser.password_hash;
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
