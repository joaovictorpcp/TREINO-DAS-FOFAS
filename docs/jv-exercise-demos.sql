-- Additive catalog: exercise guidance only, never stores student data.
CREATE TABLE public.jv_exercise_demos (
 coach_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 exercise_key text NOT NULL CHECK (char_length(exercise_key) BETWEEN 1 AND 180),
 display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 180),
 video_id text NOT NULL CHECK (video_id ~ '^[A-Za-z0-9_-]{11}$'),
 muscles text NOT NULL DEFAULT '' CHECK (char_length(muscles)<=180),
 instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions)<=2000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(coach_id,exercise_key)
);
ALTER TABLE public.jv_exercise_demos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.jv_exercise_demos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.jv_exercise_demos TO authenticated;
CREATE POLICY jv_demo_read ON public.jv_exercise_demos FOR SELECT TO authenticated USING (
 (coach_id=(SELECT auth.uid()) AND (SELECT public.is_professor()))
 OR EXISTS (SELECT 1 FROM public.workouts w WHERE w.user_id=jv_exercise_demos.coach_id AND w.student_id=(SELECT auth.uid()))
);
CREATE POLICY jv_demo_insert ON public.jv_exercise_demos FOR INSERT TO authenticated WITH CHECK (coach_id=(SELECT auth.uid()) AND (SELECT public.is_professor()));
CREATE POLICY jv_demo_update ON public.jv_exercise_demos FOR UPDATE TO authenticated USING (coach_id=(SELECT auth.uid()) AND (SELECT public.is_professor())) WITH CHECK (coach_id=(SELECT auth.uid()) AND (SELECT public.is_professor()));
CREATE POLICY jv_demo_delete ON public.jv_exercise_demos FOR DELETE TO authenticated USING (coach_id=(SELECT auth.uid()) AND (SELECT public.is_professor()));
