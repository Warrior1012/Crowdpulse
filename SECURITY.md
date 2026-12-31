# Security Policy

## Scope
CrowdPulse is a prototype for crowd monitoring and incident response. Security reports are welcome for the application, API, deployment configuration, and AI service.

Please do not treat this project as a production-grade emergency-response system. Simulated readings and model predictions are not validated real-world safety performance.

## Reporting a vulnerability
Please **do not** report exploitable vulnerabilities in a public issue or pull request.

- If GitHub's **Private vulnerability reporting** feature is enabled for this repository, use it to submit the report privately.
- Otherwise, contact the repository owner through their GitHub profile: https://github.com/Warrior1012

Include, where possible:

- A concise description of the issue and its potential impact.
- Affected routes, files, versions, or deployment configuration.
- Reproduction steps or a minimal proof of concept.
- Any suggested mitigation.

Please avoid including real credentials, personal information, attendee data, or production database contents in a report. Redact sensitive values from logs and screenshots.

## Authentication and deployment configuration

- Set `DATABASE_URL`, `JWT_SECRET` (at least 32 random bytes), `ADMIN_USERNAME`, `ADMIN_PASSWORD` (at least 12 characters), and exact `ALLOWED_ORIGINS` values before starting the backend.
- All four role accounts (`admin`, `operator`, `sensor`, and `attendee`) require explicit usernames and passwords in the environment. At startup, each configured value replaces the corresponding PostgreSQL role account hash with bcrypt. Changing a role password and restarting the service updates the stored hash.
- SHA-256 password hashes from the prototype are never accepted for login. The four configured role rows are replaced with bcrypt hashes during startup, and no hardcoded or in-memory credential fallback exists.
- Login attempts are rate-limited by client IP. API and Socket.IO CORS both use the same explicit origin allowlist.

## Runtime incident data and attendee privacy

The backend writes incident events to `backend/data/incidents.log.jsonl`. The current persistence path stores a summary for attendee incident reports and strips raw camera image/audio data and transcripts from camera-event logs. The separate `attendee_reports` database table still stores full report details and media for dashboard workflows. Older log files and database incident rows created before this redaction may still contain attendee names, contact details, coordinates, free-text descriptions or transcripts, and uploaded data URLs.

Treat this file and database incident/report records as sensitive personal data:

- Do not commit runtime logs, attendee records, media, or production data. The redaction helper must remain covered by the backend privacy regression test.
- Restrict access to the host and database; do not attach raw records to public issues or pull requests.
- Define and enforce a retention/deletion policy appropriate for the event and applicable privacy obligations.
- Redact names, contact details, precise locations, transcripts, and media before sharing diagnostic samples.

Removing a sensitive file from the latest branch does not remove copies from earlier Git commits, clones, caches, or forks. Treat any real personal data previously committed to a public repository as a potential disclosure and assess whether history cleanup and notification are necessary.

## Coordinated disclosure
Give the maintainer a reasonable opportunity to investigate and prepare a fix before publicly disclosing a vulnerability. Please do not access, modify, or delete data that is not yours, disrupt deployed services, or conduct testing against systems without authorization.

## Secrets and data
Never commit API keys, passwords, JWT secrets, real environment files, production database URLs, attendee information, or private media. If a secret is exposed, revoke or rotate it promptly; deleting it from the latest commit alone may not be sufficient.
