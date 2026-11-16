# Separate warehouse and driver parcel scans

The delivery details modal now displays a parcel scanning table with independent Warehouse and Assigned driver columns for each saved shipping label. Both stages have scanned/not-scanned state, scanner name and Melbourne-local timestamp when recorded, plus separate scanned counts. Warehouse scan details remain accessible by clicking Scanned at warehouse.

Driver evidence is loaded through the authenticated booking-details request only after ownership is checked. It matches the current route ID, route creation snapshot, assigned driver, job ID, DO number, typed stop ID and stop sequence. Previous assignments do not count as current-driver scans. A completed job does not invent missing scan evidence. Missing driver scan storage is Unavailable, and an unassigned job is Driver not assigned.

Existing detail polling refreshes both stages. Offline driver scans appear only after syncing to the server. Collection completion remains photos/signature without parcel scans. Existing jobs-table status/driver/ETA columns and POD remain intact.

Deploy customer portal backend first, then frontend. Shared database tables already exist; no SQL migration, router backend or mobile change is needed.

Validation: 50 backend tests, frontend production build and TypeScript, rendered stage table check, actual isolated PostgreSQL query check rejecting previous-driver/sequence/snapshot evidence.
