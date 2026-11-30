ALTER TABLE public.events
ADD COLUMN status text NOT NULL DEFAULT 'published'
CHECK (status IN ('draft', 'published', 'cancelled'));
