-- 014_analytics_and_traffic.sql
-- Advanced Analytics, Visitor Traffic, Behavioral Tracking, Funnel & Audience Demographics

-- 1. store_events table for high-performance privacy-friendly event tracking
create table if not exists store_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  session_id text not null,
  event_type text not null check (event_type in ('page_view', 'product_view', 'add_to_cart', 'checkout_start', 'order_placed', 'search')),
  path text not null,
  product_id uuid references products(id) on delete set null,
  referrer text,
  device_type text check (device_type in ('mobile', 'desktop', 'tablet')),
  browser text,
  os text,
  country text default 'TN',
  governorate text,
  gender_target text check (gender_target in ('women', 'men', 'kids', 'unisex')),
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_store_events_tenant_created on store_events(tenant_id, created_at desc);
create index if not exists idx_store_events_tenant_type on store_events(tenant_id, event_type, created_at desc);
create index if not exists idx_store_events_tenant_product on store_events(tenant_id, product_id, event_type);
create index if not exists idx_store_events_tenant_session on store_events(tenant_id, session_id, created_at desc);

-- RLS
alter table store_events enable row level security;

-- Admin/Staff can read events for their tenant
create policy "Staff can read store_events" on store_events
  for select to authenticated
  using (
    tenant_id in (
      select tenant_id from tenant_members where user_id = auth.uid()
    )
  );

-- Service role can insert/read
create policy "Service role full access on store_events" on store_events
  for all to service_role
  using (true)
  with check (true);

-- Anonymous can insert tracking events via RPC or direct insert with valid tenant
create policy "Public insert on store_events" on store_events
  for insert to anon
  with check (
    tenant_id in (select id from tenants)
  );

-- 2. RPC to record event
create or replace function record_store_event(
  p_tenant uuid,
  p_session text,
  p_type text,
  p_path text,
  p_product_id uuid default null,
  p_referrer text default null,
  p_device text default 'mobile',
  p_browser text default null,
  p_os text default null,
  p_governorate text default null,
  p_gender text default null,
  p_metadata jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
as $$
declare
  v_id uuid;
begin
  insert into store_events (
    tenant_id, session_id, event_type, path, product_id,
    referrer, device_type, browser, os, governorate, gender_target, metadata
  ) values (
    p_tenant, p_session, p_type, p_path, p_product_id,
    p_referrer, p_device, p_browser, p_os, p_governorate, p_gender, p_metadata
  ) returning id into v_id;
  return v_id;
end;
$$;

-- 3. Comprehensive Analytics Overview RPC
create or replace function get_analytics_overview(
  p_tenant uuid,
  p_start timestamptz,
  p_end timestamptz
) returns jsonb
language plpgsql
security definer
as $$
declare
  v_duration interval;
  v_prev_start timestamptz;
  v_prev_end timestamptz;

  -- Current period metrics
  v_visitors int := 0;
  v_pageviews int := 0;
  v_product_views int := 0;
  v_cart_adds int := 0;
  v_orders_count int := 0;
  v_revenue bigint := 0;
  v_conv_rate numeric := 0;
  v_cart_abandon numeric := 0;
  v_avg_order numeric := 0;

  -- Prior period metrics for delta %
  v_prev_visitors int := 0;
  v_prev_orders int := 0;
  v_prev_revenue bigint := 0;

  -- Return/Cancellation rate
  v_cancelled_orders int := 0;
  v_return_rate numeric := 0;
begin
  v_duration := p_end - p_start;
  v_prev_end := p_start;
  v_prev_start := p_start - v_duration;

  -- Current Period Events
  select
    coalesce(count(distinct session_id), 0),
    coalesce(count(*) filter (where event_type = 'page_view'), 0),
    coalesce(count(*) filter (where event_type = 'product_view'), 0),
    coalesce(count(*) filter (where event_type = 'add_to_cart'), 0)
  into v_visitors, v_pageviews, v_product_views, v_cart_adds
  from store_events
  where tenant_id = p_tenant and created_at >= p_start and created_at <= p_end;

  -- Current Period Orders & Revenue
  select
    coalesce(count(*), 0),
    coalesce(sum(total_millimes) filter (where status not in ('cancelled', 'returned')), 0),
    coalesce(count(*) filter (where status in ('cancelled', 'returned')), 0)
  into v_orders_count, v_revenue, v_cancelled_orders
  from orders
  where tenant_id = p_tenant and created_at >= p_start and created_at <= p_end;

  -- Prior Period
  select coalesce(count(distinct session_id), 0) into v_prev_visitors
  from store_events
  where tenant_id = p_tenant and created_at >= v_prev_start and created_at < p_start;

  select
    coalesce(count(*), 0),
    coalesce(sum(total_millimes) filter (where status not in ('cancelled', 'returned')), 0)
  into v_prev_orders, v_prev_revenue
  from orders
  where tenant_id = p_tenant and created_at >= v_prev_start and created_at < p_start;

  -- Derived rates
  if v_visitors > 0 then
    v_conv_rate := round((v_orders_count::numeric / v_visitors::numeric) * 100.0, 2);
  else
    v_conv_rate := 0;
  end if;

  if v_cart_adds > 0 then
    v_cart_abandon := round((greatest(0, v_cart_adds - v_orders_count)::numeric / v_cart_adds::numeric) * 100.0, 1);
  else
    v_cart_abandon := 0;
  end if;

  if v_orders_count > 0 then
    v_avg_order := round(v_revenue::numeric / v_orders_count::numeric, 0);
    v_return_rate := round((v_cancelled_orders::numeric / (v_orders_count + v_cancelled_orders)::numeric) * 100.0, 1);
  else
    v_avg_order := 0;
    v_return_rate := 0;
  end if;

  return jsonb_build_object(
    'visitors', v_visitors,
    'pageviews', v_pageviews,
    'product_views', v_product_views,
    'cart_adds', v_cart_adds,
    'orders_count', v_orders_count,
    'revenue_millimes', v_revenue,
    'conversion_rate', v_conv_rate,
    'cart_abandonment_rate', v_cart_abandon,
    'average_order_value', v_avg_order,
    'return_rate', v_return_rate,
    'prev_visitors', v_prev_visitors,
    'prev_orders', v_prev_orders,
    'prev_revenue', v_prev_revenue,
    'delta_revenue_pct', case when v_prev_revenue > 0 then round(((v_revenue - v_prev_revenue)::numeric / v_prev_revenue::numeric) * 100.0, 1) else 0 end,
    'delta_visitors_pct', case when v_prev_visitors > 0 then round(((v_visitors - v_prev_visitors)::numeric / v_prev_visitors::numeric) * 100.0, 1) else 0 end
  );
end;
$$;

-- 4. Traffic Breakdown: Devices, Sources, Gender/Audience Segments, Governorates & Time Series
create or replace function get_analytics_traffic(
  p_tenant uuid,
  p_start timestamptz,
  p_end timestamptz
) returns jsonb
language plpgsql
security definer
as $$
declare
  v_devices jsonb;
  v_sources jsonb;
  v_gender jsonb;
  v_governorates jsonb;
  v_time_series jsonb;
begin
  -- 1. Devices breakdown
  select coalesce(jsonb_agg(row_to_json(d)), '[]'::jsonb)
  into v_devices
  from (
    select
      coalesce(device_type, 'mobile') as device,
      count(*) as count,
      round((count(*)::numeric / nullif(sum(count(*)) over(), 0)::numeric) * 100.0, 1) as percentage
    from store_events
    where tenant_id = p_tenant and created_at >= p_start and created_at <= p_end
    group by coalesce(device_type, 'mobile')
    order by count desc
  ) d;

  -- 2. Traffic Sources breakdown
  select coalesce(jsonb_agg(row_to_json(s)), '[]'::jsonb)
  into v_sources
  from (
    select
      case
        when referrer is null or referrer = '' or referrer ilike '%direct%' then 'Accès Direct'
        when referrer ilike '%instagram%' then 'Instagram'
        when referrer ilike '%facebook%' or referrer ilike '%fb%' then 'Facebook'
        when referrer ilike '%tiktok%' then 'TikTok'
        when referrer ilike '%google%' then 'Google / SEO'
        when referrer ilike '%whatsapp%' then 'WhatsApp'
        else 'Autres Sites'
      end as source,
      count(*) as count,
      round((count(*)::numeric / nullif(sum(count(*)) over(), 0)::numeric) * 100.0, 1) as percentage
    from store_events
    where tenant_id = p_tenant and created_at >= p_start and created_at <= p_end
    group by 1
    order by count desc
  ) s;

  -- 3. Gender/Audience segment breakdown (Femmes, Hommes, Enfants, Mixte)
  select coalesce(jsonb_agg(row_to_json(g)), '[]'::jsonb)
  into v_gender
  from (
    select
      case
        when gender_target = 'women' then 'Femmes / Prêt-à-porter Femme'
        when gender_target = 'men' then 'Hommes / Prêt-à-porter Homme'
        when gender_target = 'kids' then 'Enfants'
        else 'Non spécifié / Mixte'
      end as segment,
      count(*) as count,
      round((count(*)::numeric / nullif(sum(count(*)) over(), 0)::numeric) * 100.0, 1) as percentage
    from store_events
    where tenant_id = p_tenant and created_at >= p_start and created_at <= p_end
    group by 1
    order by count desc
  ) g;

  -- 4. Geographic breakdown by Tunisian Governorate (from shipping addresses and events)
  select coalesce(jsonb_agg(row_to_json(gov)), '[]'::jsonb)
  into v_governorates
  from (
    select
      coalesce(
        nullif(trim(shipping_address->>'governorate'), ''),
        nullif(trim(shipping_address->>'city'), ''),
        'Grand Tunis'
      ) as governorate,
      count(*) as orders_count,
      coalesce(sum(total_millimes) filter (where status not in ('cancelled', 'returned')), 0) as revenue_millimes
    from orders
    where tenant_id = p_tenant and created_at >= p_start and created_at <= p_end
    group by 1
    order by revenue_millimes desc
    limit 10
  ) gov;

  -- 5. Time series (daily breakdown for chart)
  select coalesce(jsonb_agg(row_to_json(ts)), '[]'::jsonb)
  into v_time_series
  from (
    with days as (
      select generate_series(
        date_trunc('day', p_start),
        date_trunc('day', p_end),
        interval '1 day'
      ) as day
    ),
    ev as (
      select
        date_trunc('day', created_at) as day,
        count(distinct session_id) as visitors,
        count(*) filter (where event_type = 'page_view') as pageviews
      from store_events
      where tenant_id = p_tenant and created_at >= p_start and created_at <= p_end
      group by 1
    ),
    ord as (
      select
        date_trunc('day', created_at) as day,
        count(*) as orders,
        coalesce(sum(total_millimes) filter (where status not in ('cancelled', 'returned')), 0) as revenue
      from orders
      where tenant_id = p_tenant and created_at >= p_start and created_at <= p_end
      group by 1
    )
    select
      to_char(d.day, 'YYYY-MM-DD') as date,
      to_char(d.day, 'DD Mon') as label,
      coalesce(ev.visitors, 0) as visitors,
      coalesce(ev.pageviews, 0) as pageviews,
      coalesce(ord.orders, 0) as orders,
      coalesce(ord.revenue, 0) as revenue_millimes
    from days d
    left join ev on d.day = ev.day
    left join ord on d.day = ord.day
    order by d.day asc
  ) ts;

  return jsonb_build_object(
    'devices', v_devices,
    'sources', v_sources,
    'gender', v_gender,
    'governorates', v_governorates,
    'time_series', v_time_series
  );
end;
$$;

-- 5. Product Funnel Analysis RPC (Consultations -> Ajouts Panier -> Commandes -> Taux de conversion)
create or replace function get_analytics_products(
  p_tenant uuid,
  p_start timestamptz,
  p_end timestamptz,
  p_limit int default 10
) returns jsonb
language plpgsql
security definer
as $$
declare
  v_result jsonb;
begin
  select coalesce(jsonb_agg(row_to_json(pf)), '[]'::jsonb)
  into v_result
  from (
    with event_stats as (
      select
        product_id,
        count(*) filter (where event_type = 'product_view') as views,
        count(*) filter (where event_type = 'add_to_cart') as cart_adds
      from store_events
      where tenant_id = p_tenant
        and product_id is not null
        and created_at >= p_start and created_at <= p_end
      group by product_id
    ),
    order_stats as (
      select
        pv.product_id,
        count(distinct o.id) as orders,
        sum(oi.quantity) as units_sold,
        sum(coalesce(oi.line_ht_millimes, 0) + coalesce(oi.line_tva_millimes, 0)) as revenue_millimes
      from order_items oi
      join product_variants pv on oi.variant_id = pv.id
      join orders o on oi.order_id = o.id
      where o.tenant_id = p_tenant
        and o.created_at >= p_start and o.created_at <= p_end
        and o.status not in ('cancelled', 'returned')
      group by pv.product_id
    )
    select
      p.id as product_id,
      coalesce(p.name->>'fr', p.name->>'ar', p.slug) as name,
      p.slug,
      case when p.images is not null and jsonb_array_length(to_jsonb(p.images)) > 0 then p.images[1] else null end as image,
      coalesce(es.views, 0) as views,
      coalesce(es.cart_adds, 0) as cart_adds,
      coalesce(os.orders, 0) as orders,
      coalesce(os.units_sold, 0) as units_sold,
      coalesce(os.revenue_millimes, 0) as revenue_millimes,
      case
        when coalesce(es.views, 0) > 0 then round((coalesce(os.orders, 0)::numeric / es.views::numeric) * 100.0, 1)
        else 0
      end as conversion_rate
    from products p
    left join event_stats es on p.id = es.product_id
    left join order_stats os on p.id = os.product_id
    where p.tenant_id = p_tenant
    order by views desc, revenue_millimes desc
    limit p_limit
  ) pf;

  return v_result;
end;
$$;
