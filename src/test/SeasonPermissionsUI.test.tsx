import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import Configuracoes from '../components/Configuracoes';
import HistoricoTemporadas from '../components/HistoricoTemporadas';
import { supabase } from '../lib/supabase';
import { clearCache } from '../services/dataCache';

describe('RDA — Controles e Switches de Permissões de Temporadas (Assistente e Tesoureiro)', () => {
  const setupSupabaseMock = (options: {
    treasurers?: any[];
    treasurerPerms?: any[];
    assistants?: any[];
    assistantPerms?: any[];
    seasons?: any[];
    ranking?: any[];
  } = {}) => {
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      const getMockData = () => {
        if (table === 'profiles') {
          return [
            ...(options.assistants || []),
            ...(options.treasurers || [])
          ];
        }
        if (table === 'treasurer_permissions') return options.treasurerPerms || [];
        if (table === 'assistant_permissions') return options.assistantPerms || [];
        if (table === 'v_public_seasons') {
          return options.seasons || [
            { id: '2026', year: '2026', status: 'in_progress', start_date: '2026-01-01', end_date: null, public_summary: null }
          ];
        }
        return [];
      };

      const builder: any = {
        select: vi.fn().mockReturnThis(),
        in: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockImplementation(() => {
          const res = { data: getMockData(), error: null };
          return {
            ...builder,
            then: vi.fn().mockImplementation((callback: any) => {
              callback(res);
              return { catch: vi.fn() };
            })
          };
        }),
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockResolvedValue({ data: getMockData(), error: null })
        }),
        upsert: vi.fn().mockResolvedValue({ error: null }),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
        single: vi.fn().mockImplementation(() => Promise.resolve({ data: getMockData()[0] || null, error: null })),
        then: vi.fn().mockImplementation((callback: any) => {
          callback({ data: getMockData(), error: null });
          return { catch: vi.fn() };
        })
      };
      return builder;
    });

    vi.spyOn(supabase, 'rpc').mockImplementation((rpcName: string) => {
      if (rpcName === 'rpc_get_season_ranking') {
        return Promise.resolve({
          data: options.ranking || [
            { player_id: 'p1', player_name: 'Artilheiro Teste', player_photo: null, games: 10, goals: 15, assists: 5, champion: 3, vice: 1, ralabosta: 0, points: 25 }
          ],
          error: null
        }) as any;
      }
      return Promise.resolve({ data: null, error: null }) as any;
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearCache();
  });

  describe('1. Painel de Permissões de Assistente em Configurações', () => {
    it('deve exibir a subseção "🏆 Temporadas e Histórico" com os 4 switches e rótulos exatos', async () => {
      setupSupabaseMock();
      const mockSetAssistantPermissions = vi.fn();

      render(
        <Configuracoes
          userRole="admin"
          can={() => true}
          assistantPermissions={{
            create_match: true,
            edit_match: true,
            insert_stats: true,
            edit_players: true,
            delete_players: false,
            manage_finance: false,
            manage_expenses: false,
            create_notices: false,
            edit_notices: false,
            delete_notices: false,
            import_history: false,
            view_seasons: true,
            finalize_season: false,
            edit_season: false,
            reopen_season: false,
          }}
          setAssistantPermissions={mockSetAssistantPermissions}
          appLogoUrl={null}
          setAppLogoUrl={vi.fn()}
        />
      );

      // Clica para expandir o accordion de Assistentes
      const header = await screen.findByText(/Permissões de Assistente/i);
      fireEvent.click(header);

      // Verifica título da subseção
      await waitFor(() => {
        expect(screen.getByText(/🏆 Temporadas e Histórico/i)).toBeInTheDocument();
      });

      // Verifica os 4 rótulos exatos
      expect(screen.getByText('Visualizar Temporadas e Histórico')).toBeInTheDocument();
      expect(screen.getByText('Finalizar e Criar Temporadas')).toBeInTheDocument();
      expect(screen.getByText('Editar Temporada Finalizada')).toBeInTheDocument();
      expect(screen.getByText('Reabrir Temporada')).toBeInTheDocument();

      // Verifica as descrições exatas
      expect(screen.getByText('Permite consultar temporadas, rankings anuais e relatórios oficiais')).toBeInTheDocument();
      expect(screen.getByText('Permite encerrar o ano atual e abrir uma nova temporada')).toBeInTheDocument();
      expect(screen.getByText('Permite abrir, alterar e salvar/cancelar edições em temporadas encerradas')).toBeInTheDocument();
      expect(screen.getByText('Permite reabrir formalmente uma temporada já finalizada')).toBeInTheDocument();
    });

    it('ao alternar um switch de temporada no painel de assistente, chama setAssistantPermissions', async () => {
      setupSupabaseMock();
      const mockSetAssistantPermissions = vi.fn();

      render(
        <Configuracoes
          userRole="admin"
          can={() => true}
          assistantPermissions={{
            create_match: true,
            edit_match: true,
            insert_stats: true,
            edit_players: true,
            delete_players: false,
            manage_finance: false,
            manage_expenses: false,
            create_notices: false,
            edit_notices: false,
            delete_notices: false,
            import_history: false,
            view_seasons: true,
            finalize_season: false,
            edit_season: false,
            reopen_season: false,
          }}
          setAssistantPermissions={mockSetAssistantPermissions}
          appLogoUrl={null}
          setAppLogoUrl={vi.fn()}
        />
      );

      const header = await screen.findByText(/Permissões de Assistente/i);
      fireEvent.click(header);

      const finalizeSwitch = await screen.findByText('Finalizar e Criar Temporadas');
      fireEvent.click(finalizeSwitch);

      expect(mockSetAssistantPermissions).toHaveBeenCalled();
    });
  });

  describe('2. Painel de Permissões do Tesoureiro em Configurações', () => {
    it('deve exibir a subseção "🏆 Temporadas e Histórico" dentro do card do Tesoureiro', async () => {
      const mockTreasurers = [
        { id: 'trs-1', name: 'Carlos Tesoureiro', role: 'treasurer', created_at: '2026-10-01' }
      ];

      setupSupabaseMock({
        treasurers: mockTreasurers,
        treasurerPerms: [{
          profile_id: 'trs-1',
          view_seasons: true,
          finalize_season: false,
          edit_season: false,
          reopen_season: false
        }]
      });

      render(
        <Configuracoes
          userRole="admin"
          can={() => true}
          assistantPermissions={{
            create_match: false, edit_match: false, insert_stats: false,
            edit_players: false, delete_players: false, manage_finance: false,
            manage_expenses: false, create_notices: false, edit_notices: false,
            delete_notices: false, import_history: false,
            view_seasons: true, finalize_season: false, edit_season: false, reopen_season: false
          }}
          setAssistantPermissions={vi.fn()}
          appLogoUrl={null}
          setAppLogoUrl={vi.fn()}
        />
      );

      // Clica para expandir o accordion de Tesoureiros
      const trHeader = await screen.findByText(/Permissões do Tesoureiro/i);
      fireEvent.click(trHeader);

      await waitFor(() => {
        expect(screen.getAllByText(/Carlos Tesoureiro/i).length).toBeGreaterThan(0);
      });

      // Subseção dentro do card do tesoureiro
      expect(screen.getByText(/Permissões delegadas de temporadas para Carlos Tesoureiro/i)).toBeInTheDocument();
      expect(screen.getAllByText('Visualizar Temporadas e Histórico').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Finalizar e Criar Temporadas').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Editar Temporada Finalizada').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Reabrir Temporada').length).toBeGreaterThan(0);
    });
  });

  describe('3. Modal de Permissões com Seção de Temporadas', () => {
    it('exibe a subseção de temporadas e permite alternar permissões no modal', async () => {
      const mockTreasurers = [
        { id: 'trs-1', name: 'Carlos Tesoureiro', role: 'treasurer', created_at: '2026-10-01' }
      ];

      setupSupabaseMock({
        treasurers: mockTreasurers,
        treasurerPerms: [{
          profile_id: 'trs-1',
          view_seasons: true,
          finalize_season: false
        }]
      });

      render(
        <Configuracoes
          userRole="admin"
          can={() => true}
          assistantPermissions={{
            create_match: false, edit_match: false, insert_stats: false,
            edit_players: false, delete_players: false, manage_finance: false,
            manage_expenses: false, create_notices: false, edit_notices: false,
            delete_notices: false, import_history: false,
          }}
          setAssistantPermissions={vi.fn()}
          appLogoUrl={null}
          setAppLogoUrl={vi.fn()}
        />
      );

      // Abre accordion de tesoureiro
      const trHeader = await screen.findByText(/Permissões do Tesoureiro/i);
      fireEvent.click(trHeader);

      // Abre modal clicando no botão "Abrir Modal Completo"
      const modalBtn = await screen.findByText('Abrir Modal Completo');
      fireEvent.click(modalBtn);

      await waitFor(() => {
        expect(screen.getByText('Salvar Permissões')).toBeInTheDocument();
      });

      // Modal contém subseção e botão de salvar
      expect(screen.getAllByText(/🏆 Temporadas e Histórico/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Carlos Tesoureiro/i).length).toBeGreaterThan(0);
    });
  });

  describe('4. Aplicação em Tempo Real no Histórico de Temporadas', () => {
    it('exibe tela de acesso restrito se o usuário não possuir view_seasons', async () => {
      setupSupabaseMock();
      const mockCan = vi.fn().mockImplementation((action: string) => action !== 'view_seasons');

      render(
        <HistoricoTemporadas
          userRole="assistant"
          can={mockCan}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Acesso Restrito')).toBeInTheDocument();
        expect(screen.getByText(/Você não possui permissão para visualizar o histórico de temporadas/i)).toBeInTheDocument();
      });

      // Não deve exibir abas nem rankings
      expect(screen.queryByText('Partidas Finalizadas')).toBeNull();
    });

    it('assistente com view_seasons mas SEM finalize_season visualiza temporadas mas NÃO vê botões administrativos', async () => {
      setupSupabaseMock();
      const mockCan = vi.fn().mockImplementation((action: string) => action === 'view_seasons');

      render(
        <HistoricoTemporadas
          userRole="assistant"
          can={mockCan}
        />
      );

      // Visualiza as temporadas
      await waitFor(() => {
        expect(screen.getByText('Histórico & Temporadas')).toBeInTheDocument();
        expect(screen.getByText('TEMPORADA')).toBeInTheDocument();
      });

      // Botões de finalizar e criar temporada NÃO devem aparecer
      expect(screen.queryByText('Finalizar Temporada')).toBeNull();
      expect(screen.queryByText('Nova Temporada')).toBeNull();
      expect(screen.queryByText('Reabrir Temporada')).toBeNull();
    });

    it('assistente com finalize_season visualiza botões "Finalizar Temporada" e "Nova Temporada"', async () => {
      setupSupabaseMock();
      const mockCan = vi.fn().mockImplementation((action: string) =>
        action === 'view_seasons' || action === 'finalize_season'
      );

      render(
        <HistoricoTemporadas
          userRole="assistant"
          can={mockCan}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Finalizar Temporada')).toBeInTheDocument();
        expect(screen.getByText('Nova Temporada')).toBeInTheDocument();
      });
    });

    it('quando a temporada está finalizada, assistente com reopen_season visualiza o botão "Reabrir Temporada"', async () => {
      setupSupabaseMock({
        seasons: [
          { id: '2026', year: '2026', status: 'finalized', start_date: '2026-01-01', end_date: '2026-12-31', public_summary: null }
        ]
      });

      const mockCan = vi.fn().mockImplementation((action: string) =>
        action === 'view_seasons' || action === 'reopen_season'
      );

      render(
        <HistoricoTemporadas
          userRole="assistant"
          can={mockCan}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Reabrir Temporada')).toBeInTheDocument();
      });

      // Como não tem finalize_season, não vê Nova Temporada
      expect(screen.queryByText('Nova Temporada')).toBeNull();
    });
  });
});
