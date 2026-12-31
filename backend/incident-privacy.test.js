'use strict';

const assert = require('node:assert/strict');
const { sanitizeIncidentForPersistence } = require('./incident-privacy');

const attendeeEvent = {
  id: 'IR-123',
  type: 'incident_report',
  ts: '2026-12-31T00:00:00.000Z',
  zoneId: 'A',
  zoneName: 'Main Stage',
  reporterName: 'Example Person',
  reporterRole: 'attendee',
  severity: 'High',
  message: 'Raw text derived from the attendee submission',
  assessment: { severity: 'High', rationale: 'Sensitive free-text details' },
  payload: {
    reporterName: 'Example Person',
    contact: '+910000000000',
    latitude: 26.9,
    longitude: 75.7,
    description: 'Private description',
    transcript: 'Private transcript',
    imageDataUrl: 'data:image/png;base64,private',
  },
};

const persistedAttendee = sanitizeIncidentForPersistence(attendeeEvent);
assert.deepEqual(persistedAttendee, {
  id: 'IR-123',
  type: 'incident_report',
  ts: '2026-12-31T00:00:00.000Z',
  zoneId: 'A',
  zoneName: 'Main Stage',
  severity: 'High',
  assistiveAssessment: true,
  message: 'Attendee incident report classified as High.',
});
assert.equal(attendeeEvent.payload.contact, '+910000000000', 'source event must not be mutated');

const cameraEvent = {
  id: 'CAM-456',
  type: 'camera_injury_report',
  cameraId: 'cctv-1',
  location: { lat: 26.9, lng: 75.7 },
  severity: 'Moderate',
  transcript: 'Private audio transcript',
  imageDataUrl: 'data:image/jpeg;base64,private',
  audioDataUrl: 'data:audio/webm;base64,private',
};
const persistedCamera = sanitizeIncidentForPersistence(cameraEvent);
assert.equal(persistedCamera.transcript, undefined);
assert.equal(persistedCamera.imageDataUrl, undefined);
assert.equal(persistedCamera.audioDataUrl, undefined);
assert.equal(persistedCamera.cameraId, 'cctv-1');
assert.deepEqual(persistedCamera.location, cameraEvent.location);

const telemetryEvent = { id: 'PRED-1', type: 'predictive', zoneId: 'A', message: 'Capacity trend' };
assert.deepEqual(sanitizeIncidentForPersistence(telemetryEvent), telemetryEvent);
assert.throws(() => sanitizeIncidentForPersistence(null), TypeError);
assert.throws(() => sanitizeIncidentForPersistence([]), TypeError);

console.log('Incident privacy tests passed.');
