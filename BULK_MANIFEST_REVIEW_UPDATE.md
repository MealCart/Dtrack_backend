# Bulk manifest review update

Bulk deliveries and bulk collections now open a review window before upload.

- Each row validates the selected postcode, exact suburb and scheduled date against the same canonical schedules used by postcode lookup. Spelling suggestions are restricted to that postcode and require the user to select a match. Case and spacing are normalised automatically.
- A shared Google Map displays numbered markers for resolved addresses. Select a row or pin, drag the marker or click the map, then confirm the position. There is also a Confirm all displayed pins action. Invalid suburbs must be selected before their address is geocoded.
- Dates and suburbs can be corrected per row. Address/suburb edits invalidate the previous pin; date-only changes keep it. Geocoding pauses after typing, runs with limited concurrency and caches repeated addresses within the review. No Google request is needed for a date-only change.
- Every row must have valid availability and a confirmed location choice before continuing. A failed Maps lookup allows explicit address-only fallback for that row; the existing routing fallback remains responsible for it. A downloadable CSV review report lists rows needing correction. Cancellation creates no bookings.
- The corrected workbook retains contact, instructions, customer and label data. Existing structural validation and label-download flow still run after review. Corrected coordinates and their address binding are saved in the existing latitude, longitude, geocode_status, geocoded_at and geocoded_address columns used by Route Planner.
- The server revalidates the exact suburb/date and location binding, enforces customer ownership and date cutoff, checks duplicates, and saves the manifest in one PostgreSQL transaction. Any invalid row or insert failure prevents the entire batch from being committed. Schedule rows are protected against simultaneous edits during that transaction.

## Install

Deploy the booking backend first, then build/deploy the customer portal. Keep existing production configuration and persistent storage. No new dependency or SQL migration is required for this update, provided the previously supplied postcode-suburb migration and routing coordinate columns are already installed. Do not replace the Route Planner.

Frontend: `npm ci`, `npm run typecheck`, `npm test`, `npm run build`.
Backend: `npm ci`, `npm test`, deploy with the existing start command.
Google Maps uses the existing browser Maps configuration (`VITE_GOOGLE_MAPS_API_KEY` when supplied). The browser key must permit the deployed portal origin and the existing Maps/geocoding services. No localhost API configuration was introduced.

## Verification

42 frontend tests, 103 backend tests and 6 optional PostgreSQL integration tests passed (151 total). Production frontend build and TypeScript checks passed. Tests include ten-row delivery and collection imports, individual pin movement, stale-response protection, explicit typo selection, date-only lookup reuse, preservation of contacts/labels/units, malformed coordinates and dates, duplicate rejection, customer ownership, mid-batch rollback, and repeated loads of the actual unchanged Route Planner stops service without geocoding saved pins.

Google services were mocked; no production booking or database was changed. A real browser visual check was unavailable because the installed Chromium launcher has no browser binary. Verify the map with your deployed browser key before using real manifests.
