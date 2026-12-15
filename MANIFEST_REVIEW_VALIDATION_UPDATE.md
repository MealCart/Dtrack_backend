# Validate and save inside bulk manifest review

Deploy the booking backend FIRST, then replace/build the customer portal source from the updated archive. No SQL or new dependency is required. Preserve existing production environment settings and upload storage. Do not apply the older two-page width patch over this update.

Both bulk delivery and collection review windows now:
- Run the complete existing spreadsheet validator and display its errors against original manifest rows.
- Use dedicated authenticated, non-writing POST /api/review-delivery-manifest and /api/review-collection-manifest endpoints to check customer authorization, duplicate DO numbers, dates/cutoff, exact suburb availability, contacts, label counts and booking type.
- Collect database duplicates even if another row has a contact, date or availability issue. Review calls never create bookings and never fall back to a save endpoint when the new backend is missing.
- Allow DO numbers, recipient, phone, email and label count to be edited in review. Address, suburb and date editing are retained. Contact/DO edits preserve confirmed map pins.
- Keep Continue disabled while checks are pending or any error remains. Confirm all locations does not bypass validation. Errors also appear in the downloadable review report.
- Run a fresh check on Continue, then save while the review remains open. Disable edits, map movement and duplicate submits during this operation. A cutoff transition or a concurrent duplicate stays in the review as a row error. Only a successful save closes the review.
- Preserve delivery label processing and collection success handling after the confirmed save. Corrected coordinates still save in the existing routing columns.

The backend save retains its final validation, ownership checks and PostgreSQL transaction. It is not possible to guarantee that availability, cutoff, network or database state never changes between review and save; such failures now remain visible inside review instead of closing it and returning to page validation errors. No automatic retry is performed after an uncertain save response. Check Jobs before retrying if the server response was lost or incomplete.

Validation: TypeScript and production portal build passed. 47 frontend tests, 103 backend tests and 7 PostgreSQL integration tests passed (157 total). Tests include non-writing preflight, combined duplicate/cutoff/contact errors for deliveries and collections, correction without geocoding again, final-check cutoff changes, save-time duplicate handling, atomic rollback, and coordinate reuse in the unchanged Route Planner. Google services are mocked. No production data was changed; physical-device/live-service acceptance is still required.
