CREATE TABLE public.intasend_collection_inbox (
 invoice_id text PRIMARY KEY CHECK (length(invoice_id) BETWEEN 1 AND 100),
 api_ref text CHECK (api_ref IS NULL OR length(api_ref) <= 140),
 state text NOT NULL CHECK (state IN ('PENDING','PROCESSING','RETRY','PARTIAL','COMPLETE','FAILED','CANCELED')),
 currency text NOT NULL CHECK (length(currency) = 3),
 value_minor bigint NOT NULL CHECK (value_minor >= 0),
 charges_minor bigint NOT NULL CHECK (charges_minor >= 0),
 net_amount_minor bigint NOT NULL CHECK (net_amount_minor >= 0),
 clearing_status text,
 provider text,
 verified_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.intasend_collection_inbox TO service_role;
ALTER TABLE public.intasend_collection_inbox ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.intasend_collection_inbox IS 'Server-only verified IntaSend collection snapshots. No fulfillment or payout is initiated from this inbox until the checkout migration is enabled.';