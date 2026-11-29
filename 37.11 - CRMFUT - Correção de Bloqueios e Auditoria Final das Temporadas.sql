-- ==============================================================================
-- 37.11 - CRMFUT - Correção de Bloqueios e Auditoria Final das Temporadas.sql
-- ==============================================================================
-- Projeto: RDA — Racha dos Amigos
-- Banco Oficial: Supabase — projeto bdpocxppyoavqbpcmfdb
-- Versão: 37.11 (Correção Definitiva de Bloqueios Críticos e Auditoria Final —
--                Ordem Canônica Estrita de Criação, Validação e Sincronização da Sequência
--                season_audit_event_seq com Suporte a Instalação Nova e Bancos Legados,
--                Garantia de Não-Regressão e Não-Colisão com OWNED BY e Permissões ACL,
--                Proteção de Auditoria com IS DISTINCT FROM contra Valores Nulos,
--                Roteamento Preciso de Auditoria em Transferências entre Temporadas,
--                Validação Estrita de Sessão Aberta em rpc_save_season_edition,
--                Governança RLS Justificada para Consulta Pública de Temporadas,
--                Permissão view_seasons em Auditoria e Procedimento de Backup Completo)
--
-- ATENÇÃO: NÃO EXECUTAR DIRETAMENTE EM PRODUÇÃO SEM AUTORIZAÇÃO EXPRESSA DO USUÁRIO.
-- ==============================================================================
-- CORREÇÕES CONSOLIDADAS NESTE SCRIPT (AÇÃO 37.7):
-- 1. Redefinição integral de public.assistant_can e public.treasurer_can:
--    - Reconhecimento completo das 20 permissões do sistema (16 legadas + 4 de temporadas):
--      view_seasons, finalize_season, edit_season, reopen_season
--    - Suporte pleno e funcional à delegação de permissões a assistentes e tesoureiros
--    - Preservação estrita das permissões de admin e isolamento de papéis
-- 2. Correção de volatilidade na verificação de restauração:
--    - public.is_authorized_restore_active() reclassificada como VOLATILE
--    - Conformidade absoluta com o padrão do PostgreSQL para leitura de clock_timestamp()
-- 3. Seed inicial da temporada 2026 100% defensivo e idempotente:
--    - Substituição de ON CONFLICT (id) por INSERT ... SELECT ... WHERE NOT EXISTS
--    - Blindagem contra conflitos tanto na PRIMARY KEY (id) quanto no índice UNIQUE (year)
--    - Preservação absoluta do status real de qualquer registro de 2026 já existente
-- 4. Tratamento defensivo de arrays na restauração:
--    - Coalesce explícito COALESCE(v_affected_match_ids, ARRAY[]::uuid[]) em rpc_cancel_season_edition
-- 5. Preservação integral da arquitetura aprovada da Ação 37.5:
--    - Restauração abrangente contra transferências entre anos e partidas
--    - Token UUID criptográfico infalsificável em public.season_restore_authorizations
--    - Bloqueio físico de múltiplas sessões abertas via idx_uq_one_open_session_per_season
--    - Sequenciamento estrito com idx_uq_season_audit_event_seq
--    - Auditoria blindada contra inserções externas diretas
--    - Paridade matemática de 100% com o Ranking Geral (Ranking.tsx)
--    - Isolamento financeiro total (expenses, monthly_payments e saldo desde 01/09/2026)
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 0. VALIDAÇÃO ATÔMICA DE PRÉ-CONDIÇÕES E COLUNAS REAIS DO BANCO
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_missing text[] := ARRAY[]::text[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    v_missing := array_append(v_missing, 'tabela public.profiles');
  ELSE
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'id') THEN
      v_missing := array_append(v_missing, 'coluna public.profiles.id');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'role') THEN
      v_missing := array_append(v_missing, 'coluna public.profiles.role');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'name') THEN
      v_missing := array_append(v_missing, 'coluna public.profiles.name');
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'assistant_permissions') THEN
    v_missing := array_append(v_missing, 'tabela public.assistant_permissions');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'treasurer_permissions') THEN
    v_missing := array_append(v_missing, 'tabela public.treasurer_permissions');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'matches') THEN
    v_missing := array_append(v_missing, 'tabela public.matches');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'match_players') THEN
    v_missing := array_append(v_missing, 'tabela public.match_players');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'match_player_stats') THEN
    v_missing := array_append(v_missing, 'tabela public.match_player_stats');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'players') THEN
    v_missing := array_append(v_missing, 'tabela public.players');
  END IF;

  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.7 ABORTADA: Elementos essenciais ausentes: %', array_to_string(v_missing, '; ');
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. EXTENSÃO DA MATRIZ DE AUTORIZAÇÃO: 4 NOVAS PERMISSÕES DE TEMPORADAS
-- ------------------------------------------------------------------------------

ALTER TABLE public.assistant_permissions
  ADD COLUMN IF NOT EXISTS view_seasons boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS finalize_season boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS edit_season boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reopen_season boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.assistant_permissions.view_seasons IS 'Permite consultar temporadas e relatórios oficiais';
COMMENT ON COLUMN public.assistant_permissions.finalize_season IS 'Permite finalizar temporadas e emitir relatório oficial';
COMMENT ON COLUMN public.assistant_permissions.edit_season IS 'Permite abrir temporadas finalizadas para edição controlada';
COMMENT ON COLUMN public.assistant_permissions.reopen_season IS 'Permite reabrir formalmente uma temporada finalizada';

ALTER TABLE public.treasurer_permissions
  ADD COLUMN IF NOT EXISTS view_seasons boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS finalize_season boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS edit_season boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reopen_season boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.treasurer_permissions.view_seasons IS 'Permite consultar temporadas e relatórios oficiais';
COMMENT ON COLUMN public.treasurer_permissions.finalize_season IS 'Permite finalizar temporadas e emitir relatório oficial';
COMMENT ON COLUMN public.treasurer_permissions.edit_season IS 'Permite abrir temporadas finalizadas para edição controlada';
COMMENT ON COLUMN public.treasurer_permissions.reopen_season IS 'Permite reabrir formalmente uma temporada finalizada';

UPDATE public.assistant_permissions SET
  view_seasons    = COALESCE(view_seasons, true),
  finalize_season = COALESCE(finalize_season, false),
  edit_season     = COALESCE(edit_season, false),
  reopen_season   = COALESCE(reopen_season, false);

UPDATE public.treasurer_permissions SET
  view_seasons    = COALESCE(view_seasons, true),
  finalize_season = COALESCE(finalize_season, false),
  edit_season     = COALESCE(edit_season, false),
  reopen_season   = COALESCE(reopen_season, false);

-- ------------------------------------------------------------------------------
-- 2. REDEFINIÇÃO INTEGRAL DAS FUNÇÕES DE AUTORIZAÇÃO: ASSISTANT_CAN E TREASURER_CAN
--    (CORREÇÃO 1 — RECONHECIMENTO TOTAL DAS 20 PERMISSÕES DE SISTEMA)
-- ------------------------------------------------------------------------------

-- 2.1 public.assistant_can(_perm text)
CREATE OR REPLACE FUNCTION public.assistant_can(_perm text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_has_permission boolean := false;
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  -- Administrador possui acesso irrestrito
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND role = 'admin'
  ) THEN
    RETURN true;
  END IF;

  -- Requer que o usuário ativo tenha papel de assistente
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND role = 'assistant'
  ) THEN
    RETURN false;
  END IF;

  SELECT COALESCE(
    CASE _perm
      -- Permissões financeiras e de despesas
      WHEN 'view_finance'            THEN ap.view_finance
      WHEN 'manage_finance'          THEN ap.manage_finance
      WHEN 'manage_expenses'         THEN ap.manage_expenses
      WHEN 'edit_expenses'           THEN ap.edit_expenses
      WHEN 'delete_expenses'         THEN ap.delete_expenses
      WHEN 'manage_monthly_payments' THEN ap.manage_monthly_payments
      WHEN 'adjust_balance'          THEN ap.adjust_balance
      -- Permissões esportivas e operacionais
      WHEN 'create_match'            THEN ap.create_match
      WHEN 'edit_match'              THEN ap.edit_match
      WHEN 'insert_stats'            THEN ap.insert_stats
      WHEN 'edit_players'            THEN ap.edit_players
      WHEN 'delete_players'          THEN ap.delete_players
      -- Permissões de comunicação e histórico
      WHEN 'create_notices'          THEN ap.create_notices
      WHEN 'edit_notices'            THEN ap.edit_notices
      WHEN 'delete_notices'          THEN ap.delete_notices
      WHEN 'import_history'          THEN ap.import_history
      -- Permissões independentes de Temporadas (Ação 37.7)
      WHEN 'view_seasons'            THEN ap.view_seasons
      WHEN 'finalize_season'         THEN ap.finalize_season
      WHEN 'edit_season'             THEN ap.edit_season
      WHEN 'reopen_season'           THEN ap.reopen_season
      ELSE false
    END, false
  )
  INTO v_has_permission
  FROM public.assistant_permissions ap
  WHERE ap.profile_id = v_uid;

  RETURN COALESCE(v_has_permission, false);
END;
$$;

REVOKE ALL ON FUNCTION public.assistant_can(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assistant_can(text) TO authenticated, service_role;

-- 2.2 public.treasurer_can(_perm text)
CREATE OR REPLACE FUNCTION public.treasurer_can(_perm text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_has_permission boolean := false;
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  -- Administrador possui acesso irrestrito
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND role = 'admin'
  ) THEN
    RETURN true;
  END IF;

  -- Requer que o usuário ativo tenha papel de tesoureiro
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND role = 'treasurer'
  ) THEN
    RETURN false;
  END IF;

  SELECT COALESCE(
    CASE _perm
      -- Permissões financeiras e de despesas
      WHEN 'view_finance'            THEN tp.view_finance
      WHEN 'manage_finance'          THEN tp.manage_finance
      WHEN 'manage_expenses'         THEN tp.manage_expenses
      WHEN 'edit_expenses'           THEN tp.edit_expenses
      WHEN 'delete_expenses'         THEN tp.delete_expenses
      WHEN 'manage_monthly_payments' THEN tp.manage_monthly_payments
      WHEN 'adjust_balance'          THEN tp.adjust_balance
      -- Permissões esportivas e operacionais
      WHEN 'create_match'            THEN tp.create_match
      WHEN 'edit_match'              THEN tp.edit_match
      WHEN 'insert_stats'            THEN tp.insert_stats
      WHEN 'edit_players'            THEN tp.edit_players
      WHEN 'delete_players'          THEN tp.delete_players
      -- Permissões de comunicação e histórico
      WHEN 'create_notices'          THEN tp.create_notices
      WHEN 'edit_notices'            THEN tp.edit_notices
      WHEN 'delete_notices'          THEN tp.delete_notices
      WHEN 'import_history'          THEN tp.import_history
      -- Permissões independentes de Temporadas (Ação 37.7)
      WHEN 'view_seasons'            THEN tp.view_seasons
      WHEN 'finalize_season'         THEN tp.finalize_season
      WHEN 'edit_season'             THEN tp.edit_season
      WHEN 'reopen_season'           THEN tp.reopen_season
      ELSE false
    END, false
  )
  INTO v_has_permission
  FROM public.treasurer_permissions tp
  WHERE tp.profile_id = v_uid;

  RETURN COALESCE(v_has_permission, false);
END;
$$;

REVOKE ALL ON FUNCTION public.treasurer_can(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.treasurer_can(text) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 3. FUNÇÃO CENTRALIZADA DE AUTORIZAÇÃO PARA TEMPORADAS
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_manage_seasons(_action text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_role text;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN (_action = 'view_seasons');
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_uid;

  IF v_role = 'admin' THEN
    RETURN true;
  END IF;

  IF v_role = 'assistant' THEN
    RETURN public.assistant_can(_action);
  END IF;

  IF v_role = 'treasurer' THEN
    RETURN public.treasurer_can(_action);
  END IF;

  IF _action = 'view_seasons' THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_manage_seasons(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_seasons(text) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. TABELA DE TEMPORADAS (public.seasons) COM IDEMPOTÊNCIA PROFUNDA
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.seasons (
  id TEXT PRIMARY KEY,
  year TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'in_progress' 
    CHECK (status IN ('in_progress', 'awaiting_closure', 'finalized', 'in_edition')),
  start_date DATE,
  end_date DATE,
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  closed_by_name TEXT,
  summary_report JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'in_progress';
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS start_date DATE;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS end_date DATE;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS closed_by UUID;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS closed_by_name TEXT;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS summary_report JSONB;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints tc
    WHERE tc.table_schema = 'public' AND tc.table_name = 'seasons' 
      AND tc.constraint_name = 'seasons_closed_by_fkey'
  ) THEN
    ALTER TABLE public.seasons DROP CONSTRAINT seasons_closed_by_fkey;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints tc
    WHERE tc.table_schema = 'public' AND tc.table_name = 'seasons' 
      AND tc.constraint_name = 'fk_seasons_closed_by_profiles'
  ) THEN
    ALTER TABLE public.seasons 
      ADD CONSTRAINT fk_seasons_closed_by_profiles 
      FOREIGN KEY (closed_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_seasons_year ON public.seasons(year);
CREATE INDEX IF NOT EXISTS idx_seasons_status ON public.seasons(status);

-- ------------------------------------------------------------------------------
-- 5. TABELA DE AUDITORIA DE TEMPORADAS (public.season_audit_logs) E SEQUÊNCIA
-- ------------------------------------------------------------------------------

-- 5.1 Criar a sequência caso não exista
CREATE SEQUENCE IF NOT EXISTS public.season_audit_event_seq;

-- 5.2 Garantir a criação da tabela ANTES de qualquer consulta ou sincronização
CREATE TABLE IF NOT EXISTS public.season_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_year TEXT NOT NULL,
  event_seq BIGINT NOT NULL DEFAULT nextval('public.season_audit_event_seq'),
  report_version INT,
  action TEXT NOT NULL 
    CHECK (action IN ('finalized', 'opened_edition', 'saved_edition', 'reopened', 'canceled_edition')),
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  performed_by_name TEXT,
  previous_values JSONB,
  new_values JSONB,
  report_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5.3 Normalização estrutural e garantia de coluna event_seq para tabelas legadas preexistentes
DO $
BEGIN
  -- Renomear coluna legada 'version' para 'report_version' se aplicável
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'season_audit_logs' AND column_name = 'version'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'season_audit_logs' AND column_name = 'report_version'
  ) THEN
    ALTER TABLE public.season_audit_logs RENAME COLUMN version TO report_version;
  END IF;

  -- Adicionar coluna event_seq caso a tabela preexistente não a possua
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'season_audit_logs' AND column_name = 'event_seq'
  ) THEN
    ALTER TABLE public.season_audit_logs ADD COLUMN event_seq BIGINT;
  END IF;

  -- Preencher registros preexistentes que porventura possuam event_seq NULL
  UPDATE public.season_audit_logs
     SET event_seq = nextval('public.season_audit_event_seq')
   WHERE event_seq IS NULL;

  -- Garantir DEFAULT e NOT NULL na coluna event_seq
  ALTER TABLE public.season_audit_logs ALTER COLUMN event_seq SET DEFAULT nextval('public.season_audit_event_seq');
  ALTER TABLE public.season_audit_logs ALTER COLUMN event_seq SET NOT NULL;

  -- Remoção de constraints legadas que colidiam com múltiplos eventos por versão
  ALTER TABLE public.season_audit_logs DROP CONSTRAINT IF EXISTS uq_season_audit_year_version;
  ALTER TABLE public.season_audit_logs DROP CONSTRAINT IF EXISTS season_audit_logs_season_year_fkey;

  -- Garantir integridade referencial com public.seasons(year)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE table_schema = 'public' AND table_name = 'season_audit_logs' 
      AND constraint_name = 'fk_season_audit_seasons_year'
  ) THEN
    ALTER TABLE public.season_audit_logs
      ADD CONSTRAINT fk_season_audit_seasons_year
      FOREIGN KEY (season_year) REFERENCES public.seasons(year) ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END;
$;

-- 5.4 Associar a posse da sequência à coluna (OWNED BY) de forma segura
DO $
BEGIN
  ALTER SEQUENCE public.season_audit_event_seq OWNED BY public.season_audit_logs.event_seq;
EXCEPTION WHEN OTHERS THEN
  NULL;
END;
$;

-- 5.5 Sincronizar a sequência com o valor máximo existente de forma estritamente segura e idempotente
DO $
DECLARE
  v_max_seq bigint;
BEGIN
  SELECT COALESCE(MAX(event_seq), 0) INTO v_max_seq FROM public.season_audit_logs;
  PERFORM pg_catalog.setval('public.season_audit_event_seq', v_max_seq + 1, false);
END;
$;

-- 5.6 Concessão de permissões de uso da sequência
REVOKE ALL ON SEQUENCE public.season_audit_event_seq FROM PUBLIC, anon;
GRANT USAGE, SELECT ON SEQUENCE public.season_audit_event_seq TO authenticated, service_role;

-- 5.7 Unicidade estrita de event_seq
DROP INDEX IF EXISTS idx_uq_season_audit_event_seq;
CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_season_audit_event_seq ON public.season_audit_logs(event_seq);

-- Unicidade de publicação de relatórios oficiais por temporada
DROP INDEX IF EXISTS idx_uq_season_effective_report_version;
CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_season_effective_report_version
  ON public.season_audit_logs(season_year, report_version)
  WHERE action IN ('finalized', 'saved_edition');

CREATE INDEX IF NOT EXISTS idx_season_audit_year ON public.season_audit_logs(season_year);
CREATE INDEX IF NOT EXISTS idx_season_audit_created_at ON public.season_audit_logs(created_at DESC);

-- Trigger de imutabilidade estrita dos registros de auditoria geral
CREATE OR REPLACE FUNCTION public.prevent_season_audit_logs_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF pg_catalog.current_setting('rda.internal_rpc_call', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Operação negada: inserções diretas em season_audit_logs são estritamente proibidas.';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Permite apenas a ação de ON DELETE SET NULL na chave estrangeira de profiles
    IF OLD.id = NEW.id AND OLD.season_year = NEW.season_year
       AND OLD.event_seq = NEW.event_seq
       AND OLD.report_version IS NOT DISTINCT FROM NEW.report_version
       AND OLD.action = NEW.action
       AND OLD.previous_values IS NOT DISTINCT FROM NEW.previous_values
       AND OLD.new_values IS NOT DISTINCT FROM NEW.new_values
       AND OLD.report_snapshot IS NOT DISTINCT FROM NEW.report_snapshot
       AND OLD.created_at = NEW.created_at
       AND NEW.performed_by IS NULL AND OLD.performed_by IS NOT NULL THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Operação negada: registros de auditoria de temporadas são estritamente imutáveis.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Operação negada: exclusão de registros de auditoria de temporadas não é permitida.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_season_audit_mutation ON public.season_audit_logs;
CREATE TRIGGER trg_prevent_season_audit_mutation
  BEFORE INSERT OR UPDATE OR DELETE ON public.season_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_season_audit_logs_mutation();

-- ------------------------------------------------------------------------------
-- 6. TABELAS DE SESSÃO, SNAPSHOTS, TOKEN INFALSIFICÁVEL E AUDITORIA DE EDIÇÃO
-- ------------------------------------------------------------------------------

-- 6.1 Sessões de edição administrativa
CREATE TABLE IF NOT EXISTS public.season_edition_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_year TEXT NOT NULL REFERENCES public.seasons(year) ON UPDATE CASCADE ON DELETE RESTRICT,
  opened_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  opened_by_name TEXT,
  open_reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'saved', 'canceled')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_season_edition_sessions_year ON public.season_edition_sessions(season_year);

-- Restrição estrita: NO MÁXIMO UMA SESSÃO ABERTA POR TEMPORADA
DROP INDEX IF EXISTS idx_uq_one_open_session_per_season;
CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_one_open_session_per_season
  ON public.season_edition_sessions(season_year)
  WHERE status = 'open';

-- 6.2 Snapshots físicos para restauração integral fiel
CREATE TABLE IF NOT EXISTS public.season_edition_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.season_edition_sessions(id) ON DELETE CASCADE,
  season_year TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('match', 'match_player', 'match_player_stat')),
  record_id UUID NOT NULL,
  record_data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_season_snapshots_session ON public.season_edition_snapshots(session_id);
CREATE INDEX IF NOT EXISTS idx_season_snapshots_record ON public.season_edition_snapshots(entity_type, record_id);

-- 6.3 Tabela de Autorização de Restauração (Token infalsificável)
CREATE TABLE IF NOT EXISTS public.season_restore_authorizations (
  session_id UUID PRIMARY KEY REFERENCES public.season_edition_sessions(id) ON DELETE CASCADE,
  season_year TEXT NOT NULL,
  restore_token UUID NOT NULL DEFAULT gen_random_uuid(),
  authorized_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

-- 6.4 Auditoria detalhada de cada alteração esportiva realizada em in_edition
CREATE TABLE IF NOT EXISTS public.season_edition_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES public.season_edition_sessions(id) ON DELETE SET NULL,
  season_year TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id UUID NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
  previous_values JSONB,
  new_values JSONB,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  performed_by_name TEXT,
  edit_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_edition_audit_season ON public.season_edition_audit_logs(season_year);
CREATE INDEX IF NOT EXISTS idx_edition_audit_session ON public.season_edition_audit_logs(session_id);
CREATE INDEX IF NOT EXISTS idx_edition_audit_created ON public.season_edition_audit_logs(created_at DESC);

-- Imutabilidade e fechamento contra inserção direta forjada
CREATE OR REPLACE FUNCTION public.prevent_edition_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF pg_catalog.current_setting('rda.internal_audit_call', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Operação negada: inserções diretas em season_edition_audit_logs são estritamente proibidas.';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.id = NEW.id AND OLD.season_year = NEW.season_year
       AND OLD.table_name = NEW.table_name
       AND OLD.record_id = NEW.record_id
       AND OLD.operation = NEW.operation
       AND OLD.previous_values IS NOT DISTINCT FROM NEW.previous_values
       AND OLD.new_values IS NOT DISTINCT FROM NEW.new_values
       AND OLD.created_at = NEW.created_at
       AND NEW.performed_by IS NULL AND OLD.performed_by IS NOT NULL THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Operação negada: registros de auditoria de edições são estritamente imutáveis.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Operação negada: exclusão de registros de auditoria de edições não é permitida.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_edition_audit_mutation ON public.season_edition_audit_logs;
CREATE TRIGGER trg_prevent_edition_audit_mutation
  BEFORE INSERT OR UPDATE OR DELETE ON public.season_edition_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_edition_audit_mutation();

-- ------------------------------------------------------------------------------
-- 7. PROTEÇÃO CONTRA EXCLUSÃO DE TEMPORADAS (HISTÓRICO PERMANENTE)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_season_deletion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Operação negada: exclusão de temporadas não é permitida. O histórico esportivo do RDA é permanente.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_season_deletion ON public.seasons;
CREATE TRIGGER trg_prevent_season_deletion
  BEFORE DELETE ON public.seasons
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_season_deletion();

-- ------------------------------------------------------------------------------
-- 8. HELPER INFALSIFICÁVEL DE VERIFICAÇÃO DE RESTAURAÇÃO
--    (CORREÇÃO 2 — RECLASSIFICAÇÃO ESTREITA PARA VOLATILE)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_authorized_restore_active()
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_token_str text;
  v_token_uuid uuid;
BEGIN
  v_token_str := pg_catalog.current_setting('rda.active_restore_token', true);
  IF v_token_str IS NULL OR v_token_str = '' THEN
    RETURN false;
  END IF;

  BEGIN
    v_token_uuid := v_token_str::uuid;
    RETURN EXISTS (
      SELECT 1 FROM public.season_restore_authorizations
      WHERE restore_token = v_token_uuid AND expires_at > pg_catalog.clock_timestamp()
    );
  EXCEPTION WHEN OTHERS THEN
    RETURN false;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.is_authorized_restore_active() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_authorized_restore_active() TO service_role;

-- ------------------------------------------------------------------------------
-- 9. TRIGGERS DE PROTEÇÃO ESPORTIVA BIDIRECIONAL E AUDITORIA GRANULAR
-- ------------------------------------------------------------------------------

-- 9.1 Helper seguro para gravação de auditoria interna
CREATE OR REPLACE FUNCTION public.log_edition_mutation(
  p_season_year text,
  p_table_name text,
  p_record_id uuid,
  p_operation text,
  p_old_data jsonb,
  p_new_data jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_name text;
  v_session_id uuid;
  v_reason text;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NOT NULL THEN
    SELECT name INTO v_name FROM public.profiles WHERE id = v_uid;
  END IF;
  v_name := COALESCE(v_name, 'Sistema / Edição');

  SELECT id, open_reason INTO v_session_id, v_reason
  FROM public.season_edition_sessions
  WHERE season_year = p_season_year AND status = 'open'
  ORDER BY opened_at DESC
  LIMIT 1;

  IF v_session_id IS NULL THEN
    RAISE EXCEPTION 'Operação negada: não existe sessão de edição ativa aberta para registrar mutação na temporada %.', p_season_year;
  END IF;

  PERFORM pg_catalog.set_config('rda.internal_audit_call', 'true', true);

  INSERT INTO public.season_edition_audit_logs (
    session_id, season_year, table_name, record_id, operation,
    previous_values, new_values, performed_by, performed_by_name, edit_reason
  ) VALUES (
    v_session_id, p_season_year, p_table_name, p_record_id, p_operation,
    p_old_data, p_new_data, v_uid, v_name, v_reason
  );

  PERFORM pg_catalog.set_config('rda.internal_audit_call', 'false', true);
END;
$$;

REVOKE ALL ON FUNCTION public.log_edition_mutation(text, text, uuid, text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_edition_mutation(text, text, uuid, text, jsonb, jsonb) TO service_role;

-- 9.2 Trigger em public.matches
CREATE OR REPLACE FUNCTION public.check_match_season_modifiable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_match_year text;
  v_new_year text;
  v_season_status text;
  v_new_season_status text;
BEGIN
  IF public.is_authorized_restore_active() THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  -- 1. DELETE
  IF TG_OP = 'DELETE' THEN
    v_match_year := pg_catalog.extract(year FROM OLD.match_date)::text;
    SELECT status INTO v_season_status FROM public.seasons WHERE year = v_match_year;
    
    IF v_season_status = 'finalized' THEN
      RAISE EXCEPTION 'Operação negada: partidas da temporada % não podem ser excluídas pois a temporada já está finalizada. Abra a temporada para edição administrativa para realizar ajustes.', v_match_year;
    END IF;
    
    IF v_season_status = 'in_edition' THEN
      IF NOT public.can_manage_seasons('edit_season') THEN
        RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para excluir partidas de uma temporada em modo de edição.';
      END IF;
      PERFORM public.log_edition_mutation(v_match_year, 'matches', OLD.id, 'DELETE', to_jsonb(OLD), null);
    END IF;
    
    RETURN OLD;
  END IF;

  -- 2. INSERT
  IF TG_OP = 'INSERT' THEN
    v_match_year := pg_catalog.extract(year FROM NEW.match_date)::text;
    SELECT status INTO v_season_status FROM public.seasons WHERE year = v_match_year;
    
    IF v_season_status = 'finalized' THEN
      RAISE EXCEPTION 'Operação negada: não é permitido cadastrar partidas na temporada % pois a mesma já se encontra finalizada. Abra a temporada para edição administrativa para realizar ajustes.', v_match_year;
    END IF;
    
    IF v_season_status = 'in_edition' THEN
      IF NOT public.can_manage_seasons('edit_season') THEN
        RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para cadastrar partidas em uma temporada em modo de edição.';
      END IF;
      PERFORM public.log_edition_mutation(v_match_year, 'matches', NEW.id, 'INSERT', null, to_jsonb(NEW));
    END IF;
    
    RETURN NEW;
  END IF;

  -- 3. UPDATE
  IF TG_OP = 'UPDATE' THEN
    v_match_year := pg_catalog.extract(year FROM OLD.match_date)::text;
    v_new_year := pg_catalog.extract(year FROM NEW.match_date)::text;
    
    SELECT status INTO v_season_status FROM public.seasons WHERE year = v_match_year;
    
    IF v_season_status = 'finalized' THEN
      RAISE EXCEPTION 'Operação negada: partidas da temporada % não podem ser modificadas pois a temporada já está finalizada. Abra a temporada para edição administrativa para realizar ajustes.', v_match_year;
    END IF;
    
    IF v_season_status = 'in_edition' AND NOT public.can_manage_seasons('edit_season') THEN
      RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para modificar partidas de uma temporada em modo de edição.';
    END IF;

    -- Bloqueio estrito de transferência entre temporadas para contornar a proteção
    IF v_new_year <> v_match_year THEN
      SELECT status INTO v_new_season_status FROM public.seasons WHERE year = v_new_year;
      IF v_new_season_status = 'finalized' THEN
        RAISE EXCEPTION 'Operação negada: não é permitido transferir partidas para a temporada % pois a mesma já se encontra finalizada.', v_new_year;
      END IF;
      IF v_new_season_status = 'in_edition' AND NOT public.can_manage_seasons('edit_season') THEN
        RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para transferir partidas para temporada em modo de edição.';
      END IF;
    END IF;

    -- Identificação explícita da temporada em edição para vincular à sessão correta
    IF v_season_status = 'in_edition' THEN
      PERFORM public.log_edition_mutation(v_match_year, 'matches', NEW.id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW));
    END IF;
    IF v_new_season_status = 'in_edition' AND v_new_year IS DISTINCT FROM v_match_year THEN
      PERFORM public.log_edition_mutation(v_new_year, 'matches', NEW.id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW));
    END IF;
    
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_finalized_matches ON public.matches;
CREATE TRIGGER trg_protect_finalized_matches
  BEFORE INSERT OR UPDATE OR DELETE ON public.matches
  FOR EACH ROW
  EXECUTE FUNCTION public.check_match_season_modifiable();

-- 9.3 Trigger em public.match_players (Verificação bidirecional de relacionamentos)
CREATE OR REPLACE FUNCTION public.check_match_players_season_modifiable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old_match_id uuid;
  v_new_match_id uuid;
  v_old_year text;
  v_new_year text;
  v_old_status text;
  v_new_status text;
BEGIN
  IF public.is_authorized_restore_active() THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  -- 1. DELETE
  IF TG_OP = 'DELETE' THEN
    v_old_match_id := OLD.match_id;
    SELECT pg_catalog.extract(year FROM match_date)::text INTO v_old_year FROM public.matches WHERE id = v_old_match_id;
    
    IF v_old_year IS NOT NULL THEN
      SELECT status INTO v_old_status FROM public.seasons WHERE year = v_old_year;
      IF v_old_status = 'finalized' THEN
        RAISE EXCEPTION 'Operação negada: participantes de partida vinculada à temporada % não podem ser excluídos pois a temporada está finalizada.', v_old_year;
      END IF;
      IF v_old_status = 'in_edition' THEN
        IF NOT public.can_manage_seasons('edit_season') THEN
          RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para excluir participantes de temporada em modo de edição.';
        END IF;
        PERFORM public.log_edition_mutation(v_old_year, 'match_players', OLD.id, 'DELETE', to_jsonb(OLD), null);
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  -- 2. INSERT
  IF TG_OP = 'INSERT' THEN
    v_new_match_id := NEW.match_id;
    SELECT pg_catalog.extract(year FROM match_date)::text INTO v_new_year FROM public.matches WHERE id = v_new_match_id;
    
    IF v_new_year IS NOT NULL THEN
      SELECT status INTO v_new_status FROM public.seasons WHERE year = v_new_year;
      IF v_new_status = 'finalized' THEN
        RAISE EXCEPTION 'Operação negada: participantes não podem ser inseridos em partida da temporada % pois a mesma está finalizada.', v_new_year;
      END IF;
      IF v_new_status = 'in_edition' THEN
        IF NOT public.can_manage_seasons('edit_season') THEN
          RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para inserir participantes em temporada em modo de edição.';
        END IF;
        PERFORM public.log_edition_mutation(v_new_year, 'match_players', NEW.id, 'INSERT', null, to_jsonb(NEW));
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- 3. UPDATE (Validação bidirecional OLD e NEW)
  IF TG_OP = 'UPDATE' THEN
    v_old_match_id := OLD.match_id;
    v_new_match_id := NEW.match_id;

    SELECT pg_catalog.extract(year FROM match_date)::text INTO v_old_year FROM public.matches WHERE id = v_old_match_id;
    IF v_old_year IS NOT NULL THEN
      SELECT status INTO v_old_status FROM public.seasons WHERE year = v_old_year;
      IF v_old_status = 'finalized' THEN
        RAISE EXCEPTION 'Operação negada: participantes de partida da temporada % não podem ser modificados pois a temporada está finalizada.', v_old_year;
      END IF;
      IF v_old_status = 'in_edition' AND NOT public.can_manage_seasons('edit_season') THEN
        RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para modificar participantes de temporada em modo de edição.';
      END IF;
    END IF;

    -- Bloqueio de transferência entre partidas de temporadas finalizadas
    IF v_new_match_id <> v_old_match_id THEN
      SELECT pg_catalog.extract(year FROM match_date)::text INTO v_new_year FROM public.matches WHERE id = v_new_match_id;
      IF v_new_year IS NOT NULL THEN
        SELECT status INTO v_new_status FROM public.seasons WHERE year = v_new_year;
        IF v_new_status = 'finalized' THEN
          RAISE EXCEPTION 'Operação negada: não é permitido transferir participante para partida da temporada % pois a mesma está finalizada.', v_new_year;
        END IF;
        IF v_new_status = 'in_edition' AND NOT public.can_manage_seasons('edit_season') THEN
          RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para transferir participante para partida em temporada em modo de edição.';
        END IF;
      END IF;
    END IF;

    -- Identificação explícita da temporada em edição para vincular à sessão correta
    IF v_old_status = 'in_edition' THEN
      PERFORM public.log_edition_mutation(v_old_year, 'match_players', NEW.id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW));
    END IF;
    IF v_new_status = 'in_edition' AND (v_new_year IS DISTINCT FROM v_old_year OR v_old_status IS DISTINCT FROM 'in_edition') THEN
      PERFORM public.log_edition_mutation(v_new_year, 'match_players', NEW.id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW));
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_finalized_match_players ON public.match_players;
CREATE TRIGGER trg_protect_finalized_match_players
  BEFORE INSERT OR UPDATE OR DELETE ON public.match_players
  FOR EACH ROW
  EXECUTE FUNCTION public.check_match_players_season_modifiable();

-- 9.4 Trigger em public.match_player_stats (Gols, Assistências, Estatísticas e Resultados)
CREATE OR REPLACE FUNCTION public.check_match_player_stats_season_modifiable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old_match_id uuid;
  v_new_match_id uuid;
  v_old_year text;
  v_new_year text;
  v_old_status text;
  v_new_status text;
BEGIN
  IF public.is_authorized_restore_active() THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  -- 1. DELETE
  IF TG_OP = 'DELETE' THEN
    v_old_match_id := OLD.match_id;
    SELECT pg_catalog.extract(year FROM match_date)::text INTO v_old_year FROM public.matches WHERE id = v_old_match_id;
    
    IF v_old_year IS NOT NULL THEN
      SELECT status INTO v_old_status FROM public.seasons WHERE year = v_old_year;
      IF v_old_status = 'finalized' THEN
        RAISE EXCEPTION 'Operação negada: estatísticas esportivas da temporada % não podem ser excluídas pois a temporada está finalizada.', v_old_year;
      END IF;
      IF v_old_status = 'in_edition' THEN
        IF NOT public.can_manage_seasons('edit_season') THEN
          RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para excluir estatísticas de temporada em modo de edição.';
        END IF;
        PERFORM public.log_edition_mutation(v_old_year, 'match_player_stats', OLD.id, 'DELETE', to_jsonb(OLD), null);
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  -- 2. INSERT
  IF TG_OP = 'INSERT' THEN
    v_new_match_id := NEW.match_id;
    SELECT pg_catalog.extract(year FROM match_date)::text INTO v_new_year FROM public.matches WHERE id = v_new_match_id;
    
    IF v_new_year IS NOT NULL THEN
      SELECT status INTO v_new_status FROM public.seasons WHERE year = v_new_year;
      IF v_new_status = 'finalized' THEN
        RAISE EXCEPTION 'Operação negada: estatísticas esportivas não podem ser inseridas na temporada % pois a mesma está finalizada.', v_new_year;
      END IF;
      IF v_new_status = 'in_edition' THEN
        IF NOT public.can_manage_seasons('edit_season') THEN
          RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para inserir estatísticas em temporada em modo de edição.';
        END IF;
        PERFORM public.log_edition_mutation(v_new_year, 'match_player_stats', NEW.id, 'INSERT', null, to_jsonb(NEW));
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- 3. UPDATE (Validação bidirecional OLD e NEW)
  IF TG_OP = 'UPDATE' THEN
    v_old_match_id := OLD.match_id;
    v_new_match_id := NEW.match_id;

    SELECT pg_catalog.extract(year FROM match_date)::text INTO v_old_year FROM public.matches WHERE id = v_old_match_id;
    IF v_old_year IS NOT NULL THEN
      SELECT status INTO v_old_status FROM public.seasons WHERE year = v_old_year;
      IF v_old_status = 'finalized' THEN
        RAISE EXCEPTION 'Operação negada: estatísticas esportivas da temporada % não podem ser modificadas pois a temporada está finalizada.', v_old_year;
      END IF;
      IF v_old_status = 'in_edition' AND NOT public.can_manage_seasons('edit_season') THEN
        RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para modificar estatísticas de temporada em modo de edição.';
      END IF;
    END IF;

    -- Bloqueio de transferência entre partidas de temporadas finalizadas
    IF v_new_match_id <> v_old_match_id THEN
      SELECT pg_catalog.extract(year FROM match_date)::text INTO v_new_year FROM public.matches WHERE id = v_new_match_id;
      IF v_new_year IS NOT NULL THEN
        SELECT status INTO v_new_status FROM public.seasons WHERE year = v_new_year;
        IF v_new_status = 'finalized' THEN
          RAISE EXCEPTION 'Operação negada: não é permitido transferir estatísticas para partida da temporada % pois a mesma está finalizada.', v_new_year;
        END IF;
        IF v_new_status = 'in_edition' AND NOT public.can_manage_seasons('edit_season') THEN
          RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para transferir estatísticas para partida em temporada em modo de edição.';
        END IF;
      END IF;
    END IF;

    -- Identificação explícita da temporada em edição para vincular à sessão correta
    IF v_old_status = 'in_edition' THEN
      PERFORM public.log_edition_mutation(v_old_year, 'match_player_stats', NEW.id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW));
    END IF;
    IF v_new_status = 'in_edition' AND (v_new_year IS DISTINCT FROM v_old_year OR v_old_status IS DISTINCT FROM 'in_edition') THEN
      PERFORM public.log_edition_mutation(v_new_year, 'match_player_stats', NEW.id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW));
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_finalized_match_player_stats ON public.match_player_stats;
CREATE TRIGGER trg_protect_finalized_match_player_stats
  BEFORE INSERT OR UPDATE OR DELETE ON public.match_player_stats
  FOR EACH ROW
  EXECUTE FUNCTION public.check_match_player_stats_season_modifiable();

-- ------------------------------------------------------------------------------
-- 10. CÁLCULO OFICIAL DE INDICADORES IDÊNTICO AO RANKING GERAL DO RDA
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.compute_season_official_metrics(p_season_year text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_uid uuid;
  v_total_matches int := 0;
  v_total_goals int := 0;
  v_total_assists int := 0;
  v_top_scorer jsonb := null;
  v_top_assist jsonb := null;
  v_top_champ jsonb := null;
  v_top_vice jsonb := null;
  v_top_rala jsonb := null;
  v_top_points jsonb := null;
BEGIN
  v_auth_uid := auth.uid();
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: compute_season_official_metrics exige autenticação.';
  END IF;

  IF NOT public.can_manage_seasons('view_seasons') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para apurar métricas oficiais de temporada.';
  END IF;

  SELECT count(*) INTO v_total_matches
  FROM public.matches
  WHERE status = 'finished' AND pg_catalog.extract(year FROM match_date)::text = p_season_year;

  WITH season_matches AS (
    SELECT 
      m.id AS match_id,
      m.champion_team,
      m.runner_up_team,
      COALESCE(m.team_count, 4) AS team_count,
      CASE 
        WHEN COALESCE(m.team_count, 4) = 3 THEN m.third_place_team 
        ELSE COALESCE(m.fourth_place_team, m.third_place_team)
      END AS rala_team,
      (m.source IN ('historical_manual', 'historical_import')) AS is_historical
    FROM public.matches m
    WHERE m.status = 'finished' AND pg_catalog.extract(year FROM m.match_date)::text = p_season_year
  ),
  eligible_participants AS (
    SELECT
      mp.match_id,
      mp.player_id,
      mp.team,
      sm.champion_team,
      sm.runner_up_team,
      sm.rala_team,
      sm.is_historical
    FROM public.match_players mp
    JOIN season_matches sm ON sm.match_id = mp.match_id
    WHERE sm.is_historical OR COALESCE(mp.category_at_match, '') <> 'Diarista'
  ),
  player_aggregates AS (
    SELECT
      ep.player_id,
      p.name AS player_name,
      p.photo_url AS player_photo,
      count(DISTINCT ep.match_id) AS games,
      COALESCE(sum(mps.goals), 0) AS goals,
      COALESCE(sum(mps.assists), 0) AS assists,
      count(*) FILTER (
        WHERE (ep.is_historical AND mps.is_champion = true)
           OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team)))
      ) AS champion,
      count(*) FILTER (
        WHERE (ep.is_historical AND mps.is_runner_up = true)
           OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team)))
      ) AS vice,
      count(*) FILTER (
        WHERE (ep.is_historical AND mps.is_ralabosta = true)
           OR (NOT ep.is_historical AND (
                (ep.rala_team IS NOT NULL AND lower(trim(ep.rala_team)) = lower(trim(ep.team)))
                OR mps.is_ralabosta = true
              ))
      ) AS ralabosta
    FROM eligible_participants ep
    JOIN public.players p ON p.id = ep.player_id
    LEFT JOIN public.match_player_stats mps ON mps.match_id = ep.match_id AND mps.player_id = ep.player_id
    GROUP BY ep.player_id, p.name, p.photo_url
  ),
  ranked_players AS (
    SELECT
      pa.*,
      (pa.goals + pa.assists + (pa.champion * 3) + (pa.vice * 1)) AS points
    FROM player_aggregates pa
  )
  SELECT
    COALESCE(sum(rp.goals), 0),
    COALESCE(sum(rp.assists), 0)
  INTO v_total_goals, v_total_assists
  FROM ranked_players rp;

  -- 1. Artilheiro (Critérios exatos: goals desc, assists desc, games asc, name asc)
  WITH eligible_participants AS (
    SELECT mp.match_id, mp.player_id, mp.team, sm.champion_team, sm.runner_up_team, sm.rala_team, sm.is_historical
    FROM public.match_players mp
    JOIN (
      SELECT id, champion_team, runner_up_team, COALESCE(team_count, 4) AS team_count,
             CASE WHEN COALESCE(team_count, 4) = 3 THEN third_place_team ELSE COALESCE(fourth_place_team, third_place_team) END AS rala_team,
             (source IN ('historical_manual', 'historical_import')) AS is_historical
      FROM public.matches WHERE status = 'finished' AND pg_catalog.extract(year FROM match_date)::text = p_season_year
    ) sm ON sm.id = mp.match_id
    WHERE sm.is_historical OR COALESCE(mp.category_at_match, '') <> 'Diarista'
  ),
  ranked_players AS (
    SELECT
      ep.player_id, p.name, p.photo_url,
      count(DISTINCT ep.match_id) AS games,
      COALESCE(sum(mps.goals), 0) AS goals,
      COALESCE(sum(mps.assists), 0) AS assists,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team)))) AS champion,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team)))) AS vice,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_ralabosta = true) OR (NOT ep.is_historical AND ((ep.rala_team IS NOT NULL AND lower(trim(ep.rala_team)) = lower(trim(ep.team))) OR mps.is_ralabosta = true))) AS ralabosta,
      (COALESCE(sum(mps.goals), 0) + COALESCE(sum(mps.assists), 0) +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team))))) * 3 +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team))))) * 1) AS points
    FROM eligible_participants ep
    JOIN public.players p ON p.id = ep.player_id
    LEFT JOIN public.match_player_stats mps ON mps.match_id = ep.match_id AND mps.player_id = ep.player_id
    GROUP BY ep.player_id, p.name, p.photo_url
  )
  SELECT jsonb_build_object('id', rp.player_id, 'name', rp.name, 'photo_url', rp.photo_url, 'count', rp.goals)
  INTO v_top_scorer
  FROM ranked_players rp
  WHERE rp.goals > 0
  ORDER BY rp.goals DESC, rp.assists DESC, rp.games ASC, rp.name ASC
  LIMIT 1;

  -- 2. Líder de assistências (assists desc, goals desc, games asc, name asc)
  WITH eligible_participants AS (
    SELECT mp.match_id, mp.player_id, mp.team, sm.champion_team, sm.runner_up_team, sm.rala_team, sm.is_historical
    FROM public.match_players mp
    JOIN (
      SELECT id, champion_team, runner_up_team, COALESCE(team_count, 4) AS team_count,
             CASE WHEN COALESCE(team_count, 4) = 3 THEN third_place_team ELSE COALESCE(fourth_place_team, third_place_team) END AS rala_team,
             (source IN ('historical_manual', 'historical_import')) AS is_historical
      FROM public.matches WHERE status = 'finished' AND pg_catalog.extract(year FROM match_date)::text = p_season_year
    ) sm ON sm.id = mp.match_id
    WHERE sm.is_historical OR COALESCE(mp.category_at_match, '') <> 'Diarista'
  ),
  ranked_players AS (
    SELECT
      ep.player_id, p.name, p.photo_url,
      count(DISTINCT ep.match_id) AS games,
      COALESCE(sum(mps.goals), 0) AS goals,
      COALESCE(sum(mps.assists), 0) AS assists,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team)))) AS champion,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team)))) AS vice,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_ralabosta = true) OR (NOT ep.is_historical AND ((ep.rala_team IS NOT NULL AND lower(trim(ep.rala_team)) = lower(trim(ep.team))) OR mps.is_ralabosta = true))) AS ralabosta,
      (COALESCE(sum(mps.goals), 0) + COALESCE(sum(mps.assists), 0) +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team))))) * 3 +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team))))) * 1) AS points
    FROM eligible_participants ep
    JOIN public.players p ON p.id = ep.player_id
    LEFT JOIN public.match_player_stats mps ON mps.match_id = ep.match_id AND mps.player_id = ep.player_id
    GROUP BY ep.player_id, p.name, p.photo_url
  )
  SELECT jsonb_build_object('id', rp.player_id, 'name', rp.name, 'photo_url', rp.photo_url, 'count', rp.assists)
  INTO v_top_assist
  FROM ranked_players rp
  WHERE rp.assists > 0
  ORDER BY rp.assists DESC, rp.goals DESC, rp.games ASC, rp.name ASC
  LIMIT 1;

  -- 3. Mais vezes campeão (champion desc, games asc, name asc)
  WITH eligible_participants AS (
    SELECT mp.match_id, mp.player_id, mp.team, sm.champion_team, sm.runner_up_team, sm.rala_team, sm.is_historical
    FROM public.match_players mp
    JOIN (
      SELECT id, champion_team, runner_up_team, COALESCE(team_count, 4) AS team_count,
             CASE WHEN COALESCE(team_count, 4) = 3 THEN third_place_team ELSE COALESCE(fourth_place_team, third_place_team) END AS rala_team,
             (source IN ('historical_manual', 'historical_import')) AS is_historical
      FROM public.matches WHERE status = 'finished' AND pg_catalog.extract(year FROM match_date)::text = p_season_year
    ) sm ON sm.id = mp.match_id
    WHERE sm.is_historical OR COALESCE(mp.category_at_match, '') <> 'Diarista'
  ),
  ranked_players AS (
    SELECT
      ep.player_id, p.name, p.photo_url,
      count(DISTINCT ep.match_id) AS games,
      COALESCE(sum(mps.goals), 0) AS goals,
      COALESCE(sum(mps.assists), 0) AS assists,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team)))) AS champion,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team)))) AS vice,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_ralabosta = true) OR (NOT ep.is_historical AND ((ep.rala_team IS NOT NULL AND lower(trim(ep.rala_team)) = lower(trim(ep.team))) OR mps.is_ralabosta = true))) AS ralabosta,
      (COALESCE(sum(mps.goals), 0) + COALESCE(sum(mps.assists), 0) +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team))))) * 3 +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team))))) * 1) AS points
    FROM eligible_participants ep
    JOIN public.players p ON p.id = ep.player_id
    LEFT JOIN public.match_player_stats mps ON mps.match_id = ep.match_id AND mps.player_id = ep.player_id
    GROUP BY ep.player_id, p.name, p.photo_url
  )
  SELECT jsonb_build_object('id', rp.player_id, 'name', rp.name, 'photo_url', rp.photo_url, 'count', rp.champion)
  INTO v_top_champ
  FROM ranked_players rp
  WHERE rp.champion > 0
  ORDER BY rp.champion DESC, rp.games ASC, rp.name ASC
  LIMIT 1;

  -- 4. Mais vezes vice (vice desc, games asc, name asc)
  WITH eligible_participants AS (
    SELECT mp.match_id, mp.player_id, mp.team, sm.champion_team, sm.runner_up_team, sm.rala_team, sm.is_historical
    FROM public.match_players mp
    JOIN (
      SELECT id, champion_team, runner_up_team, COALESCE(team_count, 4) AS team_count,
             CASE WHEN COALESCE(team_count, 4) = 3 THEN third_place_team ELSE COALESCE(fourth_place_team, third_place_team) END AS rala_team,
             (source IN ('historical_manual', 'historical_import')) AS is_historical
      FROM public.matches WHERE status = 'finished' AND pg_catalog.extract(year FROM match_date)::text = p_season_year
    ) sm ON sm.id = mp.match_id
    WHERE sm.is_historical OR COALESCE(mp.category_at_match, '') <> 'Diarista'
  ),
  ranked_players AS (
    SELECT
      ep.player_id, p.name, p.photo_url,
      count(DISTINCT ep.match_id) AS games,
      COALESCE(sum(mps.goals), 0) AS goals,
      COALESCE(sum(mps.assists), 0) AS assists,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team)))) AS champion,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team)))) AS vice,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_ralabosta = true) OR (NOT ep.is_historical AND ((ep.rala_team IS NOT NULL AND lower(trim(ep.rala_team)) = lower(trim(ep.team))) OR mps.is_ralabosta = true))) AS ralabosta,
      (COALESCE(sum(mps.goals), 0) + COALESCE(sum(mps.assists), 0) +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team))))) * 3 +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team))))) * 1) AS points
    FROM eligible_participants ep
    JOIN public.players p ON p.id = ep.player_id
    LEFT JOIN public.match_player_stats mps ON mps.match_id = ep.match_id AND mps.player_id = ep.player_id
    GROUP BY ep.player_id, p.name, p.photo_url
  )
  SELECT jsonb_build_object('id', rp.player_id, 'name', rp.name, 'photo_url', rp.photo_url, 'count', rp.vice)
  INTO v_top_vice
  FROM ranked_players rp
  WHERE rp.vice > 0
  ORDER BY rp.vice DESC, rp.games ASC, rp.name ASC
  LIMIT 1;

  -- 5. Mais vezes ralabosta (ralabosta desc, games asc, name asc)
  WITH eligible_participants AS (
    SELECT mp.match_id, mp.player_id, mp.team, sm.champion_team, sm.runner_up_team, sm.rala_team, sm.is_historical
    FROM public.match_players mp
    JOIN (
      SELECT id, champion_team, runner_up_team, COALESCE(team_count, 4) AS team_count,
             CASE WHEN COALESCE(team_count, 4) = 3 THEN third_place_team ELSE COALESCE(fourth_place_team, third_place_team) END AS rala_team,
             (source IN ('historical_manual', 'historical_import')) AS is_historical
      FROM public.matches WHERE status = 'finished' AND pg_catalog.extract(year FROM match_date)::text = p_season_year
    ) sm ON sm.id = mp.match_id
    WHERE sm.is_historical OR COALESCE(mp.category_at_match, '') <> 'Diarista'
  ),
  ranked_players AS (
    SELECT
      ep.player_id, p.name, p.photo_url,
      count(DISTINCT ep.match_id) AS games,
      COALESCE(sum(mps.goals), 0) AS goals,
      COALESCE(sum(mps.assists), 0) AS assists,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team)))) AS champion,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team)))) AS vice,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_ralabosta = true) OR (NOT ep.is_historical AND ((ep.rala_team IS NOT NULL AND lower(trim(ep.rala_team)) = lower(trim(ep.team))) OR mps.is_ralabosta = true))) AS ralabosta,
      (COALESCE(sum(mps.goals), 0) + COALESCE(sum(mps.assists), 0) +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team))))) * 3 +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team))))) * 1) AS points
    FROM eligible_participants ep
    JOIN public.players p ON p.id = ep.player_id
    LEFT JOIN public.match_player_stats mps ON mps.match_id = ep.match_id AND mps.player_id = ep.player_id
    GROUP BY ep.player_id, p.name, p.photo_url
  )
  SELECT jsonb_build_object('id', rp.player_id, 'name', rp.name, 'photo_url', rp.photo_url, 'count', rp.ralabosta)
  INTO v_top_rala
  FROM ranked_players rp
  WHERE rp.ralabosta > 0
  ORDER BY rp.ralabosta DESC, rp.games ASC, rp.name ASC
  LIMIT 1;

  -- 6. Ranking Geral de Pontuação (points desc, goals desc, assists desc, champion desc, games asc, name asc)
  WITH eligible_participants AS (
    SELECT mp.match_id, mp.player_id, mp.team, sm.champion_team, sm.runner_up_team, sm.rala_team, sm.is_historical
    FROM public.match_players mp
    JOIN (
      SELECT id, champion_team, runner_up_team, COALESCE(team_count, 4) AS team_count,
             CASE WHEN COALESCE(team_count, 4) = 3 THEN third_place_team ELSE COALESCE(fourth_place_team, third_place_team) END AS rala_team,
             (source IN ('historical_manual', 'historical_import')) AS is_historical
      FROM public.matches WHERE status = 'finished' AND pg_catalog.extract(year FROM match_date)::text = p_season_year
    ) sm ON sm.id = mp.match_id
    WHERE sm.is_historical OR COALESCE(mp.category_at_match, '') <> 'Diarista'
  ),
  ranked_players AS (
    SELECT
      ep.player_id, p.name, p.photo_url,
      count(DISTINCT ep.match_id) AS games,
      COALESCE(sum(mps.goals), 0) AS goals,
      COALESCE(sum(mps.assists), 0) AS assists,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team)))) AS champion,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team)))) AS vice,
      count(*) FILTER (WHERE (ep.is_historical AND mps.is_ralabosta = true) OR (NOT ep.is_historical AND ((ep.rala_team IS NOT NULL AND lower(trim(ep.rala_team)) = lower(trim(ep.team))) OR mps.is_ralabosta = true))) AS ralabosta,
      (COALESCE(sum(mps.goals), 0) + COALESCE(sum(mps.assists), 0) +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_champion = true) OR (NOT ep.is_historical AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team))))) * 3 +
       (count(*) FILTER (WHERE (ep.is_historical AND mps.is_runner_up = true) OR (NOT ep.is_historical AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team))))) * 1) AS points
    FROM eligible_participants ep
    JOIN public.players p ON p.id = ep.player_id
    LEFT JOIN public.match_player_stats mps ON mps.match_id = ep.match_id AND mps.player_id = ep.player_id
    GROUP BY ep.player_id, p.name, p.photo_url
  )
  SELECT jsonb_build_object('id', rp.player_id, 'name', rp.name, 'photo_url', rp.photo_url, 'count', rp.points)
  INTO v_top_points
  FROM ranked_players rp
  WHERE rp.points > 0
  ORDER BY rp.points DESC, rp.goals DESC, rp.assists DESC, rp.champion DESC, rp.games ASC, rp.name ASC
  LIMIT 1;

  RETURN jsonb_build_object(
    'seasonYear', p_season_year,
    'totalMatches', v_total_matches,
    'totalGoals', v_total_goals,
    'totalAssists', v_total_assists,
    'topScorer', v_top_scorer,
    'topAssist', v_top_assist,
    'championPlayer', v_top_champ,
    'vicePlayer', v_top_vice,
    'ralabostaPlayer', v_top_rala,
    'topPoints', v_top_points
  );
END;
$$;

REVOKE ALL ON FUNCTION public.compute_season_official_metrics(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.compute_season_official_metrics(text) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 11. TRANSAÇÕES ATÔMICAS VIA RPC COM SEGURANÇA E RESTAURAÇÃO REAL
-- ------------------------------------------------------------------------------

-- 11.1 RPC: FINALIZAR TEMPORADA
CREATE OR REPLACE FUNCTION public.rpc_finalize_season(
  p_season_year text,
  p_reason text DEFAULT NULL,
  p_summary_report jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_profile_id uuid;
  v_profile_name text;
  v_current_season record;
  v_report_version int := 1;
  v_now timestamptz := now();
  v_official_metrics jsonb;
  v_final_report jsonb;
BEGIN
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  SELECT id, name INTO v_profile_id, v_profile_name
  FROM public.profiles
  WHERE id = v_auth_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil não encontrado para o usuário autenticado %.', v_auth_uid;
  END IF;

  v_profile_name := COALESCE(v_profile_name, 'Administrador RDA');

  IF NOT public.can_manage_seasons('finalize_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para finalizar temporada.';
  END IF;

  SELECT * INTO v_current_season 
  FROM public.seasons 
  WHERE year = p_season_year
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Temporada % não encontrada.', p_season_year;
  END IF;

  IF v_current_season.status = 'finalized' THEN
    RAISE EXCEPTION 'Temporada % já se encontra oficialmente finalizada.', p_season_year;
  END IF;

  IF v_current_season.status = 'in_edition' THEN
    RAISE EXCEPTION 'Temporada % está em modo de edição. Salve ou cancele a edição antes de finalizar.', p_season_year;
  END IF;

  v_official_metrics := public.compute_season_official_metrics(p_season_year);

  SELECT COALESCE(MAX(report_version), 0) + 1 INTO v_report_version
  FROM public.season_audit_logs
  WHERE season_year = p_season_year AND action IN ('finalized', 'saved_edition');

  v_final_report := COALESCE(p_summary_report, '{}'::jsonb) || v_official_metrics || jsonb_build_object(
    'version', v_report_version,
    'closedAt', v_now,
    'closedByName', v_profile_name,
    'finalizationReason', COALESCE(trim(p_reason), 'Encerramento oficial da temporada')
  );

  UPDATE public.seasons SET
    status = 'finalized',
    closed_at = v_now,
    closed_by = v_profile_id,
    closed_by_name = v_profile_name,
    summary_report = v_final_report,
    updated_at = v_now
  WHERE year = p_season_year;

  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'true', true);

  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_report_version, 'finalized', v_profile_id, v_profile_name,
    jsonb_build_object('status', v_current_season.status),
    jsonb_build_object('status', 'finalized', 'reason', COALESCE(trim(p_reason), 'Encerramento oficial da temporada')),
    v_final_report, v_now
  );

  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'false', true);

  RETURN jsonb_build_object(
    'success', true,
    'year', p_season_year,
    'status', 'finalized',
    'report_version', v_report_version,
    'closed_at', v_now,
    'closed_by_name', v_profile_name,
    'summary_report', v_final_report
  );
END;
$$;

-- 11.2 RPC: ABRIR MODO DE EDIÇÃO ADMINISTRATIVA COM SNAPSHOT FÍSICO E SESSÃO ÚNICA
CREATE OR REPLACE FUNCTION public.rpc_open_season_edition(
  p_season_year text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_profile_id uuid;
  v_profile_name text;
  v_current_season record;
  v_active_version int;
  v_now timestamptz := now();
  v_session_id uuid := gen_random_uuid();
BEGIN
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  SELECT id, name INTO v_profile_id, v_profile_name
  FROM public.profiles
  WHERE id = v_auth_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil não encontrado para o usuário autenticado %.', v_auth_uid;
  END IF;

  v_profile_name := COALESCE(v_profile_name, 'Administrador RDA');

  IF NOT public.can_manage_seasons('edit_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para abrir modo de edição.';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'Justificativa é obrigatória para abrir a temporada em modo de edição.';
  END IF;

  SELECT * INTO v_current_season 
  FROM public.seasons 
  WHERE year = p_season_year
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Temporada % não encontrada.', p_season_year;
  END IF;

  IF v_current_season.status = 'in_edition' THEN
    RAISE EXCEPTION 'Operação negada: a temporada % já está em modo de edição.', p_season_year;
  END IF;

  IF v_current_season.status <> 'finalized' THEN
    RAISE EXCEPTION 'Apenas temporadas com status finalized podem ser abertas para edição.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.season_edition_sessions
    WHERE season_year = p_season_year AND status = 'open'
  ) THEN
    RAISE EXCEPTION 'Operação negada: já existe uma sessão de edição aberta para a temporada %.', p_season_year;
  END IF;

  v_active_version := COALESCE((v_current_season.summary_report->>'version')::int, 1);

  -- 1. Criar sessão de edição exclusiva
  INSERT INTO public.season_edition_sessions (
    id, season_year, opened_by, opened_by_name, open_reason, status, opened_at
  ) VALUES (
    v_session_id, p_season_year, v_profile_id, v_profile_name, trim(p_reason), 'open', v_now
  );

  -- 2. Criar snapshots físicos completos para restauração real
  INSERT INTO public.season_edition_snapshots (session_id, season_year, entity_type, record_id, record_data, created_at)
  SELECT v_session_id, p_season_year, 'match', m.id, to_jsonb(m), v_now
  FROM public.matches m
  WHERE pg_catalog.extract(year FROM m.match_date)::text = p_season_year;

  INSERT INTO public.season_edition_snapshots (session_id, season_year, entity_type, record_id, record_data, created_at)
  SELECT v_session_id, p_season_year, 'match_player', mp.id, to_jsonb(mp), v_now
  FROM public.match_players mp
  JOIN public.matches m ON m.id = mp.match_id
  WHERE pg_catalog.extract(year FROM m.match_date)::text = p_season_year;

  INSERT INTO public.season_edition_snapshots (session_id, season_year, entity_type, record_id, record_data, created_at)
  SELECT v_session_id, p_season_year, 'match_player_stat', mps.id, to_jsonb(mps), v_now
  FROM public.match_player_stats mps
  JOIN public.matches m ON m.id = mps.match_id
  WHERE pg_catalog.extract(year FROM m.match_date)::text = p_season_year;

  -- 3. Atualizar status da temporada
  UPDATE public.seasons SET
    status = 'in_edition',
    updated_at = v_now
  WHERE year = p_season_year;

  -- 4. Registrar em season_audit_logs
  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'true', true);

  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_active_version, 'opened_edition', v_profile_id, v_profile_name,
    jsonb_build_object('status', 'finalized'),
    jsonb_build_object('status', 'in_edition', 'reason', trim(p_reason), 'session_id', v_session_id),
    v_current_season.summary_report, v_now
  );

  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'false', true);

  RETURN jsonb_build_object(
    'success', true,
    'year', p_season_year,
    'status', 'in_edition',
    'session_id', v_session_id
  );
END;
$$;

-- 11.3 RPC: SALVAR ALTERAÇÕES DE EDIÇÃO COM RECALCULO OFICIAL
CREATE OR REPLACE FUNCTION public.rpc_save_season_edition(
  p_season_year text,
  p_reason text,
  p_new_summary_report jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_profile_id uuid;
  v_profile_name text;
  v_current_season record;
  v_next_version int;
  v_now timestamptz := now();
  v_official_metrics jsonb;
  v_final_report jsonb;
  v_session_id uuid;
BEGIN
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  SELECT id, name INTO v_profile_id, v_profile_name
  FROM public.profiles
  WHERE id = v_auth_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil não encontrado para o usuário autenticado %.', v_auth_uid;
  END IF;

  v_profile_name := COALESCE(v_profile_name, 'Administrador RDA');

  IF NOT public.can_manage_seasons('edit_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para salvar edição.';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'Justificativa é obrigatória para salvar as alterações da edição.';
  END IF;

  SELECT * INTO v_current_season 
  FROM public.seasons 
  WHERE year = p_season_year
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Temporada % não encontrada.', p_season_year;
  END IF;

  IF v_current_season.status <> 'in_edition' THEN
    RAISE EXCEPTION 'Temporada % não está em modo de edição.', p_season_year;
  END IF;

  SELECT id INTO v_session_id
  FROM public.season_edition_sessions
  WHERE season_year = p_season_year AND status = 'open'
  ORDER BY opened_at DESC
  LIMIT 1;

  IF v_session_id IS NULL THEN
    RAISE EXCEPTION 'Falha ao salvar edição: nenhuma sessão de edição aberta encontrada para a temporada %.', p_season_year;
  END IF;

  v_official_metrics := public.compute_season_official_metrics(p_season_year);

  SELECT COALESCE(MAX(report_version), 0) + 1 INTO v_next_version
  FROM public.season_audit_logs
  WHERE season_year = p_season_year AND action IN ('finalized', 'saved_edition');

  v_final_report := COALESCE(p_new_summary_report, '{}'::jsonb) || v_official_metrics || jsonb_build_object(
    'version', v_next_version,
    'updatedAt', v_now,
    'editedByName', v_profile_name,
    'editReason', trim(p_reason)
  );

  UPDATE public.seasons SET
    status = 'finalized',
    summary_report = v_final_report,
    updated_at = v_now
  WHERE year = p_season_year;

  -- Fechamento atômico e obrigatório da sessão aberta
  UPDATE public.season_edition_sessions SET
    status = 'saved',
    closed_at = v_now
  WHERE id = v_session_id;

  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'true', true);

  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_next_version, 'saved_edition', v_profile_id, v_profile_name,
    v_current_season.summary_report,
    v_final_report,
    v_final_report, v_now
  );

  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'false', true);

  RETURN jsonb_build_object(
    'success', true,
    'year', p_season_year,
    'status', 'finalized',
    'report_version', v_next_version,
    'summary_report', v_final_report
  );
END;
$$;

-- 11.4 RPC: CANCELAR EDIÇÃO COM RESTAURAÇÃO ABRANGENTE E TOKEN INFALSIFICÁVEL
CREATE OR REPLACE FUNCTION public.rpc_cancel_season_edition(
  p_season_year text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_profile_id uuid;
  v_profile_name text;
  v_current_season record;
  v_active_version int;
  v_now timestamptz := now();
  v_session_id uuid;
  v_restore_token uuid := gen_random_uuid();
  v_affected_match_ids uuid[];
BEGIN
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  SELECT id, name INTO v_profile_id, v_profile_name
  FROM public.profiles
  WHERE id = v_auth_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil não encontrado para o usuário autenticado %.', v_auth_uid;
  END IF;

  v_profile_name := COALESCE(v_profile_name, 'Administrador RDA');

  IF NOT public.can_manage_seasons('edit_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para cancelar edição.';
  END IF;

  SELECT * INTO v_current_season 
  FROM public.seasons 
  WHERE year = p_season_year
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Temporada % não encontrada.', p_season_year;
  END IF;

  IF v_current_season.status <> 'in_edition' THEN
    RAISE EXCEPTION 'Temporada % não está em modo de edição.', p_season_year;
  END IF;

  SELECT id INTO v_session_id
  FROM public.season_edition_sessions
  WHERE season_year = p_season_year AND status = 'open'
  ORDER BY opened_at DESC
  LIMIT 1;

  IF v_session_id IS NULL THEN
    RAISE EXCEPTION 'Falha de restauração: sessão de edição aberta não encontrada para a temporada %.', p_season_year;
  END IF;

  v_active_version := COALESCE((v_current_season.summary_report->>'version')::int, 1);

  -- 1. Autorização de restauração via token infalsificável
  INSERT INTO public.season_restore_authorizations (
    session_id, season_year, restore_token, authorized_by, created_at, expires_at
  ) VALUES (
    v_session_id, p_season_year, v_restore_token, v_profile_id, v_now, v_now + interval '60 seconds'
  )
  ON CONFLICT (session_id) DO UPDATE SET
    restore_token = EXCLUDED.restore_token,
    expires_at = EXCLUDED.expires_at;

  PERFORM pg_catalog.set_config('rda.active_restore_token', v_restore_token::text, true);

  -- 2. Restauração abrangente (expurgo de registros criados, alterados ou transferidos)
  SELECT array_agg(DISTINCT id) INTO v_affected_match_ids
  FROM (
    SELECT record_id AS id FROM public.season_edition_snapshots WHERE session_id = v_session_id AND entity_type = 'match'
    UNION
    SELECT record_id AS id FROM public.season_edition_audit_logs WHERE session_id = v_session_id AND table_name = 'matches'
    UNION
    SELECT id FROM public.matches WHERE pg_catalog.extract(year FROM match_date)::text = p_season_year
  ) m_all;

  -- Proteção defensiva de array não-nulo
  v_affected_match_ids := COALESCE(v_affected_match_ids, ARRAY[]::uuid[]);

  -- 2.1 Remover todas as estatísticas vinculadas às partidas afetadas ou modificadas na sessão
  DELETE FROM public.match_player_stats
  WHERE match_id = ANY(v_affected_match_ids)
     OR id IN (SELECT record_id FROM public.season_edition_snapshots WHERE session_id = v_session_id AND entity_type = 'match_player_stat')
     OR id IN (SELECT record_id FROM public.season_edition_audit_logs WHERE session_id = v_session_id AND table_name = 'match_player_stats');

  -- 2.2 Remover todos os participantes vinculados às partidas afetadas ou modificados na sessão
  DELETE FROM public.match_players
  WHERE match_id = ANY(v_affected_match_ids)
     OR id IN (SELECT record_id FROM public.season_edition_snapshots WHERE session_id = v_session_id AND entity_type = 'match_player')
     OR id IN (SELECT record_id FROM public.season_edition_audit_logs WHERE session_id = v_session_id AND table_name = 'match_players');

  -- 2.3 Remover as partidas afetadas (inclusive se foram transferidas para outro ano!)
  DELETE FROM public.matches
  WHERE id = ANY(v_affected_match_ids);

  -- 2.4 Re-inserir exatamente o estado gravado no snapshot original (ordem canônica de FK)
  INSERT INTO public.matches
  SELECT (jsonb_populate_record(null::public.matches, record_data)).*
  FROM public.season_edition_snapshots
  WHERE session_id = v_session_id AND entity_type = 'match';

  INSERT INTO public.match_players
  SELECT (jsonb_populate_record(null::public.match_players, record_data)).*
  FROM public.season_edition_snapshots
  WHERE session_id = v_session_id AND entity_type = 'match_player';

  INSERT INTO public.match_player_stats
  SELECT (jsonb_populate_record(null::public.match_player_stats, record_data)).*
  FROM public.season_edition_snapshots
  WHERE session_id = v_session_id AND entity_type = 'match_player_stat';

  -- Finalizar e revogar token
  DELETE FROM public.season_restore_authorizations WHERE session_id = v_session_id;
  PERFORM pg_catalog.set_config('rda.active_restore_token', '', true);

  -- 3. Marcar sessão como cancelada
  UPDATE public.season_edition_sessions SET
    status = 'canceled',
    closed_at = v_now
  WHERE id = v_session_id;

  -- 4. Restaurar status da temporada para finalized com relatório anterior intacto
  UPDATE public.seasons SET
    status = 'finalized',
    updated_at = v_now
  WHERE year = p_season_year;

  -- 5. Gravar registro em season_audit_logs
  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'true', true);

  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_active_version, 'canceled_edition', v_profile_id, v_profile_name,
    jsonb_build_object('status', 'in_edition'),
    jsonb_build_object('status', 'finalized', 'reason', COALESCE(trim(p_reason), 'Edição cancelada pelo usuário'), 'session_id', v_session_id),
    v_current_season.summary_report, v_now
  );

  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'false', true);

  RETURN jsonb_build_object('success', true, 'year', p_season_year, 'status', 'finalized');
END;
$$;

-- 11.5 RPC: REABRIR TEMPORADA FORMALMENTE
CREATE OR REPLACE FUNCTION public.rpc_reopen_season(
  p_season_year text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_profile_id uuid;
  v_profile_name text;
  v_current_season record;
  v_active_version int;
  v_now timestamptz := now();
BEGIN
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  SELECT id, name INTO v_profile_id, v_profile_name
  FROM public.profiles
  WHERE id = v_auth_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil não encontrado para o usuário autenticado %.', v_auth_uid;
  END IF;

  v_profile_name := COALESCE(v_profile_name, 'Administrador RDA');

  IF NOT public.can_manage_seasons('reopen_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para reabrir temporada.';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'Justificativa é obrigatória para reabertura formal da temporada.';
  END IF;

  SELECT * INTO v_current_season 
  FROM public.seasons 
  WHERE year = p_season_year
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Temporada % não encontrada.', p_season_year;
  END IF;

  IF v_current_season.status = 'in_progress' THEN
    RAISE EXCEPTION 'Operação redundante negada: temporada % já se encontra em andamento (in_progress).', p_season_year;
  END IF;

  IF v_current_season.status = 'in_edition' THEN
    RAISE EXCEPTION 'Temporada % está em modo de edição. Cancele a edição antes de realizar a reabertura formal.', p_season_year;
  END IF;

  IF v_current_season.status NOT IN ('finalized', 'awaiting_closure') THEN
    RAISE EXCEPTION 'Estado inválido para reabertura: apenas temporadas finalizadas ou aguardando encerramento podem ser reabertas.';
  END IF;

  v_active_version := COALESCE((v_current_season.summary_report->>'version')::int, 1);

  UPDATE public.seasons SET
    status = 'in_progress',
    closed_at = NULL,
    closed_by = NULL,
    closed_by_name = NULL,
    updated_at = v_now
  WHERE year = p_season_year;

  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'true', true);

  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_active_version, 'reopened', v_profile_id, v_profile_name,
    jsonb_build_object('status', v_current_season.status),
    jsonb_build_object('status', 'in_progress', 'reason', trim(p_reason)),
    v_current_season.summary_report, v_now
  );

  PERFORM pg_catalog.set_config('rda.internal_rpc_call', 'false', true);

  RETURN jsonb_build_object('success', true, 'year', p_season_year, 'status', 'in_progress');
END;
$$;

-- ------------------------------------------------------------------------------
-- 12. PRIVILÉGIOS (ACL) E ROW LEVEL SECURITY (RLS) RIGOROSOS
-- ------------------------------------------------------------------------------

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.seasons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.seasons TO anon, authenticated, service_role;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.season_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.season_audit_logs TO authenticated, service_role;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.season_edition_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.season_edition_sessions TO authenticated, service_role;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.season_edition_snapshots FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.season_edition_snapshots TO authenticated, service_role;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.season_edition_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.season_edition_audit_logs TO authenticated, service_role;

REVOKE ALL ON public.season_restore_authorizations FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.season_restore_authorizations TO service_role;

ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_edition_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_edition_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_edition_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_restore_authorizations ENABLE ROW LEVEL SECURITY;

-- Política de Leitura Pública de Temporadas:
-- JUSTIFICATIVA FUNCIONAL (AUDITORIA AÇÃO 37.10):
-- A tabela public.seasons armazena exclusivamente metadados esportivos gerais de anos
-- (ano, status, datas e resumo público de campeões/artilheiros).
-- O módulo de Ranking Geral (Ranking.tsx) e o Histórico de Partidas (Partidas.tsx)
-- necessitam consultar public.seasons para permitir a alternância de temporada por atletas
-- e visitantes (incluindo usuários anônimos autenticados via anonymous auth).
-- Nenhuma informação administrativa, snapshots ou tokens sensíveis são armazenados em seasons.
-- Acesso mutacional (INSERT/UPDATE/DELETE) é 100% revogado e bloqueado.
DROP POLICY IF EXISTS "seasons_select_policy" ON public.seasons;
CREATE POLICY "seasons_select_policy" ON public.seasons FOR SELECT USING (true);

DROP POLICY IF EXISTS "seasons_insert_policy" ON public.seasons;
DROP POLICY IF EXISTS "seasons_update_policy" ON public.seasons;
DROP POLICY IF EXISTS "seasons_delete_policy" ON public.seasons;

DROP POLICY IF EXISTS "season_audit_select_restricted" ON public.season_audit_logs;
CREATE POLICY "season_audit_select_restricted" ON public.season_audit_logs FOR SELECT USING (
  public.is_admin()
  OR public.can_manage_seasons('view_seasons')
  OR public.can_manage_seasons('finalize_season')
  OR public.can_manage_seasons('edit_season')
  OR public.can_manage_seasons('reopen_season')
);

DROP POLICY IF EXISTS "edition_sessions_select_restricted" ON public.season_edition_sessions;
CREATE POLICY "edition_sessions_select_restricted" ON public.season_edition_sessions FOR SELECT USING (
  public.is_admin() OR public.can_manage_seasons('edit_season')
);

DROP POLICY IF EXISTS "edition_snapshots_select_restricted" ON public.season_edition_snapshots;
CREATE POLICY "edition_snapshots_select_restricted" ON public.season_edition_snapshots FOR SELECT USING (
  public.is_admin() OR public.can_manage_seasons('edit_season')
);

DROP POLICY IF EXISTS "edition_audit_select_restricted" ON public.season_edition_audit_logs;
CREATE POLICY "edition_audit_select_restricted" ON public.season_edition_audit_logs FOR SELECT USING (
  public.is_admin() OR public.can_manage_seasons('edit_season')
);

-- Concessões das RPCs
REVOKE ALL ON FUNCTION public.rpc_finalize_season(text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_finalize_season(text, text, jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_open_season_edition(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_open_season_edition(text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_save_season_edition(text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_save_season_edition(text, text, jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_cancel_season_edition(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_cancel_season_edition(text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_reopen_season(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_reopen_season(text, text) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 13. CADASTRO INICIAL CORRIGIDO (SEED TOTALMENTE SEGURO, IDEMPOTENTE E DEFENSIVO)
--     (CORREÇÃO 3 — BLINDAGEM DE UNICIDADE VIA INSERT ... SELECT ... WHERE NOT EXISTS)
-- ------------------------------------------------------------------------------
-- 2026: Temporada oficial ativa. Preserva rigorosamente qualquer registro existente
--       (status in_progress, awaiting_closure, finalized ou in_edition).
--       Utiliza verificação mútua de id e year, blindando contra qualquer conflito de chave.
-- 2027: NÃO é cadastrada como 'in_progress' antes da virada do calendário.

INSERT INTO public.seasons (id, year, status, start_date)
SELECT '2026', '2026', 'in_progress', '2026-01-08'::date
WHERE NOT EXISTS (
  SELECT 1 FROM public.seasons WHERE year = '2026' OR id = '2026'
);

COMMIT;

-- ==============================================================================
-- PLANO DE ROLLBACK PRESERVATIVO (NÃO DESTRUTIVO)
-- ==============================================================================
-- 1. Backup prévio completo de segurança (ver Relatório 37.11):
--    Realizar pg_dump integral abrangendo: public.seasons, public.season_audit_logs,
--    public.season_edition_sessions, public.season_edition_snapshots, public.season_restore_authorizations,
--    public.season_edition_audit_logs, public.matches, public.match_players, public.match_player_stats,
--    public.profiles, public.assistant_permissions, public.treasurer_permissions e sequências associadas.
--
-- 2. Desativação ordenada dos triggers de proteção esportiva e auditoria:
--    DROP TRIGGER IF EXISTS trg_protect_finalized_matches ON public.matches;
--    DROP TRIGGER IF EXISTS trg_protect_finalized_match_players ON public.match_players;
--    DROP TRIGGER IF EXISTS trg_protect_finalized_match_player_stats ON public.match_player_stats;
--    DROP TRIGGER IF EXISTS trg_prevent_season_deletion ON public.seasons;
--    DROP TRIGGER IF EXISTS trg_prevent_season_audit_mutation ON public.season_audit_logs;
--    DROP TRIGGER IF EXISTS trg_prevent_edition_audit_mutation ON public.season_edition_audit_logs;
--
-- 3. Remoção de funções RPC e utilitárias de temporadas (sem DROP CASCADE em tabelas):
--    DROP FUNCTION IF EXISTS public.rpc_finalize_season(text, text, jsonb);
--    DROP FUNCTION IF EXISTS public.rpc_open_season_edition(text, text);
--    DROP FUNCTION IF EXISTS public.rpc_save_season_edition(text, text, jsonb);
--    DROP FUNCTION IF EXISTS public.rpc_cancel_season_edition(text, text);
--    DROP FUNCTION IF EXISTS public.rpc_reopen_season(text, text);
--    DROP FUNCTION IF EXISTS public.compute_season_official_metrics(text);
--    DROP FUNCTION IF EXISTS public.log_edition_mutation(text, text, uuid, text, jsonb, jsonb);
--    DROP FUNCTION IF EXISTS public.is_authorized_restore_active();
--    DROP FUNCTION IF EXISTS public.check_match_season_modifiable();
--    DROP FUNCTION IF EXISTS public.check_match_players_season_modifiable();
--    DROP FUNCTION IF EXISTS public.check_match_player_stats_season_modifiable();
--    DROP FUNCTION IF EXISTS public.prevent_season_deletion();
--    DROP FUNCTION IF EXISTS public.prevent_season_audit_logs_mutation();
--    DROP FUNCTION IF EXISTS public.prevent_edition_audit_mutation();
--    DROP FUNCTION IF EXISTS public.can_manage_seasons(text);
--
--    NOTA: As funções public.assistant_can e public.treasurer_can NÃO são removidas no rollback,
--    pois são funções centrais do sistema que atendem a todos os outros módulos (jogadores, partidas, financeiro, avisos).
--
-- 4. Preservação integral das tabelas de dados esportivos e financeiros:
--    Tabelas public.seasons, public.matches, public.match_players, public.match_player_stats,
--    public.expenses, public.monthly_payments permanecem arquivadas e 100% íntegras.
-- ==============================================================================
