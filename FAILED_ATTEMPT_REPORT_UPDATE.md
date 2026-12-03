# Failed Delivery / Failed Collection Reports

## Deploy

Deploy the updated booking/customer backend first, then rebuild/deploy the customer portal frontend. No SQL migration, routing backend deployment, Shopify update, Android build or iOS build is required. The existing driver failure tables and shared PostgreSQL database must already be available, as used by the deployed driver workflow.

The existing source trees are supplied in full. Retain your production environment settings and normal deployment commands. Portal: npm ci; npm test; npm run typecheck; npm run build. Booking backend: npm ci; npm test; use its existing npm start deployment configuration. No database migration or data update was executed during this work.

## Portal

Open a failed delivery or collection in Jobs. A Failed Delivery Report or Failed Collection Report panel shows the saved driver's reason, driver, attempt-recorded time (Australia/Melbourne) and route/stop. Download failure report produces a separate branded PDF. Completed jobs keep their existing Download POD behavior.

## Stored evidence and access

Authenticated GET /api/failure-report/:doNumber?type=delivery|collection provides report details; GET /api/download-failure-report/:doNumber?type=delivery|collection downloads the PDF. Both resolve the booking through existing role/customer ownership checks before reading a failure receipt.

The receipt is matched to source table, numeric source ID, stop ID, DO reference (or a legacy null reference), and scheduled date. The recorded driver's identity and exact reason, including Other explanations, come from mealcart_delivery_failures. This avoids using the currently assigned driver as the historical reporting driver.

If a historical booking has Failed status but no driver receipt, a report is still downloadable and explicitly states that reason, driver and attempt time were not recorded. Completed, cancelled and unrelated pending bookings cannot generate failed-attempt reports. A valid collection failure receipt can be used where an older collection row still says pending. The report does not invent photos, recipient signatures, temperatures or GPS coordinates: those fields are not captured by the existing failed-stop submission.

No failure history, booking statuses, successful PODs or driver evidence are rewritten. The report explicitly says it records an unsuccessful attempt and is not proof of successful delivery or collection.

## Validation

85 backend tests passed, including both source types, scoped authorization, cross-customer denial, source/date matching, missing historical data, long reasons, missing schema and successful POD regressions. Three portal UI tests passed for the reason/download display, missing historical details, and stale responses when switching bookings. Portal TypeScript check and production build passed. A sample report PDF was rendered and visually inspected. No production deployment or real job mutation was performed.
