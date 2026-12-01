# JV Performance V2 — liberação controlada
Estado: NÃO AUTORIZADA para produção. Não executar scripts legados supabase_schema.sql, disable_rls.sql ou fix_* sem revisão. O primeiro contém DROP TABLE, o segundo desabilita RLS, e os outros têm hipóteses conflitantes sobre a identidade dos alunos.

## Diagnóstico
Executar docs/jv-v2-database-audit-readonly.sql no SQL Editor administrativo. Copiar apenas resultados de esquema, políticas e permissões; nunca credenciais, dados pessoais ou tokens. Verificar Security Advisor. Confirmar se student_id em workouts referencia profiles/auth.users ou students; não remapear IDs por nome. Confirmar cada conta professor, pois scripts antigos aceitam role vindo do cadastro. Não alterar roles existentes em massa.

## Critérios de segurança para migração (ainda não aplicados)
- RLS habilitada em todas as tabelas expostas, sem políticas permissivas conflitantes. Anônimo sem acesso a registros pessoais.
- Cadastro público cria somente aluno no trigger real de auth.users; role informado no user_metadata é ignorado, promoção via operação administrativa confiável. Revogar capacidade de modificar role/id pela API, inclusive por RPCs existentes. Auditar SECURITY DEFINER, search_path e grants.
- Autor do treino não pode mudar por edição comum; aluno não pode mudar destinatário, autor, prescrição ou estado de treino de terceiro. Preservar atualização dos campos de execução do próprio treino. Treinador vê e edita apenas registros autorizados. Definir explicitamente acesso a atividades avulsas de aluno (a V2 atual consulta treinos do autor na visão do treinador).
- Perfis: atleta vê e atualiza somente campos autorizados de seu perfil; treinador precisa de vínculo explícito para dados de aluno. Revisar permissões de medidas corporais, evitando sobrescrever o JSON concorrente; vínculo não pode ser criado pelo cliente sem autorização.
- Módulos fisiológicos: seguir jv-v2-activation-checklist.md e executar propostas somente em staging. Não compartilhar dados reais para teste.
- VITE_SUPABASE_ANON_KEY deve conter apenas chave pública. Remover VITE_GEMINI_API_KEY dos ambientes de build e, caso utilizada anteriormente, revogar/rotacionar no provedor e revisar uso. Não enviar chaves ao chat. A V2 não usa Gemini no cliente.

## Matriz de validação em staging
Contas fictícias A/B (alunos) e T/U (treinadores); T vinculado a A, U vinculado a B. Testar por API autenticada com chave pública e via interface:
| Caso | Resultado |
|---|---|
| Anônimo tenta ler profiles/workouts/avaliações | Negado |
| A cadastra metadata role professor | Continua aluno |
| A tenta atualizar role/id próprio | Negado |
| A consulta treino próprio atribuído por T | Permitido |
| A finaliza treino próprio | Permitido |
| A tenta alterar autor/destinatário ou prescrição original | Negado |
| A tenta ler/gravar/excluir treino de B | Negado |
| T lê/edita sessão de A autorizada | Permitido |
| T tenta ler/editar sessão de B de U | Negado |
| T tenta consultar perfil sem vínculo | Negado |
| A tenta criar vínculo de treinador sem autorização | Negado |
| T altera recuperação de A sem permissão de escrita | Negado |
| Revogação do vínculo | Consulta subsequente negada |
| Conclusão repetida ou prescrição revisada | Sem duplicar nem sobrescrever |
| Login, redefinição de senha, logout, cadastro | Funcionam com papéis verificados |
| Calculadoras, calendário, relatório PDF e exportação FIT | Testar navegação e dados de teste |
| Rascunho offline e reconexão | Preservado e enviado uma vez |

## Publicação e reversão
1. Identificar projeto Supabase e deployment V1 reais; registrar commit de produção e domínio. Confirmar se preview compartilha banco. Preservar V1.
2. Criar staging isolado com esquema revisado e dados fictícios. Executar matriz e npm test/npm run build. Corrigir qualquer falha; validar autorização no banco, não só no React.
3. Preparar backup verificável do banco (incluindo Auth conforme método suportado), esquema, storage se usado, configurações e variáveis sem exportar segredos ao Git. Testar restauração isolada. Comparar contagens agregadas e chaves estrangeiras. Não substituir usuários, senhas ou IDs.
4. Revisar SQL de migração específico com base no diagnóstico. Preferir mudanças aditivas compatíveis com V1; não migrar para outro projeto por padrão. Se necessário alterar políticas compartilhadas, validar V1 também. Programar janela e aprovação explícita.
5. Publicar commit aprovado, manter flag fisiológica desativada até permissão validada. Ativar módulos por etapas. Verificar login, treino, histórico, relatório e dados existentes com conta autorizada. Configurar nova URL e redirects de Auth.
6. Reversão do frontend: promover o deployment V1 registrado. Reversão de banco exige plano separado; não restaurar snapshot automaticamente, pois perderia alterações posteriores. Se houver problema de autorização, interromper acesso afetado e corrigir política; não desabilitar RLS. Preservar registros novos.

Bloqueios: acesso administrativo ao Supabase/Vercel e teste autenticado não disponíveis neste trabalho; nenhuma migração executada, nenhum backup confirmado, nenhuma política real validada.
