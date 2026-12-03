# Customer portal cards and assigned-route details

Deploy the booking backend ZIP first, then rebuild/redeploy the customer portal ZIP. No SQL migrations, driver-app build, Shopify update or routing-backend deployment is required. The existing shared route database is used.

## Jobs page
Cards are the default for deliveries and collections. The Cards / Table switch keeps the existing table available and remembers your choice on this browser. Existing filters, dates, pagination, selection/bulk actions, labels, job detail/POD/failed-report views, editing, cancelling and administrator deletion remain wired to their existing actions. Cards show status, full address, customer, driver/route, planned/live ETA, parcel count, recipient and shipment instructions. Cancel and Delete are grouped under More and continue to use their confirmation dialogs and backend restrictions.

## Assigned route
View route is available on assigned cards and in the table's Driver column. The read-only window shows route date, driver, distance, driving time and all stops in sequence, including return to depot. The selected delivery/collection is highlighted and brought into view. Refresh reloads the route; failed requests show Retry. Escape, Close and clicking the backdrop close the window.

GET /api/booking-route/:doNumber?type=delivery|collection is authenticated. It resolves the owned booking before looking up its saved route, matching source-specific stop ID and scheduled date. The read is performed in one repeatable-read, read-only transaction. Administrators and staff see all available stop details; customers see their own details, with other customers' stops shown as private placeholders. Missing or ambiguous routes fail visibly. No route can be edited from this window, and no job/route data is modified by opening it.

The production API setting remains https://dtrack-backend-0zzv.onrender.com/api. Existing scan-report and failed-report corrections are included.

Validation: portal tests, TypeScript and production build; booking backend test suite including ownership denial, delivery/collection distinction, selected-stop highlighting, private stop redaction, absent/ambiguous routes, card actions and stale route responses. Browser screenshot verification was unavailable in this environment; responsive layouts are implemented with the existing Tailwind styles.
