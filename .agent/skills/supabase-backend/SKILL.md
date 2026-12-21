---
name: supabase-backend
description: >-
  Regras de segurança multi-tenant no Supabase, RLS por organization_id, funções SECURITY DEFINER,
  validação de acesso ativo/master, blindagem de colunas comerciais, política de senhas/storage e trava de git/SQL.
---

# Skill: Supabase Backend e Segurança — FUTCRM (RDA)

## 1. Segurança Multi-Tenant e RLS
- **RLS Obrigatório:** Todas as tabelas devem ter Row Level Security habilitado (`ENABLE ROW LEVEL SECURITY`) com políticas filtrando estritamente por `organization_id` (sem vazamento entre rachas).
- **Funções `SECURITY DEFINER`:**
  - Sempre definir explicitamente `SET search_path = ''` (ou `SET search_path = public, pg_catalog`) para prevenir sequestro de schema.
  - Qualificar objetos com o schema (`public.<tabela_ou_funcao>`).
- **Validação de Acesso e Master:**
  - Validar acesso da organização com `public.racha_tem_acesso_ativo(org_id)`.
  - Proteger ações administrativas globais/Master com `public.is_platform_admin()`.

## 2. Blindagem de Dados e Regras de Segurança
- **Proteção de Colunas Comerciais:** Colunas comerciais na tabela `organizations` (status de assinatura, plano, validade, `is_lifetime`, etc.) devem ser protegidas por **trigger** no banco contra alteração por usuários comuns (somente Super Admin / service role pode modificá-las).
- **Política de Senha:** Exigir senha mínima de **8 caracteres** em cadastros, criações de assistentes/tesoureiros e redefinições.
- **Segurança de Storage:**
  - Permitir apenas imagens: `image/png`, `image/jpeg`, `image/webp`.
  - Tamanho máximo: **2 MB**.
  - **Proibido SVG** (`image/svg+xml`) para evitar vetores de XSS.

## 3. Travas de Execução
- **Nunca** executar `git commit`, `git push` ou deploy sem autorização explícita do usuário.
- **Nunca** rodar SQL destrutivo (`DROP`, `TRUNCATE`, `DELETE` amplo) sem confirmação explícita prévia do usuário.
