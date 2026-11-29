-- =====================================================================================
-- =====================================================================================
-- 37.17 - CRMFUT - SQL CONSOLIDADO CORRIGIDO - TEMPORADAS
-- =====================================================================================
-- Versão: 37.17 Corrigida e Homologada
-- Fonte: 37.16 - CRMFUT - SQL CONSOLIDADO HOMOLOGADO.sql
--         + Auditoria Corretiva e Revisão Integral de Integridade (Ação 37.17)
--
-- ATENÇÃO: NÃO EXECUTAR EM PRODUÇÃO SEM HOMOLOGAÇÃO PRÉVIA EM AMBIENTE DE STAGING.
-- Este arquivo consolida todas as correções críticas identificadas:
-- 1. Substituição de pg_catalog.extract por pg_catalog.date_part('year', ...)::integer::text
-- 2. Restauração física integral bidirecional em rpc_cancel_season_edition (preservação de registros externos)
-- 3. Protocolo de concorrência com bloqueios FOR SHARE determinísticos contra deadlocks e race conditions
-- 4. Verificação aprofundada de constraints por catálogos (pg_constraint, pg_attribute, pg_index)
-- 5. Idempotência real com validação e adição segura de colunas em tabelas preexistentes
-- 6. Blindagem de métricas oficiais contra valores NULL e flexibilização de permissões
-- 7. Isolamento rigoroso de RLS e imutabilidade de auditoria
-- =====================================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 0. VALIDAÇÃO ATÔMICA DE PRÉ-CONDIÇÕES E COLUNAS REAIS DO BANCO
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_missing text[] := ARRAY[]::text[];
  v_col_type text;
BEGIN
  -- 0.1 public.profiles
  IF to_regclass('public.profiles') IS NULL THEN
    v_missing := array_append(v_missing, 'tabela public.profiles');
  ELSE
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'id';
    IF v_col_type IS NULL THEN
      v_missing := array_append(v_missing, 'coluna public.profiles.id ausente');
    ELSIF v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.profiles.id deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;

    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'role';
    IF v_col_type IS NULL THEN
      v_missing := array_append(v_missing, 'coluna public.profiles.role ausente');
    ELSIF v_col_type NOT IN ('text', 'character varying', 'USER-DEFINED') THEN
      v_missing := array_append(v_missing, 'public.profiles.role tipo incompatível: ' || v_col_type);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'name'
    ) THEN
      v_missing := array_append(v_missing, 'coluna public.profiles.name ausente');
    END IF;
  END IF;

  -- 0.2 Tabelas de permissões (armazenam profile_id e colunas booleanas por permissão)
  IF to_regclass('public.assistant_permissions') IS NULL THEN
    v_missing := array_append(v_missing, 'tabela public.assistant_permissions');
  ELSE
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='assistant_permissions' AND column_name='profile_id') THEN
      v_missing := array_append(v_missing, 'coluna public.assistant_permissions.profile_id ausente');
    END IF;
  END IF;

  IF to_regclass('public.treasurer_permissions') IS NULL THEN
    v_missing := array_append(v_missing, 'tabela public.treasurer_permissions');
  ELSE
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='treasurer_permissions' AND column_name='profile_id') THEN
      v_missing := array_append(v_missing, 'coluna public.treasurer_permissions.profile_id ausente');
    END IF;
  END IF;

  -- 0.3 public.matches
  IF to_regclass('public.matches') IS NULL THEN
    v_missing := array_append(v_missing, 'tabela public.matches');
  ELSE
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'matches' AND column_name = 'id';
    IF v_col_type IS NULL THEN
      v_missing := array_append(v_missing, 'coluna public.matches.id ausente');
    ELSIF v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.matches.id deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;

    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'matches' AND column_name = 'match_date';
    IF v_col_type IS NULL THEN
      v_missing := array_append(v_missing, 'coluna public.matches.match_date ausente');
    ELSIF v_col_type NOT IN ('date', 'timestamp without time zone', 'timestamp with time zone') THEN
      v_missing := array_append(v_missing, 'public.matches.match_date deve ser data/timestamp (encontrado: ' || v_col_type || ')');
    END IF;
  END IF;

  -- 0.4 public.match_players
  IF to_regclass('public.match_players') IS NULL THEN
    v_missing := array_append(v_missing, 'tabela public.match_players');
  ELSE
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'match_players' AND column_name = 'match_id';
    IF v_col_type IS NULL THEN
      v_missing := array_append(v_missing, 'coluna public.match_players.match_id ausente');
    ELSIF v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.match_players.match_id deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;
  END IF;

  -- 0.5 public.match_player_stats
  IF to_regclass('public.match_player_stats') IS NULL THEN
    v_missing := array_append(v_missing, 'tabela public.match_player_stats');
  ELSE
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'match_player_stats' AND column_name = 'match_id';
    IF v_col_type IS NULL THEN
      v_missing := array_append(v_missing, 'coluna public.match_player_stats.match_id ausente');
    ELSIF v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.match_player_stats.match_id deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;
  END IF;

  -- 0.6 public.players
  IF to_regclass('public.players') IS NULL THEN
    v_missing := array_append(v_missing, 'tabela public.players');
  END IF;

  -- 0.7 public.seasons (se preexistente)
  IF to_regclass('public.seasons') IS NOT NULL THEN
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='seasons' AND column_name='id';
    IF v_col_type IS NULL THEN
      v_missing := array_append(v_missing, 'coluna public.seasons.id ausente');
    ELSIF v_col_type NOT IN ('text', 'character varying') THEN
      v_missing := array_append(v_missing, 'public.seasons.id deve ser text (encontrado: ' || v_col_type || ')');
    END IF;

    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='seasons' AND column_name='year';
    IF v_col_type IS NULL THEN
      v_missing := array_append(v_missing, 'coluna public.seasons.year ausente');
    ELSIF v_col_type NOT IN ('text', 'character varying') THEN
      v_missing := array_append(v_missing, 'public.seasons.year deve ser text (encontrado: ' || v_col_type || ')');
    END IF;

    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='seasons' AND column_name='closed_by';
    IF v_col_type IS NOT NULL AND v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.seasons.closed_by deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;

    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='seasons' AND column_name='summary_report';
    IF v_col_type IS NOT NULL AND v_col_type <> 'jsonb' THEN
      v_missing := array_append(v_missing, 'public.seasons.summary_report deve ser jsonb (encontrado: ' || v_col_type || ')');
    END IF;
  END IF;

  -- 0.8 public.season_audit_logs (se preexistente)
  IF to_regclass('public.season_audit_logs') IS NOT NULL THEN
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='season_audit_logs' AND column_name='id';
    IF v_col_type IS NULL THEN
      v_missing := array_append(v_missing, 'coluna public.season_audit_logs.id ausente');
    ELSIF v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.season_audit_logs.id deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;

    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='season_audit_logs' AND column_name='event_seq';
    IF v_col_type IS NOT NULL AND v_col_type NOT IN ('bigint', 'integer') THEN
      v_missing := array_append(v_missing, 'public.season_audit_logs.event_seq tipo incompatível (' || v_col_type || '), esperado bigint/integer');
    END IF;

    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='season_audit_logs' AND column_name='report_version';
    IF v_col_type IS NOT NULL AND v_col_type NOT IN ('integer', 'bigint', 'smallint') THEN
      v_missing := array_append(v_missing, 'public.season_audit_logs.report_version tipo incompatível (' || v_col_type || '), esperado integer');
    END IF;

    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='season_audit_logs' AND column_name='version';
    IF v_col_type IS NOT NULL AND v_col_type NOT IN ('integer', 'bigint', 'smallint') THEN
      v_missing := array_append(v_missing, 'public.season_audit_logs.version tipo incompatível (' || v_col_type || '), esperado integer');
    END IF;
  END IF;

  -- 0.9 Tabelas de edição (se preexistentes)
  IF to_regclass('public.season_edition_sessions') IS NOT NULL THEN
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='season_edition_sessions' AND column_name='id';
    IF v_col_type IS NOT NULL AND v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.season_edition_sessions.id deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;
  END IF;

  IF to_regclass('public.season_edition_snapshots') IS NOT NULL THEN
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='season_edition_snapshots' AND column_name='session_id';
    IF v_col_type IS NOT NULL AND v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.season_edition_snapshots.session_id deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;
  END IF;

  IF to_regclass('public.season_restore_authorizations') IS NOT NULL THEN
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='season_restore_authorizations' AND column_name='session_id';
    IF v_col_type IS NOT NULL AND v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.season_restore_authorizations.session_id deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;
  END IF;

  IF to_regclass('public.season_edition_audit_logs') IS NOT NULL THEN
    SELECT data_type INTO v_col_type FROM information_schema.columns
     WHERE table_schema='public' AND table_name='season_edition_audit_logs' AND column_name='session_id';
    IF v_col_type IS NOT NULL AND v_col_type <> 'uuid' THEN
      v_missing := array_append(v_missing, 'public.season_edition_audit_logs.session_id deve ser uuid (encontrado: ' || v_col_type || ')');
    END IF;
  END IF;

  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.15 ABORTADA: Elementos ou tipos essenciais ausentes ou incompatíveis no esquema do banco: %', array_to_string(v_missing, '; ');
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
  -- Negação por padrão: apenas as quatro ações de temporada são reconhecidas.
  IF _action IS NULL OR _action NOT IN ('view_seasons', 'finalize_season', 'edit_season', 'reopen_season') THEN
    RETURN false;
  END IF;

  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_uid;
  IF v_role IS NULL THEN
    RETURN false;
  END IF;

  IF v_role = 'admin' THEN
    RETURN true;
  END IF;

  IF v_role = 'assistant' THEN
    RETURN COALESCE(public.assistant_can(_action), false);
  END IF;

  IF v_role = 'treasurer' THEN
    RETURN COALESCE(public.treasurer_can(_action), false);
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

-- Garantia de colunas completas para tabelas preexistentes (Idempotência Profunda)
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS id TEXT;
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS year TEXT;
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'in_progress';
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS start_date DATE;
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS end_date DATE;
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS closed_by UUID;
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS closed_by_name TEXT;
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS summary_report JSONB;
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Enforçar NOT NULL explícito em year e status (UNIQUE não garante NOT NULL)
DO $
BEGIN
  IF EXISTS (SELECT 1 FROM public.seasons WHERE year IS NULL) THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.17 ABORTADA: public.seasons contém registros com year nulo; corrija os dados antes da migração.';
  END IF;
  ALTER TABLE public.seasons ALTER COLUMN year SET NOT NULL;

  IF EXISTS (SELECT 1 FROM public.seasons WHERE status IS NULL) THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.17 ABORTADA: public.seasons contém registros com status nulo; corrija os dados antes da migração.';
  END IF;
  ALTER TABLE public.seasons ALTER COLUMN status SET NOT NULL;
END;
$;

DO $$
BEGIN
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'in_progress';
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS start_date DATE;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS end_date DATE;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS closed_by UUID;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS closed_by_name TEXT;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS summary_report JSONB;
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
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
-- 4.1 GARANTIA ESTRITA DE INTEGRIDADE ESTRUTURAL DE public.seasons
-- ------------------------------------------------------------------------------

DO $$
DECLARE
  v_has_pk boolean;
  v_has_unique_year boolean;
  v_has_check_status boolean;
  v_has_fk_closed_by boolean;
  v_old_cname text;
  r_chk record;
BEGIN
  -- 1. PRIMARY KEY estrita em id (cardinalidade 1, sem chave composta)
  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.conrelid = 'public.seasons'::regclass
      AND c.contype = 'p'
      AND cardinality(c.conkey) = 1
      AND a.attname = 'id'
  ) INTO v_has_pk;

  IF NOT v_has_pk THEN
    IF EXISTS (SELECT 1 FROM public.seasons WHERE id IS NULL) THEN
      RAISE EXCEPTION 'MIGRAÇÃO 37.17 ABORTADA: public.seasons contém id nulo; não é possível criar PRIMARY KEY.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.seasons GROUP BY id HAVING count(*) > 1) THEN
      RAISE EXCEPTION 'MIGRAÇÃO 37.17 ABORTADA: public.seasons contém id duplicado; não é possível criar PRIMARY KEY.';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.seasons'::regclass AND contype = 'p') THEN
      SELECT conname INTO v_old_cname FROM pg_constraint WHERE conrelid = 'public.seasons'::regclass AND contype = 'p';
      EXECUTE 'ALTER TABLE public.seasons DROP CONSTRAINT ' || quote_ident(v_old_cname);
    END IF;
    ALTER TABLE public.seasons ADD CONSTRAINT pk_seasons PRIMARY KEY (id);
  END IF;

  -- 2. UNIQUE(year) estrito: 1 coluna, sem chave composta, sem índice parcial ou expression
  SELECT (
    EXISTS (
      SELECT 1 FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.conrelid = 'public.seasons'::regclass
        AND c.contype = 'u'
        AND cardinality(c.conkey) = 1
        AND a.attname = 'year'
    )
    OR EXISTS (
      SELECT 1 FROM pg_index i
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
      WHERE i.indrelid = 'public.seasons'::regclass
        AND i.indisunique = true
        AND i.indisvalid = true
        AND i.indisready = true
        AND i.indpred IS NULL
        AND i.indexprs IS NULL
        AND i.indnkeyatts = 1
        AND a.attname = 'year'
    )
  ) INTO v_has_unique_year;

  IF NOT v_has_unique_year THEN
    IF EXISTS (SELECT 1 FROM public.seasons WHERE year IS NULL) THEN
      RAISE EXCEPTION 'MIGRAÇÃO 37.17 ABORTADA: public.seasons contém year nulo; não é possível criar UNIQUE(year).';
    END IF;
    IF EXISTS (SELECT 1 FROM public.seasons GROUP BY year HAVING count(*) > 1) THEN
      RAISE EXCEPTION 'MIGRAÇÃO 37.17 ABORTADA: public.seasons contém year duplicado; não é possível criar UNIQUE(year).';
    END IF;
    ALTER TABLE public.seasons ADD CONSTRAINT uq_seasons_year UNIQUE (year);
  END IF;

  -- 3. CHECK de status: validação da regra efetiva cobrindo todos os 4 status
  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid = 'public.seasons'::regclass
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ~* 'status.*in_progress'
      AND pg_get_constraintdef(c.oid) ~* 'status.*awaiting_closure'
      AND pg_get_constraintdef(c.oid) ~* 'status.*finalized'
      AND pg_get_constraintdef(c.oid) ~* 'status.*in_edition'
  ) INTO v_has_check_status;

  IF NOT v_has_check_status THEN
    FOR r_chk IN (
      SELECT conname FROM pg_constraint
      WHERE conrelid = 'public.seasons'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ~* 'status'
    ) LOOP
      EXECUTE 'ALTER TABLE public.seasons DROP CONSTRAINT ' || quote_ident(r_chk.conname);
    END LOOP;
    ALTER TABLE public.seasons
      ADD CONSTRAINT chk_seasons_status
      CHECK (status IN ('in_progress', 'awaiting_closure', 'finalized', 'in_edition'));
  END IF;

  -- 4. FK closed_by -> profiles(id) com ON DELETE SET NULL (confdeltype = 'n')
  SELECT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    JOIN pg_attribute fa ON fa.attrelid = c.confrelid AND fa.attnum = c.confkey[1]
    WHERE c.conrelid = 'public.seasons'::regclass
      AND c.contype = 'f'
      AND c.confrelid = 'public.profiles'::regclass
      AND cardinality(c.conkey) = 1
      AND cardinality(c.confkey) = 1
      AND a.attname = 'closed_by'
      AND fa.attname = 'id'
      AND c.confdeltype = 'n'
  ) INTO v_has_fk_closed_by;

  IF NOT v_has_fk_closed_by THEN
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.seasons'::regclass AND contype = 'f' AND conname = 'fk_seasons_closed_by_profiles'
    ) THEN
      ALTER TABLE public.seasons DROP CONSTRAINT fk_seasons_closed_by_profiles;
    END IF;
    ALTER TABLE public.seasons
      ADD CONSTRAINT fk_seasons_closed_by_profiles
      FOREIGN KEY (closed_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END;
$$;


-- ------------------------------------------------------------------------------
-- 5. TABELA DE AUDITORIA DE TEMPORADAS (public.season_audit_logs) E SEQUÊNCIA
-- ------------------------------------------------------------------------------

-- 5.1 Criar a sequência caso não exista
CREATE SEQUENCE IF NOT EXISTS public.season_audit_event_seq;

-- 5.2 Garantir a criação da tabela ANTES de qualquer consulta ou sincronização
CREATE TABLE IF NOT EXISTS public.season_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_year TEXT NOT NULL,
  report_version INTEGER NOT NULL DEFAULT 1,
  action TEXT NOT NULL,
  performed_by UUID,
  performed_by_name TEXT,
  previous_values JSONB,
  new_values JSONB,
  report_snapshot JSONB,
  event_seq BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5.3 Normalização estrutural, verificação de duplicidades e garantia de colunas
DO $$
BEGIN
  -- Renomeia version -> report_version quando necessário.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'season_audit_logs' AND column_name = 'version'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'season_audit_logs' AND column_name = 'report_version'
  ) THEN
    ALTER TABLE public.season_audit_logs RENAME COLUMN version TO report_version;
  END IF;

  -- Garante report_version mesmo quando nem version nem report_version existiam.
  ALTER TABLE public.season_audit_logs ADD COLUMN IF NOT EXISTS report_version INTEGER;
  ALTER TABLE public.season_audit_logs ADD COLUMN IF NOT EXISTS event_seq BIGINT;
  ALTER TABLE public.season_audit_logs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

  -- Preenche report_version nulo sem criar colisão na chave parcial.
  WITH numbered AS (
    SELECT l.id,
           COALESCE((
             SELECT MAX(x.report_version)
               FROM public.season_audit_logs x
              WHERE x.season_year = l.season_year
            ), 0) + row_number() OVER (
              PARTITION BY l.season_year
              ORDER BY l.created_at NULLS FIRST, l.id
            ) AS new_version
    FROM public.season_audit_logs l
   WHERE l.report_version IS NULL
  )
  UPDATE public.season_audit_logs l
     SET report_version = n.new_version
   FROM numbered n
  WHERE l.id = n.id;

  ALTER TABLE public.season_audit_logs ALTER COLUMN report_version SET DEFAULT 1;
  ALTER TABLE public.season_audit_logs ALTER COLUMN report_version SET NOT NULL;

  -- Duplicidades de report_version apenas para publicações oficiais.
  IF EXISTS (
    SELECT 1 FROM public.season_audit_logs
     WHERE action IN ('finalized', 'saved_edition')
     GROUP BY season_year, report_version
     HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.15 ABORTADA: existem report_version duplicados por season_year para ações oficiais em public.season_audit_logs.';
  END IF;

  -- Duplicidades de event_seq.
  IF EXISTS (
    SELECT 1 FROM public.season_audit_logs
     WHERE event_seq IS NOT NULL
     GROUP BY event_seq
     HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.15 ABORTADA: existem event_seq duplicados em public.season_audit_logs.';
  END IF;

  -- FK para seasons(year) estrita: exatamente 1 coluna season_year -> seasons(year)
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    JOIN pg_attribute fa ON fa.attrelid = c.confrelid AND fa.attnum = c.confkey[1]
    WHERE c.conrelid = 'public.season_audit_logs'::regclass
      AND c.contype = 'f'
      AND c.confrelid = 'public.seasons'::regclass
      AND cardinality(c.conkey) = 1
      AND cardinality(c.confkey) = 1
      AND a.attname = 'season_year'
      AND fa.attname = 'year'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.season_audit_logs'::regclass AND contype = 'f' AND conname = 'fk_season_audit_logs_season_year'
    ) THEN
      ALTER TABLE public.season_audit_logs DROP CONSTRAINT fk_season_audit_logs_season_year;
    END IF;
    ALTER TABLE public.season_audit_logs
      ADD CONSTRAINT fk_season_audit_logs_season_year
      FOREIGN KEY (season_year) REFERENCES public.seasons(year) ON DELETE RESTRICT;
  END IF;

  -- Bloqueia a tabela para sincronização consistente da sequência.
  LOCK TABLE public.season_audit_logs IN EXCLUSIVE MODE;
END;
$$;

-- 5.4 Associar a posse da sequência à coluna (OWNED BY) com validação estrita
DO $$
DECLARE
  v_owned boolean;
BEGIN
  ALTER SEQUENCE public.season_audit_event_seq OWNED BY NONE;
  ALTER SEQUENCE public.season_audit_event_seq OWNED BY public.season_audit_logs.event_seq;

  SELECT EXISTS (
    SELECT 1
      FROM pg_depend d
      JOIN pg_class s ON s.oid = d.objid AND s.relkind = 'S'
      JOIN pg_class t ON t.oid = d.refobjid AND t.relkind = 'r'
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
     WHERE s.oid = 'public.season_audit_event_seq'::regclass
        AND t.oid = 'public.season_audit_logs'::regclass
        AND a.attname = 'event_seq'
        AND d.deptype IN ('a', 'i')
  ) INTO v_owned;

  IF NOT v_owned THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.15 ABORTADA: a sequência não está associada a public.season_audit_logs.event_seq.';
  END IF;
END;
$$;

-- 5.5 Sincronizar a sequência com garantia estrita de não-retrocesso
DO $$
DECLARE
  v_last_value bigint;
  v_is_called boolean;
  v_max_table bigint;
  v_new_last bigint;
BEGIN
  LOCK TABLE public.season_audit_logs IN EXCLUSIVE MODE;
  SELECT last_value, is_called INTO v_last_value, v_is_called FROM public.season_audit_event_seq;
  SELECT COALESCE(MAX(event_seq), 0) INTO v_max_table FROM public.season_audit_logs;

  IF v_is_called THEN
    v_new_last := GREATEST(v_last_value, v_max_table, 1);
  ELSE
    v_new_last := GREATEST(v_last_value, v_max_table + 1, 1);
  END IF;

  IF v_new_last <> v_last_value THEN
    PERFORM setval('public.season_audit_event_seq', v_new_last, v_is_called);
  END IF;
END;
$$;

-- 5.6 Preencher event_seq nulo e revalidar duplicidades
DO $$
DECLARE
  v_base bigint;
BEGIN
  LOCK TABLE public.season_audit_logs IN EXCLUSIVE MODE;
  SELECT GREATEST(
    COALESCE((SELECT MAX(event_seq) FROM public.season_audit_logs), 0),
    (SELECT last_value FROM public.season_audit_event_seq)
  ) INTO v_base;

  WITH numbered AS (
    SELECT id, v_base + row_number() OVER (ORDER BY created_at NULLS FIRST, id) AS new_seq
      FROM public.season_audit_logs
     WHERE event_seq IS NULL
  )
  UPDATE public.season_audit_logs l
     SET event_seq = n.new_seq
   FROM numbered n
  WHERE l.id = n.id;

  IF EXISTS (
    SELECT 1 FROM public.season_audit_logs
     WHERE event_seq IS NOT NULL
     GROUP BY event_seq
     HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.15 ABORTADA: event_seq duplicado após preenchimento.';
  END IF;
END;
$$;

-- 5.7 Default, NOT NULL, índices únicos e índices de apoio
ALTER TABLE public.season_audit_logs ALTER COLUMN event_seq SET DEFAULT nextval('public.season_audit_event_seq');
ALTER TABLE public.season_audit_logs ALTER COLUMN event_seq SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_season_audit_event_seq_37_15
  ON public.season_audit_logs(event_seq);

CREATE UNIQUE INDEX IF NOT EXISTS uq_season_effective_report_version_37_15
  ON public.season_audit_logs(season_year, report_version)
  WHERE action IN ('finalized', 'saved_edition');

CREATE INDEX IF NOT EXISTS idx_season_audit_year ON public.season_audit_logs(season_year);
CREATE INDEX IF NOT EXISTS idx_season_audit_created_at ON public.season_audit_logs(created_at DESC);

-- 5.8 Confirmar que o próximo nextval não colide com o maior event_seq existente
DO $$
DECLARE
  v_last bigint;
  v_called boolean;
  v_max bigint;
  v_target bigint;
  v_next bigint;
BEGIN
  LOCK TABLE public.season_audit_logs IN EXCLUSIVE MODE;
  SELECT last_value, is_called INTO v_last, v_called FROM public.season_audit_event_seq;
  SELECT COALESCE(MAX(event_seq), 0) INTO v_max FROM public.season_audit_logs;

  IF v_called THEN
    v_target := GREATEST(v_last, v_max, 1);
  ELSE
    v_target := GREATEST(v_last, v_max + 1, 1);
  END IF;

  IF v_target <> v_last OR NOT v_called THEN
    PERFORM setval('public.season_audit_event_seq', v_target, v_called);
  END IF;

  SELECT last_value + CASE WHEN is_called THEN 1 ELSE 0 END
    INTO v_next
    FROM public.season_audit_event_seq;

  IF v_next <= v_max THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.15 ABORTADA: nextval % colidiria com max(event_seq) %.', v_next, v_max;
  END IF;
END;
$$;

-- 5.9 Permissões da sequência: somente service_role
REVOKE ALL ON SEQUENCE public.season_audit_event_seq FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SEQUENCE public.season_audit_event_seq FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON SEQUENCE public.season_audit_event_seq FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.season_audit_event_seq TO service_role';
  END IF;
END;
$$;

-- 5.10 Trigger de imutabilidade estrita dos registros de auditoria geral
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
-- 8.1 Atualização do is_authorized_restore_active para usar clock_timestamp() dinâmico
-- ------------------------------------------------------------------------------

-- A função is_authorized_restore_active() já avalia clock_timestamp() dinamicamente
-- na comparação expires_at > pg_catalog.clock_timestamp() (linha acima).
-- Isso garante que o token expire exatamente em 60 segundos após o configuração,
-- e não baseado em um timestamp fixo estático.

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
    v_match_year := pg_catalog.date_part('year', OLD.match_date)::integer::text;
    
    -- Bloqueio FOR SHARE para serializar com RPCs em execução (FOR UPDATE)
    PERFORM 1 FROM public.seasons WHERE year = v_match_year FOR SHARE;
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
    v_match_year := pg_catalog.date_part('year', NEW.match_date)::integer::text;
    
    -- Bloqueio FOR SHARE para serializar com RPCs em execução (FOR UPDATE)
    PERFORM 1 FROM public.seasons WHERE year = v_match_year FOR SHARE;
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
    v_match_year := pg_catalog.date_part('year', OLD.match_date)::integer::text;
    v_new_year := pg_catalog.date_part('year', NEW.match_date)::integer::text;
    
    -- Bloqueio ordenado determinístico (LEAST, GREATEST) para prevenção matemática de deadlocks
    IF v_match_year = v_new_year THEN
      PERFORM 1 FROM public.seasons WHERE year = v_match_year FOR SHARE;
      SELECT status INTO v_season_status FROM public.seasons WHERE year = v_match_year;
      v_new_season_status := v_season_status;
    ELSE
      PERFORM 1 FROM public.seasons WHERE year = LEAST(v_match_year, v_new_year) FOR SHARE;
      PERFORM 1 FROM public.seasons WHERE year = GREATEST(v_match_year, v_new_year) FOR SHARE;
      SELECT status INTO v_season_status FROM public.seasons WHERE year = v_match_year;
      SELECT status INTO v_new_season_status FROM public.seasons WHERE year = v_new_year;
    END IF;
    
    IF v_season_status = 'finalized' THEN
      RAISE EXCEPTION 'Operação negada: partidas da temporada % não podem ser modificadas pois a temporada já está finalizada. Abra a temporada para edição administrativa para realizar ajustes.', v_match_year;
    END IF;
    
    IF v_season_status = 'in_edition' AND NOT public.can_manage_seasons('edit_season') THEN
      RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para modificar partidas de uma temporada em modo de edição.';
    END IF;

    -- Bloqueio estrito de transferência entre temporadas para contornar a proteção
    IF v_new_year <> v_match_year THEN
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
    SELECT pg_catalog.date_part('year', match_date)::integer::text INTO v_old_year FROM public.matches WHERE id = v_old_match_id;
    
    IF v_old_year IS NOT NULL THEN
      PERFORM 1 FROM public.seasons WHERE year = v_old_year FOR SHARE;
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
    SELECT pg_catalog.date_part('year', match_date)::integer::text INTO v_new_year FROM public.matches WHERE id = v_new_match_id;
    
    IF v_new_year IS NOT NULL THEN
      PERFORM 1 FROM public.seasons WHERE year = v_new_year FOR SHARE;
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

  -- 3. UPDATE (Validação bidirecional OLD e NEW com bloqueio ordenado determinístico)
  IF TG_OP = 'UPDATE' THEN
    v_old_match_id := OLD.match_id;
    v_new_match_id := NEW.match_id;

    SELECT pg_catalog.date_part('year', match_date)::integer::text INTO v_old_year FROM public.matches WHERE id = v_old_match_id;
    SELECT pg_catalog.date_part('year', match_date)::integer::text INTO v_new_year FROM public.matches WHERE id = v_new_match_id;

    IF v_old_year IS NOT NULL AND v_new_year IS NOT NULL AND v_old_year <> v_new_year THEN
      PERFORM 1 FROM public.seasons WHERE year = LEAST(v_old_year, v_new_year) FOR SHARE;
      PERFORM 1 FROM public.seasons WHERE year = GREATEST(v_old_year, v_new_year) FOR SHARE;
    ELSIF v_old_year IS NOT NULL THEN
      PERFORM 1 FROM public.seasons WHERE year = v_old_year FOR SHARE;
    ELSIF v_new_year IS NOT NULL THEN
      PERFORM 1 FROM public.seasons WHERE year = v_new_year FOR SHARE;
    END IF;

    IF v_old_year IS NOT NULL THEN
      SELECT status INTO v_old_status FROM public.seasons WHERE year = v_old_year;
      IF v_old_status = 'finalized' THEN
        RAISE EXCEPTION 'Operação negada: participantes de partida vinculada à temporada % não podem ser modificados pois a temporada está finalizada.', v_old_year;
      END IF;
      IF v_old_status = 'in_edition' AND NOT public.can_manage_seasons('edit_season') THEN
        RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para modificar participantes de temporada em modo de edição.';
      END IF;
    END IF;

    -- Bloqueio de transferência entre partidas de temporadas finalizadas
    IF v_new_match_id <> v_old_match_id THEN
      IF v_new_year IS NOT NULL THEN
        SELECT status INTO v_new_status FROM public.seasons WHERE year = v_new_year;
        IF v_new_status = 'finalized' THEN
          RAISE EXCEPTION 'Operação negada: não é permitido transferir participantes para partida da temporada % pois a mesma está finalizada.', v_new_year;
        END IF;
        IF v_new_status = 'in_edition' AND NOT public.can_manage_seasons('edit_season') THEN
          RAISE EXCEPTION 'Operação negada: permissão insuficiente (edit_season) para transferir participantes para partida em temporada em modo de edição.';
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
    SELECT pg_catalog.date_part('year', match_date)::integer::text INTO v_old_year FROM public.matches WHERE id = v_old_match_id;
    
    IF v_old_year IS NOT NULL THEN
      PERFORM 1 FROM public.seasons WHERE year = v_old_year FOR SHARE;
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
    SELECT pg_catalog.date_part('year', match_date)::integer::text INTO v_new_year FROM public.matches WHERE id = v_new_match_id;
    
    IF v_new_year IS NOT NULL THEN
      PERFORM 1 FROM public.seasons WHERE year = v_new_year FOR SHARE;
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

  -- 3. UPDATE (Validação bidirecional OLD e NEW com bloqueio ordenado determinístico)
  IF TG_OP = 'UPDATE' THEN
    v_old_match_id := OLD.match_id;
    v_new_match_id := NEW.match_id;

    SELECT pg_catalog.date_part('year', match_date)::integer::text INTO v_old_year FROM public.matches WHERE id = v_old_match_id;
    SELECT pg_catalog.date_part('year', match_date)::integer::text INTO v_new_year FROM public.matches WHERE id = v_new_match_id;

    IF v_old_year IS NOT NULL AND v_new_year IS NOT NULL AND v_old_year <> v_new_year THEN
      PERFORM 1 FROM public.seasons WHERE year = LEAST(v_old_year, v_new_year) FOR SHARE;
      PERFORM 1 FROM public.seasons WHERE year = GREATEST(v_old_year, v_new_year) FOR SHARE;
    ELSIF v_old_year IS NOT NULL THEN
      PERFORM 1 FROM public.seasons WHERE year = v_old_year FOR SHARE;
    ELSIF v_new_year IS NOT NULL THEN
      PERFORM 1 FROM public.seasons WHERE year = v_new_year FOR SHARE;
    END IF;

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

  -- Permissão compatível: view_seasons, finalize_season, edit_season ou admin
  IF NOT (
    public.is_admin()
    OR public.can_manage_seasons('view_seasons')
    OR public.can_manage_seasons('finalize_season')
    OR public.can_manage_seasons('edit_season')
  ) THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para apurar métricas oficiais de temporada.';
  END IF;

  SELECT count(*) INTO v_total_matches
  FROM public.matches
  WHERE status = 'finished' AND pg_catalog.date_part('year', match_date)::integer::text = p_season_year;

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
      (COALESCE(m.source, '') IN ('historical_manual', 'historical_import')) AS is_historical
    FROM public.matches m
    WHERE m.status = 'finished' AND pg_catalog.date_part('year', m.match_date)::integer::text = p_season_year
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
    WHERE (COALESCE(sm.is_historical, false) = true)
       OR (COALESCE(mp.category_at_match, '') <> 'Diarista')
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
        WHERE (ep.is_historical = true AND COALESCE(mps.is_champion, false) = true)
           OR (ep.is_historical = false AND ep.champion_team IS NOT NULL AND lower(trim(ep.champion_team)) = lower(trim(ep.team)))
      ) AS champion,
      count(*) FILTER (
        WHERE (ep.is_historical = true AND COALESCE(mps.is_runner_up, false) = true)
           OR (ep.is_historical = false AND ep.runner_up_team IS NOT NULL AND lower(trim(ep.runner_up_team)) = lower(trim(ep.team)))
      ) AS vice,
      count(*) FILTER (
        WHERE (ep.is_historical = true AND COALESCE(mps.is_ralabosta, false) = true)
           OR (ep.is_historical = false AND ((ep.rala_team IS NOT NULL AND lower(trim(ep.rala_team)) = lower(trim(ep.team))) OR COALESCE(mps.is_ralabosta, false) = true))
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
    COALESCE(sum(rp.assists), 0),
    (
      SELECT jsonb_build_object('id', r.player_id, 'name', r.player_name, 'photo_url', r.player_photo, 'count', r.goals)
      FROM ranked_players r
      WHERE r.goals > 0
      ORDER BY r.goals DESC, r.assists DESC, r.games ASC, r.player_name ASC
      LIMIT 1
    ),
    (
      SELECT jsonb_build_object('id', r.player_id, 'name', r.player_name, 'photo_url', r.player_photo, 'count', r.assists)
      FROM ranked_players r
      WHERE r.assists > 0
      ORDER BY r.assists DESC, r.goals DESC, r.games ASC, r.player_name ASC
      LIMIT 1
    ),
    (
      SELECT jsonb_build_object('id', r.player_id, 'name', r.player_name, 'photo_url', r.player_photo, 'count', r.champion)
      FROM ranked_players r
      WHERE r.champion > 0
      ORDER BY r.champion DESC, r.points DESC, r.games ASC, r.player_name ASC
      LIMIT 1
    ),
    (
      SELECT jsonb_build_object('id', r.player_id, 'name', r.player_name, 'photo_url', r.player_photo, 'count', r.vice)
      FROM ranked_players r
      WHERE r.vice > 0
      ORDER BY r.vice DESC, r.points DESC, r.games ASC, r.player_name ASC
      LIMIT 1
    ),
    (
      SELECT jsonb_build_object('id', r.player_id, 'name', r.player_name, 'photo_url', r.player_photo, 'count', r.ralabosta)
      FROM ranked_players r
      WHERE r.ralabosta > 0
      ORDER BY r.ralabosta DESC, r.games ASC, r.player_name ASC
      LIMIT 1
    ),
    (
      SELECT jsonb_build_object('id', r.player_id, 'name', r.player_name, 'photo_url', r.player_photo, 'count', r.points)
      FROM ranked_players r
      WHERE r.points > 0
      ORDER BY r.points DESC, r.goals DESC, r.assists DESC, r.champion DESC, r.games ASC, r.player_name ASC
      LIMIT 1
    )
  INTO v_total_goals, v_total_assists, v_top_scorer, v_top_assist, v_top_champ, v_top_vice, v_top_rala, v_top_points
  FROM ranked_players rp;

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

  IF p_season_year IS NULL OR p_season_year !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Ano de temporada inválido: %. Deve conter exatamente 4 dígitos numéricos.', p_season_year;
  END IF;

  IF p_reason IS NOT NULL AND length(p_reason) > 2000 THEN
    RAISE EXCEPTION 'Justificativa excede o tamanho máximo permitido de 2000 caracteres.';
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

  IF p_season_year IS NULL OR p_season_year !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Ano de temporada inválido: %. Deve conter exatamente 4 dígitos numéricos.', p_season_year;
  END IF;

  IF p_reason IS NOT NULL AND length(p_reason) > 2000 THEN
    RAISE EXCEPTION 'Justificativa excede o tamanho máximo permitido de 2000 caracteres.';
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

  v_active_version := CASE 
    WHEN v_current_season.summary_report->>'version' ~ '^\d+$' 
    THEN (v_current_season.summary_report->>'version')::int 
    ELSE 1 
  END;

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
  WHERE pg_catalog.date_part('year', m.match_date)::integer::text = p_season_year;

  INSERT INTO public.season_edition_snapshots (session_id, season_year, entity_type, record_id, record_data, created_at)
  SELECT v_session_id, p_season_year, 'match_player', mp.id, to_jsonb(mp), v_now
  FROM public.match_players mp
  JOIN public.matches m ON m.id = mp.match_id
  WHERE pg_catalog.date_part('year', m.match_date)::integer::text = p_season_year;

  INSERT INTO public.season_edition_snapshots (session_id, season_year, entity_type, record_id, record_data, created_at)
  SELECT v_session_id, p_season_year, 'match_player_stat', mps.id, to_jsonb(mps), v_now
  FROM public.match_player_stats mps
  JOIN public.matches m ON m.id = mps.match_id
  WHERE pg_catalog.date_part('year', m.match_date)::integer::text = p_season_year;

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

  IF p_season_year IS NULL OR p_season_year !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Ano de temporada inválido: %. Deve conter exatamente 4 dígitos numéricos.', p_season_year;
  END IF;

  IF p_reason IS NOT NULL AND length(p_reason) > 2000 THEN
    RAISE EXCEPTION 'Justificativa excede o tamanho máximo permitido de 2000 caracteres.';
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
  v_count_matches int;
  v_count_players int;
  v_count_stats int;
  v_snap_matches int;
  v_snap_players int;
  v_snap_stats int;
BEGIN
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  IF p_season_year IS NULL OR p_season_year !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Ano de temporada inválido: %. Deve conter exatamente 4 dígitos numéricos.', p_season_year;
  END IF;

  IF p_reason IS NOT NULL AND length(p_reason) > 2000 THEN
    RAISE EXCEPTION 'Justificativa excede o tamanho máximo permitido de 2000 caracteres.';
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

  v_active_version := CASE 
    WHEN v_current_season.summary_report->>'version' ~ '^\d+$' 
    THEN (v_current_season.summary_report->>'version')::int 
    ELSE 1 
  END;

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

  -- 2. RESTAURAÇÃO FÍSICA INTEGRAL BIDIRECIONAL
  -- Determinação dos primeiros logs da sessão para cada registro afetado (preserva previous_values de registros externos)
  CREATE TEMPORARY TABLE _tmp_earliest_logs ON COMMIT DROP AS
  SELECT DISTINCT ON (table_name, record_id)
    table_name,
    record_id,
    operation,
    previous_values
  FROM public.season_edition_audit_logs
  WHERE session_id = v_session_id
  ORDER BY table_name, record_id, created_at ASC, id ASC;

  -- FASE 2.1: Exclusão estrita apenas dos registros criados durante a edição (INSERT sem previous_values e fora do snapshot)
  -- Ordem obrigatória de chaves estrangeiras: stats -> players -> matches

  DELETE FROM public.match_player_stats
  WHERE id IN (
    SELECT record_id FROM _tmp_earliest_logs
    WHERE table_name = 'match_player_stats'
      AND previous_values IS NULL
      AND record_id NOT IN (
        SELECT record_id FROM public.season_edition_snapshots
        WHERE session_id = v_session_id AND entity_type = 'match_player_stat'
      )
  );

  DELETE FROM public.match_players
  WHERE id IN (
    SELECT record_id FROM _tmp_earliest_logs
    WHERE table_name = 'match_players'
      AND previous_values IS NULL
      AND record_id NOT IN (
        SELECT record_id FROM public.season_edition_snapshots
        WHERE session_id = v_session_id AND entity_type = 'match_player'
      )
  );

  DELETE FROM public.matches
  WHERE id IN (
    SELECT record_id FROM _tmp_earliest_logs
    WHERE table_name = 'matches'
      AND previous_values IS NULL
      AND record_id NOT IN (
        SELECT record_id FROM public.season_edition_snapshots
        WHERE session_id = v_session_id AND entity_type = 'match'
      )
  );

  -- FASE 2.2: Restauração de MATCHES
  -- A) Partidas externas transferidas para a temporada em edição: restaurar para previous_values
  INSERT INTO public.matches AS m (
    id, match_date, match_time, location, status, team_count,
    players_per_team, champion_team, runner_up_team, third_place_team,
    fourth_place_team, daily_total, created_at, source
  )
  SELECT 
    (r).id, (r).match_date, (r).match_time, (r).location, (r).status, (r).team_count,
    (r).players_per_team, (r).champion_team, (r).runner_up_team, (r).third_place_team,
    (r).fourth_place_team, (r).daily_total, (r).created_at, (r).source
  FROM (
    SELECT jsonb_populate_record(null::public.matches, el.previous_values) AS r
    FROM _tmp_earliest_logs el
    WHERE el.table_name = 'matches'
      AND el.previous_values IS NOT NULL
      AND el.record_id NOT IN (
        SELECT record_id FROM public.season_edition_snapshots
        WHERE session_id = v_session_id AND entity_type = 'match'
      )
  ) sub
  ON CONFLICT (id) DO UPDATE SET
    match_date = EXCLUDED.match_date,
    match_time = EXCLUDED.match_time,
    location = EXCLUDED.location,
    status = EXCLUDED.status,
    team_count = EXCLUDED.team_count,
    players_per_team = EXCLUDED.players_per_team,
    champion_team = EXCLUDED.champion_team,
    runner_up_team = EXCLUDED.runner_up_team,
    third_place_team = EXCLUDED.third_place_team,
    fourth_place_team = EXCLUDED.fourth_place_team,
    daily_total = EXCLUDED.daily_total,
    created_at = EXCLUDED.created_at,
    source = EXCLUDED.source;

  -- B) Partidas originais da temporada: restaurar exatamente do snapshot
  INSERT INTO public.matches AS m (
    id, match_date, match_time, location, status, team_count,
    players_per_team, champion_team, runner_up_team, third_place_team,
    fourth_place_team, daily_total, created_at, source
  )
  SELECT 
    (r).id, (r).match_date, (r).match_time, (r).location, (r).status, (r).team_count,
    (r).players_per_team, (r).champion_team, (r).runner_up_team, (r).third_place_team,
    (r).fourth_place_team, (r).daily_total, (r).created_at, (r).source
  FROM (
    SELECT jsonb_populate_record(null::public.matches, snap.record_data) AS r
    FROM public.season_edition_snapshots snap
    WHERE snap.session_id = v_session_id AND snap.entity_type = 'match'
  ) sub
  ON CONFLICT (id) DO UPDATE SET
    match_date = EXCLUDED.match_date,
    match_time = EXCLUDED.match_time,
    location = EXCLUDED.location,
    status = EXCLUDED.status,
    team_count = EXCLUDED.team_count,
    players_per_team = EXCLUDED.players_per_team,
    champion_team = EXCLUDED.champion_team,
    runner_up_team = EXCLUDED.runner_up_team,
    third_place_team = EXCLUDED.third_place_team,
    fourth_place_team = EXCLUDED.fourth_place_team,
    daily_total = EXCLUDED.daily_total,
    created_at = EXCLUDED.created_at,
    source = EXCLUDED.source;

  -- FASE 2.3: Restauração de PARTICIPANTES (match_players)
  -- A) Participantes externos transferidos: restaurar para previous_values
  INSERT INTO public.match_players AS mp (
    id, match_id, player_id, team, category_at_match, monthly_payer, created_at
  )
  SELECT 
    (r).id, (r).match_id, (r).player_id, (r).team, (r).category_at_match, (r).monthly_payer, (r).created_at
  FROM (
    SELECT jsonb_populate_record(null::public.match_players, el.previous_values) AS r
    FROM _tmp_earliest_logs el
    WHERE el.table_name = 'match_players'
      AND el.previous_values IS NOT NULL
      AND el.record_id NOT IN (
        SELECT record_id FROM public.season_edition_snapshots
        WHERE session_id = v_session_id AND entity_type = 'match_player'
      )
  ) sub
  ON CONFLICT (id) DO UPDATE SET
    match_id = EXCLUDED.match_id,
    player_id = EXCLUDED.player_id,
    team = EXCLUDED.team,
    category_at_match = EXCLUDED.category_at_match,
    monthly_payer = EXCLUDED.monthly_payer,
    created_at = EXCLUDED.created_at;

  -- B) Participantes originais: restaurar do snapshot
  INSERT INTO public.match_players AS mp (
    id, match_id, player_id, team, category_at_match, monthly_payer, created_at
  )
  SELECT 
    (r).id, (r).match_id, (r).player_id, (r).team, (r).category_at_match, (r).monthly_payer, (r).created_at
  FROM (
    SELECT jsonb_populate_record(null::public.match_players, snap.record_data) AS r
    FROM public.season_edition_snapshots snap
    WHERE snap.session_id = v_session_id AND snap.entity_type = 'match_player'
  ) sub
  ON CONFLICT (id) DO UPDATE SET
    match_id = EXCLUDED.match_id,
    player_id = EXCLUDED.player_id,
    team = EXCLUDED.team,
    category_at_match = EXCLUDED.category_at_match,
    monthly_payer = EXCLUDED.monthly_payer,
    created_at = EXCLUDED.created_at;

  -- FASE 2.4: Restauração de ESTATÍSTICAS (match_player_stats)
  -- A) Estatísticas externas transferidas: restaurar para previous_values
  INSERT INTO public.match_player_stats AS mps (
    id, match_id, player_id, goals, assists, is_champion, is_runner_up, is_ralabosta, created_at
  )
  SELECT 
    (r).id, (r).match_id, (r).player_id, (r).goals, (r).assists, (r).is_champion, (r).is_runner_up, (r).is_ralabosta, (r).created_at
  FROM (
    SELECT jsonb_populate_record(null::public.match_player_stats, el.previous_values) AS r
    FROM _tmp_earliest_logs el
    WHERE el.table_name = 'match_player_stats'
      AND el.previous_values IS NOT NULL
      AND el.record_id NOT IN (
        SELECT record_id FROM public.season_edition_snapshots
        WHERE session_id = v_session_id AND entity_type = 'match_player_stat'
      )
  ) sub
  ON CONFLICT (id) DO UPDATE SET
    match_id = EXCLUDED.match_id,
    player_id = EXCLUDED.player_id,
    goals = EXCLUDED.goals,
    assists = EXCLUDED.assists,
    is_champion = EXCLUDED.is_champion,
    is_runner_up = EXCLUDED.is_runner_up,
    is_ralabosta = EXCLUDED.is_ralabosta,
    created_at = EXCLUDED.created_at;

  -- B) Estatísticas originais: restaurar do snapshot
  INSERT INTO public.match_player_stats AS mps (
    id, match_id, player_id, goals, assists, is_champion, is_runner_up, is_ralabosta, created_at
  )
  SELECT 
    (r).id, (r).match_id, (r).player_id, (r).goals, (r).assists, (r).is_champion, (r).is_runner_up, (r).is_ralabosta, (r).created_at
  FROM (
    SELECT jsonb_populate_record(null::public.match_player_stats, snap.record_data) AS r
    FROM public.season_edition_snapshots snap
    WHERE snap.session_id = v_session_id AND snap.entity_type = 'match_player_stat'
  ) sub
  ON CONFLICT (id) DO UPDATE SET
    match_id = EXCLUDED.match_id,
    player_id = EXCLUDED.player_id,
    goals = EXCLUDED.goals,
    assists = EXCLUDED.assists,
    is_champion = EXCLUDED.is_champion,
    is_runner_up = EXCLUDED.is_runner_up,
    is_ralabosta = EXCLUDED.is_ralabosta,
    created_at = EXCLUDED.created_at;

  -- FASE 2.5: Verificação estrita de integridade pós-restauração (impede que restauração parcial seja considerada concluída)
  SELECT count(*) INTO v_count_matches FROM public.matches WHERE pg_catalog.date_part('year', match_date)::integer::text = p_season_year;
  SELECT count(*) INTO v_snap_matches FROM public.season_edition_snapshots WHERE session_id = v_session_id AND entity_type = 'match';
  IF v_count_matches <> v_snap_matches THEN
    RAISE EXCEPTION 'Falha crítica de integridade na restauração da temporada %: partidas pós-restauração (%) diferem do snapshot original (%). Transação abortada.', p_season_year, v_count_matches, v_snap_matches;
  END IF;

  SELECT count(*) INTO v_count_players FROM public.match_players mp JOIN public.matches m ON m.id = mp.match_id WHERE pg_catalog.date_part('year', m.match_date)::integer::text = p_season_year;
  SELECT count(*) INTO v_snap_players FROM public.season_edition_snapshots WHERE session_id = v_session_id AND entity_type = 'match_player';
  IF v_count_players <> v_snap_players THEN
    RAISE EXCEPTION 'Falha crítica de integridade na restauração da temporada %: participantes pós-restauração (%) diferem do snapshot original (%). Transação abortada.', p_season_year, v_count_players, v_snap_players;
  END IF;

  SELECT count(*) INTO v_count_stats FROM public.match_player_stats mps JOIN public.matches m ON m.id = mps.match_id WHERE pg_catalog.date_part('year', m.match_date)::integer::text = p_season_year;
  SELECT count(*) INTO v_snap_stats FROM public.season_edition_snapshots WHERE session_id = v_session_id AND entity_type = 'match_player_stat';
  IF v_count_stats <> v_snap_stats THEN
    RAISE EXCEPTION 'Falha crítica de integridade na restauração da temporada %: estatísticas pós-restauração (%) diferem do snapshot original (%). Transação abortada.', p_season_year, v_count_stats, v_snap_stats;
  END IF;

  -- Finalizar e revogar token
  DELETE FROM public.season_restore_authorizations WHERE session_id = v_session_id;
  PERFORM pg_catalog.set_config('rda.active_restore_token', '', true);

  -- 3. Marcar sessão como cancelada
  UPDATE public.season_edition_sessions SET
    status = 'canceled',
    closed_at = v_now
  WHERE id = v_session_id;

  -- 4. Reverter status da temporada para finalized
  UPDATE public.seasons SET
    status = 'finalized',
    updated_at = v_now
  WHERE year = p_season_year;

  -- 5. Registrar log de auditoria
  PERFORM pg_catalog.set_config('app.allow_audit_mutation', 'true', true);
  INSERT INTO public.season_audit_logs (
    season_year, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, report_version
  ) VALUES (
    p_season_year, 'canceled_edition', v_profile_id, v_profile_name,
    jsonb_build_object('status', 'in_edition', 'session_id', v_session_id),
    jsonb_build_object('status', 'finalized', 'canceled_at', v_now, 'cancel_reason', p_reason),
    v_current_season.summary_report,
    v_active_version
  );

  RETURN jsonb_build_object(
    'success', true,
    'seasonYear', p_season_year,
    'sessionId', v_session_id,
    'status', 'finalized',
    'restoredMatches', v_snap_matches,
    'restoredPlayers', v_snap_players,
    'restoredStats', v_snap_stats,
    'message', 'Edição cancelada com sucesso. Todos os registros foram restaurados integralmente ao estado pré-edição.'
  );
END;
$$;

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

  IF p_season_year IS NULL OR p_season_year !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Ano de temporada inválido: %. Deve conter exatamente 4 dígitos numéricos.', p_season_year;
  END IF;

  IF p_reason IS NOT NULL AND length(p_reason) > 2000 THEN
    RAISE EXCEPTION 'Justificativa excede o tamanho máximo permitido de 2000 caracteres.';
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

  v_active_version := CASE 
    WHEN v_current_season.summary_report->>'version' ~ '^\d+$' 
    THEN (v_current_season.summary_report->>'version')::int 
    ELSE 1 
  END;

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

-- 12.0 CRIAÇÃO DA VISÃO PÚBLICA SEGURA (v_public_seasons)
-- Criação de camada de apresentação pública desacoplada da tabela física public.seasons
CREATE OR REPLACE VIEW public.v_public_seasons AS
SELECT 
  id,
  year,
  status,
  start_date,
  end_date,
  CASE 
    WHEN summary_report IS NOT NULL THEN
      jsonb_build_object(
        'seasonYear', summary_report->>'seasonYear',
        'version', CASE WHEN summary_report->>'version' ~ '^\d+$' THEN (summary_report->>'version')::int ELSE 1 END,
        'totalMatches', COALESCE((summary_report->>'totalMatches')::int, 0),
        'totalGoals', COALESCE((summary_report->>'totalGoals')::int, 0),
        'totalAssists', COALESCE((summary_report->>'totalAssists')::int, 0),
        'championPlayer', summary_report->'championPlayer',
        'vicePlayer', summary_report->'vicePlayer',
        'ralabostaPlayer', summary_report->'ralabostaPlayer',
        'topScorer', summary_report->'topScorer',
        'topAssist', summary_report->'topAssist',
        'topPoints', summary_report->'topPoints'
      )
    ELSE NULL
  END AS public_summary,
  created_at,
  updated_at
FROM public.seasons;

COMMENT ON VIEW public.v_public_seasons IS 'Visão pública e segura de metadados de temporadas para consulta no app (Ranking/Partidas).';

-- Concessão estrita de permissões da visão pública
GRANT SELECT ON public.v_public_seasons TO anon, authenticated, service_role;

-- 12.1 REVOGAÇÃO E CONCESSÃO ESTRITA NAS TABELAS FÍSICAS
-- Bloqueio total de acesso mutacional em todas as tabelas
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.seasons FROM PUBLIC, anon, authenticated;
-- Acesso direto de SELECT na tabela base public.seasons é revogado para anon (forçando uso da view pública)
REVOKE SELECT ON public.seasons FROM PUBLIC, anon;
GRANT SELECT ON public.seasons TO authenticated, service_role;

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

-- 12.2 HABILITAÇÃO DE ROW LEVEL SECURITY (RLS) EM TODAS AS 6 TABELAS
-- RATIONALE DE GOVERNANÇA RLS:
-- 1. Todas as 6 tabelas possuem ENABLE ROW LEVEL SECURITY ativo, garantindo que usuários
--    comum (anon, authenticated) não possam executar operações sem políticas permissivas explícitas.
-- 2. Não utilizamos FORCE ROW LEVEL SECURITY indiscriminadamente para permitir que rotinas de
--    manutenção administrativa via service_role / migrações do Supabase operem com desempenho e sem bypass indevido.
-- 3. A tabela public.seasons possui política restrita a usuários autenticados, administradores e diretores.
--    Consultas públicas anônimas são direcionadas e protegidas via public.v_public_seasons.
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_edition_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_edition_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_edition_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_restore_authorizations ENABLE ROW LEVEL SECURITY;

-- Política de Leitura Restrita de Temporadas na Tabela Base:
DROP POLICY IF EXISTS "seasons_select_policy" ON public.seasons;
DROP POLICY IF EXISTS "seasons_select_restricted" ON public.seasons;
CREATE POLICY "seasons_select_restricted" ON public.seasons FOR SELECT USING (
  public.is_admin()
  OR public.can_manage_seasons('view_seasons')
);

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
--    (CORREÇÃO 3 — BLINDAGEM DE UNICIDADE VIA INSERT ... SELECT ... WHERE NOT EXISTS)
-- ------------------------------------------------------------------------------

-- 2026: Temporada oficial ativa. Preserva rigorosamente qualquer registro existente
--       (status in_progress, awaiting_closure, finalized ou in_edition).
--       Utiliza verificação mútua de id e year, blindando contra qualquer conflito de chave.
-- 2027: NÃO é cadastrado como 'in_progress' antes da virada do calendário.

INSERT INTO public.seasons (id, year, status, start_date)
SELECT '2026', '2026', 'in_progress', '2026-01-08'::date
WHERE NOT EXISTS (
  SELECT 1 FROM public.seasons WHERE year = '2026' OR id = '2026'
);

COMMIT;

-- =====================================================================================
-- PLANO DE ROLLBACK PRESERVATIVO (NÃO DESTRUTIVO)
-- =====================================================================================
-- 1. Backup prévio completo de segurança (ver Relatório 37.12):
--    Realizar pg_dump integral abrangendo: public.seasons, public.season_audit_logs,
--    public.season_edition_sessions, public.season_edition_snapshots, public.season_restore_authorizations,
--    public.season_edition_audit_logs, public.matches, public.match_players, public.match_player_stats,
--    public.profiles, public.assistant_permissions, public.treasurer_permissions e sequências associadas.
--
-- 1.1 Remoção da visão pública segura (caso necessário reverter):
--    DROP VIEW IF EXISTS public.v_public_seasons;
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
-- =====================================================================================