'use strict';

/**
 * Return the minimal incident record that is safe to duplicate into
 * append-only logs and the general incidents table.
 *
 * The full attendee submission is stored separately in attendee_reports.
 * Keep the in-memory event untouched so the active, authenticated dashboard
 * can still process the original event during the current process lifetime.
 */
function sanitizeIncidentForPersistence(incident) {
  if (!incident || typeof incident !== 'object' || Array.isArray(incident)) {
    throw new TypeError('incident must be an object');
  }

  if (incident.type === 'incident_report') {
    return {
      id: incident.id,
      type: incident.type,
      ts: incident.ts,
      zoneId: incident.zoneId || null,
      zoneName: incident.zoneName || null,
      severity: incident.severity || 'unclassified',
      assistiveAssessment: true,
      message: `Attendee incident report classified as ${incident.severity || 'unclassified'}.`,
    };
  }

  if (incident.type === 'camera_injury_report') {
    const sanitized = { ...incident };
    delete sanitized.imageDataUrl;
    delete sanitized.audioDataUrl;
    delete sanitized.transcript;
    return sanitized;
  }

  return { ...incident };
}

module.exports = { sanitizeIncidentForPersistence };
