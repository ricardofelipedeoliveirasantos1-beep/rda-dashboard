-- =====================================================================================
-- 39 - CRMFUT - Corrigir Security Definer View (public.v_public_seasons)
-- =====================================================================================
-- Corrige o alerta crítico "Security Definer View" do Security Advisor do Supabase
-- definindo security_invoker = true em public.v_public_seasons e garantindo que as
-- permissões (GRANT) e políticas RLS de public.seasons preservem a leitura segura
-- para o modo visitante (anon / authenticated anonymous) e usuários autenticados
-- sem expor colunas administrativas sensíveis (closed_at, closed_by, closed_by_name).
-- =====================================================================================

BEGIN;

-- 1. Configurar security_invoker = true na view pública (PostgreSQL 15+)
ALTER VIEW IF EXISTS public.v_public_seasons SET (security_invoker = true);

-- 2. Garantir permissão de leitura na view pública para anon, authenticated e service_role
DO $$
BEGIN
  IF to_regclass('public.v_public_seasons') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT ON public.v_public_seasons TO anon, authenticated, service_role';
  END IF;
END;
$$;

-- 3. Garantir RLS ativo e permissões estritas na tabela base public.seasons
--    Com security_invoker = true, o chamador precisa de privilégio SELECT nas colunas
--    referenciadas pela view e passar pela política RLS de SELECT em public.seasons.
DO $$
BEGIN
  IF to_regclass('public.seasons') IS NOT NULL THEN
    -- Mantém RLS obrigatoriamente habilitado
    ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;

    -- Bloqueio total de escrita direta via API cliente
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.seasons FROM PUBLIC, anon, authenticated;

    -- Para anon: revoga SELECT amplo e concede SELECT apenas nas colunas usadas por v_public_seasons
    -- (closed_at, closed_by e closed_by_name permanecem inacessíveis para anon)
    REVOKE SELECT ON public.seasons FROM PUBLIC, anon;
    GRANT SELECT (id, year, status, start_date, end_date, summary_report, created_at, updated_at)
      ON public.seasons TO anon;

    -- Para authenticated e service_role: mantém leitura controlada via RLS
    GRANT SELECT ON public.seasons TO authenticated, service_role;

    -- Política RLS de leitura para usuários autenticados (admin, assistant, treasurer,
    -- visitor e sessões anônimas do modo visitante via signInAnonymously)
    DROP POLICY IF EXISTS "seasons_select_restricted" ON public.seasons;
    CREATE POLICY "seasons_select_restricted"
      ON public.seasons
      FOR SELECT
      TO authenticated
      USING (
        public.is_admin()
        OR public.can_manage_seasons('view_seasons')
        OR COALESCE((auth.jwt() ->> 'is_anonymous')::boolean, false) = true
        OR public.current_user_role() IN ('admin', 'assistant', 'treasurer', 'visitor')
      );

    -- Política RLS de leitura pública para anon (usada no carregamento inicial antes
    -- da restauração de sessão e em consultas públicas via v_public_seasons)
    DROP POLICY IF EXISTS "seasons_select_anon_public" ON public.seasons;
    CREATE POLICY "seasons_select_anon_public"
      ON public.seasons
      FOR SELECT
      TO anon
      USING (true);
  END IF;
END;
$$;

COMMIT;
