-- Migration 012: Point of Sale (Caisse Enregistreuse / نقطة البيع)
-- Registers, cash sessions, cash transactions, split payments,
-- customer credit ledger, create_pos_sale(), refund_pos_sale(), and Z-report functions.

-- 1. Registers (Caisses physiques)
CREATE TABLE IF NOT EXISTS public.registers (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  location_id  uuid        NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  name         text        NOT NULL,
  code         text        NOT NULL,
  is_active    boolean     NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT registers_tenant_code_uniq UNIQUE (tenant_id, code)
);

ALTER TABLE public.registers ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='registers' AND policyname='registers_read') THEN
    CREATE POLICY registers_read ON public.registers FOR SELECT
      USING (public.is_member(tenant_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='registers' AND policyname='registers_write') THEN
    CREATE POLICY registers_write ON public.registers FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]));
  END IF;
END $$;

-- 2. Cash Sessions (Sessions de caisse)
CREATE TABLE IF NOT EXISTS public.cash_sessions (
  id                     uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  register_id            uuid        NOT NULL REFERENCES public.registers(id) ON DELETE RESTRICT,
  opened_by              uuid        NOT NULL REFERENCES auth.users(id),
  opened_at              timestamptz NOT NULL DEFAULT now(),
  opening_float_millimes bigint      NOT NULL DEFAULT 0,
  closed_by              uuid        REFERENCES auth.users(id),
  closed_at              timestamptz,
  status                 text        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  expected_cash_millimes bigint      NOT NULL DEFAULT 0,
  counted_cash_millimes  bigint      NOT NULL DEFAULT 0,
  difference_millimes    bigint      NOT NULL DEFAULT 0,
  denomination_counts    jsonb       NOT NULL DEFAULT '{}'::jsonb,
  notes                  text,
  manager_approved_by    uuid        REFERENCES auth.users(id),
  created_at             timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cash_sessions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='cash_sessions' AND policyname='cash_sessions_read') THEN
    CREATE POLICY cash_sessions_read ON public.cash_sessions FOR SELECT
      USING (public.is_member(tenant_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='cash_sessions' AND policyname='cash_sessions_write') THEN
    CREATE POLICY cash_sessions_write ON public.cash_sessions FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]));
  END IF;
END $$;

-- 3. Cash Transactions (Mouvements d'espèces hors vente: entrées/sorties)
CREATE TABLE IF NOT EXISTS public.cash_transactions (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  session_id      uuid        NOT NULL REFERENCES public.cash_sessions(id) ON DELETE CASCADE,
  type            text        NOT NULL CHECK (type IN ('cash_in', 'cash_out')),
  amount_millimes bigint      NOT NULL CHECK (amount_millimes > 0),
  reason          text        NOT NULL,
  actor_id        uuid        NOT NULL REFERENCES auth.users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cash_transactions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='cash_transactions' AND policyname='cash_transactions_read') THEN
    CREATE POLICY cash_transactions_read ON public.cash_transactions FOR SELECT
      USING (public.is_member(tenant_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='cash_transactions' AND policyname='cash_transactions_write') THEN
    CREATE POLICY cash_transactions_write ON public.cash_transactions FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]));
  END IF;
END $$;

-- 4. Extend orders with POS columns
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'web' CHECK (channel IN ('web', 'pos')),
  ADD COLUMN IF NOT EXISTS register_id uuid REFERENCES public.registers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cash_session_id uuid REFERENCES public.cash_sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS receipt_number text,
  ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS orders_tenant_pos_idempotency_uniq
  ON public.orders (tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 5. Split Payments on Orders (Paiements fractionnés)
CREATE TABLE IF NOT EXISTS public.order_payments (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id        uuid        NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  cash_session_id uuid        REFERENCES public.cash_sessions(id) ON DELETE SET NULL,
  method          text        NOT NULL CHECK (method IN ('cash', 'card', 'check', 'credit')),
  amount_millimes bigint      NOT NULL CHECK (amount_millimes > 0),
  reference       text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.order_payments ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='order_payments' AND policyname='order_payments_read') THEN
    CREATE POLICY order_payments_read ON public.order_payments FOR SELECT
      USING (public.is_member(tenant_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='order_payments' AND policyname='order_payments_write') THEN
    CREATE POLICY order_payments_write ON public.order_payments FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]));
  END IF;
END $$;

-- 6. Customer Credit & Ledger (Carnet de crédit / آجل)
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS credit_limit_millimes bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_credit_balance_millimes bigint NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.customer_ledger_entries (
  id                     uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id            uuid        NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  entry_type             text        NOT NULL CHECK (entry_type IN ('credit_sale', 'payment_received', 'adjustment', 'write_off')),
  amount_millimes        bigint      NOT NULL,
  balance_after_millimes bigint      NOT NULL,
  reference_type         text,
  reference_id           uuid,
  notes                  text,
  created_by             uuid        REFERENCES auth.users(id),
  created_at             timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_ledger_entries ENABLE ROW LEVEL SECURITY;

-- Apply append-only trigger
DROP TRIGGER IF EXISTS customer_ledger_append_only ON public.customer_ledger_entries;
CREATE TRIGGER customer_ledger_append_only
  BEFORE UPDATE OR DELETE ON public.customer_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='customer_ledger_entries' AND policyname='customer_ledger_read') THEN
    CREATE POLICY customer_ledger_read ON public.customer_ledger_entries FOR SELECT
      USING (public.is_member(tenant_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='customer_ledger_entries' AND policyname='customer_ledger_write') THEN
    CREATE POLICY customer_ledger_write ON public.customer_ledger_entries FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]));
  END IF;
END $$;

-- 7. Held Tickets (Tickets en attente)
CREATE TABLE IF NOT EXISTS public.pos_held_tickets (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  register_id uuid        NOT NULL REFERENCES public.registers(id) ON DELETE CASCADE,
  ticket_name text        NOT NULL,
  customer_id uuid        REFERENCES public.customers(id) ON DELETE SET NULL,
  items       jsonb       NOT NULL,
  created_by  uuid        NOT NULL REFERENCES auth.users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pos_held_tickets ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='pos_held_tickets' AND policyname='pos_held_tickets_read') THEN
    CREATE POLICY pos_held_tickets_read ON public.pos_held_tickets FOR SELECT
      USING (public.is_member(tenant_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='pos_held_tickets' AND policyname='pos_held_tickets_write') THEN
    CREATE POLICY pos_held_tickets_write ON public.pos_held_tickets FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff','cashier']::public.member_role[]));
  END IF;
END $$;


-- =====================================================================
-- 8. open_cash_session() RPC
-- =====================================================================
CREATE OR REPLACE FUNCTION public.open_cash_session(
  p_tenant_id               uuid,
  p_register_id             uuid,
  p_opening_float_millimes  bigint,
  p_denominations           jsonb DEFAULT '{}'::jsonb,
  p_actor_id                uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_open_session_id uuid;
  v_new_session_id  uuid;
BEGIN
  -- Check if register already has an open session
  SELECT id INTO v_open_session_id
    FROM public.cash_sessions
    WHERE tenant_id = p_tenant_id
      AND register_id = p_register_id
      AND status = 'open'
    LIMIT 1;

  IF v_open_session_id IS NOT NULL THEN
    RAISE EXCEPTION 'A cash session is already open for register %', p_register_id;
  END IF;

  INSERT INTO public.cash_sessions (
    tenant_id, register_id, opened_by, opening_float_millimes,
    expected_cash_millimes, denomination_counts, status
  ) VALUES (
    p_tenant_id, p_register_id, p_actor_id, p_opening_float_millimes,
    p_opening_float_millimes, p_denominations, 'open'
  ) RETURNING id INTO v_new_session_id;

  RETURN v_new_session_id;
END;
$$;


-- =====================================================================
-- 9. cash_in_out() RPC (Paid-in / Paid-out)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.cash_in_out(
  p_tenant_id       uuid,
  p_session_id      uuid,
  p_type            text,
  p_amount_millimes bigint,
  p_reason          text,
  p_actor_id        uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id       uuid;
  v_multiplier  int;
BEGIN
  IF p_type NOT IN ('cash_in', 'cash_out') THEN
    RAISE EXCEPTION 'Invalid cash transaction type: %', p_type;
  END IF;

  IF p_amount_millimes <= 0 THEN
    RAISE EXCEPTION 'Cash transaction amount must be positive';
  END IF;

  INSERT INTO public.cash_transactions (
    tenant_id, session_id, type, amount_millimes, reason, actor_id
  ) VALUES (
    p_tenant_id, p_session_id, p_type, p_amount_millimes, p_reason, p_actor_id
  ) RETURNING id INTO v_tx_id;

  v_multiplier := CASE WHEN p_type = 'cash_in' THEN 1 ELSE -1 END;

  UPDATE public.cash_sessions
    SET expected_cash_millimes = expected_cash_millimes + (v_multiplier * p_amount_millimes)
    WHERE id = p_session_id AND tenant_id = p_tenant_id;

  RETURN v_tx_id;
END;
$$;


-- =====================================================================
-- 10. close_cash_session() RPC
-- =====================================================================
CREATE OR REPLACE FUNCTION public.close_cash_session(
  p_tenant_id              uuid,
  p_session_id             uuid,
  p_counted_cash_millimes  bigint,
  p_denominations          jsonb DEFAULT '{}'::jsonb,
  p_notes                  text DEFAULT NULL,
  p_actor_id               uuid DEFAULT NULL,
  p_manager_id             uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session       public.cash_sessions%ROWTYPE;
  v_difference    bigint;
  v_threshold     bigint := 10000; -- 10.000 TND difference requires manager approval
BEGIN
  SELECT * INTO v_session
    FROM public.cash_sessions
    WHERE id = p_session_id AND tenant_id = p_tenant_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cash session % not found', p_session_id;
  END IF;

  IF v_session.status = 'closed' THEN
    RAISE EXCEPTION 'Cash session % is already closed', p_session_id;
  END IF;

  v_difference := p_counted_cash_millimes - v_session.expected_cash_millimes;

  IF abs(v_difference) > v_threshold AND p_manager_id IS NULL THEN
    -- Discrepancy > 10 DT requires manager approval
    RAISE EXCEPTION 'Cash discrepancy of % millimes requires manager approval', v_difference;
  END IF;

  UPDATE public.cash_sessions
    SET status = 'closed',
        closed_by = p_actor_id,
        closed_at = now(),
        counted_cash_millimes = p_counted_cash_millimes,
        difference_millimes = v_difference,
        denomination_counts = p_denominations,
        notes = p_notes,
        manager_approved_by = p_manager_id
    WHERE id = p_session_id;

  RETURN jsonb_build_object(
    'session_id', p_session_id,
    'expected_cash_millimes', v_session.expected_cash_millimes,
    'counted_cash_millimes', p_counted_cash_millimes,
    'difference_millimes', v_difference,
    'status', 'closed'
  );
END;
$$;


-- =====================================================================
-- 11. create_pos_sale() RPC
-- Security definer, checks prices from DB, applies discount if allowed,
-- decrements stock via record_stock_movement(), records split payments,
-- updates cash session expected cash, and handles customer credit.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.create_pos_sale(
  p_tenant_id           uuid,
  p_register_id         uuid,
  p_session_id          uuid,
  p_items               jsonb,
  p_payments            jsonb,
  p_customer_id         uuid DEFAULT NULL,
  p_discount_millimes   bigint DEFAULT 0,
  p_discount_reason     text DEFAULT NULL,
  p_idempotency_key     text DEFAULT NULL,
  p_actor_id            uuid DEFAULT NULL,
  p_manager_id          uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_id         uuid;
  v_reg                 public.registers%ROWTYPE;
  v_session             public.cash_sessions%ROWTYPE;
  v_order_id            uuid;
  v_order_number        text;
  v_receipt_number      text;
  v_seq                 int;
  v_item                jsonb;
  v_payment             jsonb;
  v_variant_id          uuid;
  v_qty                 int;
  v_variant             public.product_variants%ROWTYPE;
  v_product             public.products%ROWTYPE;
  v_item_subtotal_ht    bigint;
  v_item_tax            bigint;
  v_total_ht            bigint := 0;
  v_total_tax           bigint := 0;
  v_total_ttc           bigint := 0;
  v_final_ttc           bigint := 0;
  v_total_paid          bigint := 0;
  v_cash_paid           bigint := 0;
  v_change_due          bigint := 0;
  v_credit_amount       bigint := 0;
  v_cust                public.customers%ROWTYPE;
  v_new_cust_balance    bigint;
  v_pay_method          text;
  v_pay_amount          bigint;
BEGIN
  -- 1. Idempotency check
  IF p_idempotency_key IS NOT NULL AND length(p_idempotency_key) > 0 THEN
    SELECT id INTO v_existing_id
      FROM public.orders
      WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

    IF v_existing_id IS NOT NULL THEN
      SELECT order_number, receipt_number, total_millimes INTO v_order_number, v_receipt_number, v_final_ttc
        FROM public.orders WHERE id = v_existing_id;

      RETURN jsonb_build_object(
        'order_id', v_existing_id,
        'order_number', v_order_number,
        'receipt_number', v_receipt_number,
        'total_ttc_millimes', v_final_ttc,
        'already_processed', true
      );
    END IF;
  END IF;

  -- 2. Verify register and open session
  SELECT * INTO v_reg FROM public.registers WHERE id = p_register_id AND tenant_id = p_tenant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Register % not found', p_register_id;
  END IF;

  SELECT * INTO v_session FROM public.cash_sessions WHERE id = p_session_id AND tenant_id = p_tenant_id;
  IF NOT FOUND OR v_session.status != 'open' THEN
    RAISE EXCEPTION 'Cash session % is not open', p_session_id;
  END IF;

  -- 3. Generate sequential ticket/receipt number: TK-YYMM-XXXX
  SELECT COALESCE(COUNT(*), 0) + 1 INTO v_seq
    FROM public.orders
    WHERE tenant_id = p_tenant_id AND channel = 'pos';

  v_receipt_number := 'TK-' || to_char(now(), 'YYMM') || '-' || lpad(v_seq::text, 4, '0');
  v_order_number := 'POS-' || to_char(now(), 'YYMM') || '-' || lpad(v_seq::text, 4, '0');

  -- 4. Calculate items totals from DB prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_variant_id := (v_item->>'variant_id')::uuid;
    v_qty := (v_item->>'qty')::int;

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be positive';
    END IF;

    SELECT * INTO v_variant FROM public.product_variants WHERE id = v_variant_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product variant % not found', v_variant_id;
    END IF;

    SELECT * INTO v_product FROM public.products WHERE id = v_variant.product_id;

    -- Calculate HT based on product VAT rate (default 19%)
    v_item_subtotal_ht := (v_variant.price_millimes * v_qty * 100) / (100 + COALESCE(v_product.tva_rate, 19));
    v_item_tax := (v_variant.price_millimes * v_qty) - v_item_subtotal_ht;

    v_total_ht := v_total_ht + v_item_subtotal_ht;
    v_total_tax := v_total_tax + v_item_tax;
    v_total_ttc := v_total_ttc + (v_variant.price_millimes * v_qty);
  END LOOP;

  -- 5. Validate discount limits
  IF p_discount_millimes > 0 THEN
    -- If discount > 10% of total TTC and not approved by manager, block
    IF (p_discount_millimes * 100) / v_total_ttc > 10 AND p_manager_id IS NULL THEN
      RAISE EXCEPTION 'A discount greater than 10%% requires manager approval';
    END IF;
  END IF;

  v_final_ttc := v_total_ttc - p_discount_millimes;
  IF v_final_ttc < 0 THEN v_final_ttc := 0; END IF;

  -- 6. Validate payments
  FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments)
  LOOP
    v_pay_method := v_payment->>'method';
    v_pay_amount := (v_payment->>'amount_millimes')::bigint;
    v_total_paid := v_total_paid + v_pay_amount;

    IF v_pay_method = 'cash' THEN
      v_cash_paid := v_cash_paid + v_pay_amount;
    ELSIF v_pay_method = 'credit' THEN
      v_credit_amount := v_credit_amount + v_pay_amount;
    END IF;
  END LOOP;

  IF v_total_paid < v_final_ttc THEN
    RAISE EXCEPTION 'Total paid (% millimes) is less than order total (% millimes)', v_total_paid, v_final_ttc;
  END IF;

  -- Calculate change due if paid more in cash
  IF v_cash_paid > 0 AND v_total_paid > v_final_ttc THEN
    v_change_due := v_total_paid - v_final_ttc;
  END IF;

  -- 7. Validate credit limit if credit payment requested
  IF v_credit_amount > 0 THEN
    IF p_customer_id IS NULL THEN
      RAISE EXCEPTION 'Credit sale requires a valid customer';
    END IF;

    SELECT * INTO v_cust FROM public.customers WHERE id = p_customer_id AND tenant_id = p_tenant_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Customer % not found', p_customer_id;
    END IF;

    v_new_cust_balance := v_cust.current_credit_balance_millimes + v_credit_amount;
    IF v_cust.credit_limit_millimes > 0 AND v_new_cust_balance > v_cust.credit_limit_millimes THEN
      RAISE EXCEPTION 'Credit sale exceeds customer credit limit (Limit: %, Current: %, Attempted: %)',
        v_cust.credit_limit_millimes, v_cust.current_credit_balance_millimes, v_credit_amount;
    END IF;
  END IF;

  -- 8. Create Order Header
  INSERT INTO public.orders (
    tenant_id, order_number, channel, register_id, cash_session_id,
    receipt_number, idempotency_key, customer_id, customer_name,
    customer_phone, subtotal_millimes, discount_millimes, shipping_fee_millimes,
    total_tax_millimes, total_millimes, status, payment_status, payment_method,
    created_at
  ) VALUES (
    p_tenant_id, v_order_number, 'pos', p_register_id, p_session_id,
    v_receipt_number, p_idempotency_key, p_customer_id,
    COALESCE(v_cust.full_name, 'Client Comptoir'),
    COALESCE(v_cust.phone, '—'),
    v_total_ht, p_discount_millimes, 0,
    v_total_tax, v_final_ttc, 'delivered', 'paid', 'pos_split',
    now()
  ) RETURNING id INTO v_order_id;

  -- 9. Insert Order Items & decrement stock through canonical record_stock_movement()
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_variant_id := (v_item->>'variant_id')::uuid;
    v_qty := (v_item->>'qty')::int;

    SELECT * INTO v_variant FROM public.product_variants WHERE id = v_variant_id;
    SELECT * INTO v_product FROM public.products WHERE id = v_variant.product_id;

    INSERT INTO public.order_items (
      tenant_id, order_id, variant_id, product_title, variant_label,
      sku, price_millimes, qty, cost_millimes, total_millimes
    ) VALUES (
      p_tenant_id, v_order_id, v_variant_id, COALESCE(v_product.name->>'fr', v_product.name->>'ar', 'Produit'),
      COALESCE(v_variant.options->>'size', 'Standard'),
      v_variant.sku, v_variant.price_millimes, v_qty,
      v_variant.avg_cost_millimes, (v_variant.price_millimes * v_qty)
    );

    -- Decrement stock from the register's location
    PERFORM public.record_stock_movement(
      p_tenant_id           := p_tenant_id,
      p_variant_id          := v_variant_id,
      p_location_id         := v_reg.location_id,
      p_qty_delta           := -v_qty,
      p_kind                := 'sale',
      p_unit_cost_millimes  := v_variant.avg_cost_millimes,
      p_reference_type      := 'order',
      p_reference_id        := v_order_id,
      p_reason              := 'POS Sale ' || v_receipt_number,
      p_actor_id            := p_actor_id
    );
  END LOOP;

  -- 10. Record Split Payments & Update Session Expected Cash
  FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments)
  LOOP
    v_pay_method := v_payment->>'method';
    v_pay_amount := (v_payment->>'amount_millimes')::bigint;

    -- Adjust actual cash kept if change was given
    IF v_pay_method = 'cash' AND v_change_due > 0 THEN
      v_pay_amount := v_pay_amount - v_change_due;
    END IF;

    INSERT INTO public.order_payments (
      tenant_id, order_id, cash_session_id, method, amount_millimes, reference
    ) VALUES (
      p_tenant_id, v_order_id, p_session_id, v_pay_method, v_pay_amount, v_payment->>'reference'
    );

    IF v_pay_method = 'cash' THEN
      UPDATE public.cash_sessions
        SET expected_cash_millimes = expected_cash_millimes + v_pay_amount
        WHERE id = p_session_id;
    END IF;
  END LOOP;

  -- 11. Record Customer Credit Ledger Entry
  IF v_credit_amount > 0 AND p_customer_id IS NOT NULL THEN
    UPDATE public.customers
      SET current_credit_balance_millimes = v_new_cust_balance
      WHERE id = p_customer_id;

    INSERT INTO public.customer_ledger_entries (
      tenant_id, customer_id, entry_type, amount_millimes,
      balance_after_millimes, reference_type, reference_id,
      notes, created_by
    ) VALUES (
      p_tenant_id, p_customer_id, 'credit_sale', v_credit_amount,
      v_new_cust_balance, 'order', v_order_id,
      'Achat à crédit sur ticket ' || v_receipt_number, p_actor_id
    );
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'receipt_number', v_receipt_number,
    'total_ttc_millimes', v_final_ttc,
    'change_due_millimes', v_change_due,
    'already_processed', false
  );
END;
$$;


-- =====================================================================
-- 12. refund_pos_sale() RPC
-- =====================================================================
CREATE OR REPLACE FUNCTION public.refund_pos_sale(
  p_tenant_id           uuid,
  p_order_id            uuid,
  p_session_id          uuid,
  p_items               jsonb,
  p_reason              text,
  p_restock             boolean DEFAULT true,
  p_refund_method       text DEFAULT 'cash',
  p_actor_id            uuid DEFAULT NULL,
  p_manager_id          uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order           public.orders%ROWTYPE;
  v_session         public.cash_sessions%ROWTYPE;
  v_item            jsonb;
  v_variant_id      uuid;
  v_qty             int;
  v_variant         public.product_variants%ROWTYPE;
  v_refund_total    bigint := 0;
  v_reg             public.registers%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND tenant_id = p_tenant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found', p_order_id;
  END IF;

  SELECT * INTO v_session FROM public.cash_sessions WHERE id = p_session_id AND tenant_id = p_tenant_id;
  IF NOT FOUND OR v_session.status != 'open' THEN
    RAISE EXCEPTION 'Cash session % is not open', p_session_id;
  END IF;

  SELECT * INTO v_reg FROM public.registers WHERE id = v_session.register_id;

  -- Calculate refund total
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_variant_id := (v_item->>'variant_id')::uuid;
    v_qty := (v_item->>'qty')::int;
    SELECT * INTO v_variant FROM public.product_variants WHERE id = v_variant_id;
    v_refund_total := v_refund_total + (v_variant.price_millimes * v_qty);
  END LOOP;

  -- Sensitive operation check: refund > 50 DT requires manager approval
  IF v_refund_total > 50000 AND p_manager_id IS NULL THEN
    RAISE EXCEPTION 'Refund of % millimes exceeds threshold (50 TND) and requires manager approval', v_refund_total;
  END IF;

  -- Process restock movements if requested
  IF p_restock THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      v_variant_id := (v_item->>'variant_id')::uuid;
      v_qty := (v_item->>'qty')::int;
      SELECT * INTO v_variant FROM public.product_variants WHERE id = v_variant_id;

      PERFORM public.record_stock_movement(
        p_tenant_id           := p_tenant_id,
        p_variant_id          := v_variant_id,
        p_location_id         := v_reg.location_id,
        p_qty_delta           := v_qty,
        p_kind                := 'sale_return',
        p_unit_cost_millimes  := v_variant.avg_cost_millimes,
        p_reference_type      := 'order_refund',
        p_reference_id        := p_order_id,
        p_reason              := 'POS Refund: ' || p_reason,
        p_actor_id            := p_actor_id
      );
    END LOOP;
  END IF;

  -- Deduct cash from session if refund is in cash
  IF p_refund_method = 'cash' THEN
    UPDATE public.cash_sessions
      SET expected_cash_millimes = expected_cash_millimes - v_refund_total
      WHERE id = p_session_id;

    INSERT INTO public.cash_transactions (
      tenant_id, session_id, type, amount_millimes, reason, actor_id
    ) VALUES (
      p_tenant_id, p_session_id, 'cash_out', v_refund_total,
      'Remboursement ticket ' || COALESCE(v_order.receipt_number, v_order.order_number) || ': ' || p_reason,
      p_actor_id
    );
  END IF;

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'refund_amount_millimes', v_refund_total,
    'restocked', p_restock
  );
END;
$$;


-- =====================================================================
-- 13. receive_customer_payment() RPC (Règlement crédit client)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.receive_customer_payment(
  p_tenant_id       uuid,
  p_customer_id     uuid,
  p_session_id      uuid DEFAULT NULL,
  p_amount_millimes bigint DEFAULT 0,
  p_method          text DEFAULT 'cash',
  p_reference       text DEFAULT NULL,
  p_actor_id        uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cust              public.customers%ROWTYPE;
  v_new_balance       bigint;
  v_ledger_id         uuid;
BEGIN
  IF p_amount_millimes <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be positive';
  END IF;

  SELECT * INTO v_cust FROM public.customers WHERE id = p_customer_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer % not found', p_customer_id;
  END IF;

  v_new_balance := v_cust.current_credit_balance_millimes - p_amount_millimes;
  IF v_new_balance < 0 THEN v_new_balance := 0; END IF;

  UPDATE public.customers
    SET current_credit_balance_millimes = v_new_balance
    WHERE id = p_customer_id;

  INSERT INTO public.customer_ledger_entries (
    tenant_id, customer_id, entry_type, amount_millimes,
    balance_after_millimes, reference_type, reference_id,
    notes, created_by
  ) VALUES (
    p_tenant_id, p_customer_id, 'payment_received', -p_amount_millimes,
    v_new_balance, 'customer_payment', NULL,
    'Règlement reçu (' || p_method || ')' || COALESCE(' - Réf: ' || p_reference, ''),
    p_actor_id
  ) RETURNING id INTO v_ledger_id;

  -- If payment received in cash during an open cash session, add to expected cash
  IF p_method = 'cash' AND p_session_id IS NOT NULL THEN
    UPDATE public.cash_sessions
      SET expected_cash_millimes = expected_cash_millimes + p_amount_millimes
      WHERE id = p_session_id;

    INSERT INTO public.cash_transactions (
      tenant_id, session_id, type, amount_millimes, reason, actor_id
    ) VALUES (
      p_tenant_id, p_session_id, 'cash_in', p_amount_millimes,
      'Règlement dette client ' || v_cust.full_name, p_actor_id
    );
  END IF;

  RETURN jsonb_build_object(
    'customer_id', p_customer_id,
    'payment_amount_millimes', p_amount_millimes,
    'new_balance_millimes', v_new_balance,
    'ledger_entry_id', v_ledger_id
  );
END;
$$;


-- =====================================================================
-- 14. reconcile_cash_session() RPC (Z-Report data generator)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.reconcile_cash_session(
  p_tenant_id   uuid,
  p_session_id  uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session       public.cash_sessions%ROWTYPE;
  v_reg           public.registers%ROWTYPE;
  v_sales_count   int := 0;
  v_sales_total   bigint := 0;
  v_cash_total    bigint := 0;
  v_card_total    bigint := 0;
  v_check_total   bigint := 0;
  v_credit_total  bigint := 0;
  v_tax_total     bigint := 0;
  v_discount_tot  bigint := 0;
  v_cash_in       bigint := 0;
  v_cash_out      bigint := 0;
BEGIN
  SELECT * INTO v_session FROM public.cash_sessions WHERE id = p_session_id AND tenant_id = p_tenant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cash session % not found', p_session_id;
  END IF;

  SELECT * INTO v_reg FROM public.registers WHERE id = v_session.register_id;

  -- Orders in session
  SELECT
    COALESCE(COUNT(*), 0),
    COALESCE(SUM(total_millimes), 0),
    COALESCE(SUM(total_tax_millimes), 0),
    COALESCE(SUM(discount_millimes), 0)
  INTO v_sales_count, v_sales_total, v_tax_total, v_discount_tot
  FROM public.orders
  WHERE cash_session_id = p_session_id AND tenant_id = p_tenant_id;

  -- Payments breakdown
  SELECT
    COALESCE(SUM(CASE WHEN method = 'cash' THEN amount_millimes ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN method = 'card' THEN amount_millimes ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN method = 'check' THEN amount_millimes ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN method = 'credit' THEN amount_millimes ELSE 0 END), 0)
  INTO v_cash_total, v_card_total, v_check_total, v_credit_total
  FROM public.order_payments
  WHERE cash_session_id = p_session_id AND tenant_id = p_tenant_id;

  -- Cash transactions (in / out)
  SELECT
    COALESCE(SUM(CASE WHEN type = 'cash_in' THEN amount_millimes ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'cash_out' THEN amount_millimes ELSE 0 END), 0)
  INTO v_cash_in, v_cash_out
  FROM public.cash_transactions
  WHERE session_id = p_session_id AND tenant_id = p_tenant_id;

  RETURN jsonb_build_object(
    'session_id', p_session_id,
    'register_name', v_reg.name,
    'status', v_session.status,
    'opened_at', v_session.opened_at,
    'closed_at', v_session.closed_at,
    'opening_float_millimes', v_session.opening_float_millimes,
    'expected_cash_millimes', v_session.expected_cash_millimes,
    'counted_cash_millimes', v_session.counted_cash_millimes,
    'difference_millimes', v_session.difference_millimes,
    'sales_count', v_sales_count,
    'sales_total_millimes', v_sales_total,
    'cash_payments_millimes', v_cash_total,
    'card_payments_millimes', v_card_total,
    'check_payments_millimes', v_check_total,
    'credit_payments_millimes', v_credit_total,
    'total_tax_millimes', v_tax_total,
    'total_discounts_millimes', v_discount_tot,
    'cash_in_millimes', v_cash_in,
    'cash_out_millimes', v_cash_out
  );
END;
$$;

