-- Run once before deploying the Shopify booking update. Safe to run again.
BEGIN;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS booking_origin text NOT NULL DEFAULT 'portal';
ALTER TABLE public.collections ADD COLUMN IF NOT EXISTS booking_origin text NOT NULL DEFAULT 'portal';
UPDATE public.jobs SET booking_origin='shopify' WHERE lower(source)='shopify' AND booking_origin='portal';
UPDATE public.collections SET booking_origin='shopify' WHERE lower(source)='shopify' AND booking_origin='portal';
COMMIT;
