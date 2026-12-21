-- ============================================================================
-- 06_rda_exemption_and_permissions.sql
-- Aplicativo RDA — Isenção de Mensalidade + Permissões Granulares
-- ============================================================================
-- Executar manualmente no SQL Editor do Supabase.
-- Idempotente: segura para reexecução sem perda de dados.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1) COLUNA is_exempt EM public.players
-- ----------------------------------------------------------------------------
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS is_exempt boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.players.is_exempt IS
  'Quando true, o mensalista é isento de mensalidade e não entra nas somas/pendências financeiras do RDA.';

-- ----------------------------------------------------------------------------
-- 2) NOVAS PERMISSÕES GRANULARES EM assistant_permissions E treasurer_permissions
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.assistant_permissions') IS NOT NULL THEN
    ALTER TABLE public.assistant_permissions
      ADD COLUMN IF NOT EXISTS manage_player_exemption boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS copy_whatsapp_summary boolean NOT NULL DEFAULT false;
  END IF;

  IF to_regclass('public.treasurer_permissions') IS NOT NULL THEN
    ALTER TABLE public.treasurer_permissions
      ADD COLUMN IF NOT EXISTS manage_player_exemption boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS copy_whatsapp_summary boolean NOT NULL DEFAULT false;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3) ATUALIZAR public.assistant_can(_perm text) (SECURITY DEFINER + search_path fixo)
--    Admin sempre tem acesso total; assistentes respeitam assistant_permissions.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assistant_can(_perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN public.is_admin() THEN true
    ELSE COALESCE((
      SELECT CASE _perm
        WHEN 'create_match'            THEN ap.create_match
        WHEN 'edit_match'              THEN ap.edit_match
        WHEN 'insert_stats'            THEN ap.insert_stats
        WHEN 'edit_players'            THEN ap.edit_players
        WHEN 'manage_finance'          THEN ap.manage_finance
        WHEN 'create_notices'          THEN ap.create_notices
        WHEN 'edit_notices'            THEN ap.edit_notices
        WHEN 'delete_notices'          THEN ap.delete_notices
        WHEN 'import_history'          THEN ap.import_history
        WHEN 'manage_player_exemption' THEN ap.manage_player_exemption
        WHEN 'copy_whatsapp_summary'   THEN ap.copy_whatsapp_summary
        ELSE false
      END
      FROM public.assistant_permissions ap
      WHERE ap.profile_id = (SELECT auth.uid())
    ), false)
  END;
$$;

GRANT EXECUTE ON FUNCTION public.assistant_can(text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4) FUNÇÃO AUXILIAR public.treasurer_can(_perm text)
--    Admin sempre tem acesso total; tesoureiros respeitam treasurer_permissions.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.treasurer_can(_perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN public.is_admin() THEN true
    ELSE COALESCE((
      SELECT CASE _perm
        WHEN 'manage_finance'          THEN tp.manage_finance
        WHEN 'manage_monthly_payments' THEN tp.manage_monthly_payments
        WHEN 'manage_player_exemption' THEN tp.manage_player_exemption
        WHEN 'copy_whatsapp_summary'   THEN tp.copy_whatsapp_summary
        ELSE false
      END
      FROM public.treasurer_permissions tp
      WHERE tp.profile_id = (SELECT auth.uid())
    ), false)
  END;
$$;

GRANT EXECUTE ON FUNCTION public.treasurer_can(text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5) ATUALIZAR RPC get_public_monthly_financial_summary PARA IGNORAR ISENTOS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_monthly_financial_summary(p_month text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_mensalistas_revenue numeric := 0;
  v_expenses numeric := 0;
  v_paid_count int := 0;
  v_total_mensalistas int := 0;
  v_pending_count int := 0;
BEGIN
  -- 1. Receita efetivamente recebida de mensalidades no mês (excluindo jogadores isentos)
  SELECT COALESCE(SUM(mp.amount), 0)
  INTO v_mensalistas_revenue
  FROM public.monthly_payments mp
  LEFT JOIN public.players p ON p.id = mp.player_id
  WHERE mp.payment_month = p_month
    AND mp.status = 'paid'
    AND COALESCE(p.is_exempt, false) = false;

  -- 2. Despesas registradas no mês
  SELECT COALESCE(SUM(e.amount), 0)
  INTO v_expenses
  FROM public.expenses e
  WHERE to_char(e.expense_date, 'YYYY-MM') = p_month;

  -- 3. Total de mensalistas ativos não-isentos
  SELECT COUNT(*)
  INTO v_total_mensalistas
  FROM public.players p
  WHERE p.is_active = true
    AND p.category = 'Mensalista'
    AND COALESCE(p.is_exempt, false) = false;

  -- 4. Quantidade de mensalistas não-isentos que efetivamente pagaram no mês
  SELECT COUNT(DISTINCT p.id)
  INTO v_paid_count
  FROM public.players p
  JOIN public.monthly_payments mp ON mp.player_id = p.id
  WHERE p.is_active = true
    AND p.category = 'Mensalista'
    AND COALESCE(p.is_exempt, false) = false
    AND mp.payment_month = p_month
    AND mp.status = 'paid';

  -- 5. Quantidade de mensalistas não-isentos pendentes
  SELECT COUNT(*)
  INTO v_pending_count
  FROM public.players p
  WHERE p.is_active = true
    AND p.category = 'Mensalista'
    AND COALESCE(p.is_exempt, false) = false
    AND NOT EXISTS (
      SELECT 1 FROM public.monthly_payments mp
      WHERE mp.player_id = p.id
        AND mp.payment_month = p_month
        AND mp.status = 'paid'
    );

  RETURN jsonb_build_object(
    'month', p_month,
    'monthly_mensalistas_revenue', v_mensalistas_revenue,
    'monthly_expenses', v_expenses,
    'mensalistas_paid_count', v_paid_count,
    'mensalistas_pending_count', v_pending_count,
    'total_active_mensalistas', v_total_mensalistas
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_monthly_financial_summary(text) TO anon, authenticated;

COMMIT;

-- ----------------------------------------------------------------------------
-- 6) RECARREGAR SCHEMA CACHE DO POSTGREST
-- ----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
