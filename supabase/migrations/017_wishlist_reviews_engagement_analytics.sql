-- 017_wishlist_reviews_engagement_analytics.sql
-- Storefront Wishlists, Verified Product Reviews, and Deep Engagement Analytics

-- 1. Product Wishlists (supports both logged-in customers and guest sessions)
CREATE TABLE IF NOT EXISTS public.product_wishlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE CASCADE,
  session_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wishlist_owner_check CHECK (customer_id IS NOT NULL OR session_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_wishlist_customer_unique
  ON public.product_wishlists(tenant_id, product_id, customer_id)
  WHERE customer_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wishlist_session_unique
  ON public.product_wishlists(tenant_id, product_id, session_id)
  WHERE customer_id IS NULL AND session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_wishlist_tenant_product
  ON public.product_wishlists(tenant_id, product_id);

ALTER TABLE public.product_wishlists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can read product_wishlists" ON public.product_wishlists;
CREATE POLICY "Staff can read product_wishlists" ON public.product_wishlists
  FOR SELECT TO authenticated
  USING (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Service role full access on product_wishlists" ON public.product_wishlists;
CREATE POLICY "Service role full access on product_wishlists" ON public.product_wishlists
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 2. Verified Product Reviews
CREATE TABLE IF NOT EXISTS public.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  author_name text NOT NULL,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title text,
  comment text NOT NULL,
  is_verified_purchase boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_customer_product_unique
  ON public.product_reviews(tenant_id, product_id, customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reviews_tenant_product
  ON public.product_reviews(tenant_id, product_id, status, created_at DESC);

ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published reviews" ON public.product_reviews;
CREATE POLICY "Public read published reviews" ON public.product_reviews
  FOR SELECT TO anon, authenticated
  USING (status = 'published');

DROP POLICY IF EXISTS "Staff can manage product_reviews" ON public.product_reviews;
CREATE POLICY "Staff can manage product_reviews" ON public.product_reviews
  FOR ALL TO authenticated
  USING (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  )
  WITH CHECK (
    tenant_id IN (SELECT tenant_id FROM public.tenant_members WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Service role full access on product_reviews" ON public.product_reviews;
CREATE POLICY "Service role full access on product_reviews" ON public.product_reviews
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- 3. Expand store_events event_type check to support clicks, wishlists, page duration & reviews
ALTER TABLE public.store_events
  DROP CONSTRAINT IF EXISTS store_events_event_type_check;

ALTER TABLE public.store_events
  ADD CONSTRAINT store_events_event_type_check
  CHECK (event_type IN (
    'page_view',
    'product_view',
    'product_click',
    'add_to_cart',
    'checkout_start',
    'order_placed',
    'search',
    'wishlist_add',
    'wishlist_remove',
    'page_duration',
    'review_submitted'
  ));

-- 4. RPC: Deep Engagement, Timing, Flow & Favorites/Clicks Analytics
CREATE OR REPLACE FUNCTION public.get_engagement_analytics(
  p_tenant uuid,
  p_start timestamptz,
  p_end timestamptz
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_avg_duration_sec numeric := 0;
  v_avg_pages_per_session numeric := 0;
  v_total_wishlists int := 0;
  v_period_wishlists int := 0;
  v_total_reviews int := 0;
  v_avg_rating numeric := 0;
  v_verified_pct numeric := 0;

  v_hourly jsonb;
  v_most_clicked jsonb;
  v_most_liked jsonb;
  v_top_pages jsonb;
  v_flow jsonb;

  v_visitors int := 0;
  v_clicks int := 0;
  v_views int := 0;
  v_likes int := 0;
  v_carts int := 0;
  v_checkouts int := 0;
  v_orders int := 0;
BEGIN
  -- Average time spent on site: prefer explicit page_duration events, fallback to session span
  WITH explicit_dur AS (
    SELECT
      session_id,
      SUM(LEAST(GREATEST(COALESCE((metadata->>'duration_sec')::numeric, 0), 0), 3600)) AS total_sec
    FROM public.store_events
    WHERE tenant_id = p_tenant
      AND event_type = 'page_duration'
      AND created_at >= p_start AND created_at <= p_end
    GROUP BY session_id
  ),
  session_spans AS (
    SELECT
      session_id,
      EXTRACT(EPOCH FROM (MAX(created_at) - MIN(created_at))) AS span_sec,
      COUNT(*) FILTER (WHERE event_type IN ('page_view', 'product_view')) AS page_cnt
    FROM public.store_events
    WHERE tenant_id = p_tenant
      AND created_at >= p_start AND created_at <= p_end
    GROUP BY session_id
  )
  SELECT
    COALESCE(
      ROUND(
        AVG(
          COALESCE(e.total_sec, GREATEST(s.span_sec, 12))
        ), 0
      ), 0
    ),
    COALESCE(ROUND(AVG(GREATEST(s.page_cnt, 1)), 1), 0)
  INTO v_avg_duration_sec, v_avg_pages_per_session
  FROM session_spans s
  LEFT JOIN explicit_dur e ON e.session_id = s.session_id;

  -- Wishlists & Reviews summary
  SELECT COUNT(*) INTO v_total_wishlists
  FROM public.product_wishlists
  WHERE tenant_id = p_tenant;

  SELECT COUNT(*) INTO v_period_wishlists
  FROM public.store_events
  WHERE tenant_id = p_tenant
    AND event_type = 'wishlist_add'
    AND created_at >= p_start AND created_at <= p_end;

  SELECT
    COUNT(*),
    COALESCE(ROUND(AVG(rating), 2), 0),
    CASE WHEN COUNT(*) > 0
      THEN ROUND((COUNT(*) FILTER (WHERE is_verified_purchase))::numeric / COUNT(*) * 100, 1)
      ELSE 0 END
  INTO v_total_reviews, v_avg_rating, v_verified_pct
  FROM public.product_reviews
  WHERE tenant_id = p_tenant AND status = 'published';

  -- 24-Hour Activity Timing (Africa/Tunis timezone)
  WITH hours AS (
    SELECT generate_series(0, 23) AS hr
  ),
  ev_hr AS (
    SELECT
      EXTRACT(HOUR FROM (created_at AT TIME ZONE 'Africa/Tunis'))::int AS hr,
      COUNT(*) AS events_cnt,
      COUNT(DISTINCT session_id) AS visitors_cnt
    FROM public.store_events
    WHERE tenant_id = p_tenant
      AND created_at >= p_start AND created_at <= p_end
    GROUP BY 1
  ),
  ord_hr AS (
    SELECT
      EXTRACT(HOUR FROM (created_at AT TIME ZONE 'Africa/Tunis'))::int AS hr,
      COUNT(*) AS orders_cnt
    FROM public.orders
    WHERE tenant_id = p_tenant
      AND created_at >= p_start AND created_at <= p_end
    GROUP BY 1
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'hour', h.hr,
      'label', LPAD(h.hr::text, 2, '0') || 'h',
      'events', COALESCE(e.events_cnt, 0),
      'visitors', COALESCE(e.visitors_cnt, 0),
      'orders', COALESCE(o.orders_cnt, 0)
    ) ORDER BY h.hr
  ), '[]'::jsonb)
  INTO v_hourly
  FROM hours h
  LEFT JOIN ev_hr e ON e.hr = h.hr
  LEFT JOIN ord_hr o ON o.hr = h.hr;

  -- Most Clicked & Viewed Products
  WITH prod_ev AS (
    SELECT
      product_id,
      COUNT(*) FILTER (WHERE event_type = 'product_click') AS clicks,
      COUNT(*) FILTER (WHERE event_type = 'product_view') AS views,
      COUNT(*) FILTER (WHERE event_type = 'add_to_cart') AS cart_adds
    FROM public.store_events
    WHERE tenant_id = p_tenant
      AND product_id IS NOT NULL
      AND created_at >= p_start AND created_at <= p_end
    GROUP BY product_id
  )
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_most_clicked
  FROM (
    SELECT
      p.id AS product_id,
      COALESCE(p.name->>'fr', p.name->>'en', p.slug) AS name,
      p.slug,
      p.images[1] AS image,
      COALESCE(pe.clicks, 0) AS clicks,
      COALESCE(pe.views, 0) AS views,
      (COALESCE(pe.clicks, 0) + COALESCE(pe.views, 0)) AS total_interactions,
      COALESCE(pe.cart_adds, 0) AS cart_adds
    FROM prod_ev pe
    JOIN public.products p ON p.id = pe.product_id
    ORDER BY total_interactions DESC, clicks DESC
    LIMIT 8
  ) t;

  -- Most Liked / Wishlisted Products + Ratings
  WITH wish_counts AS (
    SELECT product_id, COUNT(*) AS likes
    FROM public.product_wishlists
    WHERE tenant_id = p_tenant
    GROUP BY product_id
  ),
  rev_counts AS (
    SELECT
      product_id,
      COUNT(*) AS reviews_count,
      ROUND(AVG(rating), 1) AS avg_rating
    FROM public.product_reviews
    WHERE tenant_id = p_tenant AND status = 'published'
    GROUP BY product_id
  )
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_most_liked
  FROM (
    SELECT
      p.id AS product_id,
      COALESCE(p.name->>'fr', p.name->>'en', p.slug) AS name,
      p.slug,
      p.images[1] AS image,
      COALESCE(w.likes, 0) AS likes,
      COALESCE(r.avg_rating, 0) AS avg_rating,
      COALESCE(r.reviews_count, 0) AS reviews_count
    FROM public.products p
    LEFT JOIN wish_counts w ON w.product_id = p.id
    LEFT JOIN rev_counts r ON r.product_id = p.id
    WHERE p.tenant_id = p_tenant
      AND (COALESCE(w.likes, 0) > 0 OR COALESCE(r.reviews_count, 0) > 0)
    ORDER BY COALESCE(w.likes, 0) DESC, COALESCE(r.avg_rating, 0) DESC
    LIMIT 8
  ) t;

  -- Top Pages & Average Time Spent per Page
  WITH pg_views AS (
    SELECT
      path,
      COUNT(*) AS views
    FROM public.store_events
    WHERE tenant_id = p_tenant
      AND event_type IN ('page_view', 'product_view')
      AND created_at >= p_start AND created_at <= p_end
    GROUP BY path
  ),
  pg_dur AS (
    SELECT
      path,
      ROUND(AVG(LEAST(GREATEST(COALESCE((metadata->>'duration_sec')::numeric, 0), 1), 1800)), 0) AS avg_sec
    FROM public.store_events
    WHERE tenant_id = p_tenant
      AND event_type = 'page_duration'
      AND created_at >= p_start AND created_at <= p_end
    GROUP BY path
  )
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_top_pages
  FROM (
    SELECT
      v.path,
      v.views,
      COALESCE(d.avg_sec, 35) AS avg_duration_sec
    FROM pg_views v
    LEFT JOIN pg_dur d ON d.path = v.path
    ORDER BY v.views DESC
    LIMIT 8
  ) t;

  -- Journey Flow (Logigramme)
  SELECT
    COUNT(DISTINCT session_id),
    COUNT(*) FILTER (WHERE event_type = 'product_click'),
    COUNT(*) FILTER (WHERE event_type = 'product_view'),
    COUNT(*) FILTER (WHERE event_type = 'wishlist_add'),
    COUNT(*) FILTER (WHERE event_type = 'add_to_cart'),
    COUNT(*) FILTER (WHERE event_type = 'checkout_start')
  INTO v_visitors, v_clicks, v_views, v_likes, v_carts, v_checkouts
  FROM public.store_events
  WHERE tenant_id = p_tenant
    AND created_at >= p_start AND created_at <= p_end;

  SELECT COUNT(*) INTO v_orders
  FROM public.orders
  WHERE tenant_id = p_tenant
    AND created_at >= p_start AND created_at <= p_end
    AND status NOT IN ('cancelled', 'returned');

  v_flow := jsonb_build_object(
    'visitors', v_visitors,
    'product_clicks', v_clicks,
    'product_views', v_views,
    'wishlists', GREATEST(v_likes, v_period_wishlists),
    'cart_adds', v_carts,
    'checkout_starts', v_checkouts,
    'orders', v_orders
  );

  RETURN jsonb_build_object(
    'avg_time_on_site_sec', v_avg_duration_sec,
    'avg_pages_per_session', v_avg_pages_per_session,
    'total_wishlists', v_total_wishlists,
    'period_wishlists', v_period_wishlists,
    'total_reviews', v_total_reviews,
    'avg_store_rating', v_avg_rating,
    'verified_reviews_pct', v_verified_pct,
    'hourly_activity', v_hourly,
    'most_clicked_products', v_most_clicked,
    'most_liked_products', v_most_liked,
    'top_pages', v_top_pages,
    'journey_flow', v_flow
  );
END;
$$;

