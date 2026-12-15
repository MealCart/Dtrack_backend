-- Run the whole file in pgAdmin on the shared booking database before deployment.
-- Stop postcode edits during cutover. Old source tables/views are retained unchanged.
BEGIN;
SELECT pg_advisory_xact_lock(740321, 15);
CREATE TABLE IF NOT EXISTS public.mealcart_postcode_suburbs (
 id serial PRIMARY KEY, post_code text NOT NULL CHECK (post_code ~ '^[0-9]{4}$'),
 suburb_town text NOT NULL CHECK (btrim(suburb_town) <> ''),
 region text NOT NULL DEFAULT '', run text NOT NULL DEFAULT '',
 mon boolean NOT NULL DEFAULT false, tue boolean NOT NULL DEFAULT false,
 wed boolean NOT NULL DEFAULT false, thu boolean NOT NULL DEFAULT false,
 fri boolean NOT NULL DEFAULT false, sat boolean NOT NULL DEFAULT false, sun boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS mealcart_postcode_suburbs_identity
 ON public.mealcart_postcode_suburbs(post_code, lower(btrim(suburb_town)));
CREATE TABLE IF NOT EXISTS public.mealcart_fortnightly_suburbs (
 id serial PRIMARY KEY, post_code text NOT NULL CHECK (post_code ~ '^[0-9]{4}$'),
 suburb_town text NOT NULL CHECK (btrim(suburb_town) <> ''),
 run text NOT NULL DEFAULT '', is_active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS mealcart_fortnightly_suburbs_identity
 ON public.mealcart_fortnightly_suburbs(post_code, lower(btrim(suburb_town)));
CREATE TABLE IF NOT EXISTS public.mealcart_postcode_cutover (id integer PRIMARY KEY CHECK(id=1), applied_at timestamptz NOT NULL DEFAULT now());
DO $migration$
DECLARE source_name text; r jsonb;
BEGIN
 IF EXISTS(SELECT 1 FROM public.mealcart_postcode_cutover WHERE id=1) THEN RETURN; END IF;
 -- Manager values take precedence for a matching postcode+suburb; lookup adds missing suburbs.
 FOREACH source_name IN ARRAY ARRAY['postcode_schedules','meal_cart_delivery'] LOOP
  IF to_regclass('public.'||source_name) IS NULL THEN CONTINUE; END IF;
  FOR r IN EXECUTE format('SELECT to_jsonb(s) FROM public.%I s',source_name) LOOP
   IF coalesce(r->>'post_code','') !~ '^[0-9]{4}$' OR btrim(coalesce(r->>'suburb_town',''))='' THEN
    RAISE EXCEPTION 'Invalid postcode/suburb in %. Correct source data and rerun. No changes committed.',source_name;
   END IF;
   INSERT INTO public.mealcart_postcode_suburbs(post_code,suburb_town,region,run,mon,tue,wed,thu,fri,sat,sun)
   VALUES(r->>'post_code',btrim(r->>'suburb_town'),coalesce(r->>'region',''),coalesce(r->>'run',r->>'run_name',''),
    coalesce((r->>'mon')::boolean,(r->>'delivery_mon')::boolean,false),
    coalesce((r->>'tue')::boolean,(r->>'delivery_tue')::boolean,false),
    coalesce((r->>'wed')::boolean,(r->>'delivery_wed')::boolean,false),
    coalesce((r->>'thu')::boolean,(r->>'delivery_thu')::boolean,false),
    coalesce((r->>'fri')::boolean,(r->>'delivery_fri')::boolean,false),
    coalesce((r->>'sat')::boolean,(r->>'delivery_sat')::boolean,false),
    coalesce((r->>'sun')::boolean,(r->>'delivery_sun')::boolean,false)
   ) ON CONFLICT DO NOTHING;
  END LOOP;
 END LOOP;
 FOREACH source_name IN ARRAY ARRAY['shepparton_echuca_postcodes','fortnightly_postcodes'] LOOP
  IF to_regclass('public.'||source_name) IS NULL THEN CONTINUE; END IF;
  FOR r IN EXECUTE format('SELECT to_jsonb(s) FROM public.%I s',source_name) LOOP
   IF coalesce(r->>'post_code','') !~ '^[0-9]{4}$' OR btrim(coalesce(r->>'suburb_town',''))='' THEN
    RAISE EXCEPTION 'Invalid postcode/suburb in %. Correct source data and rerun.',source_name;
   END IF;
   INSERT INTO public.mealcart_fortnightly_suburbs(post_code,suburb_town,run,is_active)
   VALUES(r->>'post_code',btrim(r->>'suburb_town'),coalesce(r->>'run',''),coalesce((r->>'is_active')::boolean,true))
   ON CONFLICT DO NOTHING;
  END LOOP;
 END LOOP;
 -- Preserve extra dates used by the former lookup source, when that object exists.
 IF to_regclass('public.fortnightly_delivery_dates') IS NOT NULL THEN
  FOR r IN EXECUTE 'SELECT to_jsonb(s) FROM public.fortnightly_delivery_dates s' LOOP
   IF NOT EXISTS(SELECT 1 FROM public.shepparton_echuca_dates WHERE delivery_date=(r->>'delivery_date')::date) THEN
    INSERT INTO public.shepparton_echuca_dates(delivery_date,year,week_number,is_active)
    VALUES((r->>'delivery_date')::date,coalesce((r->>'year')::integer,extract(year FROM (r->>'delivery_date')::date)::integer),coalesce((r->>'week_number')::integer,1),coalesce((r->>'is_active')::boolean,true));
   END IF;
  END LOOP;
 END IF;
 INSERT INTO public.mealcart_postcode_cutover(id) VALUES(1);
END;
$migration$;
CREATE OR REPLACE VIEW public.mealcart_postcode_lookup AS
 SELECT *, run AS run_name, mon AS delivery_mon, tue AS delivery_tue, wed AS delivery_wed,
 thu AS delivery_thu, fri AS delivery_fri, sat AS delivery_sat, sun AS delivery_sun
 FROM public.mealcart_postcode_suburbs;
-- Existing fortnightly date calendar is intentionally kept as the shared date source.
COMMIT;
SELECT post_code, count(*) AS suburb_count FROM public.mealcart_postcode_suburbs GROUP BY post_code ORDER BY post_code;
