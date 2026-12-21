-- ============================================================================
-- Migration 05: Modo Manutenção / Aviso de Atualização (RDA PWA)
-- Idempotente — seguro para executar múltiplas vezes no Supabase SQL Editor.
-- ============================================================================

-- 1. Adiciona colunas de manutenção na tabela public.settings
ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS modo_manutencao boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mensagem_manutencao text;

-- 2. Garante que a linha padrão 'default' exista
INSERT INTO public.settings (id, modo_manutencao)
VALUES ('default', false)
ON CONFLICT (id) DO NOTHING;

-- 3. Garante RLS habilitado e políticas de leitura pública (anon + authenticated)
--    e escrita restrita exclusivamente ao Admin autenticado
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'settings'
      AND policyname = 'settings_select_public_maintenance'
  ) THEN
    CREATE POLICY settings_select_public_maintenance
      ON public.settings FOR SELECT
      USING (auth.role() IN ('authenticated', 'anon'));
  END IF;
END $$;

-- 4. Recarrega cache do PostgREST para reconhecer imediatamente as novas colunas
NOTIFY pgrst, 'reload schema';
