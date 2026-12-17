-- Migration 013: Expenses & Treasury (المصاريف والخزينة)
-- Money accounts, immutable money movements, expense categories, expenses,
-- recurring expenses, courier settlements (COD), atomic transfers, reconcile_money(), and P&L.

-- 1. Money Accounts (Comptes de trésorerie: Banque, Caisse, Coffre, Portefeuille, Chèques)
CREATE TABLE IF NOT EXISTS public.money_accounts (
  id                       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name                     text        NOT NULL,
  type                     text        NOT NULL CHECK (type IN ('cash', 'safe', 'bank', 'wallet', 'cheque_pending')),
  currency                 text        NOT NULL DEFAULT 'TND',
  opening_balance_millimes bigint      NOT NULL DEFAULT 0,
  current_balance_millimes bigint      NOT NULL DEFAULT 0,
  is_active                boolean     NOT NULL DEFAULT true,
  bank_name                text,
  rib                      text,
  notes                    text,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT money_accounts_tenant_name_uniq UNIQUE (tenant_id, name)
);

ALTER TABLE public.money_accounts ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='money_accounts' AND policyname='money_accounts_read') THEN
    CREATE POLICY money_accounts_read ON public.money_accounts FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='money_accounts' AND policyname='money_accounts_write') THEN
    CREATE POLICY money_accounts_write ON public.money_accounts FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]));
  END IF;
END $$;

-- 2. Expense Categories (Catégories de dépenses)
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name              text        NOT NULL,
  code              text,
  is_tax_deductible boolean     NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT expense_categories_tenant_name_uniq UNIQUE (tenant_id, name)
);

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='expense_categories' AND policyname='expense_categories_read') THEN
    CREATE POLICY expense_categories_read ON public.expense_categories FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','accountant','staff']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='expense_categories' AND policyname='expense_categories_write') THEN
    CREATE POLICY expense_categories_write ON public.expense_categories FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]));
  END IF;
END $$;

-- 3. Expenses (Dépenses d'exploitation)
CREATE TABLE IF NOT EXISTS public.expenses (
  id                  uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid          NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  category_id         uuid          NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
  money_account_id    uuid          REFERENCES public.money_accounts(id) ON DELETE RESTRICT,
  supplier_id         uuid          REFERENCES public.suppliers(id) ON DELETE SET NULL,
  expense_number      text          NOT NULL,
  expense_date        date          NOT NULL DEFAULT current_date,
  total_ttc_millimes  bigint        NOT NULL CHECK (total_ttc_millimes >= 0),
  vat_rate            numeric(5,4)  NOT NULL DEFAULT 0.1900,
  vat_amount_millimes bigint        NOT NULL DEFAULT 0,
  net_ht_millimes     bigint        NOT NULL,
  description         text          NOT NULL,
  receipt_url         text,
  status              text          NOT NULL DEFAULT 'paid' CHECK (status IN ('draft', 'paid', 'cancelled')),
  created_by          uuid          REFERENCES auth.users(id),
  created_at          timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT expenses_tenant_number_uniq UNIQUE (tenant_id, expense_number)
);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='expenses' AND policyname='expenses_read') THEN
    CREATE POLICY expenses_read ON public.expenses FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','accountant','staff']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='expenses' AND policyname='expenses_insert') THEN
    CREATE POLICY expenses_insert ON public.expenses FOR INSERT
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='expenses' AND policyname='expenses_update') THEN
    CREATE POLICY expenses_update ON public.expenses FOR UPDATE
      USING (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='expenses' AND policyname='expenses_delete') THEN
    CREATE POLICY expenses_delete ON public.expenses FOR DELETE
      USING (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]));
  END IF;
END $$;

-- 4. Recurring Expenses (Dépenses récurrentes planifiées)
CREATE TABLE IF NOT EXISTS public.recurring_expenses (
  id               uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid          NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  category_id      uuid          NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
  money_account_id uuid          REFERENCES public.money_accounts(id) ON DELETE SET NULL,
  label            text          NOT NULL,
  amount_millimes  bigint        NOT NULL CHECK (amount_millimes > 0),
  vat_rate         numeric(5,4)  NOT NULL DEFAULT 0.1900,
  frequency        text          NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'yearly')),
  next_due_date    date          NOT NULL,
  is_active        boolean       NOT NULL DEFAULT true,
  created_at       timestamptz   NOT NULL DEFAULT now()
);

ALTER TABLE public.recurring_expenses ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='recurring_expenses' AND policyname='recurring_expenses_read') THEN
    CREATE POLICY recurring_expenses_read ON public.recurring_expenses FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='recurring_expenses' AND policyname='recurring_expenses_write') THEN
    CREATE POLICY recurring_expenses_write ON public.recurring_expenses FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]));
  END IF;
END $$;

-- 5. Courier Settlements (Bordereaux de décharge & règlements transporteurs COD)
CREATE TABLE IF NOT EXISTS public.courier_settlements (
  id                       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  settlement_number        text        NOT NULL,
  courier_name             text        NOT NULL,
  settlement_ref           text        NOT NULL,
  gross_collected_millimes bigint      NOT NULL CHECK (gross_collected_millimes >= 0),
  delivery_fees_millimes   bigint      NOT NULL DEFAULT 0 CHECK (delivery_fees_millimes >= 0),
  net_remitted_millimes    bigint      NOT NULL,
  money_account_id         uuid        NOT NULL REFERENCES public.money_accounts(id) ON DELETE RESTRICT,
  order_ids                uuid[]      NOT NULL DEFAULT '{}',
  notes                    text,
  settled_at               timestamptz NOT NULL DEFAULT now(),
  created_by               uuid        REFERENCES auth.users(id),
  created_at               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT settlements_tenant_number_uniq UNIQUE (tenant_id, settlement_number),
  CONSTRAINT settlements_net_consistent CHECK (net_remitted_millimes = gross_collected_millimes - delivery_fees_millimes)
);

ALTER TABLE public.courier_settlements ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='courier_settlements' AND policyname='courier_settlements_read') THEN
    CREATE POLICY courier_settlements_read ON public.courier_settlements FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='courier_settlements' AND policyname='courier_settlements_write') THEN
    CREATE POLICY courier_settlements_write ON public.courier_settlements FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]));
  END IF;
END $$;

-- 6. Money Movements (Grand Livre de trésorerie immuable)
CREATE TABLE IF NOT EXISTS public.money_movements (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  money_account_id uuid        NOT NULL REFERENCES public.money_accounts(id) ON DELETE RESTRICT,
  amount_millimes  bigint      NOT NULL,
  type             text        NOT NULL CHECK (type IN (
    'pos_sale', 'customer_credit_payment', 'supplier_payment',
    'expense', 'transfer_in', 'transfer_out', 'courier_settlement',
    'deposit', 'withdrawal', 'owner_contribution', 'owner_drawing', 'adjustment'
  )),
  reference_entity text,
  reference_id     uuid,
  notes            text,
  actor_id         uuid        REFERENCES auth.users(id),
  created_at       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.money_movements ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='money_movements' AND policyname='money_movements_read') THEN
    CREATE POLICY money_movements_read ON public.money_movements FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='money_movements' AND policyname='money_movements_insert') THEN
    CREATE POLICY money_movements_insert ON public.money_movements FOR INSERT
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin']::public.member_role[]));
  END IF;
END $$;

-- Immutability trigger: No UPDATE or DELETE on money_movements
CREATE OR REPLACE FUNCTION public.trg_money_movements_immutable()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'money_movements is append-only: updates and deletions are strictly forbidden.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_money_movements_prevent_modification ON public.money_movements;
CREATE TRIGGER trg_money_movements_prevent_modification
  BEFORE UPDATE OR DELETE ON public.money_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_money_movements_immutable();

-- 7. Stored Functions (RPC)

-- 7.1 Single writer: record_money_movement
CREATE OR REPLACE FUNCTION public.record_money_movement(
  p_tenant_id        uuid,
  p_account_id       uuid,
  p_amount_millimes  bigint,
  p_type             text,
  p_reference_entity text DEFAULT NULL,
  p_reference_id     uuid DEFAULT NULL,
  p_notes            text DEFAULT NULL,
  p_actor_id         uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_movement_id uuid;
  v_account     public.money_accounts%ROWTYPE;
BEGIN
  IF p_amount_millimes = 0 THEN
    RAISE EXCEPTION 'Money movement amount cannot be zero';
  END IF;

  -- Lock account row to prevent race conditions
  SELECT * INTO v_account
  FROM public.money_accounts
  WHERE id = p_account_id AND tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Money account not found or access denied';
  END IF;

  IF NOT v_account.is_active THEN
    RAISE EXCEPTION 'Cannot record movement on inactive money account %', v_account.name;
  END IF;

  -- Insert append-only movement
  INSERT INTO public.money_movements (
    tenant_id,
    money_account_id,
    amount_millimes,
    type,
    reference_entity,
    reference_id,
    notes,
    actor_id
  ) VALUES (
    p_tenant_id,
    p_account_id,
    p_amount_millimes,
    p_type,
    p_reference_entity,
    p_reference_id,
    p_notes,
    p_actor_id
  ) RETURNING id INTO v_movement_id;

  -- Update cached balance
  UPDATE public.money_accounts
  SET current_balance_millimes = current_balance_millimes + p_amount_millimes,
      updated_at = now()
  WHERE id = p_account_id;

  RETURN v_movement_id;
END;
$$;

-- 7.2 Atomic money transfer
CREATE OR REPLACE FUNCTION public.transfer_money(
  p_tenant_id        uuid,
  p_from_account_id  uuid,
  p_to_account_id    uuid,
  p_amount_millimes  bigint,
  p_notes            text DEFAULT NULL,
  p_actor_id         uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_transfer_group_id uuid := gen_random_uuid();
  v_out_id            uuid;
  v_in_id             uuid;
  v_from_name         text;
  v_to_name           text;
BEGIN
  IF p_amount_millimes <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be strictly positive';
  END IF;

  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'Source and destination accounts must be different';
  END IF;

  SELECT name INTO v_from_name FROM public.money_accounts WHERE id = p_from_account_id AND tenant_id = p_tenant_id;
  SELECT name INTO v_to_name   FROM public.money_accounts WHERE id = p_to_account_id AND tenant_id = p_tenant_id;

  IF v_from_name IS NULL OR v_to_name IS NULL THEN
    RAISE EXCEPTION 'One or both money accounts do not exist';
  END IF;

  -- Record debit on source account
  v_out_id := public.record_money_movement(
    p_tenant_id,
    p_from_account_id,
    -p_amount_millimes,
    'transfer_out',
    'money_transfer',
    v_transfer_group_id,
    COALESCE(p_notes, format('Virement vers %s', v_to_name)),
    p_actor_id
  );

  -- Record credit on destination account
  v_in_id := public.record_money_movement(
    p_tenant_id,
    p_to_account_id,
    p_amount_millimes,
    'transfer_in',
    'money_transfer',
    v_transfer_group_id,
    COALESCE(p_notes, format('Virement depuis %s', v_from_name)),
    p_actor_id
  );

  RETURN jsonb_build_object(
    'transfer_id', v_transfer_group_id,
    'out_movement_id', v_out_id,
    'in_movement_id', v_in_id,
    'amount_millimes', p_amount_millimes
  );
END;
$$;

-- 7.3 Create expense with automated movement
CREATE OR REPLACE FUNCTION public.create_expense(
  p_tenant_id          uuid,
  p_category_id        uuid,
  p_money_account_id   uuid DEFAULT NULL,
  p_supplier_id        uuid DEFAULT NULL,
  p_expense_date       date DEFAULT current_date,
  p_total_ttc_millimes bigint DEFAULT 0,
  p_vat_rate           numeric DEFAULT 0.1900,
  p_description        text DEFAULT '',
  p_receipt_url        text DEFAULT NULL,
  p_status             text DEFAULT 'paid',
  p_actor_id           uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_expense_id      uuid;
  v_expense_num     text;
  v_vat_amount      bigint;
  v_net_ht          bigint;
  v_movement_id     uuid := NULL;
BEGIN
  IF p_total_ttc_millimes <= 0 THEN
    RAISE EXCEPTION 'Expense amount must be strictly positive';
  END IF;

  -- Calculate HT and VAT
  -- TTC = HT * (1 + vat_rate) => HT = round(TTC / (1 + vat_rate))
  v_net_ht := round(p_total_ttc_millimes::numeric / (1.0 + p_vat_rate));
  v_vat_amount := p_total_ttc_millimes - v_net_ht;

  -- Generate document number
  v_expense_num := public.next_document_number(p_tenant_id, 'expense', 'DEP');

  INSERT INTO public.expenses (
    tenant_id,
    category_id,
    money_account_id,
    supplier_id,
    expense_number,
    expense_date,
    total_ttc_millimes,
    vat_rate,
    vat_amount_millimes,
    net_ht_millimes,
    description,
    receipt_url,
    status,
    created_by
  ) VALUES (
    p_tenant_id,
    p_category_id,
    p_money_account_id,
    p_supplier_id,
    v_expense_num,
    p_expense_date,
    p_total_ttc_millimes,
    p_vat_rate,
    v_vat_amount,
    v_net_ht,
    p_description,
    p_receipt_url,
    p_status,
    p_actor_id
  ) RETURNING id INTO v_expense_id;

  -- If status is paid and an account was specified, record movement
  IF p_status = 'paid' AND p_money_account_id IS NOT NULL THEN
    v_movement_id := public.record_money_movement(
      p_tenant_id,
      p_money_account_id,
      -p_total_ttc_millimes,
      'expense',
      'expense',
      v_expense_id,
      format('Dépense %s: %s', v_expense_num, p_description),
      p_actor_id
    );
  END IF;

  RETURN jsonb_build_object(
    'expense_id', v_expense_id,
    'expense_number', v_expense_num,
    'net_ht_millimes', v_net_ht,
    'vat_amount_millimes', v_vat_amount,
    'movement_id', v_movement_id
  );
END;
$$;

-- 7.4 Settle courier batch (Contre-Remboursement / COD)
CREATE OR REPLACE FUNCTION public.settle_courier_batch(
  p_tenant_id                uuid,
  p_courier_name             text,
  p_settlement_ref           text,
  p_gross_collected_millimes bigint,
  p_delivery_fees_millimes   bigint,
  p_money_account_id         uuid,
  p_order_ids                uuid[] DEFAULT '{}',
  p_notes                    text DEFAULT NULL,
  p_actor_id                 uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_net_remitted  bigint;
  v_settle_id     uuid;
  v_settle_num    text;
  v_movement_id   uuid;
  v_fee_cat_id    uuid;
  v_fee_exp_id    uuid;
BEGIN
  IF p_gross_collected_millimes < 0 OR p_delivery_fees_millimes < 0 THEN
    RAISE EXCEPTION 'Collected amounts and delivery fees must be non-negative';
  END IF;

  v_net_remitted := p_gross_collected_millimes - p_delivery_fees_millimes;
  IF v_net_remitted < 0 THEN
    RAISE EXCEPTION 'Delivery fees cannot exceed gross collected amount';
  END IF;

  v_settle_num := public.next_document_number(p_tenant_id, 'settlement', 'SET');

  INSERT INTO public.courier_settlements (
    tenant_id,
    settlement_number,
    courier_name,
    settlement_ref,
    gross_collected_millimes,
    delivery_fees_millimes,
    net_remitted_millimes,
    money_account_id,
    order_ids,
    notes,
    created_by
  ) VALUES (
    p_tenant_id,
    v_settle_num,
    p_courier_name,
    p_settlement_ref,
    p_gross_collected_millimes,
    p_delivery_fees_millimes,
    v_net_remitted,
    p_money_account_id,
    p_order_ids,
    p_notes,
    p_actor_id
  ) RETURNING id INTO v_settle_id;

  -- Record money movement for net remitted funds
  IF v_net_remitted > 0 THEN
    v_movement_id := public.record_money_movement(
      p_tenant_id,
      p_money_account_id,
      v_net_remitted,
      'courier_settlement',
      'courier_settlement',
      v_settle_id,
      format('Bordereau %s (%s): Encaissé brut %s, frais %s, net %s',
             v_settle_num, p_courier_name,
             p_gross_collected_millimes, p_delivery_fees_millimes, v_net_remitted),
      p_actor_id
    );
  END IF;

  -- Automatically register delivery fees as an expense if > 0
  IF p_delivery_fees_millimes > 0 THEN
    SELECT id INTO v_fee_cat_id
    FROM public.expense_categories
    WHERE tenant_id = p_tenant_id AND name ILIKE '%Livraison%'
    LIMIT 1;

    IF v_fee_cat_id IS NULL THEN
      INSERT INTO public.expense_categories (tenant_id, name, is_tax_deductible)
      VALUES (p_tenant_id, 'Livraison & Transport', true)
      RETURNING id INTO v_fee_cat_id;
    END IF;

    -- Record expense row (status paid, without extra movement since it was netted)
    INSERT INTO public.expenses (
      tenant_id,
      category_id,
      money_account_id,
      expense_number,
      expense_date,
      total_ttc_millimes,
      vat_rate,
      vat_amount_millimes,
      net_ht_millimes,
      description,
      status,
      created_by
    ) VALUES (
      p_tenant_id,
      v_fee_cat_id,
      p_money_account_id,
      public.next_document_number(p_tenant_id, 'expense', 'DEP'),
      current_date,
      p_delivery_fees_millimes,
      0.0700, -- 7% TVA transport
      round(p_delivery_fees_millimes::numeric - (p_delivery_fees_millimes::numeric / 1.07)),
      round(p_delivery_fees_millimes::numeric / 1.07),
      format('Frais déduits bordereau %s (%s)', v_settle_num, p_courier_name),
      'paid',
      p_actor_id
    ) RETURNING id INTO v_fee_exp_id;
  END IF;

  RETURN jsonb_build_object(
    'settlement_id', v_settle_id,
    'settlement_number', v_settle_num,
    'gross_collected_millimes', p_gross_collected_millimes,
    'delivery_fees_millimes', p_delivery_fees_millimes,
    'net_remitted_millimes', v_net_remitted,
    'movement_id', v_movement_id
  );
END;
$$;

-- 7.5 Reconcile money accounts
CREATE OR REPLACE FUNCTION public.reconcile_money(p_tenant_id uuid)
RETURNS TABLE (
  account_id           uuid,
  account_name         text,
  account_type         text,
  opening_balance      bigint,
  movements_sum        bigint,
  expected_balance     bigint,
  actual_balance       bigint,
  difference           bigint,
  reconciled           boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  WITH movement_sums AS (
    SELECT
      ma.id AS acc_id,
      ma.name AS acc_name,
      ma.type AS acc_type,
      ma.opening_balance_millimes AS op_bal,
      ma.current_balance_millimes AS act_bal,
      COALESCE(SUM(mm.amount_millimes), 0)::bigint AS mov_sum
    FROM public.money_accounts ma
    LEFT JOIN public.money_movements mm ON mm.money_account_id = ma.id
    WHERE ma.tenant_id = p_tenant_id
    GROUP BY ma.id, ma.name, ma.type, ma.opening_balance_millimes, ma.current_balance_millimes
  )
  SELECT
    acc_id,
    acc_name,
    acc_type,
    op_bal,
    mov_sum,
    (op_bal + mov_sum)::bigint AS expected_balance,
    act_bal,
    (act_bal - (op_bal + mov_sum))::bigint AS difference,
    (act_bal = (op_bal + mov_sum)) AS reconciled
  FROM movement_sums;
END;
$$;

-- 7.6 Simplified P&L (Profit and Loss)
CREATE OR REPLACE FUNCTION public.get_treasury_pnl(
  p_tenant_id  uuid,
  p_start_date timestamptz DEFAULT date_trunc('month', now()),
  p_end_date   timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_revenue_ht     bigint := 0;
  v_cogs           bigint := 0;
  v_gross_profit   bigint := 0;
  v_expenses_ht    bigint := 0;
  v_expenses_vat   bigint := 0;
  v_expenses_ttc   bigint := 0;
  v_net_income     bigint := 0;
BEGIN
  -- 1. Revenue HT from orders (delivered, confirmed, shipped, or pending)
  SELECT COALESCE(SUM(subtotal_millimes - discount_millimes), 0)
  INTO v_revenue_ht
  FROM public.orders
  WHERE tenant_id = p_tenant_id
    AND created_at >= p_start_date
    AND created_at <= p_end_date
    AND status NOT IN ('cancelled', 'returned');

  -- 2. Cost of goods sold (COGS) based on stock movements
  SELECT COALESCE(SUM(abs(qty_delta) * COALESCE(unit_cost_ht_millimes, 0)), 0)
  INTO v_cogs
  FROM public.stock_movements
  WHERE tenant_id = p_tenant_id
    AND created_at >= p_start_date
    AND created_at <= p_end_date
    AND kind IN ('sale', 'pos_sale');

  v_gross_profit := v_revenue_ht - v_cogs;

  -- 3. Operating expenses (HT & TVA)
  SELECT
    COALESCE(SUM(net_ht_millimes), 0),
    COALESCE(SUM(vat_amount_millimes), 0),
    COALESCE(SUM(total_ttc_millimes), 0)
  INTO v_expenses_ht, v_expenses_vat, v_expenses_ttc
  FROM public.expenses
  WHERE tenant_id = p_tenant_id
    AND expense_date >= p_start_date::date
    AND expense_date <= p_end_date::date
    AND status = 'paid';

  v_net_income := v_gross_profit - v_expenses_ht;

  RETURN jsonb_build_object(
    'period_start', p_start_date,
    'period_end', p_end_date,
    'revenue_ht_millimes', v_revenue_ht,
    'cogs_millimes', v_cogs,
    'gross_profit_millimes', v_gross_profit,
    'expenses_ht_millimes', v_expenses_ht,
    'expenses_vat_millimes', v_expenses_vat,
    'expenses_ttc_millimes', v_expenses_ttc,
    'net_income_millimes', v_net_income,
    'margin_rate', CASE WHEN v_revenue_ht > 0 THEN round((v_gross_profit::numeric / v_revenue_ht::numeric) * 100, 2) ELSE 0 END
  );
END;
$$;

-- 8. Seed default categories and accounts for existing tenants
DO $$
DECLARE
  r_tenant RECORD;
BEGIN
  FOR r_tenant IN SELECT id FROM public.tenants LOOP
    -- Default expense categories
    INSERT INTO public.expense_categories (tenant_id, name, code, is_tax_deductible)
    VALUES
      (r_tenant.id, 'Loyer & Charges locatives', 'LOYER', true),
      (r_tenant.id, 'Salaires & Primes', 'SALAIRES', true),
      (r_tenant.id, 'Électricité, Eau & Gaz (STEG/SONEDE)', 'ENERGIE', true),
      (r_tenant.id, 'Internet & Téléphonie', 'TELECOM', true),
      (r_tenant.id, 'Emballage & Fournitures magasin', 'EMBALLAGE', true),
      (r_tenant.id, 'Transport & Carburant', 'TRANSPORT', true),
      (r_tenant.id, 'Livraison & Expédition Colis', 'LIVRAISON', true),
      (r_tenant.id, 'Marketing, Pub & Réseaux Sociaux', 'MARKETING', true),
      (r_tenant.id, 'Frais bancaires & Commissions TPE', 'BANQUE', true),
      (r_tenant.id, 'Entretien & Réparations', 'MAINTENANCE', true)
    ON CONFLICT (tenant_id, name) DO NOTHING;

    -- Default money accounts
    INSERT INTO public.money_accounts (tenant_id, name, type, opening_balance_millimes, current_balance_millimes)
    VALUES
      (r_tenant.id, 'Caisse Principale', 'cash', 0, 0),
      (r_tenant.id, 'Compte Bancaire (BIAT)', 'bank', 0, 0),
      (r_tenant.id, 'Coffre-fort', 'safe', 0, 0),
      (r_tenant.id, 'Portefeuille Flouci', 'wallet', 0, 0)
    ON CONFLICT (tenant_id, name) DO NOTHING;
  END LOOP;
END $$;
