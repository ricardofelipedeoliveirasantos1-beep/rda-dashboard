-- =====================================================================================
-- 38 - CRMFUT - Supabase Realtime Publicação e REPLICA IDENTITY FULL
-- =====================================================================================
-- Migration idempotente para garantir sincronização ao vivo (Supabase Realtime)
-- entre celular e computador em todas as tabelas principais do app RDA.
-- =====================================================================================

BEGIN;

DO $$
DECLARE
  v_tables text[] := ARRAY[
    'monthly_payments',
    'expenses',
    'balance_adjustments',
    'players',
    'matches',
    'match_players',
    'match_player_stats',
    'seasons',
    'settings',
    'notices'
  ];
  v_table text;
  v_pub_exists boolean;
  v_already_member boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM pg_publication
     WHERE pubname = 'supabase_realtime'
  ) INTO v_pub_exists;

  FOREACH v_table IN ARRAY v_tables LOOP
    IF to_regclass('public.' || v_table) IS NOT NULL THEN
      -- Garante REPLICA IDENTITY FULL para envio completo de payloads em UPDATE/DELETE
      EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', v_table);

      IF v_pub_exists THEN
        SELECT EXISTS (
          SELECT 1
            FROM pg_publication_tables
           WHERE pubname = 'supabase_realtime'
             AND schemaname = 'public'
             AND tablename = v_table
        ) INTO v_already_member;

        IF NOT v_already_member THEN
          EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
        END IF;
      END IF;
    END IF;
  END LOOP;
END;
$$;

COMMIT;
