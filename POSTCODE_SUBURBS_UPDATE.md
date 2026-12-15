# Postcode suburb management update

## What changed
Postcode Manager, Postcode Lookup and booking postcode validation now use the same suburb schedules. Searching 3977 in Manager lists all migrated suburbs rather than a single postcode-level record. Add another suburb using the same postcode; only an existing postcode + suburb combination is rejected (case-insensitive, surrounding spaces ignored). Both weekly and fortnightly suburb records have individual IDs, so edit/delete changes one row only. Old postcode-wide weekly writes return a refresh message instead of changing several suburbs.

Postcode Add/Edit/Delete modals now render at the document body with a light dim overlay and no background blur. Existing portal API configuration is unchanged; no localhost API is introduced.

## Required deployment order
1. Back up the shared PostgreSQL database. Pause postcode administration edits during cutover.
2. Run the WHOLE migrations/20261215_postcode_suburbs.sql script in pgAdmin Query Tool against the booking/customer-portal database. If Query Tool has a failed transaction, run ROLLBACK separately first.
3. Deploy the updated BOOKING backend, then the updated CUSTOMER PORTAL frontend. Keep your existing production environment configuration. This is not the routing backend or route-planner frontend.
4. Reload the portal so stale browsers do not keep the old postcode-wide edit/delete endpoints. Search 3977 on both pages and compare suburb rows and delivery days. Create a test suburb under 3977, edit it, and remove only that test suburb.

## Migration and data handling
The migration creates mealcart_postcode_suburbs (weekly), mealcart_fortnightly_suburbs and a consistent lookup view. It imports existing postcode_schedules plus meal_cart_delivery suburbs once. For an identical postcode/suburb, Manager values take precedence; missing suburbs are added from Lookup. Regional postcode sources are merged similarly. Existing shepparton_echuca_dates remains the shared regional calendar; extra dates from the legacy lookup calendar are imported when present, without overwriting existing dates.

Legacy tables/views are retained unchanged as historical sources. After cutover, edit schedules through the new Manager: old tables are no longer the live schedule source. Do not downgrade to the old backend after making new schedule edits without planning a reverse data migration.

The cutover marker prevents reruns from overwriting changes or restoring deleted suburbs. Invalid source postcodes or blank suburb names stop the transaction with a message; correct the source data and rerun rather than silently dropping those records. Case/space variants of the same suburb are treated as the same identity. The database schema was verified against representative PostgreSQL fixtures, not your live database.

## Compatibility and scope
Dates for fortnightly areas remain a shared explicit calendar, not separate dates per suburb. Existing postcode-only booking checks treat a day as available if any weekly suburb in that postcode has delivery; they no longer pick an arbitrary first suburb. The public postcode check returns valid and invalid suburb lists separately. This update does not introduce suburb-specific booking rejection where a booking only supplies a postcode. Existing weekly-before-fortnightly precedence is retained.

Lookup search routing is corrected so /lookup/search is not mistaken for a postcode. Lookup uses the same weekly fields as Manager, and next-day suggestions aggregate all suburb schedules. Existing customer creation, jobs, proof, route assignment, labels and messaging are unchanged. No live database writes, job creation or notifications were performed here.

## Validation
Frontend TypeScript and production build passed. Frontend suite: 27 passed. Backend suite: 97 passed. Additional real PostgreSQL-engine integration scenario passed: seven suburbs merge under 3977, a different suburb can be added, case-insensitive duplicates are rejected, flags and required names are validated, edit/delete is isolated by ID, Lookup and booking days agree, legacy writes are refused, deleted rows stay deleted on rerun, and fortnightly legacy dates are retained.

The optional integration script is test/integration-postcode-suburbs.cjs. Install @electric-sql/pglite as a development/test dependency to run it with node --test; it is not a runtime dependency. Browser screenshot validation was unavailable; modal rendering and save payloads were checked with component tests.
