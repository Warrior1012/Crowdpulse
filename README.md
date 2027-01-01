# CrowdPulse

CrowdPulse is a full-stack crowd-monitoring and incident-response **prototype**. It combines a React + Vite dashboard, Node.js/Express + Socket.IO API, PostgreSQL persistence, a synthetic sensor simulator, a camera/CV pipeline, and a separate Python/FastAPI AI service.

> **Safety limitation:** CrowdPulse has not been validated for real-world crowd control or emergency response. Synthetic readings, heuristic alerts, and model outputs are demonstration signals only. A qualified human operator must make operational decisions.

## Current deployment

- **Frontend dashboard (Vercel):** https://crowdpulse-ivory.vercel.app
- **Backend API + Socket.IO (Render):** https://crowdpulse-5z8o.onrender.com
- **Python AI service (Render):** https://crowdpulse-ai-native.onrender.com
- **Database:** a separate Supabase PostgreSQL project in the Mumbai region. The initial application schema and six venue SOP records have been applied.
- Vercel's `VITE_API_URL` build variable is set to the Render backend origin for Production and Preview. Vite embeds this value into the browser bundle, so redeploy the frontend after changing it.
- The active Render service must have its `DATABASE_URL` updated to the CrowdPulse Supabase database before database persistence is considered operational. Do not point it at another project's database.

The active Render service currently runs with `PROTOTYPE_AUTH_DISABLED=true` and `ENABLE_SIMULATED_SENSOR_FEED=true` in its Docker image. This is a public, no-login demonstration configuration: API and Socket.IO authentication/role checks are bypassed. Do not use it for real events, real attendee information, or operational deployments.

The simulated sensor feed produces synthetic values; it is not connected to physical sensors. Keep this distinction visible in demos and screenshots.

## Architecture

- **Frontend:** React + Vite. The public dashboard is deployed on Vercel; the Render Docker backend can also serve the built bundle from `backend/public/`.
- **Backend:** Node.js, Express, Socket.IO, and PostgreSQL via `pg`.
- **Simulator:** `backend/simulator.js` sends synthetic zone readings to the backend.
- **AI service:** Python/FastAPI under `ai-service/`, with scikit-learn/XGBoost model artifacts.
- **Camera pipeline:** backend scripts for camera/sensor integration and YOLO-based person detection.
- **Persistence:** incidents, zone readings, attendees, panic reports, AI predictions, users, attendee reports, and venue knowledge.

Redis is not used. The current backend broadcasts Socket.IO events from a single Node.js process. Multiple backend instances would need a shared Socket.IO adapter/event bus and shared state.

## Local development

Requirements:
- Node.js 18+
- PostgreSQL
- Python compatible with `ai-service/requirements.txt` if running the AI service
- Optional camera hardware/stream and model weights for camera-based counting

Backend:

```bash
cd backend
npm install
```

Create `backend/.env` from `.env.example`. Configure `DATABASE_URL`, `DB_SSL` as appropriate for the provider, and strong unique credentials for all required roles. Do not commit real environment files or secrets.

```bash
npm start
```

The backend defaults to port 4000.

Run the simulator separately during local development:

```bash
cd backend
npm run simulate
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

The backend can serve the committed bundle in `backend/public/` when using the combined Render deployment. The separate Vercel frontend reads its API origin from `VITE_API_URL`; leave this empty for local development so Vite proxies API and Socket.IO requests to localhost:4000. Set it to the deployed backend origin for hosted frontend builds.

## Database setup

The CrowdPulse Supabase project is separate from other projects. Its initial schema is created by the SQL in `backend/db.js` during `initDb()`; the initial migration has also been applied to the currently provisioned project.

For the deployed Render backend:

1. Open the CrowdPulse Supabase project and use **Connect** to obtain a PostgreSQL **Session pooler** connection string.
2. In the Render service environment, replace `DATABASE_URL` with that connection string. Do not put the connection string in Git, issues, logs, or chat.
3. Set `DB_SSL=true`.
4. Redeploy and verify `/api/health` reports `database: connected`.
5. Send a test sensor reading and verify a corresponding row appears in `public.zone_readings`. Restart the backend and verify the latest reading is restored.

The Supabase security advisor currently reports RLS disabled on all eight application tables. Do not expose the Supabase anon/publishable key to the browser while those tables are unprotected. The Node backend should connect with its server-side PostgreSQL connection string; never put database credentials in frontend code. Before using Supabase Data API access, enable RLS and design the required policies deliberately. Enabling RLS without policies will block Data API access for anon/authenticated roles.

## Render deployment notes

The active Render backend service is Docker-based and auto-deploys from `main`. Its service settings are not controlled by a Git push to `render.yaml`; that file describes a separate native-service Blueprint and must not be applied blindly as a replacement for the active Docker service.

Current prototype image settings:
- `PROTOTYPE_AUTH_DISABLED=true` (unsafe public demo mode)
- `ENABLE_SIMULATED_SENSOR_FEED=true` (synthetic readings)
- `BACKEND_URL` should point to the backend's local Render-assigned port if explicitly set; otherwise the simulator derives it from `PORT`.

The backend's `/api/health` endpoint checks PostgreSQL and returns HTTP 503 when the database is unavailable. However, the current prototype startup path can continue in in-memory fallback mode if PostgreSQL is unavailable. In-memory readings are lost on restart and must not be mistaken for persisted data.

The separate AI service is deployed independently. Backend logs have recorded successful prediction responses, but this does not replace a complete browser-to-API-to-AI end-to-end test. A service marked LIVE is not proof that every endpoint or integration works.

## Verification

Backend checks:

```bash
cd backend
npm run check
npm test
npm run db:check
```

Also verify:
- `/api/health` reports database connectivity.
- Sensor readings persist in PostgreSQL and survive a backend restart.
- Socket.IO dashboard updates are received.
- 70% caution and 90% critical thresholds trigger correctly.
- AI flow forecast responds from the separate Python service.
- Public QR/attendee reporting enforces rate limits and upload validation.
- Database outages are visible and do not silently masquerade as persisted operation.

GitHub Actions runs frontend build/type checks, backend syntax/unit tests, and AI model smoke tests. Passing CI does not replace deployed end-to-end verification.

## Real hardware sensor ingestion

The simulator is still synthetic demo data. To ingest counts from a physical counter, camera edge processor, or IoT gateway, send normalized counts to the dedicated endpoint. The device adapter must convert its native output to a whole-person count and a configured zoneId.

- `POST /api/sensors/ingest`
- Header: `X-Sensor-API-Key: <your secret>`
- JSON body:

```json
{
  "deviceId": "gate-counter-01",
  "zoneId": "A",
  "count": 128
}
```

Set SENSOR_INGEST_API_KEY in the Render backend environment to a unique random secret of at least 32 bytes. Generate one locally with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Store the same secret in the device/gateway secret store. Do not put it in frontend code, firmware source control, screenshots, or public documentation. The endpoint is independently protected even while the public prototype dashboard has authentication disabled. Each device is rate-limited and its readings are labelled `hardware:<deviceId>` so they remain distinguishable from simulated-iot readings.

When a physical feed is configured and validated, set ENABLE_SIMULATED_SENSOR_FEED=false in the Render backend environment to stop synthetic readings. Do not disable the simulator until the real device is actively posting and its counts have been checked against a known reference. The endpoint receives counts only; it does not itself perform camera detection, object tracking, or sensor calibration.
## Security and production limitations

- Never commit `.env` files, API keys, JWT secrets, database credentials, or webhook tokens.
- Do not use the no-auth prototype image for real events. Restore JWT authentication, role checks, strict CORS, and appropriate rate limits before public operational use.
- Do not expose Supabase publishable/anon access to tables while RLS is disabled.
- Configure database backups and retention for attendee reports, incident records, and uploaded media.
- Review privacy and consent before collecting location, contact details, audio, or images.
- Validate camera/AI outputs independently. Person counts, injury classification, and crowd-surge forecasts can be wrong.
- This prototype must not be the sole basis for emergency response or crowd-safety decisions.

## License

No license is specified in this repository.
