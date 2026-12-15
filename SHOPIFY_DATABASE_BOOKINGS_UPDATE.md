# Shopify database bookings and portal badge — 16 December 2026

## Deploy in this order
1. Run Mealcart_Shopify_Booking_Origin.sql in pgAdmin against the existing Mealcart booking database. It adds booking_origin to jobs and collections and preserves existing data. It does not create new jobs or delete data. The same SQL is included under migrations/20261216_shopify_booking_origin.sql in the backend.
2. Deploy the complete updated Mealcart booking backend with its existing production environment settings.
3. Deploy the complete customer portal frontend (normal install/build).
4. Deploy the Shopify app from the source ZIP: npm ci, npm run setup as in the existing deployment, npm run build. Keep your existing production .env/Render settings. Generated build output and local databases are intentionally excluded so the app is rebuilt from current source.

## Booking workflow
The Shopify-specific login no longer requires group membership. Active customers create bookings for their own account. Admin/staff choose an active customer from the authenticated customer list. The server resolves the owning customer and ignores client group fields. Existing per-customer notification templates/temperature rules continue to resolve by that customer ID.

Shopify sends to POST /api/shopify/bookings. This endpoint saves a pending database job, validates the selected suburb against its postcode/date using the portal's shared backend service, applies server cutoff/date checks, validates box count/phone, and requires an address-bound confirmed numeric map pin. It makes no Detrack request. Local backend hostnames containing dtrack are the existing Mealcart API host, not a Detrack integration. Labels read authorized database bookings through the existing label endpoints.

The postcode is used to fetch all serviced suburbs. Edit address offers a dropdown with a red outline for an unmatched suburb and possible spelling matches. Fix suburb / address opens that correction form. Date, postcode and suburb changes invalidate availability. View location opens a responsive map dialog. Drag or click to correct the entrance, then confirm. Reopening an unchanged location reuses its pin without geocoding again. Address corrections invalidate old pins; phone/instruction-only changes retain them. Before sending, correct the address/suburb, choose an available date and confirm the pin for each selected order. Batch sends use the same per-order save path.

Coordinates are written to jobs.latitude, longitude, geocode_status, geocoded_at and geocoded_address, which Route Planner already consumes. No route planner change is required.

The new booking_origin column defaults to portal. Shopify endpoint stamps shopify; jobs.source is also shopify for legacy consumers. The portal lists return booking_origin and show the Shopify badge in both table and card views. The collections column is prepared for origin tracking; this app's existing order export remains a delivery booking flow.

Sent-state/corrections are scoped to Shopify store and Mealcart account (sent-state also to selected booking customer). DO numbers use the Shopify order ID and owning customer instead of a new timestamp on each retry. Duplicate DO is still rejected by the server. Old unscoped browser history is not imported across accounts; pre-update exported orders are not automatically backfilled as Shopify because their source was recorded as customer. Identify such old bookings explicitly before any historical migration.

## Maps configuration
Uses the existing public browser Maps key fallback. You may set VITE_GOOGLE_MAPS_API_KEY for this app; it is a public browser key. Allow the deployed Shopify app host (application_url in shopify.app.toml) in Google key referrer restrictions and enable Maps JavaScript API/Geocoding as for the portal. Changing a VITE value requires rebuilding. If Google refuses access, the dialog shows an error and Retry; sending stays blocked until a pin is confirmed. No API URL uses localhost.

## Validation
Shopify: 17 tests including suburb/date schedule checks, stale response handling, corrected pin confirmation, late geocode protection, pin reuse, database submit payload, account/pin/availability gates and label-only failure handling. TypeScript and production build pass.
Backend: 112 tests including Shopify customer login without group, authenticated ownership, origin persistence, duplicate and cutoff rejection, stale/missing/unconfirmed pins, invalid box count and existing labels/manifest/report regressions. Final strict pin requirement also passes the focused six-test Shopify suite.
Portal: 55 tests including Shopify badge mapping/rendering and existing table/cards, bulk review/upload, map, scan/report and download flows. TypeScript and production build pass.
No live store login, production booking creation, Detrack calls or live database migration was performed. Google referrer access must be checked on the deployed app.

## Scope
Shopify installation/OAuth, order query and app identity are preserved. Pickeasy delivery-date attribute/metafield mapping is not part of this update. The original Shopify order is not edited by the delivery-address correction form. Keep production environment files; do not replace them with development values.
