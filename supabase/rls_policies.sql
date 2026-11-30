GRANT SELECT ON public.events, public.event_members TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.events, public.event_members TO authenticated;

CREATE POLICY "events_select_policy" ON public.events
FOR SELECT USING (
  status = 'published' OR auth.uid() = creator_id
);

CREATE POLICY "events_insert_policy" ON public.events
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = creator_id AND starts_at > now()
);

CREATE POLICY "events_update_policy" ON public.events
FOR UPDATE TO authenticated
USING (auth.uid() = creator_id)
WITH CHECK (auth.uid() = creator_id);

CREATE POLICY "events_delete_policy" ON public.events
FOR DELETE TO authenticated
USING (auth.uid() = creator_id);

CREATE POLICY "members_select_policy" ON public.event_members
FOR SELECT USING (true);

CREATE POLICY "members_insert_policy" ON public.event_members
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "members_delete_policy" ON public.event_members
FOR DELETE TO authenticated
USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.check_event_registration()
RETURNS TRIGGER AS $$
DECLARE
  v_status text;
  v_starts_at timestamptz;
BEGIN
  SELECT status, starts_at INTO v_status, v_starts_at
  FROM public.events
  WHERE id = NEW.event_id;

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Событие не найдено';
  END IF;

  IF v_status <> 'published' THEN
    RAISE EXCEPTION 'Нельзя записаться на неопубликованное или отменённое событие';
  END IF;

  IF v_starts_at <= now() THEN
    RAISE EXCEPTION 'Нельзя записаться на уже прошедшее событие';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_check_event_registration
BEFORE INSERT ON public.event_members
FOR EACH ROW EXECUTE FUNCTION public.check_event_registration();
