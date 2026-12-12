-- Additive catalog extension. Keep all previously saved YouTube IDs.
ALTER TABLE public.jv_exercise_demos ADD COLUMN crossfit_id text CHECK (crossfit_id IS NULL OR crossfit_id ~ '^[a-z0-9][a-z0-9-]{0,119}$');
ALTER TABLE public.jv_exercise_demos ADD COLUMN crossfit_name text CHECK (crossfit_name IS NULL OR char_length(crossfit_name) BETWEEN 1 AND 180);
ALTER TABLE public.jv_exercise_demos ALTER COLUMN video_id DROP NOT NULL;
ALTER TABLE public.jv_exercise_demos ADD CONSTRAINT jv_demo_source_required CHECK ((video_id IS NOT NULL OR crossfit_id IS NOT NULL) AND ((crossfit_id IS NULL AND crossfit_name IS NULL) OR (crossfit_id IS NOT NULL AND crossfit_name IS NOT NULL)));
