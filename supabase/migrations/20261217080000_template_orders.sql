-- Independent orders for the Template MonZart v1 Pro checkout.
-- Deliberately separate from public.payments/subscriptions/credits:
-- buying the template never grants plan credits or a subscription.
CREATE TABLE IF NOT EXISTS public.template_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id text NOT NULL DEFAULT 'template-monzart-v1-pro',
  buyer_name text NOT NULL,
  buyer_email text NOT NULL,
  buyer_cpf text NOT NULL,
  buyer_phone text NOT NULL,
  amount_cents integer NOT NULL,
  method text NOT NULL DEFAULT 'pix',
  status public.payment_status NOT NULL DEFAULT 'pending',
  external_id text,
  pix_copy_paste text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.template_orders TO service_role;
ALTER TABLE public.template_orders ENABLE ROW LEVEL SECURITY;
-- No anon/authenticated policies: checkout runs server-side with service_role,
-- buyers only ever see their own order through the server function by UUID.
CREATE INDEX IF NOT EXISTS idx_template_orders_external_id ON public.template_orders(external_id);
CREATE INDEX IF NOT EXISTS idx_template_orders_email ON public.template_orders(buyer_email);
