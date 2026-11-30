CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 5 AND 80),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 15 AND 600),
  category text NOT NULL CHECK (category IN ('Лекция', 'Хакатон', 'Спорт', 'Культура', 'Встреча', 'Мастер-класс')),
  starts_at timestamptz NOT NULL,
  location text NOT NULL CHECK (char_length(trim(location)) > 0),
  cover_style text DEFAULT 'default',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.event_members (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id)
);

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_members ENABLE ROW LEVEL SECURITY;
