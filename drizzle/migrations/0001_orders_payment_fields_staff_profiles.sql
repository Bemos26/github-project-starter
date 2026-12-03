ALTER TABLE public.orders
  ADD COLUMN event_id uuid REFERENCES public.events(id) ON DELETE RESTRICT,
  ADD COLUMN payment_method text,
  ADD COLUMN email_sent_at timestamptz;
CREATE INDEX orders_event_id_idx ON public.orders (event_id);

UPDATE public.orders o SET event_id = t.event_id
FROM (SELECT DISTINCT ON (order_id) order_id, event_id FROM public.tickets) t
WHERE t.order_id = o.id AND o.event_id IS NULL;

CREATE OR REPLACE FUNCTION public.require_order_event() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.event_id IS NULL THEN RAISE EXCEPTION 'event_id is required on new orders'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER orders_require_event BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.require_order_event();

CREATE TABLE public.staff_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_profiles TO authenticated;
GRANT ALL ON public.staff_profiles TO service_role;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admins manage staff profiles" ON public.staff_profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Staff read own profile" ON public.staff_profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid());