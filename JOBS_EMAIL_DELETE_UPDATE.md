# Jobs: recipient notification email and protected deletion

Built from the last working archives in the Mealcart conversation, before the separate “Update Jobs Deletion Controls” changes:
- Frontend baseline: customer_portal_customer_proof.zip (SHA-256 ef7338b63a79d377c07e56ad17410e4f47f3291d1de49256b8a67c70452521cf).
- Backend baseline: customer_portal_backend_professional_pod.zip (SHA-256 d728b7a3d5e171355565280057e5c706b08f240f07f403b4eb3705bb375f6817).

## Deploy
Deploy the customer portal backend first, then the portal frontend. Keep the existing environment settings and shared database. The driver app and router backend do not need replacing for this change. No new SQL migration or package dependencies are introduced. Existing route_plans and driver completion tables must be available; deletion refuses to proceed if assignments/history cannot be checked.

Backend: npm ci, npm test, npm start (or the existing Render start command).
Frontend: npm ci, npm run build, deploy dist using the existing setup.

## Where to find the controls
Jobs > Deliveries or Collections > pencil/Edit Job:
“Recipient notification email” is directly below Recipient Name. Save Changes writes this job's recipient_email, including clearing it with a blank value. It does not change the customer account email. An email-only correction works even when the historical job has an old scheduled date or incomplete address/phone information. It sends only the changed email, preserving labels, scans, route dates and proof. Failed, completed and cancelled jobs allow this contact-only correction; their other fields remain locked.

Jobs > Actions > red trash icon (administrators only):
Confirm deletion in the dialog. If any saved route references the job, the server returns HTTP 409 with code JOB_ASSIGNED_TO_ROUTE and the route reference(s) and date(s). The dialog tells the admin to open those routes in Route Planner, remove the stop, recalculate and save, then retry. It never removes stops or recalculates routes automatically. Checks cover both route job_ids and stop_arrivals, all dates, typed delivery/collection IDs and legacy references. The existing collection DELETE endpoint uses the same protection.

Unassigned inactive jobs can be deleted. Active/completed jobs and jobs with saved delivery proof are retained. Deleting a customer account is outside this Jobs-page update.

Editing the recipient email does not automatically resend messages or alter notification-template selections. The existing router notification service reads recipient_email for future or separately retried notices.

## Validation
- 74 backend tests pass, including the existing POD, temperature, customer-signature and media tests.
- 6 frontend regression tests pass (recipient selection, clearing/validation, minimal edit payloads, encoded IDs/type, route-conflict details).
- Frontend production build and TypeScript checks pass.
- Additional isolated PostgreSQL integration checks pass: typed ID collisions, assignments on different dates, stop_arrivals-only references, exact legacy references, recipient edit/clear, ownership and proof preservation.
- POD rendering/service/assets, Excel export and existing environment files are unchanged from the selected working archives.
- Browser interaction testing was not available in this workspace (Chromium executable is missing). No production data was changed and no emails or SMS messages were sent during testing.

Suggested deployment check: correct a test job's recipient email and reopen it; try deleting an assigned job and verify the route/date message; remove its stop and recalculate/save in Route Planner, then retry deleting an uncompleted test job.
