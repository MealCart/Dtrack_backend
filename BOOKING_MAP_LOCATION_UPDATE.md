# Booking location confirmation

## Customer workflow
Delivery and collection bookings now show Google Maps in Review & Confirm, before saving. Google locates the complete street/suburb/state/postcode/country address. The user can drag the marker or click the map, then select Confirm this location. Moving the pin clears confirmation and requires confirmation again. Changing the address invalidates its previous pin. Returning to review reuses a pin for the same address without repeating the geocoding lookup. Dragging/clicking does not make additional geocoding requests.

If Google cannot locate the address, the user can place the pin manually. If the map cannot load, the user can Retry or explicitly Continue using address only. No default map centre is ever treated as a confirmed location. Address-only saves leave coordinates absent and use Route Planner's existing fallback. This explicit fallback also prevents a Google outage from blocking every booking.

The map and marker are disabled during submission checks. Delayed Google responses cannot overwrite a user-placed pin or a newer address. Final submission checks the latest address-bound pin, and backend validation rejects stale addresses, unconfirmed pins, missing coordinate pairs, non-numeric/non-finite values and out-of-range latitude/longitude. Zero coordinates are handled as valid numbers rather than missing values.

## Persistence and routing
For a confirmed pin, the booking backend stores latitude, longitude, geocode_status='success', geocoded_at and geocoded_address in the SAME INSERT as the new job or collection. The address metadata is the original booking address the user confirmed, even when they adjust the marker; it is not a reverse-geocoded address. No second UPDATE is used to attach coordinates after creation.

These are the exact jobs/collections columns already read by the existing Route Planner stops service. That service skips geocoding when both coordinates exist. Route Planner frontend/backend source is unchanged. Its fallback remains available for legacy imports and explicit address-only bookings. Other Google operations such as loading maps and calculating road routes remain separate from address geocoding.

Subsequent address corrections through the portal's existing edit endpoint clear the old latitude, longitude and geocoding metadata. The existing routing fallback can then locate the corrected address. Date/email-only changes preserve the saved pin. Existing completed-job edit protections are retained. Pin adjustment is provided on the NEW-booking review screens; an existing-job map editor is not added.

## Deployment
Deploy the BOOKING backend first, then the CUSTOMER PORTAL frontend. Keep the routing backend and Route Planner unchanged. No new SQL migration is needed in the existing shared database: the location columns are already required by your working Route Planner. The earlier postcode-suburb migration remains a prerequisite for the previously delivered suburb dropdowns.

The map loader reuses an already loaded Google Maps script. It accepts VITE_GOOGLE_MAPS_API_KEY as an optional PUBLIC browser-key override; otherwise it uses the public browser key already used by the portal Tracking screen. Use a browser-restricted key authorised for your portal domain and development domain. The Google project/key must allow Maps JavaScript API and Geocoding API with billing configured. Do not put a private server-only key in Vite variables. No API hostname or localhost setting was changed.

## Validation
Frontend typecheck and production build passed. Frontend suite: 34 passed. Backend suite: 102 passed. One additional PostgreSQL integration test passed: both model INSERTs persist confirmed coordinates atomically, the actual unchanged Route Planner stops service reads them, repeated date loads invoke zero geocoding calls for those records, and an unpinned legacy booking still uses the original fallback once. The test uses fake geocoding results, not paid Google calls. UI tests mock Maps to check confirmation, marker drag, stale responses, restored pin reuse, save locking and explicit fallback.

The optional integration test is test/integration-booking-location.cjs. Install @electric-sql/pglite and typescript as test dependencies and provide ROUTE_STOPS_SOURCE pointing to the routing backend's unchanged src/services/stops.service.ts. The normal npm test suite has no new runtime dependency.

No live customer records, Google requests or messages were created during automated verification. Live browser/Google account validation was unavailable in this environment; verify a delivery and collection on your portal domain after deployment.
