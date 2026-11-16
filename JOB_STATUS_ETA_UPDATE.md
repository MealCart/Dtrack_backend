# Jobs table: status, assigned driver and ETAs

Delivery and collection rows now include Status, Driver, Planned ETA and Live ETA in the date-based list response. Opening a detail modal is no longer needed. Each source uses one batched route query, matching source ID (STP-J / STP-C) and scheduled date. Customer ownership filtering remains in the existing authorized base queries. The details endpoint uses the same enrichment.

Planned ETA comes from saved route arrivals. Live ETA is shown only for today's active route, the matching driver/execution snapshot and a recent ETA update; terminal, ended, stale or future routes do not expose live ETA. Times use the route's Melbourne-local schedule and include a next-day suffix when needed. Unassigned rows show Unassigned and em dashes.

The visible page refreshes both lists every 60 seconds without a loading overlay. Manual Refresh remains available. Slow responses for a previously selected date cannot overwrite rows for the new date.

Deploy customer portal backend first, then frontend. The backend must use the existing shared jobs/collections/route_plans/drivers/mealcart_route_execution database. No database migration, driver app change, router backend change or new environment secret is required. Existing POD and tracking features are preserved.

Validation: production frontend build and TypeScript check; 45 backend tests including existing POD cases; isolated PostgreSQL-compatible query integration with delivery/collection ID collision and date isolation.
