-- Migration 011: Purchasing and Suppliers (المشتريats والموردين)
-- Suppliers directory, variant-supplier links, purchase orders, goods receipts,
-- supplier invoices, payments, credit notes (returns), and receive_goods() RPC.

-- 1. Extend stock_movements kind to support 'supplier_return'
ALTER TABLE public.stock_movements DROP CONSTRAINT IF EXISTS stock_movements_kind_check;
ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_kind_check CHECK (kind IN (
  'initial','purchase_receipt','sale','sale_return','supplier_return',
  'cancel_restock','adjustment','stocktake',
  'transfer_in','transfer_out','loss'
));

-- 2. Suppliers Directory
CREATE TABLE IF NOT EXISTS public.suppliers (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name                text        NOT NULL,
  tax_id              text,       -- Matricule fiscal
  contact_name        text,
  phone               text,
  email               text,
  address             text,
  payment_terms_days  int         NOT NULL DEFAULT 30,
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT suppliers_tenant_name_uniq UNIQUE (tenant_id, name)
);

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='suppliers' AND policyname='suppliers_read') THEN
    CREATE POLICY suppliers_read ON public.suppliers FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='suppliers' AND policyname='suppliers_write') THEN
    CREATE POLICY suppliers_write ON public.suppliers FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

-- 3. Variant Suppliers (preferred supplier, last cost, lead time)
CREATE TABLE IF NOT EXISTS public.variant_suppliers (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  variant_id          uuid        NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  supplier_id         uuid        NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  supplier_sku        text,
  last_cost_millimes  bigint      NOT NULL DEFAULT 0,
  lead_time_days      int         NOT NULL DEFAULT 7,
  is_preferred        boolean     NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT variant_suppliers_uniq UNIQUE (variant_id, supplier_id)
);

ALTER TABLE public.variant_suppliers ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='variant_suppliers' AND policyname='variant_suppliers_read') THEN
    CREATE POLICY variant_suppliers_read ON public.variant_suppliers FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='variant_suppliers' AND policyname='variant_suppliers_write') THEN
    CREATE POLICY variant_suppliers_write ON public.variant_suppliers FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

-- 4. Purchase Orders
CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_number        text        NOT NULL,
  supplier_id         uuid        NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  location_id         uuid        NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  status              text        NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'partially_received', 'received', 'cancelled')),
  expected_date       date,
  total_ht_millimes   bigint      NOT NULL DEFAULT 0,
  total_tax_millimes  bigint      NOT NULL DEFAULT 0,
  total_ttc_millimes  bigint      NOT NULL DEFAULT 0,
  notes               text,
  created_by          uuid        REFERENCES auth.users(id),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT purchase_orders_tenant_number_uniq UNIQUE (tenant_id, order_number)
);

ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='purchase_orders' AND policyname='purchase_orders_read') THEN
    CREATE POLICY purchase_orders_read ON public.purchase_orders FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='purchase_orders' AND policyname='purchase_orders_write') THEN
    CREATE POLICY purchase_orders_write ON public.purchase_orders FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

-- 5. Purchase Order Lines
CREATE TABLE IF NOT EXISTS public.purchase_order_lines (
  id                    uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid          NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  purchase_order_id     uuid          NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  variant_id            uuid          NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  qty_ordered           int           NOT NULL CHECK (qty_ordered > 0),
  qty_received          int           NOT NULL DEFAULT 0 CHECK (qty_received >= 0),
  unit_cost_ht_millimes bigint        NOT NULL CHECK (unit_cost_ht_millimes >= 0),
  tax_rate_percent      numeric(5, 2) NOT NULL DEFAULT 19.00,
  total_ht_millimes     bigint        NOT NULL DEFAULT 0,
  total_ttc_millimes    bigint        NOT NULL DEFAULT 0
);

ALTER TABLE public.purchase_order_lines ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='purchase_order_lines' AND policyname='purchase_order_lines_read') THEN
    CREATE POLICY purchase_order_lines_read ON public.purchase_order_lines FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='purchase_order_lines' AND policyname='purchase_order_lines_write') THEN
    CREATE POLICY purchase_order_lines_write ON public.purchase_order_lines FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

-- 6. Goods Receipts (Bon de Réception) & Idempotency Key
CREATE TABLE IF NOT EXISTS public.goods_receipts (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  receipt_number    text        NOT NULL,
  purchase_order_id uuid        NOT NULL REFERENCES public.purchase_orders(id) ON DELETE RESTRICT,
  supplier_id       uuid        NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  location_id       uuid        NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  received_at       timestamptz NOT NULL DEFAULT now(),
  idempotency_key   text,
  notes             text,
  created_by        uuid        REFERENCES auth.users(id),
  CONSTRAINT goods_receipts_tenant_idempotency_uniq UNIQUE (tenant_id, idempotency_key)
);

ALTER TABLE public.goods_receipts ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='goods_receipts' AND policyname='goods_receipts_read') THEN
    CREATE POLICY goods_receipts_read ON public.goods_receipts FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='goods_receipts' AND policyname='goods_receipts_write') THEN
    CREATE POLICY goods_receipts_write ON public.goods_receipts FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.goods_receipt_lines (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id            uuid        NOT NULL REFERENCES public.goods_receipts(id) ON DELETE CASCADE,
  po_line_id            uuid        NOT NULL REFERENCES public.purchase_order_lines(id) ON DELETE RESTRICT,
  variant_id            uuid        NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  qty_received          int         NOT NULL CHECK (qty_received > 0),
  unit_cost_ht_millimes bigint      NOT NULL CHECK (unit_cost_ht_millimes >= 0)
);

ALTER TABLE public.goods_receipt_lines ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='goods_receipt_lines' AND policyname='goods_receipt_lines_read') THEN
    CREATE POLICY goods_receipt_lines_read ON public.goods_receipt_lines FOR SELECT
      USING (EXISTS (
        SELECT 1 FROM public.goods_receipts gr
        WHERE gr.id = goods_receipt_lines.receipt_id
          AND public.is_member(gr.tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[])
      ));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='goods_receipt_lines' AND policyname='goods_receipt_lines_write') THEN
    CREATE POLICY goods_receipt_lines_write ON public.goods_receipt_lines FOR ALL
      USING (EXISTS (
        SELECT 1 FROM public.goods_receipts gr
        WHERE gr.id = goods_receipt_lines.receipt_id
          AND public.is_member(gr.tenant_id, ARRAY['owner','admin','staff']::public.member_role[])
      ))
      WITH CHECK (EXISTS (
        SELECT 1 FROM public.goods_receipts gr
        WHERE gr.id = goods_receipt_lines.receipt_id
          AND public.is_member(gr.tenant_id, ARRAY['owner','admin','staff']::public.member_role[])
      ));
  END IF;
END $$;

-- 7. Supplier Invoices (Factures Fournisseurs)
CREATE TABLE IF NOT EXISTS public.supplier_invoices (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  supplier_id         uuid        NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  purchase_order_id   uuid        REFERENCES public.purchase_orders(id) ON DELETE SET NULL,
  invoice_number      text        NOT NULL, -- Supplier's own ref number
  issue_date          date        NOT NULL DEFAULT CURRENT_DATE,
  due_date            date        NOT NULL,
  status              text        NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'partially_paid', 'paid', 'cancelled')),
  total_ht_millimes   bigint      NOT NULL DEFAULT 0,
  total_tax_millimes  bigint      NOT NULL DEFAULT 0,
  total_ttc_millimes  bigint      NOT NULL DEFAULT 0,
  attachment_url      text,       -- Private bucket path
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_invoices_tenant_supp_num_uniq UNIQUE (tenant_id, supplier_id, invoice_number)
);

ALTER TABLE public.supplier_invoices ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_invoices' AND policyname='supplier_invoices_read') THEN
    CREATE POLICY supplier_invoices_read ON public.supplier_invoices FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_invoices' AND policyname='supplier_invoices_write') THEN
    CREATE POLICY supplier_invoices_write ON public.supplier_invoices FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.supplier_invoice_lines (
  id                    uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id            uuid          NOT NULL REFERENCES public.supplier_invoices(id) ON DELETE CASCADE,
  po_line_id            uuid          REFERENCES public.purchase_order_lines(id) ON DELETE SET NULL,
  variant_id            uuid          REFERENCES public.product_variants(id) ON DELETE SET NULL,
  description           text          NOT NULL,
  qty                   int           NOT NULL CHECK (qty > 0),
  unit_cost_ht_millimes bigint        NOT NULL CHECK (unit_cost_ht_millimes >= 0),
  tax_rate_percent      numeric(5, 2) NOT NULL DEFAULT 19.00,
  total_ht_millimes     bigint        NOT NULL DEFAULT 0,
  total_tax_millimes    bigint        NOT NULL DEFAULT 0,
  total_ttc_millimes    bigint        NOT NULL DEFAULT 0
);

ALTER TABLE public.supplier_invoice_lines ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_invoice_lines' AND policyname='supplier_invoice_lines_read') THEN
    CREATE POLICY supplier_invoice_lines_read ON public.supplier_invoice_lines FOR SELECT
      USING (EXISTS (
        SELECT 1 FROM public.supplier_invoices si
        WHERE si.id = supplier_invoice_lines.invoice_id
          AND public.is_member(si.tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[])
      ));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_invoice_lines' AND policyname='supplier_invoice_lines_write') THEN
    CREATE POLICY supplier_invoice_lines_write ON public.supplier_invoice_lines FOR ALL
      USING (EXISTS (
        SELECT 1 FROM public.supplier_invoices si
        WHERE si.id = supplier_invoice_lines.invoice_id
          AND public.is_member(si.tenant_id, ARRAY['owner','admin','staff']::public.member_role[])
      ))
      WITH CHECK (EXISTS (
        SELECT 1 FROM public.supplier_invoices si
        WHERE si.id = supplier_invoice_lines.invoice_id
          AND public.is_member(si.tenant_id, ARRAY['owner','admin','staff']::public.member_role[])
      ));
  END IF;
END $$;

-- 8. Supplier Payments
CREATE TABLE IF NOT EXISTS public.supplier_payments (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  payment_number  text        NOT NULL,
  supplier_id     uuid        NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  invoice_id      uuid        REFERENCES public.supplier_invoices(id) ON DELETE SET NULL,
  amount_millimes bigint      NOT NULL CHECK (amount_millimes > 0),
  method          text        NOT NULL CHECK (method IN ('cash', 'bank_transfer', 'check', 'other')),
  payment_date    date        NOT NULL DEFAULT CURRENT_DATE,
  reference       text,
  notes           text,
  created_by      uuid        REFERENCES auth.users(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_payments_tenant_num_uniq UNIQUE (tenant_id, payment_number)
);

ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_payments' AND policyname='supplier_payments_read') THEN
    CREATE POLICY supplier_payments_read ON public.supplier_payments FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_payments' AND policyname='supplier_payments_write') THEN
    CREATE POLICY supplier_payments_write ON public.supplier_payments FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

-- 9. Supplier Credit Notes & Returns (Avoirs / Retours)
CREATE TABLE IF NOT EXISTS public.supplier_credit_notes (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  credit_note_number  text        NOT NULL,
  supplier_id         uuid        NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  invoice_id          uuid        REFERENCES public.supplier_invoices(id) ON DELETE SET NULL,
  amount_millimes     bigint      NOT NULL CHECK (amount_millimes > 0),
  reason              text        NOT NULL,
  created_by          uuid        REFERENCES auth.users(id),
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_credit_notes_tenant_num_uniq UNIQUE (tenant_id, credit_note_number)
);

ALTER TABLE public.supplier_credit_notes ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_credit_notes' AND policyname='supplier_credit_notes_read') THEN
    CREATE POLICY supplier_credit_notes_read ON public.supplier_credit_notes FOR SELECT
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_credit_notes' AND policyname='supplier_credit_notes_write') THEN
    CREATE POLICY supplier_credit_notes_write ON public.supplier_credit_notes FOR ALL
      USING (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]))
      WITH CHECK (public.is_member(tenant_id, ARRAY['owner','admin','staff']::public.member_role[]));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.supplier_credit_note_lines (
  id                    uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  credit_note_id        uuid    NOT NULL REFERENCES public.supplier_credit_notes(id) ON DELETE CASCADE,
  variant_id            uuid    REFERENCES public.product_variants(id) ON DELETE SET NULL,
  qty                   int     NOT NULL CHECK (qty > 0),
  unit_cost_ht_millimes bigint  NOT NULL CHECK (unit_cost_ht_millimes >= 0),
  total_ttc_millimes    bigint  NOT NULL CHECK (total_ttc_millimes >= 0)
);

ALTER TABLE public.supplier_credit_note_lines ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_credit_note_lines' AND policyname='supplier_credit_note_lines_read') THEN
    CREATE POLICY supplier_credit_note_lines_read ON public.supplier_credit_note_lines FOR SELECT
      USING (EXISTS (
        SELECT 1 FROM public.supplier_credit_notes scn
        WHERE scn.id = supplier_credit_note_lines.credit_note_id
          AND public.is_member(scn.tenant_id, ARRAY['owner','admin','staff','accountant']::public.member_role[])
      ));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='supplier_credit_note_lines' AND policyname='supplier_credit_note_lines_write') THEN
    CREATE POLICY supplier_credit_note_lines_write ON public.supplier_credit_note_lines FOR ALL
      USING (EXISTS (
        SELECT 1 FROM public.supplier_credit_notes scn
        WHERE scn.id = supplier_credit_note_lines.credit_note_id
          AND public.is_member(scn.tenant_id, ARRAY['owner','admin','staff']::public.member_role[])
      ))
      WITH CHECK (EXISTS (
        SELECT 1 FROM public.supplier_credit_notes scn
        WHERE scn.id = supplier_credit_note_lines.credit_note_id
          AND public.is_member(scn.tenant_id, ARRAY['owner','admin','staff']::public.member_role[])
      ));
  END IF;
END $$;

-- 10. Private Storage Bucket for Supplier Documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('supplier-documents', 'supplier-documents', false)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: only members can read/write supplier documents
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='supplier_docs_member_read') THEN
    CREATE POLICY supplier_docs_member_read ON storage.objects FOR SELECT
      USING (bucket_id = 'supplier-documents' AND auth.role() = 'authenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='supplier_docs_member_insert') THEN
    CREATE POLICY supplier_docs_member_insert ON storage.objects FOR INSERT
      WITH CHECK (bucket_id = 'supplier-documents' AND auth.role() = 'authenticated');
  END IF;
END $$;


-- =====================================================================
-- 11. receive_goods() RPC
-- Writes purchase_receipt movements at line cost, updates PMP avg_cost
-- and updates purchase order status. Idempotent via p_idempotency_key.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.receive_goods(
  p_tenant_id        uuid,
  p_po_id            uuid,
  p_lines            jsonb,
  p_idempotency_key  text DEFAULT NULL,
  p_actor_id         uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_po                public.purchase_orders%ROWTYPE;
  v_existing_id       uuid;
  v_receipt_id        uuid;
  v_receipt_number    text;
  v_line_item         jsonb;
  v_po_line_id        uuid;
  v_qty_received      int;
  v_unit_cost         bigint;
  v_po_line           public.purchase_order_lines%ROWTYPE;
  v_all_received      boolean := true;
  v_has_remaining     boolean := false;
  v_seq               int;
BEGIN
  -- Idempotency check: if key already processed for this tenant, return existing receipt id
  IF p_idempotency_key IS NOT NULL AND length(p_idempotency_key) > 0 THEN
    SELECT id INTO v_existing_id
      FROM public.goods_receipts
      WHERE tenant_id = p_tenant_id AND idempotency_key = p_idempotency_key;

    IF v_existing_id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'receipt_id', v_existing_id,
        'already_processed', true
      );
    END IF;
  END IF;

  -- Lock and retrieve Purchase Order
  SELECT * INTO v_po
    FROM public.purchase_orders
    WHERE id = p_po_id AND tenant_id = p_tenant_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order % not found', p_po_id;
  END IF;

  IF v_po.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot receive goods for cancelled purchase order %', p_po_id;
  END IF;

  IF v_po.status = 'received' THEN
    RAISE EXCEPTION 'Purchase order % is already fully received', p_po_id;
  END IF;

  -- Generate receipt number (REC-YYMM-XXXX)
  SELECT COALESCE(COUNT(*), 0) + 1 INTO v_seq
    FROM public.goods_receipts
    WHERE tenant_id = p_tenant_id;

  v_receipt_number := 'BR-' || to_char(now(), 'YYMM') || '-' || lpad(v_seq::text, 4, '0');

  -- Create goods receipt header
  INSERT INTO public.goods_receipts (
    tenant_id, receipt_number, purchase_order_id, supplier_id,
    location_id, idempotency_key, created_by
  ) VALUES (
    p_tenant_id, v_receipt_number, p_po_id, v_po.supplier_id,
    v_po.location_id, p_idempotency_key, p_actor_id
  ) RETURNING id INTO v_receipt_id;

  -- Process line items
  FOR v_line_item IN SELECT * FROM jsonb_array_elements(p_lines)
  LOOP
    v_po_line_id   := (v_line_item->>'po_line_id')::uuid;
    v_qty_received := (v_line_item->>'qty_received')::int;
    v_unit_cost    := COALESCE((v_line_item->>'unit_cost_ht_millimes')::bigint, 0);

    IF v_qty_received <= 0 THEN
      CONTINUE;
    END IF;

    -- Lock and validate PO Line
    SELECT * INTO v_po_line
      FROM public.purchase_order_lines
      WHERE id = v_po_line_id AND purchase_order_id = p_po_id AND tenant_id = p_tenant_id
      FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Purchase order line % not found in order %', v_po_line_id, p_po_id;
    END IF;

    IF (v_po_line.qty_received + v_qty_received) > v_po_line.qty_ordered THEN
      RAISE EXCEPTION 'Quantity received (%) exceeds remaining ordered quantity (%) for line %',
        v_qty_received, (v_po_line.qty_ordered - v_po_line.qty_received), v_po_line_id;
    END IF;

    IF v_unit_cost = 0 THEN
      v_unit_cost := v_po_line.unit_cost_ht_millimes;
    END IF;

    -- Record receipt line
    INSERT INTO public.goods_receipt_lines (
      receipt_id, po_line_id, variant_id, qty_received, unit_cost_ht_millimes
    ) VALUES (
      v_receipt_id, v_po_line_id, v_po_line.variant_id, v_qty_received, v_unit_cost
    );

    -- Update PO Line received quantity
    UPDATE public.purchase_order_lines
      SET qty_received = qty_received + v_qty_received
      WHERE id = v_po_line_id;

    -- Record stock movement through canonical engine (E1)
    PERFORM public.record_stock_movement(
      p_tenant_id           := p_tenant_id,
      p_variant_id          := v_po_line.variant_id,
      p_location_id         := v_po.location_id,
      p_qty_delta           := v_qty_received,
      p_kind                := 'purchase_receipt',
      p_unit_cost_millimes  := v_unit_cost,
      p_reference_type      := 'goods_receipt',
      p_reference_id        := v_receipt_id,
      p_reason              := 'Goods receipt ' || v_receipt_number || ' for PO ' || v_po.order_number,
      p_actor_id            := p_actor_id
    );

    -- Update variant_suppliers last cost
    INSERT INTO public.variant_suppliers (
      tenant_id, variant_id, supplier_id, last_cost_millimes, is_preferred
    ) VALUES (
      p_tenant_id, v_po_line.variant_id, v_po.supplier_id, v_unit_cost, true
    )
    ON CONFLICT (variant_id, supplier_id) DO UPDATE
      SET last_cost_millimes = EXCLUDED.last_cost_millimes;
  END LOOP;

  -- Re-check overall PO completion status
  SELECT EXISTS (
    SELECT 1 FROM public.purchase_order_lines
    WHERE purchase_order_id = p_po_id AND qty_received < qty_ordered
  ) INTO v_has_remaining;

  IF v_has_remaining THEN
    UPDATE public.purchase_orders
      SET status = 'partially_received', updated_at = now()
      WHERE id = p_po_id;
  ELSE
    UPDATE public.purchase_orders
      SET status = 'received', updated_at = now()
      WHERE id = p_po_id;
  END IF;

  RETURN jsonb_build_object(
    'receipt_id', v_receipt_id,
    'receipt_number', v_receipt_number,
    'status', CASE WHEN v_has_remaining THEN 'partially_received' ELSE 'received' END,
    'already_processed', false
  );
END;
$$;


-- =====================================================================
-- 12. return_goods_to_supplier() RPC
-- Decrements stock via 'supplier_return' movement, creates credit note.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.return_goods_to_supplier(
  p_tenant_id    uuid,
  p_supplier_id  uuid,
  p_location_id  uuid,
  p_lines        jsonb, -- array of { variant_id, qty, unit_cost_ht_millimes }
  p_reason       text,
  p_invoice_id   uuid DEFAULT NULL,
  p_actor_id     uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_credit_note_id      uuid;
  v_credit_note_num     text;
  v_total_amount        bigint := 0;
  v_line                jsonb;
  v_variant_id          uuid;
  v_qty                 int;
  v_cost                bigint;
  v_line_total          bigint;
  v_seq                 int;
BEGIN
  IF p_lines IS NULL OR jsonb_array_length(p_lines) = 0 THEN
    RAISE EXCEPTION 'Return lines cannot be empty';
  END IF;

  SELECT COALESCE(COUNT(*), 0) + 1 INTO v_seq
    FROM public.supplier_credit_notes
    WHERE tenant_id = p_tenant_id;

  v_credit_note_num := 'AV-' || to_char(now(), 'YYMM') || '-' || lpad(v_seq::text, 4, '0');

  -- First compute total amount
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines)
  LOOP
    v_qty := (v_line->>'qty')::int;
    v_cost := (v_line->>'unit_cost_ht_millimes')::bigint;
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Return quantity must be positive';
    END IF;
    v_total_amount := v_total_amount + (v_qty * v_cost);
  END LOOP;

  -- Create credit note
  INSERT INTO public.supplier_credit_notes (
    tenant_id, credit_note_number, supplier_id, invoice_id,
    amount_millimes, reason, created_by
  ) VALUES (
    p_tenant_id, v_credit_note_num, p_supplier_id, p_invoice_id,
    v_total_amount, p_reason, p_actor_id
  ) RETURNING id INTO v_credit_note_id;

  -- Process lines and stock movements
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines)
  LOOP
    v_variant_id := (v_line->>'variant_id')::uuid;
    v_qty := (v_line->>'qty')::int;
    v_cost := (v_line->>'unit_cost_ht_millimes')::bigint;
    v_line_total := v_qty * v_cost;

    INSERT INTO public.supplier_credit_note_lines (
      credit_note_id, variant_id, qty, unit_cost_ht_millimes, total_ttc_millimes
    ) VALUES (
      v_credit_note_id, v_variant_id, v_qty, v_cost, v_line_total
    );

    -- Reduce stock with kind 'supplier_return'
    PERFORM public.record_stock_movement(
      p_tenant_id           := p_tenant_id,
      p_variant_id          := v_variant_id,
      p_location_id         := p_location_id,
      p_qty_delta           := -v_qty,
      p_kind                := 'supplier_return',
      p_unit_cost_millimes  := v_cost,
      p_reference_type      := 'supplier_credit_note',
      p_reference_id        := v_credit_note_id,
      p_reason              := 'Supplier return ' || v_credit_note_num || ': ' || p_reason,
      p_actor_id            := p_actor_id
    );
  END LOOP;

  RETURN jsonb_build_object(
    'credit_note_id', v_credit_note_id,
    'credit_note_number', v_credit_note_num,
    'total_amount_millimes', v_total_amount
  );
END;
$$;


-- =====================================================================
-- 13. reconcile_supplier_balance() RPC
-- Returns: balance = SUM(invoices TTC) - SUM(payments) - SUM(credit notes)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.reconcile_supplier_balance(
  p_tenant_id    uuid,
  p_supplier_id  uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoiced_ttc   bigint := 0;
  v_paid           bigint := 0;
  v_credited       bigint := 0;
  v_net_balance    bigint := 0;
BEGIN
  -- Sum non-cancelled supplier invoices TTC
  SELECT COALESCE(SUM(total_ttc_millimes), 0) INTO v_invoiced_ttc
    FROM public.supplier_invoices
    WHERE tenant_id = p_tenant_id
      AND supplier_id = p_supplier_id
      AND status != 'cancelled';

  -- Sum payments made to this supplier
  SELECT COALESCE(SUM(amount_millimes), 0) INTO v_paid
    FROM public.supplier_payments
    WHERE tenant_id = p_tenant_id
      AND supplier_id = p_supplier_id;

  -- Sum credit notes issued by this supplier
  SELECT COALESCE(SUM(amount_millimes), 0) INTO v_credited
    FROM public.supplier_credit_notes
    WHERE tenant_id = p_tenant_id
      AND supplier_id = p_supplier_id;

  v_net_balance := v_invoiced_ttc - v_paid - v_credited;

  RETURN jsonb_build_object(
    'supplier_id', p_supplier_id,
    'invoiced_ttc_millimes', v_invoiced_ttc,
    'paid_millimes', v_paid,
    'credited_millimes', v_credited,
    'balance_millimes', v_net_balance
  );
END;
$$;

