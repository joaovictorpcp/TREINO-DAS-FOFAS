-- Complemento de restauração. Somente ambiente isolado após restaurar schema.sql.
-- O dump padrão não trouxe este gatilho em auth.users. Não executar na produção.
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
-- O gatilho on_aluno_profile_created já foi restaurado pelo schema.sql.
