# Dashboard analytics update

Deploy the booking backend first, then rebuild/redeploy the customer portal. No SQL migration, routing backend or driver-app rebuild is required.

Dashboard adds seven-day calendar activity (scheduled, completed and failed series), a status donut, delivery/collection mix donut, circular successful-completion progress and operational progress bars. Today / 7 days / All time selects the period for the status, progress, mix and workload cards. The activity chart is explicitly fixed to the last seven calendar days. Empty days and empty datasets show true zeros. The old placeholder 0% change badges are removed. Existing delivery summary tiles are explicitly labelled as deliveries; the new analytics combine deliveries and collections. Recent/today job tables and their navigation stay available. The toolbar is in normal flow to avoid covering dashboard content.

GET /api/dashboard-analytics is authenticated and reads customer-owned bookings for customers, or all authorized bookings for staff/admin. It uses current route summaries for in-transit/terminal statuses and a repeatable-read, read-only transaction. It does not modify jobs or routes. Auto-refresh is every minute; a visible error/retry appears if unavailable. Missing route tables are identified rather than inventing live statuses.

Today and the seven-day window use DELIVERY_TIMEZONE (Australia/Melbourne by default). The existing delivery-only dashboard also normalizes database date objects before comparing with the Melbourne calendar date, fixing zero today counts caused by Date/string comparisons.

Successful completion percentage = completed/delivered jobs divided by all jobs in the selected period. Finished progress includes completed, failed and skipped jobs, with cancelled jobs excluded from that progress denominator. Failed deliveries/collections are never counted as successful completions.

Validation: 95 backend tests, 16 frontend tests, TypeScript, development-mode and production builds passed. Tests cover status distinctions, empty periods, zero-filled dates, timezone boundary, source types, customer ownership, unauthorized access and period switching. Browser screenshot verification was unavailable in this environment. Existing Excel export, selection, calendar, route details, failed reports and scan reports are retained.
