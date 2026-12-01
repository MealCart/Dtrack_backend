# Professional POD PDF design

This update changes the PDF layout used by portal and tracking-link downloads for both deliveries and collections.

The first page uses Mealcart branding, a clear reference/status header, scheduled/completion details, recipient and shipment panels, a customer-signature panel and the recorded food temperature where applicable. Evidence pages place up to four photographs in labelled frames, including the thermometer photo. Images retain their aspect ratio and are never cropped. Long addresses and instructions continue to extra pages. The receipt, server-confirmed time, Melbourne time-zone note and page numbers appear in the footer.

Customer signatures remain customer-labelled; historical driver signatures retain their legacy label. Scan-free completion is clearly recorded. A temperature value is displayed as a recorded reading, with no invented pass/fail temperature threshold. Every stored photo and signature is included.

## Deploy

Deploy this updated customer portal backend using its existing start/build configuration. No additional packages, database migration, driver-app build, or portal-frontend change is required for this design update. Preserve your deployed environment configuration, including POD_MEDIA_SECRET and the database settings. Regenerate/download a POD after deploying to see the design; existing downloaded PDFs retain their old appearance.

If applying only the design files to an already updated backend, copy all three files:

- src/services/databasePodService.js
- src/services/podLayout.js
- assets/mealcart-logo.png

The full archive also retains the working temperature, customer-signature and scan-free completion changes from the previous version.

## Validation

All 62 backend tests passed, including protected-media access, delivery and collection PODs, zero-degree readings, multi-photo layouts and long records. Two-page delivery and collection examples and a ten-page long-record stress example were rendered and inspected. All text stayed inside page margins and the final line of the long instructions was retained.

Mealcart_POD_Design_Preview.pdf uses sample data, an illustrative sample signature and labelled evidence illustrations. Production PODs use the actual saved job details and completion images.
