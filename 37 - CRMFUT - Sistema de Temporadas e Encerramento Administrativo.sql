-- ==============================================================================
-- 37 - CRMFUT - Sistema de Temporadas e Encerramento Administrativo.sql
-- ==============================================================================
-- Objetivo:
-- Criar tabelas e políticas RLS para gestão de temporadas permanentes,
-- encerramento administrativo, auditoria e versionamento de relatórios no RDA.
--
-- ATENÇÃO: NÃO EXECUTAR EM PRODUÇÃO SEM AUTORIZAÇÃO EXPRESSA DO USUÁRIO.
-- ==============================================================================

-- 1. TABELA DE TEMPORADAS (public.seasons)
CREATE TABLE IF NOT EXISTS public.seasons (
  id TEXT PRIMARY KEY, -- '2026', '2027', etc.
  year TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'in_progress' 
    CHECK (status IN ('in_progress', 'awaiting_closure', 'finalized', 'in_edition')),
  start_date DATE,
  end_date DATE,
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  closed_by_name TEXT,
  summary_report JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_seasons_year ON public.seasons(year);
CREATE INDEX IF NOT EXISTS idx_seasons_status ON public.seasons(status);

-- 2. TABELA DE AUDITORIA E VERSIONAMENTO DE RELATÓRIOS (public.season_audit_logs)
CREATE TABLE IF NOT EXISTS public.season_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_year TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  action TEXT NOT NULL 
    CHECK (action IN ('finalized', 'opened_edition', 'saved_edition', 'reopened')),
  performed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  performed_by_name TEXT,
  previous_values JSONB,
  new_values JSONB,
  report_snapshot JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_season_audit_year ON public.season_audit_logs(season_year);

-- 3. HABILITAÇÃO DE RLS
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.season_audit_logs ENABLE ROW LEVEL SECURITY;

-- 4. POLÍTICAS DE ACESSO PARA public.seasons
-- Leitura pública (todos os perfis e visitantes podem ver temporadas e status)
DROP POLICY IF EXISTS "Seasons are viewable by everyone" ON public.seasons;
CREATE POLICY "Seasons are viewable by everyone"
  ON public.seasons FOR SELECT
  USING (true);

-- Modificação apenas por Administradores autenticados
DROP POLICY IF EXISTS "Admins can insert seasons" ON public.seasons;
CREATE POLICY "Admins can insert seasons"
  ON public.seasons FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

DROP POLICY IF EXISTS "Admins can update seasons" ON public.seasons;
CREATE POLICY "Admins can update seasons"
  ON public.seasons FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 5. POLÍTICAS DE ACESSO PARA public.season_audit_logs
-- Leitura pública para relatórios oficiais
DROP POLICY IF EXISTS "Season audits viewable by everyone" ON public.season_audit_logs;
CREATE POLICY "Season audits viewable by everyone"
  ON public.season_audit_logs FOR SELECT
  USING (true);

-- Inserção de auditoria apenas por Administradores autenticados
DROP POLICY IF EXISTS "Admins can insert season audits" ON public.season_audit_logs;
CREATE POLICY "Admins can insert season audits"
  ON public.season_audit_logs FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 6. DADOS INICIAIS DE REFERÊNCIA (SEED SEGURO)
INSERT INTO public.seasons (id, year, status, start_date)
VALUES 
  ('2026', '2026', 'awaiting_closure', '2026-01-08'),
  ('2027', '2027', 'in_progress', '2027-01-01')
ON CONFLICT (id) DO UPDATE SET
  year = EXCLUDED.year;

-- ==============================================================================
-- PLANO DE ROLLBACK (CASO NECESSÁRIO REVERTER):
-- DROP TABLE IF EXISTS public.season_audit_logs CASCADE;
-- DROP TABLE IF EXISTS public.seasons CASCADE;
-- ==============================================================================
