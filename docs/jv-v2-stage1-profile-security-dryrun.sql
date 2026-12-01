-- JV V2: ETAPA 1 / PROTEÇÃO DE CARGOS.
-- PROPOSTA PARA STAGING, após backup e conferência da única conta professor.
-- Por padrão TERMINA EM ROLLBACK: nenhuma alteração será persistida.
-- Não trocar por COMMIT até validar com contas fictícias e revisar impacto na V1.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- A configuração conhecida possui exatamente um professor.
DO $check$
BEGIN
  IF (SELECT count(*) FROM public.profiles WHERE role = 'professor') <> 1 THEN
    RAISE EXCEPTION 'Quantidade de professores mudou. Revisar administrativamente antes de continuar.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='profiles' AND c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'RLS de profiles não está ativo. Interromper e revisar.';
  END IF;
END;
$check$;

-- Preservar a assinatura e a lógica de nome/email do gatilho real.
-- Novos usuários sempre nascem alunos; o cargo anterior não muda em conflito.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.profiles (id, role, email, full_name)
  VALUES (
    NEW.id,
    'aluno',
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name',
             NEW.raw_user_meta_data->>'name', 'Aluno')
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.is_professor()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'professor'
  );
END;
$function$;

-- A função legada de criação de students usa tabelas qualificadas.
-- Não muda seu comportamento nesta etapa, para evitar quebrar a V1.
ALTER FUNCTION public.auto_create_student_profile() SET search_path = '';

-- Gatilhos não precisam ficar expostos como RPCs para clientes.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.auto_create_student_profile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_professor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_professor() TO authenticated, service_role;

-- Remover permissões de escrita ampla; revogação no nível da tabela
-- também remove os grants correspondentes no nível de coluna.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
-- Mantém o SELECT existente, sujeito a RLS; anon não precisa ler perfis.
REVOKE SELECT ON TABLE public.profiles FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.profiles TO authenticated;
-- Não permitir alteração de id, role ou email de identidade pelo cliente.
GRANT UPDATE (name, full_name, birth_date, gender, height, weight, circumferences, profile_data)
ON TABLE public.profiles TO authenticated;

-- Evita uma subconsulta RLS autorreferente e mantém o escopo atual
-- do professor único sobre perfis de alunos. Vinculação explícita será
-- discutida e aplicada em outra migração após validar os vínculos.
DROP POLICY IF EXISTS "Professors can update any profile" ON public.profiles;
CREATE POLICY "JV coach update student profile"
ON public.profiles FOR UPDATE TO authenticated
USING (public.is_professor() AND role = 'aluno')
WITH CHECK (public.is_professor() AND role = 'aluno');

-- A política antiga ALL ainda permitiria update de qualquer perfil permitido.
-- Substituí-la por SELECT, conservando a leitura necessária à V1.
DROP POLICY IF EXISTS "Professor vê tudo" ON public.profiles;
CREATE POLICY "JV coach read profiles"
ON public.profiles FOR SELECT TO authenticated
USING (public.is_professor());

-- Verificações efetivas, incluindo grants herdados; aborta se não obtiver o isolamento.
DO $verify$
BEGIN
  IF has_column_privilege('authenticated','public.profiles','role','UPDATE')
     OR has_column_privilege('authenticated','public.profiles','id','UPDATE')
     OR has_column_privilege('authenticated','public.profiles','email','UPDATE')
     OR has_any_column_privilege('authenticated','public.profiles','INSERT')
     OR has_table_privilege('authenticated','public.profiles','DELETE')
     OR has_table_privilege('authenticated','public.profiles','TRUNCATE')
     OR has_any_column_privilege('anon','public.profiles','SELECT')
     OR has_any_column_privilege('anon','public.profiles','INSERT')
     OR has_any_column_privilege('anon','public.profiles','UPDATE')
     OR has_table_privilege('anon','public.profiles','DELETE')
     OR has_table_privilege('anon','public.profiles','TRUNCATE')
  THEN
    RAISE EXCEPTION 'Persistem privilégios excessivos. Revisar grants herdados; transação abortada.';
  END IF;
  IF NOT has_column_privilege('authenticated','public.profiles','profile_data','UPDATE')
     OR NOT has_column_privilege('authenticated','public.profiles','name','UPDATE')
     OR NOT has_table_privilege('authenticated','public.profiles','SELECT')
  THEN
    RAISE EXCEPTION 'Permissões necessárias ao aplicativo ausentes.';
  END IF;
END;
$verify$;

SELECT
  count(*) FILTER (WHERE role='professor') AS professores_preservados,
  count(*) FILTER (WHERE role='aluno') AS alunos_preservados,
  has_column_privilege('authenticated','public.profiles','role','UPDATE') AS cliente_altera_cargo,
  has_column_privilege('authenticated','public.profiles','profile_data','UPDATE') AS cliente_edita_dados_permitidos,
  has_any_column_privilege('authenticated','public.profiles','INSERT') AS cliente_cria_perfil_direto,
  has_table_privilege('authenticated','public.profiles','DELETE') AS cliente_exclui_perfil
FROM public.profiles;

-- SIMULAÇÃO TRANSACIONAL: sempre reverte.
ROLLBACK;
