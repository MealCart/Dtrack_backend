# Proof media and activity tabs

The details API now reads completion receipts for both deliveries and collections and returns a manifest of stored photos and driver signature. The authenticated db-booking-media endpoint first checks booking ownership, selects only a stored receipt image, then uses the existing signed driver-media access. Images are delivered as private, non-cached PNG/JPEG bytes. Secrets and driver capabilities are never exposed in browser image URLs.

The Proof tab fetches images using the customer's authorization token, displays loading/error/retry states and opens loaded images via local blob URLs. It no longer silently hides failed raw driver image requests. Stable manifests avoid downloads on every detail poll; object URLs are revoked on cleanup.

Activity now uses recorded booking creation, warehouse scan, current-driver parcel scan, completion and offline-sync timestamps. It does not fabricate status-change events or derive completion from scans. Times display in Melbourne local time.

Deploy customer portal backend first, then frontend. Existing POD_MEDIA_SECRET and DRIVER_MEDIA_BASE_URL configuration is reused unchanged. No SQL migration, router backend or driver app change.

Validation: frontend production build and TypeScript, 56 backend tests including ownership protection, image/manifest/activity tests and UI checks for authorized image fetch/rendering and stable tabs.
