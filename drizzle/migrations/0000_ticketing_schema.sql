CREATE TYPE public.app_role AS ENUM ('super_admin', 'usher');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'super_admin'));

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- events
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text,
  event_date date,
  time_label text,
  venue text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_is_active_idx ON public.events (is_active);
GRANT SELECT ON public.events TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads active events" ON public.events FOR SELECT TO anon, authenticated USING (is_active);
CREATE POLICY "Staff read all events" ON public.events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'usher'));
CREATE POLICY "Super admins manage events" ON public.events FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE TRIGGER events_updated_at BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ticket tiers
CREATE TABLE public.ticket_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_kes integer NOT NULL CHECK (price_kes >= 0),
  perks text[] NOT NULL DEFAULT '{}',
  capacity integer CHECK (capacity IS NULL OR capacity >= 0),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ticket_tiers_event_id_idx ON public.ticket_tiers (event_id);
GRANT SELECT ON public.ticket_tiers TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_tiers TO authenticated;
GRANT ALL ON public.ticket_tiers TO service_role;
ALTER TABLE public.ticket_tiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads active tiers of active events" ON public.ticket_tiers FOR SELECT TO anon, authenticated
  USING (is_active AND EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND e.is_active));
CREATE POLICY "Staff read all tiers" ON public.ticket_tiers FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'usher'));
CREATE POLICY "Super admins manage tiers" ON public.ticket_tiers FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE TRIGGER ticket_tiers_updated_at BEFORE UPDATE ON public.ticket_tiers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- orders
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_name text NOT NULL,
  buyer_email text NOT NULL,
  buyer_phone text,
  total_amount_kes integer NOT NULL CHECK (total_amount_kes >= 0),
  paystack_reference text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','cancelled','refunded')),
  channel text NOT NULL DEFAULT 'online' CHECK (channel IN ('online','door','complimentary')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_status_idx ON public.orders (status);
CREATE INDEX orders_buyer_email_idx ON public.orders (buyer_email);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ushers read orders" ON public.orders FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'usher'));
CREATE POLICY "Super admins manage orders" ON public.orders FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- tickets
CREATE TABLE public.tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE RESTRICT,
  tier_id uuid NOT NULL REFERENCES public.ticket_tiers(id) ON DELETE RESTRICT,
  ticket_code text NOT NULL UNIQUE,
  qr_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  checked_in_at timestamptz,
  checked_in_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tickets_order_id_idx ON public.tickets (order_id);
CREATE INDEX tickets_event_id_idx ON public.tickets (event_id);
CREATE INDEX tickets_tier_id_idx ON public.tickets (tier_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tickets TO authenticated;
GRANT ALL ON public.tickets TO service_role;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ushers read tickets" ON public.tickets FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'usher'));
CREATE POLICY "Ushers check in tickets" ON public.tickets FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'usher')) WITH CHECK (public.has_role(auth.uid(), 'usher'));
CREATE POLICY "Super admins manage tickets" ON public.tickets FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ushers may only change check-in fields
CREATE OR REPLACE FUNCTION public.guard_ticket_update() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'super_admin') THEN
    IF NEW.order_id IS DISTINCT FROM OLD.order_id OR NEW.event_id IS DISTINCT FROM OLD.event_id
       OR NEW.tier_id IS DISTINCT FROM OLD.tier_id OR NEW.ticket_code IS DISTINCT FROM OLD.ticket_code
       OR NEW.qr_token IS DISTINCT FROM OLD.qr_token THEN
      RAISE EXCEPTION 'Only check-in fields can be changed';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tickets_guard_update BEFORE UPDATE ON public.tickets FOR EACH ROW EXECUTE FUNCTION public.guard_ticket_update();

-- seed
INSERT INTO public.events (id, title, subtitle, event_date, time_label, venue, is_active) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Christmas Carols', 'A festive evening of carols and seasonal classics', NULL, 'Time to be confirmed', 'Venue to be confirmed, Kiambu', true);
INSERT INTO public.ticket_tiers (event_id, name, price_kes, perks, sort_order) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Student', 800, ARRAY['General seating','Valid student ID required'], 1),
  ('00000000-0000-0000-0000-000000000001', 'Regular', 1500, ARRAY['General seating','Concert programme'], 2),
  ('00000000-0000-0000-0000-000000000001', 'VIP', 3500, ARRAY['Front-section reserved seat','Concert programme','Meet the musicians after the show'], 3);