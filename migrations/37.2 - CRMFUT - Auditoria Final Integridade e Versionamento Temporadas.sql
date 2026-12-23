-- ==============================================================================
-- 37.2 - CRMFUT - Auditoria Final Integridade e Versionamento Temporadas.sql
-- ==============================================================================
-- Projeto: RDA — Racha dos Amigos
-- Banco Oficial: Supabase — projeto bdpocxppyoavqbpcmfdb
-- Versão: 37.2 (Definitiva — Desacoplamento de Versão, Blindagem de RPCs, RLS Estrito,
--               Imutabilidade sem DELETE, Idempotência e Proteção de Partidas)
--
-- ATENÇÃO: NÃO EXECUTAR DIRETAMENTE EM PRODUÇÃO SEM AUTORIZAÇÃO EXPRESSA DO USUÁRIO.
-- ==============================================================================
-- OBJETIVOS DESTA VERSÃO (AÇÃO 37.2):
-- 1. Separar versionamento do relatório (report_version) do sequenciador de eventos (event_seq).
--    Permitir múltiplos eventos (opened_edition, canceled_edition, reopened) na mesma versão.
--    Garantir unicidade apenas para publicações efetivas (finalized, saved_edition).
-- 2. Restringir updates de temporadas exclusivamente às RPCs (REVOKE UPDATE direta de clients).
-- 3. Proibir e remover DELETE de temporadas: o histórico é perpétuo; correções via edição.
-- 4. Migração segura e idempotente com ALTER TABLE para bancos sem tabela ou com SQL 37/37.1 prévio.
-- 5. Validar colunas reais de public.profiles (id, name, role).
-- 6. Proteger partidas históricas: trigger em public.matches bloqueia alterações se a temporada estiver finalizada.
-- 7. Blindar SECURITY DEFINER (search_path='', validação auth.uid(), REVOKE anon/PUBLIC).
-- 8. Rollback seguro com preservação prévia de dados em tabelas de arquivo permanente.
-- 9. Preservação integral dos dados esportivos (matches, stats) e financeiros (caixa desde 01/09/2026).
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 0. VALIDAÇÃO ATÔMICA DE PRÉ-CONDIÇÕES E COLUNAS REAIS DE public.profiles
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_missing text[] := ARRAY[]::text[];
BEGIN
  -- 0.1 Verificar existência de public.profiles e colunas reais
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

  -- 0.2 Verificar tabelas de permissões existentes
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'assistant_permissions') THEN
    v_missing := array_append(v_missing, 'tabela public.assistant_permissions');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'treasurer_permissions') THEN
    v_missing := array_append(v_missing, 'tabela public.treasurer_permissions');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'matches') THEN
    v_missing := array_append(v_missing, 'tabela public.matches');
  END IF;

  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.2 ABORTADA: Elementos essenciais ausentes: %', array_to_string(v_missing, '; ');
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. EXTENSÃO DA MATRIZ DE AUTORIZAÇÃO: 4 PERMISSÕES INDEPENDENTES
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
-- 2. FUNÇÃO CENTRALIZADA DE AUTORIZAÇÃO PARA TEMPORADAS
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

  -- Administrador possui acesso irrestrito
  IF v_role = 'admin' THEN
    RETURN true;
  END IF;

  -- Assistente delegado
  IF v_role = 'assistant' THEN
    RETURN public.assistant_can(_action);
  END IF;

  -- Tesoureiro delegado
  IF v_role = 'treasurer' THEN
    RETURN public.treasurer_can(_action);
  END IF;

  -- Demais perfis (visitante)
  IF _action = 'view_seasons' THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_manage_seasons(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_seasons(text) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 3. TABELA DE TEMPORADAS (public.seasons) — MIGRAÇÃO SEGURA E IDEMPOTENTE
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

-- Garantir FK canônica para public.profiles(id)
DO $$
BEGIN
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
-- 4. TABELA DE AUDITORIA (public.season_audit_logs) COM SEPARAÇÃO DE VERSÃO E EVENTOS
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.season_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_year TEXT NOT NULL,
  event_seq BIGSERIAL,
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

-- Adequação de colunas e constraints existentes (idempotência para banco com SQL 37 prévio)
DO $$
BEGIN
  -- Se existia 'version' mas não 'report_version', renomeia
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'season_audit_logs' AND column_name = 'version'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'season_audit_logs' AND column_name = 'report_version'
  ) THEN
    ALTER TABLE public.season_audit_logs RENAME COLUMN version TO report_version;
  END IF;

  -- Se não possui event_seq, adiciona
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'season_audit_logs' AND column_name = 'event_seq'
  ) THEN
    ALTER TABLE public.season_audit_logs ADD COLUMN event_seq BIGSERIAL;
  END IF;

  -- Remover constraint antiga que conflitava múltiplos eventos na mesma versão
  ALTER TABLE public.season_audit_logs DROP CONSTRAINT IF EXISTS uq_season_audit_year_version;

  -- Garantir FK canônica para seasons(year)
  ALTER TABLE public.season_audit_logs DROP CONSTRAINT IF EXISTS season_audit_logs_season_year_fkey;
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
$$;

-- Índice de unicidade estrito para publicação efetiva de relatórios (sem conflito para eventos intermediários)
DROP INDEX IF EXISTS idx_uq_season_effective_report_version;
CREATE UNIQUE INDEX IF NOT EXISTS idx_uq_season_effective_report_version
  ON public.season_audit_logs(season_year, report_version)
  WHERE action IN ('finalized', 'saved_edition');

CREATE INDEX IF NOT EXISTS idx_season_audit_year ON public.season_audit_logs(season_year);
CREATE INDEX IF NOT EXISTS idx_season_audit_created_at ON public.season_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_season_audit_event_seq ON public.season_audit_logs(event_seq DESC);

-- Trigger de imutabilidade estrita dos registros de auditoria
CREATE OR REPLACE FUNCTION public.prevent_season_audit_logs_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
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
  BEFORE UPDATE OR DELETE ON public.season_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_season_audit_logs_mutation();

-- ------------------------------------------------------------------------------
-- 5. BLINDAGEM DE PRIVILÉGIOS (ACL) E ROW LEVEL SECURITY (RLS)
-- ------------------------------------------------------------------------------

-- 5.1 Privilégios em public.seasons:
-- Clientes REST podem apenas ler (SELECT). Alterações ocorrem EXCLUSIVAMENTE via RPCs.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.seasons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.seasons TO anon, authenticated, service_role;

-- 5.2 Privilégios em public.season_audit_logs:
-- Leitura restrita a usuários autorizados via RLS. Escrita exclusiva via RPCs.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.season_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.season_audit_logs TO authenticated, service_role;

ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_audit_logs ENABLE ROW LEVEL SECURITY;

-- Políticas em seasons
DROP POLICY IF EXISTS "seasons_select_policy" ON public.seasons;
CREATE POLICY "seasons_select_policy" ON public.seasons FOR SELECT USING (true);

-- Nenhuma política de INSERT, UPDATE ou DELETE direta para clients REST.
DROP POLICY IF EXISTS "seasons_insert_policy" ON public.seasons;
DROP POLICY IF EXISTS "seasons_update_policy" ON public.seasons;
DROP POLICY IF EXISTS "seasons_delete_policy" ON public.seasons;

-- Políticas em season_audit_logs (proteção estrita contra leitura pública de auditoria)
DROP POLICY IF EXISTS "season_audit_select_restricted" ON public.season_audit_logs;
CREATE POLICY "season_audit_select_restricted" ON public.season_audit_logs FOR SELECT USING (
  public.is_admin()
  OR public.can_manage_seasons('finalize_season')
  OR public.can_manage_seasons('edit_season')
  OR public.can_manage_seasons('reopen_season')
);

DROP POLICY IF EXISTS "season_audit_insert_restricted" ON public.season_audit_logs;

-- ------------------------------------------------------------------------------
-- 6. PROTEÇÃO CONTRA EXCLUSÃO DE TEMPORADAS (HISTÓRICO PERMANENTE)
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
-- 7. PROTEÇÃO DE PARTIDAS HISTÓRICAS PERTENCENTES A TEMPORADAS FINALIZADAS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_match_season_modifiable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_match_year text;
  v_season_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_match_year := pg_catalog.extract(year FROM OLD.match_date)::text;
  ELSE
    v_match_year := pg_catalog.extract(year FROM NEW.match_date)::text;
  END IF;

  SELECT status INTO v_season_status
  FROM public.seasons
  WHERE year = v_match_year;

  IF v_season_status = 'finalized' THEN
    RAISE EXCEPTION 'Operação negada: partidas da temporada % não podem ser modificadas pois a temporada já está finalizada. Abra a temporada para edição administrativa para realizar ajustes.', v_match_year;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_finalized_matches ON public.matches;
CREATE TRIGGER trg_protect_finalized_matches
  BEFORE INSERT OR UPDATE OR DELETE ON public.matches
  FOR EACH ROW
  EXECUTE FUNCTION public.check_match_season_modifiable();

-- ------------------------------------------------------------------------------
-- 8. TRANSAÇÕES ATÔMICAS VIA RPC (FINALIZAR, EDITAR, SALVAR, CANCELAR E REABRIR)
-- ------------------------------------------------------------------------------

-- 8.1 RPC: FINALIZAR TEMPORADA
CREATE OR REPLACE FUNCTION public.rpc_finalize_season(
  p_season_year text,
  p_summary_report jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_user_name text;
  v_current_season record;
  v_report_version int := 1;
  v_now timestamptz := now();
  v_enriched_report jsonb;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  IF NOT public.can_manage_seasons('finalize_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para finalizar temporada.';
  END IF;

  SELECT id, name INTO v_uid, v_user_name FROM public.profiles WHERE id = v_uid;
  v_user_name := COALESCE(v_user_name, 'Administrador RDA');

  -- Bloqueio pessimista de concorrência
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

  -- Versão do relatório: incrementa a partir de relatórios efetivos publicados anteriormente
  SELECT COALESCE(MAX(report_version), 0) + 1 INTO v_report_version
  FROM public.season_audit_logs
  WHERE season_year = p_season_year AND action IN ('finalized', 'saved_edition');

  v_enriched_report := p_summary_report || jsonb_build_object(
    'version', v_report_version,
    'closedAt', v_now,
    'closedByName', v_user_name
  );

  -- 1. Atualizar temporada
  UPDATE public.seasons SET
    status = 'finalized',
    closed_at = v_now,
    closed_by = v_uid,
    closed_by_name = v_user_name,
    summary_report = v_enriched_report,
    updated_at = v_now
  WHERE year = p_season_year;

  -- 2. Gravar auditoria atômica (report_version recebe v_report_version)
  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_report_version, 'finalized', v_uid, v_user_name,
    jsonb_build_object('status', v_current_season.status),
    jsonb_build_object('status', 'finalized'),
    v_enriched_report, v_now
  );

  RETURN jsonb_build_object(
    'success', true,
    'year', p_season_year,
    'status', 'finalized',
    'report_version', v_report_version,
    'closed_at', v_now,
    'closed_by_name', v_user_name
  );
END;
$$;

-- 8.2 RPC: ABRIR MODO DE EDIÇÃO ADMINISTRATIVA
CREATE OR REPLACE FUNCTION public.rpc_open_season_edition(
  p_season_year text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_user_name text;
  v_current_season record;
  v_active_version int;
  v_now timestamptz := now();
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  IF NOT public.can_manage_seasons('edit_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para abrir modo de edição.';
  END IF;

  SELECT id, name INTO v_uid, v_user_name FROM public.profiles WHERE id = v_uid;
  v_user_name := COALESCE(v_user_name, 'Administrador RDA');

  SELECT * INTO v_current_season 
  FROM public.seasons 
  WHERE year = p_season_year
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Temporada % não encontrada.', p_season_year;
  END IF;

  IF v_current_season.status <> 'finalized' THEN
    RAISE EXCEPTION 'Apenas temporadas com status finalized podem ser abertas para edição.';
  END IF;

  v_active_version := COALESCE((v_current_season.summary_report->>'version')::int, 1);

  UPDATE public.seasons SET
    status = 'in_edition',
    updated_at = v_now
  WHERE year = p_season_year;

  -- Registra opened_edition com a versão atual de referência (sem violar unicidade de publicação)
  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_active_version, 'opened_edition', v_uid, v_user_name,
    jsonb_build_object('status', 'finalized'),
    jsonb_build_object('status', 'in_edition'),
    v_current_season.summary_report, v_now
  );

  RETURN jsonb_build_object('success', true, 'year', p_season_year, 'status', 'in_edition');
END;
$$;

-- 8.3 RPC: SALVAR ALTERAÇÕES DE EDIÇÃO
CREATE OR REPLACE FUNCTION public.rpc_save_season_edition(
  p_season_year text,
  p_new_summary_report jsonb,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_user_name text;
  v_current_season record;
  v_next_version int;
  v_now timestamptz := now();
  v_enriched_report jsonb;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  IF NOT public.can_manage_seasons('edit_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para salvar edição.';
  END IF;

  SELECT id, name INTO v_uid, v_user_name FROM public.profiles WHERE id = v_uid;
  v_user_name := COALESCE(v_user_name, 'Administrador RDA');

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

  -- Incrementa versão com base em relatórios efetivos publicados
  SELECT COALESCE(MAX(report_version), 0) + 1 INTO v_next_version
  FROM public.season_audit_logs
  WHERE season_year = p_season_year AND action IN ('finalized', 'saved_edition');

  v_enriched_report := p_new_summary_report || jsonb_build_object(
    'version', v_next_version,
    'updatedAt', v_now,
    'editedByName', v_user_name,
    'editReason', COALESCE(p_reason, 'Ajuste administrativo')
  );

  UPDATE public.seasons SET
    status = 'finalized',
    summary_report = v_enriched_report,
    updated_at = v_now
  WHERE year = p_season_year;

  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_next_version, 'saved_edition', v_uid, v_user_name,
    v_current_season.summary_report,
    v_enriched_report,
    v_enriched_report, v_now
  );

  RETURN jsonb_build_object(
    'success', true,
    'year', p_season_year,
    'status', 'finalized',
    'report_version', v_next_version
  );
END;
$$;

-- 8.4 RPC: CANCELAR MODO DE EDIÇÃO
CREATE OR REPLACE FUNCTION public.rpc_cancel_season_edition(
  p_season_year text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_user_name text;
  v_current_season record;
  v_active_version int;
  v_now timestamptz := now();
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  IF NOT public.can_manage_seasons('edit_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para cancelar edição.';
  END IF;

  SELECT id, name INTO v_uid, v_user_name FROM public.profiles WHERE id = v_uid;
  v_user_name := COALESCE(v_user_name, 'Administrador RDA');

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

  v_active_version := COALESCE((v_current_season.summary_report->>'version')::int, 1);

  UPDATE public.seasons SET
    status = 'finalized',
    updated_at = v_now
  WHERE year = p_season_year;

  -- Registra canceled_edition mantendo a versão vigente (sem colisão de chave única)
  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_active_version, 'canceled_edition', v_uid, v_user_name,
    jsonb_build_object('status', 'in_edition'),
    jsonb_build_object('status', 'finalized'),
    v_current_season.summary_report, v_now
  );

  RETURN jsonb_build_object('success', true, 'year', p_season_year, 'status', 'finalized');
END;
$$;

-- 8.5 RPC: REABRIR TEMPORADA FORMALMENTE
CREATE OR REPLACE FUNCTION public.rpc_reopen_season(
  p_season_year text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_user_name text;
  v_current_season record;
  v_active_version int;
  v_now timestamptz := now();
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  IF NOT public.can_manage_seasons('reopen_season') THEN
    RAISE EXCEPTION 'Acesso negado: permissão insuficiente para reabrir temporada.';
  END IF;

  SELECT id, name INTO v_uid, v_user_name FROM public.profiles WHERE id = v_uid;
  v_user_name := COALESCE(v_user_name, 'Administrador RDA');

  SELECT * INTO v_current_season 
  FROM public.seasons 
  WHERE year = p_season_year
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Temporada % não encontrada.', p_season_year;
  END IF;

  v_active_version := COALESCE((v_current_season.summary_report->>'version')::int, 1);

  UPDATE public.seasons SET
    status = 'in_progress',
    updated_at = v_now
  WHERE year = p_season_year;

  INSERT INTO public.season_audit_logs (
    season_year, report_version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_active_version, 'reopened', v_uid, v_user_name,
    jsonb_build_object('status', v_current_season.status),
    jsonb_build_object('status', 'in_progress', 'reason', COALESCE(p_reason, 'Reabertura formal da temporada')),
    v_current_season.summary_report, v_now
  );

  RETURN jsonb_build_object('success', true, 'year', p_season_year, 'status', 'in_progress');
END;
$$;

-- Concessão estrita de execução das RPCs (apenas usuários autenticados)
REVOKE ALL ON FUNCTION public.rpc_finalize_season(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_finalize_season(text, jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_open_season_edition(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_open_season_edition(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_save_season_edition(text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_save_season_edition(text, jsonb, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_cancel_season_edition(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_cancel_season_edition(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_reopen_season(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_reopen_season(text, text) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 9. CADASTRO INICIAL CORRIGIDO (SEED SEGURO)
-- ------------------------------------------------------------------------------
-- 2026: Temporada oficial ativa ('in_progress') até encerramento formal.
-- 2027: NÃO é cadastrada como 'in_progress' antes da virada do calendário.
INSERT INTO public.seasons (id, year, status, start_date)
VALUES ('2026', '2026', 'in_progress', '2026-01-08')
ON CONFLICT (id) DO UPDATE SET
  year = EXCLUDED.year,
  status = CASE 
    WHEN public.seasons.status IN ('finalized', 'in_edition') THEN public.seasons.status 
    ELSE 'in_progress' 
  END;

COMMIT;

-- ==============================================================================
-- PLANO DE ROLLBACK PRESERVATIVO (NÃO DESTRUTIVO)
-- ==============================================================================
-- 1. Backup de segurança dos dados existentes:
--    CREATE TABLE IF NOT EXISTS public.seasons_archive_backup AS SELECT * FROM public.seasons;
--    CREATE TABLE IF NOT EXISTS public.season_audit_archive_backup AS SELECT * FROM public.season_audit_logs;
--
-- 2. Desativação de triggers e funções RPC:
--    DROP TRIGGER IF EXISTS trg_protect_finalized_matches ON public.matches;
--    DROP TRIGGER IF EXISTS trg_prevent_season_deletion ON public.seasons;
--    DROP TRIGGER IF EXISTS trg_prevent_season_audit_mutation ON public.season_audit_logs;
--    DROP FUNCTION IF EXISTS public.rpc_finalize_season(text, jsonb);
--    DROP FUNCTION IF EXISTS public.rpc_open_season_edition(text);
--    DROP FUNCTION IF EXISTS public.rpc_save_season_edition(text, jsonb, text);
--    DROP FUNCTION IF EXISTS public.rpc_cancel_season_edition(text);
--    DROP FUNCTION IF EXISTS public.rpc_reopen_season(text, text);
--    DROP FUNCTION IF EXISTS public.check_match_season_modifiable();
--    DROP FUNCTION IF EXISTS public.prevent_season_deletion();
--    DROP FUNCTION IF EXISTS public.prevent_season_audit_logs_mutation();
--    DROP FUNCTION IF EXISTS public.can_manage_seasons(text);
--
-- 3. Nenhuma exclusão de tabelas: dados arquivados e preservados 100%.
-- ==============================================================================
