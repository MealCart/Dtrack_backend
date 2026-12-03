# Dashboard analytics schema correction

Deploy this corrected booking backend first. No SQL migration is required. The frontend ZIP changes only the parcel summary label to make its scope explicit.

Cause: the collections schema has no boxes column. The analytics source query incorrectly requested it, causing PostgreSQL undefined-column error 42703 and an HTTP 500. Deliveries still use their recorded boxes value. Collections contribute to job/type/status totals without inventing a parcel quantity. The frontend now labels the quantity as delivery parcels.

The optional route-status lookup is protected by a savepoint. PostgreSQL aborts the current explicit transaction when an optional table is missing, even if a helper catches the error. The new code rolls back to the savepoint before continuing, so both delivery and collection summaries remain readable. A visible route-status-unavailable message remains in the dashboard when appropriate. Other unexpected database errors still fail visibly.

Validation: 97 backend tests and 16 frontend tests, TypeScript, development and production builds. Added regressions for the collection schema without boxes and for transaction recovery after unavailable route tables. No production database access or deployment was performed here.

After backend deployment is Live, click Retry analytics or refresh the dashboard. Existing job/collection records are unchanged.
