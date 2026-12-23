-- ==============================================================================
-- 37.1 - CRMFUT - Correção Segurança e Integridade Temporadas.sql
-- ==============================================================================
-- Projeto: RDA — Racha dos Amigos
-- Banco Oficial: Supabase — projeto bdpocxppyoavqbpcmfdb
-- Versão: 37.1 (Definitiva — Blindagem de Segurança, RLS, Integridade e Atomicidade)
--
-- ATENÇÃO: NÃO EXECUTAR DIRETAMENTE EM PRODUÇÃO SEM AUTORIZAÇÃO EXPRESSA DO USUÁRIO.
-- ==============================================================================
-- OBJETIVOS DESTA CORREÇÃO (AÇÃO 37.1):
-- 1. Permissões independentes: view_seasons, finalize_season, edit_season, reopen_season.
-- 2. Delegação por administradores para Assistentes e Tesoureiros nas tabelas existentes.
-- 3. Proteção estrita de season_audit_logs via RLS (valores anteriores/novos protegidos).
-- 4. Proteção contra modificações não autorizadas em temporadas já finalizadas.
-- 5. Integridade referencial estrita: season_audit_logs(season_year) -> seasons(year).
-- 6. Prevenção de relatórios duplicados: UNIQUE(season_year, version).
-- 7. Atomicidade completa: RPCs com transações únicas para finalizar, editar, salvar e reabrir.
-- 8. Correção do cadastro inicial: 2026 ativo ('in_progress') e 2027 não corrente antes da virada.
-- 9. Estratégia de Rollback não destrutiva que preserva dados existentes em backup seguro.
-- 10. Preservação integral dos dados esportivos (matches, stats) e financeiros (caixa).
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 0. VALIDAÇÃO ATÔMICA DE PRÉ-CONDIÇÕES (ABORTA SE SCHEMA ESTIVER INCOMPATÍVEL)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_missing text[] := ARRAY[]::text[];
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'profiles'
  ) THEN
    v_missing := array_append(v_missing, 'tabela public.profiles');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'assistant_permissions'
  ) THEN
    v_missing := array_append(v_missing, 'tabela public.assistant_permissions');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'treasurer_permissions'
  ) THEN
    v_missing := array_append(v_missing, 'tabela public.treasurer_permissions');
  END IF;

  IF array_length(v_missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'MIGRAÇÃO 37.1 ABORTADA: Elementos essenciais ausentes: %', array_to_string(v_missing, '; ');
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. EXTENSÃO DA MATRIZ DE AUTORIZAÇÃO: PERMISSÕES INDEPENDENTES DE TEMPORADAS
-- ------------------------------------------------------------------------------

-- 1.1 Adicionar colunas independentes em assistant_permissions
ALTER TABLE public.assistant_permissions
  ADD COLUMN IF NOT EXISTS view_seasons boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS finalize_season boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS edit_season boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reopen_season boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.assistant_permissions.view_seasons IS 'Permite consultar temporadas e seus relatórios oficiais';
COMMENT ON COLUMN public.assistant_permissions.finalize_season IS 'Permite finalizar temporadas e emitir o relatório oficial';
COMMENT ON COLUMN public.assistant_permissions.edit_season IS 'Permite reabrir para edição administrativa controlada';
COMMENT ON COLUMN public.assistant_permissions.reopen_season IS 'Permite reabrir integralmente uma temporada finalizada';

-- 1.2 Adicionar colunas independentes em treasurer_permissions
ALTER TABLE public.treasurer_permissions
  ADD COLUMN IF NOT EXISTS view_seasons boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS finalize_season boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS edit_season boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reopen_season boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.treasurer_permissions.view_seasons IS 'Permite consultar temporadas e seus relatórios oficiais';
COMMENT ON COLUMN public.treasurer_permissions.finalize_season IS 'Permite finalizar temporadas e emitir o relatório oficial';
COMMENT ON COLUMN public.treasurer_permissions.edit_season IS 'Permite reabrir para edição administrativa controlada';
COMMENT ON COLUMN public.treasurer_permissions.reopen_season IS 'Permite reabrir integralmente uma temporada finalizada';

-- 1.3 Normalizar valores existentes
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
-- 2. ATUALIZAR FUNÇÕES DE AUTORIZAÇÃO: assistant_can E treasurer_can
-- ------------------------------------------------------------------------------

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
      WHEN 'view_finance'            THEN ap.view_finance
      WHEN 'manage_finance'          THEN ap.manage_finance
      WHEN 'manage_expenses'         THEN ap.manage_expenses
      WHEN 'edit_expenses'           THEN ap.edit_expenses
      WHEN 'delete_expenses'         THEN ap.delete_expenses
      WHEN 'manage_monthly_payments' THEN ap.manage_monthly_payments
      WHEN 'adjust_balance'          THEN ap.adjust_balance
      WHEN 'create_match'            THEN ap.create_match
      WHEN 'edit_match'              THEN ap.edit_match
      WHEN 'insert_stats'            THEN ap.insert_stats
      WHEN 'edit_players'            THEN ap.edit_players
      WHEN 'delete_players'          THEN ap.delete_players
      WHEN 'create_notices'          THEN ap.create_notices
      WHEN 'edit_notices'            THEN ap.edit_notices
      WHEN 'delete_notices'          THEN ap.delete_notices
      WHEN 'import_history'          THEN ap.import_history
      -- Permissões independentes de Temporadas (Ação 37.1)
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
      WHEN 'view_finance'            THEN tp.view_finance
      WHEN 'manage_finance'          THEN tp.manage_finance
      WHEN 'manage_expenses'         THEN tp.manage_expenses
      WHEN 'edit_expenses'           THEN tp.edit_expenses
      WHEN 'delete_expenses'         THEN tp.delete_expenses
      WHEN 'manage_monthly_payments' THEN tp.manage_monthly_payments
      WHEN 'adjust_balance'          THEN tp.adjust_balance
      WHEN 'create_match'            THEN tp.create_match
      WHEN 'edit_match'              THEN tp.edit_match
      WHEN 'insert_stats'            THEN tp.insert_stats
      WHEN 'edit_players'            THEN tp.edit_players
      WHEN 'delete_players'          THEN tp.delete_players
      WHEN 'create_notices'          THEN tp.create_notices
      WHEN 'edit_notices'            THEN tp.edit_notices
      WHEN 'delete_notices'          THEN tp.delete_notices
      WHEN 'import_history'          THEN tp.import_history
      -- Permissões independentes de Temporadas (Ação 37.1)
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

-- 2.1 Função centralizada de autorização para temporadas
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
    -- Apenas leitura pública de consulta para temporadas e relatórios oficiais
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

  -- Visitante autenticado pode apenas consultar
  IF _action = 'view_seasons' THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_manage_seasons(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_seasons(text) TO authenticated, anon, service_role;

-- ------------------------------------------------------------------------------
-- 3. TABELA DE TEMPORADAS (public.seasons)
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

COMMENT ON TABLE public.seasons IS 'Registro oficial das temporadas anuais e seu ciclo de vida no RDA';
COMMENT ON COLUMN public.seasons.year IS 'Ano da temporada em 4 dígitos';
COMMENT ON COLUMN public.seasons.status IS 'Status da temporada: in_progress, awaiting_closure, finalized, in_edition';
COMMENT ON COLUMN public.seasons.summary_report IS 'Relatório oficial de encerramento consolidado';

CREATE INDEX IF NOT EXISTS idx_seasons_year ON public.seasons(year);
CREATE INDEX IF NOT EXISTS idx_seasons_status ON public.seasons(status);

-- ------------------------------------------------------------------------------
-- 4. TABELA DE AUDITORIA E VERSIONAMENTO DE RELATÓRIOS (public.season_audit_logs)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.season_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_year TEXT NOT NULL REFERENCES public.seasons(year) ON UPDATE CASCADE ON DELETE RESTRICT,
  version INT NOT NULL DEFAULT 1,
  action TEXT NOT NULL 
    CHECK (action IN ('finalized', 'opened_edition', 'saved_edition', 'reopened', 'canceled_edition')),
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  performed_by_name TEXT,
  previous_values JSONB,
  new_values JSONB,
  report_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_season_audit_year_version UNIQUE (season_year, version)
);

COMMENT ON TABLE public.season_audit_logs IS 'Trilha de auditoria administrativa de temporadas e versionamento de relatórios';
COMMENT ON COLUMN public.season_audit_logs.season_year IS 'Ano da temporada associada (FK com integridade referencial)';
COMMENT ON COLUMN public.season_audit_logs.version IS 'Versão incremental do relatório oficial (prevenção de duplicidade)';
COMMENT ON COLUMN public.season_audit_logs.previous_values IS 'Valores anteriores da temporada (protegido contra acesso público)';
COMMENT ON COLUMN public.season_audit_logs.new_values IS 'Novos valores aplicados (protegido contra acesso público)';

CREATE INDEX IF NOT EXISTS idx_season_audit_year ON public.season_audit_logs(season_year);
CREATE INDEX IF NOT EXISTS idx_season_audit_created_at ON public.season_audit_logs(created_at DESC);

-- 4.1 Trigger de imutabilidade estrita em season_audit_logs
CREATE OR REPLACE FUNCTION public.prevent_season_audit_logs_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- Permite exclusivamente a anulação de performed_by decorrente de ON DELETE SET NULL
    IF OLD.id = NEW.id
       AND OLD.season_year = NEW.season_year
       AND OLD.version = NEW.version
       AND OLD.action = NEW.action
       AND OLD.previous_values IS NOT DISTINCT FROM NEW.previous_values
       AND OLD.new_values IS NOT DISTINCT FROM NEW.new_values
       AND OLD.report_snapshot IS NOT DISTINCT FROM NEW.report_snapshot
       AND OLD.created_at = NEW.created_at
       AND NEW.performed_by IS NULL
       AND OLD.performed_by IS NOT NULL THEN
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
-- 5. BLINDAGEM DE RLS (ROW LEVEL SECURITY)
-- ------------------------------------------------------------------------------

ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_audit_logs ENABLE ROW LEVEL SECURITY;

-- 5.1 Políticas para public.seasons
DROP POLICY IF EXISTS "seasons_select_policy" ON public.seasons;
CREATE POLICY "seasons_select_policy"
  ON public.seasons FOR SELECT
  USING (true); -- Leitura pública para consulta de temporadas e relatórios oficiais

DROP POLICY IF EXISTS "seasons_insert_policy" ON public.seasons;
CREATE POLICY "seasons_insert_policy"
  ON public.seasons FOR INSERT
  WITH CHECK (
    public.is_admin() 
    OR public.can_manage_seasons('finalize_season')
  );

DROP POLICY IF EXISTS "seasons_update_policy" ON public.seasons;
CREATE POLICY "seasons_update_policy"
  ON public.seasons FOR UPDATE
  USING (
    public.is_admin() 
    OR public.can_manage_seasons('edit_season') 
    OR public.can_manage_seasons('finalize_season')
    OR public.can_manage_seasons('reopen_season')
  )
  WITH CHECK (
    public.is_admin() 
    OR public.can_manage_seasons('edit_season') 
    OR public.can_manage_seasons('finalize_season')
    OR public.can_manage_seasons('reopen_season')
  );

DROP POLICY IF EXISTS "seasons_delete_policy" ON public.seasons;
CREATE POLICY "seasons_delete_policy"
  ON public.seasons FOR DELETE
  USING (public.is_admin());

-- 5.2 Políticas para public.season_audit_logs (PROTEÇÃO DE LOGS SENSÍVEIS)
-- Apenas usuários autorizados (Admin ou com permissão delegada de gestão) podem consultar logs completos
DROP POLICY IF EXISTS "season_audit_select_restricted" ON public.season_audit_logs;
CREATE POLICY "season_audit_select_restricted"
  ON public.season_audit_logs FOR SELECT
  USING (
    public.is_admin()
    OR public.can_manage_seasons('finalize_season')
    OR public.can_manage_seasons('edit_season')
    OR public.can_manage_seasons('reopen_season')
  );

DROP POLICY IF EXISTS "season_audit_insert_restricted" ON public.season_audit_logs;
CREATE POLICY "season_audit_insert_restricted"
  ON public.season_audit_logs FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR public.can_manage_seasons('finalize_season')
    OR public.can_manage_seasons('edit_season')
    OR public.can_manage_seasons('reopen_season')
  );

-- ------------------------------------------------------------------------------
-- 6. PROTEÇÃO CONTRA ALTERAÇÃO NÃO AUTORIZADA EM TEMPORADAS FINALIZADAS (TRIGGER)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_finalized_season_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Se a temporada já estava finalizada e permanece com status finalized:
  -- Bloqueia alteração direta de summary_report ou datas sem transição formal para in_edition
  IF OLD.status = 'finalized' AND NEW.status = 'finalized' THEN
    IF OLD.summary_report IS DISTINCT FROM NEW.summary_report
       OR OLD.closed_at IS DISTINCT FROM NEW.closed_at
       OR OLD.closed_by IS DISTINCT FROM NEW.closed_by THEN
      RAISE EXCEPTION 'Operação negada: uma temporada finalizada não pode ter seu relatório alterado diretamente sem abertura de modo de edição.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_finalized_season ON public.seasons;
CREATE TRIGGER trg_protect_finalized_season
  BEFORE UPDATE ON public.seasons
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_finalized_season_mutation();

-- ------------------------------------------------------------------------------
-- 7. TRANSAÇÕES ATÔMICAS VIA RPC (FINALIZAR, EDITAR, SALVAR, CANCELAR E REABRIR)
-- ------------------------------------------------------------------------------

-- 7.1 RPC: FINALIZAR TEMPORADA ATOMICAMENTE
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
  v_version int := 1;
  v_now timestamptz := now();
  v_enriched_report jsonb;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.can_manage_seasons('finalize_season') THEN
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
    RAISE EXCEPTION 'Temporada % não encontrada para finalização.', p_season_year;
  END IF;

  IF v_current_season.status = 'finalized' THEN
    RAISE EXCEPTION 'Temporada % já se encontra oficialmente finalizada.', p_season_year;
  END IF;

  -- Calcular versão do relatório (evita versão duplicada)
  SELECT COALESCE(MAX(version), 0) + 1 INTO v_version
  FROM public.season_audit_logs
  WHERE season_year = p_season_year;

  -- Injetar metadados no relatório
  v_enriched_report := p_summary_report || jsonb_build_object(
    'version', v_version,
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

  -- 2. Gravar auditoria atômica
  INSERT INTO public.season_audit_logs (
    season_year, version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year, v_version, 'finalized', v_uid, v_user_name,
    jsonb_build_object('status', v_current_season.status),
    jsonb_build_object('status', 'finalized'),
    v_enriched_report, v_now
  );

  RETURN jsonb_build_object(
    'success', true,
    'year', p_season_year,
    'status', 'finalized',
    'version', v_version,
    'closed_at', v_now,
    'closed_by_name', v_user_name
  );
END;
$$;

-- 7.2 RPC: ABRIR MODO DE EDIÇÃO ADMINISTRATIVA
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
  v_now timestamptz := now();
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.can_manage_seasons('edit_season') THEN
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

  UPDATE public.seasons SET
    status = 'in_edition',
    updated_at = v_now
  WHERE year = p_season_year;

  INSERT INTO public.season_audit_logs (
    season_year, version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year,
    COALESCE((v_current_season.summary_report->>'version')::int, 1),
    'opened_edition', v_uid, v_user_name,
    jsonb_build_object('status', 'finalized'),
    jsonb_build_object('status', 'in_edition'),
    v_current_season.summary_report, v_now
  );

  RETURN jsonb_build_object('success', true, 'year', p_season_year, 'status', 'in_edition');
END;
$$;

-- 7.3 RPC: SALVAR ALTERAÇÕES DE EDIÇÃO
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
  IF v_uid IS NULL OR NOT public.can_manage_seasons('edit_season') THEN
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

  -- Incrementar versão
  SELECT COALESCE(MAX(version), 0) + 1 INTO v_next_version
  FROM public.season_audit_logs
  WHERE season_year = p_season_year;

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
    season_year, version, action, performed_by, performed_by_name,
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
    'version', v_next_version
  );
END;
$$;

-- 7.4 RPC: CANCELAR MODO DE EDIÇÃO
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
  v_now timestamptz := now();
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.can_manage_seasons('edit_season') THEN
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

  UPDATE public.seasons SET
    status = 'finalized',
    updated_at = v_now
  WHERE year = p_season_year;

  INSERT INTO public.season_audit_logs (
    season_year, version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year,
    COALESCE((v_current_season.summary_report->>'version')::int, 1),
    'canceled_edition', v_uid, v_user_name,
    jsonb_build_object('status', 'in_edition'),
    jsonb_build_object('status', 'finalized'),
    v_current_season.summary_report, v_now
  );

  RETURN jsonb_build_object('success', true, 'year', p_season_year, 'status', 'finalized');
END;
$$;

-- 7.5 RPC: REABRIR TEMPORADA INTEGRALMENTE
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
  v_now timestamptz := now();
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.can_manage_seasons('reopen_season') THEN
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

  UPDATE public.seasons SET
    status = 'in_progress',
    updated_at = v_now
  WHERE year = p_season_year;

  INSERT INTO public.season_audit_logs (
    season_year, version, action, performed_by, performed_by_name,
    previous_values, new_values, report_snapshot, created_at
  ) VALUES (
    p_season_year,
    COALESCE((v_current_season.summary_report->>'version')::int, 1),
    'reopened', v_uid, v_user_name,
    jsonb_build_object('status', v_current_season.status),
    jsonb_build_object('status', 'in_progress', 'reason', COALESCE(p_reason, 'Reabertura formal')),
    v_current_season.summary_report, v_now
  );

  RETURN jsonb_build_object('success', true, 'year', p_season_year, 'status', 'in_progress');
END;
$$;

-- Conceder privilégios de execução das RPCs a usuários autenticados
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
-- 8. CADASTRO INICIAL CORRIGIDO (SEED SEGURO)
-- ------------------------------------------------------------------------------
-- 2026: Temporada oficial em andamento. Permanece 'in_progress' até encerramento formal.
-- 2027: NÃO é inserida como corrente/in_progress antes da virada do calendário.
INSERT INTO public.seasons (id, year, status, start_date)
VALUES 
  ('2026', '2026', 'in_progress', '2026-01-08')
ON CONFLICT (id) DO UPDATE SET
  year = EXCLUDED.year,
  status = CASE 
    WHEN public.seasons.status IN ('finalized', 'in_edition') THEN public.seasons.status 
    ELSE 'in_progress' 
  END;

COMMIT;

-- ==============================================================================
-- ESTRATÉGIA DE ROLLBACK NÃO DESTRUTIVA COM PRESERVAÇÃO DE DADOS:
-- ==============================================================================
-- Em conformidade com o Requisito 37.1, o rollback NÃO realiza exclusão cega.
-- Caso seja necessária a reversão da migração, os dados já existentes em seasons
-- e season_audit_logs devem ser primeiro preservados em tabela de backup histórico:
--
-- 1. Backup preservativo:
--    CREATE TABLE IF NOT EXISTS public.seasons_archive_backup AS 
--    SELECT * FROM public.seasons;
--    CREATE TABLE IF NOT EXISTS public.season_audit_archive_backup AS 
--    SELECT * FROM public.season_audit_logs;
--
-- 2. Revogação de funções RPC e triggers:
--    DROP TRIGGER IF EXISTS trg_protect_finalized_season ON public.seasons;
--    DROP TRIGGER IF EXISTS trg_prevent_season_audit_mutation ON public.season_audit_logs;
--    DROP FUNCTION IF EXISTS public.rpc_finalize_season(text, jsonb);
--    DROP FUNCTION IF EXISTS public.rpc_open_season_edition(text);
--    DROP FUNCTION IF EXISTS public.rpc_save_season_edition(text, jsonb, text);
--    DROP FUNCTION IF EXISTS public.rpc_cancel_season_edition(text);
--    DROP FUNCTION IF EXISTS public.rpc_reopen_season(text, text);
--    DROP FUNCTION IF EXISTS public.protect_finalized_season_mutation();
--    DROP FUNCTION IF EXISTS public.prevent_season_audit_logs_mutation();
--    DROP FUNCTION IF EXISTS public.can_manage_seasons(text);
--
-- 3. As tabelas public.seasons e public.season_audit_logs NÃO são excluídas sumariamente;
--    elas permanecem arquivadas para garantir zero perda histórica.
-- ==============================================================================
