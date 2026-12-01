# JV V2 — ativação controlada do perfil fisiológico

**Estado:** preparação; nenhuma migração executada. Nunca use o projeto Supabase da V1 para o primeiro teste. O preview Vercel existente pode usar o mesmo banco da produção. Não insira dados reais enquanto isso não for confirmado.

## 1. Isolar o ambiente
- Criar um projeto Supabase de teste (ou ambiente de staging separado), com esquema revisado e contas fictícias. Não copiar registros pessoais de produção. Não executar scripts destrutivos do repositório, nem desativar RLS.
- Configurar as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY do preview da branch develop/jv-performance-v2 para o projeto isolado. Nunca usar service_role no frontend.
- Manter VITE_ATHLETE_PROFILE_ENABLED=false até os testes de autorização. Verificar separadamente que a V1 mantém seu próprio ambiente.

## 2. Banco
- Revisar e aplicar, somente no staging, docs/jv-v2-athlete-profile-proposed.sql e depois docs/jv-v2-assessments-proposed.sql.
- Criar três contas fictícias: atleta A, atleta B e treinador T, e verificar os papéis reais em profiles. Não confiar em user_metadata.role. Auditar as políticas de profiles e workouts, o trigger de cadastro e as permissões de alteração de role (incluindo tentativas de autocadastro como professor).
- Após autorização explícita do atleta A, um administrador confiável poderá vincular T a A em jv_athlete_access. Não criar vínculo automático só porque o treinador selecionou um aluno. O esquema proposto permite leitura autorizada pelo treinador e escrita pelo próprio atleta. Edição pelo treinador requer desenho e revisão adicional de autorização.
- Testar via contas reais fictícias e chave pública autenticada, não pela service_role que ignora RLS. Registrar evidências sem tokens ou dados sensíveis.

## 3. Matriz de testes obrigatória
| Cenário | Resultado esperado |
|---|---|
| A lê/grava o próprio perfil, check-in e avaliação | Permitido |
| A lê/grava perfil, check-in e avaliação de B | Negado ou nenhum registro retornado |
| T consulta A com vínculo | Permitido |
| T consulta B sem vínculo | Negado ou nenhum registro retornado |
| T tenta escrever dados fisiológicos de A | Negado |
| A ou T tenta criar vínculos pelo cliente | Negado |
| Administrador remove vínculo T/A | Próxima consulta de T negada |
| Usuário anônimo consulta qualquer tabela nova | Negado |
| Atleta troca de sessão/conta durante carregamento | Nenhum dado de outro atleta exibido |
| Falha de rede/permissão | Mensagem de erro, nunca sucesso fictício |
| Tentativa de role professor pelo metadata | Não concede autorização no banco |
| A tenta finalizar sessão pertencente a B | Negado no banco |
| T tenta editar treino concluído pelo calendário | Negado pela condição de atualização |
| Aluno tenta abrir área administrativa | Bloqueado |

## 4. Ativar somente no staging
- Depois de passar a matriz, configurar VITE_ATHLETE_PROFILE_ENABLED=true apenas no ambiente de teste e fazer novo deploy.
- A registra perfil, avaliação e check-in, recarrega página e confirma permanência. T autorizado consulta dados no construtor; verificar as datas e a cobertura de sete dias. T sem vínculo não recebe dados.
- Testar logout, troca de atleta, revisão manual da recuperação, exportação e retomada de rascunhos. Nenhuma sugestão baseada em recuperação é uma liberação médica.
- Validar privacidade, minimização, consentimento/base legal, revogação e exclusão com o responsável pelo tratamento antes do uso real.
- Somente após aprovação do responsável, planejar backup, migração de produção, teste de restauração e publicação. Não executar estas ações automaticamente.

## 5. Reversão
Desabilitar a flag no ambiente afetado e redeploy. Preservar registros; não apagar tabelas para reverter a interface. Corrigir permissões em staging antes de nova ativação.
